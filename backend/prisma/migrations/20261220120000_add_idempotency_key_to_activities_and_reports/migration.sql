-- B2: the offline queue sends a retry key with every action, but crop
-- activities and damage reports had nowhere to store it, so a resent sync
-- saved them twice (and a damage report alerted the technician twice).
-- Same column as observations.idempotency_key. Nullable, so existing rows and
-- older clients are unaffected; IF NOT EXISTS keeps it safe to re-run.

ALTER TABLE "crop_activities" ADD COLUMN IF NOT EXISTS "idempotency_key" VARCHAR(128);
CREATE UNIQUE INDEX IF NOT EXISTS "crop_activities_idempotency_key_key" ON "crop_activities"("idempotency_key");

ALTER TABLE "disaster_reports" ADD COLUMN IF NOT EXISTS "idempotency_key" VARCHAR(128);
CREATE UNIQUE INDEX IF NOT EXISTS "disaster_reports_idempotency_key_key" ON "disaster_reports"("idempotency_key");
