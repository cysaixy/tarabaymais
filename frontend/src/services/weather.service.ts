/**
 * Weather Service — Open-Meteo forecast for the farmer's actual farm location.
 * Free, no API key. All values requested in metric units (°C, km/h, mm).
 *
 * Location priority (most accurate first):
 *   1. The farm's own GPS pin
 *   2. The farm's barangay reference point (offline table)
 *   3. The centre of the farm's municipality (offline table)
 *   4. Online geocoding of the municipality name (restricted to Cagayan)
 *   5. Tuguegarao City
 *
 * When offline or the API fails, the last saved forecast is shown and marked
 * as old. We never show made-up weather.
 */

import {
  cagayanBarangays,
  registeredLocationKey,
} from "../data/cagayanBarangays";
import type {
  LocationSource,
  HourlyPoint,
  DailyPoint,
  WeatherData,
  FarmLocationInput,
} from "./weather/types";
import { getWeatherInfo, getWeatherIconName } from "./weather/codes";
import { RAIN_LIKELY_PCT, buildPredictions, generateDAAdvisory } from "./weather/predictions";

// Types, the weather-code table and the prediction rules live in services/weather/;
// they are re-exported here so callers keep importing from this file.
export type {
  LocationSource,
  HourlyPoint,
  DailyPoint,
  PredictionLevel,
  PredictionKind,
  WeatherPrediction,
  WeatherData,
  FarmLocationInput,
} from "./weather/types";
export { getWeatherInfo, getWeatherIconName, getWeatherGradient } from "./weather/codes";
export { buildPredictions } from "./weather/predictions";
export { dayLabel, hourLabel } from "./weather/labels";








// ─── API response shapes ──────────────────────────────────────────────────

interface ForecastResponse {
  current?: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    weather_code: number;
    wind_speed_10m: number;
    wind_gusts_10m: number;
    precipitation: number;
    is_day: number;
  };
  hourly?: {
    time: string[];
    temperature_2m: number[];
    precipitation_probability: (number | null)[];
    precipitation: number[];
    weather_code: number[];
    is_day: number[];
  };
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
    precipitation_probability_max: (number | null)[];
    wind_speed_10m_max: number[];
    wind_gusts_10m_max: number[];
  };
}

interface GeocodeResult {
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  country_code: string;
}

interface CachedWeather {
  data: WeatherData;
  timestamp: number;
}

// ─── Constants ────────────────────────────────────────────────────────────

const CACHE_TTL_MS = 30 * 60 * 1000; // refetch after 30 minutes
const CACHE_KEY_PREFIX = "tarabaymais_weather_v2_";
const OPEN_METEO_GEOCODE = "https://geocoding-api.open-meteo.com/v1/search";
const OPEN_METEO_FORECAST = "https://api.open-meteo.com/v1/forecast";
const TUGUEGARAO = { latitude: 17.6132, longitude: 121.727 };


// ─── Location resolution ──────────────────────────────────────────────────

interface ResolvedLocation {
  latitude: number;
  longitude: number;
  source: LocationSource;
}

const toNumber = (v: number | string | null | undefined): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

function resolveOffline(input: FarmLocationInput): ResolvedLocation | null {
  const lat = toNumber(input.latitude);
  const lng = toNumber(input.longitude);
  if (lat !== null && lng !== null && !(lat === 0 && lng === 0)) {
    return { latitude: lat, longitude: lng, source: "farm-gps" };
  }

  if (input.barangay) {
    const key = registeredLocationKey(input.municipality, input.barangay);
    const point = cagayanBarangays.find(
      (b) => registeredLocationKey(b.municipality, b.name) === key,
    );
    if (point) return { latitude: point.lat, longitude: point.lng, source: "barangay" };
  }

  const munKey = input.municipality.trim().toLowerCase();
  const points = cagayanBarangays.filter(
    (b) => b.municipality.toLowerCase() === munKey,
  );
  if (points.length > 0) {
    return {
      latitude: points.reduce((s, p) => s + p.lat, 0) / points.length,
      longitude: points.reduce((s, p) => s + p.lng, 0) / points.length,
      source: "municipality",
    };
  }
  return null;
}

async function geocodeMunicipality(
  municipality: string,
  province: string,
): Promise<ResolvedLocation | null> {
  try {
    const params = new URLSearchParams({
      name: municipality,
      countryCode: "PH",
      count: "10",
      format: "json",
    });
    const response = await fetch(`${OPEN_METEO_GEOCODE}?${params}`);
    if (!response.ok) return null;
    const data: { results?: GeocodeResult[] } = await response.json();
    // Only accept a match inside the farm's province — a same-named town
    // elsewhere in the Philippines would give the wrong weather.
    const match = data.results?.find(
      (r) => r.admin1?.toLowerCase() === province.toLowerCase(),
    );
    return match
      ? { latitude: match.latitude, longitude: match.longitude, source: "geocode" }
      : null;
  } catch {
    return null;
  }
}

async function resolveLocation(input: FarmLocationInput): Promise<ResolvedLocation> {
  return (
    resolveOffline(input) ??
    (await geocodeMunicipality(input.municipality, input.province ?? "Cagayan")) ?? {
      ...TUGUEGARAO,
      source: "default",
    }
  );
}

// ─── Forecast fetch ───────────────────────────────────────────────────────

