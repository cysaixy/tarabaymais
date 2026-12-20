/**
 * Where a corn field is in its season: days after planting, the four stages
 * farmers see, and the growth-stage label for the farmer dashboard.
 */
import {
  Sprout,
  Leaf,
  Wheat,
  Trophy,
} from "lucide-react";

/**
 * Computes Days After Planting from an ISO / YYYY-MM-DD planting date.
 * Returns null if the date is invalid.
 */
export const computeDAP = (plantingDate: string): number | null => {
  const planted = new Date(plantingDate);
  if (isNaN(planted.getTime())) return null;
  const ms = Date.now() - planted.getTime();
  return Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
};

/** Total DAP target for full harvest. */
export const HARVEST_TARGET_DAP = 110;

/** The four stages farmers and staff both see (same names as the admin Buod). */
export const FARMER_STAGES = [
  { label: "Pagtatanim", from: 0, to: 15 },
  { label: "Paglago", from: 15, to: 46 },
  { label: "Pagbubunga", from: 46, to: 91 },
  { label: "Pag-ani", from: 91, to: HARVEST_TARGET_DAP },
] as const;

/** Which of the four stages a field is in, and how far along that stage. */
export const farmerStage = (dap: number) => {
  const found = FARMER_STAGES.findIndex((st) => dap < st.to);
  const index = found === -1 ? FARMER_STAGES.length - 1 : found;
  const st = FARMER_STAGES[index];
  const progress = Math.min(Math.max((dap - st.from) / (st.to - st.from), 0), 1);
  return { index, label: st.label, progress };
};

/**
 * Maps a DAP value to a Tagalog growth-stage label, icon component, and 0-4 progress index.
 */
export const resolveGrowthStage = (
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
