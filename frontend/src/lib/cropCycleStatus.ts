/** How a crop cycle's status is named and colored on the farmer's farm screens. */
import type { CropCycle } from "../services/farm.service";

export const STATUS_LABEL: Record<CropCycle["status"], string> = {
  ACTIVE: "Aktibo",
  HARVESTED: "Naani na",
  FAILED: "Nabigo",
  CANCELLED: "Kinansela",
};

export const STATUS_STYLE: Record<CropCycle["status"], string> = {
  ACTIVE: "bg-palay-soft text-palay",
  HARVESTED: "bg-mais-soft text-mais-dark",
  FAILED: "bg-pula-soft text-pula-dark",
  CANCELLED: "bg-ulap text-gabi",
};
