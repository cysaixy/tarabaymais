-- B3: a database built only from the earlier migrations was missing things
-- that schema.prisma (and so the app) expects, so a fresh install could not
-- run: every signed-in request failed on users.password_hash.
--
-- The production database already has all of these (they were applied
-- outside the migrations; checked read-only on 2026-12-20), so every
-- statement only acts when its change is missing and does nothing there.
-- plant_scans.raw_result stays json, as in production (schema.prisma says
-- @db.Json).

-- Legacy column, still in schema.prisma. Migration 20260909154739 dropped it.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_hash" VARCHAR(255);

-- Photos attached to a damage report.
ALTER TABLE "disaster_reports" ADD COLUMN IF NOT EXISTS "photo_urls" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- The ACTION case status, in its schema.prisma position.
ALTER TYPE "case_status" ADD VALUE IF NOT EXISTS 'action' BEFORE 'resolved';

-- Declared in schema.prisma as @@index([scanId]).
CREATE INDEX IF NOT EXISTS "idx_observations_scan_id" ON "observations"("scan_id");
