# LLMPilotIQ — UI Design (global spec)

Stack: React 19 + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`).
**Light mode only.** Bento-card redesign (2026-12-14) after the Dribbble
"AI Dashboard" shot 27173126: very rounded cards (24–28px), pill buttons,
soft blue-tinted shadows, huge numerals, progress ring, dotted-sphere
motifs, overlapping badges. Palette is red / black / white / gray / blue
only. Less words: short labels, chips instead of paragraphs, no code
snippet in the UI. Motion: staggered fade-rise entrance, ease-out
count-ups (hero p95, ring), chart line draws in, ring sweeps on change,
hover lift on cards; all disabled under `prefers-reduced-motion`.

## Page order (top to bottom)

1. **Header** — "Speed & cost helper" as the page H1 + one-line tagline
   ("Which inference config is best for this workload, and what will it
   cost?") + the page's one primary action ("Start: tune my workload",
   jumps to the Optimizer Lab) + live-status pill (Live / Daily limit
   hit / Offline / Checking).
2. **Optimizer Lab** — first section. Labelled sliders (prompt length,
   shared prefix, output spread, concurrency, goal) + verdict card +
   technique/config chips. Settings persist in `localStorage`;
   Reset lab restores defaults.
3. **Ask Pilot** — live-model chat, grounded in the current lab settings
   and verdict plus the labelled sample numbers. See
   `specs/ask-pilot/ask-pilot-ui-design.md`.
4. **Key metrics** — 4 KPI cards: p95 latency, output, GPU use,
   cost per 1k tokens. Labelled "sample fleet data" underneath.
5. **Performance + GPU fleet** — 24h p95 chart (SVG line with labelled
   axes, peak and latest values) beside the
   fleet list (3× H100 + 1× A10G, use %, temp, Healthy / Near limit).
6. **Models + Recommendations** — simple table (model, engine, p95,
   output, cost / 1k) and 3 recommendations.
7. **Full process — 7 steps** — no step starts done. Tap a step to see
   what it does and its exit gate; "Mark exit gate passed" toggles done
   (tap again to undo), and Reset progress clears all steps. Progress
   persists in `localStorage`.
8. **Config options** — 6 plain-language cards.
9. **Footer** — version, "Verdicts are rule-based estimates, not
   measured benchmarks. Dashboard KPIs are sample fleet data."

## Layout and alignment

- Max width 1080px, centered. Consistent 12–14px gaps, equal-height
  cards, uniform card padding.
- KPI grid: 2 columns on phones, 4 columns from the `sm` breakpoint.
- Performance / GPU grid: 1 column on phones, `1.4fr / 1fr` from `md`.
- Cards: white, rounded 14px, 1px line border.

## Mobile rules

- Chat log capped at `52dvh` with smooth touch scrolling.
- Input is 16px (no iOS zoom) and at least 48px tall; Ask button is
  at least 48px tall. Preset question chips stack full-width on
  phones and become pills from `sm`.
- Message bubbles max 96% width; Pilot left, user right.
- Touch targets are at least 48px. No horizontal scroll at 360px.

## Language rules (UI copy)

- **Plain, simple language. No long jargon.** Short labels: "p95
  latency", "Output", "GPU use", "Cost per 1k tokens".
- Use "Output" as the label for tokens per second, not "Throughput".
  > **Known drift (2026-12-03):** the repo `src/App.tsx` still says
  > "Throughput" in the KPI card and the models table header. The
  > dashboard artifact was already fixed. Bringing the repo to "Output"
  > is part of `specs/ask-pilot/ask-pilot-plan.md`.
- No paper names, venues, years, arXiv IDs, or citations anywhere in
  the UI. No performance numbers from research.
- The banned marketing word the user banned on 2026-12-02 must not
  appear in any UI copy. It appears only in the MIT LICENSE
  boilerplate, which must not be edited.
- Sample data is always labelled as sample. Estimates are always
  labelled as estimates.

## What the UI must never do

- Never show a research citation, paper name, or arXiv link.
- Never present sample KPIs as live measurements.
- Never fake a Pilot reply when the model is offline or limited.
- Never use dark mode. Never add a UI library on top of Tailwind.
