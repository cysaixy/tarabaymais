import { estimateTokens, type Line } from "./clean";

/** Splits cleaned lines into chunks along headings, paragraphs and table rows. */

export interface Chunk {
  /** Original text of the document, shown to people and cited. */
  content: string;
  /** Headings above the text, e.g. "Pests > Fall Armyworm"; several are joined with "; ". */
  section: string | null;
  pageStart: number | null;
  pageEnd: number | null;
}

const TARGET_TOKENS = 450;
const MIN_TOKENS = 300;
const MAX_TOKENS = 800;
/** A new chapter starts a new chunk even when the previous one is short. */
const MIN_TOKENS_AT_CHAPTER = 100;
const OVERLAP = 0.15;
/** Only a single sentence or table row longer than this is ever cut (at a space). */
const HARD_LIMIT_CHARS = 6000;

// ── Lines to paragraphs ───────────────────────────────────────────────────────

interface Block {
  kind: "heading" | "text" | "table";
  level: number;
  /** One entry per paragraph line, list item or table row. */
  rows: string[];
  pageStart: number | null;
  pageEnd: number | null;
}

const LIST_ITEM = /^([-–•●▪*·◦]|\(?[a-z0-9]{1,3}[.)])\s+/i;
const isTableRow = (text: string) => text.includes(" | ") || /\s\|$|^\|\s/.test(text);

/** Filipino prefixes that keep their hyphen: "mag-ani", "ika-25", "pag-ulan". */
const HYPHEN_PREFIX = /(^|\W)(i?pag|mag|nag|i?pinag|makapag|nakapag|ika|taga|tag|pang|mang|nang|kay|anti|non|pre|post|[a-z])-$/i;

/** Joins a wrapped line, removing a hyphen only when it was added to break the word. */
function joinWrapped(first: string, second: string, words: Set<string>): string {
  const left = /([\p{L}-]+)-$/u.exec(first)?.[1];
  const right = /^[\p{Ll}]+/u.exec(second)?.[0];
  if (!left || !right) return /\p{L}-$/u.test(first) ? first + second : `${first} ${second}`;
  const hyphenated = `${left}-${right}`.toLowerCase();
  const joined = `${left}${right}`.toLowerCase();
  const keepHyphen = words.has(hyphenated) || (!words.has(joined) && HYPHEN_PREFIX.test(first));
  return keepHyphen ? first + second : first.slice(0, -1) + second;
}

function toBlocks(lines: Line[]): Block[] {
  const words = new Set(
    lines.flatMap((l) => l.text.toLowerCase().match(/[\p{L}][\p{L}-]*[\p{L}]/gu) ?? []),
  );
  const longest = new Map<number | null, number>();
  for (const l of lines) {
    if (!isTableRow(l.text)) longest.set(l.page, Math.max(longest.get(l.page) ?? 0, l.text.length));
  }
  const last = (texts: string[]) => texts[texts.length - 1];

  const blocks: Block[] = [];
  lines.forEach((line, i) => {
    const previous = blocks.at(-1);
    const before = lines[i - 1];
    const { text, page } = line;

    if (line.heading) {
      // A title printed over two lines.
      if (previous?.kind === "heading" && before?.heading === line.heading && !line.gapBefore) {
        previous.rows = [`${previous.rows[0]} ${text}`];
        return;
      }
      blocks.push({ kind: "heading", level: line.heading, rows: [text], pageStart: page, pageEnd: page });
      return;
    }

    // Two lines without a gap, or a sentence or table that goes on after a page break.
    const table = isTableRow(text);
    const lastRow = previous ? last(previous.rows)! : "";
    const continues =
      previous !== undefined &&
      previous.kind !== "heading" &&
      (!line.gapBefore ||
        (line.startsPage &&
          (previous.kind === "table" ? table : /^\p{Ll}/u.test(text) && !/[.!?:]$/.test(lastRow))));

    // A wrapped cell inside a table has no column marks of its own.
    const insideTable =
      !table && previous?.kind === "table" && !line.gapBefore && lines[i + 1] !== undefined &&
      !lines[i + 1]!.gapBefore && !lines[i + 1]!.heading && isTableRow(lines[i + 1]!.text);
    const kind = table || insideTable ? "table" : "text";

    if (!continues || previous.kind !== kind) {
      blocks.push({ kind, level: 0, rows: [text], pageStart: page, pageEnd: page });
      return;
    }
    previous.pageEnd = page;
    // Short lines (addresses, plain lists) were not wrapped, so they stay apart.
    const wrapped =
      (before?.text.length ?? 0) >= (longest.get(before?.page ?? null) ?? 0) * 0.6 ||
      /\p{L}-$/u.test(lastRow);
    if (kind === "text" && !LIST_ITEM.test(text) && (wrapped || line.startsPage)) {
      previous.rows[previous.rows.length - 1] = joinWrapped(lastRow, text, words);
    } else {
      previous.rows.push(text);
    }
  });
  return blocks;
}

// ── Paragraphs to chunks ──────────────────────────────────────────────────────

