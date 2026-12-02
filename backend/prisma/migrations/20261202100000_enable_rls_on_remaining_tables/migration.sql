-- Block access through Supabase's public Data API, as on every other table.
-- No policies are needed: only the backend reads these tables, and its database
-- role is not limited by row-level security.
ALTER TABLE "announcements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "case_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "case_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "chat_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
