import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { MaisyAnswer } from "../components/farmer/MaisyAnswer";
import { previewAnswer } from "../lib/answerReadyNotice";

const source = {
  title: "Pamamahala ng peste",
  source: "DA: Fall Armyworm in Corn",
  passage: "Hand control: farmers can crush visible egg masses by hand. Scout regularly.",
  quotes: ["farmers can crush visible egg masses by hand"],
  pageStart: 1,
  pageEnd: 2,
  year: 2020,
};

const show = (props: React.ComponentProps<typeof MaisyAnswer>) =>
  render(
    <MemoryRouter>
      <MaisyAnswer {...props} />
    </MemoryRouter>,
  );

afterEach(cleanup);

describe("MaisyAnswer", () => {
  it("opens the exact words when the farmer taps a number", async () => {
    show({ text: "- Durugin ang mga itlog [1].", sources: [source], grounding: "FULL" });
    expect(screen.getByText("Batay sa opisyal na gabay")).toBeInTheDocument();
    expect(screen.getByText("DA: Fall Armyworm in Corn · 2020 · pahina 1–2")).toBeInTheDocument();
    expect(screen.queryByText(/crush visible egg masses by hand”/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Tingnan ang sanggunian 1" }));
    expect(screen.getByText(/crush visible egg masses by hand”/)).toBeInTheDocument();
  });

  it("says when the proof is the technician's own advice", async () => {
    const advice = { kind: "TECHNICIAN" as const, title: "Payo ng technician", source: "Tungkol sa: Harabas", passage: "Magpatubig agad.", quotes: ["Magpatubig agad"] };
    show({ text: "Magpatubig na [1].", sources: [advice], grounding: "FULL" });
    expect(screen.getByText("Batay sa payo ng technician")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tingnan ang sanggunian 1" }));
    expect(screen.getByText("Eksaktong sinabi ng technician:")).toBeInTheDocument();
  });

  it("warns and points to a technician when there is no proof", () => {
    show({ text: "Diligan ang tanim.", sources: [], grounding: "NONE" });
    expect(screen.getByText("Walang nahanap na sanggunian")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Magtanong sa technician" })).toHaveAttribute(
      "href",
      "/farmer/expert-request",
    );
  });

  it("shows headings and bold text without the raw symbols", () => {
    const { container } = show({ text: "### 1. Pagsusuri\n* **Suriin ang mais:** Tanungin ang *agricultural technician* sa inyo." });
    expect(container.textContent).not.toMatch(/[#*]/);
    expect(screen.getByText("Suriin ang mais:").tagName).toBe("STRONG");
  });

  it("still shows sources saved before passages were kept", () => {
    show({ text: "Sagot", sources: [{ title: "Lumang gabay", source: "DA" }] });
    expect(screen.getByRole("button", { name: /Lumang gabay/ })).toBeDisabled();
  });

  it("leaves citation numbers out of notifications", () => {
    expect(previewAnswer("Durugin ang itlog [1][2].")).toBe("Durugin ang itlog.");
  });
});
