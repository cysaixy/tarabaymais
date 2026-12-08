/** Matching the AI's disease names to the labels in an accuracy test. */

/** Names that mean the same problem. Each list's first entry is the name shown in the report. */
const SAME_PROBLEM: string[][] = [
  ["healthy", "none", "no disease", "malusog", "no issue"],
  ["fall armyworm", "armyworm", "faw", "spodoptera frugiperda"],
  ["asian corn borer", "corn borer", "ostrinia furnacalis", "stem borer"],
  ["northern leaf blight", "turcicum leaf blight", "exserohilum turcicum", "northern corn leaf blight"],
  ["southern leaf blight", "maydis leaf blight", "bipolaris maydis", "southern corn leaf blight"],
  ["gray leaf spot", "cercospora leaf spot", "cercospora zeae maydis"],
  ["common rust", "puccinia sorghi"],
  ["southern rust", "puccinia polysora", "polysora rust"],
  ["downy mildew", "philippine downy mildew", "peronosclerospora philippinensis"],
  ["banded leaf and sheath blight", "sheath blight", "rhizoctonia solani"],
  ["maize dwarf mosaic", "mosaic virus", "maize dwarf mosaic virus"],
  ["nitrogen deficiency", "n deficiency"],
  ["phosphorus deficiency", "p deficiency"],
  ["potassium deficiency", "k deficiency"],
];

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/grey/g, "gray")
    .replace(/\b(corn|maize|disease|infestation|damage|of)\b/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonical(name: string): string {
  const n = normalizeName(name);
  const group = SAME_PROBLEM.find((g) => g.some((alias) => normalizeName(alias) === n));
  return group ? normalizeName(group[0]!) : n;
}

/**
 * True when the AI's name is the labelled problem. A general label matches a
 * specific answer ("Rust" matches "Common Rust", "Ear Rot" matches "Fusarium Ear Rot").
 */
export function sameProblem(label: string, answer: string | undefined | null): boolean {
  if (!answer) return false;
  const a = canonical(label);
  const b = canonical(answer);
  if (!a || !b) return false;
  return a === b || b.includes(a) || a.includes(b);
}

export const isHealthyLabel = (label: string) => canonical(label) === "healthy";
export const isNotCornLabel = (label: string) => /^not ?corn$|^hindi mais$/i.test(label.trim());
