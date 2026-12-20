#!/usr/bin/env node
/**
 * Draws the database ERD (docs/diagrams/erd.svg) from backend/prisma/schema.prisma.
 * Run it again after a schema change:  node docs/tools/build-erd.cjs
 * Plain Node, no packages. Table positions are set in LAYOUT below; a table
 * missing from LAYOUT is added to the last column.
 */
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const schemaFile = path.join(root, "backend", "prisma", "schema.prisma");
const outFile = path.join(root, "docs", "diagrams", "erd.svg");

// Columns of tables, left to right. Related tables sit next to each other so
// the relation lines stay short.
const LAYOUT = [
  ["users", "farmer_profiles", "notifications", "announcements", "chat_messages"],
  ["farms", "crop_cycles", "crop_activities", "disaster_reports"],
  ["plant_scans", "observations", "expert_requests"],
  ["case_events", "case_messages", "knowledge_documents", "knowledge_chunks"],
];
// Columns that point at a case without a foreign key: case_type says which table.
const POLYMORPHIC = { case_id: "expert_requests or disaster_reports, by case_type" };

const BOX_W = 330;
const GAP_X = 90;
const GAP_Y = 26;
const MARGIN = 30;
const TITLE_H = 26;
const ROW_H = 16;
const TOP = 70;

// ── Parse schema.prisma ─────────────────────────────────────────────────────
const schema = fs.readFileSync(schemaFile, "utf8").replace(/\r/g, "");
const blocks = [...schema.matchAll(/^(model|enum) (\w+) \{([\s\S]*?)^\}/gm)];
const enumNames = new Set(blocks.filter((b) => b[1] === "enum").map((b) => b[2]));
const modelNames = new Set(blocks.filter((b) => b[1] === "model").map((b) => b[2]));

const models = {};
for (const [, kind, name, body] of blocks) {
  if (kind !== "model") continue;
  const table = (body.match(/@@map\("(\w+)"\)/) || [])[1] || name;
  const lines = body
    .split("\n")
    .map((l) => l.replace(/\/\/.*$/, "").trim())
    .filter((l) => l && !l.startsWith("@@") && !l.startsWith("/**") && !l.startsWith("*"));
  const fields = [];
  const relations = []; // { fields: [field], refModel, refFields: [field] }
  for (const line of lines) {
    const m = line.match(/^(\w+)\s+(Unsupported\("[^"]*"\)|\w+)(\[\])?(\?)?\s*(.*)$/);
    if (!m) continue;
    const [, field, rawType, list, optional, attrs] = m;
    if (modelNames.has(rawType)) {
      const rel = attrs.match(/@relation\([^)]*fields:\s*\[([^\]]+)\][^)]*references:\s*\[([^\]]+)\]/);
      if (rel) {
        relations.push({
          fields: rel[1].split(",").map((s) => s.trim()),
          refModel: rawType,
          refFields: rel[2].split(",").map((s) => s.trim()),
        });
      }
      continue;
    }
    const column = (attrs.match(/@map\("(\w+)"\)/) || [])[1] || field;
    let type = rawType.startsWith("Unsupported(")
      ? rawType.match(/Unsupported\("([^"]+)"\)/)[1]
      : { String: "text", DateTime: "timestamp", Decimal: "decimal", Int: "int", Boolean: "bool", Json: "json" }[rawType] ||
        (enumNames.has(rawType) ? `${rawType} (enum)` : rawType);
    if (list) type += "[]";
    fields.push({
      field,
      column,
      type: optional ? `${type}?` : type,
      pk: /@id\b/.test(attrs),
      unique: /@unique\b/.test(attrs),
    });
  }
  models[name] = { name, table, fields, relations };
}
const byTable = Object.fromEntries(Object.values(models).map((m) => [m.table, m]));

// Foreign keys: child column -> parent table and column.
for (const model of Object.values(models)) {
  for (const rel of model.relations) {
    rel.fields.forEach((f, i) => {
      const col = model.fields.find((x) => x.field === f);
      const parent = models[rel.refModel];
      const refCol = parent.fields.find((x) => x.field === rel.refFields[i]);
      if (col) col.fk = { table: parent.table, column: refCol ? refCol.column : rel.refFields[i] };
    });
  }
  for (const col of model.fields) {
    if (!col.fk && POLYMORPHIC[col.column]) col.poly = POLYMORPHIC[col.column];
  }
}

// ── Layout ──────────────────────────────────────────────────────────────────
const placed = new Set(LAYOUT.flat());
const extra = Object.keys(byTable).filter((t) => !placed.has(t));
const columns = LAYOUT.map((c) => c.filter((t) => byTable[t]));
columns[columns.length - 1].push(...extra);

const boxes = {};
let height = 0;
columns.forEach((tables, ci) => {
  let y = TOP;
  const x = MARGIN + ci * (BOX_W + GAP_X);
  for (const t of tables) {
    const h = TITLE_H + byTable[t].fields.length * ROW_H + 6;
    boxes[t] = { x, y, w: BOX_W, h, col: ci };
    y += h + GAP_Y;
  }
  height = Math.max(height, y);
});
const width = MARGIN * 2 + columns.length * BOX_W + (columns.length - 1) * GAP_X;
height += 40;

