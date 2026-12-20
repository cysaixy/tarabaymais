/**
 * Runs before `prisma migrate deploy` on every start (see "prestart").
 *
 * The production database was created before Prisma tracked migrations, so its
 * first 11 migrations must be marked as applied without running them
 * ("baselining"). A new, empty database must NOT be baselined, or the base
 * tables are never created. This script checks first:
 *
 *   - empty database (no "users" table): skip; migrate deploy creates everything;
 *   - app tables present: mark any of the 11 not yet recorded as applied
 *     (the old bash script's behavior); already-recorded ones are left alone.
 *
 * If the database can't be reached, it warns and lets startup continue, like
 * the old script; migrate deploy then reports the real problem.
 *
 * `--check` (npm run db:baseline:check) only reports what it would do and
 * changes nothing, so it is safe to run against production.
 *
 * Plain Node with direct dependencies only, so it runs on Render, Windows and
 * Docker. Uses the same database URL as prisma.config.ts.
 */
require("dotenv").config();
const { spawnSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");

// The migrations that existed before history was tracked. Never add to this list.
const BASELINE = [
  "20260909152333_init",
  "20260909154739_use_firebase_uid_as_primary_key",
  "20260912070734_add_phase2_case_pipeline",
  "20260913135112_add_ai_diagnosis_to_observations",
  "20260913154500_enable_pgvector_extension",
  "20260913154600_add_vector_table_for_rag",
  "20261022000000_add_idempotency_key_to_observation",
  "20261023142400_verify_indexes",
  "20261023220758_add_performance_indexes",
  "20261025000000_add_plant_scan_and_response_tracking",
  "20261028000500_formalize_farm_names",
];

// --check: report what would be marked, change nothing (safe on any database).
const CHECK_ONLY = process.argv.includes("--check");

async function main() {
  // An empty DIRECT_URL= line counts as unset, like in prisma.config.ts.
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) {
    console.error("❌ DATABASE_URL is not set.");
    process.exit(1);
  }
  let schema = "public";
  try {
    schema = new URL(url).searchParams.get("schema") || "public";
  } catch {
    // Unusual URL: Prisma's default schema.
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

  let recorded;
  try {
    const [tables] = await prisma.$queryRawUnsafe(
      "SELECT to_regclass($1)::text AS users, to_regclass($2)::text AS history",
      `"${schema}".users`,
      `"${schema}"._prisma_migrations`,
    );
    if (!tables.users) {
      console.log("Empty database: no baseline needed; migrate deploy will create the schema.");
      return;
    }
    const rows = tables.history
      ? await prisma.$queryRawUnsafe(
          `SELECT migration_name FROM "${schema}"._prisma_migrations WHERE rolled_back_at IS NULL`,
        )
      : [];
    recorded = new Set(rows.map((row) => row.migration_name));
  } catch (error) {
    // The old script never stopped startup here, so this doesn't either:
    // migrate deploy runs next and reports any real database problem.
    if (CHECK_ONLY) throw error;
    console.warn("⚠️ Could not check the migration history; skipping the baseline step:", error?.message ?? error);
    return;
  } finally {
    await prisma.$disconnect().catch(() => {});
  }

  const missing = BASELINE.filter((name) => !recorded.has(name));
  if (missing.length === 0) {
    console.log("Migration history is in place: no baseline needed.");
    return;
  }

  if (CHECK_ONLY) {
    console.log(`Check only: ${missing.length} old migration(s) would be marked as applied: ${missing.join(", ")}`);
    return;
  }
  console.log(`Existing database without full history: marking ${missing.length} old migration(s) as applied.`);
  for (const name of missing) {
    const result = spawnSync("npx", ["prisma", "migrate", "resolve", "--applied", name], {
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (result.status !== 0) {
      // Same as the old script: keep going; migrate deploy reports real problems.
      console.warn(`⚠️ Could not mark ${name} as applied; continuing.`);
    }
  }
}

main().catch((error) => {
  console.error("❌ Baseline check failed:", error?.message ?? error);
  process.exit(1);
});
