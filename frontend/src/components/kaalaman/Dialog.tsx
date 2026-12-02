import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface DialogProps {
  title: string;
  onClose: () => void;
  /** Buttons that stay visible below the scrolling content. */
  footer?: React.ReactNode;
  wide?: boolean;
  children: React.ReactNode;
}

/** Window over the page; closes with Escape and returns focus to where it was. */
export const Dialog: React.FC<DialogProps> = ({ title, onClose, footer, wide = false, children }) => {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center bg-uling/40 sm:items-center sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl ${
          wide ? "max-w-3xl" : "max-w-lg"
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-guhit px-5 py-4">
          <h2 id={titleId} className="m-0 min-w-0 break-words font-display text-xl font-black text-uling">
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Isara"
            className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-guhit-strong text-uling hover:bg-ulap"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-guhit px-5 py-4">{footer}</div>}
      </div>
    </div>
  );
};
