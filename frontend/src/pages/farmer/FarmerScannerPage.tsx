import { MaisyImage } from "../../components/MaisyImage";
import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ChevronLeft,
  RefreshCw,
  Camera,
  CheckCircle2,
  MessageSquare,
  Image as ImageIcon,
  RotateCcw,
  BookOpen,
  Info,
  UserCheck,
  Zap,
  ZapOff,
} from "lucide-react";
import {
  scanPlantHealth,
  type ScanDiagnosisResult,
} from "../../services/ai.service";
import { createObservation } from "../../services/observation.service";
import { getOfflineQueue } from "../../services/sync.service";
import { useFarmContext } from "../../hooks/useFarmContext";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { ApiError } from "../../lib/api";
import { FarmCycleSelector } from "../../components/FarmCycleSelector";
import { useNetworkStatus } from "../../hooks/useNetworkStatus";
import { useLiveCamera } from "../../hooks/useLiveCamera";

const SEVERITY_LABEL: Record<string, string> = {
  LOW: "Mababang Pinsala",
  MEDIUM: "Katamtamang Pinsala",
  HIGH: "Malubhang Pinsala",
  CRITICAL: "Napakalubhang Pinsala",
};

const CONFIDENCE_INFO: Record<
  "HIGH" | "MEDIUM" | "LOW",
  { dot: string; box: string; title: string; hint: string }
> = {
  HIGH: {
    dot: "bg-emerald-500",
    box: "bg-emerald-50 border-emerald-200 text-emerald-900",
    title: "Mataas ang kumpiyansa ng AI",
    hint: "Malinaw ang litrato at tugma ang mga sintomas.",
  },
  MEDIUM: {
    dot: "bg-amber-500",
    box: "bg-amber-50 border-amber-200 text-amber-900",
    title: "Katamtaman ang kumpiyansa ng AI",
    hint: "Mainam na ipasuri sa technician bago gumawa ng malaking hakbang.",
  },
  LOW: {
    dot: "bg-rose-500",
    box: "bg-rose-50 border-rose-200 text-rose-900",
    title: "Mababa ang kumpiyansa ng AI",
    hint: "Hindi sigurado ang AI. Kumuha ng mas malapit at malinaw na litrato, o ipasuri sa technician.",
  },
};

