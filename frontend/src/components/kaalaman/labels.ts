import { GROWTH_STAGE_TAGALOG } from "../../lib/growthStageLabels";
import type { KnowledgeDocType, KnowledgeStatus } from "../../services/knowledge.service";

export const DOC_TYPE_LABELS: Record<KnowledgeDocType, string> = {
  GUIDE: "Gabay",
  ADVISORY: "Abiso",
  RESEARCH: "Pananaliksik",
  POLICY: "Patakaran",
  OTHER: "Iba pa",
};

/** The app's growth stages, plus the work before planting and after harvest. */
export const CROP_STAGE_LABELS: Record<string, string> = {
  PRE_PLANTING: "Bago magtanim",
  ...GROWTH_STAGE_TAGALOG,
  POST_HARVEST: "Pagkatapos ng ani",
};

export const isInProgress = (status: KnowledgeStatus) => status === "PENDING" || status === "PROCESSING";

export const fileSizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** "2024-05-01" or a full timestamp, e.g. "Mayo 1, 2024". */
export const dateLabel = (iso: string) => {
  // A plain date is a calendar day, so it must not move with the time zone.
  const isDay = iso.length === 10;
  return new Date(iso).toLocaleDateString("fil-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
    ...(isDay && { timeZone: "UTC" }),
  });
};
