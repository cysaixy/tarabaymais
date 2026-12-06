import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Pencil, X } from "lucide-react";
import {
  getChatAccuracy,
  getChatReviewQueue,
  reviewChatAnswer,
  type ChatAccuracy,
  type ChatAnswerToReview,
} from "../../services/chatReview.service";
import { MaisyAnswer } from "../farmer/MaisyAnswer";

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("fil-PH", { month: "long", day: "numeric" });

/** "Gaano Katama si Maisy?" — technicians check chat answers; the percentage comes only from those checks. */
export const MaisyAccuracyCard: React.FC = () => {
  const [accuracy, setAccuracy] = useState<ChatAccuracy | null>(null);
  const [loading, setLoading] = useState(true);
  const [reviewing, setReviewing] = useState(false);

  const load = useCallback(
    () =>
      getChatAccuracy().then(
        (a) => {
          setAccuracy(a);
          setLoading(false);
        },
        () => setLoading(false),
      ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const pct = accuracy?.accuracy ?? null;
  const withSources = accuracy?.byGrounding.FULL;
  const withoutSources = accuracy?.byGrounding.NONE;
  const pending = accuracy?.pending ?? 0;

  return (
    <section aria-labelledby="maisy-tumpak" className="flex min-w-0 flex-col gap-4 rounded-3xl border border-guhit bg-white p-5">
      <div>
        <h2 id="maisy-tumpak" className="m-0 font-display text-[22px] font-black leading-tight text-uling">
          Gaano Katama si Maisy?
        </h2>
        <p className="mt-0.5 font-body text-[15px] text-gabi">Batay sa mga sagot sa tanong na sinuri ng technician</p>
      </div>

      {loading ? (
        <div className="h-24 animate-pulse rounded-2xl bg-ulap" />
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <p className="m-0 font-display text-[44px] font-black leading-none text-uling">
            {pct === null ? "—" : `${Math.round(pct)}%`}
          </p>
          <p className="m-0 min-w-[180px] flex-1 font-body text-base leading-normal text-uling">
            {accuracy && accuracy.reviewed > 0 ? (
              <>
                Tama ang <strong>{accuracy.correct} sa {accuracy.reviewed}</strong> sagot na nasuri. May mali sa{" "}
                {accuracy.wrong}.
              </>
            ) : (
              "Wala pang nasusuring sagot. Suriin ang ilang sagot ni Maisy para malaman kung gaano siya katama."
            )}
          </p>
        </div>
      )}

      {accuracy && accuracy.reviewed > 0 && (
        <div className="flex flex-col gap-1 rounded-2xl bg-ulap p-3.5 font-body text-[15px] text-uling">
          {withSources && withSources.reviewed > 0 && (
            <p className="m-0">
              May sanggunian mula sa gabay: <strong>{Math.round(withSources.accuracy ?? 0)}% tama</strong>{" "}
              <span className="text-gabi">({withSources.correct} sa {withSources.reviewed})</span>
            </p>
          )}
          {withoutSources && withoutSources.reviewed > 0 && (
            <p className="m-0">
              Walang sanggunian: <strong>{Math.round(withoutSources.accuracy ?? 0)}% tama</strong>{" "}
              <span className="text-gabi">({withoutSources.correct} sa {withoutSources.reviewed})</span>
            </p>
          )}
          {accuracy.reviewed < accuracy.minimumForFarmers && (
            <p className="m-0 text-gabi">
              Makikita ito ng mga magsasaka kapag {accuracy.minimumForFarmers} na sagot na ang nasuri.
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setReviewing(true)}
        disabled={pending === 0}
        className="min-h-12 self-start rounded-xl bg-palay px-[18px] font-display text-[15px] font-black text-white transition hover:bg-palay-dark disabled:cursor-not-allowed disabled:bg-guhit-strong disabled:text-gabi"
      >
        {pending > 0 ? `Suriin ang ${pending} sagot ni Maisy` : "Walang bagong sagot na susuriin"}
      </button>

      {reviewing && <ReviewAnswersDialog onClose={() => setReviewing(false)} onReviewed={() => void load()} />}
    </section>
  );
};

const ReviewAnswersDialog: React.FC<{ onClose: () => void; onReviewed: () => void }> = ({ onClose, onReviewed }) => {
  const [answers, setAnswers] = useState<ChatAnswerToReview[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    getChatReviewQueue().then(setAnswers, () => setFailed(true));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, []);

  const submit = async (answer: ChatAnswerToReview, correction?: string) => {
    setBusyId(answer.id);
    try {
      await reviewChatAnswer(
        answer.id,
        correction ? { verdict: "WRONG", note: correction } : { verdict: "CORRECT" },
      );
      setAnswers((list) => (list ?? []).filter((a) => a.id !== answer.id));
      setCorrecting(null);
      setNote("");
      toast.success(correction ? "Naitala ang mali. Aabisuhan ang magsasaka." : "Naitala na tama ang sagot.");
      onReviewed();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Hindi naitala. Subukan muli.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-uling/40 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="suri-maisy-titulo"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-guhit px-5 py-4">
          <h2 id="suri-maisy-titulo" className="m-0 font-display text-xl font-black text-uling">
            Suriin ang mga sagot ni Maisy
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Isara"
            className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-guhit-strong text-uling hover:bg-ulap"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto bg-ulap px-5 py-4">
          {failed ? (
            <p className="font-body text-base text-pula-dark">Hindi makuha ang mga sagot. Subukan muli mamaya.</p>
          ) : answers === null ? (
            <p className="flex items-center gap-2 font-body text-base text-gabi">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Kinukuha ang mga sagot…
            </p>
          ) : answers.length === 0 ? (
            <p className="font-body text-base text-gabi">Nasuri na ang lahat ng bagong sagot. Salamat!</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {answers.map((a) => (
                <li key={a.id} className="flex flex-col gap-3 rounded-2xl border border-guhit bg-white p-4">
                  <p className="m-0 font-body text-sm text-gabi">
                    {a.farmer.firstName} {a.farmer.lastName} · {dateLabel(a.createdAt)}
                  </p>
                  <div>
                    <p className="m-0 font-display text-sm font-black text-gabi">Tanong ng magsasaka</p>
                    <p className="m-0 whitespace-pre-line font-body text-base text-uling">
                      {a.question ?? "Hindi makita ang tanong."}
                    </p>
                  </div>
                  <div>
                    <p className="mb-1.5 font-display text-sm font-black text-gabi">Sagot ni Maisy</p>
                    <MaisyAnswer text={a.answer} sources={a.sources} grounding={a.grounding} showHelpLink={false} />
                  </div>
                  {correcting === a.id ? (
                    <form
                      className="flex flex-col gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (note.trim().length >= 5) void submit(a, note.trim());
                      }}
                    >
                      <label htmlFor={`mali-${a.id}`} className="font-display text-base font-extrabold text-uling">
                        Ano ang mali, at ano ang tamang payo?
                      </label>
                      <p className="m-0 font-body text-sm text-gabi">
                        Makikita ito ng magsasaka sa ilalim ng sagot, at aabisuhan siya.
                      </p>
                      <textarea
                        id={`mali-${a.id}`}
                        autoFocus
                        rows={3}
                        maxLength={1000}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        className="w-full rounded-xl border border-guhit-strong px-3 py-2.5 font-body text-base outline-none focus:ring-[3px] focus:ring-mais"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={note.trim().length < 5 || busyId === a.id}
                          className="min-h-12 rounded-xl bg-pula px-4 font-display text-[15px] font-black text-white disabled:opacity-60"
                        >
                          I-save ang pagwawasto
                        </button>
                        <button
                          type="button"
                          onClick={() => setCorrecting(null)}
                          className="min-h-12 rounded-xl border border-guhit-strong bg-white px-4 font-display text-[15px] font-extrabold text-uling"
                        >
                          Huwag na
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => void submit(a)}
                        className="inline-flex min-h-12 items-center gap-1.5 rounded-xl bg-palay px-4 font-display text-[15px] font-black text-white disabled:opacity-60"
                      >
                        <Check className="h-5 w-5" aria-hidden="true" /> Tama
                      </button>
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => {
                          setCorrecting(a.id);
                          setNote("");
                        }}
                        className="inline-flex min-h-12 items-center gap-1.5 rounded-xl border border-guhit-strong bg-white px-4 font-display text-[15px] font-extrabold text-pula-dark disabled:opacity-60"
                      >
                        <Pencil className="h-5 w-5" aria-hidden="true" /> May mali
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
