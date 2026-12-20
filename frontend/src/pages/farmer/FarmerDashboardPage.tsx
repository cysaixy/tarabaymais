import { MaisyImage } from "../../components/MaisyImage";
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  RefreshCw,
  ClipboardCheck,
  Camera,
  UserCheck,
  AlertTriangle,
  ChevronRight,
  X,
  Tractor,
  LogOut,
  Wifi,
  WifiOff,
  Eye,
  MessageCircle,
} from "lucide-react";
import { useNotifications } from "../../hooks/useNotifications";
import { NotificationBell } from "../../components/NotificationBell";
import { BottomNav } from "../../components/BottomNav";
import {
  listObservations,
  type ObservationRecord,
} from "../../services/observation.service";
import type { WeatherData } from "../../services/weather.service";
import { MAISY_IMAGES, resolveMaisyState } from "../../lib/maisyMood";
import {
  getOfflineQueue,
  syncPendingOfflineActions,
  type SyncActionItem,
} from "../../services/sync.service";
import { useAuth } from "../../context/authContext";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { QUEUE_UPDATED_EVENT } from "../../lib/offlineQueue";
import { FarmCycleSelector } from "../../components/FarmCycleSelector";
import { useNetworkStatus } from "../../hooks/useNetworkStatus";
import { useSyncQueue } from "../../hooks/useSyncQueue";
import { DynamicWeatherCard } from "../../components/farmer/DynamicWeatherCard";
import { computeDAP, HARVEST_TARGET_DAP, FARMER_STAGES, farmerStage, resolveGrowthStage } from "../../lib/farmerStage";












// ─── Component ──────────────────────────────────────────────────────────────

