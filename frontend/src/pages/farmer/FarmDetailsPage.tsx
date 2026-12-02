import { useCallback, useEffect, useState, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  MapPin,
  Sprout,
  Pencil,
  Trash2,
  Save,
  X,
  Calendar,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Ban,
  Settings2,
} from "lucide-react";
import {
  getFarmById,
  updateFarm,
  deleteFarm,
  createCropCycle,
  listCropCycles,
  updateCropCycleStatus,
  deleteCropCycle,
  type Farm,
  type CropCycle,
  type CropStatus,
} from "../../services/farm.service";
import { ApiError } from "../../lib/api";
import { LoadingState } from "../../components/LoadingState";
import { ErrorState } from "../../components/ErrorState";
import { useFarmSelection } from "../../context/farmSelectionContext";
import {
  CAGAYAN_LOCATION_DATA,
  CAGAYAN_MUNICIPALITIES,
} from "../../data/cagayanLocations";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";
import { B } from "../../lib/farmerStyle";

interface FieldErrors {
  [key: string]: string[] | undefined;
}

const STATUS_LABEL: Record<CropCycle["status"], string> = {
  ACTIVE: "Aktibo",
  HARVESTED: "Naani na",
  FAILED: "Nabigo",
  CANCELLED: "Kinansela",
};

const STATUS_STYLE: Record<CropCycle["status"], string> = {
  ACTIVE: "bg-palay-soft text-palay",
  HARVESTED: "bg-mais-soft text-mais-dark",
  FAILED: "bg-pula-soft text-pula-dark",
  CANCELLED: "bg-ulap text-gabi",
};

const labelClass = "mb-1.5 block font-display text-base font-black text-uling";
const inputClass = B.input;