const rowY = (t, column) => {
  const b = boxes[t];
  const i = byTable[t].fields.findIndex((f) => f.column === column);
  return b.y + TITLE_H + i * ROW_H + ROW_H / 2 + 2;
};

// ── Draw ────────────────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const out = [];
out.push(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Segoe UI, Arial, sans-serif">`,
  `<rect width="100%" height="100%" fill="#ffffff"/>`,
  `<text x="${MARGIN}" y="34" font-size="20" font-weight="700" fill="#1f2a1f">TarabayMais database (PostgreSQL)</text>`,
  `<text x="${MARGIN}" y="54" font-size="12" fill="#4a554a">Drawn from backend/prisma/schema.prisma by docs/tools/build-erd.cjs. PK = primary key, U = unique. A line runs from a foreign key (dot) to the key it references (arrow); "→ users" marks a foreign key to users.id.</text>`,
  `<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#5b7a99"/></marker></defs>`,
);

// Relation lines (except to users, which would cross everything).
const lanes = {};
const lane = (key) => (lanes[key] = (lanes[key] || 0) + 1);
const lines = [];
for (const t of Object.keys(boxes)) {
  for (const f of byTable[t].fields) {
    if (!f.fk || f.fk.table === "users" || !boxes[f.fk.table]) continue;
    const c = boxes[t];
    const p = boxes[f.fk.table];
    const y1 = rowY(t, f.column);
    const y2 = rowY(f.fk.table, f.fk.column);
    let d;
    if (c.col === p.col) {
      const x = c.x - 10 - lane(`L${c.col}`) * 9;
      d = `M${c.x},${y1} H${x} V${y2} H${p.x - 2}`;
    } else if (c.col > p.col) {
      const x = p.x + p.w + GAP_X / 2 + (lane(`G${p.col}`) - 2) * 9;
      d = `M${c.x},${y1} H${x} V${y2} H${p.x + p.w + 2}`;
    } else {
      const x = c.x + c.w + GAP_X / 2 + (lane(`G${c.col}`) - 2) * 9;
      d = `M${c.x + c.w},${y1} H${x} V${y2} H${p.x - 2}`;
    }
    const start = d.match(/^M([\d.]+),([\d.]+)/);
    lines.push(
      `<path d="${d}" fill="none" stroke="#5b7a99" stroke-width="1.4" marker-end="url(#arrow)"/>`,
      `<circle cx="${start[1]}" cy="${start[2]}" r="3" fill="#5b7a99"/>`,
    );
  }
}

for (const [t, b] of Object.entries(boxes)) {
  const m = byTable[t];
  out.push(
    `<g>`,
    `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="6" fill="#ffffff" stroke="#9aa89a"/>`,
    `<path d="M${b.x},${b.y + TITLE_H} V${b.y + 6} a6,6 0 0 1 6,-6 H${b.x + b.w - 6} a6,6 0 0 1 6,6 V${b.y + TITLE_H} z" fill="#2f5d3a"/>`,
    `<text x="${b.x + 10}" y="${b.y + 18}" font-size="13" font-weight="700" fill="#ffffff">${esc(t)}</text>`,
    `<text x="${b.x + b.w - 10}" y="${b.y + 18}" font-size="10" fill="#d7e6d7" text-anchor="end">${esc(m.name)}</text>`,
  );
  m.fields.forEach((f, i) => {
    const y = b.y + TITLE_H + i * ROW_H + 13;
    const mark = f.pk ? "PK" : f.unique ? "U" : "";
    const note = f.fk && f.fk.table === "users" ? "→ users" : f.poly ? "→ case" : "";
    out.push(
      `<text x="${b.x + 8}" y="${y}" font-size="9" font-weight="700" fill="#8a5a00">${mark}</text>`,
      `<text x="${b.x + 26}" y="${y}" font-size="11" font-family="Consolas, Menlo, monospace" fill="#1f2a1f"${f.pk ? ' font-weight="700"' : ""}>${esc(f.column)}</text>`,
      `<text x="${b.x + 188}" y="${y}" font-size="10" font-family="Consolas, Menlo, monospace" fill="#5f6b5f">${esc(f.type)}</text>`,
      note ? `<text x="${b.x + b.w - 8}" y="${y}" font-size="10" fill="#5b7a99" text-anchor="end">${esc(note)}</text>` : "",
    );
  });
  out.push(`</g>`);
}
out.push(...lines);
out.push(
  `<text x="${MARGIN}" y="${height - 14}" font-size="11" fill="#4a554a">"→ case": case_id points at expert_requests or disaster_reports, chosen by case_type (no database foreign key).</text>`,
  `</svg>`,
);

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, out.filter(Boolean).join("\n") + "\n");
const fkCount = Object.values(byTable).reduce((n, m) => n + m.fields.filter((f) => f.fk).length, 0);
console.log(`Wrote ${path.relative(root, outFile)}: ${Object.keys(boxes).length} tables, ${fkCount} foreign keys, ${width}x${height}.`);
