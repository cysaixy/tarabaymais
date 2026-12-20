import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ObservationRecord } from "../services/observation.service";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const service = vi.hoisted(() => ({ listObservations: vi.fn() }));
vi.mock("../services/observation.service", () => service);
vi.mock("../context/farmSelectionContext", () => ({
  useFarmSelection: () => ({
    selectedFarm: { id: "farm-1", name: "Bukid sa Annafunan" },
    selectedCycle: { id: "cycle-1", variety: "Yellow corn", plantingDate: "2026-11-02" },
  }),
}));

import FarmerObservationsHistoryPage from "../pages/farmer/FarmerObservationsHistoryPage";

const record = (over: Partial<ObservationRecord>): ObservationRecord => ({
  id: "obs-1",
  cropCycleId: "cycle-1",
  farmerId: "farmer-1",
  title: "",
  description: "",
  severity: "LOW",
  imageUrl: null,
  aiDiagnosis: null,
  createdAt: "2026-12-15T02:00:00.000Z",
  ...over,
});

// Saved the way the scanner saves them: the scan result as aiDiagnosis.
const armyworm = record({
  id: "obs-armyworm",
  title: "Harabas",
  severity: "HIGH",
  aiDiagnosis: {
    diseaseDetected: "Fall Armyworm",
    diseaseNameFil: "Harabas",
    severity: "HIGH",
    confidence: 0.87,
    isCornPlant: true,
  },
});
const healthy = record({
  id: "obs-healthy",
  title: "Scan ng dahon",
  aiDiagnosis: { diseaseDetected: "None", diseaseNameFil: "None", confidence: 0.91, isCornPlant: true },
});
// Written by hand, no scan.
const noted = record({ id: "obs-noted", title: "Naninilaw na dahon", severity: "MEDIUM" });

async function openPage() {
  service.listObservations.mockResolvedValue([armyworm, healthy, noted]);
  render(
    <MemoryRouter>
      <FarmerObservationsHistoryPage />
    </MemoryRouter>,
  );
  await screen.findByText("Naninilaw na dahon");
}

beforeEach(() => vi.clearAllMocks());

describe("FarmerObservationsHistoryPage AI result", () => {
  it("counts the two scanned records as checked (Nasuri)", async () => {
    await openPage();
    const label = screen.getByText("Nasuri", { selector: "p" });
    expect(label.previousElementSibling?.textContent).toBe("2");
    expect(screen.getAllByText(/• Nasuri$/)).toHaveLength(2);
  });

  it("shows the problem a scan found, with how sure the AI was", async () => {
    await openPage();
    fireEvent.click(screen.getByText("Harabas", { selector: "h4" }));
    // The card and the "Detalye" tab both name it; neither says Hindi nasuri.
    expect((await screen.findAllByText("Harabas", { selector: "span" })).length).toBe(2);
    expect(screen.queryByText("Hindi nasuri")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Mga petsa/ }));
    expect(screen.getByText("Gaano katiyak: 87%")).toBeTruthy();
  });

  it("shows a healthy scan as Malusog ang mais, not None", async () => {
    await openPage();
    fireEvent.click(screen.getByText("Scan ng dahon", { selector: "h4" }));
    expect((await screen.findAllByText("Malusog ang mais")).length).toBe(2);
    expect(screen.queryByText("None")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Mga petsa/ }));
    expect(screen.getByText("Gaano katiyak: 91%")).toBeTruthy();
  });

  it("still says Hindi nasuri for a record written without a scan", async () => {
    await openPage();
    fireEvent.click(screen.getByText("Naninilaw na dahon", { selector: "h4" }));
    expect((await screen.findAllByText("Hindi nasuri")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Gaano katiyak/)).toBeNull();
  });
});
