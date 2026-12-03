import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { act, render, screen, fireEvent, within } from "@testing-library/react";
import type { DisasterReport } from "../services/case.service";

const uploadDisasterPhotos = vi.fn();
vi.mock("../services/case.service", () => ({
  uploadDisasterPhotos: (...args: unknown[]) => uploadDisasterPhotos(...args),
}));

import { PinsalaView, type PinsalaViewProps } from "../components/pinsala/PinsalaView";
import { extractHectares } from "../components/pinsala/formatters";
import { sortCases } from "../components/pinsala/caseList";
import type { CaseItem } from "../components/pinsala/types";
import { registeredLocationKey } from "../data/cagayanBarangays";

const report = (
  n: number,
  over: Partial<DisasterReport>,
  barangay = "Centro Norte (Pob.)",
  farmer = { firstName: "Cyrus", lastName: "Ramos", phone: "+639171234567" },
): DisasterReport => ({
  id: `case-${n}`,
  farmId: `farm-${n}`,
  disasterType: "FLOOD",
  damagePercentage: 50,
  status: "SUBMITTED",
  notes: null,
  createdAt: `2026-10-2${n}T10:00:00Z`,
  farm: { name: "Sakahan sa Alcala", barangay, municipality: "Alcala", farmer },
  ...over,
});

const lina = { firstName: "Lina", lastName: "Cruz", phone: "" };
// The server sends the newest report first.
const REPORTS: DisasterReport[] = [
  report(5, { disasterType: "DROUGHT", status: "RESOLVED", notes: "[Naapektuhan: 1.3 ha mula sa 2 ha (65%)]" }),
  report(4, { disasterType: "PEST_OUTBREAK", status: "REJECTED", notes: "[Naapektuhan: 4 ha]", rejectionReason: "Doble" }, "Leonarda", lina),
  report(3, { status: "INSPECTED", notes: "[Naapektuhan: 2.5 ha] lubog sa tubig" }, "Leonarda", lina),
  report(2, { disasterType: "TYPHOON", status: "ACTION", notes: "[Naapektuhan: 2.5 ha]" }),
  report(1, {
    disasterType: "PEST_OUTBREAK",
    notes: "mabilis kumalat ang peste [Petsa ng Kalamidad: 2026-10-19] [Naapektuhan: 1 ha]",
    estimatedLoss: "36000",
  }),
];

const setup = (props: Partial<PinsalaViewProps> = {}) => {
  const onChangeStatus = vi.fn().mockResolvedValue(true);
  const view = render(<PinsalaView disasterReports={REPORTS} onChangeStatus={onChangeStatus} {...props} />);
  return { onChangeStatus, ...view };
};
const tab = (name: RegExp) => screen.getByRole("tab", { name });
const card = () => screen.getByRole("article");
const pickPhoto = (container: HTMLElement) =>
  fireEvent.change(container.querySelector("input[capture]")!, {
    target: { files: [new File(["x"], "bukid.jpg", { type: "image/jpeg" })] },
  });

beforeAll(() => {
  Object.defineProperty(URL, "createObjectURL", { value: () => "blob:bukid", configurable: true });
  Object.defineProperty(URL, "revokeObjectURL", { value: () => undefined, configurable: true });
});
beforeEach(() => {
  uploadDisasterPhotos.mockReset().mockResolvedValue([]);
});

