import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { FirebaseError } from "firebase/app";
import type { ConfirmationResult } from "firebase/auth";
import { toast } from "sonner";
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
} from "lucide-react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { OtpInput } from "../../components/OtpInput";
import { FarmerPageHeader } from "../../components/farmer/FarmerPageHeader";
import { B } from "../../lib/farmerStyle";
import { useAuth, isMunicipalRole } from "../../context/authContext";
import {
  sendOtp,
  confirmOtp,
  registerProfile,
  toE164PH,
} from "../../services/auth.service";
import {
  getRecaptchaVerifier,
  clearRecaptchaVerifier,
  auth,
} from "../../firebase";
import { createFarm, createCropCycle } from "../../services/farm.service";

import {
  CAGAYAN_LOCATION_DATA,
  CAGAYAN_MUNICIPALITIES,
} from "../../data/cagayanLocations";
import {
  findNearestBarangay,
  formatAccuracy,
  gpsFillLevel,
} from "../../lib/nearestBarangay";

// Approximate center of Cagayan Valley
const CAGAYAN_CENTER: [number, number] = [17.6137, 121.7271];

/** Map controller — handles click-to-pin and marker management. */
function LocationMapController({
  mapRef,
  markerRef,
  value,
  onChange,
}: {
  mapRef: React.MutableRefObject<L.Map | null>;
  markerRef: React.MutableRefObject<L.Marker | null>;
  value: { latitude: number; longitude: number } | null;
  onChange: (v: { latitude: number; longitude: number }) => void;
}) {
  const map = useMap();

  useEffect(() => {
    mapRef.current = map;
    return () => {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
    };
  }, [map, mapRef, markerRef]);

  useEffect(() => {
    const placeMarker = (latlng: L.LatLng) => {
      if (!markerRef.current) {
        markerRef.current = L.marker(latlng, { draggable: true }).addTo(map);
        markerRef.current.on("dragend", () => {
          const pos = markerRef.current!.getLatLng();
          onChange({ latitude: pos.lat, longitude: pos.lng });
        });
      } else {
        markerRef.current.setLatLng(latlng);
      }
      onChange({ latitude: latlng.lat, longitude: latlng.lng });
    };

    if (value && markerRef.current) {
      markerRef.current.setLatLng([value.latitude, value.longitude]);
    } else if (value && !markerRef.current) {
      placeMarker(L.latLng(value.latitude, value.longitude));
    }

    map.on("click", (e: L.LeafletMouseEvent) => placeMarker(e.latlng));
    return () => { map.off("click"); };
  }, [map, value, onChange, markerRef]);

  return null;
}

/** Mini-map that lets the farmer drag a pin to set coordinates. */
function OnboardingLocationPicker({
  value,
  onChange,
}: {
  value: { latitude: number; longitude: number } | null;
  onChange: (v: { latitude: number; longitude: number }) => void;
}) {
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  return (
    <div className="w-full rounded-2xl border-2 border-guhit bg-white overflow-hidden" style={{ height: 200 }}>
      <MapContainer
        center={value ? [value.latitude, value.longitude] : CAGAYAN_CENTER}
        zoom={value ? 13 : 10}
        style={{ width: "100%", height: "100%" }}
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

const CORN_VARIETIES = [
  "Pioneer 30T60 (Yellow Hybrid)",
  "NK8840 (Syngenta Hybrid)",
  "Dekalb 9118S (Bayer Hybrid)",
  "Bioseed 9909 (Yellow Hybrid)",
  "IPB Var 6 (White Corn)",
  "Lagkitan (Traditional White Glutinous)",
];

const OWNERSHIP_OPTIONS = [
  { key: "owned", label: "Sarili kong lupa" },
  { key: "rented", label: "Inuupahan" },
  { key: "arb", label: "Mula sa repormang agraryo" },
] as const;

const SCOPE_OPTIONS = [
  { key: "medium", label: "1 hanggang 3 ektarya", area: "2.5" },
  { key: "above_medium", label: "Higit 3 hanggang 7 ektarya", area: "4.5" },
] as const;

const choice = (pressed: boolean) =>
  `flex min-h-14 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border-2 px-4 py-2 text-left font-display text-base transition ${
    pressed ? "border-palay bg-palay-soft font-black text-uling" : "border-guhit-strong bg-white font-extrabold text-uling"
  }`;

type Step = 0 | 1 | 2 | 3; // 0 = auth (phone/OTP), 1 = profile, 2 = farm, 3 = crop

const friendlyAuthError = (err: unknown): string => {
  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "auth/invalid-phone-number":
        return "Hindi wasto ang numero ng telepono.";
      case "auth/invalid-verification-code":
        return "Mali ang code. Pakisubukan muli.";
      case "auth/code-expired":
        return "Lipas na ang code. Humingi ng bago.";
      case "auth/too-many-requests":
        return "Masyadong maraming subok. Pakisubukan mamaya.";
      case "auth/operation-not-allowed":
        return "Hindi pa magamit ang pagpasok gamit ang numero. Tumawag sa inyong technician.";
      default:
        return "Nabigo ang pagpapatunay. Pakisubukan muli.";
    }
  }
  return "May problemang teknikal. Pakisubukan muli.";
};

