import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Toaster } from "sonner";
import { describe, expect, it, vi } from "vitest";
import { AuthContext, type AuthContextType } from "../context/authContext";
import UnifiedLoginPage from "../pages/auth/UnifiedLoginPage";

vi.mock("../firebase", () => ({
  auth: { currentUser: null, signOut: vi.fn() },
  getRecaptchaVerifier: vi.fn(),
  clearRecaptchaVerifier: vi.fn(),
}));
vi.mock("../services/auth.service", () => ({
  sendOtp: vi.fn(),
  confirmOtp: vi.fn(),
  getMe: vi.fn(),
  toE164PH: (s: string) => s,
}));

function staff(profileId: string) {
  return {
    user: { uid: "u-2" },
    profile: { id: profileId, role: "TECHNICIAN" },
    role: "TECHNICIAN",
    loading: false,
    logout: vi.fn(),
    refreshProfile: vi.fn(),
  } as unknown as AuthContextType;
}

function page(auth: AuthContextType) {
  return (
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={["/login"]}>
        <Toaster />
        <UnifiedLoginPage />
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe("staff sign-in notice", () => {
  it("shows 'Account ng kawani' once, even when the profile loads again", async () => {
    // The Docker demo showed this notice three times on one technician sign-in:
    // the sign-in step and the page's own check each raise it.
    const { rerender } = render(page(staff("p-2")));
    await act(async () => {
      rerender(page(staff("p-2-refreshed")));
    });
    await act(async () => {
      rerender(page(staff("p-2-refreshed-again")));
    });
    expect(await screen.findByText("Account ng kawani")).toBeInTheDocument();
    expect(screen.getAllByText("Account ng kawani")).toHaveLength(1);
  });
});
