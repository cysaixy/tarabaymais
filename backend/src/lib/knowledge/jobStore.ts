import { KnowledgeDocStatus } from "@prisma/client";
import prisma from "../../config/prisma";
import type { JobStore, KnowledgeJob } from "./queue";

/** The worker refreshes its document every minute, so this long without a sign means it died. */
const STUCK_AFTER_MS = 5 * 60_000;
const MAX_ATTEMPTS = 3;

const GAVE_UP = `Naantala ang pagproseso nang ${MAX_ATTEMPTS} beses kaya itinigil na ito.`;

/** Matches only while this run still owns the document. */
export const ownedBy = (job: KnowledgeJob) => ({
  id: job.documentId,
  status: KnowledgeDocStatus.PROCESSING,
  attempts: job.attempt,
});

export const jobStore: JobStore = {
  async claimNext() {
    for (;;) {
      const next = await prisma.knowledgeDocument.findFirst({
        where: { status: KnowledgeDocStatus.PENDING },
        orderBy: { createdAt: "asc" },
        select: { id: true, attempts: true },
      });
      if (!next) return null;

      // Matching on status and attempts lets only one server win the document.
      const attempt = next.attempts + 1;
      const { count } = await prisma.knowledgeDocument.updateMany({
        where: { id: next.id, status: KnowledgeDocStatus.PENDING, attempts: next.attempts },
        data: { status: KnowledgeDocStatus.PROCESSING, attempts: attempt, stage: null, error: null },
      });
      if (count === 1) return { documentId: next.id, attempt };
    }
  },

  async touch(job, stage) {
    const { count } = await prisma.knowledgeDocument.updateMany({
      where: ownedBy(job),
      data: { updatedAt: new Date(), ...(stage && { stage }) },
    });
    return count === 1;
  },

  async release(job) {
    await prisma.knowledgeDocument.updateMany({
      where: ownedBy(job),
      data: { status: KnowledgeDocStatus.PENDING, stage: null },
    });
  },

  async fail(job, message) {
    await prisma.knowledgeDocument.updateMany({
      where: ownedBy(job),
      // The stage stays, so the officer can see which step failed.
      data: { status: KnowledgeDocStatus.FAILED, error: message },
    });
  },

  async recoverStuck() {
    const stuck = {
      status: KnowledgeDocStatus.PROCESSING,
      updatedAt: { lt: new Date(Date.now() - STUCK_AFTER_MS) },
    };
    const failed = await prisma.knowledgeDocument.updateMany({
      where: { ...stuck, attempts: { gte: MAX_ATTEMPTS } },
      data: { status: KnowledgeDocStatus.FAILED, error: GAVE_UP },
    });
    const requeued = await prisma.knowledgeDocument.updateMany({
      where: { ...stuck, attempts: { lt: MAX_ATTEMPTS } },
      data: { status: KnowledgeDocStatus.PENDING, stage: null },
    });
    if (failed.count + requeued.count > 0) {
      console.info(
        `[Knowledge] Recovered stuck documents: ${requeued.count} queued again, ${failed.count} failed.`,
      );
    }
  },
};
