/**
 * Fictional demo data for the local Docker demo (and for testing on a local
 * database): three demo logins (farmer, technician, officer), more farmers,
 * farms, crop cycles, activities, plant scans, observations, expert cases,
 * damage reports, case threads, chat history, notifications and announcements,
 * so every screen has something to show. Names, numbers and records are made up.
 *
 * Safe to run more than once: every row has a fixed id and existing rows are
 * left alone, so a second run adds nothing.
 *
 * Refuses to run unless NODE_ENV is development or test, and unless
 * DATABASE_URL is this machine or a Docker Compose service (such as "db").
 * ALLOW_REMOTE_DB does not apply: demo accounts never go to a shared or
 * hosted database.
 *
 * When FIREBASE_AUTH_EMULATOR_HOST is set, the three demo logins are also
 * created in the Firebase Auth emulator with the same ids, so signing in with
 * their phone numbers opens these accounts. There is no password: the emulator
 * shows the one-time code in its log (see README.md).
 *
 * Usage (from backend/): npm run demo:seed
 * In Docker it runs on startup when DEMO_SEED=true (scripts/docker-start.cjs).
 */
import type { Prisma } from "@prisma/client";
import { databaseHost, isLocalDatabaseUrl } from "../lib/localDatabase";

function refuse(reason: string): never {
  console.error(`[Demo seed] Refusing to load the demo data: ${reason}`);
  process.exit(1);
}

const nodeEnv = process.env.NODE_ENV;
if (nodeEnv !== "development" && nodeEnv !== "test") {
  refuse(`NODE_ENV is "${nodeEnv ?? "(not set)"}". The demo data is only for NODE_ENV=development.`);
}
if (!isLocalDatabaseUrl(process.env.DATABASE_URL)) {
  refuse(
    `DATABASE_URL points at "${databaseHost(process.env.DATABASE_URL) ?? "(not set or unreadable)"}", ` +
      "not this machine or a Docker service. Demo accounts never go to a shared or hosted database.",
  );
}

