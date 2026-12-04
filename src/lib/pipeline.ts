import type { PipelineStep } from './types';

export const PIPELINE: PipelineStep[] = [
  {
    id: 1,
    name: 'Ingest',
    what: 'Paste or upload 200-1,000 real prompts with input and output lengths.',
    exitGate: 'At least 200 prompts, with input and output lengths recorded.',
  },
  {
    id: 2,
    name: 'Profile',
    what: 'Measure prompt length, shared-prefix share, output spread, and arrival rate.',
    exitGate: 'Profile summary is saved with the workload, not guessed.',
  },
  {
    id: 3,
    name: 'Diagnose',
    what: 'Name the bottleneck: GPU compute, memory bandwidth, KV cache, queueing, or network.',
    exitGate: 'One bottleneck is named, with the metric that proves it.',
  },
  {
    id: 4,
    name: 'Search',
    what: 'Test 4-6 configs: batching, concurrency, quantization, and GPU memory.',
    exitGate: 'Same prompts, same hardware, same metric definitions for every run.',
  },
  {
    id: 5,
    name: 'Replay',
    what: 'Replay the real traffic sample against each config on one GPU type.',
    exitGate: 'Every config ran the full replay, with no config skipped.',
  },
  {
    id: 6,
    name: 'Rank',
    what: 'Rank configs by p95 latency, throughput, GPU use, and cost per 1k requests.',
    exitGate: 'A ranked table exists, with a winner and a reason for each rank.',
  },
  {
    id: 7,
    name: 'Ship & Verify',
    what: 'Ship the winning config, then re-measure it live and compare with the lab result.',
    exitGate: 'Live p95 and cost are recorded next to the lab prediction.',
  },
];
