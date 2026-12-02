import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KnowledgeView } from "../components/kaalaman";
import * as service from "../services/knowledge.service";
import type { KnowledgeDocument } from "../services/knowledge.service";

vi.mock("../services/knowledge.service");
vi.mock("../lib/api", () => ({
  ApiError: class extends Error {
    status: number;
    details?: unknown;
    constructor(message: string, status: number, options?: { details?: unknown }) {
      super(message);
      this.status = status;
      this.details = options?.details;
    }
  },
}));
const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: toastError } }));

const doc = (over: Partial<KnowledgeDocument> = {}): KnowledgeDocument => ({
  id: "d1", title: "Gabay sa Mais", sourceAgency: "Kagawaran ng Pagsasaka", docType: "GUIDE",
  sourceUrl: null, publishedAt: "2024-05-01", fileName: "gabay.pdf", fileSize: 2048, status: "REVIEW",
  stage: null, error: null, createdAt: "2026-12-02T01:00:00Z", uploadedBy: { id: "u", name: "Ana Reyes" },
  chunkCount: 2, ...over,
});
const api = vi.mocked(service);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const showing = (...documents: KnowledgeDocument[]) => api.getKnowledgeDocuments.mockResolvedValue(documents);

beforeEach(() => {
  vi.resetAllMocks();
  api.getKnowledgeChunks.mockResolvedValue({
    total: 1,
    chunks: [{
      id: "c1", chunkIndex: 0, title: "Abono", section: "Abono", content: "Unang talata.\n\nYugto | Dami\nV6 | 80 kg/ha",
      metadata: { cropStages: ["PRE_PLANTING"], pests: ["Harabas"], diseases: [], pageStart: 1, pageEnd: 2 },
    }],
  });
});
afterEach(() => vi.useRealTimers());

