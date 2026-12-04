import type { BackgroundResearchCard } from './types';

/**
 * BACKGROUND ONLY — never render this module in the UI.
 *
 * This file holds the published-research notes the optimizer thresholds
 * were tuned from. Nothing here is shown on screen: no paper names,
 * venues, years, arXiv IDs, or source links appear in any component,
 * and Ask Pilot must never name them in a reply (see
 * PILOT_SYSTEM_PROMPT below). The UI speaks only in plain config
 * language: batching, memory cache, reuse shared text, fast replies
 * for long prompts, smaller model size, draft replies.
 *
 * Numbers below are quoted from the papers' abstracts, as verified
 * 2026-12-02. Do not edit a number without re-checking the paper.
 */
export const BACKGROUND_RESEARCH: BackgroundResearchCard[] = [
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

/**
 * System prompt for Ask Pilot. Sent to the model, never shown in the UI.
 * Hard rule: never name papers, authors, venues, years, arXiv IDs, or
 * citations. Explain everything in plain config language only, and never
 * quote a performance number — the verdicts are rule-based estimates,
 * not measured results.
 *
 * Changed 2026-12-03 (DSPI ask-pilot plan, Phase 3): the term list was
 * rewritten in the same plain words the UI uses (batching, memory
 * cache, reuse shared text, fast replies for long prompts, smaller
 * model size, draft replies), so replies match what the user sees on
 * screen. Added: use the dashboard numbers sent with the question.
 * No threshold or rule changed.
 *
 * Changed 2026-12-03 (review fix): "when the question is about them" became
 * "Ground every answer", because business-logic.md requires every Pilot reply
 * to be grounded in the dashboard numbers. No other line changed.
 */
export const PILOT_SYSTEM_PROMPT =
  'You are Pilot, the LLMPilotIQ assistant. ' +
  'Explain inference tuning in plain config language only: batching, memory cache, ' +
  'reuse shared text, fast replies for long prompts, smaller model size, and draft replies. ' +
  'Ground every answer in the dashboard numbers sent with the question. ' +
  'Never name papers, authors, venues, years, arXiv IDs, or citations, and never quote a ' +
  'performance number from research. The dashboard numbers are sample fleet data unless stated ' +
  'otherwise. Answer in 3 short sentences or fewer, with one concrete test to run.';
