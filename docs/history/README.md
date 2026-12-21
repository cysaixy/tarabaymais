# Earlier working notes

Kept for reference. They describe the system as it was when they were
written, and the current documents replace them:

| File | Written | Replaced by |
| --- | --- | --- |
| `INTEGRATION_MAP.md` | 29 October 2026, when the web app was first wired to the API | `docs/API.md` (endpoints) and `docs/System_Technical_Overview.md` (how the parts fit) |
| `flowchart.md` | 28 September 2026 (Jotham Baquiran), the planned user flow as a Mermaid flowchart. Its labels are dated (for example Gemini 3.6). | `docs/System_Technical_Overview.md` (workflows and diagrams) |
| `QUICK-START-GUIDE.md` | 21 December 2026 (Cyrus), a short setup guide. It asks for Node 20 or 22, gives a different health reply, has no Docker and tells PA-ISD to get the team's real keys. | `README.md`, sections 1 to 3 |
| `TURNOVER-README.md` | 21 December 2026 (Cyrus), a longer setup and deployment guide. Same differences as the quick-start guide; it points to `backend/FRONTEND_INTEGRATION_GUIDE.md`, which never existed. | `README.md` |
| `TECHNICAL-OVERVIEW.md` | 21 December 2026 (Cyrus), a short architecture summary (Node 20+, `text-embedding-004`, fewer tables, no ERD) | `docs/System_Technical_Overview.md` |
| `TURNOVER-CHECKLIST.md` | 21 December 2026 (Cyrus), the team's handover checklist. Its open team items (knowledge-transfer sessions, printed copies, the day of the turnover) are copied to `docs/turnover/TURNOVER_PROGRESS.md`, under Pending. It mentions a `TEST-RESULTS.md` that does not exist. | `docs/turnover/TURNOVER_PROGRESS.md` |
| `SYSTEM-TURNOVER-CERTIFICATION.md` | 21 December 2026 (Cyrus), a draft of the certification with Section A ticked by the team. It names files that do not exist (`ai.service.ts` in the backend, `auth.middleware.ts`, `frontend/src/services/api.ts`, `syncService.ts`). | `System_Turnover_Form` in Phase 10, from the official form |
| `FRONTEND_INTEGRATION_GUIDE.md` | The team's API guide for the web app. Right about what it covers, but it covers 23 of the 63 endpoints, its sample client code was never used (the app has its own in `frontend/src/lib/api.ts`), and a few details are out of date (the `auth/sync` reply, required fields, roles for `sync`). | `docs/API.md` |
| `OFFICER_API_DOCS.md` | Was `backend/OFFICER_API_DOCS.md`, the officer dashboard API. Section 8 gave the wrong path for `/analytics/barangays`, and its cache list named changes that do not clear the cache. | `docs/API.md`, section 9 |
| `DATABASE-SETUP.md` | 21 December 2026 (Cyrus), a database guide. Its table list is mostly right, but it names an older embedding model (`text-embedding-004`; the code uses `gemini-embedding-001`), invented migration names, and SQL with uppercase enum values that match nothing in the database. | `docs/Database.md`, and the technical overview, section 6 |
| `PRISMA_DEPLOYMENT_FIX.md` | Was `backend/PRISMA_DEPLOYMENT_FIX.md` (27 October 2026), how to fix error P3005 on Render. Still right; now part of a wider guide. | `docs/Database.md`, section 4 |
| `PHASE-1-ROLE-TESTS.md` | 3 December 2026, manual checks after officer and technician access was tightened | The access rules in the technical overview, section 4, and the API tests in `backend/src/test/` |
