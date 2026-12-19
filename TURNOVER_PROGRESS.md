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
- Phase: **1 (Safety net) done, committed locally. Waiting for the manual
  smoke test results and approval before Phase 2.**

## Safety rule setup

| Rule | Status |
| --- | --- |
| 1. Work committed, tag `v1.0-championship`, branch `turnover/main` | Done. The only uncommitted files were two untracked pitch PDFs (`PGC-Pitch-Best-Answers.pdf`, `PGC-Pitch-Questions.pdf`). They were never committed, and the team has since deleted them. |
| 2. One phase at a time, stop for approval, no push without it | Phase 0 approved and pushed. Phase 1 committed locally; push waits for approval. |
| 4. Local or disposable databases only | Backend tests ran with `.env` replaced by an empty file and `DATABASE_URL` pointed at a dead local port. The new HTTP tests (`backend/src/test/`) isolate themselves even with a real `.env`: fake DB, fake sign-in, fake Gemini, all outside network blocked (checked 2026-12-19). `backend/.env` on this machine points at the team's shared hosted DB, so never run `npm start` (its `prestart` touches the DB), the seed or `initDb` with it. |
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

- Phase 0 pushed to `cysaixy/tarabaymais` (branch and tag), 2026-12-19.

- Phase 1 (2026-12-19). Tests only; no app code was changed.
  - `SMOKE_TEST.md`: a hands-on checklist for farmer, technician and officer,
    including offline logging, reopening the app offline while signed in,
    and sync.
  - `backend/src/test/harness.ts`: runs the real routes in memory with a fake
    DB, fake Firebase and fake Gemini, and blocks the network.
  - `backend/src/test/authRoles.test.ts` (26 tests):
    - missing, forged or unregistered tokens get 401;
    - suspended accounts get 403;
    - a role matrix over 21 endpoints;
    - a check that the test mounts match `server.ts`.
  - `backend/src/test/syncFlow.test.ts` (8 tests): offline observation and
    activity sync, ownership, auto-escalation, partial failure, idempotency.
  - `backend/src/test/scanToEscalation.test.ts` (10 tests): scan → saved
    PlantScan → observation linked to the scan → expert case, case event and
    technician alert.
  - `frontend/src/__tests__/authSession.test.tsx` (12 tests): reopening the
    app offline from the cached profile, sign-out only on a real online
    rejection or suspension, and the role guard redirects.
  - `frontend/src/__tests__/offlineSync.test.ts` (8 tests): queueing offline,
    batch send, keeping failures for retry, the dropped-connection case, and
    photo uploads with their idempotency key.
  - Found and recorded, **not fixed** (rule 6):
    - **B1**, a retried offline sync can save duplicates;
    - **H6**, part of the Supabase key is logged;
    - **L10**, announcements have no screen.

    See `REFACTOR_PLAN.md`.

## Pending

- **You:** run `SMOKE_TEST.md` A1–C7 and fill in its results table.
  - The app URL and the farmer test numbers are already filled in.
  - Fill in the technician and officer test numbers, which are not in the
    repo.
  - Wake the backend first (`/api/health`); a cold start took 2 min 20 s.
  - The most important check is A12, reopening the app offline: it can only
    be tested on a real phone.
- **You:** approve Phase 1. Then I push it, and start Phase 2 with B1, H6 and
  the High items.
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

After Phase 1, 2026-12-19 (tests added; no app code changed):

| Check | Before | After |
| --- | --- | --- |
| Backend type check | Pass | Pass |
| Backend tests | 127 / 127 | 169 pass + 2 `todo` (known bug B1) of 171, 0 fail |
| Frontend type check | Pass | Pass |
| Frontend lint | 0 problems | 0 problems |
| Frontend tests | 151 / 151 (21 files) | 171 / 171 (23 files) |
| Builds | Pass | Not rerun. App code is unchanged and the backend type check covers the new test files. |
| Manual smoke test | — | Run 0 pre-check (no sign-in) passed: the app, the backend health check, the login page and the signed-out redirects. A1–C7 are waiting for the team. |

## Open questions

- `TODO` (team): which accounts and credentials PA-ISD will actually receive
  (Firebase, Supabase, Gemini, Vercel, Render). Work goes ahead assuming
  source code only, so this blocks nothing.
- `TODO` (team): the technician and officer Firebase test numbers for
  `SMOKE_TEST.md`. The app URL and the farmer numbers are filled in.
- Render cold start: the backend took 2 min 20 s to answer after being idle.
  This is worth documenting as a known limitation in Phase 5 (free hosting
  tier).
- Fixing **B1** (duplicate offline records) changes sync behavior, so rule 6
  says ask first. Planned for the start of Phase 2 once you approve.
