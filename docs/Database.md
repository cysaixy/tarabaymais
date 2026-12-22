# TarabayMais database

How to set up, change, back up and repair the database. It replaces the
team's earlier database guides. The tables, the ERD and what each table
holds are in the technical overview,
[section 6](System_Technical_Overview.md#6-database).

- [1. What it is](#1-what-it-is)
- [2. Getting a database](#2-getting-a-database)
- [3. Migrations](#3-migrations)
- [4. Error P3005 and baselining](#4-error-p3005-and-baselining)
- [5. Backup and restore](#5-backup-and-restore)
- [6. The knowledge base vectors](#6-the-knowledge-base-vectors)
- [7. Safety rules](#7-safety-rules)
- [8. Troubleshooting](#8-troubleshooting)

## 1. What it is

| Part | Detail |
| --- | --- |
| Database | PostgreSQL with the pgvector extension. The Docker demo uses `pgvector/pgvector:0.8.7-pg17`. The migrations were also tested on PostgreSQL 18. |
| Structure | `backend/prisma/schema.prisma`: 16 tables and 9 enums |
| History | `backend/prisma/migrations/`: 20 migrations, applied in order |
| Access | Prisma 7.9 with the `pg` driver (`@prisma/adapter-pg`). Only the API reads and writes the database. |
| Settings | `DATABASE_URL`, and `DIRECT_URL` for migrations when `DATABASE_URL` goes through a connection pooler (`backend/prisma.config.ts` uses `DIRECT_URL` when it is set) |

In the database, enum values are stored in lowercase (`'harvested'`,
`'pending'`), and table and column names are in snake_case
(`crop_cycles.planting_date`). Prisma maps them to `HARVESTED` and
`plantingDate` in the code. Remember this when you write SQL by hand.

## 2. Getting a database

**Docker demo.** Nothing to do: `docker compose up --build` starts PostgreSQL,
applies the migrations and loads the demo data (root `README.md`, section 1).
The data stays in the `db-data` volume until `docker compose down -v`.

**PostgreSQL on your computer.** Install PostgreSQL and pgvector, create an
empty database, put its address in `backend/.env` (see
`backend/.env.example`), then in `backend/`:

```sh
npm run db:migrate:deploy
```

The migration `20260913154500_enable_pgvector_extension` runs
`CREATE EXTENSION IF NOT EXISTS vector`. If your PostgreSQL user may not do
that, have a superuser run `CREATE EXTENSION vector;` once in the database.

**Supabase (how the team hosted it).**

1. Create a project. pgvector is available on Supabase; the migrations turn
   it on.
2. From the project's **Connect** panel, copy two connection strings: the
   transaction pooler (port 6543) into `DATABASE_URL`, and the direct
   connection (port 5432) into `DIRECT_URL`. Migrations use the direct one.
3. Deploy the API. `npm start` applies the migrations before it starts.

Row-level security is turned on for every table, so Supabase's public Data
API cannot read them. The API connects as the database owner, which
row-level security does not limit. No policies are needed.

## 3. Migrations

| Command (in `backend/`) | What it does |
| --- | --- |
| `npm run db:migrate:deploy` | Applies the migrations that are not applied yet. Safe on every database, production included. |
| `npx prisma migrate status` | Lists applied and pending migrations. Changes nothing. |
| `npm start` | Runs `db:baseline` (section 4), then `db:migrate:deploy`, then starts the API |
| `npx prisma migrate dev --name <change>` | Makes a new migration from a change to `schema.prisma`. **Local databases only.** |

**Changing the structure:**

1. Edit `backend/prisma/schema.prisma`.
2. On a local database, run `npx prisma migrate dev --name <change>`. It
   writes a new folder in `prisma/migrations/` and applies it.
3. Commit the new folder with the schema change. Every deploy then applies it
   with `migrate deploy`.
4. Update the ERD, `docs/diagrams/erd.svg`. The team redraws it with a script,
   `build-erd.cjs`, kept in its Git repository and not in the turnover package.

**Rules:**

- Never edit or delete a migration that has been applied anywhere. Fix a
  mistake with a new migration.
- Prisma has no rollback. To undo a change, write a migration that reverses
  it. Restore a backup (section 5) if data was lost.
- The production database differs slightly from `schema.prisma` because it
  was built before Prisma tracked it ("Production database drift (M7)" in the
  technical overview, [section 10](System_Technical_Overview.md#10-known-limitations)).
  So never run `prisma migrate dev` or `prisma db push` against production or
  any other live database: they would try to "fix" those differences
  destructively. Use only `prisma migrate deploy` there. Write migrations
  for it by hand with `IF NOT EXISTS` guards, and test them first on a
  structure-only copy of production.

## 4. Error P3005 and baselining

```
Error: P3005
The database schema is not empty.
```

`prisma migrate deploy` says this when a database already has tables but no
migration history (`_prisma_migrations`). That is how the production database
started: it was built before Prisma tracked migrations.

`backend/scripts/baseline-migrations.cjs` handles it, and `npm start` runs it
before every start:

| The database | The script |
| --- | --- |
| Is empty (no `users` table) | Does nothing. `migrate deploy` then creates everything. |
| Has the tables but not the history | Marks the first 11 migrations (the ones that existed before history was tracked) as applied without running them |
| Already has the history | Does nothing |

To run it by hand, for example in the Render shell
(`cd /opt/render/project/src/backend`):

```sh
npm run db:baseline:check     # only reports what it would do; changes nothing
npm run db:baseline
npm run db:migrate:deploy
```

If the script cannot be used, mark each of the 11 migrations listed in
`BASELINE` at the top of the script as applied, in order, then deploy:

```sh
npx prisma migrate resolve --applied 20260909152333_init
# … the other 10 names from BASELINE …
npx prisma migrate deploy
```

Do not use `prisma db push` to get out of this error.

## 5. Backup and restore

**Supabase** keeps its own backups. How many, and for how long, depends on
the plan: check the project's **Database → Backups** page.

**A copy you keep yourself** (`pg_dump`, any PostgreSQL database):

```sh
pg_dump --format=custom --no-owner --file=tarabaymais.dump "<connection string>"
pg_restore --clean --if-exists --no-owner --dbname="<connection string>" tarabaymais.dump
```

- Use the direct connection (port 5432 on Supabase), not the pooler.
- Remove `?schema=public` and `?pgbouncer=true` from the connection string
  first: `pg_dump` refuses them ("invalid URI query parameter").
- Use `pg_dump` of the same PostgreSQL version as the server, or newer.
- The copy includes the migration history, the vector extension and the
  knowledge base embeddings. A restored database is ready for
  `migrate deploy`.

**The Docker demo database.** Run these in the project folder. They work in
PowerShell, and on Linux and macOS. In Git Bash, run
`export MSYS_NO_PATHCONV=1` first, or Git Bash rewrites `/tmp/…`.

```sh
docker compose exec db pg_dump -U tarabaymais -d tarabaymais --format=custom --file=/tmp/tarabaymais.dump
docker compose cp db:/tmp/tarabaymais.dump tarabaymais.dump
```

To restore it into the demo database:

```sh
docker compose cp tarabaymais.dump db:/tmp/tarabaymais.dump
docker compose exec db pg_restore -U tarabaymais -d tarabaymais --clean --if-exists --no-owner /tmp/tarabaymais.dump
```

These steps were tested on 21 December 2026. A dump of the demo database,
restored into a new database, brought back the same farms, users, 20
migrations and pgvector 0.8.7.

## 6. The knowledge base vectors

Maisy's guides are stored as passages in `knowledge_chunks`, each with an
`embedding vector(768)`.

- **Model.** Passages and questions are embedded with `gemini-embedding-001`
  at 768 dimensions (`backend/src/services/embedding.service.ts`). Both must
  use the same model and size, or pgvector refuses to compare them
  ("different vector dimensions"). Changing the model means embedding every
  passage again. The app has no command for that yet: reprocessing only takes
  failed or rejected documents, so active ones must be deleted and uploaded
  again.
- **Index.** `idx_knowledge_chunks_embedding_hnsw` is an HNSW index with
  cosine distance (pgvector's default settings). Search orders passages by
  `embedding <=> query`.
- **Processing.** An uploaded document waits as `pending` in
  `knowledge_documents`; that row is the job, so nothing is lost on a
  restart. The API's worker starts on it right away, checks every minute for
  documents left over from a restart, and gives up after 3 attempts
  (`backend/src/lib/knowledge/`).
- **Loading the starter guides** from the command line is in the root
  `README.md`, section 9.

## 7. Safety rules

- Keep `DATABASE_URL` and `DIRECT_URL` in the API's settings only: never in
  the web app, never in Git. `.env` files are ignored by Git.
- The scripts that write data refuse a database that is not on this computer
  or in Docker. `npm run demo:seed` always refuses. `src/scripts/initDb.ts`,
  `npm run knowledge:seed-sample` and `prisma/seed-demo-dashboard.ts` go ahead
  only with `ALLOW_REMOTE_DB=true`. Leave it unset.
- Back up before any manual change to a real database, and try the change on
  a copy first.

## 8. Troubleshooting

| Message | What to do |
| --- | --- |
| `P3005 The database schema is not empty` | Section 4 |
| `Connection url is empty` | Use a current copy of the code: an empty `DIRECT_URL=` line now counts as unset. |
| `Database schema is outdated; apply pending database migrations` (from the API) | Run `npm run db:migrate:deploy`. The code expects a table or column that the database does not have yet. |
| `extension "vector" is not available` | Install pgvector for your PostgreSQL version, or use the Docker database or Supabase. |
| `permission denied to create extension "vector"` | A superuser runs `CREATE EXTENSION vector;` once (section 2). |
| `pg_dump: error: invalid URI query parameter` | Remove `?schema=…` or `?pgbouncer=…` from the connection string (section 5). |
| `different vector dimensions` | Passages and questions use different embedding models (section 6). |
| `Cannot resolve environment variable: DATABASE_URL` from `prisma generate` | Set `DATABASE_URL` in `backend/.env`. Generating never connects, so any well-formed address works. |
