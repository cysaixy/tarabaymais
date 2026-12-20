import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
// jsdom can't draw Leaflet maps; the location button doesn't need one.
vi.mock("react-leaflet", () => ({
  MapContainer: () => <div data-testid="map" />,
  TileLayer: () => null,
  useMap: () => ({}),
}));
vi.mock("../services/farm.service", () => ({ createFarm: vi.fn() }));
vi.mock("../services/sync.service", () => ({ queueOfflineAction: vi.fn() }));
vi.mock("../hooks/useNetworkStatus", () => ({ useNetworkStatus: () => false }));

import AddFarmPage from "../pages/farmer/AddFarmPage";

/** A GPS reading at Annafunan East, Tuguegarao, with the given accuracy in metres. */
function gpsAt(accuracy: number) {
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      getCurrentPosition: (ok: PositionCallback) =>
        ok({ coords: { latitude: 17.6389, longitude: 121.7245, accuracy } } as GeolocationPosition),
    },
  });
}

function renderPage() {
  render(
    <MemoryRouter>
      <AddFarmPage />
    </MemoryRouter>,
  );
  const [municipality, barangay] = screen.getAllByRole("combobox") as HTMLSelectElement[];
  return { municipality: municipality!, barangay: barangay! };
}

beforeEach(() => vi.clearAllMocks());

describe("AddFarmPage location button", () => {
  it("a precise GPS fix fills Munisipyo and Barangay, with this screen's wording", async () => {
    gpsAt(15);
    const fields = renderPage();
    fireEvent.click(screen.getByRole("button", { name: /Gamitin ang aking Lokasyon/ }));

    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(fields.municipality.value).toBe("Tuguegarao City");
    expect(fields.barangay.value).not.toBe("");
    expect(toast.success.mock.calls[0]![1].description).toBe(
      `Brgy. ${fields.barangay.value}, Tuguegarao City. Palitan kung mali.`,
    );
  });

  it("a rough fix fills only the Munisipyo and asks for the Barangay or the pin", async () => {
    gpsAt(800);
    const fields = renderPage();
    fireEvent.click(screen.getByRole("button", { name: /Gamitin ang aking Lokasyon/ }));

    await waitFor(() => expect(toast.info).toHaveBeenCalled());
    expect(fields.municipality.value).toBe("Tuguegarao City");
    expect(fields.barangay.value).toBe("");
    expect(toast.info.mock.calls[0]![1].description).toBe(
      "Layo ng posibleng mali: ±800 m. Munisipyo: Tuguegarao City. Pakipili ang Barangay o ilipat ang pin.",
    );
  });
});
