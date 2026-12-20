
// ─── Weather codes (WMO) ──────────────────────────────────────────────────

interface CodeInfo {
  label: string;
  icon: string;
  nightIcon?: string;
  gradient: string;
  baseAdvisory: string;
}

const WEATHER_MAP: Record<number, CodeInfo> = {
  0: {
    label: "Maaraw",
    icon: "Sun",
    nightIcon: "Moon",
    gradient: "from-amber-400 via-orange-500 to-red-500",
    baseAdvisory:
      "Maaraw — mag-irig ng mais sa umaga o hapon, iwasan ang tanghaling tapat.",
  },
  1: {
    label: "Halos maaraw",
    icon: "CloudSun",
    nightIcon: "CloudMoon",
    gradient: "from-yellow-400 via-amber-500 to-orange-500",
    baseAdvisory:
      "Halos maaraw — maganda para sa gawain sa bukid, mag-ingat sa init ng tanghali.",
  },
  2: {
    label: "Bahagyang maulap",
    icon: "CloudSun",
    nightIcon: "CloudMoon",
    gradient: "from-sky-400 via-blue-500 to-indigo-500",
    baseAdvisory: "Bahagyang maulap — maayos para sa gawain sa bukid.",
  },
  3: {
    label: "Makulimlim",
    icon: "Cloud",
    gradient: "from-slate-400 via-slate-500 to-slate-600",
    baseAdvisory: "Makulimlim — bantayan ang hula ng ulan bago mag-abono o mag-spray.",
  },
  45: {
    label: "Maulap at mahamog",
    icon: "CloudFog",
    gradient: "from-gray-300 via-gray-400 to-gray-500",
    baseAdvisory: "Mahamog — huwag munang mag-spray hanggang matuyo ang dahon.",
  },
  48: {
    label: "Makapal na hamog",
    icon: "CloudFog",
    gradient: "from-gray-300 via-gray-400 to-gray-500",
    baseAdvisory: "Makapal na hamog — huwag munang mag-spray, mag-ingat sa pagmamaneho.",
  },
  51: {
    label: "Bahagyang ambon",
    icon: "CloudDrizzle",
    gradient: "from-blue-400 via-blue-600 to-blue-800",
    baseAdvisory: "Maambon — huwag munang mag-abono habang umaambon.",
  },
  53: {
    label: "Ambon",
    icon: "CloudDrizzle",
    gradient: "from-blue-500 via-blue-700 to-indigo-800",
    baseAdvisory: "Maambon — tiyaking maayos ang daluyan ng tubig sa bukid.",
  },
  55: {
    label: "Makapal na ambon",
    icon: "CloudDrizzle",
    gradient: "from-blue-600 via-blue-800 to-indigo-900",
    baseAdvisory: "Makapal na ambon — linisin ang kanal para hindi bumaha sa taniman.",
  },
  61: {
    label: "Mahinang ulan",
    icon: "CloudRain",
    gradient: "from-blue-400 via-blue-600 to-blue-800",
    baseAdvisory: "Mahinang ulan — natural na dilig, huwag munang mag-abono.",
  },
  63: {
    label: "Katamtamang ulan",
    icon: "CloudRain",
    gradient: "from-blue-500 via-blue-700 to-indigo-800",
    baseAdvisory: "Umuulan — bantayan ang pag-ipon ng tubig sa mababang bahagi ng bukid.",
  },
  65: {
    label: "Malakas na ulan",
    icon: "CloudRainWind",
    gradient: "from-blue-600 via-blue-800 to-indigo-900",
    baseAdvisory: "Malakas na ulan — buksan ang daluyan ng tubig, ipagpaliban ang gawain sa bukid.",
  },
  80: {
    label: "Biglaang ulan",
    icon: "CloudRain",
    gradient: "from-sky-400 via-blue-500 to-blue-700",
    baseAdvisory: "Biglaang buhos ng ulan — posibleng umulan anumang oras.",
  },
  81: {
    label: "Malakas na biglaang ulan",
    icon: "CloudRainWind",
    gradient: "from-sky-500 via-blue-600 to-indigo-800",
    baseAdvisory: "Malakas na biglaang ulan — mag-ingat sa biglaang baha.",
  },
  82: {
    label: "Napakalakas na buhos ng ulan",
    icon: "CloudRainWind",
    gradient: "from-blue-600 via-indigo-800 to-purple-900",
    baseAdvisory: "Napakalakas na ulan — panganib ng baha, lumayo sa ilog at mababang lugar.",
  },
  95: {
    label: "May kulog at kidlat",
    icon: "CloudLightning",
    gradient: "from-purple-600 via-purple-800 to-purple-950",
    baseAdvisory: "⚠️ Kulog at kidlat — umuwi muna, huwag manatili sa bukas na bukid.",
  },
  96: {
    label: "Kulog, kidlat at yelo",
    icon: "CloudLightning",
    gradient: "from-red-600 via-red-800 to-red-950",
    baseAdvisory: "⚠️ Kulog na may yelo — sumilong agad, delikado sa tao at pananim.",
  },
  99: {
    label: "Matinding kulog at yelo",
    icon: "CloudLightning",
    gradient: "from-red-700 via-red-900 to-red-950",
    baseAdvisory: "⚠️ Matinding unos — sumilong at sundin ang abiso ng MDRRMO.",
  },
};

export function getWeatherInfo(code: number): CodeInfo {
  return (
    WEATHER_MAP[code] ?? {
      label: "Hindi tiyak",
      icon: "Cloud",
      gradient: "from-slate-400 via-slate-500 to-slate-600",
      baseAdvisory: "Bantayan ang lokal na balita para sa lagay ng panahon.",
    }
  );
}

export function getWeatherIconName(code: number, isDay = true): string {
  const info = getWeatherInfo(code);
  return !isDay && info.nightIcon ? info.nightIcon : info.icon;
}

export function getWeatherGradient(weatherCode: number): string {
  return getWeatherInfo(weatherCode).gradient;
}