async function fetchForecast(lat: number, lon: number): Promise<ForecastResponse> {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current:
      "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,precipitation,is_day",
    hourly: "temperature_2m,precipitation_probability,precipitation,weather_code,is_day",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max",
    timezone: "Asia/Manila",
    forecast_days: "7",
    // Explicit units so values are never silently converted twice.
    wind_speed_unit: "kmh",
    temperature_unit: "celsius",
    precipitation_unit: "mm",
  });
  const response = await fetch(`${OPEN_METEO_FORECAST}?${params}`);
  if (!response.ok) throw new Error(`Weather fetch failed: ${response.status}`);
  return response.json();
}






// ─── Build result ─────────────────────────────────────────────────────────

function buildWeatherData(
  res: ForecastResponse,
  input: FarmLocationInput,
  location: ResolvedLocation,
): WeatherData {
  const c = res.current!;
  const nowKey = c.time.slice(0, 13); // "YYYY-MM-DDTHH"
  const todayDate = c.time.slice(0, 10);

  const hourly: HourlyPoint[] = [];
  if (res.hourly) {
    const start = Math.max(
      0,
      res.hourly.time.findIndex((t) => t.slice(0, 13) === nowKey),
    );
    for (let i = start; i < Math.min(start + 24, res.hourly.time.length); i++) {
      hourly.push({
        time: res.hourly.time[i]!,
        temperatureCelsius: res.hourly.temperature_2m[i] ?? 0,
        precipitationProbability: res.hourly.precipitation_probability[i] ?? 0,
        precipitationMm: res.hourly.precipitation[i] ?? 0,
        weatherCode: res.hourly.weather_code[i] ?? 0,
        isDay: (res.hourly.is_day[i] ?? 1) === 1,
      });
    }
  }

  const daily: DailyPoint[] = (res.daily?.time ?? []).map((date, i) => ({
    date,
    weatherCode: res.daily!.weather_code[i] ?? 0,
    maxCelsius: res.daily!.temperature_2m_max[i] ?? 0,
    minCelsius: res.daily!.temperature_2m_min[i] ?? 0,
    precipitationSumMm: res.daily!.precipitation_sum[i] ?? 0,
    precipitationProbability: res.daily!.precipitation_probability_max[i] ?? 0,
    windMaxKph: res.daily!.wind_speed_10m_max[i] ?? 0,
    gustMaxKph: res.daily!.wind_gusts_10m_max[i] ?? 0,
  }));

  const isDay = c.is_day === 1;
  const info = getWeatherInfo(c.weather_code);
  const rainSoon = hourly.some((h) => h.precipitationProbability >= RAIN_LIKELY_PCT);

  return {
    temperatureCelsius: Math.round(c.temperature_2m),
    feelsLikeCelsius: Math.round(c.apparent_temperature),
    conditionLabel: info.label,
    conditionIcon: getWeatherIconName(c.weather_code, isDay),
    humidityPercent: Math.round(c.relative_humidity_2m),
    windKph: Math.round(c.wind_speed_10m),
    gustKph: Math.round(c.wind_gusts_10m),
    precipitationMm: c.precipitation,
    isDay,
    daAdvisory: generateDAAdvisory(
      c.weather_code,
      c.temperature_2m,
      c.relative_humidity_2m,
      rainSoon,
      input.cropStage,
    ),
    municipality: input.municipality || "Tuguegarao City",
    ...(input.barangay ? { barangay: input.barangay } : {}),
    province: input.province ?? "Cagayan",
    locationSource: location.source,
    weatherCode: c.weather_code,
    hourly,
    daily,
    predictions: buildPredictions(hourly, daily, todayDate),
    isCached: false,
    isStale: false,
    lastUpdated: new Date().toISOString(),
  };
}

// ─── Cache ────────────────────────────────────────────────────────────────

function cacheKey(input: FarmLocationInput): string {
  const lat = toNumber(input.latitude);
  const lng = toNumber(input.longitude);
  const where =
    lat !== null && lng !== null
      ? `${lat.toFixed(3)},${lng.toFixed(3)}`
      : `${input.municipality}|${input.barangay ?? ""}`.toLowerCase();
  return `${CACHE_KEY_PREFIX}${where}|${input.cropStage ?? ""}`;
}

function readCache(key: string): CachedWeather | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as CachedWeather) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, data: WeatherData): void {
  try {
    localStorage.setItem(key, JSON.stringify({ data, timestamp: Date.now() }));
  } catch {
    /* storage full or blocked — non-fatal */
  }
}

// ─── Public API ───────────────────────────────────────────────────────────

/**
 * Current weather + 24-hour and 7-day forecast for a farm.
 * Throws only when there is no network AND no saved forecast.
 */
export async function getWeatherForFarm(
  input: FarmLocationInput,
  { forceRefresh = false }: { forceRefresh?: boolean } = {},
): Promise<WeatherData> {
  const key = cacheKey(input);
  const cached = readCache(key);

  if (!forceRefresh && cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { ...cached.data, isCached: true, isStale: false };
  }

  try {
    const location = await resolveLocation(input);
    const res = await fetchForecast(location.latitude, location.longitude);
    if (!res.current) throw new Error("Walang current weather sa sagot ng API");
    const data = buildWeatherData(res, input, location);
    writeCache(key, data);
    return data;
  } catch (error) {
    if (cached) {
      // Offline or API down — show the last real forecast, clearly marked as old.
      return { ...cached.data, isCached: true, isStale: true };
    }
    throw error instanceof Error
      ? error
      : new Error("Hindi makuha ang lagay ng panahon");
  }
}


export function clearWeatherCache(): void {
  try {
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith("tarabaymais_weather_")) localStorage.removeItem(key);
    });
  } catch {
    /* ignore */
  }
}
