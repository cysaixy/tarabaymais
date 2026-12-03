import React, { useEffect, useMemo, useState } from "react";
import { getCaseThread, type ExpertCase } from "../../services/case.service";
import type { ConsultFilterKey, ConsultationItem } from "./types";
import { parseLegacyCaseDescription } from "../../lib/parseLegacyCaseDescription";
import { parseFarmerMessage, parseSubject } from "./messageParser";
import { StatusChips } from "./StatusChips";
import { ThreadList } from "./ThreadList";
import { FarmerContactBar } from "./FarmerContactBar";
import { MessageList } from "./MessageList";
import { MaisySuggestion } from "./MaisySuggestion";
import { ReplyBox } from "./ReplyBox";
import { KonsultasyonViewSkeleton } from "./KonsultasyonSkeletons";
import { SearchInput } from "../SearchInput";
import { matchesSearch } from "../../lib/search";
import { registeredLocationKey } from "../../data/cagayanBarangays";

export interface KonsultasyonViewProps {
  expertCases: ExpertCase[];
  isLoading?: boolean;
  error?: string | null;
  /** Resolves to false when the reply was not sent, so the text is kept. */
  onSendReply: (caseId: string, reply: string) => Promise<boolean | void> | void;
  isSendingReply?: boolean;
  /** Key from registeredLocationKey; empty shows every place. */
  selectedLocationKey?: string;
  /** Case to open first, e.g. the one clicked in Buod. */
  initialCaseId?: string | null;
}

