/**
 * Plain config options shown in the UI. No paper names, venues, years,
 * or citations here — the research behind these rules lives in
 * src/lib/researchBackground.ts and is never rendered.
 */
export interface ConfigOption {
  id: string;
  name: string;
  what: string;
  useWhen: string;
}

export const CONFIG_OPTIONS: ConfigOption[] = [
  {
    id: 'continuous-batching',
    name: 'Continuous batching',
    what: 'Schedule work at every decode step instead of waiting for a whole batch to finish, so short requests are not blocked by long ones.',
    useWhen: 'Use when output lengths vary a lot. That is when fixed batching wastes the most GPU time.',
  },
  {
    id: 'paged-kv-cache',
    name: 'Paged KV cache',
    what: 'Store the KV cache in fixed-size blocks instead of one long block per request, so memory is shared and almost nothing is wasted on fragmentation.',
    useWhen: 'Use when the KV cache is the limit: long prompts, long outputs, or high concurrency.',
  },
  {
    id: 'prefix-cache',
    name: 'Prefix cache',
    what: 'Remember the KV cache for the start of a prompt, so requests that share a system prompt, document, or chat history reuse it instead of recomputing it.',
    useWhen: 'Use when more than about 60% of prompts share a prefix: RAG, agents, or multi-turn chat.',
  },
  {
    id: 'fast-attention',
    name: 'Fast attention + chunked prefill 512',
    what: 'Keep attention work in fast on-chip memory instead of writing the full attention matrix to slow memory, and split long prefills into 512-token chunks interleaved with decode steps so a long prompt never stalls every decode in flight.',
    useWhen: 'Use when prompts are long (1,024+ tokens) and decodes are running at the same time.',
  },
  {
    id: 'int4',
    name: 'INT4 quantization',
    what: 'Store model weights in 4 bits instead of 16, protecting the small set of weights that matter most, so each token reads far fewer bytes from memory.',
    useWhen: 'Use when decode is memory-bound and weights dominate traffic, or the model barely fits the GPU.',
  },
  {
    id: 'speculative-decoding',
    name: 'Speculative decoding',
    what: 'A small draft model proposes several tokens; the large model checks them all in parallel. The output is identical to the large model alone.',
    useWhen: 'Use when decode is memory-bound, the goal is latency, and concurrency is modest so spare compute is available.',
  },
];
