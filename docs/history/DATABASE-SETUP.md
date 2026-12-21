# TarabayMais - Database Setup Guide

> **Provincial Government of Cagayan - Digital Innovation Challenge 2026**

## Overview

TarabayMais uses **PostgreSQL 15+** with the **pgvector extension** for vector similarity search. The database can be hosted on:
- Local PostgreSQL installation
- Supabase (recommended for production)
- AWS RDS, GCP Cloud SQL, or Azure Database for PostgreSQL

---

## Database Schema

### Entity Relationship Diagram

```
┌──────────────┐
│    users     │
├──────────────┤
│ id (PK)      │◄─────────┐
│ firstName    │          │
│ lastName     │          │
│ phone        │          │
│ role         │          │
│ fcmToken     │          │
└──────┬───────┘          │
       │ 1                │
       │                  │
       │ 1                │
       ▼                  │
┌──────────────┐          │
│farmer_profiles│         │
├──────────────┤          │
│ id (PK)      │          │
│ userId (FK)  │          │
│ rsbsaNumber  │          │
└──────────────┘          │
       │                  │
       │ 1                │
       │                  │
       │                  │
       ▼ many             │
┌──────────────┐          │
│    farms     │          │
├──────────────┤          │
│ id (PK)      │          │
│ farmerId (FK)│──────────┘
│ name         │
│ municipality │
│ barangay     │
│ areaHectares │
│ latitude     │
│ longitude    │
└──────┬───────┘
       │ 1
       │
       │
       ▼ many
┌──────────────┐
│ crop_cycles  │
├──────────────┤
│ id (PK)      │◄──────────┐
│ farmId (FK)  │           │
│ cropType     │           │
│ variety      │           │
│ plantingDate │           │
│ status       │           │
└──────┬───────┘           │
       │ 1                 │
       ├─────────┐         │
       ▼ many    │         │
┌──────────────┐ │         │
│crop_activities│ │         │
├──────────────┤ │         │
│ id (PK)      │ │         │
│ cropCycleId  │─┘         │
│ activityType │           │
│ description  │           │
│ costAmount   │           │
└──────────────┘           │
       │                   │
       │                   │
       ▼ many              │
┌──────────────┐           │
│observations  │           │
├──────────────┤           │
│ id (PK)      │           │
│ cropCycleId  │───────────┘
│ farmerId     │
│ title        │
│ description  │
│ imageUrl     │
│ aiDiagnosis  │
│ severity     │
└──────┬───────┘
       │ 1
       │
       ▼ 1
┌──────────────┐
│expert_requests│
├──────────────┤
│ id (PK)      │
│ observationId│
│ assignedTech │
│ status       │
│ recommendation│
└──────────────┘


┌──────────────────┐
│ knowledge_chunks │
├──────────────────┤
│ id (PK)          │
│ title            │
│ source           │
│ category         │
│ content          │
│ embedding        │  ← pgvector (768 dimensions)
│ documentId       │
│ chunkIndex       │
└──────────────────┘
```

---

## Installation Steps

### Option 1: Supabase (Recommended for Production)

