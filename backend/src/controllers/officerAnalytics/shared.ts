import { Request } from "express";
import { z } from "zod";
import { invalidatePrefix } from "../../lib/cache";
import { hashKey } from "../../lib/cache";
import { staffMunicipality } from "../../lib/jurisdiction";
import { toNumber } from "../../lib/toNumber";

// ── Cache ────────────────────────────────────────────────────────────────
const CACHE_PREFIX = "officer:analytics";

export const CACHE_TTL_SEC = 120;

export function cacheKey(parts: string[]): string {
  return `${CACHE_PREFIX}:${hashKey(parts.join(":"))}`;
}

export async function invalidateOfficerAnalyticsCache(): Promise<void> {
  await invalidatePrefix(`${CACHE_PREFIX}:`);
}

// ── Shared helpers ──────────────────────────────────────────────────────

export const baseQuerySchema = z.object({
  barangay: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function parseDateRange(from?: string, to?: string): { from: Date; to: Date } {
  const toDate = to
    ? new Date(`${to}T23:59:59.999+08:00`)
    : new Date();
  const fromDate = from
    ? new Date(`${from}T00:00:00+08:00`)
    : new Date(toDate.getTime() - 30 * 24 * 60 * 60 * 1000);
  return { from: fromDate, to: toDate };
}

export function previousPeriod(from: Date, to: Date): { from: Date; to: Date } {
  const lengthMs = to.getTime() - from.getTime();
  return { from: new Date(from.getTime() - lengthMs), to: new Date(from.getTime()) };
}

/** The caller's municipality ("" for officers, who are province-wide), for scoping and cache keys. */
export function scopeOf(req: Request): string {
  return req.user ? staffMunicipality(req.user) ?? "" : "";
}

export function delta(current: number | null, previous: number | null) {
  if (current === null) return { absolute: null, percent: null };
  if (previous === null || previous === 0) {
    return { absolute: current, percent: current > 0 ? 100 : 0 };
  }
  return {
    absolute: current - previous,
    percent: Math.round(((current - previous) / previous) * 100),
  };
}

/** Fill a daily sparkline map into points for the current period (cumulative). */
export function fillSparkline(
  rows: { day: string; count: string }[],
  fromDate: Date,
  days: number,
  cumulative = false,
): { date: string; value: number }[] {
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.day, toNumber(r.count));
  const points: { date: string; value: number }[] = [];
  let running = 0;
  for (let i = 0; i < days; i++) {
    const d = new Date(fromDate);
    d.setDate(d.getDate() + i);
    const ds = d.toISOString().slice(0, 10);
    const v = map.get(ds) ?? 0;
    running = cumulative ? running + v : v;
    points.push({ date: ds, value: running });
  }
  return points;
}

/** Fill a weekly zero-filled series for scan trends. weekStart = Monday (Asia/Manila). */
export function fillWeeklySeries(
  rows: { week: string; healthy: string; flagged: string }[],
  fromDate: Date,
  toDate: Date,
): { weekStart: string; healthy: number; flagged: number }[] {
  const map = new Map<string, { healthy: number; flagged: number }>();
  for (const r of rows) {
    map.set(r.week, { healthy: toNumber(r.healthy), flagged: toNumber(r.flagged) });
  }

  // Start from the Monday of the week containing fromDate.
  const start = new Date(fromDate);
  const day = start.getDay(); // 0 = Sun, 1 = Mon, ...
  const mondayOffset = day === 0 ? -6 : 1 - day;
  start.setDate(start.getDate() + mondayOffset);
  start.setHours(0, 0, 0, 0);

  const points: { weekStart: string; healthy: number; flagged: number }[] = [];
  const cursor = new Date(start);
  while (cursor <= toDate) {
    const ws = cursor.toISOString().slice(0, 10);
    points.push({ weekStart: ws, ...(map.get(ws) ?? { healthy: 0, flagged: 0 }) });
    cursor.setDate(cursor.getDate() + 7);
  }
  return points;
}
