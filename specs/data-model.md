# LLMPilotIQ — Data Model (global spec)

All types live in `src/lib/types.ts`. There is no backend and no database.
All state is React `useState` in `src/App.tsx`. Nothing is persisted
(no localStorage, no cookies).

## Core types

### LabInput

Workload profile entered in the Optimizer Lab.

| Field | Type | Meaning |
| --- | --- | --- |
| `promptTokens` | number | Mean prompt length in tokens (128–8192) |
| `sharedPrefixPct` | number | Share of prompt tokens that repeat across requests, 0–100 |
| `outputSpread` | number | How varied output lengths are, 0–100 (0 = uniform, 100 = heavy tail) |
| `concurrency` | number | Concurrent requests (1–128) |
| `goal` | `'latency' \| 'throughput' \| 'cost'` | What to optimize for |

### LabVerdict

Result of `recommend(input)`. A rule-based estimate, not a measured
benchmark.

| Field | Type | Meaning |
| --- | --- | --- |
| `headline` | string | One-line verdict, e.g. "For lowest latency on this workload, start with …" |
| `techniques` | string[] | Config techniques to use, plain config language |
| `why` | string[] | One plain reason per technique |
| `estimatedEffect` | string | Qualitative estimate; must say it is an estimate |
| `config.batching` | string | e.g. "Continuous batching, default" |
| `config.prefill` | string | "Full prefill" or "Chunked prefill, 512-token chunks" |
| `config.cache` | string | "Prefix cache, …" or "Paged KV cache blocks, sharing on" |
| `config.quantization` | string | "INT4 quantization (W4A16)" or "FP16" |
| `config.decoding` | string | "Speculative decoding, small draft model" or "Standard autoregressive decoding" |

### PipelineStep

| Field | Type |
| --- | --- |
| `id` | number (1–7) |
| `name` | string (Ingest, Profile, Diagnose, Search, Replay, Rank, Ship & Verify) |
| `what` | string (what the step does) |
| `exitGate` | string (the gate that must pass before the step counts as done) |

### GpuNode

| Field | Type |
| --- | --- |
| `name` | string, e.g. `gpu-01` |
| `model` | string, e.g. `H100 80GB`, `A10G 24GB` |
| `utilPct` | number, 0–100 |
| `tempC` | number, degrees C |
| `status` | `'Healthy' \| 'Near limit'` |

### ModelRow

| Field | Type |
| --- | --- |
| `name` | string, e.g. `Llama 3.1 8B` |
| `engine` | string, e.g. `vLLM`, `SGLang` |
| `p95Ms` | number |
| `tokPerSec` | number |
| `costPer1k` | number, dollars per 1k tokens |

### ChatMessage

| Field | Type |
| --- | --- |
| `role` | `'user' \| 'pilot'` |
| `text` | string |
| `ms` | number, optional — reply time in ms, shown only on Pilot replies |

### LiveStatus

`'checking' | 'live' | 'offline' | 'limited'`. `live` only when
`openai-fast` is in the provider's `/models` list. `limited` when a rate
limit was hit. `offline` when the model is not listed or unreachable.

### BackgroundResearchCard

Background-only record in `src/lib/researchBackground.ts`. **Never
rendered in the UI and never quoted in a reply.**

| Field | Type |
| --- | --- |
| `id` | string, e.g. `orca`, `pagedattention` |
| `name` | string |
| `venue` | string |
| `idea` | string |
| `paperNumber` | string — number exactly as stated in the paper abstract |
| `trigger` | string — when the technique helps |
| `sourceLabel` | string |
| `sourceUrl` | string |

## Sample data (`src/lib/sampleData.ts`)

Labelled sample fleet data, not live measurements:

- `SAMPLE_KPIS`: p95 842 ms, output 4,280 tok/s, GPU 81.3%, cost
  $0.42 per 1k tokens.
- `GPU_FLEET`: 3× H100 80GB (92%, 88%, 84%) + 1× A10G 24GB (61%).
- `MODELS`: Llama 3.1 8B, Llama 3.1 70B, Mistral 7B.
- `CHART_24H`: 24 hourly p95 points.
- `RECOMMENDATIONS`: 3 items (prefix cache, chunk prefills over 2,048
  tokens, INT4 for the 8B model).
- `PRESET_QUESTIONS`: 3 starter questions for Ask Pilot.

## Ask Pilot request context

Each question is sent with this context, built in `src/App.tsx`:

- `PILOT_SYSTEM_PROMPT` from `src/lib/researchBackground.ts`
  (plain config language only, no papers, no performance numbers,
  3 short sentences or fewer, one concrete test to run).
- Dashboard numbers: p95, output, GPU use, cost, fleet.
- The user's question.

## Future data (not in this prototype)

A production version would add Postgres (runs, configs), Redis (queue,
cache), and Parquet (reports), plus a real benchmark runner. None of
that exists yet; do not add tables or schemas without a spec change.
