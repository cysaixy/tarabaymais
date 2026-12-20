/**
 * Reads the AI scan result saved with an observation (`aiDiagnosis`).
 *
 * The scanner saves the scan result as it came from the server: the problem's
 * name is in `diseaseNameFil` (the name farmers use) and `diseaseDetected`
 * (English, "None" when the scan found no problem). Screens used to read a
 * `condition` field that nothing sets; it is still read first, in case a
 * record has one.
 */
type SavedAiResult = Record<string, unknown> | null | undefined;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const isNone = (name: string): boolean => name.toLowerCase() === "none";

/**
 * The problem the AI named, in Filipino when it gave one. null when the scan
 * found no problem, the photo was not corn, or the record has no AI result.
 */
export function aiProblemName(ai: SavedAiResult): string | null {
  if (!ai || typeof ai !== "object") return null;
  const condition = text(ai.condition);
  if (condition) return condition;
  if (ai.isCornPlant === false) return null;
  const detected = text(ai.diseaseDetected);
  if (!detected || isNone(detected)) return null;
  const filipino = text(ai.diseaseNameFil);
  return filipino && !isNone(filipino) ? filipino : detected;
}

/**
 * The AI result as a farmer reads it, in the scanner's own words: the
 * problem's name, "Malusog ang mais" or "Hindi dahon ng mais". null when the
 * record has no AI result.
 */
export function aiResultLabel(ai: SavedAiResult): string | null {
  const problem = aiProblemName(ai);
  if (problem) return problem;
  if (!ai || typeof ai !== "object") return null;
  if (ai.isCornPlant === false) return "Hindi dahon ng mais";
  return text(ai.diseaseDetected) ? "Malusog ang mais" : null;
}
