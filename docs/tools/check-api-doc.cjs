#!/usr/bin/env node
// Checks that the endpoint list in docs/API.md (section 2) matches the
// backend routes: every route is listed once, with the right roles, and
// nothing listed is missing from the code.
//
//   node docs/tools/check-api-doc.cjs
//
// Exit code 0 when they match, 1 when they differ.

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r/g, "");

// ── Routes in the code ───────────────────────────────────────────────────────
const server = read("backend/src/server.ts");
const imports = {};
for (const m of server.matchAll(/import\s+(\w+)\s+from\s+"\.\/routes\/(\w+)(?:\.js)?"/g)) {
  imports[m[1]] = `backend/src/routes/${m[2]}.ts`;
}
const roleList = (text, consts) => {
  const a = text.match(/authorize\(\s*(\[[^\]]*\]|\w+)\s*\)/);
  if (!a) return null;
  return a[1].startsWith("[") ? a[1].replace(/[[\]\s]|Role\./g, "").split(",").filter(Boolean) : consts[a[1]];
};
const code = new Map();
for (const m of server.matchAll(/app\.use\(\s*"([^"]+)"\s*,[^;]*?(\w+Routes)\s*\)/g)) {
  const src = read(imports[m[2]]);
  const consts = {};
  for (const c of src.matchAll(/const\s+(\w+)\s*=\s*\[([^\]]*)\]/g)) {
    consts[c[1]] = c[2].replace(/Role\./g, "").split(",").map((x) => x.trim()).filter(Boolean);
  }
  let fileAuth = false;
  let fileRoles = null;
  for (const r of src.matchAll(/router\.(use|get|post|put|patch|delete)\(([\s\S]*?)\);[ \t]*(?:\/\/[^\n]*)?$/gm)) {
    if (r[1] === "use") {
      if (/\bauthenticate\b/.test(r[2])) fileAuth = true;
      fileRoles = roleList(r[2], consts) || fileRoles;
      continue;
    }
    const p = r[2].match(/^\s*["'`]([^"'`]+)["'`]/);
    if (!p) continue;
    const roles = roleList(r[2], consts) || fileRoles;
    const signedIn = fileAuth || /\bauthenticate\b/.test(r[2]);
    const full = (m[1].replace(/\/$/, "") + (p[1] === "/" ? "" : p[1])).replace(/\/+/g, "/").replace(/\/$/, "");
    code.set(`${r[1].toUpperCase()} ${full.replace(/^\/api\/v1/, "")}`, who(roles, signedIn));
  }
}
code.set("GET /api/health", "Anyone");

function who(roles, signedIn) {
  if (!roles) return signedIn ? "Signed in" : "Anyone";
  const order = ["FARMER", "TECHNICIAN", "OFFICER"];
  if (order.every((r) => roles.includes(r))) return "Signed in";
  return roles
    .slice()
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))
    .map((r) => r[0] + r.slice(1).toLowerCase())
    .join(", ");
}

// ── Endpoints in the document ────────────────────────────────────────────────
const docText = read("docs/API.md");
const section = docText.split("## 2. All endpoints")[1]?.split("\n## 3.")[0] ?? "";
const doc = new Map();
const problems = [];
for (const row of section.matchAll(/^\| (GET|POST|PUT|PATCH|DELETE) \| `([^`]+)` \| ([^|]+) \|/gm)) {
  const key = `${row[1]} ${row[2]}`;
  if (doc.has(key)) problems.push(`listed twice: ${key}`);
  doc.set(key, row[3].trim());
}

for (const [key, roles] of code) {
  if (!doc.has(key)) problems.push(`in the code, not in docs/API.md: ${key} (${roles})`);
  else if (doc.get(key) !== roles) problems.push(`wrong "Who" for ${key}: the doc says "${doc.get(key)}", the code allows "${roles}"`);
}
for (const key of doc.keys()) if (!code.has(key)) problems.push(`in docs/API.md, not in the code: ${key}`);

const countLine = docText.match(/All (\d+) endpoints/);
if (!countLine || Number(countLine[1]) !== code.size) {
  problems.push(`section 2 says "All ${countLine ? countLine[1] : "?"} endpoints", the code has ${code.size}`);
}

if (problems.length) {
  console.log(`docs/API.md does not match the code (${problems.length}):`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log(`docs/API.md matches the code: ${code.size} endpoints, each with the right roles.`);
