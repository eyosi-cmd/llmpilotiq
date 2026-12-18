import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, Goal, LabInput } from './lib/types';
import { PIPELINE } from './lib/pipeline';
import { CONFIG_OPTIONS } from './lib/configOptions';
import { recommend } from './lib/recommend';
import { askPilot, checkPilot, MAX_QUESTION_LENGTH } from './lib/askPilot';
import { CHART_24H, GPU_FLEET, MODELS, PRESET_QUESTIONS, SAMPLE_KPIS } from './lib/sampleData';

const CARD =
  'rise rounded-[26px] border border-white/70 bg-white p-4 shadow-[0_22px_48px_-22px_rgba(36,91,255,0.35)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_28px_56px_-22px_rgba(36,91,255,0.45)] sm:p-5';
const BTN =
  'min-h-12 rounded-full bg-gradient-to-r from-red to-[#ff4d4d] px-5 py-2.5 font-bold text-white shadow-[0_14px_30px_-12px_rgba(225,29,46,0.7)] transition hover:-translate-y-0.5 active:scale-[0.98] disabled:cursor-wait disabled:opacity-55';
const BTN_SECONDARY =
  'min-h-12 rounded-full border border-line bg-white px-5 py-2.5 font-bold text-ink transition hover:-translate-y-0.5 hover:border-ink active:scale-[0.98] disabled:cursor-wait disabled:opacity-55';
const LABEL = 'text-[11px] font-bold uppercase tracking-[0.14em] text-muted';
const H2 = 'text-xl font-extrabold tracking-tight sm:text-2xl';

/** Thick progress ring with a huge center number. */
function Ring({ pct }: { pct: number }): React.ReactElement {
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
          strokeDashoffset={circumference * (1 - pct / 100)}
          className="ring-arc"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-[38px] font-extrabold leading-none tracking-tight text-accent">{pct}%</div>
        <div className={LABEL}>Shared start</div>
      </div>
      <div className="absolute -left-3 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-ink shadow-lg">
        <LogoMark className="h-8 w-8" />
      </div>
    </div>
  );
}

