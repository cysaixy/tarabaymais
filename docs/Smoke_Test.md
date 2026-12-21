# TarabayMais Smoke Test

A hands-on check of every role, about 45 minutes. Run it before and after
every phase that changes app code, and record the results at the bottom.

The automated tests (`npm test` in `backend/` and `frontend/`) cover the same
rules underneath. This checklist covers what they can't: real sign-in, a real
phone going offline, and the screens.

---

## Before you start

**Where to run it**
- Use the deployed app: **https://tarabaymais.vercel.app**. Its backend is
  `https://tarabaymais-backend.onrender.com/api/v1` (both checked on
  2026-12-19). Or use a local copy (`npm run dev` in `backend/` and
  `frontend/`).
- ⏱️ **Wake the backend first.** It sleeps when nobody uses it; on
  2026-12-19 the first request took **2 min 20 s**. Before signing in, open
  https://tarabaymais-backend.onrender.com/api/health and wait until it shows
  `"status":"ok"`. Otherwise the first sign-in looks broken.
- ⚠️ On the team's machines, `backend/.env` points at the **shared hosted
  database**. Everything you create in this test is a real record there.
  Start every name you type with **`[TEST]`**, so the team can find and remove
  these records later.

**Devices**
- An Android phone with the app installed to the home screen (PWA). The
  offline steps need it.
- A laptop browser for the technician and officer.

