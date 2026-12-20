export const normalizePhilippinePhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("63")) return `+${digits}`;
  if (digits.startsWith("0")) return `+63${digits.slice(1)}`;
  if (digits.startsWith("9") && digits.length === 10) return `+63${digits}`;
  return phone.trim();
};

/**
 * Firebase test numbers that always sign in as farmers (demo accounts), from
 * DEMO_FARMER_PHONES (comma-separated). Empty by default, so no demo account
 * exists unless a deployment opts in. Read on each call, so the order in
 * which modules load `.env` doesn't matter.
 */
const demoFarmerPhones = (): Set<string> =>
  new Set(
    (process.env.DEMO_FARMER_PHONES ?? "")
      .split(",")
      .map((phone) => phone.trim())
      .filter(Boolean)
      .map(normalizePhilippinePhone),
  );

export const isDesignatedFarmerPhone = (
  phone: string | null | undefined,
): boolean =>
  phone !== null &&
  phone !== undefined &&
  demoFarmerPhones().has(normalizePhilippinePhone(phone));
