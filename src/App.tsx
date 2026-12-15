import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, Goal, LabInput, LiveStatus } from './lib/types';
import { PIPELINE } from './lib/pipeline';
import { CONFIG_OPTIONS } from './lib/configOptions';
import { PILOT_SYSTEM_PROMPT } from './lib/researchBackground';
import { recommend } from './lib/recommend';
import { askPilot, checkLive, DEFAULT_RATE_LIMIT_WAIT_SECONDS, POLLINATIONS_MODEL } from './lib/pollinations';
import { CHART_24H, GPU_FLEET, MODELS, PRESET_QUESTIONS, RECOMMENDATIONS, SAMPLE_KPIS } from './lib/sampleData';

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

const CARD =
  'rise rounded-[26px] border border-white/70 bg-white p-4 shadow-[0_22px_48px_-22px_rgba(36,91,255,0.35)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_28px_56px_-22px_rgba(36,91,255,0.45)] sm:p-5';
const BTN =
  'min-h-12 rounded-full bg-gradient-to-r from-red to-[#ff4d4d] px-5 py-2.5 font-bold text-white shadow-[0_14px_30px_-12px_rgba(225,29,46,0.7)] transition hover:-translate-y-0.5 active:scale-[0.98] disabled:cursor-wait disabled:opacity-55';
const BTN_SECONDARY =
  'min-h-12 rounded-full border border-line bg-white px-5 py-2.5 font-bold text-ink transition hover:-translate-y-0.5 hover:border-ink active:scale-[0.98] disabled:cursor-wait disabled:opacity-55';
const LABEL = 'text-[11px] font-bold uppercase tracking-[0.14em] text-muted';
const H2 = 'text-xl font-extrabold tracking-tight sm:text-2xl';

/** Ease-out count-up, like the reference loop. Animates on mount and on change. */
function useCountUp(target: number, durationMs = 1100): number {
  const [value, setValue] = useState(0);
  const fromRef = useRef(0);
  useEffect(() => {
    const from = fromRef.current;
    if (from === target) {
      setValue(target);
      return;
    }
    let raf = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (target - from) * eased;
      fromRef.current = current;
      setValue(current);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return value;
}

/** Thick progress ring with a huge center number. */
function Ring({ pct }: { pct: number }): React.ReactElement {
  const shown = useCountUp(pct, 750);
  const r = 62;
  const circumference = 2 * Math.PI * r;
  return (
    <div className="relative h-[150px] w-[150px] shrink-0" role="img" aria-label={`Shared start ${pct}%`}>
      <svg viewBox="0 0 150 150" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#245bff" />
            <stop offset="100%" stopColor="#e11d2e" />
          </linearGradient>
        </defs>
        <circle cx="75" cy="75" r={r} fill="none" stroke="#e4ebff" strokeWidth="15" />
        <circle
          cx="75"
          cy="75"
          r={r}
          fill="none"
          stroke="url(#ring-grad)"
          strokeWidth="15"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(100, Math.max(0, shown)) / 100)}
          className="ring-arc"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-[38px] font-extrabold leading-none tracking-tight text-accent">{Math.round(shown)}%</div>
        <div className={LABEL}>Shared start</div>
      </div>
      <div className="absolute -left-3 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-ink shadow-lg">
        <LogoMark className="h-8 w-8" />
      </div>
    </div>
  );
}

