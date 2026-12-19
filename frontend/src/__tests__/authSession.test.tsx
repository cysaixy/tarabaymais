/**
 * Sign-in session and role guard: AuthProvider + ProtectedRoute together.
 *
 * Covers reopening the app offline while signed in: the cached profile must
 * let the farmer in, and only a real rejection from the server (online) may
 * sign them out. Firebase and the backend are mocked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { DbUserProfile, UserRole } from "../context/authContext";

const firebaseUser = { uid: "uid-ana" };
let signedIn: { uid: string } | null = firebaseUser;

vi.mock("../firebase", () => ({ auth: { get currentUser() { return signedIn; } } }));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (_auth: unknown, callback: (user: unknown) => void) => {
    queueMicrotask(() => callback(signedIn));
    return () => {};
  },
}));

const getMe = vi.fn();
const logOut = vi.fn(async () => {});
vi.mock("../services/auth.service", () => ({
  getMe: () => getMe(),
  logOut: () => logOut(),
}));
vi.mock("../services/sync.service", () => ({ clearOfflineQueue: vi.fn(async () => {}) }));

// Imported after the mocks above.
const { AuthProvider } = await import("../context/AuthProvider");
const { ProtectedRoute } = await import("../routes/ProtectedRoute");
const { ApiError } = await import("../lib/api");

const CACHE_KEY = "tarabaymais.auth-profile.uid-ana";

const profile = (role: UserRole): DbUserProfile => ({
  id: "uid-ana",
  firstName: "Ana",
  lastName: "Santos",
  phone: "+639000000001", // obviously fake
  role,
});

const cacheProfile = (role: UserRole) =>
  localStorage.setItem(CACHE_KEY, JSON.stringify({ uid: "uid-ana", profile: profile(role) }));

const setOnline = (online: boolean) =>
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={["FARMER"]} />}>
            <Route path="/farmer" element={<p>Farmer home</p>} />
          </Route>
          <Route element={<ProtectedRoute allowedRoles={["TECHNICIAN", "OFFICER"]} />}>
            <Route path="/technician" element={<p>Technician home</p>} />
            <Route path="/officer/dashboard" element={<p>Officer home</p>} />
          </Route>
          <Route path="/login" element={<p>Login page</p>} />
          <Route path="/onboarding" element={<p>Onboarding page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  signedIn = firebaseUser;
  localStorage.clear();
  getMe.mockReset();
  logOut.mockClear();
  setOnline(true);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("reopening the app while signed in", () => {
  it("lets a farmer in from the cached profile when offline", async () => {
    cacheProfile("FARMER");
    setOnline(false);
    getMe.mockRejectedValue(new ApiError("Network Error", 0, { isNetworkError: true }));

    renderApp("/farmer");

    expect(await screen.findByText("Farmer home")).toBeInTheDocument();
    await waitFor(() => expect(getMe).toHaveBeenCalled());
    expect(logOut).not.toHaveBeenCalled();
    expect(localStorage.getItem(CACHE_KEY)).not.toBeNull();
  });

  it("keeps the farmer signed in when the server is waking up (502)", async () => {
    cacheProfile("FARMER");
    getMe.mockRejectedValue(new ApiError("Bad Gateway", 502));

    renderApp("/farmer");

    expect(await screen.findByText("Farmer home")).toBeInTheDocument();
    expect(logOut).not.toHaveBeenCalled();
  });

  it("signs out and clears the cache when the server rejects the session online", async () => {
    cacheProfile("FARMER");
    getMe.mockRejectedValue(new ApiError("Unauthorized", 401));

    renderApp("/farmer");

    await waitFor(() => expect(logOut).toHaveBeenCalled());
    expect(localStorage.getItem(CACHE_KEY)).toBeNull();
    expect(await screen.findByText("Onboarding page")).toBeInTheDocument();
  });

  it("signs out a suspended account", async () => {
    cacheProfile("FARMER");
    getMe.mockRejectedValue(
      new ApiError("Naka-suspend ang account na ito.", 403, { details: { code: "ACCOUNT_SUSPENDED" } }),
    );

    renderApp("/farmer");

    await waitFor(() => expect(logOut).toHaveBeenCalled());
    expect(localStorage.getItem(CACHE_KEY)).toBeNull();
  });

  it("does not use a cached profile that belongs to another account", async () => {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ uid: "someone-else", profile: profile("OFFICER") }));
    setOnline(false);
    getMe.mockRejectedValue(new ApiError("Network Error", 0, { isNetworkError: true }));

    renderApp("/officer/dashboard");

    expect(await screen.findByText("Onboarding page")).toBeInTheDocument();
  });
});

describe("role guard", () => {
  it("sends a visitor with no session to the login page", async () => {
    signedIn = null;
    renderApp("/farmer");
    expect(await screen.findByText("Login page")).toBeInTheDocument();
  });

  it.each([
    ["TECHNICIAN", "/farmer", "Technician home"],
    ["OFFICER", "/farmer", "Officer home"],
    ["FARMER", "/officer/dashboard", "Farmer home"],
    ["FARMER", "/technician", "Farmer home"],
  ] as const)("sends a %s who opens %s to their own home", async (role, path, home) => {
    cacheProfile(role);
    getMe.mockResolvedValue(profile(role));
    renderApp(path);
    expect(await screen.findByText(home)).toBeInTheDocument();
  });

  it.each([
    ["TECHNICIAN", "/technician", "Technician home"],
    ["OFFICER", "/officer/dashboard", "Officer home"],
  ] as const)("lets a %s into %s", async (role, path, home) => {
    getMe.mockResolvedValue(profile(role));
    renderApp(path);
    expect(await screen.findByText(home)).toBeInTheDocument();
  });
});
