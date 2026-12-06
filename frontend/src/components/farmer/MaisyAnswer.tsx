import React, { useId, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ExternalLink,
  Info,
  ShieldCheck,
  UserCheck,
  CircleCheck,
  TriangleAlert,
} from "lucide-react";
import type { ChatGrounding, ChatReview, RagChatSource } from "../../services/ai.service";

const LABELS: Record<
  ChatGrounding,
  { title: string; note: string; icon: typeof Info; tone: string }
> = {
  FULL: {
    title: "Batay sa opisyal na gabay",
    note: "Pindutin ang numero para makita ang pinagkunan.",
    icon: ShieldCheck,
    tone: "bg-palay-soft text-palay-dark",
  },
  PARTIAL: {
    title: "May bahaging walang sanggunian",
    note: "Ang may numero lang ang may pinagkunan. Ang iba ay pangkalahatang kaalaman ng AI.",
    icon: Info,
    tone: "bg-mais-soft text-mais-dark",
  },
  NONE: {
    title: "Walang nahanap na sanggunian",
    note: "Pangkalahatang kaalaman ito ng AI. Magtanong muna sa technician bago ito sundin.",
    icon: AlertTriangle,
    tone: "bg-pula-soft text-pula-dark",
  },
};

interface MaisyAnswerProps {
  text: string;
  sources?: RagChatSource[];
  grounding?: ChatGrounding | null;
  /** Shown at the bottom of the bubble, e.g. the time. */
  footer?: React.ReactNode;
  /** A technician's check of this answer. */
  review?: ChatReview | null;
  /** The "ask a technician" button; off when staff look at the answer. */
  showHelpLink?: boolean;
}

