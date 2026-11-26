import React, { useState } from "react";
import { toast } from "sonner";
import {
  setRsbsaVerified,
  updateAccount,
  type AccountRow,
  type AccountRoleFilter,
} from "../../services/accounts.service";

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
  officer: "Officer",
};

/**
 * Per-account admin actions: suspend/restore, change role, set staff
 * municipality, and verify a farmer's RSBSA number. Replaces the old
 * hardcoded technician phone number.
 */
export const AccountActions: React.FC<AccountActionsProps> = ({
  account,
  viewerIsOfficer,
  viewerId,
  onChanged,
}) => {
  const [busy, setBusy] = useState(false);
  const isSelf = account.id === viewerId;
  const isStaff = account.role !== "FARMER";

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hindi na-update ang account.");
    } finally {
      setBusy(false);
    }
  };

  const toggleSuspend = () => {
    if (account.isSuspended) {
      void run(() => updateAccount(account.id, { isSuspended: false }), "Naibalik ang access.");
      return;
    }
    const reason = window.prompt(
      `Dahilan ng pag-suspend kay ${account.firstName} ${account.lastName}:`,
    );
    if (!reason?.trim()) return;
    void run(
      () => updateAccount(account.id, { isSuspended: true, reason: reason.trim() }),
      "Na-suspend ang account at na-logout sa lahat ng device.",
    );
  };

  const changeRole = (role: AccountRoleFilter) => {
    if (role === account.role.toLowerCase()) return;
    if (!window.confirm(`Gawing ${ROLE_LABEL[role]} si ${account.firstName} ${account.lastName}?`)) return;
    void run(() => updateAccount(account.id, { role }), `Ginawang ${ROLE_LABEL[role]}.`);
  };

  const editMunicipality = () => {
    const value = window.prompt(
      "Munisipyong hawak (iwanang blangko para sa buong probinsya):",
      account.municipality ?? "",
    );
    if (value === null) return;
    void run(
      () => updateAccount(account.id, { municipality: value.trim() || null }),
      value.trim() ? `Itinalaga sa ${value.trim()}.` : "Buong probinsya na ang saklaw.",
    );
  };

  const btn =
    "min-h-9 rounded-[10px] border border-[#dde3d8] bg-white px-2.5 text-[12px] font-bold hover:bg-[#eef3e8] disabled:opacity-50 cursor-pointer";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!isStaff && account.rsbsaNumber ? (
        <button
          type="button"
          disabled={busy}
          className={btn}
          onClick={() =>
            void run(
              () => setRsbsaVerified(account.id, !account.rsbsaVerified),
              account.rsbsaVerified ? "Inalis ang beripikasyon ng RSBSA." : "Na-verify ang RSBSA.",
            )
          }
        >
          {account.rsbsaVerified ? "✓ RSBSA" : "I-verify RSBSA"}
        </button>
      ) : null}

      {viewerIsOfficer && !isSelf ? (
        <>
          <select
            aria-label="Palitan ang role"
            disabled={busy}
            value={account.role.toLowerCase()}
            onChange={(e) => changeRole(e.target.value as AccountRoleFilter)}
            className="min-h-9 rounded-[10px] border border-[#dde3d8] bg-white px-2 text-[12px] font-bold cursor-pointer"
          >
            {(Object.keys(ROLE_LABEL) as AccountRoleFilter[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
          {isStaff ? (
            <button type="button" disabled={busy} className={btn} onClick={editMunicipality}>
              {account.municipality ? `📍 ${account.municipality}` : "📍 Buong probinsya"}
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={toggleSuspend}
            className={`${btn} ${account.isSuspended ? "text-[#0a6b45]" : "text-[#9b1c1c]"}`}
          >
            {account.isSuspended ? "Ibalik" : "I-suspend"}
          </button>
        </>
      ) : null}
    </div>
  );
};