function Chart(): React.ReactElement {
  const min = 700;
  const max = 1100;
  const w = 640;
  const h = 190;
  const left = 44;
  const right = 12;
  const top = 18;
  const bottom = 26;
  const plotW = w - left - right;
  const plotH = h - top - bottom;
  const x = (i: number) => left + (i / (CHART_24H.length - 1)) * plotW;
  const y = (v: number) => top + (1 - (v - min) / (max - min)) * plotH;
  const points = CHART_24H.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const peak = Math.max(...CHART_24H);
  const peakIdx = CHART_24H.indexOf(peak);
  const latest = CHART_24H[CHART_24H.length - 1];
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      role="img"
      aria-label={`p95 latency over the last 24 hours, sample data. Peak ${peak} milliseconds, latest ${latest} milliseconds.`}
    >
      {[700, 900, 1100].map((tick) => (
        <g key={tick}>
          <line x1={left} x2={w - right} y1={y(tick)} y2={y(tick)} stroke="#e3e7f0" strokeWidth="1" />
          <text x={left - 6} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="#6e7482">
            {tick}
          </text>
        </g>
      ))}
      <polyline points={points} fill="none" stroke="#245bff" strokeWidth="3" strokeLinecap="round" pathLength={1} className="draw-line" />
      <circle cx={x(peakIdx)} cy={y(peak)} r="4" fill="#e11d2e" />
      <text x={x(peakIdx)} y={y(peak) - 8} textAnchor="middle" fontSize="11" fontWeight="700" fill="#e11d2e">
        Peak {peak} ms
      </text>
      <circle cx={x(CHART_24H.length - 1)} cy={y(latest)} r="4" fill="#245bff" />
      <text x={w - right} y={y(latest) - 8} textAnchor="end" fontSize="11" fontWeight="700" fill="#245bff">
        Now {latest} ms
      </text>
      <text x={left} y={h - 6} fontSize="11" fill="#6e7482">24h ago</text>
      <text x={left + plotW / 2} y={h - 6} textAnchor="middle" fontSize="11" fill="#6e7482">12h ago</text>
      <text x={w - right} y={h - 6} textAnchor="end" fontSize="11" fill="#6e7482">Now</text>
    </svg>
  );
}

/** Logo from the user's sparkle sketch: one big 4-point star, two small. */
function LogoMark({ className = 'h-10 w-10' }: { className?: string }): React.ReactElement {
  const star = 'M50 0C55 34 66 45 100 50 66 55 55 66 50 100 45 66 34 55 0 50 34 45 45 34 50 0Z';
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label="LLMPilotIQ logo">
      <g fill="none" stroke="#e11d2e" strokeWidth="5.5" strokeLinejoin="round">
        <path transform="translate(15 19) scale(0.72)" d={star} />
        <path transform="translate(68 6) scale(0.29)" d={star} />
        <path transform="translate(4 68) scale(0.25)" d={star} />
      </g>
    </svg>
  );
}

const DEFAULT_LAB: LabInput = {
  promptTokens: 2048,
  sharedPrefixPct: 72,
  outputSpread: 70,
  concurrency: 32,
  goal: 'latency',
};
const LAB_KEY = 'llmpilotiq:lab';
const PIPELINE_KEY = 'llmpilotiq:pipeline';

function loadLab(): LabInput {
  try {
    const raw = localStorage.getItem(LAB_KEY);
    if (!raw) return DEFAULT_LAB;
    const v = JSON.parse(raw) as Partial<LabInput>;
    const num = (n: unknown, lo: number, hi: number, fallback: number) =>
      typeof n === 'number' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
    return {
      promptTokens: num(v.promptTokens, 128, 8192, DEFAULT_LAB.promptTokens),
      sharedPrefixPct: num(v.sharedPrefixPct, 0, 100, DEFAULT_LAB.sharedPrefixPct),
      outputSpread: num(v.outputSpread, 0, 100, DEFAULT_LAB.outputSpread),
      concurrency: num(v.concurrency, 1, 128, DEFAULT_LAB.concurrency),
      goal: v.goal === 'throughput' || v.goal === 'cost' ? v.goal : 'latency',
    };
  } catch {
    return DEFAULT_LAB;
  }
}

function loadPipeline(): { activeStep: number; doneSteps: Set<number> } {
  try {
    const raw = localStorage.getItem(PIPELINE_KEY);
    if (!raw) return { activeStep: 1, doneSteps: new Set() };
    const v = JSON.parse(raw) as { activeStep?: unknown; doneSteps?: unknown };
    const valid = (n: unknown): n is number =>
      typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= PIPELINE.length;
    return {
      activeStep: valid(v.activeStep) ? v.activeStep : 1,
      doneSteps: new Set(Array.isArray(v.doneSteps) ? v.doneSteps.filter(valid) : []),
    };
  } catch {
    return { activeStep: 1, doneSteps: new Set() };
  }
}

