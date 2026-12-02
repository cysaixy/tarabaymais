import React, { useMemo, useState } from "react";
import { AlertTriangle, ChevronRight, Clock, MessageSquare, Sprout } from "lucide-react";
import { MaisyBanner } from "./MaisyBanner";
import {
  STATUS_BADGE,
  waitingBadge,
  type QueueItem,
  type QueueType,
} from "../../lib/adminMetrics";
import type { StageData } from "../dashboard/PanahonNgMaisCard";
import type { TopIssue } from "../../services/officerAnalytics.service";

export interface BuodViewProps {
  activeHectares: number;
  farmCount: number;
  /** Open cases, longest waiting first. */
  queue: QueueItem[];
  seasonDamageReports: number;
  openConsultations: number;
  stages: StageData[];
  topIssues: TopIssue[];
  /** The farm map card (rendered by the page, which owns the map state). */
  mapSection: React.ReactNode;
  isLoading?: boolean;
  onOpenCase: (item: QueueItem) => void;
  onGoTo: (tab: "PINSALA" | "KONSULTASYON") => void;
}

const ha = (n: number) => n.toLocaleString("fil-PH", { maximumFractionDigits: 1 });

const STAGES: Record<StageData["key"], { label: string; soft: string; strong: string; text: string }> = {
  pagtatanim: { label: "1 · Pagtatanim", soft: "#E5EEF9", strong: "#1E6FC0", text: "#173F73" },
  paglago: { label: "2 · Paglago", soft: "#E8F3E4", strong: "#237A41", text: "#1B5E33" },
  pagbubunga: { label: "3 · Pagbubunga", soft: "#F2C12E", strong: "#F2C12E", text: "#102117" },
  "pag-ani": { label: "4 · Pag-ani", soft: "#FCE6D3", strong: "#E8731A", text: "#7A3A04" },
};

const STAGE_NAME: Record<StageData["key"], string> = {
  pagtatanim: "pagtatanim",
  paglago: "paglago",
  pagbubunga: "pagbubunga",
  "pag-ani": "pag-ani",
};

function waitTone(waitedMs: number) {
  const days = waitedMs / 86_400_000;
  if (days >= 3) return "bg-pula-soft text-pula-dark";
  if (days >= 1) return "bg-mais-soft text-mais-dark";
  return "bg-palay-soft text-palay-dark";
}

const STATUS_TONE: Record<string, string> = {
  SUBMITTED: "bg-mais-soft text-mais-dark",
  UNDER_REVIEW: "bg-langit-soft text-langit-dark",
  INSPECTED: "bg-langit-soft text-langit-dark",
  ACTION: "bg-palay-soft text-palay-dark",
};

