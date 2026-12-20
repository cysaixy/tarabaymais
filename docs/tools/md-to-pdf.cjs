#!/usr/bin/env node
/**
 * Turns one of the turnover documents (Markdown) into a printable HTML page,
 * then into a PDF with a Chromium browser (Edge or Chrome) in headless mode.
 *
 *   node docs/tools/md-to-pdf.cjs <input.md> <output.pdf> [--browser <path>] [--html <output.html>]
 *
 * Plain Node, no packages. It understands the Markdown these documents use:
 * headings, paragraphs, nested lists, tables, code blocks, quotes, links,
 * bold, inline code and images. Images (the SVG diagrams) are embedded, so the
 * PDF needs no other files.
 */
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");

// ── Inline text ─────────────────────────────────────────────────────────────
const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function inline(text, ctx) {
  const codes = [];
  let s = text.replace(/`([^`]+)`/g, (_, c) => {
    codes.push(`<code>${escapeHtml(c)}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = escapeHtml(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => image(alt, src, ctx));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => `<a href="${href}">${label}</a>`);
  s = s.replace(/&lt;(https?:\/\/[^&\s]+)&gt;/g, (_, url) => `<a href="${url}">${url}</a>`);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:]|$)/g, "$1<em>$2</em>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
}

function image(alt, src, ctx) {
  const file = path.resolve(ctx.baseDir, src);
  if (/^https?:/.test(src) || !fs.existsSync(file)) return `<img alt="${alt}" src="${src}">`;
  const mime = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" }[
    path.extname(file).toLowerCase()
  ];
  const data = fs.readFileSync(file).toString("base64");
  return `<img alt="${alt}" src="data:${mime};base64,${data}">`;
}

// ── Blocks ──────────────────────────────────────────────────────────────────
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^\w\- ]/g, "")
    .trim()
    .replace(/ /g, "-");
const indentOf = (line) => line.match(/^ */)[0].length;
const LIST_ITEM = /^( *)([-*]|\d+\.) +(.*)$/;
const isBlockStart = (line) =>
  /^#{1,6} /.test(line) || /^```/.test(line) || /^> ?/.test(line) || LIST_ITEM.test(line) || /^\|/.test(line);

function blocks(lines, ctx) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    let m;
    if ((m = line.match(/^```(\w*)/))) {
      const code = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      i++;
      out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
    } else if ((m = line.match(/^(#{1,6}) +(.*)$/))) {
      const level = m[1].length;
      const html = inline(m[2], ctx);
      out.push(`<h${level} id="${slug(m[2])}">${html}</h${level}>`);
      i++;
    } else if (/^---+\s*$/.test(line)) {
      out.push("<hr>");
      i++;
    } else if (/^\|/.test(line) && i + 1 < lines.length && /^\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      out.push(table(rows, ctx));
    } else if (/^> ?/.test(line)) {
      const inner = [];
      while (i < lines.length && /^> ?/.test(lines[i])) inner.push(lines[i++].replace(/^> ?/, ""));
      out.push(`<blockquote>${blocks(inner, ctx)}</blockquote>`);
    } else if (LIST_ITEM.test(line) && indentOf(line) === 0) {
      const ordered = /^\d+\./.test(line.match(LIST_ITEM)[2]);
      const start = ordered ? parseInt(line, 10) : 1;
      const items = [];
      while (i < lines.length) {
        const im = lines[i].match(LIST_ITEM);
        if (!im || im[1].length !== 0 || /^\d+\./.test(im[2]) !== ordered) break;
        const contentIndent = im[2].length + 1;
        const body = [im[3]];
        i++;
        while (i < lines.length) {
          const l = lines[i];
          if (!l.trim()) {
            // A blank line continues the item only if the next text is indented.
            let j = i;
            while (j < lines.length && !lines[j].trim()) j++;
            if (j < lines.length && indentOf(lines[j]) >= contentIndent) {
              body.push(...lines.slice(i, j));
              i = j;
              continue;
            }
            break;
          }
          if (indentOf(l) >= contentIndent) body.push(l.slice(contentIndent));
          else if (indentOf(l) > 0 || !isBlockStart(l)) body.push(l.trim());
          else break;
          i++;
        }
        items.push(listItem(body, ctx));
        while (i < lines.length && !lines[i].trim()) {
          const next = lines.slice(i).find((l) => l.trim());
          const nm = next && next.match(LIST_ITEM);
          if (nm && nm[1].length === 0 && /^\d+\./.test(nm[2]) === ordered) i++;
          else break;
        }
      }
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag}${ordered && start !== 1 ? ` start="${start}"` : ""}>${items.join("")}</${tag}>`);
    } else {
      const para = [];
      while (i < lines.length && lines[i].trim() && !(para.length && isBlockStart(lines[i]))) para.push(lines[i++].trim());
      const text = para.join(" ");
      const html = inline(text, ctx);
      out.push(/^!\[[^\]]*\]\([^)]+\)$/.test(text) ? `<figure>${html}</figure>` : `<p>${html}</p>`);
    }
  }
  return out.join("\n");
}

function listItem(body, ctx) {
  // The first paragraph sits directly in the <li>; anything after it is a block.
  const firstBreak = body.findIndex((l, n) => n > 0 && (!l.trim() || isBlockStart(l)));
  const firstLines = firstBreak === -1 ? body : body.slice(0, firstBreak);
  const rest = firstBreak === -1 ? [] : body.slice(firstBreak);
  return `<li>${inline(firstLines.join(" "), ctx)}${rest.length ? blocks(rest, ctx) : ""}</li>`;
}

