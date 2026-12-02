import "dotenv/config";
import fs from "fs";
import { identifyDocument } from "../lib/knowledge/documentInput";
import { extractText } from "../lib/knowledge/extract";
import { createLlmProvider } from "../lib/knowledge/llmProvider";

/**
 * Shows the text the knowledge base would read from a local file. Saves nothing.
 *   npx tsx src/scripts/test-extract.ts "C:\path\to\guide.pdf"
 */
async function main() {
  const file = process.argv[2];
  if (!file) throw new Error("Give the path of a PDF, DOCX, TXT or MD file.");
  const data = fs.readFileSync(file);
  const { mimeType } = identifyDocument(file, data);
  const pages = await extractText({ data, mimeType }, createLlmProvider(), new AbortController().signal);
  for (const { page, text, transcribed } of pages) {
    console.log(`\n===== ${page ? `Page ${page}` : "Document"}${transcribed ? " (read by AI)" : ""} =====\n${text}`);
  }
}

main().catch((error: unknown) => {
  console.error("Failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
