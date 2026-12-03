import React, { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Search, Users } from "lucide-react";
import {
  getAccounts,
  type AccountRoleFilter,
  type AccountRow,
  type AccountStatusFilter,
  type AccountsResponse,
} from "../../services/accounts.service";
import { tagalogRelativeTime } from "../../lib/relativeTime";
import { EmptyState } from "../EmptyState";
import { formatPhoneDisplay } from "../konsultasyon/phoneUtils";
import { AccountActions } from "./AccountActions";
import { useAuth } from "../../context/authContext";

const ROLE_CHIPS: { key: AccountRoleFilter; label: string }[] = [
  { key: "farmer", label: "Magsasaka" },
  { key: "technician", label: "Technician" },
  { key: "officer", label: "Opisyal ng Probinsya" },
];

const SuspendedPill: React.FC<{ reason?: string | null }> = ({ reason }) => (
  <span
    title={reason ?? undefined}
    className="inline-flex items-center rounded-full bg-uling px-2.5 py-1 text-sm font-display font-black text-white"
  >
    Nakasuspinde
  </span>
);

const PAGE_SIZE = 50;

const STATUS_CHIPS: { key: AccountStatusFilter; label: string }[] = [
  { key: "all", label: "Lahat" },
  { key: "active", label: "Aktibo" },
  { key: "inactive", label: "Hindi Aktibo" },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("fil-PH", { year: "numeric", month: "short", day: "numeric" });
}

