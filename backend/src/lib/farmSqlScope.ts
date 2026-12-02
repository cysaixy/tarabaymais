/**
 * SQL filter on the farms table (alias f): an optional barangay search plus the
 * staff member's municipality, so each technician only sees their own area.
 * Placeholders start at $1; callers number later parameters from params.length.
 */
export function barangayWhere(
  barangay?: string,
  municipality?: string | null,
): { whereSql: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (barangay) {
    params.push(`%${barangay}%`);
    clauses.push(`f."barangay" ILIKE $${params.length}`);
  }
  const muni = municipality?.trim();
  if (muni) {
    params.push(muni);
    clauses.push(`LOWER(TRIM(f."municipality")) = LOWER($${params.length}::text)`);
  }
  return { whereSql: clauses.length ? clauses.join(" AND ") : "TRUE", params };
}
