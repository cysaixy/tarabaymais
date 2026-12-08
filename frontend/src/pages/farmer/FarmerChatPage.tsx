import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { notifyAnswerReady } from "../../lib/answerReadyNotice";
import { toast } from "sonner";
import {
  RefreshCw,
  Bot,
  ShieldCheck,
  ArrowRight,
  Send,
  MessageSquarePlus,
  Sprout,
  Globe,
} from "lucide-react";
import { BottomNav } from "../../components/BottomNav";
import {
  aiErrorMessage,
  sendRagChat,
  getChatHistory,
  clearServerChatHistory,
} from "../../services/ai.service";
import { getOfflineQueue } from "../../services/sync.service";
import { useFarmContext } from "../../hooks/useFarmContext";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { useAuth } from "../../context/authContext";
import { ApiError } from "../../lib/api";
import { FarmCycleSelector } from "../../components/FarmCycleSelector";
import {
  loadChatThread,
  saveChatThread,
  clearChatThread,
  type StoredChatMessage,
} from "../../lib/chatStore";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";
import { AnswerLanguagePicker } from "../../components/farmer/AnswerLanguagePicker";
import { initialChatLanguage, rememberChatLanguage } from "../../lib/chatLanguage";
import { MaisyAnswer } from "../../components/farmer/MaisyAnswer";
import { MaisyAccuracyNote } from "../../components/farmer/MaisyAccuracyNote";

type ChatMessage = StoredChatMessage;

const QUICK_PROMPTS = [
  "Ano ang tamang abono habang lumalaki ang mais?",
  "Paano kontrolin ang harabas sa murang mais?",
  "Kailan ang tamang oras ng pag-ani?",
];

