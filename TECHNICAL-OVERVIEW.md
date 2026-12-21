# TarabayMais - System Technical Overview

> **Provincial Government of Cagayan - Digital Innovation Challenge 2026**

## Executive Summary

TarabayMais is a comprehensive digital agricultural assistance platform designed specifically for corn farmers in Cagayan Valley (Region II, Philippines). The system combines AI-powered plant health diagnostics, context-aware farming guidance, and municipal agricultural management tools into a unified, offline-capable mobile-first application.

**Key Innovation:** The system uniquely addresses the digital divide in rural agriculture by providing an offline-first architecture with Filipino-language interface, optimized for farmers with limited smartphone experience and unreliable internet connectivity.

---

## System Architecture

### High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        Farmer Interface                           │
│        Progressive Web App (React 19 + Tailwind CSS)             │
│    Mobile-First, Offline-Capable, Filipino Localized             │
└───────────────────────┬──────────────────────────────────────────┘
                        │
                        │ HTTPS/REST API + Firebase Auth Token
                        ▼
┌──────────────────────────────────────────────────────────────────┐
│                     Express.js API Server                         │
│     TypeScript, Rate Limiting, CORS, Helmet Security             │
├──────────────────────────────────────────────────────────────────┤
│  Endpoints: /auth, /farm, /crop-cycles, /observations,          │
│             /ai/scan, /ai/chat, /case, /sync, /analytics        │
└───┬──────────┬──────────┬──────────┬────────────┬──────────┬───┘
    │          │          │          │            │          │
    ▼          ▼          ▼          ▼            ▼          ▼
┌────────┐ ┌──────┐ ┌─────────┐ ┌────────┐ ┌───────────┐ ┌──────┐
│Firebase│ │Prisma│ │pgvector │ │Supabase│ │Gemini AI  │ │Redis │
│  Auth  │ │  ORM │ │ Vector  │ │Storage │ │Vision+RAG │ │Cache │
│        │ │      │ │  Search │ │        │ │           │ │      │
└────────┘ └──┬───┘ └────┬────┘ └────────┘ └───────────┘ └──────┘
              │          │
              ▼          ▼
       ┌─────────────────────────┐
       │  PostgreSQL Database    │
       │  (Supabase Hosted)      │
       │  + pgvector Extension   │
       └─────────────────────────┘
```

### Data Flow Diagram

```
┌─────────────┐
│   Farmer    │
│  (Mobile)   │
└──────┬──────┘
       │
       │ 1. Take photo of corn leaf
       ▼
┌──────────────────┐
│   Local Cache    │
│   (IndexedDB)    │◄──────┐
└──────┬───────────┘       │
       │                   │ 5. Sync when online
       │ 2. POST /ai/scan  │
       ▼                   │
┌──────────────────────────┴───┐
│  Express API + Auth Verify   │
└──────┬───────────────────────┘
       │
       │ 3. Send image to Gemini Vision
       ▼
┌────────────────────────────┐
│   Gemini 3.6 Flash Model   │
│   (Multimodal Vision AI)   │
└──────┬─────────────────────┘
       │
       │ 4. AI Diagnosis Result
       ▼
