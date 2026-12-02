import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  RefreshCw,
  Camera,
  CheckCircle2,
  ArrowRight,
  UploadCloud,
  CloudOff,
} from "lucide-react";
import {
  createObservation,
  type SeverityLevel,
} from "../../services/observation.service";
import {
  getOfflineQueue,
  queueOfflineAction,
  fileToBase64,
} from "../../services/sync.service";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { useNetworkStatus } from "../../hooks/useNetworkStatus";
import { ApiError } from "../../lib/api";
import { LoadingState } from "../../components/LoadingState";
import { FarmCycleSelector } from "../../components/FarmCycleSelector";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";

const SYMPTOM_OPTIONS = [
  "Butas-butas na dahon (Uod/FAW)",
  "Paninilaw sa gilid ng dahon (Yellowing)",
  "Natutuyo o brown na dulo",
  "Maliit o bansot na paglaki",
  "Panlalanta sa tanghali (Wilt)",
  "Linta o amag sa basang bahagi",
];

export const FarmerObservationPage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isOffline = useNetworkStatus();

  const {
    selectedFarm,
    selectedCycle,
    loading: selectionLoading,
  } = useFarmSelection();
  const cropCycleId = selectedCycle?.id ?? "";

  const [queueCount, setQueueCount] = useState(0);
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [affectedPercent, setAffectedPercent] = useState<number>(15);
  const [description, setDescription] = useState<string>("");

  // Photo Input state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);

  // Load queue count on mount
  useEffect(() => {
    getOfflineQueue().then((q) => setQueueCount(q.length));
  }, []);

  // Compute severity from affected percentage
  const getSeverity = (pct: number): SeverityLevel => {
    if (pct <= 20) return "LOW";
    if (pct <= 40) return "MEDIUM";
    if (pct <= 70) return "HIGH";
    return "CRITICAL";
  };

  const severity = getSeverity(affectedPercent);

  // Handle Photo selection
  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      const url = URL.createObjectURL(file);
      setImagePreview(url);
      toast.success("Nailakip ang litrato ng tanim!");
    }
  };

  const handleToggleSymptom = (symptom: string) => {
    setSelectedSymptoms((prev) => {
      if (prev.includes(symptom)) {
        // Keep at least one or let empty
        return prev.filter((s) => s !== symptom);
      } else {
        return [...prev, symptom];
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSymptoms.length === 0 && !description.trim()) {
      toast.error("Pumili ng kahit isang sintomas o magbigay ng paliwanag.");
      return;
    }

    setSubmitting(true);
    const title =
      selectedSymptoms.length > 0
        ? selectedSymptoms[0]
        : "Obserbasyon sa Sakahan";

    const fullDescription = `${description.trim()}\n\n[Tantiya na Naapektuhan: ${affectedPercent}% ng sakahan]${
      selectedSymptoms.length > 1
        ? `\n[Iba pang Sintomas: ${selectedSymptoms.slice(1).join(", ")}]`
        : ""
    }`;

    if (!cropCycleId) {
      toast.error("Walang napiling pananim.", {
        description: "Pumili ng sakahan at pananim sa itaas.",
      });
      setSubmitting(false);
      return;
    }

    try {
      const res = await createObservation({
        cropCycleId,
        title,
        description: fullDescription,
        severity,
        image: imageFile,
      });

      if (res.autoEscalatedCase) {
        toast.warning("Mataas ang pinsala", {
          description:
            "Ipinasa na ito sa technician para masuri agad.",
        });
      } else {
        toast.success("Matagumpay na Naitala!", {
          description: "Nasa talaan na ng iyong sakahan.",
        });
      }

      navigate("/farmer");
    } catch (err) {
      // Only queue when the failure is a connectivity problem. Real
      // validation/permission errors (4xx) must surface to the farmer instead
      // of being silently queued.
      const isNetworkError = err instanceof ApiError && err.isNetworkError;

      if (!isNetworkError) {
        console.error("Observation submit failed:", err);
        const description =
          err instanceof ApiError
            ? err.message
            : "Nagkaroon ng problema. Tingnan ang isinulat mo at subukan muli.";
        toast.error("Hindi naitala ang napansin", { description });
        setSubmitting(false);
        return;
      }

      // Offline: convert photo to Base64 so it survives IndexedDB/localStorage
      // persistence, then queue with the image data included.
      let imageBase64: string | null = null;
      let imageFileName = "observation.jpg";
      let imageMimeType = "image/jpeg";
      if (imageFile) {
        imageBase64 = await fileToBase64(imageFile);
        imageFileName = imageFile.name;
        imageMimeType = imageFile.type;
      }

      await queueOfflineAction({
        actionType: "CREATE_OBSERVATION",
        displayTitle: title,
        payload: {
          cropCycleId,
          title,
          description: fullDescription,
          severity,
          imageBase64,
          imageFileName,
          imageMimeType,
        },
      });

      setQueueCount((prev) => prev + 1);

      toast.info("Naitabi muna sa telepono", {
        description: imageBase64
          ? "Naitabi ang litrato at ipapadala kapag may signal na."
          : "Naitabi nang walang litrato dahil walang signal. Idagdag muli ang litrato kapag may signal na.",
      });

      navigate("/farmer");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQueueClick = () => {
    toast.info("Mga talang hindi pa naipapadala", {
      description: `May ${queueCount} talang nakatabi sa telepono na ipapadala kapag may signal.`,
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
          eyebrow="Itala ang napansin"
          title="Ano ang nakita mo?"
          subtitle={`${selectedFarm?.municipality ? `${selectedFarm.municipality}, ` : ""}Cagayan`}
          maisy="scan"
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
          {selectionLoading ? (
            <LoadingState label="Kinukuha ang inyong taniman..." />
          ) : (
            <div className="w-full bg-white rounded-3xl p-5 shadow-sm border border-guhit/80 space-y-5">
              {/* Shared farm + crop cycle selector (drives cropCycleId) */}
              <FarmCycleSelector label="Para saang pananim?" />

              {/* Card Header */}
              <div>
                <div className="flex items-center gap-2 text-palay">
                  <Camera className="w-5 h-5 stroke-[2.4]" />
                  <h2 className="font-display text-base sm:text-lg font-black tracking-tight text-palay">
                    Itala ang napansin
                  </h2>
                </div>
                <p className="text-sm text-gabi font-medium mt-1 leading-snug">
                  Kumuha ng litrato at piliin ang nakikita mo.
                </p>
              </div>

              {/* Hidden File Input */}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                capture="environment"
                onChange={handlePhotoSelect}
                className="hidden"
              />

              {/* Section 1: Photo Input */}
              <div className="space-y-2">
                <label className="block text-sm font-bold text-uling">
                  Litrato ng sintomas o tanim
                </label>

                <div className="w-full border-2 border-dashed border-langit/40 rounded-3xl p-3 bg-langit-soft/20 flex flex-col items-center justify-center relative overflow-hidden transition-colors hover:border-langit">
                  {imagePreview ? (
                    <div className="relative w-full rounded-2xl overflow-hidden shadow-inner bg-uling flex items-center justify-center">
                      <img
                        src={imagePreview}
                        alt="Litrato ng sintomas"
                        className="w-full max-h-56 object-cover rounded-2xl"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="absolute top-2.5 right-2.5 bg-palay hover:bg-palay-dark text-white font-extrabold text-[13px] px-3.5 py-1 rounded-full shadow-md active:scale-95 transition cursor-pointer"
                      >
                        Palitan
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-8 flex flex-col items-center justify-center gap-2.5 text-center group cursor-pointer"
                    >
                      <div className="w-13 h-13 rounded-2xl bg-langit-soft border border-langit/40 text-langit-dark flex items-center justify-center group-hover:scale-105 transition shadow-sm">
                        <UploadCloud className="w-7 h-7 stroke-[2.2]" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-uling">
                          Pindutin para kumuha ng litrato
                        </p>
                        <p className="text-[13px] text-gabi/70 font-medium">
                          O pumili ng litrato sa telepono
                        </p>
                      </div>
                    </button>
                  )}
                </div>
              </div>

              {/* Section 2: Symptom Checklist */}
              <div className="space-y-2.5">
                <label className="block text-sm font-bold text-uling">
                  Ano ang nakikita mo?
                </label>

                <div className="space-y-2">
                  {SYMPTOM_OPTIONS.map((symptom, idx) => {
                    const isChecked = selectedSymptoms.includes(symptom);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleToggleSymptom(symptom)}
                        className={`w-full rounded-2xl border px-4 py-3 text-left flex items-center justify-between text-sm font-semibold transition active:scale-[0.99] cursor-pointer ${
                          isChecked
                            ? "border-langit bg-langit-soft/70 text-langit-dark font-bold shadow-sm"
                            : "border-guhit bg-white hover:bg-ulap text-gabi"
                        }`}
                      >
                        <span>{symptom}</span>
                        <div
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${
                            isChecked
                              ? "border-langit bg-langit text-white"
                              : "border-guhit-strong bg-white"
                          }`}
                        >
                          {isChecked && (
                            <div className="w-2 h-2 rounded-full bg-white" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 3: Affected Percentage Slider */}
              <div className="space-y-2 pt-1">
                <div className="flex justify-between items-center text-sm">
                  <span className="font-bold text-uling">
                    Gaano karami ang apektado?
                  </span>
                  <span className="font-black text-palay text-sm">
                    {affectedPercent}% ng sakahan
                  </span>
                </div>

                <input
                  type="range"
                  min="1"
                  max="100"
                  value={affectedPercent}
                  onChange={(e) => setAffectedPercent(Number(e.target.value))}
                  className="w-full h-2 bg-guhit rounded-lg appearance-none cursor-pointer accent-palay"
                />

                {/* Dynamic Severity Hint */}
                <div className="flex items-center justify-between text-[13px] text-gabi pt-0.5">
                  <span>Antas ng pinsala:</span>
                  <span
                    className={`font-black rounded-full px-2 py-0.5 ${
                      severity === "LOW"
                        ? "bg-palay-soft text-palay-dark"
                        : severity === "MEDIUM"
                          ? "bg-mais-soft text-mais-dark"
                          : severity === "HIGH"
                            ? "bg-mais-soft text-kahel"
                            : "bg-pula-soft text-pula-dark"
                    }`}
                  >
                    {severity === "LOW"
                      ? "Mababa"
                      : severity === "MEDIUM"
                        ? "Katamtaman"
                        : severity === "HIGH"
                          ? "Mataas: ipapasa sa technician"
                          : "Malubha: kailangang masuri agad"}
                  </span>
                </div>
              </div>

              {/* Section 4: Description Textarea */}
              <div className="space-y-1.5 pt-1">
                <label className="block text-sm font-bold text-uling">
                  May idadagdag ka pa?
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ilarawan ang nakikita sa dahon, tangkay, o lupa..."
                  className="w-full rounded-2xl border border-guhit-strong bg-white p-3.5 text-sm font-medium text-uling outline-none transition leading-relaxed resize-none"
                />
              </div>

              {/* Section 5: AI Scanner Banner */}
              <div className="rounded-2xl border border-langit/40 bg-langit-soft/60 p-4 flex items-center justify-between gap-3 shadow-xs">
                <div className="space-y-0.5">
                  <h3 className="font-display text-[15px] font-extrabold text-palay leading-tight">
                    Gusto mo bang suriin ito ni Maisy?
                  </h3>
                  <p className="text-[13px] text-gabi font-medium">
                    Tutukuyin niya ang peste o sakit mula sa litrato.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    toast.info("Suriin ang dahon", {
                      description: "Pindutin ang dilaw na kamera para masuri ni Maisy ang litrato.",
                    });
                    navigate("/farmer");
                  }}
                  className="bg-palay hover:bg-palay-dark active:scale-95 text-white font-extrabold text-sm px-3.5 py-2 rounded-xl flex items-center gap-1 shrink-0 shadow-sm transition cursor-pointer"
                >
                  <span>Suriin</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Section 6: Primary Submit Button */}
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || !cropCycleId}
                className="w-full h-14 rounded-2xl bg-palay hover:bg-palay-dark active:scale-[0.98] text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg hover:shadow-xl transition-all cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Ipinapadala…</span>
                  </>
                ) : isOffline ? (
                  <>
                    <span>Itabi muna sa telepono</span>
                    <CloudOff className="w-5 h-5 stroke-[2.4]" />
                  </>
                ) : (
                  <>
                    <span>Itala ang napansin</span>
                    <CheckCircle2 className="w-5 h-5 stroke-[2.4]" />
                  </>
                )}
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default FarmerObservationPage;