const KpiCard: React.FC<{
  label: string;
  value: React.ReactNode;
  note: string;
  icon: React.ElementType;
  tone: string;
  onClick?: () => void;
  href?: string;
}> = ({ label, value, note, icon: Icon, tone, onClick, href }) => {
  const body = (
    <>
      <Icon aria-hidden="true" className="pointer-events-none absolute -bottom-3.5 -right-3.5 h-[84px] w-[84px] opacity-[0.14] sm:h-[104px] sm:w-[104px]" strokeWidth={2} />
      <span className="flex items-center gap-2 sm:gap-2.5">
        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 sm:flex">
          <Icon aria-hidden="true" className="h-[22px] w-[22px]" />
        </span>
        <strong className="font-display text-[15px] font-black leading-tight sm:text-[17px]">{label}</strong>
      </span>
      <span className="font-display text-[34px] font-black leading-none tabular-nums sm:text-[46px]">{value}</span>
      <span className="relative font-body text-sm leading-snug sm:text-[15px]">{note}</span>
    </>
  );
  const cls = `relative flex min-h-36 flex-col items-start gap-2 overflow-hidden rounded-[22px] p-3.5 text-left no-underline transition hover:brightness-[1.04] sm:min-h-40 sm:gap-2.5 sm:p-[18px] ${tone}`;
  return href ? (
    <a href={href} className={cls}>
      {body}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
};

export const BuodView: React.FC<BuodViewProps> = ({
  activeHectares,
  farmCount,
  queue,
  seasonDamageReports,
  openConsultations,
  stages,
  topIssues,
  mapSection,
  isLoading = false,
  onOpenCase,
  onGoTo,
}) => {
  const [filter, setFilter] = useState<"ALL" | QueueType>("ALL");
  const [showAll, setShowAll] = useState(false);

  const waiting = useMemo(() => queue.filter((q) => q.status === "SUBMITTED"), [queue]);
  const oldestWaiting = waiting[0];
  const filtered = useMemo(
    () => (filter === "ALL" ? queue : queue.filter((q) => q.type === filter)),
    [queue, filter],
  );
  const visible = showAll ? filtered : filtered.slice(0, 6);
  const totalStageHa = stages.reduce((s, x) => s + x.ha, 0);
  const topStage = [...stages].sort((a, b) => b.ha - a.ha)[0];
  const issues = topIssues.slice(0, 5);
  const maxIssue = Math.max(1, ...issues.map((i) => i.count));

  const maisyMessage = oldestWaiting ? (
    <p className="m-0">
      <strong>{waiting.length} bagong ulat</strong>{" "}
      ang naghihintay ng sagot. Ang pinakamatagal ay{" "}
      {(() => {
        const w = waitingBadge(oldestWaiting.waitedMs);
        return `${w.value} ${w.unit} na`;
      })()}
      , mula sa {oldestWaiting.barangay}.
    </p>
  ) : queue.length > 0 ? (
    <p className="m-0">
      Walang bagong ulat na naghihintay. May <strong>{queue.length} bukas na kaso</strong> pa na
      sinusundan.
    </p>
  ) : (
    <p className="m-0">Walang kasong naghihintay ngayon. Magandang trabaho!</p>
  );

  return (
    <div className="flex flex-col gap-5">
      <MaisyBanner
        id="maisy-buod"
        eyebrow="Paalala ni Maisy"
        mood={oldestWaiting ? "default" : "happy"}
        action={
          (oldestWaiting ?? queue[0]) && (
            <button
              type="button"
              onClick={() => onOpenCase(oldestWaiting ?? queue[0])}
              className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-xl bg-palay px-4 font-display text-[15px] font-black text-white hover:bg-palay-dark"
            >
              Simulan sa pinakamatagal
              <ChevronRight aria-hidden="true" className="h-[18px] w-[18px]" />
            </button>
          )
        }
      >
        {isLoading ? <p className="m-0 text-gabi">Kinukuha ang mga kaso…</p> : maisyMessage}
      </MaisyBanner>

      <section aria-label="Pangunahing bilang" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KpiCard
          label="Aktibong Taniman"
          value={
            <>
              {ha(activeHectares)}
              <span className="ml-2 text-xl font-extrabold">ektarya</span>
            </>
          }
          note={`${farmCount} rehistradong sakahan`}
          icon={Sprout}
          tone="bg-palay text-white shadow-[0_8px_18px_rgba(35,122,65,0.24)]"
          href="#mapa-titulo"
        />
        <KpiCard
          label="Naghihintay ng Sagot"
          value={isLoading ? "…" : waiting.length}
          note="bagong ulat na hindi pa nabubuksan"
          icon={Clock}
          tone="bg-kahel text-uling shadow-[0_8px_18px_rgba(232,115,26,0.24)]"
          href="#pila"
        />
        <KpiCard
          label="Ulat ng Pinsala"
          value={isLoading ? "…" : seasonDamageReports}
          note="ngayong taniman"
          icon={AlertTriangle}
          tone="bg-pula text-white shadow-[0_8px_18px_rgba(194,58,58,0.24)]"
          onClick={() => onGoTo("PINSALA")}
        />
        <KpiCard
          label="Konsultasyon"
          value={isLoading ? "…" : openConsultations}
          note="tanong ng magsasaka na hindi pa tapos"
          icon={MessageSquare}
          tone="bg-langit text-white shadow-[0_8px_18px_rgba(30,111,192,0.24)]"
          onClick={() => onGoTo("KONSULTASYON")}
        />
      </section>

      <div className="flex flex-wrap items-start gap-5">
        <section
          id="pila"
          aria-labelledby="pila-titulo"
          className="flex min-w-0 flex-[7_1_520px] flex-col gap-3.5 rounded-3xl border border-guhit bg-white p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="pila-titulo" className="m-0 font-display text-[22px] font-black leading-tight text-uling">
              Kailangan ng Aksyon Ngayon
            </h2>
            <span className="font-body text-[15px] text-gabi">
              {filtered.length} {filtered.length === 1 ? "bukas na kaso" : "na bukas na kaso"}
            </span>
          </div>
          <div role="group" aria-label="Salain ang mga kaso" className="flex flex-wrap gap-2">
            {(
              [
                ["ALL", "Lahat"],
                ["PINSALA", "Ulat ng Pinsala"],
                ["KONSULTASYON", "Konsultasyon"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => {
                  setFilter(key);
                  setShowAll(false);
                }}
                className={`min-h-11 rounded-full px-4 font-display text-[15px] ${
                  filter === key
                    ? "bg-palay font-black text-white"
                    : "border border-guhit-strong bg-white font-extrabold text-uling"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="m-0 font-body text-[15px] text-gabi">Nakaayos mula sa pinakamatagal nang naghihintay.</p>

          {isLoading ? (
            <div className="flex flex-col gap-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[84px] animate-pulse rounded-[18px] bg-ulap" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <p className="m-0 rounded-[18px] bg-palay-soft px-4 py-5 font-body text-base text-palay-dark">
              Walang bukas na kaso rito. Magandang trabaho!
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {visible.map((item) => {
                const w = waitingBadge(item.waitedMs);
                return (
                  <li
                    key={`${item.type}-${item.id}`}
                    className="flex flex-wrap items-center gap-3 rounded-[18px] border border-[#E8EDE4] py-2.5 pl-2.5 pr-3 sm:flex-nowrap sm:gap-3.5"
                  >
                    <span
                      className={`flex h-[62px] w-[62px] shrink-0 flex-col items-center justify-center rounded-2xl ${waitTone(item.waitedMs)}`}
                      aria-label={`Naghihintay nang ${w.value} ${w.unit}`}
                    >
                      <strong className="font-display text-2xl font-black leading-none">{w.value}</strong>
                      <span className="font-body text-[13px] font-bold">{w.unit}</span>
                    </span>
                    <span className="flex min-w-0 flex-1 basis-[180px] flex-col gap-0.5">
                      <span className="flex flex-wrap gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-body text-sm font-bold ${
                            item.type === "PINSALA"
                              ? "bg-pula-soft text-pula-dark"
                              : "bg-langit-soft text-langit-dark"
                          }`}
                        >
                          {item.type === "PINSALA" ? "Ulat ng Pinsala" : "Konsultasyon"}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 font-body text-sm font-bold ${STATUS_TONE[item.status] ?? "bg-ulap text-uling"}`}>
                          {STATUS_BADGE[item.status]}
                        </span>
                      </span>
                      <strong className="truncate font-body text-[17px] leading-snug text-uling">{item.title}</strong>
                      <span className="truncate font-body text-[15px] leading-snug text-gabi">
                        {[item.barangay, item.farmer, item.detail].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenCase(item)}
                      aria-label={`Buksan: ${item.title}`}
                      className="min-h-11 w-full shrink-0 rounded-xl bg-palay px-[18px] font-display text-[15px] font-black text-white hover:bg-palay-dark sm:w-auto"
                    >
                      Buksan
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!isLoading && filtered.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1 self-start px-1 font-display text-base font-black text-palay"
            >
              {showAll ? "Ipakita ang mas kaunti" : `Tingnan lahat ng ${filtered.length} kaso`}
              <ChevronRight aria-hidden="true" className={`h-[18px] w-[18px] transition ${showAll ? "-rotate-90" : ""}`} />
            </button>
          )}
        </section>

        <div className="flex min-w-0 flex-[5_1_380px] flex-col">{mapSection}</div>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section
          aria-labelledby="yugto-titulo"
          className="flex min-w-0 flex-[6_1_460px] flex-col gap-3.5 rounded-3xl border border-guhit bg-white p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="yugto-titulo" className="m-0 font-display text-[22px] font-black leading-tight text-uling">
              Panahon ng Mais
            </h2>
            <span className="font-body text-[15px] text-gabi">
              <strong className="text-uling">{ha(totalStageHa)} ektarya</strong> ang kabuuan
            </span>
          </div>
          <ol className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2.5 p-0">
            {stages.map((s) => {
              const look = STAGES[s.key];
              const empty = s.ha <= 0;
              return (
                <li
                  key={s.key}
                  className={`flex min-h-32 flex-col gap-1.5 rounded-[18px] p-3.5 ${
                    empty ? "border-2 border-dashed border-guhit-strong bg-[#FBFCFA] text-gabi" : ""
                  }`}
                  style={empty ? undefined : { background: look.soft, color: look.text }}
                >
                  <span className="font-display text-[15px] font-black leading-tight">{look.label}</span>
                  <span className={`mt-auto font-display text-[32px] font-black leading-none ${empty ? "text-uling" : ""}`}>
                    {isLoading ? "…" : ha(s.ha)}
                  </span>
                  <span className="font-body text-[15px]">ektarya</span>
                </li>
              );
            })}
          </ol>
          {totalStageHa > 0 && (
            <>
              <div
                role="img"
                aria-label={stages
                  .filter((s) => s.ha > 0)
                  .map((s) => `${Math.round((s.ha / totalStageHa) * 100)} porsiyento ay nasa ${STAGE_NAME[s.key]}`)
                  .join(", ")}
                className="flex h-3.5 overflow-hidden rounded-[7px] bg-[#EEF2EC]"
              >
                {stages
                  .filter((s) => s.ha > 0)
                  .map((s) => (
                    <span key={s.key} style={{ width: `${(s.ha / totalStageHa) * 100}%`, background: STAGES[s.key].strong }} />
                  ))}
              </div>
              {topStage && topStage.ha > 0 && (
                <p className="m-0 font-body text-[15px] text-gabi">
                  Karamihan ng aktibong taniman ay nasa {STAGE_NAME[topStage.key]}.
                </p>
              )}
            </>
          )}
        </section>

        <section
          aria-labelledby="isyu-titulo"
          className="flex min-w-0 flex-[5_1_380px] flex-col gap-3.5 rounded-3xl border border-guhit bg-white p-5"
        >
          <div>
            <h2 id="isyu-titulo" className="m-0 font-display text-[22px] font-black leading-tight text-uling">
              Mga Pinsala o Sakit sa Pananim
            </h2>
            <p className="mt-0.5 font-body text-[15px] text-gabi">Ang limang pinakamadalas ngayong taniman</p>
          </div>
          {issues.length === 0 ? (
            <p className="m-0 font-body text-base text-gabi">Wala pang naitalang sakit o peste ngayong taniman.</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {issues.map((issue, i) => (
                <li key={issue.diagnosis} className="flex flex-col gap-1">
                  <span className="flex justify-between gap-2.5 font-body text-base text-uling">
                    <strong>{issue.diagnosis === "Unknown" ? "Hindi matukoy" : issue.diagnosis}</strong>
                    <span className="tabular-nums">
                      {issue.count} {issue.count === 1 ? "kaso" : "na kaso"}
                    </span>
                  </span>
                  <span aria-hidden="true" className="block h-3 overflow-hidden rounded-md bg-[#EEF2EC]">
                    <span
                      className="block h-full"
                      style={{ width: `${(issue.count / maxIssue) * 100}%`, background: i === 0 ? "#C23A3A" : "#E8731A" }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
