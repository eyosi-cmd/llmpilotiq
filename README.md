# LLMPilotIQ — Inference Performance Lab

Live: https://llmpilotiq.vercel.app (deployed from this repo's `main` branch)

LLMPilotIQ answers one question: **which inference config gives the best performance for this workload, and what will it cost?**

This is the PerfLab idea (Idea 9) from the SaaS prototype notes: a benchmark and optimization tool for AI inference, not another LLM gateway. The gateway market is already crowded (LiteLLM, Cloudflare AI Gateway, Vercel AI Gateway, Portkey, Helicone, OpenRouter). The gap here is narrower: help small teams that have no dedicated inference engineer pick the right config, with a reproducible report.

The lab and Ask Pilot do not require a visitor account. Ask Pilot uses only free Cloudflare Workers AI and shares the app owner’s Workers Free quota.

## What it does

- **Optimizer Lab (first on the page)** — Sliders for prompt length, shared-start share, output spread, peak load, and goal (latency / output / cost). The verdict follows the plain config rules via the typed `recommend(input: LabInput): LabVerdict` function in `src/lib/recommend.ts`. The verdict is a rule-based estimate, not a measured benchmark. Lab settings and pipeline progress are saved in the browser (`localStorage`); chat is not saved. A Reset lab button restores the defaults.
- **Fictional dashboard example**: Optional, collapsed by default. Contains illustrative latency, output throughput, GPU use and cost per 1,000 tokens, plus an example hourly chart, fleet and model rows. These numbers are not collected from any service or workload. The homepage shows no measured benchmark results.
- **Full process — 7 steps** — Ingest → Profile → Diagnose → Search → Replay → Rank → Ship & Verify. Each step has an exit gate, and a step counts as done only when its gate passes.
- **Config options** — Plain-language cards for each config choice: batching, memory cache, reuse shared text, fast replies for long prompts, smaller model size, and draft replies. No citations in the UI.
- **Ask Pilot**: Asks Google Gemma 4 on Cloudflare Workers AI about the current lab settings and verdict. If the chat is busy, over its limit, or cannot reply, it leaves the question in the input and can show the lab’s local suggestion separately, never as an AI reply.

## How the optimizer picks a config

The verdict is a rule-based estimate from the workload profile, not a measured benchmark. The plain rules, in `src/lib/recommend.ts`:

- Shared start 60% or more → reuse shared text. 30% or more → memory cache.
- Prompts 1,024 tokens or more → fast replies for long prompts.
- Prompts 2,048 tokens or more at 16+ requests at once → split long prompts, 512-token chunks.
- Output spread 60 or more → batching, tuned.
- Goal is cost → smaller model size. Goal is latency at 32 or fewer requests at once → draft replies.

The research behind these thresholds lives in `src/lib/researchBackground.ts`. It is background only: it is never rendered in the UI and Ask Pilot never names it in a reply.

## Architecture

```
Users (dashboard / CLI / TS SDK)
  -> Control plane (TypeScript, this app)
    -> Optimizer Lab (recommend(), plain config rules)
    -> Benchmark runner (replay workload, dataset hash, p95 / tok/s / GPU util)
    -> Config engine (batching, memory cache, reuse shared text, fast replies for long prompts, smaller model size)
    -> Model servers (self-hosted; full size / smaller size)
    -> GPU fleet (3x H100 + 1x A10G)
  -> Storage: Postgres (runs, configs), Redis (queue, cache), Parquet (reports)
  -> Live model: Cloudflare Workers AI (server-side Workers Free token)
```

There is no benchmark runner or fleet connection. The optional example is fictional data from `src/lib/sampleData.ts`. Ask Pilot replies are live once the app owner configures the server credentials. The per-reply timer measures elapsed server time from the Cloudflare request through its full response; it excludes the visitor-to-app round trip and is not a benchmark. A production version would swap `sampleData.ts` for a real runner (self-hosted workers, Postgres, Redis, Prometheus + nvidia-smi metrics).

## Run it

```bash
npm install
npm run dev      # local dev server
npm run typecheck
npm run build    # typecheck + production build, output in dist/
npm run preview  # serve the production build
```

Requires Node 20+. Vite alone runs the frontend. For live chat locally, run it through Vercel's local server with the server-only environment variable configured. Use `npm test` for the API tests; they mock the Workers AI endpoint and do not use a key or quota.

### Enable free chat

1. Verify the intended Cloudflare account is on **Workers Free**. Do not enable Workers Paid, enter a card, or set up prepaid gateway credits for this app.
2. Supply `CLOUDFLARE_ACCOUNT_ID`, a token scoped to Workers AI in that account as `CLOUDFLARE_WORKERS_AI_TOKEN`, and set `CLOUDFLARE_WORKERS_FREE_CONFIRMED=1` only after that check. Do not use a `VITE_` prefix, commit a key, or share a key in a message. If the Workers plan changes, disable the app connection before it can incur charges.
3. Keep a host limit on POST `/api/ask` before sharing the chat publicly. Deploy and verify an actual reply before claiming the live connection works.

The preview uses only the free-eligible `@cf/google/gemma-4-26b-a4b-it` model. Workers Free stops at its shared 10,000-neuron daily cap without a paid fallback. The app makes one request for each Ask, never stores inference data, and clearly labels the separate rule-based lab suggestion when the model cannot reply. The question and current lab settings are processed by Cloudflare. Avoid sensitive information. The app does not save chat history.

## Project layout

```
src/
  main.tsx            Entry point
  App.tsx             Dashboard, pipeline, lab, Ask Pilot
  index.css           Light mode only, clean and simple
  lib/
    types.ts          LabInput, LabVerdict, BackgroundResearchCard, PipelineStep
    pipeline.ts       7-step pipeline with exit gates
    configOptions.ts  Plain config options shown in the UI
    researchBackground.ts  Background-only research notes (never rendered)
    recommend.ts      recommend(): plain config rules -> verdict
    askPilot.ts       Same-origin chat and status requests
    sampleData.ts     Labelled sample fleet data (KPIs, chart, fleet, models)
api/ask.js            Server endpoint with free-only model routing
shared/pilot-prompt.js  Server-side Pilot system instructions
```

## Tradeoffs

- **Chosen:** rule-based optimizer in the browser, so anyone can run it with no backend or GPU. Given up: measured benchmarks — the verdict is an estimate until the Replay step runs real prompts on real hardware.
- **Chosen:** Cloudflare Workers AI for the live panel. Visitors need no login. The demo is restricted to Workers Free and does not switch to a paid model.
- **Chosen:** sample fleet data, clearly labelled. Given up: live GPU metrics, which would need a real cluster and a backend.

## License

MIT. See `LICENSE`.
