import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  BookOpen,
  LogOut,
  X,
  Loader2,
  FileSpreadsheet,
  BarChart3,
  Sprout,
  MessageSquare,
  FileDown,
  LayoutDashboard,
  MapPin,
  Users,
} from "lucide-react";
import { useAuth } from "../../context/authContext";
import {
  getCasePipeline,
  updateCaseStatus,
  resolveExpertCase,
  postCaseMessage,
  type DisasterReport,
  type ExpertCase,
  type CaseStatus,
} from "../../services/case.service";
import {
  getBarangayDistribution,
  downloadAnalyticsReport,
  type BarangayDistribution,
  type ExportType,
  type ExportFormat,
} from "../../services/analytics.service";
import {
  getCropStages,
  getFarmsGeo,
  getTopIssues,
  getScanTrends,
  type CropStage,
  type FarmGeoFeatureProperties,
  type TopIssue,
  type ScanTrendPoint,
} from "../../services/officerAnalytics.service";
import {
  TechnicianLeafletMap,
  type FarmMarkerData,
} from "../../components/dashboard/TechnicianLeafletMap";
import {
  cagayanBarangays,
  registeredLocationKey,
} from "../../data/cagayanBarangays";
import {
  AccountSheet,
  type AccountMenuItem,
} from "../../components/AccountSheet";
import { NotificationBell } from "../../components/NotificationBell";
import { clearReadNotifications } from "../../lib/notificationReadTracking";
import { BuodView } from "../../components/admin/BuodView";
import { FarmSearch } from "../../components/admin/FarmSearch";
import {
  actionQueue,
  inSeason,
  isOpen,
  SEASON_DAYS,
  type QueueItem,
} from "../../lib/adminMetrics";
import { AnalitikaView } from "../../components/analytics";
import { PinsalaView } from "../../components/pinsala";
import { KonsultasyonView } from "../../components/konsultasyon";
import { UlatView } from "../../components/ulat";
import { AccountsView } from "../../components/accounts";
import { KnowledgeView } from "../../components/kaalaman";
import {
  formatRangeLabel,
  rangeForPreset,
  validateRange,
  type ReportDateRange,
} from "../../lib/reportDateRange";

// ─── Tab Keys ─────────────────────────────────────────────────────────────────
export type TabKey =
  | "BUOD"
  | "ANALITIKA"
  | "PINSALA"
  | "KONSULTASYON"
  | "ULAT"
  | "ACCOUNTS"
  | "KAALAMAN";
type MapLayer = "TANIMAN" | "PINSALA" | "KONSULTASYON";

