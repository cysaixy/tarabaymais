import { MaisyImage } from "../../components/MaisyImage";
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  RefreshCw,
  Scan,
  ClipboardCheck,
  Camera,
  Bot,
  UserCheck,
  AlertTriangle,
  ChevronRight,
  X,
  Send,
  Calendar,
  Loader2,
  Tractor,
  LogOut,
  Wifi,
  WifiOff,
  Sprout,
  Leaf,
  Wheat,
  Trophy,
  Droplets,
  Wind,
  MapPin,
  Sun,
  CloudRain,
  Cloud,
  RefreshCw as RefreshCwIcon,
  Info,
  Package,
  Eye,
  MessageCircle,
} from "lucide-react";
import { useWeather } from "../../hooks/useWeather";
import {
  HourlyStrip,
  TopPrediction,
  WeatherFullSheet,
  WeatherGlyph,
} from "../../components/weather";
import { useNotifications } from "../../hooks/useNotifications";
import { NotificationBell } from "../../components/NotificationBell";
import { BottomNav } from "../../components/BottomNav";
import {
  createActivity,
  type ActivityType,
} from "../../services/activity.service";
import {
  createObservation,
  listObservations,
  type ObservationRecord,
  type SeverityLevel,
} from "../../services/observation.service";
import type { WeatherData } from "../../services/weather.service";
import { MAISY_IMAGES, resolveMaisyState } from "../../lib/maisyMood";
import {
  aiErrorMessage,
  scanPlantHealth,
  sendRagChat,
  type ScanDiagnosisResult,
  type ChatGrounding,
  type RagChatSource,
} from "../../services/ai.service";
import { MaisyAnswer } from "../../components/farmer/MaisyAnswer";
import { createDisasterReport } from "../../services/case.service";
import {
  getOfflineQueue,
  queueOfflineAction,
  syncPendingOfflineActions,
  type SyncActionItem,
} from "../../services/sync.service";
import { useAuth } from "../../context/authContext";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { QUEUE_UPDATED_EVENT } from "../../lib/offlineQueue";
import { FarmCycleSelector } from "../../components/FarmCycleSelector";
import { ApiError } from "../../lib/api";
import { useNetworkStatus } from "../../hooks/useNetworkStatus";
import { useSyncQueue } from "../../hooks/useSyncQueue";

/** True only for genuine connectivity failures (safe to queue offline). */
const isOfflineError = (err: unknown): boolean =>
  (err instanceof ApiError && err.isNetworkError) || !navigator.onLine;

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Computes Days After Planting from an ISO / YYYY-MM-DD planting date.
 * Returns null if the date is invalid.
 */
const computeDAP = (plantingDate: string): number | null => {
  const planted = new Date(plantingDate);
  if (isNaN(planted.getTime())) return null;
  const ms = Date.now() - planted.getTime();
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
};

/** Total DAP target for full harvest. */
const HARVEST_TARGET_DAP = 110;

/** The four stages farmers and staff both see (same names as the admin Buod). */
const FARMER_STAGES = [
  { label: "Pagtatanim", from: 0, to: 15 },
  { label: "Paglago", from: 15, to: 46 },
  { label: "Pagbubunga", from: 46, to: 91 },
  { label: "Pag-ani", from: 91, to: HARVEST_TARGET_DAP },
] as const;

/** Which of the four stages a field is in, and how far along that stage. */
const farmerStage = (dap: number) => {
  const found = FARMER_STAGES.findIndex((st) => dap < st.to);
  const index = found === -1 ? FARMER_STAGES.length - 1 : found;
  const st = FARMER_STAGES[index];
  const progress = Math.min(Math.max((dap - st.from) / (st.to - st.from), 0), 1);
  return { index, label: st.label, progress };
};

/**
 * Maps a DAP value to a Tagalog growth-stage label, icon component, and 0-4 progress index.
 */
const resolveGrowthStage = (
  dap: number,
): {
  label: string;
  tagalogLabel: string;
  icon: typeof Sprout;
  stageIndex: number;
} => {
  if (dap < 15)
    return {
      label: "Seedling Stage (DAP 0-14)",
      tagalogLabel: "Binhi",
      icon: Sprout,
      stageIndex: 0,
    };
  if (dap < 46)
    return {
      label: "Vegetative Stage (V-Stage)",
      tagalogLabel: "Paglaki",
      icon: Leaf,
      stageIndex: 1,
    };
  if (dap < 61)
    return {
      label: "Tasseling / Silking Stage",
      tagalogLabel: "Pamumulaklak",
      icon: Wheat,
      stageIndex: 2,
    };
  if (dap < 91)
    return {
      label: "Grain Filling Stage",
      tagalogLabel: "Pagbubutil",
      icon: Wheat,
      stageIndex: 3,
    };
  return {
    label: "Maturity / Harvest Stage",
    tagalogLabel: "Pag-ani",
    icon: Trophy,
    stageIndex: 4,
  };
};

// ─── DA Advisory Parser & Renderer ────────────────────────────────────────────
interface AdvisoryItem {
  category: string;
  description: string;
  icon: React.ReactNode;
}

