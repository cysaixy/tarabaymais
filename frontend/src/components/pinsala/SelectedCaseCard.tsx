import React, { useState } from "react";
import { Check, Loader2, MapPin, Phone } from "lucide-react";
import { toast } from "sonner";
import type { CaseItem, CaseStatusTL } from "./types";
import { formatCaseDate, formatHectares, STATUS_CHIP } from "./formatters";
import { InspectionPhotoUpload } from "./InspectionPhotoUpload";
import { uploadDisasterPhotos, type CaseStatus } from "../../services/case.service";
import { formatPhoneDisplay, toInternationalPhone } from "../konsultasyon/phoneUtils";
import { Dialog } from "../kaalaman/Dialog";
import { buttonDanger, buttonPlain, buttonPrimary, inputClass } from "../kaalaman/styles";

/** The farmer's 3 photos plus 3 from the inspection (mirrors backend lib/caseWorkflow.ts). */
const REPORT_PHOTO_LIMIT = 6;

/** Resolves to true when the server accepted the change. */
export type ChangeStatus = (caseId: string, status: CaseStatus, reason?: string) => Promise<boolean>;

export interface SelectedCaseCardProps {
  selectedCase: CaseItem;
  onChangeStatus: ChangeStatus;
  isBusy?: boolean;
}

const STEPS: { key: CaseStatus; label: CaseStatusTL }[] = [
  { key: "SUBMITTED", label: "Bago" },
  { key: "UNDER_REVIEW", label: "Sinusuri" },
  { key: "INSPECTED", label: "Nainspeksyon na" },
  { key: "ACTION", label: "May aksyon na" },
  { key: "RESOLVED", label: "Naayos na" },
];

interface NextStep {
  status: CaseStatus;
  label: string;
}

/** What staff can do next; the server refuses any other move. The first one is the main button. */
const NEXT: Record<CaseStatus, NextStep[]> = {
  SUBMITTED: [
    { status: "UNDER_REVIEW", label: "Simulan ang pagsusuri" },
    { status: "INSPECTED", label: "Nainspeksyon na sa bukid" },
  ],
  UNDER_REVIEW: [{ status: "INSPECTED", label: "Nainspeksyon na sa bukid" }],
  INSPECTED: [
    { status: "ACTION", label: "May aksyon na" },
    { status: "RESOLVED", label: "Naayos na" },
  ],
  ACTION: [{ status: "RESOLVED", label: "Naayos na" }],
  RESOLVED: [],
  REJECTED: [],
};

const HINT: Partial<Record<CaseStatus, string>> = {
  SUBMITTED: "Malalaman ng magsasaka na tinitingnan na ang ulat niya.",
  UNDER_REVIEW: "Puntahan ang sakahan, kumuha ng litrato, saka markahan.",
  INSPECTED: "Markahan kapag may tulong nang ibinigay o inihahanda.",
  ACTION: "Markahan kapag natanggap na ng magsasaka ang tulong.",
};

const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="min-w-0 rounded-2xl bg-ulap px-3.5 py-3">
    <dt className="text-sm text-gabi">{label}</dt>
    <dd className="m-0 break-words font-display text-[17px] font-black leading-snug text-uling">{children}</dd>
  </div>
);

