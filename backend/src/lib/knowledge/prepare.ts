import { toChunks } from "./chunk";
import { filterLines, toLines, type DroppedLine } from "./clean";
import { enrichChunks, type EnrichedChunk } from "./enrich";
import { extractText } from "./extract";
import type { LlmProvider } from "./llm";
import { KnowledgeProcessingError, type JobContext } from "./queue";

export interface SourceDocument {
  data: Buffer;
  mimeType: string;
  title: string;
  sourceAgency: string;
}

/** Everything from the uploaded file to chunks that are ready to be embedded. Saves nothing. */
export async function prepareChunks(
  document: SourceDocument,
  llm: LlmProvider,
  { signal, setStage }: Pick<JobContext, "signal" | "setStage">,
): Promise<{ chunks: EnrichedChunk[]; dropped: DroppedLine[] }> {
  await setStage("EXTRACTING");
  const pages = await extractText(document, llm, signal);

  await setStage("CLEANING");
  const { kept, dropped } = await filterLines(toLines(pages), document.title, llm, signal);
  const chunks = toChunks(kept);
  if (chunks.length === 0) {
    throw new KnowledgeProcessingError("Walang nakitang nilalaman tungkol sa mais sa dokumento.");
  }

  await setStage("ENRICHING");
  return { chunks: await enrichChunks(chunks, document, llm, signal), dropped };
}
