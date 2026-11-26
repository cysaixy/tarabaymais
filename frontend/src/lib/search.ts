/** Lowercases and strips accents so "Peñablanca" matches "penablanca". */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Digits only, without the PH prefix, so 0917…, +63917… and 917… compare equal. */
function phoneDigits(value: string): string {
  return value.replace(/\D/g, "").replace(/^(63|0)/, "");
}

/**
 * True when every word of the query appears in at least one text field,
 * or the query's digits appear in one of the phone fields.
 */
export function matchesSearch(
  query: string,
  textFields: Array<string | number | null | undefined>,
  phoneFields: Array<string | null | undefined> = [],
): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;

  const qDigits = phoneDigits(q);
  if (qDigits.length >= 3 && /^[\d\s+()-]+$/.test(q)) {
    if (phoneFields.some((p) => p && phoneDigits(p).includes(qDigits))) return true;
  }

  const haystack = normalizeSearchText(
    textFields.filter((f) => f !== null && f !== undefined).join(" "),
  );
  return q.split(" ").every((word) => haystack.includes(word));
}
