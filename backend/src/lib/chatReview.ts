import { unpackProof, type Grounding } from "./chatGrounding";

/**
 * Technician checks of Maisy's chat answers, and the accuracy figure they give.
 * The percentage only ever comes from these checks, never from the AI itself.
 */

export type ReviewStatus = "CONFIRMED" | "CORRECTED";

/** Farmers see the percentage only once this many answers were checked. */
export const MIN_REVIEWS_FOR_FARMERS = 10;

/** Greetings and small talk carry no advice, so there is nothing to check. */
export function isAdvice(storedSources: unknown): boolean {
  if (storedSources === null || storedSources === undefined || Array.isArray(storedSources)) return true;
  return unpackProof(storedSources).grounding !== null;
}

/** "FULL", "PARTIAL", "NONE", or "OLD" for answers saved before labels existed. */
export function groundingOf(storedSources: unknown): Grounding | "OLD" {
  return unpackProof(storedSources).grounding ?? "OLD";
}

interface Tally {
  reviewed: number;
  correct: number;
  /** Percent correct with one decimal; null before any check. */
  accuracy: number | null;
}

const percent = (correct: number, reviewed: number) =>
  reviewed > 0 ? Math.round((correct / reviewed) * 1000) / 10 : null;

export function tallyReviews(
  rows: { reviewStatus: ReviewStatus | null; sources: unknown }[],
): Tally & { wrong: number; byGrounding: Record<Grounding | "OLD", Tally> } {
  const empty = (): Tally => ({ reviewed: 0, correct: 0, accuracy: null });
  const byGrounding = { FULL: empty(), PARTIAL: empty(), NONE: empty(), OLD: empty() };
  let reviewed = 0;
  let correct = 0;
  for (const row of rows) {
    if (!row.reviewStatus) continue;
    const ok = row.reviewStatus === "CONFIRMED";
    const group = byGrounding[groundingOf(row.sources)];
    group.reviewed++;
    reviewed++;
    if (ok) {
      group.correct++;
      correct++;
    }
  }
  for (const group of Object.values(byGrounding)) group.accuracy = percent(group.correct, group.reviewed);
  return { reviewed, correct, wrong: reviewed - correct, accuracy: percent(correct, reviewed), byGrounding };
}
