import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../../utils/ApiError";
import { assertAllowedType, documentFieldsSchema, identifyDocument } from "./documentInput";

const fields = { title: "Gabay sa Mais", sourceAgency: "DA-RFO II", docType: "GUIDE" };
const status = (code: number) => (e: unknown) => e instanceof ApiError && e.statusCode === code;

test("document fields: blank optional fields are treated as missing", () => {
  const parsed = documentFieldsSchema.parse({ ...fields, publishedAt: "", sourceUrl: " " });
  assert.equal(parsed.publishedAt, undefined);
  assert.equal(parsed.sourceUrl, undefined);
});

test("document fields: date and link are checked", () => {
  const ok = documentFieldsSchema.parse({
    ...fields,
    publishedAt: "2024-02-29",
    sourceUrl: "https://da.gov.ph/gabay.pdf",
  });
  assert.equal(ok.publishedAt?.toISOString(), "2024-02-29T00:00:00.000Z");

  for (const bad of [
    { publishedAt: "2023-02-29" },
    { publishedAt: "12/31/2024" },
    { sourceUrl: "javascript:alert(1)" },
    { sourceUrl: "hindi link" },
    { docType: "MEMO" },
    { title: "  " },
  ]) {
    assert.equal(documentFieldsSchema.safeParse({ ...fields, ...bad }).success, false, JSON.stringify(bad));
  }
});

test("file type: only PDF, DOCX, TXT and MD names with a fitting MIME type", () => {
  assertAllowedType("Gabay.PDF", "application/pdf");
  assertAllowedType("gabay.md", "application/octet-stream");
  for (const [name, mime] of [
    ["gabay.exe", "application/octet-stream"],
    ["gabay.pdf", "image/png"],
    ["gabay", "application/pdf"],
    ["constructor", "application/octet-stream"],
    ["gabay.constructor", "application/octet-stream"],
  ] as const) {
    assert.throws(() => assertAllowedType(name, mime), status(415), name);
  }
});

test("file content must match the extension", () => {
  const zip = (entry: string) => Buffer.concat([Buffer.from("PK\x03\x04"), Buffer.from(entry)]);

  assert.equal(identifyDocument("a.pdf", Buffer.from("%PDF-1.7 ...")).mimeType, "application/pdf");
  assert.equal(identifyDocument("a.docx", zip("word/document.xml")).extension, "docx");
  assert.equal(identifyDocument("a.txt", Buffer.from("Peñablanca, 120 kg/ha")).extension, "txt");

  assert.throws(() => identifyDocument("a.pdf", Buffer.from("MZ not a pdf")), status(415));
  assert.throws(() => identifyDocument("a.docx", zip("xl/workbook.xml")), status(415));
  assert.throws(() => identifyDocument("a.txt", Buffer.from([0x50, 0x65, 0xf1, 0x61])), status(415));
  assert.throws(() => identifyDocument("a.md", Buffer.from("a\0b")), status(415));
  assert.throws(() => identifyDocument("a.txt", Buffer.alloc(0)), status(400));
});
