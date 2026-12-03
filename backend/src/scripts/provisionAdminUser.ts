// scripts/provisionAdminUser.ts
import { Role } from "@prisma/client";
import { auth } from "../config/firebase";
import prisma from "../config/prisma";
import { resolveAssignment } from "../lib/jurisdiction";

type ProvisionRole = "technician" | "officer" | "admin";

async function provisionUser(uid: string, role: ProvisionRole, municipality?: string): Promise<void> {
  const databaseRole = role === "technician" ? Role.TECHNICIAN : Role.OFFICER;
  const assignment = resolveAssignment(databaseRole, municipality);
  if (!assignment.ok) throw new Error(assignment.reason);

  await auth.setCustomUserClaims(uid, {
    role: databaseRole.toLowerCase(),
  });

  const user = await prisma.user.update({
    where: {
      id: uid,
    },
    data: {
      role: databaseRole,
      municipality: assignment.municipality,
    },
  });

  console.log(`Successfully assigned ${databaseRole} to Firebase UID ${uid}.`);
  console.log(`Database user updated: ${user.id}`);
}

const [, , uid, role, municipality] = process.argv;

if (
  !uid ||
  (role !== "technician" && role !== "officer" && role !== "admin")
) {
  console.error(
    "Usage: npx tsx src/scripts/provisionAdminUser.ts <UID> <technician|officer|admin> [municipality, required for technicians]",
  );
  process.exit(1);
}

provisionUser(uid, role, municipality)
  .catch((error) => {
    console.error("Failed to provision user:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

// "admin" is an alias for the province-wide OFFICER role.
// npx tsx src/scripts/provisionAdminUser.ts <UID> technician "Alcala"
// sofIVyTKn7OLxClVw0t9tPoBXdB2
