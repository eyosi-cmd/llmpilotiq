import { useId, useMemo, useState } from 'react';
import { CARD } from '../lib/classes';
import { recommend } from '../lib/recommend';
import type { Goal, LabInput } from '../lib/types';

const RECOMMEND_EXCERPT = `export function recommend(input: LabInput): LabVerdict {
  // Excerpt. The full rules live in src/lib/recommend.ts.
  // Batching is the baseline in every verdict.
  const techniques = ['Batching'];

  if (input.sharedPrefixPct >= 60) {
    techniques.push('Reuse shared text');
  }
  if (input.promptTokens >= 2048 && input.concurrency >= 16) {
    techniques.push('Split long prompts, 512-token chunks');
  }
  // ...more rules, then the headline, reasons, and config.
  return { headline, techniques, why, estimatedEffect, config };
}`;

const INITIAL_LAB: LabInput = {
  promptTokens: 2048,
  sharedPrefixPct: 72,
  outputSpread: 70,
  concurrency: 32,
  goal: 'latency',
};

interface LabSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}

function LabSlider({ label, value, min, max, step, format, onChange }: LabSliderProps): React.ReactElement {
  const id = useId();
  return (
    <div className="mb-3.5">
      <label htmlFor={id} className="flex justify-between text-[13px] font-semibold">
        <span>{label}</span>
        <span>{format(value)}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

export default function OptimizerLab(): React.ReactElement {
  const [lab, setLab] = useState<LabInput>(INITIAL_LAB);
  const verdict = useMemo(() => recommend(lab), [lab]);
  const goalId = useId();

  return (
    <section className={CARD} aria-label="Optimizer lab">
      <h2 className="mb-1 text-[17px] font-bold">Optimizer Lab</h2>
      <p className="mb-3 text-sm text-muted">Move the sliders. The verdict follows the config rules.</p>
      <div className="grid items-stretch gap-3.5 sm:grid-cols-2">
        <div>
          <LabSlider
            label="Prompt length"
            value={lab.promptTokens}
            min={128}
            max={8192}
            step={128}
            format={(v) => `${v.toLocaleString()} tokens`}
            onChange={(promptTokens) => setLab({ ...lab, promptTokens })}
          />
          <LabSlider
            label="Shared start share"
            value={lab.sharedPrefixPct}
            min={0}
            max={100}
            format={(v) => `${v}%`}
            onChange={(sharedPrefixPct) => setLab({ ...lab, sharedPrefixPct })}
          />
          <LabSlider
            label="Output spread"
            value={lab.outputSpread}
            min={0}
            max={100}
            format={(v) => `${v}/100`}
            onChange={(outputSpread) => setLab({ ...lab, outputSpread })}
          />
          <LabSlider
            label="Peak load"
            value={lab.concurrency}
            min={1}
            max={128}
            format={(v) => `${v} requests`}
            onChange={(concurrency) => setLab({ ...lab, concurrency })}
          />
          <div className="mb-3.5">
            <label htmlFor={goalId} className="flex justify-between text-[13px] font-semibold">
              Goal
            </label>
            <select
              id={goalId}
              value={lab.goal}
              onChange={(e) => setLab({ ...lab, goal: e.target.value as Goal })}
              className="w-full rounded-lg border border-line bg-surface p-2"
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
      <pre className="overflow-x-auto rounded-[10px] bg-ink p-3 text-xs text-accent-soft">{RECOMMEND_EXCERPT}</pre>
      <p className="text-[13px] text-muted">
        Full source: <code>src/lib/recommend.ts</code> — <code>recommend(input: LabInput): LabVerdict</code>.
      </p>
    </section>
  );
}
