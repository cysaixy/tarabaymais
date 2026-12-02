import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  RefreshCw,
  ClipboardCheck,
  CheckCircle2,
  Calendar,
  Sparkles,
  Check,
  WifiOff,
} from "lucide-react";
import {
  createActivity,
  type ActivityType,
} from "../../services/activity.service";
import {
  getOfflineQueue,
  queueOfflineAction,
} from "../../services/sync.service";
import { ApiError } from "../../lib/api";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { LoadingState } from "../../components/LoadingState";
import { ErrorState } from "../../components/ErrorState";
import { FarmCycleSelector } from "../../components/FarmCycleSelector";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";

/**
 * Optional category suggestions. These are *not* a restriction — the farmer
 * types their activity freely. Tapping a chip only (1) prefills a hint into the
 * text field when it's still empty and (2) locks the backend `activityType`
 * enum. If no chip is tapped, the enum is inferred from keywords (see
 * `inferActivityType`) and defaults to OTHER.
 */
const ACTIVITY_SUGGESTIONS: {
  id: ActivityType;
  label: string;
  hint: string;
}[] = [
  { id: "FERTILIZER", label: "Pataba", hint: "2 sako ng Urea (46-0-0)" },
  { id: "IRRIGATION", label: "Patubig", hint: "Patubig sa buong plot" },
  { id: "PEST_CONTROL", label: "Peste", hint: "Pag-spray laban sa peste" },
  { id: "PLANTING", label: "Pagtatanim", hint: "Pagtatanim ng binhi" },
  { id: "HARVEST", label: "Pag-ani", hint: "Pag-ani ng mais" },
  { id: "PREPARATION", label: "Paghahanda", hint: "Pag-aararo ng lupa" },
  { id: "OTHER", label: "Iba pa", hint: "" },
];

/**
 * Infers a backend `ActivityType` enum from free-typed farmer text using simple
 * Tagalog/English keyword matching. Returns `OTHER` when nothing matches, so a
 * valid enum is always sent to the API.
 */
const inferActivityType = (text: string): ActivityType => {
  const t = text.toLowerCase();
  const has = (...words: string[]) => words.some((w) => t.includes(w));

  if (has("urea", "abono", "pataba", "fertiliz", "16-20", "46-0-0", "ammon"))
    return "FERTILIZER";
  if (has("tubig", "patubig", "irrig", "dilig", "water")) return "IRRIGATION";
  if (has("peste", "insekto", "uod", "spray", "pestisid", "pesticide", "pest"))
    return "PEST_CONTROL";
  if (has("tanim", "binhi", "plant", "seed", "pagtatanim")) return "PLANTING";
  if (has("ani", "harvest", "pag-ani", "anihan")) return "HARVEST";
  if (has("araro", "linang", "paghahanda", "prepar", "ready", "lupa"))
    return "PREPARATION";
  return "OTHER";
};

const todayIso = () => new Date().toISOString().split("T")[0];

