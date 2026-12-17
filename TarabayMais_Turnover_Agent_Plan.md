# TarabayMais: Turnover Plan for Claude Code

## Your task
Prepare TarabayMais for turnover to PA-ISD (Provincial Government of Cagayan, Digital Innovation Challenge 2026). PA-ISD must be able to install, run, maintain and develop it without us. Production readiness and new features are not required.

Expected stack: React PWA, Express + TypeScript, Prisma, PostgreSQL + pgvector, Firebase Auth (phone OTP), Supabase Storage, Gemini API, Redis. Verify this against the code.

## Safety rules (always follow)
1. Before any change, make sure the current work is committed, tag it `v1.0-championship`, and create branch `turnover/main`. If there are uncommitted files, ask me first. For separate frontend and backend repos, do this in both.
2. Do one phase at a time, in small commits. **Stop after each phase and wait for my approval.** Never push, merge, force or rewrite history without it.
3. Test before and after every major change (refactor, dependency, database, auth, folder move, Docker). If something that passed now fails, fix or revert it before continuing.
4. Use only local or disposable databases. Never run reset, seed or migrate against a hosted or real database.
5. Never print or commit secrets. Never edit applied migrations.
6. Keep behavior, API contracts and UI the same. Report bugs and ask before fixing them.
7. Show proof that code is unused before deleting it. Ask before adding dependencies.
8. Never invent information. Mark unknowns as `TODO` and ask me.
9. Keep `TURNOVER_PROGRESS.md` updated (done, pending, test results, open questions). Read it first in every new session.

## Phase 0: Scan (no code changes except the plan files)
- Map the frontend, backend, database, roles and external services.
- Run type check, lint, build and tests. Record the baseline.
- Check for committed secrets (including history), dead code, duplication, oversized files, missing validation and auth checks, hardcoded URLs and keys.
- Write `REFACTOR_PLAN.md` with High, Medium and Low items, including effort and risk.
- List your questions.

## Phase 1: Safety net
- Write `SMOKE_TEST.md` for every role, including offline logging, sync, and reopening the app offline while logged in.
- Add automated tests for auth and roles, observation and activity sync, and scan to observation to escalation.
- Ask me to run the manual checks and record the results.

## Phase 2: Refactor, High priority
One item per commit. Tell me which secrets need rotating.

## Phase 3: Refactor, Medium then Low
One module at a time. Stop after Medium and again after Low. Not a rewrite.

## Phase 4: Docker and demo data
Goal: `cp .env.example .env`, then `docker compose up --build`, gives a working system.

- Services: frontend, backend, PostgreSQL with pgvector, Redis, and a Firebase Auth emulator.
- On startup, wait for the database, run `prisma migrate deploy`, then run a seed that is safe to run more than once.
- Demo accounts: one Farmer, one Technician and one Officer. First confirm the real role names in the code.
- Login uses phone OTP, so configure the emulator with the demo numbers and document how to get the code. Enable the emulator only through an environment variable. It must be impossible to enable by accident in production.
- Seed fictional farms, crop cycles, activities, observations, cases, announcements and damage reports so every screen has data.
- Never ship demo accounts or passwords into a production database.
- Gemini, Supabase Storage and any other outside service need real keys. The app must still start without them and show a clear message for the features that are unavailable.
- Test from an empty state with `docker compose down -v` then `up --build` (demo volumes only).

## Phase 5: Documentation
- `README.md`: stack and versions, prerequisites, configuration, exact install and run commands, demo logins, troubleshooting.
- `.env.example` with placeholders.
- `System_Technical_Overview` with: system overview, technology stack and versions, features, user roles, architecture diagram, database ERD, workflows, third-party services and licenses, known limitations.
- Database export or migrations, sample data, and how to load the AI knowledge base.
- `System_Turnover_Form`: prepare a fill-in checklist from the official certification. Do not tick the PA-ISD section, sign, or decide the status.

## Phase 6: Assemble the package
Do not move folders in the working project. Write a script that **copies** the tracked files into a new output folder outside the source:

```
TeamName_TarabayMais/
  README.md
  01_Source_Code/
  02_Database/
  03_Documentation/
    System_Technical_Overview.pdf
    System_Turnover_Form.pdf
```

- Include Docker files and `.env.example` in `01_Source_Code/`.
- Exclude `.env`, keys, service account files, `.git`, `node_modules`, build output, logs and uploads.
- Make sure all paths in the Docker files and README work from this new layout.
- Ask me for the team name.

## Phase 7: Final test
Copy the package to a fresh location and follow only the README with empty Docker volumes. Scan it for secrets. Report pass, fail or not testable, with evidence:
1. Source code is complete and editable
2. Dependencies and versions are identified
3. Database can be recreated
4. Installs and runs in an independent environment
5. Demonstrated features work
6. Access and credentials can be transferred or recreated
7. Known limitations and third-party restrictions are documented
8. PA-ISD has enough information to continue development

## After each phase, report
What changed, test results before and after, what I must check by hand, open questions, and the next phase.

**Start with Phase 0 only.**
