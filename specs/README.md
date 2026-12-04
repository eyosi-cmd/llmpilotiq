# Specs — DSPI Workflow note

LLMPilotIQ follows the **DSPI Workflow** from Specs CLI
(`https://github.com/specs-cli`): **Discovery → Specification →
Planning → Implementation**. Specs are the single source of truth.
Humans approve; the agent assists. Every change links back to a story
and a spec.

## The four phases

| Phase | Command | Output |
| --- | --- | --- |
| 1. Discovery | `/sc_discover` | Global specs in `specs/` + a `STORY.md` for the feature |
| 2. Specification | `/sc_specify` with `@STORY.md` | Feature specs in `specs/[feature-name]/` |
| 3. Planning | `/sc_plan` with `@[feature-folder]` | `specs/[feature-name]/[feature-name]-plan.md` |
| 4. Implementation | `/sc_implement` with `@[feature-name]-plan.md` | Code, tested, specs kept in sync |

Never skip a phase. Never rush specification creation.

## Layout in this repo

```
specs/
├── README.md                    # This note
├── business-logic.md            # Global: rules, pipeline, optimizer, Ask Pilot
├── data-model.md                # Global: types, sample data, request context
├── api-contract.md              # Global: Pollinations endpoints, errors, limits
├── ui-design.md                 # Global: layout, mobile rules, language rules
├── infrastructure.md            # Global: stack, scripts, hosting, what does not exist
└── ask-pilot/                   # First feature: fine-tune Ask Pilot answers
    ├── STORY.md                 # Intent, value, boundaries, acceptance criteria
    ├── ask-pilot-business-logic.md
    ├── ask-pilot-data-model.md
    ├── ask-pilot-api-contract.md
    ├── ask-pilot-ui-design.md
    └── ask-pilot-plan.md
```

Global specs describe the whole app as discovered from the code.
Feature specs describe one feature only, and every task in the plan
maps back to a spec.

## Commands

The DSPI agent manages 5 command files: `sc_discover.md`,
`sc_specify.md`, `sc_plan.md`, `sc_implement.md`, `sc_report.md`.
They are downloaded from the official Specs CLI repo at runtime by
the DSPI developer agent — never self-generated. See
`.github/agents/dspi-developer.agent.md` for installation.

## Rules for this repo

- Specs are docs only. Adding or editing them must not break
  `npm run typecheck` or `npm run build`.
- Research stays in the background: no paper names, venues, years,
  arXiv IDs, or citations in the UI, and Pilot never names them.
- Plain, simple language in UI copy. Sample data is labelled sample.
  Estimates are labelled estimates. Never fake an answer.
- Stack stays React 19 + TypeScript + Tailwind v4, light mode only.
- After every feature: update the global specs if the app changed,
  then verify with `npm run typecheck` and `npm run build`.
