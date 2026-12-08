import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  CheckCheck,
  ChevronRight,
  Clock,
  CloudRainWind,
  HandHelping,
  MapPin,
  Sprout,
  X,
} from "lucide-react";
import { tagalogRelativeTime } from "../lib/relativeTime";
import {
  deriveNotifications,
  loadReadNotificationIds,
  saveReadIds,
  type DerivedNotification,
  type NotifType,
} from "../lib/notificationReadTracking";
import type { ExpertCase, DisasterReport } from "../services/case.service";

// ─── Component ────────────────────────────────────────────────────────────────

interface NotificationBellProps {
  userId: string;
  expertCases: ExpertCase[];
  disasterCases: DisasterReport[];
  onOpenCase: (caseId: string, type: NotifType) => void;
  onViewAll: () => void;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const MAX_VISIBLE = 8;

const TYPE_STYLE: Record<
  NotifType,
  { label: string; icon: typeof Sprout; badge: string; text: string }
> = {
  KONSULTASYON: {
    label: "Konsultasyon",
    icon: Sprout,
    badge: "bg-palay-soft text-palay-dark",
    text: "text-palay-dark",
  },
  DISASTER: {
    label: "Ulat ng Pinsala",
    icon: CloudRainWind,
    badge: "bg-mais-soft text-mais-dark",
    text: "text-mais-dark",
  },
};

export const NotificationBell: React.FC<NotificationBellProps> = ({
  userId,
  expertCases,
  disasterCases,
  onOpenCase,
  onViewAll,
  isOpen,
  onOpenChange,
}) => {
  const bellRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() =>
    loadReadNotificationIds(userId),
  );

  const isControlled = isOpen !== undefined;
  const panelOpen = isOpen ?? open;
  const bellId = useId();
  const panelId = useId();

  const allNotifs = React.useMemo(
    () => deriveNotifications(expertCases, disasterCases),
    [expertCases, disasterCases],
  );

  const visibleNotifs = allNotifs.slice(0, MAX_VISIBLE);
  const unreadCount = allNotifs.filter((n) => !readIds.has(n.id)).length;

  useEffect(() => { saveReadIds(userId, readIds); }, [userId, readIds]);
  useEffect(() => {
    setReadIds(loadReadNotificationIds(userId));
  }, [userId]);

  // ── Open / close ───────────────────────────────────────────────────────────

