import { MaisyImage } from "../MaisyImage";
import React from "react";
import { MAISY_IMAGES, type MaisyMood } from "../../lib/maisyMood";

interface MaisyBannerProps {
  /** Small uppercase heading inside the speech bubble, e.g. "Paalala ni Maisy". */
  eyebrow: string;
  children: React.ReactNode;
  mood?: MaisyMood;
  /** Optional button or link under the message. */
  action?: React.ReactNode;
  /** Optional content on the right (summary numbers). */
  aside?: React.ReactNode;
  id?: string;
}

/** Version B banner: a farm landscape with Maisy speaking to the staff member. */
export const MaisyBanner: React.FC<MaisyBannerProps> = ({
  eyebrow,
  children,
  mood = "default",
  action,
  aside,
  id,
}) => (
  <section
    aria-labelledby={id}
    className="relative overflow-hidden rounded-[28px] bg-bukid flex flex-wrap items-end justify-between gap-5 p-5 sm:pl-0 sm:pr-6 sm:py-6 min-h-[200px]"
  >
    <svg
      viewBox="0 0 1100 260"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className="absolute inset-0 h-full w-full"
    >
      <rect width="1100" height="260" fill="#E3F0DC" />
      <circle cx="980" cy="64" r="40" fill="#F6E6A8" />
      <path d="M0 150 L80 104 L150 132 L240 86 L330 128 L420 92 L520 130 L610 96 L700 132 L800 90 L900 126 L1000 98 L1100 120 L1100 260 L0 260 Z" fill="#CBE0C2" />
      <path d="M0 190 C 160 150, 320 182, 470 166 C 620 150, 760 176, 900 160 C 990 150, 1050 164, 1100 156 L1100 260 L0 260 Z" fill="#AED09E" />
      <path d="M742 160 l18 -16 l18 16 z" fill="#8A6A3E" />
      <rect x="746" y="160" width="28" height="14" fill="#B08A55" />
      <path d="M0 222 C 200 196, 480 214, 1100 186 L1100 260 L0 260 Z" fill="#8CBE76" />
      <path d="M0 240 C 220 216, 500 232, 1100 206" fill="none" stroke="#74A961" strokeWidth="3" strokeLinecap="round" />
    </svg>

    <div className="relative flex min-w-0 flex-[1_1_420px] items-end gap-1">
      <MaisyImage
        src={MAISY_IMAGES[mood]}
        alt=""
        className="maisy-mascot hidden h-[150px] w-[120px] shrink-0 object-contain sm:block"
        data-mood={mood}
      />
      <div className="relative mb-0 flex max-w-[460px] flex-col gap-2.5 rounded-[20px] bg-white px-[18px] py-4 shadow-[0_10px_26px_rgba(16,33,23,0.14)] sm:mb-6">
        <span
          aria-hidden="true"
          className="absolute -left-[7px] bottom-[30px] hidden h-3.5 w-3.5 rotate-45 rounded-[3px] bg-white sm:block"
        />
        <p className="m-0 font-display text-sm font-black uppercase tracking-[0.08em] text-palay">
          {eyebrow}
        </p>
        <div id={id} className="m-0 text-[17px] leading-normal text-uling">
          {children}
        </div>
        {action}
      </div>
    </div>

    {aside && <div className="relative flex-[0_1_340px]">{aside}</div>}
  </section>
);
