import { Prisma, Role } from "@prisma/client";
import prisma from "../config/prisma";
import { FcmService } from "./fcm.service";
import { SmsService } from "./sms.service";
import { alertRecipients } from "../lib/jurisdiction";

export interface NotifyInput {
  type: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  /** Also send an SMS (only when SMS is configured). For things farmers must not miss. */
  sms?: boolean;
}

const DAMAGE_FIL: Record<string, string> = {
  FLOOD: "Baha",
  TYPHOON: "Bagyo",
  DROUGHT: "Tagtuyot",
  PEST_OUTBREAK: "Pagdami ng peste",
};

/**
 * One place to notify a user: saves to the in-app inbox, sends a push,
 * and optionally an SMS. Never throws: a failed notification must not
 * fail the request that caused it.
 */
export class NotificationService {
  static async notifyUser(userId: string, input: NotifyInput): Promise<void> {
    try {
      await prisma.notification.create({
        data: {
          userId,
          type: input.type,
          title: input.title,
          body: input.body,
          data: (input.data ?? {}) as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      console.error("[Notify] Could not save notification:", error);
    }

    await FcmService.sendToUser(userId, input.title, input.body, {
      type: input.type,
      ...(input.data ?? {}),
    });

    if (input.sms && SmsService.isEnabled()) {
      const user = await prisma.user
        .findUnique({ where: { id: userId }, select: { phone: true } })
        .catch(() => null);
      if (user?.phone) {
        await SmsService.send(user.phone, `TarabayMais: ${input.title} - ${input.body}`);
      }
    }
  }

  /**
   * Alerts the technicians of a municipality, or the officers when it has no
   * technician. Suspended accounts are skipped.
   */
  static async notifyStaffForMunicipality(municipality: string, input: NotifyInput): Promise<void> {
    try {
      const staff = await prisma.user.findMany({
        where: { role: { in: [Role.TECHNICIAN, Role.OFFICER] }, isSuspended: false },
        select: { id: true, role: true, municipality: true },
      });
      await NotificationService.notifyMany(alertRecipients(staff, municipality), input);
    } catch (error) {
      console.error("[Notify] Could not alert staff:", error);
    }
  }

  static async notifyStaffForCropCycle(cropCycleId: string, input: NotifyInput): Promise<void> {
    const cycle = await prisma.cropCycle
      .findUnique({ where: { id: cropCycleId }, select: { farm: { select: { municipality: true } } } })
      .catch((error: unknown) => {
        console.error("[Notify] Could not find the farm of a case:", error);
        return null;
      });
    if (cycle) await NotificationService.notifyStaffForMunicipality(cycle.farm.municipality, input);
  }

  /** New damage report, sent online or from the offline queue. */
  static async notifyDamageReport(
    report: { id: string; disasterType: string; damagePercentage: unknown },
    farm: { name: string; barangay: string; municipality: string },
  ): Promise<void> {
    await NotificationService.notifyStaffForMunicipality(farm.municipality, {
      type: "DISASTER_REPORT",
      title: "Bagong ulat ng pinsala",
      body: `${DAMAGE_FIL[report.disasterType] ?? report.disasterType}, ${Number(report.damagePercentage)}% ng ${farm.name} sa ${farm.barangay}, ${farm.municipality}.`,
      data: { caseId: report.id, caseType: "DISASTER_REPORT" },
    });
  }

  static async notifyMany(userIds: string[], input: NotifyInput): Promise<void> {
    // Small batches keep FCM/SMS rate limits safe for a municipality-sized list.
    const BATCH = 20;
    for (let i = 0; i < userIds.length; i += BATCH) {
      await Promise.all(
        userIds.slice(i, i + BATCH).map((id) => NotificationService.notifyUser(id, input)),
      );
    }
  }
}