export const FarmerOnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, profile, role, loading: authLoading, refreshProfile } = useAuth();

  // Keep incomplete farmer registrations in onboarding so they can finish their profile.
  useEffect(() => {
    if (!authLoading && user && profile && role) {
      if (profile.role === "FARMER" && !profile.farmerProfile) return;
      navigate(isMunicipalRole(profile.role) ? "/officer/dashboard" : "/farmer", {
        replace: true,
      });
    }
  }, [authLoading, user, profile, role, navigate]);

  const [step, setStep] = useState<Step>(0);
  const [submitting, setSubmitting] = useState(false);
  const createdFarmRef = useRef<string | null>(null);

  // ── Step 0 State: Phone Auth ──────────────────────────────────────────────
  const [authSubStep, setAuthSubStep] = useState<"phone" | "otp">("phone");
  const [otp, setOtp] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(
    null,
  );

  // ── Step 1 State: Farmer Profile ──────────────────────────────────────────
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [rsbsaNumber, setRsbsaNumber] = useState("");
  const [municipality, setMunicipality] = useState("Solana");
  const [barangay, setBarangay] = useState("");
  const [locationAutoFilled, setLocationAutoFilled] = useState(false);

  const availableBarangays = useMemo(() => {
    return CAGAYAN_LOCATION_DATA[municipality] || [];
  }, [municipality]);

  const handleMunicipalityChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextMun = e.target.value;
    setMunicipality(nextMun);
    setBarangay("");
    setLocationAutoFilled(false);
  };

  // ── Step 2 State: Farm Information ────────────────────────────────────────
  const [farmName, setFarmName] = useState("");
  const [ownership, setOwnership] = useState<"owned" | "rented" | "arb">(
    "owned",
  );
  const [scope, setScope] = useState<"medium" | "above_medium">("medium");
  const [areaHectares, setAreaHectares] = useState<string>("2.5");
  const [farmLocation, setFarmLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [farmLocating, setFarmLocating] = useState(false);

  // ── Step 3 State: Crop Cycle ──────────────────────────────────────────────
  const [variety, setVariety] = useState(CORN_VARIETIES[0]);
  const [plantingDate, setPlantingDate] = useState("");

  // ── Phone formatting supporting 09XX XXX XXXX as well as +639XX... ──────────
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value.replace(/\D/g, "");
    if (raw.startsWith("63") && raw.length > 2) {
      raw = "0" + raw.slice(2);
    }
    raw = raw.slice(0, 11);

    if (raw.length <= 4) {
      setPhone(raw);
    } else if (raw.length <= 7) {
      setPhone(`${raw.slice(0, 4)} ${raw.slice(4)}`);
    } else {
      setPhone(`${raw.slice(0, 4)} ${raw.slice(4, 7)} ${raw.slice(7)}`);
    }
  };

  // ── Lifecycle Engine Calculation ──────────────────────────────────────────
  const lifecycle = useMemo(() => {
    const planted = new Date(plantingDate);
    const valid = !isNaN(planted.getTime());
    if (!valid) {
      return { dap: 0, harvestDateStr: "---", stageName: "Pagsisimula" };
    }

    const today = new Date();
    const diffTime = today.getTime() - planted.getTime();
    const diffDays = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));

    const harvestDate = new Date(planted.getTime() + 108 * 24 * 60 * 60 * 1000);
    const months = [
      "Enero",
      "Pebrero",
      "Marso",
      "Abril",
      "Mayo",
      "Hunyo",
      "Hulyo",
      "Agosto",
      "Setyembre",
      "Oktubre",
      "Nobyembre",
      "Disyembre",
    ];
    const harvestDateStr = `${months[harvestDate.getMonth()]} ${harvestDate.getDate()}, ${harvestDate.getFullYear()}`;

    let stageName = "Pagsibol";
    if (diffDays >= 16 && diffDays <= 45) stageName = "Paglaki";
    else if (diffDays >= 46 && diffDays <= 65)
      stageName = "Pamumulaklak";
    else if (diffDays >= 66 && diffDays <= 85)
      stageName = "Pagkakaroon ng butil";
    else if (diffDays >= 86 && diffDays <= 108)
      stageName = "Pagkahinog";
    else if (diffDays > 108) stageName = "Handa nang anihin";

    return { dap: diffDays, harvestDateStr, stageName };
  }, [plantingDate]);

  // ── GPS / map pin → auto-fill Bayan & Barangay ────────────────────────────
  const lastAppliedLocationRef = useRef<string | null>(null);
  const applyFarmLocation = useCallback(
    (
      next: { latitude: number; longitude: number },
      fromGps = false,
      accuracyM?: number,
    ) => {
      setFarmLocation(next);
      // The map re-emits the current pin when it mounts; only auto-fill on a
      // real move so a barangay the farmer corrected by hand is kept.
      const key = `${next.latitude.toFixed(6)},${next.longitude.toFixed(6)}`;
      if (!fromGps && lastAppliedLocationRef.current === key) return;
      lastAppliedLocationRef.current = key;

      const detected = findNearestBarangay(next.latitude, next.longitude);
      const level = fromGps ? gpsFillLevel(accuracyM) : "barangay";
      if (level !== "barangay" && fromGps) {
        // Too rough to name a barangay: fill at most the town and let the
        // farmer pick the barangay, instead of confidently guessing wrong.
        setLocationAutoFilled(false);
        if (detected && level === "town") {
          setMunicipality(detected.municipality);
          setBarangay("");
        }
        toast.info("Malabo ang nakuhang lokasyon.", {
          description: `${accuracyM != null ? `Layo ng posibleng mali: ${formatAccuracy(accuracyM)}. ` : ""}${
            detected && level === "town"
              ? `Bayan: ${detected.municipality}. Pakipili ang iyong Barangay.`
              : "Pakipili ang iyong Bayan at Barangay."
          }`,
        });
        return;
      }
      if (detected) {
        setMunicipality(detected.municipality);
        setBarangay(detected.barangay);
        setLocationAutoFilled(true);
        if (fromGps) {
          toast.success("Nakuha ang iyong lokasyon.", {
            description: `Barangay ${detected.barangay}, ${detected.municipality}. Palitan kung mali.`,
          });
        }
      } else if (fromGps) {
        toast.success("Nakuha ang iyong lokasyon.", {
          description: "Pakipili na lang ang Bayan at Barangay.",
        });
      }
    },
    [],
  );

  const handleUseFarmLocation = async () => {
    if (!navigator.geolocation) {
      toast.error("Hindi makuha ang lokasyon sa teleponong ito.");
      return;
    }
    setFarmLocating(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation!.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        })
      );
      applyFarmLocation(
        { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
        true,
        pos.coords.accuracy,
      );
    } catch {
      toast.error("Hindi makuha ang iyong lokasyon. Piliin na lang ang bayan at barangay.");
    } finally {
      setFarmLocating(false);
    }
  };

  // ── Navigation Back ───────────────────────────────────────────────────────
  const handleBack = () => {
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
    else if (step === 1) {
      // Going back from profile means abandoning the authenticated session.
      void auth.signOut();
      setStep(0);
      setAuthSubStep("phone");
    } else {
      navigate("/login");
    }
  };

  // ── Step 0a: send OTP ─────────────────────────────────────────────────────
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawPhone = phone.replace(/\D/g, "");
    if (rawPhone.length < 10) {
      toast.error("Kulang ang Telepono", {
        description: "Ilagay ang lahat ng 11 numero ng telepono.",
      });
      return;
    }

    setSubmitting(true);
    try {
      // Clear any prior / errored recaptcha verifier so retries work seamlessly
      clearRecaptchaVerifier();
      const verifier = getRecaptchaVerifier();
      const result = await sendOtp(phone, verifier);
      setConfirmation(result);
      setAuthSubStep("otp");
      toast.success("Naipadala na ang code", {
        description: `Ipinadala sa ${toE164PH(phone)}. Ilagay ang 6 na numero.`,
      });
    } catch (err) {
      console.error(err);
      clearRecaptchaVerifier();
      toast.error("Hindi maipadala ang code", {
        description: friendlyAuthError(err),
      });
    } finally {
      setSubmitting(false);
    }
  };

  // ── Step 0b: confirm OTP → advance to profile ─────────────────────────────
  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    if (otp.length !== 6) {
      toast.error("Kulang ang code", {
        description: "Ilagay ang lahat ng 6 na numero.",
      });
      return;
    }

    setSubmitting(true);
    try {
      await confirmOtp(confirmation, otp);
      clearRecaptchaVerifier();
      toast.success("Napatunayan ang Numero", {
        description: "Ipagpatuloy ang pagpaparehistro.",
      });
      setStep(1);
    } catch (err) {
      console.error(err);
      toast.error("Mali ang code", { description: friendlyAuthError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendReset = async () => {
    clearRecaptchaVerifier();
    setOtp("");
    setConfirmation(null);
    setAuthSubStep("phone");
    try {
      if (auth.currentUser) await auth.signOut();
    } catch {
      /* no-op */
    }
  };

  // ── Step 1 Next ───────────────────────────────────────────────────────────
  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      toast.error("Kulang ang Pangalan", {
        description: "Mangyaring ilagay ang pangalan at apelyido.",
      });
      return;
    }
    if (!barangay.trim()) {
      toast.error("Kulang ang Barangay", {
        description: "Mangyaring pumili ng inyong barangay.",
      });
      return;
    }
    setStep(2);
  };

  // ── Step 2 Next ───────────────────────────────────────────────────────────
  const handleStep2Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmName.trim()) {
      toast.error("Kulang ang Pangalan ng Sakahan", {
        description: "Mangyaring ilagay ang pangalan ng bukid.",
      });
      return;
    }
    const numArea = parseFloat(areaHectares);
    if (isNaN(numArea) || numArea <= 0) {
      toast.error("Maling Sukat ng Ektarya", {
        description: "Ang sukat ay dapat positibong numero (halimbawa: 2.5).",
      });
      return;
    }
    setStep(3);
  };

  // ── Step 3 Complete: register profile + farm + crop cycle ─────────────────
  const handleStep3Submit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (submitting) return;

    if (!auth.currentUser) {
      toast.error("Kailangang patunayan muli ang numero", {
        description: "Ilagay muli ang iyong numero at ang bagong code.",
      });
      setStep(0);
      setAuthSubStep("phone");
      return;
    }

    setSubmitting(true);
    const numArea = parseFloat(areaHectares) || 2.5;

    try {
      // Step A: create the backend User + FarmerProfile (UID derived from token).
      await registerProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: toE164PH(phone),
        rsbsaNumber: rsbsaNumber.trim() || undefined,
        preferredLanguage: "filipino",
      });

      // Step B: create the farm (or reuse if a previous attempt already created it).
      let currentFarmId = createdFarmRef.current;
      if (!currentFarmId) {
        const farm = await createFarm({
          name: farmName.trim(),
          municipality,
          barangay: barangay.trim(),
          areaHectares: numArea,
          latitude: farmLocation?.latitude ?? null,
          longitude: farmLocation?.longitude ?? null,
        });
        currentFarmId = farm.id;
        createdFarmRef.current = farm.id;
      }

      // Step C: create the first crop cycle for that farm.
      await createCropCycle(currentFarmId, {
        cropType: "corn",
        variety,
        plantingDate,
        areaHectares: numArea,
      });

      // Request "persistent" storage so the browser never evicts IndexedDB
      // (where Firebase stores the auth token) under storage pressure.
      if (navigator.storage?.persist) {
        navigator.storage.persist().then((granted) => {
          console.log("[Onboarding] Storage persistence granted:", granted);
        }).catch(() => {/* silently ignore if not supported */});
      }

      // Refresh the auth context so guards see the new FARMER profile.
      await refreshProfile();

      toast.success("Maligayang Pagdating sa Tarabay-Mais!", {
        description: `Matagumpay na nairehistro ang sakahan sa ${barangay || municipality}.`,
      });
      navigate("/farmer", { replace: true });
    } catch (err) {
      console.error(err);
      toast.error("Hindi Makumpleto ang Rehistro", {
        description:
          "Tingnan kung may signal at subukan muli.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const heading = [
    { title: "Patunayan ang iyong numero", subtitle: "Padadalhan ka namin ng code sa text." },
    { title: "Kilalanin ka namin", subtitle: "Ang iyong pangalan at lugar." },
    { title: "Ang iyong sakahan", subtitle: "Pangalan, sukat at lokasyon." },
    { title: "Ang iyong tanim", subtitle: "Binhi at petsa ng pagtatanim." },
  ][step];

  return (
    <div className="min-h-screen w-full bg-ulap pb-10 font-body text-uling">
      {/* Invisible reCAPTCHA anchor (required by Firebase Phone Auth) */}
      <div id="recaptcha-container" />

      <div className={B.column}>
        <FarmerPageHeader
          eyebrow="Pagpaparehistro"
          title={heading.title}
          subtitle={heading.subtitle}
          onBack={handleBack}
          backLabel={step === 0 ? "Bumalik sa pagpasok" : "Bumalik sa naunang hakbang"}
          maisy={step === 3 ? "leaf" : "happy"}
        />

        <main className={B.body}>
          {step > 0 && (
            <ol
              aria-label={`Hakbang ${step} sa 3`}
              className="m-0 grid list-none grid-cols-3 gap-2 p-0"
            >
              {["Ikaw", "Sakahan", "Tanim"].map((name, i) => (
                <li key={name} aria-current={step === i + 1 ? "step" : undefined}>
                  <span
                    aria-hidden="true"
                    className={`block h-2 rounded-full ${step >= i + 1 ? "bg-palay" : "bg-guhit-strong"}`}
                  />
                  <span
                    className={`mt-1 block font-display text-[15px] ${
                      step === i + 1 ? "font-black text-palay" : "font-extrabold text-gabi"
                    }`}
                  >
                    {i + 1} · {name}
                  </span>
                </li>
              ))}
            </ol>
          )}

          {/* STEP 0: PHONE AUTH */}
          {step === 0 && authSubStep === "phone" && (
            <form onSubmit={handleSendOtp} className="flex flex-col gap-3.5">
              <div className={B.card}>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-telepono" className={B.label}>
                    Numero ng telepono
                  </label>
                  <input
                    id="rehistro-telepono"
                    type="tel"
                    value={phone}
                    onChange={handlePhoneChange}
                    placeholder="0917 000 0000"
                    required
                    autoComplete="tel"
                    className={B.input}
                  />
                </div>
              </div>
              <button type="submit" disabled={submitting} className={B.primary}>
                {submitting ? "Ipinapadala…" : "Ipadala ang code"}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          )}

          {step === 0 && authSubStep === "otp" && (
            <form onSubmit={handleConfirmOtp} className="flex flex-col gap-3.5">
              <div className={B.card}>
                <div>
                  <h2 className={B.h2}>Ilagay ang code</h2>
                  <p className="m-0 mt-1 text-base text-gabi">
                    Ipinadala namin ang 6 na numero sa <strong className="text-uling">{phone}</strong>.
                  </p>
                </div>
                <OtpInput
                  value={otp}
                  onChange={setOtp}
                  disabled={submitting}
                  autoFocus
                  accent="emerald"
                  ariaLabel="Code na may 6 na numero"
                />
              </div>
              <button type="submit" disabled={submitting || otp.length !== 6} className={B.primary}>
                {submitting ? "Sinusuri…" : "Magpatuloy"}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
              <button type="button" onClick={handleResendReset} className={B.secondary}>
                Palitan ang numero o humingi ng bagong code
              </button>
            </form>
          )}

          {/* STEP 1: FARMER PROFILE */}
          {step === 1 && (
            <form onSubmit={handleStep1Submit} className="flex flex-col gap-3.5">
              <section className={B.card} aria-label="Tungkol sa iyo">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-pangalan" className={B.label}>
                    Pangalan
                  </label>
                  <input
                    id="rehistro-pangalan"
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Juan"
                    required
                    autoComplete="given-name"
                    className={B.input}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-apelyido" className={B.label}>
                    Apelyido
                  </label>
                  <input
                    id="rehistro-apelyido"
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Dela Cruz"
                    required
                    autoComplete="family-name"
                    className={B.input}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-rsbsa" className={B.label}>
                    Numero ng RSBSA <span className="font-body text-[15px] font-normal text-gabi">(hindi kailangan)</span>
                  </label>
                  <input
                    id="rehistro-rsbsa"
                    type="text"
                    value={rsbsaNumber}
                    onChange={(e) => setRsbsaNumber(e.target.value)}
                    placeholder="02-15-01-000-000123"
                    className={B.input}
                  />
                  <p className="m-0 text-[15px] leading-snug text-gabi">
                    Nasa iyong RSBSA ID. Makakatulong ito kapag hihingi ka ng tulong mula sa DA.
                  </p>
                </div>
              </section>

              <section className={B.card} aria-labelledby="rehistro-lugar">
                <h2 id="rehistro-lugar" className={B.h2}>
                  Saan ang iyong lugar?
                </h2>
                <button
                  type="button"
                  onClick={handleUseFarmLocation}
                  disabled={farmLocating}
                  className={B.secondary}
                >
                  <MapPin className="h-5 w-5 text-palay" aria-hidden="true" />
                  {farmLocating ? "Hinahanap ang lokasyon…" : "Gamitin ang lokasyon ko"}
                </button>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-bayan" className={B.label}>
                    Bayan
                  </label>
                  <select
                    id="rehistro-bayan"
                    value={municipality}
                    onChange={handleMunicipalityChange}
                    className={B.input}
                  >
                    {CAGAYAN_MUNICIPALITIES.map((mun) => (
                      <option key={mun} value={mun}>
                        {mun}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-barangay" className={B.label}>
                    Barangay
                  </label>
                  <select
                    id="rehistro-barangay"
                    value={barangay}
                    onChange={(e) => {
                      setBarangay(e.target.value);
                      setLocationAutoFilled(false);
                    }}
                    required
                    className={B.input}
                  >
                    <option value="" disabled>
                      Pumili ng barangay
                    </option>
                    {availableBarangays.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
                {locationAutoFilled && (
                  <p className="m-0 text-[15px] font-bold text-palay">
                    Napunan ito mula sa iyong lokasyon. Palitan kung mali.
                  </p>
                )}
              </section>

              <button type="submit" className={B.primary}>
                Magpatuloy: Ang aking sakahan
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          )}

          {/* STEP 2: FARM INFORMATION */}
          {step === 2 && (
            <form onSubmit={handleStep2Submit} className="flex flex-col gap-3.5">
              <section className={B.card} aria-label="Tungkol sa sakahan">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-sakahan" className={B.label}>
                    Pangalan ng sakahan
                  </label>
                  <input
                    id="rehistro-sakahan"
                    type="text"
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                    placeholder="Halimbawa: Bukid sa Basi"
                    required
                    className={B.input}
                  />
                </div>

                <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                  <legend className={`${B.label} mb-1.5 p-0`}>Kanino ang lupa?</legend>
                  {OWNERSHIP_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={ownership === opt.key}
                      onClick={() => setOwnership(opt.key)}
                      className={choice(ownership === opt.key)}
                    >
                      {opt.label}
                      {ownership === opt.key && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-palay" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </fieldset>

                <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                  <legend className={`${B.label} mb-1.5 p-0`}>Gaano kalaki ang taniman?</legend>
                  {SCOPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={scope === opt.key}
                      onClick={() => {
                        setScope(opt.key);
                        setAreaHectares(opt.area);
                      }}
                      className={choice(scope === opt.key)}
                    >
                      {opt.label}
                      {scope === opt.key && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-palay" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </fieldset>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-sukat" className={B.label}>
                    Eksaktong sukat (ektarya)
                  </label>
                  <input
                    id="rehistro-sukat"
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={areaHectares}
                    onChange={(e) => setAreaHectares(e.target.value)}
                    placeholder="2.5"
                    required
                    className={B.input}
                  />
                </div>
              </section>

              <section className={B.card} aria-labelledby="rehistro-lokasyon">
                <div>
                  <h2 id="rehistro-lokasyon" className={B.h2}>
                    Lokasyon ng sakahan{" "}
                    <span className="font-body text-[15px] font-normal text-gabi">(hindi kailangan)</span>
                  </h2>
                  <p className="m-0 mt-1 text-base leading-snug text-gabi">
                    Pindutin ang mapa kung nasaan ang iyong sakahan, o gamitin ang lokasyon mo ngayon.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleUseFarmLocation}
                  disabled={farmLocating}
                  className={B.secondary}
                >
                  <MapPin className="h-5 w-5 text-palay" aria-hidden="true" />
                  {farmLocating ? "Hinahanap ang lokasyon…" : "Gamitin ang lokasyon ko"}
                </button>
                <OnboardingLocationPicker value={farmLocation} onChange={applyFarmLocation} />
                {farmLocation && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-palay-soft py-1 pl-4 pr-1">
                    <span className="text-base font-bold text-palay-dark">May lokasyon na ang sakahan</span>
                    <button
                      type="button"
                      onClick={() => {
                        setFarmLocation(null);
                        lastAppliedLocationRef.current = null;
                      }}
                      className="min-h-12 cursor-pointer rounded-xl px-3 font-display text-base font-black text-palay-dark underline"
                    >
                      Alisin
                    </button>
                  </div>
                )}
                <p className="m-0 text-base text-gabi">
                  Lugar ng sakahan:{" "}
                  <strong className="text-uling">
                    {barangay ? `Barangay ${barangay}, ` : ""}
                    {municipality}
                  </strong>
                </p>
              </section>

              <button type="submit" className={B.primary}>
                Magpatuloy: Ang aking tanim
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          )}

          {/* STEP 3: CROP CYCLE */}
          {step === 3 && (
            <form onSubmit={handleStep3Submit} className="flex flex-col gap-3.5">
              <section className={B.card} aria-label="Tungkol sa tanim na mais">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-binhi" className={B.label}>
                    Binhi ng mais
                  </label>
                  <select
                    id="rehistro-binhi"
                    value={variety}
                    onChange={(e) => setVariety(e.target.value)}
                    className={B.input}
                  >
                    {CORN_VARIETIES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rehistro-petsa" className={B.label}>
                    Petsa ng pagtatanim
                  </label>
                  <input
                    id="rehistro-petsa"
                    type="date"
                    value={plantingDate}
                    onChange={(e) => setPlantingDate(e.target.value)}
                    required
                    className={B.input}
                  />
                </div>
              </section>

              {plantingDate && <section
                aria-label="Tantiya para sa iyong tanim"
                className="rounded-3xl border border-guhit-strong bg-palay-soft p-[18px]"
              >
                <dl className="m-0 flex flex-col gap-3">
                  <div>
                    <dt className="text-base text-gabi">Yugto ng mais ngayon</dt>
                    <dd className="m-0 font-display text-lg font-black text-palay-dark">
                      {lifecycle.stageName} · {lifecycle.dap} araw mula pagtatanim
                    </dd>
                  </div>
                  <div>
                    <dt className="text-base text-gabi">Inaasahang pag-ani (mga 108 araw)</dt>
                    <dd className="m-0 font-display text-lg font-black text-palay-dark">
                      {lifecycle.harvestDateStr}
                    </dd>
                  </div>
                </dl>
              </section>}

              <button type="submit" disabled={submitting} className={B.primary}>
                {submitting ? "Itinatala…" : "Tapusin ang pagpaparehistro"}
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};

export default FarmerOnboardingPage;