export default function App(): React.ReactElement {
  const [live, setLive] = useState<LiveStatus>('checking');
  const [pipelineState] = useState(loadPipeline);
  const [activeStep, setActiveStep] = useState(pipelineState.activeStep);
  const [doneSteps, setDoneSteps] = useState<Set<number>>(pipelineState.doneSteps);
  const [lab, setLab] = useState<LabInput>(loadLab);
  const verdict = useMemo(() => recommend(lab), [lab]);
  const heroP95 = useCountUp(SAMPLE_KPIS.p95Ms);

  useEffect(() => {
    try {
      localStorage.setItem(LAB_KEY, JSON.stringify(lab));
    } catch {
      // Storage can be unavailable; the lab still works for this visit.
    }
  }, [lab]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PIPELINE_KEY,
        JSON.stringify({ activeStep, doneSteps: [...doneSteps] }),
      );
    } catch {
      // Storage can be unavailable; progress still works for this visit.
    }
  }, [activeStep, doneSteps]);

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
        `${PILOT_SYSTEM_PROMPT} Sample dashboard (not the user's fleet): p95 ${SAMPLE_KPIS.p95Ms} ms, ` +
        `output ${SAMPLE_KPIS.tokPerSec} tok/s, GPU ${SAMPLE_KPIS.gpuUtilPct}%, cost $${SAMPLE_KPIS.costPer1k} per 1k tokens. ` +
        `Fleet: 3x H100 + 1x A10G. ` +
        `User's Optimizer Lab now: prompt ${lab.promptTokens} tokens, shared start ${lab.sharedPrefixPct}%, ` +
        `output spread ${lab.outputSpread}/100, peak load ${lab.concurrency} requests, goal ${lab.goal}. ` +
        `Lab verdict: ${verdict.headline} Techniques: ${verdict.techniques.join(', ')}. ` +
        `Config: ${verdict.config.batching}; ${verdict.config.prefill}; ${verdict.config.cache}; ` +
        `${verdict.config.quantization}; ${verdict.config.decoding}. ` +
        `Stay consistent with this verdict unless you explain why not. Question: ${q}`;
      try {
        let result = await askPilot(context, controller.signal);
        let attempts = 0;
        // 402 rate limit: wait the seconds the provider asked for, show a
        // countdown, and retry on our own — up to 5 retries total.
        while (!result.ok && result.retryable && attempts < 5 && !controller.signal.aborted) {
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
          setChatError('');
        } else {
          // Final state is not a limit: never show busy + error together.
          setLimitKind('');
        }
        const finalText =
          !result.ok && result.retryable && attempts >= 5
            ? `The model is still busy after 5 retries. It allows about one reply every ${result.waitSeconds ?? DEFAULT_RATE_LIMIT_WAIT_SECONDS} seconds. Your question is back in the box — tap Ask to resend. No answer was faked.`
            : result.text;
        if (result.ok) {
          setMessages((prev) => [...prev, { role: 'pilot', text: finalText, ms: result.ms }]);
        } else {
          // One error banner only — no duplicate pilot bubble.
          // Never lose the question: put it back in the input on any failure.
          setQuestion(q);
          if (!result.limited) setChatError(finalText);
        }
      } catch {
        if (controller.signal.aborted) return;
        setLive('offline');
        setQuestion(q);
        setChatError('Could not reach the model. Check your connection and try again. No answer was faked.');
      } finally {
        setRetryCountdown(null);
        setAsking(false);
      }
    },
    [asking, lab, verdict],
  );

  const step = PIPELINE[activeStep - 1];
  const statusLabel =
    live === 'live'
      ? 'Live'
      : live === 'limited'
        ? limitKind === 'rate'
          ? 'Busy · ~45s'
          : 'Daily limit'
        : live === 'offline'
          ? 'Offline'
          : 'Checking…';
  const dotColor =
    live === 'live' ? 'bg-[#7fa6ff]' : live === 'offline' ? 'bg-bad' : live === 'limited' ? 'bg-warn' : 'bg-slate-400';

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-3.5 px-3 pb-10 pt-3.5 sm:gap-4 sm:px-4 sm:pb-12 sm:pt-4">
      <header className="grid gap-3.5 sm:gap-4 md:grid-cols-[1.65fr_1fr]">
        <div className="rise relative overflow-hidden rounded-[28px] bg-ink p-5 text-white shadow-[0_26px_54px_-24px_rgba(11,11,14,0.65)] sm:p-7">
          <div className="dot-sphere pointer-events-none absolute -right-10 -top-12 h-52 w-52 rounded-full opacity-70" />
          <div className="pointer-events-none absolute -bottom-16 right-24 h-36 w-36 rounded-full bg-accent/35 blur-2xl" />
          <div className="relative">
            <div className="flex items-center gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] border border-white/15 bg-white/5 shadow-[0_16px_36px_-16px_rgba(225,29,46,0.8)]">
                <LogoMark className="h-11 w-11" />
              </span>
              <span className="text-sm font-extrabold uppercase tracking-[0.22em]">
                LLM<span className="text-red">Pilot</span>IQ
              </span>
            </div>
            <h1 className="mt-3 text-4xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl">
              Speed &amp; cost
              <span className="block text-[#8fb0ff]">helper</span>
            </h1>
            <p className="mt-2.5 text-sm font-medium text-gray-300">Best config. Lowest cost.</p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <a href="#optimizer-lab" className={`${BTN} inline-flex items-center text-white no-underline`}>
                Start: tune my workload
              </a>
              <span
                className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-2 text-xs font-bold text-white"
                aria-live="polite"
              >
                <span className={`h-[9px] w-[9px] rounded-full ${dotColor}`} />
                {statusLabel}
              </span>
            </div>
          </div>
        </div>
        <div
          className="rise relative flex min-h-[190px] flex-col justify-between overflow-hidden rounded-[28px] bg-gradient-to-br from-accent via-[#3d74ff] to-[#7fa6ff] p-5 text-white shadow-[0_26px_54px_-24px_rgba(36,91,255,0.75)] sm:p-6"
          style={{ animationDelay: '90ms' }}
        >
          <div className="dot-sphere pointer-events-none absolute -bottom-14 -right-10 h-48 w-48 rounded-full opacity-60" />
          <div className="relative text-[11px] font-bold uppercase tracking-[0.14em] text-white/85">
            p95 latency · Sample
          </div>
          <div className="relative">
            <div className="text-6xl font-light leading-none tracking-tight sm:text-7xl">
              {Math.round(heroP95)}
              <span className="ml-1.5 text-2xl font-semibold">ms</span>
            </div>
            <div className="mt-2.5 inline-flex rounded-full bg-black px-3 py-1 text-xs font-bold">
              Output {SAMPLE_KPIS.tokPerSec.toLocaleString()} tok/s
            </div>
          </div>
        </div>
      </header>

      <section id="optimizer-lab" className={`${CARD} scroll-mt-4`} style={{ animationDelay: '160ms' }} aria-label="Optimizer lab">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className={LABEL}>Optimizer</div>
            <h2 className={H2}>Lab</h2>
          </div>
          <button
            type="button"
            className="min-h-11 rounded-full bg-gray-100 px-4 py-2 text-sm font-bold text-ink transition hover:bg-ink hover:text-white active:scale-[0.98]"
            onClick={() => setLab(DEFAULT_LAB)}
          >
            Reset lab
          </button>
        </div>
        <div className="grid items-stretch gap-5 lg:grid-cols-[1fr_1.15fr]">
          <div>
            <div className="mb-3.5">
              <label htmlFor="prompt-length" className="flex items-baseline justify-between text-sm font-bold">
                <span>Prompt length</span>
                <span>{lab.promptTokens.toLocaleString()} tokens</span>
              </label>
              <input
                id="prompt-length"
                aria-valuetext={`${lab.promptTokens.toLocaleString()} tokens`}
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
              <label htmlFor="shared-start" className="flex items-baseline justify-between text-sm font-bold">
                <span>Shared start share</span>
                <span>{lab.sharedPrefixPct}%</span>
              </label>
              <input
                id="shared-start"
                aria-valuetext={`${lab.sharedPrefixPct}%`}
                type="range"
                min={0}
                max={100}
                value={lab.sharedPrefixPct}
                onChange={(e) => setLab({ ...lab, sharedPrefixPct: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="mb-3.5">
              <label htmlFor="output-spread" className="flex items-baseline justify-between text-sm font-bold">
                <span>Output spread</span>
                <span>{lab.outputSpread}/100</span>
              </label>
              <input
                id="output-spread"
                aria-valuetext={`${lab.outputSpread} out of 100`}
                type="range"
                min={0}
                max={100}
                value={lab.outputSpread}
                onChange={(e) => setLab({ ...lab, outputSpread: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="mb-3.5">
              <label htmlFor="peak-load" className="flex items-baseline justify-between text-sm font-bold">
                <span>Peak load</span>
                <span>{lab.concurrency} requests</span>
              </label>
              <input
                id="peak-load"
                aria-valuetext={`${lab.concurrency} requests`}
                type="range"
                min={1}
                max={128}
                value={lab.concurrency}
                onChange={(e) => setLab({ ...lab, concurrency: Number(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="mb-3.5">
              <label htmlFor="goal" className="flex items-baseline justify-between text-sm font-bold">
                Goal
              </label>
              <select
                id="goal"
                value={lab.goal}
                onChange={(e) => setLab({ ...lab, goal: e.target.value as Goal })}
                className="min-h-12 w-full rounded-full border border-line bg-gray-50 px-4 py-2 font-semibold"
              >
                <option value="latency">Lowest latency</option>
                <option value="throughput">Highest output</option>
                <option value="cost">Lowest cost</option>
              </select>
            </div>
          </div>
          <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-accent-soft via-white to-red-soft/60 p-4 sm:p-5">
            <span className="absolute right-5 top-4 inline-flex rotate-2 items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-xs font-extrabold text-white shadow-lg">
              ⚡ Estimate
            </span>
            <div className="flex flex-wrap items-center gap-4 sm:flex-nowrap">
              <Ring pct={lab.sharedPrefixPct} />
              <div className="min-w-0">
                <div className={LABEL}>Start with</div>
                <h3 className="mt-1 text-2xl font-extrabold leading-tight tracking-tight">
                  {verdict.techniques[1] ?? verdict.techniques[0]}
                </h3>
                <p className="mt-1 text-sm font-medium text-muted">
                  {lab.goal === 'latency' ? 'Lowest latency' : lab.goal === 'cost' ? 'Lowest cost' : 'Highest output'} ·{' '}
                  {lab.concurrency} at peak
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {verdict.techniques.map((t, i) => (
                    <span
                      key={t}
                      className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                        i % 3 === 0
                          ? 'bg-ink text-white'
                          : i % 3 === 1
                            ? 'bg-accent text-white'
                            : 'bg-white text-ink shadow-sm'
                      }`}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Config">
              {[verdict.config.batching, verdict.config.prefill, verdict.config.cache, verdict.config.quantization, verdict.config.decoding].map(
                (c) => (
                  <span key={c} className="rounded-full border border-line bg-white/85 px-3 py-1.5 text-xs font-semibold">
                    {c}
                  </span>
                ),
              )}
            </div>
            <p className="mt-3 text-xs font-semibold text-muted">Estimate only. Replay to verify.</p>
          </div>
        </div>
      </section>


      <section className={`${CARD} bg-gradient-to-br from-accent-soft to-white`} style={{ animationDelay: '220ms' }} aria-label="Ask Pilot">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-ink">
              <LogoMark className="h-9 w-9" />
            </span>
            <div>
              <div className={LABEL}>Live chat</div>
              <h2 className={H2}>Ask Pilot</h2>
            </div>
          </div>
          <span className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-bold text-white">
            {POLLINATIONS_MODEL} · ~45s/reply
          </span>
        </div>
        {live === 'offline' && (
          <div className="mt-2.5 rounded-[18px] border border-red/25 bg-red-soft px-4 py-3 text-sm font-medium">
            Offline. Try again later. No fake answers.
          </div>
        )}
        {live === 'limited' && limitKind === 'rate' && (
          <div className="mt-2.5 rounded-[18px] border border-red/25 bg-red-soft px-4 py-3 text-sm font-medium">
            Busy. Your question is back in the box. Tap Ask to resend.
          </div>
        )}
        {live === 'limited' && limitKind !== 'rate' && (
          <div className="mt-2.5 rounded-[18px] border border-red/25 bg-red-soft px-4 py-3 text-sm font-medium">
            Daily limit hit. Try again later.
          </div>
        )}
        <div className="my-3 flex max-h-[52dvh] flex-col gap-2.5 overflow-y-auto pr-0.5">
          {messages.length === 0 && (
            <p className="text-sm font-medium text-muted">What should you test first?</p>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              className={`rise max-w-[92%] whitespace-pre-wrap rounded-[22px] px-4 py-3 text-sm shadow-sm ${
                m.role === 'pilot' ? 'self-start rounded-bl-md bg-white' : 'self-end rounded-br-md bg-ink text-white'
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
            <div className="max-w-[92%] self-start whitespace-pre-wrap rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-sm shadow-sm">
              <strong>Pilot:</strong> Retrying in {retryCountdown}s…
            </div>
          )}
        </div>
        {chatError && (
          <div className="mt-2.5 rounded-[18px] border border-red/25 bg-red-soft px-4 py-3 text-sm font-medium">{chatError}</div>
        )}
        <div className="flex items-stretch gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void ask(question);
            }}
            placeholder="Ask Pilot…"
            aria-label="Ask Pilot"
            className="min-h-12 min-w-0 flex-1 rounded-full border border-line bg-white px-5 py-2.5 text-base shadow-inner"
          />
          <button
            type="button"
            className={`${BTN} min-w-20 shrink-0 bg-ink bg-none shadow-none`}
            disabled={asking || live === 'offline'}
            onClick={() => void ask(question)}
          >
            {asking ? 'Asking…' : 'Ask'}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {PRESET_QUESTIONS.map((q, qi) => (
            <button
              key={q}
              type="button"
              onClick={() => void ask(q)}
              disabled={asking || live === 'offline'}
              aria-label={q}
              className="min-h-12 rounded-full border border-line bg-white px-4 py-2 text-left text-[13px] font-bold transition hover:-translate-y-0.5 hover:border-ink active:scale-[0.98] disabled:opacity-55"
            >
              {['Why 842 ms?', 'Shared prompt?', 'Split prompts?'][qi] ?? q}
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Key metrics" className="rise" style={{ animationDelay: '280ms' }}>
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {[
            { label: 'p95 latency', value: `${SAMPLE_KPIS.p95Ms} ms`, cls: 'bg-white text-ink', sub: 'text-muted' },
            { label: 'Output', value: `${SAMPLE_KPIS.tokPerSec.toLocaleString()} tok/s`, cls: 'bg-ink text-white', sub: 'text-gray-400' },
            { label: 'GPU use', value: `${SAMPLE_KPIS.gpuUtilPct}%`, cls: 'bg-gradient-to-br from-accent to-[#7fa6ff] text-white', sub: 'text-white/80' },
            { label: 'Cost / 1k', value: `$${SAMPLE_KPIS.costPer1k.toFixed(2)}`, cls: 'bg-gradient-to-br from-red to-[#ff4d4d] text-white', sub: 'text-white/85' },
          ].map((k) => (
            <div
              key={k.label}
              className={`flex min-h-[132px] flex-col justify-between rounded-[26px] p-4 shadow-[0_22px_48px_-24px_rgba(11,11,14,0.45)] transition duration-300 hover:-translate-y-1 sm:p-5 ${k.cls}`}
            >
              <div className={`text-[11px] font-bold uppercase tracking-[0.14em] ${k.sub}`}>{k.label}</div>
              <div>
                <div className="text-[28px] font-extrabold leading-none tracking-tight sm:text-4xl">{k.value}</div>
                <div className={`mt-1.5 text-xs font-semibold ${k.sub}`}>Sample</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid items-stretch gap-3.5 sm:gap-4 md:grid-cols-[1.45fr_1fr]">
        <section className={CARD} style={{ animationDelay: '340ms' }} aria-label="Performance">
          <div className={LABEL}>Last 24h · Sample</div>
          <h2 className={`${H2} mb-3`}>p95 latency</h2>
          <Chart />
        </section>

        <section
          className="rise relative overflow-hidden rounded-[26px] bg-ink p-4 text-white shadow-[0_26px_54px_-24px_rgba(11,11,14,0.7)] transition duration-300 hover:-translate-y-0.5 sm:p-5"
          style={{ animationDelay: '400ms' }}
          aria-label="GPU fleet"
        >
          <div className="dot-sphere pointer-events-none absolute -right-12 -top-14 h-44 w-44 rounded-full opacity-50" />
          <div className="relative">
            <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-400">GPU fleet · Sample</div>
            <div className="mb-4 mt-1 flex items-baseline gap-2">
              <span className="text-5xl font-light tracking-tight">81.3%</span>
              <span className="text-sm font-semibold text-gray-400">avg use</span>
            </div>
            <div className="flex flex-col gap-3">
              {GPU_FLEET.map((g) => (
                <div key={g.name}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                    <span className="font-bold">
                      {g.name} <span className="font-medium text-gray-400">{g.model}</span>
                    </span>
                    <span className="flex items-center gap-2 font-semibold">
                      {g.utilPct}% · {g.tempC}°C
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                          g.status === 'Healthy' ? 'bg-accent text-white' : 'bg-red text-white'
                        }`}
                      >
                        {g.status}
                      </span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        g.status === 'Healthy' ? 'bg-gradient-to-r from-accent to-[#7fa6ff]' : 'bg-red'
                      }`}
                      style={{ width: `${g.utilPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className={CARD} style={{ animationDelay: '460ms' }} aria-label="Models">
        <div className={LABEL}>Models · Sample</div>
        <h2 className={`${H2} mb-4`}>Compare</h2>
        <div className="grid gap-3.5 sm:grid-cols-3">
          {MODELS.map((m, i) => (
            <article
              key={m.name}
              className={`rounded-[24px] p-4 transition duration-300 hover:-translate-y-1 ${
                i === 0
                  ? 'bg-gradient-to-br from-accent to-[#7fa6ff] text-white'
                  : i === 1
                    ? 'bg-ink text-white'
                    : 'bg-gray-100 text-ink'
              }`}
            >
              <div className="text-sm font-extrabold">{m.name}</div>
              <div className="mt-3 text-4xl font-light tracking-tight">
                {m.p95Ms}
                <span className="ml-1 text-base font-semibold">ms</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-bold">
                <span className={`rounded-full px-2.5 py-1 ${i === 2 ? 'bg-white' : 'bg-white/20'}`}>
                  {m.tokPerSec.toLocaleString()} tok/s
                </span>
                <span className={`rounded-full px-2.5 py-1 ${i === 2 ? 'bg-red text-white' : 'bg-red text-white'}`}>
                  ${m.costPer1k.toFixed(2)} / 1k
                </span>
              </div>
            </article>
          ))}
        </div>
        <h3 className="mb-2.5 mt-5 text-base font-extrabold tracking-tight">Try first</h3>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {RECOMMENDATIONS.map((r, i) => (
            <div key={r.title} className="rounded-[20px] border border-line bg-white p-3.5">
              <span
                className={`mb-2 inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold text-white ${
                  i === 0 ? 'bg-red' : i === 1 ? 'bg-accent' : 'bg-ink'
                }`}
              >
                {i + 1}
              </span>
              <div className="text-sm font-extrabold leading-snug">{r.title}</div>
              <p className="mt-1 text-[13px] leading-snug text-muted">{r.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={CARD} style={{ animationDelay: '520ms' }} aria-label="Pipeline">
        <div className={LABEL}>Process</div>
        <h2 className={`${H2} mb-4`}>7 steps</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-7 sm:gap-3">
          {PIPELINE.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`min-h-[76px] rounded-[22px] border p-3 text-left transition duration-300 hover:-translate-y-0.5 active:scale-[0.98] ${
                s.id === activeStep
                  ? 'border-transparent bg-gradient-to-br from-accent to-[#7fa6ff] text-white shadow-[0_18px_36px_-18px_rgba(36,91,255,0.8)]'
                  : doneSteps.has(s.id)
                    ? 'border-transparent bg-ink text-white'
                    : 'border-line bg-gray-50 text-ink'
              }`}
              onClick={() => setActiveStep(s.id)}
              aria-pressed={s.id === activeStep}
            >
              <div className={`text-[11px] font-extrabold uppercase tracking-[0.12em] ${s.id === activeStep || doneSteps.has(s.id) ? 'text-white/80' : 'text-muted'}`}>
                Step {s.id} {doneSteps.has(s.id) ? '· done' : ''}
              </div>
              <div className="mt-0.5 text-[13px] font-bold sm:text-sm">{s.name}</div>
            </button>
          ))}
        </div>
        <div className="mt-3.5 rounded-[22px] bg-gradient-to-br from-accent-soft to-white p-4 text-sm">
          <strong>
            Step {step.id}: {step.name}
          </strong>
          <p className="my-1.5">{step.what}</p>
          <p className="m-0">
            <strong>Exit gate:</strong> {step.exitGate}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              className={BTN_SECONDARY}
              aria-pressed={doneSteps.has(step.id)}
              onClick={() =>
                setDoneSteps((prev) => {
                  const next = new Set(prev);
                  if (next.has(step.id)) next.delete(step.id);
                  else next.add(step.id);
                  return next;
                })
              }
            >
              {doneSteps.has(step.id) ? 'Undo: exit gate not passed' : 'Mark exit gate passed'}
            </button>
            {doneSteps.size > 0 && (
              <button
                type="button"
                className={BTN_SECONDARY}
                onClick={() => {
                  setDoneSteps(new Set());
                  setActiveStep(1);
                }}
              >
                Reset progress
              </button>
            )}
          </div>
        </div>
      </section>

      <section className={CARD} style={{ animationDelay: '580ms' }} aria-label="Config options">
        <div className={LABEL}>Options</div>
        <h2 className={`${H2} mb-4`}>Config</h2>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {CONFIG_OPTIONS.map((o) => (
            <article
              key={o.id}
              className="rounded-[24px] bg-gray-50 p-4 transition duration-300 hover:-translate-y-1 hover:bg-accent-soft"
            >
              <span className="mb-3 block h-2.5 w-10 rounded-full bg-gradient-to-r from-accent to-red" />
              <h3 className="text-base font-extrabold tracking-tight">{o.name}</h3>
              <p className="mt-1.5 text-sm leading-snug text-muted">{o.what}</p>
              <p className="mt-2.5 inline-flex rounded-full bg-white px-3 py-1 text-xs font-bold shadow-sm">
                {o.useWhen}
              </p>
            </article>
          ))}
        </div>
      </section>

      <footer
        className="rise flex items-center justify-center gap-2 pb-2 pt-2 text-xs font-semibold text-muted"
        style={{ animationDelay: '640ms' }}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-ink">
          <LogoMark className="h-5 w-5" />
        </span>
        LLMPilotIQ · Estimates, not benchmarks · Sample fleet
      </footer>
    </div>
  );
}
