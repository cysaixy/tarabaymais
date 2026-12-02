import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, MapPin, Sprout, Tractor } from "lucide-react";
import { listFarms, type Farm, type CropCycle } from "../../services/farm.service";
import { LoadingState } from "../../components/LoadingState";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";
import { BottomNav } from "../../components/BottomNav";
import { B } from "../../lib/farmerStyle";

/** Count of ACTIVE crop cycles embedded in the farm payload. */
const activeCycleCount = (farm: Farm): number =>
  (farm.cropCycles ?? []).filter(
    (c) => (c as CropCycle).status === "ACTIVE",
  ).length;

const MyFarmsPage = () => {
  const navigate = useNavigate();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await listFarms();
      setFarms(data);
    } catch (err) {
      console.error("Failed to load farms:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="min-h-screen w-full bg-ulap pb-32 font-body text-uling">
      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col">
        {/* Header */}
        <FarmerPageHeader
          title="Mga Sakahan"
          subtitle="Lahat ng nakarehistrong sakahan mo"
          maisy="harvest"
          backLabel="Bumalik sa Tahanan"
          actions={
            <button
              type="button"
              onClick={() => navigate("/farmer/farms/new")}
              aria-label="Magdagdag ng sakahan"
              className={B.roundButton}
            >
              <Plus className="h-6 w-6" aria-hidden="true" />
            </button>
          }
        />
        <BottomNav active="farms" />

        <main className="flex-1 px-4 sm:px-6 pt-5 space-y-4">
          {loading ? (
            <LoadingState label="Kinukuha ang mga sakahan..." />
          ) : error ? (
            <ErrorState
              message="Hindi makuha ang listahan ng sakahan. Pakisubukan muli."
              onRetry={load}
            />
          ) : farms.length === 0 ? (
            <EmptyState
              icon={<Tractor className="h-12 w-12" />}
              title="Wala pang sakahan"
              message="Magdagdag ng unang sakahan para masimulan ang pagtatala ng pananim."
              action={
                <button
                  type="button"
                  onClick={() => navigate("/farmer/farms/new")}
                  className="inline-flex min-h-13 items-center gap-2 rounded-2xl bg-palay px-6 text-base font-bold text-white shadow-sm transition-colors hover:bg-palay"
                >
                  <Plus className="h-5 w-5" />
                  Magdagdag ng Sakahan
                </button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {farms.map((farm) => {
                const active = activeCycleCount(farm);
                return (
                  <button
                    key={farm.id}
                    type="button"
                    onClick={() => navigate(`/farmer/farms/${farm.id}`)}
                    className="text-left rounded-3xl border-2 border-guhit bg-white p-5 shadow-sm transition-colors hover:border-guhit-strong"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-display text-lg font-black text-uling leading-tight">
                        {farm.name}
                      </h2>
                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-bold ${
                          active > 0
                            ? "bg-palay-soft text-palay"
                            : "bg-ulap text-gabi"
                        }`}
                      >
                        {active > 0 ? `${active} Aktibo` : "Walang aktibo"}
                      </span>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-sm font-medium text-gabi">
                      <MapPin className="h-4 w-4 shrink-0" />
                      {farm.barangay}, {farm.municipality}
                    </p>
                    <p className="mt-3 flex items-center gap-1.5 text-sm font-bold text-palay">
                      <Sprout className="h-4 w-4" />
                      {Number(farm.areaHectares).toFixed(2)} ektarya
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </main>

        {/* Floating Add button (thumb reach) */}
        {!loading && !error && farms.length > 0 && (
          <button
            type="button"
            onClick={() => navigate("/farmer/farms/new")}
            className="fixed md:absolute bottom-6 right-6 inline-flex min-h-14 items-center gap-2 rounded-2xl bg-palay px-6 text-base font-black text-white shadow-xl transition-colors hover:bg-palay z-10"
          >
            <Plus className="h-6 w-6" />
            Magdagdag
          </button>
        )}
      </div>
    </div>
  );
};

export default MyFarmsPage;
