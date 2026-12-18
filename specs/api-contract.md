# LLMPilotIQ: Ask Pilot API contract

The browser uses same-origin `/api/ask`. No visitor account is needed.
`GET` reports whether the server key is configured and makes no model call.
`POST` accepts one `prompt` field (up to 1,800 characters). It contains the
question and lab state, plus labelled sample data when the question asks about the dashboard or an example.

The server calls the account-specific Cloudflare Workers AI Chat Completions
REST endpoint only when `CLOUDFLARE_WORKERS_FREE_CONFIRMED=1` and the correct
server-only token and account ID are present. The owner must verify the
account stays on Workers Free. Each Ask uses only the free-eligible
`@cf/google/gemma-4-26b-a4b-it`, with no second model or paid fallback, no
prompt logging or storage, a 640-token completion budget and a 24-second
provider deadline. No raw provider failures, reasoning, or credentials go
to the browser.

| Result | Behavior |
| --- | --- |
| Reply | Show the question and non-empty reply once, plus measured time and the display name for the server-reported model ID; clear the input. Omit the model label if the ID is missing or unrecognized. |
| Key absent, invalid, or account prevented from using the API | Explain owner setup or connection issue; keep the question. |
| Model unavailable, capacity issue, timeout, blank or truncated reply | Show one clear notice and keep the question. |
| Account quota or unclassified 429 | Explain the free usage limit and keep the question for a manual retry. |
| Moderation/content block | Stop. Do not send the question to another model. |
| Stop waiting | Abort locally; keep the question. The provider may still count the request toward its free quota. |

Never start a retry after the visible request finishes or the visitor stops waiting. Never invent a reply. Local Lab suggestions are clearly identified as rules, not AI replies. A configured key is not a
provider health check. Add a host rate limit before enabling public chat.