describe("PinsalaView", () => {
  it("counts every status, including reports that were not accepted", () => {
    setup();
    expect(tab(/^Lahat/)).toHaveTextContent("Lahat5");
    expect(tab(/^Bago/)).toHaveTextContent("Bago1");
    expect(tab(/^Nainspeksyon na/)).toHaveTextContent("1");
    expect(tab(/^Naayos na/)).toHaveTextContent("1");
    expect(tab(/^Hindi tinanggap/)).toHaveTextContent("1");
  });

  it("opens the case that was clicked elsewhere, with its full details", () => {
    setup({ initialCaseId: "case-1" });
    expect(within(card()).getByRole("heading", { level: 2, name: "Pagdami ng peste" })).toBeInTheDocument();
    expect(within(card()).getByText("Cyrus Ramos")).toBeInTheDocument();
    expect(within(card()).getByRole("link", { name: "Tawagan si Cyrus Ramos" })).toHaveAttribute("href", "tel:+639171234567");
    expect(within(card()).getByText("mabilis kumalat ang peste")).toBeInTheDocument();
    expect(within(card()).getByText("1 ektarya")).toBeInTheDocument();
    expect(within(card()).getByText("₱36,000")).toBeInTheDocument();
  });

  it("shows only the chosen barangay and keeps the case numbers", () => {
    setup({ selectedLocationKey: registeredLocationKey("Alcala", "Leonarda") });
    expect(tab(/^Lahat/)).toHaveTextContent("Lahat2");
    expect(within(card()).getByText(/^Kaso 3 ·/)).toBeInTheDocument();
  });

  it("leaves rejected reports out of the affected area", () => {
    setup();
    fireEvent.click(tab(/^Lahat/));
    const panel = screen.getByRole("region", { name: "Apektadong taniman" });
    expect(within(panel).getByText("7.3")).toBeInTheDocument(); // 1.3 + 2.5 + 2.5 + 1, without the rejected 4
    expect(within(panel).getByText("sa 4 kaso")).toBeInTheDocument();
  });

  it("offers only the next steps the server accepts", () => {
    setup({ initialCaseId: "case-2" }); // May aksyon na
    expect(within(card()).getByRole("button", { name: "Naayos na" })).toBeInTheDocument();
    expect(within(card()).queryByRole("button", { name: /Hindi tatanggapin/ })).not.toBeInTheDocument();
    fireEvent.click(tab(/^Naayos na/));
    fireEvent.click(screen.getByRole("button", { name: /Buksan ang kaso 5/ }));
    expect(within(card()).queryByText("Susunod na gagawin")).not.toBeInTheDocument();
  });

  it("starts the review, and stays on the same case after the status changes", async () => {
    const { onChangeStatus, rerender } = setup();
    fireEvent.click(tab(/^Bago/));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Simulan ang pagsusuri" }));
    });
    expect(onChangeStatus).toHaveBeenCalledWith("case-1", "UNDER_REVIEW", undefined);
    const next = REPORTS.map((r) => (r.id === "case-1" ? { ...r, status: "UNDER_REVIEW" as const } : r));
    rerender(<PinsalaView disasterReports={next} onChangeStatus={onChangeStatus} />);
    expect(within(card()).getByText(/^Kaso 1 ·/)).toBeInTheDocument();
  });

  it("asks before closing a case for good", async () => {
    const { onChangeStatus } = setup({ initialCaseId: "case-2" });
    fireEvent.click(within(card()).getByRole("button", { name: "Naayos na" }));
    expect(onChangeStatus).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Oo, naayos na" }));
    });
    expect(onChangeStatus).toHaveBeenCalledWith("case-2", "RESOLVED", undefined);
  });

  it("never carries picked photos over to another farmer's case", async () => {
    const { container } = setup({ initialCaseId: "case-3" });
    pickPhoto(container);
    expect(screen.getByAltText("Bagong litrato 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Buksan ang kaso 1:/ }));
    expect(screen.queryByAltText("Bagong litrato 1")).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Simulan ang pagsusuri" }));
    });
    expect(uploadDisasterPhotos).not.toHaveBeenCalled();
  });

  it("does not change the status when the photos fail to upload", async () => {
    uploadDisasterPhotos.mockRejectedValue(new Error("walang signal"));
    const { container, onChangeStatus } = setup({ initialCaseId: "case-3" });
    pickPhoto(container);
    await act(async () => {
      fireEvent.click(within(card()).getByRole("button", { name: "May aksyon na" }));
    });
    expect(uploadDisasterPhotos).toHaveBeenCalledWith("case-3", [expect.any(File)]);
    expect(onChangeStatus).not.toHaveBeenCalled();
    expect(screen.getByAltText("Bagong litrato 1")).toBeInTheDocument();
  });

  it("leaves room for inspection photos when the farmer already sent 3", () => {
    const withPhotos = (n: number) =>
      REPORTS.map((r) => (r.id === "case-3" ? { ...r, photoUrls: Array.from({ length: n }, (_, i) => `/p${i}.jpg`) } : r));
    const { rerender, onChangeStatus } = setup({ initialCaseId: "case-3", disasterReports: withPhotos(3) });
    expect(within(card()).getByText("(hanggang 3)")).toBeInTheDocument();
    expect(within(card()).getByRole("button", { name: "Kumuha" })).toBeInTheDocument();
    rerender(<PinsalaView disasterReports={withPhotos(6)} onChangeStatus={onChangeStatus} initialCaseId="case-3" />);
    expect(within(card()).queryByRole("button", { name: "Kumuha" })).not.toBeInTheDocument();
    expect(within(card()).getByText("Puno na ang mga litrato ng ulat na ito.")).toBeInTheDocument();
  });

  it("needs a reason to turn down a report and to open it again", async () => {
    const { onChangeStatus } = setup({ initialCaseId: "case-1" });
    fireEvent.click(screen.getByRole("button", { name: "Hindi tatanggapin…" }));
    const confirm = screen.getByRole("button", { name: "Huwag tanggapin ang ulat" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Bakit hindi tatanggapin?"), { target: { value: " Doble ang ulat " } });
    await act(async () => {
      fireEvent.click(confirm);
    });
    expect(onChangeStatus).toHaveBeenCalledWith("case-1", "REJECTED", "Doble ang ulat");

    fireEvent.click(tab(/^Hindi tinanggap/));
    fireEvent.click(screen.getByRole("button", { name: /Buksan ang kaso 4/ }));
    fireEvent.click(screen.getByRole("button", { name: "Buksan muli…" }));
    fireEvent.change(screen.getByLabelText("Bakit bubuksan muli?"), { target: { value: "May bagong litrato" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Buksan muli ang kaso" }));
    });
    expect(onChangeStatus).toHaveBeenLastCalledWith("case-4", "UNDER_REVIEW", "May bagong litrato");
  });

  it("searches by barangay and by case number, and can be cleared", () => {
    setup();
    const box = screen.getByRole("searchbox", { name: "Maghanap ng kaso ng pinsala" });
    fireEvent.change(box, { target: { value: "leonarda" } });
    expect(tab(/^Lahat/)).toHaveTextContent("Lahat2");
    fireEvent.change(box, { target: { value: "#1" } });
    expect(within(card()).getByText(/^Kaso 1 ·/)).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "walang ganito" } });
    fireEvent.click(screen.getByRole("button", { name: "Burahin ang hinahanap" }));
    expect(tab(/^Lahat/)).toHaveTextContent("Lahat5");
  });

  it("shows a loading problem instead of an empty list", () => {
    const onRetry = vi.fn();
    setup({ disasterReports: [], error: "Hindi makuha ang pinakabagong mga kaso.", onRetry });
    expect(screen.getByRole("alert")).toHaveTextContent("Hindi makuha");
    expect(screen.queryByText("Wala pang ulat ng pinsala.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Subukan muli" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("shows a skeleton while loading", () => {
    setup({ disasterReports: [], isLoading: true });
    expect(screen.getByRole("status", { name: "Kinukuha ang mga kaso" })).toBeInTheDocument();
  });
});

describe("PinsalaView with many cases", () => {
  const listed = () =>
    within(screen.getByRole("region", { name: "Listahan ng mga kaso" })).queryAllByRole("button", {
      name: /^Buksan ang kaso/,
    });
  const many = Array.from({ length: 45 }, (_, i) =>
    report(1, { id: `m-${i}`, createdAt: new Date(Date.UTC(2026, 9, 1, i)).toISOString() }, i < 30 ? "Leonarda" : "Baybayog"),
  );

  it("opens on the unfinished cases only", () => {
    setup();
    expect(tab(/^Kailangan ng aksyon/)).toHaveAttribute("aria-selected", "true");
    expect(listed()).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /Buksan ang kaso 5/ })).not.toBeInTheDocument();
  });

  it("shows 20 at a time", () => {
    setup({ disasterReports: many });
    expect(listed()).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: "Magpakita pa (25 ang natitira)" }));
    expect(listed()).toHaveLength(40);
    fireEvent.click(tab(/^Bago/)); // a different list starts from the top again
    expect(listed()).toHaveLength(20);
  });

  it("groups the cases by barangay, the busiest first", () => {
    setup({ disasterReports: many });
    fireEvent.click(screen.getByRole("button", { name: "Kada barangay" }));
    expect(listed()).toHaveLength(0);
    const groups = screen.getAllByRole("button", { expanded: false });
    expect(groups[0]).toHaveTextContent("Leonarda, Alcala30 kaso");
    fireEvent.click(groups[1]!);
    expect(listed()).toHaveLength(15);
  });

  it("filters by cause together with the status", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Sanhi ng pinsala"), { target: { value: "Pagdami ng peste" } });
    expect(listed()).toHaveLength(1);
    expect(tab(/^Lahat/)).toHaveTextContent("Lahat2");
  });

  it("finds a closed case from the to-do list", () => {
    setup();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "tagtuyot" } });
    expect(screen.getByText(/pero may 1 sa ibang katayuan/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hanapin sa lahat" }));
    expect(listed()).toHaveLength(1);
  });

  it("keeps a closed case open, then moves on to the next one", async () => {
    const { onChangeStatus, rerender } = setup();
    fireEvent.click(screen.getByRole("button", { name: /Buksan ang kaso 2/ }));
    fireEvent.click(within(card()).getByRole("button", { name: "Naayos na" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Oo, naayos na" }));
    });
    const after = REPORTS.map((r) => (r.id === "case-2" ? { ...r, status: "RESOLVED" as const } : r));
    rerender(<PinsalaView disasterReports={after} onChangeStatus={onChangeStatus} />);
    expect(within(card()).getByText(/^Kaso 2 ·/)).toBeInTheDocument();
    expect(listed()).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Susunod na kaso" }));
    expect(within(card()).getByText(/^Kaso 1 ·/)).toBeInTheDocument();
  });
});

