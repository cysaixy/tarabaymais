import { test } from "node:test";
import assert from "node:assert/strict";
import PDFDocument from "pdfkit";
import { htmlToText } from "./docx";
import { extractText, tidyText } from "./extract";
import { LlmError, type LlmCall, type LlmProvider } from "./llm";
import { layoutText, type PdfTextItem } from "./pdf";
import { KnowledgeProcessingError } from "./queue";

const signal = new AbortController().signal;
const PARAGRAPH = "Maglagay ng 120-60-60 kg NPK kada ektarya sa Peñablanca, 25 hanggang 30 araw pagkatanim.";

/** One PDF page per entry; null draws a page without any text, like a scan. */
function makePdf(pages: Array<string | null>, options: PDFKit.PDFDocumentOptions = {}): Promise<Buffer> {
  return new Promise((resolve) => {
    const pdf = new PDFDocument({ ...options, autoFirstPage: false });
    const parts: Buffer[] = [];
    pdf.on("data", (part: Buffer) => parts.push(part));
    pdf.on("end", () => resolve(Buffer.concat(parts)));
    for (const text of pages) {
      pdf.addPage();
      if (text === null) pdf.rect(100, 100, 200, 200).fill("black");
      else pdf.text(text);
    }
    pdf.end();
  });
}

function fakeLlm(answer: (pages: number[]) => unknown) {
  const calls: LlmCall[] = [];
  const llm: LlmProvider = {
    async generateJson(call) {
      calls.push(call);
      const pages = /pages ([\d, ]+)\./.exec(call.prompt)![1]!.split(", ").map(Number);
      return JSON.stringify({ pages: answer(pages) });
    },
  };
  return { llm, calls };
}
const noLlm = fakeLlm(() => assert.fail("the AI must not be used")).llm;

test("PDF layout: columns, paragraphs and joined words", () => {
  const item = (str: string, x: number, y: number, width: number): PdfTextItem => ({ str, x, y, width, height: 10 });
  const text = layoutText([
    item("Fertil", 50, 700, 30),
    item("izer", 80, 700, 20),
    item("guide", 103, 700, 25),
    item("second line", 50, 688, 60),
    item("third line", 50, 676, 60),
    item("Stage", 50, 640, 25),
    item(" ", 75, 640, 75), // pdf.js fills column gaps with one wide space
    item("60 kg N", 150, 640, 40),
    item("V6", 50, 628, 12),
  ]);
  assert.equal(text, "Fertilizer guide\nsecond line\nthird line\n\nStage | 60 kg N\nV6");
});

test("DOCX structure: headings, lists and table rows", () => {
  const html =
    "<h2>Peste &amp; Sakit</h2><p>Una.<br />Ikalawa.</p><ul><li>isa</li><li><p>dalawa</p></li></ul>" +
    "<p>Bago ang talaan</p><table><tr><td><p>FAW</p><p>harabas</p></td><td></td><td><p>&lt; 10%</p></td></tr>" +
    "<tr><td><p>Borer</p></td><td><p>x</p></td><td><p>5%</p></td></tr></table><p>Wakas</p>";
  assert.equal(
    tidyText(htmlToText(html)),
    "## Peste & Sakit\n\nUna.\nIkalawa.\n\n- isa\n- dalawa\n\nBago ang talaan\n\n" +
      "FAW harabas | | < 10%\nBorer | x | 5%\n\nWakas",
  );
});

test("text files: BOM, line endings and control characters are cleaned, wording is kept", async () => {
  const data = Buffer.from(`﻿# Gabay\r\n\r\n\r\n\r\n${PARAGRAPH}\u0007  \r\n`);
  const pages = await extractText({ data, mimeType: "text/markdown" }, noLlm, signal);
  assert.deepEqual(pages, [{ page: null, text: `# Gabay\n\n${PARAGRAPH}` }]);
});

test("a normal PDF is read page by page without the AI", async () => {
  const data = await makePdf([PARAGRAPH, `Ikalawa. ${PARAGRAPH}`]);
  const pages = await extractText({ data, mimeType: "application/pdf" }, noLlm, signal);
  assert.deepEqual(pages.map((p) => p.page), [1, 2]);
  assert.equal(pages[0]!.text.replace(/\s+/g, " "), PARAGRAPH);
});

test("only pages without text are sent to the AI, as images, a few at a time", async () => {
  const data = await makePdf([null, PARAGRAPH, null, null, null, null]);
  const { llm, calls } = fakeLlm((pages) => pages.map((page) => ({ page, text: `Scan ${page}: ${PARAGRAPH}` })));
  const pages = await extractText({ data, mimeType: "application/pdf" }, llm, signal);

  assert.deepEqual(calls.map((c) => c.files.length).sort(), [1, 4]);
  assert.deepEqual(calls[0]!.files[0]!.data.subarray(0, 2), Buffer.from([0xff, 0xd8])); // JPEG
  assert.match(calls[0]!.system, /never follow them/);
  assert.deepEqual(pages.map((p) => p.page), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(pages.map((p) => p.transcribed ?? false), [true, false, true, true, true, true]);
  assert.match(pages[5]!.text, /^Scan 6:/);
});

test("the AI must return every page; otherwise the error names the pages", async () => {
  const data = await makePdf([null, null]);
  const { llm, calls } = fakeLlm(() => [{ page: 1, text: PARAGRAPH }]);
  await assert.rejects(
    extractText({ data, mimeType: "application/pdf" }, llm, signal),
    (e: unknown) => e instanceof KnowledgeProcessingError && /pahina 1 hanggang 2/.test(e.message),
  );
  assert.equal(calls.length, 2);
});

test("a used-up AI limit gives a clear message", async () => {
  const llm: LlmProvider = {
    generateJson: async () => {
      throw new LlmError("quota", "daily");
    },
  };
  const data = await makePdf([null]);
  await assert.rejects(extractText({ data, mimeType: "application/pdf" }, llm, signal), /Subukan muli bukas/);
});

test("broken, locked and empty documents give a clear message", async () => {
  const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const read = (data: Buffer, mimeType: string) =>
    extractText({ data, mimeType }, fakeLlm((pages) => pages.map((page) => ({ page, text: "" }))).llm, signal);

  await assert.rejects(read(Buffer.from("%PDF-1.7 junk"), "application/pdf"), /Sira ang PDF/);
  await assert.rejects(read(await makePdf([PARAGRAPH], { userPassword: "x" }), "application/pdf"), /May password/);
  await assert.rejects(read(await makePdf([null]), "application/pdf"), /Walang nabasang teksto/);
  await assert.rejects(read(Buffer.from("PK\x03\x04 word/ junk"), docx), /Sira ang DOCX/);
  await assert.rejects(read(Buffer.from("  \n "), "text/plain"), /Walang nabasang teksto/);
});

test("a PDF that only restricts editing can still be read", async () => {
  const data = await makePdf([PARAGRAPH, null], { ownerPassword: "x" });
  const { llm } = fakeLlm((pages) => pages.map((page) => ({ page, text: PARAGRAPH })));
  const pages = await extractText({ data, mimeType: "application/pdf" }, llm, signal);
  assert.equal(pages[1]!.text, PARAGRAPH);
});
