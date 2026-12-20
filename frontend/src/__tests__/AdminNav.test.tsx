import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BarChart3, LayoutDashboard, MessageSquare } from "lucide-react";
import { AdminMobileNav, AdminSidebar, type AdminNavItem } from "../components/admin/AdminNav";

type Tab = "BUOD" | "ANALITIKA" | "KONSULTASYON";
const items: AdminNavItem<Tab>[] = [
  { key: "BUOD", label: "Buod", icon: LayoutDashboard },
  { key: "ANALITIKA", label: "Analitika", icon: BarChart3, badge: 0 },
  { key: "KONSULTASYON", label: "Konsultasyon", icon: MessageSquare, badge: 3 },
];

describe("AdminSidebar", () => {
  const renderSidebar = (onSelect = vi.fn(), onLogout = vi.fn()) => {
    render(
      <AdminSidebar
        items={items}
        activeKey="ANALITIKA"
        onSelect={onSelect}
        placeLabel="Bayan ng Tuguegarao City"
        initials="AR"
        name="Ana Reyes"
        roleSubtitle="Teknisyan sa Agrikultura"
        onLogout={onLogout}
      />,
    );
    return screen.getByRole("complementary", { name: "Menu ng admin" });
  };

  it("marks the open tab and shows only counts above zero", () => {
    const sidebar = renderSidebar();
    expect(within(sidebar).getByText("Bayan ng Tuguegarao City")).toBeTruthy();
    expect(within(sidebar).getByText("Analitika").closest("button")!.getAttribute("aria-current")).toBe("page");
    expect(within(sidebar).getByText("Buod").closest("button")!.getAttribute("aria-current")).toBeNull();
    expect(within(sidebar).getByLabelText("3 bago")).toBeTruthy();
    expect(within(sidebar).queryByLabelText("0 bago")).toBeNull();
  });

  it("switches tabs and asks to log out", () => {
    const onSelect = vi.fn();
    const onLogout = vi.fn();
    const sidebar = renderSidebar(onSelect, onLogout);
    fireEvent.click(within(sidebar).getByText("Konsultasyon"));
    expect(onSelect).toHaveBeenCalledWith("KONSULTASYON");
    fireEvent.click(within(sidebar).getByText("Mag-logout"));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});

describe("AdminMobileNav", () => {
  it("shows every tab and switches on tap", () => {
    const onSelect = vi.fn();
    render(<AdminMobileNav items={items} activeKey="BUOD" onSelect={onSelect} />);
    const nav = screen.getByRole("navigation", { name: "Mobile Navigation" });
    expect(within(nav).getAllByRole("button")).toHaveLength(3);
    expect(within(nav).getByText("3")).toBeTruthy();
    fireEvent.click(within(nav).getByText("Analitika"));
    expect(onSelect).toHaveBeenCalledWith("ANALITIKA");
  });
});
