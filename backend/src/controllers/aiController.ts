import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { ApiError } from "../utils/ApiError";
import prisma from "../config/prisma";
import { Prisma, SeverityLevel } from "@prisma/client";
import { invalidateAnalyticsCache } from "./analyticsController";
import { computeScanVerdict } from "../lib/scanVerdict";
import { AiUnavailableError } from "../lib/gemini";
import { diagnosePhoto, MalformedDiagnosisError, type PhotoDiagnosis } from "../lib/scanDiagnosis";
import { assertScanQuota } from "../lib/aiQuota";
import { confidenceLevel, groundScanAdvice } from "../lib/scanGrounding";
import { farmScope } from "../lib/jurisdiction";
import { z } from "zod";

// ── Technician review of AI results ───────────────────────────────────────────

const reviewSchema = z
  .object({
    reviewStatus: z.enum(["CONFIRMED", "CORRECTED"]),
    correctedDiagnosis: z.string().trim().max(255).optional(),
    note: z.string().trim().max(2000).optional(),
  })
  .refine(
    (v) => v.reviewStatus === "CONFIRMED" || !!v.correctedDiagnosis,
    { message: "correctedDiagnosis is required when CORRECTED", path: ["correctedDiagnosis"] },
  );

/** Scans a staff member may see: by the farmer's farms in their municipality. */
function scanScope(user: NonNullable<Request["user"]>): Prisma.PlantScanWhereInput {
  const scope = farmScope(user);
  return Object.keys(scope).length === 0 ? {} : { farmer: { farms: { some: scope } } };
}

/** GET /api/v1/ai/scans/review-queue?limit=30 — flagged scans not yet reviewed. */
export const listScansForReview = asyncHandler(async (req: Request, res: Response) => {
  const limit = Math.min(Number(req.query["limit"]) || 30, 100);
  const scans = await prisma.plantScan.findMany({
    where: { reviewStatus: null, ...scanScope(req.user!) },
    orderBy: [{ verdict: "asc" }, { createdAt: "desc" }],
    take: limit,
    include: {
      farmer: { select: { id: true, firstName: true, lastName: true } },
      observation: { select: { id: true, imageUrl: true, title: true } },
    },
  });
  sendSuccess(res, 200, { data: { scans } });
});

/** PATCH /api/v1/ai/scans/:scanId/review — technician confirms or corrects the AI. */
export const reviewScan = asyncHandler(async (req: Request, res: Response) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest("Invalid request body", parsed.error.flatten().fieldErrors);
  }
  const scanId = req.params["scanId"] as string;
  const scan = await prisma.plantScan.findFirst({
    where: { id: scanId, ...scanScope(req.user!) },
    select: { id: true },
  });
  if (!scan) throw ApiError.notFound("Scan not found");

  const updated = await prisma.plantScan.update({
    where: { id: scanId },
    data: {
      reviewStatus: parsed.data.reviewStatus,
      correctedDiagnosis:
        parsed.data.reviewStatus === "CORRECTED" ? parsed.data.correctedDiagnosis ?? null : null,
      reviewNote: parsed.data.note ?? null,
      reviewedById: req.user!.id,
      reviewedAt: new Date(),
    },
  });
  sendSuccess(res, 200, { data: { scan: updated } });
});

/**
 * GET /api/v1/ai/scans/accuracy — how often technicians agreed with the AI.
 * Only reviewed scans count, so the number is meaningful only after reviews.
 */