┌───────────────────────────────┐
│  Plant Health Assessment      │
│  + Treatment Recommendations  │
│  (Stored in PostgreSQL)       │
└───────────────────────────────┘
```

---

## Core System Components

### 1. Frontend Application

**Technology Stack:**
- **Framework:** React 19.1.1 (latest stable)
- **Language:** TypeScript 5.9+
- **Build Tool:** Vite 7
- **Styling:** Tailwind CSS v4
- **Routing:** React Router v7
- **State Management:** React Context API + Custom Hooks
- **HTTP Client:** Axios with interceptors
- **PWA:** Vite PWA Plugin (Service Workers)

**Key Features:**
- **Offline-First Architecture:** IndexedDB for local data persistence
- **Automatic Background Sync:** Queue operations offline, sync when connected
- **Progressive Web App:** Installable, works offline, app-like experience
- **Responsive Design:** Mobile-first, scales to tablet and desktop
- **Filipino Localization:** Primary language interface with technical term translations
- **Accessibility:** Large tap targets (48-56px), high contrast, simplified flows

**Directory Structure:**
```
frontend/src/
├── components/      # Reusable UI components
├── pages/          # Route-level page components
├── services/       # API client, auth, sync engine
├── hooks/          # Custom React hooks (useAuth, useFarm, useOfflineSync)
├── context/        # Global state (AuthContext, FarmContext)
├── lib/            # Utilities and helpers
├── types/          # TypeScript interfaces
└── routes/         # Route configuration
```

### 2. Backend API Server

**Technology Stack:**
- **Runtime:** Node.js 20+
- **Framework:** Express 5.2 (latest stable with async/await support)
- **Language:** TypeScript 7.0+
- **ORM:** Prisma 7.9 with pgvector adapter
- **Authentication:** Firebase Admin SDK
- **Storage:** Supabase Storage SDK
- **AI:** Google Generative AI SDK (@google/genai)
- **Caching:** ioredis (Redis client)

**Security Layers:**
1. **Helmet.js:** Security headers (CSP, HSTS, XSS protection)
2. **CORS:** Whitelist-based origin control
3. **Rate Limiting:** Per-user API quotas
4. **Firebase Token Verification:** Every request validated
5. **Role-Based Access Control:** FARMER, TECHNICIAN, OFFICER roles
6. **Input Validation:** Zod schema validation
7. **SQL Injection Prevention:** Prisma ORM parameterized queries

**API Modules:**
```
backend/src/
├── routes/
│   ├── auth.routes.ts           # User profile sync
│   ├── farm.routes.ts           # Farm CRUD
│   ├── cropCycle.routes.ts      # Crop cycle management
│   ├── observation.routes.ts     # Field observations with photos
│   ├── activity.routes.ts       # Farm activity logging
│   ├── ai.routes.ts             # /scan and /chat AI endpoints
│   ├── case.routes.ts           # Expert requests & disaster reports
│   ├── sync.routes.ts           # Batch offline sync
│   └── analytics.routes.ts      # CSV/Excel exports
├── services/
│   ├── ai.service.ts            # Gemini AI integration
│   ├── rag.service.ts           # Vector similarity search
│   ├── storage.service.ts       # Supabase photo uploads
│   └── notification.service.ts  # FCM push notifications
└── middleware/
    ├── auth.middleware.ts       # Firebase token verification
    ├── role.middleware.ts       # Permission checks
    └── rateLimit.middleware.ts  # AI usage quotas
```

### 3. Database Schema (PostgreSQL + pgvector)

**Core Entities:**

```
users
├── id (Firebase UID)
├── role (FARMER | TECHNICIAN | OFFICER)
├── farmerProfile (1:1)
│   ├── rsbsaNumber
│   └── preferredLanguage
└── farms (1:many)
    ├── municipality, barangay
    ├── areaHectares
    ├── latitude, longitude
    └── cropCycles (1:many)
        ├── plantingDate, expectedHarvestDate
        ├── status (ACTIVE | HARVESTED | FAILED)
        ├── activities (1:many)
        │   ├── activityType (PLANTING, FERTILIZER, etc.)
        │   └── costAmount, performedAt
        └── observations (1:many)
            ├── title, description
            ├── imageUrl
            ├── severity (LOW | MEDIUM | HIGH | CRITICAL)
            ├── aiDiagnosis (JSON)
            └── expertRequest (1:1, auto-created if HIGH/CRITICAL)
```

**AI Components:**

```
knowledgeChunks
├── content (text chunks from DA guidelines)
├── embedding (768-dim vector from text-embedding-004)
├── title, source, category
└── metadata (page numbers, year, URL)

plantScans
├── rawResult (JSON from Gemini Vision)
├── diagnosis, confidence, severity
├── verdict (HEALTHY | FLAGGED)
└── reviewStatus (CONFIRMED | CORRECTED by technician)

chatMessages
├── userId, cropCycleId (optional farm context)
├── role (user | assistant)
├── content, sources (RAG citations)
└── reviewStatus (quality control by staff)
```

**Case Management:**

```
expertRequests
├── observationId (1:1)
├── status (SUBMITTED → UNDER_REVIEW → RESOLVED)
├── assignedTechnicianId
└── recommendation

