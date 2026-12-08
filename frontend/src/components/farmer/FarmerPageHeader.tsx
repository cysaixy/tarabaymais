import { MaisyImage } from "../MaisyImage";
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUp, ChevronLeft } from "lucide-react";
import { maisyImage, type MaisyLook } from "../../lib/farmerStyle";

interface FarmerPageHeaderProps {
  title: string;
  /** Small green label above the title. */
  eyebrow?: string;
  subtitle?: React.ReactNode;
  /** Where the back button goes. Defaults to the home page; null hides it. */
  backTo?: string | null;
  /** Runs instead of navigating, e.g. to step back inside a form. */
  onBack?: () => void;
  backLabel?: string;
  /** Maisy in the corner; null hides her. */
  maisy?: MaisyLook | null;
  /** Round buttons on the top right. */
  actions?: React.ReactNode;
  /** Extra content inside the band, under the title. */
  children?: React.ReactNode;
  id?: string;
}

/** Version B page header: a farm landscape band with the title and Maisy. */
export const FarmerPageHeader: React.FC<FarmerPageHeaderProps> = ({
  title,
  eyebrow,
  subtitle,
  backTo = "/farmer",
  onBack,
  backLabel = "Bumalik",
  maisy = "happy",
  actions,
  children,
  id = "pahina-titulo",
}) => {
  const navigate = useNavigate();
  const showBack = backTo !== null || !!onBack;
  const goBack = () => (onBack ? onBack() : navigate(backTo ?? "/farmer"));

  // On long pages (a long chat, a long history) the header scrolls away. A slim
  // bar then keeps the back button in reach, so nobody has to scroll to the top.
  const headerRef = useRef<HTMLElement>(null);
  const [scrolledPast, setScrolledPast] = useState(false);
  useEffect(() => {
    // Scroll events already come at most once per frame; React skips unchanged state.
    const check = () => {
      const header = headerRef.current;
      if (header) setScrolledPast(header.getBoundingClientRect().bottom < 0);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);

  const scrollToTop = () => {
    const smooth = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
  };

  return (
    <>
    {scrolledPast && (
      <div className="fixed inset-x-0 top-[var(--offline-banner-height,0px)] z-40 border-b border-guhit bg-white/95 pt-[env(safe-area-inset-top)] shadow-sm backdrop-blur">
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-2 px-3">
          {showBack && (
            <button
              type="button"
              onClick={goBack}
              aria-label={backLabel}
              className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-guhit-strong bg-white text-uling active:scale-95"
            >
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            </button>
          )}
          <p className="m-0 min-w-0 flex-1 truncate font-display text-lg font-black text-uling">{title}</p>
          <button
            type="button"
            onClick={scrollToTop}
            className="inline-flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-palay-soft px-4 font-display text-[15px] font-black text-palay-dark active:scale-95"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
            Itaas
          </button>
        </div>
      </div>
    )}
    <header
      ref={headerRef}
      aria-labelledby={id}
      className="relative overflow-hidden rounded-b-[28px] bg-bukid px-4 pb-5 pt-4"
    >
      <svg
        viewBox="0 0 390 260"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
        className="absolute inset-0 h-full w-full"
      >
        <rect width="390" height="260" fill="#E3F0DC" />
        <circle cx="300" cy="58" r="26" fill="#F6E6A8" />
        <path d="M0 150 L70 116 L140 140 L210 104 L290 138 L350 112 L390 128 L390 260 L0 260 Z" fill="#CBE0C2" />
        <path d="M0 200 C 100 172, 220 198, 390 176 L390 260 L0 260 Z" fill="#AED09E" />
        <path d="M0 236 C 130 214, 270 230, 390 206 L390 260 L0 260 Z" fill="#8CBE76" />
      </svg>

      <div className="relative flex min-h-[52px] items-center justify-between gap-2">
        {showBack ? (
          <button
            type="button"
            onClick={goBack}
            aria-label={backLabel}
            className="flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-guhit-strong bg-white text-uling shadow-sm transition active:scale-95"
          >
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          </button>
        ) : (
          <span />
        )}
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>

      <div className={`relative mt-3 flex items-end gap-2 ${maisy ? "pr-[112px]" : ""}`}>
        <div className="min-w-0">
          {eyebrow && (
            <p className="m-0 font-display text-sm font-black uppercase tracking-[0.08em] text-palay">
              {eyebrow}
            </p>
          )}
          <h1 id={id} className="m-0 font-display text-[26px] font-black leading-tight text-uling">
            {title}
          </h1>
          {subtitle && <div className="mt-0.5 text-base leading-snug text-[#2F3D35]">{subtitle}</div>}
        </div>
      </div>
      {children && <div className="relative mt-3">{children}</div>}

      {maisy && (
        <MaisyImage
          src={maisyImage(maisy)}
          alt=""
          className="maisy-mascot pointer-events-none absolute bottom-1 right-1 h-[118px] w-[104px] object-contain"
        />
      )}
    </header>
    </>
  );
};
