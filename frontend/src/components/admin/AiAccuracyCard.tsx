import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Pencil, X } from "lucide-react";
import {
  getReviewQueue,
  reviewScan,
  type AiAccuracy,
  type ReviewScan,
} from "../../services/aiReview.service";

interface AiAccuracyCardProps {
  accuracy: AiAccuracy | null;
  isLoading?: boolean;
  /** Called after a technician confirms or corrects a result. */
  onReviewed: () => void;
}

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("fil-PH", { month: "long", day: "numeric" });

/** "Gaano Katama ang AI?" card, with a window for reviewing new AI results. */
export const AiAccuracyCard: React.FC<AiAccuracyCardProps> = ({ accuracy, isLoading, onReviewed }) => {
  const [reviewing, setReviewing] = useState(false);
  const pct = accuracy?.accuracy ?? null;
  const r = 56;
  const circ = 2 * Math.PI * r;

  return (
    <section
      aria-labelledby="tumpak-titulo"
      className="flex min-w-0 flex-col gap-4 rounded-3xl border border-guhit bg-white p-5"
    >
      <div>
        <h2 id="tumpak-titulo" className="m-0 font-display text-[22px] font-black leading-tight text-uling">
          Gaano Katama ang AI?
        </h2>
        <p className="mt-0.5 font-body text-[15px] text-gabi">Batay sa resultang sinuri ng technician</p>
      </div>

      {isLoading ? (
        <div className="h-36 animate-pulse rounded-2xl bg-ulap" />
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <svg
            viewBox="0 0 140 140"
            role="img"
            aria-label={
              pct === null
                ? "Wala pang nasusuring resulta"
                : `${pct} porsiyento ang sinang-ayunan ng technician`
            }
            className="h-[120px] w-[120px] shrink-0"
          >
            <circle cx="70" cy="70" r={r} fill="none" stroke="#EEF2EC" strokeWidth="16" />
            {pct !== null && (
              <circle
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke="#237A41"
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={`${(circ * pct) / 100} ${circ}`}
                transform="rotate(-90 70 70)"
              />
            )}
            <text x="70" y="80" textAnchor="middle" className="font-display" fontSize="30" fontWeight="900" fill="#102117">
              {pct === null ? "—" : `${Math.round(pct)}%`}
            </text>
          </svg>
          <p className="m-0 min-w-[180px] flex-1 font-body text-base leading-normal text-uling">
            {accuracy && accuracy.reviewed > 0 ? (
              <>
                Sinang-ayunan ng technician ang{" "}
                <strong>
                  {accuracy.confirmed} sa {accuracy.reviewed}
                </strong>{" "}
                resultang nasuri. Itinama ang {accuracy.corrected}.
              </>
            ) : (
              "Wala pang nasusuring resulta. Suriin ang ilang resulta ng AI para malaman kung gaano ito katama."
            )}
          </p>
        </div>
      )}

      {accuracy && accuracy.topCorrections.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-2xl bg-ulap p-3.5">
          <h3 className="m-0 font-display text-base font-black text-uling">Madalas itama</h3>
          {accuracy.topCorrections.slice(0, 3).map((c, i) => (
            <p key={i} className="m-0 font-body text-[15px] leading-snug text-uling">
              Sinabi ng AI: <strong>{c.aiSaid || "Walang sakit"}</strong> · Itinama:{" "}
              <strong>{c.technicianSaid || "Hindi tinukoy"}</strong>{" "}
              <span className="text-gabi">({c.count} {c.count === 1 ? "beses" : "na beses"})</span>
            </p>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => setReviewing(true)}
        disabled={!accuracy || accuracy.pending === 0}
        className="min-h-12 self-start rounded-xl bg-palay px-[18px] font-display text-[15px] font-black text-white transition hover:bg-palay-dark disabled:cursor-not-allowed disabled:bg-guhit-strong disabled:text-gabi"
      >
        {accuracy && accuracy.pending > 0
          ? `Suriin ang ${accuracy.pending} bagong resulta ng AI`
          : "Walang bagong resultang susuriin"}
      </button>

      {reviewing && (
        <ReviewDialog
          onClose={() => setReviewing(false)}
          onReviewed={onReviewed}
        />
      )}
    </section>
  );
};

const ReviewDialog: React.FC<{ onClose: () => void; onReviewed: () => void }> = ({ onClose, onReviewed }) => {
  const [scans, setScans] = useState<ReviewScan[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [correction, setCorrection] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    try {
      setScans(await getReviewQueue(30));
    } catch {
      setError("Hindi makuha ang mga resultang susuriin. Subukan muli mamaya.");
    }
  }, []);

  useEffect(() => {
    closeRef.current?.focus();
    void load();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [load, onClose]);

  const submit = async (scan: ReviewScan, corrected?: string) => {
    setBusyId(scan.id);
    try {
      await reviewScan(
        scan.id,
        corrected
          ? { reviewStatus: "CORRECTED", correctedDiagnosis: corrected }
          : { reviewStatus: "CONFIRMED" },
      );
      setScans((list) => (list ?? []).filter((s) => s.id !== scan.id));
      setCorrecting(null);
      setCorrection("");
      toast.success(corrected ? "Naitama ang resulta ng AI." : "Naitala na tama ang AI.");
      onReviewed();
    } catch {
      toast.error("Hindi naitala. Subukan muli.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-uling/40 p-0 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="suri-ai-titulo"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-guhit px-5 py-4">
          <h2 id="suri-ai-titulo" className="m-0 font-display text-xl font-black text-uling">
            Suriin ang mga resulta ng AI
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Isara"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-guhit-strong text-uling hover:bg-ulap"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <p className="font-body text-base text-pula-dark">{error}</p>
          ) : scans === null ? (
            <p className="flex items-center gap-2 font-body text-base text-gabi">
              <Loader2 className="h-4 w-4 animate-spin" /> Kinukuha ang mga resulta…
            </p>
          ) : scans.length === 0 ? (
            <p className="font-body text-base text-gabi">Nasuri na ang lahat ng bagong resulta. Salamat!</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {scans.map((scan) => (
                <li key={scan.id} className="flex flex-col gap-3 rounded-2xl border border-guhit p-3 sm:flex-row">
                  {scan.observation?.imageUrl ? (
                    <img
                      src={scan.observation.imageUrl}
                      alt="Litrato ng dahon na sinuri ng AI"
                      className="h-28 w-full shrink-0 rounded-xl object-cover sm:w-28"
                    />
                  ) : (
                    <div className="flex h-28 w-full shrink-0 items-center justify-center rounded-xl bg-ulap font-body text-sm text-gabi sm:w-28">
                      Walang litrato
                    </div>
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <p className="m-0 font-body text-sm text-gabi">
                      {[scan.farmer ? `${scan.farmer.firstName} ${scan.farmer.lastName}` : null, dateLabel(scan.createdAt)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="m-0 font-body text-base text-uling">
                      Sabi ng AI: <strong>{scan.diagnosis || "Walang nakitang sakit"}</strong>
                    </p>
                    {correcting === scan.id ? (
                      <form
                        className="flex flex-wrap gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (correction.trim()) void submit(scan, correction.trim());
                        }}
                      >
                        <label className="sr-only" htmlFor={`tama-${scan.id}`}>
                          Ang tamang sakit o problema
                        </label>
                        <input
                          id={`tama-${scan.id}`}
                          value={correction}
                          onChange={(e) => setCorrection(e.target.value)}
                          placeholder="Ang tamang sakit o problema"
                          maxLength={255}
                          className="min-h-11 min-w-0 flex-1 rounded-xl border border-guhit-strong px-3 font-body text-base outline-none focus:ring-[3px] focus:ring-mais"
                        />
                        <button
                          type="submit"
                          disabled={!correction.trim() || busyId === scan.id}
                          className="min-h-11 rounded-xl bg-palay px-4 font-display text-[15px] font-black text-white disabled:opacity-60"
                        >
                          I-save
                        </button>
                        <button
                          type="button"
                          onClick={() => setCorrecting(null)}
                          className="min-h-11 rounded-xl border border-guhit-strong px-4 font-display text-[15px] font-extrabold text-uling"
                        >
                          Huwag na
                        </button>
                      </form>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === scan.id}
                          onClick={() => void submit(scan)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-palay px-4 font-display text-[15px] font-black text-white disabled:opacity-60"
                        >
                          <Check className="h-4 w-4" /> Tama ang AI
                        </button>
                        <button
                          type="button"
                          disabled={busyId === scan.id}
                          onClick={() => {
                            setCorrecting(scan.id);
                            setCorrection("");
                          }}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-guhit-strong px-4 font-display text-[15px] font-extrabold text-uling disabled:opacity-60"
                        >
                          <Pencil className="h-4 w-4" /> Itama
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