disasterReports
├── farmId
├── disasterType (TYPHOON, FLOOD, DROUGHT)
├── damagePercentage, estimatedLoss
└── status (SUBMITTED → UNDER_REVIEW → RESOLVED)
```

**Key Indexes:**
- Compound indexes on `farmerId + createdAt DESC` for fast farmer queries
- pgvector HNSW index on `knowledgeChunks.embedding` for <100ms vector search
- Partial indexes on `severity = HIGH OR CRITICAL` for case prioritization

### 4. AI Subsystem

#### A. Plant Health Scanner

**Pipeline:**
1. **Image Validation:** Client-side checks (file size, type, dimensions)
2. **Multimodal Analysis:** Gemini 3.6/3.8 Flash with vision capabilities
3. **Structured Output:** Disease/pest identification, confidence score, severity
4. **Context Enrichment:** Combines with farm location, crop stage, weather
5. **Safety Guardrails:** Non-autonomous disclaimer, technician review option

**Prompt Engineering:**
```typescript
// Specialized prompt for corn disease diagnosis
const SCAN_PROMPT = `
You are an agricultural AI assistant specializing in corn (mais) diseases 
and pests in the Philippines, particularly Cagayan Valley (Region II).

Analyze the corn leaf image for:
1. Disease symptoms (Northern Leaf Blight, Common Rust, Gray Leaf Spot, etc.)
2. Pest damage (Fall Armyworm, Asian Corn Borer, etc.)
3. Nutritional deficiencies (N, P, K)
4. Environmental stress (drought, waterlogging)

Respond in JSON format:
{
  "condition": "Disease/pest name or HEALTHY",
  "confidence": 0.0 to 1.0,
  "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "symptoms": ["symptom1", "symptom2"],
  "recommendations": ["action1", "action2"]
}
`;
```

**Fallback Strategy:**
- Primary: Gemini 3.8 Flash
- Fallback 1: Gemini 3.6 Flash
- Fallback 2: Gemini Flash Lite
- If all fail: Queue for delayed processing

#### B. RAG (Retrieval-Augmented Generation) Chat Assistant

**Knowledge Base:**
- **Source Documents:** DA Region II farming guides, RCPC corn manuals, OPA advisories
- **Document Processing:**
  1. Text extraction (PDF, DOCX via mammoth.js)
  2. Semantic chunking (500-800 tokens, overlap for context)
  3. Embedding generation (text-embedding-004, 768 dimensions)
  4. Storage in `knowledgeChunks` table with pgvector index

**RAG Pipeline:**
```
User Query
    ↓
1. Query Embedding (text-embedding-004)
    ↓
2. Vector Similarity Search (<cosine_similarity> in pgvector)
    ↓
3. Retrieve Top 5 Chunks
    ↓
4. Build Context Payload:
   - Retrieved chunks (ranked by similarity)
   - Active farm context (if cropCycleId provided):
     * Farm location, crop variety, days after planting
     * Recent activities (last 8)
     * Recent observations (last 3)
     * Technician recommendations (last 3)
    ↓
5. Send to Gemini Flash with Grounding Instructions
    ↓
6. Post-Processing:
   - Citation verification (quoted text must exist in source)
   - Grounding score: FULL | PARTIAL | NONE | null
    ↓
7. Return Answer + Verified Sources
```

**Citation System:**
- Inline citations: `[1]`, `[2]` link to source passages
- Each source includes: title, agency, passage, quoted phrases, page numbers, year, URL
- Frontend renders citations as tappable footnotes

**Grounding Guardrails:**
- `FULL`: All advice cited from verified sources
- `PARTIAL`: Some advice cited, some from model knowledge
- `NONE`: No citations (triggers warning to consult expert)
- `null`: General conversation (no agricultural advice given)

### 5. Offline Sync Engine

**Problem Solved:**
Rural barangays have intermittent/no cell signal. Farmers must still record observations and activities in the field.

**Solution:**

**Client-Side Queue (IndexedDB):**
```typescript
interface SyncAction {
  clientRefId: string;      // Local UUID (e.g., "temp-obs-101")
  actionType: "CREATE_OBSERVATION" | "CREATE_CROP_ACTIVITY" | "CREATE_DISASTER_REPORT";
  payload: { ... };          // Serialized data
  clientTimestamp: string;   // ISO-8601
  status: "PENDING" | "SYNCING" | "SUCCESS" | "FAILED";
}
```

**Sync Flow:**
1. **Offline Action:** Store in IndexedDB with `clientRefId`, show optimistic UI
2. **Reconnect Detected:** Service Worker triggers sync event
3. **Photo Upload First:** Upload queued images to Supabase, obtain `imageUrl`
4. **Batch Sync:** `POST /api/v1/sync` with all pending actions
5. **Reconciliation:** Server returns `clientRefId → serverId` mapping
6. **Update Local DB:** Replace temp IDs with real IDs, mark `SUCCESS`
7. **Handle Orphans:** If parent record (crop cycle) deleted, mark `ORPHANED` for user review

**Server-Side Idempotency:**
- Each observation/activity can include `idempotencyKey` (UUID)
- Duplicate sync attempts return existing record (prevents duplicates)

**Conflict Resolution:**
- Last-write-wins (client timestamp used)
- Status conflicts: server state takes precedence

---

## Key Features & Workflows

### 1. Farmer Registration & Onboarding

```
Login (Phone + OTP)
    ↓
