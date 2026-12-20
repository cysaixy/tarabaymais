import { MAISY_IMAGES, type MaisyMood } from "./maisyMood";

/** Extra Maisy looks that are not weather moods. */
const EXTRA_MAISY = {
  scan: "/assets/maisy/maisy-scan.png",
  harvest: "/assets/maisy/maisy-harvest.png",
  fan: "/assets/maisy/maisy-fan.png",
  leaf: "/assets/maisy/maisy-leaf.png",
} as const;

export type MaisyLook = MaisyMood | keyof typeof EXTRA_MAISY;

export const maisyImage = (look: MaisyLook): string =>
  look in EXTRA_MAISY ? EXTRA_MAISY[look as keyof typeof EXTRA_MAISY] : MAISY_IMAGES[look as MaisyMood];

/** Every Maisy picture the app can show. */
export const ALL_MAISY_IMAGES: string[] = [
  ...Object.values(MAISY_IMAGES),
  ...Object.values(EXTRA_MAISY),
];

/** Shared Version B class names so every farmer page looks the same. */
export const B = {
  page: "min-h-screen w-full bg-ulap pb-32 font-body text-uling",
  column: "mx-auto w-full max-w-2xl",
  body: "flex flex-col gap-3.5 px-4 pb-6 pt-4",
  card: "flex flex-col gap-3.5 rounded-3xl border border-guhit bg-white p-[18px]",
  h2: "m-0 font-display text-[19px] font-black leading-tight text-uling",
  label: "font-display text-base font-black text-uling",
  /** A form field's label, on its own line above the input. */
  fieldLabel: "mb-1.5 block font-display text-base font-black text-uling",
  input:
    "min-h-14 w-full rounded-2xl border-2 border-guhit-strong bg-white px-4 font-body text-[17px] text-uling outline-none placeholder:text-[#5E6D63] focus:border-palay focus:ring-[3px] focus:ring-mais",
  textarea:
    "min-h-28 w-full rounded-2xl border-2 border-guhit-strong bg-white p-4 font-body text-[17px] text-uling outline-none placeholder:text-[#5E6D63] focus:border-palay focus:ring-[3px] focus:ring-mais",
  primary:
    "inline-flex min-h-[58px] w-full cursor-pointer items-center justify-center gap-2 rounded-[18px] bg-palay px-[18px] font-display text-lg font-black text-white shadow-[0_8px_18px_rgba(35,122,65,0.26)] transition hover:bg-palay-dark active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60",
  secondary:
    "inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[18px] border-2 border-guhit-strong bg-white px-[18px] font-display text-base font-black text-uling transition hover:bg-palay-soft disabled:opacity-60",
  chip: (pressed: boolean) =>
    `inline-flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-4 font-display text-[15px] transition ${
      pressed ? "border-palay bg-palay font-black text-white" : "border-guhit-strong bg-white font-extrabold text-uling"
    }`,
  tile: (pressed: boolean) =>
    `flex min-h-[76px] cursor-pointer items-center gap-2.5 rounded-[18px] border-2 px-3 py-2.5 text-left font-display text-base leading-tight transition ${
      pressed
        ? "border-palay bg-palay-soft font-black text-uling shadow-[inset_0_0_0_1px_#237A41]"
        : "border-guhit bg-white font-extrabold text-uling"
    }`,
  roundButton:
    "flex h-[52px] w-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-guhit-strong bg-white text-uling shadow-sm",
};
