/**
 * Numbers for the admin Buod and Analitika pages, computed from the cases and
 * farms the signed-in staff member is allowed to see.
 */
import type { CaseStatus, DisasterReport, ExpertCase } from "../services/case.service";
import { registeredLocationKey } from "../data/cagayanBarangays";
import { normalizeSearchText } from "./search";

const DAY_MS = 86_400_000;

/** A corn season, from planting to harvest, is about four months. */
export const SEASON_DAYS = 120;

export const OPEN_STATUSES: readonly CaseStatus[] = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "INSPECTED",
  "ACTION",
];

export const STATUS_ORDER: readonly CaseStatus[] = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "INSPECTED",
  "ACTION",
  "RESOLVED",
  "REJECTED",
];

export const STATUS_LABEL: Record<CaseStatus, string> = {
  SUBMITTED: "Bago, hindi pa nabubuksan",
  UNDER_REVIEW: "Sinusuri",
  INSPECTED: "Nainspeksyon na",
  ACTION: "May aksyon na",
  RESOLVED: "Naayos na",
  REJECTED: "Hindi tinanggap",
};

/** Short status names for badges. */
export const STATUS_BADGE: Record<CaseStatus, string> = {
  SUBMITTED: "Bago",
  UNDER_REVIEW: "Sinusuri",
  INSPECTED: "Nainspeksyon na",
  ACTION: "May aksyon na",
  RESOLVED: "Naayos na",
  REJECTED: "Hindi tinanggap",
};

export const STATUS_COLOR: Record<CaseStatus, string> = {
  SUBMITTED: "#E8731A",
  UNDER_REVIEW: "#1E6FC0",
  INSPECTED: "#5B8FD6",
  ACTION: "#F2C12E",
  RESOLVED: "#237A41",
  REJECTED: "#9AA59C",
};

export const MONTHS_FIL = [
  "Enero",
  "Pebrero",
  "Marso",
  "Abril",
  "Mayo",
  "Hunyo",
  "Hulyo",
  "Agosto",
  "Setyembre",
  "Oktubre",
  "Nobyembre",
  "Disyembre",
];

const timeOf = (value?: string | null): number | null => {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? null : t;
};

export const isOpen = (status: CaseStatus): boolean => OPEN_STATUSES.includes(status);

/** Created within the current season window. */
export function inSeason(createdAt: string | null | undefined, now = Date.now()): boolean {
  const t = timeOf(createdAt);
  return t !== null && t >= now - SEASON_DAYS * DAY_MS && t <= now + DAY_MS;
}

/** Cases that matter this season: created in the season window, or still open. */
export function isSeasonCase(
  c: { status: CaseStatus; createdAt?: string | null },
  now = Date.now(),
): boolean {
  return isOpen(c.status) || inSeason(c.createdAt, now);
}

