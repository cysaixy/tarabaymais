import React from "react";
import type { UlatViewProps } from "./types";
import { ReportTypePicker } from "./ReportTypePicker";
import { ReportScopeChips } from "./ReportScopeChips";
import { DownloadButtons } from "./DownloadButtons";
import { FarmDistributionPanel } from "./FarmDistributionPanel";
import { UlatViewSkeleton } from "./UlatSkeletons";
import { ReportDateRangePicker } from "./ReportDateRangePicker";
import { validateRange } from "../../lib/reportDateRange";

export type { UlatViewProps };

export const UlatView: React.FC<UlatViewProps> = ({
  selectedReportType,
  onSelectReportType,
  scope,
  reportRange,
  onReportRangeChange,
  onDownload,
  isDownloading,
  downloadSuccess,
  downloadError,
  municipality,
  barangays,
  barangaysLoading,
  barangaysError,
  isLoading = false,
}) => {
  if (isLoading) {
    return (
      <div>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-5 font-body text-uling sm:px-7">
          <h1 className="m-0 font-display text-[28px] font-black leading-tight sm:text-[32px]">
            Ulat
          </h1>
          <UlatViewSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-4 py-5 font-body text-uling sm:px-7">
        {/* Header */}
        <header>
          <h1 className="m-0 font-display text-[28px] font-black leading-tight sm:text-[32px]">
            Ulat
          </h1>
        </header>

        {/* Main 12-col grid */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 gap-4 items-start w-full">
          {/* ── LEFT: Report Builder (cols 1-7) ── */}
          <article
            aria-label="Tagagawa ng Ulat"
            className="w-full lg:col-span-7 bg-white border border-guhit rounded-3xl p-[26px_30px] flex flex-col gap-5 "
          >
            {/* Top label + title */}
            <div className="flex flex-col gap-1">
              <p className="text-sm font-bold text-gabi ">
                Kunin ang ulat bilang file
              </p>
              <h2 className="text-[22px] font-display font-black text-uling leading-snug">
                Gumawa ng ulat
              </h2>
            </div>

            {/* Step 1: Report type */}
            <ReportTypePicker
              selected={selectedReportType}
              onChange={onSelectReportType}
            />

            {/* Divider */}
            <div className="border-t border-ulap" aria-hidden="true" />

            {/* Step 2: Date range */}
            <ReportDateRangePicker value={reportRange} onChange={onReportRangeChange} />

            {/* Divider */}
            <div className="border-t border-ulap" aria-hidden="true" />

            {/* Step 3: Scope chips */}
            <ReportScopeChips
              scope={scope}
              selectedReportType={selectedReportType}
            />

            {/* Divider */}
            <div className="border-t border-ulap" aria-hidden="true" />

            {/* Step 4: Download buttons */}
            <DownloadButtons
              onDownload={onDownload}
              isDownloading={isDownloading}
              downloadSuccess={downloadSuccess}
              downloadError={downloadError}
              rowCount={scope.rowCount}
              blockedReason={validateRange(reportRange)}
            />
          </article>

          {/* ── RIGHT: Distribution Panel (cols 8-12) ── */}
          <div className="w-full lg:col-span-5">
            <FarmDistributionPanel
              municipality={municipality}
              barangays={barangays}
              isLoading={barangaysLoading}
              error={barangaysError}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
