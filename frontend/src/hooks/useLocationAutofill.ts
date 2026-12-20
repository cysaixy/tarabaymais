import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { findNearestBarangay, formatAccuracy, gpsFillLevel } from "../lib/nearestBarangay";

export type LatLng = { latitude: number; longitude: number };

/** Toast wording, which differs per screen ("Bayan" or "Munisipyo"). */
export interface LocationAutofillMessages {
  /** Rough GPS, town known: the end of the "Malabo" toast's description. */
  roughWithTown: (municipality: string) => string;
  /** Rough GPS, town unknown too. */
  roughNoTown: string;
  /** Precise GPS: the success toast's description. */
  found: (barangay: string, municipality: string) => string;
  /** GPS worked, but no known barangay is nearby. */
  foundUnknown: string;
  /** The phone or browser has no GPS. */
  noGeolocation: string;
  /** Getting the position failed. */
  gpsFailed: string;
}

interface Options {
  setLocation: (next: LatLng) => void;
  setMunicipality: (municipality: string) => void;
  setBarangay: (barangay: string) => void;
  setAutoFilled: (autoFilled: boolean) => void;
  /** Keep it a module constant, so the returned functions stay the same. */
  messages: LocationAutofillMessages;
  /**
   * Ignore a map pin equal to the last one applied. The map sends its current
   * pin again when it opens, which would overwrite a barangay the farmer
   * corrected by hand.
   */
  skipRepeatedPin?: boolean;
}

/**
 * GPS or map pin → Bayan/Munisipyo and Barangay, shared by onboarding and the
 * add-farm screen. A precise fix fills both; a rough one fills at most the town
 * and asks the farmer to pick, rather than guessing a barangay wrong.
 */
export function useLocationAutofill({
  setLocation,
  setMunicipality,
  setBarangay,
  setAutoFilled,
  messages,
  skipRepeatedPin = false,
}: Options) {
  const [locating, setLocating] = useState(false);
  const lastPinRef = useRef<string | null>(null);

  const applyLocation = useCallback(
    (next: LatLng, fromGps = false, accuracyM?: number) => {
      setLocation(next);
      if (skipRepeatedPin) {
        const key = `${next.latitude.toFixed(6)},${next.longitude.toFixed(6)}`;
        if (!fromGps && lastPinRef.current === key) return;
        lastPinRef.current = key;
      }

      const detected = findNearestBarangay(next.latitude, next.longitude);
      const level = fromGps ? gpsFillLevel(accuracyM) : "barangay";
      if (level !== "barangay" && fromGps) {
        setAutoFilled(false);
        if (detected && level === "town") {
          setMunicipality(detected.municipality);
          setBarangay("");
        }
        toast.info("Malabo ang nakuhang lokasyon.", {
          description: `${accuracyM != null ? `Layo ng posibleng mali: ${formatAccuracy(accuracyM)}. ` : ""}${
            detected && level === "town"
              ? messages.roughWithTown(detected.municipality)
              : messages.roughNoTown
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
            description: messages.found(detected.barangay, detected.municipality),
          });
        }
      } else if (fromGps) {
        toast.success("Nakuha ang iyong lokasyon.", { description: messages.foundUnknown });
      }
    },
    [setLocation, setMunicipality, setBarangay, setAutoFilled, messages, skipRepeatedPin],
  );

  const locateMe = useCallback(async () => {
    if (!navigator.geolocation) {
      toast.error(messages.noGeolocation);
      return;
    }
    setLocating(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation!.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        }),
      );
      applyLocation(
        { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
        true,
        pos.coords.accuracy,
      );
    } catch {
      toast.error(messages.gpsFailed);
    } finally {
      setLocating(false);
    }
  }, [applyLocation, messages]);

  /** Forget the last pin, so the same spot fills the fields again. */
  const forgetPin = useCallback(() => {
    lastPinRef.current = null;
  }, []);

  return { applyLocation, locateMe, locating, forgetPin };
}
