import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CropCycle, Farm } from "../services/farm.service";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const farms = vi.hoisted(() => ({
  getFarmById: vi.fn(),
  updateFarm: vi.fn(),
  deleteFarm: vi.fn(),
  createCropCycle: vi.fn(),
  listCropCycles: vi.fn(),
  updateCropCycleStatus: vi.fn(),
  deleteCropCycle: vi.fn(),
}));
vi.mock("../services/farm.service", () => farms);
vi.mock("../context/farmSelectionContext", () => ({
  useFarmSelection: () => ({ refresh: vi.fn().mockResolvedValue(undefined) }),
}));

import FarmDetailsPage from "../pages/farmer/FarmDetailsPage";

const cycle = (over: Partial<CropCycle> = {}): CropCycle => ({
  id: "cycle-1",
  farmId: "farm-1",
  cropType: "mais",
  variety: "Yellow corn",
  plantingDate: "2026-11-02",
  areaHectares: "1.5",
  status: "ACTIVE",
  ...over,
});

const farm = (cycles: CropCycle[]): Farm => ({
  id: "farm-1",
  farmerId: "farmer-1",
  name: "Bukid sa Annafunan",
  municipality: "Tuguegarao City",
  barangay: "Annafunan East",
  areaHectares: "2",
  cropCycles: cycles,
});

async function openPage(cycles: CropCycle[] = [cycle()]) {
  farms.getFarmById.mockResolvedValue(farm(cycles));
  render(
    <MemoryRouter initialEntries={["/farmer/farms/farm-1"]}>
      <Routes>
        <Route path="/farmer/farms/:farmId" element={<FarmDetailsPage />} />
        <Route path="/farmer/farms" element={<p>Listahan ng sakahan</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText("Tanggalin ang Sakahan");
}

const openCycle = () => fireEvent.click(screen.getByText("Yellow corn"));

beforeEach(() => {
  vi.clearAllMocks();
  farms.listCropCycles.mockResolvedValue([]);
});

describe("FarmDetailsPage dialogs", () => {
  it("asks before deleting the farm, and lets the farmer back out", async () => {
    await openPage();
    fireEvent.click(screen.getByText("Tanggalin ang Sakahan"));
    expect(screen.getByText("Tanggalin ang sakahan?")).toBeTruthy();
    expect(screen.getByText("Bukid sa Annafunan", { selector: "span" })).toBeTruthy();

    fireEvent.click(screen.getByText("Huwag na"));
    expect(screen.queryByText("Tanggalin ang sakahan?")).toBeNull();
    expect(farms.deleteFarm).not.toHaveBeenCalled();
  });

  it("deletes the farm and goes back to the farm list", async () => {
    farms.deleteFarm.mockResolvedValue({ deletedCropCycles: 1 });
    await openPage();
    fireEvent.click(screen.getByText("Tanggalin ang Sakahan"));
    fireEvent.click(screen.getByText("Oo, tanggalin"));
    expect(await screen.findByText("Listahan ng sakahan")).toBeTruthy();
    expect(farms.deleteFarm).toHaveBeenCalledWith("farm-1");
  });

  it("changes an active crop's status and closes the window", async () => {
    farms.updateCropCycleStatus.mockResolvedValue(undefined);
    await openPage();
    openCycle();
    expect(screen.getByText("Baguhin ang katayuan")).toBeTruthy();
    // Shown on the crop list and again in the window.
    expect(screen.getAllByText("Aktibo")).toHaveLength(2);

    fireEvent.click(screen.getByText("Naani na (Harvested)"));
    await waitFor(() => expect(screen.queryByText("Baguhin ang katayuan")).toBeNull());
    expect(farms.updateCropCycleStatus).toHaveBeenCalledWith("cycle-1", "HARVESTED");
    expect(toast.success).toHaveBeenCalledWith("Nabago na ang pananim!", { description: "Katayuan: Naani na." });
  });

  it("asks before deleting a crop; backing out returns to the status buttons", async () => {
    farms.deleteCropCycle.mockResolvedValue(undefined);
    await openPage();
    openCycle();
    fireEvent.click(screen.getByText("Tanggalin ang Pananim"));
    expect(screen.queryByText("Baguhin ang katayuan")).toBeNull();

    fireEvent.click(screen.getByText("Huwag na"));
    expect(screen.getByText("Baguhin ang katayuan")).toBeTruthy();

    fireEvent.click(screen.getByText("Tanggalin ang Pananim"));
    fireEvent.click(screen.getByText("Oo, tanggalin"));
    await waitFor(() => expect(farms.deleteCropCycle).toHaveBeenCalledWith("cycle-1"));
    await waitFor(() => expect(screen.queryByText("Tanggalin ang Pananim")).toBeNull());
  });

  it("offers only deletion for a crop that is already closed", async () => {
    await openPage([cycle({ status: "HARVESTED" })]);
    openCycle();
    expect(screen.getByText(/Sarado na ang pananim na ito/)).toBeTruthy();
    expect(screen.queryByText("Baguhin ang katayuan")).toBeNull();
    expect(screen.getByText("Tanggalin ang Pananim")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Isara"));
    expect(screen.queryByText(/Sarado na ang pananim na ito/)).toBeNull();
  });
});
