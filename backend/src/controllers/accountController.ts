import { Request, Response } from "express";
import { Prisma, Role } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { ApiError } from "../utils/ApiError";
import { INACTIVITY_MONTHS, runInactivitySweep } from "../lib/inactivity";
import { farmScope, resolveAssignment, staffMunicipality } from "../lib/jurisdiction";
import { auth } from "../config/firebase";

const updateAccountSchema = z
  .object({
    role: z.enum(["farmer", "technician", "officer"]).optional(),
    /** Technicians only, and required for them: one of the 29 places in Cagayan. */
    municipality: z.string().trim().max(100).nullable().optional(),
    isSuspended: z.boolean().optional(),
    reason: z.string().trim().max(255).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

/**
 * PATCH /api/v1/officer/accounts/:userId — OFFICER only.
 * Grants/removes staff roles, sets a technician's municipality, suspends or restores access.
 * This replaces the old hardcoded technician phone number.
 */
export const updateAccount = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const userId = req.params["userId"] as string;
    const parsed = updateAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      throw ApiError.badRequest("Invalid request body", parsed.error.flatten());
    }
    const { role, municipality, isSuspended, reason } = parsed.data;
    const caller = req.user!;

    if (userId === caller.id && (role !== undefined || isSuspended)) {
      throw ApiError.badRequest("Hindi mo puwedeng palitan ang sarili mong role o i-suspend ang sarili mo.");
    }
    if (isSuspended && !reason) {
      throw ApiError.badRequest("Kailangan ng dahilan sa pag-suspend.");
    }

    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw ApiError.notFound("Account not found");

    const newRole = role ? ROLE_BY_PARAM[role] : undefined;
    // Suspending or restoring leaves the assignment alone.
    const changesAssignment = newRole !== undefined || municipality !== undefined;
    const assignment = resolveAssignment(
      newRole ?? target.role,
      municipality !== undefined ? municipality : target.municipality,
    );
    if (changesAssignment && !assignment.ok) throw ApiError.badRequest(assignment.reason);

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(newRole && { role: newRole }),
        ...(changesAssignment && assignment.ok && { municipality: assignment.municipality }),
        ...(isSuspended !== undefined && {
          isSuspended,
          suspendedReason: isSuspended ? reason ?? null : null,
        }),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        role: true,
        municipality: true,
        isSuspended: true,
        suspendedReason: true,
      },
    });

    if (newRole) {
      await auth
        .setCustomUserClaims(userId, { role: newRole.toLowerCase() })
        .catch((e: unknown) => console.warn("[Accounts] Could not sync role claim:", e));
    }
    if (isSuspended) {
      // Sign the user out of every device right away.
      await auth
        .revokeRefreshTokens(userId)
        .catch((e: unknown) => console.warn("[Accounts] Could not revoke tokens:", e));
    }

    console.info(
      `[Accounts] ${caller.id} updated ${userId}: ${JSON.stringify(parsed.data)}`,
    );
    sendSuccess(res, 200, { data: { account: updated } });
  },
);

/** PATCH /api/v1/officer/accounts/:userId/rsbsa — mark a farmer's RSBSA number as checked. */
export const verifyRsbsa = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const userId = req.params["userId"] as string;
    const verified = z.object({ verified: z.boolean() }).safeParse(req.body);
    if (!verified.success) throw ApiError.badRequest("verified (boolean) is required");

    const profile = await prisma.farmerProfile.findUnique({ where: { userId } });
    if (!profile) throw ApiError.notFound("Farmer profile not found");
    // Technicians verify only farmers who have a farm in their municipality.
    const scope = farmScope(req.user!);
    if (
      Object.keys(scope).length > 0 &&
      (await prisma.farm.count({ where: { farmerId: userId, ...scope } })) === 0
    ) {
      throw ApiError.forbidden("Nasa labas ng iyong bayan ang magsasakang ito.");
    }
    if (verified.data.verified && !profile.rsbsaNumber) {
      throw ApiError.badRequest("Walang RSBSA number ang magsasakang ito.");
    }

    const updated = await prisma.farmerProfile.update({
      where: { userId },
      data: {
        rsbsaVerified: verified.data.verified,
        rsbsaVerifiedAt: verified.data.verified ? new Date() : null,
        rsbsaVerifiedById: verified.data.verified ? req.user!.id : null,
      },
    });
    sendSuccess(res, 200, { data: { farmerProfile: updated } });
  },
);