const ABBREVIATION =
  /(^|[\s(])(dr|mr|mrs|ms|gng|g|bb|engr|atty|hon|prof|sr|jr|no|nos|blg|fig|figs|vol|pp|p|sp|spp|var|cv|st|sta|sto|ma|brgy|vs|etc|e\.g|i\.e|al|approx|inc|co|corp|dept|\p{L}|\d{1,2})\.$/iu;

/** Splits at sentence ends, but not after abbreviations, initials or "1.". */
export function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  for (const match of text.matchAll(/[.!?]["'”’)\]]*\s+(?=["'“‘(]?[\p{Lu}\d])/gu)) {
    const end = match.index + match[0].length;
    const sentence = text.slice(start, end).trim();
    if (ABBREVIATION.test(sentence)) continue;
    sentences.push(sentence);
    start = end;
  }
  const rest = text.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences;
}

function cutIfHuge(text: string): string[] {
  const parts: string[] = [];
  while (text.length > HARD_LIMIT_CHARS) {
    const space = text.lastIndexOf(" ", HARD_LIMIT_CHARS);
    const at = space > 0 ? space : HARD_LIMIT_CHARS;
    parts.push(text.slice(0, at));
    text = text.slice(at).trim();
  }
  return [...parts, text];
}

/** The smallest piece that is never cut. */
interface Unit {
  text: string;
  /** Goes before the text when it is not first in its chunk. */
  separator: "\n\n" | "\n" | " ";
  kind: Block["kind"];
  /** First row of the table this row belongs to, repeated when the table is split. */
  tableHeader?: string;
  section: string[];
  level: number;
  pageStart: number | null;
  pageEnd: number | null;
}

function toUnits(blocks: Block[]): Unit[] {
  const units: Unit[] = [];
  const path: { level: number; text: string }[] = [];
  for (const block of blocks) {
    if (block.kind === "heading") {
      while (path.length && path.at(-1)!.level >= block.level) path.pop();
      path.push({ level: block.level, text: block.rows[0]! });
    }
    const base = {
      kind: block.kind,
      level: block.level,
      section: path.map((p) => p.text),
      pageStart: block.pageStart,
      pageEnd: block.pageEnd,
    };
    const text = block.rows.join("\n");
    if (block.kind !== "table" && estimateTokens(text) <= TARGET_TOKENS) {
      units.push({ ...base, text, separator: "\n\n" });
      continue;
    }
    block.rows.forEach((row, r) => {
      const pieces = (block.kind === "table" ? [row] : splitSentences(row)).flatMap(cutIfHuge);
      pieces.forEach((piece, p) => {
        units.push({
          ...base,
          text: piece,
          separator: p > 0 ? " " : r > 0 ? "\n" : "\n\n",
          ...(block.kind === "table" && r > 0 && { tableHeader: block.rows[0]! }),
        });
      });
    });
  }
  return units;
}

/** Whole sentences from the end of a chunk, to start the next one with some context. */
function tail(units: Unit[]): string {
  const final = units.at(-1);
  if (final?.kind !== "text") return "";
  const limit = tokensOf(units) * OVERLAP;
  // Only plain running text: list items and lines would lose their meaning.
  const sentences = splitSentences(final.text.slice(final.text.lastIndexOf("\n") + 1));
  for (let i = units.length - 2; i >= 0 && units[i + 1]!.separator === " "; i--) {
    sentences.unshift(...splitSentences(units[i]!.text));
  }
  let overlap = "";
  for (const sentence of sentences.reverse()) {
    const longer = overlap ? `${sentence} ${overlap}` : sentence;
    if (estimateTokens(longer) > limit) break;
    overlap = longer;
  }
  return overlap;
}

const tokensOf = (units: Unit[]) => units.reduce((sum, u) => sum + estimateTokens(u.text), 0);

export function toChunks(lines: Line[]): Chunk[] {
  const groups: { lead: string; units: Unit[] }[] = [];
  let lead = "";
  let units: Unit[] = [];
  let tokens = 0;

  const flush = (next: Unit) => {
    // A heading belongs with the text below it.
    const carried: Unit[] = [];
    while (units.at(-1)?.kind === "heading") carried.unshift(units.pop()!);
    const overlap = carried.length || next.kind === "heading" ? "" : tail(units);
    if (units.length) groups.push({ lead, units });
    lead = next.tableHeader ?? overlap;
    units = carried;
    tokens = tokensOf(units) + estimateTokens(lead);
  };

  for (const unit of toUnits(toBlocks(lines))) {
    const size = estimateTokens(unit.text);
    const hasText = units.some((u) => u.kind !== "heading");
    const atHeading =
      unit.kind === "heading" && tokens >= (unit.level === 1 ? MIN_TOKENS_AT_CHAPTER : MIN_TOKENS);
    const full = tokens + size > MAX_TOKENS || (tokens >= MIN_TOKENS && tokens + size > TARGET_TOKENS);
    if (hasText && (atHeading || full)) flush(unit);
    units.push(unit);
    tokens += size;
  }

  // A short leftover joins the chunk before it when they are in the same section.
  const previous = groups.at(-1);
  const sameSection =
    previous && units[0] && units[0].section.join() === previous.units.at(-1)!.section.join();
  if (sameSection && tokensOf(units) < MIN_TOKENS / 2 && tokensOf(previous.units) + tokensOf(units) <= MAX_TOKENS) {
    previous.units.push(...units);
  } else if (units.length) {
    groups.push({ lead, units });
  }

  return groups
    .filter((group) => group.units.some((u) => u.kind !== "heading"))
    .map((group) => {
      const first = group.units[0]!;
      const pages = group.units.flatMap((u) => [u.pageStart, u.pageEnd]).filter((p) => p !== null);
      const body = group.units.reduce((text, u) => (text ? text + u.separator + u.text : u.text), "");
      const gap = first.kind === "table" ? "\n" : first.separator;
      // Small sections can share a chunk; name each of them.
      const sections = new Set(
        group.units.flatMap((u) => (u.kind !== "heading" && u.section.length ? [u.section.join(" > ")] : [])),
      );
      return {
        content: group.lead ? group.lead + gap + body : body,
        section: [...sections].join("; ") || null,
        pageStart: pages.length ? Math.min(...pages) : null,
        pageEnd: pages.length ? Math.max(...pages) : null,
      };
    });
}