export const TechnicianDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { profile, user, logout } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // ── Tab state ─────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<TabKey>("BUOD");

  // ── Live Pipeline Data from Backend ───────────────────────────────────────
  const [disasterReports, setDisasterReports] = useState<DisasterReport[]>([]);
  const [expertCases, setExpertCases] = useState<ExpertCase[]>([]);
  const [pipelineLoading, setPipelineLoading] = useState(true);

  // ── Live Analytics & Crop Stages from Backend ─────────────────────────────
  /** Every registered farm in the staff member's area, with or without GPS. */
  const [totalFarms, setTotalFarms] = useState<number | null>(null);
  const [cropStagesData, setCropStagesData] = useState<
    Record<string, CropStage>
  >({});

  // ── Live Barangay Distribution from Backend ───────────────────────────────
  const [barangays, setBarangays] = useState<BarangayDistribution[]>([]);
  const [barangaysLoading, setBarangaysLoading] = useState(true);
  const [barangaysError, setBarangaysError] = useState<string | null>(null);

  // ── Chart data from Officer Analytics endpoints ───────────────────────────
  const [topIssues, setTopIssues] = useState<TopIssue[]>([]);
  const [scanTrends, setScanTrends] = useState<ScanTrendPoint[]>([]);

  // ── Export state ──────────────────────────────────────────────────────────
  const [exportType, setExportType] = useState<ExportType>("disaster-claims");
  // Ulat has its own date range, independent of the top-bar filter.
  const [reportRange, setReportRange] = useState<ReportDateRange>(() =>
    rangeForPreset("30d"),
  );
  const [exporting, setExporting] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // ── Map interactive state ─────────────────────────────────────────────────
  const [mapLayer, setMapLayer] = useState<MapLayer>("TANIMAN");
  const [farmMarkers, setFarmMarkers] = useState<FarmMarkerData[]>([]);
  const [focusTrigger] = useState(0);
  // A farm picked in the search box: the map flies to it and opens its card.
  const [farmFocus, setFarmFocus] = useState<{ id: string; trigger: number } | null>(null);

  // ── Damage (Pinsala) Tab State ────────────────────────────────────────────
  const [selectedDisaster, setSelectedDisaster] =
    useState<DisasterReport | null>(null);
  const [isAddDamageOpen, setIsAddDamageOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [newDamageForm, setNewDamageForm] = useState({
    farmerName: "",
    barangay: "Centro Norte (Pob.)",
    disasterType: "Bagyo (Typhoon)",
    hectares: "1.0",
    notes: "",
  });

  // ── Consultation Tab State ────────────────────────────────────────────────
  const [selectedCase, setSelectedCase] = useState<ExpertCase | null>(null);
  const [isAddConsultOpen, setIsAddConsultOpen] = useState(false);
  const [newConsultForm, setNewConsultForm] = useState({
    farmerName: "",
    barangay: "Centro Norte (Pob.)",
    topic: "",
    question: "",
  });

  // ── Header & Profile Drawer ───────────────────────────────────────────────
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const profileTriggerRef = useRef<HTMLButtonElement>(null);
  const activeTriggerRef = useRef<HTMLButtonElement | null>(null);

  const userId = profile?.id ?? user?.uid ?? "";

  // ── Fetch Pipeline Data (Live API) ────────────────────────────────────────
  const fetchPipeline = useCallback(
    async (silent = false) => {
      if (!silent) setPipelineLoading(true);
      try {
        const data = await getCasePipeline();
        const disasters = data.disasterCases ?? [];
        const experts = data.expertCases ?? [];
        setDisasterReports(disasters);
        setExpertCases(experts);
        if (disasters.length > 0 && !selectedDisaster)
          setSelectedDisaster(disasters[0]);
        if (experts.length > 0 && !selectedCase) setSelectedCase(experts[0]);
      } catch {
        // Non-fatal
      } finally {
        if (!silent) setPipelineLoading(false);
      }
    },
    [selectedDisaster, selectedCase],
  );

  // ── Fetch crop stages, farms, top issues and AI scan trend (Live API) ─────
  // Farms always cover the staff member's whole area (they feed the place
  // filter and the farm search); the other numbers follow the chosen barangay.
  const fetchAnalytics = useCallback(
    async (params: { from: string; to: string; barangay?: string }) => {
      const area = params.barangay ? { barangay: params.barangay } : {};
      const period = { ...area, from: params.from, to: params.to };
      try {
        const stagesRes = await getCropStages(area);
        if (stagesRes?.stages) setCropStagesData(stagesRes.stages);
      } catch {
        /* Non-fatal */
      }

      try {
        const geo = await getFarmsGeo({});
        if (geo?.features) {
          const markers: FarmMarkerData[] = [];
          let farmCount = 0;
          for (const feat of geo.features) {
            if (!("kind" in feat.properties)) {
              farmCount += 1;
              const p = feat.properties as FarmGeoFeatureProperties;
              let lat: number;
              let lng: number;
              if (feat.geometry) {
                lat = feat.geometry.coordinates[1];
                lng = feat.geometry.coordinates[0];
              } else {
                // Match the registered municipality and barangay to their reference point.
                const normalizeName = (s: string) =>
                  s
                    .toLowerCase()
                    .trim()
                    .replace(/\s*\(pob\.?\)\s*/gi, "")
                    .replace(/\s*\(poblacion\)\s*/gi, "")
                    .replace(/\s+/g, " ")
                    .trim();

                const muniLower = p.municipality?.toLowerCase().trim() ?? "";
                const bgyNorm = normalizeName(p.barangay);

                const bc = cagayanBarangays.find(
                  (b) =>
                    normalizeName(b.name) === bgyNorm &&
                    b.municipality.toLowerCase().trim() === muniLower,
                );

                // Do not invent a point elsewhere when this registered location
                // has no matching reference coordinate.
                if (!bc) continue;
                lat = bc.lat;
                lng = bc.lng;
              }
              markers.push({
                id: p.id,
                name: p.name,
                ownerName: p.ownerName ?? null,
                barangay: p.barangay,
                municipality: p.municipality,
                hectares: p.hectares,
                growthStage: p.growthStage,
                healthStatus: p.healthStatus,
                openCases: p.openCaseCount,
                noGps: p.noGps,
                latitude: lat,
                longitude: lng,
              });
            }
          }
          setFarmMarkers(markers);
          setTotalFarms(farmCount);
        }
      } catch {
        /* Non-fatal */
      }

      try {
        const issues = await getTopIssues(period);
        setTopIssues(issues);
      } catch {
        /* Non-fatal */
      }

      try {
        const trends = await getScanTrends(period);
        setScanTrends(trends);
      } catch {
        /* Non-fatal */
      }
    },
    [],
  );

  // ── Fetch Barangay Distribution (Live API) ────────────────────────────────
  const fetchBarangays = useCallback(async () => {
    setBarangaysLoading(true);
    setBarangaysError(null);
    try {
      const list = await getBarangayDistribution();
      setBarangays(list);
    } catch {
      setBarangaysError("Hindi makuha ang distribusyon ng sakahan.");
    } finally {
      setBarangaysLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPipeline();
    fetchBarangays();
  }, [fetchPipeline, fetchBarangays]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) fetchPipeline(true);
    }, 60_000);
    return () => clearInterval(interval);
  }, [fetchPipeline]);

  // ── Computed Counts ───────────────────────────────────────────────────────
  const pendingConsultations = useMemo(
    () =>
      expertCases.filter((c) =>
        ["SUBMITTED", "UNDER_REVIEW", "INSPECTED"].includes(c.status),
      ).length,
    [expertCases],
  );
  const pendingDisasters = useMemo(
    () =>
      disasterReports.filter((r) =>
        ["SUBMITTED", "UNDER_REVIEW"].includes(r.status),
      ).length,
    [disasterReports],
  );

  // ── Dynamic Crop Stages ───────────────────────────────────────────────────
  const cropStageList = useMemo(() => {
    const s1 =
      (cropStagesData["SEEDLING"]?.totalAreaHectares || 0) +
      (cropStagesData["PAGTATANIM"]?.totalAreaHectares || 0);
    const s2 =
      (cropStagesData["VEGETATIVE"]?.totalAreaHectares || 0) +
      (cropStagesData["PAGLAGO"]?.totalAreaHectares || 0);
    const s3 =
      (cropStagesData["TASSELING"]?.totalAreaHectares || 0) +
      (cropStagesData["SILKING"]?.totalAreaHectares || 0) +
      (cropStagesData["GRAIN_FILL"]?.totalAreaHectares || 0) +
      (cropStagesData["PAGBUBUNGA"]?.totalAreaHectares || 0);
    const s4 =
      (cropStagesData["HARVEST_READY"]?.totalAreaHectares || 0) +
      (cropStagesData["HARVEST"]?.totalAreaHectares || 0) +
      (cropStagesData["PAG_ANI"]?.totalAreaHectares || 0);

    return [
      { key: "pagtatanim" as const, ha: s1 },
      { key: "paglago" as const, ha: s2 },
      { key: "pagbubunga" as const, ha: s3 },
      { key: "pag-ani" as const, ha: s4 },
    ];
  }, [cropStagesData]);
  // ── Filtered Lists ────────────────────────────────────────────────────────

  // ── Actions ───────────────────────────────────────────────────────────────
  const handleUpdateStatus = async (
    caseId: string,
    newStatus: CaseStatus,
    reason?: string,
  ) => {
    setActionLoading(true);
    try {
      await updateCaseStatus(caseId, {
        caseType: "DISASTER_REPORT",
        status: newStatus,
        ...(reason ? { reason } : {}),
      });
      toast.success(
        newStatus === "INSPECTED"
          ? "Na-verify sa bukid ang pinsala ng sakahan."
          : newStatus === "ACTION"
            ? "Naka-aksyon na ang kaso. Ihanda ang tulong para sa magsasaka."
            : newStatus === "RESOLVED"
              ? "Nalutas na ang kaso ng pinsala."
              : newStatus === "REJECTED"
                ? "Tinanggihan ang claim. Naabisuhan ang magsasaka."
                : "Na-update ang katayuan ng claim.",
      );
      await fetchPipeline(true);
    } catch (err) {
      // The server explains refused status changes (e.g. skipping inspection).
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : "Hindi na-update ang katayuan. Pakisubukan muli.",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddDamageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDamageForm.farmerName.trim()) {
      toast.error("Ilagay ang pangalan ng magsasaka.");
      return;
    }
    const newReport: DisasterReport = {
      id: `claim-${Date.now()}`,
      farmId: "manual-entry",
      disasterType: newDamageForm.disasterType,
      damagePercentage: 50,
      status: "SUBMITTED",
      notes: `${newDamageForm.notes.trim() || "Ulat ng pinsala mula sa bukid."} (Magsasaka: ${newDamageForm.farmerName.trim()} · ${newDamageForm.barangay})`,
      createdAt: new Date().toISOString(),
      farm: {
        name: `Sakahan ni ${newDamageForm.farmerName.trim()}`,
        barangay: newDamageForm.barangay,
        municipality: "Solana",
      },
    };
    setDisasterReports((prev) => [newReport, ...prev]);
    setSelectedDisaster(newReport);
    setIsAddDamageOpen(false);
    setNewDamageForm({
      farmerName: "",
      barangay: "Centro Norte (Pob.)",
      disasterType: "Bagyo (Typhoon)",
      hectares: "1.0",
      notes: "",
    });
    toast.success("Naitala ang bagong kaso ng pinsala.");
  };

  const handleAddConsultSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newConsultForm.farmerName.trim() || !newConsultForm.topic.trim()) {
      toast.error("Pakilagay ang pangalan at paksa ng tanong.");
      return;
    }
    const newCase: ExpertCase = {
      id: `consult-${Date.now()}`,
      observationId: `consult-${Date.now()}`,
      status: "SUBMITTED",
      createdAt: new Date().toISOString(),
      observation: {
        title: newConsultForm.topic.trim(),
        description: `${newConsultForm.question.trim() || "Katanungan mula sa bukid."}\n\nMagsasaka: ${newConsultForm.farmerName.trim()}\nSakahan: Sakahan (${newConsultForm.barangay})`,
        severity: "MEDIUM",
        farmer: { firstName: newConsultForm.farmerName.trim(), lastName: "" },
        cropCycle: {
          farm: {
            name: `Sakahan ni ${newConsultForm.farmerName.trim()}`,
            barangay: newConsultForm.barangay,
            municipality: "Solana",
          },
        },
      },
    };
    setExpertCases((prev) => [newCase, ...prev]);
    setSelectedCase(newCase);
    setIsAddConsultOpen(false);
    setNewConsultForm({
      farmerName: "",
      barangay: "Centro Norte (Pob.)",
      topic: "",
      question: "",
    });
    toast.success("Naitala ang bagong konsultasyon.");
  };

  const handleExport = async (format: ExportFormat = "xlsx") => {
    const rangeError = validateRange(reportRange);
    if (rangeError) {
      setDownloadError(rangeError);
      return;
    }
    setExporting(true);
    setDownloadSuccess(false);
    setDownloadError(null);
    try {
      const selectedLocation = registeredFarmLocations.find(
        (location) => location.key === selectedRegisteredLocation,
      );
      const blob = await downloadAnalyticsReport({
        type: exportType,
        format,
        startDate: reportRange.from,
        endDate: reportRange.to,
        ...(selectedLocation
          ? {
              barangay: selectedLocation.barangay,
              municipality: selectedLocation.municipality,
            }
          : {}),
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `TarabayMais_${exportType}_${reportRange.from}_hanggang_${reportRange.to}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloadSuccess(true);
    } catch {
      setDownloadError("Hindi na-download. Subukan muli.");
    } finally {
      setExporting(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      if (userId) clearReadNotifications(userId);
      await logout();
      navigate("/officer/login");
    } catch {
      toast.error("Hindi makapag-logout. Subukan muli.");
    } finally {
      setLoggingOut(false);
      setConfirmLogout(false);
    }
  };

  // ── Profile Helpers ───────────────────────────────────────────────────────
  const technicianDisplayName = profile
    ? `${profile.firstName} ${profile.lastName}`.trim()
    : user?.displayName || "DA Field";

  const technicianInitials = profile
    ? `${profile.firstName?.[0] || ""}${profile.lastName?.[0] || ""}`.toUpperCase() ||
      "DF"
    : "DF";

  const technicianRoleSubtitle =
    profile?.role === "OFFICER"
      ? "Opisyal ng Munisipyo"
      : "Teknisyan sa Agrikultura";

  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("fil-PH", {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
        .format(new Date());
    } catch {
      return new Date()
        .toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        });
    }
  }, []);

  const accountMenuItems: AccountMenuItem[] = useMemo(
    () => [
      {
        key: "download-reports",
        title: "I-download ang Ulat",
        subtitle: "Excel at CSV ng claims at barangay",
        icon: FileDown,
        iconBg: "bg-emerald-100",
        iconColor: "text-emerald-700",
        onClick: () => {
          setIsAccountOpen(false);
          setActiveTab("ULAT");
        },
      },
      {
        key: "logout",
        title: "Mag-logout",
        subtitle: "Kakailanganin mong mag-login muli",
        icon: LogOut,
        iconBg: "bg-rose-100",
        iconColor: "text-rose-700",
        itemBg: "bg-[#FFF1F2] hover:bg-rose-100/70",
        titleColor: "text-[#B91C1C]",
        subtitleColor: "text-[#DC2626]",
        chevronColor: "text-rose-400",
        onClick: () => {
          setIsAccountOpen(false);
          setConfirmLogout(true);
        },
      },
    ],
    [],
  );

  // ── Registered barangay filter; the numbers always cover this season ─────
  const [selectedRegisteredLocation, setSelectedRegisteredLocation] =
    useState("");

  const filterDates = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, "0");
    const toISO = (d: Date) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const now = new Date();
    const from = new Date(now);
    from.setDate(from.getDate() - SEASON_DAYS);
    return { from: toISO(from), to: toISO(now) };
  }, []);

  // Build filter options from farm records returned by the registered-farms API.
  const registeredFarmLocations = useMemo(() => {
    const locations = new Map<
      string,
      { key: string; barangay: string; municipality: string }
    >();
    farmMarkers.forEach((farm) => {
      const key = registeredLocationKey(farm.municipality, farm.barangay);
      locations.set(key, {
        key,
        barangay: farm.barangay,
        municipality: farm.municipality,
      });
    });
    return [...locations.values()].sort((a, b) =>
      `${a.barangay} ${a.municipality}`.localeCompare(
        `${b.barangay} ${b.municipality}`,
      ),
    );
  }, [farmMarkers]);

  const enrichedFarmMarkers = useMemo(() => {
    return farmMarkers.map((farm) => {
      // Find all active (non-resolved, non-rejected) disaster reports for this farm
      const activeReports = disasterReports.filter((dr) => {
        if (dr.status === "RESOLVED" || dr.status === "REJECTED") return false;
        if (dr.farmId && dr.farmId === farm.id) return true;
        if (dr.farm?.name && dr.farm.name.toLowerCase().includes(farm.name.toLowerCase())) {
          return true;
        }
        return false;
      });

      if (activeReports.length === 0) {
        return farm;
      }

      // Check if any report is critical (damagePercentage >= 50 or notes contain critical / malubha / wasak)
      const hasCritical = activeReports.some((dr) => {
        const pct = Number(dr.damagePercentage || 0);
        const notes = (dr.notes || "").toLowerCase();
        return (
          pct >= 50 ||
          notes.includes("critical") ||
          notes.includes("malubha") ||
          notes.includes("wasak")
        );
      });

      const latestReport = activeReports[0];
      const damagePct = Number(latestReport.damagePercentage || 0);

      if (hasCritical) {
        return {
          ...farm,
          healthStatus: "critical",
          damageType: latestReport.disasterType,
          damagePercentage: damagePct > 0 ? damagePct : undefined,
          damageStatus: latestReport.status,
        };
      }

      // Otherwise if it's under review / submitted / inspected / action: ORANGE (watch)
      return {
        ...farm,
        healthStatus: "watch",
        damageType: latestReport.disasterType,
        damagePercentage: damagePct > 0 ? damagePct : undefined,
        damageStatus: latestReport.status,
      };
    });
  }, [farmMarkers, disasterReports]);

  const visibleFarmMarkers = useMemo(() => {
    let list = enrichedFarmMarkers;

    if (selectedRegisteredLocation) {
      list = list.filter(
        (farm) =>
          registeredLocationKey(farm.municipality, farm.barangay) ===
          selectedRegisteredLocation,
      );
    }

    if (mapLayer === "PINSALA") {
      const withPinsala = list.filter(
        (f) =>
          f.healthStatus === "critical" ||
          f.healthStatus === "watch" ||
          Boolean(f.damageType),
      );
      if (withPinsala.length > 0) return withPinsala;
    } else if (mapLayer === "KONSULTASYON") {
      const withCases = list.filter((f) => (f.openCases ?? 0) > 0);
      if (withCases.length > 0) return withCases;
    }

    return list;
  }, [enrichedFarmMarkers, selectedRegisteredLocation, mapLayer]);

  const selectedLocation = registeredFarmLocations.find(
    (location) => location.key === selectedRegisteredLocation,
  );

  const selectedBarangay = selectedLocation?.barangay;
  useEffect(() => {
    void fetchAnalytics({ ...filterDates, barangay: selectedBarangay });
  }, [fetchAnalytics, filterDates, selectedBarangay]);

  // ── Cases and farms in the chosen place (Buod and Analitika) ─────────────
  const inSelectedPlace = useCallback(
    (municipality?: string | null, barangay?: string | null) =>
      !selectedLocation ||
      registeredLocationKey(municipality ?? "", barangay ?? "") ===
        selectedLocation.key,
    [selectedLocation],
  );
  const placeDisasters = useMemo(
    () =>
      disasterReports.filter((r) =>
        inSelectedPlace(r.farm?.municipality, r.farm?.barangay),
      ),
    [disasterReports, inSelectedPlace],
  );
  const placeExperts = useMemo(
    () =>
      expertCases.filter((c) =>
        inSelectedPlace(
          c.observation?.cropCycle?.farm?.municipality,
          c.observation?.cropCycle?.farm?.barangay,
        ),
      ),
    [expertCases, inSelectedPlace],
  );
  const placeFarms = useMemo(
    () =>
      enrichedFarmMarkers.filter((f) =>
        inSelectedPlace(f.municipality, f.barangay),
      ),
    [enrichedFarmMarkers, inSelectedPlace],
  );
  const buodQueue = useMemo(
    () => actionQueue(placeDisasters, placeExperts),
    [placeDisasters, placeExperts],
  );
  const seasonDamageReports = useMemo(
    () =>
      placeDisasters.filter(
        (r) => r.status !== "REJECTED" && inSeason(r.createdAt),
      ).length,
    [placeDisasters],
  );
  const openConsultationsInPlace = useMemo(
    () => placeExperts.filter((c) => isOpen(c.status)).length,
    [placeExperts],
  );
  const activeHectares = useMemo(
    () => cropStageList.reduce((sum, stage) => sum + stage.ha, 0),
    [cropStageList],
  );

  const openQueueItem = useCallback(
    (item: QueueItem) => {
      if (item.type === "PINSALA") {
        const dr = disasterReports.find((r) => r.id === item.id);
        if (dr) {
          setSelectedDisaster(dr);
          setActiveTab("PINSALA");
        }
      } else {
        const ec = expertCases.find((c) => c.id === item.id);
        if (ec) {
          setSelectedCase(ec);
          setActiveTab("KONSULTASYON");
        }
      }
    },
    [disasterReports, expertCases],
  );

  const focusFarmOnMap = useCallback(
    (farm: FarmMarkerData) => {
      setActiveTab("BUOD");
      setMapLayer("TANIMAN");
      if (
        selectedRegisteredLocation &&
        registeredLocationKey(farm.municipality, farm.barangay) !==
          selectedRegisteredLocation
      ) {
        setSelectedRegisteredLocation("");
      }
      setFarmFocus((prev) => ({ id: farm.id, trigger: (prev?.trigger ?? 0) + 1 }));
      window.setTimeout(() => {
        document
          .getElementById("mapa-titulo")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    },
    [selectedRegisteredLocation],
  );

  const filteredDisasterReports = useMemo(
    () =>
      disasterReports.filter((report) => {
        if (!report.createdAt) return false;
        const reportDate = new Date(report.createdAt);
        if (Number.isNaN(reportDate.getTime())) return false;
        const dateParts = new Intl.DateTimeFormat("en", {
          timeZone: "Asia/Manila",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        })
          .formatToParts(reportDate)
          .reduce<Record<string, string>>((parts, part) => {
            if (part.type !== "literal") parts[part.type] = part.value;
            return parts;
          }, {});
        const reportDateKey = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
        if (
          reportDateKey < reportRange.from ||
          reportDateKey > reportRange.to
        ) {
          return false;
        }
        if (
          selectedLocation &&
          registeredLocationKey(
            report.farm?.municipality ?? "",
            report.farm?.barangay ?? "",
          ) !== selectedLocation.key
        ) {
          return false;
        }
        return report.farmId !== "manual-entry";
      }),
    [disasterReports, reportRange.from, reportRange.to, selectedLocation],
  );

  const reportScope = useMemo(() => {
    const rowCount =
      exportType === "disaster-claims"
        ? filteredDisasterReports.length
        : new Set(
            filteredDisasterReports
              .map((report) => report.farm?.barangay?.trim())
              .filter((barangay): barangay is string => Boolean(barangay)),
          ).size;
    return {
      barangayLabel: selectedLocation
        ? `${selectedLocation.barangay} · ${selectedLocation.municipality}`
        : "Lahat ng Barangay",
      rangeLabel: validateRange(reportRange)
        ? "Walang petsa"
        : formatRangeLabel(reportRange),
      rowCount,
    };
  }, [exportType, filteredDisasterReports, selectedLocation, reportRange]);

  const distributionRows = useMemo(() => {
    if (!selectedLocation) return barangays;
    const farms = farmMarkers.filter(
      (farm) =>
        registeredLocationKey(farm.municipality, farm.barangay) ===
        selectedLocation.key,
    );
    return farms.length
      ? [
          {
            barangay: selectedLocation.barangay,
            farmCount: farms.length,
            totalHectares: farms.reduce(
              (total, farm) => total + Number(farm.hectares || 0),
              0,
            ),
          },
        ]
      : [];
  }, [barangays, farmMarkers, selectedLocation]);

  const distributionMunicipality =
    selectedLocation?.municipality ??
    (new Set(farmMarkers.map((farm) => farm.municipality)).size === 1
      ? (farmMarkers[0]?.municipality ?? "Cagayan")
      : "Cagayan");

  const registeredFarmCount = selectedRegisteredLocation
    ? visibleFarmMarkers.length
    : (totalFarms ??
      barangays.reduce((sum, barangay) => sum + barangay.farmCount, 0));

  // ── Nav items ─────────────────────────────────────────────────────────────
  type NavItem = {
    key: TabKey;
    label: string;
    icon: React.ElementType;
    badge?: number;
  };
  const navItems: NavItem[] = [
    { key: "BUOD", label: "Buod", icon: LayoutDashboard },
    { key: "ANALITIKA", label: "Analitika", icon: BarChart3 },
    {
      key: "PINSALA",
      label: "Pinsala",
      icon: AlertTriangle,
      badge: pendingDisasters,
    },
    {
      key: "KONSULTASYON",
      label: "Konsultasyon",
      icon: MessageSquare,
      badge: pendingConsultations,
    },
    { key: "ULAT", label: "Ulat", icon: FileSpreadsheet },
    { key: "ACCOUNTS", label: "Mga Account", icon: Users },
    // The knowledge base is shared by every farmer, so only officers manage it.
    ...(profile?.role === "OFFICER"
      ? [{ key: "KAALAMAN" as const, label: "Kaalaman", icon: BookOpen }]
      : []),
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-ulap font-body">
      {/* ══════════════════════════════════════════════════════════════════════
          LEFT SIDEBAR
      ══════════════════════════════════════════════════════════════════════ */}
      <aside
        aria-label="Menu ng admin"
        className="hidden w-60 shrink-0 flex-col gap-6 border-r border-guhit bg-white px-[18px] py-6 md:flex"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] bg-mais text-uling">
            <Sprout aria-hidden="true" className="h-[26px] w-[26px]" strokeWidth={2.2} />
          </span>
          <span className="flex flex-col">
            <strong className="font-display text-xl font-black leading-tight text-uling">
              TarabayMais
            </strong>
            <span className="text-sm text-gabi">DA Region II</span>
          </span>
        </div>

        <nav aria-label="Pangunahing menu ng admin">
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {navItems.map(({ key, label, icon: Icon, badge }) => {
              const isActive = activeTab === key;
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => setActiveTab(key)}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex min-h-[50px] w-full cursor-pointer items-center gap-3 rounded-2xl px-3.5 text-left font-display text-base transition ${
                      isActive
                        ? "bg-palay font-black text-white"
                        : "font-extrabold text-uling hover:bg-ulap"
                    }`}
                  >
                    <Icon
                      aria-hidden="true"
                      className="h-[22px] w-[22px] shrink-0"
                      strokeWidth={isActive ? 2.4 : 2}
                    />
                    <span className="flex-1">{label}</span>
                    {badge !== undefined && badge > 0 && (
                      <span
                        aria-label={`${badge} bago`}
                        className={`ml-auto min-w-7 rounded-full px-2 text-center font-display text-sm font-black leading-7 ${
                          key === "PINSALA"
                            ? "bg-pula-soft text-pula-dark"
                            : "bg-langit-soft text-langit-dark"
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-auto flex flex-col gap-3 rounded-[18px] bg-ulap p-3.5">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-langit font-display text-base font-black text-white"
            >
              {technicianInitials}
            </span>
            <span className="flex min-w-0 flex-col">
              <strong className="truncate text-[15px] leading-snug text-uling">
                {technicianDisplayName}
              </strong>
              <span className="truncate text-sm text-gabi">
                {technicianRoleSubtitle}
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-guhit-strong bg-white font-display text-[15px] font-extrabold text-uling transition hover:bg-palay-soft"
          >
            <LogOut aria-hidden="true" className="h-[18px] w-[18px]" />
            Mag-logout
          </button>
        </div>
      </aside>

      {/* ══════════════════════════════════════════════════════════════════════
          MAIN AREA
      ══════════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* ── TOP BAR ──────────────────────────────────────────────────────── */}
        <header className="shrink-0 border-b border-guhit bg-ulap px-4 py-3 sm:px-7 sm:py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="m-0 truncate text-[15px] font-bold text-gabi">
                {formattedDate}
              </p>
              {activeTab === "BUOD" || activeTab === "ANALITIKA" ? (
                <h1 className="m-0 font-display text-[28px] font-black leading-tight text-uling sm:text-[32px]">
                  {activeTab === "BUOD" ? "Buod" : "Analitika"}
                </h1>
              ) : (
                <p className="m-0 truncate font-display text-xl font-black leading-tight text-uling">
                  Mabuhay,{" "}
                  {profile?.firstName ||
                    user?.displayName?.split(" ")[0] ||
                    "DA Field"}
                  !
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <NotificationBell
                userId={userId}
                expertCases={expertCases}
                disasterCases={disasterReports}
                onOpenCase={() => setActiveTab("KONSULTASYON")}
                onViewAll={() => setActiveTab("KONSULTASYON")}
                isOpen={isNotifOpen}
                onOpenChange={setIsNotifOpen}
              />
              <button
                ref={profileTriggerRef}
                type="button"
                aria-label="Buksan ang menu ng account"
                onClick={() => {
                  activeTriggerRef.current = profileTriggerRef.current;
                  setIsAccountOpen(true);
                }}
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-langit font-display text-base font-black text-white transition hover:opacity-90"
              >
                {technicianInitials}
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <FarmSearch
              farms={enrichedFarmMarkers}
              onSelect={focusFarmOnMap}
              className="min-w-0 max-w-md flex-[1_1_280px]"
            />
            {(activeTab === "BUOD" ||
              activeTab === "ANALITIKA" ||
              activeTab === "ULAT") && (
              <label className="flex min-h-12 min-w-0 items-center gap-2 rounded-full border border-guhit-strong bg-white pl-4 pr-3 text-[15px] text-uling">
                <MapPin aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-palay" />
                <span className="shrink-0 text-gabi">Lugar:</span>
                <select
                  aria-label="Piliin ang barangay"
                  value={selectedRegisteredLocation}
                  onChange={(event) =>
                    setSelectedRegisteredLocation(event.target.value)
                  }
                  className="min-w-0 max-w-52 cursor-pointer bg-transparent font-bold outline-none"
                >
                  <option value="">Lahat ng barangay</option>
                  {registeredFarmLocations.map((location) => (
                    <option key={location.key} value={location.key}>
                      {location.barangay} · {location.municipality}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </header>

        {/* ── MOBILE NAV BAR (bottom) ───────────────────────────────────────── */}
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-guhit bg-white"
        >
          <div className="grid auto-cols-fr grid-flow-col h-16">
            {navItems.map(({ key, label, icon: Icon, badge }) => {
              const isActive = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden transition ${
                    isActive ? "text-palay" : "text-gabi"
                  }`}
                >
                  {isActive && (
                    <span className="absolute top-0 inset-x-3 h-1 rounded-b-full bg-palay" />
                  )}
                  <div className="relative">
                    <Icon
                      className="h-4.5 w-4.5"
                      strokeWidth={isActive ? 2.5 : 2}
                    />
                    {badge !== undefined && badge > 0 && (
                      <span className="absolute -top-1.5 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[9px] font-black text-slate-900">
                        {badge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`max-w-full truncate px-0.5 font-display text-[11px] ${isActive ? "font-black" : "font-bold"}`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* ── SCROLLABLE CONTENT ───────────────────────────────────────────── */}
        <main className="flex-1 overflow-y-auto pb-20 md:pb-0">
          {/* ══════════════════════════════════════════════════════════════════
              TAB: BUOD
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "BUOD" && (
            <div className="mx-auto w-full max-w-[1200px] px-4 py-5 sm:px-7">
              <BuodView
                activeHectares={activeHectares}
                farmCount={registeredFarmCount}
                queue={buodQueue}
                seasonDamageReports={seasonDamageReports}
                openConsultations={openConsultationsInPlace}
                stages={cropStageList}
                topIssues={topIssues}
                isLoading={pipelineLoading}
                onOpenCase={openQueueItem}
                onGoTo={setActiveTab}
                mapSection={
                  <section
                    aria-labelledby="mapa-titulo"
                    className="flex min-w-0 flex-col gap-3.5 rounded-3xl border border-guhit bg-white p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <h2
                        id="mapa-titulo"
                        className="m-0 scroll-mt-4 font-display text-[22px] font-black leading-tight text-uling"
                      >
                        Mapa ng mga Sakahan
                      </h2>
                      <div
                        role="group"
                        aria-label="Ipakita sa mapa"
                        className="flex gap-1 rounded-full bg-ulap p-1"
                      >
                        {(
                          ["TANIMAN", "PINSALA", "KONSULTASYON"] as MapLayer[]
                        ).map((layer) => {
                          const isActive = mapLayer === layer;
                          return (
                            <button
                              key={layer}
                              type="button"
                              aria-pressed={isActive}
                              onClick={() => setMapLayer(layer)}
                              className={`min-h-10 cursor-pointer rounded-full px-3 font-display text-sm transition ${
                                isActive
                                  ? "bg-palay-dark font-black text-white"
                                  : "font-extrabold text-uling hover:bg-white"
                              }`}
                            >
                              {layer === "TANIMAN"
                                ? "Taniman"
                                : layer === "PINSALA"
                                  ? "Pinsala"
                                  : "Konsultasyon"}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="relative h-[360px] w-full overflow-hidden rounded-[18px]">
                      <TechnicianLeafletMap
                        selectedLocationKey={selectedRegisteredLocation}
                        onSelectLocation={setSelectedRegisteredLocation}
                        farms={visibleFarmMarkers}
                        focusTrigger={focusTrigger}
                        focusFarmId={farmFocus?.id}
                        focusFarmTrigger={farmFocus?.trigger ?? 0}
                      />
                    </div>
                    <ul
                      aria-label="Kahulugan ng kulay"
                      className="m-0 flex list-none flex-wrap gap-x-[18px] gap-y-2 p-0 text-[15px] text-uling"
                    >
                      <li className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full bg-palay" />
                        Malusog o walang ulat
                      </li>
                      <li className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full bg-kahel" />
                        Sinusuri ang ulat
                      </li>
                      <li className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full bg-pula" />
                        Malubhang pinsala
                      </li>
                      <li className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-palay bg-palay/40" />
                        Malaking bilog: lahat ng sakahan sa barangay
                      </li>
                    </ul>
                  </section>
                }
              />
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              TAB: ANALITIKA
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "ANALITIKA" && (
            <div className="mx-auto w-full max-w-[1200px] px-4 py-5 sm:px-7">
              <AnalitikaView
                disasters={placeDisasters}
                experts={placeExperts}
                farms={placeFarms}
                scanTrends={scanTrends}
                isLoading={pipelineLoading}
              />
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              TAB: PINSALA
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "PINSALA" && (
            <PinsalaView
              disasterReports={disasterReports}
              isLoading={pipelineLoading}
              error={null}
              onVerifyCase={(caseId) => handleUpdateStatus(caseId, "INSPECTED")}
              onActionCase={(caseId) => handleUpdateStatus(caseId, "ACTION")}
              onApproveCase={(caseId) => handleUpdateStatus(caseId, "RESOLVED")}
              onRejectCase={(caseId, reason) =>
                handleUpdateStatus(caseId, "REJECTED", reason)
              }
              isVerifying={actionLoading}
              isApproving={actionLoading}
              selectedLocationKey={selectedRegisteredLocation}
            />
          )}

          {/* ══════════════════════════════════════════════════════════════════
              TAB: KONSULTASYON
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "KONSULTASYON" && (
            <KonsultasyonView
              expertCases={expertCases}
              isLoading={pipelineLoading}
              error={null}
              onSendReply={async (caseId, reply) => {
                setActionLoading(true);
                try {
                  const current = expertCases.find((c) => c.id === caseId);
                  if (current?.recommendation?.trim()) {
                    // Already answered: add a follow-up instead of overwriting
                    // the original recommendation.
                    await postCaseMessage("EXPERT_REQUEST", caseId, reply);
                  } else {
                    await resolveExpertCase(caseId, { recommendation: reply });
                  }
                  toast.success("Naipadala ang sagot sa magsasaka.");
                  await fetchPipeline(true);
                } catch (err) {
                  toast.error(
                    err instanceof Error && err.message
                      ? err.message
                      : "Hindi naipadala ang payo. Pakisubukan muli.",
                  );
                } finally {
                  setActionLoading(false);
                }
              }}
              isSendingReply={actionLoading}
              selectedLocationKey={selectedRegisteredLocation}
            />
          )}

          {/* ══════════════════════════════════════════════════════════════════
              TAB: ULAT
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "ULAT" && (
            <UlatView
              selectedReportType={exportType}
              onSelectReportType={(type) => {
                setExportType(type);
                setDownloadSuccess(false);
                setDownloadError(null);
              }}
              scope={reportScope}
              reportRange={reportRange}
              onReportRangeChange={(range) => {
                setReportRange(range);
                setDownloadSuccess(false);
                setDownloadError(null);
              }}
              onDownload={handleExport}
              isDownloading={exporting}
              downloadSuccess={downloadSuccess}
              downloadError={downloadError}
              municipality={distributionMunicipality}
              barangays={distributionRows}
              barangaysLoading={barangaysLoading}
              barangaysError={barangaysError}
              isLoading={pipelineLoading}
            />
          )}

          {/* ══════════════════════════════════════════════════════════════════
              TAB: MGA ACCOUNT
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "ACCOUNTS" && <AccountsView />}
          {activeTab === "KAALAMAN" && <KnowledgeView />}
        </main>
      </div>

      {/* ── MODAL: MAGDAGDAG NG KASO NG PINSALA ─────────────────────────────── */}
      {isAddDamageOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-2xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xl font-extrabold text-slate-900">
                Magdagdag ng Kaso ng Pinsala
              </h3>
              <button
                type="button"
                onClick={() => setIsAddDamageOpen(false)}
                className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddDamageSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Pangalan ng Magsasaka
                </label>
                <input
                  type="text"
                  required
                  value={newDamageForm.farmerName}
                  onChange={(e) =>
                    setNewDamageForm({
                      ...newDamageForm,
                      farmerName: e.target.value,
                    })
                  }
                  placeholder="Hal. Juan Dela Cruz"
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Barangay
                  </label>
                  <input
                    type="text"
                    value={newDamageForm.barangay}
                    onChange={(e) =>
                      setNewDamageForm({
                        ...newDamageForm,
                        barangay: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Uri ng Pinsala
                  </label>
                  <select
                    value={newDamageForm.disasterType}
                    onChange={(e) =>
                      setNewDamageForm({
                        ...newDamageForm,
                        disasterType: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                  >
                    <option value="Bagyo (Typhoon)">Bagyo</option>
                    <option value="Baha (Flash Flood)">Biglaang baha</option>
                    <option value="Fall Armyworm">Harabas</option>
                    <option value="Tagtuyot (Drought)">Tagtuyot</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Sukat ng Taniman na Apektado (ektarya)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={newDamageForm.hectares}
                  onChange={(e) =>
                    setNewDamageForm({
                      ...newDamageForm,
                      hectares: e.target.value,
                    })
                  }
                  placeholder="Hal. 2.5"
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Tala / Obserbasyon
                </label>
                <textarea
                  rows={3}
                  value={newDamageForm.notes}
                  onChange={(e) =>
                    setNewDamageForm({
                      ...newDamageForm,
                      notes: e.target.value,
                    })
                  }
                  placeholder="Deskripsyon ng pinsala sa mais..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddDamageOpen(false)}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Kanselahin
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-[#065F46] hover:bg-emerald-800 py-2.5 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
                >
                  I-save ang Kaso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: BAGONG TALA NG KONSULTASYON ──────────────────────────────── */}
      {isAddConsultOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-2xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xl font-extrabold text-slate-900">
                Bagong Tala ng Konsultasyon
              </h3>
              <button
                type="button"
                onClick={() => setIsAddConsultOpen(false)}
                className="h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddConsultSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Pangalan ng Magsasaka
                </label>
                <input
                  type="text"
                  required
                  value={newConsultForm.farmerName}
                  onChange={(e) =>
                    setNewConsultForm({
                      ...newConsultForm,
                      farmerName: e.target.value,
                    })
                  }
                  placeholder="Hal. Pedro Santos"
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Paksa ng Tanong
                </label>
                <input
                  type="text"
                  required
                  value={newConsultForm.topic}
                  onChange={(e) =>
                    setNewConsultForm({
                      ...newConsultForm,
                      topic: e.target.value,
                    })
                  }
                  placeholder="Hal. Tamang timpla ng pestisidyo"
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Tanong ng Magsasaka
                </label>
                <textarea
                  rows={3}
                  value={newConsultForm.question}
                  onChange={(e) =>
                    setNewConsultForm({
                      ...newConsultForm,
                      question: e.target.value,
                    })
                  }
                  placeholder="Ilagay ang katanungan ng magsasaka..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs sm:text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddConsultOpen(false)}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Kanselahin
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-[#065F46] hover:bg-emerald-800 py-2.5 text-xs sm:text-sm font-bold text-white transition cursor-pointer"
                >
                  I-tala ang Konsultasyon
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── ACCOUNT SHEET ──────────────────────────────────────────────────── */}
      <AccountSheet
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        profileName={technicianDisplayName}
        profileRoleSubtitle={technicianRoleSubtitle}
        profileInitials={technicianInitials}
        menuItems={accountMenuItems}
        triggerRef={activeTriggerRef}
      />

      {/* ── LOGOUT MODAL ───────────────────────────────────────────────────── */}
      {confirmLogout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-2xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-xl font-bold text-slate-900">
              Sigurado ka bang nais mong mag-logout?
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Kakailanganin mong mag-login muli gamit ang iyong municipal
              account.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmLogout(false)}
                className="rounded-xl border border-slate-300 py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Bumalik
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="rounded-xl bg-red-600 hover:bg-red-700 py-2.5 text-xs sm:text-sm font-bold text-white transition disabled:opacity-60 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {loggingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
                <span>Mag-logout</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TechnicianDashboardPage;
