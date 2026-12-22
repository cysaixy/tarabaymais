#!/usr/bin/env node
/**
 * Checks the links and file paths in the documents and in code comments.
 *
 *   node docs/tools/check-links.cjs            this repository
 *   node docs/tools/check-links.cjs <folder>   a copy, such as the package's 01_Source_Code
 *
 * - Every committed Markdown file (except docs/internal/): each relative link
 *   and image must point to a file that exists, and each #anchor to a heading
 *   in it. Each `backend/…`, `frontend/…`, `docker/…` or `docs/…` path written
 *   in backticks must exist.
 * - Every other committed text file: each `docs/…` path it names must exist.
 *
 * Web links (http, https, mailto) are not fetched. Plain Node, no packages.
 * Exits with code 1 if anything is missing.
 */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const folder = process.argv[2];
const repo = folder ? path.resolve(folder) : path.resolve(__dirname, "..", "..");
const tracked = folder
  ? fs.readdirSync(repo, { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile())
      .map((d) => path.relative(repo, path.join(d.parentPath, d.name)).replace(/\\/g, "/"))
  : execFileSync("git", ["ls-files", "-z"], { cwd: repo, encoding: "utf8" })
      .split("\0")
      .filter(Boolean)
      .filter((f) => fs.existsSync(path.join(repo, f)));

const problems = [];
const exists = (rel) => fs.existsSync(path.join(repo, rel));

// GitHub's heading anchors: lower case, punctuation removed, spaces to hyphens.
const anchorsCache = new Map();
function anchorsOf(rel) {
  if (anchorsCache.has(rel)) return anchorsCache.get(rel);
  const seen = new Map();
  const anchors = new Set();
  let fenced = false;
  for (const line of fs.readFileSync(path.join(repo, rel), "utf8").split(/\r?\n/)) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const m = !fenced && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const base = m[1]
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s/g, "-");
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    anchors.add(n ? `${base}-${n}` : base);
  }
  anchorsCache.set(rel, anchors);
  return anchors;
}

// Paths that are right to name but need not exist: a Markdown form that
// build-package.cjs uses when no --form PDF is given, and what the reader makes
// (settings files, build output), which a fresh copy does not have.
const OPTIONAL = new Set(["docs/System_Turnover_Form.md", "backend/.env", "frontend/.env", "backend/dist", "frontend/dist"]);
const ROOTS = /^(backend|frontend|docker|docs)\//;
const cleanPath = (p) => p.replace(/[),.;:]+$/, "").replace(/:\d+(-\d+)?$/, "").replace(/\/$/, "");
const isPattern = (p) => /[*<>{}$\[\]…]/.test(p) || OPTIONAL.has(p);

let mdCount = 0;
let otherCount = 0;
for (const file of tracked) {
  if (file.startsWith("docs/internal/")) continue;
  const text = fs.readFileSync(path.join(repo, file), "utf8");
  if (file.endsWith(".md")) {
    mdCount++;
    const dir = path.posix.dirname(file);
    let fenced = false;
    text.split(/\r?\n/).forEach((line, i) => {
      if (/^\s*```/.test(line)) {
        fenced = !fenced;
        return;
      }
      if (fenced) return;
      const where = `${file}:${i + 1}`;
      for (const [, target] of line.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        if (/^(https?:|mailto:)/.test(target)) continue;
        const [rawPath, anchor] = target.split("#");
        const rel = rawPath ? path.posix.normalize(path.posix.join(dir, decodeURI(rawPath))) : file;
        if (!exists(rel)) {
          problems.push(`${where}: link to a missing file: ${target}`);
          continue;
        }
        if (anchor && rel.endsWith(".md") && !anchorsOf(rel).has(anchor.toLowerCase())) {
          problems.push(`${where}: link to a missing heading: ${target}`);
        }
      }
      for (const [, code] of line.matchAll(/`([^`]+)`/g)) {
        for (const word of code.split(/\s+/)) {
          const p = cleanPath(word);
          if (ROOTS.test(p) && !isPattern(p) && !exists(p)) problems.push(`${where}: path not found: ${p}`);
        }
      }
    });
  } else if (!/\.(png|jpe?g|gif|ico|webp|pdf|woff2?|ttf|lock)$/i.test(file) && !file.endsWith("package-lock.json")) {
    otherCount++;
    text.split(/\r?\n/).forEach((line, i) => {
      for (const [p0] of line.matchAll(/\bdocs\/[\w./-]+/g)) {
        const p = cleanPath(p0);
        if (!isPattern(p) && !exists(p)) problems.push(`${file}:${i + 1}: path not found: ${p}`);
      }
    });
  }
}

if (problems.length) {
  console.log(`Broken links or paths (${problems.length}):`);
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
}
console.log(`Links and paths OK: ${mdCount} Markdown files, ${otherCount} other files checked.`);
