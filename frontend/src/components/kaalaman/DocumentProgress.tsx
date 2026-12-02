import React from "react";
import { AlertTriangle, Check, Clock, Loader2 } from "lucide-react";
import type { KnowledgeDocument } from "../../services/knowledge.service";

const STEPS = ["Pagbasa", "Paglilinis", "Pag-iimbak", "Pagsusuri", "Ginagamit na"];

/** Position in STEPS of the step the document is in now. */
function currentStep({ status, stage }: Pick<KnowledgeDocument, "status" | "stage">): number {
  if (status === "ACTIVE") return 4;
  if (status === "REVIEW") return 3;
  if (stage === "EMBEDDING") return 2;
  return stage === "CLEANING" || stage === "ENRICHING" ? 1 : 0;
}

/** Where a document is on its way from upload to Maisy's answers. */
export const DocumentProgress: React.FC<{ document: KnowledgeDocument }> = ({ document }) => {
  const { status, error } = document;

  if (status === "FAILED") {
    return (
      <div className="flex gap-2 rounded-xl bg-pula-soft px-3 py-2.5 text-pula-dark">
        <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
        <p className="m-0 min-w-0 break-words text-[15px] leading-snug">
          <strong>Hindi natuloy.</strong> {error}
        </p>
      </div>
    );
  }
  if (status === "PENDING") {
    return (
      <p className="m-0 flex items-center gap-2 text-[15px] font-bold text-gabi">
        <Clock aria-hidden="true" className="h-5 w-5" /> Naghihintay sa pila
      </p>
    );
  }

  const current = currentStep(document);
  return (
    <ol aria-label="Mga hakbang" className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0">
      {STEPS.map((label, i) => {
        const done = i < current || status === "ACTIVE";
        const active = i === current && !done;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className={`flex items-center gap-1.5 text-[15px] ${
              active
                ? `rounded-full px-2.5 font-black ${
                    status === "REVIEW" ? "bg-mais-soft text-mais-dark" : "bg-langit-soft text-langit-dark"
                  }`
                : done
                  ? "font-bold text-palay-dark"
                  : "text-gabi"
            }`}
          >
            {done ? (
              <Check aria-hidden="true" className="h-4 w-4" strokeWidth={3} />
            ) : active && status === "PROCESSING" ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current opacity-60" />
            )}
            {label}
          </li>
        );
      })}
    </ol>
  );
};
