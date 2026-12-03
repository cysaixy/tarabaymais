import React from "react";
import type { ConsultFilterKey } from "./types";

export interface StatusChipsProps {
  selected: ConsultFilterKey;
  onSelect: (key: ConsultFilterKey) => void;
  counts: Record<ConsultFilterKey, number>;
}

const CHIP_KEYS: ConsultFilterKey[] = ["Bago", "Sinagot", "Lahat"];

export const StatusChips: React.FC<StatusChipsProps> = ({
  selected,
  onSelect,
  counts,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Salain ayon sa katayuan ng konsultasyon"
      className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar w-full"
    >
      {CHIP_KEYS.map((key) => {
        const isActive = selected === key;
        const count = counts[key] ?? 0;

        return (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(key)}
            className={`inline-flex items-center gap-1.5 shrink-0 min-h-[44px] px-4 rounded-full text-[15px] font-bold transition-colors cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-mais focus-visible:ring-offset-2 ${
              isActive
                ? "bg-palay text-white "
                : "bg-white text-uling border border-guhit-strong hover:bg-palay-soft"
            }`}
          >
            <span>{key}</span>
            <span
              className={`text-[15px] font-display font-black opacity-80 ${
                isActive ? "text-white" : "text-uling"
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
};

