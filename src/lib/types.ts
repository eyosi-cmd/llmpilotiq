export type Goal = 'latency' | 'throughput' | 'cost';

export interface LabInput {
  /** Mean prompt length in tokens. */
  promptTokens: number;
  /** Share of prompt tokens that repeat across requests, 0-100. */
  sharedPrefixPct: number;
  /** How varied output lengths are, 0-100. 0 = uniform, 100 = heavy tail. */
  outputSpread: number;
  /** Concurrent requests. */
  concurrency: number;
  goal: Goal;
}

export interface LabVerdict {
  headline: string;
  techniques: string[];
  why: string[];
  /** Qualitative, rule-based estimate. Not a measured benchmark. */
  estimatedEffect: string;
  config: {
    batching: string;
    prefill: string;
    cache: string;
    quantization: string;
    decoding: string;
  };
}

export interface PipelineStep {
  id: number;
  name: string;
  what: string;
  exitGate: string;
}

/**
 * Background-only research record. Lives in src/lib/researchBackground.ts
 * and is never rendered in the UI or quoted in a reply.
 */
export interface BackgroundResearchCard {
  id: string;
  name: string;
  venue: string;
  idea: string;
  /** Number exactly as stated in the paper abstract. */
  paperNumber: string;
  /** When the technique helps. */
  trigger: string;
  sourceLabel: string;
  sourceUrl: string;
}

export interface GpuNode {
  name: string;
  model: string;
  utilPct: number;
  tempC: number;
  status: 'Healthy' | 'Near limit';
}

export interface ModelRow {
  name: string;
  engine: string;
  p95Ms: number;
  tokPerSec: number;
  costPer1k: number;
}

export type LiveStatus = 'checking' | 'live' | 'offline' | 'limited';

export interface ChatMessage {
  role: 'user' | 'pilot';
  text: string;
  ms?: number;
}
