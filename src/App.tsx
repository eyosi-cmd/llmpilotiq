import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChatMessage, Goal, LabInput, LiveStatus } from './lib/types';
import { PIPELINE, RESEARCH } from './lib/research';
import { recommend } from './lib/recommend';
import { askPilot, checkLive, POLLINATIONS_MODEL } from './lib/pollinations';
import { CHART_24H, GPU_FLEET, MODELS, PRESET_QUESTIONS, RECOMMENDATIONS, SAMPLE_KPIS } from './lib/sampleData';

const RECOMMEND_SNIPPET = `export function recommend(input: LabInput): LabVerdict {
  // Rules from the papers in src/lib/research.ts.
  // Shared prefix >= 60% -> RadixAttention (SGLang, up to 6.4x).
  // Long prompt + high concurrency -> chunked prefill (Sarathi).
  // Goal = cost -> AWQ INT4. Goal = latency -> speculative decoding.
  return buildVerdict(input);
}`;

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

  useEffect(() => {
    const controller = new AbortController();
    checkLive(controller.signal)
      .then((isLive) => setLive(isLive ? 'live' : 'offline'))
      .catch(() => setLive('offline'));
    return () => controller.abort();
  }, []);

  const ask = useCallback(
    async (text: string) => {
      const q = text.trim();
      if (!q || asking) return;
      setChatError('');
      setAsking(true);
      setMessages((prev) => [...prev, { role: 'user', text: q }]);
      setQuestion('');
      const controller = new AbortController();
      const context =
        `You are Pilot, the LLMPilotIQ assistant. Dashboard now: p95 ${SAMPLE_KPIS.p95Ms} ms, ` +
        `throughput ${SAMPLE_KPIS.tokPerSec} tok/s, GPU ${SAMPLE_KPIS.gpuUtilPct}%, cost $${SAMPLE_KPIS.costPer1k} per 1k tokens. ` +
        `Fleet: 3x H100 + 1x A10G. Answer in 3 short sentences or fewer, with one concrete test to run. Question: ${q}`;
      try {
        const result = await askPilot(context, controller.signal);
        if (result.limited) setLive('limited');
        setMessages((prev) => [...prev, { role: 'pilot', text: result.text, ms: result.ms }]);
        if (!result.ok && !result.limited) setChatError(result.text);
      } catch {
        setLive('offline');
        setMessages((prev) => [
          ...prev,
          { role: 'pilot', text: 'Could not reach the free model. Check your connection and try again. No answer was faked.' },
        ]);
      } finally {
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
        ? 'Free limit hit'
        : live === 'offline'
          ? 'Offline: free model not listed'
          : 'Checking free model…';
  const statusClass = live === 'live' ? 'live' : live === 'offline' ? 'offline' : live === 'limited' ? 'limited' : '';

  return (
    <div className="app">
      <header className="header">
        <div>
          <div className="logo">
            LLMPilot<span>IQ</span>
          </div>
          <p className="tagline">Which inference config is best for this workload, and what will it cost?</p>
        </div>
        <div className="status" aria-live="polite">
          <span className={`dot ${statusClass}`} />
          {statusLabel}
        </div>
      </header>

      <section aria-label="Key metrics">
        <div className="kpis" style={{ marginTop: 16 }}>
          <div className="kpi">
            <div className="label">p95 latency</div>
            <div className="value">{SAMPLE_KPIS.p95Ms} ms</div>
            <div className="sub">24h, sample fleet</div>
          </div>
          <div className="kpi">
            <div className="label">Throughput</div>
            <div className="value">{SAMPLE_KPIS.tokPerSec.toLocaleString()} tok/s</div>
            <div className="sub">Across the fleet</div>
          </div>
          <div className="kpi">
            <div className="label">GPU utilization</div>
            <div className="value">{SAMPLE_KPIS.gpuUtilPct}%</div>
            <div className="sub">Fleet average, 3× H100 + 1× A10G</div>
          </div>
          <div className="kpi">
            <div className="label">Cost per 1k tokens</div>
            <div className="value">${SAMPLE_KPIS.costPer1k.toFixed(2)}</div>
            <div className="sub">Sample fleet rate</div>
          </div>
        </div>
        <p className="sample-note">
          Sample fleet data for the dashboard. The only live data here is the free-model status above and the Ask Pilot
          replies below.
        </p>
      </section>

      <div className="grid2">
        <section className="card" aria-label="Performance">
          <h2>Performance, last 24h</h2>
          <p className="lead">p95 latency in ms. Sample data.</p>
          <Chart />
        </section>

        <section className="card" aria-label="GPU fleet">
          <h2>GPU fleet</h2>
          <p className="lead">3× H100 80GB + 1× A10G 24GB. Average 81.3%.</p>
          {GPU_FLEET.map((g) => (
            <div key={g.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span>
                {g.name} · {g.model}
              </span>
              <span>
                {g.utilPct}% · {g.tempC}°C ·{' '}
                <span className={`pill ${g.status === 'Healthy' ? 'green' : 'amber'}`}>{g.status}</span>
              </span>
            </div>
          ))}
        </section>
      </div>

      <section className="card" aria-label="Models">
        <h2>Models</h2>
        <p className="lead">Simple table. Sample data.</p>
        <table>
          <thead>
            <tr>
              <th>Model</th>
              <th>Engine</th>
              <th>p95</th>
              <th>Throughput</th>
              <th>Cost / 1k</th>
            </tr>
          </thead>
          <tbody>
            {MODELS.map((m) => (
              <tr key={m.name}>
                <td>{m.name}</td>
                <td>{m.engine}</td>
                <td>{m.p95Ms} ms</td>
                <td>{m.tokPerSec.toLocaleString()} tok/s</td>
                <td>${m.costPer1k.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 style={{ marginTop: 16, fontSize: 15 }}>Recommendations</h3>
        <ul style={{ margin: '8px 0', paddingLeft: 20 }}>
          {RECOMMENDATIONS.map((r) => (
            <li key={r.title} style={{ marginBottom: 6 }}>
              <strong>{r.title}:</strong> {r.detail}
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-label="Pipeline">
        <h2>Full process — 7 steps</h2>
        <p className="lead">Tap a step to see its exit gate. A step is done only when its gate passes.</p>
        <div className="steps">
          {PIPELINE.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`step ${s.id === activeStep ? 'active' : ''} ${doneSteps.has(s.id) ? 'done' : ''}`}
              onClick={() => setActiveStep(s.id)}
              aria-pressed={s.id === activeStep}
            >
              <div className="num">
                Step {s.id} {doneSteps.has(s.id) ? '· done' : ''}
              </div>
              <div className="name">{s.name}</div>
            </button>
          ))}
        </div>
        <div className="gate">
          <strong>
            Step {step.id}: {step.name}
          </strong>
          <p style={{ margin: '6px 0' }}>{step.what}</p>
          <p style={{ margin: 0 }}>
            <strong>Exit gate:</strong> {step.exitGate}
          </p>
          <button
            type="button"
            className="btn secondary"
            style={{ marginTop: 10 }}
            onClick={() => setDoneSteps((prev) => new Set(prev).add(step.id))}
          >
            Mark exit gate passed
          </button>
        </div>
      </section>

      <section className="card" aria-label="Research optimizer">
        <h2>Research Optimizer</h2>
        <p className="lead">
          Each number is quoted from the paper abstract. Nothing here is a measured result from this prototype.
        </p>
        <div className="research-grid">
          {RESEARCH.map((r) => (
            <article key={r.id} className="research-card">
              <h3>{r.name}</h3>
              <div className="venue">{r.venue}</div>
              <p>{r.idea}</p>
              <div className="number">{r.paperNumber}</div>
              <p>
                <strong>Use when:</strong> {r.trigger}
              </p>
              <a href={r.sourceUrl} target="_blank" rel="noreferrer">
                {r.sourceLabel} ↗
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className="card" aria-label="Optimizer lab">
        <h2>Optimizer Lab</h2>
        <p className="lead">Move the sliders. The verdict follows the papers’ trigger rules.</p>
        <div className="lab-grid">
          <div>
            <div className="field">
              <label>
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
              />
            </div>
            <div className="field">
              <label>
                <span>Shared prefix</span>
                <span>{lab.sharedPrefixPct}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={lab.sharedPrefixPct}
                onChange={(e) => setLab({ ...lab, sharedPrefixPct: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>
                <span>Output spread</span>
                <span>{lab.outputSpread}/100</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={lab.outputSpread}
                onChange={(e) => setLab({ ...lab, outputSpread: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>
                <span>Concurrency</span>
                <span>{lab.concurrency} requests</span>
              </label>
              <input
                type="range"
                min={1}
                max={128}
                value={lab.concurrency}
                onChange={(e) => setLab({ ...lab, concurrency: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label htmlFor="goal">Goal</label>
              <select
                id="goal"
                value={lab.goal}
                onChange={(e) => setLab({ ...lab, goal: e.target.value as Goal })}
              >
                <option value="latency">Lowest latency</option>
                <option value="throughput">Highest throughput</option>
                <option value="cost">Lowest cost</option>
              </select>
            </div>
          </div>
          <div className="verdict">
            <h3>{verdict.headline}</h3>
            <ul>
              {verdict.techniques.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {verdict.why.map((w) => (
              <p key={w} style={{ fontSize: 14, margin: '6px 0' }}>
                {w}
              </p>
            ))}
            <p style={{ fontSize: 13, color: 'var(--muted)' }}>{verdict.estimatedEffect}</p>
            <p style={{ fontSize: 14 }}>
              <strong>Config:</strong> {verdict.config.batching} · {verdict.config.prefill} · {verdict.config.cache} ·{' '}
              {verdict.config.quantization} · {verdict.config.decoding}
            </p>
          </div>
        </div>
        <h3 style={{ marginTop: 16, fontSize: 15 }}>The typed function behind this verdict</h3>
        <pre>{RECOMMEND_SNIPPET}</pre>
        <p style={{ fontSize: 13, color: 'var(--muted)' }}>
          Full source: <code>src/lib/recommend.ts</code> — <code>recommend(input: LabInput): LabVerdict</code>.
        </p>
      </section>

      <section className="card" aria-label="Ask Pilot">
        <h2>Ask Pilot — live free model</h2>
        <p className="lead">
          Model: {POLLINATIONS_MODEL} via Pollinations.ai. No API key, no sign-up. Status is live only when{' '}
          {POLLINATIONS_MODEL} is actually in the provider’s model list.
        </p>
        {live === 'offline' && (
          <div className="notice">
            The free model is offline right now: {POLLINATIONS_MODEL} was not in the provider’s model list. Try again
            later. No answer will be faked.
          </div>
        )}
        {live === 'limited' && (
          <div className="notice">
            The free Pollinations tier hit its daily limit. No answer was faked. Try again later.
          </div>
        )}
        <div className="chat-log">
          {messages.length === 0 && <p style={{ color: 'var(--muted)', fontSize: 14 }}>Ask about the dashboard numbers, or what to test first.</p>}
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role === 'pilot' ? 'pilot' : ''}`}>
              <strong>{m.role === 'pilot' ? 'Pilot' : 'You'}:</strong> {m.text}
              {m.ms !== undefined && <div className="meta">Reply in {m.ms} ms · {POLLINATIONS_MODEL}</div>}
            </div>
          ))}
        </div>
        {chatError && <div className="notice">{chatError}</div>}
        <div className="chat-row">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void ask(question);
            }}
            placeholder="Ask Pilot about this workload…"
            aria-label="Ask Pilot"
          />
          <button type="button" className="btn" disabled={asking || live === 'offline'} onClick={() => void ask(question)}>
            {asking ? 'Asking…' : 'Ask'}
          </button>
        </div>
        <div className="preset">
          {PRESET_QUESTIONS.map((q) => (
            <button key={q} type="button" onClick={() => void ask(q)} disabled={asking || live === 'offline'}>
              {q}
            </button>
          ))}
        </div>
      </section>

      <footer className="footer">
        LLMPilotIQ 0.1.0 · Inference Performance Lab · Free to run · No billing · Paper numbers are quoted from the
        papers, not measured here. Dashboard KPIs are sample fleet data.
      </footer>
    </div>
  );
}
