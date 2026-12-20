import {
  PrismaClient,
  SeverityLevel,
  ActivityType,
  CaseStatus,
} from "@prisma/client";
import { NotificationService } from "./notification.service";
import { recordCaseEvent } from "../lib/caseWorkflow";
import prisma from "../config/prisma";
import { invalidateAnalyticsCache } from "../controllers/analyticsController";
import { invalidateOfficerAnalyticsCache } from "../controllers/officerAnalyticsController";

/**
 * What the phone gets when an action fails for an unexpected reason. The Sync
 * Queue screen shows it to the farmer, so it never carries the raw error,
 * which can include database details and server file paths. The real error
 * goes to the server log.
 */
export const SYNC_SERVER_ERROR = "May problema sa server habang sine-save ito.";

export interface SyncAction {
  clientRefId: string;
  actionType:
    | "CREATE_OBSERVATION"
    | "CREATE_CROP_ACTIVITY"
    | "CREATE_DISASTER_REPORT"
    | "CREATE_FARM";
  payload: any;
  clientTimestamp?: string;
  /** The app's retry key; older clients put it in `payload` instead. */
  idempotencyKey?: string;
}

export interface SyncResult {
  clientRefId: string;
  serverId?: string;
  status: "SUCCESS" | "FAILED" | "ORPHANED";
  error?: string;
}

/** The action's retry key: from its payload (older clients) or the action. */
function idempotencyKeyOf(action: SyncAction): string | undefined {
  const key: unknown = action.payload?.idempotencyKey ?? action.idempotencyKey;
  return typeof key === "string" && key.length > 0 ? key : undefined;
}

