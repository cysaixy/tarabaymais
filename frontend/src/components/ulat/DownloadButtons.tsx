import React from "react";
import { Download, FileText, Loader2 } from "lucide-react";
import type { ExportFormat } from "../../services/analytics.service";

export interface DownloadButtonsProps {
  onDownload: (format: ExportFormat) => Promise<void>;
  isDownloading: boolean;
  downloadSuccess: boolean;
  downloadError: string | null;
  rowCount: number;
  /** When set, downloads are blocked and this reason is shown (e.g. invalid dates). */
  blockedReason?: string | null;
}

export const DownloadButtons: React.FC<DownloadButtonsProps> = ({
  onDownload,
  isDownloading,
  downloadSuccess,
  downloadError,
  rowCount,
  blockedReason = null,
}) => {
  const isEmpty = rowCount === 0;
  const isDisabled = isDownloading || isEmpty || Boolean(blockedReason);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px] font-display font-black text-uling">4 · Uri ng file</p>

      {/* Buttons row */}
      <div className="flex flex-col md:flex-row flex-wrap gap-3">
        {/* Excel */}
        <button
          type="button"
          disabled={isDisabled}
          onClick={() => onDownload("xlsx")}
          aria-label="Kunin ang ulat bilang Excel"
          className={`flex-[3] min-w-[200px] sm:min-w-[200px] min-h-[60px] rounded-2xl flex items-center justify-center gap-2.5 text-[16px] font-display font-black transition select-none ${
            isDisabled
              ? "bg-guhit text-gabi cursor-not-allowed"
              : "bg-palay text-white hover:bg-palay-dark active:scale-[0.99] cursor-pointer "
          }`}
        >
          {isDownloading ? (
            <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Download className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
          )}
          <span>{isDownloading ? "Inihahanda…" : "Excel (.xlsx)"}</span>
        </button>

        {/* CSV */}
        <button
          type="button"
          disabled={isDisabled}
          onClick={() => onDownload("csv")}
          aria-label="Kunin ang ulat bilang CSV"
          className={`flex-[2] min-w-[160px] min-h-[60px] rounded-2xl flex items-center justify-center gap-2.5 text-[16px] font-display font-black transition select-none border-2 ${
            isDisabled
              ? "border-guhit-strong text-gabi bg-white cursor-not-allowed"
              : "border-palay text-palay bg-white hover:bg-palay-soft active:scale-[0.99] cursor-pointer"
          }`}
        >
          {isDownloading ? (
            <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Download className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
          )}
          <span>{isDownloading ? "Inihahanda…" : "CSV"}</span>
        </button>

        {/* PDF */}
        <button
          type="button"
          disabled={isDisabled}
          onClick={() => onDownload("pdf")}
          aria-label="Kunin ang ulat bilang PDF"
          className={`flex-[2] min-w-[160px] min-h-[60px] rounded-2xl flex items-center justify-center gap-2.5 text-[16px] font-display font-black transition select-none border-2 ${
            isDisabled
              ? "border-guhit-strong text-gabi bg-white cursor-not-allowed"
              : "border-pula-dark text-pula-dark bg-white hover:bg-pula-soft active:scale-[0.99] cursor-pointer"
          }`}
        >
          {isDownloading ? (
            <Loader2 className="w-[18px] h-[18px] animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <FileText className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
          )}
          <span>{isDownloading ? "Inihahanda…" : "PDF"}</span>
        </button>
      </div>

      {/* Status messages */}
      <div aria-live="polite" aria-atomic="true" className="min-h-[20px]">
        {blockedReason && !isDownloading && (
          <p className="text-sm font-semibold text-gabi">
            Ayusin muna ang petsa sa itaas bago kunin ang ulat.
          </p>
        )}
        {!blockedReason && isEmpty && !isDownloading && (
          <p className="text-sm font-semibold text-gabi">
            Walang laman ang ulat sa napiling petsa at lugar.
          </p>
        )}
        {downloadSuccess && !isDownloading && (
          <p className="text-sm font-bold text-palay">
            Nakuha na ang ulat. Tingnan sa Downloads.
          </p>
        )}
        {downloadError && !isDownloading && (
          <p className="text-sm font-bold text-pula-dark">
            {downloadError}
          </p>
        )}
      </div>
    </div>
  );
};
