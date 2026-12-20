import React from "react";
import { LoadingState } from "./LoadingState";

/**
 * The full-screen splash shown while the app starts: while the saved session
 * is restored, then while the first screen's code loads. Both use this, so
 * the farmer sees one splash, not two.
 */
export const SessionSplash: React.FC = () => (
  <div className="fixed inset-0 z-[100] bg-slate-950 flex items-center justify-center">
    <LoadingState fullScreen label="Kinukuha ang sesyon..." />
  </div>
);
