import { Request, Response } from "express";
import prisma from "../config/prisma";
import { CaseStatus, CaseType, Role } from "@prisma/client";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { ApiError } from "../utils/ApiError";
import { z } from "zod";
import { invalidateAnalyticsCache } from "./analyticsController";
import { invalidateOfficerAnalyticsCache } from "./officerAnalyticsController";
import { uploadToSupabase } from "../utils/uploadToSupabase";
import { canAccessFarm, farmScope } from "../lib/jurisdiction";
import {
  checkTransition,
  photoRoom,
  recordCaseEvent,
  STATUS_LABEL_FIL,
} from "../lib/caseWorkflow";
import { NotificationService } from "../services/notification.service";

// ── Input schemas (Zod v4 compatible) ─────────────────────────────────────────

const caseStatusEnum = z.enum(
  Object.values(CaseStatus) as [CaseStatus, ...CaseStatus[]],
);
const caseTypeEnum = z.enum(["EXPERT_REQUEST", "DISASTER_REPORT"]);

const updateCaseStatusSchema = z.object({
  caseType: caseTypeEnum,
  status: caseStatusEnum,
  recommendation: z.string().optional(),
  assignedTechnicianId: z.string().optional(),
  /** Required when rejecting or reopening a rejected case. */
  reason: z.string().trim().max(2000).optional(),
});

const createDisasterReportSchema = z.object({
  disasterType: z.string().min(1, "disasterType is required"),
  damagePercentage: z.coerce.number().min(0).max(100),
  estimatedLoss: z.coerce.number().nonnegative().optional().nullable(),
  notes: z.string().optional().nullable(),
  photoUrls: z.array(z.string().url()).optional().default([]),
});

const resolveExpertCaseSchema = z.object({
  recommendation: z.string().min(1, "recommendation is required"),
  status: caseStatusEnum.optional().default(CaseStatus.RESOLVED),
  reason: z.string().trim().max(2000).optional(),
});

const caseMessageSchema = z.object({
  body: z.string().trim().min(1, "body is required").max(4000),
  photoUrls: z.array(z.string().url()).max(3).optional().default([]),
});

type CaseRef = {
  caseType: CaseType;
  id: string;
  status: CaseStatus;
  farmerId: string;
  farm: { farmerId: string; municipality: string };
  title: string;
  assignedTechnicianId: string | null;
};

/** Loads a case with what is needed to check access. Throws 404/403. */
async function loadAccessibleCase(
  user: Request["user"] & {},
  caseType: CaseType,
  caseId: string,
): Promise<CaseRef> {
  if (caseType === CaseType.EXPERT_REQUEST) {
    const c = await prisma.expertRequest.findUnique({
      where: { id: caseId },
      include: {
        observation: {
          select: {
            farmerId: true,
            title: true,
            cropCycle: {
              select: { farm: { select: { farmerId: true, municipality: true } } },
            },
          },
        },
      },
    });
    if (!c) throw ApiError.notFound("Case not found");
    const ref: CaseRef = {
      caseType,
      id: c.id,
      status: c.status,
      farmerId: c.observation.farmerId,
      farm: c.observation.cropCycle.farm,
      title: c.observation.title,
      assignedTechnicianId: c.assignedTechnicianId,
    };
    if (!canAccessFarm(user, ref.farm)) throw ApiError.forbidden("Access denied.");
    return ref;
  }

  const r = await prisma.disasterReport.findUnique({
    where: { id: caseId },
    include: { farm: { select: { farmerId: true, municipality: true } } },
  });
  if (!r) throw ApiError.notFound("Disaster report not found");
  const ref: CaseRef = {
    caseType,
    id: r.id,
    status: r.status,
    farmerId: r.farm.farmerId,
    farm: r.farm,
    title: r.disasterType,
    assignedTechnicianId: null,
  };
  if (!canAccessFarm(user, ref.farm)) throw ApiError.forbidden("Access denied.");
  return ref;
}

async function invalidateCaches(): Promise<void> {
  await invalidateAnalyticsCache();
  await invalidateOfficerAnalyticsCache();
}

// ── Controllers ───────────────────────────────────────────────────────────────