const getLocalDateValue = (): string => {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

const FarmDetailsPage = () => {
  const { farmId = "" } = useParams();
  const navigate = useNavigate();

  // Keep the shared selection in sync when cycles change here.
  const { refresh: refreshSelection } = useFarmSelection();

  const [farm, setFarm] = useState<Farm | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // ── Add crop cycle form ────────────────────────────────────────────────
  const [showCycleForm, setShowCycleForm] = useState(false);
  const [cycleSaving, setCycleSaving] = useState(false);
  const [cycleVariety, setCycleVariety] = useState("");
  const [cyclePlantingDate, setCyclePlantingDate] = useState(
    getLocalDateValue,
  );
  const [cycleHarvestDate, setCycleHarvestDate] = useState("");
  const [cycleArea, setCycleArea] = useState("");
  const [cycleError, setCycleError] = useState<string | null>(null);
  const [cycleFieldErrors, setCycleFieldErrors] = useState<FieldErrors>({});

  // ── Manage a single crop cycle (status change / delete) ────────────────
  const [manageCycle, setManageCycle] = useState<CropCycle | null>(null);
  const [cycleBusy, setCycleBusy] = useState(false);
  const [confirmDeleteCycle, setConfirmDeleteCycle] = useState(false);

  const [name, setName] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [barangay, setBarangay] = useState("");
  const [areaHectares, setAreaHectares] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const availableBarangays = useMemo(() => {
    const list = municipality ? [...(CAGAYAN_LOCATION_DATA[municipality] || [])] : [];
    if (barangay && !list.includes(barangay)) {
      list.unshift(barangay);
    }
    return list;
  }, [municipality, barangay]);

  const fieldErr = (f: string) => fieldErrors[f]?.[0];

  const hydrateForm = useCallback((f: Farm) => {
    setName(f.name);
    setMunicipality(f.municipality);
    setBarangay(f.barangay);
    setAreaHectares(String(Number(f.areaHectares)));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await getFarmById(farmId);
      if (!data) {
        setError(true);
      } else {
        setFarm(data);
        hydrateForm(data);
      }
    } catch (err) {
      console.error("Failed to load farm:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [farmId, hydrateForm]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farm) return;
    setSaving(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const updated = await updateFarm(farm.id, {
        name: name.trim(),
        municipality: municipality.trim(),
        barangay: barangay.trim(),
        areaHectares: Number(areaHectares),
      });
      // Keep the crop cycles from the previous payload (PATCH returns the farm
      // without the nested cycles).
      setFarm({ ...updated, cropCycles: farm.cropCycles });
      setEditing(false);
      toast.success("Nabago na ang sakahan!");
    } catch (err) {
      console.error("Update farm failed:", err);
      if (err instanceof ApiError) {
        setFormError(err.message || "Hindi nabago ang sakahan.");
        if (err.details && typeof err.details === "object") {
          setFieldErrors(err.details as FieldErrors);
        }
      } else {
        setFormError("Hindi nabago ang sakahan. Pakisubukan muli.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!farm) return;
    setDeleting(true);
    try {
      const { deletedCropCycles } = await deleteFarm(farm.id);
      toast.success("Natanggal ang sakahan", {
        description:
          deletedCropCycles > 0
            ? `Kasama ang ${deletedCropCycles} crop cycle.`
            : undefined,
      });
      navigate("/farmer/farms", { replace: true });
    } catch (err) {
      console.error("Delete farm failed:", err);
      const description =
        err instanceof ApiError
          ? err.message
          : "Pakisubukan muli o i-check ang koneksyon.";
      toast.error("Hindi natanggal ang sakahan", { description });
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const resetCycleForm = useCallback(() => {
    setCycleVariety("");
    setCyclePlantingDate(getLocalDateValue());
    setCycleHarvestDate("");
    setCycleArea("");
    setCycleError(null);
    setCycleFieldErrors({});
  }, []);

  const handleAddCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farm) return;
    setCycleSaving(true);
    setCycleError(null);
    setCycleFieldErrors({});
    try {
      const createdCycle = await createCropCycle(farm.id, {
        cropType: "corn",
        variety: cycleVariety.trim() || undefined,
        plantingDate: cyclePlantingDate,
        expectedHarvestDate: cycleHarvestDate || undefined,
        areaHectares: Number(cycleArea),
      });

      // Use the create response immediately so a follow-up refresh failure
      // cannot make a successfully created cycle look like a failed request.
      setFarm((prev) =>
        prev
          ? { ...prev, cropCycles: [...(prev.cropCycles ?? []), createdCycle] }
          : prev,
      );
      let selectionRefreshFailed = false;
      try {
        await refreshSelection();
      } catch (refreshError) {
        console.error("Refresh farm selection failed:", refreshError);
        selectionRefreshFailed = true;
      }

      toast.success("Naidagdag ang pananim!", {
        description: "Available na ito sa mga selector ng pananim.",
      });
      if (selectionRefreshFailed) {
        toast.warning("Naidagdag ang pananim, pero hindi na-refresh ang mga selector.", {
          description: "Pakisubukan muli kapag maayos na ang koneksyon.",
        });
      }
      resetCycleForm();
      setShowCycleForm(false);
    } catch (err) {
      console.error("Create crop cycle failed:", err);
      if (err instanceof ApiError) {
        // The backend area-cap error carries { remainingHectares, ... } in
        // details; surface a clear message either way.
        const details = err.details as
          | { remainingHectares?: number }
          | undefined;
        const remaining =
          details && typeof details.remainingHectares === "number"
            ? ` May natitira pang ${details.remainingHectares.toFixed(2)} ektarya.`
            : "";
        setCycleError(
          (err.message || "Hindi naidagdag ang pananim.") + remaining,
        );
        if (
          err.details &&
          typeof err.details === "object" &&
          !("remainingHectares" in (err.details as object))
        ) {
          setCycleFieldErrors(err.details as FieldErrors);
        }
      } else {
        setCycleError("Hindi naidagdag ang pananim. Pakisubukan muli.");
      }
    } finally {
      setCycleSaving(false);
    }
  };

  // Refresh this farm's cycles locally + the shared selection after a change.
  const refreshCycles = useCallback(async () => {
    if (!farm) return;
    const freshCycles = await listCropCycles(farm.id);
    setFarm((prev) => (prev ? { ...prev, cropCycles: freshCycles } : prev));
    void refreshSelection();
  }, [farm, refreshSelection]);

  const closeManage = useCallback(() => {
    setManageCycle(null);
    setConfirmDeleteCycle(false);
    setCycleBusy(false);
  }, []);

  const handleChangeCycleStatus = async (status: CropStatus) => {
    if (!manageCycle) return;
    setCycleBusy(true);
    try {
      await updateCropCycleStatus(manageCycle.id, status);
      await refreshCycles();
      toast.success("Nabago na ang pananim!", {
        description: `Katayuan: ${STATUS_LABEL[status]}.`,
      });
      closeManage();
    } catch (err) {
      console.error("Update cycle status failed:", err);
      const description =
        err instanceof ApiError
          ? err.message
          : "Pakisubukan muli o i-check ang koneksyon.";
      toast.error("Hindi nabago ang pananim", { description });
      setCycleBusy(false);
    }
  };

  const handleDeleteCycle = async () => {
    if (!manageCycle) return;
    setCycleBusy(true);
    try {
      await deleteCropCycle(manageCycle.id);
      await refreshCycles();
      toast.success("Natanggal ang pananim");
      closeManage();
    } catch (err) {
      console.error("Delete cycle failed:", err);
      const description =
        err instanceof ApiError
          ? err.message
          : "Pakisubukan muli o i-check ang koneksyon.";
      toast.error("Hindi natanggal ang pananim", { description });
      setCycleBusy(false);
      setConfirmDeleteCycle(false);
    }
  };

  const cycles: CropCycle[] = farm?.cropCycles ?? [];

  // Remaining plantable area = farm area − sum of ACTIVE cycle areas.
  const farmArea = farm ? Number(farm.areaHectares) : 0;
  const activeArea = cycles
    .filter((c) => c.status === "ACTIVE")
    .reduce((sum, c) => sum + Number(c.areaHectares), 0);
  const remainingArea = Math.max(0, farmArea - activeArea);

  const cycleFieldErr = (f: string) => cycleFieldErrors[f]?.[0];

  return (
    <div className="min-h-screen w-full bg-ulap pb-12 font-body text-uling">
      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col">
        <FarmerPageHeader
          title={farm ? farm.name : "Detalye ng Sakahan"}
          subtitle={farm ? `${farm.barangay}, ${farm.municipality}` : "Detalye ng sakahan"}
          backTo="/farmer/farms"
          backLabel="Bumalik sa mga sakahan"
          maisy="harvest"
        />

        <main className="flex-1 px-5 sm:px-8 pt-6 space-y-5">
          {loading ? (
            <LoadingState label="Kinukuha ang sakahan..." />
          ) : error || !farm ? (
            <ErrorState
              message="Hindi makita ang sakahang ito. Maaaring natanggal na."
              onRetry={load}
            />
          ) : editing ? (
            <form onSubmit={handleSave} className="space-y-5">
              <div>
                <label className={labelClass}>Pangalan ng Sakahan</label>
                <input
                  className={inputClass}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
                {fieldErr("name") && (
                  <p className="mt-1 text-sm font-semibold text-pula">
                    {fieldErr("name")}
                  </p>
                )}
              </div>
              <div>
                <label className={labelClass}>Munisipyo</label>
                <select
                  className={inputClass}
                  value={municipality}
                  onChange={(e) => {
                    setMunicipality(e.target.value);
                    setBarangay("");
                  }}
                  required
                >
                  <option value="" disabled>
                    Pumili ng Munisipyo
                  </option>
                  {CAGAYAN_MUNICIPALITIES.map((mun) => (
                    <option key={mun} value={mun}>
                      {mun}
                    </option>
                  ))}
                </select>
                {fieldErr("municipality") && (
                  <p className="mt-1 text-sm font-semibold text-pula">
                    {fieldErr("municipality")}
                  </p>
                )}
              </div>
              <div>
                <label className={labelClass}>Barangay</label>
                <select
                  className={inputClass}
                  value={barangay}
                  onChange={(e) => setBarangay(e.target.value)}
                  required
                  disabled={!municipality}
                >
                  <option value="" disabled>
                    {municipality
                      ? "Pumili ng Barangay"
                      : "Pumili muna ng Munisipyo"}
                  </option>
                  {availableBarangays.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
                {fieldErr("barangay") && (
                  <p className="mt-1 text-sm font-semibold text-pula">
                    {fieldErr("barangay")}
                  </p>
                )}
              </div>
              <div>
                <label className={labelClass}>Laki (ektarya)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  className={inputClass}
                  value={areaHectares}
                  onChange={(e) => setAreaHectares(e.target.value)}
                  required
                />
                {fieldErr("areaHectares") && (
                  <p className="mt-1 text-sm font-semibold text-pula">
                    {fieldErr("areaHectares")}
                  </p>
                )}
              </div>

              {formError && (
                <p className="rounded-2xl bg-pula-soft border-2 border-pula-soft px-4 py-3 text-sm font-semibold text-pula-dark">
                  {formError}
                </p>
              )}

              <div className="flex flex-col gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-palay text-lg font-black text-white shadow-md transition-colors hover:bg-palay disabled:opacity-60"
                >
                  <Save className="h-5 w-5" />
                  {saving ? "Isinasave..." : "I-save ang Pagbabago"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setFormError(null);
                    setFieldErrors({});
                    hydrateForm(farm);
                  }}
                  className="inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-ulap text-base font-bold text-gabi transition-colors hover:bg-guhit"
                >
                  <X className="h-5 w-5" />
                  Kanselahin
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Summary card */}
              <div className="rounded-3xl border-2 border-guhit bg-white p-5 shadow-sm space-y-3">
                <p className="flex items-center gap-1.5 text-base font-medium text-gabi">
                  <MapPin className="h-5 w-5 shrink-0 text-gabi/70" />
                  {farm.barangay}, {farm.municipality}
                </p>
                <p className="flex items-center gap-1.5 text-base font-bold text-palay">
                  <Sprout className="h-5 w-5" />
                  {farmArea.toFixed(2)} ektarya (kabuuan)
                </p>
                <div className="flex items-center justify-between rounded-2xl bg-palay-soft px-3.5 py-2.5 text-sm">
                  <span className="font-semibold text-gabi">
                    Natitirang mataniman
                  </span>
                  <span className="font-black text-palay">
                    {remainingArea.toFixed(2)} / {farmArea.toFixed(2)} ektarya
                  </span>
                </div>
              </div>

              {/* Crop cycles */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="font-display text-sm font-black uppercase tracking-wide text-gabi">
                    Mga Pananim ({cycles.length})
                  </h2>
                  {!showCycleForm && (
                    <button
                      type="button"
                      onClick={() => setShowCycleForm(true)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl bg-palay px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-palay"
                    >
                      <Plus className="h-4 w-4" />
                      Magdagdag
                    </button>
                  )}
                </div>

                {/* Add crop cycle form */}
                {showCycleForm && (
                  <form
                    onSubmit={handleAddCycle}
                    className="mb-3 rounded-3xl border-2 border-palay-soft bg-palay-soft/40 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-black text-palay-dark">
                        Bagong pananim
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setShowCycleForm(false);
                          resetCycleForm();
                        }}
                        className="w-9 h-9 rounded-xl bg-white flex items-center justify-center text-gabi hover:bg-ulap"
                        aria-label="Isara"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-bold text-gabi">
                        Uri ng binhi (halimbawa: Hybrid, IPB Var 6)
                      </label>
                      <input
                        className={inputClass}
                        value={cycleVariety}
                        onChange={(e) => setCycleVariety(e.target.value)}
                        placeholder="Opsyonal — default: Mais"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-bold text-gabi">
                        Petsa ng Pagtatanim
                      </label>
                      <input
                        type="date"
                        className={inputClass}
                        value={cyclePlantingDate}
                        max={getLocalDateValue()}
                        onChange={(e) => setCyclePlantingDate(e.target.value)}
                        required
                      />
                      {cycleFieldErr("plantingDate") && (
                        <p className="mt-1 text-sm font-semibold text-pula">
                          {cycleFieldErr("plantingDate")}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-bold text-gabi">
                        Inaasahang Petsa ng Ani (opsyonal)
                      </label>
                      <input
                        type="date"
                        className={inputClass}
                        value={cycleHarvestDate}
                        onChange={(e) => setCycleHarvestDate(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-bold text-gabi">
                        Laki ng Taniman (ektarya)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        inputMode="decimal"
                        className={inputClass}
                        value={cycleArea}
                        onChange={(e) => setCycleArea(e.target.value)}
                        required
                        placeholder={`Halimbawa: 1.5 — natitira: ${remainingArea.toFixed(2)} ektarya`}
                      />
                      {cycleFieldErr("areaHectares") && (
                        <p className="mt-1 text-sm font-semibold text-pula">
                          {cycleFieldErr("areaHectares")}
                        </p>
                      )}
                      <p className="mt-1 text-[13px] font-medium text-gabi">
                        Natitirang mataniman: {remainingArea.toFixed(2)} ektarya sa{" "}
                        {farmArea.toFixed(2)} ektarya
                      </p>
                    </div>

                    {cycleError && (
                      <p className="rounded-2xl bg-pula-soft border-2 border-pula-soft px-4 py-3 text-sm font-semibold text-pula-dark">
                        {cycleError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={cycleSaving}
                      className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-palay text-base font-black text-white shadow-md transition-colors hover:bg-palay disabled:opacity-60"
                    >
                      <Plus className="h-5 w-5" />
                      {cycleSaving ? "Idinadagdag..." : "Idagdag ang Pananim"}
                    </button>
                  </form>
                )}

                {cycles.length === 0 ? (
                  <p className="rounded-2xl border-2 border-dashed border-guhit bg-ulap px-4 py-6 text-center text-sm font-medium text-gabi">
                    Wala pang pananim sa sakahang ito. Magdagdag ng isa para
                    makapagtala ng gawain at obserbasyon.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {cycles.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setManageCycle(c);
                            setConfirmDeleteCycle(false);
                          }}
                          className="w-full rounded-2xl border-2 border-guhit bg-white p-4 flex items-center justify-between gap-3 text-left transition-colors hover:border-guhit-strong hover:bg-palay-soft/40"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-uling capitalize">
                              {c.variety || c.cropType || "Mais"}
                            </p>
                            <p className="flex items-center gap-2 text-sm font-medium text-gabi mt-0.5">
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5" />
                                {new Date(c.plantingDate).toLocaleDateString(
                                  "fil-PH",
                                )}
                              </span>
                              <span className="flex items-center gap-1 text-palay font-bold">
                                <Sprout className="h-3.5 w-3.5" />
                                {Number(c.areaHectares).toFixed(2)} ektarya
                              </span>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={`rounded-full px-3 py-1 text-[13px] font-bold ${STATUS_STYLE[c.status]}`}
                            >
                              {STATUS_LABEL[c.status]}
                            </span>
                            <Settings2 className="h-4 w-4 text-gabi/70" />
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-palay text-base font-black text-white shadow-md transition-colors hover:bg-palay"
                >
                  <Pencil className="h-5 w-5" />
                  I-edit ang Sakahan
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl border-2 border-pula/40 bg-pula-soft text-base font-bold text-pula-dark transition-colors hover:bg-pula-soft"
                >
                  <Trash2 className="h-5 w-5" />
                  Tanggalin ang Sakahan
                </button>
              </div>
            </>
          )}
        </main>

        {/* Delete confirmation */}
        {confirmDelete && farm && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-pula-soft flex items-center justify-center text-pula shrink-0">
                  <Trash2 className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-black text-uling">
                    Tanggalin ang sakahan?
                  </h3>
                  <p className="text-sm font-medium text-gabi">
                    Hindi na ito maibabalik.
                  </p>
                </div>
              </div>
              <p className="text-sm font-medium text-gabi">
                Matatanggal din ang lahat ng pananim (crop cycles) na nakatala
                sa <span className="font-bold">{farm.name}</span>.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-pula text-base font-black text-white transition-colors hover:bg-pula-dark disabled:opacity-60"
                >
                  <Trash2 className="h-5 w-5" />
                  {deleting ? "Tinatanggal..." : "Oo, tanggalin"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-ulap text-base font-bold text-gabi transition-colors hover:bg-guhit"
                >
                  Huwag na
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Manage crop cycle (status / delete) */}
        {manageCycle && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-black text-uling capitalize truncate">
                    {manageCycle.variety || manageCycle.cropType || "Mais"}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-2 text-sm font-medium text-gabi">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[13px] font-bold ${STATUS_STYLE[manageCycle.status]}`}
                    >
                      {STATUS_LABEL[manageCycle.status]}
                    </span>
                    <span className="font-bold text-palay">
                      {Number(manageCycle.areaHectares).toFixed(2)} ektarya
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeManage}
                  disabled={cycleBusy}
                  aria-label="Isara"
                  className="w-10 h-10 shrink-0 rounded-xl bg-ulap flex items-center justify-center text-gabi hover:bg-guhit disabled:opacity-60"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {confirmDeleteCycle ? (
                <div className="space-y-3">
                  <p className="rounded-2xl bg-pula-soft border-2 border-pula-soft px-4 py-3 text-sm font-semibold text-pula-dark">
                    Sigurado ka bang tatanggalin ang pananim na ito? Hindi na
                    ito maibabalik.
                  </p>
                  <button
                    type="button"
                    onClick={handleDeleteCycle}
                    disabled={cycleBusy}
                    className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-pula text-base font-black text-white transition-colors hover:bg-pula-dark disabled:opacity-60"
                  >
                    <Trash2 className="h-5 w-5" />
                    {cycleBusy ? "Tinatanggal..." : "Oo, tanggalin"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCycle(false)}
                    disabled={cycleBusy}
                    className="inline-flex w-full min-h-12 items-center justify-center rounded-2xl bg-ulap text-base font-bold text-gabi transition-colors hover:bg-guhit disabled:opacity-60"
                  >
                    Huwag na
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* Status actions only make sense for an ACTIVE cycle. */}
                  {manageCycle.status === "ACTIVE" ? (
                    <>
                      <p className="text-sm font-black uppercase tracking-wide text-gabi">
                        Baguhin ang katayuan
                      </p>
                      <button
                        type="button"
                        onClick={() => handleChangeCycleStatus("HARVESTED")}
                        disabled={cycleBusy}
                        className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-mais text-base font-black text-white transition-colors hover:bg-kahel disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-5 w-5" />
                        Naani na (Harvested)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeCycleStatus("FAILED")}
                        disabled={cycleBusy}
                        className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-pula-soft text-base font-bold text-pula-dark transition-colors hover:bg-pula-soft disabled:opacity-60"
                      >
                        <AlertTriangle className="h-5 w-5" />
                        Nabigo (Failed)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeCycleStatus("CANCELLED")}
                        disabled={cycleBusy}
                        className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-ulap text-base font-bold text-gabi transition-colors hover:bg-guhit disabled:opacity-60"
                      >
                        <Ban className="h-5 w-5" />
                        Kanselahin (Cancelled)
                      </button>
                    </>
                  ) : (
                    <div className="rounded-2xl bg-ulap border-2 border-guhit px-4 py-3 text-sm font-medium text-gabi">
                      Sarado na ang pananim na ito. Maaari mo pa rin itong
                      tanggalin sa talaan.
                    </div>
                  )}

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCycle(true)}
                      disabled={cycleBusy}
                      className="inline-flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl border-2 border-pula/40 bg-pula-soft text-base font-bold text-pula-dark transition-colors hover:bg-pula-soft disabled:opacity-60"
                    >
                      <Trash2 className="h-5 w-5" />
                      Tanggalin ang Pananim
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default FarmDetailsPage;