export const getAiAccuracy = asyncHandler(async (req: Request, res: Response) => {
  const scope = scanScope(req.user!);
  const [confirmed, corrected, pending, topCorrections] = await Promise.all([
    prisma.plantScan.count({ where: { ...scope, reviewStatus: "CONFIRMED" } }),
    prisma.plantScan.count({ where: { ...scope, reviewStatus: "CORRECTED" } }),
    prisma.plantScan.count({ where: { ...scope, reviewStatus: null } }),
    prisma.plantScan.groupBy({
      by: ["diagnosis", "correctedDiagnosis"],
      where: { ...scope, reviewStatus: "CORRECTED" },
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 10,
    }),
  ]);
  const reviewed = confirmed + corrected;
  sendSuccess(res, 200, {
    data: {
      reviewed,
      confirmed,
      corrected,
      pending,
      accuracy: reviewed > 0 ? Math.round((confirmed / reviewed) * 1000) / 10 : null,
      topCorrections: topCorrections.map((t) => ({
        aiSaid: t.diagnosis,
        technicianSaid: t.correctedDiagnosis,
        count: t._count._all,
      })),
    },
  });
});

// ── Controller ────────────────────────────────────────────────────────────────

/** POST /api/v1/ai/scan */
export const scanCropHealth = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.file) {
      throw ApiError.badRequest("Image file is required for AI scanning");
    }

    await assertScanQuota(req.user!.id);

    let d: PhotoDiagnosis;
    try {
      d = await diagnosePhoto(req.file.buffer, req.file.mimetype);
    } catch (error) {
      if (error instanceof MalformedDiagnosisError) throw ApiError.internal(error.message);
      if (!(error instanceof AiUnavailableError)) {
        console.error("[AI] Scan request failed:", error);
        throw new ApiError(502, "May problema sa AI scanner ngayon. Pakisubukan muli mamaya.", {
          code: "AI_ERROR",
        });
      }
      console.warn("[AI] Scan failed, all models busy:", error.lastError);
      throw new ApiError(
        503,
        "Maraming gumagamit sa AI scanner ngayon. Pakisubukan muli pagkalipas ng ilang minuto.",
        { code: "AI_BUSY" },
      );
    }

    // Not a corn plant (a face, an object…): answer right away. Nothing is saved, so it
    // does not count toward the daily limit or show up on the officer dashboards.
    if (d.isCornPlant === false) {
      return sendSuccess(res, 200, {
        data: {
          diagnosis: {
            isCornPlant: false,
            diseaseDetected: "None",
            diseaseNameFil: "None",
            severity: "LOW",
            confidence: 0,
            confidenceLevel: confidenceLevel(0),
            description: "",
            recommendedAction: "",
            aiRecommendedAction: null,
            grounded: false,
            sources: [],
            possibleLookalikes: [],
          },
        },
      });
    }

    // Base the advice on the DA knowledge base when it has a match, and keep
    // chemical prescriptions out of farmer-facing text.
    const advice = await groundScanAdvice(d);
    const enriched = {
      ...d,
      recommendedAction: advice.recommendedAction,
      aiRecommendedAction: d.recommendedAction ?? null,
      grounded: advice.grounded,
      sources: advice.sources,
      confidenceLevel: confidenceLevel(d.confidence),
      possibleLookalikes: Array.isArray(d.possibleLookalikes)
        ? d.possibleLookalikes.filter((x): x is string => typeof x === "string").slice(0, 2)
        : [],
    };

    // Persist every scan in PlantScan so the officer dashboard can use it.
    // Verdict computed via shared computeScanVerdict (see src/lib/scanVerdict.ts).
    const verdict = computeScanVerdict({
      diagnosis: d.diseaseDetected ?? null,
      severity: d.severity ?? null,
    });
    const severityVal = verdict === "FLAGGED" ? ((d.severity ?? "LOW") as SeverityLevel) : SeverityLevel.LOW;

    const scan = await prisma.plantScan.create({
      data: {
        farmerId: req.user!.id,
        cropCycleId: null,
        rawResult: enriched as Prisma.InputJsonValue,
        diagnosis: d.diseaseDetected ?? null,
        confidence: d.confidence != null ? d.confidence : null,
        severity: severityVal,
        verdict: verdict as any,
      },
    });

    await invalidateAnalyticsCache();

    return sendSuccess(res, 200, {
      data: {
        diagnosis: enriched,
        scanId: scan.id,
      },
    });
  },
);
