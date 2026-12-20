import { createClient, SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { storageConfigured, storageNotConfigured } from "../lib/features";

dotenv.config();

// Never log any part of the service-role key: it bypasses row-level security.

let client: SupabaseClient | undefined;

/**
 * The Supabase client (service_role key: server-only, bypasses RLS; never
 * expose it to the frontend). A real server can't start without the keys
 * (config/env.ts). In development they may be missing: then this throws a
 * 503 that names the missing setting, and only photo and document uploads stop.
 */
export function getSupabase(): SupabaseClient {
  if (!storageConfigured()) throw storageNotConfigured();
  client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  return client;
}