Create Farmer Profile
    ├── RSBSA Number (optional, for subsidy eligibility)
    └── Preferred Language (Filipino default)
    ↓
Register Farm
    ├── Farm Name
    ├── Municipality & Barangay
    ├── Area (hectares)
    └── GPS Coordinates (map picker)
    ↓
Create Crop Cycle
    ├── Crop Type: Corn (locked)
    ├── Variety (IPB Var 6, etc.)
    ├── Planting Date
    └── Expected Harvest Date
    ↓
Dashboard (Ready to use)
```

### 2. Plant Health Scanner

```
Farmer taps "Suriin ang Pananim"
    ↓
Camera opens (or gallery picker)
    ↓
Take photo of corn leaf
    ↓
Image validation (size, type, clarity)
    ↓
[Online] Send to Gemini Vision
  ↓
  AI returns diagnosis:
  - Disease/pest name
  - Confidence score
  - Severity level
  - Recommended actions
  ↓
  Show results with visual indicators
  ↓
  Option: "Save as Observation"
    ↓
    If severity HIGH/CRITICAL:
      → Auto-create Expert Request
      → Notify Municipal Technicians via FCM push
  ↓
[Offline] Queue scan locally
  ↓
  Show "Will scan when online" message
  ↓
  Auto-sync when connected
```

### 3. RAG Chat Assistant ("Ask Maisy")

```
Farmer opens chat
    ↓
Types question: "Paano alagaan ang mais sa tag-ulan?"
    ↓
System sends to backend:
  - User query
  - Current crop cycle ID (for personalization)
    ↓
Backend RAG pipeline:
  1. Convert query to vector embedding
  2. Search knowledge base (pgvector)
  3. Retrieve relevant DA guideline chunks
  4. Fetch farm context (location, crop stage, history)
  5. Send to Gemini with context + retrieved docs
    ↓
AI generates grounded response:
  - Answer text with inline citations [1][2]
  - Source metadata (title, agency, page, year)
  - Grounding score (FULL/PARTIAL/NONE)
    ↓
Frontend renders:
  - Answer with Filipino language
  - Tappable citations showing source passage
  - "Personalized to your farm" badge if context used
```

### 4. Expert Case Escalation

**Automatic Escalation:**
```
Farmer creates observation with HIGH/CRITICAL severity
    ↓
Backend auto-creates ExpertRequest
    ↓
FCM multicast push to all Technicians in municipality
    ↓
Technician opens case:
  - Farmer details
  - Farm location (map)
  - Photo evidence
  - AI diagnosis
  - Crop cycle context
    ↓
Technician submits recommendation
    ↓
Case status → RESOLVED
    ↓
FCM push to Farmer: "Mayroon nang solusyon ang iyong problema"
    ↓
Farmer sees recommendation in app
```

**Manual Request:**
```
Farmer taps "Humingi ng Tulong"
    ↓
Fills form:
  - Problem description
  - Photo (optional)
  - Urgency level
    ↓
Submit → Creates ExpertRequest
    ↓
(Same technician workflow as above)
```

### 5. Municipal Dashboard (Officers)

**Analytics View:**
- Total farms registered (by municipality/barangay)
- Active crop cycles (by growth stage)
- Pest/disease prevalence map
- Disaster claims pending review
- Average response time (cases)

**Case Management:**
- Filter: SUBMITTED | UNDER_REVIEW | RESOLVED
- Assign cases to technicians
- View farmer history
- Approve/reject disaster claims

**Export Tools:**
```
GET /api/v1/analytics/export?type=disaster-claims&format=xlsx&startDate=2026-06-01&endDate=2026-09-30
    ↓
Generate Excel file with:
  - Farmer name, RSBSA, municipality
  - Farm details, crop cycle
  - Disaster type, damage %, estimated loss
  - Verification status, notes
    ↓
