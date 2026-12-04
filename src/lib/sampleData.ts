import type { GpuNode, ModelRow } from './types';

/**
 * Sample fleet numbers shown on the dashboard. These are labelled
 * "Sample fleet data" in the UI. They are not live GPU measurements.
 * The only live data in this app is the Pollinations connection check
 * and the Ask Pilot replies.
 */
export const SAMPLE_KPIS = {
  p95Ms: 842,
  tokPerSec: 4280,
  gpuUtilPct: 81.3,
  costPer1k: 0.42,
};

export const GPU_FLEET: GpuNode[] = [
  { name: 'gpu-01', model: 'H100 80GB', utilPct: 92, tempC: 71, status: 'Healthy' },
  { name: 'gpu-02', model: 'H100 80GB', utilPct: 88, tempC: 69, status: 'Healthy' },
  { name: 'gpu-03', model: 'H100 80GB', utilPct: 84, tempC: 68, status: 'Healthy' },
  { name: 'gpu-04', model: 'A10G 24GB', utilPct: 61, tempC: 62, status: 'Near limit' },
];

export const MODELS: ModelRow[] = [
  { name: 'Llama 3.1 8B', engine: 'vLLM', p95Ms: 842, tokPerSec: 4280, costPer1k: 0.42 },
  { name: 'Llama 3.1 70B', engine: 'SGLang', p95Ms: 1210, tokPerSec: 2610, costPer1k: 1.18 },
  { name: 'Mistral 7B', engine: 'vLLM', p95Ms: 690, tokPerSec: 5120, costPer1k: 0.31 },
];

/** 24 hourly p95 points, sample data for the chart. */
export const CHART_24H: number[] = [
  910, 880, 860, 905, 940, 990, 1020, 980, 920, 870, 840, 830, 845, 860, 890, 920, 880, 850, 835, 842, 860, 880, 900, 842,
];

export const RECOMMENDATIONS: { title: string; detail: string }[] = [
  {
    title: 'Enable prefix cache',
    detail: '72% of prompts share a system prompt. Reusing that prefix cuts first-token time instead of recomputing it.',
  },
  {
    title: 'Chunk prefills over 2,048 tokens',
    detail: 'Long prompts stall decodes today. 512-token chunks keep time-between-tokens steady.',
  },
  {
    title: 'Try INT4 quantization for the 8B model',
    detail: 'Decode is memory-bound here. INT4 weights cut bytes read per token and lower cost per 1k.',
  },
];

export const PRESET_QUESTIONS: string[] = [
  'Why is my p95 latency 842 ms and what should I test first?',
  'My prompts share a system prompt. Which optimization helps most?',
  'When does chunked prefill beat full prefill?',
];
