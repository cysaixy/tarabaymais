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
  getAnalyticsSummary,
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
  getDisasters,
  getBarangays,
  getScanTrends,
  type CropStage,
  type FarmGeoFeatureProperties,
  type TopIssue,
  type DisasterGroup,
  type BarangayRow,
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
import { LoadingState } from "../../components/LoadingState";
import { EmptyState } from "../../components/EmptyState";
import {
  AccountSheet,
  type AccountMenuItem,
} from "../../components/AccountSheet";
import { NotificationBell } from "../../components/NotificationBell";
import { clearReadNotifications } from "../../lib/notificationReadTracking";
import { GlobalFilterProvider } from "../../context/filterContext";
import { StageDonut } from "../../components/dashboard/StageDonut";
import { TopIssuesChart } from "../../components/dashboard/TopIssuesChart";
import { DisasterLossChart } from "../../components/dashboard/DisasterLossChart";
import { BarangayTable } from "../../components/dashboard/BarangayTable";
import { ScanTrendsChart } from "../../components/dashboard/ScanTrendsChart";
import { KpiOverview, PanahonNgMaisCard } from "../../components/dashboard";
import { AnalitikaView } from "../../components/analytics";
import { PinsalaView } from "../../components/pinsala";
import { KonsultasyonView } from "../../components/konsultasyon";
import { UlatView } from "../../components/ulat";
import { AccountsView } from "../../components/accounts";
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
  | "ACCOUNTS";
type MapLayer = "TANIMAN" | "PINSALA" | "KONSULTASYON";

