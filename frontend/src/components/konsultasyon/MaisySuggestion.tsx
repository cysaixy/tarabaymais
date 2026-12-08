import { MaisyImage } from "../MaisyImage";
import React from "react";

export interface MaisySuggestionProps {
  suggestion?: string | null;
  onUseSuggestion: (text: string) => void;
}

export const MaisySuggestion: React.FC<MaisySuggestionProps> = ({
  suggestion,
  onUseSuggestion,
}) => {
  if (!suggestion || !suggestion.trim()) return null;

  return (
    <div
      aria-label="Mungkahi ni Maisy"
      className="bg-mais-soft border border-mais rounded-2xl p-[14px_16px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 "
    >
      <div className="flex items-start gap-3 min-w-0">
        {/* 40px Maisy Circle / Mascot */}
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-full bg-mais text-palay-dark font-display font-black text-[18px] flex items-center justify-center shrink-0 overflow-hidden"
        >
          <MaisyImage
            src="/assets/maisy/maisy-default.png"
            alt="Maisy"
            className="w-8 h-8 object-contain"
            onError={(e) => {
              // Fallback to "M" text
              e.currentTarget.style.display = "none";
            }}
          />
          <span className="hidden">M</span>
        </div>

        <div className="flex flex-col min-w-0">
          <p className="text-sm font-display font-black text-mais-dark">
            Mungkahi ni Maisy
          </p>
          <p className="text-[15px] text-mais-dark/90 leading-[1.5] mt-0.5">
            {suggestion}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onUseSuggestion(suggestion)}
        className="min-h-[44px] px-5 rounded-full bg-white border border-mais-dark text-mais-dark text-[15px] font-display font-black hover:bg-palay-soft active:scale-[0.98] transition cursor-pointer shrink-0 self-start sm:self-auto"
      >
        Gamitin
      </button>
    </div>
  );
};