const StatusPill: React.FC<{ active: boolean }> = ({ active }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-display font-black ${
      active ? "bg-palay-soft text-palay" : "bg-pula-soft text-pula-dark"
    }`}
  >
    <span
      className={`h-1.5 w-1.5 rounded-full ${active ? "bg-palay" : "bg-pula-dark"}`}
      aria-hidden="true"
    />
    {active ? "Aktibo" : "Hindi Aktibo"}
  </span>
);

const locationLabel = (a: AccountRow) => {
  if (a.role === "OFFICER") return "Buong Cagayan";
  if (a.role === "TECHNICIAN") return a.municipality || "Walang nakatalagang bayan";
  return [a.barangay, a.municipality].filter(Boolean).join(", ") || "Walang sakahan";
};

export const AccountsView: React.FC = () => {
  const { role: viewerRole, profile } = useAuth();
  const viewerIsOfficer = viewerRole === "OFFICER";
  const [roleFilter, setRoleFilter] = useState<AccountRoleFilter>("farmer");
  const [status, setStatus] = useState<AccountStatusFilter>("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AccountsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Debounce typing so we don't query on every keystroke.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getAccounts({
        status,
        role: roleFilter,
        page,
        pageSize: PAGE_SIZE,
        ...(search ? { search } : {}),
      });
      setData(result);
    } catch {
      setError("Hindi makuha ang mga account. Subukan muli.");
    } finally {
      setLoading(false);
    }
  }, [status, roleFilter, search, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = data?.counts;
  const months = data?.inactivityMonths ?? 6;
  const total = data?.pagination.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const accounts = data?.accounts ?? [];

  return (
    <div>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-5 font-body text-uling sm:px-7">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="m-0 font-display text-[28px] font-black leading-tight sm:text-[32px]">
              Mga Account
            </h1>
            <p className="mt-1.5 text-sm font-semibold text-gabi">
              Kusang nagiging <b>Hindi Aktibo</b> ang account na walang gamit nang{" "}
              {months} buwan. Babalik itong Aktibo kapag ginamit muli.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-guhit bg-white px-4 text-[15px] font-bold hover:bg-ulap disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Kunin muli
          </button>
        </header>

        <section className="bg-white border border-guhit rounded-3xl p-4 sm:p-6 flex flex-col gap-4 ">
          {/* Role filter */}
          <div role="tablist" aria-label="Uri ng account" className="flex flex-wrap gap-2">
            {ROLE_CHIPS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={roleFilter === key}
                onClick={() => {
                  setRoleFilter(key);
                  setPage(1);
                }}
                className={`min-h-11 rounded-2xl border-2 px-4 text-[15px] font-display font-black cursor-pointer ${
                  roleFilter === key
                    ? "border-palay bg-palay-soft text-palay"
                    : "border-guhit bg-white text-uling hover:bg-ulap"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Filters */}
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div role="tablist" aria-label="Katayuan ng account" className="flex flex-wrap gap-2">
              {STATUS_CHIPS.map(({ key, label }) => {
                const selected = status === key;
                const count = counts?.[key];
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setStatus(key);
                      setPage(1);
                    }}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-display font-black transition cursor-pointer ${
                      selected
                        ? "bg-uling text-white"
                        : "bg-ulap text-uling hover:bg-palay-soft"
                    }`}
                  >
                    {label}
                    {count !== undefined && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-sm ${
                          selected ? "bg-white/20" : "bg-white"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <label className="relative md:ml-auto md:w-80">
              <span className="sr-only">Maghanap</span>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gabi"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Pangalan, telepono, o barangay"
                className="w-full min-h-11 rounded-2xl border-2 border-guhit bg-white pl-10 pr-3 text-[15px] font-semibold outline-none focus:border-palay"
              />
            </label>
          </div>

          {/* Body */}
          {error ? (
            <div className="rounded-2xl bg-pula-soft px-4 py-3 text-[15px] font-bold text-pula-dark">
              {error}
            </div>
          ) : loading && !data ? (
            <div className="flex items-center justify-center gap-2 py-16 text-[15px] font-bold text-gabi">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              Kinukuha ang mga account…
            </div>
          ) : accounts.length === 0 ? (
            <EmptyState
              icon={<Users className="h-12 w-12" />}
              title="Walang account"
              message="Walang tumugmang account sa hinahanap mo."
            />
          ) : (
            <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-[15px]">
                  <thead>
                    <tr className="border-b-2 border-ulap text-sm text-gabi">
                      <th className="py-2.5 pr-3 font-bold">Pangalan</th>
                      <th className="py-2.5 pr-3 font-bold">Telepono</th>
                      <th className="py-2.5 pr-3 font-bold">Lokasyon</th>
                      <th className="py-2.5 pr-3 font-bold text-right">Sakahan</th>
                      <th className="py-2.5 pr-3 font-bold">Huling ginamit</th>
                      <th className="py-2.5 pr-3 font-bold">Nagparehistro</th>
                      <th className="py-2.5 pr-3 font-bold">Katayuan</th>
                      <th className="py-2.5 font-bold">Gagawin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((a) => (
                      <tr key={a.id} className="border-b border-ulap last:border-0">
                        <td className="py-3 pr-3">
                          <p className="font-display font-black">
                            {a.firstName} {a.lastName}
                          </p>
                          {a.rsbsaNumber && (
                            <p className="text-sm font-semibold text-gabi">
                              RSBSA {a.rsbsaNumber}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-3 font-semibold tabular-nums whitespace-nowrap">{formatPhoneDisplay(a.phone)}</td>
                        <td className="py-3 pr-3 font-semibold">{locationLabel(a)}</td>
                        <td className="py-3 pr-3 text-right font-bold tabular-nums">{a.farmCount}</td>
                        <td className="py-3 pr-3 font-semibold" title={formatDate(a.lastActiveAt)}>
                          {tagalogRelativeTime(a.lastActiveAt)}
                        </td>
                        <td className="py-3 pr-3 font-semibold text-gabi">
                          {formatDate(a.createdAt)}
                        </td>
                        <td className="py-3 pr-3">
                          {a.isSuspended ? (
                            <SuspendedPill reason={a.suspendedReason ?? null} />
                          ) : (
                            <StatusPill active={a.isActive} />
                          )}
                        </td>
                        <td className="py-3">
                          <AccountActions
                            account={a}
                            viewerIsOfficer={viewerIsOfficer}
                            viewerId={profile?.id}
                            onChanged={() => void load()}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <ul className="md:hidden flex flex-col gap-3">
                {accounts.map((a) => (
                  <li key={a.id} className="rounded-2xl border border-guhit p-4 flex flex-col gap-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[16px] font-display font-black leading-snug">
                        {a.firstName} {a.lastName}
                      </p>
                      {a.isSuspended ? (
                        <SuspendedPill reason={a.suspendedReason ?? null} />
                      ) : (
                        <StatusPill active={a.isActive} />
                      )}
                    </div>
                    <p className="text-[15px] font-semibold tabular-nums">{formatPhoneDisplay(a.phone)}</p>
                    <p className="text-[15px] font-semibold text-gabi">
                      {locationLabel(a)} · {a.farmCount} sakahan
                    </p>
                    <p className="text-sm font-semibold text-gabi">
                      Huling ginamit: {tagalogRelativeTime(a.lastActiveAt)}
                    </p>
                    <AccountActions
                      account={a}
                      viewerIsOfficer={viewerIsOfficer}
                      viewerId={profile?.id}
                      onChanged={() => void load()}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Pagination */}
          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between gap-3 border-t border-ulap pt-4">
              <p className="text-sm font-semibold text-gabi">
                Pahina {page} ng {lastPage} · {total} account
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => p - 1)}
                  className="min-h-11 rounded-2xl border-2 border-guhit px-4 text-[15px] font-bold disabled:opacity-50 cursor-pointer"
                >
                  Nakaraan
                </button>
                <button
                  type="button"
                  disabled={page >= lastPage || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="min-h-11 rounded-2xl border-2 border-guhit px-4 text-[15px] font-bold disabled:opacity-50 cursor-pointer"
                >
                  Susunod
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
