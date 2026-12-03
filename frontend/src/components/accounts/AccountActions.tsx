import React, { useId, useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, MapPin } from "lucide-react";
import {
  setRsbsaVerified,
  updateAccount,
  type AccountRow,
  type AccountRoleFilter,
} from "../../services/accounts.service";
import { CAGAYAN_MUNICIPALITIES } from "../../data/cagayanLocations";
import { Dialog } from "../kaalaman/Dialog";
import { buttonDanger, buttonPlain, buttonPrimary, inputClass } from "../kaalaman/styles";

interface AccountActionsProps {
  account: AccountRow;
  /** Officers administer accounts; technicians can only verify RSBSA. */
  viewerIsOfficer: boolean;
  viewerId: string | undefined;
  onChanged: () => void;
}

const ROLE_LABEL: Record<AccountRoleFilter, string> = {
  farmer: "Magsasaka",
  technician: "Technician",
  officer: "Opisyal ng Probinsya",
};

type OpenDialog = { kind: "suspend" } | { kind: "municipality" } | { kind: "role"; role: AccountRoleFilter };

const small =
  "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-guhit-strong bg-white px-3 font-display text-sm font-extrabold text-uling hover:bg-ulap disabled:cursor-not-allowed disabled:opacity-60";

/** Suspend or restore, change role, set a staff member's municipality, verify RSBSA. */
export const AccountActions: React.FC<AccountActionsProps> = ({
  account,
  viewerIsOfficer,
  viewerId,
  onChanged,
}) => {
  const fieldId = useId();
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [reason, setReason] = useState("");
  const [municipality, setMunicipality] = useState(account.municipality ?? "");
  const isSelf = account.id === viewerId;
  const isTechnician = account.role === "TECHNICIAN";
  const name = `${account.firstName} ${account.lastName}`.trim();

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      setDialog(null);
      setReason("");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Hindi nabago ang account.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = (
    <button type="button" onClick={() => setDialog(null)} className={buttonPlain}>
      Huwag na
    </button>
  );

  const municipalityField = (
    <>
      <label htmlFor={fieldId} className="mb-1.5 block font-display text-base font-black text-uling">
        Bayan
      </label>
      <select
        id={fieldId}
        value={municipality}
        onChange={(e) => setMunicipality(e.target.value)}
        className={inputClass}
      >
        <option value="" disabled>
          Pumili ng bayan
        </option>
        {CAGAYAN_MUNICIPALITIES.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <p className="m-0 mt-2 text-[15px] text-gabi">
        Mga sakahan, kaso at magsasaka lang sa bayang ito ang makikita niya.
      </p>
    </>
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      {account.role === "FARMER" && account.rsbsaNumber && (
        <button
          type="button"
          disabled={busy}
          aria-pressed={account.rsbsaVerified}
          className={small}
          onClick={() =>
            void run(
              () => setRsbsaVerified(account.id, !account.rsbsaVerified),
              account.rsbsaVerified ? "Inalis ang kumpirmasyon ng RSBSA." : "Nakumpirma ang RSBSA.",
            )
          }
        >
          {account.rsbsaVerified && <BadgeCheck className="h-4 w-4 text-palay" aria-hidden="true" />}
          {account.rsbsaVerified ? "Kumpirmado ang RSBSA" : "Kumpirmahin ang RSBSA"}
        </button>
      )}

      {viewerIsOfficer && !isSelf && (
        <>
          <select
            aria-label={`Palitan ang uri ng account ni ${name}`}
            disabled={busy}
            value={account.role.toLowerCase()}
            onChange={(e) => {
              setMunicipality("");
              setDialog({ kind: "role", role: e.target.value as AccountRoleFilter });
            }}
            className={small}
          >
            {(Object.keys(ROLE_LABEL) as AccountRoleFilter[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
          {isTechnician && (
            <button
              type="button"
              disabled={busy}
              className={`${small} ${account.municipality ? "" : "text-pula-dark"}`}
              onClick={() => {
                setMunicipality(account.municipality ?? "");
                setDialog({ kind: "municipality" });
              }}
            >
              <MapPin className="h-4 w-4 text-palay" aria-hidden="true" />
              {account.municipality || "Pumili ng bayan"}
            </button>
          )}
          {account.isSuspended ? (
            <button
              type="button"
              disabled={busy}
              className={small}
              onClick={() =>
                void run(() => updateAccount(account.id, { isSuspended: false }), "Puwede na muling gamitin ang account.")
              }
            >
              Ibalik
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              className={`${small} text-pula-dark`}
              onClick={() => setDialog({ kind: "suspend" })}
            >
              Suspindihin
            </button>
          )}
        </>
      )}

      {dialog?.kind === "role" && (
        <Dialog
          title="Palitan ang uri ng account?"
          onClose={() => setDialog(null)}
          footer={
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy || (dialog.role === "technician" && !municipality)}
                onClick={() =>
                  void run(
                    () =>
                      updateAccount(account.id, {
                        role: dialog.role,
                        ...(dialog.role === "technician" && { municipality }),
                      }),
                    `${ROLE_LABEL[dialog.role]} na si ${name}.`,
                  )
                }
                className={buttonPrimary}
              >
                Oo, palitan
              </button>
              {cancel}
            </div>
          }
        >
          <p className="m-0 text-base text-uling">
            Magiging <strong>{ROLE_LABEL[dialog.role]}</strong> si <strong>{name}</strong>.{" "}
            {dialog.role === "officer"
              ? "Makikita niya ang buong Cagayan, at mapapamahalaan niya ang mga account at ang Kaalaman."
              : dialog.role === "farmer"
                ? "Mawawala ang access niya sa mga kaso at sa ibang magsasaka."
                : "Piliin ang bayang hahawakan niya."}
          </p>
          {dialog.role === "technician" && <div className="mt-4">{municipalityField}</div>}
        </Dialog>
      )}

      {dialog?.kind === "municipality" && (
        <Dialog
          title={`Saang bayan nakatalaga si ${name}?`}
          onClose={() => setDialog(null)}
          footer={
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy || !municipality}
                onClick={() =>
                  void run(() => updateAccount(account.id, { municipality }), `Nakatalaga na sa ${municipality}.`)
                }
                className={buttonPrimary}
              >
                Itala
              </button>
              {cancel}
            </div>
          }
        >
          {municipalityField}
        </Dialog>
      )}

      {dialog?.kind === "suspend" && (
        <Dialog
          title={`Suspindihin si ${name}?`}
          onClose={() => setDialog(null)}
          footer={
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy || !reason.trim()}
                onClick={() =>
                  void run(
                    () => updateAccount(account.id, { isSuspended: true, reason: reason.trim() }),
                    "Nasuspinde ang account at inilabas sa lahat ng telepono.",
                  )
                }
                className={buttonDanger}
              >
                Oo, suspindihin
              </button>
              {cancel}
            </div>
          }
        >
          <p className="m-0 mb-3 text-base text-uling">Hindi niya magagamit ang account hanggang ibalik mo ito.</p>
          <label htmlFor={fieldId} className="mb-1.5 block font-display text-base font-black text-uling">
            Dahilan
          </label>
          <textarea
            id={fieldId}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`${inputClass} py-2.5`}
          />
        </Dialog>
      )}
    </div>
  );
};
