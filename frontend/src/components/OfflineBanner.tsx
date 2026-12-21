/**
 * OfflineBanner — Global connection-status banner.
 *
 * Four states:
 *  A. Offline (no pending)        → light amber, "Walang signal" + you can still record
 *  B. Offline + pending queue     → light amber, "Walang signal" + [X] records saved on the phone
 *  C. Online + pending queue      → light green, "May signal na!" + "Ipadala ngayon"
 *  D. Online & empty queue        → hidden
 *
 * Dark text on a light background stays readable in bright sunlight.
 * Copy is in conversational Filipino per the screen rules in
 * docs/System_Technical_Overview.md (section 3). Placed at the top of the
 * layout (sticky) so it is visible on every route.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { WifiOff, Wifi, RefreshCw, Send } from "lucide-react";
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

  const tone = isOnlineWithPending
    ? {
        bar: "bg-palay-soft border-palay",
        icon: "bg-palay text-white",
        title: "text-palay-dark",
      }
    : {
        bar: "bg-mais-soft border-kahel",
        icon: "bg-kahel text-white",
        title: "text-mais-dark",
      };
  const StatusIcon = isOnlineWithPending ? Wifi : WifiOff;

  return (
    <div
      ref={bannerRef}
      role="status"
      aria-live="polite"
      className={`sticky top-0 z-60 border-b-2 shadow-sm transition-colors duration-300 ${tone.bar}`}
    >
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-2.5">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tone.icon}`}
          aria-hidden="true"
        >
          <StatusIcon className="h-5 w-5" strokeWidth={2.4} />
        </span>

        <div className="min-w-0 flex-1 leading-snug">
          <p className={`m-0 font-display text-base font-black ${tone.title}`}>
            {isOnlineWithPending ? "May signal na!" : "Walang signal"}
          </p>
          <p className="m-0 text-sm font-semibold text-uling">
            {isOnlineWithPending ? (
              <>
                <span className="font-black">{pendingCount}</span> tala ang hindi pa
                naipapadala.
              </>
            ) : isOfflineWithPending ? (
              <>
                <span className="font-black">{pendingCount}</span> tala ang nakatabi sa
                telepono. Ipapadala ito kapag may signal na.
              </>
            ) : (
              // State A: offline, nothing waiting
              "Puwede ka pa ring magtala. Ipapadala ito kapag may signal na."
            )}
          </p>
        </div>

        {isOnlineWithPending && (
          <button
            type="button"
            onClick={() => void syncQueue()}
            disabled={syncing}
            aria-label="Ipadala ngayon ang mga nakatabing tala"
            className="flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-palay px-4 text-sm font-black text-white shadow-sm transition hover:bg-palay-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-palay active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {syncing ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Ipinapadala…</span>
              </>
            ) : (
              <>
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Ipadala ngayon</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
