import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MaisyAccuracyCard } from "../components/admin/MaisyAccuracyCard";
import { MaisyAccuracyNote } from "../components/farmer/MaisyAccuracyNote";
import { MaisyAnswer } from "../components/farmer/MaisyAnswer";
import * as service from "../services/chatReview.service";
import type { ChatAccuracy } from "../services/chatReview.service";

vi.mock("../services/chatReview.service");
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const api = vi.mocked(service);

const tally = (reviewed: number, correct: number) => ({
  reviewed,
  correct,
  accuracy: reviewed ? Math.round((correct / reviewed) * 1000) / 10 : null,
});
const accuracy = (reviewed: number, correct: number, pending = 0): ChatAccuracy => ({
  ...tally(reviewed, correct),
  wrong: reviewed - correct,
  pending,
  minimumForFarmers: 10,
  byGrounding: { FULL: tally(reviewed, correct), PARTIAL: tally(0, 0), NONE: tally(0, 0), OLD: tally(0, 0) },
});

beforeEach(() => vi.resetAllMocks());

describe("Maisy's accuracy for farmers", () => {
  it("is hidden until enough answers were checked", async () => {
    api.getChatAccuracy.mockResolvedValue(accuracy(3, 3));
    const { container } = render(<MaisyAccuracyNote />);
    await waitFor(() => expect(api.getChatAccuracy).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the percentage with the real counts", async () => {
    api.getChatAccuracy.mockResolvedValue(accuracy(50, 46));
    render(<MaisyAccuracyNote />);
    expect(await screen.findByText(/92% ng sagot ni Maisy ang tama \(46 sa 50\)/)).toBeInTheDocument();
  });
});

describe("a checked answer", () => {
  const renderAnswer = (review: Parameters<typeof MaisyAnswer>[0]["review"]) =>
    render(
      <MemoryRouter>
        <MaisyAnswer text="Mag-spray agad." grounding="NONE" review={review} />
      </MemoryRouter>,
    );

  it("shows the technician's correction when it was wrong", () => {
    renderAnswer({ status: "CORRECTED", note: "Huwag mag-spray; durugin ang itlog." });
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("may mali ang sagot na ito");
    expect(note).toHaveTextContent("Tamang payo: Huwag mag-spray; durugin ang itlog.");
  });

  it("says when it was found correct, and stays plain when unchecked", () => {
    renderAnswer({ status: "CONFIRMED" });
    expect(screen.getByText("Sinuri ng technician: tama")).toBeInTheDocument();
  });

  it("shows nothing extra when nobody checked it", () => {
    renderAnswer(null);
    expect(screen.queryByText(/Sinuri ng technician/)).toBeNull();
  });
});

describe("technician review card", () => {
  const answer = {
    id: "m1",
    question: "Paano sugpuin ang harabas?",
    answer: "Durugin ang mga itlog. [1]",
    sources: [{ title: "Gabay", source: "DA", passage: "Durugin ang itlog.", quotes: ["Durugin ang itlog."] }],
    grounding: "FULL" as const,
    createdAt: "2026-12-05T01:00:00Z",
    farmer: { firstName: "Juan", lastName: "Cruz" },
  };

  const open = async () => {
    api.getChatAccuracy.mockResolvedValue(accuracy(4, 3, 2));
    api.getChatReviewQueue.mockResolvedValue([answer, { ...answer, id: "m2" }]);
    render(
      <MemoryRouter>
        <MaisyAccuracyCard />
      </MemoryRouter>,
    );
    expect(await screen.findByText("75%")).toBeInTheDocument();
    expect(screen.getByText(/Makikita ito ng mga magsasaka kapag 10/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Suriin ang 2 sagot ni Maisy" }));
    return within(await screen.findByRole("dialog"));
  };

  it("shows the question and the answer with its sources, and records Tama", async () => {
    const dialog = await open();
    expect(dialog.getAllByText("Paano sugpuin ang harabas?")).toHaveLength(2);
    expect(dialog.queryByText("Magtanong sa technician")).toBeNull();
    fireEvent.click(dialog.getAllByRole("button", { name: "Tama" })[0]!);
    await waitFor(() => expect(api.reviewChatAnswer).toHaveBeenCalledWith("m1", { verdict: "CORRECT" }));
    await waitFor(() => expect(dialog.getAllByRole("button", { name: "Tama" })).toHaveLength(1));
  });

  it("needs a correction before marking an answer wrong", async () => {
    const dialog = await open();
    fireEvent.click(dialog.getAllByRole("button", { name: "May mali" })[0]!);
    const save = dialog.getByRole("button", { name: "I-save ang pagwawasto" });
    expect(save).toBeDisabled();
    fireEvent.change(dialog.getByLabelText("Ano ang mali, at ano ang tamang payo?"), {
      target: { value: " Huwag mag-spray ng kemikal. " },
    });
    fireEvent.click(save);
    await waitFor(() =>
      expect(api.reviewChatAnswer).toHaveBeenCalledWith("m1", { verdict: "WRONG", note: "Huwag mag-spray ng kemikal." }),
    );
  });
});
