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
    what: 'Run requests together without making short replies wait for a whole batch.',
    useWhen: 'Reply lengths vary',
  },
  {
    id: 'paged-kv-cache',
    name: 'Memory cache',
    what: 'Store reply memory in small blocks to waste less space.',
    useWhen: 'Memory is the limit',
  },
  {
    id: 'prefix-cache',
    name: 'Reuse shared text',
    what: 'Reuse the shared start. Skip repeat work.',
    useWhen: '60%+ of prompt tokens in a shared prefix',
  },
  {
    id: 'fast-attention',
    name: 'Fast replies for long prompts',
    what: 'Process long prompts in smaller chunks to avoid blocking replies.',
    useWhen: 'Prompts 1,024+ tokens',
  },
  {
    id: 'int4',
    name: 'Smaller model size (check quality first)',
    what: '4-bit weights. Fewer bytes per reply.',
    useWhen: 'Cost first · check quality',
  },
  {
    id: 'speculative-decoding',
    name: 'Draft replies (low load only)',
    what: 'Small model drafts. Big model checks.',
    useWhen: 'Speed · low load',
  },
];