export const KonsultasyonView: React.FC<KonsultasyonViewProps> = ({
  expertCases,
  isLoading = false,
  error = null,
  onSendReply,
  isSendingReply = false,
  selectedLocationKey = "",
  initialCaseId = null,
}) => {
  const [activeFilter, setActiveFilter] = useState<ConsultFilterKey>("Lahat");
  const [selectedConsultationId, setSelectedConsultationId] = useState<string | null>(initialCaseId);
  const [replyInput, setReplyInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // 1. Filter by top bar if location selected
  const casesMatchingLocation = useMemo(() => {
    if (!selectedLocationKey) return expertCases;
    return expertCases.filter((c) => {
      const farm = c.observation?.cropCycle?.farm;
      return registeredLocationKey(farm?.municipality ?? "", farm?.barangay ?? "") === selectedLocationKey;
    });
  }, [expertCases, selectedLocationKey]);

  // 2. Map ExpertCase records into clean ConsultationItem shape
  const allConsultations: ConsultationItem[] = useMemo(() => {
    return casesMatchingLocation.map((c) => {
      const parsedLegacy = parseLegacyCaseDescription(c.observation?.description);
      const parsedSub = parseSubject(c.observation?.title);

      let farmerName = "";
      if (c.observation?.farmer?.firstName || c.observation?.farmer?.lastName) {
        farmerName = `${c.observation.farmer.firstName || ""} ${c.observation.farmer.lastName || ""}`.trim();
      } else if (c.observation?.cropCycle?.farm?.farmer?.firstName || c.observation?.cropCycle?.farm?.farmer?.lastName) {
        farmerName = `${c.observation.cropCycle.farm.farmer.firstName || ""} ${c.observation.cropCycle.farm.farmer.lastName || ""}`.trim();
      } else if (parsedLegacy.farmerName) {
        farmerName = parsedLegacy.farmerName;
      } else if (c.observation?.cropCycle?.farm?.name) {
        const cleanedFarm = c.observation.cropCycle.farm.name.replace(/^(\[DEMO\]\s*)?Sakahan ni\s*/i, "").trim();
        if (cleanedFarm) farmerName = cleanedFarm;
      }
      if (!farmerName) farmerName = "Magsasaka";

      const phone =
        c.observation?.farmer?.phone ||
        c.observation?.cropCycle?.farm?.farmer?.phone ||
        "";
      const barangay =
        c.observation?.cropCycle?.farm?.barangay ||
        parsedLegacy.barangay ||
        "Hindi alam ang barangay";

      const isAnswered = Boolean(c.recommendation) || c.status === "RESOLVED";
      const status: "Bago" | "Sinagot" = isAnswered ? "Sinagot" : "Bago";

      const hasTechnicianRequest =
        parsedSub.hasTechnicianRequest || parsedLegacy.requestedTechnicianHelp;

      // Messages
      const messages: ConsultationItem["messages"] = [];

      const rawFarmerText = parsedLegacy.message || c.observation?.description || "";
      if (rawFarmerText.trim()) {
        const parsedMsg = parseFarmerMessage(rawFarmerText);
        messages.push({
          photoUrl: c.observation?.imageUrl ?? null,
          id: `msg-farmer-${c.id}`,
          from: "farmer",
          text: parsedMsg.cleanText || rawFarmerText,
          tag: parsedMsg.tag,
          sentAt: c.createdAt || null,
        });
      }

      if (c.recommendation && c.recommendation.trim()) {
        messages.push({
          id: `msg-officer-${c.id}`,
          from: "officer",
          text: c.recommendation.trim(),
          sentAt: c.resolvedAt || c.createdAt || null,
        });
      }

      const maisySuggestion =
        c.observation?.aiDiagnosis?.recommendedAction ?? null;

      return {
        id: c.id,
        farmerName,
        phone,
        barangay,
        subject: parsedSub.cleanSubject,
        hasTechnicianRequest,
        status,
        messages,
        maisySuggestion,
        rawStatus: c.status,
        createdAt: c.createdAt,
      };
    });
  }, [casesMatchingLocation]);

  // 3. Search (name, phone, barangay, subject, message text)
  const searchedConsultations = useMemo(() => {
    if (!searchQuery.trim()) return allConsultations;
    return allConsultations.filter((item) =>
      matchesSearch(
        searchQuery,
        [
          item.farmerName,
          item.barangay,
          item.subject,
          item.status,
          ...item.messages.map((m) => m.text),
        ],
        [item.phone],
      ),
    );
  }, [allConsultations, searchQuery]);

  // 4. Compute chip counts (reflects the search)
  const chipCounts = useMemo<Record<ConsultFilterKey, number>>(() => {
    const counts: Record<ConsultFilterKey, number> = {
      Bago: 0,
      Sinagot: 0,
      Lahat: searchedConsultations.length,
    };

    searchedConsultations.forEach((item) => {
      if (counts[item.status] !== undefined) {
        counts[item.status] += 1;
      }
    });

    return counts;
  }, [searchedConsultations]);

  // 5. Filter according to active chip
  const filteredConsultations = useMemo(() => {
    if (activeFilter === "Lahat") return searchedConsultations;
    return searchedConsultations.filter((item) => item.status === activeFilter);
  }, [searchedConsultations, activeFilter]);

  // 5. Select default consultation
  const activeConsultation = useMemo(() => {
    if (filteredConsultations.length === 0) return null;
    const found = filteredConsultations.find((item) => item.id === selectedConsultationId);
    return found || filteredConsultations[0] || null;
  }, [filteredConsultations, selectedConsultationId]);

  // Follow-up messages saved on the server (farmer replies + later staff replies).
  // Stored with the case id they belong to, so switching cases never shows
  // another case's follow-ups while the new thread loads.
  const [thread, setThread] = useState<{
    caseId: string | null;
    messages: ConsultationItem["messages"];
  }>({ caseId: null, messages: [] });
  const [threadVersion, setThreadVersion] = useState(0);
  const activeId = activeConsultation?.id ?? null;

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    getCaseThread("EXPERT_REQUEST", activeId)
      .then(({ messages }) => {
        if (cancelled) return;
        setThread({
          caseId: activeId,
          messages: messages.map((m) => ({
            id: m.id,
            from: m.sender.role === "FARMER" ? "farmer" : "officer",
            text: m.body,
            sentAt: m.createdAt,
          })),
        });
      })
      .catch(() => {
        // Older backend or offline: show only the original question/answer.
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, threadVersion]);

  const conversationMessages = useMemo(
    () => [
      ...(activeConsultation?.messages ?? []),
      ...(thread.caseId === activeId ? thread.messages : []),
    ],
    [activeConsultation, thread, activeId],
  );

  const handleSend = async () => {
    if (!activeConsultation || !replyInput.trim() || isSendingReply) return;
    // Stay on this case even if a newer one arrives or the filter moves it.
    setSelectedConsultationId(activeConsultation.id);
    const sent = await onSendReply(activeConsultation.id, replyInput.trim());
    if (sent === false) return;
    setReplyInput("");
    setActiveFilter("Lahat");
    setThreadVersion((v) => v + 1);
  };

  return (
    <div>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-5 font-body text-uling sm:px-7">
        {/* Header */}
        <header className="flex flex-col gap-3 w-full">
          <h1 className="m-0 font-display text-[28px] font-black leading-tight sm:text-[32px]">
            Konsultasyon
          </h1>

          <SearchInput
            value={searchQuery}
            onChange={(v) => {
              setSearchQuery(v);
              setSelectedConsultationId(null);
            }}
            label="Maghanap ng konsultasyon"
            placeholder="Hanapin: pangalan, telepono, barangay, o tanong"
            resultLabel={`${searchedConsultations.length} konsultasyong tugma`}
            className="w-full md:max-w-xl"
          />

          <StatusChips
            selected={activeFilter}
            onSelect={(chip) => {
              setActiveFilter(chip);
              setSelectedConsultationId(null);
            }}
            counts={chipCounts}
          />
        </header>

        {/* Inline error alert */}
        {error ? (
          <div
            role="alert"
            className="w-full bg-pula-soft text-pula-dark rounded-2xl p-4 text-[15px] font-semibold"
          >
            {error}
          </div>
        ) : null}

        {/* Loading state */}
        {isLoading ? (
          <KonsultasyonViewSkeleton />
        ) : filteredConsultations.length === 0 ? (
          /* Empty state for filter: Show message in left column, hide right panel */
          <div className="w-full lg:grid lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-4 w-full bg-white border border-guhit rounded-3xl p-8 text-center text-gabi text-[15px] font-semibold flex flex-col items-center gap-3">
              {searchQuery.trim() ? (
                <>
                  <span>Walang tugma sa “{searchQuery.trim()}”.</span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="min-h-11 rounded-xl border-2 border-guhit px-4 text-[15px] font-bold text-uling hover:bg-ulap cursor-pointer"
                  >
                    Burahin ang hinahanap
                  </button>
                </>
              ) : (
                "Walang konsultasyon sa napiling katayuan."
              )}
            </div>
          </div>
        ) : (
          /* Main 12-column grid */
          <div className="flex flex-col lg:grid lg:grid-cols-12 gap-4 items-start w-full">
            {/* Left column (columns 1-4): Thread List */}
            <div className="w-full lg:col-span-4 flex flex-col gap-2.5">
              <ThreadList
                threads={filteredConsultations}
                selectedId={activeConsultation?.id || null}
                onSelect={(id) => {
                  setSelectedConsultationId(id);
                  setReplyInput("");
                }}
              />
            </div>

            {/* Right column (columns 5-12): Conversation Panel */}
            {activeConsultation ? (
              <div className="w-full lg:col-span-8 flex flex-col rounded-3xl overflow-hidden bg-white border border-guhit ">
                {/* a) Farmer Contact Bar (Compact) */}
                <FarmerContactBar consultation={activeConsultation} />

                {/* b) Messages List */}
                <MessageList
                  subject={activeConsultation.subject}
                  messages={conversationMessages}
                />

                {/* c) Maisy Suggestion + Reply Box */}
                <div className="px-5 sm:px-7 pt-4 pb-6 flex flex-col gap-3 border-t border-guhit">
                  <MaisySuggestion
                    suggestion={activeConsultation.maisySuggestion}
                    onUseSuggestion={(text) => setReplyInput(text)}
                  />

                  <ReplyBox
                    value={replyInput}
                    onChange={(text) => {
                      setSelectedConsultationId(activeConsultation.id);
                      setReplyInput(text);
                    }}
                    onSend={handleSend}
                    isSending={isSendingReply}
                  />
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};
