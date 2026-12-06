import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { DisasterReport, ExpertCase } from "../../services/case.service";
import type { ScanTrendPoint } from "../../services/officerAnalytics.service";
import { getAiAccuracy, type AiAccuracy } from "../../services/aiReview.service";
import {
  CONDITION_LABEL,
  barangayRanking,
  caseStatusBreakdown,
  lossByBarangay,
  weekLabel,
  weeklyDamageReports,
  type BarangayCondition,
  type FarmLite,
} from "../../lib/adminMetrics";
import { MaisyBanner } from "../admin/MaisyBanner";
import { AiAccuracyCard } from "../admin/AiAccuracyCard";
import { MaisyAccuracyCard } from "../admin/MaisyAccuracyCard";

export interface AnalitikaViewProps {
  /** Cases and farms already limited to the selected place. */
  disasters: DisasterReport[];
  experts: ExpertCase[];
  farms: FarmLite[];
  scanTrends: ScanTrendPoint[];
  isLoading?: boolean;
  /** Fixed "now" for tests. */
  now?: number;
}

const peso = new Intl.NumberFormat("fil-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });

const CONDITION_TONE: Record<BarangayCondition, string> = {
  PANSIN: "bg-pula-soft text-pula-dark",
  BANTAYAN: "bg-mais-soft text-mais-dark",
  MAAYOS: "bg-palay-soft text-palay-dark",
};

const Card: React.FC<{ id: string; title: string; subtitle?: React.ReactNode; children: React.ReactNode; className?: string }> = ({
  id,
  title,
  subtitle,
  children,
  className = "",
}) => (
  <section aria-labelledby={id} className={`flex min-w-0 flex-col gap-3.5 rounded-3xl border border-guhit bg-white p-5 ${className}`}>
    <div>
      <h2 id={id} className="m-0 font-display text-[22px] font-black leading-tight text-uling">
        {title}
      </h2>
      {subtitle && <p className="mt-0.5 font-body text-[15px] text-gabi">{subtitle}</p>}
    </div>
    {children}
  </section>
);

/**
 * Two-line week label: the day on the bottom line, and the month name on top
 * only for the first bar and where the month changes, so narrow bars stay readable.
 */
const WeekTicks: React.FC<{ weeks: string[]; strong?: string | null }> = ({ weeks, strong }) => (
  <>
    {weeks.map((weekStart, i) => {
      const [month, day] = weekLabel(weekStart).split(" ");
      const prevMonth = i > 0 ? weekLabel(weeks[i - 1]).split(" ")[0] : null;
      return (
        <span
          key={weekStart}
          className={`whitespace-nowrap text-center font-body text-[13px] leading-tight ${
            strong === weekStart ? "font-bold text-uling" : "text-gabi"
          }`}
        >
          <span className="block min-h-[1.25em]">{month !== prevMonth ? month : ""}</span>
          {day}
        </span>
      );
    })}
  </>
);

export const AnalitikaView: React.FC<AnalitikaViewProps> = ({
  disasters,
  experts,
  farms,
  scanTrends,
  isLoading = false,
  now,
}) => {
  const [accuracy, setAccuracy] = useState<AiAccuracy | null>(null);
  const [accuracyLoading, setAccuracyLoading] = useState(true);
  const [showAllRanks, setShowAllRanks] = useState(false);

  const loadAccuracy = useCallback(async () => {
    try {
      setAccuracy(await getAiAccuracy());
    } catch {
      setAccuracy(null);
    } finally {
      setAccuracyLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccuracy();
  }, [loadAccuracy]);

  const at = now ?? Date.now();
  const weeks = useMemo(() => weeklyDamageReports(disasters, at, 8), [disasters, at]);
  const statuses = useMemo(() => caseStatusBreakdown(disasters, experts, at), [disasters, experts, at]);
  const losses = useMemo(() => lossByBarangay(disasters, at), [disasters, at]);
  const ranks = useMemo(() => barangayRanking(farms, disasters, experts, at), [farms, disasters, experts, at]);
  const trend = useMemo(() => scanTrends.slice(-8), [scanTrends]);

  const weekTotal = weeks.reduce((s, w) => s + w.count, 0);
  const weekMax = Math.max(1, ...weeks.map((w) => w.count));
  const peakWeek = weekTotal > 0 ? weeks.reduce((a, b) => (b.count > a.count ? b : a)) : null;
  const statusTotal = statuses.reduce((s, x) => s + x.count, 0);
  const seasonReports = losses.reduce((s, l) => s + l.reports, 0);
  const totalLoss = losses.reduce((s, l) => s + l.loss, 0);
  const maxLoss = Math.max(1, ...losses.map((l) => l.loss));
  const maxReports = Math.max(1, ...losses.map((l) => l.reports));
  const trendMax = Math.max(1, ...trend.map((t) => t.healthy + t.flagged));
  const visibleRanks = showAllRanks ? ranks : ranks.slice(0, 8);

  const hotspots = losses.slice(0, 2).map((l) => l.barangay);

  return (
    <div className="flex flex-col gap-5">
      <MaisyBanner
        id="maisy-analitika"
        eyebrow="Napansin ni Maisy"
        mood={hotspots.length ? "default" : "happy"}
        aside={
          <ul
            aria-label="Buod ngayong taniman"
            className="m-0 flex list-none flex-col gap-2 rounded-[22px] bg-white px-[18px] py-4 shadow-[0_10px_26px_rgba(16,33,23,0.14)]"
          >
            {[
              [String(seasonReports), "ulat ng pinsala ngayong taniman"],
              [totalLoss > 0 ? peso.format(totalLoss) : "—", "tinatayang lugi"],
              [accuracy?.accuracy != null ? `${Math.round(accuracy.accuracy)}%` : "—", "tama ang AI ayon sa technician"],
            ].map(([value, label]) => (
              <li key={label} className="flex items-baseline gap-3">
                <strong className="min-w-[96px] font-display text-2xl font-black leading-tight text-uling tabular-nums">
                  {isLoading ? "…" : value}
                </strong>
                <span className="font-body text-[15px] leading-snug text-gabi">{label}</span>
              </li>
            ))}
          </ul>
        }
      >
        {isLoading ? (
          <p className="m-0 text-gabi">Kinukuha ang mga datos…</p>
        ) : hotspots.length ? (
          <p className="m-0">
            Pinakamaraming ulat ng pinsala ngayong taniman ang galing sa{" "}
            {hotspots.length === 2 ? (
              <>
                <strong>{hotspots[0]}</strong> at <strong>{hotspots[1]}</strong>. Mainam na unahin ang dalawang
                barangay na ito.
              </>
            ) : (
              <>
                <strong>{hotspots[0]}</strong>. Mainam na unahin ang barangay na ito.
              </>
            )}
          </p>
        ) : (
          <p className="m-0">Walang ulat ng pinsala ngayong taniman. Patuloy na bantayan ang panahon.</p>
        )}
      </MaisyBanner>

      <div className="flex flex-wrap items-start gap-5">
        <Card
          id="lingguhan-titulo"
          title="Ulat ng Pinsala Bawat Linggo"
          subtitle={`${weekTotal} ${weekTotal === 1 ? "ulat" : "na ulat"} sa nakaraang 8 linggo. Ang petsa ay simula ng linggo.`}
          className="flex-[7_1_520px]"
        >
          <div
            role="img"
            aria-label={`Bilang ng ulat bawat linggo: ${weeks.map((w) => `${w.label}, ${w.count}`).join("; ")}`}
            className="grid h-[220px] grid-cols-8 items-end gap-2 border-b border-guhit pb-0"
          >
            {weeks.map((w) => {
              const isPeak = peakWeek?.weekStart === w.weekStart;
              return (
                <div key={w.weekStart} className="flex h-full flex-col items-center justify-end gap-1">
                  <span className="font-display text-sm font-black text-uling tabular-nums">{w.count}</span>
                  <span
                    className="w-full max-w-[44px] rounded-t-lg"
                    style={{
                      height: `${Math.max((w.count / weekMax) * 160, w.count ? 6 : 2)}px`,
                      background: w.count === 0 ? "#E1E7DC" : isPeak ? "#C23A3A" : "#E8731A",
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-8 gap-2">
            <WeekTicks weeks={weeks.map((w) => w.weekStart)} strong={peakWeek?.weekStart ?? null} />
          </div>
          {peakWeek && (
            <p className="m-0 font-body text-[15px] text-gabi">
              Pinakamarami noong linggo ng <strong className="text-uling">{peakWeek.label}</strong>.
            </p>
          )}
        </Card>

        <Card
          id="katayuan-titulo"
          title="Katayuan ng mga Kaso"
          subtitle={`Lahat ng ${statusTotal} kaso ngayong taniman, kasama ang mga bukas pa`}
          className="flex-[5_1_340px]"
        >
          <div
            role="img"
            aria-label={statuses.map((s) => `${s.label} ${s.count}`).join(", ")}
            className="flex h-4 overflow-hidden rounded-lg bg-[#EEF2EC]"
          >
            {statusTotal > 0 &&
              statuses
                .filter((s) => s.count > 0)
                .map((s) => <span key={s.status} style={{ width: `${(s.count / statusTotal) * 100}%`, background: s.color }} />)}
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {statuses.map((s) => (
              <li key={s.status} className="flex items-center gap-2.5 font-body text-base text-uling">
                <span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="flex-1">{s.label}</span>
                <strong className="font-display text-lg font-black tabular-nums">{isLoading ? "…" : s.count}</strong>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <Card
          id="lugi-titulo"
          title="Pinsala at Tinatayang Lugi ayon sa Barangay"
          subtitle="Batay sa ulat ng magsasaka. Maaaring magbago pagkatapos ng inspeksyon."
          className="flex-[6_1_440px]"
        >
          {losses.length === 0 ? (
            <p className="m-0 font-body text-base text-gabi">Walang ulat ng pinsala ngayong taniman.</p>
          ) : (
            <>
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {losses.slice(0, 6).map((l) => (
                  <li key={l.key} className="flex flex-col gap-1">
                    <span className="flex justify-between gap-2.5 font-body text-base text-uling">
                      <span className="min-w-0 truncate">
                        <strong>{l.barangay}</strong>{" "}
                        <span className="text-gabi">
                          · {l.reports} {l.reports === 1 ? "ulat" : "na ulat"}
                        </span>
                      </span>
                      <strong className="shrink-0 tabular-nums">{l.loss > 0 ? peso.format(l.loss) : "walang tantiya"}</strong>
                    </span>
                    <span aria-hidden="true" className="block h-3 overflow-hidden rounded-md bg-[#EEF2EC]">
                      <span
                        className="block h-full bg-pula"
                        style={{ width: `${totalLoss > 0 ? (l.loss / maxLoss) * 100 : (l.reports / maxReports) * 100}%` }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
              <p className="m-0 flex justify-between gap-3 border-t border-guhit pt-3 font-body text-base text-uling">
                <span>Kabuuang tinatayang lugi</span>
                <strong className="font-display text-lg font-black">{totalLoss > 0 ? peso.format(totalLoss) : "—"}</strong>
              </p>
            </>
          )}
        </Card>

        <Card
          id="ai-takbo-titulo"
          title="Takbo ng mga Pagsusuri ng AI"
          subtitle="Bilang ng sinuring litrato bawat linggo"
          className="flex-[6_1_440px]"
        >
          <ul aria-label="Kahulugan ng kulay" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 font-body text-[15px] text-uling">
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="h-3.5 w-3.5 rounded bg-[#9CC48C]" />
              Malusog
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className="h-3.5 w-3.5 rounded bg-pula" />
              May nakitang problema
            </li>
          </ul>
          {trend.length === 0 ? (
            <p className="m-0 font-body text-base text-gabi">Wala pang pagsusuri ng AI sa panahong ito.</p>
          ) : (
            <>
              <div
                role="img"
                aria-label={`Malusog at may problema bawat linggo: ${trend
                  .map((t) => `${weekLabel(t.weekStart)}, ${t.healthy} at ${t.flagged}`)
                  .join("; ")}`}
                className="grid h-[180px] items-end gap-2 border-b border-guhit"
                style={{ gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))` }}
              >
                {trend.map((t) => (
                  <div key={t.weekStart} className="flex h-full flex-col items-center justify-end">
                    <span className="flex w-full max-w-[36px] flex-col justify-end overflow-hidden rounded-t-md">
                      <span className="bg-pula" style={{ height: `${(t.flagged / trendMax) * 150}px` }} />
                      <span className="bg-[#9CC48C]" style={{ height: `${(t.healthy / trendMax) * 150}px` }} />
                    </span>
                  </div>
                ))}
              </div>
              <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))` }}>
                <WeekTicks weeks={trend.map((t) => t.weekStart)} />
              </div>
            </>
          )}
        </Card>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <Card
          id="ranggo-titulo"
          title="Ranggo ng mga Barangay"
          subtitle="Nakaayos ayon sa dami ng bukas na kaso."
          className="flex-[7_1_560px]"
        >
          {ranks.length === 0 ? (
            <p className="m-0 font-body text-base text-gabi">Wala pang rehistradong sakahan sa lugar na ito.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse font-body text-[15px] text-uling">
                  <thead>
                    <tr className="border-b border-guhit text-left text-sm text-gabi">
                      <th scope="col" className="py-2 pr-3 font-bold">Barangay</th>
                      <th scope="col" className="px-2 py-2 text-right font-bold">Sakahan</th>
                      <th scope="col" className="px-2 py-2 text-right font-bold">Ektarya</th>
                      <th scope="col" className="px-2 py-2 text-right font-bold">Bukas na kaso</th>
                      <th scope="col" className="px-2 py-2 text-right font-bold">Ulat ng pinsala</th>
                      <th scope="col" className="py-2 pl-3 font-bold">Kalagayan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRanks.map((r) => (
                      <tr key={r.key} className="border-b border-[#EEF2EC] last:border-0">
                        <th scope="row" className="py-2.5 pr-3 text-left font-bold">
                          {r.barangay}
                          <span className="block text-sm font-normal text-gabi">{r.municipality}</span>
                        </th>
                        <td className="px-2 py-2.5 text-right tabular-nums">{r.farms}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{r.hectares.toLocaleString("fil-PH")}</td>
                        <td className="px-2 py-2.5 text-right font-bold tabular-nums">{r.openCases}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{r.seasonReports}</td>
                        <td className="py-2.5 pl-3">
                          <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-bold ${CONDITION_TONE[r.condition]}`}>
                            {CONDITION_LABEL[r.condition]}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {ranks.length > 8 && (
                <button
                  type="button"
                  onClick={() => setShowAllRanks((v) => !v)}
                  className="min-h-11 self-start px-1 font-display text-base font-black text-palay"
                >
                  {showAllRanks ? "Ipakita ang mas kaunti" : `Ipakita lahat ng ${ranks.length} barangay`}
                </button>
              )}
              <p className="m-0 font-body text-sm leading-snug text-gabi">
                <strong className="text-uling">Kailangan ng pansin:</strong> may bukas na ulat na 50% o higit pa ang
                pinsala, o 3 o higit pang bukas na kaso. <strong className="text-uling">Bantayan:</strong> may bukas na
                kaso o ulat ng pinsala ngayong taniman.
              </p>
            </>
          )}
        </Card>

        <div className="flex min-w-0 flex-[5_1_360px] flex-col gap-4">
          <AiAccuracyCard accuracy={accuracy} isLoading={accuracyLoading} onReviewed={() => void loadAccuracy()} />
          <MaisyAccuracyCard />
        </div>
      </div>
    </div>
  );
};
