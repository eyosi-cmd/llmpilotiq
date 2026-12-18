# Ask Pilot — Fine-tune the answers

> Connection and retry notes here describe the original design. See the
> [current API contract](../api-contract.md) for the updated behavior.
## Feature Description

Ask Pilot is the live-model chat at the top of the LLMPilotIQ dashboard.
It answers questions about the dashboard's own workload using the live
Pollinations `openai-fast` model. Right now its answers are decent but
fragile: the prompt, the context, and the retry behavior were written
once and never tuned as a feature. This feature fine-tunes Ask Pilot so
its answers are reliably grounded, plain, and honest — every time.

"Fine-tune" here means tuning the **prompt, the context sent, and the
retry behavior**. It does **not** mean training a model or changing
weights. No model training is in scope, ever, for this feature.

## Vision Statement

A user asks about their own numbers — "Why is my p95 842 ms?" — and
Pilot answers in plain words, using those exact numbers, with one
concrete test to run. If the model is busy or limited, Pilot waits and
retries on its own instead of dying, and never fakes an answer.

## Value

- **Grounded answers:** every reply uses the dashboard's own metrics
  (p95, output, GPU use, cost), so answers are about *this* workload,
  not generic advice.
- **Plain language:** short, simple words. No long jargon, no research
  citations, no paper names in the UI or in replies.
- **Honest under limits:** the provider allows about one reply every
  45 seconds per network. Pilot rides that out with a countdown and
  retries, instead of showing a dead end.
- **Trust:** a failed or limited reply restores the question, so the
  user never loses what they typed and never gets a made-up answer.

## General Architecture

- No new backend. The browser calls Pollinations directly, as today.
- `src/lib/pollinations.ts` — live check (`/models`) + ask + limit
  handling. This is where the 402 retry lives.
- `src/lib/researchBackground.ts` — the system prompt (background
  only, never rendered) + the research notes behind the optimizer
  thresholds. Pilot never names papers, authors, venues, years,
  arXiv IDs, or citations.
- `src/App.tsx` — the `ask()` flow: build context (system prompt +
  dashboard numbers + question), send, show the reply, handle limits.
- `src/lib/sampleData.ts` — the dashboard numbers themselves
  (sample fleet data, labelled as sample).

## Business Context

LLMPilotIQ is a portfolio prototype for a senior software engineer
role. Ask Pilot is the only live piece of the app — everything else on
the dashboard is labelled sample data. If Pilot gives generic,
jargon-heavy, or faked answers, the whole product loses trust. Getting
Pilot right matters more than any other single feature.

## Technology Stack

React 19 + TypeScript + Tailwind CSS v4 + Vite 6. Light mode only.
Pollinations.ai `openai-fast`, no API key, no sign-up. No backend,
no database, no stored user data.

## Feature Boundaries

**In scope:**

- Tune the system prompt so replies stay grounded in the dashboard
  numbers, plain, short (3 sentences or fewer), and end with one
  concrete test to run.
- Retry on the 402 rate limit: read the wait seconds from the
  response, show a countdown, retry on its own up to 3 times.
- On final failure, restore the user's question in the input so one
  tap resends it.
- Keep the 429 handling that already exists (daily limit, honest
  message, no faked answer).
- Plain UI labels in the chat area and the KPI/table labels it refers
  to ("Output", not "Throughput").
- Keep TypeScript + Tailwind + light mode. No new dependencies unless
  the plan justifies them.

**Out of scope:**

- Model training, weight changes, or a different model provider.
- A backend, database, accounts, billing, or stored chat history.
- A real benchmark runner (that is a separate feature).
- Changing the optimizer thresholds in `src/lib/recommend.ts`
  (those change only with a research re-check).
- Editing the MIT LICENSE boilerplate.

## Current state — known gaps (2026-12-03, fixed 2026-12-03)

1. **402 retry is missing in the repo.** — Fixed: `src/lib/pollinations.ts`
   now parses the wait seconds from a 402 and returns `retryable: true`,
   and `src/App.tsx` shows a countdown and retries up to 3 times, then
   restores the question.
2. **"Throughput" label drift.** — Fixed: the repo `src/App.tsx` now says
   "Output" in the KPI card and the models table header, matching the
   dashboard artifact.
3. **System prompt is untested.** There is no check that replies stay
   within 3 sentences, name no papers, and quote no research numbers.
   This feature adds those checks as acceptance criteria.

## Acceptance criteria

1. A Pilot reply uses the dashboard's own numbers when the question is
   about them (p95, output, GPU use, cost).
2. A reply is 3 short sentences or fewer, in plain language, with one
   concrete test to run, and names no paper, author, venue, year,
   arXiv ID, or citation.
3. On a 402 limit, the chat shows a countdown and retries up to 3
   times on its own; on final failure the question is back in the
   input, ready to resend.
4. On a 429 limit, the honest "limit hit, no answer faked" message
   still shows.
5. No faked answer on any error, limit, or offline state.
6. UI labels in and around the chat say "Output", not "Throughput".
7. `npm run typecheck` and `npm run build` pass. No UI breakage.
