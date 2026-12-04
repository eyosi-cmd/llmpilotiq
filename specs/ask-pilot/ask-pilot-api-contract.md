# Ask Pilot — API Contract (feature spec)

Follows `specs/ask-pilot/STORY.md`. Only the Ask Pilot calls; the
global contract is in `specs/api-contract.md`.

## Provider

- Base URL: `https://text.pollinations.ai`
- Model: `openai-fast`, no API key, no sign-up.

## 1. Live check

```
GET https://text.pollinations.ai/models
```

- Response: JSON array of `{ name, tier? }`.
- Live is true only when an entry has `name === "openai-fast"`.
- Any non-OK response, network error, or missing entry means offline.
- Called once on page load, with an `AbortSignal`.

## 2. Ask

```
GET https://text.pollinations.ai/{encodeURIComponent(prompt)}?model=openai-fast
```

- `prompt` = system prompt + dashboard numbers + user question.
- Response: plain text. An empty body is an error, not an answer.

## 3. Response handling (target behavior for this feature)

`askPilot(prompt, signal)` returns `AskResult`
(`{ ok, text, ms, limited, waitSeconds?, retryable? }`):

| Status | `ok` | `limited` | `retryable` | `waitSeconds` | Behavior |
| --- | --- | --- | --- | --- | --- |
| 200 with text | true | false | false | — | Show the reply with its reply time in ms. |
| 200, empty body | false | false | false | — | Error: "The model returned an empty reply. No answer was faked." |
| 402 | false | true | true | Read from the response body | Show a countdown in the thinking bubble ("Retrying in Ns…"), wait, retry on its own. Up to 3 retries total. |
| 429 | false | true | false | — | Status `limited`. "The daily limit was hit. No answer was faked. Try again later, or retry with a shorter prompt." |
| Other non-OK | false | false | false | — | "The model returned HTTP {status}. No answer was faked." |
| Network failure | false | false | false | — | Status `offline`. "Could not reach the model. Check your connection and try again. No answer was faked." |

Reply guard: a reply that names a paper, venue, arXiv ID, or citation is
not shown. The app reports it as an error, puts the question back in the
input, and never displays the named source.

## 4. Retry rules (402)

- Max 3 retries for one question. Each retry waits the seconds the
  provider asked for (about 45 seconds per network).
- The countdown is visible in the thinking bubble while waiting.
- After the 3rd failed retry: show accurate wording with the real
  wait (never a made-up daily limit) and put the user's question back
  in the input so one tap resends it.
- The question is never lost and never re-sent without the user
  seeing the countdown first.
- `askPilot` takes an `AbortSignal` and must respect it, including
  during a retry wait.

## 5. Rules

- Never fake an answer on any error or limit.
- Never send an API key, token, or user-identifying data. The prompt
  holds only the system prompt, the dashboard numbers, and the
  question.
- The system prompt is the only place research principles may appear,
  and it forbids naming papers, authors, venues, years, arXiv IDs,
  or citations.
