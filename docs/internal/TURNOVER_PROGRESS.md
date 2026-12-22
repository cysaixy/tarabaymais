# TarabayMais Turnover: Progress

Read this file first in every new session. The task and rules are in
`TarabayMais_Turnover_Agent_Plan.md`, and the scan results and work list are
in `REFACTOR_PLAN.md`.

On 2026-12-22 (cleanup Step 2) this log moved to `docs/internal/`, the only
internal file left in git; the package script leaves that folder out. The
other working files are now outside the repository, in
`../TarabayMais_internal_archive/` (same folder names; its `README.md` lists
them): `docs/history/`, the agent plan and `REFACTOR_PLAN.md` (were in
`docs/turnover/`), `docs/Smoke_Test.md` and `docs/UX_Guidelines.md`. They can
also be restored from git with the tag `v1.1-docker-ready`. Paths in older
entries below are as they were then.

On 2026-12-21 (Phase 8) the documents moved out of the project root. Entries
below written before then use the old names: `TURNOVER_PROGRESS.md`,
`REFACTOR_PLAN.md` and the agent plan are now in `docs/turnover/`,
`SMOKE_TEST.md` is `docs/Smoke_Test.md`, and the rest is listed in
`docs/history/README.md`.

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
- Phase 1 pushed on 2026-12-19 (`dedaf32`), after the same conflict and
  secret check.
- Phase 2 pushed on 2026-12-19, about 23:30 (`dedaf32..e0dd2c1`, 8 commits). It went
  out through a `git push` you ran by mistake in your own terminal. The
  `git add` and `git commit` before it (mascot files from another project)
  failed, so nothing extra was included and nothing needs removing.
- B3 fixed on 2026-12-20 (`f8f2f6a`, corrected in `ac83112` after the
  read-only check of the live DB).
