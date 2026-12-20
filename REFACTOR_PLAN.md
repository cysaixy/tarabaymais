# TarabayMais: Refactor Plan (Phase 0 scan)

Scanned on 2026-12-19 at tag `v1.0-championship` (`a5b0bb3`), branch
`turnover/main`. Nothing in the app was changed during the scan.

Effort: **S** under half a day, **M** half a day to two days, **L** more than
two days. Risk: **L** low, **M** medium, **H** high (chance of changing
behavior, breaking deploys or auth).

---

## 1. System map

### Stack (checked against the code)

| Expected | Found | Notes |
| --- | --- | --- |
| React PWA | React 19, Vite 7, Tailwind 4, `vite-plugin-pwa` 2, React Router 7 | Offline queue in IndexedDB, Leaflet maps, Recharts |
| Express + TypeScript | Express 5, TypeScript 7 (backend), zod 4, helmet, express-rate-limit | Frontend uses TypeScript 5.9 |
| Prisma | Prisma 7 with `@prisma/adapter-pg` | 16 models, 9 enums, 18 migrations |
| PostgreSQL + pgvector | Yes | pgvector enabled by migration `20260913154500`; RAG chunks in `KnowledgeChunk` |
| Firebase Auth (phone OTP) | Yes | Frontend `firebase` 12, backend `firebase-admin` 14. Also Firebase Cloud Messaging for push |
| Supabase Storage | Yes | Photos bucket plus a private knowledge-documents bucket |
| Gemini API | Yes, `@google/genai` | Plant scan, RAG chat, embeddings, knowledge-document processing. Up to 4 keys with fallback |
| Redis | Yes, `ioredis`, **optional** | Cache only. Off when `REDIS_URL` is empty or `CACHE_ENABLED=false` |
| _Not in the expected list_ | Semaphore SMS (optional), Open-Meteo weather API, OpenStreetMap tiles | Hosting hints in code: Vercel (frontend), Render (backend) |

Local tools on this machine: Node v24.20.0. No Node version is pinned in the
repo (`engines` or `.nvmrc`).

### Repository layout

One git repo with `frontend/` and `backend/`. No root `README.md`, no
Docker files, and no `frontend/.env.example` (it was deleted in `566cbc8`).

### Roles

Prisma enum `Role`: `FARMER`, `TECHNICIAN`, `OFFICER` (stored as `farmer`,
`technician`, `officer`). The frontend groups `TECHNICIAN` and `OFFICER` as
"municipal" users.

- Staff roles are granted only by an officer (`PATCH /officer/accounts/:id`)
  or by `backend/src/scripts/provisionAdminUser.ts`.
- Two Firebase test phone numbers in `backend/src/utils/phone.ts` are always
  treated as farmers (see H3).

### Backend API (`/api/v1`)

Every route group runs `authenticate` (Firebase ID token). All of them except
`/auth/*` and `/register/fcm-token` also run `authorize([...roles])`.

| Prefix | Who | Purpose |
| --- | --- | --- |
| `/auth` | any signed-in user | `POST /sync`, `GET /me` |
| `/farm` | farmer (read: farmer, technician) | Farm CRUD, scoped by `farmerId` |
| `/crop-cycles` | farmer writes, all roles read | Crop cycles |
| `/` (activityRoutes) | farmer writes, all roles read | Activities, observations |
| `/case` | all roles, status changes staff only | Expert requests and disaster reports pipeline, threads |
| `/ai` | all roles; review queues staff only | Scan, RAG chat, accuracy, answer review |
| `/analytics`, `/officer` | technician, officer | Dashboards, exports, account management (officer only) |
| `/notifications` | all roles | Notifications, announcements |
| `/admin/knowledge` | officer | Knowledge-base document upload and approval |
| `/register` | any signed-in user | FCM token |
| `/sync` | farmer | Offline batch sync |
| `/api/health` | public | Health check |

Rate limits: 60 requests per 15 min for `/auth` and `/ai`, 300 for the rest.

### Frontend

- Routes in `frontend/src/routes/AppRouter.tsx`: a farmer area guarded by
  `ProtectedRoute allowedRoles={["FARMER"]}` and a municipal area guarded for
  `TECHNICIAN` and `OFFICER`.
- Login is phone OTP on `/login` (`UnifiedLoginPage`), and onboarding is on
  `/onboarding`.
