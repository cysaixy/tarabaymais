import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import type { DisasterReport } from "../../services/case.service";
import { registeredLocationKey } from "../../data/cagayanBarangays";
import { matchesSearch } from "../../lib/search";
import { SearchInput } from "../SearchInput";
import { buttonPlain, inputClass } from "../kaalaman/styles";
import type { CaseItem, CaseStatusTL, FilterChipKey } from "./types";
import {
  extractEventDate,
  extractFarmerName,
  extractFarmNote,
  extractHectares,
  formatDamageType,
  mapCaseStatus,
} from "./formatters";
import {
  groupByBarangay,
  HEAVY_DAMAGE_PERCENT,
  LONG_WAIT_DAYS,
  matchesFilter,
  SORT_LABEL,
  sortCases,
  totalHectares,
  type CaseSort,
} from "./caseList";
import { StatusChips } from "./StatusChips";
import { SelectedCaseCard, type ChangeStatus } from "./SelectedCaseCard";
import { CaseRows } from "./CaseRow";
import { AffectedAreaPanel } from "./AffectedAreaPanel";
import { PinsalaViewSkeleton } from "./PinsalaSkeletons";

export interface PinsalaViewProps {
  disasterReports: DisasterReport[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onChangeStatus: ChangeStatus;
  isBusy?: boolean;
  /** Key from registeredLocationKey; empty shows every place. */
  selectedLocationKey?: string;
  /** Case to open first, e.g. the one clicked in Buod. */
  initialCaseId?: string | null;
}

const STATUSES: CaseStatusTL[] = [
  "Bago",
  "Sinusuri",
  "Nainspeksyon na",
  "May aksyon na",
  "Naayos na",
  "Hindi tinanggap",
];

const toNumber = (v: string | number | null | undefined): number | null =>
  v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v);

const toCaseItem = (r: DisasterReport, caseNo: number): CaseItem => {
  const farmer = r.farm?.farmer;
  return {
    id: r.id,
    caseNo,
    farmerName: extractFarmerName(
      r.farm?.name,
      r.notes,
      farmer ? `${farmer.firstName || ""} ${farmer.lastName || ""}` : null,
    ),
    farmName: r.farm?.name ?? "",
    phone: farmer?.phone ?? "",
    barangay: r.farm?.barangay || "Hindi alam ang barangay",
    municipality: r.farm?.municipality ?? "",
    damageType: formatDamageType(r.disasterType),
    hectares: extractHectares(r.notes, r.damagePercentage, r.farm?.areaHectares),
    damagePercentage: toNumber(r.damagePercentage),
    estimatedLoss: toNumber(r.estimatedLoss),
    status: mapCaseStatus(r.status),
    rawStatus: r.status,
    farmNote: extractFarmNote(r.notes),
    photoUrls: r.photoUrls ?? [],
    rejectionReason: r.rejectionReason ?? null,
    verifiedBy: r.verifiedBy ? `${r.verifiedBy.firstName} ${r.verifiedBy.lastName}`.trim() : null,
    eventDate: extractEventDate(r.notes),
    createdAt: r.createdAt,
  };
};

/**
 * Damage reports as a to-do list. Wide screens show the list beside the open
 * case; smaller ones show one at a time.
 */
