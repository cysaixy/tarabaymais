import React, { useMemo } from "react";
import type { CaseItem } from "./types";
import { damageColor } from "./formatters";

export interface AffectedAreaPanelProps {
  cases: CaseItem[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Total affected hectares per cause. Rejected reports are not damage, so they are left out. */
export const AffectedAreaPanel: React.FC<AffectedAreaPanelProps> = ({ cases }) => {
  const { total, rows, counted, unknown } = useMemo(() => {
    const accepted = cases.filter((c) => c.rawStatus !== "REJECTED");
    const byType = new Map<string, number>();
    for (const c of accepted) byType.set(c.damageType, (byType.get(c.damageType) ?? 0) + (c.hectares ?? 0));
    return {
      total: round1(accepted.reduce((sum, c) => sum + (c.hectares ?? 0), 0)),
      rows: [...byType].map(([type, ha]) => ({ type, ha: round1(ha) })).sort((a, b) => b.ha - a.ha),
      counted: accepted.length,
      unknown: accepted.filter((c) => c.hectares === null).length,
    };
  }, [cases]);
  const max = Math.max(...rows.map((r) => r.ha), 0);

  return (
    <section
      aria-labelledby="apektado-titulo"
      className="flex flex-col gap-4 rounded-3xl border border-guhit bg-white p-5"
    >
      <div>
        <h2 id="apektado-titulo" className="m-0 font-display text-[19px] font-black leading-tight text-uling">
          Apektadong taniman
        </h2>
        <p className="m-0 mt-2 flex items-baseline gap-2">
          <span className="font-display text-[44px] font-black leading-none text-uling">{total}</span>
          <span className="text-base font-bold text-gabi">ektarya</span>
        </p>
        <p className="m-0 mt-1 text-[15px] text-gabi">sa {counted} kaso</p>
        {unknown > 0 && (
          <p className="m-0 mt-1 text-sm text-gabi">Hindi kasama ang {unknown} kasong walang sukat.</p>
        )}
      </div>
      {rows.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {rows.map(({ type, ha }) => (
            <li key={type} className="flex flex-col gap-1.5">
              <span className="flex items-center justify-between gap-2 text-[15px] text-uling">
                <span>{type}</span>
                <strong className="shrink-0">{ha} ektarya</strong>
              </span>
              <span aria-hidden="true" className="block h-2.5 overflow-hidden rounded-full bg-ulap">
                <span
                  className={`block h-full rounded-full ${damageColor(type)}`}
                  style={{ width: `${max > 0 ? (ha / max) * 100 : 0}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
