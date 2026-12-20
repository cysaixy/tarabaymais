import React from "react";
import {
  AlertTriangle,
  Calendar,
  WifiOff,
  Sprout,
  Droplets,
  Wind,
  MapPin,
  Sun,
  CloudRain,
  Cloud,
  RefreshCw as RefreshCwIcon,
  Info,
  Package,
} from "lucide-react";
import { useWeather } from "../../hooks/useWeather";
import {
  HourlyStrip,
  TopPrediction,
  WeatherFullSheet,
  WeatherGlyph,
} from "../weather";
import type { WeatherData } from "../../services/weather.service";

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

export const DynamicWeatherCard: React.FC<{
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
