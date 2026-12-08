import React, { useState } from "react";
// Built into the app itself, so it shows even with no signal and nothing saved yet.
import offlineMaisy from "../assets/maisy-offline.png?inline";

/**
 * Maisy's picture. If it cannot load (no signal and not saved on the phone yet),
 * the built-in Maisy is shown instead of a broken image.
 */
export const MaisyImage: React.FC<React.ImgHTMLAttributes<HTMLImageElement>> = ({
  src,
  onError,
  ...rest
}) => {
  // The picture that failed; a new src (another mood) gets a fresh try.
  const [failedSrc, setFailedSrc] = useState<string | undefined>(undefined);
  const useOffline = failedSrc !== undefined && failedSrc === src;

  return (
    <img
      {...rest}
      src={useOffline ? offlineMaisy : src}
      onError={(e) => {
        if (!useOffline) setFailedSrc(src);
        onError?.(e);
      }}
    />
  );
};

export default MaisyImage;
