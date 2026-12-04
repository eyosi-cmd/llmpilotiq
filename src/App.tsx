import AskPilot from './components/AskPilot';
import OptimizerLab from './components/OptimizerLab';
import PerformanceChart from './components/PerformanceChart';
import PipelineSteps from './components/PipelineSteps';
import { statusLabelFor, useAskPilot } from './hooks/useAskPilot';
import { CONFIG_OPTIONS } from './lib/configOptions';
import { CARD } from './lib/classes';
import { GPU_FLEET, MODELS, RECOMMENDATIONS, SAMPLE_KPIS } from './lib/sampleData';
import type { LiveStatus } from './lib/types';

const DOT_COLOR: Record<LiveStatus, string> = {
  live: 'bg-ok',
  offline: 'bg-bad',
  limited: 'bg-warn',
  checking: 'bg-idle',
};

const TH = 'border-b border-line px-1 py-2 text-left text-xs font-semibold text-muted';
const TD = 'border-b border-line px-1 py-2 text-left';

export default function App(): React.ReactElement {
  const pilot = useAskPilot();
  const statusLabel = statusLabelFor(pilot.live, pilot.limitKind, pilot.rateWait);

  return (
    <main className="mx-auto flex w-full max-w-[1080px] flex-col gap-3 px-3 pb-10 pt-4 sm:gap-3.5 sm:px-4 sm:pb-12 sm:pt-5">
      <header className="flex flex-nowrap items-center justify-between gap-2 sm:flex-wrap sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className="whitespace-nowrap text-[19px] font-extrabold tracking-tight sm:text-[22px]">
            LLMPilot<span className="text-accent">IQ</span>
          </div>
          <p className="mt-1 overflow-hidden text-ellipsis whitespace-nowrap text-xs text-muted sm:text-sm">
            Which inference config is best for this workload, and what will it cost?
          </p>
        </div>
        <div
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold sm:px-3 sm:text-[13px]"
          aria-live="polite"
        >
          <span aria-hidden="true" className={`h-[9px] w-[9px] rounded-full ${DOT_COLOR[pilot.live]}`} />
          {statusLabel}
        </div>
      </header>

      <AskPilot pilot={pilot} />

      <section aria-label="Key metrics">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="flex h-full flex-col rounded-[14px] border border-line bg-surface p-2.5 sm:p-3.5">
            <div className="text-xs text-muted">p95 latency</div>
            <div className="mt-1 text-xl font-extrabold sm:text-[26px]">{SAMPLE_KPIS.p95Ms} ms</div>
            <div className="mt-0.5 text-xs text-muted">24h, sample fleet</div>
          </div>
          <div className="flex h-full flex-col rounded-[14px] border border-line bg-surface p-2.5 sm:p-3.5">
            <div className="text-xs text-muted">Output</div>
            <div className="mt-1 text-xl font-extrabold sm:text-[26px]">
              {SAMPLE_KPIS.tokPerSec.toLocaleString()} tok/s
            </div>
            <div className="mt-0.5 text-xs text-muted">Across the fleet</div>
          </div>
          <div className="flex h-full flex-col rounded-[14px] border border-line bg-surface p-2.5 sm:p-3.5">
            <div className="text-xs text-muted">GPU utilization</div>
            <div className="mt-1 text-xl font-extrabold sm:text-[26px]">{SAMPLE_KPIS.gpuUtilPct}%</div>
            <div className="mt-0.5 text-xs text-muted">Fleet average, 3× H100 + 1× A10G</div>
          </div>
          <div className="flex h-full flex-col rounded-[14px] border border-line bg-surface p-2.5 sm:p-3.5">
            <div className="text-xs text-muted">Cost per 1k tokens</div>
            <div className="mt-1 text-xl font-extrabold sm:text-[26px]">${SAMPLE_KPIS.costPer1k.toFixed(2)}</div>
            <div className="mt-0.5 text-xs text-muted">Sample fleet rate</div>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">
          Sample fleet data for the dashboard. The only live data here is the model status and the Ask Pilot replies
          above.
        </p>
      </section>

      <div className="grid items-stretch gap-3.5 md:grid-cols-[1.4fr_1fr]">
        <section className={CARD} aria-label="Performance">
          <h2 className="mb-1 text-[17px] font-bold">Performance, last 24h</h2>
          <p className="mb-3 text-sm text-muted">p95 latency in ms. Sample data.</p>
          <PerformanceChart />
        </section>

        <section className={CARD} aria-label="GPU fleet">
          <h2 className="mb-1 text-[17px] font-bold">GPU fleet</h2>
          <p className="mb-3 text-sm text-muted">
            3× H100 80GB + 1× A10G 24GB. Average {SAMPLE_KPIS.gpuUtilPct}%.
          </p>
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

      <section className={CARD} aria-label="Models">
        <h2 className="mb-1 text-[17px] font-bold">Models</h2>
        <p className="mb-3 text-sm text-muted">Simple table. Sample data.</p>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className={TH}>
                Model
              </th>
              <th scope="col" className={TH}>
                Engine
              </th>
              <th scope="col" className={TH}>
                p95
              </th>
              <th scope="col" className={TH}>
                Output
              </th>
              <th scope="col" className={TH}>
                Cost / 1k
              </th>
            </tr>
          </thead>
          <tbody>
            {MODELS.map((m) => (
              <tr key={m.name}>
                <td className={TD}>{m.name}</td>
                <td className={TD}>{m.engine}</td>
                <td className={TD}>{m.p95Ms} ms</td>
                <td className={TD}>{m.tokPerSec.toLocaleString()} tok/s</td>
                <td className={TD}>${m.costPer1k.toFixed(2)}</td>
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

      <PipelineSteps />

      <section className={CARD} aria-label="Config options">
        <h2 className="mb-1 text-[17px] font-bold">Config options</h2>
        <p className="mb-3 text-sm text-muted">
          Plain config language only. Nothing here is a measured result from this prototype.
        </p>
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

      <OptimizerLab />

      <footer className="mt-6 text-[13px] text-muted">
        LLMPilotIQ 0.1.0 · Inference Performance Lab · No billing · Verdicts are rule-based estimates, not measured
        benchmarks. Dashboard KPIs are sample fleet data.
      </footer>
    </main>
  );
}
