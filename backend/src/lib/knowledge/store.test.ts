import { test } from "node:test";
import assert from "node:assert/strict";
import type { EnrichedChunk } from "./enrich";
import { embedChunks, saveChunks } from "./store";

const signal = new AbortController().signal;
const chunks = Array.from({ length: 45 }, (_, i): EnrichedChunk => ({
  content: `Text ${i}`, section: null, pageStart: i + 1, pageEnd: i + 1,
  topic: "t", cropStages: [], pests: [], diseases: [], context: `Context ${i}.`,
}));

test("chunks are embedded in small batches, in order, with their context sentence", async () => {
  const calls: string[][] = [];
  const vectors = await embedChunks(chunks, signal, async (texts) => {
    calls.push(texts);
    return texts.map((t) => [Number(/Text (\d+)/.exec(t)![1])]);
  });
  assert.deepEqual(calls.map((c) => c.length), [20, 20, 5]);
  assert.equal(calls[0]![0], "Context 0.\n\nText 0");
  assert.deepEqual(vectors, chunks.map((_, i) => [i]));
});

test("a used-up embedding limit names itself clearly and stops", async () => {
  let calls = 0;
  const embed = async () => {
    calls++;
    throw Object.assign(new Error('{"quotaId":"EmbedContentRequestsPerDayPerProject"}'), { status: 429 });
  };
  await assert.rejects(embedChunks(chunks, signal, embed), /Subukan muli bukas/);
  assert.equal(calls, 1);
});

test("chunks without an embedding are never saved", async () => {
  const document = { title: "t", sourceAgency: "a", docType: "GUIDE" };
  await assert.rejects(saveChunks({ documentId: "x", attempt: 1 }, document, chunks, [[1]]), /exactly one/);
});
