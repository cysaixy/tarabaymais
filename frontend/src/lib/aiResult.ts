/**
 * Reads the AI scan result saved with an observation (`aiDiagnosis`).
 *
 * The scanner saves the scan result as it came from the server: the problem's
 * name is in `diseaseNameFil` (the name farmers use) and `diseaseDetected`
 * (English, "None" when the scan found no problem). Screens used to read a
 * `condition` field that nothing sets; it is still read first, in case a
 * record has one.
 */
/** A saved result, or the scanner's own result before it is saved. */
type AiResult = object | null | undefined;

const fields = (ai: AiResult): Record<string, unknown> | null =>
  ai && typeof ai === "object" ? (ai as Record<string, unknown>) : null;
const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const isNone = (name: string): boolean => name.toLowerCase() === "none";

/**
 * The problem the AI named, in Filipino when it gave one. null when the scan
 * found no problem, the photo was not corn, or the record has no AI result.
 */
export function aiProblemName(ai: AiResult): string | null {
  const r = fields(ai);
  if (!r) return null;
  const condition = text(r.condition);
  if (condition) return condition;
  if (r.isCornPlant === false) return null;
  const detected = text(r.diseaseDetected);
  if (!detected || isNone(detected)) return null;
  const filipino = text(r.diseaseNameFil);
  return filipino && !isNone(filipino) ? filipino : detected;
}

/**
 * The AI result as a farmer reads it, in the scanner's own words: the
 * problem's name, "Malusog ang mais" or "Hindi dahon ng mais". null when the
 * record has no AI result. The scanner also titles a saved scan with it.
 */
export function aiResultLabel(ai: AiResult): string | null {
  const problem = aiProblemName(ai);
  if (problem) return problem;
  const r = fields(ai);
  if (!r) return null;
  if (r.isCornPlant === false) return "Hindi dahon ng mais";
  return text(r.diseaseDetected) ? "Malusog ang mais" : null;
}
