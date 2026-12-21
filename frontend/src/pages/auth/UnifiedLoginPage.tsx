import { MaisyImage } from "../../components/MaisyImage";
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { FirebaseError } from "firebase/app";
import type { ConfirmationResult } from "firebase/auth";
import { toast } from "sonner";
import {
  Sprout,
  ArrowRight,
  UserPlus,
  Building2,
  ChevronLeft,
} from "lucide-react";
import {
  sendOtp,
  confirmOtp,
  getMe,
  toE164PH,
} from "../../services/auth.service";
import { getRecaptchaVerifier, clearRecaptchaVerifier, auth } from "../../firebase";
import { useAuth, isMunicipalRole } from "../../context/authContext";
import { OtpInput } from "../../components/OtpInput";
import { B, maisyImage } from "../../lib/farmerStyle";

type Step = "phone" | "otp";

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
        return "Hindi nakapasok. Pakisubukan muli.";
    }
  }
  return "May problemang teknikal. Pakisubukan muli.";
};

// Both the sign-in step and the signed-in check below raise this notice; one
// id makes the second call update the first instead of stacking a copy.
const STAFF_NOTICE_ID = "staff-redirect";

export const UnifiedLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, profile, role, loading: authLoading, refreshProfile } = useAuth();

  // If already authenticated with a valid profile, skip login screen immediately
  useEffect(() => {
    if (!authLoading && user && profile && role) {
      // Dynamic routing: farmer → /farmer, technician/officer → /technician
      if (role === "FARMER") {
        navigate("/farmer", { replace: true });
      } else {
        // TECHNICIAN or OFFICER → technician dashboard
        toast.info("Account ng kawani", {
          id: STAFF_NOTICE_ID,
          description: "Dinala ka namin sa pahina ng mga kawani.",
        });
        navigate("/technician", { replace: true });
      }
    }
  }, [authLoading, user, profile, role, navigate]);

  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(
    null,
  );
  const [loading, setLoading] = useState(false);

  // Visual phone formatting supporting 09XX XXX XXXX as well as pasted +639XX...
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

  // ── Step 1: send OTP ──────────────────────────────────────────────────────
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawPhone = phone.replace(/\D/g, "");
    if (rawPhone.length < 10) {
      toast.error("Kulang ang Numero ng Telepono", {
        description: "Ilagay ang lahat ng 11 numero ng telepono.",
      });
      return;
    }

    setLoading(true);
    try {
      // Clear any prior / errored recaptcha verifier so retries work seamlessly
      clearRecaptchaVerifier();
      const verifier = getRecaptchaVerifier();
      const result = await sendOtp(phone, verifier);
      setConfirmation(result);
      setStep("otp");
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
      setLoading(false);
    }
  };

  // ── Step 2: confirm OTP → verify role via /auth/me ─────────────────────────
  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    if (otp.length !== 6) {
      toast.error("Kulang ang code", {
        description: "Ilagay ang lahat ng 6 na numero.",
      });
      return;
    }

    setLoading(true);
    try {
      await confirmOtp(confirmation, otp);
      clearRecaptchaVerifier();

      // Request "persistent" storage so the browser never evicts IndexedDB
      // (where Firebase stores the auth token) under storage pressure.
      // This is the correct moment because we have a fresh user gesture.
      if (navigator.storage?.persist) {
        navigator.storage.persist().then((granted) => {
          console.log("[Auth] Storage persistence granted:", granted);
        }).catch(() => {/* silently ignore if not supported */});
      }

      // Confirm the backend profile exists and inspect the role.
      try {
        let me = await refreshProfile().catch(() => null);
        if (!me) {
          await new Promise((r) => setTimeout(r, 400));
          me = await getMe();
        }

        if (isMunicipalRole(me.role)) {
          // A technician/officer logged in through the unified portal — send
          // them to their own area instead.
          toast.info("Account ng kawani", {
            id: STAFF_NOTICE_ID,
            description: "Dinala ka namin sa pahina ng mga kawani.",
          });
          navigate("/technician", { replace: true });
          return;
        }
        if (!me.farmerProfile) {
          toast.info("Kailangan ng Rehistro", {
            description: "Kumpletuhin muna ang iyong impormasyon.",
          });
          navigate("/onboarding", { replace: true });
          return;
        }
        toast.success("Maligayang Pagbabalik, Magsasaka!", {
          description: "Nakapasok ka na sa TarabayMais.",
        });
        navigate("/farmer", { replace: true });
      } catch (profileErr: unknown) {
        const errObj = profileErr as Record<string, unknown> | undefined;
        const isNotRegistered =
          errObj?.status === 401 ||
          (errObj?.response as Record<string, unknown> | undefined)?.status === 401 ||
          (typeof errObj?.message === "string" &&
            errObj.message.includes("Profile not synchronized"));

        if (isNotRegistered) {
          // Authenticated but no profile yet → finish registration.
          toast.info("Kailangan ng Rehistro", {
            description: "Kumpletuhin muna ang iyong impormasyon.",
          });
          navigate("/onboarding", { replace: true });
        } else {
          navigate("/farmer", { replace: true });
        }
      }
    } catch (err) {
      console.error(err);
      toast.error("Mali ang code", { description: friendlyAuthError(err) });
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    // Reset back to phone step so a fresh verifier + code can be requested.
    clearRecaptchaVerifier();
    setOtp("");
    setConfirmation(null);
    setStep("phone");
    // Ensure any lingering half-session is cleared.
    try {
      if (auth.currentUser) await auth.signOut();
    } catch {
      /* no-op */
    }
  };

  const handleOnboardingClick = () => {
    navigate("/onboarding");
  };

  return (
    <div className="min-h-screen w-full bg-ulap pb-10 font-body text-uling">
      {/* Invisible reCAPTCHA anchor (required by Firebase Phone Auth) */}
      <div id="recaptcha-container" />

      <div className="mx-auto w-full max-w-lg">
        <section
          aria-label="Pagbati ni Maisy"
          className="relative h-[300px] overflow-hidden rounded-b-[32px] bg-bukid"
        >
          <svg
            viewBox="0 0 390 360"
            preserveAspectRatio="xMidYMax slice"
            aria-hidden="true"
            className="absolute inset-0 h-full w-full"
          >
            <rect width="390" height="360" fill="#E3F0DC" />
            <circle cx="318" cy="90" r="34" fill="#F6E6A8" />
            <path d="M0 206 L55 160 L105 186 L165 130 L225 174 L285 140 L345 166 L390 146 L390 360 L0 360 Z" fill="#CBE0C2" />
            <path d="M0 252 C 80 216, 150 236, 220 222 C 290 208, 340 230, 390 218 L390 360 L0 360 Z" fill="#AED09E" />
            <path d="M0 298 C 90 270, 210 286, 390 262 L390 360 L0 360 Z" fill="#8CBE76" />
          </svg>

          <p className="absolute left-5 top-5 m-0 inline-flex items-center gap-2.5 font-display text-xl font-black text-uling">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-palay text-white">
              <Sprout className="h-6 w-6" aria-hidden="true" />
            </span>
            TarabayMais
          </p>

          <MaisyImage
            src={maisyImage("happy")}
            alt=""
            className="maisy-mascot pointer-events-none absolute bottom-2 left-3 h-[176px] w-[150px] object-contain"
          />
          <div className="absolute bottom-16 left-[168px] right-4 rounded-[20px] bg-white p-4 shadow-md">
            <p className="m-0 font-display text-sm font-black uppercase tracking-[0.08em] text-palay">Si Maisy</p>
            <p className="m-0 mt-0.5 text-base leading-snug">
              Magandang araw po! Katuwang mo ako sa pagtatanim ng mais.
            </p>
          </div>
        </section>

        <main className="flex flex-col gap-5 px-5 pt-6">
          <div>
            <p className="m-0 font-display text-sm font-black uppercase tracking-[0.08em] text-palay">
              {step === "phone" ? "Hakbang 1 sa 2" : "Hakbang 2 sa 2"}
            </p>
            <h1 className="m-0 mt-0.5 font-display text-[26px] font-black leading-tight">
              {step === "phone" ? "Pumasok sa iyong account" : "Ilagay ang code"}
            </h1>
            <p className="m-0 mt-1 text-[17px] leading-snug text-gabi">
              {step === "phone" ? (
                "Ilagay ang numero ng iyong telepono. Padadalhan ka namin ng code sa text."
              ) : (
                <>
                  Ipinadala namin ang 6 na numero sa <strong className="text-uling">{phone}</strong>.
                </>
              )}
            </p>
          </div>

          {step === "phone" && (
            <form onSubmit={handleSendOtp} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="login-telepono" className={B.label}>
                  Numero ng telepono
                </label>
                <input
                  id="login-telepono"
                  type="tel"
                  value={phone}
                  onChange={handlePhoneChange}
                  placeholder="0917 000 0000"
                  required
                  autoComplete="tel"
                  className={B.input}
                />
              </div>
              <button type="submit" disabled={loading} className={B.primary}>
                {loading ? "Ipinapadala…" : "Ipadala ang code"}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          )}

          {step === "otp" && (
            <form onSubmit={handleConfirmOtp} className="flex flex-col gap-4">
              <OtpInput
                value={otp}
                onChange={setOtp}
                disabled={loading}
                autoFocus
                accent="emerald"
                ariaLabel="Code na may 6 na numero"
              />
              <button type="submit" disabled={loading || otp.length !== 6} className={B.primary}>
                {loading ? "Pumapasok…" : "Pumasok"}
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
              <button type="button" onClick={handleResend} className={B.secondary}>
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                Palitan ang numero o humingi ng bagong code
              </button>
            </form>
          )}

          <div className="border-t border-guhit-strong pt-5">
            <button
              type="button"
              onClick={handleOnboardingClick}
              className="inline-flex min-h-[58px] w-full cursor-pointer items-center justify-center gap-2 rounded-[18px] border-2 border-palay bg-white px-4 font-display text-[17px] font-black text-palay transition hover:bg-palay-soft active:scale-[0.99]"
            >
              <UserPlus className="h-5 w-5 shrink-0" aria-hidden="true" />
              Bagong magsasaka? Magparehistro
            </button>
          </div>

          {isMunicipalRole(role) && (
            <button
              type="button"
              onClick={() => navigate("/technician", { replace: true })}
              className={B.secondary}
            >
              <Building2 className="h-5 w-5" aria-hidden="true" />
              Pumunta sa pahina ng mga kawani
            </button>
          )}

          <p className="m-0 text-center text-[15px] leading-snug text-gabi">
            Lalawigan ng Cagayan
          </p>
        </main>
      </div>
    </div>
  );
};

export default UnifiedLoginPage;
