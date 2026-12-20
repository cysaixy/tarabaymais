import { Request, Response } from "express";
import prisma from "../../config/prisma";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { ApiError } from "../../utils/ApiError";
import { getOrSet } from "../../lib/cache";
import { barangayWhere } from "../../lib/farmSqlScope";
import { toNumber } from "../../lib/toNumber";
import {
  CACHE_TTL_SEC,
  cacheKey,
  baseQuerySchema,
  parseDateRange,
  previousPeriod,
  scopeOf,
  delta,
  fillSparkline,
} from "./shared";

// ── Controllers ─────────────────────────────────────────────────────────

/** GET /officer/analytics/overview */
export const getOverview = asyncHandler(
  async (req: Request, res: Response) => {
    const parse = baseQuerySchema.safeParse(req.query);
    if (!parse.success) {
      throw ApiError.badRequest("Invalid query parameters", parse.error.flatten().fieldErrors);
    }

    const { barangay, from, to } = parse.data;
    const { from: fromDate, to: toDate } = parseDateRange(from, to);
    const prev = previousPeriod(fromDate, toDate);
    const days = Math.ceil((toDate.getTime() - fromDate.getTime()) / (24 * 60 * 60 * 1000)) || 1;
    const bw = barangayWhere(barangay, scopeOf(req));

    const cacheKeyStr = cacheKey(["overview", scopeOf(req), barangay ?? "", from ?? "", to ?? ""]);

    const data = await getOrSet(
      cacheKeyStr,
      CACHE_TTL_SEC,
      async () => {
        const bParams = bw.params;
        const p = bParams.length;

        // ── Current period ──
        const [
          totalFarmsRow,
          activeHectaresRow,
          openCasesRow,
          disasterReportsRow,
          avgResponseRow,
          resolvedCasesRow,
        ] = await Promise.all([
          prisma.$queryRawUnsafe<{ count: string }[]>(
            `SELECT COUNT(*)::text AS count FROM "farms" f WHERE ${bw.whereSql}`,
            ...bParams,
          ),
          prisma.$queryRawUnsafe<{ sum: string }[]>(
            `SELECT COALESCE(SUM(cc."area_hectares"), 0)::text AS sum
             FROM "crop_cycles" cc
             JOIN "farms" f ON cc."farm_id" = f.id
             WHERE cc."status" = 'active' AND ${bw.whereSql}`,
            ...bParams,
          ),
          prisma.$queryRawUnsafe<{ count: string }[]>(
            `SELECT COUNT(*)::text AS count FROM "expert_requests" er
             JOIN "observations" o ON er."observation_id" = o.id
             JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
             JOIN "farms" f ON cc."farm_id" = f.id
             WHERE er.status IN ('submitted','under_review','inspected') AND ${bw.whereSql}`,
            ...bParams,
          ),
          prisma.$queryRawUnsafe<{ count: string }[]>(
            `SELECT COUNT(*)::text AS count FROM "disaster_reports" dr
             JOIN "farms" f ON dr."farm_id" = f.id
             WHERE dr."created_at" >= $${p + 1}
               AND dr."created_at" <= $${p + 2}
               AND ${bw.whereSql}`,
            ...bParams, fromDate, toDate,
          ),
          prisma.$queryRawUnsafe<{ avg: string }[]>(
            `SELECT AVG(EXTRACT(epoch FROM (er."first_response_at" - er."created_at")) / 3600)::text AS avg
             FROM "expert_requests" er
             JOIN "observations" o ON er."observation_id" = o.id
             JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
             JOIN "farms" f ON cc."farm_id" = f.id
             WHERE er."first_response_at" IS NOT NULL
               AND er."created_at" >= $${p + 1}
               AND er."created_at" <= $${p + 2}
               AND ${bw.whereSql}`,
            ...bParams, fromDate, toDate,
          ),
          prisma.$queryRawUnsafe<{ count: string }[]>(
            `SELECT COUNT(*)::text AS count FROM "expert_requests" er
             JOIN "observations" o ON er."observation_id" = o.id
             JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
             JOIN "farms" f ON cc."farm_id" = f.id
             WHERE er.status = 'resolved'
               AND er."resolved_at" >= $${p + 1}
               AND er."resolved_at" <= $${p + 2}
               AND ${bw.whereSql}`,
            ...bParams, fromDate, toDate,
          ),
        ]);

        const totalFarms = toNumber(totalFarmsRow[0]?.count);
        const activeCornHectares = toNumber(activeHectaresRow[0]?.sum);
        const openCases = toNumber(openCasesRow[0]?.count);
        const disasterReportsThisPeriod = toNumber(disasterReportsRow[0]?.count);
        const avgResponseTimeHoursRaw = toNumber(avgResponseRow[0]?.avg);
        const avgResponseTimeHours = Number.isFinite(avgResponseTimeHoursRaw) ? avgResponseTimeHoursRaw : null;
        const casesResolvedThisPeriod = toNumber(resolvedCasesRow[0]?.count);

        // ── Previous period for deltas ──
        const [
          prevTotalFarms,
          prevActiveHectares,
          prevOpenCases,
          prevDisasterReports,
          prevAvgResponseRow,
          prevResolvedCases,
        ] = await Promise.all([
          prisma.$queryRawUnsafe<{ count: string }[]>(
            `SELECT COUNT(*)::text AS count FROM "farms" f WHERE ${bw.whereSql}`,
            ...bParams,
          ),
          prisma.$queryRawUnsafe<{ sum: string }[]>(
            `SELECT COALESCE(SUM(cc."area_hectares"), 0)::text AS sum
             FROM "crop_cycles" cc
             JOIN "farms" f ON cc."farm_id" = f.id
             WHERE cc."status" = 'active' AND ${bw.whereSql}`,
            ...bParams,
          ),
          prisma.$queryRawUnsafe<{ count: string }[]>(
            `SELECT COUNT(*)::text AS count FROM "expert_requests" er
             JOIN "observations" o ON er."observation_id" = o.id
             JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
             JOIN "farms" f ON cc."farm_id" = f.id
             WHERE er.status IN ('submitted','under_review','inspected') AND ${bw.whereSql}`,
            ...bParams,
          ),
          prisma.$queryRawUnsafe<{ count: string }[]>(
            `SELECT COUNT(*)::text AS count FROM "disaster_reports" dr
             JOIN "farms" f ON dr."farm_id" = f.id
             WHERE dr."created_at" >= $${p + 1} AND dr."created_at" <= $${p + 2} AND ${bw.whereSql}`,
            ...bParams, prev.from, prev.to,
          ),
          prisma.$queryRawUnsafe<{ avg: string }[]>(
            `SELECT AVG(EXTRACT(epoch FROM (er."first_response_at" - er."created_at")) / 3600)::text AS avg
             FROM "expert_requests" er
             JOIN "observations" o ON er."observation_id" = o.id
             JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
             JOIN "farms" f ON cc."farm_id" = f.id
             WHERE er."first_response_at" IS NOT NULL
               AND er."created_at" >= $${p + 1} AND er."created_at" <= $${p + 2}
               AND ${bw.whereSql}`,
            ...bParams, prev.from, prev.to,
          ),
          prisma.$queryRawUnsafe<{ count: string }[]>(
            `SELECT COUNT(*)::text AS count FROM "expert_requests" er
             JOIN "observations" o ON er."observation_id" = o.id
             JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
             JOIN "farms" f ON cc."farm_id" = f.id
             WHERE er.status = 'resolved'
               AND er."resolved_at" >= $${p + 1} AND er."resolved_at" <= $${p + 2}
               AND ${bw.whereSql}`,
            ...bParams, prev.from, prev.to,
          ),
        ]);

        const prevTotalFarmsVal = toNumber(prevTotalFarms[0]?.count);
        const prevActiveHectaresVal = toNumber(prevActiveHectares[0]?.sum);
        const prevOpenCasesVal = toNumber(prevOpenCases[0]?.count);
        const prevDisasterReportsVal = toNumber(prevDisasterReports[0]?.count);
        const prevAvgResponseRaw = toNumber(prevAvgResponseRow[0]?.avg);
        const prevAvgResponse = Number.isFinite(prevAvgResponseRaw) ? prevAvgResponseRaw : null;
        const prevResolvedCasesVal = toNumber(prevResolvedCases[0]?.count);

        // ── Sparklines: daily cumulative for totals, daily for rates ──
        const [disasterSparklineRows, resolvedSparklineRows, openCasesSparklineRows] =
          await Promise.all([
            prisma.$queryRawUnsafe<{ day: string; count: string }[]>(
              `SELECT to_char(dr."created_at" AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day,
                      COUNT(*)::text AS count
               FROM "disaster_reports" dr
               JOIN "farms" f ON dr."farm_id" = f.id
               WHERE dr."created_at" >= $${p + 1} AND dr."created_at" <= $${p + 2}
                 AND ${bw.whereSql}
               GROUP BY day ORDER BY day ASC`,
              ...bParams, fromDate, toDate,
            ),
            prisma.$queryRawUnsafe<{ day: string; count: string }[]>(
              `SELECT to_char(er."resolved_at" AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day,
                      COUNT(*)::text AS count
               FROM "expert_requests" er
               JOIN "observations" o ON er."observation_id" = o.id
               JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
               JOIN "farms" f ON cc."farm_id" = f.id
               WHERE er.status = 'resolved'
                 AND er."resolved_at" >= $${p + 1} AND er."resolved_at" <= $${p + 2}
                 AND ${bw.whereSql}
               GROUP BY day ORDER BY day ASC`,
              ...bParams, fromDate, toDate,
            ),
            prisma.$queryRawUnsafe<{ day: string; count: string }[]>(
              `SELECT to_char(er."created_at" AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day,
                      COUNT(*)::text AS count
               FROM "expert_requests" er
               JOIN "observations" o ON er."observation_id" = o.id
               JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
               JOIN "farms" f ON cc."farm_id" = f.id
               WHERE er.status IN ('submitted','under_review','inspected')
                 AND ${bw.whereSql}
               GROUP BY day ORDER BY day ASC`,
              ...bParams,
            ),
          ]);

        // Cumulative daily totals for totalFarms and activeCornHectares:
        // count farms/cycles created on or before each day in the range.
        const [farmsByDayRows, cyclesByDayRows] = await Promise.all([
          prisma.$queryRawUnsafe<{ day: string; count: string }[]>(
            `SELECT to_char(f."created_at" AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day,
                    COUNT(*)::text AS count
             FROM "farms" f
             WHERE ${bw.whereSql}
               AND f."created_at" <= $${p + 1}
             GROUP BY day ORDER BY day ASC`,
            ...bParams, toDate,
          ),
          prisma.$queryRawUnsafe<{ day: string; count: string }[]>(
            `SELECT to_char(cc."created_at" AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS day,
                    COUNT(*)::text AS count
             FROM "crop_cycles" cc
             JOIN "farms" f ON cc."farm_id" = f.id
             WHERE cc."status" = 'active'
               AND ${bw.whereSql}
               AND cc."created_at" <= $${p + 1}
             GROUP BY day ORDER BY day ASC`,
            ...bParams, toDate,
          ),
        ]);

        return {
          totalFarms: {
            value: totalFarms,
            delta: delta(totalFarms, prevTotalFarmsVal),
            sparkline: fillSparkline(farmsByDayRows, fromDate, days, true),
          },
          activeCornHectares: {
            value: activeCornHectares,
            delta: delta(activeCornHectares, prevActiveHectaresVal),
            sparkline: fillSparkline(cyclesByDayRows, fromDate, days, true),
          },
          openCases: {
            value: openCases,
            delta: delta(openCases, prevOpenCasesVal),
            sparkline: fillSparkline(openCasesSparklineRows, fromDate, days),
          },
          disasterReportsThisPeriod: {
            value: disasterReportsThisPeriod,
            delta: delta(disasterReportsThisPeriod, prevDisasterReportsVal),
            sparkline: fillSparkline(disasterSparklineRows, fromDate, days),
          },
          avgResponseTimeHours: {
            value: avgResponseTimeHours,
            delta:
              avgResponseTimeHours !== null && prevAvgResponse !== null
                ? delta(avgResponseTimeHours, prevAvgResponse)
                : { absolute: null, percent: null },
            sparkline: [],
          },
          casesResolvedThisPeriod: {
            value: casesResolvedThisPeriod,
            delta: delta(casesResolvedThisPeriod, prevResolvedCasesVal),
            sparkline: fillSparkline(resolvedSparklineRows, fromDate, days),
          },
        };
      },
      { jitterSec: 20 },
    );

    return sendSuccess(res, 200, { data: { overview: data } });
  },
);