function Chart(): React.ReactElement {
  const min = Math.floor(Math.min(...CHART_24H) / 100) * 100 - 100;
  const max = Math.ceil(Math.max(...CHART_24H) / 100) * 100;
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
    <>
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      role="img"
      aria-label={`Illustrative p95 latency for ${CHART_24H.length} example hours, not measured. Peak ${peak} milliseconds, final hour ${latest} milliseconds.`}
    >
      {[min, (min + max) / 2, max].map((tick) => (
        <g key={tick}>
          <line x1={left} x2={w - right} y1={y(tick)} y2={y(tick)} stroke="#e3e7f0" strokeWidth="1" />
          <text x={left - 6} y={y(tick) + 4} textAnchor="end" fontSize="15" fill="#6e7482">
            {tick}
          </text>
        </g>
      ))}
      <polyline points={points} fill="none" stroke="#245bff" strokeWidth="3" strokeLinecap="round" pathLength={1} className="draw-line" />
      <circle cx={x(peakIdx)} cy={y(peak)} r="4" fill="#e11d2e" />
      <circle cx={x(CHART_24H.length - 1)} cy={y(latest)} r="4" fill="#245bff" />
      <text x={left} y={h - 6} fontSize="15" fill="#6e7482">Hour 1</text>
      <text x={x(11)} y={h - 6} textAnchor="middle" fontSize="15" fill="#6e7482">Hour 12</text>
      <text x={w - right} y={h - 6} textAnchor="end" fontSize="15" fill="#6e7482">Hour {CHART_24H.length}</text>
    </svg>
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted">
      <span>Peak: {peak.toLocaleString()} ms</span>
      <span>Final hour: {latest.toLocaleString()} ms</span>
    </div>
    </>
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
  const [pipelineState] = useState(loadPipeline);
  const [activeStep, setActiveStep] = useState(pipelineState.activeStep);
  const [doneSteps, setDoneSteps] = useState<Set<number>>(pipelineState.doneSteps);
  const [lab, setLab] = useState<LabInput>(loadLab);
  const [showExample, setShowExample] = useState(false);
  const verdict = useMemo(() => recommend(lab), [lab]);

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
  const [setup, setSetup] = useState<'checking' | 'ready' | 'missing' | 'unknown'>('checking');
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [pendingQuestion, setPendingQuestion] = useState('');
  const [notice, setNotice] = useState<{ text: string; error: boolean; suggest?: boolean } | null>(null);
  const askController = useRef<AbortController | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    setSetup('checking');
    void checkPilot(controller.signal)
      .then((ready) => { if (!controller.signal.aborted) setSetup(ready ? 'ready' : 'missing'); })
      .catch(() => { if (!controller.signal.aborted) setSetup('unknown'); });
    return () => controller.abort();
  }, [statusAttempt]);

  useEffect(() => () => askController.current?.abort(), []);

  useEffect(() => {
    if (transcriptRef.current) transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
  }, [messages, pendingQuestion]);

  const stopAsking = () => {
    askController.current?.abort();
    askController.current = null;
    setPendingQuestion('');
    setNotice({ text: 'Stopped waiting. Your question is still in the box.', error: false });
  };

  const ask = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || setup !== 'ready' || askController.current) return;
      setNotice(null);
      setQuestion(q);
      setPendingQuestion(q);
      const controller = new AbortController();
      askController.current = controller;
      const asksAboutSample = /\b(?:sample|example|demo|dashboard)\b/i.test(q) || q.includes(String(SAMPLE_KPIS.p95Ms));
      const sample = asksAboutSample
        ? `Fictional dashboard example, not benchmark data: last example hour p95 ${SAMPLE_KPIS.p95Ms} ms, ` +
          `output ${SAMPLE_KPIS.tokPerSec} tok/s, mean GPU use ${SAMPLE_KPIS.gpuUtilPct}%, cost $${SAMPLE_KPIS.costPer1k.toFixed(2)} per 1k tokens. `
        : '';
      const context = 'No benchmark runs or live fleet telemetry are available in this app. ' + sample +
        `Current editable lab inputs, not measured: prompt ${lab.promptTokens} tokens, shared start ${lab.sharedPrefixPct}%, ` +
        `output spread ${lab.outputSpread}/100, peak load ${lab.concurrency} requests, goal ${lab.goal}. ` +
        `Rule-based lab suggestion: ${verdict.headline} Techniques: ${verdict.techniques.join(', ')}. ` +
        `Config: ${verdict.config.batching}; ${verdict.config.prefill}; ${verdict.config.cache}; ` +
        `${verdict.config.quantization}; ${verdict.config.decoding}.\n` +
        `Question: ${q}`;
      const result = await askPilot(context, controller.signal);
      if (controller.signal.aborted || askController.current !== controller) return;
      askController.current = null;
      setPendingQuestion('');
      if (result.ok) {
        setMessages((prev) => [...prev, { role: 'user', text: q }, { role: 'pilot', text: result.text, ms: result.ms, modelLabel: result.modelLabel }]);
        setQuestion('');
        return;
      }
      if (result.reason === 'setup') setSetup('missing');
      const failureText = {
        setup: 'The free AI connection needs attention from the site owner. Your question is still in the box.',
        busy: 'No free model is available right now. Your question is still in the box.',
        rate: 'The free AI reached a usage limit. Your question is still in the box. Try again later.',
        timeout: 'The AI took too long. Your question is still in the box.',
        unavailable: 'Could not get a reply. Your question is still in the box.',
        empty: 'The free AI did not finish a reply. Your question is still in the box.',
        blocked: 'The AI could not answer that question. Try asking in a different way.',
      };
      setNotice({ text: failureText[result.reason], error: true, suggest: result.reason !== 'blocked' });
    },
    [setup, lab, verdict],
  );

  const step = PIPELINE[activeStep - 1];
  const asking = Boolean(pendingQuestion);
  const statusLabel = setup === 'ready' ? 'Free chat' : setup === 'checking' ? 'Checking chat…' : 'Chat unavailable';
  const dotColor = setup === 'ready' ? 'bg-[#7fa6ff]' : 'bg-slate-400';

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
            <p className="mt-2.5 text-sm font-medium text-gray-300">Find a starting config to test on your own hardware.</p>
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
            Benchmark status
          </div>
          <div className="relative">
            <h2 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">No measured results</h2>
            <p className="mt-2 max-w-sm text-sm font-medium text-white">No benchmark runner or GPU telemetry is connected. Lab settings give you a starting point to test on your own hardware.</p>
            <a href="#example-dashboard" onClick={() => setShowExample(true)} className="mt-3 inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-xs font-bold text-white">See the fictional example ↓</a>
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
        <p className="mb-4 text-sm font-medium text-muted">Set these inputs for your workload. Reset restores example values, not measurements.</p>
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
                <span>Shared prefix (share of prompt tokens)</span>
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
            <p className="mt-3 text-xs font-semibold text-muted">Rule-based suggestion. Test on your own hardware to measure results.</p>
          </div>
        </div>
      </section>


      <section id="ask-pilot" className={`${CARD} scroll-mt-4 bg-gradient-to-br from-accent-soft to-white`} style={{ animationDelay: '220ms' }} aria-labelledby="ask-pilot-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-ink">
              <LogoMark className="h-9 w-9" />
            </span>
            <div>
              <div className={LABEL}>AI assistant</div>
              <h2 id="ask-pilot-heading" className={H2}>Ask Pilot</h2>
            </div>
          </div>
          <span className="rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-bold text-ink">Free AI</span>
        </div>
        {setup === 'ready' && (
          <p className="text-sm font-medium text-muted">Ask about the current lab settings. Free through Cloudflare Workers AI, with shared usage limits. Don’t include sensitive information.</p>
        )}
        {!notice && setup !== 'ready' && (
          <p role="status" className="text-sm font-medium text-muted">{
            setup === 'checking' ? 'Checking the free AI connection…' : setup === 'missing'
              ? 'The site owner needs to set up the free Cloudflare Workers AI connection. You don’t need an account to use it.'
              : 'Could not check the free AI connection. Try again in a moment.'
          }</p>
        )}
        {(messages.length > 0 || asking) && (
          <div ref={transcriptRef} role="log" aria-label="Pilot replies" className="my-3 flex max-h-[52dvh] flex-col gap-2.5 overflow-y-auto pr-0.5">
            {messages.map((m, i) => (
              <div key={i} className={`max-w-[92%] whitespace-pre-wrap break-words rounded-[22px] px-4 py-3 text-sm shadow-sm ${
                m.role === 'pilot' ? 'self-start rounded-bl-md bg-white' : 'self-end rounded-br-md bg-ink text-white'
              }`}>
                <strong>{m.role === 'pilot' ? 'Pilot' : 'You'}:</strong> {m.text}
                {m.role === 'pilot' && (m.ms !== undefined || m.modelLabel) && (
                  <div className="mt-1.5 text-xs text-muted">
                    {m.ms !== undefined && <span title="Measured on the server from the start of the provider request through its complete response. Does not include the trip between your browser and our server.">
                      Server reply: {m.ms < 50 ? '<0.1' : (m.ms / 1000).toFixed(1)}s
                    </span>}
                    {m.modelLabel && `${m.ms !== undefined ? ' · ' : ''}${m.modelLabel}`}
                  </div>
                )}
              </div>
            ))}
            {asking && <p className="text-sm font-medium text-muted">Waiting for the free model…</p>}
          </div>
        )}
        {notice && (
          <div role={notice.error ? 'alert' : 'status'} className={`mt-3 rounded-[18px] border px-4 py-3 text-sm font-medium ${notice.error ? 'border-red/25 bg-red-soft' : 'border-line bg-white'}`}>
            {notice.text}
          </div>
        )}
        {notice?.suggest && (
          <div className="mt-2 rounded-[18px] border border-line bg-white px-4 py-3 text-sm">
            <div className={LABEL}>Lab suggestion · not an AI reply</div>
            <p className="mt-1">Start with <strong>{verdict.techniques[1] ?? verdict.techniques[0]}</strong>. Run the same prompts with that setting on and off, then compare the results.</p>
            <a href="#optimizer-lab" className="mt-1 inline-block font-bold underline">Review the lab settings</a>
          </div>
        )}
        <form className="mt-3 flex flex-wrap items-stretch gap-2" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
          <textarea
            rows={2}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && setup === 'ready') {
                event.preventDefault();
                void ask(question);
              }
            }}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={MAX_QUESTION_LENGTH}
            readOnly={asking}
            placeholder="Ask a question…"
            aria-label="Ask Pilot question"
            className="min-h-12 min-w-0 flex-[1_1_9rem] resize-y rounded-[20px] border border-line bg-white px-4 py-2.5 text-base shadow-inner"
          />
          {asking ? (
            <button key="cancel" type="button" className={`${BTN_SECONDARY} self-start`} onClick={stopAsking}>Stop waiting</button>
          ) : setup === 'ready' ? (
            <button key="send" type="submit" className={`${BTN} min-w-20 self-start shrink-0 bg-ink bg-none shadow-none`} disabled={!question.trim()}>Ask</button>
          ) : (
            <button key="check" type="button" className={`${BTN_SECONDARY} self-start`} disabled={setup === 'checking'} onClick={() => { setNotice(null); setStatusAttempt((n) => n + 1); }}>
              {setup === 'checking' ? 'Checking…' : 'Check again'}
            </button>
          )}
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {PRESET_QUESTIONS.map((q, qi) => (
            <button key={q} type="button" onClick={() => setup === 'ready' ? void ask(q) : setQuestion(q)} disabled={asking}
              aria-label={q}
              className="min-h-11 rounded-full border border-line bg-white px-4 py-2 text-left text-[13px] font-bold transition hover:border-ink active:scale-[0.98] disabled:opacity-55">
              {['What is p95?', 'Shared prompt?', 'Split prompts?'][qi] ?? q}
            </button>
          ))}
        </div>
      </section>

      <details id="example-dashboard" className={`${CARD} scroll-mt-4`} open={showExample} onToggle={(event) => setShowExample(event.currentTarget.open)}>
        <summary className="cursor-pointer text-base font-extrabold">Fictional dashboard example</summary>
        <p className="mb-4 mt-2 text-sm font-medium text-muted">These made-up numbers show how to read a dashboard. They are not measured results, live fleet data, or rates for these models.</p>
        <div className="flex flex-col gap-3.5 sm:gap-4">
          <section aria-label="Example metrics" className="rise" style={{ animationDelay: '280ms' }}>
            <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
              {[
                { label: 'Last example hour p95', value: `${SAMPLE_KPIS.p95Ms} ms`, cls: 'bg-white text-ink', sub: 'text-muted' },
                { label: 'Output', value: `${SAMPLE_KPIS.tokPerSec.toLocaleString()} tok/s`, cls: 'bg-ink text-white', sub: 'text-gray-400' },
                { label: 'Mean GPU use', value: `${SAMPLE_KPIS.gpuUtilPct}%`, cls: 'bg-gradient-to-br from-accent to-[#7fa6ff] text-white', sub: 'text-white/80' },
                { label: 'Cost / 1k tokens', value: `$${SAMPLE_KPIS.costPer1k.toFixed(2)}`, cls: 'bg-gradient-to-br from-red to-[#ff4d4d] text-white', sub: 'text-white/85' },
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
              <div className={LABEL}>{CHART_24H.length} example hours · Fictional</div>
              <h2 className={`${H2} mb-3`}>Hourly p95 latency (ms)</h2>
              <Chart />
            </section>

            <section
              className="rise relative overflow-hidden rounded-[26px] bg-ink p-4 text-white shadow-[0_26px_54px_-24px_rgba(11,11,14,0.7)] transition duration-300 hover:-translate-y-0.5 sm:p-5"
              style={{ animationDelay: '400ms' }}
              aria-label="GPU fleet"
            >
              <div className="dot-sphere pointer-events-none absolute -right-12 -top-14 h-44 w-44 rounded-full opacity-50" />
              <div className="relative">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-400">GPU fleet · Fictional</div>
                <div className="mb-4 mt-1 flex items-baseline gap-2">
                  <span className="text-5xl font-light tracking-tight">{SAMPLE_KPIS.gpuUtilPct}%</span>
                  <span className="text-sm font-semibold text-gray-400">mean across {GPU_FLEET.length} GPUs</span>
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
            <div className={LABEL}>Model rows · Fictional</div>
            <h2 className={`${H2} mb-4`}>Compare metrics</h2>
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
                    <span className="ml-1 text-sm font-semibold">ms p95</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-bold">
                    <span className={`rounded-full px-2.5 py-1 ${i === 2 ? 'bg-white' : 'bg-white/20'}`}>
                      {m.tokPerSec.toLocaleString()} tok/s
                    </span>
                    <span className="rounded-full bg-red px-2.5 py-1 text-white">
                      ${m.costPer1k.toFixed(2)} / 1k tokens
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      </details>

      <section className={CARD} style={{ animationDelay: '520ms' }} aria-label="Pipeline">
        <div className={LABEL}>Manual checklist</div>
        <h2 className={`${H2} mb-2`}>{PIPELINE.length} steps</h2>
        <p className="mb-4 text-sm font-medium text-muted">Run these steps in your own stack. Marking a step done only saves your checklist in this browser.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-7">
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
        <h2 className={`${H2} mb-2`}>Config</h2>
        <p className="mb-4 text-sm font-medium text-muted">These settings and thresholds are starting points to try, not performance results.</p>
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
        LLMPilotIQ · Lab suggestions, not benchmarks
      </footer>
    </div>
  );
}
