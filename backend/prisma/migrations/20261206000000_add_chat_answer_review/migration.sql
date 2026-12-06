-- Technicians check Maisy's chat answers (Tama / May mali). Only adds nullable
-- columns, so existing messages are unchanged.
ALTER TABLE "chat_messages"
  ADD COLUMN "review_status" "scan_review_status",
  ADD COLUMN "review_note" TEXT,
  ADD COLUMN "reviewed_by_id" VARCHAR(128),
  ADD COLUMN "reviewed_at" TIMESTAMPTZ;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_reviewed_by_id_fkey"
  FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "idx_chat_messages_role_review_created" ON "chat_messages"("role", "review_status", "created_at");