- Startup-script fix (`a4bbf8c`, H1 follow-up).
- Everything a deploy would do was checked on 2026-12-20 (see "Check before
  Phase 3" under Test results).
- Phase: **3 Medium done (2026-12-20).** Started after approval. The Low items start on your go-ahead.
- Pushed on 2026-12-20, after approval (`e0dd2c1..58c17ca`, 26 commits):
  B3, the startup-script fix, docs, Phase 3 Medium and the hand checks
  (`docs/Smoke_Test.md` Run 4).
  - It was a fast-forward with no conflicts. No secrets or phone numbers were
    in the changes.
  - `main` was not touched (`6883919`), and the tag still points to
    `a5b0bb3`.
  - This record of the push was pushed right after it.
- Phase: **3 Low done (2026-12-20)**, after approval (resumed once from
  L5). 11 commits (`9f5f412..aff51ca`) plus the docs.
- Pushed on 2026-12-20, after approval (`b0c6df7..11fd346`, 12 commits).
  It was a fast-forward, and no secrets or phone numbers were in the 255 added
  lines. `main` (`6883919`) and the tag (`a5b0bb3`) were not touched. Both
  Vercel preview builds of `11fd346` succeeded (11:02 and 11:04 UTC), the first
  builds since the Node 24 pin. Their logs need a Vercel sign-in, so the Node
  version they used was not read; per Vercel's docs, `engines` sets it. This record was pushed right after.
- Phases 4–7 started on 2026-12-20, after approval. Agreed then: you install
  Docker; I decide the open items and the team name; you add the official
  turnover form.
- Phase: **4 built and tested without Docker (2026-12-20)**, 8 commits
  (`45bdf2a..adc6d85`), local only. The full `docker compose down -v` then
  `up --build` run waits for Docker Desktop, which isn't installed yet.
- Phase: **5 written except the turnover form (2026-12-20)**, `d86339f`.
  `System_Turnover_Form` waits for the official certification document.
- Phase: **6 done (2026-12-20)**, `86aa4cf`: the package script, its PDFs
  and its secret scan.
- Phase: **7 run without Docker (2026-12-20)**. It found one problem that
  would have broken `docker compose up --build`; fixed in `323b5fe`. The
  Docker part and the final report wait for Docker Desktop.
- 2026-12-21, a full re-check: the checks that don't need
  Docker were redone exactly as written (below). Two more fixes:
  `f0bbd90`, `052f578`.
- Pushed on 2026-12-21, after approval (`000b144..ce4b81e`, 16 commits).
  It was a fast-forward, the branch still merges into `main` without
  conflicts, and no secrets or real-looking phone numbers were in the added
  lines. `main` (`6883919`) and the tag (`a5b0bb3`) were not touched. Both
  Vercel preview builds of `ce4b81e` succeeded (16:43 and 16:45 UTC on
  2026-12-20). This record was pushed right after.
- 2026-12-21, as requested: pull request
  [cysaixy/tarabaymais#1](https://github.com/cysaixy/tarabaymais/pull/1),
  `turnover/main` into `main` at `2e90df2` (74 commits). GitHub reports it
  mergeable with no conflicts, and the 3 Vercel checks passed. Nothing was
  pushed to `main`, so the "never push to `main`" rule still holds. The team
  merges it, with "Create a merge commit" so every commit keeps its author.
  Merging most likely deploys the web app to production on Vercel; see
  "Deploy notes for the team" below.
- 2026-12-21, as requested: PR #1 merged with a merge commit
  (`ab1f739`, 75 commits, head `3ecb4cd`). Before merging it was still
  mergeable, `main` had no new commits, and the 3 Vercel checks on
  `3ecb4cd` passed. `main` was `6883919` and now holds all of
  `turnover/main`. This replaces the "never push to `main`" rule for this
  merge only; nothing was pushed to `main` directly. The `turnover/main`
  branch stays. Vercel started production builds of `ab1f739` for both
  projects right after. Render: still unknown whether it deploys `main` (see
  Pending); if it does, the B3 and B2 migrations apply at its next start.
- 2026-12-21, as requested: the two AI-result fixes and their
  notes (`9ae1351..0821ced`, 4 commits) pushed to `turnover/main`, after a
  check: no conflicts with `main`, no secrets or phone numbers in the added
  lines. PR [cysaixy/tarabaymais#2](https://github.com/cysaixy/tarabaymais/pull/2)
  opened. Then, as requested, PR #2 was merged into
  `main` right away with a merge commit, without waiting for a review.
  Frontend only, so Render is not affected; Vercel deploys the web app.
- 2026-12-21: Phases 8–10 ("Final Turnover Phases (8 to 10)") started on the
  new branch `turnover/final-cleanup`, made from `main` at `e8f1a21`
  (Cyrus's turnover documents). Local only, not pushed.
  - Phase 8 step 1, the document inventory and target layout: **approved**.
    The moves, merges and link fixes
    come after the Docker test, so the test doesn't run on files that are
    moving.
  - Phase 9, the Docker test: see "Phase 9: Docker
    test" under Test results. It found three app bugs and one missing
    troubleshooting row, fixed in `6b13230`, `c99c102`, `e4cfdb0` and
    `40b1075`.
  - Phase 8, the document moves and merges:
    `ab0c523..28e7ecf` (5 commits) and the record `d1eee2f`, local only.
    **Approved** (not pushed: no push was asked).
    See "Phase 8: documents" under Test results.
  - Phase 10, the form, package and final report: `bc0e254..` on this
    branch, local only. **Approved** (not pushed: no push was asked). All
    three phases (8, 9, 10) are done. The registered team
    name is `TeamTarabayMais`. The package is at
    `../TeamTarabayMais_TarabayMais/` (outside the project).
    The official form in it has the header and
    Section A typed in; the turnover date, Section B and the signatures
    stay for the handover. See "Phase 10: package" and "Final report: the
    8 PA-ISD checks" under Test results.
- 2026-12-21, as requested: `turnover/final-cleanup` pushed to GitHub, and
  `main` moved to `c2b744c`, a fast-forward from `e8f1a21` (21 commits; no
  force, nothing rewritten). `main` had no new commits, so there was nothing
  to merge. The package scan at `c2b744c` covers every committed file: no
  secrets, no real-looking phone numbers.
  - Vercel: both production deployments of `c2b744c` completed
    successfully (`tarabaymais` and `tarabaymains`).
  - Render: still unknown which branch it deploys. The push changes no
    backend code (two backend documents moved to `docs/history/`), so a
    redeploy would run the same API.
  - This record was pushed right after, the same way.
- 2026-12-21, as requested: `26cb457` (an optional `GEMINI_MODEL` setting
  for the Docker demo, in `docker-compose.yml` and `.env.example`) pushed to
  `turnover/final-cleanup`, and `main` moved to it, a fast-forward from
  `228f305` (1 commit; no force, nothing rewritten).
  - Why: with the Gemini and Supabase keys from `backend/.env` copied into
    the root `.env` (git-ignored), the Docker demo's plant scanner failed
    three times. `gemini-3.8-flash` did not answer (nothing within 45 s in a
    direct call), and the API's 20 s budget ran out before the lighter
    models got a turn. With `GEMINI_MODEL=gemini-flash-lite-latest` in the
    root `.env`, the scan and Maisy's chat both answered on the first try.
    Empty keeps the API's default, so Render and Vercel behave as before.
  - Tested with real keys in the Docker demo: Maisy's chat answers (with no
    source, since the demo database has no knowledge-base documents), the
    scanner answers (on a drawn test leaf only, not a real photo), and the
    Supabase bucket exists (checked read-only; nothing uploaded).
  - Vercel: both production deployments of `26cb457` completed
    successfully (`tarabaymais` and `tarabaymains`).
  - Render: still unknown which branch it deploys. The push changes no
    backend code.
  - The package's `01_Source_Code` was built before this commit, so its
    `docker-compose.yml` and `.env.example` have no `GEMINI_MODEL`.
  - This record was pushed right after, the same way.
- 2026-12-22: package cleanup on `turnover/package-cleanup`.
  Tag `v1.1-docker-ready` on `7c686be`. Step 1 (inventory)
  approved; Step 2 (internal files out) approved; Step 3 (overview against
  the official list) approved; Step 4 (turnover form) approved, with the
  team name TeamTarabayMais; Step 5 (package) approved; Step 6 (final test)
  approved, with the package as it is. It found wrong claims in the documents,
  so the package was rebuilt from `c7e38b3`. All six steps are done.
  Pushed the same day, as requested: this branch, the tag, and `main` as a
  fast-forward from `7c686be` (no force, nothing rewritten).
  See "Cleanup Step 2" to "Cleanup Step 6" under Test results.

## Safety rule setup

| Rule | Status |
| --- | --- |
| 1. Work committed, tag `v1.0-championship`, branch `turnover/main` | Done. The only uncommitted files were two untracked pitch PDFs (`PGC-Pitch-Best-Answers.pdf`, `PGC-Pitch-Questions.pdf`). They were never committed, and the team has since deleted them. |
| 2. One phase at a time, stop for approval, no push without it | Phases 0 and 1 approved and pushed. Phase 2 was pushed by your own terminal `git push` (2026-12-19); left in place rather than force-pushed. B3, the startup-script fix and Phase 3 Medium pushed on 2026-12-20 after approval, and Phase 3 Low the same way. Phases 4–7 were approved to run without stopping between them. Phases 4–7 so far (`000b144..ce4b81e`) pushed on 2026-12-21 after approval. |
| 3. Test before and after major changes | Phase 2: every fix was checked before and after, and the B1 tests were shown to fail without the fix. The H1 migration change was tested on throwaway databases in three states. Phase 3: type check, lint, tests and build before and after every commit; B2's tests failed before the fix; moved screen parts were rendered old and new and gave identical HTML. |
| 4. Local or disposable databases only | Phases 6 and 7: the demo dump, its restore, `schema.sql` and the packaged API all used new databases on the same throwaway PostgreSQL 18, with `backend/.env` moved aside whenever a command could read it; the package itself has no `.env`. Phase 4: the demo seed and the Docker start script ran only on a throwaway PostgreSQL 18 (port 55432) with `backend/.env` moved aside, because the script's steps read `.env` and the real one points at the shared database. The demo seed itself refuses any database that isn't this machine or a Docker service, even with `ALLOW_REMOTE_DB=true`. Earlier: backend tests ran with `.env` replaced by an empty file and `DATABASE_URL` pointed at a dead local port. The new HTTP tests (`backend/src/test/`) isolate themselves even with a real `.env`: fake DB, fake sign-in, fake Gemini, all outside network blocked (checked 2026-12-19). `backend/.env` on this machine points at the team's shared hosted DB, so never run `npm start` (its `prestart` touches the DB), the seed or `initDb` with it. The seed and `initDb` now refuse a non-local DB themselves (H5). Phase 2's migration tests used a throwaway PostgreSQL 18 started from the installed programs in a scratch folder on port 55432. It was deleted afterwards, the installed service was untouched, and `.env` was moved aside during the runs. |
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
  - `docs/Smoke_Test.md`: a hands-on checklist for farmer, technician and officer,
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

- Phase 1 approved and pushed, 2026-12-19.

- Phase 2 (2026-12-19). One commit per fix, all on `turnover/main`:

  | Item | Commit | What changed |
  | --- | --- | --- |
  | H6 | `4df02ba` | The backend no longer logs the start of the Supabase service-role key. |
  | H2 | `d5be14b` | `opencode.json` untracked and ignored. The file stays on disk, and history is not rewritten. |
  | B1 | `fd4f0b1` | Retried offline observations are saved once: `/sync` reads the key where the app puts it, and the photo upload accepts it. No app change, no schema change. |
  | H3 | `4cbaf58` | The two demo farmer numbers moved from the code to `DEMO_FARMER_PHONES` (empty by default). |
  | H5 | `a147d7f` | The demo seed (and its `--cleanup`) and `initDb` refuse a non-local DB unless `ALLOW_REMOTE_DB=true`. |
  | H1 | `9848ad2` | `prestart` baselines only a database that has tables but no migration history. Fresh installs now get through the migration step, but the app can't run on them until B3 is fixed. Plain Node, no bash. |

  - Found and recorded (rule 6):
    - **B2** (not fixed), a retried sync can still duplicate crop activities and disaster
      reports. A duplicate damage report also means a 2nd damage case and a
      2nd technician alert. Fixing it needs a new migration.
    - **B3** (fixed 2026-12-20 in `f8f2f6a`, see below), a fresh install couldn't run: the migrations miss 5 changes the
      code expects, including `users.password_hash`, so every signed-in
      request fails. Production evidently has them.

- Smoke test Run 1 (2026-12-19, no phone): the real backend ran on a throwaway
  Postgres with the pretend sign-in. B1 is confirmed fixed on a real
  database, B2 is confirmed, and B3 was found. Results are in
  `docs/Smoke_Test.md`. The local backend and the throwaway database were removed
  afterwards.
  - Local only: `DEMO_FARMER_PHONES` was added to this machine's
    `backend/.env` (git-ignored) with the two numbers, so local behavior is
    unchanged.

- Phase 3, Medium items (2026-12-20). One item per commit, local only. Full
  status, M1 line counts, the M3 helpers kept apart and the M4 numbers are in
  `REFACTOR_PLAN.md` ("Phase 3 Medium: status").

  | Item | Commits | What changed |
  | --- | --- | --- |
  | M5 | `d4de8f0` | `frontend/dev-dist` (generated service worker) is no longer tracked. |
  | B2 | `932cbf7` | Resent offline activities and damage reports are saved once, with no second damage case or alert. New migration adds a nullable unique `idempotency_key` to both tables. |
  | M6 | `178352e` | Each backend script has an npm command, plus `src/scripts/README.md`. The sample-knowledge seed refuses a non-local DB. The unused `test-cache-standalone.mjs` was removed. |
  | M2 | `841ae34` | Onboarding and Add Farm share `useLocationAutofill`. |
  | M3 | `7bed21c`, `d9e6d3a`, `3ea0e67` | Shared backend `toNumber`, `monthDayLabel` and the farmer form classes. Copies that behave differently were kept apart. |
  | M4 | `649dd18`, `a1d55ac` | Each screen's code loads when first opened, and Leaflet only with map screens. Main JS 1,289 KB → 512 KB. Offline opening checked. |
  | M1 | `5f976a5` to `28291fd` (9 commits) | All 7 oversized files split; the farmer dashboard went from 2126 to 803 lines. Screens render the same HTML before and after. |
  | — | `a7847ef` | Docs only: the check before Phase 3 and the secrets answer. |

  - Not changed: what users see, API paths and payloads, the database apart
    from B2's new columns.
  - Local only, not committed: `.claude/launch.json` (git-ignored) got a
    `frontend-preview` entry (`vite preview` on port 4173) for the offline
    check.

- Phase 3, Low items (2026-12-20). One item per commit, local only. Proof
  and reasons are in each commit message and in `REFACTOR_PLAN.md` ("Phase 3
  Low: status").

  | Item | Commit | What changed |
  | --- | --- | --- |
  | L1 | `9f5f412` | Removed a role reset in the backend sign-in check that could never run. New test: a technician on a demo farmer number keeps the technician role; it passes on the old code too, which proves the removed lines never ran. |
  | L2 | `4adec3f` | Deleted 19 frontend files nothing in the app imports, and the rain and lightning CSS only one of them used. All built JS files identical apart from name hashes; the CSS lost only rules no remaining file uses. |
  | L3 | `58c8eff` | Removed the second `/` route, which never rendered. New test shows which one renders. |
  | L4 | `53c7f89` | Renamed 6 backend files to their folder's pattern (`user.controller.ts` → `userController.ts`, and so on). |
  | L5 | `d0fe4fc` | Deleted `.vercel-build-trigger`. `INTEGRATION_MAP.md` marked as a 2026-10-29 snapshot. The three old docs stay until Phase 5 folds them in. |
  | L6 | `d0e72a3` | `DIRECT_URL` listed in `env.ts` (optional) and `.env.example`. |
  | L7 | `4e08649` | Node 24 pinned: root `.nvmrc`, `"engines": { "node": "24.x" }` in both package files and locks. |
  | L8 | — | Not done: a backend linter means new dependencies, so it is a question for you (below). |
  | L9 | `5e30c87` | New `frontend/.env.example`; the backend CORS defaults and the frontend API fallback are documented. |
  | L10 | `5a900c9` | Announcements documented as API-only in `backend/OFFICER_API_DOCS.md` (known limitation). |
  | L11 | `aff51ca` | `/sync` saves a missing observation or activity description as `""`, like the online endpoints. |

  - Not changed: what users see, API paths and payloads, the database.

- Phase 4, Docker and demo data (2026-12-20), local only. The first two are
  the Phase 3 Low findings left to my decision.

  | Commit | What changed |
  | --- | --- |
  | `45bdf2a` | An empty `DIRECT_URL=` line now counts as unset in `prisma.config.ts` and the baseline script (`??` → `\|\|`). |
  | `f7f8bcf` | When an offline action fails unexpectedly, the phone gets "May problema sa server habang sine-save ito." instead of Prisma's raw error with a server path; the real error goes to the server log. Planned messages (farm or crop not found) are unchanged. |
  | `193c755` | Outside production the API starts without Gemini or Supabase keys. Scan, chat and knowledge uploads then answer 503 `AI_NOT_CONFIGURED`, and photo uploads 503 `STORAGE_NOT_CONFIGURED`, with a Filipino message naming the missing setting. A real server (`NODE_ENV=production` or unset) still stops at startup without them. |
  | `8aca45f` | The API can check sign-ins against the Firebase Auth emulator (`FIREBASE_AUTH_EMULATOR_HOST`). It refuses to start that way unless `NODE_ENV` is explicitly development or test. |
  | `f8d8d8a` | The web app connects to the emulator only in a `vite build --mode demo` build with `VITE_FIREBASE_AUTH_EMULATOR_URL`; any other build drops the code (main chunk unchanged at 511.32 kB). |
  | `41ec9c0` | `npm run demo:seed`: fictional demo data and three demo logins, safe to run again, refuses anything but a local or Docker database. The API logs at startup which features are off. |
  | `adc6d85` | `docker-compose.yml` with web (nginx), API, PostgreSQL 17 + pgvector, Redis and the Auth emulator; root `.env.example`; Dockerfiles and `.dockerignore` files; `backend/scripts/docker-start.cjs`. |

  - Demo logins (fake numbers, no passwords; the one-time code is in the
    emulator's log): farmer `0900 000 0101`, technician (Baggao)
    `0900 000 0201`, officer `0900 000 0301`.
  - Not changed for the live app: API paths and payloads, the database
    structure, what users see. The only user-visible change is the shorter
    sync error message (`f7f8bcf`), which you left to me.
  - Not seeded: knowledge-base documents. Their chunks need Gemini
    embeddings, and fake ones would make Maisy's search wrong once a real key
    is added. The README will say how to load the knowledge base.

- Phase 5, documentation (2026-12-20), `d86339f`.
  - `README.md` (new, at the root): stack and versions, the Docker demo,
    demo logins and how to read the one-time code, what needs real keys,
    development setup, every setting, database, knowledge base, tests,
    deployment, troubleshooting.
  - `docs/System_Technical_Overview.md`: features by role, architecture
    diagram, ERD (16 tables, made from `schema.prisma` by
    `docs/tools/build-erd.cjs`), workflows with the case-status diagram,
    third-party services and licenses, known limitations.
  - L5 finished: `INTEGRATION_MAP.md` and `PHASE-1-ROLE-TESTS.md` moved to
    `docs/history/` with a note on what replaces them.
    `backend/PRISMA_DEPLOYMENT_FIX.md` stays where it is: it is still right
    (P3005 on Render) and the README links it.
  - Not written: `System_Turnover_Form`. It is built from the official
    certification document, which isn't in the folder yet.
  - Checked against the code before writing; every link, anchor and file
    path in the docs exists.

- Phase 6, package (2026-12-20), `86aa4cf`. No folders moved in the project.
  - `docs/tools/build-package.cjs` copies the committed files (git HEAD)
    into a new folder outside the project, `../TeamTarabay_TarabayMais/`:
    `01_Source_Code/` (Docker files and `.env.example` files included),
    `02_Database/` (`schema.prisma`, migrations, `schema.sql`, an optional
    demo dump, a README with three ways to recreate the database),
    `03_Documentation/` (PDFs of the overview and, once written, the
    turnover form) and a short `README.md`. It refuses a folder that already
    has files, and never changes the project.
  - Left out: `.env` files, keys, service accounts, `.git`, `node_modules`,
    builds, logs, uploads, `opencode.json`.
  - `docs/tools/scan-package.cjs` scans the package, prints only file and
    line, and stops on a possible secret. Planted-fixture test: caught a
    private key, a Google key, a hosted database URL with a password and a
    service-role token; passed placeholders and test values. The demo
    project's public Firebase web key is allowed by its exact hash only.
  - `docs/tools/md-to-pdf.cjs` makes the PDFs with Edge or Chrome; no new
    package.
  - README: how to build the package; the Vercel row names both
    `vercel.json` files.

- Phase 7 without Docker (2026-12-20): the package was copied to a new
  folder and set up from it alone, following the README.
  - Found and fixed (`323b5fe`): `prisma generate` stops when
    `DATABASE_URL` is unset, because `prisma.config.ts` reads it. The
    backend Dockerfile ran `npm run build` with no `DATABASE_URL`, so
    `docker compose up --build` would have failed. It now passes a
    placeholder (generating never connects). The README's development steps
    never ran `prisma generate`; they do now, and troubleshooting covers both
    error messages. Render is not affected: it has `DATABASE_URL` when it
    builds.
- Second pass, 2026-12-21 (a full re-check):
  - Found and fixed (`f0bbd90`): the README's knowledge-base sample command
    printed "Ingestion complete! Knowledge chunks are ready" and exited 0
    when every chunk failed (no Gemini key), leaving 0 chunks. It now says
    how many chunks weren't stored and exits 1. Only the person running the
    script sees this, so I fixed it as one of the items left to my decision.
  - Fixed (`052f578`): the package README printed the build date in UTC,
    one day behind Philippine time in the morning.

## Deploy notes for the team (when `turnover/main` reaches Render)

- Optional: set `DEMO_FARMER_PHONES` on Render to the two farmer test
  numbers, to keep their special farmer handling. Without it they sign in
  like any other number. Use Render's **"Save only"**, so it is picked up at
  the next deploy and doesn't restart the live app now; today's code ignores
  it. Status 2026-12-19: not set yet, because the browser pane was not signed
  in to Render.
- `prestart` now runs `node scripts/baseline-migrations.cjs` instead of bash.
  On Render's database, which is already fully tracked, it does nothing. This
  was tested on a copy in the same state, and checked read-only on the live
  database (`npm run db:baseline:check`, 2026-12-20: nothing to do). If it
  can't reach the database it warns and continues, like the old script, and
  `migrate deploy` reports the problem (`a4bbf8c`).
- **One new migration (B3, `20261220000000_align_schema_with_prisma`).**
  `prestart` applies it at the next deploy. Checked on 2026-12-20 against a
  copy of the live database's structure and migration history: it changes
  **nothing** there (structure byte-identical before and after), and the new
  baseline step does nothing either.
- **A second new migration (B2,
  `20261220120000_add_idempotency_key_to_activities_and_reports`).** On the
  same copy of production's structure it adds exactly 2 nullable columns and
  2 unique indexes, and changes no data. The app already sends the key with
  every queued action; actions without one are saved as before.
- `schema.prisma` now marks `plant_scans.raw_result` as `@db.Json`, which is
  what production has. The database client is unchanged.
- **Node 24 (L7).** Every check in the turnover ran on Node 24.20. Checked
  against both hosts' docs on 2026-12-20:
  - **Vercel** supports 24.x, and `engines.node` overrides the Node version in
    the project settings. New Vercel projects default to 26.x, so if this
    project is on 26.x, the pin moves it to 24. The Vercel preview build after
    the push of `11fd346` succeeded for both Vercel projects.
  - **Render** supports Node 24, and its default for new services is already
    24.24.0. Its order: a `NODE_VERSION` variable in the Render dashboard wins
    over everything, then `.node-version` or `.nvmrc` in the repo root (ours
    says `24`), then `engines.node`. `TODO` (team): check that Render has no
    `NODE_VERSION` set, or that it is 24.
  - Both values mean 24.0.0 up to, but not including, 25. So they pick the
    newest 24 and never 26, which is the upper bound Render's docs recommend.
- No new migration in Phase 3 Low.
- **Phases 5–7 change nothing a deploy does** (docs, scripts under
  `docs/tools/`, and the Docker-only fix in `backend/Dockerfile`).
- **Phase 4 changes nothing a deploy does.** No new migration. Render (Node,
  `npm start`) and Vercel (`npm run build`) don't use the Dockerfiles. Their
  settings keep working: the Gemini and Supabase keys are still required at
  startup unless `NODE_ENV` says development, and the Auth emulator can't be
  switched on there (the API refuses it, and a production web build drops
  the code). Only the shorter sync error message is new for users.
- Never run `prisma migrate dev` or `prisma db push` against production: it
  differs from `schema.prisma` in harmless ways that those commands would
  try to "fix" destructively (M7).

## Secrets to rotate

The Phase 2 brief asks which secrets need rotating. Git history was scanned
in full in Phase 0 and again on 2026-12-20; values were never printed.

**No production secret needs rotating.** None of the secrets in the local
`backend/.env` (database URLs, Firebase private key, Supabase service-role
key, both Gemini keys) or `frontend/.env` appears anywhere in git history.
Two smaller items:

- `opencode.json` (H2) held a password for a **local** Postgres
  (`localhost:5432`, user `postgres`). It is still in git history (commit
  `5ad263c`, added by John Alex on 2026-10-24). Only he can change it, on his
  own computer, and only he knows whether he uses it anywhere else. Status
  2026-12-19: to be passed on to him.
- Supabase service-role key (H6): the key on this machine is the JWT kind, and
  its first 12 characters (the ones that were logged) are the standard public
  JWT header, so nothing secret was exposed. `TODO` (team): confirm Render
  uses the same kind of key. If it uses a newer `sb_secret_…` key, 2 secret
  characters reached the Render logs; rotating is optional.

Found in history, but not secrets: placeholders in `.env.example` and in
tests, and the fallback Firebase web key in `frontend/src/firebase.ts`. That
key belongs to a demo project (`tarabay-mais-demo`, not the live one), and
Firebase web keys are public by design.

## Pending

- **Team items from Cyrus's checklist** (`docs/history/TURNOVER-CHECKLIST.md`,
  moved there in Phase 8). Only the team can do these:
  - Offer PA-ISD knowledge-transfer sessions: overview and architecture,
    installation, the AI parts, deployment and operations.
  - Walk through the documents with PA-ISD, and give a contact sheet with how
    long the team can answer questions.
  - Printed copies of the signed turnover form (one for the team, one for
    PA-ISD); optionally a one-page summary, a slide deck or a short demo video.
  - On the day: the printed form, the package on a USB drive or a link, a
    laptop for a live demo, the team lead and one technical member.
  - Afterwards: keep a signed copy, have PA-ISD confirm what it received, and
    agree on how to reach the team.
- **You:** run `docs/Smoke_Test.md` A1–C7 and fill in its results table.
  - The app URL and the farmer test numbers are already filled in.
  - Fill in the technician and officer test numbers, which are not in the
    repo.
  - Wake the backend first (`/api/health`); a cold start took 2 min 20 s.
  - The most important check is A12, reopening the app offline: it can only
    be tested on a real phone.
  - Run it again after Phase 2 is deployed, especially A10–A15 (offline sync,
    B1).
  - Run 1 already covered the server side of A11–A15 and B4 without a phone.
- **You:** sign in to Render in the browser pane, if you want me to add
  `DEMO_FARMER_PHONES` there with "Save only".
- **You:** send John Alex the note about the `opencode.json` password.
- **`TODO` (team):** which branch Render deploys, and its env vars. Not
  checked: it needs a Render sign-in.
- Docker Desktop and WSL 2 are installed (2026-12-21) and the full Docker
  test ran in Phase 9.
- **You (now: Phase 8 reached `main` on 2026-12-21):** tell the team that
  `AGENTS.md` left the repository. Git deletes it from their folder on the
  next pull.
  Anyone whose AI tool uses it gets it back with
  `git restore --source=e8f1a21 -- AGENTS.md` (it is ignored from then on).
- **You (at the handover):** on the printed form
  (`03_Documentation/System_Turnover_Form.pdf` in the package), write the
  turnover date, tick "System turnover form (this signed certification)"
  when it is signed, and sign. Section B is for PA-ISD.
- **You:** read Item 5 of the competition mechanics before your authorized
  representative signs.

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
| One document per subject in `docs/`; the replaced ones go to `docs/history/` with what changed | 8 |
| `AGENTS.md`: rules kept in `docs/UX_Guidelines.md`, the file untracked and ignored (local copies stay) | 8 |
| AI-tool files (`AGENTS.md`, `.claude/`, `.agents/`, `graphify-out/`, …) never go in the package | 8 |
| The package scan ignores placeholder passwords such as `[PASSWORD]` in database URLs | 8 |
| The official PGC form goes in the package with the header and Section A typed in, as an update appended to the original file (its bytes kept); the date, the "signed" box and the signatures by hand | 10 |
| Package folder `TeamTarabayMais_TarabayMais`, the registered team name | 10 |
| The demo dump comes from a fresh database (migrations and seed only), not from one the checks signed in to | 10 |
| Internal working files leave git for `../TarabayMais_internal_archive/` (exact copies; the tag `v1.1-docker-ready` keeps them too). Only this log stays, in `docs/internal/`, because the cleanup steps still record here; the package script leaves the folder out | Cleanup 2 |
| The screen rules (`docs/UX_Guidelines.md`) become a table in the overview, section 3; two frontend comments point there (comment-only change, approved) | Cleanup 2 |
| `docs/tools/` stays in the repo and out of the package: the cleanup steps need it | Cleanup 2 |
| `AGENTS.md`, `opencode.json`, `.claude/` stay in place (git-ignored, never packaged) so the AI tools keep working; copies in the archive | Cleanup 2 |
| The overview keeps its numbering; a contents table maps each section to the official item, so no links break | Cleanup 3 |
| Screenshots live in `docs/diagrams/screens/`, inside the approved `docs/diagrams/`; the three phone screens are one image so the PDF stays short | Cleanup 3 |
| Bugs found while checking (the stage mismatch) are documented, not fixed: no application code in this cleanup | Cleanup 3 |
| `API.md` and `Database.md` go in `01_Source_Code/docs/`, so the README's links work; `03_Documentation/` holds only the two PDFs (approved) | Cleanup 5 |
| The packaging instructions moved from the README to `docs/tools/README.md`: nothing in the package may point to `docs/tools/` | Cleanup 5 |
| `frontend/maisy-before-after.png` (an unused mascot sketch) stays in the repo and out of the package | Cleanup 5 |
| The demo dump of 2026-12-21 is reused: migrations and seed files have not changed since | Cleanup 5 |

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

After Phase 2, 2026-12-19. Backend tests ran with `.env` moved aside.

| Check | Before | After |
| --- | --- | --- |
| Backend type check | Pass | Pass |
| Backend tests | 169 pass + 2 `todo` of 171 | **180 / 180**. The 2 B1 `todo` tests now pass, plus 9 new tests. |
| Backend build | Pass | Pass |
| Frontend type check, lint | Pass, 0 problems | Pass, 0 problems. No frontend change. |
| Frontend tests | 171 / 171 | 171 / 171 |
| Frontend build | Pass (1.29 MB chunk warning) | Pass (same warning, M4) |
| B1 tests without the fix | — | 4 fail, so the tests do catch the bug |
| `prestart` on an **empty** database (throwaway) | Exit 1: P3018, `relation "users" does not exist` | Exit 0, 18/18 migrations applied |
| `prestart` on a **fully tracked** database (Render today) | — | Does nothing; "No pending migrations" |
| `prestart` on a **legacy** database (11 migrations' tables, no history) | Exit 0, 18/18 | Exit 0, 18/18. The schema is identical to the old script's result and to a fresh install. |
| Seed and `initDb` against a remote URL (fake host) | Would run | Refused, exit 1. A local URL is let through. `initDb` still runs when `NODE_ENV=production`. |

B3 fix, 2026-12-20. Throwaway PostgreSQL 18; `.env` moved aside; full `prestart` each time.

| Database | Before (18 migrations) | After (19) |
| --- | --- | --- |
| Fresh, empty | Starts, but 5 differences from `schema.prisma`; every signed-in request fails | 19/19, no differences; sign-up, sync, damage report and ACTION status work |
| Built from the old migrations, with data | Same 5 differences | 19/19, no differences; rows kept |
| Legacy (11 migrations, no history) | Same 5 differences | 19/19, no differences |
| **Copy of the live database's structure and history** (read-only dump, no data) | Has all 5; history 18/18 | Baseline step does nothing; 19/19; structure **byte-identical** before and after. The first B3 version (`f8f2f6a`) changed one line there (`raw_result` json → jsonb), which is why it was corrected. |
| Backend tests, type check, build | 180 / 180, pass | 180 / 180, pass; `prisma validate` OK |

Read-only check of the live database, 2026-12-20, after approval. It used one `READ ONLY` transaction that was rolled back, `prisma migrate diff`
(which only inspects), and a structure-only `pg_dump` (no data) that was
deleted after the test. Nothing was written.

| Check | Result |
| --- | --- |
| Migration history | 18/18 applied, none failed. The H1 baseline step does nothing there. |
| The 5 B3 items | All present (`password_hash` is `text`, `action` is last in `case_status`), except `raw_result`, which is `json` |
| Live DB vs `schema.prisma` | Many harmless differences (M7): `text` instead of `VARCHAR(n)`, `json` instead of `jsonb`, other constraint names, one foreign key missing, 4 columns optional instead of required |
| Empty values in those 4 columns | 0 (crop activities 5 rows, expert requests 14, scans 35) |
| Observations pointing at a missing scan | 0 |

Check before Phase 3, 2026-12-20: everything a deploy of `turnover/main`
would do, plus the follow-up checks that were asked for.

| Check | Result |
| --- | --- |
| Startup step on the live DB, check-only (`--check`), with `DIRECT_URL` and with `DATABASE_URL` alone | "Migration history is in place: no baseline needed." Read-only. |
| Startup step when the DB can't be reached | Before `a4bbf8c`: exit 1, so the backend wouldn't start. Now: warns and continues; `migrate deploy` then fails with P1001, as before H1. |
| Startup, then the current backend, on a copy of production's structure and history (no data) | 12/12, see `docs/Smoke_Test.md` Run 3 |
| What the 2026-12-20 push (`58c17ca`) triggered | Vercel preview builds of `turnover/main` for both Vercel projects, both successful (07:13 and 07:15 UTC). No production deploy on Vercel: `main` is still `6883919`. Render posts nothing to GitHub (on `main` or this branch), so whether it deploys this branch is still the `TODO` below. If it does, B3 and B2 apply at startup; both were checked safe on production's structure the same day (`docs/Smoke_Test.md` Run 4). |
| What the 2026-12-19 push triggered | Vercel preview builds of `turnover/main` for both Vercel projects, both successful. No production deploy: `main` is still `6883919`. |
| Render: which branch it deploys, env vars | Not checked: needs a Render sign-in (`TODO`) |
| Secrets in all git history | None of the current secrets; see "Secrets to rotate" |
| Backend: tsc, tests, build | Pass, 180 / 180, pass |
| Frontend: tsc, lint, tests (Phase 3 "before") | Pass, 0 problems, 171 / 171 |

After Phase 3 Medium, 2026-12-20. Every commit was checked on its own before
the next one; these are the totals. Backend runs had `.env` moved aside.

| Check | Before Phase 3 | After Phase 3 Medium |
| --- | --- | --- |
| Backend type check, build | Pass | Pass |
| Backend tests | 180 / 180 | **187 / 187** (B2 +4, of which 3 failed before the fix; `toNumber` +3) |
| Frontend type check | Pass | Pass |
| Frontend lint | 0 problems | 0 problems |
| Frontend tests | 171 / 171 (23 files) | **208 / 208** (32 files) |
| Frontend build | Pass, 1.29 MB chunk warning | Pass. Main chunk 512 KB, still warned (see M4) |
| PWA precache | 22 entries | 92 entries; all 73 built JS and CSS files listed |
| Opening offline (`vite preview`, server stopped) | — | `/login` renders after a full reload; every JS and CSS file came from the cache |
| B2 migration on throwaway DBs (fresh, legacy) | — | 20/20, no differences from `schema.prisma` |
| B2 migration on a copy of production's structure | — | Adds exactly 2 columns and 2 unique indexes; smoke Run 3 passes 12/12 with the whole offline batch resent |
| Screens before and after M1 | — | Identical HTML: 21 farm-dialog states, 58 technician-page states, 6 scanner states |

Hand checks after Phase 3 Medium, 2026-12-20 (as requested). Details are
in `docs/Smoke_Test.md` Run 4 and `REFACTOR_PLAN.md` (M4 results).

| Item | Result |
| --- | --- |
| B2's migration at the next deploy | ✅ Read-only look at the live DB: B3 and B2 are the only pending migrations, nothing clashes, and the two tables are tiny (5 and 12 rows). On a fresh structure copy, startup applies both and the only change is 2 columns and 2 unique indexes. The backend then passes 12/12, and a resent batch alerts the technician once. |
| Offline steps A10–A15 | ✅ for what a laptop can check: the server side of sync and resend, the app opening with its server stopped, all 16 farmer screens loading from the cache, and 20/20 session and queue tests. ⏭️ The real phone run is still yours, since only a phone can show Firebase keeping the sign-in offline. |
| 512 KB warning | ✅ Measured: React 43%, Firebase sign-in 21%, axios 10%, app code 8%, router 8%, toasts 7%. Everything there is needed for the first screen. |

After Phase 3 Low, 2026-12-20. Every commit was checked on its own before the
next one; these are the totals. Backend runs had `.env` moved aside.

| Check | Before Phase 3 Low | After Phase 3 Low |
| --- | --- | --- |
| Backend type check, build | Pass | Pass |
| Backend tests | 187 / 187 | **189 / 189** (L1 +1, L11 +1; the L11 test failed before the fix) |
| Frontend type check | Pass | Pass |
| Frontend lint | 0 problems | 0 problems |
| Frontend tests | 208 / 208 (32 files) | **209 / 209** (32 files; L3 +1, which fails if the wrong `/` route renders) |
| Frontend build | Pass, main chunk 511.93 kB | Pass; CSS 129.97 → 114.12 kB (L2), precache 92 entries |
| L2: built JS before and after | — | All 71 JS files identical apart from name hashes |
| L11 on a throwaway Postgres 18 | Observation and activity without a description: both FAILED ("Argument `description` is missing") | Both SUCCESS, saved with `""` |
| L7: npm on Node 24.20 | — | No engine warnings |
| L7: clean install from the committed files (`npm ci --dry-run`, both projects) | — | Pass: package files and locks in sync, no engine warnings (728 and 631 packages) |
| L7: what `24.x` and `24` mean | — | 24.0.0 up to but not including 25; from 22.21, 24.20, 24.24 and 26.1 both pick 24.24 |

Phase 4, 2026-12-20, without Docker (not installed yet). Backend runs had
`.env` moved aside; databases were a throwaway PostgreSQL 18 on port 55432.

| Check | Before Phase 4 | After Phase 4 |
| --- | --- | --- |
| Backend type check, build | Pass | Pass |
| Backend tests | 189 / 189 | **204 / 204**. New: sync error message (1), feature checks (7), env rules (4), Auth emulator (3). 11 of the 15 fail on the old code; the other 4 check behavior that must not change (an observation without a photo still saves, a server with keys still starts, a bad URL is still refused, placeholder detection). Correction: the message of `193c755` says "10 of the 11" for its tests; the right count is 7 of 11. |
| Frontend type check, lint | Pass, 0 problems | Pass, 0 problems |
| Frontend tests | 209 / 209 | **212 / 212** (emulator only in a demo build) |
| Frontend build | Pass, main chunk 511.32 kB | Same 511.32 kB, precache 92 entries. Built with the emulator URL set: a production build contains no trace of it; a demo build does. |
| Empty `DIRECT_URL=` | Baseline: "DATABASE_URL is not set"; Prisma: "Connection url is empty" | Empty, unset and set all reach the database |
| Demo seed, fresh database with all 20 migrations | — | First run: 208 rows in 14 tables. Second run: nothing added. Refused `NODE_ENV=production`, no `NODE_ENV`, and a hosted URL even with `ALLOW_REMOTE_DB=true`, before connecting. |
| Built API on the demo data, no Gemini or Supabase keys | — | 42 / 42 screen endpoints answered 200 with data, as farmer, technician and officer; scan and chat answered 503 `AI_NOT_CONFIGURED`; the start log names both features that are off |
| Docker start script (`docker-start.cjs`) | — | Waited while the database didn't exist, applied 20 migrations, loaded the demo data, started the API (`/api/health` ok) |
| `docker-compose.yml` | — | Parses as intended (5 services, health checks, dependencies) |
| `docker compose down -v`, `up --build`, screens in the browser | — | Done in Phase 9 (below) |

Phases 5–7, 2026-12-20, without Docker. Database checks used new databases on
the throwaway PostgreSQL 18; `backend/.env` was moved aside.

| Check | Result |
| --- | --- |
| Docs: links, anchors, file paths | All exist |
| Diagrams (architecture, ERD, case status) | Rendered and checked against the code and `schema.prisma` |
| Overview PDF | 15 pages; headings, 12 tables, 3 diagrams, nested lists all render |
| Package build from `86aa4cf` | 454 files; `02_Database` and the overview PDF written; turnover form missing (expected); secret scan clean; exit 0 |
| Phone numbers in the package | Only fictional or example numbers, except 4 in `frontend/src/services/auth.service.ts`: one sample number in a comment showing accepted formats. Reported, not changed. |
| `02_Database/tarabaymais_demo.sql` restored into a new database | Exit 0; 13 users, 11 farms, 12 cases; `prisma migrate status`: "Database schema is up to date" (20 migrations) |
| `02_Database/schema.sql` on an empty database | Exit 0, 16 tables; structure identical to a database built by `migrate deploy` (1,051-line schema dump, no differences) |
| Package copied to a new folder, `npm ci --offline` | Backend 631 packages, frontend done; no `.env` anywhere in the copy |
| Backend from the copy: the Dockerfile's build command | **Failed** before `323b5fe` (`prisma generate`: DATABASE_URL); passes after |
| Backend from the copy: type check, tests | Pass, **204 / 204** (after generating the client) |
| Backend from the copy: `docker-start.cjs` on a new empty database | 20 migrations, demo data loaded, API healthy, both missing-key warnings logged; 42 / 42 screen endpoints answered 200 |
| Frontend from the copy: lint, tests | 0 problems; **212 / 212** (33 files) |
| Frontend from the copy: demo and production builds | Both pass. The emulator URL is in the demo build only. |
| **Second pass, 2026-12-21** | Package rebuilt from `052f578`: 454 files, scan clean, date right |
| Backend image steps exactly (`npm ci --omit=dev`, then the Dockerfile's build) | Pass: TypeScript and Prisma are runtime packages, so production-only packages build it; `dist/server.js`, `dist/scripts/seedDemo.js` and `dist/scripts/ingest-knowledge.js` exist |
| That production-only build: `docker-start.cjs` on a database with nothing in it (not even the vector extension) | Healthy in 9 s; 20 migrations, demo data; 42 / 42 screen endpoints 200 |
| README knowledge command in that build, no Gemini key | Before `f0bbd90`: "Ingestion complete", exit 0, 0 chunks. After: "4 of 4 chunks were not stored", exit 1 |
| `02_Database/README.md` followed word for word | All three ways work: `npm ci` + `npm run db:migrate:deploy`; `schema.sql` on an empty database (it creates the vector extension itself), then `prisma migrate resolve --applied` for all 20; `createdb` + `psql -f tarabaymais_demo.sql` (0 errors). `migrate status` "up to date" for each. All three structures identical. |
| Package README: `.env` copy "optional" | True: every setting in `docker-compose.yml` has a default |
| Backend type check, tests after `f0bbd90` | Pass, 204 / 204 |
| `npm ci` in the frontend | npm 11.19 skipped 3 install scripts it hasn't been told to allow (esbuild, protobufjs, @firebase/util); lint, tests and builds still passed. The Docker image uses its own npm. |

### Phase 9: Docker test, 2026-12-21

Machine: Windows 11, Docker Desktop 29.10.2, Compose v5.8.1, engine on WSL 2
(12 CPUs, 7.6 GB). Browser: the Claude app's browser pane (Chromium 156).
Codes were read from the Auth emulator; no SMS, no real account.

Run 1, the working copy at `e8f1a21`, with nothing in Docker (no images,
no build cache, no volumes):

```sh
cp .env.example .env
docker compose down -v
docker compose up --build
```

| Check | Result |
| --- | --- |
| Start from nothing | **Ready in 328 s (5 min 28 s)**: API healthy, web page 200. This includes downloading every base image. |
| Start-up log | 20 migrations applied, demo data loaded, the three demo logins listed, both missing-key warnings (Gemini, Supabase) |
| Image sizes | frontend 107 MB, backend 1.58 GB, firebase 651 MB, redis 144 MB, pgvector 653 MB |
| One-time code | Found both ways the README gives: the `docker compose logs firebase` line ("To verify the phone number +639000000101, use the code …") and the `verificationCodes` address |
| Farmer `0900 000 0101` | Signed in. All 15 farmer screens open with the demo data: home (weather loads), Maisy, observation, damage report, expert request, scanner, activity, history and its 4 lists, farms, a farm's page, new farm (map loads). The scanner asks for the camera; the test browser blocks it, and the screen says so and offers "Pumili ng litrato". |
| Maisy without a Gemini key | **Failed**: said "Maraming gumagamit kay Maisy ngayon" (busy, try later), not the README's "Hindi pa naka-set up ang AI…". Fixed in `6b13230`; after it, the README's message. |
| Technician `0900 000 0201` | Signed in. All 6 sections open (Buod, Analitika, Pinsala, Konsultasyon, Ulat, Mga Account), Baggao only (7 farms). |
| Sign-in notice for staff | **Failed**: "Account ng kawani" showed three times. Fixed in `e4cfdb0`; after it, once (checked again with the officer). |
| `/technician/dashboard`, `/officer/cases`, `/officer/exports` | **Failed**: a blank page. These old addresses redirect, but the dashboard's date filter (`?range=30d`) overwrote the redirect. Present since `9f818cd` (October). Fixed in `c99c102`; after it, each opens the right dashboard. |
| Officer `0900 000 0301` | Signed in. All 7 sections open, including Kaalaman, for the whole province (11 farms). The login sends every staff account to `/technician`, which adapts to the role; that is how it was built. |
| API errors | None. The only failed requests were expected: 503 for the chat without a key, and 501 from the emulator's reCAPTCHA settings call, which sign-in skips. |
| Offline: `docker compose stop backend`, then save an activity | Kept on the device; the farmer is sent home with "1 tala ang hindi pa naipapadala". The queue page lists it as "Hindi pa"; its automatic retry failed politely. The banner says "May signal na!" because the browser was online and only the API was down. |
| `docker compose start backend` | Healthy in 15 s. No migration to apply, and the demo data was not added again. |
| "Ipadala ang 1 tala ngayon" | Queue empty; the farmer's activities went from 3 to 4, the new one marked "Naipadala". The database holds it once. |
| Frontend after the three fixes | Type check and lint clean, **235 / 235** tests (37 files). 8 are new: 5 fail on the old code, and 3 check that the other chat messages stay the same, build passes |
| Rebuilt web container | The three fixes checked again in the browser |

Not app faults, recorded so nobody chases them:

- The service worker doesn't register in the Claude browser pane ("unknown
  error when fetching the script"). The same page in headless Edge registers
  and activates it, and `/sw.js` is served as JavaScript with status 200.
- nginx serves `manifest.webmanifest` as `application/octet-stream` (its
  type list has no `.webmanifest`). Browsers still read it. Left as is.
- npm 11.21 (in `node:24.24`) warns that it hasn't been told to allow some
  install scripts: protobufjs and re2 in firebase-tools, and @firebase/util,
  esbuild and protobufjs in the frontend. All images build and run. A later
  npm may block these scripts; see then whether anything breaks.

Run 2, a package copy built with `docs/tools/build-package.cjs --team
TeamName` (a placeholder name) into a new folder outside the project,
following only its README. First the working copy's stack was taken down
(`docker compose down -v`), and the three built images and the whole build
cache were deleted, so the package had to build everything from its own
files. Only the Redis and pgvector images stayed downloaded.

```sh
cd 01_Source_Code
cp .env.example .env
docker compose up --build
```

| Check | Result |
| --- | --- |
| First try, package from `e4cfdb0` | **Failed** after 83 s: the frontend's `npm ci` lost its connection to the npm registry (`ECONNRESET`, "network aborted") while three images downloaded packages at once. A network failure, not the package: the same files built in run 1. The README had no advice for it; a troubleshooting row was added in `40b1075` ("run the same command again"). |
| Second try, new package from `40b1075` (464 files), empty build cache again | **Ready in 229 s (3 min 49 s)**. Faster than run 1 mainly because the Redis and pgvector images were already downloaded; the Node and nginx images and every npm package were downloaded again. |
| Start-up log | 20 migrations, demo data added (13 users, 11 farms, 12 crop cycles, 76 activities …), the three logins, both missing-key warnings |
| The browser's old sign-in after `down -v` | Still worked: the demo data makes the emulator logins with the same IDs. Signed out and in again anyway. |
| One-time codes | Read from `docker compose logs firebase` in the package folder, as its README says |
| Farmer `0900 000 0101` | All 15 screens show content. Maisy says the README's "Hindi pa naka-set up ang AI…". |
| Offline round trip | API stopped, activity saved: "Naitabi muna sa telepono", banner "1 tala ang hindi pa naipapadala". API started (healthy in 14 s, no migrations, no data added again), sent from the home banner's "Ipadala ngayon": activities 3 → 4, "Naipadala", banner gone. |
| Second demo farmer `0900 000 0102` | Signed in as Josefina with her own farm and a nitrogen-deficiency reminder |
| Technician | One "Account ng kawani" notice; all 6 sections; the three old addresses open the right dashboard |
| Officer | All 7 sections, Kaalaman included, province-wide |
| Failed API requests over the whole session | Only the chat's expected 503 |
| README knowledge command, `docker compose exec backend node dist/scripts/ingest-knowledge.js` | "4 of 4 chunks were not stored … (a Gemini key is required)", exit 1, `knowledge_chunks` still 0 rows. As the README says. |
| Package scan | Same two known items as before: the `[PASSWORD]` placeholder addresses in `DATABASE-SETUP.md` (Phase 8 moves that file) and the sample number in `auth.service.ts` (Phase 10 replaces it). The turnover form is missing until Phase 10. |

### Phase 8: documents, 2026-12-21

Commits `ab0c523..28e7ecf` on `turnover/final-cleanup`, local only.

| What | Result |
| --- | --- |
| Project root | Only `README.md`, `.env.example`, `.gitignore`, `.nvmrc`, `docker-compose.yml`, `vercel.json` and the folders `backend/`, `frontend/`, `docker/`, `docs/` |
| Moved to `docs/turnover/` | `TURNOVER_PROGRESS.md`, `REFACTOR_PLAN.md`, `TarabayMais_Turnover_Agent_Plan.md`. `SMOKE_TEST.md` is `docs/Smoke_Test.md`. |
| New, one per subject | `docs/API.md` (from `FRONTEND_INTEGRATION_GUIDE.md` and `backend/OFFICER_API_DOCS.md`), `docs/Database.md` (from `DATABASE-SETUP.md` and `backend/PRISMA_DEPLOYMENT_FIX.md`), `docs/UX_Guidelines.md` (from `AGENTS.md`) |
| Moved to `docs/history/`, unchanged | Those four originals, Cyrus's `QUICK-START-GUIDE`, `TURNOVER-README`, `TECHNICAL-OVERVIEW`, `TURNOVER-CHECKLIST`, `SYSTEM-TURNOVER-CERTIFICATION`, and `flowchart.md`. Its index says what each got wrong and what replaces it. Nothing deleted. |
| `AGENTS.md` | Untracked and ignored; the local copy is unchanged. Restoring it in a fresh clone with the documented command works, and the file stays ignored. |
| `docs/API.md` | All 63 endpoints with roles, from the code. `docs/tools/check-api-doc.cjs` confirms the match, and reports a wrong role and a missing row when one is planted. The old guides covered 23. |
| Wrong in the old API guides (fixed in `API.md`) | `auth/sync` replies `data.user`; observation `description` is optional; `sync` is farmer-only; the barangay analytics path is `/analytics/barangays`; only case changes and offline sync clear the officer dashboard cache |
| Wrong in the old database guide (fixed in `Database.md`) | Embedding model `gemini-embedding-001`, not `text-embedding-004`; invented migration names; SQL with uppercase enum values, which match nothing |
| `Database.md` backup steps, run on the local Docker demo database | Dump, copy out, restore into a scratch database: same 11 farms, 13 users, 20 migrations, pgvector 0.8.7. `pg_dump` refuses `?schema=public` ("invalid URI query parameter"), as the guide says. Scratch database removed. |
| Technical overview | The "AI result missing from the observation history" limitation removed: `baf77b9` fixed it |
| Link check, every tracked Markdown file | 73 links and anchors, 0 broken |
| File paths named in the current documents | 131; the 31 not found by the checker are generated or local files (`frontend/dist`, `sw.js`, `backend/.env`), short names that exist under `backend/src/lib/` and `backend/prisma/`, or intended mentions of the replaced documents |
| `npm run` and `node` commands in the current documents | 45, all exist |
| Backend, before and after (`.env` moved aside) | Type check 0 errors; tests **204 / 204**; build passes. Same before and after. |
| Frontend, before and after | Type check and lint clean; tests **235 / 235** (37 files); build passes, main chunk 511.81 kB, 92 precache entries (1391.98 KiB). Same before and after. |
| Package from `28e7ecf` | 467 files. Root as above, no AI-tool files, no old root documents. |
| Package scan | Secret scan clean (the placeholder addresses no longer count). Left for Phase 10: the 4 numbers in `auth.service.ts` and the missing form. |

### Phase 10: package, 2026-12-21

Commits `bc0e254..` on `turnover/final-cleanup`, local only. The package is
`../TeamTarabayMais_TarabayMais/`, built from this branch's latest commit (the
package's `README.md` names it), with the typed-in form:

```sh
node docs/tools/build-package.cjs --team TeamTarabayMais \
  --demo-dump tarabaymais_demo.sql \
  --form System_Turnover_Form.pdf
```

| What | Result |
| --- | --- |
| Changes | `auth.service.ts` comment numbers now `0900 000 0000` (`bc0e254`); `--form` copies the official form (`73813fd`); the overview's open items lost the already-fixed AI label row, and the README no longer says the accounts are "recorded in the turnover form" (`2d255ed`); the database README states the dump's real `pg_dump` version (`4b0b1bb`); `--form` wording (`d67de70`) |
| `--form` and `--demo-dump` with a missing file, a file that is not a PDF, or a file that is not a dump | Refused before anything is written, exit 1 |
| Package layout | `README.md`, `01_Source_Code/` (467 files), `02_Database/` (schema, 20 migrations, `schema.sql`, `tarabaymais_demo.sql`), `03_Documentation/` (`System_Technical_Overview.pdf`, `System_Turnover_Form.pdf`); 7.9 MB |
| `System_Turnover_Form.pdf` | The official PDF (SHA-256 `2aeaa7ba…`) with an update appended: its 99,474 bytes unchanged, then the header (TeamTarabayMais; the title from Cyrus's draft form, "TarabayMais - AI-Powered Agricultural Assistant for Corn Farmers"; Champion, your choice) and ticks for source code, database files, README, technical overview. Blank: turnover date, "N/A", "this signed certification", Section B, signatures. Rendered and checked; every new object is where its cross-reference entry points. Made by a one-off script outside the project, which keeps no copy of the form. |
| Secret scan, phone numbers | Nothing found; only fictional or example numbers. The Firebase web key of the demo project is the one reviewed and allowed item. |
| Not in the package | No `.env`, `node_modules`, `AGENTS.md`, `.claude/`, `opencode.json` |
| Docker, from a copy of the package, its own project name (`-p tarabaymais-final`, new volumes, no `.env`) | Ready in 68 s with Phase 9's build cache: 5 services healthy, 20 migrations, demo data, both missing-key warnings, the three demo logins |
| The screens' 42 endpoints, signed in through the emulator as farmer, technician, officer | 42 / 42 answered 200 with the demo data |
| Browser, farmer `0900 000 0101` | Code from `docker compose logs firebase`; signed in; home with farm, crop day, actions, weather |
| Demo dump | Made from a second database in that stack with only the 20 migrations and `demo:seed` (the checks above had updated three users' `last_active_at` in the first). `pg_dump` 17.12, plain, no owners or grants. |
| Demo dump restored as the package README says, `psql -v ON_ERROR_STOP=1` | 0 errors; 13 users, 11 farms, 12 cases, 20 migrations, pgvector 0.8.7; `prisma migrate status`: up to date |
| Package code vs. what ran in Docker | Identical except documents (`README.md`, the overview, this log) and the package script |
| From a clean copy of the package, no `.env`: `npm ci`, builds, tests | Backend: 631 packages, build passes (placeholder `DATABASE_URL`), tests **204 / 204**. Frontend: lint clean, tests **235 / 235** (37 files), build passes. npm 11 skipped the same 3 install scripts as in Phase 9. |
| Clean-up | The test stack's containers, volume, network and 3 images removed. Your `tarabaymais_db-data` volume was not touched. |

### Cleanup Step 2: internal files out, 2026-12-22

Branch `turnover/package-cleanup`, local only, from `main` at `7c686be`
(tag `v1.1-docker-ready`, local). Step 1's inventory and its four decisions
were approved ("Where each decision lands", Cleanup 2). Commits `2dac418`
(moves and link fixes), `19f62e5` (screen rules into the overview),
`0c33e17` (`docs/tools/check-links.cjs`). Repo docs now: `README.md`,
`docs/System_Technical_Overview.md`, `docs/diagrams/`, `docs/Database.md`,
`docs/API.md`; plus `docs/tools/` and this log.

| Check | Before (`7c686be`) | After (`0c33e17`) |
| --- | --- | --- |
| Backend type check, build | Pass, pass | Pass, pass |
| Backend tests | 204 / 204 | 204 / 204 |
| Backend lint | Not configured | Not configured |
| Frontend type check, lint | Pass, 0 problems | Pass, 0 problems |
| Frontend tests | 235 / 235 (37 files), 52 s | 235 / 235 (37 files), 32 s, twice. The first two runs timed out (7 tests, then 1 other, each "timed out in 5000ms", 100 to 112 s) while other programs held the CPU at about 71%; with a 20 s limit, 235 / 235 |
| Frontend build | Pass; `index-CeyUw9e1.js` 511.81 kB, 92 precache entries | Identical: same file hash, size and entries |
| `check-api-doc.cjs` | 63 endpoints match | 63 endpoints match |
| `docker compose build` | 3 images built | 3 images built; the frontend image rebuilt (its `COPY` and build steps ran, not cached) |
| `check-links.cjs` | 27 problems: 23 inside `docs/history/` and `docs/turnover/`, 2 old file names in `API.md` and `Database.md`, 2 for the optional `docs/System_Turnover_Form.md` (now allowed) | 0 problems (5 Markdown files, 417 other files). It caught a broken anchor and a missing file in a test change, undone. |
| Frontend code change | — | Two comments only (`CaseConversation.tsx`, `OfflineBanner.tsx`); 0 non-comment lines changed |

The archive `../TarabayMais_internal_archive/` holds 20 files, each checked
byte for byte against the original, plus its `README.md`.

### Cleanup Step 3: overview against the official list, 2026-12-22

Commits `2a9bdd5` (fixes) and `384e15d` ("How to verify"). Docs only; no
code changed.

| Official section | Overview | Present | Accurate against the code | Fixed |
| --- | --- | --- | --- | --- |
| 1. System overview | 1 | Yes | Yes (29 places in `municipalities.ts`) | — |
| 2. Technology stack | 2 | Yes | All versions match the lock files, Dockerfiles and `.nvmrc`, except `@prisma/adapter-pg` (7.10, not 7.9) | Version |
| 3. System features | 3 | Yes | Every route in `AppRouter.tsx`; all 7 dashboard tabs | — |
| 4. User roles and access | 4 | Yes | `authorize()` on knowledge, AI review, account changes; role and suspension read from the database | — |
| 5. System architecture | 5 | Yes | Route prefixes, rate limits (60 and 300 per 15 min), health check, diagram labels | — |
| 6. Database structure | 6 | Yes | 16 tables, 9 enums, 768-dim vectors, 20 migrations; demo seed 208 rows in 14 tables (counted in Docker) | Seed: `NODE_ENV` development or test |
| 7. System workflow | 7 | Yes | Mostly. Staff land on `/technician`, not `/officer/dashboard`; the farmer's home has its own 4-stage rule; sync also answers `ORPHANED`; `/officer/exports` is a web page, not an API route | All four |
| 8. Third-party services | 9 | Yes | Licence table matches the lock files (only `buffers` has no licence at all) | — |
| 9. Known limitations | 10, 11 | Yes | Missing 4 known bugs: the stage mismatch (new), the healthy scan saved as HIGH, upload errors as 500, `history=false` | "Known bugs, not fixed" table |

Also: the header no longer names `turnover/main` and is dated 22 December;
the contents are a table mapping each section to the official item (8 and 9
are sections 9 and 10, not renumbered); section 8 (Security) says the
emulator is allowed with `NODE_ENV` development or test.

"How to verify" (section 12): demo logins, 12 checks, 3 images in
`docs/diagrams/screens/` (a farmer phone strip, the technician's Buod, the
officer's Pinsala). Taken with headless Edge from a clean Docker demo of
`07ac218` (project `tarabaymais-verify`, fresh volumes, no `.env`; up in
104 s; removed afterwards with its volumes and images). Seen working there:
health check, the three sign-ins, the farmer's Tahanan and Talaan, the
technician's Buod (Baggao), the officer's Buod (province, with Kaalaman) and
Pinsala. Checks 6, 7, 9, 10 and 12 were checked against the code and were
run in Phases 9 and 10; not clicked again today. The scanner screenshot was
left out: headless Edge has no camera, so it only showed the camera
message. Link check clean; the overview's PDF renders (18 pages, 1.1 MB).

### Cleanup Step 4: turnover form, 2026-12-22

`../System_Turnover_Form.pdf` (outside the repository; Step 5 passes it to
`build-package.cjs --form`). SHA-256 `8263d77e…`. Made from the official
certification (`2aeaa7ba…`) by a one-off script that appends an update: the
99,474 official bytes are unchanged.

| Field | On the form | Why |
| --- | --- | --- |
| Team Name | TeamTarabayMais | Registered name from Phase 10; confirmed by the user on 2026-12-22 |
| Project/System Title | TarabayMais - AI-Powered Agricultural Assistant for Corn Farmers | The team's draft form, as in Phase 10 |
| Award/Rank | Champion | The user's choice in Phase 10 |
| Turnover Date | Blank | Written on the day of the handover |
| Section A: source code, database files, README, technical overview | Ticked | Each has its source in the repository; Step 5 checks them in the built package |
| Section A: "this signed certification" | Blank | True only once it is signed |
| "N/A", Section B, signatures and their dates | Blank | N/A does not apply; the rest is for PA-ISD and the signers |

Rendered next to the official form and compared pixel by pixel: only the
three values and four ticks were added, and no official text is missing.
Two differences from the Phase 10 form: the title is 9.7 pt, not 10, because
it ran past the end of its line; and the stream length is exact (it was one
byte too long).

### Cleanup Step 5: package, 2026-12-22

`../TeamTarabayMais_TarabayMais/`, built from `2e311f1`: 475 files, 7.4 MB.
Commits after it change only `docs/tools/` and this log, which are not in the
package. The package of 2026-12-21 (496 files) moved to
`../TarabayMais_internal_archive/old-package-2026-12-21/`.

```sh
node docs/tools/build-package.cjs --team TeamTarabayMais \
  --demo-dump ../TarabayMais_internal_archive/old-package-2026-12-21/TeamTarabayMais_TarabayMais/02_Database/tarabaymais_demo.sql \
  --form ../System_Turnover_Form.pdf
```

| Check | Result |
| --- | --- |
| Files | `01_Source_Code` 446, `02_Database` 26, `03_Documentation` 2, `README.md` |
| Source code against the commit, by Git hash | 446 of 446 identical |
| Left out | `docs/internal/`, `docs/tools/` (7 files), the mascot sketch |
| `schema.prisma`, `migrations/` | Identical to `backend/prisma/`; `schema.sql` has all 20 migrations |
| Demo dump, form | Identical to the dump tested in Phase 10 and to the approved form |
| `.env`, keys, `.git`, `node_modules`, builds, logs, uploads, AI-tool files | None; only the three `.env.example` files |
| Personal paths, internal file names | None; `.gitignore` names the AI-tool files it ignores |
| Secret scan, phone numbers | Nothing found; only fictional numbers. The demo Firebase web key is the known, allowed item. |
| Links and paths in the package | OK. The first run gave 6 false alarms for files the reader makes (`backend/.env`, `frontend/dist`); `check-links.cjs` now knows them. |
| Overview PDF | 18 pages, all rendered and looked at |
| `02_Database/README.md` | Says the files are copies, `backend/prisma` is the source, and a live database gets only `migrate deploy` |
| Backend and frontend tests | Not run again: no file in `backend/`, `frontend/` or `docker/` changed since Step 2's run. Step 6 runs them from the package. |

### Cleanup Step 6: final test, 2026-12-22

A copy of the Step 5 package (`2e311f1`) in a fresh folder, following only its
README, with empty Docker volumes. The one difference from the README was the
Compose project name (`-p tarabaymais-step6`) and `-d`, to leave the existing
`tarabaymais_db-data` volume alone. It was on the team's computer, with
Docker's build cache present.

| Check | Result |
| --- | --- |
| Demo from the package | Up in 92 s; 20 migrations; demo data loaded; both missing-key warnings shown |
| README's reset (`down -v`, then `up --build`) | Works, 52 s |
| `schema.sql` into an empty database | 0 errors |
| `tarabaymais_demo.sql` restored | 0 errors; 13 users, 11 farms, 12 cycles; `prisma migrate status` up to date |
| `npm run db:migrate:deploy` into an empty database | All migrations applied |
| The three databases | Same structure |
| API: `npm ci`, type check, tests, build | OK; 204 of 204 |
| Web app: `npm ci`, type check, lint, tests, build | OK; 235 of 235 |
| The 12 checks of overview section 12, in a real browser | The functions work. Two of the documents' descriptions were wrong (7 and 9, below). |
| Secret scan | Nothing found; only fictional phone numbers |

Found, and written into the documents (`c7e38b3`). No application code changed:

- **The farmer's bell is always empty.** `FarmerDashboardPage.tsx` passes it
  empty lists. The API did save the notification (Pedro's went from 3 to 4).
  README, overview and check 9 said it showed there.
- **Push cannot work yet**, even with a real Firebase project: no screen asks
  for permission and `firebase-messaging-sw.js` is missing. Found by reading
  the code, not tried.
- **The banner's send button leaves the card on "Tahanan" out of date.** The
  record is sent exactly once; the card goes after leaving the screen. The
  card's own button works. Repeated with a separate test for each button.
- **Known security advisories** (`npm audit --omit=dev`): API 31 (3 critical,
  13 high), web app 9 (1 critical, 8 high). Not updated.

Rebuilt from `c7e38b3`: 475 files, 7.4 MB. The Step 5 package moved to
`../TarabayMais_internal_archive/package-2026-12-22-step5/`. Compared by hash,
only 6 files differ: the two READMEs, `docs/API.md`, the overview (.md and
.pdf, now 19 pages) and the commit number in `schema.sql`. All code is
identical to what was tested, so those tests were not repeated. The secret scan
and link check were, and pass.

Cleaned up: the test containers, images and volumes, and the test browsers.
`tarabaymais_db-data` is still there.

### Final report: the 8 PA-ISD checks

Section B of the official form, as far as the team can check it, updated with
Cleanup Step 6. PA-ISD verifies these itself.

| # | Check | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Complete and editable source code provided | **Pass** | `01_Source_Code/` (446 files) from `c7e38b3`. A fresh copy installs, builds and passes its tests. |
| 2 | Required dependencies and software versions identified | **Pass** | README section 4, overview section 2, `.nvmrc`, lock files, pinned Docker images. `npm ci` works from the lock files. |
| 3 | Database recreated or restored | **Pass** | Three ways into empty databases (`schema.sql`, demo dump, migrations): 0 errors, same structure. |
| 4 | Prototype installed and run in an independent test environment | **Pass on the team's computer; not testable by us on PA-ISD's** | Fresh folder, empty volumes, README only: up in 92 s with the build cache. PA-ISD repeats it on its own machine. |
| 5 | Major demonstrated functionalities operational | **Partly** | The 12 checks work for all three roles without keys. **Fail:** the farmer's notifications (bell and push). **Not testable without real keys:** scanner answers, Maisy's answers, document and photo uploads, SMS. **Not done:** the real-phone test. |
| 6 | Required access and credentials securely transferred or recreated | **Not testable yet** | The package has no credentials, by design. Which accounts PA-ISD receives is not decided. |
| 7 | Known limitations and third-party restrictions documented | **Pass, with `TODO`s** | Overview sections 9 to 11, corrected in this step. Still `TODO`: plans in use, the project's license, PA-ISD's legal review. |
| 8 | Sufficient information provided to continue development | **Pass** | README, `docs/API.md` (63 endpoints, checked against the code by a script), `docs/Database.md`, scripts README, overview; 439 tests. |

On the form (typed in Phase 10):

- Team Name: TeamTarabayMais. Project/System Title: "TarabayMais - AI-Powered
  Agricultural Assistant for Corn Farmers" (from the team's draft form).
  Award/Rank: Champion (the team's answer). Turnover Date: blank,
  for the day of the handover.
- Section A, ticked because the package contains them: complete editable
  source code and project files; database files (schema, migrations, export,
  sample data); README and installation guide; system technical overview.
  Not ticked: "N/A" (the database files are included), and "System
  turnover form (this signed certification)" until it is signed.

## Open questions

- Found in Phase 8, not fixed (your call, both small):
  - A photo over 5 MB is refused with status 500 ("File too large") instead
    of 413, and a file that is not an image with 500 instead of 400: the
    image upload doesn't turn these errors into an `ApiError` as the document
    upload does. Checked with the real middleware (1 MB image 200, 6 MB 500,
    PDF 500). The app shrinks photos first, so farmers rarely see it.
  - `GET /officer/queue?history=false` turns history on: `z.coerce.boolean()`
    reads any text as true. The app never sends `history`, so nothing
    visible changes.
  Both are written down in `docs/API.md`.
- `TODO` (team): which accounts and credentials PA-ISD will actually receive
  (Firebase, Supabase, Gemini, Vercel, Render). Work goes ahead assuming
  source code only, so this blocks nothing.
- `TODO` (team): the technician and officer Firebase test numbers for
  `docs/Smoke_Test.md`. The app URL and the farmer numbers are filled in.
- Render cold start: the backend took 2 min 20 s to answer after being idle.
  This is worth documenting as a known limitation in Phase 5 (free hosting
  tier).
- **B1** fixed in Phase 2, after approval.
- **B2** fixed in Phase 3 (`932cbf7`). It was in the Medium list that was
  approved.
- **B3** fixed (approved) and checked read-only against the
  live DB (also approved): it changes nothing there.
- **M7** (production's structure differs harmlessly from `schema.prisma`):
  align them later, or just document it? Recommendation: document it for
  PA-ISD (Phase 5), and don't change production during the turnover.
- Decided on 2026-12-20 (left to my decision):
  - **Empty `DIRECT_URL=`:** fixed (`45bdf2a`). Small, safe, and a copied
    `.env` with an empty line would otherwise break migrations.
  - **Sync error message:** fixed (`f7f8bcf`). Farmers shouldn't see database
    text, and the server path shouldn't leave the server.
  - **Firebase Auth emulator:** used only inside the Docker image
    (`firebase-tools@16.0.1`); not added to either project's dependencies.
    Phone OTP can't work in a local demo without it.
  - **L8, backend linter: not now.** typescript-eslint (8.76) supports
    TypeScript below 6.1, or 7.1 betas through `@typescript/native`. The
    backend's TypeScript 7.0.2 has no JavaScript API (`createSourceFile` is
    missing), so the linter can't read the code. That would need a second
    TypeScript just for linting, or a beta compiler. Recommended for PA-ISD:
    add it once typescript-eslint supports the backend's TypeScript.
  - **TypeScript versions:** left as they are (7 and 5.9). Each project passes
    its own checks.
  - **Team name for the package folder:** `TeamTarabay`, so the folder is
    `TeamTarabay_TarabayMais/`. This is my pick, not the team's registered
    name, which isn't in the repo; the Phase 6 script takes the name as a
    setting, so changing it is one word. (Phase 10: the registered name is
    `TeamTarabayMais`, now the default.)
  - **Demo mode = `NODE_ENV=development`.** The Docker API runs in development
    mode, the same rule that already gates the simulated sign-in, rather than
    a new mode. The cost: error replies include stack traces in the demo.
- Found in Phase 3 Low, still open:
  - The officer screens' filter provider (`GlobalFilterProvider`) is still
    mounted, but nothing in the app reads it since its only reader turned
    out to be unused (L2). Left in place.
- Raised by the Phase 5 docs (each is marked `TODO` where it applies):
  - `TODO` (team): which root folder the Vercel project uses (both
    `vercel.json` files work; README section 11).
  - `TODO` (team): which Firebase and Supabase plans the project uses
    (overview, third-party services).
  - `TODO` (team): the project has no `LICENSE` file. Who owns the code and
    under which terms is for the team and PA-ISD to decide; I didn't add one.
  - `TODO` (PA-ISD): Open-Meteo's free API is for non-commercial use, and
    its terms don't mention government use. Confirm with Open-Meteo, or use
    its paid API.
  - `TODO` (PA-ISD): react-leaflet uses the Hippocratic License 2.1, which
    is not an OSI open-source license. Legal review, or replace it with plain
    Leaflet code.
- Found in Phase 7, reported and not changed:
  - `frontend/src/services/auth.service.ts` lines 25–26: a comment shows the
    accepted phone formats with one sample number that isn't in a fictional
    range. It looks like an example, but only the team knows whether it is
    someone's real number. If it is, replace it with `0900 000 0000`.
  - npm 11 skips install scripts for 3 frontend packages until they are
    allowed (`npm install-scripts approve`). Everything still passes, so I
    left it: allowing them is a decision about running their code.
- Found in Phase 4:
  - **The AI result never shows in the observation history.** Fixed on
    2026-12-21 in `baf77b9`, after approval. The history, its "Nasuri"
    count, the Excel export and Maisy's message read `aiDiagnosis.condition`,
    which nothing sets; the scanner saves `diseaseNameFil` and
    `diseaseDetected`. New `lib/aiResult.ts` reads the result in the
    scanner's words (the Filipino name, "Malusog ang mais", "Hindi dahon ng
    mais"). Records without a scan still say "Hindi nasuri". 13 new tests,
    4 of which fail on the old code. Frontend: tsc, lint 0, 225 / 225
    tests, build pass. Merged into `main` with PR #2. Not checked in a browser,
    because the history needs a signed-in farmer and a backend (the page
    test renders the real screen instead).
- Found while fixing it:
  - **A healthy scan was saved with the title "None".** Fixed on 2026-12-21
    in `5292107`, after approval. The scanner now titles a saved scan
    with `aiResultLabel`, so a healthy one is "Malusog ang mais" (with a
    help request: "[Hinihinging Tulong sa LGU Technician] Malusog ang
    mais"). Scans that name a problem keep the same title as before.
    Records already saved keep "None". Nothing reads the title to detect a
    healthy scan (the backend uses `diseaseDetected`). 2 new tests, both
    fail on the old code. Frontend: tsc, lint 0, 227 / 227 tests, build
    pass. Merged into `main` with PR #2.
  - Not changed (rule 6): when a farmer sends a **healthy** scan to the
    technician ("Ipasuri sa Technician"), it is saved as HIGH, so for 14
    days Maisy says "May problema sa mais mo: [Hinihinging Tulong sa LGU
    Technician] Malusog ang mais." (before these fixes it ended in
    "None"). Maisy counts any HIGH record as a corn problem. A fix would
    skip records whose AI result is healthy, or drop the tag from the
    title in her message. It changes what Maisy says, so it waits for your
    yes.
