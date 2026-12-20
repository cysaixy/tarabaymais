import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * The Auth emulator (Docker demo) is used only by a "demo" mode build with
 * VITE_FIREBASE_AUTH_EMULATOR_URL set. Any other build must sign in with the
 * real Firebase project, even if the variable is set by mistake.
 */
const connectAuthEmulator = vi.fn();

vi.mock("firebase/app", () => ({ initializeApp: vi.fn(() => ({})) }));
vi.mock("firebase/auth", () => ({
  connectAuthEmulator,
  getAuth: vi.fn(() => ({ kind: "auth" })),
  initializeAuth: vi.fn(() => ({ kind: "auth" })),
  indexedDBLocalPersistence: {},
  browserLocalPersistence: {},
  RecaptchaVerifier: vi.fn(),
}));

async function loadFirebase(mode: string, emulatorUrl?: string) {
  vi.resetModules();
  connectAuthEmulator.mockClear();
  vi.stubEnv("MODE", mode);
  vi.stubEnv("VITE_FIREBASE_AUTH_EMULATOR_URL", emulatorUrl ?? "");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  return import("../firebase");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Firebase Auth emulator", () => {
  it("a demo build with the URL signs in through the emulator", async () => {
    const { auth } = await loadFirebase("demo", "http://localhost:9099");
    expect(connectAuthEmulator).toHaveBeenCalledWith(auth, "http://localhost:9099", { disableWarnings: true });
  });

  it("a production build ignores the URL", async () => {
    await loadFirebase("production", "http://localhost:9099");
    expect(connectAuthEmulator).not.toHaveBeenCalled();
  });

  it("a demo build without the URL uses the real Firebase project", async () => {
    await loadFirebase("demo");
    expect(connectAuthEmulator).not.toHaveBeenCalled();
  });
});
