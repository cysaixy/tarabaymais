import React from "react";
import { CalendarDays } from "lucide-react";
import {
  REPORT_RANGE_PRESETS,
  formatRangeLabel,
  manilaToday,
  rangeDayCount,
  rangeForPreset,
  validateRange,
  type ReportDateRange,
} from "../../lib/reportDateRange";

export interface ReportDateRangePickerProps {
  value: ReportDateRange;
  onChange: (range: ReportDateRange) => void;
}

const chipClass = (active: boolean) =>
  `inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-display font-black transition cursor-pointer ${
    active
      ? "bg-palay text-white "
      : "bg-ulap text-uling hover:bg-palay-soft"
  }`;

const dateInputClass =
  "w-full min-h-12 rounded-2xl border-2 border-guhit bg-white px-3 text-[15px] font-bold text-uling outline-none focus:border-palay focus:ring-[3px] focus:ring-mais";

/** Step 2 of the Ulat builder: quick ranges or a custom Mula / Hanggang range. */
export const ReportDateRangePicker: React.FC<ReportDateRangePickerProps> = ({
  value,
  onChange,
}) => {
  const today = manilaToday();
  const error = validateRange(value, today);
  const isCustom = value.preset === "custom";

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px] font-display font-black text-uling">2 · Petsa ng ulat</p>

      <div role="radiogroup" aria-label="Saklaw ng petsa" className="flex flex-wrap gap-2">
        {REPORT_RANGE_PRESETS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value.preset === key}
            onClick={() => onChange(rangeForPreset(key, today))}
            className={chipClass(value.preset === key)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={isCustom}
          onClick={() => onChange({ ...value, preset: "custom" })}
          className={`${chipClass(isCustom)} gap-1.5`}
        >
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          Pumili ng petsa
        </button>
      </div>

      {isCustom && (
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold text-gabi">Mula</span>
            <input
              type="date"
              value={value.from}
              max={value.to && value.to < today ? value.to : today}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
              className={dateInputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold text-gabi">Hanggang</span>
            <input
              type="date"
              value={value.to}
              min={value.from || undefined}
              max={today}
              onChange={(e) => onChange({ ...value, to: e.target.value })}
              className={dateInputClass}
            />
          </label>
        </div>
      )}

      <div aria-live="polite" className="min-h-[20px]">
        {error ? (
          <p role="alert" className="text-sm font-bold text-pula-dark">
            {error}
          </p>
        ) : (
          <p className="text-sm font-semibold text-gabi">
            <span className="font-display font-black text-uling">{formatRangeLabel(value)}</span>
            {" · "}
            {rangeDayCount(value)} araw
          </p>
        )}
      </div>
    </div>
  );
};
