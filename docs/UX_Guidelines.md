# TarabayMais UX guidelines

The rules every screen follows, written by the team in `AGENTS.md`. That file
was for AI coding tools and is no longer in the repository (see the end of
this page). The rules themselves stay here.

## Who uses the app

- **Farmers (most users):** smallholder corn farmers in Cagayan Valley
  (Region II). Many are older, new to smartphones, and in places with weak or
  no signal.
- **Staff:** municipal agricultural technicians and provincial officers (DA
  and LGU).

## Farmer screens

1. **Simple.** Few things per screen and few text fields. Show more only when
   it is needed, instead of long forms. Make it obvious what can be tapped,
   and ask for confirmation before anything that cannot be undone.
2. **Photo first.** Big, direct buttons to take or choose a leaf or field
   photo. Show the photo right away and show progress while the AI scans it.
3. **Big, clear buttons.** At least 48 to 56 px tall, bold readable text,
   strong contrast that works in bright sunlight, and space between buttons
   so they aren't tapped by mistake.
4. **Filipino.** Screens, menus, status messages and Maisy's guidance use
   natural, everyday Filipino (Tagalog). Avoid technical words; use the terms
   farmers know, such as "Kuhanan ng Litrato", "Suriin ang Pananim" and
   "Ulat ng Pinsala".
5. **Works offline.** Assume there is no signal.
   - Observations, activity logs and damage reports are saved on the phone
     when offline (IndexedDB, `frontend/src/lib/offlineQueue.ts`).
   - They are sent to `POST /api/v1/sync` when the connection returns,
     automatically or with one tap ([`API.md`](API.md), section 6).
   - The screen always shows clearly whether something is only on the phone
     or already sent (`frontend/src/components/OfflineBanner.tsx`).

## Every screen

1. **Phone first.** Design for a small screen, with the main actions within
   thumb reach at the bottom and text readable outdoors. Tablets and
   computers get the same screens, scaled up cleanly.
2. **Same tools.** React with Tailwind CSS (Vite, Tailwind 4). Don't add
   another styling system.
3. **Toasts for feedback.** Use `sonner` toasts for sign-in results (success,
   wrong code), network errors, and offline and sync changes, so the user
   always sees what happened.
4. **Follow the documented behavior.** Endpoints, fields and fixed values come
   from [`API.md`](API.md). What each role can do is in the technical
   overview, [section 3](System_Technical_Overview.md#3-features), and the
   flows (onboarding, crop timeline, plant scanner, Maisy, cases and damage
   reports, offline sync, reports) are in
   [section 7](System_Technical_Overview.md#7-workflows). Fill any gap so it
   fits the existing API and data.

## About `AGENTS.md`

`AGENTS.md` held these rules as instructions for AI coding tools, together
with an instruction to plan before building. It was removed from the
repository at the turnover (21 December 2026) and is ignored by Git, so it
stays out of the turnover package. A developer who uses such a tool can get it
back on their own computer:

```sh
git restore --source=e8f1a21 -- AGENTS.md
```

It then names files that have since moved: `FRONTEND_INTEGRATION_GUIDE.md` is
now [`API.md`](API.md), and the flowchart is in `docs/history/flowchart.md`.
