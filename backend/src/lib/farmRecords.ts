import type { RetrievedChunk } from "../services/rag.service";

/** The farmer's own records, as Maisy reads them. Loaded by RagService.buildFarmContext. */
export interface FarmContext {
  location: string;
  variety: string;
  daysAfterPlanting: number;
  activities: { type: string; description: string; performedAt: Date }[];
  observations: {
    title: string;
    severity: string;
    aiDiagnosis: unknown;
    date: Date;
    /** Set once a technician has checked the scan behind this observation. */
    review: {
      status: "CONFIRMED" | "CORRECTED";
      aiSaid: string | null;
      correctedDiagnosis: string | null;
      note: string | null;
    } | null;
  }[];
  technicianAdvice: { id: string; about: string; text: string; date: Date }[];
}

const MAX_TEXT = 300;

/** Dates as the farmer sees them: 2026-12-03. */
const day = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);

/** "[Hinihinging Tulong sa LGU Technician] Harabas" → "Harabas" */
const plainTitle = (title: string) => oneLine(title.replace(/^\s*\[[^\]]*\]\s*/, "")) || oneLine(title);

function observationLine(o: FarmContext["observations"][number]): string {
  const when = `${day(o.date)}, ${o.severity}`;
  // The title and AI text of a corrected scan still carry the wrong name, so they are left out.
  if (o.review?.status === "CORRECTED" && o.review.correctedDiagnosis) {
    const wrong = o.review.aiSaid ? ` The AI scan's "${oneLine(o.review.aiSaid)}" was WRONG.` : "";
    const note = o.review.note ? ` Technician's note: ${oneLine(o.review.note)}` : "";
    return `${when}: technician checked the photo and says it is "${oneLine(o.review.correctedDiagnosis)}".${wrong}${note}`;
  }
  const ai = o.aiDiagnosis as { diseaseDetected?: unknown } | null;
  const diagnosis = typeof ai?.diseaseDetected === "string" ? oneLine(ai.diseaseDetected) : "";
  if (/^(none|wala|healthy|malusog)$/i.test(diagnosis)) return `${when}: AI scan found no problem`;
  const checked = o.review?.status === "CONFIRMED" ? "confirmed by a technician" : "not checked by a technician";
  return `${when}: ${plainTitle(o.title)}${diagnosis ? ` (AI scan: ${diagnosis}, ${checked})` : ""}`;
}

const list = (lines: string[]) => (lines.length > 0 ? lines.map((l) => `  - ${l}`).join("\n") : "  None recorded.");

export function farmContextText(farm: FarmContext | null, now = new Date()): string {
  if (!farm) return "FARM CONTEXT: None provided.";
  return `FARM CONTEXT (today is ${day(now)}):
- Location: ${farm.location}
- Crop variety: ${farm.variety}
- Age: ${farm.daysAfterPlanting} days after planting
- Activities the farmer recorded, newest first (may be incomplete):
${list(farm.activities.map((a) => `${day(a.performedAt)}: ${a.type}${a.description.trim() ? `, ${oneLine(a.description)}` : ""}`))}
- Observations, newest first:
${list(farm.observations.map(observationLine))}`;
}

/** Technician advice can be cited and quoted like a guide, so the farmer sees the exact words. */
export function technicianPassages(farm: FarmContext | null): RetrievedChunk[] {
  return (farm?.technicianAdvice ?? []).map((a) => ({
    id: a.id,
    kind: "TECHNICIAN" as const,
    title: "Payo ng technician",
    source: `Tungkol sa: ${plainTitle(a.about)} · ${day(a.date)}`,
    content: a.text.trim(),
    similarity: 1,
  }));
}
