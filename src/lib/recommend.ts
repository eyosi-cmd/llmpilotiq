import type { Goal, LabInput, LabVerdict } from './types';

/**
 * Rule-based recommendation from the background research module
 * (src/lib/researchBackground.ts). The thresholds below are unchanged:
 * reuse shared text at 60%+ shared start (30%+ for memory cache),
 * split long prompts at 2,048+ tokens with 16+ peak load, draft replies
 * only at 32 or fewer requests at once. This is a heuristic over the
 * workload profile, not a measured benchmark. The UI and any reply must
 * use plain config language only — never name papers.
 */
export function recommend(input: LabInput): LabVerdict {
  const techniques: string[] = ['Batching'];
  const why: string[] = [
    'Batching is the default in every modern serving engine, so it is the baseline, not the differentiator.',
  ];

  if (input.promptTokens >= 1024) {
    techniques.push('Fast replies for long prompts');
    why.push(
      `Prompts average ${input.promptTokens} tokens, so attention is memory-bound. Fast replies avoid writing the full attention table to slow memory.`,
    );
  }

  if (input.sharedPrefixPct >= 60) {
    techniques.push('Reuse shared text');
    why.push(
      `${input.sharedPrefixPct}% of prompt tokens are shared, so reusing shared text reuses work instead of doing it again.`,
    );
  } else if (input.sharedPrefixPct >= 30) {
    techniques.push('Memory cache');
    why.push(
      `${input.sharedPrefixPct}% shared start is worth sharing, but not enough to make reusing shared text the first choice.`,
    );
  }

  if (input.outputSpread >= 60) {
    // Replace the baseline entry instead of listing Batching twice.
    techniques[0] = 'Batching, tuned';
    why.push(
      `Reply lengths vary a lot (spread ${input.outputSpread}/100), so fixed groups would block short requests behind long ones.`,
    );
  }

  if (input.promptTokens >= 2048 && input.concurrency >= 16) {
    techniques.push('Split long prompts, 512-token chunks');
    why.push(
      `Long prompts (${input.promptTokens} tokens) arriving at peak load ${input.concurrency} stall replies unless prompt work is split into 512-token pieces.`,
    );
  }

  if (input.goal === 'cost') {
    techniques.push('Smaller model size');
    why.push(
      'The goal is cost, and replies are memory-bound: smaller weights cut the bytes read per reply.',
    );
  }

  if (input.goal === 'latency' && input.concurrency <= 32) {
    techniques.push('Draft replies');
    why.push(
      'The goal is speed at modest peak load, where spare compute can check draft replies at once.',
    );
  }

  const headline = headlineFor(input, techniques);

  return {
    headline,
    techniques,
    why,
    estimatedEffect:
      'Rule-based estimate only. Re-run the Replay step with real prompts to measure p95 and cost before shipping.',
    config: {
      batching:
        input.outputSpread >= 60 ? 'Batching, step-by-step scheduling' : 'Batching, default',
      prefill:
        input.promptTokens >= 2048 && input.concurrency >= 16
          ? 'Split long prompts, 512-token chunks'
          : 'Full prompt at once',
      cache:
        input.sharedPrefixPct >= 60
          ? 'Reuse shared text, longest shared start first'
          : input.sharedPrefixPct >= 30
            ? 'Memory cache blocks, sharing on'
            : 'Memory cache blocks, sharing off',
      quantization: input.goal === 'cost' ? 'Smaller model size (4-bit weights)' : 'Full size (16-bit weights)',
      decoding:
        input.goal === 'latency' && input.concurrency <= 32
          ? 'Draft replies, small draft model'
          : 'Standard replies, one token at a time',
    },
  };
}

function headlineFor(input: LabInput, techniques: string[]): string {
  const goalWord: Record<Goal, string> = {
    latency: 'lowest latency',
    throughput: 'highest output',
    cost: 'lowest cost',
  };
  const lead = techniques[1] ?? techniques[0];
  return `For ${goalWord[input.goal]} on this workload, start with ${lead}.`;
}
