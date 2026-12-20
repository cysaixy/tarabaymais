import type React from "react";
import { LogOut, Sprout } from "lucide-react";

/** One tab in the admin menu; `badge` shows a count when above zero. */
export interface AdminNavItem<K extends string> {
  key: K;
  label: string;
  icon: React.ElementType;
  badge?: number;
}

interface AdminNavProps<K extends string> {
  items: AdminNavItem<K>[];
  activeKey: K;
  onSelect: (key: K) => void;
}

/** The admin dashboard's left menu (tablet and desktop). */
export function AdminSidebar<K extends string>({
  items,
  activeKey,
  onSelect,
  placeLabel,
  initials,
  name,
  roleSubtitle,
  onLogout,
}: AdminNavProps<K> & {
  /** The area under the app name, e.g. "Bayan ng Tuguegarao City". */
  placeLabel: string;
  initials: string;
  name: string;
  roleSubtitle: string;
  onLogout: () => void;
}) {
  return (
    <aside
      aria-label="Menu ng admin"
      className="hidden w-60 shrink-0 flex-col gap-6 border-r border-guhit bg-white px-[18px] py-6 md:flex"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] bg-mais text-uling">
          <Sprout aria-hidden="true" className="h-[26px] w-[26px]" strokeWidth={2.2} />
        </span>
        <span className="flex flex-col">
          <strong className="font-display text-xl font-black leading-tight text-uling">
            TarabayMais
          </strong>
          <span className="text-sm text-gabi">
            {placeLabel}
          </span>
        </span>
      </div>

      <nav aria-label="Pangunahing menu ng admin">
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {items.map(({ key, label, icon: Icon, badge }) => {
            const isActive = activeKey === key;
            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => onSelect(key)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-[50px] w-full cursor-pointer items-center gap-3 rounded-2xl px-3.5 text-left font-display text-base transition ${
                    isActive
                      ? "bg-palay font-black text-white"
                      : "font-extrabold text-uling hover:bg-ulap"
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className="h-[22px] w-[22px] shrink-0"
                    strokeWidth={isActive ? 2.4 : 2}
                  />
                  <span className="flex-1">{label}</span>
                  {badge !== undefined && badge > 0 && (
                    <span
                      aria-label={`${badge} bago`}
                      className={`ml-auto min-w-7 rounded-full px-2 text-center font-display text-sm font-black leading-7 ${
                        key === "PINSALA"
                          ? "bg-pula-soft text-pula-dark"
                          : "bg-langit-soft text-langit-dark"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto flex flex-col gap-3 rounded-[18px] bg-ulap p-3.5">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-langit font-display text-base font-black text-white"
          >
            {initials}
          </span>
          <span className="flex min-w-0 flex-col">
            <strong className="truncate text-[15px] leading-snug text-uling">
              {name}
            </strong>
            <span className="truncate text-sm text-gabi">
              {roleSubtitle}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-guhit-strong bg-white font-display text-[15px] font-extrabold text-uling transition hover:bg-palay-soft"
        >
          <LogOut aria-hidden="true" className="h-[18px] w-[18px]" />
          Mag-logout
        </button>
      </div>
    </aside>
  );
}

/** The admin dashboard's bottom tab bar on phones. */
export function AdminMobileNav<K extends string>({ items, activeKey, onSelect }: AdminNavProps<K>) {
  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-guhit bg-white"
    >
      <div className="grid auto-cols-fr grid-flow-col h-16">
        {items.map(({ key, label, icon: Icon, badge }) => {
          const isActive = activeKey === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden transition ${
                isActive ? "text-palay" : "text-gabi"
              }`}
            >
              {isActive && (
                <span className="absolute top-0 inset-x-3 h-1 rounded-b-full bg-palay" />
              )}
              <div className="relative">
                <Icon
                  className="h-4.5 w-4.5"
                  strokeWidth={isActive ? 2.5 : 2}
                />
                {badge !== undefined && badge > 0 && (
                  <span className="absolute -top-1.5 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[9px] font-black text-slate-900">
                    {badge}
                  </span>
                )}
              </div>
              <span
                className={`max-w-full truncate px-0.5 font-display text-[11px] ${isActive ? "font-black" : "font-bold"}`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
