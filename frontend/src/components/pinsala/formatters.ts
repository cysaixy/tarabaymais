import type { CaseStatusTL } from "./types";
import { parseDisasterNotes } from "../../lib/parseDisasterNotes";

/** Damage code or free text to its Filipino name. */
export function formatDamageType(raw?: string | null): string {
  const upper = (raw ?? "").toUpperCase().trim();
  if (!upper) return "Pinsala";
  if (/PEST|ARMYWORM|HARABAS/.test(upper)) return "Pagdami ng peste";
  if (/TYPHOON|BAGYO/.test(upper)) return "Bagyo";
  if (/FLOOD|BAHA/.test(upper)) return "Baha";
  if (/DROUGHT|TAGTUYOT/.test(upper)) return "Tagtuyot";
  const cleaned = upper.replace(/_/g, " ").toLowerCase();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

const STATUS_TL: Record<string, CaseStatusTL> = {
  SUBMITTED: "Bago",
  UNDER_REVIEW: "Sinusuri",
  INSPECTED: "Nainspeksyon na",
  ACTION: "May aksyon na",
  RESOLVED: "Naayos na",
  REJECTED: "Hindi tinanggap",
};

export const mapCaseStatus = (status?: string | null): CaseStatusTL =>
  STATUS_TL[(status ?? "").toUpperCase()] ?? "Bago";

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Affected hectares: what the farmer wrote, else damage % of the farm's size.
 * Returns null when neither is known; it never guesses a size.
 */
export function extractHectares(
  notes?: string | null,
  damagePercentage?: string | number | null,
  farmAreaHectares?: string | number | null,
): number | null {
  const written =
    /\[Naapektuhan:\s*(\d+(?:\.\d+)?)\s*ha\b/i.exec(notes ?? "") ??
    /(\d+(?:\.\d+)?)\s*(?:ha|ektarya|hectares?)\b/i.exec(notes ?? "");
  const value = written ? parseFloat(written[1]!) : 0;
  if (value > 0) return round1(value);

  const farm = Number(farmAreaHectares);
  const pct = Number(damagePercentage);
  return farm > 0 && pct > 0 ? round1((pct / 100) * farm) : null;
}

export const formatHectares = (ha: number | null): string =>
  ha === null ? "Hindi alam ang sukat" : `${ha.toLocaleString("fil-PH")} ektarya`;

/** The registered farmer, else the name written in the report or farm name. */
export function extractFarmerName(
  farmName?: string | null,
  notes?: string | null,
  registeredName?: string | null,
): string {
  if (registeredName?.trim()) return registeredName.trim();
  const tagged = /\(Magsasaka:\s*([^)]+)\)/i.exec(notes ?? "")?.[1]?.trim();
  if (tagged) return tagged;
  return farmName?.replace(/^Sakahan ni\s*/i, "").trim() || "Hindi alam ang pangalan";
}

/** The farmer's own words, without the tags the app adds. */
export function extractFarmNote(notes?: string | null): string {
  if (!notes) return "";
  return (parseDisasterNotes(notes).cleanNotes || notes)
    .replace(/\(Magsasaka:\s*[^)]+\)/gi, "")
    .replace(/\[Petsa ng Kalamidad:[^\]]+\]/gi, "")
    .replace(/\[Naapektuhan:[^\]]+\]/gi, "")
    .trim();
}

export const extractEventDate = (notes?: string | null): string | null =>
  /\[Petsa ng Kalamidad:\s*(\d{4}-\d{2}-\d{2})/i.exec(notes ?? "")?.[1] ?? null;

export function formatCaseDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("fil-PH", { year: "numeric", month: "long", day: "numeric" });
}

const DAMAGE_COLOR: Record<string, string> = {
  Bagyo: "bg-langit",
  Baha: "bg-[#0e7490]",
  "Pagdami ng peste": "bg-mais",
  Tagtuyot: "bg-kahel",
};

/** Background class for the dot and bar of a damage type. */
export const damageColor = (damageType: string): string => DAMAGE_COLOR[damageType] ?? "bg-gabi";

export const STATUS_CHIP: Record<CaseStatusTL, string> = {
  Bago: "bg-langit-soft text-langit-dark",
  Sinusuri: "bg-mais-soft text-mais-dark",
  "Nainspeksyon na": "bg-mais-soft text-mais-dark",
  "May aksyon na": "bg-palay-soft text-palay-dark",
  "Naayos na": "bg-palay text-white",
  "Hindi tinanggap": "bg-pula-soft text-pula-dark",
};
