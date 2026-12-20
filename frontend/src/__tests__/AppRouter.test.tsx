import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextType } from "../context/authContext";
import { AppRouter } from "../routes/AppRouter";

// Stand-ins for the real screens: this test is about how the router loads them.
vi.mock("../pages/auth/UnifiedLoginPage", () => ({ default: () => <h1>Login screen</h1> }));
vi.mock("../pages/auth/FarmerOnboardingPage", () => ({ default: () => <h1>Onboarding screen</h1> }));

const signedOut = {
  user: null,
  profile: null,
  role: null,
  loading: false,
  logout: vi.fn(),
  refreshProfile: vi.fn(),
} as unknown as AuthContextType;

// Signed in with Firebase but not registered yet (no profile from the backend).
const signedInNoProfile = {
  ...signedOut,
  user: { uid: "u-1" },
} as unknown as AuthContextType;

function openAt(path: string, auth: AuthContextType = signedOut) {
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <AppRouter />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("AppRouter screen loading", () => {
  it("shows the session splash while a screen's code loads, then the screen", async () => {
    openAt("/login");
    expect(screen.getByText("Kinukuha ang sesyon...")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Login screen" })).toBeInTheDocument();
    expect(screen.queryByText("Kinukuha ang sesyon...")).not.toBeInTheDocument();
  });

  it("opens onboarding at its own address", async () => {
    openAt("/onboarding");
    expect(await screen.findByRole("heading", { name: "Onboarding screen" })).toBeInTheDocument();
  });

  it("still sends a signed-out launch at / to the login screen", async () => {
    openAt("/");
    expect(await screen.findByRole("heading", { name: "Login screen" })).toBeInTheDocument();
  });

  it("sends a signed-in launch at / with no profile yet to onboarding", async () => {
    openAt("/", signedInNoProfile);
    expect(await screen.findByRole("heading", { name: "Onboarding screen" })).toBeInTheDocument();
  });

  it("still sends the old /register link to onboarding", async () => {
    openAt("/register");
    expect(await screen.findByRole("heading", { name: "Onboarding screen" })).toBeInTheDocument();
  });
});
