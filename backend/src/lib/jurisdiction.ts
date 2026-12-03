import { Prisma, Role } from "@prisma/client";
import { canonicalMunicipality } from "./municipalities";

type ScopedUser = { id: string; role: Role; municipality?: string | null };

/**
 * Scope of a technician with no municipality yet. No farm has this name, so
 * every query that filters by municipality returns nothing.
 */
export const UNASSIGNED_SCOPE = "(walang nakatalagang bayan)";

const sameMunicipality = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The municipality a staff member is limited to; null means all of Cagayan.
 * Officers are always province-wide, even if an old record has a municipality.
 * Technicians cover one municipality, and see nothing until they have one.
 */
export function staffMunicipality(user: ScopedUser): string | null {
  if (user.role !== Role.TECHNICIAN) return null;
  return user.municipality?.trim() || UNASSIGNED_SCOPE;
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
  return !m || sameMunicipality(farm.municipality, m);
}

export type Assignment = { ok: true; municipality: string | null } | { ok: false; reason: string };

/**
 * The municipality to store when an account's role or area changes. A
 * technician must have one of the 29 places; other roles never store one.
 */
export function resolveAssignment(role: Role, municipality: string | null | undefined): Assignment {
  if (role !== Role.TECHNICIAN) return { ok: true, municipality: null };
  if (!municipality?.trim()) {
    return { ok: false, reason: "Pumili ng bayan para sa technician." };
  }
  const official = canonicalMunicipality(municipality);
  return official
    ? { ok: true, municipality: official }
    : { ok: false, reason: `Wala sa listahan ng mga bayan ng Cagayan ang "${municipality}".` };
}

/**
 * Who gets an alert about a farm: the technicians of its municipality, or the
 * officers when that municipality has no technician.
 */
export function alertRecipients(
  staff: { id: string; role: Role; municipality: string | null }[],
  municipality: string,
): string[] {
  const technicians = staff.filter(
    (s) => s.role === Role.TECHNICIAN && !!s.municipality && sameMunicipality(s.municipality, municipality),
  );
  const recipients = technicians.length > 0 ? technicians : staff.filter((s) => s.role === Role.OFFICER);
  return recipients.map((s) => s.id);
}
