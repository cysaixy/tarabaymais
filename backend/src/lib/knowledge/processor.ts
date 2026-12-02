import { createHash } from "crypto";
import prisma from "../../config/prisma";
import { jobStore } from "./jobStore";
import { createLlmProvider } from "./llmProvider";
import { prepareChunks } from "./prepare";
import { InProcessQueue, KnowledgeProcessingError, type JobContext, type KnowledgeQueue } from "./queue";
import { readDocumentFile } from "./storage";
import { embedChunks, saveChunks } from "./store";

/**
 * Turns one uploaded document into knowledge chunks.
 *
 * The document ends in REVIEW; an officer must approve it before it is used in answers.
 */
async function processDocument(job: JobContext): Promise<void> {
  const document = await prisma.knowledgeDocument.findUnique({
    where: { id: job.documentId },
    select: {
      fileUrl: true,
      contentHash: true,
      mimeType: true,
      title: true,
      sourceAgency: true,
      docType: true,
    },
  });
  await job.setStage("EXTRACTING"); // also stops here if the document was just deleted
  if (!document) return;

  const data = await readDocumentFile(document.fileUrl);
  if (createHash("sha256").update(data).digest("hex") !== document.contentHash) {
    throw new KnowledgeProcessingError("Hindi tugma ang naka-save na dokumento sa na-upload. I-upload ito muli.");
  }

  const { chunks, dropped } = await prepareChunks({ ...document, data }, createLlmProvider(), job);

  await job.setStage("EMBEDDING");
  const vectors = await embedChunks(chunks, job.signal);
  job.signal.throwIfAborted();
  await saveChunks(job, document, chunks, vectors);
  console.info(
    `[Knowledge] ${job.documentId} is ready for review: ${chunks.length} chunks, ${dropped.length} lines removed.`,
  );
}

export const knowledgeQueue: KnowledgeQueue = new InProcessQueue(jobStore, processDocument);