const getAdvisoryIcon = (category: string): React.ReactNode => {
  const cat = category.toLowerCase();
  if (cat.includes("maulap") || cat.includes("cloud") || cat.includes("overcast")) {
    return <Cloud className="w-4 h-4" />;
  }
  if (cat.includes("halumigmig") || cat.includes("humidity") || cat.includes("moist")) {
    return <Droplets className="w-4 h-4" />;
  }
  if (cat.includes("vegetative") || cat.includes("stage") || cat.includes("grow") || cat.includes("paglaki") || cat.includes("tanom")) {
    return <Sprout className="w-4 h-4" />;
  }
  if (cat.includes("rain") || cat.includes("ulan") || cat.includes("storm") || cat.includes("bagyo")) {
    return <CloudRain className="w-4 h-4" />;
  }
  if (cat.includes("wind") || cat.includes("hangin")) {
    return <Wind className="w-4 h-4" />;
  }
  if (cat.includes("heat") || cat.includes("init") || cat.includes("sun") || cat.includes("araw")) {
    return <Sun className="w-4 h-4" />;
  }
  if (cat.includes("fertilizer") || cat.includes("pataba") || cat.includes("nutrient")) {
    return <Package className="w-4 h-4" />;
  }
  if (cat.includes("disease") || cat.includes("fungal") || cat.includes("sakit") || cat.includes("peste")) {
    return <AlertTriangle className="w-4 h-4" />;
  }
  return <Info className="w-4 h-4" />;
};

const parseAdvisory = (text: string): AdvisoryItem[] => {
  if (!text) return [];
  
  const normalized = text.replace(/\s+/g, ' ').trim();
  const segments = normalized.split(
    /(?=💧|🌧️|🌿|🌞|🌱|🌾|🌽|🚜|⚠️|📋)/u,
  );
  
  const items: AdvisoryItem[] = [];
  
  for (const segment of segments) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    
    const dashIndex = trimmed.indexOf('—');
    const colonIndex = trimmed.indexOf(':');
    const separatorIndex = dashIndex !== -1 ? dashIndex : (colonIndex !== -1 ? colonIndex : -1);
    
    let category = '';
    let description = '';
    
    if (separatorIndex !== -1) {
      category = trimmed.substring(0, separatorIndex).trim();
      description = trimmed.substring(separatorIndex + 1).trim();
    } else {
      const words = trimmed.split(' ');
      if (words.length >= 2) {
        category = words.slice(0, 2).join(' ');
        description = words.slice(2).join(' ');
      } else {
        category = trimmed;
        description = '';
      }
    }
    
    category = category
      .replace(/^(?:💧|🌧️|🌿|🌞|🌱|🌾|🌽|🚜|⚠️|📋|\s)+/u, "")
      .trim();
    description = description
      .replace(/^(?:💧|🌧️|🌿|🌞|🌱|🌾|🌽|🚜|⚠️|📋|\s)+/u, "")
      .trim();
    
    if (category || description) {
      items.push({
        category: category || 'Payo',
        description: description || category,
        icon: getAdvisoryIcon(category),
      });
    }
  }
  
  if (items.length === 0 && text.trim()) {
    return [{
      category: 'Payo ng DA',
      description: text.trim(),
      icon: <Info className="w-4 h-4" />,
    }];
  }
  
  return items;
};

