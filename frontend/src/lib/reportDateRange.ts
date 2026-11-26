/** Date range for generated reports (Ulat). Dates are YYYY-MM-DD in Philippine time. */

export type ReportRangePreset =
  | "7d"
  | "30d"
  | "this-month"
  | "last-month"
  | "this-year"
  | "custom";

export interface ReportDateRange {
  preset: ReportRangePreset;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
}

export const REPORT_RANGE_PRESETS: { key: Exclude<ReportRangePreset, "custom">; label: string }[] = [
  { key: "7d", label: "7 araw" },
  { key: "30d", label: "30 araw" },
  { key: "this-month", label: "Ngayong buwan" },
  { key: "last-month", label: "Nakaraang buwan" },
  { key: "this-year", label: "Ngayong taon" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Today's date in Asia/Manila as YYYY-MM-DD (the backend filters in +08:00). */
export function manilaToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, p) => {
      if (p.type !== "literal") acc[p.type] = p.value;
      return acc;
    }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Adds days to a YYYY-MM-DD date (calendar math, no time zone drift). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** From/to for a preset, ending today (inclusive). */
export function rangeForPreset(
  preset: Exclude<ReportRangePreset, "custom">,
  today: string = manilaToday(),
): ReportDateRange {
  const [y, m] = today.split("-").map(Number) as [number, number];
  switch (preset) {
    case "7d":
      return { preset, from: addDays(today, -6), to: today };
    case "30d":
      return { preset, from: addDays(today, -29), to: today };
    case "this-month":
      return { preset, from: iso(y, m, 1), to: today };
    case "last-month": {
      const firstThisMonth = iso(y, m, 1);
      const lastPrev = addDays(firstThisMonth, -1);
      return { preset, from: `${lastPrev.slice(0, 8)}01`, to: lastPrev };
    }
    case "this-year":
      return { preset, from: iso(y, 1, 1), to: today };
  }
}

/** Error message for an invalid range, or null when it can be generated. */
export function validateRange(range: ReportDateRange, today: string = manilaToday()): string | null {
  if (!range.from || !range.to) return "Pumili ng petsa ng simula at katapusan.";
  if (range.from > range.to) return "Dapat mas maaga ang 'Mula' kaysa sa 'Hanggang'.";
  if (range.from > today) return "Hindi pa puwedeng pumili ng petsa sa hinaharap.";
  return null;
}

const MONTHS = ["Ene", "Peb", "Mar", "Abr", "May", "Hun", "Hul", "Ago", "Set", "Okt", "Nob", "Dis"];

/** "Nob 1 – 25, 2026", "Okt 28 – Nob 3, 2026", "Dis 20, 2025 – Ene 5, 2026". */
export function formatRangeLabel(range: Pick<ReportDateRange, "from" | "to">): string {
  const [fy, fm, fd] = range.from.split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = range.to.split("-").map(Number) as [number, number, number];
  const f = (m: number, d: number) => `${MONTHS[m - 1]} ${d}`;
  if (range.from === range.to) return `${f(fm, fd)}, ${fy}`;
  if (fy !== ty) return `${f(fm, fd)}, ${fy} – ${f(tm, td)}, ${ty}`;
  if (fm === tm) return `${f(fm, fd)} – ${td}, ${fy}`;
  return `${f(fm, fd)} – ${f(tm, td)}, ${fy}`;
}

/** Number of days in the range, inclusive. */
export function rangeDayCount(range: Pick<ReportDateRange, "from" | "to">): number {
  const toMs = (s: string) => {
    const [y, m, d] = s.split("-").map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toMs(range.to) - toMs(range.from)) / 86_400_000) + 1;
}
