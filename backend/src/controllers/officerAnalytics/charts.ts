import { Request, Response } from "express";
import prisma from "../../config/prisma";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { ApiError } from "../../utils/ApiError";
import { z } from "zod";
import { getOrSet } from "../../lib/cache";
import { GROWTH_STAGE_SQL_CASE } from "../../lib/growthStage";
import { computeScanVerdict } from "../../lib/scanVerdict";
import { barangayWhere } from "../../lib/farmSqlScope";
import { toNumber } from "../../lib/toNumber";
import {
  CACHE_TTL_SEC,
  cacheKey,
  baseQuerySchema,
  parseDateRange,
  scopeOf,
  fillWeeklySeries,
} from "./shared";

/** GET /officer/analytics/crop-stages */
export const getCropStages = asyncHandler(
  async (req: Request, res: Response) => {
    const parse = baseQuerySchema.safeParse(req.query);
    if (!parse.success) {
      throw ApiError.badRequest("Invalid query parameters", parse.error.flatten().fieldErrors);
    }

    const { barangay } = parse.data;
    const bw = barangayWhere(barangay, scopeOf(req));
    const cacheKeyStr = cacheKey(["crop-stages", scopeOf(req), barangay ?? ""]);

    const data = await getOrSet(
      cacheKeyStr,
      CACHE_TTL_SEC,
      async () => {
        const rows = await prisma.$queryRawUnsafe<{
          growthStage: string; farmCount: string; totalArea: string;
        }[]>(
          `SELECT ${GROWTH_STAGE_SQL_CASE} AS "growthStage",
                  COUNT(DISTINCT f.id)::text AS "farmCount",
                  COALESCE(SUM(cc."area_hectares"), 0)::text AS "totalArea"
           FROM "crop_cycles" cc
           JOIN "farms" f ON cc."farm_id" = f.id
           WHERE cc."status" = 'active' AND ${bw.whereSql}
           GROUP BY "growthStage"
           ORDER BY "growthStage"`,
          ...bw.params,
        );

        const stages: Record<string, { farmCount: number; totalAreaHectares: number }> = {
          SEEDLING: { farmCount: 0, totalAreaHectares: 0 },
          VEGETATIVE: { farmCount: 0, totalAreaHectares: 0 },
          TASSELING: { farmCount: 0, totalAreaHectares: 0 },
          SILKING: { farmCount: 0, totalAreaHectares: 0 },
          GRAIN_FILL: { farmCount: 0, totalAreaHectares: 0 },
          HARVEST_READY: { farmCount: 0, totalAreaHectares: 0 },
        };

        for (const r of rows) {
          const stage = r.growthStage ?? "SEEDLING";
          if (stages[stage] !== undefined) {
            stages[stage] = { farmCount: toNumber(r.farmCount), totalAreaHectares: toNumber(r.totalArea) };
          }
        }

        return { stages };
      },
      { jitterSec: 20 },
    );

    return sendSuccess(res, 200, { data: { cropStages: data } });
  },
);

/** GET /officer/analytics/scan-trends */
export const getScanTrends = asyncHandler(
  async (req: Request, res: Response) => {
    const parse = baseQuerySchema.safeParse(req.query);
    if (!parse.success) {
      throw ApiError.badRequest("Invalid query parameters", parse.error.flatten().fieldErrors);
    }

    const { barangay, from, to } = parse.data;
    const { from: fromDate, to: toDate } = parseDateRange(from, to);
    const cacheKeyStr = cacheKey(["scan-trends", scopeOf(req), barangay ?? "", from ?? "", to ?? ""]);

    const data = await getOrSet(
      cacheKeyStr,
      CACHE_TTL_SEC,
      async () => {
        // All bucketing uses Asia/Manila time. Verdict computed via shared
        // computeScanVerdict rule and stored on PlantScan.verdict.
        const rows = await prisma.$queryRawUnsafe<{
          week: string; healthy: string; flagged: string;
        }[]>(
          `SELECT to_char(
                    date_trunc('week', ps."created_at" AT TIME ZONE 'Asia/Manila'),
                    'YYYY-MM-DD'
                  ) AS "week",
                  COUNT(*) FILTER (WHERE ps."verdict" = 'healthy')::text AS "healthy",
                  COUNT(*) FILTER (WHERE ps."verdict" = 'flagged')::text AS "flagged"
           FROM "plant_scans" ps
           WHERE ps."created_at" >= $1 AND ps."created_at" <= $2
             AND ($3::text IS NULL OR EXISTS (
               SELECT 1 FROM "farms" f
               JOIN "crop_cycles" cc ON cc."farm_id" = f.id
               WHERE cc.id = ps."crop_cycle_id" AND f."barangay" ILIKE $4
             ))
             AND ($5::text = '' OR EXISTS (
               SELECT 1 FROM "farms" fm
               WHERE fm."farmer_id" = ps."farmer_id"
                 AND LOWER(TRIM(fm."municipality")) = LOWER($5::text)
             ))
           GROUP BY "week" ORDER BY "week" ASC`,
          fromDate, toDate, barangay ?? null, `%${barangay ?? ""}%`, scopeOf(req),
        );

        return {
          weekly: fillWeeklySeries(rows, fromDate, toDate),
        };
      },
      { jitterSec: 20 },
    );

    return sendSuccess(res, 200, { data: { scanTrends: data } });
  },
);

