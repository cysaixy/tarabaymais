import { isOpen } from "../../lib/adminMetrics";
import { registeredLocationKey } from "../../data/cagayanBarangays";
import type { CaseItem, FilterChipKey } from "./types";

const DAY_MS = 86_400_000;
/** Damage this large, or a wait this long, puts an open case on top. */
export const HEAVY_DAMAGE_PERCENT = 50;
export const LONG_WAIT_DAYS = 7;

export type CaseSort = "urgent" | "newest" | "oldest" | "largest";

export const SORT_LABEL: Record<CaseSort, string> = {
  urgent: "Dapat unahin",
  newest: "Pinakabago",
  oldest: "Pinakaluma",
  largest: "Pinakamalaki",
};

export const waitedMs = (c: CaseItem, now = Date.now()): number =>
  Math.max(0, now - (Date.parse(c.createdAt) || now));

/** 0 to 2: one point for heavy damage, one for a long wait. Cases that already got action, or are closed, have none. */
export function urgency(c: CaseItem, now = Date.now()): number {
  if (!isOpen(c.rawStatus) || c.rawStatus === "ACTION") return 0;
  return (
    Number((c.damagePercentage ?? 0) >= HEAVY_DAMAGE_PERCENT) +
    Number(waitedMs(c, now) >= LONG_WAIT_DAYS * DAY_MS)
  );
}

export const matchesFilter = (c: CaseItem, filter: FilterChipKey): boolean =>
  filter === "Lahat" || (filter === "Kailangan ng aksyon" ? isOpen(c.rawStatus) : c.status === filter);

export function sortCases(cases: CaseItem[], sort: CaseSort, now = Date.now()): CaseItem[] {
  const oldest = (a: CaseItem, b: CaseItem) => a.caseNo - b.caseNo;
  const compare: Record<CaseSort, (a: CaseItem, b: CaseItem) => number> = {
    oldest,
    newest: (a, b) => oldest(b, a),
    largest: (a, b) => (b.hectares ?? -1) - (a.hectares ?? -1) || oldest(a, b),
    urgent: (a, b) => {
      const aOpen = isOpen(a.rawStatus);
      const bOpen = isOpen(b.rawStatus);
      if (aOpen !== bOpen) return aOpen ? -1 : 1;
      // Closed cases are only looked up, so the latest ones come first.
      return aOpen ? urgency(b, now) - urgency(a, now) || oldest(a, b) : oldest(b, a);
    },
  };
  return [...cases].sort(compare[sort]);
}

export interface BarangayGroup {
  key: string;
  label: string;
  cases: CaseItem[];
}

/** Groups in the order given inside each barangay; the barangay with the most cases comes first. */
export function groupByBarangay(cases: CaseItem[]): BarangayGroup[] {
  const groups = new Map<string, BarangayGroup>();
  for (const c of cases) {
    // Two towns can have a barangay with the same name.
    const key = registeredLocationKey(c.municipality, c.barangay);
    const group = groups.get(key) ?? {
      key,
      label: [c.barangay, c.municipality].filter(Boolean).join(", "),
      cases: [],
    };
    group.cases.push(c);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.cases.length - a.cases.length || a.label.localeCompare(b.label));
}

export const totalHectares = (cases: CaseItem[]): number =>
  Math.round(cases.reduce((sum, c) => sum + (c.hectares ?? 0), 0) * 10) / 10;