/** GET /api/v1/case/pipeline */
export const getUnifiedCases = asyncHandler(
  async (req: Request, res: Response) => {
    const user = req.user!;
    // Farmers see their own cases; staff see cases in their municipality
    // (or everywhere when they have no municipality assigned).
    const scope = farmScope(user);

    const [expertRequests, disasterReports] = await Promise.all([
      prisma.expertRequest.findMany({
        where: { observation: { cropCycle: { farm: scope } } },
        include: {
          observation: {
            include: {
              farmer: {
                select: { id: true, firstName: true, lastName: true, phone: true },
              },
              cropCycle: {
                include: {
                  farm: {
                    include: {
                      farmer: {
                        select: { id: true, firstName: true, lastName: true, phone: true },
                      },
                    },
                  },
                },
              },
            },
          },
          assignedTechnician: {
            select: { firstName: true, lastName: true, phone: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.disasterReport.findMany({
        where: { farm: scope },
        include: {
          farm: {
            include: {
              farmer: {
                select: { id: true, firstName: true, lastName: true, phone: true },
              },
            },
          },
          verifiedBy: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return sendSuccess(res, 200, {
      data: {
        pipeline: {
          expertCases: expertRequests,
          disasterCases: disasterReports,
        },
      },
    });
  },
);

/** PATCH /api/v1/case/pipeline/:caseId */
export const updateCaseStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const caseId = req.params["caseId"] as string;

    const parseResult = updateCaseStatusSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw ApiError.badRequest(
        "Invalid request body",
        parseResult.error.flatten().fieldErrors,
      );
    }

    const { caseType, status, recommendation, assignedTechnicianId, reason } =
      parseResult.data;
    const actor = req.user!;
    const ref = await loadAccessibleCase(actor, caseType as CaseType, caseId);

    const check = checkTransition(ref.status, status, reason);
    if (!check.ok) throw new ApiError(409, check.reason, { code: "INVALID_TRANSITION" });

    if (assignedTechnicianId) {
      const tech = await prisma.user.findUnique({
        where: { id: assignedTechnicianId },
        select: { id: true, role: true, isSuspended: true, municipality: true },
      });
      if (!tech || tech.role === Role.FARMER || tech.isSuspended) {
        throw ApiError.badRequest("Assigned user is not an active technician or officer.");
      }
      if (!canAccessFarm(tech, ref.farm)) {
        throw ApiError.badRequest("Nasa ibang bayan ang technician na ito.");
      }
    }

    const statusChanged = ref.status !== status;
    const updated = await prisma.$transaction(async (tx) => {
      let result;
      if (caseType === "EXPERT_REQUEST") {
        const existing = await tx.expertRequest.findUniqueOrThrow({
          where: { id: caseId },
          select: { firstResponseAt: true, assignedTechnicianId: true },
        });
        const isFirstResponse =
          !existing.firstResponseAt &&
          (statusChanged || (!existing.assignedTechnicianId && !!assignedTechnicianId));

        result = await tx.expertRequest.update({
          where: { id: caseId },
          data: {
            status,
            ...(recommendation !== undefined && { recommendation }),
            ...(assignedTechnicianId && {
              assignedTechnician: { connect: { id: assignedTechnicianId } },
            }),
            ...(status === CaseStatus.RESOLVED && statusChanged && { resolvedAt: new Date() }),
            ...(status === CaseStatus.REJECTED && { rejectionReason: reason ?? null }),
            ...(isFirstResponse && { firstResponseAt: new Date() }),
          },
        });
      } else {
        result = await tx.disasterReport.update({
          where: { id: caseId },
          data: {
            status,
            // Keep the original verifier; only record who verified on the
            // first move past SUBMITTED.
            ...(ref.status === CaseStatus.SUBMITTED && statusChanged && {
              verifiedById: actor.id,
            }),
            ...(status === CaseStatus.REJECTED && { rejectionReason: reason ?? null }),
          },
        });
      }

      if (statusChanged) {
        await recordCaseEvent(
          {
            caseType: caseType as CaseType,
            caseId,
            actorId: actor.id,
            action: status === CaseStatus.REJECTED ? "REJECTED" : "STATUS_CHANGED",
            fromStatus: ref.status,
            toStatus: status,
            note: reason ?? null,
          },
          tx,
        );
      }
      if (assignedTechnicianId && assignedTechnicianId !== ref.assignedTechnicianId) {
        await recordCaseEvent(
          {
            caseType: caseType as CaseType,
            caseId,
            actorId: actor.id,
            action: "ASSIGNED",
            note: `assigned to ${assignedTechnicianId}`,
          },
          tx,
        );
      }
      if (recommendation !== undefined && recommendation.trim()) {
        await recordCaseEvent(
          {
            caseType: caseType as CaseType,
            caseId,
            actorId: actor.id,
            action: "RECOMMENDATION",
            note: recommendation,
          },
          tx,
        );
      }
      return result;
    });

    if (statusChanged) {
      await NotificationService.notifyUser(ref.farmerId, {
        type: "CASE_STATUS",
        title: `Update sa kaso: ${STATUS_LABEL_FIL[status]}`,
        body:
          status === CaseStatus.REJECTED && reason
            ? `"${ref.title}" — ${reason}`
            : `Ang iyong ulat na "${ref.title}" ay ${STATUS_LABEL_FIL[status].toLowerCase()}.`,
        data: { caseId, caseType },
        sms: status === CaseStatus.RESOLVED || status === CaseStatus.REJECTED,
      });
    }

    await invalidateCaches();
    return sendSuccess(res, 200, { data: { updatedCase: updated } });
  },
);

/** POST /api/v1/case/disaster-report/:farmId */
export const createDisasterReport = asyncHandler(
  async (req: Request, res: Response) => {
    const farmId = req.params["farmId"] as string;

    const parseResult = createDisasterReportSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw ApiError.badRequest(
        "Invalid request body",
        parseResult.error.flatten().fieldErrors,
      );
    }

    const { disasterType, damagePercentage, estimatedLoss, notes, photoUrls } =
      parseResult.data;

    const farm = await prisma.farm.findFirst({
      where: { id: farmId, farmerId: req.user!.id },
    });

    if (!farm) {
      throw ApiError.notFound("Farm not found or access denied");
    }

    const report = await prisma.disasterReport.create({
      data: {
        farmId,
        disasterType,
        damagePercentage,
        estimatedLoss: estimatedLoss ?? null,
        notes: notes ?? null,
        photoUrls: photoUrls ?? [],
        status: CaseStatus.SUBMITTED,
      },
    });

    await recordCaseEvent({
      caseType: CaseType.DISASTER_REPORT,
      caseId: report.id,
      actorId: req.user!.id,
      action: "CREATED",
      toStatus: CaseStatus.SUBMITTED,
    });
    await NotificationService.notifyDamageReport(report, farm);

    await invalidateCaches();

    return sendSuccess(res, 201, { data: { disasterReport: report } });
  },
);

/** PATCH /api/v1/case/expert-requests/:caseId/resolve */
export const resolveExpertCase = asyncHandler(
  async (req: Request, res: Response) => {
    const caseId = req.params["caseId"] as string;

    const parseResult = resolveExpertCaseSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw ApiError.badRequest(
        "Invalid request body",
        parseResult.error.flatten().fieldErrors,
      );
    }

    const { recommendation, status, reason } = parseResult.data;
    const actor = req.user!;
    const ref = await loadAccessibleCase(actor, CaseType.EXPERT_REQUEST, caseId);

    // Responding to a fresh case implies it was reviewed first.
    const from =
      ref.status === CaseStatus.SUBMITTED && status !== CaseStatus.REJECTED
        ? CaseStatus.UNDER_REVIEW
        : ref.status;
    const check = checkTransition(from, status, reason);
    if (!check.ok) throw new ApiError(409, check.reason, { code: "INVALID_TRANSITION" });

    const updatedCase = await prisma.$transaction(async (tx) => {
      const existing = await tx.expertRequest.findUniqueOrThrow({
        where: { id: caseId },
        select: { firstResponseAt: true },
      });
      const result = await tx.expertRequest.update({
        where: { id: caseId },
        data: {
          recommendation,
          status,
          assignedTechnicianId: actor.id,
          resolvedAt: status === CaseStatus.RESOLVED ? new Date() : null,
          ...(status === CaseStatus.REJECTED && { rejectionReason: reason ?? null }),
          ...(!existing.firstResponseAt && { firstResponseAt: new Date() }),
        },
        include: {
          observation: { include: { farmer: true, cropCycle: true } },
        },
      });
      await recordCaseEvent(
        {
          caseType: CaseType.EXPERT_REQUEST,
          caseId,
          actorId: actor.id,
          action: "RECOMMENDATION",
          fromStatus: ref.status,
          toStatus: status,
          note: reason ? `${recommendation}\n\nDahilan: ${reason}` : recommendation,
        },
        tx,
      );
      return result;
    });

    await NotificationService.notifyUser(updatedCase.observation.farmerId, {
      type: "CASE_RESOLVED",
      title: "May sagot na sa iyong ulat",
      body: `Sinagot ng ${actor.role === Role.OFFICER ? "opisyal ng probinsya" : "technician"} ang iyong ulat: "${updatedCase.observation.title}"`,
      data: { caseId: updatedCase.id, caseType: "EXPERT_REQUEST" },
      sms: true,
    });

    await invalidateCaches();

    return sendSuccess(res, 200, { data: { resolvedCase: updatedCase } });
  },
);

/**
 * POST /api/v1/case/disaster-report/:caseId/photos
 * Uploads up to 3 photos for a disaster report. The farmer's evidence may take 3,
 * and staff can add 3 more as inspection proof (6 in total).
 */
export const uploadDisasterPhotos = asyncHandler(
  async (req: Request, res: Response) => {
    const caseId = req.params["caseId"] as string;

    const files = req.files as Express.Multer.File[] | undefined;
    if (!files || files.length === 0) {
      throw ApiError.badRequest("At least one photo is required.");
    }
    if (files.length > 3) {
      throw ApiError.badRequest("Hanggang 3 litrato lang sa bawat pagpapadala.");
    }

    // Access check covers farmer ownership and staff municipality.
    await loadAccessibleCase(req.user!, CaseType.DISASTER_REPORT, caseId);
    const report = await prisma.disasterReport.findUniqueOrThrow({
      where: { id: caseId },
      select: { photoUrls: true },
    });

    // Refuse before uploading, so no photo is dropped without anyone knowing.
    const room = photoRoom(req.user!.role === Role.FARMER, report.photoUrls.length);
    if (files.length > room) {
      throw ApiError.badRequest(
        room === 0
          ? "Puno na ang mga litrato ng ulat na ito."
          : `${room} litrato na lang ang puwedeng idagdag sa ulat na ito.`,
      );
    }

    const uploadedUrls: string[] = await Promise.all(
      files.map((file) => uploadToSupabase(file, "disaster-photos")),
    );

    const updated = await prisma.disasterReport.update({
      where: { id: caseId },
      data: { photoUrls: { push: uploadedUrls } },
      select: { id: true, photoUrls: true },
    });

    await recordCaseEvent({
      caseType: CaseType.DISASTER_REPORT,
      caseId,
      actorId: req.user!.id,
      action: "PHOTOS_ADDED",
      note: `${uploadedUrls.length} photo(s)`,
    });

    return sendSuccess(res, 200, { data: { photoUrls: updated.photoUrls } });
  },
);

/**
 * GET /api/v1/case/:caseType/:caseId/thread
 * Conversation + audit history for one case, oldest first.
 */
export const getCaseThread = asyncHandler(
  async (req: Request, res: Response) => {
    const caseType = caseTypeEnum.safeParse(req.params["caseType"]);
    if (!caseType.success) throw ApiError.badRequest("Invalid caseType");
    const caseId = req.params["caseId"] as string;
    await loadAccessibleCase(req.user!, caseType.data as CaseType, caseId);

    const senderSelect = { select: { id: true, firstName: true, lastName: true, role: true } };
    const [messages, events] = await Promise.all([
      prisma.caseMessage.findMany({
        where: { caseType: caseType.data, caseId },
        include: { sender: senderSelect },
        orderBy: { createdAt: "asc" },
      }),
      prisma.caseEvent.findMany({
        where: { caseType: caseType.data, caseId },
        include: { actor: senderSelect },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return sendSuccess(res, 200, { data: { messages, events } });
  },
);

/** POST /api/v1/case/:caseType/:caseId/messages — farmer or staff reply on a case. */
export const postCaseMessage = asyncHandler(
  async (req: Request, res: Response) => {
    const caseType = caseTypeEnum.safeParse(req.params["caseType"]);
    if (!caseType.success) throw ApiError.badRequest("Invalid caseType");
    const caseId = req.params["caseId"] as string;

    const parsed = caseMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      throw ApiError.badRequest("Invalid request body", parsed.error.flatten().fieldErrors);
    }

    const sender = req.user!;
    const ref = await loadAccessibleCase(sender, caseType.data as CaseType, caseId);

    const message = await prisma.caseMessage.create({
      data: {
        caseType: caseType.data,
        caseId,
        senderId: sender.id,
        body: parsed.data.body,
        photoUrls: parsed.data.photoUrls,
      },
      include: { sender: { select: { id: true, firstName: true, lastName: true, role: true } } },
    });

    // A staff reply counts as the first response for response-time metrics.
    if (sender.role !== Role.FARMER && ref.caseType === CaseType.EXPERT_REQUEST) {
      await prisma.expertRequest.updateMany({
        where: { id: caseId, firstResponseAt: null },
        data: { firstResponseAt: new Date() },
      });
    }

    if (sender.role === Role.FARMER) {
      if (ref.assignedTechnicianId) {
        await NotificationService.notifyUser(ref.assignedTechnicianId, {
          type: "CASE_MESSAGE",
          title: "Bagong mensahe mula sa magsasaka",
          body: parsed.data.body.slice(0, 140),
          data: { caseId, caseType: caseType.data },
        });
      }
    } else {
      await NotificationService.notifyUser(ref.farmerId, {
        type: "CASE_MESSAGE",
        title: `Bagong mensahe mula sa ${sender.role === Role.OFFICER ? "opisyal ng probinsya" : "technician"}`,
        body: parsed.data.body.slice(0, 140),
        data: { caseId, caseType: caseType.data },
      });
    }

    return sendSuccess(res, 201, { data: { message } });
  },
);
