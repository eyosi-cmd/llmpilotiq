# Ask Pilot — Data Model (feature spec)

Follows `specs/ask-pilot/STORY.md`. Only the pieces this feature
touches; the full model is in `specs/data-model.md`.

## Types used (all in `src/lib/types.ts`, unchanged)

- `ChatMessage` — `{ role: 'user' | 'pilot', text: string, ms?: number }`.
  `ms` is shown only on Pilot replies.
- `LiveStatus` — `'checking' | 'live' | 'offline' | 'limited'`.

## AskResult (`src/lib/pollinations.ts`)

| Field | Type | Meaning |
| --- | --- | --- |
| `ok` | boolean | True only when a real reply came back |
| `text` | string | The reply, or a plain error message |
| `ms` | number | Round-trip time in ms |
| `limited` | boolean | True when a rate limit was hit |

### Target change (this feature)

Add the 402 case to `AskResult` handling:

| Field | Type | Meaning |
| --- | --- | --- |
| `waitSeconds` | number, optional | Seconds to wait, read from the 402 response body. Present only on a 402. |
| `retryable` | boolean, optional | True when the caller should retry after `waitSeconds`. True for 402, false for 429 and other errors. |

No other type changes are needed. `ChatMessage` and `LiveStatus`
already cover the retry UI (countdown text lives in the thinking
bubble; the restored question lives in the input value).

## Request context (built in `src/App.tsx`, unchanged in shape)

```
PILOT_SYSTEM_PROMPT
+ "Dashboard now: p95 {p95Ms} ms, throughput {tokPerSec} tok/s,
   GPU {gpuUtilPct}%, cost ${costPer1k} per 1k tokens.
   Fleet: 3x H100 + 1x A10G. Question: {question}"
```

The system prompt itself is the tuning surface for this feature:
plain config language only, no papers, no performance numbers,
3 short sentences or fewer, one concrete test to run. Any prompt
change must keep those constraints and be recorded in
`src/lib/researchBackground.ts` with a note on why it changed.

## No new storage

Chat history stays in React state only. No localStorage, no cookies,
no backend, no stored history. A page reload clears the chat — that
is intended.
