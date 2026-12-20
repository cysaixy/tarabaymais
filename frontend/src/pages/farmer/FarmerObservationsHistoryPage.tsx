/**
 * FarmerObservationsHistoryPage — Observations history per farm/crop cycle
 * Features: Date filter, photo gallery with full-screen viewer, AI diagnosis display
 */

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { toast } from "sonner";
import {
  Calendar,
  Download,
  Loader2,
  AlertTriangle,
  Image as ImageIcon,
  Search,
  Clock,
  FileText,
  Sparkles,
} from "lucide-react";
import { BottomNav } from "../../components/BottomNav";
import {
  listObservations,
  type ObservationRecord,
} from "../../services/observation.service";
import { useFarmSelection } from "../../context/farmSelectionContext";
import { HistoryCard } from "../../components/HistoryCard";
import {
  HistoryDetailModal,
  ImageViewer,
} from "../../components/HistoryDetailModal";
import {
  DateRangeFilter,
  filterByDateRange,
  type DateRangePreset,
} from "../../components/DateRangeFilter";
import { exportObservationsToCSV } from "../../utils/csvExport";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";
import { aiResultLabel } from "../../lib/aiResult";

export const FarmerObservationsHistoryPage: React.FC = () => {
  const { selectedFarm, selectedCycle } = useFarmSelection();
  const cropCycleId = selectedCycle?.id;

  const [observations, setObservations] = useState<ObservationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [datePreset, setDatePreset] = useState<DateRangePreset>("all");
  const [customRange, setCustomRange] = useState<{
    from: Date;
    to: Date;
  } | null>(null);
  const [selectedObservation, setSelectedObservation] =
    useState<ObservationRecord | null>(null);
  const selectedAiLabel = aiResultLabel(selectedObservation?.aiDiagnosis);
  const [modalOpen, setModalOpen] = useState(false);
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  const [imageViewerIndex, setImageViewerIndex] = useState(0);

  const loadObservations = useCallback(async () => {
    if (!cropCycleId) {
      setObservations([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await listObservations(cropCycleId);
      setObservations(data);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Hindi nakakuha ng mga obserbasyon";
      setError(msg);
      toast.error("Error", { description: msg });
    } finally {
      setLoading(false);
    }
  }, [cropCycleId]);

  useEffect(() => {
    loadObservations();
  }, [loadObservations]);

  // Memoized filtered observations
  const filteredObservations = useMemo(() => {
    return filterByDateRange(
      observations.map((o) => ({
        ...o,
        date: o.createdAt.split("T")[0],
        category: "OBSERVATION" as const,
      })),
      datePreset,
      customRange,
      selectedCycle?.plantingDate,
    );
  }, [observations, datePreset, customRange, selectedCycle?.plantingDate]);

  // Memoized stats
  const stats = useMemo(() => {
    const total = filteredObservations.length;
    const bySeverity = filteredObservations.reduce(
      (acc, o) => {
        acc[o.severity] = (acc[o.severity] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );
    const withPhotos = filteredObservations.filter((o) => o.imageUrl).length;
    const withAI = filteredObservations.filter(
      (o) => aiResultLabel(o.aiDiagnosis),
    ).length;
    return { total, bySeverity, withPhotos, withAI };
  }, [filteredObservations]);

  const handleExport = () => {
    if (filteredObservations.length === 0) {
      toast.info("Walang makokopya", {
        description: "Wala pang napansin sa listahang ito.",
      });
      return;
    }
    exportObservationsToCSV(
      filteredObservations.map((o) => ({
        id: o.id,
        title: o.title,
        description: o.description,
        severity: o.severity,
        createdAt: o.createdAt,
        imageUrl: o.imageUrl,
        aiDiagnosis: o.aiDiagnosis,
        farmName: selectedFarm?.name,
        variety: selectedCycle?.variety,
      })),
    );
    toast.success("Nakopya na!", {
      description: `${filteredObservations.length} tala ang nasa file na mabubuksan sa Excel`,
    });
  };

  const openDetail = (observation: ObservationRecord) => {
    setSelectedObservation(observation);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setImageViewerOpen(false);
    setSelectedObservation(null);
  };

  const openImageViewer = (observation: ObservationRecord, index = 0) => {
    if (observation.imageUrl) {
      setImageViewerIndex(index);
      setImageViewerOpen(true);
    }
  };

  const closeImageViewer = () => {
    setImageViewerOpen(false);
  };

  const getSeverityConfig = (
    severity: string,
  ): {
    label: string;
    color: string;
    bg: string;
    icon: React.ReactNode;
  } => {
    switch (severity) {
      case "LOW":
        return {
          label: "Mababa",
          color: "text-palay",
          bg: "bg-palay-soft",
          icon: <AlertTriangle className="w-3.5 h-3.5" />,
        };
      case "MEDIUM":
        return {
          label: "Katamtaman",
          color: "text-mais-dark",
          bg: "bg-mais-soft",
          icon: <AlertTriangle className="w-3.5 h-3.5" />,
        };
      case "HIGH":
        return {
          label: "Mataas",
          color: "text-kahel",
          bg: "bg-mais-soft",
          icon: <AlertTriangle className="w-3.5 h-3.5" />,
        };
      case "CRITICAL":
        return {
          label: "Kritikal",
          color: "text-pula-dark",
          bg: "bg-pula-soft",
          icon: <AlertTriangle className="w-3.5 h-3.5" />,
        };
      default:
        return {
          label: severity,
          color: "text-gabi",
          bg: "bg-ulap",
          icon: <AlertTriangle className="w-3.5 h-3.5" />,
        };
    }
  };

  const locationLabel = selectedFarm
    ? `${selectedFarm.name} • ${selectedFarm.barangay}, ${selectedFarm.municipality}`
    : "Pumili ng sakahan";

  // Pre-compute severity config for modal to avoid TypeScript issues with inline calls
  const severityConfig = selectedObservation
    ? getSeverityConfig(selectedObservation.severity)
    : null;

  return (
    <div className="min-h-screen w-full bg-ulap font-body text-uling">
      <div className="relative mx-auto flex h-dvh w-full max-w-2xl flex-col overflow-hidden">
        {/* Header */}
        <FarmerPageHeader
          eyebrow="Talaan"
          title="Mga napansin sa pananim"
          subtitle={locationLabel}
          backTo="/farmer/history"
          backLabel="Bumalik sa Talaan"
          maisy="scan"
          actions={
            <>
            <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={filteredObservations.length === 0 || loading}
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
          <div className="rounded-2xl border border-mais/80 bg-mais-soft/50 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-kahel flex items-center justify-center text-white shrink-0">
              <AlertTriangle className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-sm text-mais-dark leading-tight">
                Mga napansin sa{" "}
                <strong>
                  {selectedCycle?.variety || selectedCycle?.cropType || "Mais"}
                </strong>
              </p>
              <p className="text-sm text-mais-dark/90 mt-0.5 leading-snug">
                {selectedCycle
                  ? `Itinanim: ${new Date(selectedCycle.plantingDate).toLocaleDateString("fil-PH", { month: "long", day: "numeric", year: "numeric" })}`
                  : "Walang napiling pananim"}
              </p>
            </div>
          </div>

          {/* Stats Summary */}
          <div className="grid grid-cols-4 gap-2">
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-mais-dark">
                {stats.total}
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Kabuuan
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-langit-dark">
                {stats.withPhotos}
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                May Litrato
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-palay">
                {stats.withAI}
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Nasuri
              </p>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-guhit/80 text-center">
              <p className="text-2xl font-black text-pula-dark">
                {stats.bySeverity.CRITICAL || 0}
              </p>
              <p className="text-[13px] text-gabi font-medium mt-0.5">
                Kritikal
              </p>
            </div>
          </div>

          {/* Severity Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((severity) => {
              const count = stats.bySeverity[severity] || 0;
              const config = getSeverityConfig(severity);
              return (
                <span
                  key={severity}
                  className={`px-2.5 py-1 rounded-full text-[13px] font-bold whitespace-nowrap flex items-center gap-1 ${config.bg} ${config.color}`}
                >
                  {config.icon} {config.label} ({count})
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
              Listahan ng napansin ({filteredObservations.length})
            </h3>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-gabi flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-mais-dark" />
              <span>Kinukuha ang mga tala…</span>
            </div>
          ) : error ? (
            <div className="bg-white rounded-2xl p-6 text-center border border-guhit/80 space-y-2">
              <AlertTriangle className="w-10 h-10 text-pula mx-auto" />
              <p className="text-sm font-bold text-gabi">
                Hindi nakakuha ng datos
              </p>
              <p className="text-[13px] text-gabi/70">{error}</p>
              <button
                onClick={loadObservations}
                className="mt-2 px-4 py-2 bg-kahel text-white text-sm font-bold rounded-xl hover:bg-kahel"
              >
                Subukan Muli
              </button>
            </div>
          ) : filteredObservations.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center border border-guhit/80 space-y-1">
              <ImageIcon className="w-12 h-12 text-gabi/70 mx-auto" />
              <p className="text-sm font-bold text-gabi">
                Wala pang naitalang napansin
              </p>
              <p className="text-[13px] text-gabi/70">
                Kunan ng litrato ang dahon o pindutin ang <strong>Itala ang napansin</strong> sa Tahanan
              </p>
            </div>
          ) : (
            <div className="space-y-3 pb-6">
              {filteredObservations.map((observation) => {
                const severityConfig = getSeverityConfig(observation.severity);
                const hasPhoto = !!observation.imageUrl;
                const aiLabel = aiResultLabel(observation.aiDiagnosis);
                const hasAI = !!aiLabel;

                return (
                  <HistoryCard
                    key={observation.id}
                    id={`obs-${observation.id}`}
                    title={observation.title}
                    category="OBSERVATION"
                    date={observation.createdAt.split("T")[0]}
                    description={observation.description}
                    detailHighlight={`Pinsala: ${severityConfig.label}${hasPhoto ? " • May litrato" : ""}${hasAI ? " • Nasuri" : ""}`}
                    status="Synced"
                    onClick={() => openDetail(observation)}
                    expanded={selectedObservation?.id === observation.id}
                    onExpand={() => openDetail(observation)}
                  >
                    <div className="space-y-3 pt-2 border-t border-guhit">
                      {/* Photo Preview */}
                      {hasPhoto ? (
                        <div className="relative aspect-video rounded-xl overflow-hidden bg-ulap">
                          <img
                            src={observation.imageUrl!}
                            alt={observation.title}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openImageViewer(observation);
                            }}
                            className="absolute bottom-2 right-2 bg-white/90 backdrop-blur-sm rounded-full p-2 shadow-lg hover:bg-white transition"
                            aria-label="Palakihin ang litrato"
                          >
                            <Search className="w-4 h-4 text-gabi" />
                          </button>
                          <div className="absolute top-2 left-2 flex gap-1">
                            <span className="bg-palay text-white text-[13px] font-bold px-1.5 py-0.5 rounded">
 Nasuri
 </span>
                          </div>
                        </div>
                      ) : (
                        <div className="relative aspect-video rounded-xl overflow-hidden bg-ulap flex flex-col items-center justify-center text-gabi/70">
                          <ImageIcon className="w-10 h-10 mb-2 opacity-50" />
                          <p className="text-[13px] font-medium text-gabi px-3">
                            Walang litrato
                          </p>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3">
                        <div
                          className={`bg-ulap rounded-xl p-3 border ${severityConfig.bg}/50`}
                        >
                          <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
 Antas ng pinsala
 </p>
                          <p className="text-sm font-bold flex items-center gap-1">
                            {severityConfig.icon}{" "}
                            <span className={severityConfig.color}>
                              {severityConfig.label}
                            </span>
                          </p>
                        </div>
                        <div
                          className={`bg-ulap rounded-xl p-3 border ${hasAI ? "bg-palay-soft border-guhit-strong/50" : "bg-ulap border-guhit/50"}`}
                        >
                          <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                            Resulta ng pagsusuri
                          </p>
                          <p className="text-sm font-bold flex items-center gap-1">
                            {hasAI ? (
                              <>
                                <Sparkles className="w-3.5 h-3.5 text-palay" />
                                <span className="text-palay-dark">
                                  {aiLabel}
                                </span>
                              </>
                            ) : (
                              <span className="text-gabi">
                                Hindi nasuri
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="bg-ulap rounded-xl p-3">
                        <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                          Buong Paglalarawan
                        </p>
                        <p className="text-sm text-gabi leading-relaxed whitespace-pre-line">
                          {observation.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-[13px] text-gabi">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Naitala:{" "}
                          {new Date(observation.createdAt).toLocaleDateString(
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
        title={selectedObservation?.title || ""}
        subtitle={
          selectedObservation && severityConfig
            ? `Pinsala: ${severityConfig.label} • ${new Date(selectedObservation.createdAt).toLocaleDateString("fil-PH", { month: "long", day: "numeric", year: "numeric" })}`
            : ""
        }
        category="observation"
        status="Synced"
        tabs={[
          {
            id: "details",
            label: "Detalye",
            icon: <FileText className="w-3.5 h-3.5" />,
            content:
              selectedObservation && severityConfig ? (
                <div className="space-y-3">
                  <div className="bg-ulap rounded-xl p-3">
                    <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                      Buong Paglalarawan
                    </p>
                    <p className="text-sm text-gabi leading-relaxed whitespace-pre-line">
                      {selectedObservation.description}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div
                      className={`bg-ulap rounded-xl p-3 border ${severityConfig.bg}/50`}
                    >
                      <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
 Antas ng pinsala
 </p>
                      <p className="text-sm font-bold flex items-center gap-1">
                        {severityConfig.icon}
                        <span className={severityConfig.color}>
                          {severityConfig.label}
                        </span>
                      </p>
                    </div>
                    <div
                      className={`bg-ulap rounded-xl p-3 border ${selectedAiLabel ? "bg-palay-soft border-guhit-strong/50" : "bg-ulap border-guhit/50"}`}
                    >
                      <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
                        Resulta ng pagsusuri
                      </p>
                      <p className="text-sm font-bold flex items-center gap-1">
                        {selectedAiLabel ? (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-palay" />
                            <span className="text-palay-dark">
                              {selectedAiLabel}
                            </span>
                          </>
                        ) : (
                          <span className="text-gabi">Hindi nasuri</span>
                        )}
                      </p>
                    </div>
                  </div>
                  {selectedObservation.imageUrl && (
                    <div className="relative aspect-video rounded-xl overflow-hidden bg-ulap">
                      <img
                        src={selectedObservation.imageUrl}
                        alt={selectedObservation.title}
                        className="w-full h-full object-cover"
                      />
                      <button
                        onClick={() => {
                          closeModal();
                          setTimeout(
                            () => openImageViewer(selectedObservation!),
                            100,
                          );
                        }}
                        className="absolute bottom-2 right-2 bg-white/90 backdrop-blur-sm rounded-full p-2 shadow-lg hover:bg-white transition"
                        aria-label="Palakihin ang litrato"
                      >
                        <Search className="w-4 h-4 text-gabi" />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-[13px] text-gabi">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Naitala:{" "}
                      {new Date(
                        selectedObservation.createdAt,
                      ).toLocaleDateString("fil-PH", {
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </div>
              ) : null,
          },
          {
            id: "photos",
            label: "Mga Litrato",
            icon: <ImageIcon className="w-3.5 h-3.5" />,
            disabled: !selectedObservation?.imageUrl,
            content: selectedObservation?.imageUrl ? (
              <div className="space-y-3">
                <div className="relative aspect-video rounded-xl overflow-hidden bg-ulap">
                  <img
                    src={selectedObservation.imageUrl}
                    alt={selectedObservation.title}
                    className="w-full h-full object-cover"
                  />
                  <button
                    onClick={() => {
                      closeModal();
                      setTimeout(
                        () => openImageViewer(selectedObservation!),
                        100,
                      );
                    }}
                    className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/40 transition"
                    aria-label="Palakihin ang litrato"
                  >
                    <Search className="w-8 h-8 text-white" />
                  </button>
                </div>
                <p className="text-sm text-gabi text-center">
                  Pindutin ang litrato para palakihin
                </p>
              </div>
            ) : (
              <div className="text-center py-8 text-gabi">
                <ImageIcon className="w-12 h-12 mx-auto mb-2" />
                <p>Walang litrato ang talang ito</p>
              </div>
            ),
          },
          {
            id: "timeline",
            label: "Mga petsa",
            icon: <Clock className="w-3.5 h-3.5" />,
            content: selectedObservation ? (
              <div className="space-y-3 border-l-2 border-guhit pl-4">
                <div className="relative">
                  <div className="absolute -left-1.5 top-0 w-2 h-2 rounded-full bg-kahel border-2 border-white" />
                  <p className="text-[13px] font-bold text-gabi uppercase tracking-wide">
 Naitala
 </p>
                  <p className="text-sm text-gabi">
                    {new Date(selectedObservation.createdAt).toLocaleString(
                      "fil-PH",
                      {
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                        hour12: true,
                      },
                    )}
                  </p>
                </div>
                {selectedAiLabel && selectedObservation.aiDiagnosis && (
                  <div className="relative">
                    <div className="absolute -left-1.5 top-0 w-2 h-2 rounded-full bg-palay border-2 border-white" />
                    <p className="text-[13px] font-bold text-palay uppercase tracking-wide">
                      Resulta ng pagsusuri
                    </p>
                    <p className="text-sm text-palay-dark">
                      {selectedAiLabel}
                    </p>
                    <p className="text-[13px] text-palay/80">
                      Gaano katiyak:{" "}
                      {selectedObservation.aiDiagnosis.confidence
                        ? Math.round(
                            (selectedObservation.aiDiagnosis
                              .confidence as number) * 100,
                          ) + "%"
                        : "hindi alam"}
                    </p>
                  </div>
                )}
                {selectedObservation.imageUrl && (
                  <div className="relative">
                    <div className="absolute -left-1.5 top-0 w-2 h-2 rounded-full bg-langit border-2 border-white" />
                    <p className="text-[13px] font-bold text-langit uppercase tracking-wide">
                      May kasamang litrato
                    </p>
                  </div>
                )}
              </div>
            ) : null,
          },
        ]}
      />

      {/* Full-Screen Image Viewer */}
      {imageViewerOpen && selectedObservation?.imageUrl && (
        <ImageViewer
          images={[selectedObservation.imageUrl]}
          initialIndex={imageViewerIndex}
          onClose={closeImageViewer}
          alt={selectedObservation.title}
        />
      )}
    </div>
  );
};

export default FarmerObservationsHistoryPage;
