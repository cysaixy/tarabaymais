import { createHash } from "crypto";
import { Request, Response } from "express";
import { KnowledgeDocStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { ApiError } from "../utils/ApiError";
import { RagService } from "../services/rag.service";
import { documentFieldsSchema, identifyDocument } from "../lib/knowledge/documentInput";
import { knowledgeQueue } from "../lib/knowledge/processor";
import { deleteDocumentFile, saveDocumentFile } from "../lib/knowledge/storage";

// Error messages here are in Filipino because the admin page shows them as they are.

const documentSelect = {
  id: true,
  title: true,
  sourceAgency: true,
  docType: true,
  sourceUrl: true,
  publishedAt: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
  status: true,
  stage: true,
  attempts: true,
  error: true,
  createdAt: true,
  updatedAt: true,
  uploader: { select: { id: true, firstName: true, lastName: true } },
  _count: { select: { chunks: true } },
} satisfies Prisma.KnowledgeDocumentSelect;

function toResponse(
  document: Prisma.KnowledgeDocumentGetPayload<{ select: typeof documentSelect }>,
) {
  const { _count, uploader, publishedAt, ...rest } = document;
  return {
    ...rest,
    publishedAt: publishedAt?.toISOString().slice(0, 10) ?? null,
    uploadedBy: { id: uploader.id, name: `${uploader.firstName} ${uploader.lastName}`.trim() },
    chunkCount: _count.chunks,
  };
}

async function sendDocument(res: Response, id: string): Promise<void> {
  const document = await prisma.knowledgeDocument.findUnique({ where: { id }, select: documentSelect });
  if (!document) throw ApiError.notFound("Hindi nakita ang dokumento.");
  sendSuccess(res, 200, { data: { document: toResponse(document) } });
}

async function assertNotUploadedYet(contentHash: string): Promise<void> {
  const existing = await prisma.knowledgeDocument.findUnique({
    where: { contentHash },
    select: { id: true, title: true, status: true },
  });
  if (!existing) return;
  throw new ApiError(409, `Na-upload na ang dokumentong ito bilang "${existing.title}".`, {
    code: "DUPLICATE_DOCUMENT",
    documentId: existing.id,
    status: existing.status,
  });
}

/** Storage problems: details go to the server log, a plain message to the officer. */
function storageFailed(error: unknown): never {
  console.error("[Knowledge] Storage request failed:", error);
  throw new ApiError(502, "May problema sa imbakan ng mga dokumento. Subukan muli mamaya.", {
    code: "STORAGE_ERROR",
  });
}

/**
 * POST /api/v1/admin/knowledge/documents (multipart, field "file")
 * Saves the file and queues it; processing happens in the background.
 */
export const createDocument = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) throw ApiError.badRequest("Pumili muna ng dokumentong ia-upload.");

  const parsed = documentFieldsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    throw ApiError.badRequest(
      "Kulang o mali ang impormasyon ng dokumento.",
      parsed.error.flatten().fieldErrors,
    );
  }

  const { buffer, originalname, size } = req.file;
  const { extension, mimeType } = identifyDocument(originalname, buffer);
  const contentHash = createHash("sha256").update(buffer).digest("hex");
  await assertNotUploadedYet(contentHash);

  const fileUrl = `${contentHash}.${extension}`;
  await saveDocumentFile(fileUrl, buffer, mimeType).catch(storageFailed);

  const { title, sourceAgency, docType, publishedAt, sourceUrl } = parsed.data;
  const document = await prisma.knowledgeDocument
    .create({
      data: {
        title,
        sourceAgency,
        docType,
        publishedAt: publishedAt ?? null,
        sourceUrl: sourceUrl ?? null,
        fileUrl,
        fileName: originalname.slice(-255),
        mimeType,
        fileSize: size,
        contentHash,
        uploadedBy: req.user!.id,
      },
      select: documentSelect,
    })
    .catch(async (error: unknown) => {
      // The same file was uploaded twice at the same moment.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        await assertNotUploadedYet(contentHash);
      }
      throw error;
    });

  await knowledgeQueue.enqueue(document.id);
  sendSuccess(res, 202, {
    data: { document: toResponse(document) },
    message: "Natanggap ang dokumento at ipoproseso na ito.",
  });
});

const listSchema = z.object({ status: z.enum(KnowledgeDocStatus).optional() });

/** GET /api/v1/admin/knowledge/documents?status=PENDING */
export const listDocuments = asyncHandler(async (req: Request, res: Response) => {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) {
    throw ApiError.badRequest("Mali ang napiling katayuan.", parsed.error.flatten().fieldErrors);
  }
  const documents = await prisma.knowledgeDocument.findMany({
    where: parsed.data.status ? { status: parsed.data.status } : {},
    orderBy: { createdAt: "desc" },
    take: 200,
    select: documentSelect,
  });
  sendSuccess(res, 200, { data: { documents: documents.map(toResponse) } });
});

/** GET /api/v1/admin/knowledge/documents/:id */
export const getDocument = asyncHandler(async (req: Request, res: Response) => {
  await sendDocument(res, req.params["id"] as string);
});

