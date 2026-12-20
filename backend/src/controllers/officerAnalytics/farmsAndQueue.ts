import { Request, Response } from "express";
import prisma from "../../config/prisma";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { ApiError } from "../../utils/ApiError";
import { z } from "zod";
import { getOrSet } from "../../lib/cache";
import { GROWTH_STAGE_SQL_CASE } from "../../lib/growthStage";
import { barangayWhere } from "../../lib/farmSqlScope";
import { toNumber } from "../../lib/toNumber";
import {
  CACHE_TTL_SEC,
  cacheKey,
  baseQuerySchema,
  SEVERITY_ORDER,
  scopeOf,
} from "./shared";

/** GET /officer/farms/geo */
export const getFarmsGeo = asyncHandler(
  async (req: Request, res: Response) => {
    const parse = baseQuerySchema.safeParse(req.query);
    if (!parse.success) {
      throw ApiError.badRequest("Invalid query parameters", parse.error.flatten().fieldErrors);
    }

    const { barangay } = parse.data;
    const bw = barangayWhere(barangay, scopeOf(req));
    const cacheKeyStr = cacheKey(["farms-geo", scopeOf(req), barangay ?? ""]);

    const data = await getOrSet(
      cacheKeyStr,
      CACHE_TTL_SEC,
      async () => {
        const farms = await prisma.$queryRawUnsafe<{
          id: string; name: string; barangay: string; municipality: string;
          areaHectares: string; latitude: string | null; longitude: string | null;
          growthStage: string | null; healthStatus: string; openCaseCount: string;
          ownerName: string | null;
        }[]>(
          `WITH latest_obs AS (
             SELECT o.id, o."crop_cycle_id", o."severity", o."created_at",
                    ROW_NUMBER() OVER (PARTITION BY cc."farm_id" ORDER BY o."created_at" DESC) AS rn
             FROM "observations" o
             JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
             WHERE o."created_at" >= now() - INTERVAL '14 days'
           ),
           open_counts AS (
             SELECT cc."farm_id" AS farm_id, COUNT(*)::text AS cnt
             FROM "expert_requests" er
             JOIN "observations" o ON er."observation_id" = o.id
             JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
             WHERE er.status IN ('submitted','under_review','inspected','action')
             GROUP BY cc."farm_id"
           )
           SELECT f.id, f.name, f."barangay", f.municipality,
                  f."area_hectares"::text AS "areaHectares",
                  f.latitude::text AS "latitude", f.longitude::text AS "longitude",
                  ${GROWTH_STAGE_SQL_CASE} AS "growthStage",
                  CASE
                    WHEN EXISTS (
                      SELECT 1 FROM "disaster_reports" dr
                      WHERE dr."farm_id" = f.id
                        AND dr.status IN ('submitted','under_review','inspected','action')
                        AND (dr."damage_percentage" >= 50 OR dr."notes" ILIKE '%critical%' OR dr."notes" ILIKE '%malubha%')
                    ) THEN 'critical'
                    WHEN EXISTS (
                      SELECT 1 FROM "expert_requests" er
                      JOIN "observations" o ON er."observation_id" = o.id
                      JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
                      WHERE cc."farm_id" = f.id
                        AND er.status IN ('submitted','under_review','inspected')
                        AND o."severity" IN ('critical')
                    ) THEN 'critical'
                    WHEN EXISTS (
                      SELECT 1 FROM "disaster_reports" dr
                      WHERE dr."farm_id" = f.id
                        AND dr.status IN ('submitted','under_review','inspected','action')
                    ) THEN 'watch'
                    WHEN EXISTS (
                      SELECT 1 FROM "expert_requests" er
                      JOIN "observations" o ON er."observation_id" = o.id
                      JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
                      WHERE cc."farm_id" = f.id
                        AND er.status IN ('submitted','under_review','inspected')
                        AND o."severity" IN ('high','medium')
                    ) THEN 'watch'
                    WHEN COALESCE(lo."severity", 'low') = 'critical' THEN 'critical'
                    WHEN COALESCE(lo."severity", 'low') IN ('high','medium') THEN 'watch'
                    ELSE 'healthy'
                  END AS "healthStatus",
                  COALESCE(oc.cnt, '0') AS "openCaseCount",
                  NULLIF(TRIM(COALESCE(u."first_name", '') || ' ' || COALESCE(u."last_name", '')), '') AS "ownerName"
           FROM "farms" f
           LEFT JOIN "users" u ON u.id = f."farmer_id"
           LEFT JOIN LATERAL (
             SELECT cc.*
             FROM "crop_cycles" cc
             WHERE cc."farm_id" = f.id AND cc."status" = 'active'
             ORDER BY cc."planting_date" DESC, cc."created_at" DESC
             LIMIT 1
           ) cc ON TRUE
           LEFT JOIN latest_obs lo ON lo."crop_cycle_id" = cc.id AND lo.rn = 1
           LEFT JOIN open_counts oc ON oc.farm_id = f.id
           WHERE ${bw.whereSql}`,
          ...bw.params,
        );

        const farmsWithoutLocationRow = await prisma.$queryRawUnsafe<{ count: string }[]>(
          `SELECT COUNT(*)::text AS count FROM "farms" f
           WHERE (f.latitude IS NULL OR f.longitude IS NULL) AND ${bw.whereSql}`,
          ...bw.params,
        );
        const farmsWithoutLocation = toNumber(farmsWithoutLocationRow[0]?.count);

        const disasters = await prisma.$queryRawUnsafe<{
          id: string; disasterType: string; estimatedLoss: string;
          latitude: string; longitude: string; farmName: string; barangay: string;
        }[]>(
          `SELECT dr.id, dr."disaster_type", dr."estimated_loss"::text AS "estimatedLoss",
                  f.latitude::text AS "latitude", f.longitude::text AS "longitude",
                  f.name AS "farmName", f."barangay" AS "barangay"
           FROM "disaster_reports" dr
           JOIN "farms" f ON dr."farm_id" = f.id
           WHERE f.latitude IS NOT NULL AND f.longitude IS NOT NULL
             AND ${bw.whereSql}`,
          ...bw.params,
        );

        const features = farms.map((f) => {
          const hasGps = f.latitude != null && f.longitude != null
            && f.latitude !== "" && f.longitude !== "";
          return {
            type: "Feature" as const,
            properties: {
              id: f.id, name: f.name, barangay: f.barangay, municipality: f.municipality,
              hectares: toNumber(f.areaHectares), growthStage: f.growthStage,
              healthStatus: f.healthStatus, openCaseCount: toNumber(f.openCaseCount),
              ownerName: f.ownerName ?? null,
              noGps: !hasGps,
            },
            geometry: hasGps
              ? { type: "Point" as const, coordinates: [parseFloat(f.longitude!), parseFloat(f.latitude!)] }
              : null,
          };
        });

        const disasterFeatures = disasters.map((d) => ({
          type: "Feature" as const,
          properties: {
            id: d.id, kind: "disaster", disasterType: d.disasterType,
            estimatedLoss: toNumber(d.estimatedLoss), farmName: d.farmName, barangay: d.barangay,
          },
          geometry: { type: "Point" as const, coordinates: [parseFloat(d.longitude), parseFloat(d.latitude)] },
        }));

        return {
          type: "FeatureCollection",
          features: [...features, ...disasterFeatures],
          farmsWithoutLocation,
        };
      },
      { jitterSec: 20 },
    );

    return sendSuccess(res, 200, { data: { farmsGeo: data } });
  },
);