describe("KnowledgeView list", () => {
  it("shows each document's details and current step", async () => {
    showing(
      doc({ id: "a", title: "Sinusuri", status: "PROCESSING", stage: "CLEANING", chunkCount: 0 }),
      doc({ id: "b", title: "Bago", status: "PENDING", chunkCount: 0 }),
      doc({ id: "c", title: "Sira", status: "FAILED", error: "Sira ang PDF.", chunkCount: 0 }),
      doc({ id: "d", title: "Tapos", status: "ACTIVE" }),
    );
    render(<KnowledgeView />);
    const row = async (title: string) => within((await screen.findByText(title)).closest("tr")!);

    const processing = await row("Sinusuri");
    expect(processing.getByText("Paglilinis").closest("li")).toHaveAttribute("aria-current", "step");
    expect(processing.getByText(/Inilathala: Mayo 1, 2024/)).toBeInTheDocument();
    expect((await row("Bago")).getByText("Naghihintay sa pila")).toBeInTheDocument();
    expect((await row("Sira")).getByText(/Sira ang PDF\./)).toBeInTheDocument();
    expect((await row("Sira")).getByRole("button", { name: "Iproseso muli" })).toBeInTheDocument();
    expect((await row("Tapos")).getByRole("button", { name: "Tingnan" })).toBeInTheDocument();
    expect((await row("Tapos")).queryByRole("button", { name: "Suriin" })).toBeNull();
  });

  it("keeps checking while a document is processed, and stops when it is ready", async () => {
    vi.useFakeTimers();
    showing(doc({ status: "PROCESSING", stage: "EXTRACTING" }));
    render(<KnowledgeView />);
    await act(() => vi.advanceTimersByTimeAsync(0)); // first load
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(api.getKnowledgeDocuments).toHaveBeenCalledTimes(2);
    showing(doc());
    await act(() => vi.advanceTimersByTimeAsync(6000));
    expect(screen.getByRole("button", { name: "Suriin" })).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(api.getKnowledgeDocuments).toHaveBeenCalledTimes(3);
  });

  it("offers a retry when the list cannot be loaded", async () => {
    api.getKnowledgeDocuments.mockRejectedValueOnce(new Error("x"));
    render(<KnowledgeView />);
    showing();
    fireEvent.click(await screen.findByRole("button", { name: "Subukan muli" }));
    expect(await screen.findByText("Wala pang dokumento")).toBeInTheDocument();
  });

  it("deletes only after confirming", async () => {
    showing(doc({ status: "ACTIVE" }));
    render(<KnowledgeView />);
    fireEvent.click(await screen.findByRole("button", { name: /^Burahin ang/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent("hindi na ito magagamit ni Maisy");
    fireEvent.click(button("Huwag na"));
    expect(api.deleteKnowledgeDocument).not.toHaveBeenCalled();
    fireEvent.click(button(/^Burahin ang/));
    fireEvent.click(button("Oo, burahin"));
    await waitFor(() => expect(api.deleteKnowledgeDocument).toHaveBeenCalledWith("d1"));
  });
});

describe("KnowledgeView review", () => {
  const open = async () => {
    showing(doc());
    render(<KnowledgeView />);
    fireEvent.click(await screen.findByRole("button", { name: "Suriin" }));
    await screen.findByText("Unang talata.");
  };

  it("shows the text, tables and labels, and approves", async () => {
    await open();
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("cell", { name: "80 kg/ha" })).toBeInTheDocument();
    expect(dialog.getByText(/Pahina 1 hanggang 2/)).toBeInTheDocument();
    expect(dialog.getByText(/Bago magtanim/)).toBeInTheDocument();
    fireEvent.click(button("Aprubahan"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.approveKnowledgeDocument).toHaveBeenCalledWith("d1");
    expect(api.getKnowledgeDocuments).toHaveBeenCalledTimes(2);
  });

  it("needs a reason to reject", async () => {
    await open();
    fireEvent.click(button("Tanggihan"));
    expect(button("Tanggihan ang dokumento")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Bakit tinatanggihan ang dokumento?"), { target: { value: " Luma na. " } });
    fireEvent.click(button("Tanggihan ang dokumento"));
    await waitFor(() => expect(api.rejectKnowledgeDocument).toHaveBeenCalledWith("d1", "Luma na."));
  });

  it("closes with Escape", async () => {
    await open();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("KnowledgeView upload", () => {
  const choose = (name: string, size = 10) => {
    const file = new File(["x"], name);
    Object.defineProperty(file, "size", { value: size });
    fireEvent.change(document.getElementById("kaalaman-file")!, { target: { files: [file] } });
    return file;
  };
  const fill = () => {
    fireEvent.change(screen.getByLabelText("Pamagat"), { target: { value: "Gabay" } });
    fireEvent.change(screen.getByLabelText("Ahensyang pinagmulan"), { target: { value: "Kagawaran" } });
    fireEvent.change(screen.getByLabelText("Uri ng dokumento"), { target: { value: "GUIDE" } });
  };
  const send = () => fireEvent.click(button("Ipadala ang dokumento"));

  beforeEach(async () => {
    showing();
    render(<KnowledgeView />);
    await screen.findByText("Wala pang dokumento");
  });

  it("checks the form before sending", () => {
    send();
    expect(screen.getByText("Pumili muna ng dokumento.")).toBeInTheDocument();
    expect(screen.getByLabelText("Pamagat")).toHaveAttribute("aria-invalid", "true");
    fill();
    choose("larawan.png");
    send();
    expect(screen.getByText(/PDF, DOCX, TXT, o MD lamang/)).toBeInTheDocument();
    choose("gabay.pdf", 21 * 1024 * 1024);
    send();
    expect(screen.getByText(/Masyadong malaki/)).toBeInTheDocument();
    expect(api.uploadKnowledgeDocument).not.toHaveBeenCalled();
  });

  it("sends the document, lists it and empties the form", async () => {
    api.uploadKnowledgeDocument.mockResolvedValue(doc({ title: "Bagong gabay", status: "PENDING", chunkCount: 0 }));
    fill();
    const file = choose("gabay.pdf");
    send();
    expect(await screen.findByText("Bagong gabay")).toBeInTheDocument();
    expect(api.uploadKnowledgeDocument.mock.calls[0]![0]).toMatchObject({ file, title: "Gabay", docType: "GUIDE" });
    expect(screen.getByLabelText("Pamagat")).toHaveValue("");
  });

  it("shows the server's messages next to the fields and keeps what was typed", async () => {
    const { ApiError } = await import("../lib/api");
    api.uploadKnowledgeDocument.mockRejectedValue(
      new ApiError("Kulang o mali ang impormasyon.", 400, { details: { sourceUrl: ["Mali ang link."] } }),
    );
    fill();
    choose("gabay.pdf");
    send();
    expect(await screen.findByText("Mali ang link.")).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith("Kulang o mali ang impormasyon.");
    expect(screen.getByLabelText("Pamagat")).toHaveValue("Gabay");
  });
});
