import "dotenv/config";
import fs from "fs";
import path from "path";
import { estimateTokens } from "../lib/knowledge/clean";
import { identifyDocument } from "../lib/knowledge/documentInput";
import { createLlmProvider } from "../lib/knowledge/llmProvider";
import { prepareChunks } from "../lib/knowledge/prepare";

/**
 * Shows what would be removed from a local file and the chunks that would be made. Saves nothing.
 *   npx tsx src/scripts/test-chunks.ts "C:\path\to\guide.pdf" "Title" "Agency"
 */
async function main() {
  const [file, title, sourceAgency = "Unknown agency"] = process.argv.slice(2);
  if (!file) throw new Error("Give the path of a PDF, DOCX, TXT or MD file.");
  const data = fs.readFileSync(file);
  const { chunks, dropped } = await prepareChunks(
    { data, mimeType: identifyDocument(file, data).mimeType, title: title ?? path.parse(file).name, sourceAgency },
    createLlmProvider(),
    {
      signal: new AbortController().signal,
      setStage: async (stage) => console.log(`[${stage}]`),
    },
  );

  console.log(`\n===== Removed lines: ${dropped.length} =====`);
  for (const { reason, page, text } of dropped) console.log(`${reason}${page ? ` p.${page}` : ""}: ${text}`);

  chunks.forEach((chunk, i) => {
    const { content, pageStart, pageEnd, ...labels } = chunk;
    const pages = pageStart ? `, pages ${pageStart}-${pageEnd}` : "";
    console.log(`\n===== Chunk ${i + 1} of ${chunks.length} (about ${estimateTokens(content)} tokens${pages}) =====`);
    console.log(JSON.stringify(labels, null, 2));
    console.log(`-----\n${content}`);
  });
}

main().catch((error: unknown) => {
  console.error("Failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