const DAAdvisoryList: React.FC<{ advisory: string; tone?: "dark" | "light" }> = ({
  advisory,
  tone = "dark",
}) => {
  const items = parseAdvisory(advisory);
  // "light" = rendered on a pale background, so use dark text.
  const titleClass = tone === "light" ? "text-uling" : "text-white/95";
  const bodyClass = tone === "light" ? "text-gabi" : "text-white/80";
  const iconBox = tone === "light" ? "bg-mais-soft text-mais-dark" : "bg-white/20 text-mais-dark";

  if (items.length === 0) {
    return <p className={`text-sm leading-relaxed ${bodyClass}`}>{advisory}</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <div key={index} className="flex items-start gap-3 group">
          <div className={`shrink-0 w-8 h-8 rounded-lg backdrop-blur-sm flex items-center justify-center ${iconBox}`}>
            {item.icon}
          </div>
          <div className="flex-1 min-w-0">
            <p className={`text-sm font-semibold leading-snug ${titleClass}`}>
              {item.category}
            </p>
            {item.description && (
              <p className={`text-sm leading-relaxed mt-0.5 ${bodyClass}`}>
                {item.description}
              </p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Dynamic Weather Card (uses Open-Meteo API) ──────────────────────────────

/**
 * DynamicWeatherCard — current weather, predictions, 24-hour and 7-day
 * forecast for the selected farm. Uses the farm's GPS pin when available,
 * otherwise its barangay / municipality (see weather.service.ts).
 * When offline, shows the last saved forecast with its age.
 */
const LOCATION_SOURCE_LABEL: Record<string, string> = {
  "farm-gps": "Ayon sa GPS ng sakahan",
  barangay: "Ayon sa barangay",
  municipality: "Ayon sa bayan",
  geocode: "Ayon sa bayan",
  default: "Tuguegarao (walang lokasyon ng sakahan)",
};

const DynamicWeatherCard: React.FC<{
  municipality: string;
  barangay?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  province: string;
  cropStage?: string;
  /** Full forecast sheet open state (owned by the page so Maisy can open it). */
  showFull: boolean;
  onShowFullChange: (open: boolean) => void;
  /** Reports the latest weather so Maisy can react to it. */
  onWeather?: (weather: WeatherData | null) => void;
}> = ({
  municipality,
  barangay,
  latitude,
  longitude,
  province = "Cagayan",
  cropStage,
  showFull,
  onShowFullChange,
  onWeather,
}) => {
  const { weather, loading, error, gradientClass, iconName, refresh, isStale } =
    useWeather({
      municipality,
      province,
      ...(barangay ? { barangay } : {}),
      ...(latitude !== undefined ? { latitude } : {}),
      ...(longitude !== undefined ? { longitude } : {}),
      ...(cropStage ? { cropStage } : {}),
      autoRefresh: true,
      refreshIntervalMs: 30 * 60 * 1000, // 30 minutes
    });

  const updatedLabel = weather
    ? new Date(weather.lastUpdated).toLocaleString("fil-PH", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "";
  const rainNextHour = weather?.hourly[1]?.precipitationProbability ??
    weather?.hourly[0]?.precipitationProbability ?? 0;
  const locationLabel = weather
    ? `${weather.barangay ? `Brgy. ${weather.barangay}, ` : ""}${weather.municipality}`
    : "";
  const closeFull = React.useCallback(() => onShowFullChange(false), [onShowFullChange]);
  React.useEffect(() => {
    onWeather?.(weather);
  }, [weather, onWeather]);

  const gradient = weather
    ? gradientClass
    : "from-guhit-strong via-gabi to-gabi";

  // Loading skeleton
  if (loading && !weather) {
    return (
      <div className="w-full relative overflow-hidden rounded-3xl shadow-lg">
        <div className={`absolute inset-0 bg-linear-to-br ${gradient}`} />
        <div className="relative z-10 p-5 sm:p-6 space-y-4 animate-pulse">
          <div className="h-3 w-1/4 bg-white/20 rounded" />
          <div className="h-12 w-24 bg-white/20 rounded" />
          <div className="grid grid-cols-2 gap-2">
            <div className="h-12 bg-white/15 rounded-2xl" />
            <div className="h-12 bg-white/15 rounded-2xl" />
          </div>
          <div className="h-8 bg-white/15 rounded-2xl" />
        </div>
      </div>
    );
  }

  // Error state with fallback data
  if (error && !weather) {
    return (
      <div className="w-full relative overflow-hidden rounded-3xl shadow-lg bg-linear-to-br from-guhit-strong via-gabi to-gabi">
        <div className="relative z-10 p-5 sm:p-6 space-y-4 text-center">
          <AlertTriangle className="w-12 h-12 text-mais mx-auto" />
          <p className="text-sm font-bold text-white">
            Hindi makuha ang lagay ng panahon
          </p>
          <p className="text-xs text-white/80">{error}</p>
          <button
            onClick={refresh}
            className="mx-auto px-4 py-2 bg-white/20 hover:bg-white/30 rounded-xl text-xs font-bold text-white transition"
          >
            Subukan Muli
          </button>
        </div>
      </div>
    );
  }

  // No data yet
  if (!weather) {
    return (
      <div className="w-full relative overflow-hidden rounded-3xl shadow-lg bg-linear-to-br from-guhit-strong via-gabi to-gabi">
        <div className="relative z-10 p-5 sm:p-6 space-y-4 text-center animate-pulse">
          <div className="h-3 w-1/4 bg-white/20 rounded mx-auto" />
          <div className="h-12 w-24 bg-white/20 rounded mx-auto" />
        </div>
      </div>
    );
  }

  // Render with live data
  return (
    <div className="w-full relative overflow-hidden rounded-3xl shadow-lg">
      {/* Dynamic gradient background based on weather */}
      <div className={`absolute inset-0 bg-linear-to-br ${gradient}`} />

      {/* Decorative blobs */}
      <div className="absolute -top-6 -right-6 w-32 h-32 rounded-full bg-white/10" />
      <div className="absolute bottom-4 -left-8 w-24 h-24 rounded-full bg-white/8" />

      {/* Card content */}
      <div className="relative z-10 p-5 sm:p-6 space-y-4">
        {/* Saved (offline) forecast notice */}
        {isStale && (
          <div className="rounded-xl bg-mais text-mais-dark px-3 py-2 text-[12px] font-bold flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            Walang koneksyon — huling hula noong {updatedLabel}
          </div>
        )}

        {/* ── Location ── */}
        <div className="min-w-0">
          <p className="text-[10px] sm:text-[11px] font-black tracking-widest uppercase text-white/80">
            Panahon Ngayon
          </p>
          <p className="text-[12px] sm:text-xs text-white/85 font-semibold mt-0.5 flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{locationLabel}</span>
          </p>
          <p className="text-[10px] text-white/60 mt-0.5">
            {LOCATION_SOURCE_LABEL[weather.locationSource] ?? ""}
          </p>
        </div>

        {/* ── Temperature + icon on one row (keeps the card short on phones) ── */}
        <div className="flex items-center gap-3">
          <WeatherGlyph
            name={iconName}
            className="w-14 h-14 shrink-0 text-white drop-shadow-md"
          />
          <div className="min-w-0">
            <p className="text-5xl font-black text-white tracking-tighter leading-none">
              {weather.temperatureCelsius}°C
            </p>
            <p className="text-sm text-white/90 font-semibold mt-1 truncate">
              {weather.conditionLabel} · Nararamdaman {weather.feelsLikeCelsius}°
            </p>
          </div>
        </div>

        {/* ── Stats row ── */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-white/15 backdrop-blur-sm rounded-2xl px-2.5 py-2.5">
            <p className="text-[9px] text-white/75 font-semibold uppercase tracking-wide flex items-center gap-1">
              <CloudRain className="w-3.5 h-3.5" aria-hidden="true" /> Ulan
            </p>
            <p className="text-sm font-black text-white mt-0.5">{rainNextHour}%</p>
            <p className="text-[9px] text-white/65">susunod na oras</p>
          </div>
          <div className="bg-white/15 backdrop-blur-sm rounded-2xl px-2.5 py-2.5">
            <p className="text-[9px] text-white/75 font-semibold uppercase tracking-wide flex items-center gap-1">
              <Wind className="w-3.5 h-3.5" aria-hidden="true" /> Hangin
            </p>
            <p className="text-sm font-black text-white mt-0.5">{weather.windKph} km/h</p>
            <p className="text-[9px] text-white/65">bugso {weather.gustKph} km/h</p>
          </div>
          <div className="bg-white/15 backdrop-blur-sm rounded-2xl px-2.5 py-2.5">
            <p className="text-[9px] text-white/75 font-semibold uppercase tracking-wide flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5" aria-hidden="true" /> Halumigmig
            </p>
            <p className="text-sm font-black text-white mt-0.5">{weather.humidityPercent}%</p>
          </div>
        </div>

        {/* ── Most urgent prediction only ── */}
        <TopPrediction predictions={weather.predictions} />

        {/* ── Next 24 hours (scrolls sideways, adds little height) ── */}
        <HourlyStrip weather={weather} showTitle={false} />

        {/* ── Open the full forecast ── */}
        <button
          type="button"
          onClick={() => onShowFullChange(true)}
          className="w-full min-h-12 rounded-2xl bg-white text-uling font-extrabold text-[15px] flex items-center justify-center gap-2 shadow-md hover:bg-white/90 active:scale-[0.99] transition cursor-pointer"
        >
          <Calendar className="w-5 h-5" aria-hidden="true" />
          Buong Hula · 7 Araw
          {weather.predictions.length > 1 && (
            <span className="rounded-full bg-uling text-white text-[11px] font-black px-2 py-0.5">
              +{weather.predictions.length - 1} pang hula
            </span>
          )}
        </button>

        {/* ── Timestamp + Refresh ── */}
        <div className="flex justify-between items-center">
          <p className="text-[10px] text-white/60">Huling kuha: {updatedLabel}</p>
          <button
            onClick={refresh}
            disabled={loading}
            className="text-[10px] text-white/70 hover:text-white font-medium flex items-center gap-1 transition disabled:opacity-50"
            title="Kunin muli ang lagay ng panahon"
          >
            <RefreshCwIcon
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Kunin muli
          </button>
        </div>
      </div>

      {showFull && (
        <WeatherFullSheet
          weather={weather}
          gradientClass={gradient}
          locationLabel={locationLabel}
          updatedLabel={updatedLabel}
          onClose={closeFull}
          advisory={
            <div className="bg-mais-soft border-l-4 border-l-mais rounded-2xl p-4">
              <p className="text-[10px] font-black text-mais-dark uppercase tracking-wider mb-3">
                Payo ng DA
              </p>
              <DAAdvisoryList advisory={weather.daAdvisory} tone="light" />
            </div>
          }
        />
      )}
    </div>
  );
};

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

  const [activeModal, setActiveModal] = useState<
    | "scanner"
    | "activity"
    | "observation"
    | "chat"
    | "expert"
    | "disaster"
    | "queue"
    | "profile"
    | null
  >(null);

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

  // ── 1. Activity Modal ─────────────────────────────────────────────────────
  const [actType, setActType] = useState<ActivityType>("FERTILIZER");
  const [actDesc, setActDesc] = useState("");
  const [actCost, setActCost] = useState("");
  const [actLoading, setActLoading] = useState(false);

  const handleSaveActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmContext) return;
    setActLoading(true);
    try {
      await createActivity(farmContext.cropCycleId, {
        activityType: actType,
        description: actDesc,
        costAmount: parseFloat(actCost) || 0,
        performedAt: new Date().toISOString().split("T")[0],
      });
      toast.success("Naitala ang Gawain!", {
        description: `${actDesc} ay naitala na sa talaan ng sakahan.`,
      });
      setActDesc("");
      setActCost("");
      setActiveModal(null);
    } catch (err) {
      if (!isOfflineError(err)) {
        const description =
          err instanceof ApiError
            ? err.message
            : "Nagkaroon ng problema. Pakisubukan muli.";
        toast.error("Hindi Naitala ang Gawain", { description });
        return;
      }
      await queueOfflineAction({
        actionType: "CREATE_CROP_ACTIVITY",
        payload: {
          cropCycleId: farmContext.cropCycleId,
          activityType: actType,
          description: actDesc,
          costAmount: parseFloat(actCost) || 0,
        },
        displayTitle: `Gawain: ${actDesc}`,
      });
      setQueueCount((c) => c + 1);
      toast.info("Naitabi muna sa telepono", {
        description: "Ipapadala ito kapag may signal na.",
      });
      setActDesc("");
      setActCost("");
      setActiveModal(null);
    } finally {
      setActLoading(false);
    }
  };

  // ── 2. Observation Modal ──────────────────────────────────────────────────
  const [obsTitle, setObsTitle] = useState("");
  const [obsDesc, setObsDesc] = useState("");
  const [obsSeverity, setObsSeverity] = useState<SeverityLevel>("MEDIUM");
  const [obsFile, setObsFile] = useState<File | null>(null);
  const [obsLoading, setObsLoading] = useState(false);

  const handleSaveObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmContext) return;
    setObsLoading(true);
    try {
      const res = await createObservation({
        cropCycleId: farmContext.cropCycleId,
        title: obsTitle,
        description: obsDesc,
        severity: obsSeverity,
        image: obsFile,
      });

      if (res.autoEscalatedCase) {
        toast.warning("Ipinasa na sa technician!", {
          description:
            "Mataas ang pinsala kaya ipinadala ito agad para masuri.",
        });
      } else {
        toast.success("Naitala na ang napansin!", {
          description: "Nasa talaan na ng iyong sakahan.",
        });
      }
      setObsTitle("");
      setObsDesc("");
      setObsFile(null);
      setActiveModal(null);
    } catch (err) {
      if (!isOfflineError(err)) {
        const description =
          err instanceof ApiError
            ? err.message
            : "Nagkaroon ng problema. Pakisubukan muli.";
        toast.error("Hindi naitala ang napansin", { description });
        return;
      }
      await queueOfflineAction({
        actionType: "CREATE_OBSERVATION",
        payload: {
          cropCycleId: farmContext.cropCycleId,
          title: obsTitle,
          description: obsDesc,
          severity: obsSeverity,
        },
        displayTitle: `Obserbasyon: ${obsTitle}`,
      });
      setQueueCount((c) => c + 1);
      toast.info("Naitabi muna sa telepono", {
        description: "Ipapadala ito kapag may signal na.",
      });
      setObsTitle("");
      setObsDesc("");
      setObsFile(null);
      setActiveModal(null);
    } finally {
      setObsLoading(false);
    }
  };

  // ── 3. AI Scanner Modal ───────────────────────────────────────────────────
  const [scanFile, setScanFile] = useState<File | null>(null);
  const [scanPreview, setScanPreview] = useState<string | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanResult, setScanResult] = useState<ScanDiagnosisResult | null>(
    null,
  );

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setScanFile(file);
      setScanPreview(URL.createObjectURL(file));
      setScanResult(null);
    }
  };

  const handleRunScan = async () => {
    if (!scanFile) {
      toast.error("Walang Litrato", {
        description:
          "Mangyaring kumuha o pumili muna ng litrato ng dahon ng mais.",
      });
      return;
    }
    setScanLoading(true);
    try {
      const res = await scanPlantHealth(scanFile);
      setScanResult(res);
      toast.success("Tapos na ang pagsusuri!", {
        description: res.diseaseDetected
          ? `Natukoy: ${res.diseaseDetected}`
          : "Maayos ang kalusugan ng pananim.",
      });
    } catch (err) {
      toast.error("Hindi natapos ang pagsusuri.", {
        description: isOfflineError(err)
          ? "Walang koneksyon. Subukan muli kapag may signal na."
          : aiErrorMessage(err),
      });
    } finally {
      setScanLoading(false);
    }
  };

  // ── 4. RAG Chat Modal ────────────────────────────────────────────────────
  const [chatPrompt, setChatPrompt] = useState("");
  const [chatMessages, setChatMessages] = useState<
    Array<{
      id: string;
      role: "user" | "assistant";
      text: string;
      sources?: RagChatSource[];
      grounding?: ChatGrounding | null;
    }>
  >([
    {
      id: "msg-welcome",
      role: "assistant",
      text: "Magandang araw! Ako si Maisy. Ipapakita ko kung saang gabay galing ang sagot ko. Ano ang maitutulong ko sa iyong mais?",
    },
  ]);
  const [chatLoading, setChatLoading] = useState(false);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatPrompt.trim() || chatLoading) return;

    const userText = chatPrompt.trim();
    setChatPrompt("");
    setChatMessages((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, role: "user", text: userText },
    ]);
    setChatLoading(true);

    try {
      const res = await sendRagChat(
        userText,
        farmContext?.cropCycleId ?? undefined,
      );
      setChatMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: "assistant",
          text: res.answer,
          sources: res.sources,
          grounding: res.grounding,
        },
      ]);
    } catch (err) {
      toast.error("Hindi natanggap ang sagot.", {
        description: isOfflineError(err)
          ? "Walang koneksyon. Subukan muli kapag may signal na."
          : aiErrorMessage(err),
      });
    } finally {
      setChatLoading(false);
    }
  };

  // ── 5. Disaster Modal ─────────────────────────────────────────────────────
  const [disasterType, setDisasterType] = useState("TYPHOON");
  const [disasterDmg, setDisasterDmg] = useState("");
  const [disasterLoss, setDisasterLoss] = useState("");
  const [disasterNotes, setDisasterNotes] = useState("");
  const [disasterLoading, setDisasterLoading] = useState(false);

  const handleSaveDisaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmContext) return;
    setDisasterLoading(true);
    try {
      await createDisasterReport(farmContext.farmId, {
        disasterType,
        damagePercentage: parseFloat(disasterDmg) || 0,
        estimatedLoss: parseFloat(disasterLoss) || 0,
        notes: disasterNotes,
      });
      toast.success("Naipadala na ang ulat ng pinsala!", {
        description:
          "Nakarating na sa Municipal Agriculture Office para sa validation.",
      });
      setDisasterDmg("");
      setDisasterLoss("");
      setDisasterNotes("");
      setActiveModal(null);
    } catch (err) {
      if (!isOfflineError(err)) {
        const description =
          err instanceof ApiError
            ? err.message
            : "Nagkaroon ng problema. Pakisubukan muli.";
        toast.error("Hindi naipadala ang ulat", { description });
        return;
      }
      await queueOfflineAction({
        actionType: "CREATE_DISASTER_REPORT",
        payload: {
          farmId: farmContext.farmId,
          disasterType,
          damagePercentage: parseFloat(disasterDmg) || 0,
          estimatedLoss: parseFloat(disasterLoss) || 0,
          notes: disasterNotes,
        },
        displayTitle: `Disaster Claim: ${disasterType} (${disasterDmg}%)`,
      });
      setQueueCount((c) => c + 1);
      toast.info("Naitabi muna sa telepono", {
        description: "Ipapadala ito kapag may signal na.",
      });
      setDisasterDmg("");
      setDisasterLoss("");
      setDisasterNotes("");
      setActiveModal(null);
    } finally {
      setDisasterLoading(false);
    }
  };

  // History / pipeline now lives on the dedicated FarmerHistoryPage
  // (reached via the bottom-nav "History" button → /farmer/history). The old
  // in-dashboard history modal was never wired to a trigger, so it has been
  // removed to avoid duplicate, dead code.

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

        {/* 1. AI Scanner */}
        {activeModal === "scanner" && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full max-w-lg bg-white rounded-t-4xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-palay-soft flex items-center justify-center text-palay-dark">
                    <Scan className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-base text-uling">
                      AI Plant Health Scanner
                    </h3>
                    <p className="text-[11px] text-gabi">
                      Gemini Multimodal Leaf Disease Vision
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

              <div className="border-2 border-dashed border-guhit-strong bg-palay-soft/50 rounded-2xl p-4 text-center">
                {scanPreview ? (
                  <div className="relative">
                    <img
                      src={scanPreview}
                      alt="Leaf Scan Preview"
                      className="w-full h-48 object-cover rounded-xl shadow-sm"
                    />
                    <button
                      onClick={() => {
                        setScanFile(null);
                        setScanPreview(null);
                        setScanResult(null);
                      }}
                      className="absolute top-2 right-2 bg-black/70 text-white rounded-full p-1 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center h-44 cursor-pointer">
                    <Camera className="w-12 h-12 text-palay mb-2 stroke-[1.8]" />
                    <span className="font-bold text-sm text-palay-dark">
                      Kuhanan o Pumili ng Litrato ng Dahon
                    </span>
                    <span className="text-xs text-gabi mt-1">
                      Tiyaking may magandang liwanag ang apektadong bahagi
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {scanPreview && !scanResult && (
                <button
                  onClick={handleRunScan}
                  disabled={scanLoading}
                  className="w-full h-12 rounded-2xl bg-palay hover:bg-palay-dark text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg disabled:opacity-60 cursor-pointer"
                >
                  {scanLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Sinusuri ng
                      Gemini AI...
                    </>
                  ) : (
                    "Suriin ang Litrato Ngayon"
                  )}
                </button>
              )}

              {scanResult && (
                <div className="rounded-2xl border border-guhit-strong bg-palay-soft/80 p-4 space-y-2.5">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-bold text-palay-dark uppercase tracking-wide">
                        AI Diagnosis
                      </span>
                      <h4 className="font-display text-sm font-black text-uling mt-0.5">
                        {scanResult.diseaseDetected}
                      </h4>
                    </div>
                    {scanResult.confidence && (
                      <span className="rounded-full bg-palay-soft text-palay-dark font-extrabold text-[10px] px-2.5 py-0.5">
                        {Math.round(scanResult.confidence * 100)}% Kumpyansa
                      </span>
                    )}
                  </div>
                  {scanResult.recommendations &&
                    scanResult.recommendations.length > 0 && (
                      <div className="pt-2 border-t border-guhit-strong/80">
                        <p className="text-[11px] font-bold text-palay-dark mb-1">
                          Mungkahing Lunas (DA Guides):
                        </p>
                        <ul className="text-xs text-gabi space-y-1">
                          {scanResult.recommendations.map((rec, i) => (
                            <li key={i}>• {rec}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  <div className="pt-2 flex gap-2">
                    <button
                      onClick={() => {
                        setObsTitle(
                          scanResult.diseaseDetected || "AI Leaf Scan",
                        );
                        setObsDesc(
                          scanResult.recommendations?.join("; ") || "",
                        );
                        setObsSeverity(scanResult.severity || "MEDIUM");
                        setActiveModal("observation");
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-white border border-palay font-bold text-xs text-palay-dark shadow-sm cursor-pointer"
                    >
                      Itala bilang Obserbasyon
                    </button>
                    <button
                      onClick={() => {
                        setChatPrompt(
                          `Paano gamutin ang ${scanResult.diseaseDetected}?`,
                        );
                        setActiveModal("chat");
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-palay font-bold text-xs text-white shadow-sm cursor-pointer"
                    >
                      Itanong sa Kaagapay AI
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. Activity Modal */}
        {activeModal === "activity" && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full max-w-lg bg-white rounded-t-4xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-langit-soft flex items-center justify-center text-langit-dark">
                    <ClipboardCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-base text-uling">
                      Magtala ng gawain sa sakahan
                    </h3>
                    <p className="text-[11px] text-gabi">
                      Itala ang abono, patubig o pagkontrol ng peste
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
              <form onSubmit={handleSaveActivity} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-gabi mb-1">
                    Uri ng Gawain
                  </label>
                  <select
                    value={actType}
                    onChange={(e) => setActType(e.target.value as ActivityType)}
                    className="w-full rounded-xl border border-guhit-strong bg-ulap p-2.5 text-sm font-semibold text-uling"
                  >
                    <option value="FERTILIZER">Pag-aabono</option>
                    <option value="IRRIGATION">Patubig</option>
                    <option value="PEST_CONTROL">
                      Pagkontrol ng peste
                    </option>
                    <option value="PLANTING">Pagtatanim</option>
                    <option value="PREPARATION">
                      Paghahanda ng lupa
                    </option>
                    <option value="HARVEST">Pag-ani</option>
                    <option value="OTHER">Iba pa</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gabi mb-1">
                    Paglalarawan ng ginawa
                  </label>
                  <input
                    type="text"
                    value={actDesc}
                    onChange={(e) => setActDesc(e.target.value)}
                    required
                    placeholder="Halimbawa: Paglalagay ng 2 sako ng Urea sa gilid ng tanim"
                    className="w-full rounded-xl border border-guhit-strong bg-ulap p-2.5 text-sm font-semibold text-uling"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gabi mb-1">
                    Nagastos (Halaga sa Piso)
                  </label>
                  <input
                    type="number"
                    value={actCost}
                    onChange={(e) => setActCost(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-xl border border-guhit-strong bg-ulap p-2.5 text-sm font-semibold text-uling"
                  />
                </div>
                <button
                  type="submit"
                  disabled={actLoading}
                  className="w-full h-12 rounded-2xl bg-langit hover:bg-langit-dark text-white font-extrabold text-sm shadow-md cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {actLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Itinatala...
                    </>
                  ) : (
                    "Itala ang gawain"
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 3. Observation Modal */}
        {activeModal === "observation" && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full max-w-lg bg-white rounded-t-4xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-langit-soft flex items-center justify-center text-langit-dark">
                    <Camera className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-base text-uling">
                      Iulat ang sintomas o napansin
                    </h3>
                    <p className="text-[11px] text-gabi">
                      Kusang ipapasa sa technician kapag mataas o malubha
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
              <form onSubmit={handleSaveObservation} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-gabi mb-1">
                    Pamagat ng Obserbasyon
                  </label>
                  <input
                    type="text"
                    value={obsTitle}
                    onChange={(e) => setObsTitle(e.target.value)}
                    required
                    placeholder="Halimbawa: Naninilaw na mga dahon sa ibaba"
                    className="w-full rounded-xl border border-guhit-strong bg-ulap p-2.5 text-sm font-semibold text-uling"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gabi mb-1">
                    Antas ng pinsala
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as SeverityLevel[]
                    ).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setObsSeverity(lvl)}
                        className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${obsSeverity === lvl ? (lvl === "HIGH" || lvl === "CRITICAL" ? "bg-pula border-pula-dark text-white" : "bg-palay border-palay text-white") : "bg-ulap border-guhit text-gabi"}`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gabi mb-1">
                    Detalyadong Paliwanag
                  </label>
                  <textarea
                    rows={3}
                    value={obsDesc}
                    onChange={(e) => setObsDesc(e.target.value)}
                    required
                    placeholder="Ilarawan ang mga sintomas na nakita sa pananim..."
                    className="w-full rounded-xl border border-guhit-strong bg-ulap p-2.5 text-xs font-medium text-uling"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gabi mb-1">
                    Litrato (hindi kailangan)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setObsFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-gabi file:mr-2 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-langit-soft font-medium"
                  />
                </div>
                <button
                  type="submit"
                  disabled={obsLoading}
                  className="w-full h-12 rounded-2xl bg-langit hover:bg-langit-dark text-white font-extrabold text-sm shadow-md cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {obsLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Itinatala...
                    </>
                  ) : (
                    "Ipadala ang napansin"
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 4. RAG Chat Modal */}
        {activeModal === "chat" && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full max-w-lg bg-white rounded-t-4xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl h-[85vh] flex flex-col justify-between">
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-palay-soft flex items-center justify-center text-palay-dark">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-base text-uling">
                      Magtanong kay Maisy
                    </h3>
                    <p className="text-[11px] text-gabi">
                      May sanggunian ang sagot na galing sa gabay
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
              <div className="flex-1 overflow-y-auto py-3 space-y-3">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                  >
                    {msg.role === "user" ? (
                      <div className="max-w-[85%] rounded-2xl rounded-br-none bg-palay p-3 text-base leading-relaxed text-white">
                        <p className="whitespace-pre-line">{msg.text}</p>
                      </div>
                    ) : (
                      <MaisyAnswer text={msg.text} sources={msg.sources} grounding={msg.grounding} />
                    )}
                  </div>
                ))}
                {chatLoading && (
                  <div className="flex items-center gap-2 text-xs text-gabi/70 italic">
                    <Loader2 className="w-4 h-4 animate-spin text-palay" />
                    <span>
                      Hinahanap ni Maisy ang sagot sa mga gabay…
                    </span>
                  </div>
                )}
              </div>
              <form
                onSubmit={handleSendChat}
                className="flex gap-2 pt-2 border-t"
              >
                <input
                  type="text"
                  value={chatPrompt}
                  onChange={(e) => setChatPrompt(e.target.value)}
                  placeholder="Itanong ukol sa abono, peste, o ani..."
                  className="flex-1 rounded-xl border border-guhit-strong bg-ulap px-3.5 py-2.5 text-xs font-semibold text-uling outline-none"
                />
                <button
                  type="submit"
                  disabled={chatLoading}
                  className="h-10 px-4 rounded-xl bg-palay hover:bg-palay-dark text-white font-bold text-xs flex items-center justify-center gap-1 shadow cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Ipadala</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 5. Disaster Modal */}
        {activeModal === "disaster" && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full max-w-lg bg-white rounded-t-4xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-pula-soft flex items-center justify-center text-pula-dark">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-base text-uling">
                      Ulat ng pinsala
                    </h3>
                    <p className="text-[11px] text-gabi">
                      Para sa seguro at tulong pinansyal ng DA at LGU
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
              <form onSubmit={handleSaveDisaster} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-gabi mb-1">
                    Uri ng Kalamidad
                  </label>
                  <select
                    value={disasterType}
                    onChange={(e) => setDisasterType(e.target.value)}
                    className="w-full rounded-xl border border-guhit-strong bg-ulap p-2.5 text-sm font-semibold text-uling"
                  >
                    <option value="TYPHOON">Bagyo</option>
                    <option value="FLOOD">Baha</option>
                    <option value="DROUGHT">Tagtuyot</option>
                    <option value="PEST_OUTBREAK">
                      Peste o harabas
                    </option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gabi mb-1">
                      Porsyento ng Pinsala (%)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={disasterDmg}
                      onChange={(e) => setDisasterDmg(e.target.value)}
                      required
                      placeholder="Halimbawa: 65"
                      className="w-full rounded-xl border border-guhit-strong bg-ulap p-2.5 text-sm font-semibold text-uling"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gabi mb-1">
                      Tinatayang lugi (piso)
                    </label>
                    <input
                      type="number"
                      value={disasterLoss}
                      onChange={(e) => setDisasterLoss(e.target.value)}
                      required
                      placeholder="Halimbawa: 84000"
                      className="w-full rounded-xl border border-guhit-strong bg-ulap p-2.5 text-sm font-semibold text-uling"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gabi mb-1">
                    Paliwanag / Mga Detalye
                  </label>
                  <textarea
                    rows={3}
                    value={disasterNotes}
                    onChange={(e) => setDisasterNotes(e.target.value)}
                    required
                    placeholder="Ilarawan ang nangyari sa inyong sakahan..."
                    className="w-full rounded-xl border border-guhit-strong bg-ulap p-2.5 text-xs font-medium text-uling"
                  />
                </div>
                <button
                  type="submit"
                  disabled={disasterLoading}
                  className="w-full h-12 rounded-2xl bg-pula hover:bg-pula-dark text-white font-extrabold text-sm shadow-md cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {disasterLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />{" "}
                      Ipinapadala…
                    </>
                  ) : (
                    "Ipadala ang ulat ng pinsala"
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* 6. Offline Queue Modal */}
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

        {/* 7. Profile / Account Menu Modal */}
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
