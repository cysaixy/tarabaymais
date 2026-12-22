# TarabayMais API

The backend's HTTP API, for developers who maintain the app or build on it.
It replaces the team's earlier API guides. Every path, role, field and limit
below was checked against the code in `backend/src/` on 21 December 2026.
When the two disagree, the code is right.

- [1. Basics](#1-basics)
- [2. All endpoints](#2-all-endpoints)
- [3. Farmer features](#3-farmer-features)
- [4. Cases and disaster reports](#4-cases-and-disaster-reports)
- [5. Maisy chat and the plant scanner](#5-maisy-chat-and-the-plant-scanner)
- [6. Offline sync](#6-offline-sync)
- [7. Notifications](#7-notifications)
- [8. Reports and exports](#8-reports-and-exports)
- [9. Officer portal](#9-officer-portal)
- [10. Knowledge base](#10-knowledge-base)

## 1. Basics

### Addresses

| What | Address |
| --- | --- |
| API, on your computer | `http://localhost:3000/api/v1` (the port is `PORT`, default 3000) |
| Health check (no sign-in) | `GET /api/health` answers `{ "success": true, "data": { "status": "ok" } }` |
| The app's own client | `frontend/src/lib/api.ts` (axios). It reads `VITE_API_BASE_URL` and adds the sign-in token to every request. |

Paths in this document leave out `/api/v1`: `/farm` means
`http://localhost:3000/api/v1/farm`.

### Signing in

Users sign in with their phone number through Firebase. Every endpoint
except `/api/health` needs the Firebase ID token:

```
Authorization: Bearer <Firebase ID token>
```

The server checks the token with Firebase, then loads the user from the
database (`backend/src/middlewares/authMiddleware.ts`). A new user has a
valid token but no database record yet: the app then calls `POST /auth/sync`
to create it.

### Roles

There are three roles (`Role` in `backend/prisma/schema.prisma`):

| Role | Who | Sees |
| --- | --- | --- |
| `FARMER` | Farmers | Only their own farms, cases and chats |
| `TECHNICIAN` | Municipal agricultural technicians | Farms and cases in their own municipality |
| `OFFICER` | Provincial officers | The whole province |

The area rule lives in `backend/src/lib/jurisdiction.ts`. A new phone number
always becomes a farmer. Only an officer (`PATCH /officer/accounts/:userId`)
or the `provisionAdminUser` script can make someone a technician or officer.

### Replies

Every JSON reply has the same shape (`backend/src/utils/apiResponse.ts`):

```json
{ "success": true, "data": { "farm": { "id": "…" } } }
{ "success": true, "message": "Farm deleted successfully", "data": { "deletedCropCycles": 1 } }
{ "success": false, "error": "Farm not found", "details": "optional" }
```

`data` always wraps the result in a named key (`farm`, `farms`, `cropCycle`,
…), as the examples below show. Many `error` messages are in Filipino,
because the app shows them to farmers as they are. When the app needs to
react to a specific error, `details.code` says which:

| `details.code` | Status | Meaning |
| --- | --- | --- |
| `ACCOUNT_SUSPENDED` | 403 | An officer suspended this account |
| `AI_NOT_CONFIGURED` | 503 | The server has no `GEMINI_API_KEY` (for example the Docker demo) |
| `STORAGE_NOT_CONFIGURED` | 503 | The server has no `SUPABASE_URL`, so it cannot store photos or documents |
| `AI_BUSY` | 503 | Every Gemini model is busy; try again in a few minutes |
| `AI_ERROR` | 502 | Gemini refused or failed the request |
| `AI_DAILY_LIMIT` | 429 | The farmer reached today's limit: 30 scans and 60 chat questions by default (`AI_DAILY_SCAN_LIMIT`, `AI_DAILY_CHAT_LIMIT`) |
| `INVALID_TRANSITION` | 409 | A case cannot move to that status from its current one (for example, rejecting without a reason) |
| `FILE_TOO_LARGE`, `UNSUPPORTED_FILE_TYPE`, `FILE_CONTENT_MISMATCH`, `DUPLICATE_DOCUMENT`, `WRONG_STATUS`, `STORAGE_ERROR` | various | Knowledge-base uploads (section 10) |

Other status codes:

| Status | When |
| --- | --- |
| 400 | A missing or wrong field. `details` lists the fields. |
| 401 | No token, an expired token, or no profile yet (call `/auth/sync`) |
| 403 | The role may not use this endpoint, the record is outside the caller's area, or the account is suspended |
| 404 | Not found, or not the caller's |
| 409 | A duplicate value, a link to a record that does not exist, or a case status change that is not allowed |
| 429 | Too many requests (see limits), or the daily AI limit |
| 500 | A server fault. Outside production, `details` holds the stack trace. |

### Limits

| What | Limit |
| --- | --- |
| `/auth` and `/ai` | 60 requests per 15 minutes per IP address |
| Everything else | 300 requests per 15 minutes per IP address |
| JSON body | 1 MB |
| Photos (`image`, `photos`) | Images only, 5 MB each. The app shrinks photos before sending (`frontend/src/lib/compressImage.ts`). A larger photo, or a file that is not an image, is refused with status 500 ("File too large", "Only image files are allowed") instead of 413 or 400 (see the turnover log). |
| Knowledge documents | PDF, DOCX or TXT, 20 MB |

### Fixed values

Use these exact values (`backend/prisma/schema.prisma`):

| Name | Values |
| --- | --- |
| Crop cycle status | `ACTIVE`, `HARVESTED`, `FAILED`, `CANCELLED` |
| Activity type | `PREPARATION`, `PLANTING`, `FERTILIZER`, `PEST_CONTROL`, `IRRIGATION`, `HARVEST`, `OTHER` |
| Severity | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |
| Case status | `SUBMITTED`, `UNDER_REVIEW`, `INSPECTED`, `ACTION`, `RESOLVED`, `REJECTED` |
| Case type | `EXPERT_REQUEST`, `DISASTER_REPORT` |
| Knowledge document status | `PENDING`, `PROCESSING`, `REVIEW`, `ACTIVE`, `FAILED` |

`disasterType` is free text; the app sends values such as `TYPHOON`.

## 2. All endpoints

All 63 endpoints, taken from `backend/src/routes/` and the mounts in
`backend/src/server.ts`. "Signed in" means any of the three roles.

**Account**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/auth/sync` | Signed in | Create the caller's profile on first sign-in, or return it |
| GET | `/auth/me` | Signed in | The caller's profile, with the farmer profile |
| POST | `/register/fcm-token` | Signed in | Save this phone's push-notification token |

**Farms and crop cycles**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/farm` | Farmer | Add a farm |
| GET | `/farm` | Farmer, Technician | The caller's own farms, with their crop cycles |
| PATCH | `/farm/:farmId` | Farmer | Edit a farm |
| DELETE | `/farm/:farmId` | Farmer | Delete a farm and its crop cycles |
| GET | `/crop-cycles/:id` | Signed in | One crop cycle, with costs and income |
| POST | `/crop-cycles/farm/:farmId` | Farmer | Start a crop cycle on a farm |
| GET | `/crop-cycles/farm/:farmId` | Signed in | A farm's crop cycles |
| PATCH | `/crop-cycles/:id/status` | Farmer | Change status; harvest results when HARVESTED |
| DELETE | `/crop-cycles/:id` | Farmer | Delete a crop cycle |

**Activities and observations**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/activities` | Signed in | Activities on my farms (staff: farms in their area) |
| GET | `/activities/:cropCycleId` | Signed in | One crop cycle's activities |
| POST | `/activities/:cropCycleId` | Farmer | Log an activity (cost optional) |
| GET | `/observations` | Signed in | Observations on my farms (staff: farms in their area) |
| GET | `/observations/:cropCycleId` | Signed in | One crop cycle's observations |
| POST | `/observations/:cropCycleId` | Farmer | Report a problem, with an optional photo; HIGH or CRITICAL opens an expert case |

**Plant scanner**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/ai/scan` | Signed in | Diagnose a leaf or plant photo |
| GET | `/ai/scans/review-queue` | Technician, Officer | Scans waiting for a technician's check |
| GET | `/ai/scans/accuracy` | Technician, Officer | How often technicians agreed with the scanner |
| PATCH | `/ai/scans/:scanId/review` | Technician, Officer | Confirm or correct a scan |

**Maisy chat**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/ai/chat` | Signed in | Ask Maisy (answers cite the knowledge base) |
| GET | `/ai/chat/history` | Signed in | Saved chat messages |
| GET | `/ai/chat/accuracy` | Signed in | How often technicians found Maisy's answers correct |
| GET | `/ai/chat/review-queue` | Technician, Officer | Maisy's answers to farmers in the caller's area |
| PATCH | `/ai/chat/:messageId/review` | Technician, Officer | Mark an answer correct, or correct it |
| DELETE | `/ai/chat/history` | Farmer | Clear my chat |

**Cases and disaster reports**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/case/pipeline` | Signed in | Expert cases and disaster reports the caller may see |
| PATCH | `/case/pipeline/:caseId` | Technician, Officer | Move a case to another status, or assign it |
| POST | `/case/disaster-report/:farmId` | Farmer | Report disaster damage on a farm |
| POST | `/case/disaster-report/:caseId/photos` | Signed in | Add up to 3 photos to a disaster report |
| PATCH | `/case/expert-requests/:caseId/resolve` | Technician, Officer | Resolve an expert case with a recommendation |
| GET | `/case/:caseType/:caseId/thread` | Signed in | A case's messages and history |
| POST | `/case/:caseType/:caseId/messages` | Signed in | Reply on a case |

**Notifications**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/notifications` | Signed in | My notifications (newest first) |
| GET | `/notifications/announcements` | Signed in | Latest 30 announcements for the caller's area |
| PATCH | `/notifications/read-all` | Signed in | Mark all my notifications read |
| PATCH | `/notifications/:id/read` | Signed in | Mark one notification read |

**Offline sync**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/sync` | Farmer | Send actions saved while offline, in one batch |

**Reports**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/analytics/summary` | Technician, Officer | Summary counts for reports |
| GET | `/analytics/barangays` | Technician, Officer | Farms, cases and risk per barangay |
| GET | `/analytics/export` | Technician, Officer | Download disaster claims or a barangay summary (Excel, CSV or PDF) |
| GET | `/officer/analytics/overview` | Technician, Officer | Dashboard numbers with change and trend |
| GET | `/officer/analytics/crop-stages` | Technician, Officer | Farms and hectares per growth stage |
| GET | `/officer/analytics/scan-trends` | Technician, Officer | Healthy and flagged scans per week |
| GET | `/officer/analytics/top-issues` | Technician, Officer | Most common pests and diseases |
| GET | `/officer/analytics/disasters` | Technician, Officer | Disaster reports by barangay, month or type |

**Officer portal**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/officer/farms/geo` | Technician, Officer | Farms and disasters for the map (GeoJSON) |
| GET | `/officer/queue` | Technician, Officer | What needs action, most urgent first |
| GET | `/officer/accounts` | Technician, Officer | Registered accounts and their activity |
| PATCH | `/officer/accounts/:userId` | Officer | Change a role, municipality or suspension |
| PATCH | `/officer/accounts/:userId/rsbsa` | Technician, Officer | Mark a farmer's RSBSA number as checked |
| POST | `/officer/announcements` | Technician, Officer | Send an advisory to farmers (no screen yet) |

**Knowledge base**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| POST | `/admin/knowledge/documents` | Officer | Upload a guide for Maisy (PDF, DOCX or TXT) |
| GET | `/admin/knowledge/documents` | Officer | List knowledge documents |
| GET | `/admin/knowledge/documents/:id` | Officer | One knowledge document |
| DELETE | `/admin/knowledge/documents/:id` | Officer | Remove a document, its file and its passages |
| GET | `/admin/knowledge/documents/:id/chunks` | Officer | A document's passages, page by page |
| POST | `/admin/knowledge/documents/:id/approve` | Officer | Approve: Maisy may use it |
| POST | `/admin/knowledge/documents/:id/reject` | Officer | Reject, with a reason |
| POST | `/admin/knowledge/documents/:id/reprocess` | Officer | Process a failed or rejected document again |

**Health**

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/api/health` | Anyone | Is the server up (no sign-in) |

## 3. Farmer features

### Profile

`POST /auth/sync` creates the caller's profile on first sign-in. When the
profile already exists, it returns it.

```json
{ "firstName": "Pedro", "lastName": "Santos", "phone": "+639000000101",
  "rsbsaNumber": "optional", "preferredLanguage": "optional" }
```

The reply is `data.user`: the user, with `farmerProfile` for farmers.
Status is 201 when the profile was created and 200 when it already existed.
`GET /auth/me` returns the same `data.user`.

`POST /register/fcm-token` with `{ "fcmToken": "…" }` saves the phone's
push-notification token (see section 7).

### Farms

`POST /farm` (farmer):

```json
{ "name": "Sakahan sa Dabbac Grande", "municipality": "Baggao", "barangay": "Dabbac Grande",
  "areaHectares": 2.5, "latitude": 18.1447, "longitude": 121.8756 }
```

`latitude` and `longitude` are optional. The reply (201) is `data.farm`.
Decimal numbers come back as strings, for example `"areaHectares": "2.50"`.

- `GET /farm` returns `data.farms`: the caller's own farms, each with its
  `cropCycles`.
- `PATCH /farm/:farmId` takes any of the same fields and returns `data.farm`.
- `DELETE /farm/:farmId` also deletes the farm's crop cycles and returns
  `data.deletedCropCycles` (a count).

### Crop cycles

`POST /crop-cycles/farm/:farmId` (farmer):

```json
{ "variety": "IPB Var 6", "plantingDate": "2026-06-01",
  "expectedHarvestDate": "2026-09-15", "areaHectares": 1.25 }
```

`cropType` defaults to `"corn"`. The active crop cycles on a farm cannot
cover more hectares than the farm has: the server answers 400 and says how
many hectares are left. The reply (201) is `data.cropCycle`.

- `GET /crop-cycles/farm/:farmId` returns `data.cropCycles`.
- `GET /crop-cycles/:id` returns `data.cropCycle` and `data.financials`
  (harvest income minus the costs logged on activities).
- `PATCH /crop-cycles/:id/status` takes `{ "status": "HARVESTED" }`. With
  `HARVESTED` it also takes `harvestedAt`, `yieldKg` and `pricePerKg`.
- `DELETE /crop-cycles/:id` returns `data.deletedCropCycle`.

### Activities

`POST /activities/:cropCycleId` (farmer):

```json
{ "activityType": "FERTILIZER", "description": "optional",
  "costAmount": 1200, "performedAt": "2026-07-01" }
```

Only `activityType` is required. The reply (201) is `data.activity`.
`GET /activities` and `GET /activities/:cropCycleId` return
`data.activities`.

### Observations (problem reports)

`POST /observations/:cropCycleId` (farmer) is sent as `multipart/form-data`
so it can carry a photo:

| Field | Required | Notes |
| --- | --- | --- |
| `title` | yes | |
| `severity` | yes | `LOW`, `MEDIUM`, `HIGH` or `CRITICAL` |
| `description` | no | |
| `image` | no | One photo, 5 MB at most. Needs Supabase storage. |
| `aiDiagnosis` | no | The JSON text of a scan result (section 5) |
| `scanId` | no | The scan this report comes from |
| `idempotencyKey` | no | Sent by the offline queue, so a retried upload is saved once |

The reply (201) is `data.observation` and `data.autoEscalatedCase`.
`HIGH` and `CRITICAL` observations open an expert case right away
(`autoEscalatedCase`), and the technicians of that municipality (or the
officers, when it has none) get an `EXPERT_DISPATCH` notification. For `LOW` and `MEDIUM`, `autoEscalatedCase`
is `null`.

`GET /observations` and `GET /observations/:cropCycleId` return
`data.observations`.

## 4. Cases and disaster reports

A case is either an expert request (from a serious observation) or a
disaster report. Both follow the same steps:

```
SUBMITTED → UNDER_REVIEW → INSPECTED → ACTION → RESOLVED
```

The allowed moves are in `backend/src/lib/caseWorkflow.ts`: a case can skip
ahead (for example from `UNDER_REVIEW` straight to `RESOLVED`), any open case
can be `REJECTED`, and a rejected case can be reopened to `UNDER_REVIEW`.
Rejecting and reopening need a `reason`. Any other move answers 409
`INVALID_TRANSITION`.

| Endpoint | Body | Reply |
| --- | --- | --- |
| `GET /case/pipeline` | | `data.pipeline.expertCases` and `data.pipeline.disasterCases`: farmers see their own, staff see their area |
| `PATCH /case/pipeline/:caseId` (staff) | `caseType`, `status`, and optional `recommendation`, `assignedTechnicianId`, `reason` | `data.updatedCase`. The farmer gets a `CASE_STATUS` notification. |
| `PATCH /case/expert-requests/:caseId/resolve` (staff) | `recommendation` (required), optional `status` (default `RESOLVED`) and `reason` | `data.resolvedCase`. The farmer gets a `CASE_RESOLVED` notification. |
| `POST /case/disaster-report/:farmId` (farmer) | `disasterType`, `damagePercentage` (0 to 100), optional `estimatedLoss`, `notes`, `photoUrls` | 201, `data.disasterReport`. The municipality's technicians get a `DISASTER_REPORT` notification. |
| `POST /case/disaster-report/:caseId/photos` | `multipart/form-data`, up to 3 files in `photos` | `data.photoUrls` |
| `GET /case/:caseType/:caseId/thread` | `caseType` is `EXPERT_REQUEST` or `DISASTER_REPORT` | `data.messages` and `data.events` (status changes), oldest first |
| `POST /case/:caseType/:caseId/messages` | `body` (up to 4000 characters), optional `photoUrls` (up to 3) | 201, `data.message`. The farmer, or the assigned technician, gets a `CASE_MESSAGE` notification. |

There is no separate list of disaster reports: read them from
`GET /case/pipeline`.

## 5. Maisy chat and the plant scanner

Both need `GEMINI_API_KEY` on the server. Without it they answer 503
`AI_NOT_CONFIGURED` and the rest of the app keeps working.

### Plant scanner

`POST /ai/scan` takes `multipart/form-data` with one photo in `image`
(5 MB at most). The reply is `data.diagnosis` and `data.scanId`. The
diagnosis fields (`isCornPlant`, `diseaseDetected`, `diseaseNameFil`,
`confidence`, `severity`, advice, …) are defined in
`backend/src/lib/scanDiagnosis.ts`. A photo that is not of corn returns
`isCornPlant: false` and is not saved. Each farmer may scan 30 times a day by
default.

Technicians check scans with `GET /ai/scans/review-queue` and
`PATCH /ai/scans/:scanId/review`. `GET /ai/scans/accuracy` reports how often
they agreed with the scanner.

### Maisy chat

`POST /ai/chat`:

```json
{ "prompt": "Bakit naninilaw ang mga dahon ng mais ko?",
  "cropCycleId": "optional", "language": "filipino" }
```

- `prompt`: 1 to 2000 characters.
- `cropCycleId`: when it is the caller's, the answer also uses that crop's
  location, variety, age, the last 8 activities, the last 3 observations and
  the last 3 technician recommendations.
- `language`: `filipino`, `english` or `ilocano`. It is used only when the
  question's own language is unclear, and it is saved on the farmer's
  profile.

The reply:

```json
{
  "success": true,
  "data": {
    "answer": "- Durugin ang mga nakikitang itlog gamit ang kamay [1].",
    "sources": [
      { "title": "…", "source": "…", "passage": "…", "quotes": ["…"],
        "pageStart": 1, "pageEnd": 2, "year": 2020, "url": "https://…" }
    ],
    "grounding": "FULL",
    "farmContextUsed": true,
    "model": "…"
  }
}
```

- `[1]` in `answer` points to `sources[0]`. The server drops any citation
  whose quoted words are not really in the passage
  (`backend/src/lib/chatGrounding.ts`).
- `grounding` is `FULL` when all the advice is cited, `PARTIAL` when some
  is, `NONE` when none is, and `null` for small talk. It tells where the
  advice came from, not whether it is right.
- A source with `"kind": "TECHNICIAN"` is a technician's recommendation on
  this farm. `pageStart`, `pageEnd`, `year`, `url` and `translations` appear
  only when they apply.
- When every model is busy but the knowledge base has matching passages,
  the reply carries those passages with `"fallback": true` instead of an
  error.

The answer comes in one piece (no streaming). Each farmer may ask 60
questions a day by default. The app shows answers with
`frontend/src/components/farmer/MaisyAnswer.tsx`.

- `GET /ai/chat/history` and `DELETE /ai/chat/history` read and clear the
  farmer's saved chat (both take an optional `cropCycleId` query). Staff may
  add `farmerId` to read what Maisy told a farmer in their area.
- Technicians check answers with `GET /ai/chat/review-queue` and
  `PATCH /ai/chat/:messageId/review`. A correction reaches the farmer as a
  `CHAT_CORRECTION` notification. `GET /ai/chat/accuracy` reports how often
  the answers were found correct.

## 6. Offline sync

When the phone has no signal, the app saves farmer actions on the phone
(`frontend/src/lib/offlineQueue.ts`) and sends them later in one request.

`POST /sync` (farmer):

```json
{
  "actions": [
    {
      "clientRefId": "temp-obs-101",
      "actionType": "CREATE_OBSERVATION",
      "payload": { "cropCycleId": "…", "title": "Leaf blight spots",
                   "description": "…", "severity": "HIGH",
                   "imageUrl": "optional, already uploaded" },
      "clientTimestamp": "2026-09-16T08:30:00Z",
      "idempotencyKey": "optional"
    }
  ]
}
```

| `actionType` | `payload` fields |
| --- | --- |
| `CREATE_OBSERVATION` | `cropCycleId`, `title`, `description`, `severity`, optional `imageUrl`, `aiDiagnosis` |
| `CREATE_CROP_ACTIVITY` | `cropCycleId`, `activityType`, `description`, optional `costAmount`, `performedAt` |
| `CREATE_DISASTER_REPORT` | `farmId`, `disasterType`, `damagePercentage`, optional `estimatedLoss`, `notes` |

The sync endpoint takes finished photo URLs, not files. An action with an
`idempotencyKey` that was already saved is not saved again.

The reply:

```json
{ "success": true,
  "data": { "total": 1, "processed": 1, "failed": 0,
            "results": [ { "clientRefId": "temp-obs-101", "serverId": "…", "status": "SUCCESS" } ] } }
```

`status` is `SUCCESS` (with `serverId`), `ORPHANED` (the crop cycle or farm
no longer exists) or `FAILED` (with `error`). The app removes successful
actions from the phone and keeps the others for the farmer to see on the
sync-queue screen (`/farmer/history/sync-queue`).

## 7. Notifications

**The web app does not use these endpoints yet:** the farmer's bell stays empty
and no phone registers for push (technical overview,
[section 10](System_Technical_Overview.md#10-known-limitations)). The API side
works as described here.

Each notification is saved in the user's inbox and, when the phone registered
for it, sent as a push message through Firebase Cloud Messaging. The push
`data` always has a `type`:

| `type` | Sent to | When |
| --- | --- | --- |
| `EXPERT_DISPATCH` | The municipality's technicians (its officers when it has no technician) | A `HIGH` or `CRITICAL` observation opened a case |
| `DISASTER_REPORT` | The same | A farmer reported disaster damage |
| `CASE_STATUS` | The farmer | Their case moved to another status |
| `CASE_RESOLVED` | The farmer | Their expert case was resolved |
| `CASE_MESSAGE` | The farmer, or the assigned technician when the farmer wrote | A new reply on a case |
| `CHAT_CORRECTION` | The farmer | A technician corrected one of Maisy's answers |
| `ANNOUNCEMENT` | Farmers in the area | Staff sent an advisory (section 9) |

`data` also carries the ids needed to open the right screen, such as
`caseId` and `caseType`. All `data` values are strings.

| Endpoint | Does |
| --- | --- |
| `GET /notifications?limit=30` | The caller's notifications, newest first (`limit` up to 100) |
| `PATCH /notifications/:id/read` | Mark one read |
| `PATCH /notifications/read-all` | Mark all read |
| `GET /notifications/announcements` | The latest 30 announcements for the caller's area |

## 8. Reports and exports

These are for technicians and officers.

- `GET /analytics/summary` returns `data.summary`: totals for the report
  screens.
- `GET /analytics/barangays` returns `data.barangays`, one row per barangay:

  ```json
  { "barangay": "Dabbac Grande", "farms": 6, "hectares": 18.65, "openCases": 5,
    "avgHealthScore": 57, "riskScore": 43, "disasterCount": 2 }
  ```

  `riskScore` runs from 0 to 100 (higher is worse):
  `min(100, openCases / farms × 40 + disasterCount / farms × 30)`.
  `avgHealthScore` is `100 − riskScore`.

- `GET /analytics/export` downloads a file, not JSON:

  | Query | Values | Default |
  | --- | --- | --- |
  | `type` | `disaster-claims`, `barangay-summary` | `disaster-claims` |
  | `format` | `xlsx`, `csv`, `pdf` | `xlsx` |
  | `startDate`, `endDate` | `YYYY-MM-DD`, both days included, Philippine time | none |
  | `barangay` | a name, case ignored | none |

  Request it as a blob (`responseType: "blob"` in axios). If the request
  fails, the body is a JSON error instead of a file.

## 9. Officer portal

The dashboard endpoints are under `/officer`, for technicians (their
municipality) and officers (the province).

- **Filters.** Most take `barangay` (part of the name, case ignored), `from`
  and `to` (`YYYY-MM-DD`). The default period is the last 30 days. Days
  follow Philippine time (`Asia/Manila`).
- **Cache.** Results are kept for 2 minutes (in Redis when it is set up).
  The cache is cleared when a case changes status, a disaster report is
  filed, an expert case is resolved, and when the offline sync saves an
  observation or disaster report. Other changes (farms, crop cycles,
  observations sent online, scans) appear when the 2 minutes are up.

### `GET /officer/analytics/overview`

Six numbers for the period, each with the change from the previous period of
the same length and a daily trend line:

```json
{ "data": { "overview": {
  "totalFarms":                { "value": 26,    "delta": { "absolute": 26, "percent": 100 }, "sparkline": [ { "date": "2026-09-25", "value": 5 } ] },
  "activeCornHectares":        { "value": 83.87, "delta": { "absolute": 83.87, "percent": 100 }, "sparkline": [] },
  "openCases":                 { "value": 10,    "delta": { "absolute": 10, "percent": 100 }, "sparkline": [] },
  "disasterReportsThisPeriod": { "value": 10,    "delta": { "absolute": 10, "percent": 100 }, "sparkline": [] },
  "avgResponseTimeHours":      { "value": 4.5,   "delta": { "absolute": -1, "percent": -18 }, "sparkline": [] },
  "casesResolvedThisPeriod":   { "value": 2,     "delta": { "absolute": 2, "percent": 100 }, "sparkline": [] }
} } }
```

- The `totalFarms` and `activeCornHectares` trend lines are running totals at
  the end of each day. The other trend lines are daily counts.
- `avgResponseTimeHours` is the average time from a case's creation to its
  first response, over the cases resolved in the period. It and its `delta`
  are `null` when there is no such case.

### `GET /officer/analytics/crop-stages`

Farms and hectares of active crop cycles per growth stage (`SEEDLING`,
`VEGETATIVE`, `TASSELING`, `SILKING`, `GRAIN_FILL`, `HARVEST_READY`). The
stage is worked out from the planting date when asked
(`backend/src/lib/growthStage.ts`).

```json
{ "data": { "cropStages": { "stages": {
  "SEEDLING": { "farmCount": 8, "totalAreaHectares": 23.93 }, "…": {} } } } }
```

### `GET /officer/analytics/scan-trends`

Healthy and flagged scans per week, starting on Mondays. Weeks with no scans
are included with zeros.

```json
{ "data": { "scanTrends": { "weekly": [ { "weekStart": "2026-08-31", "healthy": 5, "flagged": 1 } ] } } }
```

A scan is healthy when its diagnosis is `none`, `no disease`, `healthy`,
`no issue`, `n/a` or `na` (case ignored). Any other diagnosis is flagged. A
scan with no diagnosis is flagged only when its severity is high or critical
(`backend/src/lib/scanVerdict.ts`).

### `GET /officer/analytics/top-issues`

The 8 most common pests and diseases, from scans and from observations that
did not come from a scan (so nothing is counted twice).

```json
{ "data": { "topIssues": { "topIssues": [ { "diagnosis": "Stalk Rot", "count": 13, "avgSeverity": 2.4 } ] } } }
```

`avgSeverity` weighs critical as 4, high 3, medium 2 and low 1, rounded to
one decimal.

### `GET /officer/analytics/disasters`

Disaster reports and their total estimated loss, grouped by `groupBy`:
`barangay` (default), `month` or `type`.

```json
{ "data": { "disasters": { "groupBy": "barangay",
  "groups": [ { "groupKey": "Dabbac Grande", "count": 3, "totalEstimatedLoss": 84000 } ] } } }
```

### `GET /officer/farms/geo`

The map: a GeoJSON `FeatureCollection` with one point per farm that has
coordinates, plus one point per disaster report. Filter: `barangay`.

```json
{ "data": { "farmsGeo": {
  "type": "FeatureCollection",
  "features": [
    { "type": "Feature",
      "properties": { "id": "…", "name": "…", "barangay": "Dabbac Grande", "municipality": "Baggao",
                      "hectares": 5, "growthStage": "GRAIN_FILL", "healthStatus": "critical", "openCaseCount": 1 },
      "geometry": { "type": "Point", "coordinates": [121.8756, 18.1447] } },
    { "type": "Feature",
      "properties": { "id": "…", "kind": "disaster", "disasterType": "TYPHOON", "estimatedLoss": 84000,
                      "farmName": "…", "barangay": "Dabbac Grande" },
      "geometry": { "type": "Point", "coordinates": [121.8756, 18.1447] } }
  ],
  "farmsWithoutLocation": 0 } } }
```

`healthStatus` is `critical` when the farm has a critical open case or a
critical finding in the last 14 days, `watch` for high or medium, and
`healthy` otherwise. Coordinates are longitude first, as GeoJSON requires.

### `GET /officer/queue`

What needs action: open expert cases, `HIGH` and `CRITICAL` observations
without a case, and disaster reports not yet handled. The most severe come
first, then the oldest.

| Query | Values | Default |
| --- | --- | --- |
| `barangay` | part of a name | none |
| `type` | `case`, `observation`, `disaster` | all |
| `limit` | 1 to 100 | 20 |
| `offset` | 0 or more | 0 |
| `history` | `true` also lists resolved and rejected cases | off |

```json
{ "data": { "queue": {
  "items": [ { "id": "…", "type": "case", "severity": "critical", "farmerName": "…", "farmName": "…",
               "barangay": "Dabbac Grande", "summary": "Aspergillus Ear Rot",
               "createdAt": "2026-09-01T12:50:36.512Z", "waitingHours": 1304, "status": "submitted" } ],
  "total": 17, "nextCursor": 20, "limit": 20, "offset": 0 } } }
```

- `total` counts every match. `nextCursor` is the next `offset`, or `null`
  at the end.
- An observation that already has a case appears once, as the `case`.
- A disaster report's severity comes from `damagePercentage`: 50 or more is
  critical, 25 high, 10 medium, below that low.
- The app does not use `history`. Any value turns it on, even
  `history=false`, so leave it out to turn it off.

### Accounts

- `GET /officer/accounts` lists accounts with their activity. Query: `role`
  (`farmer` by default, or `technician`, `officer`, `all`), `status` (`all`,
  `active`, `inactive`), `search`, `page`, `pageSize` (up to 200).
- `PATCH /officer/accounts/:userId` (officers only) changes `role`,
  `municipality` (required for technicians: one of the places in Cagayan) or
  `isSuspended`, with an optional `reason`.
- `PATCH /officer/accounts/:userId/rsbsa` marks a farmer's RSBSA number as
  checked.

### Announcements

`POST /officer/announcements` sends an advisory to farmers. No screen in the
app sends or lists announcements yet, but the endpoint works:

```json
{ "title": "1 to 200 characters", "body": "1 to 2000 characters",
  "municipality": "optional", "barangay": "optional", "sendSms": false }
```

- It reaches farmers who are not suspended and have a farm in the given
  `municipality` and `barangay` (case ignored). With neither, it reaches
  every farmer with a farm.
- Technicians always send to their own municipality: naming another one, or
  having none, answers 403. Officers may name any municipality, or none for
  the whole province.
- Each farmer gets an inbox notification and a push message. With
  `sendSms: true` and `SEMAPHORE_API_KEY` set, also an SMS.
- The reply (201) is `{ announcement, recipients, smsEnabled }`. Pushes and
  SMS go out after the reply.

## 10. Knowledge base

The guides Maisy quotes from. Officers only. Uploading needs both Gemini
(`GEMINI_API_KEY`) and storage (`SUPABASE_URL`).

| Endpoint | Does |
| --- | --- |
| `POST /admin/knowledge/documents` | Upload one file in `file` (PDF, DOCX or TXT, 20 MB at most) with `title`, `sourceAgency`, `docType` (`GUIDE`, `ADVISORY`, `RESEARCH`, `POLICY`, `OTHER`), and optional `publishedAt`, `sourceUrl` |
| `GET /admin/knowledge/documents?status=` | List documents, optionally by status |
| `GET /admin/knowledge/documents/:id` | One document |
| `GET /admin/knowledge/documents/:id/chunks?page=&pageSize=` | Its passages, to check before approving |
| `POST /admin/knowledge/documents/:id/approve` | `REVIEW` → `ACTIVE`: Maisy may now quote it |
| `POST /admin/knowledge/documents/:id/reject` | `{ "reason": "…" }`: `REVIEW` → `FAILED` |
| `POST /admin/knowledge/documents/:id/reprocess` | Process a failed or rejected document again |
| `DELETE /admin/knowledge/documents/:id` | Remove the document, its file and its passages |

A new document goes `PENDING` → `PROCESSING` → `REVIEW`, then waits for an
officer. A document already uploaded (same content) answers 409
`DUPLICATE_DOCUMENT`. Loading the starter guides from the command line is
described in the root `README.md`, section 9.