/**
 * DELETE /api/v1/admin/knowledge/documents/:id
 * Removes the stored file, the document and its chunks. If it is being
 * processed, the worker notices and stops.
 */
export const deleteDocument = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params["id"] as string;
  const document = await prisma.knowledgeDocument.findUnique({
    where: { id },
    select: { fileUrl: true },
  });
  if (!document) throw ApiError.notFound("Hindi nakita ang dokumento.");

  // File first: while the row exists, the same file can't be uploaded again, so this
  // can never remove a newer upload's file. A failed delete can simply be retried.
  await deleteDocumentFile(document.fileUrl).catch(storageFailed);
  const { count } = await prisma.knowledgeDocument.deleteMany({ where: { id } });
  await RagService.clearChunkCache();

  sendSuccess(res, 200, { data: { deleted: count } });
});

// ── Review ────────────────────────────────────────────────────────────────────

/** Explains why a status change was not possible: the document is gone, or no longer in that status. */
async function wrongStatus(id: string, message: string): Promise<never> {
  const document = await prisma.knowledgeDocument.findUnique({ where: { id }, select: { status: true } });
  if (!document) throw ApiError.notFound("Hindi nakita ang dokumento.");
  throw new ApiError(409, message, { code: "WRONG_STATUS", status: document.status });
}

const chunkPageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** GET /api/v1/admin/knowledge/documents/:id/chunks?page=1&pageSize=20 — what an approval would publish. */
export const listDocumentChunks = asyncHandler(async (req: Request, res: Response) => {
  const documentId = req.params["id"] as string;
  const parsed = chunkPageSchema.safeParse(req.query);
  if (!parsed.success) {
    throw ApiError.badRequest("Mali ang hiniling na pahina.", parsed.error.flatten().fieldErrors);
  }
  const { page, pageSize } = parsed.data;

  const document = await prisma.knowledgeDocument.findUnique({
    where: { id: documentId },
    select: { _count: { select: { chunks: true } } },
  });
  if (!document) throw ApiError.notFound("Hindi nakita ang dokumento.");

  const chunks = await prisma.knowledgeChunk.findMany({
    where: { documentId },
    orderBy: { chunkIndex: "asc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: { id: true, chunkIndex: true, title: true, section: true, content: true, metadata: true },
  });
  sendSuccess(res, 200, { data: { chunks, page, pageSize, total: document._count.chunks } });
});

/** POST /api/v1/admin/knowledge/documents/:id/approve — REVIEW to ACTIVE; farmers' answers may now use it. */
export const approveDocument = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params["id"] as string;
  const { count } = await prisma.knowledgeDocument.updateMany({
    where: { id, status: KnowledgeDocStatus.REVIEW },
    data: { status: KnowledgeDocStatus.ACTIVE },
  });
  if (count === 0) await wrongStatus(id, "Ang mga dokumentong naghihintay ng pagsusuri lamang ang maaaring aprubahan.");
  await RagService.clearChunkCache();
  console.info(`[Knowledge] ${req.user!.id} approved ${id}`);
  await sendDocument(res, id);
});

const rejectSchema = z.object({
  reason: z
    .string("Ilagay ang dahilan.")
    .trim()
    .min(3, "Ilagay ang dahilan.")
    .max(500, "Masyadong mahaba ang dahilan."),
});

/** POST /api/v1/admin/knowledge/documents/:id/reject { reason } — REVIEW to FAILED, and its chunks are deleted. */
export const rejectDocument = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params["id"] as string;
  const parsed = rejectSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    throw ApiError.badRequest("Kailangan ng dahilan sa pagtanggi.", parsed.error.flatten().fieldErrors);
  }
  const rejected = await prisma.$transaction(async (tx) => {
    const { count } = await tx.knowledgeDocument.updateMany({
      where: { id, status: KnowledgeDocStatus.REVIEW },
      data: { status: KnowledgeDocStatus.FAILED, error: parsed.data.reason },
    });
    if (count > 0) await tx.knowledgeChunk.deleteMany({ where: { documentId: id } });
    return count > 0;
  });
  if (!rejected) await wrongStatus(id, "Ang mga dokumentong naghihintay ng pagsusuri lamang ang maaaring tanggihan.");
  console.info(`[Knowledge] ${req.user!.id} rejected ${id}`);
  await sendDocument(res, id);
});

/** POST /api/v1/admin/knowledge/documents/:id/reprocess — FAILED (or rejected) back to the queue. */
export const reprocessDocument = asyncHandler(async (req: Request, res: Response) => {
  const id = req.params["id"] as string;
  const { count } = await prisma.knowledgeDocument.updateMany({
    where: { id, status: KnowledgeDocStatus.FAILED },
    data: { status: KnowledgeDocStatus.PENDING, stage: null, error: null, attempts: 0 },
  });
  if (count === 0) await wrongStatus(id, "Ang mga dokumentong hindi natuloy lamang ang maaaring iproseso muli.");
  await knowledgeQueue.enqueue(id);
  await sendDocument(res, id);
});
