-- Enums
CREATE TYPE "case_type" AS ENUM ('expert_request', 'disaster_report');
CREATE TYPE "scan_review_status" AS ENUM ('confirmed', 'corrected');

-- Users: staff jurisdiction + suspension
ALTER TABLE "users"
  ADD COLUMN "municipality" VARCHAR(100),
  ADD COLUMN "is_suspended" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "suspended_reason" VARCHAR(255);

-- Farmer profiles: RSBSA verification
ALTER TABLE "farmer_profiles"
  ADD COLUMN "rsbsa_verified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "rsbsa_verified_at" TIMESTAMPTZ,
  ADD COLUMN "rsbsa_verified_by_id" VARCHAR(128);

-- Crop cycles: harvest yield and income
ALTER TABLE "crop_cycles"
  ADD COLUMN "harvested_at" DATE,
  ADD COLUMN "yield_kg" DECIMAL(12,2),
  ADD COLUMN "price_per_kg" DECIMAL(10,2);

-- Cases: rejection reason
ALTER TABLE "expert_requests" ADD COLUMN "rejection_reason" TEXT;
ALTER TABLE "disaster_reports" ADD COLUMN "rejection_reason" TEXT;

-- Plant scans: technician review of AI result
ALTER TABLE "plant_scans"
  ADD COLUMN "review_status" "scan_review_status",
  ADD COLUMN "corrected_diagnosis" VARCHAR(255),
  ADD COLUMN "review_note" TEXT,
  ADD COLUMN "reviewed_by_id" VARCHAR(128),
  ADD COLUMN "reviewed_at" TIMESTAMPTZ;
ALTER TABLE "plant_scans" ADD CONSTRAINT "plant_scans_reviewed_by_id_fkey"
  FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Case audit trail
CREATE TABLE "case_events" (
  "id" VARCHAR(64) NOT NULL,
  "case_type" "case_type" NOT NULL,
  "case_id" VARCHAR(64) NOT NULL,
  "actor_id" VARCHAR(128),
  "action" VARCHAR(50) NOT NULL,
  "from_status" "case_status",
  "to_status" "case_status",
  "note" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "case_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "idx_case_events_case" ON "case_events"("case_type", "case_id", "created_at");
ALTER TABLE "case_events" ADD CONSTRAINT "case_events_actor_id_fkey"
  FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Case conversation
CREATE TABLE "case_messages" (
  "id" VARCHAR(64) NOT NULL,
  "case_type" "case_type" NOT NULL,
  "case_id" VARCHAR(64) NOT NULL,
  "sender_id" VARCHAR(128) NOT NULL,
  "body" TEXT NOT NULL,
  "photo_urls" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "case_messages_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "idx_case_messages_case" ON "case_messages"("case_type", "case_id", "created_at");
ALTER TABLE "case_messages" ADD CONSTRAINT "case_messages_sender_id_fkey"
  FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AI chat history
CREATE TABLE "chat_messages" (
  "id" VARCHAR(64) NOT NULL,
  "user_id" VARCHAR(128) NOT NULL,
  "crop_cycle_id" VARCHAR(64),
  "role" VARCHAR(16) NOT NULL,
  "content" TEXT NOT NULL,
  "sources" JSONB,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "idx_chat_messages_user_cycle" ON "chat_messages"("user_id", "crop_cycle_id", "created_at");
CREATE INDEX "idx_chat_messages_user_role_created" ON "chat_messages"("user_id", "role", "created_at");
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Notification inbox
CREATE TABLE "notifications" (
  "id" VARCHAR(64) NOT NULL,
  "user_id" VARCHAR(128) NOT NULL,
  "type" VARCHAR(50) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "body" TEXT NOT NULL,
  "data" JSONB,
  "read_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "idx_notifications_user_created" ON "notifications"("user_id", "created_at" DESC);
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Announcements
CREATE TABLE "announcements" (
  "id" VARCHAR(64) NOT NULL,
  "author_id" VARCHAR(128) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "body" TEXT NOT NULL,
  "municipality" VARCHAR(100),
  "barangay" VARCHAR(100),
  "send_sms" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "idx_announcements_created" ON "announcements"("created_at" DESC);
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_author_id_fkey"
  FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