/** GET /officer/queue */
export const getQueue = asyncHandler(
  async (req: Request, res: Response) => {
    const parse = z
      .object({
        barangay: z.string().optional(),
        limit: z.coerce.number().min(1).max(100).default(20),
        offset: z.coerce.number().min(0).default(0),
        type: z.enum(["case", "observation", "disaster"]).optional(),
        history: z.coerce.boolean().default(false),
      })
      .safeParse(req.query);
    if (!parse.success) {
      throw ApiError.badRequest("Invalid query parameters", parse.error.flatten().fieldErrors);
    }

    const { barangay, limit: limitVal, offset: offsetVal, type, history } = parse.data;
    const cacheKeyStr = cacheKey([
      "queue",
      scopeOf(req),
      barangay ?? "",
      type ?? "",
      history ? "history" : "actionable",
      String(limitVal),
      String(offsetVal),
    ]);

    const data = await getOrSet(
      cacheKeyStr,
      CACHE_TTL_SEC,
      async () => {
        const bgParam = `%${barangay ?? ""}%`;
        const muni = scopeOf(req);

        // Fetch all matching items (unlimited) for correct total + cursor pagination.
        const [cases, observations, disasters] = await Promise.all([
          type !== "observation" && type !== "disaster"
            ? prisma.$queryRawUnsafe<{
                id: string; type: string; severity: string; farmerName: string;
                farmName: string; barangay: string; summary: string;
                createdAt: string; waitingHours: string; status: string;
              }[]>(
                `SELECT er.id AS id, 'case' AS type,
                        COALESCE(o."severity", 'medium') AS severity,
                        u."first_name" || ' ' || u."last_name" AS farmerName,
                        f.name AS farmName, f."barangay" AS barangay,
                        o.title AS summary,
                        er."created_at"::text AS createdAt,
                        (EXTRACT(epoch FROM (now() AT TIME ZONE 'Asia/Manila' - er."created_at")) / 3600)::text AS waitingHours,
                        er.status AS status
                 FROM "expert_requests" er
                 JOIN "observations" o ON er."observation_id" = o.id
                 JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
                 JOIN "farms" f ON cc."farm_id" = f.id
                 JOIN "users" u ON o."farmer_id" = u.id
                 WHERE er.status IN (${history ? "'submitted','under_review','inspected','resolved','rejected'" : "'submitted','under_review','inspected'"})
                   AND ($1::text IS NULL OR f."barangay" ILIKE $2)
                   AND ($3::text = '' OR LOWER(TRIM(f."municipality")) = LOWER($3::text))
                 ORDER BY
                   CASE COALESCE(o."severity", 'medium')
                     WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3
                   END,
                   er."created_at" ASC`,
                barangay ?? null, bgParam, muni,
              )
            : [],
          type !== "case" && type !== "disaster"
            ? prisma.$queryRawUnsafe<{
                id: string; type: string; severity: string; farmerName: string;
                farmName: string; barangay: string; summary: string;
                createdAt: string; waitingHours: string; status: string;
              }[]>(
                `SELECT o.id AS id, 'observation' AS type, o."severity" AS severity,
                        u."first_name" || ' ' || u."last_name" AS farmerName,
                        f.name AS farmName, f."barangay" AS barangay,
                        o.title AS summary,
                        o."created_at"::text AS createdAt,
                        (EXTRACT(epoch FROM (now() AT TIME ZONE 'Asia/Manila' - o."created_at")) / 3600)::text AS waitingHours,
                        'pending' AS status
                 FROM "observations" o
                 JOIN "crop_cycles" cc ON o."crop_cycle_id" = cc.id
                 JOIN "farms" f ON cc."farm_id" = f.id
                 JOIN "users" u ON o."farmer_id" = u.id
                 WHERE o."severity" IN ('high','critical')
                   AND NOT EXISTS (SELECT 1 FROM "expert_requests" er WHERE er."observation_id" = o.id)
                   AND ($1::text IS NULL OR f."barangay" ILIKE $2)
                   AND ($3::text = '' OR LOWER(TRIM(f."municipality")) = LOWER($3::text))
                 ORDER BY
                   CASE o."severity" WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,
                   o."created_at" ASC`,
                barangay ?? null, bgParam, muni,
              )
            : [],
          type !== "case" && type !== "observation"
            ? prisma.$queryRawUnsafe<{
                id: string; type: string; severity: string; farmerName: string;
                farmName: string; barangay: string; summary: string;
                createdAt: string; waitingHours: string; status: string;
              }[]>(
                `SELECT dr.id AS id, 'disaster' AS type,
                        CASE WHEN dr."damage_percentage" >= 50 THEN 'critical'
                             WHEN dr."damage_percentage" >= 25 THEN 'high'
                             WHEN dr."damage_percentage" >= 10 THEN 'medium'
                             ELSE 'low' END AS severity,
                        '' AS farmerName, f.name AS farmName, f."barangay" AS barangay,
                        dr."disaster_type" AS summary,
                        dr."created_at"::text AS createdAt,
                        (EXTRACT(epoch FROM (now() AT TIME ZONE 'Asia/Manila' - dr."created_at")) / 3600)::text AS waitingHours,
                        dr.status AS status
                 FROM "disaster_reports" dr
                 JOIN "farms" f ON dr."farm_id" = f.id
                 WHERE dr.status IN (${history ? "'submitted','under_review','inspected','resolved','rejected'" : "'submitted','under_review','inspected'"})
                   AND ($1::text IS NULL OR f."barangay" ILIKE $2)
                   AND ($3::text = '' OR LOWER(TRIM(f."municipality")) = LOWER($3::text))
                 ORDER BY dr."created_at" ASC`,
                barangay ?? null, bgParam, muni,
              )
            : [],
        ]);

        const all = ([] as Array<{
          id: string; type: string; severity: string; farmerName: string;
          farmName: string; barangay: string; summary: string;
          createdAt: string; waitingHours: number; status: string; severityRank: number;
        }>).concat(
          ...cases.map((c) => ({ ...c, waitingHours: Math.round(toNumber(c.waitingHours)), severityRank: SEVERITY_ORDER[c.severity.toLowerCase()] ?? 99 })),
          ...observations.map((o) => ({ ...o, waitingHours: Math.round(toNumber(o.waitingHours)), severityRank: SEVERITY_ORDER[o.severity.toLowerCase()] ?? 99 })),
          ...disasters.map((d) => ({ ...d, waitingHours: Math.round(toNumber(d.waitingHours)), severityRank: SEVERITY_ORDER[d.severity.toLowerCase()] ?? 99 })),
        );

        all.sort((a, b) => {
          if (a.severityRank !== b.severityRank) return a.severityRank - b.severityRank;
          return b.waitingHours - a.waitingHours;
        });

        const total = all.length;
        const nextCursor = offsetVal + limitVal < total ? offsetVal + limitVal : null;
        const items = all.slice(offsetVal, offsetVal + limitVal).map(({ severityRank, ...rest }) => rest);

        return {
          items,
          total,
          nextCursor,
          limit: limitVal,
          offset: offsetVal,
        };
      },
      { jitterSec: 20 },
    );

    return sendSuccess(res, 200, { data: { queue: data } });
  },
);
