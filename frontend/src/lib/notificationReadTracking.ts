import type { ExpertCase, DisasterReport } from "../services/case.service";
import { parseSubject } from "../components/konsultasyon/messageParser";
import { formatDamageType } from "../components/pinsala/formatters";

export type NotifType = "KONSULTASYON" | "DISASTER";

export interface DerivedNotification {
  id: string;
  type: NotifType;
  /** Short case name, e.g. "Tudling o Armyworm" or "Bagyo". */
  title: string;
  /** Farm and barangay, e.g. "Sakahan Lal-lo · Centro". */
  subline: string;
  createdAt: string;
  highPriority: boolean;
  /** The farmer asked for an LGU technician to help. */
  requestsTechnician: boolean;
  caseId: string;
}

function storageKey(userId: string): string {
  return `tarabay_read_notifications:${userId}`;
}

function loadReadIds(userId: string): Set<string> {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

export function saveReadIds(userId: string, ids: Set<string>): void {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify([...ids]));
  } catch {
    // ignore
  }
}

export function clearReadNotifications(userId: string): void {
  try {
    localStorage.removeItem(storageKey(userId));
  } catch {
    // ignore
  }
}

export function deriveNotifications(
  expertCases: ExpertCase[],
  disasterCases: DisasterReport[],
): DerivedNotification[] {
  const items: DerivedNotification[] = [];

  for (const ec of expertCases) {
    if (!["SUBMITTED", "UNDER_REVIEW", "INSPECTED"].includes(ec.status))
      continue;
    const farm = ec.observation?.cropCycle?.farm;
    const farmerName = farm?.name ?? "Hindi nakikilala";
    const barangay = farm?.barangay ?? "\u2014";
    const severity = ec.observation?.severity ?? "";
    const { cleanSubject, hasTechnicianRequest } = parseSubject(
      ec.observation?.title,
    );
    items.push({
      id: `ec:${ec.id}`,
      type: "KONSULTASYON",
      title: cleanSubject,
      subline: `${farmerName} \u00b7 ${barangay}`,
      createdAt: ec.createdAt ?? new Date(0).toISOString(),
      highPriority: severity === "HIGH" || severity === "CRITICAL",
      requestsTechnician: hasTechnicianRequest,
      caseId: ec.id,
    });
  }

  for (const dr of disasterCases) {
    if (!["SUBMITTED", "UNDER_REVIEW"].includes(dr.status)) continue;
    const farmerName = dr.farm?.name ?? "Hindi nakikilala";
    const barangay = dr.farm?.barangay ?? "\u2014";
    items.push({
      id: `dr:${dr.id}`,
      type: "DISASTER",
      title: formatDamageType(dr.disasterType),
      subline: `${farmerName} \u00b7 ${barangay}`,
      createdAt: dr.createdAt ?? new Date(0).toISOString(),
      highPriority: false,
      requestsTechnician: false,
      caseId: dr.id,
    });
  }

  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return items;
}

export function getUnreadNotificationsCount(
  expertCases: ExpertCase[],
  disasterCases: DisasterReport[],
  userId: string,
): number {
  const notifications = deriveNotifications(expertCases, disasterCases);
  const readIds = loadReadIds(userId);
  return notifications.filter((notification) => !readIds.has(notification.id))
    .length;
}

export function loadReadNotificationIds(userId: string): Set<string> {
  return loadReadIds(userId);
}
