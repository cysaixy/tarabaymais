import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ScanDiagnosisResult } from "../services/ai.service";

let resolveScan: (value: ScanDiagnosisResult) => void = () => undefined;
const createObservation = vi.fn().mockResolvedValue({ autoEscalatedCase: true });

vi.mock("../services/ai.service", () => ({
  scanPlantHealth: vi.fn(
    () =>
      new Promise<ScanDiagnosisResult>((resolve) => {
        resolveScan = resolve;
      }),
  ),
}));
vi.mock("../services/observation.service", () => ({
  createObservation: (...args: unknown[]) => createObservation(...args),
}));
vi.mock("../services/sync.service", () => ({ getOfflineQueue: vi.fn().mockResolvedValue([]) }));
vi.mock("../hooks/useNetworkStatus", () => ({ useNetworkStatus: () => false }));
vi.mock("../hooks/useFarmContext", () => ({
  useFarmContext: () => ({
    farmName: "Sakahan sa Ugac",
    municipality: "Tuguegarao City",
    barangay: "Ugac Sur",
    cropCycleId: "cycle-1",
    plantingDate: "2026-10-01",
  }),
}));
vi.mock("../context/farmSelectionContext", () => ({
  useFarmSelection: () => ({ selectedCycle: { id: "cycle-1" } }),
}));
vi.mock("../components/FarmCycleSelector", () => ({ FarmCycleSelector: () => null }));

import { FarmerScannerPage } from "../pages/farmer/FarmerScannerPage";

beforeAll(() => {
  Object.defineProperty(URL, "createObjectURL", { value: () => "blob:leaf", configurable: true });
});

describe("FarmerScannerPage (Version B)", () => {
  it("goes from camera to checking to the result, then asks a technician", async () => {
    const { container } = render(
      <MemoryRouter>
        <FarmerScannerPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Suriin ang Pananim" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kuhanan ng litrato at suriin" })).toBeInTheDocument();
    expect(screen.queryByText(/Scanner|AI Chat|History/)).not.toBeInTheDocument();

    const cameraInput = container.querySelector("input[capture]") as HTMLInputElement;
    const file = new File(["leaf"], "leaf.jpg", { type: "image/jpeg" });
    await act(async () => {
      fireEvent.change(cameraInput, { target: { files: [file] } });
    });

    expect(screen.getByRole("heading", { name: "Pagsusuri ng Dahon" })).toBeInTheDocument();
    expect(screen.getByText("Inaalam kung anong sakit")).toBeInTheDocument();

    await act(async () => {
      resolveScan({
        scanId: "scan-1",
        diseaseDetected: "Fall Armyworm",
        diseaseNameFil: "Harabas",
        severity: "MEDIUM",
        confidenceLevel: "MEDIUM",
        description: "May punit at butas sa mga dahon.",
        recommendedAction: "Silipin ang usbong tuwing umaga. Kunin at durugin ang mga uod na makikita.",
        grounded: true,
        sources: [{ title: "Gabay sa harabas", source: "DA Regional Field Office II" }],
        possibleLookalikes: ["corn borer"],
      });
    });

    expect(await screen.findByRole("heading", { name: "Harabas" })).toBeInTheDocument();
    expect(screen.getByText("Fall Armyworm")).toBeInTheDocument();
    expect(screen.getByText("Batay sa gabay ng DA")).toBeInTheDocument();
    expect(screen.getByText("Silipin ang usbong tuwing umaga.")).toBeInTheDocument();
    expect(screen.getByText("Kunin at durugin ang mga uod na makikita.")).toBeInTheDocument();
    expect(screen.getByText("Gabay sa harabas")).toBeInTheDocument();
    expect(screen.getByText("Gabay lamang ito ng AI. Hindi kapalit ng technician.")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Ipasuri sa Technician/ }));
    });
    expect(createObservation).toHaveBeenCalledWith(
      expect.objectContaining({
        cropCycleId: "cycle-1",
        title: "[Hinihinging Tulong sa LGU Technician] Harabas",
        severity: "HIGH",
        scanId: "scan-1",
      }),
    );
  });
});

describe("FarmerScannerPage: saving a healthy scan", () => {
  // What the server sends when the scan finds no problem.
  const healthy: ScanDiagnosisResult = {
    scanId: "scan-2",
    diseaseDetected: "None",
    diseaseNameFil: "None",
    severity: "LOW",
    confidenceLevel: "HIGH",
    isCornPlant: true,
    description: "",
    recommendedAction: "",
  };

  async function scanHealthyLeaf() {
    createObservation.mockClear();
    const { container } = render(
      <MemoryRouter>
        <FarmerScannerPage />
      </MemoryRouter>,
    );
    const cameraInput = container.querySelector("input[capture]") as HTMLInputElement;
    await act(async () => {
      fireEvent.change(cameraInput, { target: { files: [new File(["leaf"], "leaf.jpg", { type: "image/jpeg" })] } });
    });
    await act(async () => resolveScan(healthy));
    expect(await screen.findByRole("heading", { name: "Malusog ang mais" })).toBeInTheDocument();
  }

  it("titles it Malusog ang mais, not None", async () => {
    await scanHealthyLeaf();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Itala" }));
    });
    expect(createObservation).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Malusog ang mais", severity: "LOW", scanId: "scan-2" }),
    );
  });

  it("keeps the technician tag when the farmer asks for a check", async () => {
    await scanHealthyLeaf();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Ipasuri sa Technician/ }));
    });
    expect(createObservation).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "[Hinihinging Tulong sa LGU Technician] Malusog ang mais",
        severity: "HIGH",
      }),
    );
  });
});
