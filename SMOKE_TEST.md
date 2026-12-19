# TarabayMais Smoke Test

A hands-on check of every role, about 45 minutes. Run it before and after
every phase that changes app code, and record the results at the bottom.

The automated tests (`npm test` in `backend/` and `frontend/`) cover the same
rules underneath. This checklist covers what they can't: real sign-in, a real
phone going offline, and the screens.

---

## Before you start

**Where to run it**
- Use the deployed app: `TODO: app URL`. Or use a local copy (`npm run dev`
  in `backend/` and `frontend/`).
- ⚠️ On the team's machines, `backend/.env` points at the **shared hosted
  database**. Everything you create in this test is a real record there.
  Start every name you type with **`[TEST]`**, so the team can find and remove
  these records later.

**Devices**
- An Android phone with the app installed to the home screen (PWA). The
  offline steps need it.
- A laptop browser for the technician and officer.

**Accounts** (use Firebase test numbers only, never a real farmer's phone)

| Role | Phone number | Notes |
| --- | --- | --- |
| Farmer | `TODO` | Has, or will create, a farm in the technician's town |
| Technician | `TODO` | Assigned to the same town as the farmer's farm |
| Officer | `TODO` | |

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
| A15 | Check Talaan → "Mga napansin", "Mga gawain" and "Mga ulat ng pinsala". | Each offline record appears **exactly once**, with its photo. The HIGH observation opened a case. ⚠️ Known bug B1: if the connection dropped mid-send, a record may appear twice. Note any duplicates in the results. |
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
screen in the app uses them yet (see `REFACTOR_PLAN.md`, L10).

---

## Results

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