const num = (v: string | number | null | undefined): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const fullName = (p?: { firstName?: string; lastName?: string } | null): string =>
  p ? `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim() : "";

const expertFarm = (c: ExpertCase) => c.observation?.cropCycle?.farm;

// ── Case statuses ───────────────────────────────────────────────────────────

export interface StatusCount {
  status: CaseStatus;
  label: string;
  color: string;
  count: number;
}

export function caseStatusBreakdown(
  disasters: DisasterReport[],
  experts: ExpertCase[],
  now = Date.now(),
): StatusCount[] {
  const counts = new Map<CaseStatus, number>(STATUS_ORDER.map((s) => [s, 0]));
  for (const c of [...disasters, ...experts]) {
    if (!counts.has(c.status) || !isSeasonCase(c, now)) continue;
    counts.set(c.status, (counts.get(c.status) ?? 0) + 1);
  }
  return STATUS_ORDER.map((status) => ({
    status,
    label: STATUS_LABEL[status],
    color: STATUS_COLOR[status],
    count: counts.get(status) ?? 0,
  }));
}

// ── Weekly damage reports ───────────────────────────────────────────────────

const MANILA_OFFSET_MS = 8 * 3_600_000;

/** Monday (Philippine time) of the week containing t, as YYYY-MM-DD. */
export function manilaWeekStart(t: number): string {
  const local = new Date(t + MANILA_OFFSET_MS);
  const mondayOffset = (local.getUTCDay() + 6) % 7;
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - mondayOffset),
  )
    .toISOString()
    .slice(0, 10);
}

/** "2026-11-16" becomes "Nobyembre 16". */
export function weekLabel(weekStart: string): string {
  const [, m, d] = weekStart.split("-").map(Number);
  return `${MONTHS_FIL[(m ?? 1) - 1]} ${d}`;
}

export interface WeekCount {
  weekStart: string;
  label: string;
  count: number;
}

export function weeklyDamageReports(
  disasters: DisasterReport[],
  now = Date.now(),
  weeks = 8,
): WeekCount[] {
  const thisWeek = new Date(`${manilaWeekStart(now)}T00:00:00Z`).getTime();
  const keys: string[] = [];
  for (let i = weeks - 1; i >= 0; i -= 1) {
    keys.push(new Date(thisWeek - i * 7 * DAY_MS).toISOString().slice(0, 10));
  }
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const d of disasters) {
    const t = timeOf(d.createdAt);
    if (t === null) continue;
    const key = manilaWeekStart(t);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return keys.map((weekStart) => ({
    weekStart,
    label: weekLabel(weekStart),
    count: counts.get(weekStart) ?? 0,
  }));
}

// ── Damage and estimated loss per barangay ──────────────────────────────────

export interface BarangayLoss {
  key: string;
  barangay: string;
  municipality: string;
  reports: number;
  loss: number;
}

/** Season damage reports per barangay, not counting reports that were rejected. */
export function lossByBarangay(disasters: DisasterReport[], now = Date.now()): BarangayLoss[] {
  const rows = new Map<string, BarangayLoss>();
  for (const d of disasters) {
    if (d.status === "REJECTED" || !inSeason(d.createdAt, now) || !d.farm) continue;
    const key = registeredLocationKey(d.farm.municipality ?? "", d.farm.barangay ?? "");
    const row = rows.get(key) ?? {
      key,
      barangay: d.farm.barangay || "Hindi alam",
      municipality: d.farm.municipality ?? "",
      reports: 0,
      loss: 0,
    };
    row.reports += 1;
    row.loss += num(d.estimatedLoss);
    rows.set(key, row);
  }
  return [...rows.values()].sort(
    (a, b) => b.loss - a.loss || b.reports - a.reports || a.barangay.localeCompare(b.barangay),
  );
}

// ── Barangay ranking ────────────────────────────────────────────────────────

export interface FarmLite {
  id: string;
  name: string;
  barangay: string;
  municipality: string;
  hectares: number;
  ownerName?: string | null;
}

export type BarangayCondition = "PANSIN" | "BANTAYAN" | "MAAYOS";

export const CONDITION_LABEL: Record<BarangayCondition, string> = {
  PANSIN: "Kailangan ng pansin",
  BANTAYAN: "Bantayan",
  MAAYOS: "Maayos",
};

export interface BarangayRank {
  key: string;
  barangay: string;
  municipality: string;
  farms: number;
  hectares: number;
  openCases: number;
  seasonReports: number;
  severeDamage: boolean;
  condition: BarangayCondition;
}

/**
 * One row per barangay. The condition is a plain rule, not a hidden score:
 * "Kailangan ng pansin" when there is an open report of 50% damage or more, or
 * 3 or more open cases; "Bantayan" when there is any open case or a damage
 * report this season; otherwise "Maayos".
 */
export function barangayRanking(
  farms: FarmLite[],
  disasters: DisasterReport[],
  experts: ExpertCase[],
  now = Date.now(),
): BarangayRank[] {
  const rows = new Map<string, BarangayRank>();
  const rowFor = (municipality: string, barangay: string): BarangayRank => {
    const key = registeredLocationKey(municipality, barangay);
    let row = rows.get(key);
    if (!row) {
      row = {
        key,
        barangay: barangay || "Hindi alam",
        municipality,
        farms: 0,
        hectares: 0,
        openCases: 0,
        seasonReports: 0,
        severeDamage: false,
        condition: "MAAYOS",
      };
      rows.set(key, row);
    }
    return row;
  };

  for (const f of farms) {
    const row = rowFor(f.municipality, f.barangay);
    row.farms += 1;
    row.hectares += num(f.hectares);
  }
  for (const d of disasters) {
    if (!d.farm) continue;
    const row = rowFor(d.farm.municipality ?? "", d.farm.barangay ?? "");
    if (isOpen(d.status)) {
      row.openCases += 1;
      if (num(d.damagePercentage) >= 50) row.severeDamage = true;
    }
    if (d.status !== "REJECTED" && inSeason(d.createdAt, now)) row.seasonReports += 1;
  }
  for (const c of experts) {
    const farm = expertFarm(c);
    if (!farm || !isOpen(c.status)) continue;
    rowFor(farm.municipality ?? "", farm.barangay ?? "").openCases += 1;
  }

  for (const row of rows.values()) {
    row.hectares = Math.round(row.hectares * 10) / 10;
    row.condition =
      row.severeDamage || row.openCases >= 3
        ? "PANSIN"
        : row.openCases > 0 || row.seasonReports > 0
          ? "BANTAYAN"
          : "MAAYOS";
  }
  return [...rows.values()].sort(
    (a, b) =>
      b.openCases - a.openCases ||
      b.seasonReports - a.seasonReports ||
      Number(b.severeDamage) - Number(a.severeDamage) ||
      a.barangay.localeCompare(b.barangay),
  );
}

// ── Action queue ────────────────────────────────────────────────────────────

export type QueueType = "PINSALA" | "KONSULTASYON";

export interface QueueItem {
  id: string;
  type: QueueType;
  status: CaseStatus;
  title: string;
  barangay: string;
  farmer: string;
  detail: string;
  createdAt: string;
  waitedMs: number;
}

/** Open cases, longest waiting first. */
export function actionQueue(
  disasters: DisasterReport[],
  experts: ExpertCase[],
  now = Date.now(),
): QueueItem[] {
  const items: QueueItem[] = [];
  for (const d of disasters) {
    if (!isOpen(d.status)) continue;
    const pct = num(d.damagePercentage);
    items.push({
      id: d.id,
      type: "PINSALA",
      status: d.status,
      title: d.disasterType || "Ulat ng pinsala",
      barangay: d.farm?.barangay || "Hindi alam ang barangay",
      farmer: fullName(d.farm?.farmer),
      detail: pct > 0 ? `${Math.round(pct)}% ng sakahan` : "",
      createdAt: d.createdAt,
      waitedMs: Math.max(0, now - (timeOf(d.createdAt) ?? now)),
    });
  }
  for (const c of experts) {
    if (!isOpen(c.status)) continue;
    const farm = expertFarm(c);
    items.push({
      id: c.id,
      type: "KONSULTASYON",
      status: c.status,
      title: c.observation?.title || "Konsultasyon",
      barangay: farm?.barangay || "Hindi alam ang barangay",
      farmer: fullName(c.observation?.farmer ?? farm?.farmer),
      detail: c.observation?.imageUrl ? "may litrato" : "",
      createdAt: c.createdAt ?? "",
      waitedMs: Math.max(0, now - (timeOf(c.createdAt) ?? now)),
    });
  }
  return items.sort((a, b) => b.waitedMs - a.waitedMs);
}

/** How long something has waited, as a number and a Filipino unit. */
export function waitingBadge(waitedMs: number): { value: number; unit: string } {
  const minutes = Math.floor(waitedMs / 60_000);
  if (minutes < 60) return { value: Math.max(minutes, 1), unit: "minuto" };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { value: hours, unit: "oras" };
  return { value: Math.floor(hours / 24), unit: "araw" };
}

// ── Farm search ─────────────────────────────────────────────────────────────

/** Farms matching every word of the query (name, owner, barangay or town). */
export function searchFarms<T extends FarmLite>(farms: T[], query: string, limit = 8): T[] {
  const q = normalizeSearchText(query);
  if (q.length < 2) return [];
  const words = q.split(/\s+/).filter(Boolean);
  const scored: { farm: T; score: number }[] = [];
  for (const farm of farms) {
    const name = normalizeSearchText(farm.name);
    const owner = normalizeSearchText(farm.ownerName ?? "");
    const place = normalizeSearchText(`${farm.barangay} ${farm.municipality}`);
    const haystack = `${name} ${owner} ${place}`;
    if (!words.every((w) => haystack.includes(w))) continue;
    const score = name.startsWith(q)
      ? 0
      : owner.startsWith(q)
        ? 1
        : name.includes(q) || owner.includes(q)
          ? 2
          : 3;
    scored.push({ farm, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || a.farm.name.localeCompare(b.farm.name))
    .slice(0, limit)
    .map((s) => s.farm);
}