Download as: TarabayMais_disaster-claims_2026-Q3.xlsx
```

---

## Security & Compliance

### Authentication Flow

```
User provides phone number
    ↓
Firebase Auth sends SMS OTP
    ↓
User enters OTP
    ↓
Firebase returns ID token (JWT)
    ↓
Client stores token (secure storage)
    ↓
Every API request includes:
  Authorization: Bearer <FIREBASE_ID_TOKEN>
    ↓
Backend middleware:
  1. Verify token with Firebase Admin SDK
  2. Extract Firebase UID
  3. Load User record from PostgreSQL
  4. Attach to req.user
    ↓
Route handler accesses req.user (authenticated user)
```

### Role-Based Access Control (RBAC)

| Role | Permissions |
|------|-------------|
| **FARMER** | - Manage own farms, crop cycles, activities<br>- Create observations and disaster reports<br>- Access AI scanner and chat<br>- View own cases |
| **TECHNICIAN** | - View assigned cases (municipality-scoped)<br>- Resolve expert requests<br>- Review AI scan accuracy<br>- Access municipal analytics (read-only) |
| **OFFICER** | - Full municipal dashboard access<br>- Assign cases to technicians<br>- Approve/reject disaster claims<br>- Export analytics reports<br>- Manage user accounts (suspend, verify RSBSA) |

### Data Privacy

- **PII Protection:** Phone numbers hashed, RSBSA encrypted at rest
- **Photo Access:** Supabase signed URLs with expiration
- **Audit Trail:** `caseEvents` table logs all status changes with actor ID
- **Data Retention:** Inactive accounts (6 months no login) flagged for review
- **GDPR-Ready:** User deletion cascades to all owned records

### Rate Limiting

```typescript
// Per-user daily limits (prevents quota abuse)
AI_DAILY_SCAN_LIMIT=30     // 30 plant scans per day
AI_DAILY_CHAT_LIMIT=60     // 60 chat messages per day

// Enforced in middleware:
await checkRateLimit(req.user.id, 'ai:scan', 30);
```

### API Security

- **Helmet.js:** Sets 15+ security headers (CSP, HSTS, X-Frame-Options, etc.)
- **CORS:** Whitelist only trusted origins (Vercel preview domains allowed)
- **SQL Injection:** Prisma ORM uses parameterized queries (no raw SQL)
- **XSS Prevention:** React escapes all rendered text by default
- **File Upload Safety:**
  - Max size: 5 MB
  - Allowed types: `image/jpeg`, `image/png`, `image/webp`
  - Virus scanning: (recommended for production)

---

## Performance Optimization

### 1. Redis Caching Strategy

```typescript
// Cache AI embeddings (expensive to generate)
const cacheKey = `embedding:${textHash}`;
let embedding = await redis.get(cacheKey);
if (!embedding) {
  embedding = await generateEmbedding(text);
  await redis.set(cacheKey, embedding, 'EX', 86400); // 24h TTL
}

// Cache RAG search results (fast retrieval)
const resultKey = `rag:${queryHash}`;
// Cache for 1 hour (knowledge base rarely changes)
```

### 2. Database Optimization

- **Connection Pooling:** Prisma pool (default 10 connections)
- **Query Optimization:** Eager loading with `include` to avoid N+1
- **Pagination:** All list endpoints support `skip` and `take`
- **Vector Index:** HNSW algorithm for <100ms similarity search on 10K+ chunks

### 3. Frontend Optimization

- **Code Splitting:** React.lazy() for route-based chunks
- **Image Optimization:** WebP format, responsive sizes
- **Bundle Size:** Vite tree-shaking reduces build to ~200 KB (gzipped)
- **Service Worker:** Pre-caches critical assets for instant offline load

### 4. AI Request Optimization

- **Batch Processing:** Sync endpoint processes multiple actions in single DB transaction
- **Fallback Models:** Auto-retry with lighter model on 503 errors
- **Quota Management:** Multiple API keys rotated based on usage
- **Streaming:** (Future) Stream chat responses for perceived speed

---

## Deployment Architecture

### Production Infrastructure

```
┌─────────────────────────────────────────────────────────────┐
│                      Vercel Edge Network                     │
│                 (CDN + Serverless Functions)                 │
└─────────────────┬───────────────────────────────────────────┘
                  │
         ┌────────┴────────┐
         │                 │
    ┌────▼────┐      ┌────▼────────┐
    │ Frontend│      │  Backend    │
    │  (SPA)  │      │   (API)     │
    │  React  │      │  Express    │
    └─────────┘      └────┬────────┘
                          │
         ┌────────────────┼────────────────┐
         │                │                │
    ┌────▼─────┐    ┌────▼────┐    ┌─────▼──────┐
    │Supabase  │    │Firebase │    │  Upstash   │
    │PostgreSQL│    │  Auth   │    │   Redis    │
    │+ Storage │    │         │    │ (Managed)  │
    └──────────┘    └─────────┘    └────────────┘
                          │
                    ┌─────▼─────┐
                    │  Gemini   │
                    │ AI Studio │
                    └───────────┘
