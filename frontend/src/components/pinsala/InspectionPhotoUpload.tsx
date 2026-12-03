import React, { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, X } from "lucide-react";

export interface InspectionPhotoUploadProps {
  title?: string;
  /** Called with every photo picked so far. */
  onFilesChange: (files: File[]) => void;
  disabled?: boolean;
  /** How many can still be added; the server accepts 3 at a time. */
  maxPhotos?: number;
}

const addButton =
  "flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-guhit-strong bg-white font-display text-sm font-extrabold text-uling transition hover:border-palay hover:bg-palay-soft disabled:cursor-not-allowed disabled:opacity-60";

/** Photo picker for farmers (evidence) and staff (field inspection). */
export const InspectionPhotoUpload: React.FC<InspectionPhotoUploadProps> = ({
  title = "Mga litrato",
  onFilesChange,
  disabled = false,
  maxPhotos = 3,
}) => {
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<{ file: File; url: string }[]>([]);

  // Free the preview images when the picker goes away.
  const pickedRef = useRef(picked);
  useEffect(() => {
    pickedRef.current = picked;
  }, [picked]);
  useEffect(() => () => pickedRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const room = maxPhotos - picked.length;

  const update = (next: typeof picked) => {
    setPicked(next);
    onFilesChange(next.map((p) => p.file));
  };

  const handlePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, Math.max(0, room));
    e.target.value = ""; // the same photo can be picked again after removing it
    if (files.length) update([...picked, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };

  const remove = (url: string) => {
    URL.revokeObjectURL(url);
    update(picked.filter((p) => p.url !== url));
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 font-display text-base font-black text-uling">
        {title}{" "}
        {maxPhotos > 0 && (
          <span className="font-body text-[15px] font-normal text-gabi">(hanggang {maxPhotos})</span>
        )}
      </p>
      <div className="flex flex-wrap gap-2.5">
        {picked.map(({ url }, i) => (
          <div key={url} className="relative h-24 w-24">
            <img
              src={url}
              alt={`Bagong litrato ${i + 1}`}
              className="h-full w-full rounded-2xl border-2 border-palay object-cover"
            />
            <button
              type="button"
              onClick={() => remove(url)}
              disabled={disabled}
              aria-label={`Alisin ang litrato ${i + 1}`}
              className="absolute -right-1.5 -top-1.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-pula text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
        {room > 0 && (
          <>
            <button type="button" disabled={disabled} onClick={() => cameraRef.current?.click()} className={addButton}>
              <Camera className="h-6 w-6 text-palay" aria-hidden="true" />
              Kumuha
            </button>
            <button type="button" disabled={disabled} onClick={() => galleryRef.current?.click()} className={addButton}>
              <ImagePlus className="h-6 w-6 text-palay" aria-hidden="true" />
              Pumili
            </button>
          </>
        )}
      </div>
      {room <= 0 && (
        <p className="m-0 text-[15px] text-gabi">
          {maxPhotos > 0
            ? `Napili mo na ang ${maxPhotos} litrato.`
            : "Puno na ang mga litrato ng ulat na ito."}
        </p>
      )}
      <input ref={galleryRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePick} />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePick}
      />
    </div>
  );
};