// ── Time ─────────────────────────────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
/** A moment `days` days ago, at `hour` o'clock UTC (Manila is UTC+8). */
const daysAgo = (days: number, hour = 1) => {
  const d = new Date(now - days * DAY);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
};
/** A calendar date (for @db.Date columns). */
const dateDaysAgo = (days: number) => {
  const d = new Date(now - days * DAY);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

// ── People ───────────────────────────────────────────────────────────────────

/** The three accounts that can sign in (fake numbers: no real phone has them). */
export const DEMO_LOGINS = [
  { id: "demo-farmer", role: "FARMER", phone: "+639000000101", firstName: "Pedro", lastName: "Bautista", municipality: "Baggao" },
  { id: "demo-technician", role: "TECHNICIAN", phone: "+639000000201", firstName: "Ramon", lastName: "Villanueva", municipality: "Baggao" },
  { id: "demo-officer", role: "OFFICER", phone: "+639000000301", firstName: "Luz", lastName: "Cabrera", municipality: null },
] as const;

const OTHER_STAFF = [
  { id: "demo-technician-alcala", role: "TECHNICIAN", phone: "+639000000202", firstName: "Elena", lastName: "Ramos", municipality: "Alcala" },
] as const;

/** Farmers with records only (no demo login). [id suffix, first, last, phone suffix] */
const OTHER_FARMERS = [
  ["josefina", "Josefina", "Reyes", "102"],
  ["carlos", "Carlos", "Mendoza", "103"],
  ["ana", "Ana", "Santiago", "104"],
  ["roberto", "Roberto", "Garcia", "105"],
  ["lorna", "Lorna", "Pascual", "106"],
  ["danilo", "Danilo", "Ramos", "107"],
  ["marites", "Marites", "Domingo", "108"],
  ["ernesto", "Ernesto", "Castillo", "109"],
  ["gloria", "Gloria", "Tomas", "110"],
] as const;

// ── Farms (barangay coordinates from frontend/src/data/cagayanBarangays.ts) ──

type FarmSpec = {
  id: string; farmer: string; name: string; municipality: "Baggao" | "Alcala"; barangay: string;
  lat: number; lng: number; hectares: number;
  /** Days since the current crop was planted. */
  plantedDaysAgo: number; variety: string;
};

const FARMS: FarmSpec[] = [
  { id: "demo-farm-pedro-1", farmer: "demo-farmer", name: "Sakahan sa Agaman Norte", municipality: "Baggao", barangay: "Agaman Norte", lat: 17.7335, lng: 121.8172, hectares: 1.5, plantedDaysAgo: 48, variety: "IPB Var 6" },
  { id: "demo-farm-pedro-2", farmer: "demo-farmer", name: "Bukid sa Annayatan", municipality: "Baggao", barangay: "Annayatan", lat: 17.7128, lng: 121.8195, hectares: 0.75, plantedDaysAgo: 20, variety: "Puting mais (katutubo)" },
  { id: "demo-farm-josefina", farmer: "demo-farmer-josefina", name: "Sakahan ni Josefina", municipality: "Baggao", barangay: "Awallan", lat: 17.7491, lng: 121.8049, hectares: 2.0, plantedDaysAgo: 75, variety: "IPB Var 6" },
  { id: "demo-farm-carlos", farmer: "demo-farmer-carlos", name: "Maisan sa Barsat", municipality: "Baggao", barangay: "Barsat East", lat: 17.7089, lng: 121.8291, hectares: 1.25, plantedDaysAgo: 95, variety: "Dilaw na hybrid" },
  { id: "demo-farm-ana", farmer: "demo-farmer-ana", name: "Bukid sa Canagatan", municipality: "Baggao", barangay: "Canagatan", lat: 17.6993, lng: 121.8328, hectares: 1.0, plantedDaysAgo: 35, variety: "Dilaw na hybrid" },
  { id: "demo-farm-roberto", farmer: "demo-farmer-roberto", name: "Sakahan sa Dabbac", municipality: "Baggao", barangay: "Dabbac Grande", lat: 17.6952, lng: 121.8371, hectares: 3.0, plantedDaysAgo: 110, variety: "IPB Var 6" },
  { id: "demo-farm-lorna", farmer: "demo-farmer-lorna", name: "Bukid ni Lorna", municipality: "Baggao", barangay: "Bitag Pequeño", lat: 17.7518, lng: 121.7993, hectares: 0.8, plantedDaysAgo: 8, variety: "Puting mais (katutubo)" },
  { id: "demo-farm-danilo", farmer: "demo-farmer-danilo", name: "Maisan sa Abbeg", municipality: "Alcala", barangay: "Abbeg", lat: 17.9092, lng: 121.6671, hectares: 2.5, plantedDaysAgo: 60, variety: "Dilaw na hybrid" },
  { id: "demo-farm-marites", farmer: "demo-farmer-marites", name: "Bukid sa Agani", municipality: "Alcala", barangay: "Agani", lat: 17.8951, lng: 121.6633, hectares: 1.2, plantedDaysAgo: 88, variety: "IPB Var 6" },
  { id: "demo-farm-ernesto", farmer: "demo-farmer-ernesto", name: "Sakahan sa Cabuluan", municipality: "Alcala", barangay: "Cabuluan", lat: 17.9188, lng: 121.6562, hectares: 1.8, plantedDaysAgo: 52, variety: "Dilaw na hybrid" },
  { id: "demo-farm-gloria", farmer: "demo-farmer-gloria", name: "Bukid ni Gloria", municipality: "Alcala", barangay: "Damurog", lat: 17.9131, lng: 121.6449, hectares: 0.9, plantedDaysAgo: 18, variety: "Puting mais (katutubo)" },
];

const cycleId = (farmId: string) => farmId.replace("demo-farm-", "demo-cycle-");

// ── Scan results (the shape POST /ai/scan saves) ─────────────────────────────

type Problem = {
  diseaseDetected: string; diseaseNameFil: string; severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  confidence: number; description: string; recommendedAction: string;
};

const HEALTHY: Problem = {
  diseaseDetected: "None", diseaseNameFil: "None", severity: "LOW", confidence: 0.91,
  description: "Malusog ang dahon. Walang nakitang peste o sakit sa litrato.",
  recommendedAction: "Ituloy ang regular na pagbabantay sa bukid.",
};
const PROBLEMS: Record<string, Problem> = {
  armyworm: {
    diseaseDetected: "Fall Armyworm", diseaseNameFil: "Harabas", severity: "HIGH", confidence: 0.87,
    description: "May mga butas at dumi ng uod sa gitna ng dahon.",
    recommendedAction: "Suriin ang ibang halaman sa bukid at kumonsulta sa technician bago gumamit ng anumang gamot.",
  },
  rust: {
    diseaseDetected: "Common Rust", diseaseNameFil: "Kalawang", severity: "MEDIUM", confidence: 0.82,
    description: "May maliliit na kulay-kalawang na batik sa magkabilang panig ng dahon.",
    recommendedAction: "Bantayan kung kumakalat sa ibang halaman at itala ang mga apektadong bahagi.",
  },
  blight: {
    diseaseDetected: "Northern Corn Leaf Blight", diseaseNameFil: "Pagkatuyo ng dahon (leaf blight)", severity: "HIGH", confidence: 0.79,
    description: "May mahahabang kulay-abong batik sa mga dahon sa ibaba.",
    recommendedAction: "Ipasuri sa technician, lalo na kung umaabot na sa mga dahon sa itaas.",
  },
  nitrogen: {
    diseaseDetected: "Nitrogen Deficiency", diseaseNameFil: "Kakulangan sa nitrogen", severity: "MEDIUM", confidence: 0.74,
    description: "Naninilaw ang dahon mula sa dulo papunta sa gitna, sa mga dahon sa ibaba.",
    recommendedAction: "Itanong sa technician ang tamang abono at oras ng paglalagay para sa inyong bukid.",
  },
  stalkRot: {
    diseaseDetected: "Stalk Rot", diseaseNameFil: "Pagkabulok ng tangkay", severity: "CRITICAL", confidence: 0.84,
    description: "Malambot at kulay-kape ang tangkay malapit sa lupa; may mga halamang natutumba.",
    recommendedAction: "Ipasuri agad sa technician.",
  },
};

const confidenceLevel = (c: number) => (c >= 0.85 ? "HIGH" : c >= 0.6 ? "MEDIUM" : "LOW");
const rawResult = (p: Problem) => ({
  isCornPlant: true,
  ...p,
  aiRecommendedAction: p.recommendedAction,
  grounded: false,
  sources: [],
  confidenceLevel: confidenceLevel(p.confidence),
  possibleLookalikes: [],
});

type ScanSpec = { id: string; farm: string; daysAgo: number; problem: Problem; review?: { status: "CONFIRMED" | "CORRECTED"; by: string; daysAgo: number; corrected?: string; note?: string } };

const SCANS: ScanSpec[] = [
  { id: "demo-scan-pedro-1", farm: "demo-farm-pedro-1", daysAgo: 30, problem: HEALTHY },
  { id: "demo-scan-pedro-2", farm: "demo-farm-pedro-1", daysAgo: 12, problem: PROBLEMS.rust!, review: { status: "CONFIRMED", by: "demo-technician", daysAgo: 11 } },
  { id: "demo-scan-pedro-3", farm: "demo-farm-pedro-1", daysAgo: 4, problem: PROBLEMS.armyworm! },
  { id: "demo-scan-pedro-4", farm: "demo-farm-pedro-2", daysAgo: 6, problem: HEALTHY },
  { id: "demo-scan-josefina-1", farm: "demo-farm-josefina", daysAgo: 40, problem: HEALTHY },
  { id: "demo-scan-josefina-2", farm: "demo-farm-josefina", daysAgo: 9, problem: PROBLEMS.nitrogen!, review: { status: "CORRECTED", by: "demo-technician", daysAgo: 8, corrected: "Kakulangan sa potassium", note: "Ang paninilaw ay nasa gilid ng dahon, hindi sa gitna." } },
  { id: "demo-scan-carlos-1", farm: "demo-farm-carlos", daysAgo: 50, problem: HEALTHY },
  { id: "demo-scan-carlos-2", farm: "demo-farm-carlos", daysAgo: 3, problem: PROBLEMS.stalkRot! },
  { id: "demo-scan-ana-1", farm: "demo-farm-ana", daysAgo: 20, problem: HEALTHY },
  { id: "demo-scan-ana-2", farm: "demo-farm-ana", daysAgo: 2, problem: PROBLEMS.armyworm! },
  { id: "demo-scan-roberto-1", farm: "demo-farm-roberto", daysAgo: 45, problem: PROBLEMS.rust! },
  { id: "demo-scan-roberto-2", farm: "demo-farm-roberto", daysAgo: 15, problem: PROBLEMS.blight!, review: { status: "CONFIRMED", by: "demo-technician", daysAgo: 14 } },
  { id: "demo-scan-lorna-1", farm: "demo-farm-lorna", daysAgo: 1, problem: HEALTHY },
  { id: "demo-scan-danilo-1", farm: "demo-farm-danilo", daysAgo: 35, problem: HEALTHY },
  { id: "demo-scan-danilo-2", farm: "demo-farm-danilo", daysAgo: 10, problem: PROBLEMS.armyworm! },
  { id: "demo-scan-marites-1", farm: "demo-farm-marites", daysAgo: 25, problem: PROBLEMS.rust! },
  { id: "demo-scan-ernesto-1", farm: "demo-farm-ernesto", daysAgo: 52, problem: HEALTHY },
  { id: "demo-scan-ernesto-2", farm: "demo-farm-ernesto", daysAgo: 5, problem: PROBLEMS.blight! },
  { id: "demo-scan-gloria-1", farm: "demo-farm-gloria", daysAgo: 7, problem: HEALTHY },
];

// ── Observations and expert cases ────────────────────────────────────────────

type CaseSpec = {
  status: "SUBMITTED" | "UNDER_REVIEW" | "INSPECTED" | "ACTION" | "RESOLVED" | "REJECTED";
  technician?: string; respondedDaysAgo?: number; resolvedDaysAgo?: number;
  recommendation?: string; rejectionReason?: string;
};
type ObservationSpec = {
  id: string; farm: string; daysAgo: number; title: string; description: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"; scan?: string; expertCase?: CaseSpec;
};

const ASKED = "[Hinihinging Tulong sa LGU Technician] ";

const OBSERVATIONS: ObservationSpec[] = [
  {
    id: "demo-obs-pedro-1", farm: "demo-farm-pedro-1", daysAgo: 4, scan: "demo-scan-pedro-3", severity: "HIGH",
    title: `${ASKED}Harabas`,
    description: `${PROBLEMS.armyworm!.description}\n\nInirerekomendang aksyon: ${PROBLEMS.armyworm!.recommendedAction}`,
    expertCase: { status: "UNDER_REVIEW", technician: "demo-technician", respondedDaysAgo: 3 },
  },
  {
    id: "demo-obs-pedro-2", farm: "demo-farm-pedro-1", daysAgo: 12, scan: "demo-scan-pedro-2", severity: "MEDIUM",
    title: "Kalawang",
    description: `${PROBLEMS.rust!.description}\n\nInirerekomendang aksyon: ${PROBLEMS.rust!.recommendedAction}`,
  },
  {
    id: "demo-obs-pedro-3", farm: "demo-farm-pedro-2", daysAgo: 9, severity: "LOW",
    title: "Naninilaw na dulo ng ilang dahon",
    description: "Napansin ko sa tatlong hanay malapit sa kanal. Binabantayan ko pa.",
  },
  {
    id: "demo-obs-carlos-1", farm: "demo-farm-carlos", daysAgo: 3, scan: "demo-scan-carlos-2", severity: "CRITICAL",
    title: "Pagkabulok ng tangkay",
    description: `${PROBLEMS.stalkRot!.description}\n\nInirerekomendang aksyon: ${PROBLEMS.stalkRot!.recommendedAction}`,
    expertCase: { status: "SUBMITTED" },
  },
  {
    id: "demo-obs-ana-1", farm: "demo-farm-ana", daysAgo: 2, scan: "demo-scan-ana-2", severity: "HIGH",
    title: `${ASKED}Harabas`,
    description: `${PROBLEMS.armyworm!.description}\n\nInirerekomendang aksyon: ${PROBLEMS.armyworm!.recommendedAction}`,
    expertCase: { status: "SUBMITTED" },
  },
  {
    id: "demo-obs-roberto-1", farm: "demo-farm-roberto", daysAgo: 15, scan: "demo-scan-roberto-2", severity: "HIGH",
    title: "Pagkatuyo ng dahon (leaf blight)",
    description: `${PROBLEMS.blight!.description}\n\nInirerekomendang aksyon: ${PROBLEMS.blight!.recommendedAction}`,
    expertCase: {
      status: "RESOLVED", technician: "demo-technician", respondedDaysAgo: 14, resolvedDaysAgo: 12,
      recommendation: "Nabisita ang bukid. Alisin at ilayo ang mga tuyong dahon sa ibaba, at iwasang magbasa ng dahon kapag nagdidilig. Babalikan sa susunod na linggo.",
    },
  },
  {
    id: "demo-obs-josefina-1", farm: "demo-farm-josefina", daysAgo: 9, scan: "demo-scan-josefina-2", severity: "HIGH",
    title: `${ASKED}Kakulangan sa nitrogen`,
    description: `${PROBLEMS.nitrogen!.description}\n\nInirerekomendang aksyon: ${PROBLEMS.nitrogen!.recommendedAction}`,
    expertCase: { status: "INSPECTED", technician: "demo-technician", respondedDaysAgo: 8 },
  },
  {
    id: "demo-obs-danilo-1", farm: "demo-farm-danilo", daysAgo: 10, scan: "demo-scan-danilo-2", severity: "HIGH",
    title: "Harabas",
    description: `${PROBLEMS.armyworm!.description}\n\nInirerekomendang aksyon: ${PROBLEMS.armyworm!.recommendedAction}`,
    expertCase: {
      status: "ACTION", technician: "demo-technician-alcala", respondedDaysAgo: 9,
      recommendation: "Isasama ang bukid sa pagbisita ng MAO sa Abbeg ngayong linggo.",
    },
  },
  {
    id: "demo-obs-marites-1", farm: "demo-farm-marites", daysAgo: 25, scan: "demo-scan-marites-1", severity: "HIGH",
    title: `${ASKED}Kalawang`,
    description: `${PROBLEMS.rust!.description}\n\nInirerekomendang aksyon: ${PROBLEMS.rust!.recommendedAction}`,
    expertCase: {
      status: "REJECTED", technician: "demo-technician-alcala", respondedDaysAgo: 24,
      rejectionReason: "Malabo ang litrato. Pakikuhanan muli nang malapitan, sa liwanag ng araw.",
    },
  },
  {
    id: "demo-obs-ernesto-1", farm: "demo-farm-ernesto", daysAgo: 5, scan: "demo-scan-ernesto-2", severity: "HIGH",
    title: "Pagkatuyo ng dahon (leaf blight)",
    description: `${PROBLEMS.blight!.description}\n\nInirerekomendang aksyon: ${PROBLEMS.blight!.recommendedAction}`,
    expertCase: { status: "SUBMITTED" },
  },
  {
    id: "demo-obs-gloria-1", farm: "demo-farm-gloria", daysAgo: 7, severity: "LOW",
    title: "Maraming damo sa pagitan ng hanay",
    description: "Nagbunot na kami ng damo kahapon.",
  },
];

// ── Damage reports ───────────────────────────────────────────────────────────

type DisasterSpec = {
  id: string; farm: string; daysAgo: number; type: "TYPHOON" | "FLOOD" | "DROUGHT" | "PEST_OUTBREAK";
  damage: number; loss: number | null; notes: string; status: CaseSpec["status"];
  verifiedBy?: string; rejectionReason?: string;
};

const DISASTERS: DisasterSpec[] = [
  { id: "demo-report-pedro-1", farm: "demo-farm-pedro-1", daysAgo: 6, type: "TYPHOON", damage: 30, loss: 18000, notes: "Natumba ang mga halaman sa silangang bahagi pagkatapos ng malakas na hangin.", status: "UNDER_REVIEW", verifiedBy: "demo-technician" },
  { id: "demo-report-roberto-1", farm: "demo-farm-roberto", daysAgo: 28, type: "FLOOD", damage: 45, loss: 52000, notes: "Lumubog ang mababang bahagi ng bukid nang dalawang araw.", status: "RESOLVED", verifiedBy: "demo-technician" },
  { id: "demo-report-marites-1", farm: "demo-farm-marites", daysAgo: 4, type: "DROUGHT", damage: 20, loss: 9000, notes: "Tatlong linggong walang ulan; natutuyo ang mga dahon.", status: "SUBMITTED" },
  { id: "demo-report-ernesto-1", farm: "demo-farm-ernesto", daysAgo: 13, type: "PEST_OUTBREAK", damage: 15, loss: 7500, notes: "Maraming uod sa halos lahat ng hanay.", status: "INSPECTED", verifiedBy: "demo-technician-alcala" },
];

// ── Activities for each crop (days after planting) ───────────────────────────

const ACTIVITY_PLAN = [
  { after: -7, type: "PREPARATION", description: "Pag-aararo at pagsusuyod ng bukid", cost: 3500 },
  { after: 0, type: "PLANTING", description: "Pagtatanim ng binhi", cost: 4800 },
  { after: 14, type: "FERTILIZER", description: "Unang paglalagay ng abono", cost: 2600 },
  { after: 21, type: "OTHER", description: "Pagbubunot ng damo", cost: 800 },
  { after: 28, type: "IRRIGATION", description: "Pagpapatubig", cost: 1200 },
  { after: 35, type: "FERTILIZER", description: "Ikalawang paglalagay ng abono", cost: 2600 },
  { after: 45, type: "PEST_CONTROL", description: "Pagsugpo sa peste ayon sa payo ng technician", cost: 1500 },
  { after: 70, type: "IRRIGATION", description: "Pagpapatubig bago mamulaklak", cost: 1200 },
] as const;

// ── Writing ──────────────────────────────────────────────────────────────────

async function createEmulatorLogins(): Promise<void> {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST?.trim();
  if (!host) {
    console.log("[Demo seed] FIREBASE_AUTH_EMULATOR_HOST is not set: no emulator logins created.");
    return;
  }
  const { auth } = await import("../config/firebase");
  for (const login of DEMO_LOGINS) {
    const exists = await auth.getUser(login.id).then(
      () => true,
      (error: { code?: string }) => {
        if (error.code === "auth/user-not-found") return false;
        throw error;
      },
    );
    if (!exists) {
      await auth.createUser({
        uid: login.id,
        phoneNumber: login.phone,
        displayName: `${login.firstName} ${login.lastName}`,
      });
    }
    // The same claim provisionAdminUser sets; the app itself reads the role from the database.
    await auth.setCustomUserClaims(login.id, { role: login.role.toLowerCase() });
  }
  console.log(`[Demo seed] Emulator logins ready at ${host}: ${DEMO_LOGINS.map((l) => l.id).join(", ")}.`);
}

async function main(): Promise<void> {
  const { default: prisma } = await import("../config/prisma");
  const counts: Record<string, number> = {};
  const add = (table: string, result: { count: number }) => {
    counts[table] = (counts[table] ?? 0) + result.count;
  };

  const officer = "demo-officer";

  // Users and farmer profiles
  add("users", await prisma.user.createMany({
    skipDuplicates: true,
    data: [
      ...[...DEMO_LOGINS, ...OTHER_STAFF].map((u) => ({
        id: u.id, role: u.role, phone: u.phone, firstName: u.firstName, lastName: u.lastName,
        municipality: u.municipality, lastActiveAt: daysAgo(1, 2),
      })),
      ...OTHER_FARMERS.map(([key, firstName, lastName, phone], i) => ({
        id: `demo-farmer-${key}`, role: "FARMER" as const, phone: `+639000000${phone}`, firstName, lastName,
        municipality: FARMS.find((f) => f.farmer === `demo-farmer-${key}`)!.municipality,
        lastActiveAt: daysAgo(i % 5, 3),
      })),
    ],
  }));
  const farmerIds = ["demo-farmer", ...OTHER_FARMERS.map(([key]) => `demo-farmer-${key}`)];
  add("farmer_profiles", await prisma.farmerProfile.createMany({
    skipDuplicates: true,
    data: farmerIds.map((userId, i) => {
      // Every third farmer waits for the officer to check their RSBSA number.
      const verified = i % 3 !== 2;
      return {
        id: `${userId}-profile`, userId, rsbsaNumber: `DEMO-RSBSA-${String(i + 1).padStart(4, "0")}`,
        preferredLanguage: "filipino", rsbsaVerified: verified,
        rsbsaVerifiedAt: verified ? daysAgo(60 - i) : null, rsbsaVerifiedById: verified ? officer : null,
      };
    }),
  }));

  // Farms, crop cycles (one growing crop each, plus last season's harvest on Pedro's first farm)
  add("farms", await prisma.farm.createMany({
    skipDuplicates: true,
    data: FARMS.map((f) => ({
      id: f.id, farmerId: f.farmer, name: f.name, municipality: f.municipality, barangay: f.barangay,
      areaHectares: f.hectares, latitude: f.lat, longitude: f.lng, createdAt: daysAgo(f.plantedDaysAgo + 30),
    })),
  }));
  add("crop_cycles", await prisma.cropCycle.createMany({
    skipDuplicates: true,
    data: [
      ...FARMS.map((f) => ({
        id: cycleId(f.id), farmId: f.id, cropType: "corn", variety: f.variety,
        plantingDate: dateDaysAgo(f.plantedDaysAgo), expectedHarvestDate: dateDaysAgo(f.plantedDaysAgo - 110),
        areaHectares: f.hectares, status: "ACTIVE" as const, createdAt: daysAgo(f.plantedDaysAgo + 1),
      })),
      {
        id: "demo-cycle-pedro-1-last-season", farmId: "demo-farm-pedro-1", cropType: "corn", variety: "IPB Var 6",
        plantingDate: dateDaysAgo(240), expectedHarvestDate: dateDaysAgo(130), areaHectares: 1.5,
        status: "HARVESTED" as const, harvestedAt: dateDaysAgo(128), yieldKg: 4200, pricePerKg: 14.5,
        createdAt: daysAgo(241),
      },
    ],
  }));

  // Activities that have already happened
  const activities: Prisma.CropActivityCreateManyInput[] = FARMS.flatMap((f) =>
    ACTIVITY_PLAN.filter((a) => a.after <= f.plantedDaysAgo).map((a, i) => ({
      id: `${cycleId(f.id)}-activity-${i + 1}`, cropCycleId: cycleId(f.id), activityType: a.type,
      description: a.type === "PLANTING" ? `${a.description} (${f.variety})` : a.description,
      costAmount: Math.round(a.cost * f.hectares), performedAt: dateDaysAgo(f.plantedDaysAgo - a.after),
      createdAt: daysAgo(f.plantedDaysAgo - a.after, 9),
    })),
  );
  const lastSeason = [...ACTIVITY_PLAN, { after: 112, type: "HARVEST", description: "Pag-aani", cost: 6000 } as const];
  activities.push(...lastSeason.map((a, i) => ({
    id: `demo-cycle-pedro-1-last-season-activity-${i + 1}`, cropCycleId: "demo-cycle-pedro-1-last-season",
    activityType: a.type, description: a.description, costAmount: Math.round(a.cost * 1.5),
    performedAt: dateDaysAgo(240 - a.after), createdAt: daysAgo(240 - a.after, 9),
  })));
  add("crop_activities", await prisma.cropActivity.createMany({ skipDuplicates: true, data: activities }));

  // Plant scans (as POST /ai/scan saves them) and their technician reviews
  const farmOf = (id: string) => FARMS.find((f) => f.id === id)!;
  add("plant_scans", await prisma.plantScan.createMany({
    skipDuplicates: true,
    data: SCANS.map((s) => {
      const flagged = s.problem.diseaseDetected !== "None";
      return {
        id: s.id, farmerId: farmOf(s.farm).farmer, cropCycleId: cycleId(s.farm),
        rawResult: rawResult(s.problem), diagnosis: s.problem.diseaseDetected, confidence: s.problem.confidence,
        severity: flagged ? s.problem.severity : ("LOW" as const), verdict: flagged ? ("FLAGGED" as const) : ("HEALTHY" as const),
        reviewStatus: s.review?.status ?? null, correctedDiagnosis: s.review?.corrected ?? null,
        reviewNote: s.review?.note ?? null, reviewedById: s.review?.by ?? null,
        reviewedAt: s.review ? daysAgo(s.review.daysAgo, 6) : null, createdAt: daysAgo(s.daysAgo, 2),
      };
    }),
  }));

  // Observations (scan results keep the scan's aiDiagnosis, as the scanner page saves them)
  add("observations", await prisma.observation.createMany({
    skipDuplicates: true,
    data: OBSERVATIONS.map((o) => {
      const scan = o.scan ? SCANS.find((s) => s.id === o.scan)! : undefined;
      return {
        id: o.id, cropCycleId: cycleId(o.farm), farmerId: farmOf(o.farm).farmer, title: o.title,
        description: o.description, severity: o.severity, scanId: o.scan ?? null,
        ...(scan ? { aiDiagnosis: { ...rawResult(scan.problem), scanId: scan.id } } : {}),
        createdAt: daysAgo(o.daysAgo, 3),
      };
    }),
  }));

  const withCases = OBSERVATIONS.filter((o) => o.expertCase);
  add("expert_requests", await prisma.expertRequest.createMany({
    skipDuplicates: true,
    data: withCases.map((o) => {
      const c = o.expertCase!;
      return {
        id: o.id.replace("demo-obs-", "demo-case-"), observationId: o.id, status: c.status,
        assignedTechnicianId: c.technician ?? null,
        firstResponseAt: c.respondedDaysAgo !== undefined ? daysAgo(c.respondedDaysAgo, 5) : null,
        resolvedAt: c.resolvedDaysAgo !== undefined ? daysAgo(c.resolvedDaysAgo, 7) : null,
        recommendation: c.recommendation ?? null, rejectionReason: c.rejectionReason ?? null,
        createdAt: daysAgo(o.daysAgo, 3), updatedAt: daysAgo(c.resolvedDaysAgo ?? c.respondedDaysAgo ?? o.daysAgo, 7),
      };
    }),
  }));

  add("disaster_reports", await prisma.disasterReport.createMany({
    skipDuplicates: true,
    data: DISASTERS.map((d) => ({
      id: d.id, farmId: d.farm, disasterType: d.type, damagePercentage: d.damage, estimatedLoss: d.loss,
      status: d.status, verifiedById: d.verifiedBy ?? null, notes: d.notes,
      rejectionReason: d.rejectionReason ?? null, photoUrls: [],
      createdAt: daysAgo(d.daysAgo, 4), updatedAt: daysAgo(Math.max(d.daysAgo - 1, 0), 6),
    })),
  }));

  // Case history and conversations (what each case's thread shows)
  type Event = { caseType: "EXPERT_REQUEST" | "DISASTER_REPORT"; caseId: string; actorId: string; action: string; fromStatus?: CaseSpec["status"]; toStatus?: CaseSpec["status"]; note?: string; at: Date };
  const events: Event[] = [];
  for (const o of withCases) {
    const c = o.expertCase!;
    const caseId = o.id.replace("demo-obs-", "demo-case-");
    const farmer = farmOf(o.farm).farmer;
    events.push({ caseType: "EXPERT_REQUEST", caseId, actorId: farmer, action: "CREATED", toStatus: "SUBMITTED", at: daysAgo(o.daysAgo, 3) });
    if (c.status === "SUBMITTED" || !c.technician) continue;
    const responded = daysAgo(c.respondedDaysAgo!, 5);
    events.push({ caseType: "EXPERT_REQUEST", caseId, actorId: c.technician, action: "ASSIGNED", at: responded });
    if (c.status === "REJECTED") {
      events.push({ caseType: "EXPERT_REQUEST", caseId, actorId: c.technician, action: "REJECTED", fromStatus: "SUBMITTED", toStatus: "REJECTED", note: c.rejectionReason!, at: responded });
      continue;
    }
    events.push({ caseType: "EXPERT_REQUEST", caseId, actorId: c.technician, action: "STATUS_CHANGED", fromStatus: "SUBMITTED", toStatus: "UNDER_REVIEW", at: responded });
    if (c.status !== "UNDER_REVIEW") {
      events.push({ caseType: "EXPERT_REQUEST", caseId, actorId: c.technician, action: "STATUS_CHANGED", fromStatus: "UNDER_REVIEW", toStatus: c.status, at: daysAgo(c.resolvedDaysAgo ?? c.respondedDaysAgo! - 1, 7) });
    }
    if (c.recommendation) {
      events.push({ caseType: "EXPERT_REQUEST", caseId, actorId: c.technician, action: "RECOMMENDATION", note: c.recommendation, at: daysAgo(c.resolvedDaysAgo ?? c.respondedDaysAgo! - 1, 8) });
    }
  }
  for (const d of DISASTERS) {
    const farmer = farmOf(d.farm).farmer;
    events.push({ caseType: "DISASTER_REPORT", caseId: d.id, actorId: farmer, action: "CREATED", toStatus: "SUBMITTED", at: daysAgo(d.daysAgo, 4) });
    if (d.status === "SUBMITTED" || !d.verifiedBy) continue;
    // Allowed steps only (lib/caseWorkflow.ts): a report is reviewed before it is resolved.
    const steps: CaseSpec["status"][] = d.status === "RESOLVED" ? ["UNDER_REVIEW", "RESOLVED"] : [d.status];
    let from: CaseSpec["status"] = "SUBMITTED";
    for (const [i, to] of steps.entries()) {
      events.push({ caseType: "DISASTER_REPORT", caseId: d.id, actorId: d.verifiedBy, action: "STATUS_CHANGED", fromStatus: from, toStatus: to, at: daysAgo(Math.max(d.daysAgo - 1 - i * 3, 0), 6) });
      from = to;
    }
  }
  add("case_events", await prisma.caseEvent.createMany({
    skipDuplicates: true,
    data: events.map((e, i) => ({
      id: `demo-event-${String(i + 1).padStart(3, "0")}`, caseType: e.caseType, caseId: e.caseId, actorId: e.actorId,
      action: e.action, fromStatus: e.fromStatus ?? null, toStatus: e.toStatus ?? null, note: e.note ?? null, createdAt: e.at,
    })),
  }));

  add("case_messages", await prisma.caseMessage.createMany({
    skipDuplicates: true,
    data: [
      { id: "demo-message-1", caseType: "EXPERT_REQUEST" as const, caseId: "demo-case-pedro-1", senderId: "demo-technician", body: "Magandang araw po, Mang Pedro. Nakita ko ang litrato. Ilang hanay po ang may ganitong butas?", createdAt: daysAgo(3, 5) },
      { id: "demo-message-2", caseType: "EXPERT_REQUEST" as const, caseId: "demo-case-pedro-1", senderId: "demo-farmer", body: "Mga lima hanggang anim na hanay po, sa bandang hilaga ng bukid.", createdAt: daysAgo(3, 7) },
      { id: "demo-message-3", caseType: "EXPERT_REQUEST" as const, caseId: "demo-case-pedro-1", senderId: "demo-technician", body: "Sige po, dadaan ako sa Huwebes para tingnan. Huwag po munang mag-spray hangga't hindi natin nasusuri.", createdAt: daysAgo(2, 1) },
      { id: "demo-message-4", caseType: "DISASTER_REPORT" as const, caseId: "demo-report-pedro-1", senderId: "demo-technician", body: "Natanggap po ang ulat. Isasama ko ito sa pagbisita ko sa Agaman Norte.", createdAt: daysAgo(5, 6) },
    ],
  }));

  // Maisy chat history for the demo farmer: one answer the technician checked, one waiting
  const chatSources = { grounding: "NONE", items: [] };
  add("chat_messages", await prisma.chatMessage.createMany({
    skipDuplicates: true,
    data: [
      { id: "demo-chat-1", userId: "demo-farmer", cropCycleId: "demo-cycle-pedro-1", role: "user", content: "Kailan po ba dapat maglagay ng ikalawang abono?", createdAt: daysAgo(16, 2) },
      { id: "demo-chat-2", userId: "demo-farmer", cropCycleId: "demo-cycle-pedro-1", role: "assistant", content: "Karaniwang inilalagay ang ikalawang abono bago mamulaklak ang mais. Ang eksaktong araw at dami ay depende sa lupa at binhi ninyo, kaya mainam na itanong ito sa inyong technician.", sources: chatSources, reviewStatus: "CONFIRMED" as const, reviewedById: "demo-technician", reviewedAt: daysAgo(15, 3), createdAt: daysAgo(16, 2) },
      { id: "demo-chat-3", userId: "demo-farmer", cropCycleId: "demo-cycle-pedro-1", role: "user", content: "May butas po ang mga dahon ng mais ko. Ano po ang dapat kong gawin?", createdAt: daysAgo(4, 4) },
      { id: "demo-chat-4", userId: "demo-farmer", cropCycleId: "demo-cycle-pedro-1", role: "assistant", content: "Kuhanan po ng malinaw na litrato ang dahon gamit ang scanner, at tingnan kung may uod sa gitna ng halaman. Kung marami ang apektado, ipasuri sa technician bago gumamit ng anumang gamot.", sources: chatSources, createdAt: daysAgo(4, 4) },
    ].map((m, i) => ({ ...m, createdAt: new Date(m.createdAt.getTime() + i * 1000) })),
  }));

  // Inbox notifications and announcements (the app shows these through the API only)
  add("notifications", await prisma.notification.createMany({
    skipDuplicates: true,
    data: [
      { id: "demo-notification-1", userId: "demo-farmer", type: "CASE_STATUS", title: "Sinusuri na ang iyong kaso", body: "Tinitingnan na ng technician ang iyong ulat tungkol sa harabas.", data: { caseType: "EXPERT_REQUEST", caseId: "demo-case-pedro-1" }, createdAt: daysAgo(3, 5) },
      { id: "demo-notification-2", userId: "demo-farmer", type: "CASE_MESSAGE", title: "Bagong mensahe mula sa technician", body: "Sige po, dadaan ako sa Huwebes para tingnan.", data: { caseType: "EXPERT_REQUEST", caseId: "demo-case-pedro-1" }, createdAt: daysAgo(2, 1) },
      { id: "demo-notification-3", userId: "demo-farmer", type: "ANNOUNCEMENT", title: "Pulong ng mga magsasaka ng mais", body: "Pulong sa barangay hall sa Biyernes, 8:00 ng umaga.", readAt: daysAgo(8, 2), createdAt: daysAgo(9, 1) },
    ],
  }));
  add("announcements", await prisma.announcement.createMany({
    skipDuplicates: true,
    data: [
      { id: "demo-announcement-1", authorId: "demo-technician", title: "Pulong ng mga magsasaka ng mais", body: "Pulong sa barangay hall sa Biyernes, 8:00 ng umaga.", municipality: "Baggao", barangay: "Agaman Norte", createdAt: daysAgo(9, 1) },
      { id: "demo-announcement-2", authorId: "demo-officer", title: "Paalala bago ang tag-ulan", body: "Linisin ang mga kanal sa paligid ng bukid para hindi bumaha.", municipality: null, barangay: null, createdAt: daysAgo(20, 1) },
    ],
  }));

  await createEmulatorLogins();

  const added = Object.entries(counts).filter(([, n]) => n > 0);
  console.log(
    added.length === 0
      ? "[Demo seed] Demo data was already loaded; nothing added."
      : `[Demo seed] Added: ${added.map(([table, n]) => `${table} ${n}`).join(", ")}.`,
  );
  console.log(`[Demo seed] Demo logins: ${DEMO_LOGINS.map((l) => `${l.role} ${l.phone.replace("+63", "0")}`).join(", ")}.`);
  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error("[Demo seed] Failed:", error);
  process.exit(1);
});
