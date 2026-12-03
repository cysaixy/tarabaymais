import React, { useState } from "react";
import { Camera, Clock } from "lucide-react";
import { isOpen, waitingBadge } from "../../lib/adminMetrics";
import { buttonPlain } from "../kaalaman/styles";
import type { CaseItem } from "./types";
import { HEAVY_DAMAGE_PERCENT, LONG_WAIT_DAYS, urgency, waitedMs } from "./caseList";
import { damageColor, formatCaseDate, formatHectares, STATUS_CHIP } from "./formatters";

export interface CaseRowProps {
  item: CaseItem;
  isSelected: boolean;
  onSelect: (caseId: string) => void;
}

export const CaseRow: React.FC<CaseRowProps> = ({ item, isSelected, onSelect }) => {
  const wait = waitingBadge(waitedMs(item));
  const urgent = urgency(item) > 0;
  const longWait = urgent && wait.unit === "araw" && wait.value >= LONG_WAIT_DAYS;
  const heavy = urgent && (item.damagePercentage ?? 0) >= HEAVY_DAMAGE_PERCENT;

  return (
    <li className="w-full list-none">
      <button
        id={`kaso-${item.id}`}
        type="button"
        onClick={() => onSelect(item.id)}
        aria-current={isSelected ? "true" : undefined}
        aria-label={`Buksan ang kaso ${item.caseNo}: ${item.damageType}, ${item.farmerName}`}
        className={`flex w-full cursor-pointer items-start gap-3 rounded-2xl border px-4 py-3 text-left transition ${
          // Only wide screens show the list and the open case together.
          isSelected
            ? "border-guhit bg-white xl:border-palay xl:bg-palay-soft"
            : "border-guhit bg-white hover:border-guhit-strong hover:bg-ulap"
        }`}
      >
        <span aria-hidden="true" className={`mt-2 h-3 w-3 shrink-0 rounded-full ${damageColor(item.damageType)}`} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <strong className="min-w-0 break-words font-display text-[17px] font-black leading-snug text-uling">
              {item.damageType}
            </strong>
            <span
              className={`rounded-full px-2.5 py-0.5 font-display text-sm font-extrabold ${STATUS_CHIP[item.status]}`}
            >
              {item.status}
            </span>
          </span>
          <span className="block break-words text-[15px] text-uling">
            {item.farmerName} · {item.barangay}
          </span>
          <span className="flex flex-wrap items-center gap-x-2.5 text-sm text-gabi">
            <span>Kaso {item.caseNo}</span>
            <span className={heavy ? "font-bold text-pula-dark" : ""}>
              {formatHectares(item.hectares)}
              {item.damagePercentage !== null && ` (${item.damagePercentage}%)`}
            </span>
            {item.photoUrls.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Camera className="h-4 w-4" aria-hidden="true" />
                {item.photoUrls.length} litrato
              </span>
            )}
          </span>
          {isOpen(item.rawStatus) ? (
            <span
              className={`flex items-center gap-1.5 text-sm ${longWait ? "font-bold text-pula-dark" : "text-gabi"}`}
            >
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              {wait.value} {wait.unit} nang naghihintay
            </span>
          ) : (
            <span className="block text-sm text-gabi">Iniulat noong {formatCaseDate(item.createdAt)}</span>
          )}
        </span>
      </button>
    </li>
  );
};

const PAGE = 20;

/** Rows in steps of 20, so a long list opens quickly. */
export const CaseRows: React.FC<{
  cases: CaseItem[];
  selectedId: string | null;
  onSelect: (caseId: string) => void;
}> = ({ cases, selectedId, onSelect }) => {
  const [limit, setLimit] = useState(PAGE);
  const left = cases.length - limit;
  return (
    <>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {cases.slice(0, limit).map((c) => (
          <CaseRow key={c.id} item={c} isSelected={c.id === selectedId} onSelect={onSelect} />
        ))}
      </ul>
      {left > 0 && (
        <button type="button" onClick={() => setLimit((n) => n + PAGE)} className={`${buttonPlain} mt-2 w-full`}>
          Magpakita pa ({left} ang natitira)
        </button>
      )}
    </>
  );
};
