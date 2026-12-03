import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { AccountRow } from "../services/accounts.service";

const updateAccount = vi.fn();
vi.mock("../services/accounts.service", () => ({
  updateAccount: (...args: unknown[]) => updateAccount(...args),
  setRsbsaVerified: vi.fn(),
}));

import { AccountActions } from "../components/accounts/AccountActions";

const account = (over: Partial<AccountRow>): AccountRow => ({
  id: "u1",
  firstName: "Lina",
  lastName: "Cruz",
  phone: "+639170000001",
  role: "FARMER",
  isActive: true,
  lastActiveAt: "2026-12-01T00:00:00Z",
  createdAt: "2026-08-01T00:00:00Z",
  rsbsaNumber: null,
  farmCount: 1,
  municipality: "Solana",
  barangay: "Basi East",
  ...over,
});
const show = (row: AccountRow) =>
  render(<AccountActions account={row} viewerIsOfficer viewerId="me" onChanged={vi.fn()} />);
const changeRole = (role: string) =>
  fireEvent.change(screen.getByLabelText("Palitan ang uri ng account ni Lina Cruz"), { target: { value: role } });

beforeEach(() => {
  updateAccount.mockReset().mockResolvedValue(undefined);
});

describe("AccountActions", () => {
  it("makes a technician only together with a municipality", async () => {
    show(account({}));
    changeRole("technician");
    const confirm = screen.getByRole("button", { name: "Oo, palitan" });
    expect(confirm).toBeDisabled();
    expect(screen.getByLabelText("Bayan").querySelectorAll("option:not([disabled])")).toHaveLength(29);
    fireEvent.change(screen.getByLabelText("Bayan"), { target: { value: "Aparri" } });
    await act(async () => {
      fireEvent.click(confirm);
    });
    expect(updateAccount).toHaveBeenCalledWith("u1", { role: "technician", municipality: "Aparri" });
  });

  it("makes an officer without a municipality, since officers cover the province", async () => {
    show(account({ role: "TECHNICIAN" }));
    changeRole("officer");
    expect(screen.queryByLabelText("Bayan")).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Oo, palitan" }));
    });
    expect(updateAccount).toHaveBeenCalledWith("u1", { role: "officer" });
  });

  it("asks for a municipality when a technician has none, and cannot clear one", () => {
    show(account({ role: "TECHNICIAN", municipality: null }));
    fireEvent.click(screen.getByRole("button", { name: "Pumili ng bayan" }));
    expect(screen.getByRole("button", { name: "Itala" })).toBeDisabled();
    expect(screen.queryByRole("option", { name: "Buong probinsya" })).not.toBeInTheDocument();
  });

  it("offers no municipality for an officer", () => {
    show(account({ role: "OFFICER", municipality: null }));
    expect(screen.queryByRole("button", { name: "Pumili ng bayan" })).not.toBeInTheDocument();
  });
});
