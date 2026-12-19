-- B3: a database built only from the earlier migrations was missing five
-- things that schema.prisma (and so the app) expects, so a fresh install
-- could not run: every signed-in request failed on users.password_hash.
--
-- The production database already has these changes (they were applied
-- outside the migrations), so every statement only acts when its change is
-- missing and does nothing there.

-- Legacy column, still in schema.prisma. Migration 20260909154739 dropped it.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_hash" VARCHAR(255);

-- Photos attached to a damage report.
ALTER TABLE "disaster_reports" ADD COLUMN IF NOT EXISTS "photo_urls" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- The ACTION case status, in its schema.prisma position.
ALTER TYPE "case_status" ADD VALUE IF NOT EXISTS 'action' BEFORE 'resolved';

-- schema.prisma declares Json, which Prisma maps to jsonb. Converts existing
-- rows; skipped where the column is already jsonb.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'plant_scans'
      AND column_name = 'raw_result'
      AND data_type = 'json'
  ) THEN
    ALTER TABLE "plant_scans" ALTER COLUMN "raw_result" SET DATA TYPE JSONB USING "raw_result"::jsonb;
  END IF;
END $$;

-- Declared in schema.prisma as @@index([scanId]).
CREATE INDEX IF NOT EXISTS "idx_observations_scan_id" ON "observations"("scan_id");
