import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/** "blocked": permission refused. "unavailable": no camera, or the browser cannot open it. */
export type LiveCameraStatus = "starting" | "live" | "blocked" | "unavailable";

// Flash is not in the standard TypeScript types yet.
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type TorchConstraints = MediaTrackConstraintSet & { torch?: boolean };

const supported = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/**
 * Shows the back camera in a <video> while `active`. The camera is switched off
 * when inactive, when the app is in the background and when the page closes.
 */
export function useLiveCamera(videoRef: RefObject<HTMLVideoElement | null>, active: boolean) {
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const [status, setStatus] = useState<LiveCameraStatus>(supported() ? "starting" : "unavailable");
  const [torch, setTorch] = useState<{ available: boolean; on: boolean }>({ available: false, on: false });
  const [visible, setVisible] = useState(() => !document.hidden);

  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!active || !visible || !supported()) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    const video = videoRef.current;

    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (cancelled || !video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const track = stream.getVideoTracks()[0] ?? null;
        trackRef.current = track;
        // Another app (a call, the phone's camera) can take the camera away.
        track?.addEventListener("ended", () => !cancelled && setStatus("unavailable"));
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;
        const capabilities = track?.getCapabilities?.() as TorchCapabilities | undefined;
        setTorch({ available: !!capabilities?.torch, on: false });
        setStatus("live");
      } catch (err) {
        stream?.getTracks().forEach((t) => t.stop());
        if (!cancelled) setStatus((err as DOMException)?.name === "NotAllowedError" ? "blocked" : "unavailable");
      }
    };
    void start();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      trackRef.current = null;
      if (video) video.srcObject = null;
      setStatus("starting");
      setTorch({ available: false, on: false });
    };
  }, [active, visible, videoRef]);

  const toggleTorch = useCallback(async () => {
    const on = !torch.on;
    try {
      await trackRef.current?.applyConstraints({ advanced: [{ torch: on } as TorchConstraints] });
      setTorch({ available: true, on });
    } catch {
      setTorch({ available: false, on: false });
    }
  }, [torch.on]);

  /** Takes the part of the picture that is visible on screen as a JPEG, or null if there is no picture yet. */
  const capture = useCallback(async (): Promise<File | null> => {
    const video = videoRef.current;
    if (!video?.videoWidth || !video.videoHeight) return null;
    const { videoWidth: vw, videoHeight: vh, clientWidth: cw, clientHeight: ch } = video;
    // The video fills its box with object-cover, so its edges are cut off on screen.
    const scale = cw && ch ? Math.max(cw / vw, ch / vh) : 1;
    const width = cw ? Math.min(vw, Math.round(cw / scale)) : vw;
    const height = ch ? Math.min(vh, Math.round(ch / scale)) : vh;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas
      .getContext("2d")
      ?.drawImage(video, Math.round((vw - width) / 2), Math.round((vh - height) / 2), width, height, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    return blob ? new File([blob], `dahon-${Date.now()}.jpg`, { type: "image/jpeg" }) : null;
  }, [videoRef]);

  return { status, torch, toggleTorch, capture };
}
