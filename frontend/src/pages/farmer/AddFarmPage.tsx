import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Save, MapPin, RefreshCw } from "lucide-react";
import { ApiError } from "../../lib/api";
import { createFarm } from "../../services/farm.service";
import { queueOfflineAction } from "../../services/sync.service";
import { useNetworkStatus } from "../../hooks/useNetworkStatus";
import {
  CAGAYAN_LOCATION_DATA,
  CAGAYAN_MUNICIPALITIES,
} from "../../data/cagayanLocations";
import {
  findNearestBarangay,
  formatAccuracy,
  gpsFillLevel,
} from "../../lib/nearestBarangay";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";
import { B } from "../../lib/farmerStyle";

interface FieldErrors {
  [key: string]: string[] | undefined;
}

const labelClass = "mb-1.5 block font-display text-base font-black text-uling";
const inputClass = B.input;

// Approximate center of Cagayan Valley
const CAGAYAN_CENTER: [number, number] = [17.6137, 121.7271];

/** Mini-map that lets the farmer drag a pin to set coordinates. */
function LocationPicker({
  value,
  onChange,
}: {
  value: { latitude: number; longitude: number } | null;
  onChange: (v: { latitude: number; longitude: number }) => void;
}) {
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  return (
    <div className="w-full min-h-50 rounded-2xl border-2 border-guhit bg-white overflow-hidden">
      <MapContainer
        center={value ? [value.latitude, value.longitude] : CAGAYAN_CENTER}
        zoom={value ? 13 : 10}
        className="w-full h-full"
      >
        <LocationMapController
          mapRef={mapRef}
          markerRef={markerRef}
          value={value}
          onChange={onChange}
        />
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
      </MapContainer>
    </div>
  );
}

function LocationMapController({
  mapRef,
  markerRef,
  value,
  onChange,
}: {
  mapRef: React.MutableRefObject<L.Map | null>;
  markerRef: React.MutableRefObject<L.Marker | null>;
  value: { latitude: number; longitude: number } | null;
  onChange: (value: { latitude: number; longitude: number }) => void;
}) {
  const map = useMap();

  useEffect(() => {
    mapRef.current = map;

    return () => {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (mapRef.current === map) mapRef.current = null;
    };
  }, [map, mapRef, markerRef]);

  // Tap anywhere on the map to drop the pin there.
  useEffect(() => {
    const handleClick = (e: L.LeafletMouseEvent) =>
      onChange({ latitude: e.latlng.lat, longitude: e.latlng.lng });
    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
    };
  }, [map, onChange]);

  useEffect(() => {
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      map.setView(CAGAYAN_CENTER, 10);
      return;
    }

    const position: L.LatLngExpression = [value.latitude, value.longitude];
    if (markerRef.current) {
      markerRef.current.setLatLng(position);
    } else {
      const marker = L.marker(position, { draggable: true });
      marker.on("dragend", () => {
        const currentPosition = marker.getLatLng();
        onChange({
          latitude: currentPosition.lat,
          longitude: currentPosition.lng,
        });
      });
      marker.addTo(map);
      markerRef.current = marker;
    }
    map.setView(position, 13);
  }, [map, markerRef, onChange, value]);

  return null;
}