const listAccountsSchema = z.object({
  status: z.enum(["all", "active", "inactive"]).default("all"),
  role: z.enum(["farmer", "technician", "officer", "all"]).default("farmer"),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

const ROLE_BY_PARAM: Record<string, Role> = {
  farmer: Role.FARMER,
  technician: Role.TECHNICIAN,
  officer: Role.OFFICER,
};

/** GET /api/v1/officer/accounts — DA view of registered accounts and their activity status. */
export const listAccounts = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parsed = listAccountsSchema.safeParse(req.query);
    if (!parsed.success) {
      throw ApiError.badRequest(
        "Invalid query parameters",
        parsed.error.flatten().fieldErrors,
      );
    }
    const { status, role, search, page, pageSize } = parsed.data;

    // Make sure statuses are current even if the daily sweep hasn't run yet.
    await runInactivitySweep();

    const baseWhere: Prisma.UserWhereInput = {};
    // Municipal staff only see farmers with a farm in their municipality.
    const scopeMunicipality = staffMunicipality(req.user!);
    if (scopeMunicipality) {
      baseWhere.AND = [
        {
          OR: [
            {
              farms: {
                some: {
                  municipality: { equals: scopeMunicipality, mode: "insensitive" },
                },
              },
            },
            { municipality: { equals: scopeMunicipality, mode: "insensitive" } },
          ],
        },
      ];
    }
    const roleFilter = ROLE_BY_PARAM[role];
    if (roleFilter) baseWhere.role = roleFilter;
    if (search) {
      baseWhere.OR = [
        { firstName: { contains: search, mode: "insensitive" } },
        { lastName: { contains: search, mode: "insensitive" } },
        { phone: { contains: search } },
        {
          farms: {
            some: { barangay: { contains: search, mode: "insensitive" } },
          },
        },
        {
          farms: {
            some: { municipality: { contains: search, mode: "insensitive" } },
          },
        },
      ];
    }

    const where: Prisma.UserWhereInput = { ...baseWhere };
    if (status === "active") where.isActive = true;
    if (status === "inactive") where.isActive = false;

    const [users, total, activeCount, inactiveCount] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: [{ isActive: "asc" }, { lastActiveAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          role: true,
          isActive: true,
          isSuspended: true,
          suspendedReason: true,
          municipality: true,
          lastActiveAt: true,
          createdAt: true,
          farmerProfile: { select: { rsbsaNumber: true, rsbsaVerified: true } },
          farms: {
            select: { municipality: true, barangay: true },
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.user.count({ where }),
      prisma.user.count({ where: { ...baseWhere, isActive: true } }),
      prisma.user.count({ where: { ...baseWhere, isActive: false } }),
    ]);

    const accounts = users.map((u) => {
      const firstFarm = u.farms[0];
      return {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone,
        role: u.role,
        isActive: u.isActive,
        isSuspended: u.isSuspended,
        suspendedReason: u.suspendedReason,
        lastActiveAt: u.lastActiveAt.toISOString(),
        createdAt: u.createdAt.toISOString(),
        rsbsaNumber: u.farmerProfile?.rsbsaNumber ?? null,
        rsbsaVerified: u.farmerProfile?.rsbsaVerified ?? false,
        farmCount: u.farms.length,
        // Staff: their jurisdiction. Farmers: where their first farm is.
        municipality:
          u.role === Role.FARMER ? firstFarm?.municipality ?? null : u.municipality,
        barangay: firstFarm?.barangay ?? null,
      };
    });

    sendSuccess(res, 200, {
      data: {
        accounts,
        counts: {
          all: activeCount + inactiveCount,
          active: activeCount,
          inactive: inactiveCount,
        },
        pagination: { page, pageSize, total },
        inactivityMonths: INACTIVITY_MONTHS,
      },
    });
  },
);
