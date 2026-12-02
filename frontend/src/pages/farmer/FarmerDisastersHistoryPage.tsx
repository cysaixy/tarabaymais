/**
 * FarmerDisastersHistoryPage — Disaster reports history per farm
 * Features: Date filter, CSV export, damage %, status timeline, notes
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { toast } from "sonner";
import {
  Calendar,
  Download,
  Loader2,
  AlertTriangle,
  Clock,
  FileText,
  MapPin,
  TrendingDown,
} from "lucide-react";
import { BottomNav } from "../../components/BottomNav";
import {
  getCasePipeline,
  type DisasterReport,
  type CaseStatus,
} from "../../services/case.service";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { HistoryCard } from "../../components/HistoryCard";
import { HistoryDetailModal } from "../../components/HistoryDetailModal";
import {
  DateRangeFilter,
  filterByDateRange,
  type DateRangePreset,
} from "../../components/DateRangeFilter";
import { exportDisastersToCSV } from "../../utils/csvExport";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";

export const FarmerDisastersHistoryPage: React.FC = () => {
  const { selectedFarm } = useFarmSelection();

  const [disasters, setDisasters] = useState<DisasterReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [datePreset, setDatePreset] = useState<DateRangePreset>("all");
  const [customRange, setCustomRange] = useState<{
    from: Date;
    to: Date;
  } | null>(null);
  const [selectedDisaster, setSelectedDisaster] =
    useState<DisasterReport | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const loadDisasters = useCallback(async () => {
    if (!selectedFarm?.id) {
      setDisasters([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const pipeline = await getCasePipeline();
      // Filter by farmId
      const farmDisasters = (pipeline.disasterCases || []).filter(
        (d) => d.farmId === selectedFarm.id,
      );
      setDisasters(farmDisasters);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Hindi nakakuha ng mga ulat kalamidad";
      setError(msg);
      toast.error("Error", { description: msg });
    } finally {
      setLoading(false);
    }
  }, [selectedFarm?.id]);

  useEffect(() => {
    loadDisasters();
  }, [loadDisasters]);

  // Memoized filtered disasters
  const filteredDisasters = useMemo(() => {
    return filterByDateRange(
      disasters.map((d) => ({
        ...d,
        date: d.createdAt.split("T")[0],
        category: "DISASTER" as const,
      })),
      datePreset,
      customRange,
    );
  }, [disasters, datePreset, customRange]);

  // Memoized stats
  const stats = useMemo(() => {
    const total = filteredDisasters.length;
    const totalDamage = filteredDisasters.reduce(
      (sum, d) => sum + Number(d.damagePercentage || 0),
      0,
    );
    const totalLoss = filteredDisasters.reduce(
      (sum, d) => sum + Number(d.estimatedLoss || 0),
      0,
    );
    const byStatus = filteredDisasters.reduce(
      (acc, d) => {
        acc[d.status] = (acc[d.status] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );
    return { total, totalDamage, totalLoss, byStatus };
  }, [filteredDisasters]);

  const handleExport = () => {
    if (filteredDisasters.length === 0) {
      toast.info("Walang makokopya", {
        description: "Wala pang ulat sa listahang ito.",
      });
      return;
    }
    exportDisastersToCSV(
      filteredDisasters.map((d) => ({
        id: d.id,
        disasterType: d.disasterType,
        damagePercentage: d.damagePercentage,
        estimatedLoss: d.estimatedLoss,
        status: d.status,
        notes: d.notes,
        createdAt: d.createdAt,
        farmName: d.farm?.name,
        barangay: d.farm?.barangay,
        municipality: d.farm?.municipality,
      })),
    );
    toast.success("Nakopya na!", {
      description: `${filteredDisasters.length} ulat ang nasa file na mabubuksan sa Excel`,
    });
  };

  const openDetail = (disaster: DisasterReport) => {
    setSelectedDisaster(disaster);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setSelectedDisaster(null);
  };

  const getStatusConfig = (status: CaseStatus) => {
    switch (status) {
      case "SUBMITTED":
        return {
          label: "Naipadala",
          color: "text-langit-dark",
          bg: "bg-langit-soft",
          step: 0,
        };
      case "UNDER_REVIEW":
        return {
          label: "Sinusuri",
          color: "text-mais-dark",
          bg: "bg-mais-soft",
          step: 1,
        };
      case "INSPECTED":
        return {
          label: "Na-inspect",
          color: "text-langit-dark",
          bg: "bg-langit-soft",
          step: 2,
        };
      case "ACTION":
        return {
          label: "Aksyon",
          color: "text-mais-dark",
          bg: "bg-mais-soft",
          step: 3,
        };
      case "RESOLVED":
        return {
          label: "Naresolba",
          color: "text-palay",
          bg: "bg-palay-soft",
          step: 3,
        };
      case "REJECTED":
        return {
          label: "Tinanggihan",
          color: "text-pula-dark",
          bg: "bg-pula-soft",
          step: 4,
        };
      default:
        return {
          label: status,
          color: "text-gabi",
          bg: "bg-ulap",
          step: 0,
        };
    }
  };

  const mapToHistoryStatus = (
    status: CaseStatus,
  ): "Synced" | "Pending" | "Under Review" | "Resolved" | "Rejected" => {
    switch (status) {
      case "SUBMITTED":
        return "Pending";
      case "UNDER_REVIEW":
        return "Under Review";
      case "INSPECTED":
        return "Under Review";
      case "ACTION":
        return "Under Review";
      case "RESOLVED":
        return "Resolved";
      case "REJECTED":
        return "Rejected";
      default:
        return "Pending";
    }
  };

  const STATUS_TIMELINE = [
    { key: "submitted", label: "Naipadala", step: 0 },
    { key: "review", label: "Sinusuri", step: 1 },
    { key: "inspected", label: "Na-inspect", step: 2 },
    { key: "action", label: "Aksyon", step: 3 },
    { key: "resolved", label: "Naresolba", step: 4 },
  ] as const;

  const formatCurrency = (amount: string | number | null | undefined) => {
    if (!amount) return "₱0";
    return `₱${Number(amount).toLocaleString("en-PH")}`;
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
          title="Mga ulat ng pinsala"
          subtitle={locationLabel}
          backTo="/farmer/history"
          backLabel="Bumalik sa Talaan"
          maisy="storm"
          actions={
            <>
            <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={filteredDisasters.length === 0 || loading}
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
          {/* Farm Context */}
          <div className="rounded-2xl border border-pula/40 bg-pula-soft/50 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-pula flex items-center justify-center text-white shrink-0">
              <AlertTriangle className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-sm text-pula-dark leading-tight">
                Mga ulat ng pinsala sa{" "}
                <strong>{selectedFarm?.name || "Sakahan"}</strong>
              </p>
              <p className="text-sm text-pula-dark/90 mt-0.5 leading-snug">
                {selectedFarm
                  ? `${selectedFarm.barangay}, ${selectedFarm.municipality}, Cagayan`
                  : "Walang napiling sakahan"}
              </p>
            </div>
          </div>

          {/* Stats Summary */}
          <div className="grid grid-cols-4 gap-2">
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-pula-dark">{stats.total}</p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Kabuuan ng Ulat
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-mais-dark">
                {stats.totalDamage.toFixed(1)}%
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Average Pinsala
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-pula-dark">
                {formatCurrency(stats.totalLoss)}
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Kabuuan Loss
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-palay">
                {stats.byStatus.RESOLVED || 0}
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Naresolba
              </p>
            </div>
          </div>

          {/* Status Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                "RESOLVED",
                "ACTION",
                "INSPECTED",
                "UNDER_REVIEW",
                "SUBMITTED",
                "REJECTED",
              ] as const
            ).map((status) => {
              const count = stats.byStatus[status] || 0;
              const config = getStatusConfig(status);
              return (
                <span
                  key={status}
                  className={`px-2.5 py-1 rounded-full text-[13px] font-bold whitespace-nowrap flex items-center gap-1 ${config.bg} ${config.color}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />{" "}
                  {config.label} ({count})
                </span>
              );
            })}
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

          {/* List */}
          <div className="pt-2">
            <h3 className="font-display text-sm font-black text-gabi uppercase tracking-wider">
              Listahan ng ulat ({filteredDisasters.length})
            </h3>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-gabi flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-pula" />
              <span>Kinukuha ang mga ulat kalamidad...</span>
            </div>
          ) : error ? (
            <div className="bg-white rounded-2xl p-6 text-center border border-guhit/80 space-y-2">
              <AlertTriangle className="w-10 h-10 text-pula mx-auto" />
              <p className="text-sm font-bold text-gabi">
                Hindi nakakuha ng datos
              </p>
              <p className="text-[13px] text-gabi/70">{error}</p>
              <button
                onClick={loadDisasters}
                className="mt-2 px-4 py-2 bg-pula text-white text-sm font-bold rounded-xl hover:bg-pula-dark"
              >
                Subukan Muli
              </button>
            </div>
          ) : filteredDisasters.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center border border-guhit/80 space-y-1">
              <TrendingDown className="w-12 h-12 text-gabi/70 mx-auto" />
              <p className="text-sm font-bold text-gabi">
                Wala pang naitalang ulat ng pinsala
              </p>
              <p className="text-[13px] text-gabi/70">
                Pindutin ang <strong>Iulat ang pinsala</strong> sa Tahanan
              </p>
            </div>
          ) : (
            <div className="space-y-3 pb-6">
              {filteredDisasters.map((disaster) => {
                const statusConfig = getStatusConfig(disaster.status);
                const historyStatus = mapToHistoryStatus(disaster.status);
                return (
                  <HistoryCard
                    key={disaster.id}
                    id={`dis-${disaster.id}`}
                    title={`${disaster.disasterType} — ${disaster.damagePercentage}% Pinsala`}
                    category="DISASTER"
                    date={disaster.createdAt.split("T")[0]}
                    description={disaster.notes || "Walang dagdag na tala"}
                    detailHighlight={`${disaster.damagePercentage}% Pinsala • ${formatCurrency(disaster.estimatedLoss)} Loss`}
                    status={historyStatus}
                    onClick={() => openDetail(disaster)}
                    expanded={selectedDisaster?.id === disaster.id}
                    onExpand={() => openDetail(disaster)}
                  >
                    <div className="space-y-3 pt-2 border-t border-guhit">
                      <div className="grid grid-cols-2 gap-3">
                        <div
                          className={`bg-ulap rounded-xl p-3 border ${statusConfig.bg}/50`}
                        >
                          <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                            Status
                          </p>
                          <p className="text-sm font-bold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />{" "}
                            <span className={statusConfig.color}>
                              {statusConfig.label}
                            </span>
                          </p>
                        </div>
                        <div className="bg-pula-soft rounded-xl p-3 border border-pula/40">
                          <p className="text-[13px] font-bold text-pula-dark uppercase tracking-wide">
                            Pinsala
                          </p>
                          <p className="text-sm font-bold text-pula-dark">
                            {disaster.damagePercentage}%
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-ulap rounded-xl p-3 border border-guhit/50">
                          <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                            Tinatayang Loss
                          </p>
                          <p className="text-sm font-bold text-pula-dark">
                            {formatCurrency(disaster.estimatedLoss)}
                          </p>
                        </div>
                        <div className="bg-ulap rounded-xl p-3 border border-guhit/50">
                          <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                            Sanhi ng pinsala
                          </p>
                          <p className="text-sm font-bold text-uling">
                            {disaster.disasterType}
                          </p>
                        </div>
                      </div>
                      {disaster.notes && (
                        <div className="bg-ulap rounded-xl p-3">
                          <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                            Mga Tala
                          </p>
                          <p className="text-sm text-gabi leading-relaxed whitespace-pre-line">
                            {disaster.notes}
                          </p>
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-[13px] text-gabi">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />{" "}
                          {disaster.farm?.barangay},{" "}
                          {disaster.farm?.municipality}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />{" "}
                          {new Date(disaster.createdAt).toLocaleDateString(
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
          selectedDisaster
            ? `${selectedDisaster.disasterType} — Ulat Kalamidad`
            : ""
        }
        subtitle={
          selectedDisaster
            ? `${selectedDisaster.damagePercentage}% Pinsala • ${formatCurrency(selectedDisaster.estimatedLoss)} Loss`
            : ""
        }
        category="disaster"
        status={
          selectedDisaster
            ? mapToHistoryStatus(selectedDisaster.status)
            : "Pending"
        }
        tabs={[
          {
            id: "details",
            label: "Detalye",
            icon: <FileText className="w-3.5 h-3.5" />,
            content: selectedDisaster ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div
                    className={`bg-ulap rounded-xl p-3 border ${getStatusConfig(selectedDisaster.status).bg}/50`}
                  >
                    <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                      Status
                    </p>
                    <p className="text-sm font-bold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />{" "}
                      <span
                        className={
                          getStatusConfig(selectedDisaster.status).color
                        }
                      >
                        {getStatusConfig(selectedDisaster.status).label}
                      </span>
                    </p>
                  </div>
                  <div className="bg-pula-soft rounded-xl p-3 border border-pula/40">
                    <p className="text-[13px] font-bold text-pula-dark uppercase tracking-wide">
                      Pinsala
                    </p>
                    <p className="text-sm font-bold text-pula-dark">
                      {selectedDisaster.damagePercentage}%
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-ulap rounded-xl p-3 border border-guhit/50">
                    <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                      Tinatayang Loss
                    </p>
                    <p className="text-sm font-bold text-pula-dark">
                      {formatCurrency(selectedDisaster.estimatedLoss)}
                    </p>
                  </div>
                  <div className="bg-ulap rounded-xl p-3 border border-guhit/50">
                    <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                      Sanhi ng pinsala
                    </p>
                    <p className="text-sm font-bold text-uling">
                      {selectedDisaster.disasterType}
                    </p>
                  </div>
                </div>
                {selectedDisaster.notes && (
                  <div className="bg-ulap rounded-xl p-3">
                    <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                      Mga Tala
                    </p>
                    <p className="text-sm text-gabi leading-relaxed whitespace-pre-line">
                      {selectedDisaster.notes}
                    </p>
                  </div>
                )}
                <div className="flex items-center gap-2 text-[13px] text-gabi">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3 h-3" />{" "}
                    {selectedDisaster.farm?.barangay},{" "}
                    {selectedDisaster.farm?.municipality}
                  </span>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />{" "}
                    {new Date(selectedDisaster.createdAt).toLocaleDateString(
                      "fil-PH",
                      { month: "long", day: "numeric", year: "numeric" },
                    )}
                  </span>
                </div>
              </div>
            ) : null,
          },
          {
            id: "timeline",
            label: "Timeline",
            icon: <Clock className="w-3.5 h-3.5" />,
            content: selectedDisaster ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  {STATUS_TIMELINE.map((step, idx) => {
                    const reached =
                      getStatusConfig(selectedDisaster.status).step >= idx;
                    return (
                      <React.Fragment key={step.key}>
                        <div className="flex flex-col items-center gap-1 flex-1">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-black ${reached ? "bg-palay text-white" : "bg-guhit text-gabi/70"}`}
                          >
                            {idx + 1}
                          </div>
                          <span
                            className={`text-[13px] font-bold text-center ${reached ? "text-palay" : "text-gabi/70"}`}
                          >
                            {step.label}
                          </span>
                        </div>
                        {idx < STATUS_TIMELINE.length - 1 && (
                          <div
                            className={`h-0.5 flex-1 -mt-4 ${getStatusConfig(selectedDisaster.status).step > idx ? "bg-palay" : "bg-guhit"}`}
                          />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
                <div className="pt-3 border-t border-guhit">
                  <p className="text-sm font-bold text-gabi uppercase tracking-wide mb-2">
                    Current Status:{" "}
                    <span
                      className={getStatusConfig(selectedDisaster.status).color}
                    >
                      {getStatusConfig(selectedDisaster.status).label}
                    </span>
                  </p>
                  {selectedDisaster.verifiedBy && (
                    <p className="text-sm text-gabi">
                      Sinuri ni: {selectedDisaster.verifiedBy.firstName}{" "}
                      {selectedDisaster.verifiedBy.lastName}
                    </p>
                  )}
                </div>
              </div>
            ) : null,
          },
        ]}
      />
    </div>
  );
};

export default FarmerDisastersHistoryPage;