```

### Scaling Considerations

**Current Capacity (Estimated):**
- 10,000 registered farmers
- 500 AI scans per day
- 1,000 chat messages per day
- 50 concurrent users

**Scaling Triggers:**
- Backend: Horizontal scaling via Vercel functions (auto-scales)
- Database: Supabase scales to 100K connections (connection pooler)
- Redis: Upstash auto-scales based on memory usage
- Gemini API: Add more API keys from different accounts/projects

---

## Testing Strategy

### Backend Tests

```bash
npm run test    # Run all tests (src/**/*.test.ts)
```

**Test Coverage:**
- Unit tests: AI service, RAG pipeline, sync reconciliation
- Integration tests: API endpoints with test database
- Mocks: Firebase Admin SDK, Gemini AI, Supabase

### Frontend Tests

```bash
npm run test    # Vitest + Testing Library
```

**Test Coverage:**
- Component tests: forms, buttons, error states
- Integration tests: auth flow, offline sync
- E2E tests: (recommended) Playwright for critical paths

### Manual Testing Checklist

- [ ] Phone authentication (SMS OTP)
- [ ] Farm registration flow
- [ ] Photo upload (< 5 MB, valid types)
- [ ] AI scan (various leaf conditions)
- [ ] Chat with citations
- [ ] Offline observation creation
- [ ] Sync when reconnected
- [ ] Expert case assignment
- [ ] Disaster report approval
- [ ] Excel export download

---

## Monitoring & Maintenance

### Health Checks

```bash
# API health probe
curl http://localhost:3000/api/health

# Database connection
curl http://localhost:3000/api/v1/farm  # Requires auth
```

### Logging Strategy

```typescript
// Structured logging (use winston or pino in production)
logger.info('AI scan processed', {
  userId: req.user.id,
  scanId: scan.id,
  diagnosis: scan.diagnosis,
  confidence: scan.confidence,
  latencyMs: performance.now() - startTime
});
```

**Log Locations:**
- **Development:** Console
- **Production:** Vercel Logs dashboard or external service (Datadog, LogRocket)

### Metrics to Monitor

- **API:** Request rate, error rate (by endpoint), p95 latency
- **AI:** Quota usage, model failure rate, average confidence score
- **Database:** Query time, connection pool saturation
- **Offline Sync:** Queue size, sync success rate, orphaned records

### Backup & Disaster Recovery

**Automated Backups (Supabase):**
- Daily full database backup (retained 7 days)
- Point-in-time recovery (last 24 hours)

**Manual Backup:**
```bash
# Export database
pg_dump -h db.project.supabase.co -U postgres -d postgres > backup.sql

