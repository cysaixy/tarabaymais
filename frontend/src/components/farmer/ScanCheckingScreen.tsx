import type React from "react";
import { CheckCircle2, ChevronLeft, Info } from "lucide-react";
import { MaisyImage } from "../MaisyImage";

const CHECK_STEPS = [
  { title: "Tinitingnan ang dahon", note: "Natanggap ang litrato" },
  { title: "Inaalam kung anong sakit", note: "Gamit ang mga gabay ng pagsasaka" },
  { title: "Isinusulat ang payo", note: "Sa simpleng salita" },
];

/** The scanner's "Pagsusuri ng Dahon" screen, shown while the photo is being checked. */
export const ScanCheckingScreen: React.FC<{
  imagePreview: string | null;
  /** 0-2: which of CHECK_STEPS is in progress. */
  checkStep: number;
  onCancel: () => void;
}> = ({ imagePreview, checkStep, onCancel }) => (
  <div className="flex min-h-screen w-full flex-col bg-ulap font-body text-uling">
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col pb-6">
      <header className="flex items-center justify-between gap-3 px-4 pb-3 pt-4">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Ihinto ang pagsusuri at bumalik"
          className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-guhit-strong bg-white text-uling shadow-sm transition active:scale-95"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </button>
        <h1 className="m-0 flex-1 font-display text-[22px] font-black">Pagsusuri ng Dahon</h1>
        <span className="rounded-full bg-[#E3EADF] px-3 py-1.5 font-display text-sm font-extrabold text-palay-dark">
          Dahon
        </span>
      </header>
      <div className="relative mx-4 h-[220px] overflow-hidden rounded-[28px] bg-[#1C3A26]">
        {imagePreview && (
          <img src={imagePreview} alt="Ang litratong sinusuri" className="h-full w-full object-cover" />
        )}
        <div className="scan-sweep" aria-hidden="true" />
      </div>
      <div className="mx-4 mt-3.5 flex items-center gap-2.5">
        <div className="relative h-[124px] w-[100px] shrink-0">
          <MaisyImage
            src="/assets/maisy/maisy-scan.png"
            alt=""
            className="maisy-tilt absolute bottom-0 left-0.5 h-[120px] w-[96px] object-contain"
          />
          {[64, 76, 88].map((left, i) => (
            <span
              key={left}
              aria-hidden="true"
              className="think-dot absolute top-1 h-2 w-2 rounded-full bg-langit"
              style={{ left, animationDelay: `${i * 0.2}s` }}
            />
          ))}
        </div>
        <p
          role="status"
          className="m-0 flex-1 rounded-[18px] rounded-bl-[4px] border border-guhit-strong bg-white px-3.5 py-3 font-display text-base font-extrabold leading-snug"
        >
          Sandali lang, sinusuri ko ang bawat bahagi ng dahon.
        </p>
      </div>
      <section
        aria-label="Mga hakbang ng pagsusuri"
        className="mx-4 mt-3.5 flex flex-col gap-3.5 rounded-3xl border border-guhit-strong bg-white p-4"
      >
        <div className="flex flex-col gap-2">
          <p className="m-0 font-display text-[17px] font-black">Sinusuri pa, sandali lang</p>
          <div className="h-2.5 overflow-hidden rounded-full bg-[#E3EADF]">
            <div
              className="h-full rounded-full bg-palay transition-[width] duration-1000"
              style={{ width: `${((checkStep + 1) / 3) * 90}%` }}
            />
          </div>
          <p className="m-0 text-sm text-gabi">Karaniwang 10 hanggang 20 segundo.</p>
        </div>
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
          {CHECK_STEPS.map((st, i) => (
            <li key={st.title} className="flex items-center gap-3">
              <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center">
                {i < checkStep ? (
                  <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-palay text-white">
                    <CheckCircle2 className="h-[18px] w-[18px]" aria-label="Tapos na" />
                  </span>
                ) : i === checkStep ? (
                  <span
                    aria-label="Ginagawa pa"
                    className="block h-[30px] w-[30px] animate-spin rounded-full border-[3px] border-[#D7E7DA] border-t-palay"
                  />
                ) : (
                  <span aria-label="Susunod" className="block h-[30px] w-[30px] rounded-full border-[2.5px] border-[#C5CFC1]" />
                )}
              </span>
              <div>
                <p className="m-0 font-display text-base font-extrabold leading-tight">{st.title}</p>
                <p className="m-0 text-sm leading-snug text-gabi">{st.note}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <p className="mx-5 mt-3.5 flex items-start gap-2.5 text-[15px] leading-snug text-gabi">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-palay" aria-hidden="true" />
        Huwag munang isara ang app habang sinusuri ang litrato.
      </p>
    </div>
  </div>
);
