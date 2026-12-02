/**
 * FarmerActivitiesHistoryPage — Activities history per farm/crop cycle
 * Features: Date filter, CSV export, detail view with cost breakdown
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { toast } from "sonner";
import {
  Calendar,
  Download,
  Loader2,
  Send,
  AlertTriangle,
  FileText,
} from "lucide-react";
import { BottomNav } from "../../components/BottomNav";
import {
  listActivities,
  type CropActivity,
} from "../../services/activity.service";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { HistoryCard } from "../../components/HistoryCard";
import { HistoryDetailModal } from "../../components/HistoryDetailModal";
import {
  DateRangeFilter,
  filterByDateRange,
  type DateRangePreset,
} from "../../components/DateRangeFilter";
import {
  exportActivitiesToCSV,
  type ActivityForExport,
} from "../../utils/csvExport";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";

export const FarmerActivitiesHistoryPage: React.FC = () => {
  const { selectedFarm, selectedCycle } = useFarmSelection();
  const cropCycleId = selectedCycle?.id;

  const [activities, setActivities] = useState<CropActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [datePreset, setDatePreset] = useState<DateRangePreset>("all");
  const [customRange, setCustomRange] = useState<{
    from: Date;
    to: Date;
  } | null>(null);
  const [selectedActivity, setSelectedActivity] = useState<CropActivity | null>(
    null,
  );
  const [modalOpen, setModalOpen] = useState(false);

  const loadActivities = useCallback(async () => {
    if (!cropCycleId) {
      setActivities([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await listActivities(cropCycleId);
      setActivities(data);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Hindi nakakuha ng mga gawain";
      setError(msg);
      toast.error("Error", { description: msg });
    } finally {
      setLoading(false);
    }
  }, [cropCycleId]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  // Memoized filtered activities
  const filteredActivities = useMemo(() => {
    return filterByDateRange(
      activities.map((a) => ({
        ...a,
        date: a.performedAt.split("T")[0],
        category: a.activityType as
          | "FERTILIZER"
          | "PEST_CONTROL"
          | "IRRIGATION"
          | "OTHER",
      })),
      datePreset,
      customRange,
      selectedCycle?.plantingDate,
    );
  }, [activities, datePreset, customRange, selectedCycle?.plantingDate]);

  // Memoized stats
  const stats = useMemo(() => {
    const total = filteredActivities.length;
    const totalCost = filteredActivities.reduce(
      (sum, a) => sum + Number(a.costAmount || 0),
      0,
    );
    const byType = filteredActivities.reduce(
      (acc, a) => {
        acc[a.activityType] = (acc[a.activityType] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );
    return { total, totalCost, byType };
  }, [filteredActivities]);

  const handleExport = () => {
    if (filteredActivities.length === 0) {
      toast.info("Walang makokopya", {
        description: "Wala pang gawain sa listahang ito.",
      });
      return;
    }
    const exportData: ActivityForExport[] = filteredActivities.map((a) => ({
      id: a.id,
      activityType: a.activityType,
      description: a.description,
      costAmount: a.costAmount ?? null,
      performedAt: a.performedAt,
      createdAt: a.createdAt,
      cropCycleId: a.cropCycleId,
      farmName: selectedFarm?.name,
      variety: selectedCycle?.variety,
    }));
    exportActivitiesToCSV(exportData);
    toast.success("Nakopya na!", {
      description: `${filteredActivities.length} gawain ang nasa file na mabubuksan sa Excel`,
    });
  };

  const openDetail = (activity: CropActivity) => {
    setSelectedActivity(activity);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setSelectedActivity(null);
  };

  const formatCurrency = (amount: string | number | null | undefined) => {
    if (!amount) return "₱0";
    return `₱${Number(amount).toLocaleString("en-PH")}`;
  };

  const getTypeConfig = (type: string) => {
    switch (type) {
      case "FERTILIZER":
        return {
          label: "Pataba",
          icon: <Send className="w-4 h-4" />,
          color: "text-langit",
          bg: "bg-langit-soft",
        };
      case "PEST_CONTROL":
        return {
          label: "Pagkontrol ng peste",
          icon: <AlertTriangle className="w-4 h-4" />,
          color: "text-pula",
          bg: "bg-pula-soft",
        };
      case "IRRIGATION":
        return {
          label: "Patubig",
          icon: <Loader2 className="w-4 h-4" />,
          color: "text-langit",
          bg: "bg-langit-soft",
        };
      default:
        return {
          label: type,
          icon: <Loader2 className="w-4 h-4" />,
          color: "text-gabi",
          bg: "bg-ulap",
        };
    }
  };

  const locationLabel = selectedFarm
    ? `${selectedFarm.name} • ${selectedFarm.barangay}, ${selectedFarm.municipality}`
    : "Pumili ng sakahan";

  return (
    <div className="min-h-screen w-full bg-ulap font-body text-uling">
      <div className="relative mx-auto flex h-dvh w-full max-w-2xl flex-col overflow-hidden">
        {/* Header */}
        <FarmerPageHeader
          eyebrow="Talaan"
          title="Mga gawain sa sakahan"
          subtitle={locationLabel}
          backTo="/farmer/history"
          backLabel="Bumalik sa Talaan"
          maisy="happy"
          actions={
            <>
            <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={filteredActivities.length === 0 || loading}
              className="inline-flex min-h-[52px] min-w-[52px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-guhit-strong bg-white px-3.5 font-display text-sm font-black text-uling shadow-sm transition disabled:cursor-not-allowed disabled:text-gabi"
              aria-label="Kumuha ng kopya na mabubuksan sa Excel"
            >
              <Download className="h-5 w-5" aria-hidden="true" />
              <span className="hidden sm:inline">Kumuha ng kopya</span>
            </button>
          </div>
            </>
          }
        />

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-5 pb-32 sm:pb-32 space-y-4 overflow-y-auto">
          {/* Farm/Cycle Context */}
          <div className="rounded-2xl border border-guhit-strong/80 bg-palay-soft/50 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-palay flex items-center justify-center text-white shrink-0">
              <Send className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-sm text-palay-dark leading-tight">
                Mga Gawain para sa{" "}
                <strong>
                  {selectedCycle?.variety || selectedCycle?.cropType || "Mais"}
                </strong>
              </p>
              <p className="text-sm text-palay/90 mt-0.5 leading-snug">
                {selectedCycle
                  ? `Itinanim: ${new Date(selectedCycle.plantingDate).toLocaleDateString("fil-PH", { month: "long", day: "numeric", year: "numeric" })} • ${Math.floor((Date.now() - new Date(selectedCycle.plantingDate).getTime()) / (1000 * 60 * 60 * 24))} araw mula pagtatanim`
                  : "Walang napiling pananim"}
              </p>
            </div>
          </div>

          {/* Stats Summary */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-palay">
                {stats.total}
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Kabuuan ng Gawain
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-langit-dark">
                {formatCurrency(stats.totalCost)}
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Kabuuang gastos
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-mais-dark">
                {Object.keys(stats.byType).length}
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Uri ng Gawain
              </p>
            </div>
          </div>

          {/* Date Filter */}
          <div className="flex items-center justify-between gap-2">
            <DateRangeFilter
              value={datePreset}
              onChange={setDatePreset}
              customRange={customRange}
              onCustomChange={setCustomRange}
            />
            {customRange && (
              <span className="text-[13px] text-gabi px-2 py-1 bg-ulap rounded-full">
                {customRange.from.toLocaleDateString("fil-PH", {
                  month: "short",
                  day: "numeric",
                })}{" "}
                –{" "}
                {customRange.to.toLocaleDateString("fil-PH", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            )}
          </div>

          {/* Activity Type Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {["FERTILIZER", "PEST_CONTROL", "IRRIGATION"].map((type) => {
              const count = stats.byType[type] || 0;
              const config = getTypeConfig(type);
              return (
                <span
                  key={type}
                  className={`px-2.5 py-1 rounded-full text-[13px] font-bold whitespace-nowrap flex items-center gap-1 ${config.bg} ${config.color}`}
                >
                  {config.icon} {config.label} ({count})
                </span>
              );
            })}
          </div>

          {/* List */}
          <div className="pt-2">
            <h3 className="font-display text-sm font-black text-gabi uppercase tracking-wider">
              Listahan ng gawain ({filteredActivities.length})
            </h3>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-gabi flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-palay" />
              <span>Kinukuha ang mga gawain...</span>
            </div>
          ) : error ? (
            <div className="bg-white rounded-2xl p-6 text-center border border-guhit/80 space-y-2">
              <AlertTriangle className="w-10 h-10 text-pula mx-auto" />
              <p className="text-sm font-bold text-gabi">
                Hindi nakakuha ng datos
              </p>
              <p className="text-[13px] text-gabi/70">{error}</p>
              <button
                onClick={loadActivities}
                className="mt-2 px-4 py-2 bg-palay text-white text-sm font-bold rounded-xl hover:bg-palay"
              >
                Subukan Muli
              </button>
            </div>
          ) : filteredActivities.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center border border-guhit/80 space-y-1">
              <Loader2 className="w-12 h-12 text-gabi/70 mx-auto" />
              <p className="text-sm font-bold text-gabi">
                Wala pang naitalang gawain
              </p>
              <p className="text-[13px] text-gabi/70">
                Itala ang abono, patubig o pagkontrol ng peste
              </p>
            </div>
          ) : (
            <div className="space-y-3 pb-6">
              {filteredActivities.map((activity) => {
                const typeConfig = getTypeConfig(activity.activityType);
                return (
                  <HistoryCard
                    key={activity.id}
                    id={`act-${activity.id}`}
                    title={`${typeConfig.label} — ${activity.description.slice(0, 40)}${activity.description.length > 40 ? "..." : ""}`}
                    category={
                      activity.activityType as
                        | "FERTILIZER"
                        | "PEST_CONTROL"
                        | "IRRIGATION"
                        | "OTHER"
                    }
                    date={activity.performedAt.split("T")[0]}
                    description={activity.description}
                    detailHighlight={formatCurrency(activity.costAmount)}
                    status="Synced"
                    onClick={() => openDetail(activity)}
                    expanded={selectedActivity?.id === activity.id}
                    onExpand={() => openDetail(activity)}
                  >
                    <div className="space-y-3 pt-2 border-t border-guhit">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-ulap rounded-xl p-3">
                          <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                            Uri ng Gawain
                          </p>
                          <p className="text-sm font-bold text-uling flex items-center gap-1">
                            {typeConfig.icon} {typeConfig.label}
                          </p>
                        </div>
                        <div className="bg-ulap rounded-xl p-3">
                          <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                            Gastos
                          </p>
                          <p className="text-sm font-bold text-palay">
                            {formatCurrency(activity.costAmount)}
                          </p>
                        </div>
                      </div>
                      <div className="bg-ulap rounded-xl p-3">
                        <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                          Buong Paglalarawan
                        </p>
                        <p className="text-sm text-gabi leading-relaxed whitespace-pre-line">
                          {activity.description}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-[13px] text-gabi">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Naitala:{" "}
                          {new Date(activity.createdAt).toLocaleDateString(
                            "fil-PH",
                            { month: "long", day: "numeric", year: "numeric" },
                          )}
                        </span>
                      </div>
                    </div>
                  </HistoryCard>
                );
              })}
            </div>
          )}
        </main>

        {/* Bottom Nav */}
        <BottomNav active="history" />
      </div>

      {/* Detail Modal */}
      <HistoryDetailModal
        isOpen={modalOpen}
        onClose={closeModal}
        title={
          selectedActivity
            ? `${getTypeConfig(selectedActivity.activityType).label} — Gawain`
            : ""
        }
        subtitle={
          selectedActivity
            ? `${Math.floor((Date.now() - new Date(selectedCycle?.plantingDate || "").getTime()) / (1000 * 60 * 60 * 24))} araw mula pagtatanim • ${new Date(selectedActivity.performedAt).toLocaleDateString("fil-PH", { month: "long", day: "numeric", year: "numeric" })}`
            : ""
        }
        category="activity"
        status="Synced"
        tabs={[
          {
            id: "details",
            label: "Detalye",
            icon: <FileText className="w-3.5 h-3.5" />,
            content: selectedActivity ? (
              <div className="space-y-3">
                <div className="bg-ulap rounded-xl p-3">
                  <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                    Buong Paglalarawan
                  </p>
                  <p className="text-sm text-gabi leading-relaxed whitespace-pre-line">
                    {selectedActivity.description}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-palay-soft rounded-xl p-3 border border-guhit-strong/50">
                    <p className="text-[13px] font-bold text-palay uppercase tracking-wide">
                      Gastos
                    </p>
                    <p className="text-xl font-black text-palay-dark">
                      {formatCurrency(selectedActivity.costAmount)}
                    </p>
                  </div>
                  <div className="bg-langit-soft rounded-xl p-3 border border-langit/40">
                    <p className="text-[13px] font-bold text-langit-dark uppercase tracking-wide">
                      Uri
                    </p>
                    <p className="text-sm font-bold text-langit-dark flex items-center gap-1">
                      {(() => {
                        const tc = getTypeConfig(
                          selectedActivity!.activityType,
                        );
                        return (
                          <>
                            {tc.icon} {tc.label}
                          </>
                        );
                      })()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[13px] text-gabi">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Petsa ng Gawain:{" "}
                    {new Date(selectedActivity.performedAt).toLocaleDateString(
                      "fil-PH",
                      { month: "long", day: "numeric", year: "numeric" },
                    )}
                  </span>
                </div>
              </div>
            ) : null,
          },
        ]}
      />
    </div>
  );
};

export default FarmerActivitiesHistoryPage;
