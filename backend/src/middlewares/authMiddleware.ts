import { Request, Response, NextFunction } from "express";
import { Prisma, Role } from "@prisma/client";
import { auth } from "../config/firebase";
import prisma from "../config/prisma";
import { sendError } from "../utils/apiResponse";
import { touchUserActivity } from "../lib/inactivity";
import {
  isDesignatedFarmerPhone,
  normalizePhilippinePhone,
} from "../utils/phone";

/**
 * `authenticate` — verifies the Firebase Bearer token in every incoming request.
 *
 * On success:
 *   - Attaches the decoded Firebase token to `req.firebaseUser`
 *   - If the UID already has a DB record, attaches it to `req.user`
 *
 * On failure:
 *   - Returns 401 immediately; the request does NOT proceed further.
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    sendError(res, 401, "Unauthorized: Missing or invalid token format");
    return;
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    sendError(res, 401, "Unauthorized: Token value is missing");
    return;
  }

  try {
    const decodedToken = await auth.verifyIdToken(token);
    req.firebaseUser = decodedToken;

    // Always prefer the Firebase UID. Phone-number fallback is only for legacy
    // records created before Firebase UIDs were persisted as the user ID.
    const phone = decodedToken.phone_number;
    let user = await prisma.user.findUnique({
      where: { id: decodedToken.uid },
      include: { farmerProfile: true },
    });

    if (!user && phone) {
      user = await prisma.user.findFirst({
        where: {
          OR: [
            { phone },
            { phone: phone.replace("+63", "0") },
            { phone: phone.replace("+63", "") },
          ],
        },
        include: { farmerProfile: true },
      });
    }

    const normalizedPhone = phone ? normalizePhilippinePhone(phone) : null;

    // These Firebase test accounts are farmer registrations, not technician accounts.
    if (user && isDesignatedFarmerPhone(phone) && user.role === Role.FARMER) {
      if (user.role !== Role.FARMER) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { role: Role.FARMER },
          include: { farmerProfile: true },
        });
      }

      if (decodedToken.role !== "farmer") {
        auth
          .setCustomUserClaims(decodedToken.uid, { role: "farmer" })
          .catch((error: unknown) => {
            console.warn("[Auth] Could not update farmer role claim:", error);
          });
      }
    }

    // Staff roles are granted only by an officer (PATCH /officer/accounts/:id)
    // or the provisionAdminUser script — never by phone number.

    if (user?.isSuspended) {
      sendError(
        res,
        403,
        "Naka-suspend ang account na ito. Makipag-ugnayan sa inyong Municipal Agriculture Office.",
        { code: "ACCOUNT_SUSPENDED" },
      );
      return;
    }

    if (
      user?.role === Role.FARMER &&
      normalizedPhone &&
      normalizePhilippinePhone(user.phone) !== normalizedPhone
    ) {
      const localPhone = normalizedPhone.replace(/^\+63/, "0");
      const phoneWithoutPlus = normalizedPhone.replace(/^\+/, "");
      const phoneOwner = await prisma.user.findFirst({
        where: {
          id: { not: user.id },
          OR: [
            { phone: normalizedPhone },
            { phone: localPhone },
            { phone: phoneWithoutPlus },
          ],
        },
        select: { id: true },
      });

      if (phoneOwner) {
        console.warn(
          "[Auth] Could not sync verified farmer phone because it belongs to another account.",
        );
      } else {
        try {
          user = await prisma.user.update({
            where: { id: user.id },
            data: { phone: normalizedPhone },
            include: { farmerProfile: true },
          });
        } catch (error: unknown) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
          ) {
            console.warn(
              "[Auth] Could not sync verified farmer phone because it was assigned to another account.",
            );
          } else {
            throw error;
          }
        }
      }
    }

    if (user) {
      try {
        const activity = await touchUserActivity(user);
        if (activity) user = { ...user, ...activity };
      } catch (error: unknown) {
        // Activity tracking must never block a legitimate request.
        console.warn("[Auth] Could not record user activity:", error);
      }
      req.user = user;
    }

    next();
  } catch (error: unknown) {
    const code = (error as Record<string, unknown>)?.code ?? "UNKNOWN";
    const message = (error as Record<string, unknown>)?.message ?? "";
    console.error(`[Auth] Firebase token verification failed — ${code}: ${message}`);
    sendError(res, 401, "Unauthorized: Invalid or expired Firebase token");
  }
};
