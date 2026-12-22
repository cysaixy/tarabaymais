# TarabayMais: System Technical Overview

| | |
| --- | --- |
| System | TarabayMais, a corn-farming assistant for Cagayan, Region II |
| Prepared for | PA-ISD, as part of the system turnover |
| Source | The TarabayMais repository. The turnover package's `README.md` names the exact commit. |
| Date | 22 December 2026 |
| How to install and run | `README.md` in the source code |

This document describes how the system is built. Every fact here was checked
against the source code. Anything still unknown is marked **TODO** and listed
in section 11.

## Contents

| Section | PA-ISD checklist item |
| --- | --- |
| 1. [System overview](#1-system-overview) | 1. System overview |
| 2. [Technology stack and versions](#2-technology-stack-and-versions) | 2. Technology stack |
| 3. [Features](#3-features) | 3. System features |
| 4. [User roles and access](#4-user-roles-and-access) | 4. User roles and access |
| 5. [Architecture](#5-architecture) | 5. System architecture |
| 6. [Database](#6-database) | 6. Database structure |
| 7. [Workflows](#7-workflows) | 7. System workflow |
| 8. [Security](#8-security) | (extra) |
| 9. [Third-party services and licenses](#9-third-party-services-and-licenses) | 8. Third-party services |
| 10. [Known limitations](#10-known-limitations) | 9. Known limitations |
| 11. [Open items](#11-open-items) | 9. Known limitations (what is still undecided) |
| 12. [How to verify](#12-how-to-verify) | (extra) |

## 1. System overview

TarabayMais ("Tarabay sa Mais", a companion for corn growers) serves two
groups:

- **Smallholder corn farmers** in Cagayan. Many are older and new to
  smartphones, and many farm where the signal is weak.
- **Municipal agricultural technicians and provincial officers** (DA and LGU),
  who follow up on farmers' problems and damage.

It is one web application that works as an installable phone app (a
Progressive Web App), backed by one API and one PostgreSQL database.

- **Farmers** use Filipino screens with large buttons:
  - register their farms and crop cycles;
  - follow the crop's growth stage;
  - log activities and field observations;
  - scan a leaf photo for problems;
  - ask Maisy, the AI advisor;
  - request an expert, and report damage after a disaster.

  Logging works offline: actions are saved on the phone and sent when the
  signal returns.
- **Technicians** see the cases, farms and analytics of their own
  municipality, and answer and update cases.
- **Officers** see the whole province. They also manage accounts and the AI
  knowledge base.

The coverage is the 28 municipalities of Cagayan plus Tuguegarao City
(`backend/src/lib/municipalities.ts`).

## 2. Technology stack and versions

Versions are the ones installed from the committed lock files
(`frontend/package-lock.json`, `backend/package-lock.json`).

| Layer | Technology | Version | Purpose |
| --- | --- | --- | --- |
| Runtime | Node.js | 24 (LTS) | Pinned in `.nvmrc` and `engines` |
| Web app | React, React DOM | 19.3 | User interface |
| | React Router | 7.18 | Pages and role guards |
| | Vite | 7.3 | Build tool and dev server |
| | Tailwind CSS | 4.3 | Styling |
| | TypeScript | 5.9 | Type checking |
| | vite-plugin-pwa (Workbox) | 2.0 | Offline app, service worker, install |
| | Firebase JS SDK | 12.19 | Phone sign-in, push notifications |
| | axios | 1.20 | API calls |
| | Leaflet, react-leaflet | 1.9, 5.0 | Maps |
| | Recharts | 3.10 | Charts |
| | sonner | 2.0 | On-screen messages (toasts) |
| | lucide-react | 1.49 | Icons |
| API | Express | 5.2 | HTTP server |
| | TypeScript | 7.0 | Type checking and build |
| | Prisma (with `@prisma/adapter-pg`, `pg`) | 7.9 (adapter 7.10, `pg` 8.23) | Database access and migrations |
| | zod | 4.6 | Checking settings and request bodies |
| | helmet, cors, express-rate-limit | 8.3, 2.8, 8.7 | HTTP security headers, allowed origins, rate limits |
| | firebase-admin | 14.3 | Checking sign-in tokens, roles, push |
| | @google/genai | 2.22 | Gemini AI |
| | @supabase/supabase-js | 2.116 | File storage |
| | ioredis | 6.0 | Cache |
| | multer | 2.3 | File uploads |
| | exceljs, pdfkit | 4.4, 0.17 | Excel, CSV and PDF exports |
| | pdfjs-dist, mammoth, @napi-rs/canvas | 6.5, 1.13, 1.2 | Reading PDF and Word documents for the knowledge base |
| Database | PostgreSQL with pgvector | Docker demo: PostgreSQL 17, pgvector 0.8.7 | Data, and vector search for the AI advisor |
| Cache | Redis | Docker demo: 8.6 | Optional cache |
| Tests | Vitest, Testing Library, jsdom | 3.2, 16.3, 26.1 | Web app tests |
| | node:test through tsx | tsx 4.23 | API tests |
| Linting | ESLint, typescript-eslint | 9.39, 8.70 | Web app only (see section 10) |
| Demo | Docker images | `node:24.24-slim`, `nginx:1.30-alpine`, `pgvector/pgvector:0.8.7-pg17`, `redis:8.6-alpine` | Local demo |
| | firebase-tools (Auth emulator) | 16.0.1 | Phone sign-in without SMS, demo only |

## 3. Features

### Farmer (Filipino screens, phone first)

| Feature | Screen | What it does |
| --- | --- | --- |
| Sign-in and onboarding | `/login`, `/onboarding` | Phone number and a one-time code by SMS. A new farmer enters their name and RSBSA number, then registers a first farm (location on a map) and a crop cycle. |
| Dashboard | `/farmer` | Active crop, its growth stage, weather, quick actions, Maisy's tip |
| My farms | `/farmer/farms` | Add, edit and remove farms and crop cycles |
| Plant scanner | `/farmer/scanner` | Take or choose a leaf photo. Gemini names the likely problem, its severity and what to do. The result can be saved as an observation and sent to a technician. |
| Maisy | `/farmer/chat` | Questions in Filipino or English, answered from the knowledge base, with sources |
| Activities | `/farmer/activity` | Log land preparation, planting, fertilizer, pest control, irrigation, harvest, with cost |
| Observations | `/farmer/observation` | Report what is seen in the field, with an optional photo. High or critical severity opens a case for a technician. |
| Expert request | `/farmer/expert-request` | Ask a technician for help (a high-severity observation) |
| Damage report | `/farmer/disaster` | Typhoon, flood, drought, pests and similar: damage %, estimated loss, photos |
| History | `/farmer/history` | Activities, observations and damage reports, with each case's status and messages |
| Sync queue | `/farmer/history/sync-queue` | What is still waiting to be sent, with a "send now" button |
| Notifications | bell icon | **Not finished:** the farmer's bell is always empty (section 10). A case's status and answers show on the case itself. |

### Technician and officer (dashboard, one screen with tabs)

| Tab | What it shows |
| --- | --- |
| Buod (Summary) | Counts, map of farms and cases, latest activity |
| Analitika (Analytics) | Growth stages, scan trends, top problems, disaster summaries, AI accuracy |
| Pinsala (Damage) | Damage reports: review, inspect, resolve or reject, with a message thread |
| Konsultasyon | Expert requests: the same pipeline, plus a recommendation to the farmer |
| Ulat (Reports) | Download damage reports as Excel, CSV or PDF, by date range |
| Mga Account | Farmers and staff in the user's area. Technicians and officers verify RSBSA numbers; only officers change roles, a technician's municipality and suspensions. |
| Kaalaman (Knowledge) | Officers only: upload, process, approve or reject knowledge-base documents |

Staff also review the AI: they confirm or correct scan results, and confirm or
correct Maisy's answers. The review queues feed the AI accuracy numbers.

### Screen rules

Every screen follows these rules. Keep them when changing or adding one.

| Rule | What it means |
| --- | --- |
| Simple | Few things and few text fields per screen; more appears only when needed. It is clear what can be tapped, and anything that cannot be undone asks for confirmation first. |
| Photo first | Big buttons to take or choose a leaf or field photo. The photo shows at once, with progress while the AI checks it. |
| Big, clear buttons | At least 48 to 56 px tall, bold text, strong contrast for bright sunlight, and space between buttons. |
| Filipino | Screens, menus, messages and Maisy use everyday Filipino (Tagalog) and the words farmers know, such as "Kuhanan ng Litrato", "Suriin ang Pananim" and "Ulat ng Pinsala". |
| Works offline | Observations, activities and damage reports are kept on the phone without signal and sent when it returns. The screen always shows what is only on the phone and what was sent (section 7, Offline sync). |
| Phone first | Built for a small screen, with the main actions in thumb reach at the bottom. Tablets and computers get the same screens, scaled up. |
| Same tools | React with Tailwind CSS 4 (Vite). No second styling system. |
| Toasts | `sonner` toasts for sign-in results, network errors, and offline and sync changes. |
| Follow the API | Endpoints, fields and fixed values come from `docs/API.md`. Fill any gap so it fits the existing API and data. |

## 4. User roles and access

Roles are stored in `users.role` (`farmer`, `technician`, `officer`). The API
reads the role from the database on every request, not from the phone.

| | Farmer | Technician | Officer |
| --- | --- | --- | --- |
| Own farms, crops, logs, scans, chat | Yes | — | — |
| Area | Own records | One municipality (`users.municipality`) | All of Cagayan |
| Cases | Own cases, messages | Update and answer cases in their municipality | All cases |
| Dashboard, analytics, exports | — | Their municipality | Province |
| Accounts | — | View, and verify RSBSA, in their municipality | Also change roles, municipality and suspension |
| Knowledge base | — | — | Manage |
| AI review queues | — | Yes | Yes |

How someone becomes staff:

- An officer changes their role in "Mga Account" (`PATCH /api/v1/officer/accounts/:userId`).
- Or an administrator runs `npm run admin:provision` in `backend/`.

A phone number never grants a staff role. A suspended account is refused on
every request.

## 5. Architecture

![TarabayMais architecture](diagrams/architecture.svg)

### Web app (`frontend/`)

- A React single-page app. It is built by Vite into static files and served
  by Vercel (production) or nginx (Docker demo).
- `src/routes/AppRouter.tsx` holds the pages. `ProtectedRoute` lets farmers
  into `/farmer/*`, and technicians and officers into `/technician` and
  `/officer/dashboard`.
- `src/services/*.service.ts` call the API through one axios client
  (`src/lib/api.ts`), which adds the Firebase ID token to every request.
- **Offline.** The service worker (Workbox, set up in `vite.config.ts`) keeps
  the app itself on the phone, so it opens without signal.
  - Farmer actions taken offline go to a queue in IndexedDB
    (`src/lib/offlineQueue.ts`): observations, activities, damage reports and
    new farms.
  - `src/hooks/useSyncQueue.ts` sends the queue to `POST /api/v1/sync` when
    the signal returns, or when the farmer taps "send now".
  - Each action carries a client ID, so a resend saves nothing twice.
- Each page's code loads when first opened. Leaflet loads only with map
  screens.

### API (`backend/`)

- Express 5 on Node 24. `src/server.ts` mounts the routes under `/api/v1`:

  | Prefix | Purpose |
  | --- | --- |
  | `/auth` | Profile creation and current user (`/auth/sync`, `/auth/me`) |
  | `/farm`, `/crop-cycles` | Farms and crop cycles |
  | `/activities`, `/observations` | Farm logs (`activityRoutes`) |
  | `/case` | Expert requests and damage reports: pipeline, status, threads |
  | `/ai` | Scan, chat, AI review queues and accuracy |
  | `/analytics`, `/officer` | Dashboards, exports, accounts |
  | `/notifications` | Notifications and announcements |
  | `/admin/knowledge` | Knowledge-base documents (officers) |
  | `/register` | Push token |
  | `/sync` | Offline batch |

  There is also `GET /api/health` (public).
- Every request passes these steps:
  1. helmet;
  2. the CORS allow-list;
  3. a rate limit: 60 requests per 15 minutes on `/auth` and `/ai`, 300 on
     the rest;
  4. `authenticate`, which checks the Firebase ID token and loads the user;
  5. `authorize`, which checks the role;
  6. the controller.
- Controllers keep request handling thin. Business rules live in
  `src/services` and `src/lib`. Examples:
  - `caseWorkflow.ts`: allowed status changes;
  - `growthStage.ts`: crop stages;
  - `jurisdiction.ts`: staff areas;
  - `aiQuota.ts`: daily AI limits.
- **Settings.** `src/config/env.ts` checks every setting at start-up and stops
  with a clear message if a required one is missing.
  - Outside production, the Gemini and Supabase keys may be missing. Those
    features then answer `503` with a Filipino message.
- **Start-up** (`npm start`, or `scripts/docker-start.cjs` in Docker):
  1. mark old migrations as applied on a database that predates migration
     tracking (`scripts/baseline-migrations.cjs`);
  2. apply new migrations (`prisma migrate deploy`);
  3. start the server.

### Services used by the API

| Service | Used for | Code |
| --- | --- | --- |
| PostgreSQL + pgvector | All data; similarity search on knowledge chunks | `prisma/schema.prisma`, `src/services/rag.service.ts` |
| Firebase Admin | Checking ID tokens; role claims; push (FCM) | `src/config/firebase.ts`, `src/services/fcm.service.ts` |
| Gemini | Scan, chat, embeddings, document processing. Separate keys can be set per use, plus a fallback key, and fallback models when one is busy. | `src/lib/gemini.ts`, `src/lib/geminiKeys.ts`, `src/services/embedding.service.ts` |
| Supabase Storage | Photos (public bucket), knowledge files (private bucket) | `src/utils/uploadToSupabase.ts`, `src/lib/knowledge/storage.ts` |
| Redis | Cache for dashboard figures and knowledge searches; off when not set | `src/lib/cache.ts` |
| Semaphore | SMS on case results and announcements; off when not set | `src/services/sms.service.ts` |

## 6. Database

PostgreSQL with the pgvector extension, managed by Prisma.

- **Structure:** `backend/prisma/schema.prisma` has 16 tables and 9 enums.
- **History:** `backend/prisma/migrations/` holds 20 migrations, applied in
  order. They rebuild the database from empty; this was checked on throwaway
  PostgreSQL 18 databases during the turnover.
- **Row-level security** is on for every table, so Supabase's public Data API
  can't read them. The API connects as the database owner, which row-level
  security doesn't limit.

![TarabayMais database ERD](diagrams/erd.svg)

The ERD is drawn from `schema.prisma`. Update it after a schema change
(`docs/Database.md`, section 3).

| Table | Holds |
| --- | --- |
| `users` | Everyone who signs in. `id` is the Firebase UID. Phone, role, municipality (staff), suspension, last activity, push token. |
| `farmer_profiles` | A farmer's RSBSA number and its verification, preferred language |
| `farms` | Farm name, municipality, barangay, area, coordinates |
| `crop_cycles` | One planting on a farm: variety, planting and harvest dates, status, yield, price |
| `crop_activities` | Farm work logs with cost |
| `observations` | Field reports with photo, severity, and the AI result when made from a scan |
| `plant_scans` | Every scan: Gemini's raw result, diagnosis, confidence, verdict (healthy or flagged), staff review |
| `expert_requests` | A case opened from a high-severity observation: assigned technician, status, recommendation |
| `disaster_reports` | A damage case for a farm: type, damage %, estimated loss, photos, status, verifier |
| `case_events` | Every status change on either kind of case (audit trail) |
| `case_messages` | Messages between farmer and staff on a case |
| `chat_messages` | Maisy's conversations, sources used, staff review |
| `notifications` | In-app notifications per user |
| `announcements` | Advisories to an area (also sent by push and, optionally, SMS) |
| `knowledge_documents` | Uploaded source documents and their processing status |
| `knowledge_chunks` | Text chunks with a 768-dimension embedding for search |

Enums: `Role`, `CropStatus`, `ActivityType`, `SeverityLevel`, `CaseStatus`,
`CaseType`, `ScanVerdict`, `ScanReviewStatus`, `KnowledgeDocStatus`.

**Sample data:** `npm run demo:seed` (`backend/src/scripts/seedDemo.ts`) loads
fictional data covering every screen. It adds 208 rows in 14 tables and three
demo logins. It runs only with `NODE_ENV` set to `development` or `test`, and
a database on the same machine or in Docker.

## 7. Workflows

### Sign-in and onboarding

1. The person enters a phone number. Firebase Authentication sends a one-time
   code by SMS. The Docker demo uses the Auth emulator instead, which shows the
   code in its log.
2. The app receives a Firebase ID token and calls `GET /auth/me`.
3. A known farmer goes to `/farmer`. Technicians and officers go to
   `/technician`, a dashboard that adapts to the role (`/officer/dashboard`
   shows the same screen).
4. A new person goes to `/onboarding`:
   1. names and RSBSA number (`POST /auth/sync`, which creates the user as a
      farmer);
   2. the first farm, with a map pin (`POST /farm`);
   3. the first crop cycle (`POST /crop-cycles/farm/:farmId`).
5. After the first sign-in, Firebase keeps the session on the phone, so the app
   opens offline.

### Crop timeline

The growth stage comes from the days after planting of the active crop
cycle. There are two rules.

**Staff dashboards** use the API's rule (`backend/src/lib/growthStage.ts`,
computed in SQL). Its six stages are shown as four groups:

| Days after planting | Stage (API) | Shown as |
| --- | --- | --- |
| up to 30 | Seedling | Pagtatanim |
| up to 60 | Vegetative | Paglago |
| up to 80 | Tasseling | Pagbubunga |
| up to 100 | Silking | Pagbubunga |
| up to 120 | Grain fill | Pagbubunga |
| more than 120 | Harvest-ready | Pag-ani |

**The farmer's home screen** works the stage out in the browser
(`frontend/src/lib/farmerStage.ts`), with other limits and harvest expected
at day 110:

| Days after planting | Stage |
| --- | --- |
| 0 to 14 | Pagtatanim |
| 15 to 45 | Paglago |
| 46 to 90 | Pagbubunga |
| 91 and later | Pag-ani |

The weather advice on that screen uses a finer five-stage label from the
same file. The two rules disagree for some fields (section 10).

### Plant scanner

1. The farmer takes a leaf photo. The app compresses it and sends it to
   `POST /ai/scan`.
2. The API:
   1. checks the daily limit (`AI_DAILY_SCAN_LIMIT`, default 30);
   2. sends the photo to Gemini with a corn-specific prompt;
   3. rewrites the advice in Filipino from the knowledge base when it can,
      leaving out chemical doses (a technician decides on pesticides);
   4. saves a `plant_scans` row;
   5. returns the problem's name in Filipino, the severity, the confidence and
      the advice.
3. A scan is **healthy** when no problem was found and **flagged** otherwise
   (`scanVerdict.ts`).
4. The farmer can save the result as an observation, and ask a technician to
   look at it. Asking gives the observation high severity, which opens a case.
5. Staff confirm or correct scans in the review queue. Corrections count in
   the accuracy numbers.

### Maisy (AI advisor)

1. The farmer asks a question (`POST /ai/chat`). The daily limit is
   `AI_DAILY_CHAT_LIMIT`, default 60.
2. The API turns the question into an embedding (`gemini-embedding-001`) and
   searches `knowledge_chunks` with pgvector. It uses only chunks from approved
   documents.
3. Gemini writes the answer from those chunks. The answer lists its sources,
   and says so when nothing in the knowledge base fits.
4. Questions and answers are saved in `chat_messages`. Staff confirm or
   correct answers in the review queue.

### Knowledge base

1. An officer uploads a PDF, Word (`.docx`), text or Markdown file in
   "Kaalaman" (`POST /admin/knowledge/documents`). The file goes to the
   private storage bucket.
2. A background job does the processing:
   1. extract the text;
   2. clean it;
   3. split it into chunks;
   4. add context to each chunk (Gemini, `KB_LLM_MODEL`);
   5. write embeddings.

   The document then waits in **review**.
3. The officer approves it, and Maisy starts using it. Rejecting or deleting
   removes it from search.

The Docker demo starts with no documents (README section 9).

### Cases: expert requests and damage reports

1. A case opens in one of two ways:
   - **Expert request:** an observation with high or critical severity.
   - **Damage report:** `POST /case/disaster-report/:farmId`, with photos.
2. The technicians of the farm's municipality are notified, or the officers
   when the municipality has none.
3. Staff move the case through its statuses (`PATCH /case/pipeline/:caseId`).
   Only these changes are allowed:

![Case status changes](diagrams/case-status.svg)

4. Each change adds a `case_events` row. The first response time is recorded.
5. The API saves a notification for the farmer, and sends an SMS when
   Semaphore is set up and the case is resolved or rejected. The farmer sees
   the new status on the case, under "Talaan". The app's bell and push do not
   show it yet (section 10).
6. Farmer and staff can exchange messages and photos on the case
   (`/case/:type/:id/messages`).

### Offline sync

1. While offline, the farmer can still:
   - save observations, activities and damage reports;
   - add a farm.

   Each action goes into the IndexedDB queue with a client ID, and the screens
   show it as waiting.
2. When the signal returns, or on "send now", the app sends the queue in one
   `POST /sync`.
3. The API saves each action on its own and answers per action:
   - `SUCCESS`;
   - `ORPHANED`, when the farm or crop cycle it belongs to no longer exists;
   - `FAILED`, with a short Filipino reason. Unexpected errors are logged on
     the server only.
4. An action sent twice is saved once (idempotency keys on observations,
   activities and damage reports).
5. Successful actions leave the phone. The others stay in the queue, with
   their reason, for the farmer to see and try again.

### Reports and exports

Technicians and officers download damage reports for a date range as Excel,
CSV or PDF, from the "Ulat" tab (`GET /analytics/export`). The data is
limited to their area.

### Notifications and announcements

- The API saves notifications in `notifications`, and sends them by push
  (Firebase Cloud Messaging) to phones that registered for it.
- **The web app does not read them yet.** The farmer's bell is always empty, and
  no phone registers for push (section 10). The bell on the staff dashboard
  works: it lists the open cases.
- Announcements go through the API only: no screen creates or shows them yet
  (section 10). Until push is finished, SMS is the only way they reach farmers.

## 8. Security

- **Sign-in.** Firebase ID tokens are checked on every request (firebase-admin).
  The role always comes from the database.
  - Simulated sign-in exists for local development only, and only with
    `NODE_ENV` set to `development` or `test`.
  - The Auth emulator is refused unless `NODE_ENV` is `development` or
    `test`, and the web app connects to it only in a `--mode demo` build.
- **Access.** Every route checks the role. Staff queries are limited to the
  staff member's municipality (`jurisdiction.ts`, `farmSqlScope.ts`).
- **HTTP.** helmet headers, a CORS allow-list (`CLIENT_ORIGINS`, plus the
  team's Vercel previews by name prefix), and rate limits. Uploads are limited
  by type and size (photos 5 MB); knowledge documents are also checked by
  content.
- **Errors.** In production, error replies carry no stack traces or database
  text.
- **Secrets.** All secrets live in environment variables. The `.env` files are
  git-ignored and kept out of Docker images by `.dockerignore`.
  - The turnover scanned the full git history (Phase 0 and 20 December 2026)
    and found no production secret. The Firebase web key in
    `frontend/src/firebase.ts` belongs to the demo project
    (`tarabay-mais-demo`), and Firebase web keys are public by design. An old
    commit holds a password for one developer's local database only; that
    developer should change it.
- **Database.** Row-level security is on for every table (section 6). Scripts
  that write demo or setup data refuse a non-local database.
- **AI cost.** There are per-user daily limits on scans and chat.

## 9. Third-party services and licenses

### Online services

| Service | Used for | Account needed | Restrictions to know |
| --- | --- | --- | --- |
| Firebase (Google) | Phone sign-in, push | Yes: a Firebase project with phone sign-in turned on | Phone sign-in sends a real SMS per code, which Firebase bills by its plan. **TODO** (team): which plan the project uses. |
| Google Gemini API | Scanner, Maisy, embeddings, document processing | Yes: API keys from Google AI Studio or Google Cloud | Quotas and terms depend on the plan. Check the terms on how prompts and photos may be used before production use with farmers' data. |
| Supabase | Production PostgreSQL and file storage | Yes | Plan limits apply. **TODO** (team): which plan. |
| Render | Production API hosting | Yes | The free tier sleeps when idle; the first request then took 2 min 20 s (measured during the turnover). |
| Vercel | Production web hosting | Yes | — |
| Semaphore | SMS (optional) | Yes, prepaid credits | Off when `SEMAPHORE_API_KEY` is empty |
| Open-Meteo | Weather and place search, called from the browser | No | The free API is for **non-commercial use only**, with limits of 600 calls a minute, 5,000 an hour and 10,000 a day, per IP address. It has no uptime guarantee, and the data is CC BY 4.0 (attribution required). A commercial plan gives an API key and a dedicated address. Its terms don't mention government use. **TODO** (PA-ISD): confirm with Open-Meteo. |
| OpenStreetMap tiles (`tile.openstreetmap.org`) | Map backgrounds, called from the browser | No | The OSMF tile policy: visible attribution (the app shows it), no bulk or offline download (the app doesn't cache tiles), best effort with no SLA, and access may be blocked without notice. Heavy use needs another tile provider. |

### Software licenses

The project's own dependencies are almost all permissive: MIT, Apache-2.0,
ISC and BSD. These need attention:

| Component | License | Where | Note |
| --- | --- | --- | --- |
| react-leaflet, @react-leaflet/core | Hippocratic License 2.1 | Web app (shipped) | Not an OSI open-source license: it forbids uses that break its human-rights terms. **TODO** (PA-ISD): legal review, or replace with plain Leaflet code. |
| Redis 8 | Tri-license: RSALv2, SSPLv1 or AGPLv3 | Docker demo only, unmodified | Fine for a local demo. A hosted production cache can use any Redis-compatible service. |
| elkjs | EPL-2.0 | API, through Prisma's tooling | Weak copyleft; only matters if the library itself is modified |
| buffers 0.1.1 | None stated | API, through exceljs | Small, old helper with no license file |
| sharp (libvips) | Apache-2.0 and LGPL-3.0 | Web app build only (icons) | Not shipped to users |
| lightningcss | MPL-2.0 | Web app build only | Not shipped to users |
| caniuse-lite | CC-BY-4.0 | Web app build only | Not shipped to users |
| PostgreSQL, pgvector | PostgreSQL License | Database | Permissive |
| nginx, Node.js | BSD-2-Clause, MIT | Docker demo | Permissive |
| firebase-tools | MIT | Docker demo only | Permissive |

**TODO** (team): the project itself has no `LICENSE` file and no `license` in
its `package.json` files. The team and PA-ISD need to agree on the source
code's ownership and terms.

## 10. Known limitations

**Features**

- **Announcements have no screen.** They work through the API only
  (`docs/API.md`, section 9).
- **Cagayan only.** Places, technician areas and maps cover Cagayan's
  municipalities. Another province needs its location lists extended.
- **The AI can be wrong.** Scan results and answers are advice, not a
  diagnosis. Staff review queues and accuracy numbers exist for this.
  - The knowledge base is only as good as its approved documents, and starts
    empty in a new installation.
- **The farmer's notifications are not finished.** The API side works
  (`docs/API.md`, section 7). In the web app:
  - the farmer's bell is given empty lists, so it always says "Wala pang bagong
    abiso" (`frontend/src/pages/farmer/FarmerDashboardPage.tsx`). It should
    load `GET /notifications`;
  - push does not work: no screen asks for permission, and the service worker
    that Firebase needs (`firebase-messaging-sw.js`) is missing. This was found
    by reading the code; it was not tried with a real Firebase project.

**Offline and network**

- Offline use needs one sign-in with signal first. The one-time code needs SMS.
- Weather, place search and map tiles need internet.
- Keeping the sign-in offline can only be checked on a real phone. That test
  (reopening the app with no signal) was still pending at turnover.

**Hosting and operations**

- **Free-tier hosting.** The Render API sleeps when idle; the first request
  took 2 min 20 s.
- **Production database drift (M7).** The production database was built
  before Prisma tracked it, and differs from `schema.prisma` in harmless ways:
  - `text` instead of `VARCHAR(n)`;
  - `json` instead of `jsonb` for `observations.ai_diagnosis`;
  - other foreign-key names, and no foreign key on `observations.scan_id`;
  - 4 columns optional instead of required (none hold empty values);
  - an extra index on `knowledge_chunks.title`.

  `prisma migrate deploy` is safe.
  - **Never run `prisma migrate dev` or `prisma db push` against production**:
    they would try to "fix" the differences destructively.
  - Write future migrations by hand with `IF NOT EXISTS` guards, and test them
    first on a structure-only copy of production.
- **Docker demo.** It runs the API with `NODE_ENV=development`, so error
  replies include stack traces. It is for local demos only.

**Code**

- **Two TypeScript versions** (5.9 web app, 7.0 API). Each project passes its
  own checks.
- **No API linter.** typescript-eslint doesn't yet read TypeScript 7.0. Add it
  when it supports the API's TypeScript version.
- **Main script size.** The main web-app file is 511 kB before compression,
  just above Vite's 500 kB warning. It was measured to be what the first
  screen needs.
- **Packages with known security advisories.** On 2026-12-22, `npm audit
  --omit=dev` reported 31 for the API (3 critical, 13 high) and 9 for the web
  app (1 critical, 8 high). They were not updated for the turnover, and nobody
  has checked which ones this app can really be attacked through.
  - `npm audit fix` offers a fix for the critical and high ones, except those
    that come with `exceljs` (API) and `firebase` (web app), which need another
    major version. Run the tests after updating.
- **Unused officer filter.** One officer filter component
  (`GlobalFilterProvider`) is still mounted but no longer read by anything.

**Known bugs, not fixed**

| Bug | Effect | Where |
| --- | --- | --- |
| The farmer's home and the staff dashboards use different day limits for the four stages (section 7, Crop timeline) | A field at day 20 is "Paglago" for the farmer and "Pagtatanim" for staff | `frontend/src/lib/farmerStage.ts`, `backend/src/lib/growthStage.ts` |
| On "Tahanan", sending saved records with the button in the top banner does not refresh the card below it | The records are sent once, but the card still counts them as not sent until the farmer leaves "Tahanan" and comes back. The card's own button works. | `frontend/src/pages/farmer/FarmerDashboardPage.tsx` (`queueCount`) |
| A healthy scan that the farmer sends to a technician is saved with high severity | For 14 days the farmer's home screen says "May problema sa mais mo: … Malusog ang mais" | `frontend/src/lib/maisyMood.ts` |
| A photo over 5 MB, or a file that is not an image, is refused with status 500 | It should be 413 or 400. The app shrinks photos first, so farmers rarely meet it. | `backend/src/middlewares/uploadMiddleware.ts` |
| `GET /officer/queue?history=false` turns history on | Any value counts as true. The app never sends it, so nothing visible changes. | `backend/src/controllers/officerAnalytics/farmsAndQueue.ts` |

## 11. Open items

Still open at the time of writing:

| Item | Owner |
| --- | --- |
| Which accounts PA-ISD receives (Firebase, Supabase, Gemini, Vercel, Render), and which it recreates | Team, PA-ISD |
| The project's license and ownership terms (section 9) | Team, PA-ISD |
| Open-Meteo terms for government use, and the react-leaflet license review | PA-ISD |
| Real-phone test, including reopening the app offline | Team |
| Render: no `NODE_VERSION` override, or one set to 24 | Team |
| The Firebase, Supabase and Render plans in use | Team |
| Update the packages with known security advisories (section 10) | Team, PA-ISD |

## 12. How to verify

A hands-on check of the main functions in about 20 minutes. It uses the
Docker demo and its fictional data, so no outside account is needed.

1. Start the demo as `README.md`, section 1, says, and open
   <http://localhost:8080>.
2. Sign in with a number below: type it, tap "Ipadala ang code", then type the
   6-digit code shown by `docker compose logs firebase` (`README.md`,
   section 2).

| Role | Number | Demo person | Opens on |
| --- | --- | --- | --- |
| Farmer | `0900 000 0101` | Pedro Bautista, 2 farms in Baggao | "Tahanan" (`/farmer`) |
| Technician | `0900 000 0201` | Ramon Villanueva, Baggao only | "Buod" (`/technician`) |
| Officer | `0900 000 0301` | Luz Cabrera, the whole province | "Buod" (`/technician`), with the "Kaalaman" tab |

![Farmer screens on a phone: sign-in, home and records](diagrams/screens/farmer-phone.jpg)

| # | Who | Do this | You should see |
| --- | --- | --- | --- |
| 1 | Anyone | Open <http://localhost:3000/api/health> | `{"success":true,"data":{"status":"ok"}}` |
| 2 | Farmer | Sign in | "Tahanan": a greeting for Pedro, his crop's day count and stage, Maisy's weather tip (the tip needs internet) |
| 3 | Farmer | "Sakahan" in the bottom bar | His 2 farms in Baggao |
| 4 | Farmer | The yellow camera button | "Suriin ang Pananim", with large "Kuhanan" and "Pumili ng litrato" buttons. Without a Gemini key a scan answers "Hindi pa naka-set up ang AI…" |
| 5 | Farmer | "Talaan" in the bottom bar | Activities, observations and damage reports, each case with its status |
| 6 | Farmer, offline | Run `docker compose stop backend`. On "Tahanan" tap "Magtala ng Gawain", fill it in and tap "I-save ang Gawain" | It stays on the phone: "Tahanan" counts it as not sent ("hindi pa naipapadala"), and "Talaan", "Hindi pa naipapadala" lists it |
| 7 | Farmer | Run `docker compose start backend`, then tap "Ipadala ngayon" on the orange card on "Tahanan" | The activity is sent and the card disappears. (With the button in the top banner it is sent too, but the card stays until you leave the screen: section 10.) |
| 8 | Technician | Sign in | "Buod" for "Bayan ng Baggao" only: counts, cases waiting for an answer, a map of farms |
| 9 | Technician | "Pinsala", choose a report, move it on (for example "Simulan ang pagsusuri") | The status changes. The farmer sees the new status under "Talaan", "Mga ulat ng pinsala". (The farmer's bell stays empty: section 10.) |
| 10 | Technician | "Ulat", choose dates, "I-download ang Ulat" | An Excel, CSV or PDF file of Baggao's damage reports |
| 11 | Officer | Sign in | "Buod" for "Lalawigan ng Cagayan", with more farms than the technician sees, and the "Kaalaman" tab |
| 12 | Officer | "Mga Account", choose a person | The role can be changed; only an officer can. A technician can only confirm RSBSA numbers. |

![Technician dashboard: Baggao only](diagrams/screens/technician-buod.jpg)

![Officer: damage reports for the whole province](diagrams/screens/officer-pinsala.jpg)

Without real keys, the plant scanner, Maisy's answers, document and photo
uploads, SMS and push can't be checked (`README.md`, section 3). Reopening the
app offline needs a real phone and is still open (section 11).
