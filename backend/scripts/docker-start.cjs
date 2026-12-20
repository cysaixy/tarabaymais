/**
 * Start-up for the Docker image (backend/Dockerfile):
 *   1. wait until the database accepts connections;
 *   2. apply the migrations (the same two steps as "npm start"'s prestart);
 *   3. when DEMO_SEED=true, load the demo data (dist/scripts/seedDemo.js,
 *      which refuses anything but NODE_ENV=development and a local or
 *      Docker database);
 *   4. start the API in this process, so it receives Docker's stop signal.
 * Written in Node rather than shell so Windows line endings can't break it.
 */
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { Client } = require("pg");

const root = path.join(__dirname, "..");
const WAIT_SECONDS = 120;

async function waitForDatabase() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");
  const deadline = Date.now() + WAIT_SECONDS * 1000;
  for (let attempt = 1; ; attempt++) {
    const client = new Client({ connectionString });
    try {
      await client.connect();
      await client.end();
      console.log("[Start] Database is ready.");
      return;
    } catch (error) {
      await client.end().catch(() => {});
      if (Date.now() > deadline) throw new Error(`Database not reachable after ${WAIT_SECONDS} s: ${error.message}`);
      console.log(`[Start] Waiting for the database (attempt ${attempt}): ${error.code || error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

function run(label, command, args) {
  console.log(`[Start] ${label}`);
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", shell: false });
  if (result.status !== 0) {
    console.error(`[Start] ${label} failed (exit ${result.status ?? result.signal}).`);
    process.exit(result.status || 1);
  }
}

(async () => {
  await waitForDatabase();
  run("Checking old migrations (baseline)", process.execPath, ["scripts/baseline-migrations.cjs"]);
  run("Applying migrations", process.execPath, [require.resolve("prisma/build/index.js", { paths: [root] }), "migrate", "deploy"]);
  if (process.env.DEMO_SEED === "true") {
    run("Loading the demo data", process.execPath, ["dist/scripts/seedDemo.js"]);
  }
  require(path.join(root, "dist", "server.js"));
})().catch((error) => {
  console.error("[Start] Could not start:", error.message);
  process.exit(1);
});
