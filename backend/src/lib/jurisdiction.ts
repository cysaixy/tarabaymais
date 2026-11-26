import { Prisma, Role } from "@prisma/client";

type ScopedUser = { id: string; role: Role; municipality?: string | null };

/**
 * Staff with a municipality only see farms in that municipality.
 * Staff with no municipality are province-wide. Farmers are scoped by ownership.
 */
export function staffMunicipality(user: ScopedUser): string | null {
  if (user.role === Role.FARMER) return null;
  const m = user.municipality?.trim();
  return m ? m : null;
}

/** Prisma filter for farms the caller may see. */
export function farmScope(user: ScopedUser): Prisma.FarmWhereInput {
  if (user.role === Role.FARMER) return { farmerId: user.id };
  const m = staffMunicipality(user);
  return m ? { municipality: { equals: m, mode: "insensitive" } } : {};
}

/** True when the caller may act on a case belonging to this farm. */
export function canAccessFarm(
  user: ScopedUser,
  farm: { farmerId: string; municipality: string },
): boolean {
  if (user.role === Role.FARMER) return farm.farmerId === user.id;
  const m = staffMunicipality(user);
  return !m || farm.municipality.trim().toLowerCase() === m.toLowerCase();
}