export const SelectedCaseCard: React.FC<SelectedCaseCardProps> = ({
  selectedCase: c,
  onChangeStatus,
  isBusy = false,
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [pickerVersion, setPickerVersion] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  // Rejecting and reopening both need a reason that the farmer can read.
  const [askReason, setAskReason] = useState(false);
  const [reason, setReason] = useState("");

  const busy = isBusy || uploading;
  const steps = NEXT[c.rawStatus] ?? [];
  const stepIndex = STEPS.findIndex((s) => s.key === c.rawStatus);
  const isRejected = c.rawStatus === "REJECTED";
  const canReject = ["SUBMITTED", "UNDER_REVIEW", "INSPECTED"].includes(c.rawStatus);
  const phone = toInternationalPhone(c.phone);

  const moveTo = async (status: CaseStatus) => {
    if (files.length > 0) {
      setUploading(true);
      try {
        await uploadDisasterPhotos(c.id, files);
        setFiles([]);
        setPickerVersion((v) => v + 1);
      } catch (err) {
        // The server says so when the report has no room for more photos.
        const why = err instanceof Error && err.message ? `${err.message} ` : "";
        toast.error("Hindi naipadala ang mga litrato.", {
          description: `${why}Hindi pa binago ang katayuan. Subukan muli, o alisin muna ang mga litrato.`,
        });
        return;
      } finally {
        setUploading(false);
      }
    }
    await onChangeStatus(c.id, status);
  };

  const sendReason = async () => {
    const ok = await onChangeStatus(c.id, isRejected ? "UNDER_REVIEW" : "REJECTED", reason.trim());
    if (ok) {
      setAskReason(false);
      setReason("");
    }
  };

  return (
    <article
      aria-labelledby="napiling-kaso"
      className="flex flex-col gap-4 rounded-3xl border border-guhit bg-white p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-[15px] text-gabi">
            Kaso {c.caseNo} · Iniulat noong {formatCaseDate(c.createdAt)}
          </p>
          <h2
            id="napiling-kaso"
            className="m-0 break-words font-display text-[28px] font-black leading-tight text-uling"
          >
            {c.damageType}
          </h2>
        </div>
        <span className={`rounded-full px-3.5 py-1.5 font-display text-[15px] font-black ${STATUS_CHIP[c.status]}`}>
          {c.status}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 break-words font-display text-lg font-black leading-snug text-uling">{c.farmerName}</p>
          <p className="m-0 flex items-start gap-1.5 text-[15px] text-gabi">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-palay" aria-hidden="true" />
            <span className="min-w-0 break-words">{[c.farmName, c.barangay].filter(Boolean).join(" · ")}</span>
          </p>
        </div>
        {phone ? (
          <a href={`tel:${phone}`} aria-label={`Tawagan si ${c.farmerName}`} className={`${buttonPlain} no-underline`}>
            <Phone className="h-[18px] w-[18px] text-palay" aria-hidden="true" />
            {formatPhoneDisplay(c.phone)}
          </a>
        ) : (
          <span className="text-[15px] text-gabi">Walang numero ng telepono</span>
        )}
      </div>

      <dl className="m-0 grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        <Fact label="Apektadong sukat">{formatHectares(c.hectares)}</Fact>
        <Fact label="Bahagi ng sakahan">{c.damagePercentage === null ? "Hindi alam" : `${c.damagePercentage}%`}</Fact>
        <Fact label="Tinatayang lugi">
          {c.estimatedLoss === null ? "Hindi nakasaad" : `₱${c.estimatedLoss.toLocaleString("en-PH")}`}
        </Fact>
        <Fact label="Petsa ng pinsala">{formatCaseDate(c.eventDate) || "Hindi nakasaad"}</Fact>
      </dl>

      {!isRejected && (
        <ol aria-label="Mga hakbang ng kaso" className="m-0 grid list-none grid-cols-5 gap-1.5 p-0">
          {STEPS.map((step, i) => {
            const done = i < stepIndex || c.rawStatus === "RESOLVED";
            const current = i === stepIndex;
            return (
              <li key={step.key} aria-current={current ? "step" : undefined} className="flex min-w-0 flex-col gap-1.5">
                <span
                  aria-hidden="true"
                  className={`h-2 rounded-full ${done ? "bg-palay" : current ? "bg-mais" : "bg-guhit"}`}
                />
                <span
                  // Five labels do not fit on a phone; the status badge already names the current step.
                  className={`sr-only items-start gap-1 text-sm leading-tight sm:not-sr-only sm:flex ${
                    current ? "font-bold text-uling" : "text-gabi"
                  }`}
                >
                  {done && <Check className="mt-px h-4 w-4 shrink-0 text-palay" aria-label="Tapos" />}
                  <span className="min-w-0 break-words">{step.label}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {c.farmNote && (
        <div className="rounded-2xl bg-ulap px-4 py-3">
          <h3 className="m-0 font-display text-[15px] font-black text-uling">Sabi ng magsasaka</h3>
          <p className="m-0 mt-1 max-h-[30vh] overflow-y-auto whitespace-pre-wrap break-words text-base leading-relaxed text-uling">
            {c.farmNote}
          </p>
        </div>
      )}

      {c.photoUrls.length > 0 && (
        <div>
          <h3 className="m-0 font-display text-[15px] font-black text-uling">Mga litrato ({c.photoUrls.length})</h3>
          <ul className="m-0 mt-2 flex list-none flex-wrap gap-2.5 p-0">
            {c.photoUrls.map((url, i) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Palakihin ang litrato ${i + 1}`}>
                  <img
                    src={url}
                    alt={`Litrato ng pinsala ${i + 1}`}
                    className="h-28 w-28 rounded-2xl border border-guhit-strong object-cover transition hover:opacity-90"
                  />
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {c.verifiedBy && <p className="m-0 text-[15px] text-gabi">Unang sinuri ni {c.verifiedBy}</p>}

      {isRejected && c.rejectionReason && (
        <div className="rounded-2xl bg-pula-soft px-4 py-3">
          <h3 className="m-0 font-display text-[15px] font-black text-pula-dark">Bakit hindi tinanggap</h3>
          <p className="m-0 mt-1 whitespace-pre-wrap break-words text-base text-pula-dark">{c.rejectionReason}</p>
        </div>
      )}

      {steps.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-guhit pt-4">
          <h3 className="m-0 font-display text-[19px] font-black text-uling">Susunod na gagawin</h3>
          <InspectionPhotoUpload
            key={pickerVersion}
            title="Litrato mula sa inspeksyon"
            maxPhotos={Math.max(0, Math.min(3, REPORT_PHOTO_LIMIT - c.photoUrls.length))}
            onFilesChange={setFiles}
            disabled={busy}
          />
          <p className="m-0 text-[15px] text-gabi">{HINT[c.rawStatus]}</p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            {steps.map((step, i) => (
              <button
                key={step.status}
                type="button"
                disabled={busy}
                onClick={() => (step.status === "RESOLVED" ? setConfirmClose(true) : void moveTo(step.status))}
                className={`${i === 0 ? buttonPrimary : buttonPlain} min-h-14 sm:flex-1`}
              >
                {busy && i === 0 && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
                {uploading && i === 0 ? "Ipinapadala ang litrato…" : step.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {(canReject || isRejected) &&
        (askReason ? (
          <div className="flex flex-col gap-2.5 border-t border-guhit pt-4">
            <label htmlFor="dahilan" className="font-display text-base font-black text-uling">
              {isRejected ? "Bakit bubuksan muli?" : "Bakit hindi tatanggapin?"}
            </label>
            <p id="dahilan-paliwanag" className="m-0 text-[15px] text-gabi">
              {isRejected ? "Itatala ito sa kasaysayan ng kaso." : "Mababasa ito ng magsasaka."}
            </p>
            <textarea
              id="dahilan"
              aria-describedby="dahilan-paliwanag"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder={
                isRejected ? "Halimbawa: May bagong litrato ang magsasaka." : "Halimbawa: Dalawang beses naiulat ang pinsala."
              }
              className={`${inputClass} py-2.5`}
            />
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={!reason.trim() || busy}
                onClick={() => void sendReason()}
                className={isRejected ? buttonPrimary : buttonDanger}
              >
                {isRejected ? "Buksan muli ang kaso" : "Huwag tanggapin ang ulat"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAskReason(false);
                  setReason("");
                }}
                className={buttonPlain}
              >
                Huwag na
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAskReason(true)} className={`${isRejected ? buttonPlain : buttonDanger} self-start`}>
            {isRejected ? "Buksan muli…" : "Hindi tatanggapin…"}
          </button>
        ))}

      {confirmClose && (
        <Dialog
          title="Naayos na ba ang kaso?"
          onClose={() => setConfirmClose(false)}
          footer={
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmClose(false);
                  void moveTo("RESOLVED");
                }}
                className={buttonPrimary}
              >
                Oo, naayos na
              </button>
              <button type="button" onClick={() => setConfirmClose(false)} className={buttonPlain}>
                Hindi pa
              </button>
            </div>
          }
        >
          <p className="m-0 text-base text-uling">
            Isasara ang kaso ni <strong>{c.farmerName}</strong> at aabisuhan siya. Hindi na ito mabubuksan muli.
          </p>
        </Dialog>
      )}
    </article>
  );
};