- Frontend env vars: `VITE_API_BASE_URL` (falls back to
  `http://localhost:3000/api/v1`), the `VITE_FIREBASE_*` web config, and
  `VITE_FIREBASE_VAPID_KEY`.

### Backend env vars

All are validated in `backend/src/config/env.ts`.

- **Required:** `DATABASE_URL`, `FIREBASE_PROJECT_ID`, `SUPABASE_URL`,
  `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`.
- **Optional:** everything else. Added in Phase 2:
  - `DEMO_FARMER_PHONES`: comma-separated demo farmer numbers, empty by
    default (H3);
  - `ALLOW_REMOTE_DB`: lets the demo seed and `initDb` run against a
    non-local database on purpose (H5). Not in `env.ts`, since only those
    scripts read it.
- **Not validated:** `DIRECT_URL` is read by `prisma.config.ts` but is missing
  from `env.ts` (see L6).

---

## 2. Baseline (before any change)

Backend tests ran with `.env` swapped for an empty file and `DATABASE_URL`
pointed at a dead local port, so nothing could reach the shared database or
paid APIs.

| Check | Command | Result |
| --- | --- | --- |
| Backend type check | `npx tsc --noEmit` | Pass, 0 errors |
| Backend tests | `npm test` (node:test via tsx) | **127 / 127 pass** |
| Backend build | `npm run build` (`prisma generate && tsc`) | Pass |
| Backend lint | — | No linter configured |
| Frontend type check | `npx tsc -b` | Pass, 0 errors |
| Frontend lint | `npx eslint .` | Pass, 0 problems |
| Frontend tests | `npx vitest --run` | **151 / 151 pass** (21 files) |
| Frontend build | `npx vite build` | Pass. Warning: one 1.29 MB JS chunk (see M4) |

---

## 3. Secret scan (all branches, full history)

Only file names and commits were printed, never the values.

- `.env` files and Firebase service-account JSON were **never committed**.
  `backend/firebase-service-account.json` is in `.gitignore`.
- `backend/.env.example` and the old `frontend/.env.example` hold placeholders
  only.
- `frontend/src/firebase.ts` has a fake demo Firebase web key as a fallback.
  It is not a real key, and Firebase web keys are public identifiers anyway.
- **`opencode.json`** (added in `5ad263c`, 2026-10-24) holds a Postgres
  connection string with a password that does not look like a placeholder,
  for `localhost:5432/tarabay-mais-db`. It also has a personal Windows path.
  This is local-only, but it is a real credential in history (see H2).
- No Gemini, Supabase service-role, Semaphore or private keys were found in
  tracked files or history.

---

## 4. Plan

### High

**Status after Phase 2 (2026-12-19):** H1, H2, H3, H5, H6 and B1 are fixed.
B3 was fixed on 2026-12-20 (`f8f2f6a`), so a fresh install now runs.
See `TURNOVER_PROGRESS.md` for the commits and tests. H4 is Phases 4 and 5.

