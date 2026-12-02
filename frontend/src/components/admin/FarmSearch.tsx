import React, { useId, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { searchFarms, type FarmLite } from "../../lib/adminMetrics";

interface FarmSearchProps<T extends FarmLite> {
  farms: T[];
  onSelect: (farm: T) => void;
  className?: string;
}

/**
 * Search box for registered farms (name, owner, barangay or town). Picking a
 * result hands the farm back so the page can show it on the map.
 */
export function FarmSearch<T extends FarmLite>({ farms, onSelect, className = "" }: FarmSearchProps<T>) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const results = useMemo(() => searchFarms(farms, query), [farms, query]);
  const showList = open && query.trim().length >= 2;

  const pick = (farm: T) => {
    onSelect(farm);
    setQuery("");
    setOpen(false);
    setActive(0);
    inputRef.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && showList && results[active]) {
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <label className="flex min-h-12 items-center gap-2 rounded-full border border-guhit-strong bg-white pl-4 pr-2 focus-within:ring-[3px] focus-within:ring-mais">
        <Search aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-palay" />
        <span className="sr-only">Hanapin ang sakahan o magsasaka</span>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
          value={query}
          placeholder="Hanapin ang sakahan o magsasaka"
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          className="w-full min-w-0 bg-transparent font-body text-[15px] text-uling outline-none placeholder:text-gabi [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="Burahin ang hinahanap"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gabi hover:bg-ulap"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </label>

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Mga nahanap na sakahan"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-[1100] max-h-80 overflow-y-auto rounded-2xl border border-guhit bg-white p-1.5 shadow-[0_14px_30px_rgba(16,33,23,0.16)]"
        >
          {results.length === 0 ? (
            <li className="px-3 py-3 font-body text-[15px] text-gabi">
              Walang sakahang tugma sa “{query.trim()}”.
            </li>
          ) : (
            results.map((farm, i) => (
              <li
                key={farm.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(farm)}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer flex-col gap-0.5 rounded-xl px-3 py-2.5 ${
                  i === active ? "bg-palay-soft" : ""
                }`}
              >
                <span className="font-display text-[15px] font-extrabold text-uling">{farm.name}</span>
                <span className="font-body text-sm text-gabi">
                  {[farm.ownerName, `${farm.barangay}, ${farm.municipality}`, `${farm.hectares} ektarya`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
