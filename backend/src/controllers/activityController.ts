import { Request, Response } from "express";
import prisma from "../config/prisma";
import {
  Prisma,
  CaseStatus,
  SeverityLevel,
  ActivityType,
  Role,
} from "@prisma/client";
import { uploadToSupabase } from "../utils/uploadToSupabase";
import { farmScope } from "../lib/jurisdiction";
import { NotificationService } from "../services/notification.service";
import { recordCaseEvent } from "../lib/caseWorkflow";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { ApiError } from "../utils/ApiError";
import { z } from "zod";
import { invalidateAnalyticsCache } from "./analyticsController";

// ── Input schemas (Zod v4 compatible) ─────────────────────────────────────────

const logActivitySchema = z.object({
  activityType: z.enum(
    Object.values(ActivityType) as [ActivityType, ...ActivityType[]],
  ),
  description: z.string().optional(),
  costAmount: z.coerce.number().nonnegative().optional().nullable(),
  performedAt: z.string().optional(),
});

const createObservationSchema = z.object({
  title: z.string().min(1, "title is required"),
  description: z.string().optional(),
  severity: z.enum(
    Object.values(SeverityLevel) as [SeverityLevel, ...SeverityLevel[]],
  ),
  aiDiagnosis: z.unknown().optional(),
  scanId: z.string().optional(),
  // Sent by the offline queue so a retried upload is not saved twice.
  idempotencyKey: z.string().min(1).max(128).optional(),
});

// ── Controllers ───────────────────────────────────────────────────────────────

/** POST /api/v1/activities/:cropCycleId */
export const logCropActivity = asyncHandler(
  async (req: Request, res: Response) => {
    const cropCycleId = req.params["cropCycleId"] as string;

    const parseResult = logActivitySchema.safeParse(req.body);
    if (!parseResult.success) {
      throw ApiError.badRequest(
        "Invalid request body",
        parseResult.error.flatten().fieldErrors,
      );
    }

    const { activityType, description, costAmount, performedAt } =
      parseResult.data;

    const cycle = await prisma.cropCycle.findFirst({
      where: {
        id: cropCycleId,
        farm: { farmerId: req.user!.id },
      },
    });

    if (!cycle) {
      throw ApiError.notFound("Crop cycle not found or access denied");
    }

    const activity = await prisma.cropActivity.create({
      data: {
        cropCycleId,
        activityType,
        description: description ?? "",
        costAmount: costAmount ?? null,
        performedAt: performedAt ? new Date(performedAt) : new Date(),
      },
    });

    return sendSuccess(res, 201, { data: { activity } });
  },
);

