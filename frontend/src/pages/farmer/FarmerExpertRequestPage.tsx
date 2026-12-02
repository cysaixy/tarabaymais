import React, { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import {
  RefreshCw,
  UserCheck,
  Send,
  Clock,
  MessageSquare,
  Sparkles,
  HelpCircle,
} from "lucide-react";
import { createObservation } from "../../services/observation.service";
import { getCasePipeline, type ExpertCase } from "../../services/case.service";
import { queueOfflineAction } from "../../services/sync.service";
import { useFarmContext } from "../../hooks/useFarmContext";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { ApiError } from "../../lib/api";
import { FarmCycleSelector } from "../../components/FarmCycleSelector";
import { caseStatusDisplay, CASE_STATUS_TIMELINE } from "../../lib/caseStatus";
import { parseLegacyCaseDescription } from "../../lib/parseLegacyCaseDescription";
import { useSyncQueue } from "../../hooks/useSyncQueue";
import { QUEUE_UPDATED_EVENT } from "../../lib/offlineQueue";
import { CaseConversation } from "../../components/CaseConversation";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";

export const FarmerExpertRequestPage: React.FC = () => {

  const farmCtx = useFarmContext();
  const { selectedCycle } = useFarmSelection();
  const cropCycleId = selectedCycle?.id ?? "";

  // Tab State
  const [activeTab, setActiveTab] = useState<"request" | "status">("request");

  const { pendingCount: queueCount } = useSyncQueue();

  // Form Fields
  const [subject, setSubject] = useState<string>("");
  const [problemDescription, setProblemDescription] = useState<string>("");

  const [submitting, setSubmitting] = useState(false);

  // Expert Cases List
  const [expertCases, setExpertCases] = useState<ExpertCase[]>([]);
  const [casesLoading, setCasesLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const refreshCases = useCallback(async () => {
    if (activeTab !== "status") return;
    setCasesLoading(true);
    try {
      const res = await getCasePipeline();
      setExpertCases(res.expertCases || []);
    } catch {
      setExpertCases([]);
    } finally {
      setCasesLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    void refreshCases();
  }, [refreshCases]);

  useEffect(() => {
    window.addEventListener(QUEUE_UPDATED_EVENT, refreshCases);
    return () => window.removeEventListener(QUEUE_UPDATED_EVENT, refreshCases);
  }, [refreshCases]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) {
      toast.error("Pakilagay ang paksa o pamagat ng inyong katanungan.");
      return;
    }
    if (!problemDescription.trim()) {
      toast.error("Pakilarawan ang problema sa taniman.");
      return;
    }

    if (!cropCycleId) {
      toast.error("Walang napiling pananim.", {
        description: "Pumili ng sakahan at pananim sa itaas.",
      });
      return;
    }

    setSubmitting(true);

    const submissionTitle = subject
      .trim()
      .startsWith("[Hinihinging Tulong sa LGU Technician]")
      ? subject.trim()
      : `[Hinihinging Tulong sa LGU Technician] ${subject.trim()}`;
    const cleanDescription = problemDescription.trim();

    try {
      // High severity observation triggers auto-escalation to expertRequest in backend
      await createObservation({
        cropCycleId,
        title: submissionTitle,
        description: cleanDescription,
        severity: "HIGH",
      });

      toast.success("Naipadala na sa technician!", {
        description: `Matatanggap ito ng tanggapan ng agrikultura sa ${farmCtx.municipality || "iyong bayan"}.`,
      });

      setActiveTab("status");
    } catch (err) {
      // Only queue on a genuine connectivity failure; a 4xx/5xx must surface.
      const isNetworkError =
        (err instanceof ApiError && err.isNetworkError) || !navigator.onLine;
      const isTemporaryServerError =
        err instanceof ApiError &&
        (err.status >= 500 || err.status === 408 || err.status === 429);

      if (!isNetworkError && !isTemporaryServerError) {
        console.error("Expert request submit failed:", err);
        const description =
          err instanceof ApiError
            ? err.message
            : "Nagkaroon ng problema. Tingnan ang isinulat mo at subukan muli.";
        toast.error("Hindi Naipadala ang Kahilingan", { description });
        setSubmitting(false);
        return;
      }

      try {
        await queueOfflineAction({
          actionType: "CREATE_OBSERVATION",
          displayTitle: `Humingi ng Tulong: ${subject.trim()}`,
          payload: {
            cropCycleId,
            title: submissionTitle,
            description: cleanDescription,
            severity: "HIGH",
          },
        });
      } catch (queueError) {
        console.error("Could not save expert request to offline queue:", queueError);
        toast.error("Hindi naitabi ang kahilingan", {
          description:
            "Hindi naipadala at hindi rin naitabi sa telepono ang kahilingan. Pakisubukan muli.",
        });
        return;
      }

      toast.info("Naitabi muna sa telepono", {
        description: isNetworkError
          ? `Walang signal ngayon. Ipapadala ito kapag may signal na. (${queueCount + 1} ang nakatabi)`
          : "Hindi pa maipadala ngayon. Nasa telepono ang kahilingan at ipapadala ito mamaya.",
      });

      setActiveTab("status");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-ulap pb-10 font-body text-uling">
      {/* Responsive Container: Mobile Viewport (412x917 edge-to-edge) vs Tablet/Desktop Card (md/lg) */}
      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col">
        {/* ========================================================= */}
        {/* 1. TOP HEADER (Deep Emerald #03543f)                      */}
        {/* ========================================================= */}
        <FarmerPageHeader
          eyebrow="Humingi ng tulong"
          title="Itanong sa technician"
          subtitle={`${farmCtx.municipality ? `${farmCtx.municipality}, ` : ""}Cagayan`}
          maisy="happy"
          backLabel="Bumalik sa Tahanan"
        />

        {/* ========================================================= */}
        {/* 2. TOP SEGMENTED SWITCHER (DALAWANG TAB)                  */}
        {/* ========================================================= */}
        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div className="w-full bg-guhit/80 p-1 rounded-2xl flex items-center">
            <button
              type="button"
              onClick={() => setActiveTab("request")}
              className={`flex-1 py-2.5 rounded-xl text-[15px] font-extrabold transition-all cursor-pointer text-center ${
                activeTab === "request"
                  ? "bg-palay text-white shadow-md"
                  : "text-gabi hover:text-uling"
              }`}
            >
              Humingi ng Tulong
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("status")}
              className={`flex-1 py-2.5 rounded-xl text-[15px] font-extrabold transition-all cursor-pointer text-center ${
                activeTab === "status"
                  ? "bg-palay text-white shadow-md"
                  : "text-gabi hover:text-uling"
              }`}
            >
              Katayuan ng Kaso
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 3. MAIN CARD CONTENT CONTAINER                            */}
        {/* ========================================================= */}
        <main className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto">
          {activeTab === "request" ? (
            <div className="w-full bg-white rounded-3xl p-5 shadow-sm border border-guhit/80 space-y-5">
              {/* Context Header - Shows selected farm/cycle from FarmCycleSelector */}
              <div className="rounded-2xl border border-guhit-strong/80 bg-palay-soft/50 p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-palay flex items-center justify-center text-white shrink-0">
                  <HelpCircle className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-extrabold text-sm text-palay-dark leading-tight">
                    Humingi ng tulong sa technician
                  </p>
                  <p className="text-sm text-palay/90 mt-0.5 leading-snug">
                    Ipapadala ang tanong mo sa tanggapan ng agrikultura ng{" "}
                    <strong>
                      {farmCtx.municipality || "iyong bayan"}
                    </strong>
                    . Pumili ng pananim sa ibaba.
                  </p>
                </div>
              </div>

              {/* Shared farm + crop cycle selector (drives cropCycleId) */}
              <FarmCycleSelector label="Para saang pananim ang tulong?" />

              {/* Field 1: Paksa / Pamagat */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-uling">
                  Ano ang problema?
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Halimbawa: Naninilaw ang dahon"
                  className="w-full rounded-2xl border-2 border-guhit-strong bg-white px-3.5 py-3 text-[15px] font-semibold text-uling outline-none focus:border-palay transition"
                />
              </div>

              {/* Field 2: Buong Paliwanag */}
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-uling">
                  Ikuwento ang buong detalye
                </label>
                <textarea
                  rows={5}
                  value={problemDescription}
                  onChange={(e) => setProblemDescription(e.target.value)}
                  placeholder="Ano ang nakikita mo? Kailan ito nagsimula? Ano na ang ginawa mo?"
                  className="w-full rounded-2xl border-2 border-guhit-strong bg-white p-3.5 text-sm font-medium outline-none focus:border-palay transition placeholder:text-gabi/70 leading-relaxed resize-none"
                />
              </div>

              {/* Helpful Tips */}
              <div className="rounded-xl border border-mais bg-mais-soft/80 p-3 space-y-1.5">
                <p className="text-[13px] font-black text-mais-dark uppercase tracking-wide flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Para mas mabilis ang sagot
                </p>
                <ul className="text-[13px] text-mais-dark space-y-1 pl-4 list-disc">
                  <li>
                    Ilarawan ang kulay at hugis ng pinsala, at kung nasa dahon o tangkay
                  </li>
                  <li>
                    Sabihin kung ilang ektarya ang apektado at anong binhi ng mais
                  </li>
                  <li>
                    Kunan din ng litrato ang dahon gamit ang dilaw na <strong>kamera</strong> sa Tahanan
                  </li>
                </ul>
              </div>

              {/* Oversized Submit Button */}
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
                ) : (
                  <>
                    <Send className="w-5 h-5 stroke-[2.4]" />
                    <span>Ipadala sa technician</span>
                  </>
                )}
              </button>

              {/* Offline Hint */}
              <p className="text-center text-[13px] text-gabi/70">
                Walang signal? Itatabi ito sa telepono at ipapadala kapag may signal na.
              </p>
            </div>
          ) : (
            /* ========================================================= */
            /* TAB 2: STATUS NG KASO (CASES)                             */
            /* ========================================================= */
            <div className="space-y-3">
              <div className="bg-white rounded-3xl p-5 shadow-sm border border-guhit/80 space-y-3">
                <div className="flex justify-between items-center border-b border-guhit pb-3">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-palay" />
                    <h3 className="font-display font-extrabold text-base text-uling">
                      Mga hiniling na tulong sa technician
                    </h3>
                  </div>
                  <span className="text-[13px] font-bold text-gabi">
                    {expertCases.length} Tala
                  </span>
                </div>

                {casesLoading ? (
                  <div className="py-8 text-center text-sm text-gabi/70 flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-palay" />
                    <span>
                      Kinukuha ang mga sagot…
                    </span>
                  </div>
                ) : expertCases.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <Clock className="w-8 h-8 text-gabi/70 mx-auto" />
                    <p className="text-sm font-semibold text-gabi">
                      Wala pang naipapasang katanungan sa technician.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("request")}
                      className="text-sm font-bold text-palay hover:underline"
                    >
                      Magpadala ng bagong katanungan →
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {expertCases.map((ec) => {
                      const display = caseStatusDisplay(ec.status);
                      const expanded = expandedId === ec.id;
                      const isRejected = ec.status === "REJECTED";
                      return (
                        <div
                          key={ec.id}
                          className="rounded-2xl border border-guhit bg-ulap/70 overflow-hidden hover:border-guhit-strong transition"
                        >
                          {/* Header row — tap to expand */}
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(expanded ? null : ec.id)
                            }
                            className="w-full p-4 flex justify-between items-start gap-2 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <h4 className="font-display font-extrabold text-[15px] text-uling truncate">
                                {ec.observation?.title ||
                                  "Katanungan sa Taniman"}
                              </h4>
                              <p className="text-[13px] text-gabi/70 mt-0.5">
                                Kaso #{ec.id.slice(0, 8)}
                                {ec.createdAt
                                  ? ` • ${new Date(ec.createdAt).toLocaleDateString("fil-PH", { month: "short", day: "numeric", year: "numeric" })}`
                                  : ""}
                              </p>
                            </div>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[13px] font-black border shrink-0 ${display.badge}`}
                            >
                              {display.label}
                            </span>
                          </button>

                          {expanded && (
                            <div className="px-4 pb-4 space-y-3 border-t border-guhit/70 pt-3">
                              {/* Status timeline (skipped for rejected) */}
                              {!isRejected && (
                                <div className="flex items-center justify-between">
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

                              {ec.observation?.description && (
                                <div>
                                  <p className="text-[13px] font-black uppercase tracking-wide text-gabi mb-1">
                                    Detalye
                                  </p>
                                  <p className="text-[13px] text-gabi bg-white p-2.5 rounded-xl border border-guhit/80 leading-snug whitespace-pre-line">
                                    {
                                      parseLegacyCaseDescription(
                                        ec.observation.description,
                                      ).message
                                    }
                                  </p>
                                </div>
                              )}

                              {ec.assignedTechnician && (
                                <p className="flex items-center gap-1.5 text-[13px] text-gabi">
                                  <UserCheck className="w-3.5 h-3.5 text-palay shrink-0" />
                                  Technician:{" "}
                                  <strong className="text-uling">
                                    {ec.assignedTechnician.firstName}{" "}
                                    {ec.assignedTechnician.lastName}
                                  </strong>
                                  {ec.assignedTechnician.phone
                                    ? ` • ${ec.assignedTechnician.phone}`
                                    : ""}
                                </p>
                              )}

                              {/* Technician's Official Recommendation */}
                              {ec.recommendation ? (
                                <div className="rounded-xl border border-guhit-strong bg-palay-soft/80 p-3 space-y-1">
                                  <div className="flex items-center gap-1.5 text-sm font-black text-palay-dark">
                                    <Sparkles className="w-3.5 h-3.5 text-palay" />
                                    <span>
                                      Payo ng technician:
                                    </span>
                                  </div>
                                  <p className="text-sm text-palay-dark font-medium leading-relaxed whitespace-pre-line">
                                    {ec.recommendation}
                                  </p>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 text-[13px] text-mais-dark bg-mais-soft p-2 rounded-xl border border-mais">
                                  <MessageSquare className="w-3.5 h-3.5 text-mais-dark shrink-0" />
                                  <span>
                                    Naghihintay ng tugon mula sa nakatalagang
                                    technician sa{" "}
                                    {farmCtx.municipality || "iyong bayan"}
                                    .
                                  </span>
                                </div>
                              )}

                              {ec.status === "REJECTED" && ec.rejectionReason ? (
                                <div className="rounded-xl border border-pula/40 bg-pula-soft p-3 text-sm text-pula-dark">
                                  <strong className="block mb-0.5">Hindi tinanggap ang kahilingan:</strong>
                                  {ec.rejectionReason}
                                </div>
                              ) : null}

                              <CaseConversation
                                caseType="EXPERT_REQUEST"
                                caseId={ec.id}
                              />
                            </div>
                          )}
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

export default FarmerExpertRequestPage;
