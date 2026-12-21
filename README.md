# TarabayMais

TarabayMais helps smallholder corn farmers in Cagayan Valley (Region II) look
after their crop, and helps municipal agricultural technicians and officers
follow up. Farmers use a Filipino, phone-first web app that keeps working
offline:

- a crop timeline;
- a plant-health scanner that reads a leaf photo;
- Maisy, a chat advisor that answers from an agricultural knowledge base;
- activity and observation logs;
- expert requests and damage reports.

Technicians and officers get a dashboard with the cases, maps, analytics,
report exports and account management.

This README covers how to run the system. How it is built (architecture,
database, workflows, third-party services, known limitations) is in
[`docs/System_Technical_Overview.md`](docs/System_Technical_Overview.md).

## Contents

1. [Quick start: the Docker demo](#1-quick-start-the-docker-demo)
2. [Demo logins](#2-demo-logins)
3. [What needs real keys](#3-what-needs-real-keys)
4. [Stack and versions](#4-stack-and-versions)
5. [Repository layout](#5-repository-layout)
6. [Running without Docker (development)](#6-running-without-docker-development)
7. [Configuration](#7-configuration)
8. [Database](#8-database)
9. [AI knowledge base](#9-ai-knowledge-base)
10. [Tests](#10-tests)
11. [Production deployment](#11-production-deployment)
12. [Troubleshooting](#12-troubleshooting)

## 1. Quick start: the Docker demo

One command starts the whole system with fictional demo data:

- the web app;
- the API;
- PostgreSQL with pgvector;
- Redis;
- a Firebase Auth emulator, so phone sign-in works without a Firebase project
  or real SMS.

**You need:**

- Docker Desktop (Windows or macOS, with WSL 2 on Windows) or Docker Engine
  with the Compose plugin (Linux).
- Free ports 8080, 3000 and 9099 on this computer. Section 7 shows how to
  change them.
- Internet access for the first build, which downloads the base images and
  the npm packages. The weather card and the map tiles also load from the
  internet while the app runs.

**Run, from the folder that holds this README:**

```sh
cp .env.example .env    # optional: every setting has a default
docker compose up --build
```

On Windows PowerShell, use `Copy-Item .env.example .env` for the first line.

The first build takes several minutes. The demo is ready when
`docker compose ps` shows `backend` as `healthy` and the `frontend` container
has started. Then open **<http://localhost:8080>** and sign in with a demo
login (section 2).

What happens on start-up:

1. The API waits for the database.
2. It applies the database migrations.
3. It loads the demo data and creates the three demo logins in the Auth
   emulator.
4. It starts.

Loading the demo data again adds nothing, so restarting is safe.

| Address | What |
| --- | --- |
| <http://localhost:8080> | The web app |
| <http://localhost:3000/api/health> | The API's health check |
| <http://localhost:9099> | The Firebase Auth emulator |

All three listen on `127.0.0.1` only, so other computers on the network can't
reach them.

**Stop, reset:**

```sh
docker compose down       # stop; the demo data is kept
docker compose down -v    # stop and erase the demo database
```

The next `docker compose up` after `down -v` starts from an empty database and
loads the demo data again.

> The Docker setup is for a local demo only. The API runs with
> `NODE_ENV=development`, which is what allows the Auth emulator and the demo
> data. Don't deploy `docker-compose.yml` as it is; see section 11.

## 2. Demo logins

The numbers are fictional. They work only with the Auth emulator, so no SMS
is ever sent.

| Role | Phone number to type | Name in the demo | Sees |
| --- | --- | --- | --- |
| Farmer | `0900 000 0101` | Pedro Bautista | His 2 farms in Baggao, crop timeline, logs, cases, Maisy |
| Technician | `0900 000 0201` | Ramon Villanueva | The dashboard for **Baggao** only |
| Officer | `0900 000 0301` | Luz Cabrera | The dashboard for the whole province, plus the knowledge base ("Kaalaman"). Only an officer can change a person's role or suspend an account. |

**Getting the one-time code.** After you tap the button to send the code, the
emulator writes the 6-digit code to its log. To see it:

```sh
docker compose logs firebase
```

Look for the line with the phone number you typed and its code. The code is
different every time. You can also open
<http://localhost:9099/emulator/v1/projects/demo-tarabaymais/verificationCodes>
in a browser, which lists the latest codes.

The demo data also has 9 more farmers (`0900 000 0102` to `0110`) and a second
technician for Alcala (`0900 000 0202`), so that the dashboards, maps and
charts have data. They sign in the same way: the emulator makes a new sign-in
for the number, and the API finds the account by its phone number. A number
the demo doesn't know goes to onboarding, like a new farmer.

## 3. What needs real keys

The demo starts and every screen opens without any outside account. A few
features need a real service. Without its key, the API answers those requests
with a clear Filipino message, and the start-up log names what is off.

| Feature | Needs | Without it |
| --- | --- | --- |
| Plant-health scanner | Gemini API key | "Hindi pa naka-set up ang AI…" (`503 AI_NOT_CONFIGURED`) |
| Maisy's chat | Gemini API key | Same message |
| Officer: adding knowledge-base documents | Gemini and Supabase Storage | Same message, or the storage one |
| Photos on observations and damage reports | Supabase Storage | "…imbakan ng litrato at dokumento…" (`503 STORAGE_NOT_CONFIGURED`). Reports without photos still save. |
| SMS to farmers (case results, announcements) | Semaphore | Off in the demo, by design |
| Push notifications | Firebase Cloud Messaging (a real Firebase project) | Not available in the demo. In-app notifications work. |
| Weather card, map tiles | Internet only (Open-Meteo, OpenStreetMap); no key | Not shown without internet |

To turn on the AI or photo features in the demo, put the keys in `.env` (see
`.env.example`), then run `docker compose up --build` again:

```sh
GEMINI_API_KEY=...
SUPABASE_URL=https://<your-project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_STORAGE_BUCKET=...
```

Create these in your own Google AI Studio and Supabase accounts. Never commit a
filled-in `.env`.

## 4. Stack and versions

Versions are the ones installed from the committed lock files.

| Part | Technology |
| --- | --- |
| Runtime | Node.js 24 (`.nvmrc`, `engines: 24.x`) |
| Web app (`frontend/`) | React 19.3, React Router 7.18, Vite 7.3, Tailwind CSS 4.3, TypeScript 5.9, `vite-plugin-pwa` 2.0 (offline app), Leaflet 1.9 with react-leaflet 5 (maps), Recharts 3.10 (charts), sonner 2 (toasts), axios 1.20, Firebase JS SDK 12.19 |
| API (`backend/`) | Express 5.2, TypeScript 7.0, Prisma 7.9 with `@prisma/adapter-pg`, zod 4.6, helmet 8, express-rate-limit 8, firebase-admin 14.3, `@google/genai` 2.22, `@supabase/supabase-js` 2.116, ioredis 6, exceljs 4.4 and pdfkit 0.17 (exports) |
| Database | PostgreSQL with the pgvector extension. The Docker demo uses PostgreSQL 17 with pgvector 0.8.7. |
| Cache | Redis (optional). The Docker demo uses Redis 8.6. |
| Sign-in | Firebase Authentication, phone number with a one-time code |
| AI | Google Gemini: scanner, chat, embeddings (`gemini-embedding-001`, 768 dimensions), knowledge-document processing |
| File storage | Supabase Storage |
| Tests | Vitest 3.2 with Testing Library and jsdom (web app), `node:test` through tsx (API) |
| Docker images | `node:24.24-slim`, `nginx:1.30-alpine`, `pgvector/pgvector:0.8.7-pg17`, `redis:8.6-alpine`, `firebase-tools` 16.0.1 |

## 5. Repository layout

```text
.
├── README.md                    this file
├── docker-compose.yml           the local demo (section 1)
├── .env.example                 settings for the demo
├── .nvmrc                       Node 24
├── .gitignore
├── vercel.json                  web app build on Vercel (section 11)
├── docs/                        every other document (table below)
├── docker/auth-emulator/        Firebase Auth emulator image (demo only)
├── frontend/                    React web app (PWA)
│   ├── src/pages/               screens: auth/, farmer/, technician/, officer/
│   ├── src/routes/AppRouter.tsx routes and role guards
│   ├── src/lib/                 API client, offline queue, helpers
│   ├── Dockerfile, nginx.conf   web image for the demo
│   └── .env.example
└── backend/                     Express API
    ├── src/routes, src/controllers, src/services
    ├── src/config/env.ts        every setting, validated at start-up
    ├── src/scripts/             admin, demo and knowledge-base scripts (README inside)
    ├── prisma/schema.prisma     database models
    ├── prisma/migrations/       the migrations, applied in order
    ├── scripts/                 start-up helpers (baseline, Docker start)
    ├── Dockerfile
    └── .env.example
```

Other documents, one per subject:

| File | What |
| --- | --- |
| [`docs/System_Technical_Overview.md`](docs/System_Technical_Overview.md) | How the system is built: architecture, database tables and ERD, workflows, security, third-party services, known limitations |
| [`docs/API.md`](docs/API.md) | Every API endpoint: who may call it, what to send, what comes back |
| [`docs/Database.md`](docs/Database.md) | Database setup, migrations, error P3005, backup and restore |
| [`docs/UX_Guidelines.md`](docs/UX_Guidelines.md) | Rules for the screens: Filipino, large buttons, photo first, offline first |
| [`docs/Smoke_Test.md`](docs/Smoke_Test.md) | Manual test steps on a real phone |
| [`backend/src/scripts/README.md`](backend/src/scripts/README.md) | Every backend script and what it touches |
| [`docs/turnover/`](docs/turnover/) | The turnover work log ([`TURNOVER_PROGRESS.md`](docs/turnover/TURNOVER_PROGRESS.md)), its plan, decisions and open questions |
| [`docs/history/`](docs/history/README.md) | Earlier documents that the ones above replace, kept for reference, with what changed |
| [`docs/tools/`](docs/tools/) | Scripts that build the turnover package, its PDFs and the ERD, and check `docs/API.md` against the code (below) |

To build the turnover package (needs Edge or Chrome for the PDFs):

```bash
node docs/tools/build-package.cjs --team TeamTarabayMais --demo-dump tarabaymais_demo.sql \
  --form PGC_DIC_2026_System_Turnover_Certification.pdf
```

It copies the committed files into `../TeamTarabayMais_TarabayMais/`, outside
this folder (`01_Source_Code`, `02_Database`, `03_Documentation`), and never
changes this folder. It leaves out `.env` files, keys, `node_modules`, builds,
logs, uploads and AI coding-tool files (`AGENTS.md`, `.claude/`, …), then
scans the copy for secrets and stops if it finds one.
`--demo-dump` is optional: a `pg_dump` of a freshly seeded demo database.
`--form` copies a turnover certification PDF unchanged into
`03_Documentation/System_Turnover_Form.pdf`: the official PGC form, blank or
with its header typed in. The signatures are added by hand at the handover.
`node docs/tools/scan-package.cjs <folder>` runs the scan alone, and
`node docs/tools/check-api-doc.cjs` checks that `docs/API.md` lists every
endpoint with the right roles.

## 6. Running without Docker (development)

**You need:** Node.js 24, PostgreSQL with the pgvector extension, and your own
Firebase project with phone sign-in turned on. Redis is optional.

**API**, in `backend/`:

```sh
npm ci
cp .env.example .env          # then fill it in: section 7
npx prisma generate           # makes the database client; again after a schema change
npm run db:migrate:deploy     # creates or updates the database structure
npm run dev                   # http://localhost:3000, restarts on changes
```

For a production-style run: `npm run build`, then `npm start`. Its `prestart`
step applies the migrations first.

**Web app**, in `frontend/`:

```sh
npm ci
cp .env.example .env          # VITE_API_BASE_URL and your Firebase web config
npm run dev                   # http://localhost:5173
```

`npm run build` writes the production files to `frontend/dist/`, and
`npm run preview` serves them on <http://localhost:4173> with the offline
service worker.

**Demo data on your own local database** (optional): with `NODE_ENV=development`
and a `DATABASE_URL` that points at this machine, run `npm run demo:seed` in
`backend/`. It refuses any other database. Without the Auth emulator it
creates no sign-ins.

**Making staff accounts on a real Firebase project:** sign in once with the
phone number, then run
`npm run admin:provision -- <Firebase UID> technician <municipality>` or
`npm run admin:provision -- <Firebase UID> officer` in `backend/`. After that,
an officer can change roles from the dashboard ("Mga Account").

## 7. Configuration

Each part has its own example file with every setting explained:

| File | For |
| --- | --- |
| `.env.example` (root) | The Docker demo: ports, demo database, optional keys |
| `backend/.env.example` | The API outside Docker |
| `frontend/.env.example` | The web app build |

The API checks its settings at start-up (`backend/src/config/env.ts`) and stops
with a clear message when a required one is missing.

| Setting | Required | What |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `DIRECT_URL` | No | Direct connection for migrations when `DATABASE_URL` goes through Supabase's pooler |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Yes in production | Firebase Admin service account. Without the email and key, development uses simulated sign-in. |
| `GEMINI_API_KEY` | Yes in production | Scanner and, when `GEMINI_API_KEY_RAG` is unset, chat and embeddings. `GEMINI_API_KEY_RAG` and `GEMINI_API_KEY_FALLBACK` are optional extra keys. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Yes in production | Photo and document storage. Set `SUPABASE_STORAGE_BUCKET` and `SUPABASE_KNOWLEDGE_BUCKET` too. |
| `CLIENT_ORIGINS` | For a deploy | The web app's address(es), comma-separated (CORS) |
| `REDIS_URL`, `CACHE_ENABLED` | No | Cache; off when empty |
| `AI_DAILY_SCAN_LIMIT`, `AI_DAILY_CHAT_LIMIT` | No | Per-user daily AI limits |
| `SEMAPHORE_API_KEY`, `SEMAPHORE_SENDER_NAME` | No | SMS; off when empty |
| `NODE_ENV` | Yes in production | `production` for a real server. Only `development` or `test` allow the simulated sign-in, the Auth emulator, the demo seed and a start without the Gemini or Supabase keys. |

"Required in production" means the API won't start without it when `NODE_ENV`
is `production` or unset. In development those features are switched off
instead.

**Docker demo ports.** `FRONTEND_PORT`, `BACKEND_PORT` and
`AUTH_EMULATOR_PORT` in the root `.env` change the ports on this computer. The
web app is built with the API and emulator addresses, so run
`docker compose up --build` after changing them.

## 8. Database

- The structure is in `backend/prisma/schema.prisma`: 16 tables and 9 enums.
- The migrations in `backend/prisma/migrations/` recreate it from an empty
  database. Run them with `npm run db:migrate:deploy`, or let `npm start` or
  the Docker start-up apply them.
- Never edit a migration that has already been applied. A structure change
  needs a new migration (`npx prisma migrate dev --name <change>` on a local
  database only).
- The production database differs from `schema.prisma` in harmless ways.
  Read "Production database drift (M7)" in the technical overview, section
  10, before writing a migration for it, and never run `prisma migrate dev`
  or `prisma db push` against it.
- On start-up, `scripts/baseline-migrations.cjs` handles a database that
  already has the tables but no migration history: it marks the old migrations
  as applied. It does nothing on an empty or already tracked database.
- Sample data: `npm run demo:seed` (section 6), or the Docker demo.
- The ERD and table descriptions are in the technical overview.
- Hosting it, changing the structure, backups and error fixes:
  [`docs/Database.md`](docs/Database.md).

## 9. AI knowledge base

Maisy answers from documents stored as text chunks with Gemini embeddings in
the `knowledge_chunks` table (pgvector). The demo database starts with **no**
documents, because embeddings need a real Gemini key.

To load documents, set a Gemini key and Supabase Storage first (section 3).
Then either:

- **Recommended: the officer dashboard.** Sign in as an officer, open
  "Kaalaman" and upload a PDF, Word (`.docx`), text or Markdown file (DA,
  PhilRice and similar). The API extracts the text, splits it into chunks and
  writes the embeddings. Each document then waits for an officer's approval
  before Maisy uses it.
- **Sample content for a quick check:**
  - outside Docker: `npm run knowledge:seed-sample` in `backend/` (local
    database only);
  - in the Docker demo:
    `docker compose exec backend node dist/scripts/ingest-knowledge.js`.

  This adds 4 short corn-advice chunks. Running it twice adds them twice.

`npm run knowledge:test-search` checks the search; `backend/src/scripts/README.md`
lists the other knowledge scripts.

## 10. Tests

```sh
cd backend  && npm test                   # API: node:test
cd frontend && npm test && npm run lint   # web app: Vitest, ESLint
```

The backend tests and type check need the database client: run
`npx prisma generate` once after `npm ci`. Type checks: `npx tsc --noEmit` in
`backend/`, and `npx tsc -b` in `frontend/`. Run the backend tests with a
local or dummy `DATABASE_URL`; they need no outside service.

## 11. Production deployment

How the team ran it during the project:

| Part | Host | Notes |
| --- | --- | --- |
| Web app | Vercel | The root `vercel.json` builds `frontend/` and serves `frontend/dist`; `frontend/vercel.json` does the same for a project rooted at `frontend/`. Both send every route to `index.html`. **TODO** (team): which root folder the Vercel project uses. |
| API | Render (`backend/`, `npm run build`, then `npm start`) | `npm start` applies migrations first. The free tier sleeps when idle: the first request then takes up to a few minutes. |
| Database and storage | Supabase (PostgreSQL with pgvector, Storage) | Use the pooler URL in `DATABASE_URL` and the direct one in `DIRECT_URL` |
| Sign-in and push | Firebase (Authentication, Cloud Messaging) | Add the web app's domain to Firebase's authorized domains |
| AI | Google Gemini API | |

A new owner sets up their own accounts for each of these and fills in the
settings in section 7. Which existing accounts are handed over, and which
PA-ISD recreates, is agreed at the handover; it is an open item in
[`docs/System_Technical_Overview.md`](docs/System_Technical_Overview.md#11-open-items),
section 11.

## 12. Troubleshooting

| Problem | What to do |
| --- | --- |
| `npm error code ECONNRESET` or `network aborted` during `docker compose up --build` | The internet connection dropped while packages were downloading. Run `docker compose up --build` again: Docker keeps the steps that already finished and continues from the one that failed. |
| `port is already allocated` | Another program uses 8080, 3000 or 9099. Change the port in `.env` (section 7) and run `docker compose up --build`. |
| `Cannot resolve environment variable: DATABASE_URL` from `prisma generate` | Set `DATABASE_URL` in `backend/.env` first. Generating never connects, so any well-formed URL works. |
| `Module "@prisma/client" has no exported member …` | The database client isn't generated yet: run `npx prisma generate` in `backend/`. |
| `backend` stays `starting` or exits | Run `docker compose logs backend`. Every start-up step logs a `[Start]` line, so the last one shows where it stopped. |
| No code arrives | No SMS is sent in the demo. Read the code from `docker compose logs firebase` (section 2). |
| "Hindi pa naka-set up ang AI…" | Expected without a Gemini key (section 3). |
| Sign-in fails after `docker compose down -v` or an emulator restart | The browser still holds the old session. Sign out, or clear the site's data for `localhost:8080`, then sign in again. `docker compose restart backend` creates the demo logins again. |
| The app still shows an old version after a rebuild | The offline app caches itself. Reload twice, or clear the site's data. |
| The API refuses to start: "FIREBASE_AUTH_EMULATOR_HOST is set…" | The emulator only works with `NODE_ENV=development`. This is on purpose, so it can't be switched on in production. |
| `npm run demo:seed` refuses to run | It runs only with `NODE_ENV=development` and a database on this machine or in Docker. This is on purpose. |
| Migrations fail with "Connection url is empty" | Use a current copy of the code; an empty `DIRECT_URL=` line now counts as unset. |
| Migration error P3005 ("The database schema is not empty") | The database has tables but no migration history. See [`docs/Database.md`](docs/Database.md), section 4. |