export const FarmerDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const isOffline = useNetworkStatus();
  useSyncQueue();
  const { profile, logout } = useAuth();
  useNotifications({ autoRegister: true, showForegroundToast: true });
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast.info("Naka-logout ka na", {
        description: "Salamat sa paggamit ng Tarabay-Mais.",
      });
      navigate("/login", { replace: true });
    } finally {
      setLoggingOut(false);
      setConfirmLogout(false);
    }
  };

  // ── Farm Context from the shared FarmSelection (single source of truth) ───
  const {
    selectedFarm,
    selectedCycle,
    loading: selectionLoading,
  } = useFarmSelection();

  const farmContextLoading = selectionLoading;

  // ── Maisy follows the weather and corn alerts ─────────────────────────────
  const [showForecast, setShowForecast] = useState(false);
  const [dashboardWeather, setDashboardWeather] = useState<WeatherData | null>(null);
  const [cycleObservations, setCycleObservations] = useState<ObservationRecord[]>([]);
  useEffect(() => {
    const cycleId = selectedCycle?.id;
    if (!cycleId) {
      setCycleObservations([]);
      return;
    }
    let cancelled = false;
    listObservations(cycleId)
      .then((obs) => {
        if (!cancelled) setCycleObservations(obs);
      })
      .catch(() => {
        // Offline / error: Maisy just follows the weather.
        if (!cancelled) setCycleObservations([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCycle?.id]);
  const maisy = React.useMemo(
    () => resolveMaisyState(dashboardWeather, cycleObservations),
    [dashboardWeather, cycleObservations],
  );
  const farmContext = React.useMemo(() => {
    if (!selectedFarm) return null;
    return {
      farmName: selectedFarm.name,
      municipality: selectedFarm.municipality,
      barangay: selectedFarm.barangay,
      variety: selectedCycle?.variety || selectedCycle?.cropType || "Mais",
      areaHectares: Number(selectedFarm.areaHectares),
      ownership: "",
      cropCycleId: selectedCycle?.id ?? "",
      farmId: selectedFarm.id,
      dap: selectedCycle ? computeDAP(selectedCycle.plantingDate) : null,
      plantingDate: selectedCycle?.plantingDate ?? "",
    };
  }, [selectedFarm, selectedCycle]);

  const [queueCount, setQueueCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [queue, setQueue] = useState<SyncActionItem[]>([]);

  // Keep the rendered queue list in sync with IndexedDB (writes, clears, and
  // cross-tab syncs dispatch QUEUE_UPDATED_EVENT via sync.service).
  useEffect(() => {
    const refresh = async () => {
      setQueue(await getOfflineQueue());
    };
    refresh();
    if (typeof window === "undefined") return;
    window.addEventListener(QUEUE_UPDATED_EVENT, refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.removeEventListener(QUEUE_UPDATED_EVENT, refresh);
      window.removeEventListener("online", refresh);
    };
  }, []);

  const [activeModal, setActiveModal] = useState<"queue" | "profile" | null>(null);

  // The Esc key closes an open window, like the X button.
  useEffect(() => {
    if (!activeModal) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setActiveModal(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeModal]);

  // Load offline queue count on mount.
  useEffect(() => {
    getOfflineQueue().then((q) => setQueueCount(q.length));
  }, []);

  // ── Farmer display name from auth context ────────────────────────────────
  const farmerName = profile
    ? `${profile.firstName} ${profile.lastName}`.trim()
    : "";

  // ── Sync ─────────────────────────────────────────────────────────────────
  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const result = await syncPendingOfflineActions();
      if (result.total === 0) {
        toast.info("Walang nakatabing tala.");
      } else if (result.failed > 0) {
        setQueueCount(result.failed);
        toast.warning("May ilang talang hindi pa naipadala.", {
          description: `${result.processed} naipadala; ${result.failed} ang nakatabi pa at susubukan muli.`,
        });
      } else {
        setQueueCount(0);
        toast.success("Naipadala na ang lahat ng tala!", {
          description:
            "Wala nang nakatabi sa iyong telepono.",
        });
      }
    } catch {
      toast.error("Hindi natapos ang pagpapadala.", {
        description: "Subukan muli kapag may signal.",
      });
    } finally {
      setSyncing(false);
    }
  };

  // History, the scanner, chat, activity, observation and damage-report
  // forms each have their own page (the dashboard's tiles and bottom nav go
  // there). The old in-dashboard windows for them were never opened, so they
  // have been removed.

  // ── Derived lifecycle values ──────────────────────────────────────────────
  const dap = farmContext?.dap ?? null;
  const growthStage = dap !== null ? resolveGrowthStage(dap) : null;

  // ── Render ────────────────────────────────────────────────────────────────
  const stage = dap !== null ? farmerStage(dap) : null;
  const daysLeft = dap !== null ? Math.max(HARVEST_TARGET_DAP - dap, 0) : null;
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Magandang umaga" : hour < 18 ? "Magandang hapon" : "Magandang gabi";
  const todayLabel = new Intl.DateTimeFormat("fil-PH", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
  const firstName = profile?.firstName?.trim() ?? "";
  const initials =
    `${profile?.firstName?.[0] ?? ""}${profile?.lastName?.[0] ?? ""}`.toUpperCase() || "M";
  const mainActions = [
    { title: "Suriin ang Pananim", note: "Kuhanan ng litrato ang dahon", icon: Camera, path: "/farmer/scanner", tone: "bg-palay text-white" },
    { title: "Iulat ang Pinsala", note: "Bagyo, baha o peste", icon: AlertTriangle, path: "/farmer/disaster", tone: "bg-pula text-white" },
    { title: "Magtanong kay Maisy", note: "Sasagot agad, kahit gabi", icon: MessageCircle, path: "/farmer/chat", tone: "bg-mais text-uling" },
    { title: "Humingi ng Tulong", note: "Sa technician ng LGU", icon: UserCheck, path: "/farmer/expert-request", tone: "bg-langit text-white" },
  ];
  const otherActions = [
    { title: "Magtala ng Gawain", note: "Abono, patubig, pag-spray", icon: ClipboardCheck, path: "/farmer/activity" },
    { title: "Itala ang Napansin", note: "Sintomas sa pananim", icon: Eye, path: "/farmer/observation" },
  ];

  return (
    <div className="min-h-screen w-full bg-ulap pb-32 font-body text-uling">
      <div className="relative mx-auto flex min-h-screen w-full max-w-2xl flex-col">
        {/* ── HERO: greeting and Maisy ─────────────────────────────────────── */}
        <section
          aria-labelledby="bati"
          className="relative overflow-hidden rounded-b-[36px] bg-bukid px-5 pb-4 pt-4"
        >
          <svg
            viewBox="0 0 390 400"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            className="absolute inset-0 h-full w-full"
          >
            <rect width="390" height="400" fill="#E3F0DC" />
            <circle cx="330" cy="70" r="34" fill="#F6E6A8" />
            <path d="M0 250 L60 214 L120 238 L190 200 L260 236 L330 206 L390 228 L390 400 L0 400 Z" fill="#CBE0C2" />
            <path d="M0 300 C 90 268, 200 296, 390 270 L390 400 L0 400 Z" fill="#AED09E" />
            <path d="M0 350 C 120 326, 260 344, 390 318 L390 400 L0 400 Z" fill="#8CBE76" />
          </svg>

          <div className="relative flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveModal("profile")}
              aria-label="Aking account"
              aria-expanded={activeModal === "profile"}
              aria-haspopup="true"
              className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-palay font-display text-base font-black text-white shadow-md"
            >
              {initials}
            </button>
            <div className="flex items-center gap-2">
              {isOffline ? (
                <span
                  role="status"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/90 px-3 font-display text-sm font-extrabold text-gabi"
                >
                  <WifiOff className="h-4 w-4" aria-hidden="true" />
                  Walang signal
                </span>
              ) : queueCount > 0 ? (
                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={syncing}
                  aria-label={`May ${queueCount} talang hindi pa naipapadala. Ipadala ngayon.`}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-kahel px-3.5 font-display text-sm font-black text-white shadow-md disabled:opacity-70"
                >
                  <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
                  {syncing ? "Ipinapadala…" : `Ipadala ang ${queueCount}`}
                </button>
              ) : (
                <span
                  role="img"
                  aria-label="May signal, naipadala na ang lahat ng tala"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-palay"
                >
                  <Wifi className="h-5 w-5" aria-hidden="true" />
                </span>
              )}
              <NotificationBell
                userId={profile?.id ?? ""}
                expertCases={[]}
                disasterCases={[]}
                onOpenCase={() => {}}
                onViewAll={() => {}}
              />
            </div>
          </div>

          <div className="relative mt-4">
            <p className="m-0 text-[15px] font-bold text-gabi">{todayLabel}</p>
            <h1 id="bati" className="m-0 font-display text-[28px] font-black leading-tight text-uling">
              {greeting}
              {firstName ? `, Ka ${firstName}` : ""}!
            </h1>
          </div>

          <div className="relative mt-2 flex items-end gap-1">
            <MaisyImage
              src={MAISY_IMAGES[maisy.mood]}
              alt=""
              data-mood={maisy.mood}
              className="maisy-mascot h-[132px] w-[106px] shrink-0 object-contain"
            />
            <div className="relative mb-4 flex min-w-0 flex-1 flex-col gap-2 rounded-[20px] bg-white px-4 py-3.5 shadow-[0_10px_26px_rgba(16,33,23,0.14)]">
              <span
                aria-hidden="true"
                className="absolute -left-[7px] bottom-7 h-3.5 w-3.5 rotate-45 rounded-[3px] bg-white"
              />
              <p className="m-0 font-display text-[13px] font-black uppercase tracking-[0.08em] text-palay">
                Paalala ni Maisy
              </p>
              <p role="status" className="m-0 text-base leading-snug">
                {maisy.message}
              </p>
              {maisy.actionLabel && (
                <button
                  type="button"
                  onClick={() => {
                    if (maisy.action === "forecast") setShowForecast(true);
                    else if (maisy.action === "observations")
                      navigate("/farmer/history/observations");
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1 self-start rounded-xl bg-palay px-3.5 font-display text-[15px] font-black text-white"
                >
                  {maisy.actionLabel}
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>

        <main className="flex flex-1 flex-col gap-5 px-4 pt-5 sm:px-5">
          {/* ── Ang aking mais ─────────────────────────────────────────────── */}
          <section
            aria-labelledby="pananim"
            className="rounded-3xl border border-guhit bg-white p-5 shadow-sm"
          >
            {farmContextLoading ? (
              <div className="h-40 animate-pulse rounded-2xl bg-ulap" />
            ) : farmContext ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="m-0 font-display text-[13px] font-black uppercase tracking-[0.08em] text-palay">
                      Ang aking mais
                    </p>
                    <h2 id="pananim" className="m-0 truncate font-display text-[22px] font-black leading-tight">
                      {farmContext.farmName}
                    </h2>
                  </div>
                  <span className="shrink-0 rounded-full bg-palay-soft px-3 py-1 font-display text-sm font-black text-palay-dark">
                    {farmContext.areaHectares.toLocaleString("fil-PH", { maximumFractionDigits: 2 })} ektarya
                  </span>
                </div>
                {dap !== null && stage ? (
                  <>
                    <p className="mb-0 mt-3 flex flex-wrap items-baseline gap-x-2">
                      <span className="font-display text-[40px] font-black leading-none">Ika-{dap}</span>
                      <span className="text-base text-gabi">araw mula nang itanim</span>
                    </p>
                    <div
                      role="img"
                      aria-label={`Yugto ${stage.index + 1} sa 4: ${stage.label}`}
                      className="mt-3 grid grid-cols-4 gap-1.5"
                    >
                      {FARMER_STAGES.map((st, i) => (
                        <span key={st.label} className="block h-3 overflow-hidden rounded-full bg-[#EEF2EC]">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${i < stage.index ? 100 : i === stage.index ? Math.max(stage.progress * 100, 8) : 0}%`,
                              background: i === stage.index ? "#F2C12E" : "#237A41",
                            }}
                          />
                        </span>
                      ))}
                    </div>
                    <p className="mb-0 mt-2 flex flex-wrap justify-between gap-x-3 text-[15px] text-gabi">
                      <span>
                        <strong className="text-uling">{stage.label}</strong> · yugto {stage.index + 1} sa 4
                      </span>
                      <span>
                        {daysLeft && daysLeft > 0
                          ? `${daysLeft} araw bago anihin`
                          : "Handa na sa pag-ani!"}
                      </span>
                    </p>
                  </>
                ) : (
                  <p className="mb-0 mt-3 text-base text-gabi">
                    Wala pang nakatalang pagtatanim sa sakahang ito.
                  </p>
                )}
                <div className="mt-4">
                  <FarmCycleSelector label="Palitan ang sakahan o pananim" />
                </div>
              </>
            ) : (
              <div className="flex flex-col items-start gap-3">
                <h2 id="pananim" className="m-0 font-display text-[22px] font-black">
                  Wala ka pang sakahan
                </h2>
                <p className="m-0 text-base text-gabi">
                  Idagdag ang iyong sakahan para masundan ni Maisy ang iyong mais.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/farmer/farms/new")}
                  className="min-h-12 cursor-pointer rounded-xl bg-palay px-4 font-display text-base font-black text-white"
                >
                  Idagdag ang sakahan
                </button>
              </div>
            )}
          </section>

          {/* ── Ano ang gagawin mo ngayon? ─────────────────────────────────── */}
          <section aria-labelledby="gawin" className="flex flex-col gap-3">
            <h2 id="gawin" className="m-0 font-display text-[22px] font-black">
              Ano ang gagawin mo ngayon?
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {mainActions.map(({ title, note, icon: Icon, path, tone }) => (
                <button
                  key={path}
                  type="button"
                  onClick={() => navigate(path)}
                  className={`relative flex min-h-[132px] cursor-pointer flex-col justify-between gap-3 overflow-hidden rounded-3xl p-4 text-left shadow-md transition active:scale-[0.98] ${tone}`}
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/25">
                    <Icon className="h-7 w-7" aria-hidden="true" />
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <strong className="font-display text-[17px] font-black leading-tight">{title}</strong>
                    <span className="text-sm leading-snug opacity-90">{note}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {otherActions.map(({ title, note, icon: Icon, path }) => (
                <button
                  key={path}
                  type="button"
                  onClick={() => navigate(path)}
                  className="flex min-h-[84px] cursor-pointer items-center gap-3 rounded-3xl border border-guhit bg-white p-3.5 text-left transition active:scale-[0.98]"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-palay-soft text-palay">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <strong className="font-display text-[15px] font-black leading-tight">{title}</strong>
                    <span className="text-[13px] leading-snug text-gabi">{note}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* ── Panahon ────────────────────────────────────────────────────── */}
          <section aria-label="Panahon">
              {!farmContextLoading && farmContext && selectedFarm ? (
                <DynamicWeatherCard
                  municipality={farmContext.municipality}
                  barangay={farmContext.barangay}
                  latitude={selectedFarm.latitude}
                  longitude={selectedFarm.longitude}
                  province="Cagayan"
                  cropStage={growthStage?.tagalogLabel}
                  showFull={showForecast}
                  onShowFullChange={setShowForecast}
                  onWeather={setDashboardWeather}
                />
              ) : (
                <DynamicWeatherCard
                  municipality="Iguig"
                  province="Cagayan"
                  cropStage={undefined}
                  showFull={showForecast}
                  onShowFullChange={setShowForecast}
                  onWeather={setDashboardWeather}
                />
              )}
          </section>

          {/* ── Records not yet sent ───────────────────────────────────────── */}
          {queueCount > 0 && (
            <section
              aria-labelledby="nakatabi"
              className="flex flex-col gap-3 rounded-3xl border border-[#F5C9A3] bg-[#FFF4EA] p-5"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-kahel text-white">
                  <RefreshCw className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="nakatabi" className="m-0 font-display text-lg font-black">
                    May {queueCount} talang hindi pa naipapadala
                  </h2>
                  <p className="m-0 text-[15px] text-gabi">
                    {isOffline
                      ? "Ipapadala ito kapag may signal na."
                      : "May signal na. Maaari mo na itong ipadala."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSyncNow}
                  disabled={syncing || isOffline}
                  className="min-h-12 flex-1 cursor-pointer rounded-xl bg-kahel px-4 font-display text-base font-black text-white disabled:opacity-60"
                >
                  {syncing ? "Ipinapadala…" : "Ipadala ngayon"}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal("queue")}
                  className="min-h-12 cursor-pointer rounded-xl border border-guhit-strong bg-white px-4 font-display text-base font-extrabold"
                >
                  Tingnan
                </button>
              </div>
            </section>
          )}
        </main>

        {/* ── BOTTOM NAVIGATION ──────────────────────────────────────────── */}
        <BottomNav active="home" badgeCount={queueCount} />

        {/* ================================================================ */}
        {/* MODALS                                                           */}
        {/* ================================================================ */}

        {/* Offline Queue Modal */}
        {activeModal === "queue" && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full max-w-lg bg-white rounded-t-4xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[85vh] overflow-y-auto space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-mais-soft flex items-center justify-center text-mais-dark">
                    <RefreshCw className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-base text-uling">
                      Mga talang hindi pa naipapadala
                    </h3>
                    <p className="text-[11px] text-gabi">
                      Mga talang nakatabi habang walang signal
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label="Isara"
                  className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-guhit-strong bg-white text-uling hover:bg-ulap"
                >
                  <X className="h-6 w-6" strokeWidth={2.5} />
                </button>
              </div>

              {queueCount === 0 ? (
                <div className="py-8 text-center text-gabi text-xs">
                  Walang nakatabing tala. Naipadala na ang lahat.
                </div>
              ) : (
                <div className="space-y-2">
                  {queue.map((q) => {
                    const payload = (q.payload || {}) as Record<
                      string,
                      unknown
                    >;
                    const label = q.displayTitle || q.actionType;
                    const sub =
                      q.actionType === "CREATE_CROP_ACTIVITY"
                        ? (payload["activityType"] as string) || ""
                        : q.actionType === "CREATE_DISASTER_REPORT"
                          ? `${payload["damagePercentage"] || 0}% pinsala`
                          : (payload["severity"] as string) || "";
                    return (
                      <div
                        key={q.clientRefId}
                        className="rounded-xl border border-guhit bg-ulap p-3 flex justify-between items-center text-xs"
                      >
                        <div>
                          <p className="font-bold text-uling">{label}</p>
                          {sub && (
                            <p className="text-[10px] text-gabi mt-0.5">
                              {sub}
                            </p>
                          )}
                        </div>
                        <span className="rounded-md bg-mais-soft text-mais-dark font-extrabold text-[10px] px-2 py-0.5">
                          Hindi pa naipapadala
                        </span>
                      </div>
                    );
                  })}
                  <button
                    onClick={handleSyncNow}
                    disabled={syncing}
                    className="w-full mt-3 h-12 rounded-2xl bg-mais hover:bg-kahel text-mais-dark font-black text-sm flex items-center justify-center gap-2 shadow cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`}
                    />
                    <span>
                      {syncing
                        ? "Ipinapadala…"
                        : "Ipadala ang lahat"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Profile / Account Menu Modal */}
        {activeModal === "profile" && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full max-w-md bg-white rounded-t-4xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-2xl bg-palay-soft flex items-center justify-center text-palay-dark">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-base text-uling">
                      Aking account
                    </h3>
                    <p className="text-[11px] text-gabi">
                      Ang iyong impormasyon at mga sakahan
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label="Isara"
                  className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-guhit-strong bg-white text-uling hover:bg-ulap"
                >
                  <X className="h-6 w-6" strokeWidth={2.5} />
                </button>
              </div>

              {/* Farmer Info */}
              <div className="bg-palay-soft border border-palay-soft rounded-2xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-palay flex items-center justify-center text-white font-black text-xl">
                    {farmerName
                      ? farmerName
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                      : "TM"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-uling truncate">
                      {farmerName || "Magsasaka"}
                    </p>
                    <p className="text-xs text-gabi mt-0.5">
                      Magsasaka • DA Region II
                    </p>
                  </div>
                </div>
              </div>

              {/* Menu Items */}
              <div className="space-y-1">
                <a
                  href="/farmer/farms"
                  onClick={() => setActiveModal(null)}
                  className="w-full flex items-center gap-3 px-3 py-3.5 rounded-2xl bg-ulap hover:bg-ulap active:scale-[0.98] transition-all cursor-pointer touch-manipulation"
                >
                  <div className="w-10 h-10 rounded-xl bg-palay-soft flex items-center justify-center text-palay shrink-0">
                    <Tractor className="w-5 h-5" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="font-bold text-uling">Mga Sakahan</p>
                    <p className="text-xs text-gabi">
                      Pamahalaan ang mga sakahan at pananim
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-gabi/70" />
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setActiveModal("queue");
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3.5 rounded-2xl bg-ulap hover:bg-ulap active:scale-[0.98] transition-all cursor-pointer touch-manipulation text-left"
                >
                  <div className="w-10 h-10 rounded-xl bg-mais-soft flex items-center justify-center text-mais-dark shrink-0">
                    <RefreshCw className="w-5 h-5" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="font-bold text-uling">
                      Mga talang hindi pa naipapadala
                    </p>
                    <p className="text-xs text-gabi">
                      {queueCount > 0
                        ? `${queueCount} rekord na nakatabi`
                        : "Naipadala na ang lahat"}
                    </p>
                  </div>
                  {queueCount > 0 && (
                    <span className="w-6 h-6 rounded-full bg-mais text-mais-dark font-black text-[10px] flex items-center justify-center">
                      {queueCount > 9 ? "9+" : queueCount}
                    </span>
                  )}
                  <ChevronRight className="w-5 h-5 text-gabi/70" />
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmLogout(true)}
                  className="w-full flex items-center gap-3 px-3 py-3.5 rounded-2xl bg-pula-soft hover:bg-pula-soft active:scale-[0.98] transition-all cursor-pointer touch-manipulation text-left"
                >
                  <div className="w-10 h-10 rounded-xl bg-pula-soft flex items-center justify-center text-pula shrink-0">
                    <LogOut className="w-5 h-5" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="font-bold text-pula-dark">Mag-logout</p>
                    <p className="text-xs text-pula">
                      Kakailanganin mong mag-login muli
                    </p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-pula" />
                </button>
              </div>

              {/* App Version */}
              <p className="text-center text-[10px] text-gabi/70 pt-2 border-t border-guhit">
                TarabayMais bersyon 1.0.0 · DA Region II
              </p>
            </div>
          </div>
        )}

        {/* ── LOGOUT CONFIRMATION ──────────────────────────────────────────── */}
        {confirmLogout && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-pula-soft flex items-center justify-center text-pula shrink-0">
                  <LogOut className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-black text-uling">
                    Mag-logout?
                  </h3>
                  <p className="text-sm font-medium text-gabi">
                    Kakailanganin mong mag-login muli.
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-pula text-base font-black text-white transition-colors hover:bg-pula-dark disabled:opacity-60"
                >
                  <LogOut className="h-5 w-5" />
                  {loggingOut ? "Nilalabas..." : "Oo, mag-logout"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmLogout(false)}
                  disabled={loggingOut}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-ulap text-base font-bold text-gabi transition-colors hover:bg-guhit"
                >
                  Huwag na
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default FarmerDashboardPage;
