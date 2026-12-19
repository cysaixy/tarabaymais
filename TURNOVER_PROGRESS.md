# TarabayMais Turnover: Progress

Read this file first in every new session. The task and rules are in
`TarabayMais_Turnover_Agent_Plan.md`, and the scan results and work list are
in `REFACTOR_PLAN.md`.

## Current state

- Branch: `turnover/main`, pushed to `cysaixy/tarabaymais` on 2026-12-19.
- Tag: `v1.0-championship` on `a5b0bb3`, pushed on 2026-12-19. This is the
  team repo's `main` (`6883919`) plus John Alex's two turnover plan commits.
- Pre-push check (2026-12-19):
  - The team repo's `main` had no new commits, so this was a fast-forward
    with no conflicts.
  - No branch or tag with these names existed on the remote.
  - No secrets were found in the pushed files.
- Repo layout: one git repo holding both `frontend/` and `backend/`, so the
  tag and branch were made once.
- Phase: **0 (Scan) done. Waiting for approval before Phase 1.**

## Safety rule setup

| Rule | Status |
| --- | --- |
| 1. Work committed, tag `v1.0-championship`, branch `turnover/main` | Done. The only uncommitted files were two untracked pitch PDFs (`PGC-Pitch-Best-Answers.pdf`, `PGC-Pitch-Questions.pdf`). They were never committed, and the team has since deleted them. |
| 2. One phase at a time, stop for approval, no push | Phase 0 done; nothing pushed. |
| 4. Local or disposable databases only | Backend tests ran with `.env` replaced by an empty file and `DATABASE_URL` pointed at a dead local port. `backend/.env` on this machine points at the team's shared hosted DB, so never run `npm start` (its `prestart` touches the DB), the seed or `initDb` with it. |
| 5. No secrets printed or committed | Secret scan printed file names and commits only. |
| 9. Keep this file updated | Yes |

## Done

- Phase 0 (2026-12-19):
  - Mapped the stack, roles, API and env vars.
  - Recorded the baseline.
  - Scanned all history for secrets.
  - Checked dead code, duplication, file sizes, validation, auth and
    hardcoded URLs.
  - Wrote `REFACTOR_PLAN.md`: 5 High, 6 Medium, 9 Low items.

- Phase 0 questions decided (2026-12-19). The team asked Claude to pick the
  best option for each; see `REFACTOR_PLAN.md` section 5.

## Pending

- Go-ahead to start Phase 1 (safety net). Phase 0 is pushed.
- Before Phase 2: a login for the local PostgreSQL 18 (it has pgvector), to
  create a throwaway test database.
- Before Phase 4: install Docker Desktop. It isn't installed on this machine,
  and neither is WSL.

## Where each decision lands

| Decision | Phase |
| --- | --- |
| H1: baseline only when tables exist without Prisma history (Node script) | 2 |
| H2: delete `opencode.json`, ignore it, no history rewrite | 2 |
| H3: test farmer phones move to `DEMO_FARMER_PHONES` (empty by default) | 2 |
| Credential handover: plan for source-only; checklist in the turnover form | 4, 5 |
| Pin Node 24 (`.nvmrc`, `engines`, `node:24` image) | 3, 4 |
| Stop tracking `frontend/dev-dist` fresh; don't merge the old branch | 3 |
| Push branch and tag after each approved phase | every phase |

## Test results

Baseline at `v1.0-championship`, 2026-12-19, Node v24.20.0:

| Check | Result |
| --- | --- |
| Backend type check (`tsc --noEmit`) | Pass |
| Backend tests (`npm test`) | 127 / 127 pass |
| Backend build (`npm run build`) | Pass |
| Backend lint | Not configured |
| Frontend type check (`tsc -b`) | Pass |
| Frontend lint (`eslint .`) | Pass, 0 problems |
| Frontend tests (`vitest --run`) | 151 / 151 pass (21 files) |
| Frontend build (`vite build`) | Pass, 1 warning: 1.29 MB chunk |

## Open questions

- `TODO` (team): which accounts and credentials PA-ISD will actually receive
  (Firebase, Supabase, Gemini, Vercel, Render). Work goes ahead assuming
  source code only, so this blocks nothing.