/** GET /officer/analytics/top-issues */
export const getTopIssues = asyncHandler(
  async (req: Request, res: Response) => {
    const parse = baseQuerySchema.safeParse(req.query);
    if (!parse.success) {
      throw ApiError.badRequest("Invalid query parameters", parse.error.flatten().fieldErrors);
    }

    const { barangay, from, to } = parse.data;
    const { from: fromDate, to: toDate } = parseDateRange(from, to);
    const cacheKeyStr = cacheKey(["top-issues", scopeOf(req), barangay ?? "", from ?? "", to ?? ""]);

    const data = await getOrSet(
      cacheKeyStr,
      CACHE_TTL_SEC,
      async () => {
        const scanRows = await prisma.$queryRawUnsafe<{
          diagnosis: string; severity: string; cnt: string;
        }[]>(
          `SELECT COALESCE(NULLIF(ps."diagnosis", ''), 'Unknown') AS "diagnosis",
                  COALESCE(ps."severity", 'medium') AS "severity",
                  COUNT(*)::text AS "cnt"
           FROM "plant_scans" ps
           WHERE ps."created_at" >= $1 AND ps."created_at" <= $2
             AND ($3::text IS NULL OR EXISTS (
               SELECT 1 FROM "farms" f
               JOIN "crop_cycles" cc ON cc."farm_id" = f.id
               WHERE cc.id = ps."crop_cycle_id" AND f."barangay" ILIKE $4
             ))
             AND ($5::text = '' OR EXISTS (
               SELECT 1 FROM "farms" fm
               WHERE fm."farmer_id" = ps."farmer_id"
                 AND LOWER(TRIM(fm."municipality")) = LOWER($5::text)
             ))
           GROUP BY "diagnosis", "severity"`,
          fromDate, toDate, barangay ?? null, `%${barangay ?? ""}%`, scopeOf(req),
        );

        const obsRows = await prisma.$queryRawUnsafe<{
          diagnosis: string; severity: string; cnt: string;
        }[]>(
          `SELECT COALESCE(NULLIF((o."ai_diagnosis"->>'diseaseDetected'), ''), 'Unknown') AS "diagnosis",
                  COALESCE(o."severity", 'medium') AS "severity",
                  COUNT(*)::text AS "cnt"
           FROM "observations" o
           JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
           JOIN "farms" f ON cc."farm_id" = f.id
           WHERE o."scan_id" IS NULL
             AND o."created_at" >= $1 AND o."created_at" <= $2
             AND ($3::text IS NULL OR f."barangay" ILIKE $4)
             AND ($5::text = '' OR LOWER(TRIM(f."municipality")) = LOWER($5::text))
             AND o."ai_diagnosis" IS NOT NULL
           GROUP BY "diagnosis", "severity"`,
          fromDate, toDate, barangay ?? null, `%${barangay ?? ""}%`, scopeOf(req),
        );

        const SEVERITY_WEIGHT: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };

        const agg = new Map<string, { count: number; severitySum: number; severityCount: number }>();

        const add = (diagnosis: string, severity: string, count: number) => {
          const existing = agg.get(diagnosis) ?? { count: 0, severitySum: 0, severityCount: 0 };
          existing.count += count;
          existing.severitySum += (SEVERITY_WEIGHT[severity.toLowerCase()] ?? 2) * count;
          existing.severityCount += count;
          agg.set(diagnosis, existing);
        };

        for (const r of scanRows) add(r.diagnosis, r.severity, toNumber(r.cnt));
        for (const r of obsRows) add(r.diagnosis, r.severity, toNumber(r.cnt));

        const issues = Array.from(agg.entries())
          .map(([diagnosis, a]) => ({
            diagnosis,
            count: a.count,
            avgSeverity: a.severityCount > 0 ? Math.round((a.severitySum / a.severityCount) * 10) / 10 : 0,
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8);

        return { topIssues: issues };
      },
      { jitterSec: 20 },
    );

    return sendSuccess(res, 200, { data: { topIssues: data } });
  },
);

/** GET /officer/analytics/disasters?groupBy=barangay|month|type */
export const getDisasters = asyncHandler(
  async (req: Request, res: Response) => {
    const parse = z
      .object({
        barangay: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        groupBy: z.enum(["barangay", "month", "type"]).default("barangay"),
      })
      .safeParse(req.query);
    if (!parse.success) {
      throw ApiError.badRequest("Invalid query parameters", parse.error.flatten().fieldErrors);
    }

    const { barangay, from, to, groupBy } = parse.data;
    const { from: fromDate, to: toDate } = parseDateRange(from, to);
    const bw = barangayWhere(barangay, scopeOf(req));
    const cacheKeyStr = cacheKey(["disasters", scopeOf(req), groupBy, barangay ?? "", from ?? "", to ?? ""]);

    const data = await getOrSet(
      cacheKeyStr,
      CACHE_TTL_SEC,
      async () => {
        const p = bw.params.length;

        let groupSql: string;
        if (groupBy === "barangay") {
          groupSql = `
            SELECT f."barangay" AS "groupKey",
                   COUNT(*)::text AS "count",
                   COALESCE(SUM(dr."estimated_loss"), 0)::text AS "totalEstimatedLoss"
            FROM "disaster_reports" dr
            JOIN "farms" f ON dr."farm_id" = f.id
            WHERE dr."created_at" >= $${p + 1} AND dr."created_at" <= $${p + 2}
              AND ${bw.whereSql}
            GROUP BY f."barangay"
            ORDER BY "count" DESC`;
        } else if (groupBy === "month") {
          groupSql = `
            SELECT to_char(dr."created_at" AT TIME ZONE 'Asia/Manila', 'YYYY-MM') AS "groupKey",
                   COUNT(*)::text AS "count",
                   COALESCE(SUM(dr."estimated_loss"), 0)::text AS "totalEstimatedLoss"
            FROM "disaster_reports" dr
            JOIN "farms" f ON dr."farm_id" = f.id
            WHERE dr."created_at" >= $${p + 1} AND dr."created_at" <= $${p + 2}
              AND ${bw.whereSql}
            GROUP BY "groupKey"
            ORDER BY "groupKey" ASC`;
        } else {
          groupSql = `
            SELECT dr."disaster_type" AS "groupKey",
                   COUNT(*)::text AS "count",
                   COALESCE(SUM(dr."estimated_loss"), 0)::text AS "totalEstimatedLoss"
            FROM "disaster_reports" dr
            JOIN "farms" f ON dr."farm_id" = f.id
            WHERE dr."created_at" >= $${p + 1} AND dr."created_at" <= $${p + 2}
              AND ${bw.whereSql}
            GROUP BY dr."disaster_type"
            ORDER BY "count" DESC`;
        }

        const rows = await prisma.$queryRawUnsafe<{
          groupKey: string; count: string; totalEstimatedLoss: string;
        }[]>(groupSql, ...bw.params, fromDate, toDate);

        return {
          groupBy,
          groups: rows.map((r) => ({
            groupKey: r.groupKey,
            count: toNumber(r.count),
            totalEstimatedLoss: toNumber(r.totalEstimatedLoss),
          })),
        };
      },
      { jitterSec: 20 },
    );

    return sendSuccess(res, 200, { data: { disasters: data } });
  },
);