  const setPanelOpen = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) setOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [isControlled, onOpenChange],
  );

  const openPanel = useCallback(() => setPanelOpen(true), [setPanelOpen]);
  const closePanel = useCallback(() => {
    setPanelOpen(false);
    setTimeout(() => bellRef.current?.focus(), 0);
  }, [setPanelOpen]);

  // Move focus into the panel when opened
  useEffect(() => {
    if (panelOpen) {
      const first = panelRef.current?.querySelector<HTMLElement>(
        "button, [href], input, [tabindex]:not([tabindex='-1'])",
      );
      first?.focus();
    }
  }, [panelOpen]);

  // Escape key closes the panel
  useEffect(() => {
    if (!panelOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePanel();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [panelOpen, closePanel]);

  // Outside-click: only close if the click landed OUTSIDE both bell and panel.
  // Uses "click" (not "mousedown") so row buttons always fire their onClick first.
  useEffect(() => {
    if (!panelOpen) return;
    const handler = (e: MouseEvent) => {
      const bell = bellRef.current;
      if (!bell || bell.getClientRects().length === 0) return;

      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        !bell.contains(e.target as Node)
      ) {
        closePanel();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [panelOpen, closePanel]);

  const markAllRead = () => {
    setReadIds(new Set(allNotifs.map((n) => n.id)));
  };

  const handleRowClick = useCallback(
    (notif: DerivedNotification) => {
      setReadIds((prev) => new Set([...prev, notif.id]));
      closePanel();
      requestAnimationFrame(() => {
        onOpenCase(notif.caseId, notif.type);
      });
    },
    [closePanel, onOpenCase],
  );

  return (
    <div className="relative">
      {/* Bell button */}
      <button
        ref={bellRef}
        id={bellId}
        type="button"
        onClick={() => (panelOpen ? closePanel() : openPanel())}
        aria-label={`Mga abiso, ${unreadCount} bago`}
        aria-haspopup="true"
        aria-expanded={panelOpen}
        aria-controls={panelId}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-guhit bg-white text-gabi transition hover:bg-ulap hover:text-uling focus-visible:outline focus-visible:outline-2 focus-visible:outline-palay active:scale-95 cursor-pointer shadow-2xs"
      >
        <Bell className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-pula text-[10px] font-bold text-white shadow-xs"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Backdrop (mobile) */}
      {panelOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 md:hidden pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* Dropdown panel: bottom sheet on mobile, dropdown on desktop */}
      {panelOpen && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Mga Abiso"
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl md:absolute md:inset-x-auto md:bottom-auto md:right-0 md:top-full md:mt-2 md:max-h-[70vh] md:w-[420px] md:rounded-2xl md:border md:border-guhit"
        >
          {/* Grab handle (mobile only) */}
          <div className="flex shrink-0 justify-center pt-2 md:hidden" aria-hidden="true">
            <span className="h-1.5 w-10 rounded-full bg-guhit-strong" />
          </div>

          {/* Header */}
          <div className="shrink-0 border-b border-guhit px-4 pb-2 pt-2 md:pt-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="whitespace-nowrap font-display text-xl font-black text-uling">
                  Mga Abiso
                </h2>
                {unreadCount > 0 && (
                  <span className="shrink-0 rounded-full bg-pula px-2.5 py-0.5 text-sm font-bold text-white">
                    {unreadCount} bago
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={closePanel}
                aria-label="Isara ang mga abiso"
                className="-mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-gabi transition hover:bg-ulap focus-visible:outline focus-visible:outline-2 focus-visible:outline-langit cursor-pointer"
              >
                <X className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="-ml-2 inline-flex min-h-[48px] items-center gap-2 rounded-xl px-2 text-[15px] font-bold text-langit transition hover:bg-langit-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-langit cursor-pointer"
              >
                <CheckCheck className="h-5 w-5" aria-hidden="true" />
                Markahan lahat bilang nabasa
              </button>
            )}
          </div>

          {/* List */}
          {visibleNotifs.length === 0 ? (
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ulap">
                <BellOff className="h-8 w-8 text-gabi" aria-hidden="true" />
              </span>
              <p className="text-base font-bold text-uling">
                Wala pang bagong abiso
              </p>
              <p className="text-sm text-gabi">
                Dito lalabas ang mga bagong kaso at ulat.
              </p>
            </div>
          ) : (
            <ul
              role="list"
              className="min-h-0 flex-1 divide-y divide-guhit overflow-y-auto overscroll-contain"
            >
              {visibleNotifs.map((notif) => {
                const isUnread = !readIds.has(notif.id);
                const style = TYPE_STYLE[notif.type];
                const TypeIcon = style.icon;
                return (
                  <li key={notif.id}>
                    <button
                      type="button"
                      onClick={() => handleRowClick(notif)}
                      className={[
                        "relative flex w-full items-start gap-3 py-3.5 pl-4 pr-3 text-left transition hover:bg-ulap active:bg-guhit focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-langit cursor-pointer",
                        isUnread ? "bg-langit-soft/50" : "bg-white",
                      ].join(" ")}
                    >
                      {isUnread && (
                        <span
                          className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-langit"
                          aria-hidden="true"
                        />
                      )}

                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${style.badge}`}
                        aria-hidden="true"
                      >
                        <TypeIcon className="h-6 w-6" strokeWidth={2} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-bold ${style.text}`}>
                          {style.label}
                          {isUnread && <span className="sr-only">, hindi pa nabasa</span>}
                        </p>
                        <p
                          className={[
                            "mt-0.5 line-clamp-2 break-words text-base leading-snug",
                            isUnread ? "font-bold text-uling" : "font-semibold text-gabi",
                          ].join(" ")}
                        >
                          {notif.title}
                        </p>

                        {(notif.highPriority || notif.requestsTechnician) && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {notif.highPriority && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-pula-soft px-2.5 py-0.5 text-sm font-bold text-pula-dark">
                                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                                Mataas na priyoridad
                              </span>
                            )}
                            {notif.requestsTechnician && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-langit-soft px-2.5 py-0.5 text-sm font-bold text-langit-dark">
                                <HandHelping className="h-4 w-4" aria-hidden="true" />
                                Humihingi ng tulong
                              </span>
                            )}
                          </div>
                        )}

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-gabi">
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="truncate">{notif.subline}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                            {tagalogRelativeTime(notif.createdAt)}
                          </span>
                        </div>
                      </div>

                      <ChevronRight
                        className="mt-3 h-5 w-5 shrink-0 text-gabi/60"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Footer */}
          {visibleNotifs.length > 0 && (
            <div className="shrink-0 border-t border-guhit bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => {
                  closePanel();
                  onViewAll();
                }}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-langit text-base font-bold text-white transition hover:bg-langit-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-langit active:scale-[0.98] cursor-pointer"
              >
                Tingnan lahat ng kaso
                {allNotifs.length > MAX_VISIBLE && ` (${allNotifs.length})`}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
