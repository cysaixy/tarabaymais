/**
 * Turns on the pgvector extension the knowledge base needs. Migrations do this
 * too; this is for a database set up by hand.
 *
 *   npm run db:init
 *
 * From a dev machine, local databases only (ALLOW_REMOTE_DB=true to override).
 */
import "dotenv/config";
import { Client } from "pg";
import { assertLocalDatabase } from "../lib/localDatabase";

async function initDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.warn("⚠️ DATABASE_URL not set, skipping pgvector init.");
    return;
  }
  // From a dev machine only a local database; a deploy (NODE_ENV=production) may set up its own.
  assertLocalDatabase("initDb", { allowInProduction: true });

  const client = new Client({ connectionString });
  try {
    await client.connect();
    await client.query("CREATE EXTENSION IF NOT EXISTS vector;");
    console.log("✅ PostgreSQL 'vector' extension enabled successfully.");
  } catch (err: any) {
    console.warn("⚠️ Notice while enabling 'vector' extension:", err?.message || err);
  } finally {
    try {
      await client.end();
    } catch {
      // ignore
    }
  }
}

initDb();