**Accounts** (use Firebase test numbers only, never a real farmer's phone)

Test numbers sign in with a fixed code instead of a real SMS. Find the
numbers and their codes in the Firebase console → Authentication →
Sign-in method → Phone → **Phone numbers for testing**. ⚠️ Never write the
codes in this file; number plus code is enough to sign in to the live app.

| Role | Phone number | Notes |
| --- | --- | --- |
| Farmer | Either of the team's two farmer test numbers. They are listed in `DEMO_FARMER_PHONES` in the backend `.env` (Phase 2 moved them out of the code) and in the Firebase list above. | The team's farmer test accounts. Has, or will create, a farm in the technician's town. |
| Technician | `TODO` (not in the repo) | A test number whose account an officer has made a technician ("Mga Account") and assigned to the farmer's town |
| Officer | `TODO` (not in the repo) | The team's officer test account. Staff roles are given only in "Mga Account" or with `backend/src/scripts/provisionAdminUser.ts`. |

**Going offline**
- **Phone:** turn on airplane mode.
- **Laptop:** Chrome DevTools (F12) → Network → change "No throttling" to
  "Offline".

---

## A. Farmer (phone)

| # | Step | Expected |
| --- | --- | --- |
| A1 | Open the app and sign in with the farmer's number, then the 6-digit code ("Ipadala ang code" → "Ilagay ang code"). | Lands on the farmer home screen. A wrong code shows "Mali ang code." |
| A2 | Add a farm: "Magdagdag ng sakahan". Name it `[TEST] Bukid`, then tap the GPS button. | The town (Munisipyo) is filled in. The barangay is filled in only if the GPS is precise; otherwise a "Malabo ang nakuhang lokasyon" message asks you to pick it. The farm saves. |
| A3 | Open the farm and start a crop cycle. | The cycle shows with its growth stage. |
| A4 | "Magtala ng Gawain": log a fertilizer activity with a cost. | Saved; shows under Talaan → "Mga gawain". |
| A5 | "Suriin ang Pananim": photograph a corn leaf. | A diagnosis appears in Filipino with advice. A non-corn photo is answered as "not corn" and is not saved. |
| A6 | Save that scan as an observation ("Itala ang Napansin") with severity **Malubha (HIGH)** or **Napakalubha (CRITICAL)**. | Saved. An expert case opens automatically and the technician gets a notification (check in B3). |
| A7 | Save another observation with **LOW** severity. | Saved, and **no** case opens. |
| A8 | "Magtanong kay Maisy": ask a corn question in Filipino, then one in English. | Maisy answers in the language you typed. |
| A9 | "Iulat ang Pinsala": report `[TEST]` flood damage with a photo. | Saved; shows under "Mga ulat ng pinsala". The technician sees it (B5). |

### A-offline: logging, reopening and sync

| # | Step | Expected |
| --- | --- | --- |
| A10 | Turn on **airplane mode**. | The offline banner shows "Walang signal". |
| A11 | Log an activity, an observation **with a photo** and severity HIGH, and a damage report. | Each says it was saved on the phone ("Walang signal ngayon. Itinabi ito sa telepono…"). They appear under Talaan → "Hindi pa naipapadala". |
| A12 | **Reopen the app offline while signed in.** Still in airplane mode, close the app fully (swipe it away), then open it from the home screen. | Goes straight to the farmer home screen, **not** the login page. The 3 records are still under "Hindi pa naipapadala". |
| A13 | Turn airplane mode **off**. | The banner changes to "May signal na!". |
| A14 | Tap "Ipadala ngayon" (or wait for the automatic send). | "Lahat ng nakabinbing record ay naipadala na sa server." The queue shows "Walang pending na tala sa offline queue." |
| A15 | Check Talaan → "Mga napansin", "Mga gawain" and "Mga ulat ng pinsala". | Each offline record appears **exactly once**, with its photo. The HIGH observation opened a case. ⚠️ Bug B1 (duplicate observations after a dropped connection) is fixed in Phase 2, but only once that code is deployed; until then a duplicate can still happen on the live app. Activities and damage reports can still duplicate (B2). Note any duplicates in the results. |
| A16 | In the address bar, open `/technician`, then `/officer/dashboard`. | Bounced back to the farmer home both times. |
| A17 | Sign out from "Aking account". Reopen the app. | Shows the login page. |

---

## B. Technician (laptop)

| # | Step | Expected |
| --- | --- | --- |
| B1 | Sign in on the login page as staff ("Account ng kawani"). | Lands on `/technician` with tabs Buod, Analitika, Pinsala, Konsultasyon, Ulat, Mga Account. **No** "Kaalaman" tab. |
| B2 | Buod and the map. | Only farms and cases from the technician's assigned town. |
| B3 | **Konsultasyon:** find the HIGH case from A6 (and the offline one from A15). Open it and send a reply. | The case is listed as new/submitted. The farmer sees the reply on the phone. |
| B4 | Move the case through its statuses (under review → inspected → action → resolved). | Each change is saved and shows in the case history. The farmer sees the new status. |
| B5 | **Pinsala:** open the `[TEST]` damage report from A9 and add up to 3 inspection photos. | Photos upload; a 4th is refused. |
| B6 | **Analitika:** check the AI scan accuracy card; confirm or correct one scan. | The review saves and the accuracy figure updates. |
| B7 | **Ulat:** download the report as Excel, CSV and PDF. | All three files open and contain only the technician's town. |
| B8 | **Mga Account:** open the list. | The list is viewable, but changing a town or suspending is **not** possible (officer only). |
| B9 | In the address bar, open `/farmer`. | Bounced back to `/technician`. |
| B10 | Go offline (DevTools) and reload. | The offline banner shows; the page doesn't crash. |

---

## C. Officer (laptop)

| # | Step | Expected |
| --- | --- | --- |
| C1 | Sign in as staff. | Lands on `/officer/dashboard`. Has every technician tab **plus "Kaalaman"**. |
| C2 | Buod, Konsultasyon and Pinsala. | Shows cases from **all** towns, including the technician's. |
| C3 | **Mga Account:** change the test technician's town, then change it back. | Saved. Misspelled town names are refused. |
| C4 | **Mga Account:** suspend the test farmer, then try signing in as that farmer on the phone. Unsuspend afterwards. | The farmer sees "Naka-suspend ang account na ito…" and is signed out. After unsuspending, they can sign in again. |
| C5 | **Kaalaman:** upload a small `[TEST]` PDF guide, wait for processing, review its parts, and approve it. | The status goes pending → processing → review → active. After approval, Maisy can cite it in answers. Delete it afterwards. |
| C6 | **Ulat:** download the reports. | They contain all towns. |
| C7 | In the address bar, open `/farmer`. | Bounced back to `/officer/dashboard`. |

Announcements are not tested here. The backend has
`POST /officer/announcements` and `GET /notifications/announcements`, but no
screen in the app uses them yet (see `turnover/REFACTOR_PLAN.md`, L10).

---

## Results

### Run 0: pre-check without signing in (Claude, 2026-12-19)

Checked from a laptop browser and the command line against the deployed app.
Nothing was signed in to and nothing was saved.

| Check | Result | Notes |
| --- | --- | --- |
| App loads at https://tarabaymais.vercel.app | ✅ | HTML and PWA manifest served (200) |
| Backend health `/api/health` | ✅ | `{"status":"ok"}`, but only after a 2 min 20 s cold start; the first try timed out at 90 s |
| The live app calls the expected backend | ✅ | The deployed bundle uses `https://tarabaymais-backend.onrender.com/api/v1` |
| Login page | ✅ | "Hakbang 1 sa 2 · Pumasok sa iyong account", "Ipadala ang code" and "Bagong magsasaka? Magparehistro" are shown |
| Signed out, `/farmer`, `/technician`, `/officer/dashboard` and `/farmer/history/sync-queue` | ✅ | All go to `/login` |
| Offline support files | ✅ | `sw.js` and its Workbox file are served, with 22 precached files |
| The app really opens offline | ⏭️ | The embedded test browser refuses to register service workers, so this could not be checked here. It must be checked on a phone (A12). |
| A1–A17, B1–B10, C1–C7 | ⏭️ | Need a person: signing in with a code on the live app, a real phone, and airplane mode |

### Run 1: offline sync on a local copy, no phone (Claude, 2026-12-19)

The real backend (Phase 2 code) ran on this machine against a throwaway
PostgreSQL. It used the development "pretend" sign-in, read no `.env`, and
touched no hosted service. Requests were sent the way the app sends them.
This covers the server side of A11–A15 and B4, not the screens.

| Check | Result | Notes |
| --- | --- | --- |
| Fresh database built from the migrations | ❌ | Every signed-in request failed: `users.password_hash` does not exist. The migrations are missing 5 changes that the code expects (**B3** in `turnover/REFACTOR_PLAN.md`). They were added to the throwaway database to continue. Fixed by B3 (Run 2). |
| A11–A14 offline observation (HIGH), activity and damage report synced | ✅ | All 3 `SUCCESS`. Cost saved as 350.00, date taken from the phone's time. |
| A15 same batch sent again (dropped connection) | ✅ / ❌ | Observation saved **once**, 1 case (B1 fixed). Activity and damage report saved **twice** (B2); the damage report also made a 2nd damage case and a 2nd technician alert. |
| Photo observation path sent twice | ✅ | Saved once, 1 case; the repeat got the same 201 answer. |
| B4 technician sees the cases | ✅ | 2 expert cases, 2 damage cases (1 is the B2 duplicate). Alerts: 2 for cases, 2 for damage reports. |
| Roles | ✅ | Technician creating a farm: 403. Farmer changing a case: 403. |
| A1–A10, A12, A16–A17, B1–B3, B5–B10, C1–C7 | ⏭️ | Need a person on the real app: signing in with a code, a phone and airplane mode. |

### Run 2: fresh install after the B3 fix (Claude, 2026-12-20)

Same setup as Run 1, but on a brand-new database built only from the
migrations (now 19), with nothing added by hand.

| Check | Result | Notes |
| --- | --- | --- |
| Startup (`db:baseline` + `migrate deploy`) on an empty database | ✅ | 19/19, and `prisma migrate diff` against `schema.prisma` is empty |
| Farmer sign-up (failed in Run 1) | ✅ | Role FARMER; farm and crop cycle created |
| Offline observation (HIGH, empty description) and damage report | ✅ | Both `SUCCESS`; the damage report has an empty photo list by default |
| Technician moves a case SUBMITTED > UNDER_REVIEW > ACTION > RESOLVED | ✅ | All 200; recorded in the case history. Skipping straight to ACTION is refused (409), as designed. |
| Backend errors in the log | ✅ | None |

### Run 3: production's structure, before Phase 3 (Claude, 2026-12-20)

A copy of the live database's structure and migration history (read-only
dump, no data), with the full startup (`prestart`) and the current backend.
Pretend sign-in; placeholder keys for Firebase, Supabase and Gemini.

