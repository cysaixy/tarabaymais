import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AnalitikaView, type AnalitikaViewProps } from "../components/analytics";
import type { DisasterReport, ExpertCase } from "../services/case.service";

vi.mock("../services/aiReview.service", () => ({
  getAiAccuracy: vi.fn().mockResolvedValue({
    reviewed: 50,
    confirmed: 42,
    corrected: 8,
    pending: 8,
    accuracy: 84,
    topCorrections: [{ aiSaid: "Corn borer", technicianSaid: "Harabas", count: 3 }],
  }),
  getReviewQueue: vi.fn().mockResolvedValue([]),
  reviewScan: vi.fn(),
}));

const NOW = new Date("2026-12-02T04:00:00Z").getTime();
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();
const farm = (barangay: string) => ({ name: `Sakahan sa ${barangay}`, barangay, municipality: "Tuguegarao City" });

const disaster = (over: Partial<DisasterReport>): DisasterReport => ({
  id: Math.random().toString(36).slice(2),
  farmId: "f",
  disasterType: "Bagyo",
  damagePercentage: 30,
  estimatedLoss: 10000,
  status: "SUBMITTED",
  createdAt: daysAgo(2),
  farm: farm("Pengue-Ruyu"),
  ...over,
});

const expert = (over: Partial<ExpertCase>): ExpertCase => ({
  id: Math.random().toString(36).slice(2),
  observationId: "o",
  status: "UNDER_REVIEW",
  createdAt: daysAgo(3),
  observation: { title: "Harabas", description: "", severity: "high", cropCycle: { farm: farm("Carig Sur") } },
  ...over,
});

const props: AnalitikaViewProps = {
  now: NOW,
  disasters: [
    disaster({ estimatedLoss: 86000 }),
    disaster({ estimatedLoss: 54000, farm: farm("Carig Sur"), status: "RESOLVED" }),
    disaster({ status: "REJECTED", farm: farm("Caggay") }),
  ],
  experts: [expert({}), expert({ status: "ACTION" })],
  farms: [
    { id: "1", name: "A", barangay: "Pengue-Ruyu", municipality: "Tuguegarao City", hectares: 2 },
    { id: "2", name: "B", barangay: "Carig Sur", municipality: "Tuguegarao City", hectares: 3 },
  ],
  scanTrends: [
    { weekStart: "2026-11-23", healthy: 5, flagged: 2 },
    { weekStart: "2026-11-30", healthy: 4, flagged: 3 },
  ],
};

describe("AnalitikaView", () => {
  it("shows the six Analitika sections without day filters", async () => {
    render(<AnalitikaView {...props} />);
    for (const title of [
      "Ulat ng Pinsala Bawat Linggo",
      "Katayuan ng mga Kaso",
      "Pinsala at Tinatayang Lugi ayon sa Barangay",
      "Takbo ng mga Pagsusuri ng AI",
      "Ranggo ng mga Barangay",
      "Gaano Katama ang AI?",
    ]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
    expect(screen.queryByText(/7 araw|30 araw/)).not.toBeInTheDocument();
  });

  it("lists every case status, including rejected ones", () => {
    render(<AnalitikaView {...props} />);
    for (const label of [
      "Bago, hindi pa nabubuksan",
      "Sinusuri",
      "Nainspeksyon na",
      "May aksyon na",
      "Naayos na",
      "Hindi tinanggap",
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it("names the barangays with the most damage and shows AI accuracy", async () => {
    render(<AnalitikaView {...props} />);
    expect(screen.getAllByText("Pengue-Ruyu").length).toBeGreaterThan(0);
    expect(await screen.findByText("42 sa 50")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Suriin ang 8 bagong resulta ng AI" })).toBeEnabled();
  });
});