export class SyncService {
  /**
   * Process array of offline queued actions safely. Records are only added to
   * the caller's own farms, the same rule as the online endpoints.
   */
  static async processBatch(userId: string, actions: SyncAction[]) {
    const results: SyncResult[] = [];

    for (const action of actions) {
      try {
        switch (action.actionType) {
          case "CREATE_OBSERVATION": {
            const {
              cropCycleId,
              title,
              description,
              imageUrl,
              aiDiagnosis,
              severity,
            } = action.payload;
            // The app queues the key on the action itself; without reading it
            // there, a retried sync saves the record (and its case) twice.
            const idempotencyKey = idempotencyKeyOf(action);

            // Idempotency: if this key was already processed, return success
            // without inserting a duplicate. Handles network drop mid-request.
            if (idempotencyKey) {
              const existing = await prisma.observation.findFirst({
                where: { idempotencyKey, farmerId: userId },
              });
              if (existing) {
                results.push({
                  clientRefId: action.clientRefId,
                  serverId: existing.id,
                  status: "SUCCESS",
                });
                break;
              }
            }

            const cropCycle = await prisma.cropCycle.findFirst({
              where: { id: String(cropCycleId), farm: { farmerId: userId } },
            });
            if (!cropCycle) {
              results.push({
                clientRefId: action.clientRefId,
                status: "ORPHANED",
                error: "Target crop cycle not found",
              });
              break;
            }

            const observation = await prisma.observation.create({
              data: {
                cropCycleId,
                farmerId: userId,
                title,
                // Required column; the online endpoint saves a missing one as "" too.
                description: description ?? "",
                imageUrl: imageUrl || null,
                aiDiagnosis: aiDiagnosis || null,
                severity: severity || SeverityLevel.LOW,
                ...(idempotencyKey ? { idempotencyKey } : {}),
              },
            });

            // Auto-escalate high or critical severity observations synced offline
            if (
              observation.severity === SeverityLevel.HIGH ||
              observation.severity === SeverityLevel.CRITICAL
            ) {
              const expertRequest = await prisma.expertRequest.create({
                data: {
                  observationId: observation.id,
                  status: CaseStatus.SUBMITTED,
                },
              });

              await recordCaseEvent({
                caseType: "EXPERT_REQUEST",
                caseId: expertRequest.id,
                actorId: userId,
                action: "CREATED",
                toStatus: CaseStatus.SUBMITTED,
                note: `Auto-escalated from offline sync (${observation.severity})`,
              });

              await NotificationService.notifyStaffForCropCycle(cropCycleId, {
                type: "EXPERT_DISPATCH",
                title: "Bagong kasong kailangang tingnan",
                body: `${observation.severity === SeverityLevel.CRITICAL ? "Napakalubha" : "Malubha"}: "${observation.title}"`,
                data: { caseId: expertRequest.id, observationId: observation.id },
              });
            }

            await invalidateAnalyticsCache();
            await invalidateOfficerAnalyticsCache();
            results.push({
              clientRefId: action.clientRefId,
              serverId: observation.id,
              status: "SUCCESS",
            });
            break;
            //
          }

          case "CREATE_CROP_ACTIVITY": {
            const {
              cropCycleId,
              activityType,
              description,
              costAmount,
              performedAt,
            } = action.payload;
            const idempotencyKey = idempotencyKeyOf(action);

            // Already saved by an earlier try of this sync: return that one.
            if (idempotencyKey) {
              const existing = await prisma.cropActivity.findFirst({
                where: { idempotencyKey, cropCycle: { farm: { farmerId: userId } } },
              });
              if (existing) {
                results.push({
                  clientRefId: action.clientRefId,
                  serverId: existing.id,
                  status: "SUCCESS",
                });
                break;
              }
            }

            const cropCycle = await prisma.cropCycle.findFirst({
              where: { id: String(cropCycleId), farm: { farmerId: userId } },
            });
            if (!cropCycle) {
              results.push({
                clientRefId: action.clientRefId,
                status: "ORPHANED",
                error: "Target crop cycle not found",
              });
              break;
            }

            const activity = await prisma.cropActivity.create({
              data: {
                cropCycleId,
                activityType: activityType as ActivityType,
                // Required column; the online endpoint saves a missing one as "" too.
                description: description ?? "",
                costAmount: costAmount ? Number(costAmount) : null,
                performedAt: new Date(
                  performedAt || action.clientTimestamp || Date.now(),
                ),
                ...(idempotencyKey ? { idempotencyKey } : {}),
              },
            });
            results.push({
              clientRefId: action.clientRefId,
              serverId: activity.id,
              status: "SUCCESS",
            });
            break;
            //
          }
          case "CREATE_DISASTER_REPORT": {
            const {
              farmId,
              disasterType,
              damagePercentage,
              estimatedLoss,
              notes,
            } = action.payload;
            const idempotencyKey = idempotencyKeyOf(action);

            // Already saved by an earlier try: return it, without a second
            // case or technician alert.
            if (idempotencyKey) {
              const existing = await prisma.disasterReport.findFirst({
                where: { idempotencyKey, farm: { farmerId: userId } },
              });
              if (existing) {
                results.push({
                  clientRefId: action.clientRefId,
                  serverId: existing.id,
                  status: "SUCCESS",
                });
                break;
              }
            }

            const farm = await prisma.farm.findFirst({
              where: { id: String(farmId), farmerId: userId },
            });
            if (!farm) {
              results.push({
                clientRefId: action.clientRefId,
                status: "ORPHANED",
                error: "Target farm not found",
              });
              break;
            }

            const report = await prisma.disasterReport.create({
              data: {
                farmId,
                disasterType,
                damagePercentage: Number(damagePercentage),
                estimatedLoss: estimatedLoss ? Number(estimatedLoss) : null,
                notes: notes || null,
                status: CaseStatus.SUBMITTED,
                ...(idempotencyKey ? { idempotencyKey } : {}),
              },
            });
            await NotificationService.notifyDamageReport(report, farm);

            await invalidateAnalyticsCache();
            await invalidateOfficerAnalyticsCache();

            results.push({
              clientRefId: action.clientRefId,
              serverId: report.id,
              status: "SUCCESS",
            });
            break;
            //
          }
          case "CREATE_FARM": {
            const {
              name,
              municipality,
              barangay,
              areaHectares,
              latitude,
              longitude,
            } = action.payload;

            const farm = await prisma.farm.create({
              data: {
                name,
                municipality,
                barangay,
                areaHectares: Number(areaHectares),
                latitude: latitude ? Number(latitude) : null,
                longitude: longitude ? Number(longitude) : null,
                farmerId: userId,
              },
            });

            await invalidateAnalyticsCache();

            results.push({
              clientRefId: action.clientRefId,
              serverId: farm.id,
              status: "SUCCESS",
            });
            break;
            //
          }
          default:
            results.push({
              clientRefId: action.clientRefId,
              status: "FAILED",
              error: "Unsupported sync action type",
            });
        }
      } catch (error: unknown) {
        console.error(
          `[Sync] ${action.actionType} ${action.clientRefId} failed:`,
          error,
        );
        results.push({
          clientRefId: action.clientRefId,
          status: "FAILED",
          error: SYNC_SERVER_ERROR,
        });
      }
    }
    return {
      total: actions.length,
      processed: results.filter((r) => r.status === "SUCCESS").length,
      failed: results.filter((r) => r.status !== "SUCCESS").length,
      results,
    };
  }
}