function formatHa(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

/** How long a case has waited, in plain Filipino (from its real submit time). */
function waitingLabel(createdAt: string | undefined, now = Date.now()): string {
  const t = createdAt ? new Date(createdAt).getTime() : NaN;
  if (Number.isNaN(t)) return "Hindi alam kung kailan ipinadala";
  const minutes = Math.max(0, Math.floor((now - t) / 60_000));
  if (minutes < 60) return "Naghihintay nang wala pang isang oras";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Naghihintay nang ${hours} ${hours === 1 ? "oras" : "na oras"}`;
  const days = Math.floor(hours / 24);
  return `Naghihintay nang ${days} ${days === 1 ? "araw" : "na araw"}`;
}

const DATE_RANGE_OPTIONS = [
  { key: "7d", label: "7 araw" },
  { key: "30d", label: "30 araw" },
  { key: "season", label: "Buong Taniman" },
] as const;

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
  const [totalFarms, setTotalFarms] = useState<number | null>(null);
  const [totalActiveHectares, setTotalActiveHectares] = useState<number | null>(
    null,
  );
  const [cropStagesData, setCropStagesData] = useState<
    Record<string, CropStage>
  >({});
  const [analyticsSummary, setAnalyticsSummary] = useState<{
    totalFarmers: number;
    activeCropCycles: number;
    pendingExpertCases: number;
    disasterMetrics: {
      totalReports: number;
      totalEstimatedLossPHP: number;
      averageDamagePercentage: number;
    };
  } | null>(null);

  // ── Live Barangay Distribution from Backend ───────────────────────────────
  const [barangays, setBarangays] = useState<BarangayDistribution[]>([]);
  const [barangaysLoading, setBarangaysLoading] = useState(true);
  const [barangaysError, setBarangaysError] = useState<string | null>(null);

  // ── Chart data from Officer Analytics endpoints ───────────────────────────
  const [topIssues, setTopIssues] = useState<TopIssue[]>([]);
  const [disasterGroups, setDisasterGroups] = useState<DisasterGroup[]>([]);
  const [barangayRows, setBarangayRows] = useState<BarangayRow[]>([]);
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

  // ── Fetch Overview & Crop Stages (Live API) ───────────────────────────────
  const fetchAnalytics = useCallback(
    async (params?: { barangay?: string; from?: string; to?: string }) => {
      const q = params ?? {};
      try {
        const summary = await getAnalyticsSummary();
        setTotalFarms(summary.totalFarms);
        setTotalActiveHectares(
          Math.round(Number(summary.totalActiveHectares) * 10) / 10,
        );
        setAnalyticsSummary({
          totalFarmers: summary.totalFarmers,
          activeCropCycles: summary.activeCropCycles,
          pendingExpertCases: summary.pendingExpertCases,
          disasterMetrics: summary.disasterMetrics,
        });
      } catch {
        /* Non-fatal */
      }

      try {
        const stagesRes = await getCropStages(q);
        if (stagesRes?.stages) setCropStagesData(stagesRes.stages);
      } catch {
        /* Non-fatal */
      }

      try {
        const geo = await getFarmsGeo(q);
        if (geo?.features) {
          const markers: FarmMarkerData[] = [];
          for (const feat of geo.features) {
            if (!("kind" in feat.properties)) {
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
        }
      } catch {
        /* Non-fatal */
      }

      try {
        const issues = await getTopIssues(q);
        setTopIssues(issues);
      } catch {
        /* Non-fatal */
      }

      try {
        const disasters = await getDisasters({ ...q, groupBy: "barangay" });
        setDisasterGroups(disasters.groups);
      } catch {
        /* Non-fatal */
      }

      try {
        const rows = await getBarangays();
        setBarangayRows(rows);
      } catch {
        /* Non-fatal */
      }

      try {
        const trends = await getScanTrends(q);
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
  const totalPending = pendingConsultations + pendingDisasters;

  // ── Dynamic Crop Stages ───────────────────────────────────────────────────
  const dynamicStages = useMemo(() => {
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
    const totalActive = s1 + s2 + s3 + s4 || (totalActiveHectares ?? 0);
    return {
      planting: s1 > 0 ? formatHa(s1) : "—",
      vegetative: s2 > 0 ? formatHa(s2) : "—",
      flowering: s3 > 0 ? formatHa(s3) : "—",
      harvest: s4 > 0 ? formatHa(s4) : "—",
      totalActive:
        totalActive > 0
          ? formatHa(totalActive)
          : totalActiveHectares !== null
            ? formatHa(totalActiveHectares)
            : "0",
    };
  }, [cropStagesData, totalActiveHectares]);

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
      ? "Municipal Officer"
      : "Agricultural Technician";

  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("fil-PH", {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
        .format(new Date())
        .toLocaleUpperCase("fil-PH");
    } catch {
      return new Date()
        .toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })
        .toUpperCase();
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

  // ── Urgent cases for BUOD tab (combines disasters + expert cases) ─────────
  const urgentCases = useMemo(() => {
    const dc = disasterReports
      .filter((r) => ["SUBMITTED", "UNDER_REVIEW"].includes(r.status))
      .map((r) => ({
        id: r.id,
        type: "PINSALA" as const,
        title: r.disasterType,
        barangay: r.farm?.barangay || "—",
        status: r.status,
        waitingHa: r.damagePercentage,
        createdAt: r.createdAt ?? "",
      }));
    const ec = expertCases
      .filter((c) => ["SUBMITTED", "UNDER_REVIEW"].includes(c.status))
      .map((c) => ({
        id: c.id,
        type: "KONSULTASYON" as const,
        title: c.observation?.title || "Konsultasyon",
        barangay: c.observation?.cropCycle?.farm?.barangay || "—",
        status: c.status,
        waitingHa: 0,
        createdAt: c.createdAt ?? "",
      }));
    return [...dc, ...ec].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [disasterReports, expertCases]);

  // ── Date range + registered barangay filter ──────────────────────────────
  const [dateRange, setDateRange] = useState<"7d" | "30d" | "season">("30d");
  const [selectedRegisteredLocation, setSelectedRegisteredLocation] =
    useState("");

  // Derive ISO from/to dates from the selected range
  const filterDates = useMemo(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const toISO = (d: Date) =>
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const to = toISO(now);
    const from = new Date(now);
    if (dateRange === "7d") from.setDate(from.getDate() - 7);
    else if (dateRange === "30d") from.setDate(from.getDate() - 30);
    else from.setDate(from.getDate() - 90); // season ≈ 90 days
    return { from: toISO(from), to };
  }, [dateRange]);

  useEffect(() => {
    fetchAnalytics(filterDates);
  }, [fetchAnalytics, filterDates]);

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

  // ── Analitika Real Data Mappings ─────────────────────────────────────────
  const analitikaAvgResponseHours = useMemo(() => {
    if (
      analyticsSummary &&
      analyticsSummary.disasterMetrics.averageDamagePercentage > 0
    ) {
      return (
        Math.round(
          analyticsSummary.disasterMetrics.averageDamagePercentage * 10,
        ) / 10
      );
    }
    return 0;
  }, [analyticsSummary]);

  const analitikaDamageReportsByDate = useMemo(() => {
    if (disasterReports.length === 0) return [];
    const tagalogMonths = [
      "Ene",
      "Peb",
      "Mar",
      "Abr",
      "May",
      "Hun",
      "Hul",
      "Ago",
      "Set",
      "Okt",
      "Nob",
      "Dis",
    ];
    const countsByDate = new Map<string, number>();
    disasterReports.forEach((r) => {
      if (!r.createdAt) return;
      const d = new Date(r.createdAt);
      if (isNaN(d.getTime())) return;
      const key = `${tagalogMonths[d.getMonth()]} ${d.getDate()}`;
      countsByDate.set(key, (countsByDate.get(key) || 0) + 1);
    });
    return Array.from(countsByDate.entries()).map(([date, count]) => ({
      date,
      count,
    }));
  }, [disasterReports]);

  const analitikaResponseByWeek = useMemo(() => {
    if (scanTrends.length > 0) {
      return scanTrends.slice(-4).map((_, i) => ({
        weekLabel: `L${i + 1}`,
        hours: analitikaAvgResponseHours,
      }));
    }
    if (analitikaAvgResponseHours > 0) {
      return [
        { weekLabel: "L1", hours: analitikaAvgResponseHours },
        { weekLabel: "L2", hours: analitikaAvgResponseHours },
        { weekLabel: "L3", hours: analitikaAvgResponseHours },
        { weekLabel: "L4", hours: analitikaAvgResponseHours },
      ];
    }
    return [];
  }, [scanTrends, analitikaAvgResponseHours]);

  const analitikaStatusBreakdown = useMemo(() => {
    const sinusuri =
      disasterReports.filter((r) => r.status === "UNDER_REVIEW").length +
      expertCases.filter((c) => c.status === "UNDER_REVIEW").length;
    const nainspeksyon =
      disasterReports.filter((r) => r.status === "INSPECTED").length +
      expertCases.filter((c) => c.status === "INSPECTED").length;
    const aprubado =
      disasterReports.filter((r) => r.status === "RESOLVED").length +
      expertCases.filter((c) => c.status === "RESOLVED").length;

    return [
      { status: "Sinusuri" as const, count: sinusuri },
      { status: "Nainspeksyon" as const, count: nainspeksyon },
      { status: "Aprubado" as const, count: aprubado },
    ];
  }, [disasterReports, expertCases]);

  const analitikaBarangays = useMemo(() => {
    let list = barangayRows.map((r) => ({
      name: r.barangay,
      farmCount: r.farms,
      hectares: r.hectares,
      openCases: r.openCases,
      damageReports: r.disasterCount,
      risk: r.riskScore,
    }));
    if (selectedRegisteredLocation) {
      const selectedLocationObj = registeredFarmLocations.find(
        (l) => l.key === selectedRegisteredLocation,
      );
      if (selectedLocationObj) {
        list = list.filter((b) =>
          b.name
            .toLowerCase()
            .includes(selectedLocationObj.barangay.toLowerCase()),
        );
      }
    }
    return list;
  }, [barangayRows, selectedRegisteredLocation, registeredFarmLocations]);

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
  ];

  return (
    <div className="flex h-screen bg-[#F1F5F9] overflow-hidden">
      {/* ══════════════════════════════════════════════════════════════════════
          LEFT SIDEBAR
      ══════════════════════════════════════════════════════════════════════ */}
      <aside className="hidden md:flex flex-col w-42 shrink-0 bg-[#0B2347] text-white">
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-4 pt-5 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FBBF24]">
            <Sprout className="h-5 w-5 text-[#0B2347]" strokeWidth={2.5} />
          </div>
          <div>
            <p className="text-sm font-black leading-tight">TarabayMais</p>
            <p className="text-[10px] text-slate-400 leading-tight">
              DA Region II
            </p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-2 pt-2 space-y-0.5">
          {navItems.map(({ key, label, icon: Icon, badge }) => {
            const isActive = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
                  isActive
                    ? "bg-[#1E3A8A] text-white"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon
                  className="h-4 w-4 shrink-0"
                  strokeWidth={isActive ? 2.5 : 2}
                />
                <span className="flex-1 text-left">{label}</span>
                {badge !== undefined && badge > 0 && (
                  <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 text-[10px] font-black text-slate-900 px-1">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Maisy box at bottom */}
        <div className="mx-2 mb-3 rounded-2xl bg-white/10 p-3 space-y-1.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400/20">
              <img
                src="/assets/mascot-maisy.png"
                alt="Maisy"
                className="h-6 w-6 object-contain"
                style={{ imageRendering: "pixelated" }}
              />
            </div>
            <p className="text-xs font-bold text-white">Maisy</p>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            {totalPending === 0
              ? "Lahat ng kaso ay naayos na. Magandang trabaho!"
              : `May ${totalPending} bukás na kaso. Simulan sa mga Kritikal.`}
          </p>
        </div>

        {/* Logout */}
        <div className="px-2 pb-4">
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/20 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Mag-logout
          </button>
        </div>
      </aside>

      {/* ══════════════════════════════════════════════════════════════════════
          MAIN AREA
      ══════════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* ── TOP BAR ──────────────────────────────────────────────────────── */}
        <header className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between gap-4 shrink-0">
          {/* Left: date + greeting */}
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-widest text-slate-400 uppercase truncate">
              {formattedDate}
            </p>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 leading-tight truncate">
              Mabuhay,{" "}
              {profile?.firstName ||
                user?.displayName?.split(" ")[0] ||
                "DA Field"}
              !
            </h1>
          </div>

          {/* Right: filter + notif + avatar */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Barangay filter */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <span>LUGAR</span>
            </div>
            <label className="hidden sm:flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <span className="sr-only">Piliin ang rehistradong barangay</span>
              <select
                aria-label="Piliin ang rehistradong barangay"
                value={selectedRegisteredLocation}
                onChange={(event) =>
                  setSelectedRegisteredLocation(event.target.value)
                }
                className="max-w-40 bg-transparent outline-none cursor-pointer"
              >
                <option value="">Lahat ng Barangay</option>
                {registeredFarmLocations.map((location) => (
                  <option key={location.key} value={location.key}>
                    {location.barangay} · {location.municipality}
                  </option>
                ))}
              </select>
            </label>

            {/* Date range toggle */}
            <div className="hidden sm:flex items-center rounded-full border border-slate-200 bg-white p-1 gap-0.5">
              {DATE_RANGE_OPTIONS.map(({ key, label }) => {
                const isActive = dateRange === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDateRange(key)}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      isActive
                        ? "bg-[#D1FAE5] text-[#065F46] font-bold"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Notif Bell */}
            <NotificationBell
              userId={userId}
              expertCases={expertCases}
              disasterCases={disasterReports}
              onOpenCase={() => setActiveTab("KONSULTASYON")}
              onViewAll={() => setActiveTab("KONSULTASYON")}
              isOpen={isNotifOpen}
              onOpenChange={setIsNotifOpen}
            />

            {/* Avatar */}
            <button
              ref={profileTriggerRef}
              type="button"
              onClick={() => {
                activeTriggerRef.current = profileTriggerRef.current;
                setIsAccountOpen(true);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FBBF24] text-sm font-black text-[#0B2347] hover:opacity-90 transition cursor-pointer"
            >
              {technicianInitials}
            </button>
          </div>
        </header>

        {/* ── MOBILE NAV BAR (bottom) ───────────────────────────────────────── */}
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B2347] border-t border-slate-700"
        >
          <div className="grid grid-cols-6 h-14">
            {navItems.map(({ key, label, icon: Icon, badge }) => {
              const isActive = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden transition ${
                    isActive ? "text-white" : "text-slate-400"
                  }`}
                >
                  {isActive && (
                    <span className="absolute top-0 inset-x-3 h-0.5 rounded-b-full bg-amber-400" />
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
                    className={`max-w-full truncate px-0.5 text-[10px] ${isActive ? "font-extrabold" : "font-medium"}`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* ── SCROLLABLE CONTENT ───────────────────────────────────────────── */}
        <main className="flex-1 overflow-y-auto pb-16 md:pb-0">
          {/* ══════════════════════════════════════════════════════════════════
              TAB: BUOD
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "BUOD" && (
            <div className="p-4 sm:p-5 space-y-4">
              {/* Asymmetrical KPI Overview (Replaces equal-sized KPI cards) */}
              <KpiOverview
                activeHectares={
                  typeof dynamicStages.totalActive === "string"
                    ? parseFloat(dynamicStages.totalActive) || 0
                    : Number(dynamicStages.totalActive) || 0
                }
                farmCount={registeredFarmCount}
                farmsDelta={{ value: 0, percent: 0 }}
                waitingCases={
                  disasterReports.filter((r) => r.status === "SUBMITTED").length +
                  expertCases.filter((c) => c.status === "SUBMITTED").length
                }
                damageReports={
                  analyticsSummary?.disasterMetrics.totalReports ??
                  disasterReports.length
                }
                openConsultations={
                  analyticsSummary?.pendingExpertCases ?? pendingConsultations
                }
                period={dateRange}
                onPeriodChange={setDateRange}
                isLoading={pipelineLoading}
                showHeader={true}
                showPeriodToggle={false}
              />

              {/* Two-column main content */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* LEFT: Kailangan ng Aksyon Ngayon */}
                <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Kailangan ng Aksyon Ngayon
                    </h2>
                    <span className="text-xs font-bold text-slate-500">
                      {urgentCases.length} sa{" "}
                      {disasterReports.length + expertCases.length}
                    </span>
                  </div>

                  {pipelineLoading ? (
                    <div className="p-5">
                      <LoadingState label="Kinukuha ang mga kaso..." />
                    </div>
                  ) : urgentCases.length === 0 ? (
                    <div className="p-5">
                      <EmptyState
                        title="Walang nakabinbing aksyon"
                        message="Lahat ng kaso ay naayos na."
                      />
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100 max-h-105 overflow-y-auto">
                      {urgentCases.map((item) => {
                        // "Bago" = nobody has opened it yet (not a severity).
                        const isCritical = item.status === "SUBMITTED";
                        const statusLabel =
                          item.status === "SUBMITTED"
                            ? "Bago"
                            : item.status === "UNDER_REVIEW"
                              ? "Sinusuri"
                              : item.status === "INSPECTED"
                                ? "Nainspeksyon na"
                                : "May aksyon na";

                        return (
                          <li
                            key={item.id}
                            className="px-5 py-3.5 hover:bg-slate-50 transition"
                          >
                            {/* Top row: badges */}
                            <div className="flex items-center gap-2 mb-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                                  isCritical
                                    ? "bg-rose-100 text-rose-700"
                                    : "bg-amber-100 text-amber-700"
                                }`}
                              >
                                {statusLabel}
                              </span>
                              <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                                {item.type === "PINSALA"
                                  ? "Ulat ng Pinsala"
                                  : "Konsultasyon"}
                              </span>
                            </div>
                            {/* Barangay */}
                            <p className="text-[11px] text-slate-400 font-semibold mb-0.5 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              <span>{item.barangay}</span>
                            </p>
                            {/* Title */}
                            <p className="text-sm font-extrabold text-slate-900 mb-2 line-clamp-1">
                              {item.title}
                            </p>
                            {/* Footer row */}
                            <div className="flex items-center justify-between">
                              <p className="text-[11px] text-slate-500">
                                {waitingLabel(item.createdAt)}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.type === "PINSALA") {
                                    const dr = disasterReports.find(
                                      (r) => r.id === item.id,
                                    );
                                    if (dr) {
                                      setSelectedDisaster(dr);
                                      setActiveTab("PINSALA");
                                    }
                                  } else {
                                    const ec = expertCases.find(
                                      (c) => c.id === item.id,
                                    );
                                    if (ec) {
                                      setSelectedCase(ec);
                                      setActiveTab("KONSULTASYON");
                                    }
                                  }
                                }}
                                className="rounded-xl bg-[#065F46] hover:bg-emerald-800 px-4 py-1.5 text-xs font-black text-white transition active:scale-95 cursor-pointer"
                              >
                                Buksan
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* RIGHT: Map + Crop Stages */}
                <div className="lg:col-span-7 space-y-4">
                  {/* Map Card */}
                  <div className="rounded-2xl bg-white border border-slate-200 shadow-2xs p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-extrabold text-slate-900">
                        Mapa ng mga Sakahan
                      </h2>
                      {/* Layer toggle */}
                      <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-white">
                        {(
                          ["TANIMAN", "PINSALA", "KONSULTASYON"] as MapLayer[]
                        ).map((layer) => {
                          const isActive = mapLayer === layer;
                          const label =
                            layer === "TANIMAN"
                              ? "Taniman"
                              : layer === "PINSALA"
                                ? "Pinsala"
                                : "Konsultasyon";
                          return (
                            <button
                              key={layer}
                              type="button"
                              onClick={() => setMapLayer(layer)}
                              className={`px-3 py-1 text-[11px] font-bold rounded-md transition cursor-pointer ${
                                isActive
                                  ? "bg-[#0B2347] text-white shadow-2xs"
                                  : "text-slate-600 hover:text-slate-900"
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="relative w-full h-65 sm:h-75 rounded-xl overflow-hidden">
                      <TechnicianLeafletMap
                        selectedLocationKey={selectedRegisteredLocation}
                        onSelectLocation={setSelectedRegisteredLocation}
                        farms={visibleFarmMarkers}
                        focusTrigger={focusTrigger}
                      />
                    </div>

                    {/* Legend */}
                    <div className="flex items-center flex-wrap gap-4 text-[11px] text-slate-600 font-medium">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" />
                        <span>Malusog</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#F97316]" />
                        <span>Sinusuri ang Ulat</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" />
                        <span>Malubhang Pinsala</span>
                      </div>
                    </div>
                  </div>

                  {/* Panahon ng Mais */}
                  <PanahonNgMaisCard
                    stages={cropStageList}
                    isLoading={pipelineLoading}
                  />
                </div>
              </div>

              {/* ── Bottom charts: matches reference layout ── */}
              <GlobalFilterProvider>
                {/* Row 1: Donut | Scan Trend | Top Issues */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* 1. Crop Stage Donut */}
                  <div className="rounded-2xl bg-white border border-slate-200 shadow-2xs p-4">
                    <div className="mb-2">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Distribusyon ng Yugto ng Taniman
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Ayon sa bilang ng araw mula nang itanim
                      </p>
                    </div>
                    <StageDonut stages={cropStagesData} />
                  </div>

                  {/* 2. Scan Trend Area Chart */}
                  <div className="rounded-2xl bg-white border border-slate-200 shadow-2xs p-4">
                    <div className="mb-2">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Takbo ng mga Pagsusuri ng AI
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Bilang ng malusog at may pinsala bawat linggo
                      </p>
                    </div>
                    <ScanTrendsChart data={scanTrends} />
                  </div>

                  {/* 3. Top Issues (pests/diseases) */}
                  <div className="rounded-2xl bg-white border border-slate-200 shadow-2xs p-4">
                    <div className="mb-3">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Mga Pinsala o Sakit sa Pananim
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Ang walong pinakamadalas, ayon sa bilang ng kaso
                      </p>
                    </div>
                    <TopIssuesChart data={topIssues} />
                  </div>
                </div>

                {/* Row 2: Disaster Loss Bar | Barangay Table */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Disaster Loss Bar Chart */}
                  <div className="rounded-2xl bg-white border border-slate-200 shadow-2xs p-4">
                    <div className="mb-2">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Pinsala at Tinatayang Lugi
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Ayon sa Barangay
                      </p>
                    </div>
                    <DisasterLossChart data={disasterGroups} />
                  </div>

                  {/* Barangay Table */}
                  <BarangayTable data={barangayRows} />
                </div>
              </GlobalFilterProvider>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              TAB: ANALITIKA
          ══════════════════════════════════════════════════════════════════ */}
          {activeTab === "ANALITIKA" && (
            <AnalitikaView
              stats={{
                farmCount: registeredFarmCount,
                activeHectares:
                  parseFloat(dynamicStages.totalActive) ||
                  (totalActiveHectares ?? 0),
                openCases:
                  analyticsSummary?.pendingExpertCases ?? pendingConsultations,
                avgResponseHours: analitikaAvgResponseHours,
              }}
              damageReportTotal={
                analyticsSummary?.disasterMetrics.totalReports ??
                disasterReports.length
              }
              damageReportsByDate={analitikaDamageReportsByDate}
              responseByWeek={analitikaResponseByWeek}
              statusBreakdown={analitikaStatusBreakdown}
              stageHectares={cropStageList}
              barangays={analitikaBarangays}
              dateRangeLabel={
                dateRange === "7d"
                  ? "7 araw"
                  : dateRange === "30d"
                    ? "30 araw"
                    : "Buong Taniman"
              }
              isLoading={pipelineLoading}
              error={null}
            />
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
                    <option value="Bagyo (Typhoon)">Bagyo (Typhoon)</option>
                    <option value="Baha (Flash Flood)">
                      Baha (Flash Flood)
                    </option>
                    <option value="Fall Armyworm">Fall Armyworm</option>
                    <option value="Tagtuyot (Drought)">
                      Tagtuyot (Drought)
                    </option>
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
