import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getCasePipeline: vi.fn(),
  getBarangayDistribution: vi.fn(),
  getCropStages: vi.fn(),
  getFarmsGeo: vi.fn(),
  getTopIssues: vi.fn(),
  getScanTrends: vi.fn(),
}));
vi.mock("../services/case.service", () => ({ getCasePipeline: api.getCasePipeline }));
vi.mock("../services/analytics.service", () => ({ getBarangayDistribution: api.getBarangayDistribution }));
vi.mock("../services/officerAnalytics.service", () => ({
  getCropStages: api.getCropStages,
  getFarmsGeo: api.getFarmsGeo,
  getTopIssues: api.getTopIssues,
  getScanTrends: api.getScanTrends,
}));

import { cagayanBarangays } from "../data/cagayanBarangays";
import { useTechnicianDashboardData } from "../hooks/useTechnicianDashboardData";

const farm = (id: string, barangay: string, municipality: string) => ({
  id,
  name: `Farm ${id}`,
  barangay,
  municipality,
  hectares: 1,
  growthStage: null,
  healthStatus: "healthy",
  openCaseCount: 0,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.getCasePipeline.mockResolvedValue({ disasterCases: [{ id: "d1" }], expertCases: [{ id: "e1" }] });
  api.getBarangayDistribution.mockResolvedValue([{ barangay: "Centro" }]);
  api.getCropStages.mockResolvedValue({ stages: {} });
  api.getTopIssues.mockResolvedValue([]);
  api.getScanTrends.mockResolvedValue([]);
});

describe("useTechnicianDashboardData", () => {
  it("loads the cases and the barangay list when the page opens", async () => {
    const { result } = renderHook(() => useTechnicianDashboardData());
    await waitFor(() => expect(result.current.pipelineLoading).toBe(false));
    expect(result.current.disasterReports).toEqual([{ id: "d1" }]);
    expect(result.current.expertCases).toEqual([{ id: "e1" }]);
    expect(result.current.pipelineError).toBeNull();
    await waitFor(() => expect(result.current.barangaysLoading).toBe(false));
    expect(result.current.barangays).toEqual([{ barangay: "Centro" }]);
  });

  it("keeps the last cases on screen and says so when a refresh fails", async () => {
    const { result } = renderHook(() => useTechnicianDashboardData());
    await waitFor(() => expect(result.current.pipelineLoading).toBe(false));
    api.getCasePipeline.mockRejectedValueOnce(new Error("offline"));
    await act(() => result.current.fetchPipeline(true));
    expect(result.current.disasterReports).toEqual([{ id: "d1" }]);
    expect(result.current.pipelineError).toBe("Hindi makuha ang pinakabagong mga kaso.");
  });

  it("places farms by GPS, else by their barangay's reference point, and never invents a point", async () => {
    const known = cagayanBarangays[0]!;
    api.getFarmsGeo.mockResolvedValue({
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: farm("gps", "Anywhere", "Somewhere"), geometry: { type: "Point", coordinates: [121.7, 17.6] } },
        { type: "Feature", properties: { ...farm("ref", known.name, known.municipality), noGps: true }, geometry: null },
        { type: "Feature", properties: { ...farm("lost", "No Such Barangay", "No Such Town"), noGps: true }, geometry: null },
        { type: "Feature", properties: { kind: "disaster", id: "x" }, geometry: { type: "Point", coordinates: [0, 0] } },
      ],
    });
    const { result } = renderHook(() => useTechnicianDashboardData());
    await act(() => result.current.fetchAnalytics({ from: "2026-12-01", to: "2026-12-20" }));

    expect(result.current.totalFarms).toBe(3);
    expect(result.current.farmMarkers.map((m) => [m.id, m.latitude, m.longitude])).toEqual([
      ["gps", 17.6, 121.7],
      ["ref", known.lat, known.lng],
    ]);
    expect(api.getTopIssues).toHaveBeenCalledWith({ from: "2026-12-01", to: "2026-12-20" });
  });
});
