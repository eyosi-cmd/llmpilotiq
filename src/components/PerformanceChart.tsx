import { CHART_24H } from '../lib/sampleData';

const CHART_MAX_MS = 1100;
const CHART_WIDTH = 640;
const CHART_HEIGHT = 160;

function yFor(value: number): number {
  return CHART_HEIGHT - (value / CHART_MAX_MS) * CHART_HEIGHT;
}

export default function PerformanceChart(): React.ReactElement {
  const points = CHART_24H.map((value, i) => {
    const x = (i / (CHART_24H.length - 1)) * CHART_WIDTH;
    return `${x.toFixed(1)},${yFor(value).toFixed(1)}`;
  }).join(' ');
  const latest = CHART_24H[CHART_24H.length - 1];

  return (
    <svg
      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      width="100%"
      role="img"
      aria-label="p95 latency over the last 24 hours, sample data"
      className="text-accent"
    >
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" />
      <circle cx={CHART_WIDTH} cy={yFor(latest)} r="4" fill="currentColor" />
    </svg>
  );
}
