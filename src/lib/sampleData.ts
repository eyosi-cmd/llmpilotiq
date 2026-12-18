import type { GpuNode, ModelRow } from './types';

/** Fictional data for the optional dashboard example. Never a source of live telemetry. */
export const GPU_FLEET: GpuNode[] = [
  { name: 'gpu-01', model: 'H100 80GB', utilPct: 92, tempC: 71, status: 'Healthy' },
  { name: 'gpu-02', model: 'H100 80GB', utilPct: 88, tempC: 69, status: 'Healthy' },
  { name: 'gpu-03', model: 'H100 80GB', utilPct: 84, tempC: 68, status: 'Healthy' },
  { name: 'gpu-04', model: 'A10G 24GB', utilPct: 61, tempC: 62, status: 'Near limit' },
];

/** 24 fictional hourly p95 values for the chart. */
export const CHART_24H: number[] = [
  910, 880, 860, 905, 940, 990, 1020, 980, 920, 870, 840, 830, 845, 860, 890, 920, 880, 850, 835, 842, 860, 880, 900, 842,
];

export const MODELS: ModelRow[] = [
  { name: 'Llama 3.1 8B', engine: 'Self-hosted', p95Ms: CHART_24H[CHART_24H.length - 1], tokPerSec: 4280, costPer1k: 0.42 },
  { name: 'Llama 3.1 70B', engine: 'Self-hosted', p95Ms: 1210, tokPerSec: 2610, costPer1k: 1.18 },
  { name: 'Mistral 7B', engine: 'Self-hosted', p95Ms: 690, tokPerSec: 5120, costPer1k: 0.31 },
];

// The overview uses the first example model and the unweighted mean of the example fleet.
export const SAMPLE_KPIS = {
  p95Ms: CHART_24H[CHART_24H.length - 1],
  tokPerSec: MODELS[0].tokPerSec,
  gpuUtilPct: Math.round(GPU_FLEET.reduce((sum, gpu) => sum + gpu.utilPct, 0) / GPU_FLEET.length * 10) / 10,
  costPer1k: MODELS[0].costPer1k,
};

export const PRESET_QUESTIONS: string[] = [
  'What does p95 latency mean, and how should I measure it on my workload?',
  'My prompts share a system prompt. What helps most?',
  'When does splitting a long prompt beat doing it all at once?',
];
