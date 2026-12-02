import React, { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import {
  RefreshCw,
  AlertTriangle,
  Calendar,
  FileText,
  Clock,
  Check,
  Camera,
} from "lucide-react";
import {
  createDisasterReport,
  getCasePipeline,
  uploadDisasterPhotos,
  type DisasterReport,
} from "../../services/case.service";
import { queueOfflineAction } from "../../services/sync.service";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { ApiError } from "../../lib/api";
import { FarmCycleSelector } from "../../components/FarmCycleSelector";
import { caseStatusDisplay, CASE_STATUS_TIMELINE } from "../../lib/caseStatus";
import { useSyncQueue } from "../../hooks/useSyncQueue";
import { QUEUE_UPDATED_EVENT } from "../../lib/offlineQueue";
import { InspectionPhotoUpload } from "../../components/pinsala/InspectionPhotoUpload";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";

/** Suggested loss per hectare (₱) — an estimate only, farmer can override. */
const SUGGESTED_LOSS_PER_HA = 36000;

const EVENT_TYPES = [
  { id: "FLOOD", label: "Baha" },
  { id: "TYPHOON", label: "Bagyo" },
  { id: "DROUGHT", label: "Tagtuyot" },
  { id: "PEST_OUTBREAK", label: "Peste" },
];

export const FarmerDisasterReportPage: React.FC = () => {

  const { selectedFarm } = useFarmSelection();

  // Tab State
  const [activeTab, setActiveTab] = useState<"report" | "status">("report");

  const { pendingCount: queueCount } = useSyncQueue();

  // Form Fields
  const [disasterType, setDisasterType] = useState<string>("FLOOD");
  const [eventDate, setEventDate] = useState<string>(
    () => new Date().toISOString().split("T")[0],
  );
  const [affectedHectares, setAffectedHectares] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  // Editable estimated loss. Seeded from a per-hectare suggestion but the
  // farmer can override it; `lossEdited` stops the suggestion from clobbering
  // a manual value when the hectares change.
  const [estimatedLoss, setEstimatedLoss] = useState<string>("");
  const [lossEdited, setLossEdited] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  // Farmer evidence photos (optional)
  const [evidencePhotos, setEvidencePhotos] = useState<File[]>([]);

  // Pipeline Status List
  const [claimList, setClaimList] = useState<DisasterReport[]>([]);
  const [claimsLoading, setClaimsLoading] = useState(false);
  const [expandedClaimId, setExpandedClaimId] = useState<string | null>(null);

  const refreshClaims = useCallback(async () => {
    if (activeTab !== "status") return;
    setClaimsLoading(true);
    try {
      const res = await getCasePipeline();
      setClaimList(res.disasterCases || []);
    } catch {
      setClaimList([]);
    } finally {
      setClaimsLoading(false);
    }
  }, [activeTab]);

  // Fetch claims when switching to status tab.
  useEffect(() => {
    void refreshClaims();
  }, [refreshClaims]);

  useEffect(() => {
    window.addEventListener(QUEUE_UPDATED_EVENT, refreshClaims);
    return () => window.removeEventListener(QUEUE_UPDATED_EVENT, refreshClaims);
  }, [refreshClaims]);

  // Derived calculations
  const haNum = parseFloat(affectedHectares) || 0;
  const totalHa = selectedFarm ? Number(selectedFarm.areaHectares) : 0;
  const damagePct =
    totalHa > 0
      ? Math.min(100, Math.max(1, Math.round((haNum / totalHa) * 100)))
      : 0;
  const suggestedLoss = Math.round(haNum * SUGGESTED_LOSS_PER_HA);
  const estimatedLossPhp = Math.round(Number(estimatedLoss) || 0);

  // Keep the suggestion in sync with hectares until the farmer edits it.
  useEffect(() => {
    if (!lossEdited) {
      setEstimatedLoss(haNum > 0 ? String(suggestedLoss) : "");
    }
  }, [haNum, suggestedLoss, lossEdited]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!affectedHectares || haNum <= 0) {
      toast.error("Pakilagay ang tantiya na naapektuhang sukat sa ektarya.");
      return;
    }
    if (!description.trim()) {
      toast.error("Pakilarawan ang uri ng pinsala.");
      return;
    }

    const farmId = selectedFarm?.id ?? "";
    if (!farmId) {
      toast.error("Walang napiling sakahan.", {
        description: "Pumili ng sakahan sa itaas.",
      });
      return;
    }

    setSubmitting(true);

    const notesWithContext = `${description.trim()}\n\n[Petsa ng Kalamidad: ${eventDate}] [Naapektuhan: ${haNum} ha mula sa ${totalHa} ha (${damagePct}%)]`;

    try {
      const report = await createDisasterReport(farmId, {
        disasterType,
        damagePercentage: damagePct,
        estimatedLoss: estimatedLossPhp,
        notes: notesWithContext,
      });

      // Upload evidence photos if the farmer attached any
      if (evidencePhotos.length > 0 && report?.id) {
        try {
          await uploadDisasterPhotos(report.id, evidencePhotos);
        } catch (uploadErr) {
          console.error("Disaster photo upload error:", uploadErr);
          toast.warning("Naipadala ang ulat pero hindi naisama ang litrato. Tingnan sa Katayuan ng Ulat.");
        }
      }

      setEvidencePhotos([]);

      toast.success("Naipadala na ang ulat ng pinsala!", {
        description:
          "Naipadala na sa tanggapan ng agrikultura ng munisipyo at sa PCIC para masuri at matulungan ka.",
      });

      setActiveTab("status");
      void refreshClaims();
    } catch (err) {
      // Queue connectivity and transient server failures; validation/client
      // errors must be shown directly instead of being retried indefinitely.
      const isNetworkError =
        (err instanceof ApiError && err.isNetworkError) || !navigator.onLine;

      const isTemporaryServerError =
        err instanceof ApiError &&
        (err.status >= 500 || err.status === 408 || err.status === 429);

      if (!isNetworkError && !isTemporaryServerError) {
        console.error("Disaster report submit failed:", err);
        const description =
          err instanceof ApiError
            ? err.message
            : "Nagkaroon ng problema. Tingnan ang isinulat mo at subukan muli.";
        toast.error("Hindi Naisumite ang Ulat", { description });
        setSubmitting(false);
        return;
      }

      try {
        await queueOfflineAction({
          actionType: "CREATE_DISASTER_REPORT",
          displayTitle: `Ulat ng Kalamidad: ${EVENT_TYPES.find((e) => e.id === disasterType)?.label ?? disasterType} (${damagePct}%)`,
          payload: {
            farmId,
            disasterType,
            damagePercentage: damagePct,
            estimatedLoss: estimatedLossPhp,
            notes: notesWithContext,
          },
        });
      } catch (queueError) {
        console.error("Could not save disaster report to offline queue:", queueError);
        toast.error("Hindi na-save ang Ulat", {
          description:
            "Hindi naipadala at hindi rin naitabi sa telepono ang ulat. Pakisubukan muli.",
        });
        return;
      }

      toast.info("Naitabi muna sa telepono", {
        description:
          isNetworkError
            ? "Walang signal ngayon. Itinabi ito sa telepono at ipapadala kapag may signal na."
            : "Hindi pa maipadala ngayon. Nasa telepono ang ulat at ipapadala ito mamaya.",
      });

      setActiveTab("status");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQueueClick = () => {
    toast.info("Mga talang hindi pa naipapadala", {
      description: `May ${queueCount} ulat na nakatabi sa telepono na ipapadala kapag may signal na.`,
    });
  };

  return (
    <div className="min-h-screen w-full bg-ulap pb-10 font-body text-uling">
      {/* Responsive Container: Mobile Viewport (412x917 edge-to-edge) vs Tablet/Desktop Card (md/lg) */}
      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col">
        {/* ========================================================= */}
        {/* 1. TOP HEADER (Deep Emerald #03543f)                      */}
        {/* ========================================================= */}
        <FarmerPageHeader
          eyebrow="Iulat ang pinsala"
          title="Ano ang nangyari sa sakahan?"
          subtitle={`${selectedFarm?.municipality ? `${selectedFarm.municipality}, ` : ""}Cagayan`}
          maisy="storm"
          backLabel="Bumalik sa Tahanan"
          actions={
            queueCount > 0 ? (
              <button
                type="button"
                onClick={handleQueueClick}
                aria-label={`May ${queueCount} talang hindi pa naipapadala`}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-kahel px-3.5 font-display text-sm font-black text-white shadow-md"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                {queueCount} hindi pa naipapadala
              </button>
            ) : undefined
          }
        />

        {/* ========================================================= */}
        {/* 2. TOP SEGMENTED PILL SWITCHER (DALAWANG TAB)             */}
        {/* ========================================================= */}
        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div className="w-full bg-guhit/80 p-1 rounded-2xl flex items-center">
            <button
              type="button"
              onClick={() => setActiveTab("report")}
              className={`flex-1 py-2.5 rounded-xl text-[15px] font-extrabold transition-all cursor-pointer text-center ${
                activeTab === "report"
                  ? "bg-pula-dark text-white shadow-md"
                  : "text-gabi hover:text-uling"
              }`}
            >
              Mag-ulat ng Pinsala
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("status")}
              className={`flex-1 py-2.5 rounded-xl text-[15px] font-extrabold transition-all cursor-pointer text-center ${
                activeTab === "status"
                  ? "bg-pula-dark text-white shadow-md"
                  : "text-gabi hover:text-uling"
              }`}
            >
              Katayuan ng Ulat
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 3. MAIN CARD CONTENT CONTAINER                            */}
        {/* ========================================================= */}
        <main className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto">
          {activeTab === "report" ? (
            <div className="w-full bg-white rounded-3xl p-5 shadow-sm border border-guhit/80 space-y-4">
              {/* Card Header */}
              <div>
                <div className="flex items-center gap-2 text-pula-dark">
                  <AlertTriangle className="w-5 h-5 stroke-[2.4]" />
                  <h2 className="font-display text-base sm:text-lg font-black tracking-tight text-pula-dark">
                    Ulat ng pinsala sa mais
                  </h2>
                </div>
                <p className="text-sm text-gabi font-medium mt-1 leading-snug">
                  Iulat ang pinsala sa mais dahil sa bagyo, baha, tagtuyot o
                  peste. Gagamitin ito para sa seguro ng PCIC at tulong ng pamahalaan.
                </p>
              </div>

              {/* Shared farm selector (farm-only; drives farmId) */}
              <FarmCycleSelector
                farmOnly
                label="Aling sakahan ang naapektuhan?"
              />

              {/* Section 1: Event Type (2x2 Grid) */}
              <div className="space-y-2">
                <label className="block text-sm font-bold text-uling">
                  Uri ng kalamidad
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {EVENT_TYPES.map((evt) => {
                    const isSelected = disasterType === evt.id;
                    return (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => setDisasterType(evt.id)}
                        className={`h-12 rounded-2xl border px-3.5 flex items-center justify-between text-sm font-bold transition active:scale-[0.98] cursor-pointer ${
                          isSelected
                            ? "border-palay bg-pula-soft/70 text-pula-dark shadow-xs"
                            : "border-guhit bg-white hover:bg-ulap text-gabi"
                        }`}
                      >
                        <span>{evt.label}</span>
                        {isSelected && (
                          <div className="w-4 h-4 rounded-full bg-palay text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-3" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Petsa ng Pagkaganap */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-uling">
                  Petsa ng Pagkaganap ng Bagyo/Baha
                </label>
                <div className="relative">
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-2xl border border-guhit-strong bg-white px-3.5 py-3 text-[15px] font-semibold text-uling outline-none transition"
                  />
                  <Calendar className="w-4 h-4 text-gabi/70 absolute right-3.5 top-3.5 pointer-events-none" />
                </div>
              </div>

              {/* Section 3: Affected Area Input & Calculation */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-uling">
                  Tantiya na Naapektuhang Luwang (Ektarya / Hectares)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max={totalHa}
                  value={affectedHectares}
                  onChange={(e) => setAffectedHectares(e.target.value)}
                  placeholder="Halimbawa: 1.5"
                  className="w-full rounded-2xl border border-guhit-strong bg-white px-3.5 py-3 text-sm font-extrabold text-pula-dark outline-none transition"
                />

                {/* Helper Footnote */}
                <div className="flex justify-between items-center text-[13px] text-gabi pt-0.5 font-medium">
                  <span>Kabuuang Sukat: {totalHa || "—"} ha</span>
                  <span className="font-bold text-pula-dark">
                    ~{damagePct}% Pinsala
                  </span>
                </div>
              </div>

              {/* Estimated loss — editable, clearly labeled as an estimate */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-uling">
                  Tinatayang Halaga ng Pinsala (₱) — Estimate lang
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  inputMode="numeric"
                  value={estimatedLoss}
                  onChange={(e) => {
                    setLossEdited(true);
                    setEstimatedLoss(e.target.value);
                  }}
                  placeholder="Halimbawa: 54000"
                  className="w-full rounded-2xl border border-guhit-strong bg-white px-3.5 py-3 text-sm font-extrabold text-pula-dark outline-none transition"
                />
                <p className="text-[13px] font-medium text-gabi">
                  Mungkahi base sa ~₱{SUGGESTED_LOSS_PER_HA.toLocaleString()}/ha
                  ({haNum || 0} ha = ₱{suggestedLoss.toLocaleString()}). Maaari
                  mong baguhin ito ayon sa aktwal na pagkakalkula.
                </p>
              </div>

              {/* Section 4: Description Textarea */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-uling">
                  Paliwanag sa Uri ng Sira (Description)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ilarawan kung ano ang nangyari sa pananim..."
                  className="w-full rounded-2xl border border-guhit-strong bg-white p-3.5 text-sm font-medium text-uling outline-none transition leading-relaxed resize-none"
                />
              </div>

              {/* Section 5: Larawan bilang Patunay (optional) */}
              <div className="space-y-2 bg-pula-soft/60 border border-pula/40 rounded-2xl p-3.5">
                <InspectionPhotoUpload
                  onFilesChange={setEvidencePhotos}
                  disabled={submitting}
                  maxPhotos={3}
                />
                <p className="text-[13px] font-medium text-gabi leading-snug">
                  Hindi kailangan. Maglakip ng hanggang 3 litrato ng nasirang pananim bilang patunay para sa DA at PCIC.
                </p>
              </div>

              {/* Section 6: Oversized Submit Button */}
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="w-full h-14 rounded-2xl bg-pula-dark hover:bg-pula-dark active:scale-[0.98] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition-all cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Ipinapadala…</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-5 h-5 stroke-[2.4]" />
                    <span>Ipadala ang ulat ng pinsala</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            /* ========================================================= */
            /* TAB 2: STATUS NG CLAIM / ULAT                             */
            /* ========================================================= */
            <div className="space-y-3">
              <div className="bg-white rounded-3xl p-5 shadow-sm border border-guhit/80 space-y-3">
                <div className="flex justify-between items-center border-b border-guhit pb-3">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-pula-dark" />
                    <h3 className="font-display font-extrabold text-base text-uling">
                      Mga naipadalang ulat
                    </h3>
                  </div>
                  <span className="text-[13px] font-bold text-gabi">
                    {claimList.length} Tala
                  </span>
                </div>

                {claimsLoading ? (
                  <div className="py-8 text-center text-sm text-gabi/70 flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-pula-dark" />
                    <span>
                      Kinukuha ang mga ulat…
                    </span>
                  </div>
                ) : claimList.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <Clock className="w-8 h-8 text-gabi/70 mx-auto" />
                    <p className="text-sm font-semibold text-gabi">
                      Wala pang naipapasang ulat ng pinsala sa sakahang ito.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("report")}
                      className="text-sm font-bold text-pula-dark hover:underline"
                    >
                      Magpadala ng bagong ulat →
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {claimList.map((c) => {
                      const display = caseStatusDisplay(c.status);
                      const expanded = expandedClaimId === c.id;
                      const isRejected = c.status === "REJECTED";
                      return (
                        <div
                          key={c.id}
                          className="rounded-2xl border border-guhit bg-ulap/70 overflow-hidden hover:border-guhit-strong transition"
                        >
                          {/* Header row — tap to expand */}
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedClaimId(expanded ? null : c.id)
                            }
                            className="w-full p-4 flex justify-between items-start gap-2 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <span className="font-extrabold text-[15px] text-uling">
                                Sanhi:{" "}
                                {EVENT_TYPES.find((e) => e.id === c.disasterType)?.label ?? c.disasterType}
                              </span>
                              <p className="text-[13px] text-gabi/70">
                                Naitala noong:{" "}
                                {new Date(c.createdAt).toLocaleDateString(
                                  "fil-PH",
                                  {
                                    year: "numeric",
                                    month: "short",
                                    day: "numeric",
                                  },
                                )}
                              </p>
                            </div>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[13px] font-black border shrink-0 ${display.badge}`}
                            >
                              {display.label}
                            </span>
                          </button>

                          <div className="px-4 pb-4 space-y-2.5">
                            <div className="grid grid-cols-2 gap-2 text-sm pt-1 border-t border-guhit/60">
                              <div>
                                <span className="text-[13px] text-gabi">
                                  Antas ng Sira:
                                </span>
                                <p className="font-bold text-pula-dark">
                                  {c.damagePercentage}% Pinsala
                                </p>
                              </div>
                              <div>
                                <span className="text-[13px] text-gabi">
                                  Tinatayang Lugi:
                                </span>
                                <p className="font-bold text-uling">
                                  ₱
                                  {Number(
                                    c.estimatedLoss || 0,
                                  ).toLocaleString()}
                                </p>
                              </div>
                            </div>

                            {expanded && (
                              <>
                                {/* Status timeline (skipped for rejected) */}
                                {!isRejected && (
                                  <div className="flex items-center justify-between pt-1">
                                    {CASE_STATUS_TIMELINE.map((step, idx) => {
                                      const reached = display.step >= idx;
                                      return (
                                        <React.Fragment key={step.key}>
                                          <div className="flex flex-col items-center gap-1 flex-1">
                                            <div
                                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[13px] font-black ${
                                                reached
                                                  ? "bg-palay text-white"
                                                  : "bg-guhit text-gabi/70"
                                              }`}
                                            >
                                              {idx + 1}
                                            </div>
                                            <span
                                              className={`text-[13px] font-bold text-center ${reached ? "text-palay" : "text-gabi/70"}`}
                                            >
                                              {step.label}
                                            </span>
                                          </div>
                                          {idx <
                                            CASE_STATUS_TIMELINE.length - 1 && (
                                            <div
                                              className={`h-0.5 flex-1 -mt-4 ${display.step > idx ? "bg-palay" : "bg-guhit"}`}
                                            />
                                          )}
                                        </React.Fragment>
                                      );
                                    })}
                                  </div>
                                )}

                                {c.farm && (
                                  <p className="text-[13px] text-gabi">
                                    Sakahan:{" "}
                                    <strong className="text-uling">
                                      {c.farm.name}
                                    </strong>{" "}
                                    ({c.farm.barangay}, {c.farm.municipality})
                                  </p>
                                )}

                                {c.verifiedBy && (
                                  <p className="text-[13px] text-gabi">
                                    Ni-verify ni:{" "}
                                    <strong className="text-uling">
                                      {c.verifiedBy.firstName}{" "}
                                      {c.verifiedBy.lastName}
                                    </strong>
                                  </p>
                                )}

                                {c.notes && (
                                  <div>
                                    <p className="text-[13px] font-black uppercase tracking-wide text-gabi mb-1">
                                      Paliwanag
                                    </p>
                                    <p className="text-[13px] text-gabi bg-white p-2.5 rounded-xl border border-guhit/80 leading-snug whitespace-pre-line">
                                      {c.notes}
                                    </p>
                                  </div>
                                )}

                                {c.photoUrls && c.photoUrls.length > 0 && (
                                  <div>
                                    <p className="text-[13px] font-black uppercase tracking-wide text-gabi mb-1 flex items-center gap-1.5">
                                      <Camera className="w-3.5 h-3.5 text-gabi" aria-hidden="true" />
                                      <span>Mga Larawan ng Patunay / Inspeksyon</span>
                                    </p>
                                    <div className="flex flex-wrap gap-2 pt-1">
                                      {c.photoUrls.map((url, idx) => (
                                        <a key={idx} href={url} target="_blank" rel="noopener noreferrer" className="w-16 h-16 rounded-xl overflow-hidden border border-guhit-strong block hover:opacity-85 transition shadow-xs">
                                          <img src={url} alt={`Patunay ${idx + 1}`} className="w-full h-full object-cover" />
                                        </a>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default FarmerDisasterReportPage;
