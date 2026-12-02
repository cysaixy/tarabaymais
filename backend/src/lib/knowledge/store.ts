import { KnowledgeDocStatus, Prisma } from "@prisma/client";
import prisma from "../../config/prisma";
import { EmbeddingService } from "../../services/embedding.service";
import type { EnrichedChunk } from "./enrich";
import { toLlmError } from "./geminiProvider";
import { ownedBy } from "./jobStore";
import { explainLlmError, retryWhileBusy } from "./llm";
import { JobLostError, type KnowledgeJob } from "./queue";

/** Small enough for the free tier's per-minute limits; Gemini allows up to 100. */
const TEXTS_PER_CALL = 20;
const ROWS_PER_INSERT = 50;
const MAX_SOURCE_CHARS = 255; // knowledge_chunks.source

/** The context sentence helps searching; it is not part of the text people see. */
export const embeddingText = (chunk: EnrichedChunk) => `${chunk.context}\n\n${chunk.content}`;

/** Embeds every chunk with the same model as the search queries, in the same order. */
export async function embedChunks(
  chunks: EnrichedChunk[],
  signal: AbortSignal,
  embed: (texts: string[], signal: AbortSignal) => Promise<number[][]> = EmbeddingService.generateEmbeddings,
): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let i = 0; i < chunks.length; i += TEXTS_PER_CALL) {
    const batch = chunks.slice(i, i + TEXTS_PER_CALL);
    const found = await retryWhileBusy(
      (callSignal) =>
        embed(batch.map(embeddingText), callSignal).catch((error: unknown) => {
          throw toLlmError(error);
        }),
      signal,
    ).catch((error: unknown) => explainLlmError(error, batch[0]!.pageStart, batch.at(-1)!.pageEnd));
    vectors.push(...found);
  }
  return vectors;
}

/**
 * Saves all chunks and moves the document to REVIEW, or changes nothing.
 * Until an officer approves the document, searches ignore these chunks.
 */
export async function saveChunks(
  job: KnowledgeJob,
  document: { title: string; sourceAgency: string; docType: string },
  chunks: EnrichedChunk[],
  vectors: number[][],
): Promise<void> {
  if (vectors.length !== chunks.length) throw new Error("Every chunk needs exactly one embedding");
  const source = `${document.sourceAgency}: ${document.title}`.slice(0, MAX_SOURCE_CHARS);

  await prisma.$transaction(
    async (tx) => {
      // First, so the row stays locked: the document can't be deleted or taken over meanwhile.
      const { count } = await tx.knowledgeDocument.updateMany({
        where: ownedBy(job),
        data: { status: KnowledgeDocStatus.REVIEW, stage: null, error: null },
      });
      if (count === 0) throw new JobLostError("Document was deleted or taken over");

      await tx.knowledgeChunk.deleteMany({ where: { documentId: job.documentId } });
      for (let i = 0; i < chunks.length; i += ROWS_PER_INSERT) {
        const rows = chunks.slice(i, i + ROWS_PER_INSERT).map((chunk, j) => {
          const { content, section, topic, ...metadata } = chunk;
          return Prisma.sql`(
            gen_random_uuid()::text, ${topic}, ${source}, ${document.docType}, ${content},
            ${JSON.stringify(vectors[i + j])}::vector, NOW(),
            ${job.documentId}, ${i + j}, ${section}, ${JSON.stringify(metadata)}::jsonb
          )`;
        });
        await tx.$executeRaw`
          INSERT INTO knowledge_chunks
            (id, title, source, category, content, embedding, created_at,
             document_id, chunk_index, section, metadata)
          VALUES ${Prisma.join(rows)}`;
      }
    },
    { maxWait: 15_000, timeout: 120_000 },
  );
}
