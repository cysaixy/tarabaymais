import type { CaseStatus } from "../../services/case.service";

/** Same words the farmer sees for each step. */
export type CaseStatusTL =
  | "Bago"
  | "Sinusuri"
  | "Nainspeksyon na"
  | "May aksyon na"
  | "Naayos na"
  | "Hindi tinanggap";

/** "Kailangan ng aksyon" is every case that is not closed yet. */
export type FilterChipKey = "Kailangan ng aksyon" | "Lahat" | CaseStatusTL;

export interface CaseItem {
  id: string;
  /** 1 is the oldest report, so a case keeps its number when new ones arrive. */
  caseNo: number;
  farmerName: string;
  farmName: string;
  phone: string;
  barangay: string;
  municipality: string;
  damageType: string;
  /** null when the report does not say and it cannot be computed. */
  hectares: number | null;
  damagePercentage: number | null;
  estimatedLoss: number | null;
  status: CaseStatusTL;
  rawStatus: CaseStatus;
  farmNote: string;
  photoUrls: string[];
  rejectionReason: string | null;
  verifiedBy: string | null;
  /** Date the damage happened, as written by the farmer (YYYY-MM-DD). */
  eventDate: string | null;
  createdAt: string;
}
