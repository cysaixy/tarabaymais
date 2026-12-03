import React from "react";

const Bar: React.FC<{ className: string }> = ({ className }) => (
  <span aria-hidden="true" className={`block rounded-lg bg-guhit ${className}`} />
);

export const PinsalaViewSkeleton: React.FC = () => (
  <div
    role="status"
    aria-label="Kinukuha ang mga kaso"
    className="grid animate-pulse gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start"
  >
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-4 rounded-3xl border border-guhit bg-white p-5">
        <Bar className="h-8 w-1/2" />
        <Bar className="h-5 w-2/3" />
        <Bar className="h-24 w-full" />
        <Bar className="h-12 w-full" />
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-2xl border border-guhit bg-white p-4">
          <Bar className="h-5 w-1/3" />
          <Bar className="mt-2 h-4 w-1/2" />
        </div>
      ))}
    </div>
    <div className="flex flex-col gap-4 rounded-3xl border border-guhit bg-white p-5">
      <Bar className="h-5 w-1/2" />
      <Bar className="h-11 w-1/3" />
      <Bar className="h-20 w-full" />
    </div>
  </div>
);
