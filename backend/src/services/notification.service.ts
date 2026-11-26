import { Prisma, Role } from "@prisma/client";
import prisma from "../config/prisma";
import { FcmService } from "./fcm.service";
import { SmsService } from "./sms.service";

export interface NotifyInput {
  type: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  /** Also send an SMS (only when SMS is configured). For things farmers must not miss. */
  sms?: boolean;
}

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
   * Alerts the technicians responsible for this crop cycle's municipality
   * (plus province-wide technicians), skipping suspended accounts.
   */
  static async notifyTechniciansForCropCycle(
    cropCycleId: string,
    input: NotifyInput,
  ): Promise<void> {
    try {
      const cycle = await prisma.cropCycle.findUnique({
        where: { id: cropCycleId },
        select: { farm: { select: { municipality: true } } },
      });
      const municipality = cycle?.farm.municipality ?? null;
      const techs = await prisma.user.findMany({
        where: {
          role: Role.TECHNICIAN,
          isSuspended: false,
          OR: [
            { municipality: null },
            ...(municipality
              ? [{ municipality: { equals: municipality, mode: "insensitive" as const } }]
              : []),
          ],
        },
        select: { id: true },
      });
      await NotificationService.notifyMany(techs.map((t) => t.id), input);
    } catch (error) {
      console.error("[Notify] Could not alert technicians:", error);
    }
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
