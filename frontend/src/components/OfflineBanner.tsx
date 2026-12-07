/**
 * OfflineBanner — Global connection-status banner.
 *
 * Four states:
 *  A. Offline (no pending)        → amber, "Naka-offline ka. ..."
 *  B. Offline + pending queue     → amber, "Naka-offline • [X] ..."
 *  C. Online + pending queue      → emerald/green, "Balik na online! ..." + "I-sync Ngayon"
 *  D. Online & empty queue        → hidden
 *
 * Copy is in conversational Filipino per AGENTS.md. Placed at the top of the
 * layout (sticky) so it is visible on every route.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { WifiOff, Wifi, RefreshCw, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useNetworkStatus } from "../hooks/useNetworkStatus";
import { useSyncQueue } from "../hooks/useSyncQueue";
import { syncPendingOfflineActions } from "../services/sync.service";

export function OfflineBanner() {
  const isOffline = useNetworkStatus();
  const { pendingCount } = useSyncQueue();
  const [syncing, setSyncing] = useState(false);
  const syncInProgress = useRef(false);
  const hasAttemptedInitialSync = useRef(false);
  const hasPending = pendingCount > 0;

  const isOnline = !isOffline;
  const isOfflineWithPending = isOffline && hasPending;
  const isOnlineWithPending = isOnline && hasPending;

  const syncQueue = useCallback(async (automatic = false) => {
    if (syncInProgress.current || !hasPending) return;
    if (isOffline) {
      if (automatic) return;
      toast.error("Walang koneksyon sa internet!", {
        description:
          "Maaari mong ipadala ang mga tala kapag may signal na.",
      });
      return;
    }
    syncInProgress.current = true;
    setSyncing(true);
    const toastId = toast.loading("Ipinapadala ang mga tala…");
    try {
      const result = await syncPendingOfflineActions();
      if (result.failed > 0) {
        const firstError = result.results.find(
          (item) => item.status !== "SUCCESS",
        )?.error;
        toast.warning("May ilang talang hindi pa naipadala.", {
          id: toastId,
          description: `${result.processed} naipadala; ${result.failed} nanatili sa queue para subukang muli.${firstError ? ` Dahilan: ${firstError}` : ""}`,
        });
      } else {
        toast.success("Naipadala na ang lahat ng tala!", {
          id: toastId,
          description: "Lahat ng nakabinbing record ay naipadala na sa server.",
        });
      }
    } catch {
      toast.error("Hindi natapos ang pagpapadala.", {
        id: toastId,
        description: "Subukan muli kapag may koneksyon na.",
      });
    } finally {
      syncInProgress.current = false;
      setSyncing(false);
    }
  }, [hasPending, isOffline]);

  useEffect(() => {
    const handleOnline = () => {
      void syncQueue(true);
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [syncQueue, hasPending, isOffline]);

  useEffect(() => {
    if (hasAttemptedInitialSync.current || isOffline || !hasPending) return;
    hasAttemptedInitialSync.current = true;
    void syncQueue(true);
  }, [syncQueue, hasPending, isOffline]);

  // Other bars pinned to the top (the farmer page back bar) sit below this one.
  const bannerRef = useRef<HTMLDivElement>(null);
  const visible = isOffline || hasPending;
  useEffect(() => {
    const root = document.documentElement;
    const banner = bannerRef.current;
    if (!visible || !banner) {
      root.style.setProperty("--offline-banner-height", "0px");
      return;
    }
    const update = () => root.style.setProperty("--offline-banner-height", `${banner.offsetHeight}px`);
    update();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(banner);
    return () => {
      observer?.disconnect();
      root.style.setProperty("--offline-banner-height", "0px");
    };
  }, [visible]);

  // State D: online & empty queue → completely hidden.
  if (!visible) return null;

  const bg = isOnlineWithPending
    ? "bg-palay border-palay/70"
    : "bg-kahel border-mais/70";

  return (
    <div
      ref={bannerRef}
      className={`sticky top-0 z-60 px-4 py-3 flex items-center justify-between gap-3 text-white font-bold text-sm shadow-lg border-b transform transition duration-300 ${bg}`}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {isOnlineWithPending ? (
          <>
            <CheckCircle2 className="w-5 h-5 text-palay-soft shrink-0" />
            <span className="text-white">
              May signal na!{" "}
              <span className="font-black">{pendingCount}</span> na tala
              ang hindi pa naipapadala.
            </span>
          </>
        ) : isOfflineWithPending ? (
          <>
            <WifiOff className="w-5 h-5 text-white shrink-0" />
            <span className="text-white">
              Walang signal · <span className="font-black">{pendingCount}</span>{" "}
              tala ang naghihintay maipadala.
            </span>
          </>
        ) : (
          // State A: offline, no pending
          <>
            <WifiOff className="w-5 h-5 text-white shrink-0" />
            <span className="text-white">
              Walang signal. Maaari ka pa ring magtala; ipapadala ito kapag may signal na.
            </span>
          </>
        )}
      </div>

      {isOnlineWithPending && (
        <button
          type="button"
          onClick={() => void syncQueue()}
          disabled={syncing}
          aria-label="Ipadala ngayon ang mga nakatabing tala"
          className="shrink-0 min-h-12 px-4 py-2 rounded-xl bg-white text-palay font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          {syncing ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Ipinapadala…</span>
            </>
          ) : (
            <>
              <Wifi className="w-4 h-4 text-palay" />
              <span>Ipadala ngayon</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
