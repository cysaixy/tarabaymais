import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, X } from "lucide-react";
import {
  approveKnowledgeDocument,
  getKnowledgeChunks,
  rejectKnowledgeDocument,
  type KnowledgeChunk,
  type KnowledgeDocument,
} from "../../services/knowledge.service";
import { Dialog } from "./Dialog";
import { CROP_STAGE_LABELS } from "./labels";
import { buttonDanger, buttonPlain, buttonPrimary, inputClass } from "./styles";

interface ReviewDialogProps {
  document: KnowledgeDocument;
  onClose: () => void;
  /** Called after an approval or rejection, or when the document had already changed. */
  onChanged: () => void;
}

/** Shows what was read from a document; while it waits for review, the officer decides here. */
export const ReviewDialog: React.FC<ReviewDialogProps> = ({ document, onClose, onChanged }) => {
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const loadPage = useCallback(
    async (page: number) => {
      setLoading(true);
      setFailed(false);
      try {
        const result = await getKnowledgeChunks(document.id, page);
        setChunks((list) => (page === 1 ? result.chunks : [...list, ...result.chunks]));
        setTotal(result.total);
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    },
    [document.id],
  );

  useEffect(() => {
    void loadPage(1);
  }, [loadPage]);

  const decide = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Hindi natuloy. Subukan muli.");
    }
    onChanged();
    onClose();
  };

  const footer =
    document.status !== "REVIEW" ? undefined : rejecting ? (
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void decide(() => rejectKnowledgeDocument(document.id, reason.trim()), "Tinanggihan ang dokumento.");
        }}
      >
        <label htmlFor="kaalaman-dahilan" className="font-display text-base font-extrabold text-uling">
          Bakit tinatanggihan ang dokumento?
        </label>
        <textarea
          id="kaalaman-dahilan"
          autoFocus
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className={`${inputClass} py-2.5`}
        />
        <div className="flex flex-wrap gap-2.5">
          <button type="submit" disabled={busy || reason.trim().length < 3} className={buttonDanger}>
            Tanggihan ang dokumento
          </button>
          <button type="button" disabled={busy} onClick={() => setRejecting(false)} className={buttonPlain}>
            Bumalik
          </button>
        </div>
      </form>
    ) : (
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[15px] text-uling">
          Kapag inaprubahan, gagamitin ito ni Maisy sa pagsagot sa mga magsasaka.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy || chunks.length === 0}
            onClick={() => void decide(() => approveKnowledgeDocument(document.id), "Magagamit na ni Maisy ang dokumento.")}
            className={buttonPrimary}
          >
            <Check aria-hidden="true" className="h-5 w-5" /> Aprubahan
          </button>
          <button type="button" disabled={busy} onClick={() => setRejecting(true)} className={buttonDanger}>
            <X aria-hidden="true" className="h-5 w-5" /> Tanggihan
          </button>
        </div>
      </div>
    );

  return (
    <Dialog title={document.title} onClose={onClose} footer={footer} wide>
      <p className="m-0 mb-4 text-base text-uling">
        Ito ang mga bahaging nakuha sa dokumento{total !== null && ` (${total})`}. Tiyaking tama ang mga sukat, petsa, at
        talaan.
      </p>
      <ol className="m-0 flex list-none flex-col gap-3 p-0">
        {chunks.map((chunk) => (
          <ChunkCard key={chunk.id} chunk={chunk} />
        ))}
      </ol>
      {loading && (
        <p className="m-0 mt-3 flex items-center gap-2 text-base text-gabi">
          <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" /> Kinukuha ang mga bahagi…
        </p>
      )}
      {failed && <p className="m-0 mt-3 text-base font-bold text-pula-dark">Hindi makuha ang mga bahagi.</p>}
      {!loading && (failed || (total !== null && chunks.length < total)) && (
        <button
          type="button"
          onClick={() => void loadPage(Math.floor(chunks.length / 20) + 1)}
          className={`${buttonPlain} mt-3`}
        >
          {failed ? "Subukan muli" : "Magpakita pa"}
        </button>
      )}
    </Dialog>
  );
};

const ChunkCard: React.FC<{ chunk: KnowledgeChunk }> = ({ chunk }) => {
  const { cropStages = [], pests = [], diseases = [], pageStart, pageEnd } = chunk.metadata ?? {};
  const pages = pageStart ? (pageEnd && pageEnd !== pageStart ? `Pahina ${pageStart} hanggang ${pageEnd}` : `Pahina ${pageStart}`) : null;
  const tags: [string, string[]][] = [
    ["Yugto", cropStages.map((s) => CROP_STAGE_LABELS[s] ?? s)],
    ["Peste", pests],
    ["Sakit", diseases],
  ];

  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-guhit p-4">
      <h3 className="m-0 font-display text-lg font-black leading-snug text-uling">{chunk.title}</h3>
      <p className="m-0 text-[15px] text-gabi">{[`Bahagi ${chunk.chunkIndex + 1}`, pages, chunk.section].filter(Boolean).join(" · ")}</p>
      <ChunkText content={chunk.content} />
      {tags.map(([label, values]) =>
        values.length > 0 ? (
          <p key={label} className="m-0 text-[15px] text-uling">
            <strong>{label}:</strong> {values.join(", ")}
          </p>
        ) : null,
      )}
    </li>
  );
};

/** The saved text as it is; lines with " | " are table rows and shown as a table. */
const ChunkText: React.FC<{ content: string }> = ({ content }) => {
  const blocks: { table: boolean; lines: string[] }[] = [];
  for (const line of content.split("\n")) {
    const table = line.includes(" | ");
    const last = blocks.at(-1);
    if (last && last.table === table) last.lines.push(line);
    else blocks.push({ table, lines: [line] });
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-ulap p-3 text-base leading-relaxed text-uling">
      {blocks.map(({ table, lines }, i) =>
        table ? (
          <div key={i} className="overflow-x-auto">
            <table className="border-collapse text-left">
              <tbody>
                {lines.map((line, row) => (
                  <tr key={row}>
                    {line.split(" | ").map((cell, column) => (
                      <td key={column} className="border border-guhit-strong bg-white px-2.5 py-1.5 align-top">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p key={i} className="m-0 whitespace-pre-wrap break-words">
            {lines.join("\n").trim()}
          </p>
        ),
      )}
    </div>
  );
};
