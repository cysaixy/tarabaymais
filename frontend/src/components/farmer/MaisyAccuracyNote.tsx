import React, { useEffect, useState } from "react";
import { UserCheck } from "lucide-react";
import { getChatAccuracy, type ChatAccuracy } from "../../services/chatReview.service";

/**
 * How often technicians found Maisy's answers correct. Shown to farmers only
 * once enough answers were checked, so a few checks can't give a misleading 100%.
 */
export const MaisyAccuracyNote: React.FC = () => {
  const [accuracy, setAccuracy] = useState<ChatAccuracy | null>(null);

  useEffect(() => {
    if (!navigator.onLine) return;
    getChatAccuracy().then(setAccuracy, () => setAccuracy(null));
  }, []);

  if (!accuracy || accuracy.accuracy === null || accuracy.reviewed < accuracy.minimumForFarmers) return null;
  return (
    <p className="mx-4 mt-2 inline-flex items-start gap-1.5 self-start rounded-2xl bg-langit-soft px-3.5 py-2 font-display text-sm font-black text-langit-dark">
      <UserCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        Sinuri ng mga technician: {Math.round(accuracy.accuracy)}% ng sagot ni Maisy ang tama ({accuracy.correct} sa{" "}
        {accuracy.reviewed})
      </span>
    </p>
  );
};
