# Ask Pilot — Implementation Plan (feature plan)

> Connection and retry notes here describe the original design. See the
> [current API contract](../api-contract.md) for the updated behavior.
Follows `specs/ask-pilot/STORY.md` and the feature specs in
`specs/ask-pilot/`. DSPI phase 3 (Planning). Do not start coding until
this plan is reviewed.

## Phase 1 — 402 retry in `src/lib/pollinations.ts`

Tasks:

1. Extend `AskResult` with `waitSeconds?: number` and
   `retryable?: boolean`.
2. On HTTP 402, parse the wait seconds from the response body and
   return `{ ok: false, limited: true, retryable: true, waitSeconds }`.
3. Keep the existing 429 behavior unchanged
   (`limited: true, retryable: false`, honest message).
4. Keep the empty-body and other-error messages unchanged.
5. Respect the `AbortSignal`, including while waiting between retries.

Success: a 402 returns `retryable: true` with a positive
`waitSeconds`; a 429 still returns `retryable: false`.

## Phase 2 — Retry + restore in `src/App.tsx`

Tasks:

1. In `ask()`, loop up to 3 retries when the result is retryable.
   Wait `waitSeconds` between tries.
2. While waiting, show a countdown in the thinking bubble
   ("Retrying in Ns…"). Disable the Ask button during the countdown.
3. After the 3rd failed retry, show accurate wording with the real
   wait and put the user's question back in the input.
4. Do not clear the input on failure. Do not re-send without the user
   seeing the countdown.
5. Keep the existing offline / limited banners and the "no answer was
   faked" messages.

Success: a 402 question retries on its own up to 3 times, then the
question is back in the input ready to resend.

## Phase 3 — Prompt tuning in `src/lib/researchBackground.ts`

Tasks:

1. Review `PILOT_SYSTEM_PROMPT` against the acceptance criteria:
   grounded in the dashboard numbers, plain language, 3 short
   sentences or fewer, one concrete test to run, never name papers,
   never quote research numbers.
2. Change the prompt only if a test reply breaks one of those rules.
   Record why any line changed in a code comment.
3. Do not render any part of this file in the UI. Do not add citations.

Success: test replies meet all of STORY.md acceptance criteria 1–2.

## Phase 4 — Plain labels

Tasks:

1. Change "Throughput" to "Output" in the KPI card and the models
   table header in `src/App.tsx` (also the chart aria-label if it
   says it).
2. Grep the whole `src/` tree for the banned marketing word and for
   paper names / arXiv IDs in rendered copy. Zero matches in rendered
   copy before this phase is done.

Success: no "Throughput" label and no banned word in any rendered copy.

## Phase 5 — Verify

Tasks:

1. `npm run typecheck` — exit 0.
2. `npm run build` — exit 0.
3. `npm run preview` smoke test — page loads, HTTP 200.
4. Manual checks, in order:
   - Ask "Why is my p95 842 ms?" — reply uses 842 ms, plain words,
     3 sentences or fewer, one test to run, no paper named.
   - Ask a preset question — same checks.
   - Force a limit if possible (rapid repeat asks) — countdown shows,
     auto-retry happens, question restores on final failure.
   - Phone width (360px) — no horizontal scroll, chips stack, input
     does not zoom, targets at least 48px.
5. Update these specs if any behavior differs from what they say.
   Specs and code stay in sync.

## Risks

| Risk | Mitigation |
| --- | --- |
| Provider changes the 402 body format, so wait seconds cannot be parsed | Fall back to 45 seconds and say so; never fail silently. |
| The model names a paper despite the prompt | Tighten the system prompt; treat as a defect, not a feature. |
| Retry loop runs while the user navigates away | Respect the `AbortSignal`; cancel on unmount. |
| The provider's limit changes from ~45s | Read the wait from the response, never hard-code 45s as the only value. |

## Out of scope (do not add in this feature)

- Model training or weight changes.
- A different model provider.
- A backend, database, accounts, billing, or stored chat history.
- Changing the optimizer thresholds in `src/lib/recommend.ts`.
- A real benchmark runner.
