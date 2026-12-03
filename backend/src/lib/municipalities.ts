/**
 * The 28 municipalities of Cagayan plus Tuguegarao City. Spelled exactly like
 * the app's location lists (frontend/src/data/cagayanLocations.ts), because a
 * technician's area is matched by name against the farms' municipality.
 */
export const CAGAYAN_MUNICIPALITIES = [
  "Abulug",
  "Alcala",
  "Allacapan",
  "Amulung",
  "Aparri",
  "Baggao",
  "Ballesteros",
  "Buguey",
  "Calayan",
  "Camalaniugan",
  "Claveria",
  "Enrile",
  "Gattaran",
  "Gonzaga",
  "Iguig",
  "Lal-lo",
  "Lasam",
  "Pamplona",
  "Peñablanca",
  "Piat",
  "Rizal",
  "Sanchez-Mira",
  "Santa Ana",
  "Santa Praxedes",
  "Santa Teresita",
  "Santo Niño",
  "Solana",
  "Tuao",
  "Tuguegarao City",
] as const;

const key = (name: string) => name.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase();
const BY_KEY = new Map<string, string>(CAGAYAN_MUNICIPALITIES.map((m) => [key(m), m]));

/** The official spelling, or null when it is not one of the 29 places. */
export const canonicalMunicipality = (name: string): string | null => BY_KEY.get(key(name)) ?? null;
