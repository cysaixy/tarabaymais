import React from "react";

/** Loading skeleton for the full UlatView */
export const UlatViewSkeleton: React.FC = () => (
  <div
    aria-busy="true"
    aria-label="Kinukuha ang datos ng ulat..."
    className="flex flex-col lg:grid lg:grid-cols-12 gap-4 items-start w-full animate-pulse"
  >
    {/* Builder skeleton */}
    <div className="w-full lg:col-span-7 bg-white border border-guhit rounded-3xl p-[26px_30px] flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="h-3 w-32 rounded bg-guhit" />
        <div className="h-7 w-3/4 rounded bg-guhit" />
      </div>

      {/* Step 1 */}
      <div className="flex flex-col gap-3">
        <div className="h-4 w-24 rounded bg-guhit" />
        <div className="h-[76px] rounded-3xl bg-palay-soft border-2 border-guhit-strong" />
        <div className="h-[56px] rounded-2xl bg-ulap border border-guhit-strong" />
      </div>

      {/* Step 2 */}
      <div className="flex flex-col gap-2">
        <div className="h-4 w-28 rounded bg-guhit" />
        <div className="flex gap-2">
          <div className="h-8 w-28 rounded-full bg-ulap" />
          <div className="h-8 w-24 rounded-full bg-ulap" />
          <div className="h-8 w-16 rounded-full bg-ulap" />
        </div>
      </div>

      {/* Step 3 */}
      <div className="flex flex-col gap-3">
        <div className="h-4 w-16 rounded bg-guhit" />
        <div className="flex gap-3">
          <div className="flex-[3] h-[60px] rounded-2xl bg-guhit" />
          <div className="flex-[2] h-[60px] rounded-2xl bg-ulap border border-guhit-strong" />
        </div>
      </div>
    </div>

    {/* Distribution panel skeleton */}
    <div className="w-full lg:col-span-5 bg-white rounded-3xl p-[26px_28px] flex flex-col gap-[18px]">
      <div className="flex flex-col gap-2">
        <div className="h-3 w-36 rounded bg-guhit" />
        <div className="h-6 w-24 rounded bg-guhit" />
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex flex-col gap-2">
          <div className="flex justify-between">
            <div className="h-4 w-28 rounded bg-guhit" />
            <div className="h-4 w-24 rounded bg-guhit" />
          </div>
          <div className="h-2.5 w-full rounded-full bg-ulap">
            <div
              className="h-2.5 rounded-full bg-guhit"
              style={{ width: `${30 + i * 20}%` }}
            />
          </div>
        </div>
      ))}
      <div className="border-t border-guhit" />
      <div className="flex justify-between items-center">
        <div className="h-3 w-16 rounded bg-guhit" />
        <div className="h-8 w-32 rounded bg-guhit" />
      </div>
    </div>
  </div>
);

