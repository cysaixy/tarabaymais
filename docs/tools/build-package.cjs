#!/usr/bin/env node
/**
 * Builds the turnover package for PA-ISD in a NEW folder outside the source:
 *
 *   <Team>_TarabayMais/
 *     README.md               what is where, and how to start
 *     01_Source_Code/         the committed files: backend, frontend, docker, docs, Compose, .env.example
 *     02_Database/            copies: schema.prisma, migrations, schema.sql, optional demo dump
 *     03_Documentation/       System_Technical_Overview.pdf, System_Turnover_Form.pdf
 *
 *   node docs/tools/build-package.cjs [--team TeamTarabayMais] [--out <folder>]
 *        [--demo-dump <file.sql>] [--form <official form.pdf>]
 *        [--browser <path to Edge or Chrome>]
 *
 * --form copies a turnover certification PDF, unchanged, as
 * 03_Documentation/System_Turnover_Form.pdf: the official PGC form, blank or
 * with its header typed in. The signatures are added by hand. Without --form,
 * docs/System_Turnover_Form.md is used if it exists.
 *
 * It copies the files as committed at HEAD (git), so local changes, ignored
 * files (.env, node_modules, builds, logs, uploads) and .git never enter the
 * package. A second filter drops secret-looking files anyway, and the team's
 * internal files (docs/internal/, docs/tools/, AI-tool files). It never moves,
 * changes or deletes anything in the source folder, and refuses an output
 * folder that already has files in it. At the end it prints the folder tree and
 * the file count, scans the package for secrets and phone numbers, and exits
 * with code 1 if it finds a secret.
 */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { markdownToPdf } = require("./md-to-pdf.cjs");
const { scanFolder } = require("./scan-package.cjs");

const repo = path.resolve(__dirname, "..", "..");
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const k = args.indexOf(name);
  return k === -1 ? fallback : args[k + 1];
};
const team = opt("--team", "TeamTarabayMais");
const out = path.resolve(opt("--out", path.join(repo, "..", `${team}_TarabayMais`)));
const demoDump = opt("--demo-dump");
const formPdf = opt("--form");
const browser = opt("--browser");

const fail = (message) => {
  console.error(`✗ ${message}`);
  process.exit(1);
};
const git = (gitArgs, input) => {
  const r = spawnSync("git", gitArgs, { cwd: repo, input, maxBuffer: 512 * 1024 * 1024 });
  if (r.status !== 0) fail(`git ${gitArgs.join(" ")} failed: ${r.stderr}`);
  return r.stdout;
};

// ── Checks before writing anything ──────────────────────────────────────────
if (!/^[A-Za-z0-9_-]+$/.test(team)) fail(`Team name "${team}": use letters, digits, - or _ only.`);
const rel = path.relative(repo, out);
if (!rel.startsWith("..") && !path.isAbsolute(rel)) fail(`The output folder must be outside the source folder: ${out}`);
if (fs.existsSync(out) && fs.readdirSync(out).length > 0) {
  fail(`${out} already has files in it. Choose another --out folder, or empty it yourself first.`);
}
if (demoDump && !fs.existsSync(demoDump)) fail(`--demo-dump file not found: ${demoDump}`);
const dumpVersion = demoDump
  ? (fs.readFileSync(demoDump, "utf8").match(/Dumped by pg_dump version (\d+(?:\.\d+)?)/) || [])[1]
  : undefined;
if (demoDump && !dumpVersion) fail(`--demo-dump is not a plain pg_dump file: ${demoDump}`);
if (formPdf) {
  if (!fs.existsSync(formPdf)) fail(`--form file not found: ${formPdf}`);
  if (fs.readFileSync(formPdf).subarray(0, 5).toString("latin1") !== "%PDF-") fail(`--form is not a PDF: ${formPdf}`);
}

const commit = git(["rev-parse", "HEAD"]).toString().trim();
const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]).toString().trim();
const dirty = git(["status", "--porcelain", "--untracked-files=no"]).toString().trim();
if (dirty) console.warn("! Uncommitted changes are NOT in the package (it holds the committed files only).");

// ── Read the committed files ────────────────────────────────────────────────
const tree = git(["ls-tree", "-r", "-z", "--full-tree", "HEAD"])
  .toString()
  .split("\0")
  .filter(Boolean)
  .map((line) => {
    const [meta, file] = line.split("\t");
    const [mode, type, sha] = meta.split(" ");
    return { mode, type, sha, file };
  })
  .filter((e) => e.type === "blob" && e.mode !== "120000");

