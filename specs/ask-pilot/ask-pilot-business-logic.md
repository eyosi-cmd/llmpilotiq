# Ask Pilot — Business Logic (feature spec)

Follows `specs/ask-pilot/STORY.md`. Technology-agnostic rules for this
feature; the global rules in `specs/business-logic.md` still apply.

## Rules

### R1 — Ground every answer in the dashboard numbers

- The context sent with each question includes the current dashboard
  numbers: p95 (ms), output (tok/s), GPU use (%), cost per 1k tokens,
  and the fleet (3× H100 + 1× A10G).
- When the question is about a number, the reply must use that number.
  A reply that ignores the dashboard numbers and gives generic advice
  fails this rule.
- The numbers are sample fleet data. The reply must not present them
  as live measurements. If the user asks whether they are live, the
  honest answer is: they are sample data; only the model status and
  the replies are live.

### R2 — Plain, short replies

- A reply is 3 short sentences or fewer.
- Plain, simple language. No long jargon in the UI or in replies.
- Ends with one concrete test to run (e.g. "Try chunked prefill on
  the next replay and compare p95").
- Never quote a performance number from research. The optimizer
  verdicts are rule-based estimates, not measured results.

### R3 — Research stays in the background

- Paper names, authors, venues, years, arXiv IDs, and citations never
  appear in the UI and Pilot never names them in a reply.
- The research notes live only in `src/lib/researchBackground.ts`,
  which is never rendered. The system prompt carries the principles
  (plain config language only) and the hard rule (never name papers).
- If the model names a paper anyway, that is a defect in the prompt,
  not a feature to keep. Tighten the prompt.

### R4 — Never fake an answer

- Offline, limited, error, or empty reply: say so plainly. Never
  invent a reply.
- The chat shows the true status at all times: Live / Daily limit hit
  / Offline / Checking.

### R5 — Ride out the 402 rate limit

- The provider allows about one reply every 45 seconds per network
  and answers 402 when the limit is hit.
- On 402: read the wait seconds from the response body, show a
  countdown in the thinking bubble, and retry on its own, up to
  3 times.
- On final failure after 3 retries: show accurate wording (the real
  wait, not a made-up daily limit) and put the user's question back
  in the input so one tap resends it.

### R6 — Keep the 429 behavior

- On 429: status becomes `limited`, message says the limit was hit,
  no answer was faked, try again later or retry with a shorter prompt.
- This behavior already exists in the repo and must not regress.

### R7 — Plain labels around the chat

- The KPI and models table labels the chat refers to say "Output",
  not "Throughput". The repo currently still says "Throughput" in
  `src/App.tsx` (KPI card and table header) — this feature fixes that
  drift.

## Scenarios

| # | Scenario | Expected |
| --- | --- | --- |
| 1 | "Why is my p95 842 ms?" | Reply uses 842 ms, names the likely cause in plain words, one test to run, 3 sentences or fewer. |
| 2 | "My prompts share a system prompt." | Reply recommends reusing the shared start (prefix cache) in plain words, one test to run. |
| 3 | Model returns 402 | Countdown shows, auto-retry up to 3 times, then question restored in the input. |
| 4 | Model returns 429 | "Daily limit hit" message, no faked answer, status `limited`. |
| 5 | Model not in `/models` list | Status `Offline`, chat disabled, no answer faked. |
| 6 | Empty reply body | Error message, no faked answer. |
| 7 | Reply names a paper | Defect — tighten the system prompt, re-test. |
