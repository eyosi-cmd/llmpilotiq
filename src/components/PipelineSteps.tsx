import { useState } from 'react';
import { BTN_SECONDARY, CARD } from '../lib/classes';
import { PIPELINE } from '../lib/pipeline';

export default function PipelineSteps(): React.ReactElement {
  const [activeStep, setActiveStep] = useState(1);
  // A step is done only when its exit gate is marked passed by the user. Nothing is pre-filled.
  const [passedGates, setPassedGates] = useState<Set<number>>(() => new Set());
  const step = PIPELINE[activeStep - 1];
  const gatePassed = passedGates.has(step.id);

  const toggleGate = (id: number) => {
    setPassedGates((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section className={CARD} aria-label="Pipeline">
      <h2 className="mb-1 text-[17px] font-bold">Full process — 7 steps</h2>
      <p className="mb-3 text-sm text-muted">Tap a step to see its exit gate. A step is done only when its gate passes.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-7 sm:gap-3">
        {PIPELINE.map((s) => {
          const isActive = s.id === activeStep;
          const isPassed = passedGates.has(s.id);
          return (
            <button
              key={s.id}
              type="button"
              className={`rounded-xl border bg-surface p-2 text-left text-ink sm:p-2.5 ${
                isActive ? 'border-accent bg-accent-soft' : isPassed ? 'border-ok' : 'border-line'
              }`}
              onClick={() => setActiveStep(s.id)}
              aria-pressed={isActive}
            >
              <div className="text-xs font-bold text-muted">
                Step {s.id}
                {isPassed ? ' · done' : ''}
              </div>
              <div className="mt-0.5 text-[13px] font-bold sm:text-sm">{s.name}</div>
            </button>
          );
        })}
      </div>
      <div className="mt-3 rounded-[10px] bg-accent-soft p-3 text-sm">
        <strong>
          Step {step.id}: {step.name}
        </strong>
        <p className="my-1.5">{step.what}</p>
        <p className="m-0">
          <strong>Exit gate:</strong> {step.exitGate}
        </p>
        <button type="button" className={`${BTN_SECONDARY} mt-2.5`} onClick={() => toggleGate(step.id)}>
          {gatePassed ? 'Gate marked passed — undo' : 'Mark exit gate passed'}
        </button>
      </div>
    </section>
  );
}
