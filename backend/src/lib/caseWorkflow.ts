import { CaseStatus, CaseType, Prisma } from "@prisma/client";
import prisma from "../config/prisma";

/**
 * Allowed case status changes. Anything not listed is refused, so a resolved
 * case cannot silently go back to SUBMITTED, and nothing skips review.
 */
export const CASE_TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  // A field inspection counts as the review, so SUBMITTED -> INSPECTED is allowed.
  SUBMITTED: [CaseStatus.UNDER_REVIEW, CaseStatus.INSPECTED, CaseStatus.REJECTED],
  UNDER_REVIEW: [
    CaseStatus.INSPECTED,
    CaseStatus.ACTION,
    CaseStatus.RESOLVED,
    CaseStatus.REJECTED,
  ],
  INSPECTED: [CaseStatus.ACTION, CaseStatus.RESOLVED, CaseStatus.REJECTED],
  ACTION: [CaseStatus.RESOLVED],
  RESOLVED: [],
  // A rejected case can be reopened for review (a reason is required).
  REJECTED: [CaseStatus.UNDER_REVIEW],
};

export type TransitionCheck = { ok: true } | { ok: false; reason: string };

export function checkTransition(
  from: CaseStatus,
  to: CaseStatus,
  note?: string | null,
): TransitionCheck {
  if (from === to) return { ok: true };
  if (!CASE_TRANSITIONS[from].includes(to)) {
    return {
      ok: false,
      reason: `Hindi puwedeng ilipat ang kaso mula ${from} papuntang ${to}.`,
    };
  }
  const needsReason = to === CaseStatus.REJECTED || from === CaseStatus.REJECTED;
  if (needsReason && !note?.trim()) {
    return {
      ok: false,
      reason:
        to === CaseStatus.REJECTED
          ? "Kailangan ng dahilan kapag tinanggihan ang kaso."
          : "Kailangan ng dahilan kapag binuksan muli ang kaso.",
    };
  }
  return { ok: true };
}

/** Photos per damage report: 3 from the farmer, and room for 3 more from the inspection. */
export const FARMER_PHOTO_LIMIT = 3;
export const REPORT_PHOTO_LIMIT = 6;

/** How many more photos this person may add to a report that already has `saved` photos. */
export const photoRoom = (isFarmer: boolean, saved: number): number =>
  Math.max(0, (isFarmer ? FARMER_PHOTO_LIMIT : REPORT_PHOTO_LIMIT) - saved);

export async function recordCaseEvent(
  data: {
    caseType: CaseType;
    caseId: string;
    actorId: string | null;
    action: string;
    fromStatus?: CaseStatus | null;
    toStatus?: CaseStatus | null;
    note?: string | null;
  },
  tx: Prisma.TransactionClient = prisma,
): Promise<void> {
  await tx.caseEvent.create({
    data: {
      caseType: data.caseType,
      caseId: data.caseId,
      actorId: data.actorId,
      action: data.action,
      fromStatus: data.fromStatus ?? null,
      toStatus: data.toStatus ?? null,
      note: data.note ?? null,
    },
  });
}

/** Farmer-facing Filipino label for a status, used in notifications. */
export const STATUS_LABEL_FIL: Record<CaseStatus, string> = {
  SUBMITTED: "Naipasa",
  UNDER_REVIEW: "Sinusuri",
  INSPECTED: "Nainspeksyon na",
  ACTION: "May aksyon na",
  RESOLVED: "Naayos na",
  REJECTED: "Hindi tinanggap",
};
