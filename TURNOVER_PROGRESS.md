# TarabayMais Turnover: Progress

Read this file first in every new session. The task and rules are in
`TarabayMais_Turnover_Agent_Plan.md`, and the scan results and work list are
in `REFACTOR_PLAN.md`.

## Current state

- Branch: `turnover/main` (local only, not pushed)
- Tag: `v1.0-championship` on `a5b0bb3` (local only, not pushed). This is the
  team repo's `main` (`6883919`) plus John Alex's two turnover plan commits.
- Repo layout: one git repo holding both `frontend/` and `backend/`, so the
  tag and branch were made once.
- Phase: **0 (Scan) done. Waiting for approval before Phase 1.**

## Safety rule setup

| Rule | Status |
| --- | --- |
| 1. Work committed, tag `v1.0-championship`, branch `turnover/main` | Done. The only uncommitted files were two untracked pitch PDFs (`PGC-Pitch-Best-Answers.pdf`, `PGC-Pitch-Questions.pdf`); left untracked and untouched. |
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

## Pending

- Your answers to the open questions below.
- Phase 1 (safety net) after approval.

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

The full list with context is in `REFACTOR_PLAN.md` section 5.

1. What to do with the two pitch PDFs.
2. Whether `prestart` may stop running `db:baseline` (bug H1).
3. Whether the `opencode.json` DB password is used anywhere else; deleting
   the file; whether to rewrite history.
4. Whether the two hardcoded farmer phones are Firebase test numbers.
5. What accounts and credentials PA-ISD will receive. `TODO`
6. Which Node version to pin.
7. Whether to merge `chore/ignore-dev-dist`.
8. When to push `turnover/main` and the tag.