export const FarmerActivityPage: React.FC = () => {
  const navigate = useNavigate();

  // ── Shared farm/crop selection ────────────────────────────────────────────
  const {
    selectedFarm,
    selectedCycle,
    loading: selectionLoading,
    error: selectionError,
    refresh: refreshSelection,
  } = useFarmSelection();
  const cropCycleId = selectedCycle?.id ?? "";

  const [queueCount, setQueueCount] = useState(0);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // ── Form fields (no prefilled demo text) ──────────────────────────────────
  // Free text is the primary input. A category chip is optional: when tapped it
  // sets `selectedCategory` (which locks the enum); otherwise the enum is
  // inferred from the text at submit time.
  const [selectedCategory, setSelectedCategory] = useState<ActivityType | null>(
    null,
  );
  const [performedAt, setPerformedAt] = useState<string>(todayIso);
  const [quantityBrand, setQuantityBrand] = useState<string>("");
  const [additionalDetails, setAdditionalDetails] = useState<string>("");

  // Tapping a suggestion chip sets the category and, if the text field is still
  // empty, prefills a helpful hint the farmer can edit or replace.
  const handleSelectSuggestion = (id: ActivityType, hint: string) => {
    setSelectedCategory((prev) => (prev === id ? null : id));
    if (hint && !quantityBrand.trim() && !additionalDetails.trim()) {
      setQuantityBrand(hint);
    }
  };

  const [submitting, setSubmitting] = useState(false);

  // Online/offline detection + queue count. Farm/crop selection is provided by
  // the shared FarmSelection context, so no per-page context fetch is needed.
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    getOfflineQueue().then((q) => setQueueCount(q.length));

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!cropCycleId) {
      toast.error("Walang napiling pananim", {
        description: "Pumili ng sakahan at pananim sa itaas.",
      });
      return;
    }

    if (!quantityBrand.trim() && !additionalDetails.trim()) {
      toast.error("Kulang ang detalye", {
        description:
          "Pakilagay ang dami, sako, o karagdagang detalye ng gawain.",
      });
      return;
    }

    setSubmitting(true);
    const combinedDescription = `${quantityBrand.trim()}${
      additionalDetails.trim() ? ` — ${additionalDetails.trim()}` : ""
    }`;
    // Enum sent to the backend: the chosen category if the farmer tapped one,
    // otherwise inferred from what they typed (defaults to OTHER).
    const activityType: ActivityType =
      selectedCategory ?? inferActivityType(combinedDescription);

    try {
      await createActivity(cropCycleId, {
        activityType,
        description: combinedDescription,
        performedAt,
      });

      toast.success("Nai-save ang Gawain!", {
        description: `Matagumpay na naitala sa ${selectedFarm?.name ?? "sakahan"}.`,
      });
      navigate("/farmer");
    } catch (err) {
      // Offline-first fallback: only queue when the failure looks like a
      // connectivity problem. Real validation/permission errors (4xx) should
      // surface to the farmer instead of being silently queued.
      const isNetworkError = err instanceof ApiError && err.isNetworkError;

      if (isNetworkError) {
        await queueOfflineAction({
          actionType: "CREATE_CROP_ACTIVITY",
          displayTitle: `Gawain: ${combinedDescription || activityType}`,
          payload: {
            cropCycleId,
            activityType,
            description: combinedDescription,
            performedAt,
          },
        });
        setQueueCount((prev) => prev + 1);
        toast.info("Naitabi muna sa telepono", {
          description:
            "Walang signal ngayon. Ipapadala ito kapag may signal na.",
        });
        navigate("/farmer");
      } else {
        console.error("Activity submit failed:", err);
        const description =
          err instanceof ApiError
            ? err.message
            : "Nagkaroon ng problema. Tingnan ang isinulat mo at subukan muli.";
        toast.error("Hindi Nai-save ang Gawain", { description });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleQueueClick = () => {
    navigate("/farmer/history");
  };

  // Context label shown in the header (municipality from the selected farm).
  const headerContext = selectedFarm
    ? `${selectedFarm.municipality}, Cagayan • ${selectedFarm.name}`
    : "Cagayan";

  return (
    <div className="min-h-screen w-full bg-ulap pb-10 font-body text-uling">
      {/* Responsive Container: Mobile Viewport (412x917 edge-to-edge) vs Tablet/Desktop Card (md/lg) */}
      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col">
        {/* ========================================================= */}
        {/* 1. TOP HEADER (Deep Emerald #03543f)                      */}
        {/* ========================================================= */}
        <FarmerPageHeader
          eyebrow="Magtala ng gawain"
          title="Ano ang ginawa mo?"
          subtitle={headerContext}
          maisy="happy"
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
        {/* 2. MAIN CARD CONTENT CONTAINER                            */}
        {/* ========================================================= */}
        <main className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto">
          {/* --- Loading state --- */}
          {selectionLoading && (
            <LoadingState label="Kinukuha ang inyong taniman..." />
          )}

          {/* --- Error loading farms --- */}
          {!selectionLoading && selectionError && (
            <ErrorState
              message="Hindi makuha ang impormasyon ng sakahan. Pakisuri ang koneksyon."
              onRetry={() => void refreshSelection()}
            />
          )}

          {/* --- Ready: selector + the real form --- */}
          {!selectionLoading && !selectionError && (
            <form
              onSubmit={handleSubmit}
              className="w-full bg-white rounded-3xl p-5 shadow-sm border border-guhit/80 space-y-4"
            >
              {/* Shared farm + crop cycle selector (drives cropCycleId) */}
              <FarmCycleSelector label="Para saang pananim?" />

              {/* Card Header */}
              <div>
                <div className="flex items-center gap-2 text-[#2563eb]">
                  <ClipboardCheck className="w-5 h-5 stroke-[2.4]" />
                  <h2 className="font-display text-base sm:text-lg font-black tracking-tight text-[#2563eb]">
                    Itala ang gawain
                  </h2>
                </div>
                <p className="text-sm text-gabi font-medium mt-1 leading-snug">
                  Itala ang pataba, patubig, o pagpuksa sa peste sa{" "}
                  <span className="font-bold text-gabi">
                    {selectedCycle?.variety ?? "mais"}
                  </span>
                  {selectedFarm ? ` (${selectedFarm.name}).` : "."}
                </p>
              </div>

              {/* Section 1: Mungkahing Uri (optional category suggestions) */}
              <div className="space-y-2">
                <label className="block text-sm font-bold text-uling">
                  Mungkahing Uri (Opsyonal)
                </label>
                <p className="text-[13px] text-gabi font-medium -mt-0.5">
                  Pumili ng kategorya o magtype na lang sa ibaba.
                </p>
                <div className="flex flex-wrap gap-2">
                  {ACTIVITY_SUGGESTIONS.map((act) => {
                    const isSelected = selectedCategory === act.id;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => handleSelectSuggestion(act.id, act.hint)}
                        className={`h-10 rounded-full border px-3.5 flex items-center gap-1.5 text-sm font-bold transition active:scale-[0.98] cursor-pointer ${
                          isSelected
                            ? "border-[#2563eb] bg-langit-soft/70 text-[#1d4ed8] shadow-xs"
                            : "border-guhit bg-white hover:bg-ulap text-gabi"
                        }`}
                      >
                        {isSelected && (
                          <div className="w-4 h-4 rounded-full bg-[#2563eb] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-3" />
                          </div>
                        )}
                        <span>{act.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Petsa ng Isinagawang Gawain */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-uling">
                  Petsa ng Isinagawang Gawain
                </label>
                <div className="relative">
                  <input
                    type="date"
                    value={performedAt}
                    max={todayIso()}
                    onChange={(e) => setPerformedAt(e.target.value)}
                    className="w-full rounded-2xl border border-guhit-strong bg-white px-3.5 py-3 text-[15px] font-semibold text-uling outline-none transition"
                  />
                  <Calendar className="w-4 h-4 text-gabi/70 absolute right-3.5 top-3.5 pointer-events-none" />
                </div>
              </div>

              {/* Section 3: Anong Gawain / Dami, Sako, o Brand (primary input) */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-uling">
                  Anong Ginawa? (Dami, Sako, o Brand)
                </label>
                <input
                  type="text"
                  value={quantityBrand}
                  onChange={(e) => setQuantityBrand(e.target.value)}
                  placeholder="Halimbawa: 2 sako ng Urea, o isulat ang ginawa"
                  className="w-full rounded-2xl border border-guhit-strong bg-white px-3.5 py-3 text-[15px] font-semibold text-uling outline-none transition"
                />
              </div>

              {/* Section 4: Karagdagang Detalye */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-uling">
                  Karagdagang Detalye
                </label>
                <textarea
                  rows={3}
                  value={additionalDetails}
                  onChange={(e) => setAdditionalDetails(e.target.value)}
                  placeholder="Halimbawa: Paglalagay ng Urea sa gilid ng tanim bago umulan..."
                  className="w-full rounded-2xl border border-guhit-strong bg-white p-3.5 text-sm font-medium text-uling outline-none transition leading-relaxed resize-none"
                />
              </div>

              {/* Section 5: Sync Status Indicator Box */}
              <div className="rounded-2xl border border-guhit bg-ulap/90 p-3.5 flex items-center gap-2.5 text-sm text-gabi">
                {isOnline ? (
                  <>
                    <Sparkles className="w-4 h-4 text-langit shrink-0" />
                    <span>Maipapadala agad dahil may signal.</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-4 h-4 text-mais-dark shrink-0" />
                    <span>
                      Itatabi muna sa telepono habang mahina ang signal.
                    </span>
                  </>
                )}
              </div>

              {/* Section 6: Primary Action Button */}
              <button
                type="submit"
                disabled={submitting || !cropCycleId}
                className="w-full h-14 rounded-2xl bg-[#2563eb] hover:bg-[#1d4ed8] active:scale-[0.98] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition-all cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Isinusumite ang Gawain...</span>
                  </>
                ) : (
                  <>
                    <span>I-save ang Gawain</span>
                    <CheckCircle2 className="w-5 h-5 stroke-[2.4]" />
                  </>
                )}
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};

export default FarmerActivityPage;