describe("sortCases", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  const item = (caseNo: number, daysAgo: number, damagePercentage: number, rawStatus = "SUBMITTED") =>
    ({ caseNo, damagePercentage, rawStatus, hectares: damagePercentage / 10, createdAt: new Date(now - daysAgo * 86_400_000).toISOString() }) as CaseItem;
  const cases = [
    item(6, 1, 20),
    item(5, 2, 80),
    item(4, 9, 20),
    item(3, 10, 90),
    item(2, 20, 90, "ACTION"),
    item(1, 30, 90, "RESOLVED"),
  ];
  const order = (sort: Parameters<typeof sortCases>[1]) => sortCases(cases, sort, now).map((c) => c.caseNo);

  it("puts heavy damage and long waits first, then cases with action, then closed ones", () => {
    expect(order("urgent")).toEqual([3, 4, 5, 2, 6, 1]);
  });
  it("sorts by age and by area", () => {
    expect(order("newest")).toEqual([6, 5, 4, 3, 2, 1]);
    expect(order("largest")[0]).toBe(1);
  });
});

describe("extractHectares", () => {
  it("uses what the farmer wrote, then the farm size, and never guesses", () => {
    expect(extractHectares("[Naapektuhan: 1.5 ha mula sa 3 ha (50%)]", 50, 10)).toBe(1.5);
    expect(extractHectares(null, 40, "2.5")).toBe(1);
    expect(extractHectares("umulan ng 2 hapon", 40, null)).toBeNull();
    expect(extractHectares(null, 40, null)).toBeNull();
  });
});
