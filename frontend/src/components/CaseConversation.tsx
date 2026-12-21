import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import {
  getCaseThread,
  postCaseMessage,
  type CaseKind,
  type CaseThreadMessage,
} from "../services/case.service";
import { tagalogRelativeTime } from "../lib/relativeTime";

interface CaseConversationProps {
  caseType: CaseKind;
  caseId: string;
  /** The viewer's user id, to tell "Ikaw" from the technician. */
  viewerId?: string;
}

/**
 * Farmer-side follow-up conversation on one case: shows replies after the
 * first recommendation and lets the farmer send a question back.
 * Large tap targets and plain Filipino per the screen rules in
 * docs/System_Technical_Overview.md (section 3).
 */
export const CaseConversation: React.FC<CaseConversationProps> = ({
  caseType,
  caseId,
  viewerId,
}) => {
  const [messages, setMessages] = useState<CaseThreadMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      const { messages: m } = await getCaseThread(caseType, caseId);
      setMessages(m);
    } catch {
      /* offline: keep whatever is shown */
    } finally {
      setLoading(false);
    }
  }, [caseType, caseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    if (!navigator.onLine) {
      toast.error("Walang internet. Ipadala muli kapag may signal na.");
      return;
    }
    setSending(true);
    try {
      const msg = await postCaseMessage(caseType, caseId, body);
      setMessages((prev) => [...prev, msg]);
      setText("");
      toast.success("Naipadala sa technician.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hindi naipadala. Subukan muli.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
      <p className="text-[11px] font-black uppercase tracking-wide text-slate-500">
        Usapan sa Technician
      </p>

      {loading ? (
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Kinukuha ang mga mensahe…
        </p>
      ) : messages.length === 0 ? (
        <p className="text-xs text-slate-500">
          Wala pang dagdag na mensahe. May tanong pa? Isulat sa ibaba.
        </p>
      ) : (
        <ul className="space-y-2 max-h-64 overflow-y-auto">
          {messages.map((m) => {
            const mine = viewerId ? m.sender.id === viewerId : m.sender.role === "FARMER";
            return (
              <li key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                <span className="text-[10px] font-bold text-slate-500 px-1">
                  {mine ? "Ikaw" : `${m.sender.firstName} ${m.sender.lastName}`.trim() || "Technician"}
                  {" · "}
                  {tagalogRelativeTime(m.createdAt)}
                </span>
                <p
                  className={`max-w-[90%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${
                    mine ? "bg-[#0a6b45] text-white" : "bg-emerald-50 text-emerald-950 border border-emerald-200"
                  }`}
                >
                  {m.body}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex items-stretch gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void send();
            }
          }}
          maxLength={4000}
          aria-label="Isulat ang tanong sa technician"
          placeholder="Isulat ang tanong…"
          className="flex-1 min-h-12 rounded-xl border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0a6b45]"
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={!text.trim() || sending}
          aria-label="Ipadala"
          className="min-h-12 min-w-12 px-4 rounded-xl bg-[#0a6b45] text-white font-black text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span className="hidden sm:inline">Ipadala</span>
        </button>
      </div>
    </div>
  );
};
