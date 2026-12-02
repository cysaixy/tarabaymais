import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { BookOpen, Eye, Loader2, RotateCcw, Trash2 } from "lucide-react";
import {
  deleteKnowledgeDocument,
  getKnowledgeDocuments,
  reprocessKnowledgeDocument,
  type KnowledgeDocument,
} from "../../services/knowledge.service";
import { EmptyState } from "../EmptyState";
import { Dialog } from "./Dialog";
import { DocumentProgress } from "./DocumentProgress";
import { DOC_TYPE_LABELS, dateLabel, fileSizeLabel, isInProgress } from "./labels";
import { ReviewDialog } from "./ReviewDialog";
import { buttonDanger, buttonPlain, buttonPrimary } from "./styles";
import { UploadForm } from "./UploadForm";

/** The API allows 300 requests per 15 minutes, so this leaves room for the rest of the page. */
const POLL_MS = 6000;

/** "Kaalaman": officers add documents that Maisy may use, and approve what was read from them. */
export const KnowledgeView: React.FC = () => {
  const [documents, setDocuments] = useState<KnowledgeDocument[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reviewing, setReviewing] = useState<KnowledgeDocument | null>(null);
  const [deleting, setDeleting] = useState<KnowledgeDocument | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      getKnowledgeDocuments().then(
        (list) => {
          setDocuments(list);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Follow the progress only while something is being processed and the page is visible.
  const working = documents?.some((d) => isInProgress(d.status)) ?? false;
  useEffect(() => {
    if (!working) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [working, load]);

  const act = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Hindi natuloy. Subukan muli.");
    }
    await load();
    setBusy(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-5 font-body sm:px-7">
      <header>
        <h1 className="m-0 font-display text-[28px] font-black leading-tight text-uling sm:text-[32px]">Kaalaman</h1>
        <p className="mt-0.5 text-base text-gabi">
          Mga opisyal na dokumentong ginagamit ni Maisy sa pagsagot sa mga magsasaka.
        </p>
      </header>

      <UploadForm
        onUploaded={(uploaded) => setDocuments((list) => [uploaded, ...(list ?? [])])}
      />

      <section
        aria-labelledby="kaalaman-listahan"
        className="flex flex-col gap-4 rounded-3xl border border-guhit bg-white p-5"
      >
        <h2 id="kaalaman-listahan" className="m-0 font-display text-[22px] font-black leading-tight text-uling">
          Mga dokumento
        </h2>

        {failed && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-pula-soft px-3 py-2.5">
            <p className="m-0 text-base font-bold text-pula-dark">Hindi makuha ang mga dokumento.</p>
            <button type="button" onClick={() => void load()} className={buttonPlain}>
              Subukan muli
            </button>
          </div>
        )}
        {documents === null ? (
          !failed && (
            <p className="m-0 flex items-center gap-2 py-8 text-base text-gabi">
              <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" /> Kinukuha ang mga dokumento…
            </p>
          )
        ) : documents.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-12 w-12" />}
            title="Wala pang dokumento"
            message="Magdagdag ng unang dokumento sa itaas."
          />
        ) : (
          // One table: rows become cards on small screens.
          <table className="block w-full text-left md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b-2 border-guhit text-[15px] text-gabi">
                <th scope="col" className="py-2.5 pr-4 font-bold">Dokumento</th>
                <th scope="col" className="py-2.5 pr-4 font-bold">Kalagayan</th>
                <th scope="col" className="py-2.5 font-bold">Gagawin</th>
              </tr>
            </thead>
            <tbody className="flex flex-col gap-3 md:table-row-group">
              {documents.map((d) => (
                <tr
                  key={d.id}
                  className="flex flex-col gap-3 rounded-2xl border border-guhit p-4 md:table-row md:rounded-none md:border-0 md:border-b md:p-0 md:last:border-b-0"
                >
                  <td className="min-w-0 align-top md:w-[38%] md:py-4 md:pr-4">
                    <strong className="block break-words font-display text-lg font-black leading-snug text-uling">
                      {d.title}
                    </strong>
                    <span className="block break-words text-[15px] text-uling">
                      {DOC_TYPE_LABELS[d.docType] ?? d.docType} · {d.sourceAgency}
                    </span>
                    <span className="block break-words text-[15px] text-gabi">
                      {d.fileName} ({fileSizeLabel(d.fileSize)})
                    </span>
                    <span className="block text-[15px] text-gabi">
                      {d.publishedAt && `Inilathala: ${dateLabel(d.publishedAt)} · `}
                      Idinagdag ni {d.uploadedBy.name}, {dateLabel(d.createdAt)}
                    </span>
                    {d.sourceUrl && (
                      <a
                        href={d.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center text-[15px] font-bold text-langit underline"
                      >
                        Buksan ang pinagkunan
                      </a>
                    )}
                  </td>
                  <td className="align-top md:py-4 md:pr-4">
                    <DocumentProgress document={d} />
                    {d.chunkCount > 0 && <p className="m-0 mt-1.5 text-[15px] text-gabi">{d.chunkCount} bahagi</p>}
                  </td>
                  <td className="align-top md:py-4">
                    <div className="flex flex-wrap gap-2">
                      {d.status === "REVIEW" && (
                        <button type="button" onClick={() => setReviewing(d)} className={buttonPrimary}>
                          <Eye aria-hidden="true" className="h-5 w-5" /> Suriin
                        </button>
                      )}
                      {d.status === "ACTIVE" && (
                        <button type="button" onClick={() => setReviewing(d)} className={buttonPlain}>
                          <Eye aria-hidden="true" className="h-5 w-5" /> Tingnan
                        </button>
                      )}
                      {d.status === "FAILED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void act(() => reprocessKnowledgeDocument(d.id), "Ipoproseso muli ang dokumento.")
                          }
                          className={buttonPlain}
                        >
                          <RotateCcw aria-hidden="true" className="h-5 w-5" /> Iproseso muli
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDeleting(d)}
                        aria-label={`Burahin ang ${d.title}`}
                        className={buttonDanger}
                      >
                        <Trash2 aria-hidden="true" className="h-5 w-5" /> Burahin
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {reviewing && (
        <ReviewDialog document={reviewing} onClose={() => setReviewing(null)} onChanged={() => void load()} />
      )}
      {deleting && (
        <Dialog
          title="Burahin ang dokumento?"
          onClose={() => setDeleting(null)}
          footer={
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const { id } = deleting;
                  setDeleting(null);
                  void act(() => deleteKnowledgeDocument(id), "Nabura ang dokumento.");
                }}
                className={buttonDanger}
              >
                Oo, burahin
              </button>
              <button type="button" onClick={() => setDeleting(null)} className={buttonPlain}>
                Huwag na
              </button>
            </div>
          }
        >
          <p className="m-0 break-words text-base text-uling">
            Mabubura ang <strong>{deleting.title}</strong>
            {deleting.status === "ACTIVE" && " at hindi na ito magagamit ni Maisy"}. Hindi na ito maibabalik.
          </p>
        </Dialog>
      )}
    </div>
  );
};
