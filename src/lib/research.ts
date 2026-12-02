import type { PipelineStep, ResearchCard } from './types';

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

/**
 * Numbers below are quoted from the papers' abstracts, as verified
 * 2026-12-02. Do not edit a number without re-checking the paper.
 */
export const RESEARCH: ResearchCard[] = [
  {
    id: 'orca',
    name: 'Orca — Continuous batching',
    venue: 'OSDI ’22',
    idea: 'Schedule at every decode step (iteration-level scheduling) instead of waiting for a whole batch to finish, so short requests are not blocked by long ones.',
    paperNumber: 'Up to 36.9× throughput vs FasterTransformer on GPT-3 175B, at the same latency.',
    trigger: 'Use when output lengths vary a lot. That is when static batching wastes the most GPU time.',
    sourceLabel: 'Yu et al., OSDI ’22',
    sourceUrl: 'https://www.usenix.org/conference/osdi22/presentation/yu',
  },
  {
    id: 'pagedattention',
    name: 'PagedAttention / vLLM',
    venue: 'SOSP ’23 · arXiv:2309.06180',
    idea: 'Manage the KV cache like OS virtual memory: fixed-size blocks, no contiguous allocation, near-zero fragmentation, and KV sharing within and across requests.',
    paperNumber: 'vLLM improves throughput by 2–4× at the same latency vs FasterTransformer and Orca.',
    trigger: 'Use when the KV cache is the limit: long prompts, long outputs, or high concurrency.',
    sourceLabel: 'Kwon et al., arXiv:2309.06180',
    sourceUrl: 'https://arxiv.org/abs/2309.06180',
  },
  {
    id: 'flashattention',
    name: 'FlashAttention',
    venue: 'NeurIPS ’22 · arXiv:2205.14135',
    idea: 'IO-aware exact attention: tile Q, K, V into GPU SRAM so the N×N attention matrix is never written to slow HBM.',
    paperNumber: '3× speedup on GPT-2 (seq. length 1K) and 2.4× on Long-Range Arena, per the abstract.',
    trigger: 'Use when attention is memory-bound, which is most long-prompt work.',
    sourceLabel: 'Dao et al., arXiv:2205.14135',
    sourceUrl: 'https://arxiv.org/abs/2205.14135',
  },
  {
    id: 'radixattention',
    name: 'SGLang — RadixAttention',
    venue: 'arXiv:2312.07104',
    idea: 'Keep KV cache in a radix tree keyed by token prefix, so requests that share a system prompt, document, or chat history reuse it instead of recomputing it.',
    paperNumber: 'Up to 6.4× higher throughput vs state-of-the-art inference systems, per the abstract.',
    trigger: 'Use when more than about 60% of prompts share a prefix: RAG, agents, or multi-turn chat.',
    sourceLabel: 'Zheng et al., arXiv:2312.07104',
    sourceUrl: 'https://arxiv.org/abs/2312.07104',
  },
  {
    id: 'sarathi',
    name: 'Sarathi-Serve — Chunked prefill',
    venue: 'OSDI ’24',
    idea: 'Split a long prefill into near-equal chunks and interleave them with decode steps, so a long prompt never stalls every decode in flight.',
    paperNumber: '3.7× serving capacity vs vLLM on Yi-34B, and 5.6× on a Falcon-180B pipeline-parallel deployment.',
    trigger: 'Use when long prompts arrive while decodes are running and time-between-tokens spikes.',
    sourceLabel: 'Agrawal et al., OSDI ’24',
    sourceUrl: 'https://www.usenix.org/conference/osdi24/presentation/agrawal',
  },
  {
    id: 'awq',
    name: 'AWQ — INT4 quantization',
    venue: 'MLSys ’24 Best Paper · arXiv:2306.00978',
    idea: 'Protect the ~1% of salient weight channels (found by activation magnitude) with per-channel scaling, then quantize the rest to INT4.',
    paperNumber: 'TinyChat offers more than 3× speedup over Hugging Face FP16; AWQ is 1.85× faster than cuBLAS FP16.',
    trigger: 'Use when decode is memory-bound and weights dominate traffic, or the model barely fits the GPU.',
    sourceLabel: 'Lin et al., arXiv:2306.00978',
    sourceUrl: 'https://arxiv.org/abs/2306.00978',
  },
  {
    id: 'speculative',
    name: 'Speculative decoding',
    venue: 'ICML 2023 · arXiv:2211.17192',
    idea: 'A small draft model proposes several tokens; the large model verifies them in parallel. Outputs are identical to the large model alone.',
    paperNumber: '2×–3× acceleration on T5-XXL vs the standard T5X implementation, with identical outputs.',
    trigger: 'Use when decode is memory-bandwidth bound and spare compute is available.',
    sourceLabel: 'Leviathan et al., arXiv:2211.17192',
    sourceUrl: 'https://arxiv.org/abs/2211.17192',
  },
];
