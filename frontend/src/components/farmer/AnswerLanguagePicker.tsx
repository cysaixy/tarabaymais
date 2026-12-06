import React from "react";
import { Languages } from "lucide-react";
import { CHAT_LANGUAGE_OPTIONS } from "../../lib/chatLanguage";
import type { ChatLanguage } from "../../services/ai.service";

/** Which language Maisy answers in. */
export const AnswerLanguagePicker: React.FC<{
  value: ChatLanguage;
  onChange: (language: ChatLanguage) => void;
}> = ({ value, onChange }) => (
  <fieldset className="m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0">
    <legend className="float-left mr-1 inline-flex items-center gap-1.5 text-sm font-bold text-gabi">
      <Languages className="h-4 w-4 text-palay" aria-hidden="true" />
      Wika ng sagot:
    </legend>
    <div className="flex flex-1 gap-1 rounded-2xl bg-guhit/70 p-1">
      {CHAT_LANGUAGE_OPTIONS.map((o) => (
        <label
          key={o.value}
          className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl px-2 text-sm font-extrabold transition has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-mais ${
            value === o.value ? "bg-palay text-white shadow-sm" : "text-gabi hover:text-uling"
          }`}
        >
          <input
            type="radio"
            name="wika-ng-sagot"
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="sr-only"
          />
          {o.label}
        </label>
      ))}
    </div>
  </fieldset>
);
