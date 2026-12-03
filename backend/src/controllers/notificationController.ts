import { Request, Response } from "express";
import { Role } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { ApiError } from "../utils/ApiError";
import { staffMunicipality, UNASSIGNED_SCOPE } from "../lib/jurisdiction";
import { NotificationService } from "../services/notification.service";
import { SmsService } from "../services/sms.service";

// ── Inbox ─────────────────────────────────────────────────────────────────────

/** GET /api/v1/notifications?limit=30 */
export const listNotifications = asyncHandler(async (req: Request, res: Response) => {
  const limit = Math.min(Number(req.query["limit"]) || 30, 100);
  const userId = req.user!.id;
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  sendSuccess(res, 200, { data: { notifications: items, unread } });
});

/** PATCH /api/v1/notifications/:id/read */
export const markNotificationRead = asyncHandler(async (req: Request, res: Response) => {
  const { count } = await prisma.notification.updateMany({
    where: { id: req.params["id"] as string, userId: req.user!.id, readAt: null },
    data: { readAt: new Date() },
  });
  sendSuccess(res, 200, { data: { updated: count } });
});

/** PATCH /api/v1/notifications/read-all */
export const markAllNotificationsRead = asyncHandler(async (req: Request, res: Response) => {
  const { count } = await prisma.notification.updateMany({
    where: { userId: req.user!.id, readAt: null },
    data: { readAt: new Date() },
  });
  sendSuccess(res, 200, { data: { updated: count } });
});

// ── Announcements ─────────────────────────────────────────────────────────────

const announcementSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(2000),
  municipality: z.string().trim().max(100).optional(),
  barangay: z.string().trim().max(100).optional(),
  sendSms: z.boolean().optional().default(false),
});

/**
 * POST /api/v1/officer/announcements — staff advisory to farmers.
 * Municipal staff can only target their own municipality.
 */
export const createAnnouncement = asyncHandler(async (req: Request, res: Response) => {
  const parsed = announcementSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest("Invalid request body", parsed.error.flatten().fieldErrors);
  }
  const author = req.user!;
  const scope = staffMunicipality(author);
  if (scope === UNASSIGNED_SCOPE) {
    throw ApiError.forbidden("Wala ka pang nakatalagang bayan. Makipag-ugnayan sa opisyal ng probinsya.");
  }
  const municipality = scope ?? parsed.data.municipality ?? null;
  if (scope && parsed.data.municipality && parsed.data.municipality.toLowerCase() !== scope.toLowerCase()) {
    throw ApiError.forbidden("You can only send announcements to your own municipality.");
  }

  const announcement = await prisma.announcement.create({
    data: {
      authorId: author.id,
      title: parsed.data.title,
      body: parsed.data.body,
      municipality,
      barangay: parsed.data.barangay ?? null,
      sendSms: parsed.data.sendSms && SmsService.isEnabled(),
    },
  });

  const farmers = await prisma.user.findMany({
    where: {
      role: Role.FARMER,
      isSuspended: false,
      farms: {
        some: {
          ...(municipality && { municipality: { equals: municipality, mode: "insensitive" } }),
          ...(parsed.data.barangay && {
            barangay: { equals: parsed.data.barangay, mode: "insensitive" },
          }),
        },
      },
    },
    select: { id: true },
  });

  // Send in the background so the officer is not left waiting on many pushes/SMS.
  void NotificationService.notifyMany(
    farmers.map((f) => f.id),
    {
      type: "ANNOUNCEMENT",
      title: parsed.data.title,
      body: parsed.data.body,
      data: { announcementId: announcement.id },
      sms: announcement.sendSms,
    },
  ).catch((e) => console.error("[Announcements] Delivery failed:", e));

  sendSuccess(res, 201, {
    data: { announcement, recipients: farmers.length, smsEnabled: SmsService.isEnabled() },
  });
});

/**
 * GET /api/v1/notifications/announcements
 * Farmers: announcements for where their farms are (plus province-wide).
 * Staff: announcements in their jurisdiction.
 */
export const listAnnouncements = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;
  let where = {};
  if (user.role === Role.FARMER) {
    const farms = await prisma.farm.findMany({
      where: { farmerId: user.id },
      select: { municipality: true, barangay: true },
    });
    const municipalities = [...new Set(farms.map((f) => f.municipality))];
    const barangays = [...new Set(farms.map((f) => f.barangay))];
    where = {
      OR: [
        { municipality: null },
        {
          municipality: { in: municipalities, mode: "insensitive" },
          OR: [{ barangay: null }, { barangay: { in: barangays, mode: "insensitive" } }],
        },
      ],
    };
  } else {
    const scope = staffMunicipality(user);
    if (scope) {
      where = {
        OR: [{ municipality: null }, { municipality: { equals: scope, mode: "insensitive" } }],
      };
    }
  }

  const announcements = await prisma.announcement.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { author: { select: { firstName: true, lastName: true, role: true } } },
  });
  sendSuccess(res, 200, { data: { announcements } });
});
