import React from "react";
import type { ExportType } from "../../services/analytics.service";
import type { ReportTypeOption } from "./types";

const REPORT_TYPES: ReportTypeOption[] = [
  {
    id: "disaster-claims",
    label: "Mga ulat ng pinsala",
    description: "Bawat kaso, may pangalan, sukat at katayuan",
  },
  {
    id: "barangay-summary",
    label: "Buod ng pinsala ayon sa barangay",
    description: "Bilang ng mga ulat at tinatayang lugi kada barangay",
  },
];

export interface ReportTypePickerProps {
  selected: ExportType;
  onChange: (id: ExportType) => void;
}

export const ReportTypePicker: React.FC<ReportTypePickerProps> = ({
  selected,
  onChange,
}) => {
  return (
    <fieldset className="border-0 p-0 m-0 flex flex-col gap-3">
      <legend className="text-[15px] font-display font-black text-uling mb-2">
        1 · Uri ng ulat
      </legend>

      {REPORT_TYPES.map((rt) => {
        const isSelected = rt.id === selected;
        return (
          <label
            key={rt.id}
            className={`flex items-center gap-4 cursor-pointer transition-all ${
              isSelected
                ? "min-h-[76px] px-5 py-[14px] border-2 border-palay rounded-3xl bg-palay-soft"
                : "min-h-[56px] px-5 py-2 border border-guhit-strong rounded-2xl bg-white hover:bg-ulap"
            }`}
          >
            <input
              type="radio"
              name="reportType"
              value={rt.id}
              checked={isSelected}
              onChange={() => onChange(rt.id)}
              className="shrink-0 w-[22px] h-[22px] accent-palay cursor-pointer"
              aria-describedby={`desc-${rt.id}`}
            />
            <div className="flex flex-col min-w-0">
              <span
                className={`leading-snug ${
                  isSelected
                    ? "text-[17px] font-display font-black text-uling"
                    : "text-[15px] font-bold text-uling"
                }`}
              >
                {rt.label}
              </span>
              <span
                id={`desc-${rt.id}`}
                className="text-sm text-gabi leading-snug"
              >
                {rt.description}
              </span>
            </div>
          </label>
        );
      })}
    </fieldset>
  );
};
