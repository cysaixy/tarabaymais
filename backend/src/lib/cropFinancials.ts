/** Income summary for a cycle: revenue from harvest minus logged activity costs. */
export function computeCycleFinancials(input: {
  yieldKg: number | null;
  pricePerKg: number | null;
  totalCost: number;
  areaHectares: number;
}) {
  const revenue =
    input.yieldKg != null && input.pricePerKg != null
      ? Math.round(input.yieldKg * input.pricePerKg * 100) / 100
      : null;
  return {
    revenue,
    totalCost: Math.round(input.totalCost * 100) / 100,
    netIncome: revenue != null ? Math.round((revenue - input.totalCost) * 100) / 100 : null,
    yieldPerHectare:
      input.yieldKg != null && input.areaHectares > 0
        ? Math.round((input.yieldKg / input.areaHectares) * 100) / 100
        : null,
  };
}
