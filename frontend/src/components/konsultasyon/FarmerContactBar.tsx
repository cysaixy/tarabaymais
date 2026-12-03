import React, { useState } from "react";
import { Check, Copy, MessageSquare, Phone } from "lucide-react";
import type { ConsultationItem } from "./types";
import { copyToClipboard, formatPhoneDisplay, toInternationalPhone } from "./phoneUtils";
import { buttonPlain, buttonPrimary } from "../kaalaman/styles";

export interface FarmerContactBarProps {
  consultation: ConsultationItem;
}

export const FarmerContactBar: React.FC<FarmerContactBarProps> = ({ consultation }) => {
  const [copied, setCopied] = useState(false);
  const { farmerName, barangay } = consultation;
  const phoneText = formatPhoneDisplay(consultation.phone);
  const phone = toInternationalPhone(consultation.phone);

  const handleCopy = async () => {
    if (phone && (await copyToClipboard(phoneText))) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const contact = (href: string, label: string, name: string, icon: React.ReactNode, style: string) =>
    phone ? (
      <a href={href} aria-label={name} className={`${style} flex-1 no-underline md:flex-none`}>
        {icon}
        {label}
      </a>
    ) : (
      <button type="button" disabled className={`${style} flex-1 md:flex-none`}>
        {icon}
        {label}
      </button>
    );

  return (
    <div
      role="group"
      aria-label="Impormasyon sa Pakikipag-ugnayan sa Magsasaka"
      className="flex w-full shrink-0 flex-col justify-between gap-3 border-b border-guhit bg-white px-5 py-4 md:flex-row md:items-center"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mais font-display text-lg font-black text-uling"
        >
          {farmerName.trim().charAt(0).toUpperCase() || "M"}
        </span>
        <div className="min-w-0">
          <p className="m-0 break-words font-display text-lg font-black leading-tight text-uling">{farmerName}</p>
          <p className="m-0 flex flex-wrap gap-x-1.5 text-[15px] text-gabi">
            <span>{barangay}</span>
            <span aria-hidden="true">·</span>
            <span>{phoneText}</span>
          </p>
        </div>
      </div>

      <div className="flex w-full flex-wrap gap-2 md:w-auto">
        {contact(`tel:${phone}`, "Tumawag", `Tumawag kay ${farmerName}`, <Phone className="h-[18px] w-[18px]" aria-hidden="true" />, buttonPrimary)}
        {contact(`sms:${phone}`, "Mag-text", `Mag-text kay ${farmerName}`, <MessageSquare className="h-[18px] w-[18px]" aria-hidden="true" />, buttonPlain)}
        <button
          type="button"
          disabled={!phone}
          onClick={() => void handleCopy()}
          aria-label={copied ? "Nakopya ang numero ng telepono" : `Kopyahin ang numero ni ${farmerName}`}
          className={`${buttonPlain} flex-1 md:flex-none`}
        >
          {copied ? (
            <Check className="h-[18px] w-[18px] text-palay" aria-hidden="true" />
          ) : (
            <Copy className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
          <span aria-live="polite">{copied ? "Nakopya" : "Kopyahin"}</span>
        </button>
      </div>
    </div>
  );
};
