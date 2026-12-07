import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FarmerPageHeader } from "../components/farmer/FarmerPageHeader";

let headerBottom = 200;

beforeEach(() => {
  headerBottom = 200;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () => ({ bottom: headerBottom }) as DOMRect,
  );
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});
afterEach(() => vi.restoreAllMocks());

/** Pretends the page was scrolled so the header bottom sits at `bottom`. */
const scrollTo = (bottom: number) =>
  act(() => {
    headerBottom = bottom;
    window.dispatchEvent(new Event("scroll"));
  });

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/farmer/chat"]}>
      <Routes>
        <Route path="/farmer/chat" element={<FarmerPageHeader title="Maisy" backLabel="Bumalik sa Tahanan" />} />
        <Route path="/farmer" element={<p>Tahanan</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("back bar on long pages", () => {
  it("appears only after the header scrolls away", () => {
    renderPage();
    expect(screen.queryByRole("button", { name: "Itaas" })).toBeNull();
    scrollTo(-50);
    expect(screen.getByRole("button", { name: "Itaas" })).toBeInTheDocument();
    scrollTo(120);
    expect(screen.queryByRole("button", { name: "Itaas" })).toBeNull();
  });

  it("goes back, and jumps to the top", () => {
    renderPage();
    scrollTo(-50);
    fireEvent.click(screen.getByRole("button", { name: "Itaas" }));
    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    const backButtons = screen.getAllByRole("button", { name: "Bumalik sa Tahanan" });
    expect(backButtons).toHaveLength(2);
    fireEvent.click(backButtons[0]!);
    expect(screen.getByText("Tahanan")).toBeInTheDocument();
  });
});
