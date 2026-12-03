import React from "react";
import { Search, X } from "lucide-react";

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** Accessible name, e.g. "Maghanap ng kaso ng pinsala". */
  label: string;
  /** Shown under the box while searching, e.g. "3 tugma". */
  resultLabel?: string;
  className?: string;
}

/** Large search box with a clear button, styled for the DA portal views. */
export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder,
  label,
  resultLabel,
  className = "",
}) => (
  <div className={`flex flex-col gap-1 ${className}`}>
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <Search
        className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gabi"
        aria-hidden="true"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            onChange("");
          }
        }}
        placeholder={placeholder}
        enterKeyHint="search"
        autoComplete="off"
        className="w-full min-h-12 rounded-2xl border-2 border-guhit bg-white pl-12 pr-12 text-[15px] font-semibold text-uling placeholder:text-gabi placeholder:font-medium outline-none transition focus:border-palay focus:ring-[3px] focus:ring-mais [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Burahin ang isinulat"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-xl text-gabi hover:bg-ulap cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </label>
    {value && resultLabel && (
      <p aria-live="polite" className="px-1 text-sm font-bold text-gabi">
        {resultLabel}
      </p>
    )}
  </div>
);
