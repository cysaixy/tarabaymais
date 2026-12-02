/**
 * FarmerSyncQueuePage — Dedicated offline sync queue management
 * Features: View pending items, manual sync, clear queue, retry failed
 */

import React, { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import {
  ChevronLeft,
  RefreshCw,
  Database,
  Wifi,
  WifiOff,
  AlertTriangle,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import { BottomNav } from "../../components/BottomNav";
import {
  getOfflineQueue,
  clearOfflineQueue,
  syncPendingOfflineActions,
  type SyncActionItem,
} from "../../services/sync.service";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";

export const FarmerSyncQueuePage: React.FC = () => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [queue, setQueue] = useState<SyncActionItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    const q = await getOfflineQueue();
    setQueue(q);
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      toast.success("May koneksyon na sa internet!", {
        description: "Maaari mo nang ipadala ang mga nakatabing tala.",
      });
      loadQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast.info("Nawalan ng koneksyon sa internet", {
        description: "Ang mga bagong tala ay itatago sa telepono.",
      });
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [loadQueue]);

  const handleSyncNow = async () => {
    if (queue.length === 0) {
      toast.info("Naipadala na ang lahat!", { description: "Walang nakatabing tala sa iyong telepono." });
      return;
    }
    if (!navigator.onLine) {
      toast.error("Walang koneksyon sa internet!", {
        description: "Hindi pa maipapadala ang mga tala. Mananatili itong ligtas sa telepono hanggang magkaroon ng signal.",
      });
      return;
    }

    setSyncing(true);
    const toastId = toast.loading("Ipinapadala ang mga tala…");

    try {
      const result = await syncPendingOfflineActions();
      loadQueue();
      if (result.failed > 0) {
        const firstError = result.results.find(
          (item) => item.status !== "SUCCESS",
        )?.error;
        toast.warning("May ilang talang hindi pa naipadala.", {
          id: toastId,
          description: `${result.processed} naipadala; ${result.failed} nanatili sa queue.${firstError ? ` Dahilan: ${firstError}` : ""}`,
        });
      } else {
        toast.success("Naipadala na ang lahat ng tala!", {
          id: toastId,
          description: `${result.processed} tala ang naipadala.`,
        });
      }
    } catch {
      toast.error("Hindi natapos ang pagpapadala", {
        id: toastId,
        description: "Nagkaroon ng problema sa network. Nakatago pa rin ang mga tala sa telepono.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleClearQueue = async () => {
    if (queue.length === 0) return;

    const confirmed = window.confirm(
      `Sigurado ka bang gusto mong alisin ang ${queue.length} nakabinbing rekord? Ito ay hindi na maibabalik.`
    );
    if (!confirmed) return;

    setClearing(true);
    try {
      await clearOfflineQueue();
      loadQueue();
      toast.success("Naalis na ang lahat", { description: "Wala nang nakatabing tala." });
    } catch {
      toast.error("Hindi na-clear ang queue", { description: "Subukan muli." });
    } finally {
      setClearing(false);
    }
  };

  const formatActionType = (type: string) => {
    switch (type) {
      case "CREATE_CROP_ACTIVITY": return "Gawain sa Pananim";
      case "CREATE_OBSERVATION": return "Obserbasyon sa Halaman";
      case "CREATE_DISASTER_REPORT": return "Ulat ng Kalamidad";
      default: return type;
    }
  };

  const getActionIcon = (type: string) => {
    switch (type) {
      case "CREATE_CROP_ACTIVITY": return <RefreshCw className="w-4 h-4" />;
      case "CREATE_OBSERVATION": return <AlertTriangle className="w-4 h-4" />;
      case "CREATE_DISASTER_REPORT": return <AlertTriangle className="w-4 h-4" />;
      default: return <Database className="w-4 h-4" />;
    }
  };

  const pendingCount = queue.length;

  return (
    <div className="min-h-screen w-full bg-ulap font-body text-uling">
      <div className="relative mx-auto flex h-dvh w-full max-w-2xl flex-col overflow-hidden">

        {/* Header */}
        <FarmerPageHeader
          eyebrow="Talaan"
          title="Mga talang hindi pa naipapadala"
          subtitle="Itinabi ito sa telepono habang walang signal"
          backTo="/farmer/history"
          backLabel="Bumalik sa Talaan"
          maisy="night"
          actions={
            <>
            <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[13px] font-bold border transition ${
              isOnline
                ? "bg-palay-soft text-palay-dark border-guhit-strong"
                : "bg-mais-soft text-mais-dark border-mais"
            }`}
          >
            {isOnline ? (
              <>
                <Wifi className="w-3 h-3 text-palay" />
                <span>May signal</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3 h-3 text-mais-dark" />
                <span>Walang signal</span>
              </>
            )}
          </div>
            </>
          }
        />

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-5 pb-32 sm:pb-32 space-y-4 overflow-y-auto">

          {/* Sync Card */}
          <div className="w-full bg-white rounded-3xl p-5 border border-guhit space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Database className="w-5 h-5 text-palay stroke-[2.2]" />
                <h2 className="font-display text-[19px] font-black text-uling">
                  Nakatabi sa telepono
                </h2>
              </div>
            </div>

            <p className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-black text-uling">{pendingCount}</span>
              <span className="text-base text-gabi">talang hindi pa naipapadala</span>
            </p>

            <button
              type="button"
              onClick={handleSyncNow}
              disabled={syncing || pendingCount === 0 || !isOnline}
              className={`w-full min-h-14 rounded-2xl font-display font-black text-base flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer shadow-md ${
                pendingCount > 0 && isOnline
                  ? "bg-palay hover:bg-palay-dark text-white"
                  : "bg-guhit text-gabi cursor-not-allowed shadow-none"
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              <span>
                {syncing
                  ? "Ipinapadala…"
                  : pendingCount > 0 && isOnline
                  ? `Ipadala ang ${pendingCount} tala ngayon`
                  : pendingCount > 0
                  ? "Kailangan ng signal para maipadala"
                  : "Naipadala na ang lahat"}
              </span>
            </button>

            {pendingCount > 0 && (
              <button
                type="button"
                onClick={handleClearQueue}
                disabled={clearing}
                className="w-full min-h-12 cursor-pointer rounded-2xl bg-pula-soft hover:bg-pula/20 text-pula-dark font-display font-black text-base flex items-center justify-center gap-2 border border-pula/30 transition disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{clearing ? "Inaalis…" : "Alisin ang lahat"}</span>
              </button>
            )}
          </div>

          {/* Queue Items */}
          <div className="pt-2">
            <h3 className="font-display text-sm font-black text-gabi uppercase tracking-wider">
              Mga nakatabing tala ({pendingCount})
            </h3>
          </div>

          {pendingCount === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-guhit/80 space-y-2">
              <CheckCircle2 className="w-16 h-16 text-palay mx-auto" />
              <p className="text-sm font-bold text-gabi">Walang nakatabing tala</p>
              <p className="text-[13px] text-gabi/70">Naipadala na ang lahat ng tala</p>
            </div>
          ) : (
            <div className="space-y-3 pb-6">
              {queue.map((q) => {
                
                const expanded = expandedId === q.clientRefId;
                return (
                  <div
                    key={q.clientRefId}
                    className="bg-white rounded-2xl border border-guhit/80 shadow-xs overflow-hidden hover:border-guhit-strong transition"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : q.clientRefId)}
                      className="w-full p-4 flex justify-between items-start gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-mais-soft flex items-center justify-center text-mais-dark shrink-0">
                          {getActionIcon(q.actionType)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="font-display text-[15px] font-bold text-uling truncate">
                              {q.displayTitle || formatActionType(q.actionType)}
                            </h4>
                          </div>
                          <p className="text-[13px] text-gabi/70 mt-0.5">
                            {q.clientTimestamp ? new Date(q.clientTimestamp).toLocaleString("fil-PH") : "Walang petsa"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="rounded-full bg-mais-soft text-mais-dark font-extrabold text-[13px] px-2 py-0.5 border border-mais/60">
 Hindi pa
 </span>
                        <ChevronLeft className={`w-4 h-4 text-gabi/70 transition-transform ${expanded ? "rotate-180" : ""}`} />
                      </div>
                    </button>

                    {expanded && (
                      <div className="px-4 pb-4 border-t border-guhit/70 pt-3 bg-ulap/50">
                        <div className="space-y-2 text-sm text-gabi">
                          <div className="bg-white p-3 rounded-xl border border-guhit/80">
                            <p className="font-bold text-uling">Uri ng tala</p>
                            <p className="text-gabi">{formatActionType(q.actionType)}</p>
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-guhit/80">
                            <p className="font-bold text-uling">Numero ng tala</p>
                            <p className="font-mono text-gabi break-all">{q.clientRefId}</p>
                          </div>
                          
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

        </main>

        {/* Bottom Nav */}
        <BottomNav active="history" />

      </div>
    </div>
  );
};

export default FarmerSyncQueuePage;