/** POST /api/v1/observations/:cropCycleId */
export const createObservation = asyncHandler(
  async (req: Request, res: Response) => {
    const cropCycleId = req.params["cropCycleId"] as string;

    const parseResult = createObservationSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw ApiError.badRequest(
        "Invalid request body",
        parseResult.error.flatten().fieldErrors,
      );
    }

    const { title, description, severity, aiDiagnosis, scanId, idempotencyKey } =
      parseResult.data;

    // A retry after a dropped connection gets the first record back, the same
    // answer as the first time, instead of a second observation and case.
    if (idempotencyKey) {
      const existing = await prisma.observation.findFirst({
        where: { idempotencyKey, farmerId: req.user!.id },
        include: { expertRequest: true },
      });
      if (existing) {
        const { expertRequest, ...observation } = existing;
        return sendSuccess(res, 201, {
          data: { observation, autoEscalatedCase: expertRequest },
        });
      }
    }

    const cycle = await prisma.cropCycle.findFirst({
      where: {
        id: cropCycleId,
        farm: { farmerId: req.user!.id },
      },
    });

    if (!cycle) {
      throw ApiError.notFound("Crop cycle not found or access denied");
    }

    // Upload photo if provided
    let imageUrl: string | null = null;
    if (req.file) {
      imageUrl = await uploadToSupabase(req.file);
    }

    // Normalize aiDiagnosis: accept a JSON string or plain object
    let parsedDiagnosis:
      | Prisma.NullableJsonNullValueInput
      | Prisma.InputJsonValue = Prisma.JsonNull;

    const rawDiagnosis = aiDiagnosis as string | object | null | undefined;

    if (rawDiagnosis != null) {
      if (typeof rawDiagnosis === "string") {
        try {
          const parsed = JSON.parse(rawDiagnosis);

          parsedDiagnosis =
            parsed === null
              ? Prisma.JsonNull
              : (parsed as Prisma.InputJsonValue);
        } catch {
          throw ApiError.badRequest("Invalid JSON string for aiDiagnosis");
        }
      } else {
        parsedDiagnosis = rawDiagnosis as Prisma.InputJsonValue;
      }
    }

    // Links the AI scan, so a technician's correction reaches this crop. Only the farmer's
    // own scan counts, and one already saved elsewhere must not block this record.
    const scan = scanId
      ? await prisma.plantScan.findFirst({
          where: { id: scanId, farmerId: req.user!.id, observation: null },
          select: { id: true },
        })
      : null;

    const observation = await prisma.observation.create({
      data: {
        cropCycleId,
        farmerId: req.user!.id,
        title,
        description: description ?? "",
        imageUrl,
        aiDiagnosis: parsedDiagnosis,
        severity,
        ...(scan ? { scanId: scan.id } : {}),
        ...(idempotencyKey ? { idempotencyKey } : {}),
      },
    });

    // Auto-escalate HIGH / CRITICAL observations to the expert queue
    let autoEscalatedCase = null;
    if (
      severity === SeverityLevel.HIGH ||
      severity === SeverityLevel.CRITICAL
    ) {
      autoEscalatedCase = await prisma.expertRequest.create({
        data: {
          observationId: observation.id,
          status: CaseStatus.SUBMITTED,
        },
      });

      await recordCaseEvent({
        caseType: "EXPERT_REQUEST",
        caseId: autoEscalatedCase.id,
        actorId: req.user!.id,
        action: "CREATED",
        toStatus: CaseStatus.SUBMITTED,
        note: `Auto-escalated (${severity})`,
      });

      // The farm's technicians, or the officers when its municipality has none.
      await NotificationService.notifyStaffForCropCycle(cropCycleId, {
        type: "EXPERT_DISPATCH",
        title: "Bagong kasong kailangang tingnan",
        body: `${severity === SeverityLevel.CRITICAL ? "Napakalubha" : "Malubha"}: "${title}"`,
        data: { caseId: autoEscalatedCase.id, observationId: observation.id },
      });
    }

    await invalidateAnalyticsCache();

    return sendSuccess(res, 201, { data: { observation, autoEscalatedCase } });
  },
);

/** GET /api/v1/activities or /api/v1/activities/:cropCycleId */
export const getCropActivities = asyncHandler(
  async (req: Request, res: Response) => {
    const cropCycleId = req.params["cropCycleId"] as string | undefined;
    const user = req.user!;

    // Farmers: own farms. Staff: farms in their municipality (or all if province-wide).
    const whereClause: Prisma.CropActivityWhereInput = {
      ...(cropCycleId && { cropCycleId }),
      cropCycle: { farm: farmScope(user) },
    };

    const activities = await prisma.cropActivity.findMany({
      where: whereClause,
      include: {
        cropCycle: {
          include: { farm: true },
        },
      },
      orderBy: { performedAt: "desc" },
    });

    return sendSuccess(res, 200, { data: { activities } });
  },
);

/** GET /api/v1/observations or /api/v1/observations/:cropCycleId */
export const getCropObservations = asyncHandler(
  async (req: Request, res: Response) => {
    const cropCycleId = req.params["cropCycleId"] as string | undefined;
    const user = req.user!;

    const whereClause: Prisma.ObservationWhereInput = {
      ...(cropCycleId && { cropCycleId }),
      ...(user.role === Role.FARMER
        ? { farmerId: user.id }
        : { cropCycle: { farm: farmScope(user) } }),
    };

    const observations = await prisma.observation.findMany({
      where: whereClause,
      include: {
        expertRequest: {
          include: {
            assignedTechnician: {
              select: { firstName: true, lastName: true, phone: true },
            },
          },
        },
        cropCycle: {
          include: { farm: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return sendSuccess(res, 200, { data: { observations } });
  },
);