| # | Item | Where | Effort | Risk |
| --- | --- | --- | --- | --- |
| H1 | **Bug, ask before fixing.** `npm start` runs `prestart`, which first runs `db:baseline`. That marks the first 11 migrations as applied *without running them*, then runs `migrate deploy`. On an empty database (PA-ISD's install, Docker) the base tables would never be created, so later migrations would likely fail. It also needs `bash`. Fix: take baselining out of `prestart` and keep it as a one-off manual command. | `backend/package.json`, `backend/scripts/baseline-migrations.*` | S | M (changes the Render deploy) |
| H2 | Remove `opencode.json` from the repo (a personal AI-tool config with a local DB password and a personal path) and ignore it. Change that password wherever it is used. Rewriting history needs your approval. | `opencode.json`, `.gitignore` | S | L |
| H3 | Test accounts are hardcoded in auth. `isDesignatedFarmerPhone` (2 numbers) changes role handling in `authenticate`. Move them behind an env variable that is off by default, so demo accounts can't reach production (Phase 4 rule). | `backend/src/utils/phone.ts`, `backend/src/middlewares/authMiddleware.ts` | S | M (auth) |
| H4 | There's no way for PA-ISD to install the system: no README, no `frontend/.env.example`, no Docker. This is covered by Phases 4 and 5 and listed here so it isn't missed. | repo root | L | L |
| H5 | The dev seed (`backend/prisma/seed-demo-dashboard.ts`) and `src/scripts/initDb.ts` use whatever `DATABASE_URL` is set. On this machine that is the team's shared hosted DB. Add a guard that refuses non-local databases unless a flag is set. | `backend/prisma/`, `backend/src/scripts/` | S | L |
| B1 | **Bug, ask before fixing (found in Phase 1).** A retried offline sync can save a duplicate observation, and for HIGH/CRITICAL a duplicate expert case. The app sends `idempotencyKey` on the batch action and as a form field for photo uploads. The server reads it only from `payload.idempotencyKey` in `/sync`, and `POST /observations/:cropCycleId` ignores it entirely. Proven by the two `todo` tests in `backend/src/test/syncFlow.test.ts` and `scanToEscalation.test.ts`. Fix: read the key where the app sends it, then turn those tests into normal tests. | `backend/src/services/sync.service.ts`, `backend/src/controllers/activityController.ts` | S | M (offline sync) |
| H6 | **Part of a secret goes to the logs (found in Phase 1).** `backend/src/config/supabase.ts` prints the first 12 characters of `SUPABASE_SERVICE_ROLE_KEY` on every start, which ends up in the Render logs. Remove that log line. | `backend/src/config/supabase.ts` | S | L |
| B3 | **Fixed 2026-12-20 (`f8f2f6a`), new migration `20261220000000_align_schema_with_prisma`.** Found in Phase 2: a fresh install couldn't run. A database built from the 18 migrations differs from `schema.prisma` (`prisma migrate diff`):<br>- `users.password_hash` is missing (migration 2 dropped it), so **every signed-in request fails**;<br>- `disaster_reports.photo_urls` is missing, so damage reports can't be saved;<br>- the case status value `action` is missing;<br>- `plant_scans.raw_result` is `json`, not `jsonb`;<br>- the index on `observations.scan_id` is missing.<br>Production already has the first, second, third and fifth (checked read-only 2026-12-20), and its `raw_result` is `json` too, so that one is now declared `@db.Json` in `schema.prisma` instead of being converted. Fix: one **new** migration with `IF NOT EXISTS`-style statements. On a copy of production's structure it changes nothing (byte-identical). Blocks Phase 4 (Docker) and PA-ISD's install. | `backend/prisma/migrations/` (new folder only) | S | M (runs on production at next deploy) |

### Medium

| # | Item | Where | Effort | Risk |
| --- | --- | --- | --- | --- |
| B2 | **Fixed 2026-12-20 (`932cbf7`), new migration `20261220120000_add_idempotency_key_to_activities_and_reports`.** Found in Phase 2 and fixed in Phase 3 with the Medium items. Same cause as B1 for the other offline records. A retried sync can still save a crop activity or disaster report twice, because those tables have no idempotency key. Confirmed on a real Postgres. A duplicate damage report also shows up as a 2nd damage case for the technician and sends a 2nd alert; a duplicate activity only doubles a cost line. Fix: a **new** migration adding a nullable unique `idempotency_key` to both tables, the same as observations, then the same check in `/sync`. It needs a migration, so test it on a throwaway database. | `backend/prisma/`, `backend/src/services/sync.service.ts` | S | M (schema change) |
| M1 | Split oversized files into components and hooks with no UI change. `FarmerDashboardPage.tsx` 2126 lines, `TechnicianDashboardPage.tsx` 1318, `officerAnalyticsController.ts` 987, `FarmerOnboardingPage.tsx` 985, `FarmDetailsPage.tsx` 871, `FarmerScannerPage.tsx` 798, `weather.service.ts` 708. | frontend pages, backend controller | L | M |
| M2 | The same GPS-to-barangay autofill block (accuracy levels and toast text) is copied in two pages. Extract a shared hook. | `FarmerOnboardingPage.tsx`, `AddFarmPage.tsx` | S | L |
| M3 | Merge duplicated helpers: `friendlyAuthError` (3 copies), `toNumber` (2 backend, 2 frontend), `formatDate`/`dateLabel`, `inputClass`/`labelClass`, `KpiCard`, `StatusPill`, `ReviewDialog`, `LocationMapController` (2 each). | frontend `src/`, backend `src/` | M | L |
| M4 | The frontend ships as one 1.29 MB JS file. Add route-level code splitting (`React.lazy`), and confirm the PWA still precaches every chunk so the app opens offline. | `frontend/src/routes/AppRouter.tsx`, `vite.config.ts` | S–M | M (offline) |
| M5 | Generated files are tracked: `frontend/dev-dist/` (2 Workbox builds, about 360 KB). Local branch `chore/ignore-dev-dist` already does this. | `frontend/dev-dist`, `.gitignore` | S | L |
| M7 | **Production's structure differs from `schema.prisma`** (found 2026-12-20, read-only `prisma migrate diff`). Production was built before Prisma tracked it, and it differs in these ways:<br>- `text` columns where the schema says `VARCHAR(n)`;<br>- `json` instead of `jsonb` for `observations.ai_diagnosis`;<br>- other foreign-key names, and no foreign key from `observations.scan_id`;<br>- 4 columns optional instead of required, but none hold empty values;<br>- an extra index on `knowledge_chunks.title`.<br>All harmless today. But `prisma migrate dev` or `db push` against it would generate a large, destructive "fix", and Prisma's diff can't be trusted to describe production. Write future migrations by hand with `IF NOT EXISTS` guards, and test them on a structure-only copy of production. Document this for PA-ISD (Phase 5). | `backend/prisma/` | S (docs) | L |
| M6 | Backend scripts have no npm script or docs: `ingest-knowledge`, `initDb`, `model-list`, `provisionAdminUser`, `test-chunks`, `test-extract`, `test-rag-search`, `ai-speed-check`, `scan-accuracy`. There's also a stray `backend/test-cache-standalone.mjs`. Add npm scripts and docs, or remove after proof. | `backend/src/scripts/` | S | L |

### Phase 3 Medium: status (2026-12-20)

All local on `turnover/main`; nothing pushed.

| # | Status | Commits |
| --- | --- | --- |
| B2 | Fixed. Resent activities and damage reports are saved once, with no second case or alert. | `932cbf7` |
| M1 | Done for all 7 files; see the next table. | `5f976a5`, `b40b71d`, `b7c685e`, `1653b18`, `7fda8c6`, `890ed2f`, `7428e9c`, `ebae89d`, `28291fd` |
| M2 | Done: `hooks/useLocationAutofill.ts`, used by onboarding and Add Farm. Each page keeps its own wording ("Bayan" or "Munisipyo"). | `841ae34` |
| M3 | Merged where the copies really were the same: backend `toNumber` (`lib/toNumber.ts`), the admin review lists' date label (`monthDayLabel`), the farmer form classes (`B.fieldLabel`, `B.input`). The rest stay apart on purpose (below). | `7bed21c`, `d9e6d3a`, `3ea0e67` |
| M4 | Done: each screen loads when first opened, and Leaflet only with the screens that show a map. Offline still works (below). | `649dd18`, `a1d55ac` |
| M5 | Done fresh on `turnover/main` (decision 7). | `d4de8f0` |
| M6 | Done: an npm command for each script and `src/scripts/README.md`. The stray `test-cache-standalone.mjs` was removed after proof that nothing uses it. | `178352e` |
| M7 | No code change, as recommended. Already in the deploy notes; to be written up for PA-ISD in Phase 5. | — |

M1, line counts before and after:

| File | Before | After | What moved out |
| --- | --- | --- | --- |
| `FarmerDashboardPage.tsx` | 2126 | 803 | The scanner, activity, observation, chat and disaster windows, which could never open, were removed (proof in `5f976a5`). The weather card moved to `components/farmer/DynamicWeatherCard.tsx`, the growth-stage helpers to `lib/farmerStage.ts`. |
| `TechnicianDashboardPage.tsx` | 1318 | 1039 | Data loading to `hooks/useTechnicianDashboardData.ts`; sidebar and phone tab bar to `components/admin/AdminNav.tsx` |
| `officerAnalyticsController.ts` | 987 | 9 | Now only re-exports `controllers/officerAnalytics/`: `shared` 115, `overview` 285, `charts` 299, `farmsAndQueue` 322 |
| `FarmerOnboardingPage.tsx` | 985 | 848 | GPS autofill to `useLocationAutofill` (M2); map picker to `components/farmer/OnboardingLocationPicker.tsx` |
| `FarmDetailsPage.tsx` | 871 | 720 | Both dialogs to `components/farmer/FarmDetailsDialogs.tsx`; crop status names and colors to `lib/cropCycleStatus.ts` |
| `FarmerScannerPage.tsx` | 798 | 704 | The "Pagsusuri ng Dahon" screen to `components/farmer/ScanCheckingScreen.tsx` |
| `weather.service.ts` | 708 | 365 | Types, weather codes, labels and prediction rules to `services/weather/` |

How "no UI change" was checked:

- **Whole declarations moved:** a script compared each moved declaration with the original. All were identical apart from an added `export`.
- **Screen parts moved:** throwaway tests rendered the old page and the new one with the same data and compared the HTML. It was identical in every state tried: 21 farm-dialog states, 58 technician-page states (4 kinds of user, every tab from both menus) and 6 scanner states.
- **Chunk sizes:** each page's built chunk changed by under 0.5 KB.

Left as they are: what remains in each page is mostly one screen's state and layout. Examples are the technician page's filters and derived lists, the onboarding steps, and the scanner's result and camera screens. Splitting further would mean passing 15 to 30 values through props, which is harder to follow, not easier. Split them when those screens next change.

M3, kept apart on purpose (they look alike, but merging would change what users see):

- `friendlyAuthError` (3 copies): the wording differs per screen. The copy in `FarmerLoginPage.tsx` is in a file nothing uses (L2).
- Frontend `toNumber` in `PinsalaView` and `weather.service`: they treat Infinity differently.
- `formatDate` in `AccountsView` uses a short month; the one in `csvExport` uses a long month and catches bad dates.
- The kaalaman `dateLabel` shows the year and uses UTC.
- `KpiCard`, `StatusPill`, `ReviewDialog`: different components that share a name.
- `LocationMapController` in onboarding and Add Farm: onboarding's copy reports the pin back each time it places one; Add Farm's removes the pin and recenters on Cagayan when the location is cleared.
- `computeDAP` in `FarmerChatPage` accepts a missing date and lives inside the component.

M4 results:

- Main JS 1,289 KB → 512 KB (gzip 163 KB). Start CSS 147 KB → 131 KB.
- Precache 22 → 92 entries. All 73 built JS and CSS files are in it, checked again after the last M1 commit.
- Offline, checked on `vite preview` in the browser pane:
  - the service worker precached every chunk, including the map's;
  - with the server stopped, every JS and CSS file came from the cache;
  - a full reload of `/login` still rendered.
- After a new deploy, an open app that asks for a chunk that no longer exists reloads itself once (`lib/staleChunkReload.ts`, at most once in 10 s).
- The build still warns about the 512 KB main chunk. React, Firebase sign-in, the router and axios are all needed for the first screen. The warning was left visible, not silenced.
- What fills it, measured on 2026-12-20 from a copy built with source maps. Vite's 512 kB is 500 KiB; gzip is 159 KiB.

  | Part | Size | Share |
  | --- | --- | --- |
  | React (`react-dom`, `react`, `scheduler`) | 217 KiB | 43% |
  | Firebase sign-in (`@firebase/auth`, `app`, `util` and parts) | 107 KiB | 21% |
  | `axios` | 51 KiB | 10% |
  | App code: routes, sign-in, offline banner, sync queue, header | 42 KiB | 8% |
  | `react-router` | 38 KiB | 8% |
  | `sonner` (toasts, required by `AGENTS.md`) | 34 KiB | 7% |
  | `lucide-react` icons, `idb` | 8 KiB | 2% |

  No screen code and no heavy library that the first screen doesn't need. Only the first visit downloads it; after that the phone opens it from the cache. The one real saving left would be replacing axios with `fetch` (about 50 KiB). That rewrites the whole API layer, so it isn't worth the risk during the turnover.

### Low

| # | Item | Where | Effort | Risk |
| --- | --- | --- | --- | --- |
| L1 | Unreachable code: in `authenticate`, `if (user.role !== Role.FARMER)` sits inside a block that already requires `user.role === Role.FARMER`. Report only; behavior is unaffected. | `authMiddleware.ts` | S | L |
| L2 | Dead-code candidates that nothing imports (proof needed before deleting): `components/MaisyGreeting.tsx`, `components/dashboard/index.ts`, `hooks/useOfficerAnalytics.ts`, `pages/auth/FarmerLoginPage.tsx` (replaced by `UnifiedLoginPage`), `pages/farmer/FarmerHistoryPage.tsx` (replaced by `FarmerHistoryHubPage`), `types/farm.ts`. | `frontend/src/` | S | L |
| L3 | Two routes are declared for `/` (`SessionHomeRedirect` and `RootRedirect` in `publicRoutes`). Confirm which one renders and remove the other. | `AppRouter.tsx` | S | L |
| L4 | Mixed file naming in the backend (`user.controller.ts`, `sync.routes.ts` vs `authController.ts`, `farmRoutes.ts`). | `backend/src/` | S | L |
| L5 | Old or overlapping docs at the root: `PHASE-1-ROLE-TESTS.md`, `INTEGRATION_MAP.md`, `backend/PRISMA_DEPLOYMENT_FIX.md`, `.vercel-build-trigger`. Fold them into the Phase 5 docs or remove them. | repo root | S | L |
| L6 | `DIRECT_URL` is not validated in `env.ts` and appears only as a comment in `.env.example`. | `backend/src/config/env.ts` | S | L |
| L7 | No pinned Node version. TypeScript 7 (backend) vs 5.9 (frontend). | `package.json` files | S | L |
| L8 | The backend has no linter. Adding ESLint is a new dependency, so ask first. | `backend/` | S | L |
| L9 | The frontend API URL falls back to `http://localhost:3000/api/v1`, and the CORS default allows `https://tarabaymais.vercel.app`. Document both rather than hardcode them. | `frontend/src/lib/api.ts`, `backend/src/config/env.ts` | S | L |
| L11 | Offline sync and the online endpoint handle an observation with no `description` differently. Online saves it as empty; `/sync` fails it (Prisma: "Argument `description` is missing"). The app always sends `description` (possibly empty), so users aren't affected. Default it to `""` in `sync.service.ts` too, for older clients. Found 2026-12-20. | `backend/src/services/sync.service.ts` | S | L |
| L10 | Announcements exist only in the API (`POST /officer/announcements`, `GET /notifications/announcements`); no screen in the app uses them. Document this as a known limitation, or remove it after proof. Building a screen would be a new feature, which is out of scope. | `backend/src/routes/officerRoutes.ts`, `notificationRoutes.ts` | S | L |

### Phase 3 Low: status (2026-12-20)

| # | Status | Commit | Notes |
| --- | --- | --- | --- |
| L1 | Done | `9f5f412` | The outer check was added on purpose in `f76b6ee` (2026-10-27), so a staff account on a demo number keeps its role; that is what made the inner reset unreachable. New test covers it. |
| L2 | Done | `4adec3f` | 19 files deleted, not 6: `components/dashboard/index.ts` was the only importer of 12 dashboard components, and `useOfficerAnalytics` of `useApiQuery`. `KpiOverview`, `PanahonNgMaisCard` and `TechnicianLeafletMap` stay (live screens import them). Proof: import graph from `main.tsx` (175 of 228 files reached, none of the 19), the commit that removed each last import, and identical built JS. |
| L3 | Done | `58c8eff` | `SessionHomeRedirect` renders (first of two equal routes). `RootRedirect` was removed; the new test fails if only `RootRedirect` is left. |
| L4 | Done | `53c7f89` | Controllers and routes use `fooController.ts` / `fooRoutes.ts`, and middlewares `fooMiddleware.ts`; services keep `foo.service.ts`, which all of them use. |
| L5 | Done | `d0fe4fc`, `d86339f` | `.vercel-build-trigger` deleted. Phase 5 moved `INTEGRATION_MAP.md` (a 2026-10-29 snapshot) and `PHASE-1-ROLE-TESTS.md` to `docs/history/`, with a note on what replaces them. `backend/PRISMA_DEPLOYMENT_FIX.md` stays: it is still right, and the README links it. |
| L6 | Done | `d0e72a3` | Listed as optional. No format check, because the server never reads it. |
| L7 | Done (Node) | `4e08649` | Node 24 pinned (decision 6). The TypeScript versions stay apart; that is a question in `TURNOVER_PROGRESS.md`. |
| L8 | Waiting | — | New dependencies, so it waits for the team's yes. |
| L9 | Done | `5e30c87` | The CORS part of the item was out of date: the code no longer allows `tarabaymais.vercel.app` by default, but Vercel hosts starting with `VERCEL_PREVIEW_PREFIX` (default `tarabay`) plus a fixed list of localhost origins. Both are now documented in `backend/.env.example`; new `frontend/.env.example`. |
| L10 | Done (documented) | `5a900c9` | `backend/OFFICER_API_DOCS.md` section 9. Calling the API still reaches farmers by push and SMS. |
| L11 | Done | `aff51ca` | Crop activities had the same gap and got the same default. Checked on a throwaway Postgres: both failed before, both save `""` after. |

### Checked and found fine

- **Input validation:** every controller that reads `req.body` uses zod. I
  did not audit query parameters line by line.
- **Ownership:** farm, crop-cycle and sync writes are scoped by `farmerId`.
  Staff access goes through `lib/jurisdiction.ts`.
- **Not covered:** a full check for one user reaching another user's data
  across case and officer endpoints. That belongs in Phase 1 tests.
- **Security middleware:** helmet, a strict CORS allowlist, rate limiting and
  env validation at startup are all in place.

---

## 5. Decisions (2026-12-19)

The team asked Claude to pick the best option for each Phase 0 question.

1. **Pitch PDFs.** `PGC-Pitch-Questions.pdf` and `PGC-Pitch-Best-Answers.pdf`
   were deleted by the team and were never committed. **Resolved.**

2. **H1, migration baseline.** Don't just delete the step, because whether
   the Render database is already tracked is unknown. Instead, replace the
   bash script with a small Node script that checks the database first:
   - **Empty database:** skip baselining. `migrate deploy` then creates
     everything.
   - **App tables present but no Prisma history:** mark the old migrations as
     applied, which is today's behavior.
   - **History already present:** do nothing.

   This is safe for Render whatever its state, works on Windows and Docker,
   and fixes fresh installs. Phase 2, tested on a throwaway database in the
   local PostgreSQL 18 with pgvector, never the shared DB.

3. **H2, `opencode.json`.** Delete it from the repo and ignore it in Phase 2.
   **No history rewrite**:
   - the repo is shared by 4 contributors, and rewriting would break their
     copies;
   - the password is for a `localhost` database only;
   - the PA-ISD package leaves out `.git` (Phase 6).

   The file's author should change that local password if it is used
   anywhere else. It will be listed under "secrets to rotate".

4. **H3, test farmer phones.** The code comment says they are Firebase test
   accounts. Move the list to a new optional env var, `DEMO_FARMER_PHONES`
   (comma-separated, empty by default). Production keeps today's behavior only
   if the variable is set there. Phase 4 reuses it for the demo farmer.
   Phase 2.

5. **Credential handover.** Still unknown (`TODO`, team to confirm). Plan for
   the worst case, source code only:
   - docs explain how PA-ISD sets up its own Firebase, Supabase and Gemini;
   - the Docker demo runs without real keys (Firebase Auth emulator, and a
     clear message for features that need a key);
   - the turnover form lists each account so the team can mark it
     "transferred" or "recreate".

   No phase is blocked by this.

6. **Node version.** Pin **Node 24**. It is an LTS release, supported until
   April 2028, and every baseline check ran on it. Add `.nvmrc` and `engines`
   (L7, Phase 3), and use the `node:24` image in Docker (Phase 4).

7. **M5, `frontend/dev-dist`.** **Don't merge** `chore/ignore-dev-dist`. It
   branches from a Dec 1 commit and misses the Workbox file added on Dec 9, so
   one generated file would stay tracked. Redo the change fresh on
   `turnover/main` in Phase 3 and leave the old branch as it is.

8. **Push.** Each time the team approves a phase, push `turnover/main` and the
   `v1.0-championship` tag to `cysaixy/tarabaymais`. Never push to `main`,
   never force-push.

### Needed later

- **Docker is not installed on this machine** (and neither is WSL). Phase 4
  needs Docker Desktop.
- ~~Phase 2 testing needs a login for the local PostgreSQL 18.~~ Not needed:
  Phase 2 started a separate throwaway server from the installed PostgreSQL 18
  programs (its own folder and port 55432, no password), then deleted it. The
  installed service was not touched.
