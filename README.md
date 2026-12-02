# LLMPilotIQ — Inference Performance Lab

LLMPilotIQ answers one question: **which inference config gives the best performance for this workload, and what will it cost?**

This is the PerfLab idea (Idea 9) from the SaaS prototype notes: a benchmark and optimization tool for AI inference, not another LLM gateway. The gateway market is already crowded (LiteLLM, Cloudflare AI Gateway, Vercel AI Gateway, Portkey, Helicone, OpenRouter). The gap here is narrower: help small teams that have no dedicated inference engineer pick the right config, with a reproducible report.

Free to run. No billing, no API key for the live model panel.

## What it does

- **Dashboard** — 4 KPIs (p95 latency, throughput, GPU utilization, cost per 1k tokens), one 24h performance chart, GPU fleet (3× H100 80GB + 1× A10G 24GB), a simple models table, and 3 recommendations. Dashboard KPIs are labelled sample fleet data; they are not live GPU measurements.
- **Full process — 7 steps** — Ingest → Profile → Diagnose → Search → Replay → Rank → Ship & Verify. Each step has an exit gate, and a step counts as done only when its gate passes.
- **Research Optimizer** — 7 algorithm cards, each grounded in a real paper, with the paper number quoted from the abstract and a link to the source.
- **Optimizer Lab** — Sliders for prompt length, shared-prefix share, output spread, concurrency, and goal (latency / throughput / cost). The verdict follows the papers' trigger rules via the typed `recommend(input: LabInput): LabVerdict` function in `src/lib/recommend.ts`. The verdict is a rule-based estimate, not a measured benchmark.
- **Ask Pilot — live free model** — Pollinations.ai `openai-fast`, no API key, no sign-up. Status shows live only when `openai-fast` is actually in the provider's `/models` list. If the free daily limit is hit (HTTP 429), the panel says so plainly instead of faking an answer.

## Research the optimizer is built on

Numbers below are quoted from the papers' abstracts, verified 2026-12-02. Do not edit a number without re-checking the paper.

| Technique | Paper | Number as stated in the paper |
| --- | --- | --- |
| Continuous batching | Orca, OSDI '22 — https://www.usenix.org/conference/osdi22/presentation/yu | Up to 36.9× throughput vs FasterTransformer on GPT-3 175B, at the same latency |
| PagedAttention / vLLM | SOSP '23, arXiv:2309.06180 — https://arxiv.org/abs/2309.06180 | vLLM improves throughput by 2–4× at the same latency vs FasterTransformer and Orca |
| FlashAttention | NeurIPS '22, arXiv:2205.14135 — https://arxiv.org/abs/2205.14135 | 3× speedup on GPT-2 (seq. length 1K) and 2.4× on Long-Range Arena |
| RadixAttention / SGLang | arXiv:2312.07104 — https://arxiv.org/abs/2312.07104 | Up to 6.4× higher throughput vs state-of-the-art inference systems |
| Chunked prefill | Sarathi-Serve, OSDI '24 — https://www.usenix.org/conference/osdi24/presentation/agrawal | 3.7× serving capacity vs vLLM on Yi-34B, and 5.6× on a Falcon-180B pipeline-parallel deployment |
| AWQ INT4 | MLSys '24 Best Paper, arXiv:2306.00978 — https://arxiv.org/abs/2306.00978 | TinyChat offers more than 3× speedup over Hugging Face FP16; AWQ is 1.85× faster than cuBLAS FP16 |
| Speculative decoding | ICML 2023, arXiv:2211.17192 — https://arxiv.org/abs/2211.17192 | 2×–3× acceleration on T5-XXL vs the standard T5X implementation, with identical outputs |

## Architecture

```
Users (dashboard / CLI / TS SDK)
  -> Control plane (TypeScript, this app)
    -> Optimizer Lab (recommend(), papers' trigger rules)
    -> Benchmark runner (replay workload, dataset hash, p95 / tok/s / GPU util)
    -> Research engine (Orca, PagedAttention, FlashAttention, RadixAttention, Sarathi, AWQ)
    -> Model servers (vLLM, TGI, SGLang; FP16 / INT8 / FP8)
    -> GPU fleet (3x H100 + 1x A10G)
  -> Storage: Postgres (runs, configs), Redis (queue, cache), Parquet (reports)
  -> Live model: Pollinations.ai openai-fast (no key, free tier)
```

In this prototype the benchmark runner and GPU fleet are simulated with labelled sample data in `src/lib/sampleData.ts`. The live pieces are the Pollinations connection check and the Ask Pilot replies. A production version would swap `sampleData.ts` for a real runner (vLLM / TGI workers, Postgres, Redis, Prometheus + nvidia-smi metrics).

## Run it

```bash
npm install
npm run dev      # local dev server
npm run typecheck
npm run build    # typecheck + production build, output in dist/
npm run preview  # serve the production build
```

Requires Node 20+.

## Project layout

```
src/
  main.tsx            Entry point
  App.tsx             Dashboard, pipeline, lab, Ask Pilot
  index.css           Light mode only, clean and simple
  lib/
    types.ts          LabInput, LabVerdict, ResearchCard, PipelineStep
    research.ts       7-step pipeline + 7 research cards with sources
    recommend.ts      recommend(): papers' trigger rules -> verdict
    pollinations.ts   Free-model live check + ask, 429 handled honestly
    sampleData.ts     Labelled sample fleet data (KPIs, chart, fleet, models)
```

## Tradeoffs

- **Chosen:** rule-based optimizer in the browser, so anyone can run it with no backend or GPU. Given up: measured benchmarks — the verdict is an estimate until the Replay step runs real prompts on real hardware.
- **Chosen:** Pollinations free tier for the live panel, so there is no key to manage. Given up: model choice and rate limits — the free tier can hit a daily limit, and the panel says so instead of faking a reply.
- **Chosen:** sample fleet data, clearly labelled. Given up: live GPU metrics, which would need a real cluster and a backend.

## License

MIT. See `LICENSE`.
