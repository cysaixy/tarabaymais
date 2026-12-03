import React from "react";
import { Phone } from "lucide-react";
import type { ConsultationItem } from "./types";
import { formatPhoneDisplay, toInternationalPhone } from "./phoneUtils";

export interface ThreadListProps {
  threads: ConsultationItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export const ThreadList: React.FC<ThreadListProps> = ({
  threads,
  selectedId,
  onSelect,
}) => {
  return (
    <div
      role="list"
      aria-label="Mga thread ng konsultasyon"
      className="flex flex-row lg:max-h-[60vh] lg:flex-col gap-2.5 overflow-x-auto lg:overflow-x-hidden lg:overflow-y-auto lg:overscroll-contain no-scrollbar w-full pb-2 lg:pb-0 lg:pr-1"
    >
      {threads.map((item) => {
        const isSelected = item.id === selectedId;
        const farmerInitial = item.farmerName.trim().charAt(0).toUpperCase() || "M";
        const phoneFormatted = formatPhoneDisplay(item.phone);
        const intlPhone = toInternationalPhone(item.phone);
        const hasValidPhone = Boolean(intlPhone);

        const statusClass =
          item.status === "Sinagot" ? "bg-palay-soft text-palay-dark" : "bg-langit-soft text-langit-dark";

        if (isSelected) {
          return (
            <div
              key={item.id}
              role="listitem"
              onClick={() => onSelect(item.id)}
              className="bg-white border border-guhit border-l-[6px] border-l-palay rounded-3xl p-[18px_20px] flex flex-col gap-2.5 cursor-pointer min-w-[280px] sm:min-w-[320px] lg:min-w-0 w-full transition-shadow shrink-0 lg:shrink select-none"
            >
              {/* Row 1: Avatar + Name + Status chip */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    aria-hidden="true"
                    className="w-10 h-10 rounded-full bg-palay-soft text-palay font-display font-black text-[16px] flex items-center justify-center shrink-0"
                  >
                    {farmerInitial}
                  </div>
                  <span className="text-[17px] font-display font-black text-uling truncate">
                    {item.farmerName}
                  </span>
                </div>
                <span
                  className={`${statusClass} px-2.5 py-0.5 rounded-full text-sm font-display font-black shrink-0`}
                >
                  {item.status}
                </span>
              </div>

              {/* Row 2: Phone number link */}
              <div>
                {hasValidPhone ? (
                  <a
                    href={`tel:${intlPhone}`}
                    aria-label={`Tawagan si ${item.farmerName} sa ${phoneFormatted}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 text-[18px] font-display font-black text-palay min-h-[44px] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-mais rounded-md"
                  >
                    <Phone className="w-4 h-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
                    <span>{phoneFormatted}</span>
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[16px] font-semibold text-gabi min-h-[44px]">
                    <Phone className="w-4 h-4 shrink-0 text-gabi" aria-hidden="true" />
                    <span>{phoneFormatted}</span>
                  </span>
                )}
              </div>

              {/* Row 3: Subject */}
              <div className="text-[15px] font-semibold text-uling leading-snug">
                <p className="line-clamp-2 break-words">{item.subject}</p>
                {item.hasTechnicianRequest && (
                  <p className="text-sm font-bold text-mais-dark mt-0.5">
                    Humihingi ng tulong ng technician
                  </p>
                )}
              </div>

              {/* Row 4: Barangay */}
              <p className="break-words text-sm text-gabi">{item.barangay}</p>
            </div>
          );
        }

        // Other threads (compact)
        return (
          <div
            key={item.id}
            role="listitem"
            onClick={() => onSelect(item.id)}
            className="bg-white border border-guhit rounded-2xl p-[12px_16px] flex flex-col gap-1 hover:bg-ulap cursor-pointer min-w-[260px] sm:min-w-[280px] lg:min-w-0 w-full transition-colors shrink-0 lg:shrink select-none"
          >
            {/* Top: Name + status */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-display font-black text-uling truncate">
                {item.farmerName}
              </span>
              <span
                className={`${statusClass} px-2.5 py-0.5 rounded-full text-sm font-display font-black shrink-0`}
              >
                {item.status}
              </span>
            </div>

            {/* Phone link */}
            <div>
              {hasValidPhone ? (
                <a
                  href={`tel:${intlPhone}`}
                  aria-label={`Tawagan si ${item.farmerName} sa ${phoneFormatted}`}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 text-[15px] font-bold text-palay min-h-[44px] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-mais rounded-md"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0 stroke-[2.5]" aria-hidden="true" />
                  <span>{phoneFormatted}</span>
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[15px] font-medium text-gabi min-h-[44px]">
                  <Phone className="w-3.5 h-3.5 shrink-0 text-gabi" aria-hidden="true" />
                  <span>{phoneFormatted}</span>
                </span>
              )}
            </div>

            {/* Subject one-line */}
            <p className="text-sm text-gabi truncate">
              {item.hasTechnicianRequest
                ? `${item.subject} · Humihingi ng tulong ng technician`
                : item.subject}
            </p>
          </div>
        );
      })}
    </div>
  );
};

