import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, Goal, LabInput, LiveStatus } from './lib/types';
import { PIPELINE } from './lib/pipeline';
import { CONFIG_OPTIONS } from './lib/configOptions';
import { PILOT_SYSTEM_PROMPT } from './lib/researchBackground';
import { recommend } from './lib/recommend';
import { askPilot, checkLive, DEFAULT_RATE_LIMIT_WAIT_SECONDS, POLLINATIONS_MODEL } from './lib/pollinations';
import { CHART_24H, GPU_FLEET, MODELS, PRESET_QUESTIONS, RECOMMENDATIONS, SAMPLE_KPIS } from './lib/sampleData';

const RECOMMEND_SNIPPET = `export function recommend(input: LabInput): LabVerdict {
  // Plain config rules. Thresholds live in src/lib/recommend.ts.
  // Shared start >= 60% -> reuse shared text (>= 30% -> memory cache).
  // Long prompt + high peak load -> split long prompts, 512-token chunks.
  // Goal = cost -> smaller model size. Goal = latency -> draft replies.
  return buildVerdict(input);
}`;

/** Sleep that can be cut short by an AbortSignal. Returns false if aborted. */
function sleepWithSignal(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

const CARD = 'rounded-[14px] border border-line bg-white p-3 sm:p-3.5';
const BTN = 'min-h-12 rounded-[10px] bg-accent px-4 py-2.5 font-bold text-white disabled:cursor-wait disabled:opacity-55';
const BTN_SECONDARY = 'min-h-12 rounded-[10px] border border-line bg-white px-4 py-2.5 font-bold text-ink disabled:cursor-wait disabled:opacity-55';

function Chart(): React.ReactElement {
  const max = 1100;
  const w = 640;
  const h = 160;
  const points = CHART_24H.map((v, i) => {
    const x = (i / (CHART_24H.length - 1)) * w;
    const y = h - (v / max) * h;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label="p95 latency over the last 24 hours, sample data">
      <polyline points={points} fill="none" stroke="#2563eb" strokeWidth="2.5" />
      <circle cx={w} cy={h - (CHART_24H[CHART_24H.length - 1] / max) * h} r="4" fill="#2563eb" />
    </svg>
  );
}

export default function App(): React.ReactElement {
  const [live, setLive] = useState<LiveStatus>('checking');
  const [activeStep, setActiveStep] = useState(1);
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set([1, 2]));
  const [lab, setLab] = useState<LabInput>({
    promptTokens: 2048,
    sharedPrefixPct: 72,
    outputSpread: 70,
    concurrency: 32,
    goal: 'latency',
  });
  const verdict = useMemo(() => recommend(lab), [lab]);

  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [chatError, setChatError] = useState('');
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);
  const [limitKind, setLimitKind] = useState<'daily' | 'rate' | ''>('');
  const askControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    checkLive(controller.signal)
      .then((isLive) => setLive(isLive ? 'live' : 'offline'))
      .catch(() => setLive('offline'));
    return () => {
      controller.abort();
      askControllerRef.current?.abort();
    };
  }, []);

  const ask = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || asking) return;
      setChatError('');
      setLimitKind('');
      setAsking(true);
      setMessages((prev) => [...prev, { role: 'user', text: q }]);
      setQuestion('');
      const controller = new AbortController();
      askControllerRef.current = controller;
      const context =
        `${PILOT_SYSTEM_PROMPT} Dashboard now: p95 ${SAMPLE_KPIS.p95Ms} ms, ` +
        `output ${SAMPLE_KPIS.tokPerSec} tok/s, GPU ${SAMPLE_KPIS.gpuUtilPct}%, cost $${SAMPLE_KPIS.costPer1k} per 1k tokens. ` +
        `Fleet: 3x H100 + 1x A10G. Question: ${q}`;
      try {
        let result = await askPilot(context, controller.signal);
        let attempts = 0;
        // 402 rate limit: wait the seconds the provider asked for, show a
        // countdown, and retry on our own — up to 3 retries total.
        while (!result.ok && result.retryable && attempts < 3 && !controller.signal.aborted) {
          attempts += 1;
          const wait = result.waitSeconds ?? DEFAULT_RATE_LIMIT_WAIT_SECONDS;
          setLimitKind('rate');
          setLive('limited');
          let remaining = wait;
          setRetryCountdown(remaining);
          let waited = true;
          while (remaining > 0) {
            const ok = await sleepWithSignal(1000, controller.signal);
            if (!ok) {
              waited = false;
              break;
            }
            remaining -= 1;
            setRetryCountdown(remaining);
          }
          setRetryCountdown(null);
          if (!waited || controller.signal.aborted) return;
          result = await askPilot(context, controller.signal);
        }
        if (controller.signal.aborted) return;
        if (result.ok) setLive('live');
        if (result.limited) {
          setLive('limited');
          setLimitKind(result.retryable ? 'rate' : 'daily');
        }
        const finalText =
          !result.ok && result.retryable && attempts >= 3
            ? `The model is still busy after 3 retries. It allows about one reply every ${result.waitSeconds ?? DEFAULT_RATE_LIMIT_WAIT_SECONDS} seconds. Your question is back in the box — tap Ask to resend. No answer was faked.`
            : result.text;
        setMessages((prev) => [...prev, { role: 'pilot', text: finalText, ms: result.ms }]);
        if (!result.ok) {
          // Never lose the question: put it back in the input on any failure.
          setQuestion(q);
          if (!result.limited) setChatError(result.text);
        }
      } catch {
        if (controller.signal.aborted) return;
        setLive('offline');
        setQuestion(q);
        setMessages((prev) => [
          ...prev,
          { role: 'pilot', text: 'Could not reach the model. Check your connection and try again. No answer was faked.' },
        ]);
      } finally {
        setRetryCountdown(null);
        setAsking(false);
      }
    },
    [asking],
  );

  const step = PIPELINE[activeStep - 1];
  const statusLabel =
    live === 'live'
      ? 'Live: openai-fast'
      : live === 'limited'
        ? limitKind === 'rate'
          ? 'Busy: one reply every ~45s'
          : 'Daily limit hit'
        : live === 'offline'
          ? 'Offline: model not listed'
          : 'Checking model…';
  const dotColor =
    live === 'live' ? 'bg-ok' : live === 'offline' ? 'bg-bad' : live === 'limited' ? 'bg-warn' : 'bg-slate-400';

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-3 pb-10 pt-4 sm:gap-3.5 sm:px-4 sm:pb-12 sm:pt-5">
      <header className="flex flex-nowrap items-center justify-between gap-2 sm:flex-wrap sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[19px] font-extrabold leading-tight tracking-tight sm:text-[22px]">
            LLMPilotIQ
          </div>
          <p className="mt-1 text-xs leading-snug text-muted sm:text-sm">
            Inference Performance Lab · Find the right configuration for every workload.
          </p>
        </div>
        <div
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-white px-2.5 py-1.5 text-xs font-semibold sm:px-3 sm:text-[13px]"
          aria-live="polite"
        >
          <span className={`h-[9px] w-[9px] rounded-full ${dotColor}`} />
          {statusLabel}
        </div>
      </header>

      <nav className="workspace-nav" aria-label="Primary navigation">
        <a className="nav-brand" href="#overview"><span className="brand-mark">L</span><span>LLMPilotIQ<small>INFERENCE PERFORMANCE LAB</small></span></a>
        <div className="nav-links"><a href="#overview">Overview</a><a href="#performance">Performance</a><a href="#pipeline">Workflow</a><a href="#optimizer">Optimizer lab</a><a href="#copilot">Ask Pilot</a></div>
        <span className="workspace-pill"><span className="workspace-dot" /> Workspace</span>
      </nav>

      <section id="copilot" className={CARD} aria-label="Ask Pilot">
        <h2 className="mb-1 text-[17px] font-bold">Ask Pilot — live model</h2>
        <p className="mb-3 text-sm text-muted">
          Model: {POLLINATIONS_MODEL} via Pollinations.ai. No API key, no sign-up. Status is live only when{' '}
          {POLLINATIONS_MODEL} is actually in the provider’s model list. About one reply every 45 seconds per
          network.
        </p>
        {live === 'offline' && (
          <div className="mt-2.5 rounded-[10px] border border-warn bg-warn-soft px-3 py-2.5 text-sm">
            The model is offline right now: {POLLINATIONS_MODEL} was not in the provider’s model list. Try again
            later. No answer will be faked.
          </div>
        )}
        {live === 'limited' && limitKind === 'rate' && (
          <div className="mt-2.5 rounded-[10px] border border-warn bg-warn-soft px-3 py-2.5 text-sm">
            The model is busy right now. It allows about one reply every 45 seconds. No answer was faked. Your
            question is back in the box — tap Ask to resend.
          </div>
        )}
        {live === 'limited' && limitKind !== 'rate' && (
          <div className="mt-2.5 rounded-[10px] border border-warn bg-warn-soft px-3 py-2.5 text-sm">
            The daily limit was hit. No answer was faked. Try again later.
          </div>
        )}
        <div className="my-3 flex max-h-[52dvh] flex-col gap-2.5 overflow-y-auto pr-0.5">
          {messages.length === 0 && (
            <p className="text-sm text-muted">Ask about the dashboard numbers, or what to test first.</p>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              className={`max-w-[96%] whitespace-pre-wrap rounded-xl border border-line px-3 py-2.5 text-sm ${
                m.role === 'pilot' ? 'self-start bg-accent-soft' : 'self-end bg-slate-100'
              }`}
            >
              <strong>{m.role === 'pilot' ? 'Pilot' : 'You'}:</strong> {m.text}
              {m.ms !== undefined && (
                <div className="mt-1.5 text-xs text-muted">
                  Reply in {m.ms} ms · {POLLINATIONS_MODEL}
                </div>
              )}
            </div>
          ))}
          {retryCountdown !== null && (
            <div className="max-w-[96%] self-start whitespace-pre-wrap rounded-xl border border-line bg-accent-soft px-3 py-2.5 text-sm">
              <strong>Pilot:</strong> Retrying in {retryCountdown}s…
            </div>
          )}
        </div>
        {chatError && (
          <div className="mt-2.5 rounded-[10px] border border-warn bg-warn-soft px-3 py-2.5 text-sm">{chatError}</div>
        )}
        <div className="flex items-stretch gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void ask(question);
            }}
            placeholder="Ask Pilot about this workload…"
            aria-label="Ask Pilot"
            className="min-h-12 min-w-0 flex-1 rounded-[10px] border border-line px-3 py-2.5 text-base"
          />
          <button
            type="button"
            className={`${BTN} min-w-16 shrink-0`}
            disabled={asking || live === 'offline'}
            onClick={() => void ask(question)}
          >
            {asking ? 'Asking…' : 'Ask'}
          </button>
        </div>
        <div className="mt-2.5 flex flex-col flex-wrap gap-2 sm:flex-row">
          {PRESET_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void ask(q)}
              disabled={asking || live === 'offline'}
              className="min-h-12 w-full rounded-[10px] border border-line bg-white p-3 text-left text-[13px] sm:min-h-0 sm:w-auto sm:rounded-full sm:px-2.5 sm:py-1.5 sm:text-xs"
            >
              {q}
            </button>
          ))}
        </div>
      </section>

      <section id="overview" aria-label="Key metrics">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="flex h-full flex-col rounded-[14px] border border-line bg-white p-2.5 sm:p-3.5">
            <div className="text-xs text-muted">p95 latency</div>
            <div className="mt-1 text-xl font-extrabold sm:text-[26px]">{SAMPLE_KPIS.p95Ms} ms</div>
            <div className="mt-0.5 text-xs text-muted">24h, sample fleet</div>
          </div>
          <div className="flex h-full flex-col rounded-[14px] border border-line bg-white p-2.5 sm:p-3.5">
            <div className="text-xs text-muted">Output</div>
            <div className="mt-1 text-xl font-extrabold sm:text-[26px]">{SAMPLE_KPIS.tokPerSec.toLocaleString()} tok/s</div>
            <div className="mt-0.5 text-xs text-muted">Across the fleet</div>
          </div>
          <div className="flex h-full flex-col rounded-[14px] border border-line bg-white p-2.5 sm:p-3.5">
            <div className="text-xs text-muted">GPU utilization</div>
            <div className="mt-1 text-xl font-extrabold sm:text-[26px]">{SAMPLE_KPIS.gpuUtilPct}%</div>
            <div className="mt-0.5 text-xs text-muted">Fleet average, 3× H100 + 1× A10G</div>
          </div>
          <div className="flex h-full flex-col rounded-[14px] border border-line bg-white p-2.5 sm:p-3.5">
            <div className="text-xs text-muted">Cost per 1k tokens</div>
            <div className="mt-1 text-xl font-extrabold sm:text-[26px]">${SAMPLE_KPIS.costPer1k.toFixed(2)}</div>
            <div className="mt-0.5 text-xs text-muted">Sample fleet rate</div>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">
          Sample fleet data for the dashboard. The only live data here is the model status and the Ask Pilot
          replies above.
        </p>
      </section>

      <div className="grid items-stretch gap-3.5 md:grid-cols-[1.4fr_1fr]">
        <section id="performance" className={CARD} aria-label="Performance">
          <h2 className="mb-1 text-[17px] font-bold">Performance, last 24h</h2>
          <p className="mb-3 text-sm text-muted">p95 latency in ms. Sample data.</p>
          <Chart />
        </section>

        <section className={CARD} aria-label="GPU fleet">
          <h2 className="mb-1 text-[17px] font-bold">GPU fleet</h2>
          <p className="mb-3 text-sm text-muted">3× H100 80GB + 1× A10G 24GB. Average 81.3%.</p>
          {GPU_FLEET.map((g) => (
            <div key={g.name} className="flex justify-between border-b border-line py-1.5 last:border-b-0">
              <span>
                {g.name} · {g.model}
              </span>
              <span>
                {g.utilPct}% · {g.tempC}°C ·{' '}
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${
                    g.status === 'Healthy' ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'
                  }`}
                >
                  {g.status}
                </span>
              </span>
            </div>
          ))}
        </section>
      </div>

      <section id="models" className={CARD} aria-label="Models">
        <h2 className="mb-1 text-[17px] font-bold">Models</h2>
        <p className="mb-3 text-sm text-muted">Simple table. Sample data.</p>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="border-b border-line px-1 py-2 text-left text-xs font-semibold text-muted">Model</th>
              <th className="border-b border-line px-1 py-2 text-left text-xs font-semibold text-muted">Engine</th>
              <th className="border-b border-line px-1 py-2 text-left text-xs font-semibold text-muted">p95</th>
              <th className="border-b border-line px-1 py-2 text-left text-xs font-semibold text-muted">Output</th>
              <th className="border-b border-line px-1 py-2 text-left text-xs font-semibold text-muted">Cost / 1k</th>
            </tr>
          </thead>
          <tbody>
            {MODELS.map((m) => (
              <tr key={m.name}>
                <td className="border-b border-line px-1 py-2 text-left">{m.name}</td>
                <td className="border-b border-line px-1 py-2 text-left">{m.engine}</td>
                <td className="border-b border-line px-1 py-2 text-left">{m.p95Ms} ms</td>
                <td className="border-b border-line px-1 py-2 text-left">{m.tokPerSec.toLocaleString()} tok/s</td>
                <td className="border-b border-line px-1 py-2 text-left">${m.costPer1k.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="mt-4 text-[15px] font-bold">Recommendations</h3>
        <ul className="my-2 pl-5">
          {RECOMMENDATIONS.map((r) => (
            <li key={r.title} className="mb-1.5">
              <strong>{r.title}:</strong> {r.detail}
            </li>
          ))}
        </ul>
      </section>

      <section id="pipeline" className={CARD} aria-label="Pipeline">
        <h2 className="mb-1 text-[17px] font-bold">Full process — 7 steps</h2>
        <p className="mb-3 text-sm text-muted">Tap a step to see its exit gate. A step is done only when its gate passes.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-7 sm:gap-3">
          {PIPELINE.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`rounded-xl border bg-white p-2 text-left text-ink sm:p-2.5 ${
                s.id === activeStep ? 'border-accent bg-accent-soft' : doneSteps.has(s.id) ? 'border-ok' : 'border-line'
              }`}
              onClick={() => setActiveStep(s.id)}
              aria-pressed={s.id === activeStep}
            >
              <div className="text-xs font-bold text-muted">
                Step {s.id} {doneSteps.has(s.id) ? '· done' : ''}
              </div>
              <div className="mt-0.5 text-[13px] font-bold sm:text-sm">{s.name}</div>
            </button>
          ))}
        </div>
        <div className="mt-3 rounded-[10px] bg-accent-soft p-3 text-sm">
          <strong>
            Step {step.id}: {step.name}
          </strong>
          <p className="my-1.5">{step.what}</p>
          <p className="m-0">
            <strong>Exit gate:</strong> {step.exitGate}
          </p>
          <button
            type="button"
            className={`${BTN_SECONDARY} mt-2.5`}
            onClick={() => setDoneSteps((prev) => new Set(prev).add(step.id))}
          >
            Mark exit gate passed
          </button>
        </div>
      </section>

      <section className={CARD} aria-label="Config options">
        <h2 className="mb-1 text-[17px] font-bold">Config options</h2>
        <p className="mb-3 text-sm text-muted">Plain config language only. Nothing here is a measured result from this prototype.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {CONFIG_OPTIONS.map((o) => (
            <article key={o.id} className="rounded-xl border border-line p-3.5">
              <h3 className="mb-1 text-[15px] font-bold">{o.name}</h3>
              <p className="my-1.5 text-sm text-muted">{o.what}</p>
              <p className="text-sm">
                <strong>Use when:</strong> {o.useWhen}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section id="optimizer" className={CARD} aria-label="Optimizer lab">
        <h2 className="mb-1 text-[17px] font-bold">Optimizer Lab</h2>
        <p className="mb-3 text-sm text-muted">Move the sliders. The verdict follows the config rules.</p>
        <div className="grid items-stretch gap-3.5 sm:grid-cols-2">
          <div>
            <div className="mb-3.5">
              <label className="flex justify-between text-[13px] font-semibold">
                <span>Prompt length</span>
                <span>{lab.promptTokens.toLocaleString()} tokens</span>
              </label>
              <input
                type="range"
                min={128}
                max={8192}
                step={128}
                value={lab.promptTokens}
                onChange={(e) => setLab({ ...lab, promptTokens: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="mb-3.5">
              <label className="flex justify-between text-[13px] font-semibold">
                <span>Shared start share</span>
                <span>{lab.sharedPrefixPct}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={lab.sharedPrefixPct}
                onChange={(e) => setLab({ ...lab, sharedPrefixPct: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="mb-3.5">
              <label className="flex justify-between text-[13px] font-semibold">
                <span>Output spread</span>
                <span>{lab.outputSpread}/100</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={lab.outputSpread}
                onChange={(e) => setLab({ ...lab, outputSpread: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="mb-3.5">
              <label className="flex justify-between text-[13px] font-semibold">
                <span>Peak load</span>
                <span>{lab.concurrency} requests</span>
              </label>
              <input
                type="range"
                min={1}
                max={128}
                value={lab.concurrency}
                onChange={(e) => setLab({ ...lab, concurrency: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="mb-3.5">
              <label htmlFor="goal" className="flex justify-between text-[13px] font-semibold">
                Goal
              </label>
              <select
                id="goal"
                value={lab.goal}
                onChange={(e) => setLab({ ...lab, goal: e.target.value as Goal })}
                className="w-full rounded-lg border border-line bg-white p-2"
              >
                <option value="latency">Lowest latency</option>
                <option value="throughput">Highest output</option>
                <option value="cost">Lowest cost</option>
              </select>
            </div>
          </div>
          <div className="rounded-xl bg-accent-soft p-3.5">
            <h3 className="mb-2 font-bold">{verdict.headline}</h3>
            <ul className="my-2 pl-5">
              {verdict.techniques.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {verdict.why.map((w) => (
              <p key={w} className="my-1.5 text-sm">
                {w}
              </p>
            ))}
            <p className="text-[13px] text-muted">{verdict.estimatedEffect}</p>
            <p className="text-sm">
              <strong>Config:</strong> {verdict.config.batching} · {verdict.config.prefill} · {verdict.config.cache} ·{' '}
              {verdict.config.quantization} · {verdict.config.decoding}
            </p>
          </div>
        </div>
        <h3 className="mt-4 text-[15px] font-bold">The typed function behind this verdict</h3>
        <div
          className="max-w-full overflow-x-auto rounded-[10px] bg-ink"
          style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x' }}
        >
          <pre className="w-max min-w-full whitespace-pre p-3 text-xs leading-relaxed text-[#e8f0fe]">
            {RECOMMEND_SNIPPET}
          </pre>
        </div>
        <p className="text-[13px] text-muted">
          Full source: <code>src/lib/recommend.ts</code> — <code>recommend(input: LabInput): LabVerdict</code>.
        </p>
      </section>

      <footer className="mt-6 text-[13px] text-muted">
        LLMPilotIQ 0.1.0 · Inference Performance Lab · No billing · Verdicts are rule-based estimates,
        not measured benchmarks. Dashboard KPIs are sample fleet data.
      </footer>
    </div>
  );
}
