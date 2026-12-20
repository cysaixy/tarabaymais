import { useCallback, useEffect, useState } from "react";
import { getCasePipeline, type DisasterReport, type ExpertCase } from "../services/case.service";
import { getBarangayDistribution, type BarangayDistribution } from "../services/analytics.service";
import {
  getCropStages,
  getFarmsGeo,
  getTopIssues,
  getScanTrends,
  type CropStage,
  type FarmGeoFeatureProperties,
  type TopIssue,
  type ScanTrendPoint,
} from "../services/officerAnalytics.service";
import type { FarmMarkerData } from "../components/dashboard/TechnicianLeafletMap";
import { cagayanBarangays } from "../data/cagayanBarangays";

/**
 * The technician dashboard's data: cases (refreshed every minute while the
 * page is visible), barangay distribution, crop stages, farm map markers and
 * chart data. fetchAnalytics is called by the page when its filters change.
 */
export function useTechnicianDashboardData() {
  // ── Live Pipeline Data from Backend ───────────────────────────────────────
  const [disasterReports, setDisasterReports] = useState<DisasterReport[]>([]);
  const [expertCases, setExpertCases] = useState<ExpertCase[]>([]);
  const [pipelineLoading, setPipelineLoading] = useState(true);
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  // ── Live Analytics & Crop Stages from Backend ─────────────────────────────
  /** Every registered farm in the staff member's area, with or without GPS. */
  const [totalFarms, setTotalFarms] = useState<number | null>(null);
  const [cropStagesData, setCropStagesData] = useState<
    Record<string, CropStage>
  >({});

  // ── Live Barangay Distribution from Backend ───────────────────────────────
  const [barangays, setBarangays] = useState<BarangayDistribution[]>([]);
  const [barangaysLoading, setBarangaysLoading] = useState(true);
  const [barangaysError, setBarangaysError] = useState<string | null>(null);

  // ── Chart data from Officer Analytics endpoints ───────────────────────────
  const [topIssues, setTopIssues] = useState<TopIssue[]>([]);
  const [scanTrends, setScanTrends] = useState<ScanTrendPoint[]>([]);

  // ── Map markers ───────────────────────────────────────────────────────────
  const [farmMarkers, setFarmMarkers] = useState<FarmMarkerData[]>([]);

  // ── Fetch Pipeline Data (Live API) ────────────────────────────────────────
  const fetchPipeline = useCallback(
    async (silent = false) => {
      if (!silent) setPipelineLoading(true);
      try {
        const data = await getCasePipeline();
        setDisasterReports(data.disasterCases ?? []);
        setExpertCases(data.expertCases ?? []);
        setPipelineError(null);
      } catch {
        // Keep the last cases on screen, but say they may be out of date.
        setPipelineError("Hindi makuha ang pinakabagong mga kaso.");
      } finally {
        if (!silent) setPipelineLoading(false);
      }
    },
    [],
  );

  // ── Fetch crop stages, farms, top issues and AI scan trend (Live API) ─────
  // Farms always cover the staff member's whole area (they feed the place
  // filter and the farm search); the other numbers follow the chosen barangay.
  const fetchAnalytics = useCallback(
    async (params: { from: string; to: string; barangay?: string }) => {
      const area = params.barangay ? { barangay: params.barangay } : {};
      const period = { ...area, from: params.from, to: params.to };
      try {
        const stagesRes = await getCropStages(area);
        if (stagesRes?.stages) setCropStagesData(stagesRes.stages);
      } catch {
        /* Non-fatal */
      }

      try {
        const geo = await getFarmsGeo({});
        if (geo?.features) {
          const markers: FarmMarkerData[] = [];
          let farmCount = 0;
          for (const feat of geo.features) {
            if (!("kind" in feat.properties)) {
              farmCount += 1;
              const p = feat.properties as FarmGeoFeatureProperties;
              let lat: number;
              let lng: number;
              if (feat.geometry) {
                lat = feat.geometry.coordinates[1];
                lng = feat.geometry.coordinates[0];
              } else {
                // Match the registered municipality and barangay to their reference point.
                const normalizeName = (s: string) =>
                  s
                    .toLowerCase()
                    .trim()
                    .replace(/\s*\(pob\.?\)\s*/gi, "")
                    .replace(/\s*\(poblacion\)\s*/gi, "")
                    .replace(/\s+/g, " ")
                    .trim();

                const muniLower = p.municipality?.toLowerCase().trim() ?? "";
                const bgyNorm = normalizeName(p.barangay);

                const bc = cagayanBarangays.find(
                  (b) =>
                    normalizeName(b.name) === bgyNorm &&
                    b.municipality.toLowerCase().trim() === muniLower,
                );

                // Do not invent a point elsewhere when this registered location
                // has no matching reference coordinate.
                if (!bc) continue;
                lat = bc.lat;
                lng = bc.lng;
              }
              markers.push({
                id: p.id,
                name: p.name,
                ownerName: p.ownerName ?? null,
                barangay: p.barangay,
                municipality: p.municipality,
                hectares: p.hectares,
                growthStage: p.growthStage,
                healthStatus: p.healthStatus,
                openCases: p.openCaseCount,
                noGps: p.noGps,
                latitude: lat,
                longitude: lng,
              });
            }
          }
          setFarmMarkers(markers);
          setTotalFarms(farmCount);
        }
      } catch {
        /* Non-fatal */
      }

      try {
        const issues = await getTopIssues(period);
        setTopIssues(issues);
      } catch {
        /* Non-fatal */
      }

      try {
        const trends = await getScanTrends(period);
        setScanTrends(trends);
      } catch {
        /* Non-fatal */
      }
    },
    [],
  );

  // ── Fetch Barangay Distribution (Live API) ────────────────────────────────
  const fetchBarangays = useCallback(async () => {
    setBarangaysLoading(true);
    setBarangaysError(null);
    try {
      const list = await getBarangayDistribution();
      setBarangays(list);
    } catch {
      setBarangaysError("Hindi makuha ang distribusyon ng sakahan.");
    } finally {
      setBarangaysLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPipeline();
    fetchBarangays();
  }, [fetchPipeline, fetchBarangays]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) fetchPipeline(true);
    }, 60_000);
    return () => clearInterval(interval);
  }, [fetchPipeline]);

  return {
    disasterReports,
    expertCases,
    pipelineLoading,
    pipelineError,
    totalFarms,
    cropStagesData,
    barangays,
    barangaysLoading,
    barangaysError,
    topIssues,
    scanTrends,
    farmMarkers,
    fetchPipeline,
    fetchAnalytics,
  };
}