# Export storage bucket
# Use Supabase dashboard: Storage → Download all files
```

**Recovery Plan:**
1. Restore database from backup
2. Re-upload knowledge documents (triggers re-embedding)
3. Verify API health
4. Test farmer login → scan → chat flow

---

## Future Enhancements (Roadmap)

### Phase 2 (Post-Turnover)
- [ ] SMS notifications (Semaphore integration)
- [ ] Pest early warning system (predictive analytics)
- [ ] Market price integration (corn commodity prices)
- [ ] Cooperative/group features (shared best practices)

### Phase 3
- [ ] Mobile native apps (React Native or Flutter)
- [ ] Voice-based interaction (for low-literacy users)
- [ ] IoT sensor integration (soil moisture, weather stations)
- [ ] Blockchain-based crop certification

### Technical Debt
- [ ] Increase test coverage to 80%+
- [ ] Add end-to-end tests with Playwright
- [ ] Implement structured logging (Winston/Pino)
- [ ] Add APM (Datadog, New Relic)
- [ ] Database query performance audit
- [ ] Security penetration testing

---

## Known Limitations

1. **AI Accuracy:** Gemini Vision ~85% accuracy on corn diseases (based on limited testing). Requires technician review for critical cases.

2. **Offline Limitations:** 
   - AI scans require internet (models too large for local inference)
   - Photos must upload before sync completes
   - IndexedDB storage limited to ~50 MB (browser-dependent)

3. **Language Support:** Currently Filipino/Tagalog only. Ilocano and other regional languages planned.

4. **GPS Accuracy:** Farm locations depend on device GPS (can be inaccurate in dense tree cover).

5. **Photo Quality:** AI diagnosis quality varies with photo lighting, angle, and resolution. Users may need guidance.

6. **Quota Limits:** Gemini API has daily quotas. Multiple API keys required for scaling.

7. **Browser Support:** Service Workers require HTTPS (not available on HTTP localhost in some browsers).

---

## Third-Party Dependencies

### Critical Services
- **Firebase:** Authentication, Cloud Messaging (push notifications)
- **Supabase:** PostgreSQL hosting, file storage
- **Google Gemini AI:** Vision API, text generation, embeddings
- **Vercel:** (Optional) Hosting platform

### License Compliance
- All npm dependencies are MIT, Apache 2.0, or BSD licensed
- No GPL-licensed dependencies (would require source disclosure)
- Full license audit: See `backend/package.json` and `frontend/package.json`

### Vendor Lock-In Mitigation
- **Database:** Standard PostgreSQL (portable to AWS RDS, GCP Cloud SQL)
- **Storage:** S3-compatible API (can migrate to AWS S3, MinIO)
- **Auth:** Firebase SDK abstraction layer (can swap with custom auth)
- **AI:** Gemini API wrapped in service layer (can add OpenAI fallback)

---

## Technical Support & Handover

### Documentation Inventory
- [x] README with installation guide (`TURNOVER-README.md`)
- [x] Technical overview (this document)
- [x] API integration guide (`FRONTEND_INTEGRATION_GUIDE.md`)
- [x] System flowchart (`flowchart.md`)
- [x] Database schema (`backend/prisma/schema.prisma`)
- [x] Environment variable examples (`.env.example`)

### Source Code Access
- **Repository:** [Provide Git URL]
- **Branches:** `main` (production-ready), `development` (active work)
- **Commits:** Atomic commits with descriptive messages
- **Code Comments:** Inline documentation for complex logic

### Knowledge Transfer Sessions (Recommended)
1. **Session 1: Architecture Overview** (2 hours)
   - System walkthrough, component interaction
   - Data flow diagrams, API structure
   
2. **Session 2: Development Setup** (2 hours)
   - Local installation, troubleshooting
   - Running tests, using Prisma Studio
   
3. **Session 3: AI Subsystem Deep Dive** (2 hours)
   - RAG pipeline, vector search
   - Prompt engineering, grounding logic
   
4. **Session 4: Deployment & Operations** (2 hours)
   - Production deployment checklist
   - Monitoring, logging, incident response

### Developer Contacts
- **Team Lead:** [Name, Email, Phone]
- **Backend Developer:** [Name, Email]
- **Frontend Developer:** [Name, Email]
- **AI Engineer:** [Name, Email]

---

## Conclusion

TarabayMais represents a comprehensive solution to digital agriculture challenges in rural Philippines. The system balances cutting-edge AI capabilities with practical considerations for low-connectivity, low-literacy users.

**Key Technical Achievements:**
1. **Offline-First Architecture:** Farmers can work without internet
2. **AI-Powered Diagnostics:** Instant plant health feedback
3. **Context-Aware Guidance:** Personalized advice grounded in official sources
4. **Scalable Infrastructure:** Serverless backend, managed services
5. **Security-First Design:** Role-based access, audit trails, rate limiting

**Sustainability:**
- **Open Architecture:** PostgreSQL, standard APIs (portable)
- **Documented Codebase:** TypeScript interfaces, inline comments
- **Automated Testing:** Unit and integration tests for core logic
- **Monitoring Ready:** Health checks, structured logging hooks

The system is production-ready and can be extended with additional features (SMS, IoT sensors, market prices) as the program grows.

---

**Document Version:** 1.0  
**Last Updated:** February 2027  
**Classification:** Technical Reference for PA-ISD