function table(rows, ctx) {
  const cells = (row) =>
    row
      .trim()
      .replace(/^\||\|$/g, "")
      .split(/(?<!\\)\|/)
      .map((c) => c.trim().replace(/\\\|/g, "|"));
  const head = cells(rows[0]);
  const body = rows.slice(2).map(cells);
  const emptyHead = head.every((c) => !c);
  const th = emptyHead ? "" : `<thead><tr>${head.map((c) => `<th>${inline(c, ctx)}</th>`).join("")}</tr></thead>`;
  const tb = body.map((r) => `<tr>${r.map((c) => `<td>${inline(c, ctx)}</td>`).join("")}</tr>`).join("");
  return `<table${emptyHead ? ' class="facts"' : ""}>${th}<tbody>${tb}</tbody></table>`;
}

// ── Page ────────────────────────────────────────────────────────────────────
const CSS = `
@page { size: A4; margin: 18mm 16mm 18mm 16mm; }
* { box-sizing: border-box; }
body { font-family: "Segoe UI", Arial, sans-serif; font-size: 10.5pt; line-height: 1.45; color: #1f2a1f; }
h1 { font-size: 21pt; margin: 0 0 10pt; color: #2f5d3a; }
h2 { font-size: 15pt; margin: 20pt 0 6pt; padding-bottom: 3pt; border-bottom: 1.5px solid #2f5d3a; color: #2f5d3a; break-after: avoid; }
h3 { font-size: 12pt; margin: 14pt 0 4pt; break-after: avoid; }
h4 { font-size: 11pt; margin: 10pt 0 4pt; break-after: avoid; }
p { margin: 5pt 0; }
ul, ol { margin: 4pt 0 6pt; padding-left: 18pt; }
li { margin: 2pt 0; }
li > ul, li > ol { margin: 2pt 0; }
code { font-family: Consolas, Menlo, monospace; font-size: 9pt; background: #f1f4f1; padding: 0 2pt; border-radius: 2pt; }
pre { background: #f1f4f1; padding: 6pt 8pt; border-radius: 4pt; overflow-wrap: anywhere; white-space: pre-wrap; break-inside: avoid; }
pre code { background: none; padding: 0; }
table { border-collapse: collapse; width: 100%; margin: 6pt 0 8pt; font-size: 9pt; }
th, td { border: 1px solid #c5cfc5; padding: 3pt 5pt; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
th { background: #e8efe8; }
tr { break-inside: avoid; }
table.facts td:first-child { width: 28%; font-weight: 600; background: #f4f7f4; }
blockquote { margin: 6pt 0; padding: 4pt 10pt; border-left: 3px solid #a88a3d; background: #fbf6ea; }
figure { margin: 8pt 0; text-align: center; break-inside: avoid; }
figure img { max-width: 100%; height: auto; }
a { color: #2f5d3a; text-decoration: none; }
hr { border: 0; border-top: 1px solid #c5cfc5; margin: 12pt 0; }
`;

function toHtml(markdown, baseDir, title) {
  const body = blocks(markdown.replace(/\r/g, "").split("\n"), { baseDir });
  return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${CSS}</style></head><body>\n${body}\n</body></html>\n`;
}

function findBrowser(explicit) {
  const candidates = [
    explicit,
    process.env.BROWSER_PATH,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/microsoft-edge",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

/** Writes the PDF; returns the browser used. Throws when no browser is found. */
function markdownToPdf(inputMd, outputPdf, { browser, htmlOut } = {}) {
  const md = fs.readFileSync(inputMd, "utf8");
  const title = (md.match(/^# (.+)$/m) || [, path.basename(inputMd)])[1];
  const html = toHtml(md, path.dirname(inputMd), title);
  const exe = findBrowser(browser);
  if (!exe) throw new Error("No Edge or Chrome found: pass --browser <path> (or set BROWSER_PATH).");
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "md-to-pdf-"));
  const htmlFile = htmlOut ? path.resolve(htmlOut) : path.join(work, "page.html");
  fs.writeFileSync(htmlFile, html);
  const pdf = path.resolve(outputPdf);
  fs.mkdirSync(path.dirname(pdf), { recursive: true });
  const result = spawnSync(
    exe,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      `--user-data-dir=${path.join(work, "profile")}`,
      "--no-pdf-header-footer",
      "--print-to-pdf-no-header",
      `--print-to-pdf=${pdf}`,
      "file:///" + htmlFile.replace(/\\/g, "/").replace(/^\//, ""),
    ],
    { stdio: "ignore", timeout: 120000 },
  );
  if (!fs.existsSync(pdf) || fs.statSync(pdf).size === 0) {
    throw new Error(`The browser did not write the PDF (exit ${result.status ?? result.signal}).`);
  }
  try {
    fs.rmSync(work, { recursive: true, force: true });
  } catch {
    // The browser may still hold its profile folder for a moment; it is in the temp folder.
  }
  return exe;
}

module.exports = { toHtml, markdownToPdf, findBrowser };

if (require.main === module) {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const k = args.indexOf(name);
    return k === -1 ? undefined : args.splice(k, 2)[1];
  };
  const browser = opt("--browser");
  const htmlOut = opt("--html");
  const [input, output] = args;
  if (!input || !output) {
    console.error("Usage: node docs/tools/md-to-pdf.cjs <input.md> <output.pdf> [--browser <path>] [--html <output.html>]");
    process.exit(2);
  }
  const used = markdownToPdf(input, output, { browser, htmlOut });
  console.log(`Wrote ${output} (${fs.statSync(output).size} bytes) with ${used}.`);
}
