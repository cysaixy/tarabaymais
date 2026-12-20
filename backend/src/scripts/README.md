# Backend scripts

Run these from `backend/`. They read `backend/.env`. They need the dev
dependencies (`npm install`), because they run through `tsx`.

| Command | What it does | What it touches |
| --- | --- | --- |
| `npm run db:baseline:check` | Shows whether startup would mark old migrations as applied. Changes nothing. | Reads the database |
| `npm run db:init` | Turns on the `vector` extension (migrations also do this). | Database. Local only, unless `ALLOW_REMOTE_DB=true` |
| `npm run admin:provision -- <UID> technician <municipality>` | Makes an existing account a technician for one municipality. | **Real accounts**: Firebase claims and the database |
| `npm run admin:provision -- <UID> officer` | Makes an existing account an officer. | **Real accounts**: Firebase claims and the database |
| `npm run demo:seed` | Loads the fictional demo data and the three demo logins (farmer, technician, officer). Running it again adds nothing. With `FIREBASE_AUTH_EMULATOR_HOST` set, also creates the logins in the Auth emulator. Docker runs it on startup (`DEMO_SEED=true`). | Database. Needs `NODE_ENV=development`, and only this machine or a Docker database: `ALLOW_REMOTE_DB` does not apply |
| `npm run knowledge:seed-sample` | Adds 4 sample corn-advice chunks to the knowledge base. Running it twice adds them twice. | Database and Gemini quota. Local only, unless `ALLOW_REMOTE_DB=true` |
| `npm run knowledge:test-extract -- <file>` | Shows the text the knowledge base would read from a PDF or other file. | Nothing saved |
| `npm run knowledge:test-chunks -- <file> "<title>" "<agency>"` | Shows what would be cleaned out of a file and the chunks it would make. | Nothing saved |
| `npm run knowledge:test-search` | Runs one sample search and prints the 2 closest chunks. | Reads the database; a little Gemini quota |
| `npm run ai:models` | Lists the Gemini models the `GEMINI_API_KEY_RAG` key can use. | Gemini (reads only) |
| `npm run ai:speed-check` | Times Maisy's chat (add `-- --photos <folder>` for the scanner). Saves nothing. | Gemini quota; reads the database |
| `npm run ai:scan-accuracy -- --photos <folder>` | Measures how often the scanner names the right problem, using photos sorted into one folder per answer. | Gemini quota |

A second, older demo seed fills only the officer dashboard with random data:
`NODE_ENV=development npx tsx prisma/seed-demo-dashboard.ts` (local databases
only; see the file's header). Its second run fails on the existing rows unless
`--cleanup` runs first; `npm run demo:seed` can run any number of times.

Never point the database scripts at production by accident: on a developer
machine, `DATABASE_URL` in `.env` may be the team's shared database. The
local-only scripts refuse it unless `ALLOW_REMOTE_DB=true` is set.
