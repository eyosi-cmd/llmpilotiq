# LLMPilotIQ — Business Logic (global spec)

Source of truth for how the app decides things. Discovered from the code in
`src/` on 2026-12-03. If code and this file disagree, the code is wrong
until this file is updated and the code follows it.

## What the app is

LLMPilotIQ answers one question: **which inference config is best for this
workload, and what will it cost?** It is a benchmark and optimization tool
for AI inference, not a gateway. There is no billing and no API key.

## Honesty rules (apply everywhere)

1. Dashboard KPIs, the 24h chart, the GPU fleet, and the models table are
   **sample fleet data**, hard-coded in `src/lib/sampleData.ts`. The UI must
   label them as sample. Never present them as live measurements.
2. The only live data is the Pollinations model status and the Ask Pilot
   replies.
3. Optimizer verdicts are **rule-based estimates, not measured benchmarks**.
   The UI and every Pilot reply must say so when it matters, and must never
   quote a performance number from research.
4. Never fake an answer. If the model is offline, limited, or errors, say so
   plainly and offer a retry. Never invent a reply.

## The 7-step process

Ingest → Profile → Diagnose → Search → Replay → Rank → Ship & Verify.
Defined in `src/lib/pipeline.ts`. Each step has an exit gate, and a step
counts as done only when its gate passes:

| Step | Exit gate |
| --- | --- |
| 1 Ingest | At least 200 prompts, with input and output lengths recorded |
| 2 Profile | Profile summary saved with the workload, not guessed |
| 3 Diagnose | One bottleneck named, with the metric that proves it |
| 4 Search | Same prompts, same hardware, same metric definitions for every run |
| 5 Replay | Every config ran the full replay, with no config skipped |
| 6 Rank | A ranked table exists, with a winner and a reason for each rank |
| 7 Ship & Verify | Live p95 and cost recorded next to the lab prediction |

## Optimizer Lab rules (`src/lib/recommend.ts`)

`recommend(input: LabInput): LabVerdict`. Thresholds, in order:

- Shared prefix 60% or more → prefix cache. 30% or more → paged KV cache.
- Prompts 1,024 tokens or more → fast attention.
- Prompts 2,048 tokens or more at 16+ concurrent requests → chunked
  prefill, 512-token chunks.
- Output spread 60 or more → continuous batching, tuned.
- Goal is cost → INT4 quantization.
- Goal is latency at 32 or fewer concurrent requests → speculative decoding.
- Continuous batching is the default baseline in every verdict.

Do not change a threshold without re-checking the background research in
`src/lib/researchBackground.ts` and updating this file in the same change.

## Ask Pilot rules

- Ask Pilot answers must be **grounded in the current Optimizer Lab
  settings and verdict**, plus the dashboard's labelled sample numbers:
  p95, output, GPU use, and cost, plus the fleet (3× H100 + 1× A10G).
  The question is sent together with those values and the system prompt,
  and Pilot stays consistent with the lab verdict unless it explains why
  not.
- Answers use **plain, simple language** and plain config language only.
  No long jargon in the UI or in replies.
- **Research stays in the background.** Paper names, authors, venues,
  years, arXiv IDs, and citations never appear in the UI and Pilot never
  names them in a reply. The research notes live only in
  `src/lib/researchBackground.ts`, which is never rendered.
- A reply is **3 short sentences or fewer, with one concrete test to run**.
- Live status is true only when `openai-fast` is actually in the provider's
  `/models` list. Anything else is offline, never assumed live.
- Rate limits are handled honestly: on a limit response, show the wait,
  count down, and retry on its own (up to 3 tries). On final failure, put
  the user's question back in the box so one tap resends it. Never fake
  an answer while limited. See `specs/api-contract.md` and
  `specs/ask-pilot/ask-pilot-api-contract.md`.
- The banned marketing word the user banned on 2026-12-02 must not appear
  in any UI copy, README, or Pilot reply. It appears only in the MIT
  LICENSE boilerplate, which must not be edited.

## Config options (`src/lib/configOptions.ts`)

Six plain-language options shown in the UI: continuous batching, paged KV
cache, prefix cache, fast attention + chunked prefill 512, INT4
quantization, speculative decoding. Each has a plain "what it is" and a
"use when". No citations here.

## Out of scope

- No real benchmark runner yet. The Replay step is described, not run;
  `sampleData.ts` stands in for it until a real runner (vLLM / TGI
  workers, Postgres, Redis, Prometheus) exists.
- No accounts, no billing, no backend. The only stored data is the lab
  settings and pipeline progress in the browser's `localStorage`; chat
  history is never stored.
- No model training or weight changes. "Fine-tune" in this repo means
  tuning the prompt, the context sent, and the retry behavior — never
  training a model.