/** One of Maisy's answers, with the passages that prove it. */
export const MaisyAnswer: React.FC<MaisyAnswerProps> = ({
  text,
  sources = [],
  grounding,
  footer,
  review,
  showHelpLink = true,
}) => {
  const id = useId();
  const [openSource, setOpenSource] = useState<number | null>(null);
  const label = grounding ? LABELS[grounding] : null;
  const fromTechnician = sources.some((s) => s.kind === "TECHNICIAN");
  const fullTitle = !fromTechnician
    ? LABELS.FULL.title
    : sources.every((s) => s.kind === "TECHNICIAN")
      ? "Batay sa payo ng technician"
      : "Batay sa gabay at payo ng technician";

  const showSource = (index: number) => {
    setOpenSource(index);
    requestAnimationFrame(() =>
      document.getElementById(`${id}-${index}`)?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }),
    );
  };

  /** **bold**, *italic* and [1] inside one line. */
  const inline = (line: string) =>
    line.split(/(\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|\s*\[\d+\])/g).map((part, i) => {
      const cite = /^\s*\[(\d+)\]$/.exec(part);
      if (cite) {
        const index = Number(cite[1]) - 1;
        if (!sources[index]) return null;
        return (
          <button
            key={i}
            type="button"
            onClick={() => showSource(index)}
            aria-label={`Tingnan ang sanggunian ${index + 1}`}
            className="relative ml-1 inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded-lg bg-palay-soft px-1.5 align-middle font-display text-sm font-black text-palay-dark after:absolute after:-inset-2 after:content-['']"
          >
            {index + 1}
          </button>
        );
      }
      const bold = /^\*\*([^*]+)\*\*$/.exec(part);
      if (bold) return <strong key={i}>{bold[1]}</strong>;
      const italic = /^\*([^*]+)\*$/.exec(part);
      return italic ? <em key={i}>{italic[1]}</em> : part;
    });

  return (
    <div className="flex w-full max-w-[88%] flex-col gap-2 sm:max-w-md">
      <div className="rounded-2xl rounded-tl-none border border-guhit bg-white p-4 text-base font-medium leading-relaxed text-uling shadow-sm">
        <div className="space-y-2">
          {text.split("\n").map((raw, i) => {
            const line = raw.trim();
            if (!line || /^([-*_])\1{2,}$/.test(line)) return null;
            const heading = /^#{1,6}\s+(.*)$/.exec(line);
            if (heading) {
              return (
                <p key={i} className="pt-1 font-display font-black">
                  {inline(heading[1].replace(/\*\*/g, ""))}
                </p>
              );
            }
            const item = /^(?:[-*•]|(\d+[.)]))\s+(.*)$/.exec(line);
            if (item) {
              return (
                <div key={i} className="flex gap-2">
                  <span aria-hidden={!item[1]} className="shrink-0 font-black text-palay">
                    {item[1] ?? "•"}
                  </span>
                  <p className="min-w-0">{inline(item[2])}</p>
                </div>
              );
            }
            return <p key={i}>{inline(line)}</p>;
          })}
        </div>
        {footer}
      </div>

      {review?.status === "CORRECTED" && (
        <div role="note" className="flex gap-2.5 rounded-2xl border-2 border-pula bg-pula-soft px-3.5 py-3 text-pula-dark">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-display text-[15px] font-black leading-snug">
              Sinuri ng technician: may mali ang sagot na ito
            </p>
            {review.note && (
              <p className="mt-1 whitespace-pre-line text-[15px] font-medium leading-snug text-uling">
                <strong>Tamang payo:</strong> {review.note}
              </p>
            )}
          </div>
        </div>
      )}
      {review?.status === "CONFIRMED" && (
        <p className="inline-flex items-center gap-1.5 self-start rounded-full bg-palay-soft px-3 py-1.5 font-display text-sm font-black text-palay-dark">
          <CircleCheck className="h-4 w-4" aria-hidden="true" />
          Sinuri ng technician: tama
        </p>
      )}

      {label && (
        <div className={`flex gap-2.5 rounded-2xl px-3.5 py-3 ${label.tone}`}>
          <label.icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-display text-[15px] font-black leading-snug">
              {grounding === "FULL" ? fullTitle : label.title}
            </p>
            <p className="text-sm font-medium leading-snug">{label.note}</p>
          </div>
        </div>
      )}

      {sources.map((s, i) => {
        const open = openSource === i;
        const pages =
          s.pageStart == null
            ? null
            : s.pageEnd && s.pageEnd !== s.pageStart
              ? `pahina ${s.pageStart}–${s.pageEnd}`
              : `pahina ${s.pageStart}`;
        const origin = [s.source, s.year, pages].filter(Boolean).join(" · ");
        return (
          <div key={i} id={`${id}-${i}`} className="rounded-2xl border border-guhit-strong bg-white">
            <button
              type="button"
              disabled={!s.passage}
              aria-expanded={s.passage ? open : undefined}
              onClick={() => setOpenSource(open ? null : i)}
              className="flex min-h-13 w-full cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left disabled:cursor-default"
            >
              <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg bg-palay-soft font-display text-sm font-black text-palay-dark">
                {s.passage ? i + 1 : <BookOpen className="h-4 w-4" aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-snug text-uling">{s.title}</span>
                <span className="block text-sm leading-snug text-gabi">{origin}</span>
              </span>
              {s.passage && (
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-palay transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              )}
            </button>

            {open && s.passage && (
              <div className="space-y-3 border-t border-guhit px-3.5 py-3 text-[15px] leading-relaxed text-uling">
                {s.quotes && s.quotes.length > 0 ? (
                  <>
                    <p className="font-bold text-gabi">
                      {s.kind === "TECHNICIAN" ? "Eksaktong sinabi ng technician:" : "Eksaktong nakasulat sa gabay:"}
                    </p>
                    {s.quotes.map((q, qi) => (
                      <blockquote key={q} className="m-0 rounded-xl bg-palay-soft px-3 py-2">
                        “{q}”
                        {s.translations?.[qi] && (
                          <span className="mt-1.5 block border-t border-palay/20 pt-1.5 text-gabi">
                            <span className="font-bold">Salin ng AI:</span> {s.translations[qi]}
                          </span>
                        )}
                      </blockquote>
                    ))}
                    <details>
                      <summary className="min-h-11 cursor-pointer content-center font-bold text-palay-dark">
                        Basahin ang buong bahagi
                      </summary>
                      <p className="whitespace-pre-line pt-1">{s.passage}</p>
                    </details>
                  </>
                ) : (
                  <p className="whitespace-pre-line">{s.passage}</p>
                )}
                {s.url && /^https?:\/\//i.test(s.url) && (
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 font-bold text-palay-dark underline"
                  >
                    Buksan ang pinagmulan
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
          </div>
        );
      })}

      {grounding === "NONE" && showHelpLink && (
        <Link
          to="/farmer/expert-request"
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-palay px-4 font-display text-[15px] font-black text-white"
        >
          <UserCheck className="h-5 w-5" aria-hidden="true" />
          Magtanong sa technician
        </Link>
      )}
    </div>
  );
};