1. **Create Supabase Project**
   - Visit [supabase.com](https://supabase.com)
   - Create new project
   - Note: Project URL, Anon key, Service role key

2. **Enable pgvector Extension**
   - Go to: Database → Extensions
   - Search for "vector"
   - Enable the extension

3. **Get Connection String**
   - Go to: Project Settings → Database
   - Copy the "Connection string" (transaction pooler, port 6543)
   - Also copy the "Direct connection" string (port 5432, for migrations)

4. **Update Backend .env**
   ```bash
   DATABASE_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true"
   DIRECT_URL="postgresql://postgres.[PROJECT-REF]:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres"
   ```

5. **Run Migrations**
   ```bash
   cd backend
   npm run db:baseline
   npm run db:migrate:deploy
   ```

### Option 2: Local PostgreSQL

1. **Install PostgreSQL 15+**
   
   **Ubuntu/Debian:**
   ```bash
   sudo apt update
   sudo apt install postgresql-15 postgresql-contrib-15
   ```

   **macOS (Homebrew):**
   ```bash
   brew install postgresql@15
   brew services start postgresql@15
   ```

   **Windows:**
   - Download installer from [postgresql.org](https://www.postgresql.org/download/windows/)
   - Run installer, note the password you set

2. **Install pgvector Extension**

   **Ubuntu/Debian:**
   ```bash
   sudo apt install postgresql-15-pgvector
   ```

   **macOS (Homebrew):**
   ```bash
   brew install pgvector
   ```

   **From Source (all platforms):**
   ```bash
   git clone https://github.com/pgvector/pgvector.git
   cd pgvector
   make
   sudo make install  # or: make install  (Windows)
   ```

3. **Create Database**
   ```bash
   # Connect to PostgreSQL
   psql -U postgres

   # Create database
   CREATE DATABASE "tarabay-mais-db";

   # Connect to new database
   \c tarabay-mais-db

   # Enable pgvector extension
   CREATE EXTENSION vector;

   # Verify extension
   SELECT * FROM pg_extension WHERE extname = 'vector';

   # Exit
   \q
   ```

4. **Update Backend .env**
   ```bash
   DATABASE_URL="postgresql://postgres:your-password@localhost:5432/tarabay-mais-db?schema=public"
   ```

5. **Run Migrations**
   ```bash
   cd backend
   npm run db:baseline        # Linux/Mac
   # or
   npm run db:baseline:win    # Windows PowerShell

   npm run db:migrate:deploy
   ```

---

## Database Schema Details

### Core Tables

#### users
Stores all user accounts (farmers, technicians, officers).

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(128) | Firebase UID (primary key) |
| `firstName` | VARCHAR(100) | User's first name |
| `lastName` | VARCHAR(100) | User's last name |
| `phone` | VARCHAR(30) | Phone number (unique) |
| `role` | ENUM | FARMER, TECHNICIAN, or OFFICER |
| `fcmToken` | VARCHAR(255) | Firebase Cloud Messaging token for push notifications |
| `municipality` | VARCHAR(100) | For technicians/officers: jurisdiction |
| `isActive` | BOOLEAN | Inactive after 6 months no login |
| `isSuspended` | BOOLEAN | Manually blocked by officer |
| `lastActiveAt` | TIMESTAMPTZ | Last authenticated request (hourly refresh) |
| `createdAt` | TIMESTAMPTZ | Account creation timestamp |

**Indexes:**
- `idx_users_is_active_last_active_at` on `(isActive, lastActiveAt)` for activity monitoring

#### farmer_profiles
One-to-one with users (only for FARMER role).

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `userId` | VARCHAR(128) | Foreign key to users (unique) |
| `rsbsaNumber` | VARCHAR(50) | Registry System for Basic Sectors in Agriculture number |
| `preferredLanguage` | VARCHAR(20) | "filipino" (default), future: "ilocano" |
| `rsbsaVerified` | BOOLEAN | Verified by officer |
| `rsbsaVerifiedAt` | TIMESTAMPTZ | Verification timestamp |
| `createdAt` | TIMESTAMPTZ | Profile creation timestamp |

#### farms
Farmer's agricultural land parcels.

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `farmerId` | VARCHAR(128) | Foreign key to users |
| `name` | VARCHAR(150) | Farm name (e.g., "Sitio Malaya Cornfield") |
| `municipality` | VARCHAR(100) | Municipality name |
| `barangay` | VARCHAR(100) | Barangay name |
| `areaHectares` | DECIMAL(10,2) | Total farm area |
| `latitude` | DECIMAL(9,6) | GPS latitude |
| `longitude` | DECIMAL(9,6) | GPS longitude |
| `createdAt` | TIMESTAMPTZ | Farm registration timestamp |
| `updatedAt` | TIMESTAMPTZ | Last update timestamp |

**Indexes:**
- `idx_farms_farmer_id_created_at_desc` on `(farmerId, createdAt DESC)` for fast farmer farm lists

**Business Rule:** Sum of active crop cycle areas cannot exceed `areaHectares`.

#### crop_cycles
Active or historical crop planting cycles.

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `farmId` | VARCHAR(64) | Foreign key to farms |
| `cropType` | VARCHAR(50) | Always "corn" for now |
| `variety` | VARCHAR(100) | Corn variety (e.g., "IPB Var 6") |
| `plantingDate` | DATE | Date seeds were planted |
| `expectedHarvestDate` | DATE | Estimated harvest date |
| `areaHectares` | DECIMAL(10,2) | Area planted for this cycle |
| `status` | ENUM | ACTIVE, HARVESTED, FAILED, CANCELLED |
| `harvestedAt` | DATE | Actual harvest date (when status = HARVESTED) |
| `yieldKg` | DECIMAL(12,2) | Total yield in kilograms |
| `pricePerKg` | DECIMAL(10,2) | Sale price per kilogram |
| `createdAt` | TIMESTAMPTZ | Crop cycle creation timestamp |
| `updatedAt` | TIMESTAMPTZ | Last update timestamp |

**Indexes:**
- `idx_crop_cycles_farm_id_planting_date_desc` on `(farmId, plantingDate DESC)`
- `idx_crop_cycles_farm_id_status` on `(farmId, status)` for active cycle queries

#### crop_activities
Farm work activities (planting, fertilizing, pest control, etc.).

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `cropCycleId` | VARCHAR(64) | Foreign key to crop_cycles |
| `activityType` | ENUM | PREPARATION, PLANTING, FERTILIZER, PEST_CONTROL, IRRIGATION, HARVEST, OTHER |
| `description` | TEXT | Activity details |
| `costAmount` | DECIMAL(10,2) | Cost in Philippine Pesos (optional) |
| `performedAt` | DATE | Date activity was performed |
| `createdAt` | TIMESTAMPTZ | Record creation timestamp |

**Indexes:**
- `idx_crop_activities_crop_cycle_id_performed_at_desc` on `(cropCycleId, performedAt DESC)`

#### observations
Farmer-reported crop observations (pests, diseases, issues).

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `cropCycleId` | VARCHAR(64) | Foreign key to crop_cycles |
| `farmerId` | VARCHAR(128) | Foreign key to users |
| `title` | VARCHAR(150) | Observation title |
| `description` | TEXT | Detailed description |
| `imageUrl` | VARCHAR(500) | Photo URL (Supabase storage) |
| `aiDiagnosis` | JSON | AI scan result (if scanned) |
| `severity` | ENUM | LOW, MEDIUM, HIGH, CRITICAL |
| `scanId` | VARCHAR(64) | Foreign key to plant_scans (optional, unique) |
| `idempotencyKey` | VARCHAR(128) | Offline sync deduplication key (unique) |
| `createdAt` | TIMESTAMPTZ | Observation timestamp |

**Indexes:**
- `idx_observations_crop_cycle_id_created_at_desc` on `(cropCycleId, createdAt DESC)`
- `idx_observations_severity_created_at_desc` on `(severity, createdAt DESC)` for case prioritization
- `idx_observations_farmer_id` on `(farmerId)`

**Auto-Escalation Rule:** Observations with `severity = HIGH or CRITICAL` automatically create an `expert_request`.

### AI Tables

#### plant_scans
AI-powered plant health scan results.

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `cropCycleId` | VARCHAR(64) | Foreign key to crop_cycles (optional) |
| `farmerId` | VARCHAR(128) | Foreign key to users |
| `rawResult` | JSON | Full Gemini Vision API response |
| `diagnosis` | VARCHAR(255) | Disease/pest name or "HEALTHY" |
| `confidence` | DECIMAL(5,4) | Confidence score (0.0 to 1.0) |
| `severity` | ENUM | LOW, MEDIUM, HIGH, CRITICAL (optional) |
| `verdict` | ENUM | HEALTHY, FLAGGED |
| `scanId` | VARCHAR(64) | External scan ID (optional, unique) |
| `reviewStatus` | ENUM | CONFIRMED, CORRECTED (technician review) |
| `correctedDiagnosis` | VARCHAR(255) | Technician's correction if AI was wrong |
| `reviewNote` | TEXT | Technician's explanation |
| `reviewedById` | VARCHAR(128) | Foreign key to users (technician) |
| `reviewedAt` | TIMESTAMPTZ | Review timestamp |
| `createdAt` | TIMESTAMPTZ | Scan timestamp |

**Indexes:**
- `idx_plant_scans_created_at_desc` on `(createdAt DESC)`
- `idx_plant_scans_verdict_created_at_desc` on `(verdict, createdAt DESC)`

**Purpose:** Quality control for AI accuracy. Technicians review flagged scans.

#### knowledge_chunks
RAG knowledge base chunks with vector embeddings.

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `title` | VARCHAR(255) | Document/section title |
| `source` | VARCHAR(255) | Source agency/document name |
| `category` | VARCHAR(100) | Category (e.g., "pest_management", "fertilization") |
| `content` | TEXT | Text chunk content (500-800 tokens) |
| `embedding` | vector(768) | pgvector embedding from text-embedding-004 |
| `documentId` | VARCHAR(64) | Foreign key to knowledge_documents (optional) |
| `chunkIndex` | INT | Chunk number within document |
| `section` | TEXT | Document section/heading |
| `metadata` | JSON | Additional metadata (page numbers, year, URL) |
| `createdAt` | TIMESTAMPTZ | Chunk creation timestamp |

**Indexes:**
- `idx_knowledge_chunks_embedding_hnsw` HNSW index on `embedding` for fast similarity search

**Vector Search Query Example:**
```sql
SELECT id, title, source, content, metadata,
       1 - (embedding <=> $1::vector) AS similarity
FROM knowledge_chunks
ORDER BY embedding <=> $1::vector
LIMIT 5;
```

Where `$1` is the query embedding (768-dim vector).

#### knowledge_documents
Uploaded documents for the knowledge base (processing job tracker).

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `title` | VARCHAR(255) | Document title |
| `sourceAgency` | VARCHAR(255) | Source agency (e.g., "DA Region II") |
| `docType` | VARCHAR(50) | GUIDE, ADVISORY, RESEARCH, POLICY, OTHER |
| `sourceUrl` | VARCHAR(500) | Original URL (optional) |
| `publishedAt` | DATE | Publication date (optional) |
| `fileUrl` | VARCHAR(500) | Supabase storage path |
| `fileName` | VARCHAR(255) | Original filename |
| `mimeType` | VARCHAR(100) | File MIME type (application/pdf, etc.) |
| `fileSize` | INT | File size in bytes |
| `contentHash` | VARCHAR(64) | SHA-256 hash (prevents duplicate uploads, unique) |
| `status` | ENUM | PENDING, PROCESSING, REVIEW, ACTIVE, FAILED |
| `stage` | VARCHAR(20) | EXTRACTING, CLEANING, ENRICHING, EMBEDDING |
| `attempts` | INT | Processing retry count |
| `error` | TEXT | Error message if status = FAILED |
| `uploadedBy` | VARCHAR(128) | Foreign key to users (officer) |
| `createdAt` | TIMESTAMPTZ | Upload timestamp |
| `updatedAt` | TIMESTAMPTZ | Last processing update |

**Indexes:**
- `idx_knowledge_documents_status_created_at` on `(status, createdAt)`

**Processing Queue:** Documents with `status = PENDING` are picked up by background worker.

#### chat_messages
AI chat history (Maisy assistant conversations).

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `userId` | VARCHAR(128) | Foreign key to users |
| `cropCycleId` | VARCHAR(64) | Foreign key to crop_cycles (optional, for context) |
| `role` | VARCHAR(16) | "user" or "assistant" |
| `content` | TEXT | Message text |
| `sources` | JSON | RAG sources (for assistant messages) |
| `reviewStatus` | ENUM | CONFIRMED, CORRECTED (technician review) |
| `reviewNote` | TEXT | Technician's correction/note |
| `reviewedById` | VARCHAR(128) | Foreign key to users (technician) |
| `reviewedAt` | TIMESTAMPTZ | Review timestamp |
| `createdAt` | TIMESTAMPTZ | Message timestamp |

**Indexes:**
- `idx_chat_messages_user_cycle` on `(userId, cropCycleId, createdAt)`
- `idx_chat_messages_role_review_created` on `(role, reviewStatus, createdAt)` for quality monitoring

**Purpose:** Persistent chat history (survives app reinstalls), quality control for AI answers.

### Case Management Tables

#### expert_requests
Cases where high-severity observations require technician assistance.

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `observationId` | VARCHAR(64) | Foreign key to observations (unique, 1:1) |
| `assignedTechnicianId` | VARCHAR(128) | Foreign key to users (technician, optional) |
| `status` | ENUM | SUBMITTED, UNDER_REVIEW, INSPECTED, ACTION, RESOLVED, REJECTED |
| `firstResponseAt` | TIMESTAMPTZ | First technician response timestamp (SLA tracking) |
| `resolvedAt` | TIMESTAMPTZ | Resolution timestamp |
| `recommendation` | TEXT | Technician's treatment recommendation |
| `rejectionReason` | TEXT | Reason if status = REJECTED |
| `createdAt` | TIMESTAMPTZ | Case creation timestamp |
| `updatedAt` | TIMESTAMPTZ | Last update timestamp |

**Indexes:**
- `idx_expert_requests_status_created_at_desc` on `(status, createdAt DESC)` for case dashboard
- `idx_expert_requests_first_response_at` on `(firstResponseAt)` for SLA reports

**Auto-Creation Trigger:** Created automatically when observation.severity = HIGH or CRITICAL.

#### disaster_reports
Farmer-reported disaster damage claims (typhoons, floods, droughts).

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `farmId` | VARCHAR(64) | Foreign key to farms |
| `disasterType` | VARCHAR(50) | TYPHOON, FLOOD, DROUGHT, etc. |
| `damagePercentage` | DECIMAL(5,2) | Estimated crop damage (0.00 to 100.00) |
| `estimatedLoss` | DECIMAL(12,2) | Estimated financial loss (PHP) |
| `status` | ENUM | SUBMITTED, UNDER_REVIEW, INSPECTED, ACTION, RESOLVED, REJECTED |
| `verifiedById` | VARCHAR(128) | Foreign key to users (officer) |
| `notes` | TEXT | Additional details |
| `rejectionReason` | TEXT | Reason if status = REJECTED |
| `photoUrls` | TEXT[] | Array of damage photo URLs |
| `createdAt` | TIMESTAMPTZ | Report submission timestamp |
| `updatedAt` | TIMESTAMPTZ | Last update timestamp |

**Indexes:**
- `idx_disaster_reports_created_at_desc` on `(createdAt DESC)`
- `idx_disaster_reports_farm_id` on `(farmId)`

#### case_events
Audit trail for all case status changes.

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `caseType` | ENUM | EXPERT_REQUEST, DISASTER_REPORT |
| `caseId` | VARCHAR(64) | ID of expert_request or disaster_report |
| `actorId` | VARCHAR(128) | Foreign key to users (who made the change) |
| `action` | VARCHAR(50) | STATUS_CHANGE, ASSIGNED, RESOLVED, REJECTED, etc. |
| `fromStatus` | ENUM | Previous status (optional) |
| `toStatus` | ENUM | New status (optional) |
| `note` | TEXT | Event note/comment |
| `createdAt` | TIMESTAMPTZ | Event timestamp |

**Indexes:**
- `idx_case_events_case` on `(caseType, caseId, createdAt)` for audit log

**Purpose:** Accountability, compliance, audit trail for disaster claims.

#### case_messages
Two-way messaging between farmer and staff on a case.

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `caseType` | ENUM | EXPERT_REQUEST, DISASTER_REPORT |
| `caseId` | VARCHAR(64) | ID of expert_request or disaster_report |
| `senderId` | VARCHAR(128) | Foreign key to users |
| `body` | TEXT | Message text |
| `photoUrls` | TEXT[] | Array of attached photo URLs |
| `createdAt` | TIMESTAMPTZ | Message timestamp |

**Indexes:**
- `idx_case_messages_case` on `(caseType, caseId, createdAt)`

### Notification Tables

#### notifications
In-app notification inbox (also sent via FCM push).

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `userId` | VARCHAR(128) | Foreign key to users |
| `type` | VARCHAR(50) | EXPERT_DISPATCH, CASE_RESOLVED, ANNOUNCEMENT, etc. |
| `title` | VARCHAR(200) | Notification title |
| `body` | TEXT | Notification message |
| `data` | JSON | Additional payload (caseId, observationId, etc.) |
| `readAt` | TIMESTAMPTZ | Mark as read timestamp (null = unread) |
| `createdAt` | TIMESTAMPTZ | Notification timestamp |

**Indexes:**
- `idx_notifications_user_created` on `(userId, createdAt DESC)` for inbox queries

#### announcements
Broadcast messages from DA/LGU staff to farmers (by municipality/barangay).

| Column | Type | Description |
|--------|------|-------------|
| `id` | VARCHAR(64) | UUID primary key |
| `authorId` | VARCHAR(128) | Foreign key to users (officer/technician) |
| `title` | VARCHAR(200) | Announcement title |
| `body` | TEXT | Announcement message |
| `municipality` | VARCHAR(100) | Target municipality (null = province-wide) |
| `barangay` | VARCHAR(100) | Target barangay (null = all barangays) |
| `sendSms` | BOOLEAN | Also send via SMS (if Semaphore configured) |
| `createdAt` | TIMESTAMPTZ | Announcement timestamp |

**Indexes:**
- `idx_announcements_created` on `(createdAt DESC)`

---

## Database Migrations

### Migration Files Location
```
backend/prisma/migrations/
├── 20250101000000_initial_schema/
│   └── migration.sql
├── 20250115000000_add_scan_review/
│   └── migration.sql
└── migration_lock.toml
```

### Running Migrations

**Development (auto-generate migration):**
```bash
# After changing schema.prisma
npx prisma migrate dev --name describe_your_change
```

**Production (apply pending migrations):**
```bash
npm run db:migrate:deploy
```

**Baseline (first-time setup):**
```bash
npm run db:baseline        # Linux/Mac
npm run db:baseline:win    # Windows
```

This marks existing migrations as applied without running them (for migrating from an existing database).

### Rollback Strategy

Prisma does not support automatic rollback. Manual rollback:

1. **Identify last applied migration:**
   ```sql
   SELECT * FROM _prisma_migrations ORDER BY finished_at DESC LIMIT 1;
   ```

2. **Manually write rollback SQL** (reverse the migration):
   ```sql
   -- Example: rollback add_scan_review migration
   ALTER TABLE plant_scans DROP COLUMN review_status;
   ALTER TABLE plant_scans DROP COLUMN corrected_diagnosis;
   -- ... (undo all changes from the migration)
   ```

3. **Mark migration as rolled back:**
   ```sql
   DELETE FROM _prisma_migrations WHERE migration_name = '20250115000000_add_scan_review';
   ```

4. **Re-run corrected migration:**
   ```bash
   npx prisma migrate deploy
   ```

---

## Backup & Restore

### Automated Backups (Supabase)

Supabase provides:
- **Daily backups** (retained 7 days on free plan)
- **Point-in-time recovery** (last 24 hours)

**Restore from backup:**
1. Supabase Dashboard → Database → Backups
2. Select backup → Restore

### Manual Backup

**Export entire database:**
```bash
pg_dump -h localhost -U postgres -d tarabay-mais-db -F c -f backup_$(date +%Y%m%d).dump
```

**Export specific table:**
```bash
pg_dump -h localhost -U postgres -d tarabay-mais-db -t knowledge_chunks -F c -f knowledge_chunks_backup.dump
```

**Restore from backup:**
```bash
pg_restore -h localhost -U postgres -d tarabay-mais-db -c backup_20270217.dump
```

### Export Knowledge Base (Vector Embeddings)

**Export chunks to JSON:**
```bash
psql -d tarabay-mais-db -t -A -F"," -c "COPY (SELECT id, title, source, content, metadata FROM knowledge_chunks) TO STDOUT WITH CSV HEADER" > knowledge_base.csv
```

**Re-embed after restore:**
If embeddings are lost, trigger re-embedding:
```sql
-- Mark all documents for re-processing
UPDATE knowledge_documents SET status = 'PENDING', attempts = 0;
```

Then restart the backend server (processing worker will re-embed).

---

## Performance Tuning

### Query Optimization Tips

1. **Always use indexes for WHERE clauses:**
   ```sql
   -- Good (uses index)
   SELECT * FROM observations WHERE farmer_id = 'user-123' ORDER BY created_at DESC LIMIT 20;

   -- Bad (full table scan)
   SELECT * FROM observations WHERE LOWER(title) = 'yellowing';
   ```

2. **Use EXPLAIN ANALYZE for slow queries:**
   ```sql
   EXPLAIN ANALYZE
   SELECT * FROM crop_cycles WHERE farm_id = 'farm-456' AND status = 'ACTIVE';
   ```

3. **Paginate large result sets:**
   ```sql
   SELECT * FROM observations ORDER BY created_at DESC LIMIT 20 OFFSET 40;
   ```

### pgvector Performance

**HNSW Index Parameters:**
```sql
CREATE INDEX ON knowledge_chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
```

- `m = 16`: Number of connections per layer (default, good for most cases)
- `ef_construction = 64`: Build quality (higher = better accuracy, slower build)

**Query Performance:**
```sql
-- Set search scope (trade-off: speed vs accuracy)
SET hnsw.ef_search = 100;  -- Default 40, higher = more accurate but slower

-- Similarity search (<=> is cosine distance operator)
SELECT id, 1 - (embedding <=> $1::vector) AS similarity
FROM knowledge_chunks
ORDER BY embedding <=> $1::vector
LIMIT 5;
```

**Expected Performance:**
- 10,000 chunks: ~50ms search time
- 100,000 chunks: ~100ms search time

### Connection Pooling

**Supabase (pgBouncer):**
- Use transaction mode pooler (port 6543) for API
- Use direct connection (port 5432) for migrations

**Local (Prisma):**
```bash
# .env
DATABASE_URL="postgresql://...?connection_limit=10&pool_timeout=20"
```

---

## Monitoring & Maintenance

### Database Health Checks

**Check active connections:**
```sql
SELECT count(*) FROM pg_stat_activity WHERE datname = 'tarabay-mais-db';
```

**Check table sizes:**
```sql
SELECT
  schemaname,
  tablename,
  pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
```

**Check index usage:**
```sql
SELECT
  schemaname,
  tablename,
  indexname,
  idx_scan AS index_scans
FROM pg_stat_user_indexes
ORDER BY idx_scan ASC;
```

If `idx_scan = 0`, the index is unused and can be dropped.

### Vacuum & Analyze

PostgreSQL auto-vacuum usually sufficient, but manual runs can help:

```sql
-- Reclaim space from deleted rows
VACUUM FULL knowledge_chunks;

-- Update table statistics for query planner
ANALYZE observations;
```

### Archive Old Data

**Archive completed crop cycles (older than 2 years):**
```sql
-- Create archive table
CREATE TABLE crop_cycles_archive (LIKE crop_cycles INCLUDING ALL);

-- Move old records
INSERT INTO crop_cycles_archive
SELECT * FROM crop_cycles
WHERE status IN ('HARVESTED', 'FAILED', 'CANCELLED')
  AND updated_at < NOW() - INTERVAL '2 years';

-- Delete from main table
DELETE FROM crop_cycles
WHERE id IN (SELECT id FROM crop_cycles_archive);
```

---

## Security Best Practices

1. **Never expose `DATABASE_URL` in client code**
   - Backend only
   - Use environment variables
   - Never commit to Git

2. **Use SSL connections in production**
   ```bash
   DATABASE_URL="postgresql://...?sslmode=require"
   ```

3. **Principle of least privilege**
   - Application user: only CRUD permissions
   - Migration user: schema modification permissions
   - Admin user: full access (use sparingly)

4. **Rotate credentials regularly**
   - Change database password every 90 days
   - Update `DATABASE_URL` in deployment

5. **Enable Supabase Row Level Security (RLS)** (optional, additional layer)
   - Define policies for direct database access
   - API already enforces permissions

---

## Troubleshooting

### Common Issues

**Error: `Extension "vector" not found`**
- Solution: Install pgvector (see Installation section above)

**Error: `Too many connections`**
- Solution: Increase `max_connections` in postgresql.conf or use connection pooling

**Error: `Embedding dimension mismatch`**
- Solution: Ensure all embeddings use 768 dimensions (text-embedding-004)
- Fix: Re-generate embeddings with correct model

**Error: `Migration already applied`**
- Solution: Run `npm run db:baseline` to mark as applied without executing

**Slow vector search (> 500ms)**
- Solution: Rebuild HNSW index with higher `ef_construction`:
  ```sql
  DROP INDEX idx_knowledge_chunks_embedding_hnsw;
  CREATE INDEX ON knowledge_chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 128);
  ```

---

## Support

For database issues:
- **Supabase:** [support.supabase.com](https://support.supabase.com)
- **pgvector:** [GitHub Issues](https://github.com/pgvector/pgvector/issues)
- **PostgreSQL:** [postgresql.org/support](https://www.postgresql.org/support/)

---

**Document Version:** 1.0  
**Last Updated:** February 2027
