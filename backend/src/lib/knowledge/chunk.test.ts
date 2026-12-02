import { test } from "node:test";
import assert from "node:assert/strict";
import { splitSentences, toChunks } from "./chunk";
import { estimateTokens, toLines } from "./clean";
import { enrichChunks } from "./enrich";
import type { LlmCall, LlmProvider } from "./llm";

const chunksOf = (...pages: string[]) => toChunks(toLines(pages.map((text, i) => ({ page: i + 1, text }))));
const sentence = (n: number) =>
  `Sentence ${n} says to apply ${n}.5 kg of urea per hectare before the rain comes in Peñablanca.`;
const sentences = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => sentence(from + i));

test("sentences are not split at abbreviations, decimals or numbering", () => {
  assert.deepEqual(
    splitSentences("Ayon kay Dr. Cruz at Gng. M. Cañete, 2.5 kg. Spodoptera sp. Larvae: see Fig. 2. Mag-ani na! 1. Una."),
    ["Ayon kay Dr. Cruz at Gng. M. Cañete, 2.5 kg.", "Spodoptera sp. Larvae: see Fig. 2. Mag-ani na!", "1. Una."],
  );
});

test("wrapped lines are joined; only hyphens added by the printer are removed", () => {
  const [chunk] = chunksOf(
    "Use the right amount of fertil-\nizer when you mag-\nani ng mais during the dry months of the\nyear. Huwag mag-ani kapag basa.\n- Unang bagay\n- Ikalawang bagay",
  );
  assert.equal(
    chunk!.content,
    "Use the right amount of fertilizer when you mag-ani ng mais during the dry months of the year. Huwag mag-ani kapag basa.\n- Unang bagay\n- Ikalawang bagay",
  );
});

test("a sentence that goes on after a page break stays whole", () => {
  const [chunk] = chunksOf("Apply the second dose when the plants", "reach knee height.\n\nWater well.");
  assert.equal(chunk!.content, "Apply the second dose when the plants reach knee height.\n\nWater well.");
  assert.deepEqual([chunk!.pageStart, chunk!.pageEnd], [1, 2]);
});

test("long text: right sizes, whole sentences, nothing lost, small overlap", () => {
  const all = sentences(1, 200);
  const paragraphs = Array.from({ length: 10 }, (_, i) => all.slice(i * 20, i * 20 + 20).join(" "));
  const chunks = chunksOf(`# Abono\n\n${paragraphs.join("\n\n")}`);
  assert.ok(chunks.length > 5);

  for (const [i, chunk] of chunks.entries()) {
    const tokens = estimateTokens(chunk.content);
    assert.ok(tokens <= 820, `chunk ${i}: ${tokens}`);
    if (i < chunks.length - 1) assert.ok(tokens >= 300, `chunk ${i}: ${tokens}`);
    assert.equal(chunk.section, "Abono");
    assert.match(chunk.content, i === 0 ? /^Abono\n\nSentence 1 / : /^Sentence \d+ /);
    assert.match(chunk.content, /Peñablanca\.$/);
  }
  const found = chunks.map((c) => c.content.match(/Sentence \d+ [^]*?Peñablanca\./g)!);
  assert.deepEqual([...new Set(found.flat())], all);
  for (let i = 1; i < found.length; i++) {
    const shared = found[i]!.filter((s) => found[i - 1]!.includes(s)).length;
    assert.ok(shared >= 1 && shared / found[i - 1]!.length <= 0.2, `overlap ${shared} of ${found[i - 1]!.length}`);
  }
});

test("long tables are split between rows, and the header row is repeated", () => {
  const rows = Array.from({ length: 150 }, (_, i) => `Variety ${i} | ${i}.25 t/ha | ${100 + i} days`);
  const chunks = chunksOf(`Table 1. Yields\n\nVariety | Yield | Maturity\n${rows.join("\n")}`);
  assert.ok(chunks.length > 1);
  for (const chunk of chunks.slice(1)) assert.match(chunk.content, /^Variety \| Yield \| Maturity\nVariety \d+ \|/);
  const lines = chunks.flatMap((c) => c.content.split("\n"));
  assert.deepEqual(lines.filter((l) => /^Variety \d/.test(l)), rows);
});

test("sections: new chapters start a chunk, headings stay with their text, small sections share one", () => {
  const body = (n: number) => sentences(n, n + 13).join(" ");
  const chunks = chunksOf(
    `# Peste\n\n## Harabas\n\n${body(1)}\n\n## Borer\n\n${body(20)}\n\n# Sakit\n\n## Kalawang\n\nMaikli.\n\n## Pagkabulok\n\nMaikli rin.\n\n## Walang laman`,
  );
  assert.deepEqual(chunks.map((c) => c.section), ["Peste > Harabas", "Peste > Borer", "Sakit > Kalawang; Sakit > Pagkabulok"]);
  assert.match(chunks[1]!.content, /^Borer\n\nSentence 20 /);
  assert.match(chunks[2]!.content, /^Sakit\n\nKalawang\n\nMaikli\.\n\nPagkabulok\n\nMaikli rin\./);
});

test("text without any sentence end is still limited in size", () => {
  const chunks = chunksOf("salita ".repeat(3000));
  assert.ok(chunks.every((c) => c.content.length <= 6100));
  assert.equal(chunks.map((c) => c.content).join(" ").split(/\s+/).length, 3000);
});

test("headings alone do not make a chunk", () => {
  assert.deepEqual(chunksOf("# Pamagat\n\n## Isa pa"), []);
});

// ── Enrichment ────────────────────────────────────────────────────────────────

test("labels are matched to their chunk, and the chunk text stays as it was", async () => {
  const chunks = Array.from({ length: 10 }, (_, i) => ({
    content: `Text ${i}`, section: i ? `Part ${i}` : null, pageStart: i + 1, pageEnd: i + 1,
  }));
  const calls: LlmCall[] = [];
  const llm: LlmProvider = {
    async generateJson(call) {
      calls.push(call);
      const numbers = /parts ([\d, ]+) of/.exec(call.prompt)![1]!.split(", ").map(Number);
      const parts = numbers.reverse().map((number) => ({
        number, topic: `Topic ${number}`, cropStages: ["SILKING", "SILKING"],
        pests: ["Harabas", "harabas ", ""], diseases: [], context: "Mula sa gabay.",
      }));
      return JSON.stringify({ parts });
    },
  };
  const result = await enrichChunks(chunks, { title: "Gabay", sourceAgency: "DA" }, llm, new AbortController().signal);
  assert.equal(calls.length, 2);
  assert.deepEqual(result.map((c) => c.topic), chunks.map((_, i) => `Topic ${i + 1}`));
  assert.deepEqual(result.map((c) => c.content), chunks.map((c) => c.content));
  assert.deepEqual(result[0]!.cropStages, ["SILKING"]);
  assert.equal(result[0]!.pests.length, 1);
});

test("made-up crop stages and missing chunks are refused", async () => {
  const chunk = { content: "x", section: null, pageStart: 4, pageEnd: 5 };
  const good = { number: 1, topic: "t", cropStages: [], pests: [], diseases: [], context: "c" };
  for (const parts of [[], [{ ...good, cropStages: ["BLOOMING"] }], [good, good]]) {
    const llm: LlmProvider = { generateJson: async () => JSON.stringify({ parts }) };
    await assert.rejects(
      enrichChunks([chunk], { title: "t", sourceAgency: "a" }, llm, new AbortController().signal),
      /pahina 4 hanggang 5/,
    );
  }
});
