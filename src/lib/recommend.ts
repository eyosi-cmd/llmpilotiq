import type { Goal, LabInput, LabVerdict } from './types';

/**
 * Rule-based recommendation from the papers in src/lib/research.ts.
 * This is a heuristic over the workload profile, not a measured
 * benchmark. Every rule maps to a paper's stated trigger condition.
 */
export function recommend(input: LabInput): LabVerdict {
  const techniques: string[] = ['Continuous batching (Orca)'];
  const why: string[] = [
    'Continuous batching is the default in every modern serving engine, so it is the baseline, not the differentiator.',
  ];

  if (input.promptTokens >= 1024) {
    techniques.push('FlashAttention');
    why.push(
      `Prompts average ${input.promptTokens} tokens, so attention is memory-bound. FlashAttention avoids writing the N×N matrix to HBM.`,
    );
  }

  if (input.sharedPrefixPct >= 60) {
    techniques.push('RadixAttention / prefix cache (SGLang)');
    why.push(
      `${input.sharedPrefixPct}% of prompt tokens are shared, so a radix-tree KV cache reuses work instead of recomputing it.`,
    );
  } else if (input.sharedPrefixPct >= 30) {
    techniques.push('PagedAttention KV sharing (vLLM)');
    why.push(
      `${input.sharedPrefixPct}% shared prefix is worth sharing, but not enough to make a radix tree the first choice.`,
    );
  }

  if (input.outputSpread >= 60) {
    techniques.push('Continuous batching, tuned (Orca)');
    why.push(
      `Output lengths vary a lot (spread ${input.outputSpread}/100), so static batching would block short requests behind long ones.`,
    );
  }

  if (input.promptTokens >= 2048 && input.concurrency >= 16) {
    techniques.push('Chunked prefill (Sarathi-Serve)');
    why.push(
      `Long prompts (${input.promptTokens} tokens) arriving at concurrency ${input.concurrency} stall decodes unless prefill is chunked.`,
    );
  }

  if (input.goal === 'cost') {
    techniques.push('AWQ INT4 (MLSys ’24)');
    why.push(
      'The goal is cost, and decode is memory-bound: INT4 weights cut the bytes read per token.',
    );
  }

  if (input.goal === 'latency' && input.concurrency <= 32) {
    techniques.push('Speculative decoding');
    why.push(
      'The goal is latency at modest concurrency, where spare compute can verify draft tokens in parallel.',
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
        input.outputSpread >= 60
          ? 'Continuous batching, iteration-level scheduling'
          : 'Continuous batching, default',
      prefill:
        input.promptTokens >= 2048 && input.concurrency >= 16
          ? 'Chunked prefill, 512-token chunks'
          : 'Full prefill',
      cache:
        input.sharedPrefixPct >= 60
          ? 'Radix tree, longest-prefix-first scheduling'
          : 'PagedAttention blocks, KV sharing on',
      quantization: input.goal === 'cost' ? 'AWQ INT4 (W4A16)' : 'FP16',
      decoding:
        input.goal === 'latency' && input.concurrency <= 32
          ? 'Speculative decoding, small draft model'
          : 'Standard autoregressive decoding',
    },
  };
}

function headlineFor(input: LabInput, techniques: string[]): string {
  const goalWord: Record<Goal, string> = {
    latency: 'lowest latency',
    throughput: 'highest throughput',
    cost: 'lowest cost',
  };
  const lead = techniques[1] ?? techniques[0];
  return `For ${goalWord[input.goal]} on this workload, start with ${lead}.`;
}
