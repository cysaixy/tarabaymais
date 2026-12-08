import { RagService, type RetrievedChunk } from "../services/rag.service";
import { generateWithFallback } from "./gemini";
import { getCachedAdvice, setCachedAdvice } from "./scanAdviceCache";

/** Knowledge-base matches below this are too loose to cite as a source. */
export const MIN_SOURCE_SIMILARITY = 0.55;
const MAX_SOURCES = 3;
/** Remembered for a disease the DA guides have nothing on, so that lookup is not repeated. */
const NO_DA_ADVICE = "NO_DA_ADVICE";

export type ConfidenceLevel = "HIGH" | "MEDIUM" | "LOW";

/** Turns the model's 0–1 score into the three levels shown to farmers. */
export function confidenceLevel(confidence: number | null | undefined): ConfidenceLevel {
  if (typeof confidence !== "number" || Number.isNaN(confidence)) return "LOW";
  const c = confidence > 1 ? confidence / 100 : confidence; // accept 85 or 0.85
  if (c >= 0.85) return "HIGH";
  if (c >= 0.6) return "MEDIUM";
  return "LOW";
}

/** True when the scan names a real problem worth looking up. */
export function isActionableDiagnosis(d: {
  isCornPlant?: boolean;
  diseaseDetected?: string | null;
}): boolean {
  if (d.isCornPlant === false) return false;
  const name = (d.diseaseDetected ?? "").trim().toLowerCase();
  return name.length > 0 && !["none", "wala", "healthy", "malusog", "n/a"].includes(name);
}

export function pickSources(chunks: RetrievedChunk[]): RetrievedChunk[] {
  const seen = new Set<string>();
  return chunks
    .filter((c) => typeof c.similarity !== "number" || c.similarity >= MIN_SOURCE_SIMILARITY)
    .filter((c) => {
      const key = `${c.title}|${c.source}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_SOURCES);
}

/**
 * Words that signal a chemical prescription. The farmer-facing advice must
 * not name doses; a technician decides on pesticide use.
 */
const DOSAGE_PATTERN =
  /\b\d+(\.\d+)?\s*(ml|mL|l|g|kg|grams?|liters?|litro|tbsp|kutsara)\b\s*(\/|per|kada|bawat)/i;

export function containsDosage(text: string): boolean {
  return DOSAGE_PATTERN.test(text);
}

const SAFETY_LINE =
  "Bago gumamit ng anumang pestisidyo, kumonsulta muna sa inyong agricultural technician para sa tamang produkto at dami.";

export interface GroundedAdvice {
  recommendedAction: string;
  /** true when the advice was written from the DA knowledge base. */
  grounded: boolean;
  sources: { title: string; source: string }[];
}

/**
 * Rewrites the scan's advice using only the DA knowledge base, in Filipino.
 * Falls back to the vision model's own advice (marked grounded:false) when
 * nothing relevant is found or the AI is busy. Never throws.
 */
export async function groundScanAdvice(d: {
  isCornPlant?: boolean;
  diseaseDetected?: string | null;
  description?: string | null;
  recommendedAction?: string | null;
}): Promise<GroundedAdvice> {
  const aiOnly = (): GroundedAdvice => ({
    recommendedAction: sanitizeAdvice(d.recommendedAction ?? ""),
    grounded: false,
    sources: [],
  });

  if (!isActionableDiagnosis(d)) return aiOnly();

  // A disease seen before: reuse its DA advice, or go straight to the AI's own
  // advice when the guides were found to have nothing on it.
  const cached = getCachedAdvice<GroundedAdvice | typeof NO_DA_ADVICE>(d.diseaseDetected!);
  if (cached === NO_DA_ADVICE) return aiOnly();
  if (cached) return cached;

  let sources: RetrievedChunk[] = [];
  try {
    const chunks = await RagService.retrieveRelevantChunks(
      `${d.diseaseDetected} corn maize symptoms management control`,
      6,
    );
    sources = pickSources(chunks);
  } catch (error) {
    console.warn("[Scan] Knowledge base lookup failed:", error);
    return aiOnly();
  }
  if (sources.length === 0) {
    setCachedAdvice(d.diseaseDetected!, NO_DA_ADVICE);
    return aiOnly();
  }

  const context = sources
    .map((c, i) => `[Source ${i + 1}: ${c.title} (${c.source})]\n${c.content.slice(0, 1500)}`)
    .join("\n\n");

  const prompt = `Ikaw ay agricultural extension assistant ng DA Region II para sa mga magsasaka ng mais.
Natukoy ng AI scanner ang problemang ito sa dahon ng mais: "${d.diseaseDetected}".
Obserbasyon: ${d.description ?? "wala"}

Gamit LAMANG ang mga opisyal na sanggunian sa ibaba, sumulat ng payo para sa magsasaka.

MGA PATAKARAN:
- Simpleng Filipino/Tagalog, 2 hanggang 4 na maikling hakbang, bawat isa sa bagong linya na nagsisimula sa "• ".
- Unahin ang mga hakbang na hindi kemikal (inspeksyon, pagtanggal ng apektadong bahagi, tamang pagtatanim, natural na kaaway ng peste).
- HUWAG magbigay ng pangalan ng produkto o eksaktong dami/dosis ng pestisidyo o abono.
- Kung kemikal ang kailangan, sabihing kumonsulta muna sa technician.
- Kung walang sagot sa mga sanggunian, isulat lamang: WALA

MGA SANGGUNIAN:
${context}`;

  try {
    const result = await generateWithFallback({ contents: prompt, config: { maxOutputTokens: 800 } });
    const text = result.text.replace(/```/g, "").trim();
    if (!text || /^wala\.?$/i.test(text)) {
      setCachedAdvice(d.diseaseDetected!, NO_DA_ADVICE);
      return aiOnly();
    }
    const advice: GroundedAdvice = {
      recommendedAction: sanitizeAdvice(text),
      grounded: true,
      sources: sources.map((s) => ({ title: s.title, source: s.source })),
    };
    // The AI-only fallback is about one photo, so only DA-based advice is remembered.
    setCachedAdvice(d.diseaseDetected!, advice);
    return advice;
  } catch (error) {
    console.warn("[Scan] Grounded advice failed, using AI advice:", error);
    return aiOnly();
  }
}

/** Adds the safety line when advice mentions chemicals or doses. */
export function sanitizeAdvice(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return SAFETY_LINE;
  const mentionsChemical =
    containsDosage(trimmed) || /pestisidyo|pesticide|insecticide|fungicide|kemikal|chemical/i.test(trimmed);
  if (mentionsChemical && !trimmed.includes(SAFETY_LINE)) {
    return `${trimmed}\n\n${SAFETY_LINE}`;
  }
  return trimmed;
}
