import React from "react";
import type { BarangayDistribution } from "../../services/analytics.service";

export interface FarmDistributionPanelProps {
  municipality: string;
  barangays: BarangayDistribution[];
  isLoading: boolean;
  error: string | null;
}

const formatHa = (n: number) => n.toLocaleString("en-PH", { maximumFractionDigits: 1 });

export const FarmDistributionPanel: React.FC<FarmDistributionPanelProps> = ({
  municipality,
  barangays,
  isLoading,
  error,
}) => {
  const rows = barangays.map((b) => ({
    barangay: b.barangay,
    farms: Number(b.farmCount) || 0,
    ha: Number(b.totalHectares) || 0,
  }));
  const max = Math.max(...rows.map((r) => r.ha), 0);
  const totalFarms = rows.reduce((sum, r) => sum + r.farms, 0);
  const totalHa = rows.reduce((sum, r) => sum + r.ha, 0);

  return (
    <section
      aria-labelledby="dist-heading"
      className="flex flex-col gap-4 rounded-3xl border border-guhit bg-white p-5"
    >
      <div>
        <h2 id="dist-heading" className="m-0 font-display text-[22px] font-black leading-tight text-uling">
          Mga sakahan sa bawat barangay
        </h2>
        <p className="m-0 mt-0.5 text-base text-gabi">{municipality}</p>
      </div>

      {isLoading ? (
        <div className="flex animate-pulse flex-col gap-4" role="status" aria-label="Kinukuha ang mga sakahan">
          {[1, 2, 3].map((i) => (
            <span key={i} className="block h-9 rounded-xl bg-guhit" />
          ))}
        </div>
      ) : error ? (
        <p role="alert" className="m-0 text-base font-bold text-pula-dark">
          {error}
        </p>
      ) : rows.length === 0 ? (
        <p className="m-0 text-base text-gabi">Walang naitalang sakahan.</p>
      ) : (
        <>
          <p className="m-0 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-[44px] font-black leading-none text-uling">{totalFarms}</span>
            <span className="text-base text-gabi">sakahan · {formatHa(totalHa)} ektarya</span>
          </p>
          <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
            {rows.map(({ barangay, farms, ha }) => (
              <li key={barangay} className="flex flex-col gap-1.5">
                <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-[15px] text-uling">
                  <strong className="min-w-0 break-words">{barangay}</strong>
                  <span className="text-gabi">
                    {farms} sakahan · {formatHa(ha)} ektarya
                  </span>
                </span>
                <span aria-hidden="true" className="block h-2.5 overflow-hidden rounded-full bg-ulap">
                  <span
                    className="block h-full rounded-full bg-palay"
                    style={{ width: `${max > 0 ? (ha / max) * 100 : 0}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};
