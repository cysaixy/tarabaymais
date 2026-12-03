import React from "react";
import type { FilterChipKey } from "./types";

export interface StatusChipsProps {
  selected: FilterChipKey;
  onSelect: (key: FilterChipKey) => void;
  counts: Record<FilterChipKey, number>;
}

const CHIP_KEYS: FilterChipKey[] = [
  "Kailangan ng aksyon",
  "Bago",
  "Sinusuri",
  "Nainspeksyon na",
  "May aksyon na",
  "Naayos na",
  "Hindi tinanggap",
  "Lahat",
];

export const StatusChips: React.FC<StatusChipsProps> = ({ selected, onSelect, counts }) => (
  <div
    role="tablist"
    aria-label="Salain ayon sa katayuan ng kaso"
    // One row that slides sideways on a phone, so the list stays near the top.
    className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:px-0"
  >
    {CHIP_KEYS.map((key) => {
      const isActive = selected === key;
      return (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onSelect(key)}
          className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 font-display text-[15px] transition ${
            isActive
              ? "border-palay bg-palay font-black text-white"
              : "border-guhit-strong bg-white font-extrabold text-uling hover:bg-palay-soft"
          }`}
        >
          <span>{key}</span>
          <span className={isActive ? "text-white" : "text-gabi"}>{counts[key]}</span>
        </button>
      );
    })}
  </div>
);
