
// ─── Public types ─────────────────────────────────────────────────────────

export type LocationSource = "farm-gps" | "barangay" | "municipality" | "geocode" | "default";

export interface HourlyPoint {
  time: string; // ISO local time (Asia/Manila)
  temperatureCelsius: number;
  precipitationProbability: number; // %
  precipitationMm: number;
  weatherCode: number;
  isDay: boolean;
}

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  weatherCode: number;
  maxCelsius: number;
  minCelsius: number;
  precipitationSumMm: number;
  precipitationProbability: number; // max chance during the day, %
  windMaxKph: number;
  gustMaxKph: number;
}

export type PredictionLevel = "danger" | "warning" | "info" | "good";

export type PredictionKind = "storm" | "heavyRain" | "rain" | "wind" | "heat" | "dry";

/** A plain-language forecast insight, e.g. "Uulan bukas ng hapon". */
export interface WeatherPrediction {
  level: PredictionLevel;
  kind: PredictionKind;
  title: string;
  description: string;
}

export interface WeatherData {
  temperatureCelsius: number;
  feelsLikeCelsius: number;
  conditionLabel: string;
  conditionIcon: string; // Lucide icon name
  humidityPercent: number;
  windKph: number;
  gustKph: number;
  precipitationMm: number; // rain in the current 15-min interval
  isDay: boolean;
  daAdvisory: string;
  municipality: string;
  barangay?: string;
  province: string;
  locationSource: LocationSource;
  weatherCode: number;
  hourly: HourlyPoint[]; // next 24 hours from now
  daily: DailyPoint[]; // today + 6 days
  predictions: WeatherPrediction[];
  /** Served from the saved copy (fresh cache, or stale because we're offline). */
  isCached: boolean;
  /** Saved copy is older than the refresh window — show "huling update" warning. */
  isStale: boolean;
  /** When the forecast was fetched from Open-Meteo. */
  lastUpdated: string;
}

export interface FarmLocationInput {
  municipality: string;
  barangay?: string;
  province?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  cropStage?: string;
}
