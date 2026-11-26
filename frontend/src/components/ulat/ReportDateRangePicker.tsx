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
  `inline-flex min-h-11 items-center rounded-full px-4 text-[14px] font-extrabold transition cursor-pointer ${
    active
      ? "bg-[#0a6b45] text-white shadow-xs"
      : "bg-[#eef3e8] text-[#14213d] hover:bg-[#e2e9db]"
  }`;

const dateInputClass =
  "w-full min-h-12 rounded-2xl border-2 border-[#dde3d8] bg-white px-3 text-[15px] font-bold text-[#14213d] outline-none focus:border-[#0a6b45] focus:ring-2 focus:ring-[#0a6b45]/20";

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
      <p className="text-[14px] font-extrabold text-[#14213d]">2 · Petsa ng Ulat</p>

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
            <span className="text-[13px] font-bold text-[#4b5563]">Mula</span>
            <input
              type="date"
              value={value.from}
              max={value.to && value.to < today ? value.to : today}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
              className={dateInputClass}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[13px] font-bold text-[#4b5563]">Hanggang</span>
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
          <p role="alert" className="text-[13px] font-bold text-[#9b1c1c]">
            {error}
          </p>
        ) : (
          <p className="text-[13px] font-semibold text-[#4b5563]">
            <span className="font-extrabold text-[#14213d]">{formatRangeLabel(value)}</span>
            {" · "}
            {rangeDayCount(value)} araw
          </p>
        )}
      </div>
    </div>
  );
};