export const FarmerScannerPage: React.FC = () => {
  const navigate = useNavigate();
  // Separate refs: camera input opens the back camera directly; gallery input
  // opens the photo library without forcing the camera.
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const farmCtx = useFarmContext();
  const { selectedCycle } = useFarmSelection();
  const [queueCount, setQueueCount] = useState(0);

  // Camera & Image State
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  // Bumps when a scan starts or is cancelled, so a late answer is ignored.
  const scanIdRef = useRef(0);

  const isOffline = useNetworkStatus();
  // When the result came back, and which of the three check steps is showing.
  const [scannedAt, setScannedAt] = useState<Date | null>(null);
  const [checkStep, setCheckStep] = useState(0);
  const [showFarmPicker, setShowFarmPicker] = useState(false);
  useEffect(() => {
    if (!scanning) return;
    const timer = window.setInterval(() => setCheckStep((st) => Math.min(st + 1, 2)), 3500);
    return () => window.clearInterval(timer);
  }, [scanning]);

  // Diagnosis State
  const [diagnosis, setDiagnosis] = useState<ScanDiagnosisResult | null>(null);
  const [logging, setLogging] = useState(false);

  // The camera is open only while the farmer is aiming at a leaf.
  const videoRef = useRef<HTMLVideoElement>(null);
  const aiming = !scanning && !diagnosis && !imagePreview;
  const camera = useLiveCamera(videoRef, aiming);
  const isLive = aiming && camera.status === "live";

  // Load queue count on mount
  useEffect(() => {
    const loadQueueCount = async () => {
      const q = await getOfflineQueue();
      setQueueCount(q.length);
    };

    void loadQueueCount();
  }, []);

  const checkPhoto = async (file: File) => {
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    await runDiagnosis(file);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await checkPhoto(file);
  };

  const handleShutter = async () => {
    if (imagePreview) {
      handleResetScanner(); // back to the live camera for a new photo
      return;
    }
    const photo = isLive ? await camera.capture() : null;
    if (photo) await checkPhoto(photo);
    // No live picture: use the phone's own camera app instead.
    else cameraInputRef.current?.click();
  };

  const runDiagnosis = async (file: File) => {
    const scanId = ++scanIdRef.current;
    setScanning(true);
    setCheckStep(0);
    setDiagnosis(null);

    try {
      const res = await scanPlantHealth(file);
      if (scanId !== scanIdRef.current) return; // cancelled by the farmer
      setDiagnosis(res);
      setScannedAt(new Date());
      const found = res.diseaseDetected?.trim();
      if (res.isCornPlant === false) {
        toast.info("Hindi dahon ng mais ang litrato", { description: "Kumuha muli ng litrato ng dahon ng mais." });
      } else {
        toast.success("Tapos na ang pagsusuri!", {
          description: found && found.toLowerCase() !== "none" ? `Natukoy: ${found}` : "Malusog ang pananim!",
        });
      }
    } catch (err) {
      if (scanId !== scanIdRef.current) return;
      // No fabricated fallback: show the real reason and let the farmer retry.
      const description =
        err instanceof ApiError
          ? err.message
          : "Hindi natapos ang pagsusuri. Tingnan kung may signal at subukan muli.";
      toast.error("Hindi natapos ang pagsusuri", { description });
    } finally {
      if (scanId === scanIdRef.current) setScanning(false);
    }
  };

  /** Stops waiting for the current check and returns to the camera. */
  const handleCancelScan = () => {
    scanIdRef.current += 1;
    setScanning(false);
    handleResetScanner();
  };

  const handleResetScanner = () => {
    setImageFile(null);
    setImagePreview(null);
    setDiagnosis(null);
    setScannedAt(null);
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  };

  /**
   * Logs the current scan result as an Observation on the selected crop cycle,
   * attaching the original photo and the AI diagnosis JSON. Honest errors only:
   * a 4xx/5xx surfaces the backend message; nothing is fabricated.
   */
  const handleLogObservation = async (askTechnician = false) => {
    if (!diagnosis) return;
    const cropCycleId = selectedCycle?.id ?? "";
    if (!cropCycleId) {
      toast.error("Walang napiling pananim", {
        description: "Pumili ng sakahan at pananim sa ibaba bago itala.",
      });
      return;
    }

    setLogging(true);
    try {
      const baseTitle =
        diagnosis.diseaseNameFil || diagnosis.diseaseDetected || "Resulta ng AI Scan";
      // Same tag the Konsultasyon view reads as "farmer asked for a technician".
      const title = askTechnician
        ? `[Hinihinging Tulong sa LGU Technician] ${baseTitle}`
        : baseTitle;
      // The server sends HIGH/CRITICAL observations to the technician queue.
      const severity =
        askTechnician && diagnosis.severity !== "CRITICAL"
          ? "HIGH"
          : diagnosis.severity || "LOW";
      const description = [
        diagnosis.description,
        diagnosis.recommendedAction
          ? `Inirerekomendang aksyon: ${diagnosis.recommendedAction}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");
      const res = await createObservation({
        cropCycleId,
        title,
        description: description || "Resulta ng AI Plant Scan.",
        severity,
        image: imageFile,
        aiDiagnosis: diagnosis as unknown as Record<string, unknown>,
        scanId: diagnosis.scanId,
      });

      if (res.autoEscalatedCase) {
        toast.success(
          askTechnician ? "Naipasa sa Technician" : "Mataas ang Pinsala: Naipasa sa Technician",
          {
            description:
              "Makikita mo ang sagot ng technician sa Kasaysayan at sa Humingi ng Tulong.",
          },
        );
      } else {
        toast.success("Naitala ang resulta!", {
          description: "Nasa talaan na ng iyong pananim.",
        });
      }
      navigate("/farmer/history");
    } catch (err) {
      const description =
        err instanceof ApiError
          ? err.message
          : "Hindi naitala ang resulta. Pakisubukan muli.";
      toast.error("Hindi naitala ang resulta", { description });
    } finally {
      setLogging(false);
    }
  };

  const handleQueueClick = () => {
    toast.info("Mga talang hindi pa naipapadala", {
      description: `May ${queueCount} nakatagong tala sa telepono na ipapadala kapag may signal na.`,
    });
  };

  const dap = farmCtx.plantingDate
    ? Math.max(0, Math.floor((Date.now() - new Date(farmCtx.plantingDate).getTime()) / 86_400_000))
    : null;
  const notCorn = diagnosis?.isCornPlant === false;
  const healthy =
    !!diagnosis && !notCorn &&
    (!diagnosis.diseaseDetected || diagnosis.diseaseDetected.trim().toLowerCase() === "none");
  const diseaseName = diagnosis
    ? notCorn
      ? "Hindi dahon ng mais"
      : healthy
        ? "Malusog ang mais"
        : diagnosis.diseaseNameFil || diagnosis.diseaseDetected || "Hindi matukoy"
    : "";
  const severity = diagnosis?.severity ?? "LOW";
  const severityBars = severity === "LOW" ? 1 : severity === "MEDIUM" ? 2 : 3;
  const severityColor = severity === "LOW" ? "#237A41" : severity === "MEDIUM" ? "#E8731A" : "#C23A3A";
  const confidence = diagnosis?.confidenceLevel ?? null;
  const confidenceBars = confidence === "HIGH" ? 3 : confidence === "MEDIUM" ? 2 : confidence === "LOW" ? 1 : 0;
  const confidenceColor = confidence === "HIGH" ? "#237A41" : confidence === "MEDIUM" ? "#E8731A" : "#C23A3A";
  const steps = (diagnosis?.recommendedAction ?? "")
    .split(/\n+|(?<=[.!?])\s+(?=[A-ZÑ0-9])/)
    .map((t) => t.replace(/^[-•\d.)\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 6);
  const maisyLine = notCorn
    ? "Hindi ko makitang dahon ng mais ito. Subukang kuhanan muli ang isang dahon sa maliwanag na lugar."
    : healthy
      ? "Mukhang malusog ang mais mo! Ituloy lang ang maayos na pag-aalaga."
      : `Mukhang ${diseaseName.toLowerCase()} ito. Narito ang dapat gawin.`;

  const hiddenInputs = (
    <>
      {/* Camera input — opens the back camera directly (no file picker). */}
      <input
        type="file"
        ref={cameraInputRef}
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      {/* Gallery input — opens the photo library without forcing the camera. */}
      <input
        type="file"
        ref={galleryInputRef}
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
    </>
  );

  // ── 2. Checking the photo ──────────────────────────────────────────────────
  if (scanning) {
    const CHECK_STEPS = [
      { title: "Tinitingnan ang dahon", note: "Natanggap ang litrato" },
      { title: "Inaalam kung anong sakit", note: "Gamit ang mga gabay ng pagsasaka" },
      { title: "Isinusulat ang payo", note: "Sa simpleng salita" },
    ];
    return (
      <div className="flex min-h-screen w-full flex-col bg-ulap font-body text-uling">
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col pb-6">
          <header className="flex items-center justify-between gap-3 px-4 pb-3 pt-4">
            <button
              type="button"
              onClick={handleCancelScan}
              aria-label="Ihinto ang pagsusuri at bumalik"
              className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-guhit-strong bg-white text-uling shadow-sm transition active:scale-95"
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
            <h1 className="m-0 flex-1 font-display text-[22px] font-black">Pagsusuri ng Dahon</h1>
            <span className="rounded-full bg-[#E3EADF] px-3 py-1.5 font-display text-sm font-extrabold text-palay-dark">
              Dahon
            </span>
          </header>
          <div className="relative mx-4 h-[220px] overflow-hidden rounded-[28px] bg-[#1C3A26]">
            {imagePreview && (
              <img src={imagePreview} alt="Ang litratong sinusuri" className="h-full w-full object-cover" />
            )}
            <div className="scan-sweep" aria-hidden="true" />
          </div>
          <div className="mx-4 mt-3.5 flex items-center gap-2.5">
            <div className="relative h-[124px] w-[100px] shrink-0">
              <MaisyImage
                src="/assets/maisy/maisy-scan.png"
                alt=""
                className="maisy-tilt absolute bottom-0 left-0.5 h-[120px] w-[96px] object-contain"
              />
              {[64, 76, 88].map((left, i) => (
                <span
                  key={left}
                  aria-hidden="true"
                  className="think-dot absolute top-1 h-2 w-2 rounded-full bg-langit"
                  style={{ left, animationDelay: `${i * 0.2}s` }}
                />
              ))}
            </div>
            <p
              role="status"
              className="m-0 flex-1 rounded-[18px] rounded-bl-[4px] border border-guhit-strong bg-white px-3.5 py-3 font-display text-base font-extrabold leading-snug"
            >
              Sandali lang, sinusuri ko ang bawat bahagi ng dahon.
            </p>
          </div>
          <section
            aria-label="Mga hakbang ng pagsusuri"
            className="mx-4 mt-3.5 flex flex-col gap-3.5 rounded-3xl border border-guhit-strong bg-white p-4"
          >
            <div className="flex flex-col gap-2">
              <p className="m-0 font-display text-[17px] font-black">Sinusuri pa, sandali lang</p>
              <div className="h-2.5 overflow-hidden rounded-full bg-[#E3EADF]">
                <div
                  className="h-full rounded-full bg-palay transition-[width] duration-1000"
                  style={{ width: `${((checkStep + 1) / 3) * 90}%` }}
                />
              </div>
              <p className="m-0 text-sm text-gabi">Karaniwang 10 hanggang 20 segundo.</p>
            </div>
            <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
              {CHECK_STEPS.map((st, i) => (
                <li key={st.title} className="flex items-center gap-3">
                  <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center">
                    {i < checkStep ? (
                      <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-palay text-white">
                        <CheckCircle2 className="h-[18px] w-[18px]" aria-label="Tapos na" />
                      </span>
                    ) : i === checkStep ? (
                      <span
                        aria-label="Ginagawa pa"
                        className="block h-[30px] w-[30px] animate-spin rounded-full border-[3px] border-[#D7E7DA] border-t-palay"
                      />
                    ) : (
                      <span aria-label="Susunod" className="block h-[30px] w-[30px] rounded-full border-[2.5px] border-[#C5CFC1]" />
                    )}
                  </span>
                  <div>
                    <p className="m-0 font-display text-base font-extrabold leading-tight">{st.title}</p>
                    <p className="m-0 text-sm leading-snug text-gabi">{st.note}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <p className="mx-5 mt-3.5 flex items-start gap-2.5 text-[15px] leading-snug text-gabi">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-palay" aria-hidden="true" />
            Huwag munang isara ang app habang sinusuri ang litrato.
          </p>
        </div>
      </div>
    );
  }

  // ── 3. Result ──────────────────────────────────────────────────────────────
  if (diagnosis) {
    return (
      <div className="min-h-screen w-full bg-ulap pb-48 font-body text-uling">
        {hiddenInputs}
        <div className="mx-auto w-full max-w-xl">
          <section aria-label="Litratong sinuri" className="relative h-[280px] overflow-hidden bg-[#1C3A26]">
            {imagePreview && (
              <img src={imagePreview} alt="Ang litratong sinuri" className="h-full w-full object-cover" />
            )}
            <button
              type="button"
              onClick={() => navigate("/farmer")}
              aria-label="Bumalik sa Tahanan"
              className="absolute left-4 top-4 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-white/90 text-uling shadow-md"
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleResetScanner}
              className="absolute right-4 top-4 inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-white/90 px-4 font-display text-[15px] font-black text-uling shadow-md"
            >
              <RotateCcw className="h-[18px] w-[18px]" aria-hidden="true" />
              Kumuha ulit
            </button>
            <p className="absolute inset-x-0 bottom-0 m-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-9 pt-10 text-sm font-bold text-white">
              Kinuha ngayong{" "}
              {(scannedAt ?? new Date()).toLocaleTimeString("fil-PH", { hour: "numeric", minute: "2-digit" })}
              {farmCtx.barangay ? ` · ${farmCtx.barangay}` : ""}
            </p>
          </section>

          <section
            aria-labelledby="sakit"
            className="relative mx-4 -mt-6 flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-[0_12px_30px_rgba(16,33,23,0.14)]"
          >
            <div className="flex items-center gap-2.5 rounded-2xl bg-ulap py-1.5 pl-1.5 pr-3">
              <MaisyImage
                src={notCorn ? "/assets/maisy/maisy-default.png" : healthy ? "/assets/maisy/maisy-happy.png" : "/assets/maisy/maisy-sick.png"}
                alt=""
                className="h-14 w-12 shrink-0 object-contain"
              />
              <p className="m-0 text-[15px] leading-snug">
                <strong>Maisy:</strong> {maisyLine}
              </p>
            </div>
            <div>
              <h1 id="sakit" className="m-0 font-display text-[30px] font-black leading-tight">
                {diseaseName}
              </h1>
              {!healthy && !notCorn && diagnosis.diseaseDetected && diagnosis.diseaseNameFil &&
                diagnosis.diseaseNameFil !== diagnosis.diseaseDetected && (
                  <p className="m-0 text-base text-gabi">{diagnosis.diseaseDetected}</p>
                )}
            </div>
            {!notCorn && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-ulap p-3">
                  <p className="m-0 text-sm text-gabi">Pinsala</p>
                  <p className="m-0 font-display text-lg font-black">
                    {healthy ? "Wala" : SEVERITY_LABEL[severity] ?? "Hindi alam"}
                  </p>
                  <div aria-hidden="true" className="mt-1.5 grid grid-cols-3 gap-1">
                    {[1, 2, 3].map((n) => (
                      <span
                        key={n}
                        className="h-2 rounded-full"
                        style={{ background: !healthy && n <= severityBars ? severityColor : "#E1E7DC" }}
                      />
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl bg-ulap p-3">
                  <p className="m-0 text-sm text-gabi">Kumpiyansa ng AI</p>
                  <p className="m-0 font-display text-lg font-black">
                    {confidence === "HIGH" ? "Mataas" : confidence === "MEDIUM" ? "Katamtaman" : confidence === "LOW" ? "Mababa" : "Hindi alam"}
                  </p>
                  <div aria-hidden="true" className="mt-1.5 grid grid-cols-3 gap-1">
                    {[1, 2, 3].map((n) => (
                      <span
                        key={n}
                        className="h-2 rounded-full"
                        style={{ background: n <= confidenceBars ? confidenceColor : "#E1E7DC" }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
            {confidence && !notCorn && (
              <p className="m-0 text-sm leading-snug text-gabi">{CONFIDENCE_INFO[confidence].hint}</p>
            )}
            {diagnosis.description && <p className="m-0 text-base leading-relaxed">{diagnosis.description}</p>}
            {diagnosis.possibleLookalikes && diagnosis.possibleLookalikes.length > 0 && (
              <p className="m-0 text-[15px] leading-snug">
                <strong>Maaari ring:</strong> {diagnosis.possibleLookalikes.join(", ")}. Mas makakasiguro kung
                ipasusuri.
              </p>
            )}
          </section>

          {steps.length > 0 && (
            <section aria-labelledby="gagawin" className="mx-4 mt-4 flex flex-col gap-3 rounded-3xl border border-guhit bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="gagawin" className="m-0 font-display text-[22px] font-black">
                  Ano ang gagawin
                </h2>
                <span
                  className={`rounded-full px-3 py-1 text-sm font-bold ${
                    diagnosis.grounded ? "bg-palay-soft text-palay-dark" : "bg-mais-soft text-mais-dark"
                  }`}
                >
                  {diagnosis.grounded ? "Batay sa gabay ng DA" : "Pangkalahatang payo ng AI"}
                </span>
              </div>
              <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
                {steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-3 text-base leading-snug">
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-palay font-display text-base font-black text-white"
                    >
                      {i + 1}
                    </span>
                    <span className="pt-1">{step}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Not corn: nothing to base, save or ask about. Only "take again" is offered below. */}
          {!notCorn && (<>
          <section aria-labelledby="batayan" className="mx-4 mt-4 flex flex-col gap-2 rounded-3xl border border-guhit bg-white p-5">
            <h2 id="batayan" className="m-0 flex items-center gap-2 font-display text-lg font-black">
              <BookOpen className="h-5 w-5 text-palay" aria-hidden="true" />
              Pinagbatayan
            </h2>
            {diagnosis.sources && diagnosis.sources.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {diagnosis.sources.map((src) => (
                  <li key={`${src.title}|${src.source}`} className="text-[15px] leading-snug">
                    <strong>{src.title}</strong>
                    {src.source ? <span className="block text-sm text-gabi">{src.source}</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-[15px] leading-snug text-gabi">
                Walang nahanap na katugmang gabay ng DA, kaya pangkalahatang payo ito ng AI.
              </p>
            )}
          </section>

          {!selectedCycle && (
            <section aria-label="Piliin ang sakahan" className="mx-4 mt-4 flex flex-col gap-2 rounded-3xl border border-mais bg-mais-soft p-5">
              <p className="m-0 text-[15px] font-bold text-mais-dark">
                Pumili muna ng sakahan at pananim para maitala ang resultang ito.
              </p>
              <FarmCycleSelector label="Piliin ang sakahan at pananim" />
            </section>
          )}

          <button
            type="button"
            onClick={() => navigate("/farmer/chat")}
            className="mx-4 mt-4 flex min-h-14 w-[calc(100%-2rem)] cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-palay bg-white font-display text-base font-black text-palay"
          >
            <MessageSquare className="h-5 w-5" aria-hidden="true" />
            Magtanong kay Maisy tungkol dito
          </button>
          </>)}
        </div>

        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-guhit bg-white px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
          <div className="mx-auto max-w-xl">
            <p className="m-0 flex items-center gap-2 text-sm text-gabi">
              <Info className="h-4 w-4 shrink-0 text-langit" aria-hidden="true" />
              Gabay lamang ito ng AI. Hindi kapalit ng technician.
            </p>
            {notCorn ? (
              <button
                type="button"
                onClick={handleResetScanner}
                className="mt-2 inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-palay font-display text-base font-black text-white"
              >
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
                Kumuha muli
              </button>
            ) : (
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleLogObservation(false)}
                disabled={logging}
                className="min-h-14 cursor-pointer rounded-2xl border border-guhit-strong bg-white font-display text-base font-black disabled:opacity-60"
              >
                {logging ? "Itinatala…" : "Itala"}
              </button>
              <button
                type="button"
                onClick={() => void handleLogObservation(true)}
                disabled={logging}
                className="inline-flex min-h-14 cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-palay px-2 font-display text-base font-black text-white disabled:opacity-60"
              >
                <UserCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                Ipasuri sa Technician
              </button>
            </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── 1. Camera ──────────────────────────────────────────────────────────────
  return (
    <div className="flex min-h-screen w-full flex-col bg-[#0C1511] font-body text-white">
      {hiddenInputs}
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col">
        <header className="flex items-center gap-3 px-4 pb-2 pt-4">
          <button
            type="button"
            onClick={() => navigate("/farmer")}
            aria-label="Bumalik sa Tahanan"
            className="flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/15"
          >
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
          <h1 className="m-0 flex-1 font-display text-[21px] font-black leading-tight">Suriin ang Pananim</h1>
          {queueCount > 0 && (
            <button
              type="button"
              onClick={handleQueueClick}
              aria-label={`May ${queueCount} talang hindi pa naipapadala`}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-kahel px-3 font-display text-sm font-black text-white"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {queueCount}
            </button>
          )}
        </header>

        <div className="mx-4 mt-1 flex items-center justify-between gap-2.5 rounded-full bg-white/10 py-2 pl-4 pr-2">
          <p className="m-0 min-w-0 truncate text-[15px] leading-snug text-[#E6EFE8]">
            <strong className="text-white">{farmCtx.farmName || "Walang napiling sakahan"}</strong>
            {dap !== null ? ` · ika-${dap} araw` : ""}
          </p>
          <button
            type="button"
            onClick={() => setShowFarmPicker((v) => !v)}
            aria-expanded={showFarmPicker}
            className="min-h-10 shrink-0 cursor-pointer rounded-full border border-white/35 px-4 font-display text-[15px] font-extrabold"
          >
            Palitan
          </button>
        </div>
        {showFarmPicker && (
          <div className="mx-4 mt-2 rounded-3xl bg-white p-3 text-uling">
            <FarmCycleSelector label="Piliin ang sakahan at pananim" />
          </div>
        )}

        <div className="relative mx-4 mt-3 min-h-[300px] flex-1 overflow-hidden rounded-[28px] bg-[#1C3A26]">
          {imagePreview ? (
            <img src={imagePreview} alt="Ang huling litrato" className="absolute inset-0 h-full w-full object-cover opacity-70" />
          ) : (
            <svg viewBox="0 0 358 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 h-full w-full">
              <rect width="358" height="420" fill="#1C3A26" />
              <path d="M-20 430 C 60 300, 120 200, 200 -10 L 236 -10 C 160 200, 104 320, 36 440 Z" fill="#244B31" />
              <path d="M300 440 C 292 320, 320 200, 380 110 L 380 168 C 342 240, 330 330, 342 440 Z" fill="#244B31" />
              <path d="M30 400 C 110 330, 190 230, 330 40 C 300 130, 230 250, 70 410 Z" fill="#4F9A3F" />
              <path d="M50 405 C 160 315, 245 200, 328 46" fill="none" stroke="#8CC572" strokeWidth="3" strokeLinecap="round" />
            </svg>
          )}
          {aiming && (
            <video
              ref={videoRef}
              aria-label="Kuha ng kamera"
              autoPlay
              muted
              playsInline
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${isLive ? "opacity-100" : "opacity-0"}`}
            />
          )}
          {isLive && camera.torch.available && (
            <button
              type="button"
              onClick={() => void camera.toggleTorch()}
              aria-pressed={camera.torch.on}
              aria-label="Ilaw ng kamera"
              className={`absolute bottom-3.5 right-3.5 z-10 flex h-[52px] w-[52px] cursor-pointer items-center justify-center rounded-full ${
                camera.torch.on ? "bg-mais text-uling" : "bg-black/55 text-white"
              }`}
            >
              {camera.torch.on ? <Zap className="h-6 w-6" aria-hidden="true" /> : <ZapOff className="h-6 w-6" aria-hidden="true" />}
            </button>
          )}
          <div className="absolute left-3.5 right-3.5 top-3.5 flex items-end gap-2">
            <MaisyImage src="/assets/maisy/maisy-happy.png" alt="" className="h-[54px] w-[54px] shrink-0 object-contain" />
            <p
              role="status"
              className="m-0 rounded-2xl rounded-bl-[4px] bg-white px-3.5 py-2.5 font-display text-base font-extrabold leading-snug text-uling"
            >
              {imageFile && !diagnosis
                ? "Hindi natapos ang pagsusuri. Subukan muli o kumuha ng bagong litrato."
                : isOffline
                  ? "Walang signal. Kailangan ng signal para masuri ang litrato."
                  : camera.status === "starting"
                    ? "Binubuksan ang kamera. Pindutin ang Payagan o Allow kapag nagtanong ang telepono."
                    : camera.status === "blocked"
                      ? "Hindi pinayagan ang kamera. Pindutin ang Kuhanan, o payagan ang kamera sa settings ng browser."
                      : camera.status === "unavailable"
                        ? "Pindutin ang Kuhanan para buksan ang kamera ng telepono."
                        : "Itapat ang isang dahon sa loob ng guhit, saka pindutin ang Kuhanan."}
            </p>
          </div>
          {!imagePreview && (
            <div aria-hidden="true" className="absolute left-1/2 top-[60%] h-[200px] w-[200px] -translate-x-1/2 -translate-y-1/2">
              <span className="absolute left-0 top-0 h-11 w-11 rounded-tl-[18px] border-l-[5px] border-t-[5px] border-mais" />
              <span className="absolute right-0 top-0 h-11 w-11 rounded-tr-[18px] border-r-[5px] border-t-[5px] border-mais" />
              <span className="absolute bottom-0 left-0 h-11 w-11 rounded-bl-[18px] border-b-[5px] border-l-[5px] border-mais" />
              <span className="absolute bottom-0 right-0 h-11 w-11 rounded-br-[18px] border-b-[5px] border-r-[5px] border-mais" />
            </div>
          )}
          {imageFile && !diagnosis && (
            <button
              type="button"
              onClick={() => void runDiagnosis(imageFile)}
              disabled={isOffline}
              className="absolute bottom-4 left-1/2 inline-flex min-h-12 -translate-x-1/2 cursor-pointer items-center gap-2 rounded-full bg-mais px-5 font-display text-base font-black text-uling disabled:opacity-60"
            >
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              Subukan muli
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 items-center px-4 pb-1 pt-4">
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center gap-1.5 justify-self-center font-display text-[15px] font-extrabold leading-tight"
          >
            <span className="flex h-[60px] w-[60px] items-center justify-center rounded-[18px] bg-white/15">
              <ImageIcon className="h-7 w-7" aria-hidden="true" />
            </span>
            Pumili ng litrato
          </button>
          <button
            type="button"
            onClick={() => void handleShutter()}
            aria-label={imagePreview ? "Kumuha ng bagong litrato" : "Kuhanan ng litrato at suriin"}
            className="flex cursor-pointer flex-col items-center gap-1.5 justify-self-center font-display text-base font-black"
          >
            <span className="flex h-[92px] w-[92px] items-center justify-center rounded-full border-[5px] border-white">
              <span className="flex h-[70px] w-[70px] items-center justify-center rounded-full bg-mais text-uling">
                <Camera className="h-8 w-8" aria-hidden="true" />
              </span>
            </span>
            {imagePreview ? "Kumuha ulit" : "Kuhanan"}
          </button>
          <button
            type="button"
            onClick={() => navigate("/farmer/chat")}
            className="flex cursor-pointer flex-col items-center gap-1.5 justify-self-center font-display text-[15px] font-extrabold leading-tight"
          >
            <span className="flex h-[60px] w-[60px] items-center justify-center rounded-[18px] bg-white/15">
              <MessageSquare className="h-7 w-7" aria-hidden="true" />
            </span>
            Magtanong
          </button>
        </div>

        <p className="mx-4 mb-5 mt-3 flex items-start gap-2.5 text-[15px] leading-snug text-[#C9D8CE]">
          <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          Isang dahon sa bawat litrato, sa maliwanag na lugar. Kailangan ng signal para masuri ito.
        </p>
      </div>
    </div>
  );
};

export default FarmerScannerPage;