export const PinsalaView: React.FC<PinsalaViewProps> = ({
  disasterReports,
  isLoading = false,
  error = null,
  onRetry,
  onChangeStatus,
  isBusy = false,
  selectedLocationKey = "",
  initialCaseId = null,
}) => {
  const [filter, setFilter] = useState<FilterChipKey>("Kailangan ng aksyon");
  const [cause, setCause] = useState("");
  const [sort, setSort] = useState<CaseSort>("urgent");
  const [grouped, setGrouped] = useState(false);
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  // null: nothing picked. Small screens then show the list; wide ones the first case.
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(initialCaseId);

  // Number every case by age first, then filter, so numbers never change.
  const cases = useMemo(() => {
    const numbers = new Map(
      [...disasterReports]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((r, i) => [r.id, i + 1]),
    );
    return disasterReports
      .filter(
        (r) =>
          !selectedLocationKey ||
          registeredLocationKey(r.farm?.municipality ?? "", r.farm?.barangay ?? "") === selectedLocationKey,
      )
      .map((r) => toCaseItem(r, numbers.get(r.id)!));
  }, [disasterReports, selectedLocationKey]);

  const causes = useMemo(() => [...new Set(cases.map((c) => c.damageType))].sort(), [cases]);

  // Search and cause first; the status chips then count what is left.
  const searched = useMemo(() => {
    const query = searchQuery.trim();
    const number = query.replace(/^#/, "");
    return cases.filter(
      (c) =>
        (!cause || c.damageType === cause) &&
        (!query ||
          String(c.caseNo) === number ||
          matchesSearch(
            query,
            [c.farmerName, c.farmName, c.barangay, c.municipality, c.damageType, c.farmNote, c.status],
            [c.phone],
          )),
    );
  }, [cases, cause, searchQuery]);

  const counts = useMemo(() => {
    const keys: FilterChipKey[] = ["Kailangan ng aksyon", "Lahat", ...STATUSES];
    return Object.fromEntries(
      keys.map((key) => [key, searched.filter((c) => matchesFilter(c, key)).length]),
    ) as Record<FilterChipKey, number>;
  }, [searched]);

  const shown = useMemo(
    () =>
      sortCases(
        searched.filter((c) => matchesFilter(c, filter)),
        sort,
      ),
    [searched, filter, sort],
  );
  const groups = useMemo(() => (grouped ? groupByBarangay(shown) : []), [grouped, shown]);

  // The open case stays open even when its new status takes it out of the list,
  // so the next click never lands on a different farmer's case.
  const selected = cases.find((c) => c.id === selectedCaseId) ?? shown[0] ?? null;
  const isCaseOpen = cases.some((c) => c.id === selectedCaseId);
  const inListOrder = grouped ? groups.flatMap((g) => g.cases) : shown;
  const next =
    inListOrder[inListOrder.findIndex((c) => c.id === selected?.id) + 1] ?? null;

  const changeStatus: ChangeStatus = (caseId, status, reason) => {
    setSelectedCaseId(caseId);
    return onChangeStatus(caseId, status, reason);
  };

  // ── Scrolling ─────────────────────────────────────────────────────────────
  const rootRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  const scrollAfter = useRef<"detail" | "list" | null>(null);
  const scroller = () => rootRef.current?.closest("main") ?? document.documentElement;

  useLayoutEffect(() => {
    const target = scrollAfter.current;
    scrollAfter.current = null;
    if (target === "list") scroller().scrollTop = listScroll.current;
    if (target === "detail") detailRef.current?.scrollIntoView?.({ block: "start" });
  }, [selectedCaseId]);

  const openCase = (id: string) => {
    if (!isCaseOpen) listScroll.current = scroller().scrollTop;
    // Skip the jump when the top of the details is already in view beside the list.
    const box = detailRef.current?.getBoundingClientRect();
    const inView = !!box && box.height > 0 && box.top >= scroller().getBoundingClientRect().top && box.top < window.innerHeight / 2;
    scrollAfter.current = inView ? null : "detail";
    setSelectedCaseId(id);
  };

  const backToList = () => {
    scrollAfter.current = "list";
    setSelectedCaseId(null);
  };

  /** A different list starts at its own first case. */
  const changeList = (change: () => void) => {
    change();
    setSelectedCaseId(null);
  };

  const showEverything = () =>
    changeList(() => {
      setFilter("Lahat");
      setCause("");
    });

  const toggleGroup = (key: string) =>
    setOpenGroups((prev) => {
      const nextSet = new Set(prev);
      if (!nextSet.delete(key)) nextSet.add(key);
      return nextSet;
    });

  const query = searchQuery.trim();
  const listKey = `${filter}|${cause}|${sort}|${query}|${selectedLocationKey}`;
  const hiddenMatches = searched.length - shown.length;

  const emptyMessage = query ? (
    <>
      <span>
        Walang tugma sa “{query}”
        {hiddenMatches > 0 ? ` sa ${filter}, pero may ${hiddenMatches} sa ibang katayuan.` : "."}
      </span>
      {hiddenMatches > 0 || cause ? (
        <button type="button" onClick={showEverything} className={buttonPlain}>
          Hanapin sa lahat
        </button>
      ) : null}
      <button type="button" onClick={() => setSearchQuery("")} className={buttonPlain}>
        Burahin ang hinahanap
      </button>
    </>
  ) : cases.length === 0 ? (
    "Wala pang ulat ng pinsala."
  ) : (
    <>
      <span>
        {filter === "Kailangan ng aksyon" && !cause
          ? "Walang kasong kailangan ng aksyon ngayon."
          : "Walang kaso sa napili mo."}
      </span>
      <button type="button" onClick={showEverything} className={buttonPlain}>
        Ipakita lahat
      </button>
    </>
  );

  return (
    <div
      ref={rootRef}
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-5 font-body text-uling sm:px-7"
    >
      <header className={`flex-col gap-3 ${isCaseOpen ? "hidden xl:flex" : "flex"}`}>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <h1 className="m-0 font-display text-[28px] font-black leading-tight sm:text-[32px]">Pinsala</h1>
            <p className="m-0 mt-0.5 text-base text-gabi">
              Nasa itaas ang dapat unahin: {HEAVY_DAMAGE_PERCENT}% pataas ang pinsala, o {LONG_WAIT_DAYS} araw nang
              naghihintay.
            </p>
          </div>
          <SearchInput
            value={searchQuery}
            onChange={(v) => changeList(() => setSearchQuery(v))}
            label="Maghanap ng kaso ng pinsala"
            placeholder="Pangalan, barangay, pinsala o numero ng kaso"
            resultLabel={`${searched.length} kasong tugma`}
            className="w-full md:max-w-xl xl:w-[440px] xl:shrink-0"
          />
        </div>
        <StatusChips selected={filter} onSelect={(key) => changeList(() => setFilter(key))} counts={counts} />
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-pula-soft px-4 py-3">
          <p className="m-0 text-base font-bold text-pula-dark">{error}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className={buttonPlain}>
              Subukan muli
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <PinsalaViewSkeleton />
      ) : error && cases.length === 0 ? null : (
        <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)] xl:items-start">
          <section
            aria-label="Listahan ng mga kaso"
            className={`min-w-0 flex-col gap-3 xl:sticky xl:top-4 xl:flex xl:max-h-[calc(100vh-9rem)] ${
              isCaseOpen ? "hidden" : "flex"
            }`}
          >
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Sanhi ng pinsala"
                value={cause}
                onChange={(e) => changeList(() => setCause(e.target.value))}
                className={`${inputClass} flex-1 basis-36 cursor-pointer`}
              >
                <option value="">Lahat ng sanhi</option>
                {causes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                aria-label="Ayos ng listahan"
                value={sort}
                onChange={(e) => changeList(() => setSort(e.target.value as CaseSort))}
                className={`${inputClass} flex-1 basis-36 cursor-pointer`}
              >
                {(Object.keys(SORT_LABEL) as CaseSort[]).map((key) => (
                  <option key={key} value={key}>
                    {SORT_LABEL[key]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 text-[15px] text-gabi">
                <strong className="text-uling">{shown.length} kaso</strong> · {totalHectares(shown)} ektarya
              </p>
              <button
                type="button"
                aria-pressed={grouped}
                onClick={() => setGrouped((v) => !v)}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 font-display text-[15px] ${
                  grouped
                    ? "border-palay bg-palay font-black text-white"
                    : "border-guhit-strong bg-white font-extrabold text-uling hover:bg-palay-soft"
                }`}
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                Kada barangay
              </button>
            </div>

            <div className="min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:pr-1">
              {shown.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-3xl border border-guhit bg-white p-6 text-center text-base text-gabi">
                  {emptyMessage}
                </div>
              ) : grouped ? (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {groups.map((g) => {
                    const isGroupOpen = openGroups.has(g.key);
                    return (
                      <li key={g.key}>
                        <button
                          type="button"
                          aria-expanded={isGroupOpen}
                          onClick={() => toggleGroup(g.key)}
                          className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-guhit-strong bg-white px-4 py-2.5 text-left hover:bg-ulap"
                        >
                          <span className="min-w-0">
                            <strong className="block break-words font-display text-base font-black leading-snug">
                              {g.label}
                            </strong>
                            <span className="text-sm text-gabi">
                              {g.cases.length} kaso · {totalHectares(g.cases)} ektarya
                            </span>
                          </span>
                          <ChevronDown
                            aria-hidden="true"
                            className={`h-5 w-5 shrink-0 text-gabi transition ${isGroupOpen ? "rotate-180" : ""}`}
                          />
                        </button>
                        {isGroupOpen && (
                          <div className="pb-2 pl-3 pt-2">
                            <CaseRows
                              key={listKey}
                              cases={g.cases}
                              selectedId={selected?.id ?? null}
                              onSelect={openCase}
                            />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <CaseRows key={listKey} cases={shown} selectedId={selected?.id ?? null} onSelect={openCase} />
              )}
            </div>
          </section>

          <div
            ref={detailRef}
            className={`min-w-0 scroll-mt-4 flex-col gap-3 xl:flex ${isCaseOpen ? "flex" : "hidden"}`}
          >
            {selected && (
              <>
                <div className="flex items-center justify-between gap-2 xl:justify-end">
                  <button type="button" onClick={backToList} className={`${buttonPlain} xl:hidden`}>
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    Listahan
                  </button>
                  {next && (
                    <button type="button" onClick={() => openCase(next.id)} className={buttonPlain}>
                      Susunod na kaso
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {/* Touching the card pins it, so a newly arrived report cannot
                    replace it while someone is working on it. */}
                <div
                  onPointerDownCapture={() => setSelectedCaseId(selected.id)}
                  onFocusCapture={() => setSelectedCaseId(selected.id)}
                >
                  {/* The key clears picked photos and reasons when the case or its status changes. */}
                  <SelectedCaseCard
                    key={`${selected.id}-${selected.rawStatus}`}
                    selectedCase={selected}
                    onChangeStatus={changeStatus}
                    isBusy={isBusy}
                  />
                </div>
              </>
            )}
            {shown.length > 0 && (
              <div className="hidden xl:block">
                <AffectedAreaPanel cases={shown} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
