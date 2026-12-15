# LLMPilotIQ — API Contract (global spec)

There is no backend in this prototype. The only API is the live-model
provider, Pollinations.ai, called straight from the browser. No API key,
no sign-up.

## Provider

- Base URL: `https://text.pollinations.ai`
- Model: `openai-fast` (constant `POLLINATIONS_MODEL` in
  `src/lib/pollinations.ts`)

## Endpoints used

### 1. List models — live check

```
GET https://text.pollinations.ai/models
```

- Response: JSON array of `{ name, tier? }`.
- Live is true **only** when an entry has `name === "openai-fast"`.
- Any non-OK response, network error, or missing entry means offline.
  Never assume live.
- Called once on page load in `src/App.tsx` (with an `AbortController`).

### 2. Ask the model

```
POST https://text.pollinations.ai/openai  {model:"openai-fast", messages:[{role:"user",content:prompt}]}  (GET prompt-in-URL broke 2026-12-14: HTTP 400 provider alias bug)
```

- `prompt` is the full context string: system prompt + dashboard
  numbers + the user's question.
- Response: plain text body. An empty body is an error, not an answer.
- `AskResult` returned by `askPilot(prompt, signal)` in
  `src/lib/pollinations.ts`:

| Field | Type | Meaning |
| --- | --- | --- |
| `ok` | boolean | True only when a real reply came back |
| `text` | string | The reply, or a plain error message |
| `ms` | number | Round-trip time in ms |
| `limited` | boolean | True when a rate limit was hit |

## Error and limit handling

| Status | Behavior |
| --- | --- |
| 200 with text | Show the reply with its reply time in ms. |
| 200, empty body | Error: "The model returned an empty reply. No answer was faked." |
| 429 | Rate limit. Set status to `limited`. Say the limit was hit, no answer was faked, try again later or retry with a shorter prompt. |
| 402 (target behavior — see note below) | Rate limit, about one reply every 45 seconds per network. Read the wait seconds from the response body, show a countdown in the thinking bubble, and retry on its own up to 3 times. On final failure, show accurate wording and put the user's question back in the input so one tap resends it. |
| Other non-OK | Error: "The model returned HTTP {status}. No answer was faked." |
| Network / abort failure | Status `offline`. Reply: "Could not reach the model. Check your connection and try again. No answer was faked." |

> **Known gap (2026-12-03):** the repo currently handles 429 only.
> The 402 retry with countdown and question-restore exists in the
> dashboard artifact, not yet in `src/lib/pollinations.ts` and
> `src/App.tsx`. See `specs/ask-pilot/ask-pilot-api-contract.md` and
> `specs/ask-pilot/ask-pilot-plan.md` — that is the first implementation
> task for this feature.

## Rules

- Never fake an answer on any error or limit.
- Never send a paper name, citation, or research number to the UI; the
  system prompt is the only place research principles may appear, and
  it forbids naming them.
- No request may include an API key, token, or user-identifying data.
  The prompt contains only the system prompt, the dashboard numbers,
  and the user's question.
- `checkLive` and `askPilot` take an `AbortSignal` and must respect it.
