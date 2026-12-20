import type {
  HourlyPoint,
  DailyPoint,
  PredictionLevel,
  WeatherPrediction,
} from "./types";
import { getWeatherInfo } from "./codes";
import { dayLabel, hourLabel } from "./labels";

// Thresholds (PAGASA rainfall/wind categories, simplified for farmers)
const HEAVY_RAIN_MM_DAY = 50;

 // "malakas" — flooding possible in low areas
const TORRENTIAL_RAIN_MM_DAY = 100;

 // "matindi" — flood/landslide danger
const STRONG_WIND_KPH = 39;

 // sustained, Signal No. 1 range starts here
const DAMAGING_GUST_KPH = 62;

 // gusts that can lodge (pabagsakin) corn
const HOT_DAY_C = 35;

export const RAIN_LIKELY_PCT = 60;

export function buildPredictions(
  hourly: HourlyPoint[],
  daily: DailyPoint[],
  todayDate: string,
): WeatherPrediction[] {
  const out: WeatherPrediction[] = [];

  // Thunderstorms in the next 24h
  const storm = hourly.find((h) => h.weatherCode >= 95);
  if (storm) {
    out.push({
      level: "danger",
      kind: "storm",
      title: `Posibleng kulog at kidlat bandang ${hourLabel(storm.time)}`,
      description: "Umuwi bago dumating ito. Huwag sumilong sa ilalim ng puno sa bukid.",
    });
  }

  // Heavy rain days this week
  for (const d of daily) {
    if (d.precipitationSumMm >= HEAVY_RAIN_MM_DAY) {
      const torrential = d.precipitationSumMm >= TORRENTIAL_RAIN_MM_DAY;
      out.push({
        level: torrential ? "danger" : "warning",
        kind: "heavyRain",
        title: `${torrential ? "Napakalakas" : "Malakas"} na ulan ${dayLabel(d.date, todayDate) === "Ngayon" ? "ngayong araw" : dayLabel(d.date, todayDate)} (~${Math.round(d.precipitationSumMm)} mm)`,
        description: torrential
          ? "Panganib ng baha. Anihin na ang hinog na mais kung kaya, linisin ang kanal, at sundin ang abiso ng MDRRMO."
          : "Linisin ang kanal at daluyan ng tubig. Huwag mag-abono 1–2 araw bago nito.",
      });
      break; // the first one is the most urgent; avoid a wall of warnings
    }
  }

  // Strong wind this week
  const windy = daily.find(
    (d) => d.windMaxKph >= STRONG_WIND_KPH || d.gustMaxKph >= DAMAGING_GUST_KPH,
  );
  if (windy) {
    out.push({
      level: windy.gustMaxKph >= DAMAGING_GUST_KPH ? "danger" : "warning",
      kind: "wind",
      title: `Malakas na hangin ${dayLabel(windy.date, todayDate)} (bugso hanggang ${Math.round(windy.gustMaxKph)} km/h)`,
      description:
        "Maaaring mapabagsak ang mais. Bantayan ang abiso ng PAGASA tungkol sa bagyo.",
    });
  }

  // Next likely rain in the coming 24h (if no stronger warning about it)
  if (!storm) {
    const nextRain = hourly.find((h) => h.precipitationProbability >= RAIN_LIKELY_PCT);
    if (nextRain) {
      const isToday = nextRain.time.slice(0, 10) === todayDate;
      out.push({
        level: "info",
        kind: "rain",
        title: `Malamang umulan ${isToday ? "mamayang" : "bukas,"} ${hourLabel(nextRain.time)} (${nextRain.precipitationProbability}%)`,
        description: "Huwag mag-abono o mag-spray bago umulan — maaanod lang ito.",
      });
    }
  }

  // Hot days
  const hot = daily.find((d) => d.maxCelsius >= HOT_DAY_C);
  if (hot) {
    out.push({
      level: "warning",
      kind: "heat",
      title: `Matinding init ${dayLabel(hot.date, todayDate)} (${Math.round(hot.maxCelsius)}°C)`,
      description: "Diligan sa umaga o hapon. Magpahinga sa lilim tuwing tanghali.",
    });
  }

  // Dry window — good for fertilizer, spraying, drying harvest.
  // From 3 PM on, today is nearly over, so start looking from tomorrow.
  const currentHour = hourly[0] ? Number(hourly[0].time.slice(11, 13)) : 0;
  const firstDry = daily.findIndex(
    (d, i) =>
      !(d.date === todayDate && currentHour >= 15) &&
      d.precipitationProbability < 30 &&
      d.precipitationSumMm < 1 &&
      (daily[i + 1]?.precipitationProbability ?? 100) < 40,
  );
  if (firstDry !== -1) {
    const d = daily[firstDry]!;
    out.push({
      level: "good",
      kind: "dry",
      title: `Magandang araw sa gawain sa bukid: ${dayLabel(d.date, todayDate)}`,
      description: "Mababa ang tsansa ng ulan — mainam para mag-abono, mag-spray, o magpatuyo ng ani.",
    });
  }

  // Most serious first, so a compact view can show just the top one.
  const rank: Record<PredictionLevel, number> = { danger: 0, warning: 1, info: 2, good: 3 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

// DA advisory for the current conditions + crop stage
export function generateDAAdvisory(
  weatherCode: number,
  temp: number,
  humidity: number,
  rainSoon: boolean,
  cropStage?: string,
): string {
  let advisory = getWeatherInfo(weatherCode).baseAdvisory;

  if (temp >= HOT_DAY_C) {
    advisory += " 🌞 Sobrang init — dalasan ang pagdidilig at maglagay ng mulch.";
  }
  if (humidity >= 85) {
    advisory += " 💧 Mataas na halumigmig — madaling magkasakit ang dahon, suriin araw-araw.";
  }

  if (cropStage) {
    const stage = cropStage.toLowerCase();
    if (stage.includes("binhi") || stage.includes("seedling") || stage.includes("pagsibol")) {
      advisory += " 🌱 Pagsibol — protektahan ang punla sa malakas na ulan at baha.";
    } else if (stage.includes("paglaki") || stage.includes("vegetative")) {
      advisory += rainSoon
        ? " 🌿 Paglaki — ipagpaliban ang pag-abono, uulan sa loob ng 24 oras."
        : " 🌿 Paglaki — magandang panahon para mag-abono ngayon.";
    } else if (stage.includes("tasseling") || stage.includes("butil") || stage.includes("pamumulaklak")) {
      advisory += " 🌾 Pamumulaklak/pagbubutil — kailangan ng sapat na tubig, iwasang matuyuan.";
    } else if (stage.includes("pag-ani") || stage.includes("harvest") || stage.includes("hinog")) {
      advisory += rainSoon
        ? " 🌽 Anihan — uulan, anihin na at itago ang ani sa tuyong lugar."
        : " 🌽 Anihan — tuyo ang panahon, magandang mag-ani at magpatuyo.";
    }
  }
  return advisory;
}
