/**
 * A number from a database result as a plain number: bigint counts, Prisma
 * Decimal sums and numeric strings. null and undefined (an empty SUM) are 0.
 */
export function toNumber(v: unknown): number {
  if (v === null || v === undefined) return 0;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "number") return v;
  // Prisma Decimal has .toNumber()
  if (
    typeof v === "object" &&
    v !== null &&
    typeof (v as { toNumber?: () => number }).toNumber === "function"
  ) {
    return (v as { toNumber: () => number }).toNumber();
  }
  return Number(v);
}
