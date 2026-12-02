/**
 * BottomNav — shared farmer navigation, Version B.
 *
 * A floating white bar (Tahanan, Sakahan, Talaan, Maisy) with a big yellow
 * camera button beside it for the leaf scanner. Every target is at least 52px
 * tall and the labels are in Filipino.
 *
 * @param active     current route key
 * @param badgeCount records not yet sent, shown on Talaan
 */
import { useNavigate } from "react-router-dom";
import { Camera, ClipboardList, Home, MessageCircle, Tractor } from "lucide-react";

type NavKey = "home" | "farms" | "history" | "chat" | "scanner";

interface BottomNavItem {
  key: Exclude<NavKey, "scanner">;
  label: string;
  path: string;
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
}

const ITEMS: BottomNavItem[] = [
  { key: "home", label: "Tahanan", path: "/farmer", icon: Home },
  { key: "farms", label: "Sakahan", path: "/farmer/farms", icon: Tractor },
  { key: "history", label: "Talaan", path: "/farmer/history", icon: ClipboardList },
  { key: "chat", label: "Maisy", path: "/farmer/chat", icon: MessageCircle },
];

interface BottomNavProps {
  active?: NavKey;
  badgeCount?: number;
  className?: string;
}

export function BottomNav({ active = "home", badgeCount = 0, className }: BottomNavProps) {
  const navigate = useNavigate();
  const hasBadge = badgeCount > 0;

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-center gap-2.5 px-3 pb-[max(12px,env(safe-area-inset-bottom))] ${className ?? ""}`}
    >
      <nav
        aria-label="Pangunahing menu"
        className="pointer-events-auto flex max-w-md flex-1 items-center justify-around rounded-full border border-guhit bg-white px-1.5 py-1.5 shadow-[0_10px_30px_rgba(16,33,23,0.18)]"
      >
        {ITEMS.map((item) => {
          const isActive = active === item.key;
          const showBadge = item.key === "history" && hasBadge;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.path)}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex min-h-[52px] min-w-[60px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-2 font-display text-[12px] leading-none transition active:scale-95 ${
                isActive ? "bg-palay-soft font-black text-palay-dark" : "font-extrabold text-gabi hover:text-palay"
              }`}
            >
              <span className="relative flex items-center justify-center">
                <item.icon aria-hidden="true" className={`h-[22px] w-[22px] ${isActive ? "stroke-[2.4]" : "stroke-2"}`} />
                {showBadge && (
                  <span
                    aria-label={`${badgeCount} hindi pa naipapadala`}
                    className="absolute -right-2.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-kahel px-1 font-display text-[10px] font-black text-white"
                  >
                    {badgeCount > 9 ? "9+" : badgeCount}
                  </span>
                )}
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>
      <button
        type="button"
        onClick={() => navigate("/farmer/scanner")}
        aria-label="Suriin ang pananim gamit ang kamera"
        aria-current={active === "scanner" ? "page" : undefined}
        className={`pointer-events-auto flex h-[68px] w-[68px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-mais text-uling shadow-[0_10px_24px_rgba(242,193,46,0.45)] ring-4 transition active:scale-95 ${
          active === "scanner" ? "ring-palay" : "ring-white"
        }`}
      >
        <Camera aria-hidden="true" className="h-8 w-8" strokeWidth={2.2} />
      </button>
    </div>
  );
}
