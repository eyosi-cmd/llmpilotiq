# Ask Pilot — UI Design (feature spec)

> Connection and retry notes here describe the original design. See the
> [current API contract](../api-contract.md) for the updated behavior.
Follows `specs/ask-pilot/STORY.md`. Light mode only, Tailwind CSS v4.
The chat sits first on the page, directly under the header, above the
KPI cards.

## Layout

- Section card, white, rounded 14px, 1px line border, padding 12–14px.
- Heading: "Ask Pilot — live model" (17px bold).
- Subtext (14px, muted): model name (`openai-fast`) via Pollinations.ai,
  no API key, no sign-up. Status is live only when the model is
  actually in the provider's model list.
- Status banners (amber, rounded 10px) when offline or limited:
  - Offline: "The model is offline right now: openai-fast was not in
    the provider's model list. Try again later. No answer will be
    faked."
  - Limited: "The daily limit was hit. No answer was faked. Try again
    later."

## Message list

- Capped at `52dvh`, vertical scroll, smooth touch scrolling.
- Empty state: "Ask about the dashboard numbers, or what to test
  first."
- Bubbles max 96% width, rounded 12px, 1px line border, 14px text.
  Pilot left on a soft accent background, user right on light grey.
- Each bubble starts with "Pilot:" or "You:" in bold.
- Pilot replies show a small muted line under the text:
  "Reply in {ms} ms · openai-fast".

## Composer

- Input + Ask button in one row, stretched to the same height.
- Input: 16px text (no iOS zoom), at least 48px tall, flexible width,
  placeholder "Ask Pilot about this workload…".
- Ask button: at least 48px tall, accent background, white bold text.
  Label "Ask", or "Asking…" while waiting. Disabled while asking or
  when offline.
- Enter key sends. Sending clears the input only after the question
  has been added to the message list.
- Error text (amber banner) shows under the list when the model
  errors without a limit.

## Preset questions

- 3 starter chips under the composer: "Why is my p95 latency 842 ms
  and what should I test first?", "My prompts share a system prompt.
  Which optimization helps most?", "When does chunked prefill beat
  full prefill?"
- Full-width stacked buttons on phones (at least 48px tall), small
  pills from the `sm` breakpoint.
- Tapping one sends it like a typed question. Disabled while asking
  or when offline.

## Retry and restore (target behavior for this feature)

- While a 402 retry is waiting, the thinking bubble shows a live
  countdown ("Retrying in Ns…").
- After the final failed retry, the question is put back in the input
  (not lost), with accurate wording about the wait, so one tap on Ask
  resends it.
- The Ask button is disabled during the countdown; the input keeps
  the restored question visible.

## Language rules (chat area)

- Plain, simple language. No long jargon.
- KPI and table labels the chat refers to say "Output", not
  "Throughput". (Fixed 2026-12-03: `src/App.tsx` now says "Output"
  in the KPI card and models table header.)
- No paper names, venues, years, arXiv IDs, or citations anywhere.
- No performance numbers from research.
- The banned marketing word the user banned on 2026-12-02 must not
  appear in any copy here. It appears only in the MIT LICENSE
  boilerplate, which must not be edited.

## Mobile

- No horizontal scroll at 360px.
- Chips stack full-width; bubbles near full-width; composer stays in
  one row with the input shrinking (min-width 0).
- All touch targets at least 48px.