const EXCLUDE = [
  [/(^|\/)\.env(\.(?!example$)[^/]*)?$/, "environment file"],
  [/\.(pem|key|p12|pfx|jks)$/i, "key file"],
  [/(service-?account|adminsdk)[^/]*\.json$/i, "service account"],
  [/\.log$/i, "log"],
  [/(^|\/)(node_modules|dist|dev-dist|build|coverage|uploads|\.git)\//, "generated or private folder"],
  [/(^|\/)opencode\.json$/, "personal tool config"],
  // The team's turnover work log and packaging scripts; internal, never handed over.
  [/^docs\/internal\//, "internal working file"],
  [/^docs\/tools\//, "packaging script"],
  // An early sketch of the mascot; nothing in the app uses it.
  [/^frontend\/maisy-before-after\.png$/, "unused design sketch"],
  // AI coding-tool files: instructions and memory for the team's tools, not part
  // of the system. Git ignores them too; this keeps them out if one is committed.
  [/(^|\/)(AGENTS|CLAUDE|GEMINI)\.md$/, "AI tool instructions"],
  [/(^|\/)(\.agents|\.claude|\.windsurf|\.cursor|graphify-out)\//, "AI tool folder"],
];
const excluded = [];
const files = tree.filter((e) => {
  const hit = EXCLUDE.find(([re]) => re.test(e.file));
  if (hit) excluded.push(`${e.file} (${hit[1]})`);
  return !hit;
});

// Blob contents, in one git call.
const raw = git(["cat-file", "--batch"], files.map((f) => f.sha).join("\n") + "\n");
let pos = 0;
for (const f of files) {
  const nl = raw.indexOf(0x0a, pos);
  const [sha, type, size] = raw.subarray(pos, nl).toString().split(" ");
  if (sha !== f.sha || type !== "blob") fail(`Unexpected git output for ${f.file}`);
  f.data = raw.subarray(nl + 1, nl + 1 + Number(size));
  pos = nl + 1 + Number(size) + 1;
}

// ── 01_Source_Code ──────────────────────────────────────────────────────────
const write = (target, data) => {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
};
const src = path.join(out, "01_Source_Code");
for (const f of files) write(path.join(src, f.file), f.data);
console.log(`✓ 01_Source_Code: ${files.length} files from ${branch} @ ${commit.slice(0, 7)}`);

// ── 02_Database ─────────────────────────────────────────────────────────────
const db = path.join(out, "02_Database");
const prismaDir = "backend/prisma/";
const migrations = files.filter((f) => f.file.startsWith(`${prismaDir}migrations/`));
for (const f of migrations) write(path.join(db, f.file.slice(prismaDir.length)), f.data);
const schemaPrisma = files.find((f) => f.file === `${prismaDir}schema.prisma`);
write(path.join(db, "schema.prisma"), schemaPrisma.data);

const migrationSql = migrations
  .filter((f) => f.file.endsWith("/migration.sql"))
  .sort((a, b) => a.file.localeCompare(b.file));
const header = [
  "-- TarabayMais database structure: every Prisma migration, in order.",
  `-- A generated copy (commit ${commit.slice(0, 7)}). The source is 01_Source_Code/backend/prisma/migrations/.`,
  "-- Needs PostgreSQL with the pgvector extension available (CREATE EXTENSION vector).",
  "-- Loading this by hand leaves no Prisma migration history: see README.md.",
  "",
].join("\n");
write(
  path.join(db, "schema.sql"),
  header +
    migrationSql
      .map((f) => `\n-- ==== ${f.file.split("/").slice(-2, -1)[0]} ====\n\n${f.data.toString("utf8").replace(/\r/g, "")}`)
      .join("\n"),
);
if (demoDump) fs.copyFileSync(demoDump, path.join(db, "tarabaymais_demo.sql"));

const firstMigration = migrationSql[0].file.split("/").slice(-2, -1)[0];
const lastMigration = migrationSql[migrationSql.length - 1].file.split("/").slice(-2, -1)[0];
write(
  path.join(db, "README.md"),
  `# Database

PostgreSQL with the pgvector extension, managed by Prisma.

**These are generated copies, to read or to restore from.** The source of truth
is \`01_Source_Code/backend/prisma/\`. Make every change there, not here.

**On a live database, run only \`npx prisma migrate deploy\`** (or
\`npm run db:migrate:deploy\`, the same command). **Never run
\`prisma migrate dev\` or \`prisma db push\` against it:** they can drop tables,
columns and data. Use \`migrate dev\` only on a local, throwaway database, to
write a new migration.

| File | What |
| --- | --- |
| \`schema.prisma\` | The structure as Prisma models: 16 tables, 9 enums |
| \`migrations/\` | ${migrationSql.length} migrations, \`${firstMigration}\` to \`${lastMigration}\`, applied in order |
| \`schema.sql\` | The same migrations in one SQL file, to read or to load without Node.js |
${demoDump ? "| `tarabaymais_demo.sql` | A full copy (structure, Prisma history and fictional demo data) of a fresh database after the migrations and `npm run demo:seed` |\n" : ""}
## Recreating the database

**Recommended: with Prisma.** From \`01_Source_Code/backend/\`, with
\`DATABASE_URL\` set to an empty database:

\`\`\`sh
npm ci
npm run db:migrate:deploy
\`\`\`

The Docker demo does this by itself (\`docker compose up --build\` in
\`01_Source_Code/\`), and loads the demo data too.

**Without Node.js:** run \`schema.sql\` with \`psql\` on an empty database. To
use Prisma on that database later, first mark every migration as applied, in
order: \`npx prisma migrate resolve --applied <migration folder name>\`.
${
  demoDump
    ? `
**With the demo data:** \`tarabaymais_demo.sql\` restores a complete demo
database, Prisma history included:

\`\`\`sh
createdb tarabaymais_demo
psql -d tarabaymais_demo -f tarabaymais_demo.sql
\`\`\`

It was made with \`pg_dump\` ${dumpVersion} (plain format, no owners or grants), so it
needs PostgreSQL 17 or newer with pgvector, and \`psql\` 17.6 or newer. All
names and phone numbers in it are fictional.
`
    : `
**Sample data:** \`npm run demo:seed\` in \`01_Source_Code/backend/\` loads the
fictional demo data (local or Docker databases only).
`
}
## Before changing the live database

1. Back it up (\`01_Source_Code/docs/Database.md\`, section 5).
2. Read "Production database drift (M7)" in the System Technical Overview,
   section 10. The team's production database differs from \`schema.prisma\` in
   harmless ways, and a new migration has to allow for that.
3. Test the migration on a copy, then apply it with
   \`npx prisma migrate deploy\`.
`,
);
console.log(`✓ 02_Database: schema.prisma, ${migrationSql.length} migrations, schema.sql${demoDump ? ", tarabaymais_demo.sql" : ""}`);

// ── 03_Documentation ────────────────────────────────────────────────────────
const docsOut = path.join(out, "03_Documentation");
const missing = [];
if (formPdf) {
  write(path.join(docsOut, "System_Turnover_Form.pdf"), fs.readFileSync(formPdf));
  console.log(`✓ 03_Documentation/System_Turnover_Form.pdf (copied unchanged from ${path.basename(formPdf)})`);
}
for (const [md, pdf] of [
  ["docs/System_Technical_Overview.md", "System_Technical_Overview.pdf"],
  ...(formPdf ? [] : [["docs/System_Turnover_Form.md", "System_Turnover_Form.pdf"]]),
]) {
  const input = path.join(src, md);
  if (!fs.existsSync(input)) {
    missing.push(`${pdf} (${md} is not written yet)`);
    continue;
  }
  try {
    markdownToPdf(input, path.join(docsOut, pdf), { browser });
    console.log(`✓ 03_Documentation/${pdf}`);
  } catch (error) {
    missing.push(`${pdf} (${error.message})`);
  }
}

// ── Package README ──────────────────────────────────────────────────────────
write(
  path.join(out, "README.md"),
  `# ${team}: TarabayMais turnover package

TarabayMais, a corn-farming assistant for Cagayan, handed over to PA-ISD.
Built on ${new Date().toLocaleDateString("en-CA")} from commit
\`${commit}\`.

| Folder | What |
| --- | --- |
| \`01_Source_Code/\` | All source code, with the Docker files and \`.env.example\`. Its \`README.md\` is the full guide: installation, configuration, demo logins, troubleshooting. \`docs/\` in it has the API and database guides. |
| \`02_Database/\` | Database structure (Prisma schema, migrations, one SQL file)${demoDump ? " and a demo database copy" : ""}; see its \`README.md\` |
| \`03_Documentation/\` | \`System_Technical_Overview.pdf\` (architecture, database, workflows, services, limitations) and \`System_Turnover_Form.pdf\`${formPdf ? " (the official certification form, signed by hand at the handover)" : ""} |

## Try it

With Docker installed:

\`\`\`sh
cd 01_Source_Code
cp .env.example .env    # optional
docker compose up --build
\`\`\`

Then open <http://localhost:8080>. The demo logins, and how to read the
one-time code, are in \`01_Source_Code/README.md\`, section 2.

Not included on purpose: \`.env\` files and other secrets, \`node_modules\`,
builds, logs, uploads and the git history. Real service keys are not part of
the package; \`01_Source_Code/README.md\` (section 3) lists what each one turns
on.
`,
);

// ── Report and secret scan ──────────────────────────────────────────────────
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name))
    .map((d) => {
      const full = path.join(dir, d.name);
      if (!d.isDirectory()) return { name: d.name, count: 1, size: fs.statSync(full).size };
      const children = walk(full);
      const sum = (key) => children.reduce((n, c) => n + c[key], 0);
      return { name: d.name, children, count: sum("count"), size: sum("size") };
    });
const printTree = (nodes, depth, indent = "") =>
  nodes.forEach((n, i) => {
    const last = i === nodes.length - 1;
    console.log(`${indent}${last ? "└── " : "├── "}${n.name}${n.children ? `/  (${n.count} files)` : ""}`);
    if (n.children && depth > 1) printTree(n.children, depth - 1, indent + (last ? "    " : "│   "));
  });
const packed = walk(out);
console.log("");
console.log(`${path.basename(out)}/`);
printTree(packed, 3);
console.log("");
console.log(`Total: ${packed.reduce((n, c) => n + c.count, 0)} files, ${(packed.reduce((n, c) => n + c.size, 0) / 1024 / 1024).toFixed(1)} MB`);
console.log(`Package: ${out}`);
if (excluded.length) console.log(`Left out of the package: ${excluded.join(", ")}`);
if (missing.length) console.log(`! Missing: ${missing.join("; ")}`);
if (!scanFolder(out)) process.exit(1);
