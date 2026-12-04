# LLMPilotIQ — Infrastructure (global spec)

## Stack

| Layer | Choice |
| --- | --- |
| Language | TypeScript only in `src/` (no plain JS source files) |
| UI | React 19 + React DOM 19 |
| Styling | Tailwind CSS v4 via `@tailwindcss/vite` |
| Build | Vite 6, `vite.config.ts` with `react()` + `tailwindcss()` plugins |
| Package manager | npm |
| Node | 20+ |

## Scripts (`package.json`)

| Script | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Local dev server |
| `npm run typecheck` | `tsc -b` — must pass with exit 0 |
| `npm run build` | `tsc -b && vite build` — output in `dist/` |
| `npm run preview` | Serve the production build |

## Repo and hosting

- GitHub: public repo `eyosi-cmd/llmpilotiq`, branch `main`.
  Autopilot on main — no feature branches, no pull requests.
- Vercel: project `llmpilotiq`, auto-deploys from `main`.
  Production URL: `https://llmpilotiq.vercel.app`.
  Build command `npm run build`, output directory `dist`, no env vars.
- Live site serves whatever is on `main`; a push to `main` redeploys it.

## Security headers

`vercel.json` sets baseline response headers for every route:
`X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`,
`Permissions-Policy` (camera, microphone, and geolocation off), and a
report-only `Content-Security-Policy` whose `connect-src` allows only the
Pollinations text API. Switch the CSP to enforcing only after checking the
reports.

## What does NOT exist (yet)

- No backend, no API server, no database.
- No CI pipeline.
- No analytics, no auth, no accounts.
- No stored user data of any kind.

A production version would add a real benchmark runner (vLLM / TGI
workers), Postgres (runs, configs), Redis (queue, cache), Parquet
(reports), and Prometheus + nvidia-smi metrics. None of that is in
scope until a spec says so.

## Specs and workflow

- Specs live in `specs/` (see `specs/README.md`). Specs are docs only;
  adding or editing them must not break `npm run typecheck` or
  `npm run build`.
- DSPI workflow (Discovery → Specification → Planning →
  Implementation) is defined in `specs/README.md` and the DSPI
  developer agent file at `.github/agents/dspi-developer.agent.md`.
- The DSPI agent file is based on Specs CLI
  (`https://github.com/specs-cli`), DSPI Workflow v4.
- Quality gate for any change: `npm run typecheck` and `npm run build`
  pass, specs and code stay in sync, and the live site is checked after
  a push.