const AddFarmPage = () => {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [name, setName] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [barangay, setBarangay] = useState("");
  const [areaHectares, setAreaHectares] = useState("");
  const [location, setLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [autoFilled, setAutoFilled] = useState(false);
  const isOffline = useNetworkStatus();

  const availableBarangays = useMemo(() => {
    return municipality ? CAGAYAN_LOCATION_DATA[municipality] || [] : [];
  }, [municipality]);

  const err = (field: string) => fieldErrors[field]?.[0];

  /** Sets the pin and auto-fills Munisipyo/Barangay from the nearest known barangay. */
  const applyLocation = useCallback(
    (
      next: { latitude: number; longitude: number },
      fromGps = false,
      accuracyM?: number,
    ) => {
      setLocation(next);
      const detected = findNearestBarangay(next.latitude, next.longitude);
      const level = fromGps ? gpsFillLevel(accuracyM) : "barangay";
      if (level !== "barangay" && fromGps) {
        // Too rough to name a barangay: fill at most the town and let the
        // farmer pick the barangay (or drag the pin), instead of guessing wrong.
        setAutoFilled(false);
        if (detected && level === "town") {
          setMunicipality(detected.municipality);
          setBarangay("");
        }
        toast.info("Malabo ang nakuhang lokasyon.", {
          description: `${accuracyM != null ? `Layo ng posibleng mali: ${formatAccuracy(accuracyM)}. ` : ""}${
            detected && level === "town"
              ? `Munisipyo: ${detected.municipality}. Pakipili ang Barangay o ilipat ang pin.`
              : "Pakipili ang Munisipyo at Barangay o ilipat ang pin."
          }`,
        });
        return;
      }
      if (detected) {
        setMunicipality(detected.municipality);
        setBarangay(detected.barangay);
        setAutoFilled(true);
        if (fromGps) {
          toast.success("Nakuha ang iyong lokasyon.", {
            description: `Brgy. ${detected.barangay}, ${detected.municipality}. Palitan kung mali.`,
          });
        }
      } else if (fromGps) {
        toast.success("Nakuha ang iyong lokasyon.", {
          description: "Pakipili na lang ang Munisipyo at Barangay.",
        });
      }
    },
    [],
  );

  const handleUseMyLocation = async () => {
    if (!navigator.geolocation) {
      toast.error("Hindi available ang Geolocation sa browser na ito.");
      return;
    }
    setLocating(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation!.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        });
      });
      applyLocation(
        { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
        true,
        pos.coords.accuracy,
      );
    } catch {
      toast.error("Hindi makuha ang iyong lokasyon. Maaari mong pindutin ang mapa.");
    } finally {
      setLocating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    const payload = {
      name: name.trim(),
      municipality: municipality.trim(),
      barangay: barangay.trim(),
      areaHectares: Number(areaHectares),
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
    };

    // When offline, queue for later sync instead of calling the API directly.
    if (isOffline) {
      try {
        await queueOfflineAction({
          actionType: "CREATE_FARM",
          payload,
          displayTitle: "Bagong sakahan",
        });
        toast.success("Naitabi muna sa telepono ang sakahan.", {
          description: "Ipapadala ito kapag may signal na.",
        });
        navigate("/farmer/farms", { replace: true });
      } catch {
        toast.error("Hindi naitabi ang sakahan. Subukan muli.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      await createFarm(payload);
      toast.success("Naidagdag ang sakahan!", {
        description: `Matagumpay na nairehistro ${name.trim()}.`,
      });
      navigate("/farmer/farms", { replace: true });
    } catch (err) {
      console.error("Create farm failed:", err);
      if (err instanceof ApiError) {
        setError(err.message || "Hindi naidagdag ang sakahan.");
        if (err.details && typeof err.details === "object") {
          setFieldErrors(err.details as FieldErrors);
        }
      } else {
        setError("Hindi naidagdag ang sakahan. Pakisubukan muli.");
      }
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-ulap pb-12 font-body text-uling">
      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col">
        <FarmerPageHeader
          eyebrow="Bagong sakahan"
          title="Idagdag ang sakahan mo"
          subtitle="Irehistro ang bagong sakahan"
          backTo="/farmer/farms"
          backLabel="Bumalik sa mga sakahan"
          maisy="happy"
        />

        <form
          onSubmit={handleSubmit}
          className="flex-1 px-5 sm:px-8 pt-6 space-y-5"
        >
          <div>
            <label className={labelClass}>Pangalan ng Sakahan</label>
            <input
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Halimbawa: Sakahan sa Hilaga"
            />
            {err("name") && (
              <p className="mt-1 text-sm font-semibold text-pula">
                {err("name")}
              </p>
            )}
          </div>

          {/* Location capture (optional) — placed first so GPS can fill Munisipyo/Barangay below */}
          <div>
            <label className={labelClass}>Lokasyon (Opsyonal)</label>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={locating}
                className={`flex w-full items-center justify-center gap-2 min-h-13 rounded-xl border-2 ${
                  locating
                    ? "border-dashed border-guhit-strong bg-ulap text-gabi"
                    : "border-palay bg-palay-soft text-palay"
                } px-4 text-base font-semibold transition hover:bg-palay-soft disabled:opacity-60 cursor-pointer`}
              >
                <MapPin className="h-5 w-5" aria-hidden="true" />
                {locating
                  ? "Hinahanap ang lokasyon…"
                  : "Gamitin ang aking Lokasyon"}
              </button>
              {location && (
                <div className="flex items-center gap-2 rounded-xl bg-palay-soft border border-guhit-strong px-3 py-2">
                  <MapPin
                    className="h-4 w-4 text-palay"
                    aria-hidden="true"
                  />
                  <span className="text-sm text-palay">
                    Lokasyon: {location.latitude.toFixed(4)},{" "}
                    {location.longitude.toFixed(4)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLocation(null);
                      setAutoFilled(false);
                    }}
                    className="text-palay hover:text-palay"
                    aria-label="Alisin ang lokasyon"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              )}
              <LocationPicker value={location} onChange={applyLocation} />
            </div>
            <p className="mt-1 text-sm text-gabi">
              Gamitin ang lokasyon mo o pindutin ang mapa. Kusang mapupunan ang bayan at barangay.
            </p>
          </div>

          <div>
            <label className={labelClass}>Munisipyo</label>
            <select
              className={inputClass}
              value={municipality}
              onChange={(e) => {
                setMunicipality(e.target.value);
                setBarangay("");
                setAutoFilled(false);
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
            {err("municipality") && (
              <p className="mt-1 text-sm font-semibold text-pula">
                {err("municipality")}
              </p>
            )}
          </div>

          <div>
            <label className={labelClass}>Barangay</label>
            <select
              className={inputClass}
              value={barangay}
              onChange={(e) => {
                setBarangay(e.target.value);
                setAutoFilled(false);
              }}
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
            {autoFilled && (
              <p className="mt-1 text-sm font-semibold text-palay">
                Napunan ito mula sa iyong lokasyon. Palitan kung mali.
              </p>
            )}
            {err("barangay") && (
              <p className="mt-1 text-sm font-semibold text-pula">
                {err("barangay")}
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
              placeholder="Halimbawa: 2.5"
            />
            {err("areaHectares") && (
              <p className="mt-1 text-sm font-semibold text-pula">
                {err("areaHectares")}
              </p>
            )}
          </div>

          {error && (
            <p className="rounded-2xl bg-pula-soft border-2 border-pula-soft px-4 py-3 text-sm font-semibold text-pula-dark">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-palay text-lg font-black text-white shadow-md transition-colors hover:bg-palay disabled:opacity-60"
            >
              <Save className="h-5 w-5" />
              {submitting ? "Isinasave..." : "I-save ang Sakahan"}
            </button>
            <button
              type="button"
              onClick={() => navigate("/farmer/farms")}
              className="inline-flex min-h-13 items-center justify-center rounded-2xl bg-ulap text-base font-bold text-gabi transition-colors hover:bg-guhit"
            >
              Kanselahin
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddFarmPage;