export const FarmerChatPage: React.FC = () => {
  const navigate = useNavigate();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const farmCtx = useFarmContext();
  const { selectedCycle } = useFarmSelection();
  const { profile } = useAuth();

  // Chat-only "General" mode: ask without any farm context. This does NOT
  // touch the shared FarmSelection (other pages keep their default). When on,
  // the effective cycle is empty → no cropCycleId sent, uses the general thread.
  const [generalMode, setGeneralMode] = useState(false);
  // Backup language for Maisy's answers, used when the question's language is unclear.
  // Sent with each question; the server remembers it too.
  const [language, setLanguage] = useState(() =>
    initialChatLanguage(profile?.farmerProfile?.preferredLanguage),
  );
  const cropCycleId = generalMode ? "" : selectedCycle?.id || "";

  const [queueCount, setQueueCount] = useState(0);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);

  // Compute Days After Planting from planting date
  const computeDAP = (plantingDate?: string): number | null => {
    if (!plantingDate) return null;
    const planted = new Date(plantingDate);
    if (isNaN(planted.getTime())) return null;
    const ms = Date.now() - planted.getTime();
    return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
  };

  const dap = computeDAP(farmCtx.plantingDate) ?? null;
  const farmerName = profile
    ? `${profile.firstName} ${profile.lastName}`.trim()
    : "Magsasaka";

  const farmData = {
    farmName: farmCtx.farmName || "Aking Sakahan",
    farmerName,
    municipality: farmCtx.municipality || "inyong lugar",
    barangay: farmCtx.barangay || "",
    variety: farmCtx.variety || "Mais",
    dap,
    cropCycleId,
  };

  // Static welcome shown at the top of an empty thread (no fake citations).
  const welcomeMessage = (): ChatMessage => ({
    id: "msg-initial",
    role: "assistant",
    text: `Magandang araw! Ako si Maisy, katuwang mo sa pagtatanim ng mais dito sa Cagayan. Ano ang maitutulong ko ngayon?`,
    timestamp: new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
  });

  // Messages are bound to the thread key they belong to in a SINGLE state
  // object. This makes it impossible for a thread's messages to be saved under
  // another thread's key during a switch (the earlier mix-up): `thread.key`
  // and `thread.messages` always move together.
  const [thread, setThread] = useState<{
    key: string;
    messages: ChatMessage[];
  }>(() => {
    const saved = loadChatThread(cropCycleId);
    return {
      key: cropCycleId,
      messages: saved.length > 0 ? saved : [welcomeMessage()],
    };
  });
  const messages = thread.messages;

  // Load queue count on mount
  useEffect(() => {
    getOfflineQueue().then((q) => {
      if (q.length > 0) {
        setQueueCount(q.length);
      }
    });
  }, []);

  // Swap the loaded thread whenever the effective cycle (or general mode)
  // changes. Loads that key's saved conversation; never carries messages over.
  useEffect(() => {
    if (thread.key === cropCycleId) return;
    const saved = loadChatThread(cropCycleId);
    setThread({
      key: cropCycleId,
      messages: saved.length > 0 ? saved : [welcomeMessage()],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropCycleId]);

  // Persist against the thread's OWN key, so writes always land in the right
  // bucket even mid-switch.
  useEffect(() => {
    const hasRealMessages = thread.messages.some((m) => m.id !== "msg-initial");
    if (hasRealMessages) saveChatThread(thread.key, thread.messages);
  }, [thread]);

  // The server keeps the chat too (survives a new or reset phone). When it has
  // more than this phone does, show the server copy. Offline: keep local copy.
  useEffect(() => {
    if (!navigator.onLine) return;
    let cancelled = false;
    const key = cropCycleId;
    getChatHistory(key || undefined)
      .then((serverMessages) => {
        if (cancelled || serverMessages.length === 0) return;
        setThread((prev) => {
          if (prev.key !== key) return prev;
          const localReal = prev.messages.filter((m) => m.id !== "msg-initial").length;
          // The server copy also carries technician checks, so it wins unless this phone has more.
          if (serverMessages.length < localReal) return prev;
          return {
            key,
            messages: serverMessages.map((m) => ({
              id: m.id,
              role: m.role,
              text: m.content,
              timestamp: new Date(m.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
              ...(m.sources ? { sources: m.sources } : {}),
              ...(m.grounding ? { grounding: m.grounding } : {}),
              ...(m.review ? { review: m.review } : {}),
            })),
          };
        });
      })
      .catch(() => {
        /* offline or older backend: local history is still shown */
      });
    return () => {
      cancelled = true;
    };
  }, [cropCycleId]);

  const handleNewConversation = () => {
    clearChatThread(cropCycleId);
    void clearServerChatHistory(cropCycleId || undefined).catch(() => {});
    setThread({ key: cropCycleId, messages: [welcomeMessage()] });
    toast.info("Bagong usapan", {
      description: "Nabura ang nakaraang usapan.",
    });
  };

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (messages.length <= 1 && !loading) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    // Pin this exchange to the thread it started in. If the user switches
    // farm/general mid-request, the answer still lands in the original thread.
    const sendKey = cropCycleId;
    const appendToSendThread = (...msgs: ChatMessage[]) =>
      setThread((prev) =>
        prev.key === sendKey
          ? { ...prev, messages: [...prev.messages, ...msgs] }
          : prev,
      );

    const timeStr = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    // Append user message immediately
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: trimmed,
      timestamp: timeStr,
    };
    appendToSendThread(userMsg);
    setPrompt("");
    setLoading(true);

    try {
      const response = await sendRagChat(trimmed, sendKey || undefined, thread.messages, language);
      const botMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        text: response.answer,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        sources: response.sources,
        grounding: response.grounding,
        farmContextUsed: response.farmContextUsed,
      };
      appendToSendThread(botMsg);
      void notifyAnswerReady({
        answer: response.answer,
        fallback: response.fallback ?? false,
        onView: () => {
          navigate("/farmer/chat");
          setTimeout(
            () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }),
            150,
          );
        },
      });
    } catch (err) {
      // No fabricated answers. Surface an honest error bubble (no citations)
      // and let the farmer retry. Distinguish offline from a server error.
      const offline =
        (err instanceof ApiError && err.isNetworkError) || !navigator.onLine;
      const errorText = offline
        ? "Walang koneksyon sa internet ngayon, kaya hindi ko masagot ang tanong. Pakisubukan muli kapag may signal na."
        : aiErrorMessage(err);

      const botMsg: ChatMessage = {
        id: `assistant-error-${Date.now()}`,
        role: "assistant",
        text: errorText,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
      appendToSendThread(botMsg);
      toast.error(offline ? "Walang koneksyon" : "Hindi nakuha ang sagot", {
        description: "Hindi nasagot ni Maisy ang tanong.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleQueueClick = async () => {
    const q = await getOfflineQueue();
    if (q.length > 0) {
      toast.info("Mga talang hindi pa naipapadala", {
        description: `May ${q.length} talang nakatabi sa telepono. Ipapadala ito kapag may signal na.`,
      });
    } else {
      toast.info("Mga talang hindi pa naipapadala", {
        description: "Naipadala na ang lahat ng tala.",
      });
    }
  };

  return (
    <div className="min-h-screen w-full bg-ulap font-body text-uling">
      {/* Responsive Container: Mobile Viewport (412x917 edge-to-edge) vs Tablet/Desktop Card (md/lg/xl) */}
      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-between overflow-x-clip">
        {/* ========================================================= */}
        {/* 1. TOP HEADER (Deep Emerald #03543f)                      */}
        {/* ========================================================= */}
        <FarmerPageHeader
          title="Maisy"
          subtitle={
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-palay" />
              Laging handang tumulong
            </span>
          }
          maisy="default"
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
        {/* 2. RAG SUB-HEADER CONTEXT BAR (Dark Emerald #023c2c)      */}
        {/* ========================================================= */}
        <p className="mx-4 mt-3 inline-flex items-center gap-1.5 self-start rounded-full bg-palay-soft px-3.5 py-2 font-display text-sm font-black text-palay-dark">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          May sanggunian ang sagot na galing sa gabay
        </p>
        <MaisyAccuracyNote />

        {/* ========================================================= */}
        {/* 2b. FARM CONTEXT SELECTOR + NEW CONVERSATION             */}
        {/* ========================================================= */}
        <div className="w-full bg-ulap border-b border-guhit px-4 sm:px-5 py-3 space-y-2.5">
          <AnswerLanguagePicker
            value={language}
            onChange={(next) => {
              setLanguage(next);
              rememberChatLanguage(next);
            }}
          />

          {/* Mode toggle: farm-grounded vs general (no farm context) */}
          <div className="w-full bg-guhit/70 p-1 rounded-2xl flex items-center">
            <button
              type="button"
              onClick={() => setGeneralMode(false)}
              className={`flex-1 min-h-10 rounded-xl text-sm font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                !generalMode
                  ? "bg-palay text-white shadow-sm"
                  : "text-gabi hover:text-uling"
              }`}
            >
              <Sprout className="w-3.5 h-3.5" />
              <span>Aking sakahan</span>
            </button>
            <button
              type="button"
              onClick={() => setGeneralMode(true)}
              className={`flex-1 min-h-10 rounded-xl text-sm font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                generalMode
                  ? "bg-palay text-white shadow-sm"
                  : "text-gabi hover:text-uling"
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Kahit anong tanong</span>
            </button>
          </div>

          {/* Farm selector only in farm-context mode */}
          {!generalMode && (
            <FarmCycleSelector label="Tungkol sa aling sakahan?" />
          )}

          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-medium text-gabi">
              {generalMode
                ? "Hindi gagamitin ang impormasyon ng iyong sakahan."
                : cropCycleId
                  ? "Ibabagay ni Maisy ang sagot sa napiling pananim."
                  : "Pumili ng pananim para bumagay ang sagot sa iyong sakahan."}
            </p>
            <button
              type="button"
              onClick={handleNewConversation}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-guhit-strong bg-white px-3 text-sm font-bold text-gabi hover:bg-ulap active:scale-95 transition shrink-0 cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4 text-palay" />
              <span>Bagong usapan</span>
            </button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* 3. CHAT CONVERSATION AREA                                 */}
        {/* ========================================================= */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Messages Stream */}
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              {msg.role === "user" ? (
                <div className="max-w-[88%] sm:max-w-md rounded-2xl rounded-br-none bg-palay p-4 text-base leading-relaxed text-white shadow-sm">
                  <p className="whitespace-pre-line font-medium">{msg.text}</p>
                  <div className="mt-2 text-right text-[13px] text-white/80">{msg.timestamp}</div>
                </div>
              ) : (
                <MaisyAnswer
                  text={msg.text}
                  sources={msg.sources}
                  grounding={msg.grounding}
                  review={msg.review ?? null}
                  footer={
                    <div className="mt-2 text-right text-[13px] text-gabi/70">{msg.timestamp}</div>
                  }
                />
              )}

              {msg.farmContextUsed && (
                <span className="mt-1.5 inline-flex max-w-[88%] items-center gap-1 rounded-lg border border-guhit-strong bg-palay-soft px-2 py-0.5 text-[13px] font-bold text-palay-dark sm:max-w-md">
                  <Sprout className="h-3 w-3 shrink-0 text-palay" aria-hidden="true" />
                  <span>Batay sa {farmData.variety}, {farmData.dap} araw mula pagtatanim</span>
                </span>
              )}
            </div>
          ))}

          {/* Assistant Loading State */}
          {loading && (
            <div className="flex items-center gap-2 text-sm text-gabi italic p-3 bg-white rounded-2xl border border-guhit w-fit">
              <Bot className="w-4 h-4 text-palay animate-spin" />
              <span>Hinahanap ni Maisy ang sagot sa mga gabay…</span>
            </div>
          )}

          {/* Quick Prompts Suggestions (Visible when messages count is low) */}
          {messages.length <= 2 && (
            <div className="space-y-2 pt-2">
              {QUICK_PROMPTS.map((qp, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(qp)}
                  className="w-full min-h-12 rounded-3xl border-2 border-palay bg-white hover:bg-palay-soft/60 active:scale-[0.99] px-4 py-2.5 text-left text-sm font-semibold text-uling shadow-sm flex items-center justify-between transition cursor-pointer"
                >
                  <span>{qp}</span>
                  <ArrowRight className="w-4 h-4 text-palay shrink-0 ml-2 stroke-[2.2]" />
                </button>
              ))}
            </div>
          )}

          <div ref={messagesEndRef} className="scroll-mb-48" />
        </div>

        {/* ========================================================= */}
        {/* 4. FLOATING INPUT BAR                                     */}
        {/* ========================================================= */}
        <div className="sticky bottom-0 z-20 border-t border-guhit bg-white/95 px-3 pb-[104px] pt-3 backdrop-blur-md sm:px-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage(prompt);
            }}
            className="flex items-center gap-2 max-w-full"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Magtanong kay Maisy…"
              className="min-w-0 min-h-13 flex-1 rounded-full border-2 border-guhit-strong bg-white px-4 text-base font-medium focus:border-palay focus:ring-[3px] focus:ring-mais text-uling outline-none transition"
            />

            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="w-13 h-13 rounded-full bg-palay hover:bg-palay-dark text-white flex items-center justify-center shrink-0 shadow-md transition active:scale-95 cursor-pointer disabled:opacity-40"
              aria-label="Ipadala ang tanong"
            >
              <Send className="w-5 h-5 -translate-x-0.5 translate-y-0.5" />
            </button>
          </form>
        </div>

        {/* ========================================================= */}
        {/* 5. FIXED BOTTOM NAVIGATION BAR                            */}
        {/* ========================================================= */}
        <BottomNav active="chat" badgeCount={queueCount} />
      </div>
    </div>
  );
};

export default FarmerChatPage;
