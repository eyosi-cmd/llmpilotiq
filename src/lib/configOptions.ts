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
    name: 'Batching',
    what: 'Work on requests as they finish, one step at a time, instead of waiting for a whole group to finish, so short requests are not stuck behind long ones.',
    useWhen: 'Use when reply lengths vary a lot. That is when fixed groups waste the most GPU time.',
  },
  {
    id: 'paged-kv-cache',
    name: 'Memory cache',
    what: 'Store the reply memory in small fixed-size blocks instead of one long block per request, so memory is shared and almost nothing is wasted.',
    useWhen: 'Use when reply memory is the limit: long prompts, long replies, or high peak load.',
  },
  {
    id: 'prefix-cache',
    name: 'Reuse shared text',
    what: 'Remember the reply memory for the start of a prompt, so requests that share a system prompt, document, or chat history reuse it instead of doing the work again.',
    useWhen: 'Use when more than about 60% of prompts share a start: search, agents, or multi-turn chat.',
  },
  {
    id: 'fast-attention',
    name: 'Fast replies for long prompts',
    what: 'Keep attention work in fast on-chip memory instead of writing the full attention table to slow memory, and split long prompts into 512-token chunks mixed in with replies so a long prompt never stalls every reply in flight.',
    useWhen: 'Use when prompts are long (1,024+ tokens) and replies are running at the same time.',
  },
  {
    id: 'int4',
    name: 'Smaller model size — check quality first',
    what: 'Store model weights in 4 bits instead of 16, protecting the small set of weights that matter most, so each reply reads far fewer bytes from memory.',
    useWhen: 'Use when replies are memory-bound and weights dominate traffic, or the model barely fits the GPU.',
  },
  {
    id: 'speculative-decoding',
    name: 'Draft replies (low load only)',
    what: 'A small draft model proposes several replies; the large model checks them all at once. The output is the same as the large model alone.',
    useWhen: 'Use when replies are memory-bound, the goal is speed, and peak load is modest so spare compute is available.',
  },
];
