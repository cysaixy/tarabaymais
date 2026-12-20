import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const nearest = vi.hoisted(() => ({
  findNearestBarangay: vi.fn(),
  gpsFillLevel: vi.fn(),
}));
vi.mock("../lib/nearestBarangay", async (importActual) => ({
  ...(await importActual<typeof import("../lib/nearestBarangay")>()),
  ...nearest,
}));

import { useLocationAutofill, type LocationAutofillMessages } from "../hooks/useLocationAutofill";

const messages: LocationAutofillMessages = {
  roughWithTown: (m) => `Bayan: ${m}. Pakipili ang iyong Barangay.`,
  roughNoTown: "Pakipili ang iyong Bayan at Barangay.",
  found: (b, m) => `Barangay ${b}, ${m}. Palitan kung mali.`,
  foundUnknown: "Pakipili na lang ang Bayan at Barangay.",
  noGeolocation: "Walang GPS.",
  gpsFailed: "Hindi makuha.",
};

const PIN = { latitude: 17.65, longitude: 121.68 };

function setup(skipRepeatedPin = false) {
  const setters = {
    setLocation: vi.fn(),
    setMunicipality: vi.fn(),
    setBarangay: vi.fn(),
    setAutoFilled: vi.fn(),
  };
  const view = renderHook(() => useLocationAutofill({ ...setters, messages, skipRepeatedPin }));
  return { ...setters, view };
}

function fakeGps(result: { accuracy: number } | Error | null) {
  const geolocation =
    result === null
      ? undefined
      : {
          getCurrentPosition: (ok: PositionCallback, fail: PositionErrorCallback) =>
            result instanceof Error
              ? fail({ code: 1, message: result.message } as GeolocationPositionError)
              : ok({ coords: { ...PIN, accuracy: result.accuracy } } as GeolocationPosition),
        };
  Object.defineProperty(navigator, "geolocation", { value: geolocation, configurable: true });
}

beforeEach(() => {
  vi.clearAllMocks();
  nearest.findNearestBarangay.mockReturnValue({ municipality: "Tuguegarao City", barangay: "Annafunan" });
});

describe("useLocationAutofill", () => {
  it("a precise GPS fix fills town and barangay and says so", async () => {
    nearest.gpsFillLevel.mockReturnValue("barangay");
    fakeGps({ accuracy: 12 });
    const s = setup();
    await act(() => s.view.result.current.locateMe());

    expect(s.setLocation).toHaveBeenCalledWith(PIN);
    expect(s.setMunicipality).toHaveBeenCalledWith("Tuguegarao City");
    expect(s.setBarangay).toHaveBeenCalledWith("Annafunan");
    expect(s.setAutoFilled).toHaveBeenCalledWith(true);
    expect(toast.success).toHaveBeenCalledWith("Nakuha ang iyong lokasyon.", {
      description: "Barangay Annafunan, Tuguegarao City. Palitan kung mali.",
    });
    expect(s.view.result.current.locating).toBe(false);
  });

  it("a town-level fix fills only the town and asks for the barangay", async () => {
    nearest.gpsFillLevel.mockReturnValue("town");
    fakeGps({ accuracy: 800 });
    const s = setup();
    await act(() => s.view.result.current.locateMe());

    expect(s.setAutoFilled).toHaveBeenCalledWith(false);
    expect(s.setMunicipality).toHaveBeenCalledWith("Tuguegarao City");
    expect(s.setBarangay).toHaveBeenCalledWith("");
    expect(toast.info).toHaveBeenCalledWith("Malabo ang nakuhang lokasyon.", {
      description: "Layo ng posibleng mali: ±800 m. Bayan: Tuguegarao City. Pakipili ang iyong Barangay.",
    });
  });

  it("a very rough fix fills nothing and asks for both", async () => {
    nearest.gpsFillLevel.mockReturnValue("none");
    fakeGps({ accuracy: 9000 });
    const s = setup();
    await act(() => s.view.result.current.locateMe());

    expect(s.setMunicipality).not.toHaveBeenCalled();
    expect(s.setBarangay).not.toHaveBeenCalled();
    expect(toast.info.mock.calls[0]![1].description).toMatch(/Pakipili ang iyong Bayan at Barangay\.$/);
  });

  it("a precise fix far from any known barangay asks the farmer to pick", async () => {
    nearest.gpsFillLevel.mockReturnValue("barangay");
    nearest.findNearestBarangay.mockReturnValue(null);
    fakeGps({ accuracy: 10 });
    const s = setup();
    await act(() => s.view.result.current.locateMe());

    expect(s.setMunicipality).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Nakuha ang iyong lokasyon.", {
      description: "Pakipili na lang ang Bayan at Barangay.",
    });
  });

  it("a map tap fills the fields without a toast", () => {
    const s = setup();
    act(() => s.view.result.current.applyLocation(PIN));

    expect(s.setBarangay).toHaveBeenCalledWith("Annafunan");
    expect(s.setAutoFilled).toHaveBeenCalledWith(true);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("with skipRepeatedPin, the same pin again keeps a hand-corrected barangay until forgetPin", () => {
    const s = setup(true);
    act(() => s.view.result.current.applyLocation(PIN));
    act(() => s.view.result.current.applyLocation(PIN));
    expect(s.setBarangay).toHaveBeenCalledTimes(1);
    expect(s.setLocation).toHaveBeenCalledTimes(2);

    act(() => s.view.result.current.forgetPin());
    act(() => s.view.result.current.applyLocation(PIN));
    expect(s.setBarangay).toHaveBeenCalledTimes(2);
  });

  it("without skipRepeatedPin, the same pin fills the fields each time", () => {
    const s = setup(false);
    act(() => s.view.result.current.applyLocation(PIN));
    act(() => s.view.result.current.applyLocation(PIN));
    expect(s.setBarangay).toHaveBeenCalledTimes(2);
  });

  it("no GPS on the phone shows the screen's message", async () => {
    fakeGps(null);
    const s = setup();
    await act(() => s.view.result.current.locateMe());
    expect(toast.error).toHaveBeenCalledWith("Walang GPS.");
    expect(s.setLocation).not.toHaveBeenCalled();
  });

  it("a GPS error shows the screen's message and stops locating", async () => {
    fakeGps(new Error("denied"));
    const s = setup();
    await act(() => s.view.result.current.locateMe());
    expect(toast.error).toHaveBeenCalledWith("Hindi makuha.");
    expect(s.view.result.current.locating).toBe(false);
  });

  it("returns the same functions on every render", () => {
    const s = setup(true);
    const first = s.view.result.current;
    s.view.rerender();
    expect(s.view.result.current.applyLocation).toBe(first.applyLocation);
    expect(s.view.result.current.locateMe).toBe(first.locateMe);
  });
});
