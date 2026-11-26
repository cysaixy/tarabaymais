import prisma from "../config/prisma";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";

/** Start of "today" in Philippine time (UTC+8), as a UTC Date. */
export function startOfPhDay(now = new Date()): Date {
  const PH_OFFSET_MS = 8 * 60 * 60 * 1000;
  const ph = new Date(now.getTime() + PH_OFFSET_MS);
  ph.setUTCHours(0, 0, 0, 0);
  return new Date(ph.getTime() - PH_OFFSET_MS);
}

export function quotaExceeded(used: number, limit: number): boolean {
  return used >= limit;
}

/**
 * Per-user daily limits on Gemini calls. Counted from rows we already store,
 * so no extra table is needed and the limit works across server instances.
 */
export async function assertScanQuota(userId: string): Promise<void> {
  const used = await prisma.plantScan.count({
    where: { farmerId: userId, createdAt: { gte: startOfPhDay() } },
  });
  if (quotaExceeded(used, env.AI_DAILY_SCAN_LIMIT)) {
    throw new ApiError(
      429,
      `Naabot mo na ang ${env.AI_DAILY_SCAN_LIMIT} scan ngayong araw. Subukan muli bukas.`,
      { code: "AI_DAILY_LIMIT" },
    );
  }
}

export async function assertChatQuota(userId: string): Promise<void> {
  const used = await prisma.chatMessage.count({
    where: { userId, role: "user", createdAt: { gte: startOfPhDay() } },
  });
  if (quotaExceeded(used, env.AI_DAILY_CHAT_LIMIT)) {
    throw new ApiError(
      429,
      `Naabot mo na ang ${env.AI_DAILY_CHAT_LIMIT} tanong kay Maisy ngayong araw. Subukan muli bukas.`,
      { code: "AI_DAILY_LIMIT" },
    );
  }
}
