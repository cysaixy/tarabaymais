#!/usr/bin/env node
/**
 * Scans a folder (the turnover package) for secrets and real-looking phone
 * numbers. Values are never printed, only file and line.
 *
 *   node docs/tools/scan-package.cjs <folder>
 *
 * Exits with code 1 when it finds a possible secret. build-package.cjs runs it
 * on every package it builds.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

// High-confidence patterns only: a placeholder such as "-----BEGIN PRIVATE
// KEY-----\nYOUR_KEY" or a test URL "postgresql://u:p@example.com" is not a hit.
const SECRET = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----(?:\\n|\r?\n)[A-Za-z0-9+/]{40,}/g, "private key"],
  [/AIza[0-9A-Za-z_-]{35}/g, "Google API key"],
  [/sb_secret_[0-9A-Za-z_-]{10,}/g, "Supabase secret key"],
  [/"type":\s*"service_account"/g, "service account file"],
  [
    /postgres(?:ql)?:\/\/[^:\s/]+:[^@\s]{8,}@[^\s/:]*(?:supabase\.co|supabase\.com|render\.com|amazonaws\.com|neon\.tech|railway\.app)/g,
    "hosted database URL with a password",
  ],
  [/eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{10,}/g, "secret token (JWT)"],
];
// Hits that were looked at and are fine to share, with the reason.
const REVIEWED = [
  {
    file: "01_Source_Code/frontend/src/firebase.ts",
    label: "Google API key",
    // Only this exact key (SHA-256 of its value); any other key there is still a hit.
    sha256: "61a39cd3e95930f2202f7d270ab57ea42ae63bc8c334fce256ec73ad1538989c",
    why:
      "the Firebase web key of the demo project tarabay-mais-demo, used when VITE_FIREBASE_API_KEY is unset; " +
      'Firebase web keys are public by design (docs/turnover/TURNOVER_PROGRESS.md, "Secrets to rotate")',
  },
];
// A database URL counts only when its password is not a placeholder such as
// [PASSWORD], <password>, YOUR_PASSWORD or your-db-password.
const hasRealPassword = (url) => {
  const password = url.replace(/^postgres(?:ql)?:\/\/[^:]+:/, "").replace(/@[^@]*$/, "");
  const placeholder =
    /^[[<{][^\]>}]*[\]>}]$/.test(password) || // [PASSWORD], <password>, {password}
    /^[A-Z_-]*PASS(?:WORD)?[A-Z_-]*$/.test(password) || // PASSWORD, YOUR_DB_PASSWORD
    /^(?:your|my)[-_][a-z_-]*$/i.test(password) || // your-password, your_db_pass
    password === "password";
  return !placeholder;
};
// A JWT counts only when its payload says it is a server key.
const isSecretJwt = (token) => {
  try {
    const payload = Buffer.from(token.split(".")[1], "base64url").toString("utf8");
    return /service_role|"iss":\s*"supabase|private_key/.test(payload);
  } catch {
    return false;
  }
};
const PHONE = /(?<![\d])(?:\+?63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}(?![\d])/g;
// Fictional: the demo range +63 900 000 xxxx, and example numbers such as
// 0917 123 4567, 0928 987 6543, 0922 555 0123 or 0917 000 0001.
const isFictionalPhone = (number) => {
  const digits = number.replace(/\D/g, "").slice(-10);
  const local = digits.slice(3);
  return (
    digits.startsWith("900000") ||
    ["1234567", "9876543", "7654321", "5550123"].includes(local) ||
    /^0{4,}\d{0,3}$/.test(local) ||
    /^(\d)\1{6}$/.test(local)
  );
};

/** Prints the results; returns false when a possible secret was found. */
function scanFolder(out) {
  const findings = [];
  const reviewed = [];
  const phones = new Map();
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = path.join(dir, d.name);
      return d.isDirectory() ? walk(p) : [p];
    });
  for (const file of walk(out)) {
    const buf = fs.readFileSync(file);
    if (buf.includes(0) || /\.(pdf|png|jpe?g|webp|ico|woff2?)$/i.test(file)) continue;
    const where = path.relative(out, file).replace(/\\/g, "/");
    const text = buf.toString("utf8");
    for (const [re, label] of SECRET) {
      for (const m of text.matchAll(re)) {
        if (label === "secret token (JWT)" && !isSecretJwt(m[0])) continue;
        if (label === "hosted database URL with a password" && !hasRealPassword(m[0])) continue;
        const at = `${where}:${text.slice(0, m.index).split("\n").length} ${label}`;
        const hash = crypto.createHash("sha256").update(m[0]).digest("hex");
        const known = REVIEWED.find((r) => r.file === where && r.label === label && r.sha256 === hash);
        if (known) reviewed.push(`${at}: ${known.why}`);
        else findings.push(at);
      }
    }
    for (const m of text.matchAll(PHONE)) {
      if (!isFictionalPhone(m[0])) phones.set(where, (phones.get(where) || 0) + 1);
    }
  }
  if (phones.size) {
    console.log("! Phone numbers that are not clearly fictional (check that each may be shared):");
    for (const [where, count] of phones) console.log(`    ${where}: ${count}`);
  } else {
    console.log("✓ Phone numbers: only fictional or example numbers.");
  }
  for (const r of reviewed) console.log(`• Reviewed and allowed: ${r}`);
  if (findings.length) {
    console.error("✗ Possible secrets found (values not shown). Do NOT share this package:");
    for (const f of findings) console.error(`    ${f}`);
    return false;
  }
  console.log("✓ Secret scan: nothing found.");
  return true;
}

module.exports = { scanFolder, isFictionalPhone };

if (require.main === module) {
  const folder = process.argv[2];
  if (!folder || !fs.existsSync(folder)) {
    console.error("Usage: node docs/tools/scan-package.cjs <folder>");
    process.exit(2);
  }
  console.log(`Scanning ${path.resolve(folder)}`);
  process.exit(scanFolder(path.resolve(folder)) ? 0 : 1);
}