| Check | Result | Notes |
| --- | --- | --- |
| Startup | ✅ | Baseline step does nothing; the B3 migration applies and changes nothing |
| Farmer sign-up, farm, crop cycle | ✅ | All 201 |
| Offline sync: observation (HIGH), activity, damage report | ✅ | All `SUCCESS` |
| Same observation synced again (B1) | ✅ | Same record returned, nothing new saved |
| Same online observation sent twice (B1) | ✅ | Same record both times |
| Technician sees the farm's expert case and damage report | ✅ | Technician assigned to the farm's municipality |
| Case UNDER_REVIEW > ACTION > RESOLVED; damage report to UNDER_REVIEW | ✅ | All 200 |
| Farmer tries to change a case | ✅ | 403 |
| Saved once each | ✅ | 2 observations, 1 case, 1 activity, 1 report |
| Scan result saved and read back (`raw_result` json) | ✅ | Same content |
| Backend errors in the log | ✅ | None |

The first tries failed because of mistakes in the test script (a wrong
route, a technician with no municipality, a retry key reused from an earlier
try). Those were fixed in the script; the app was not changed.

### Run 4: production's structure, after Phase 3 Medium (Claude, 2026-12-20)

A fresh copy of the live database's structure and migration history
(read-only dump, no data), the full startup (`prestart`) and all of
`turnover/main` at `269c1cc`. Pretend sign-in; placeholder keys for Firebase,
Supabase and Gemini. Then the built app in the browser pane with its server
stopped. The dump and the throwaway database were deleted afterwards.

| Check | Result | Notes |
| --- | --- | --- |
| Live DB, read-only | ✅ | 18/18 migrations applied; B3 and B2 are the only ones pending. The new columns and index names don't exist yet. `crop_activities` 5 rows, `disaster_reports` 12 rows, so the migration takes moments. |
| The app's retry keys fit B2's column | ✅ | The app sends `idem-` plus a UUID, 41 characters; the column holds 128 |
| Startup on the copy | ✅ | Baseline step does nothing; B3 and B2 apply; 20/20 |
| Structure before and after startup | ✅ | The only change is B2's 2 columns and 2 unique indexes; B3 changes nothing. Rows without a key stay valid (the indexes allow many empty keys). |
| Run 3's script | ✅ | 12/12, including the whole offline batch sent twice: same records returned, each saved once |
| A resent batch alerts the technician once (B2) | ✅ | Technician created first: 1 damage-report alert and 1 expert-case alert; 1 case, 1 report |
| Backend errors in the log | ✅ | None |
| The app opens with its server stopped (the app's part of A12) | ✅ | After one online visit: a full reload of `/login` renders; `/farmer` loads and sends a signed-out visitor to `/login`; all 70 JS modules (all 16 farmer screens) and both CSS files load from the phone's cache |
| Tests for reopening signed in, and for the offline queue | ✅ | 20/20 (`authSession`, `offlineSync`) |
| A10–A15 on a phone | ⏭️ | Needs a real sign-in, airplane mode and the app opened from the home screen. Whether Firebase restores the sign-in offline can only be seen there. |

### Your runs

Copy this table for each run. Mark each step ✅ pass, ❌ fail (say what
happened), or ⏭️ skipped (say why).

**Run:** date `____` · tester `____` · app version/commit `____` · where (deployed / local) `____`

| Step | Result | Notes |
| --- | --- | --- |
| A1–A9 | | |
| A10–A17 (offline) | | |
| B1–B10 | | |
| C1–C7 | | |
| `[TEST]` records to clean up | | |
