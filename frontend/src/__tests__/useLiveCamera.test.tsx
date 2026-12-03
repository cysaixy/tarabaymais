import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { useLiveCamera } from "../hooks/useLiveCamera";

const stop = vi.fn();
const getUserMedia = vi.fn();
let captured: File | null = null;

const Probe = ({ active }: { active: boolean }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const camera = useLiveCamera(ref, active);
  return (
    <>
      <video ref={ref} data-testid="video" />
      <p>{camera.status}</p>
      <button onClick={() => void camera.capture().then((f) => (captured = f))}>kuha</button>
    </>
  );
};

beforeEach(() => {
  stop.mockReset();
  captured = null;
  const track = { stop, addEventListener: vi.fn(), getCapabilities: () => ({}) };
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [track], getVideoTracks: () => [track] });
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "mediaDevices");
});

describe("useLiveCamera", () => {
  it("opens the back camera, and switches it off when not aiming", async () => {
    const { rerender } = await act(async () => render(<Probe active />));
    expect(getUserMedia.mock.calls[0]![0].video.facingMode).toEqual({ ideal: "environment" });
    expect(screen.getByText("live")).toBeInTheDocument();
    await act(async () => rerender(<Probe active={false} />));
    expect(stop).toHaveBeenCalled();
  });

  it("says when the farmer did not allow the camera", async () => {
    getUserMedia.mockRejectedValue(new DOMException("no", "NotAllowedError"));
    await act(async () => render(<Probe active />));
    expect(screen.getByText("blocked")).toBeInTheDocument();
  });

  it("takes a JPEG of the part that is visible on screen", async () => {
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(new Blob(["x"], { type: "image/jpeg" })));
    await act(async () => render(<Probe active />));
    const video = screen.getByTestId("video");
    const size = { videoWidth: 1920, videoHeight: 1080, clientWidth: 300, clientHeight: 540 };
    for (const [key, value] of Object.entries(size)) Object.defineProperty(video, key, { value });
    await act(async () => screen.getByText("kuha").click());
    // A 300x540 box shows the middle 600x1080 of the 1920x1080 picture.
    expect(drawImage).toHaveBeenCalledWith(video, 660, 0, 600, 1080, 0, 0, 600, 1080);
    expect(captured?.type).toBe("image/jpeg");
  });
});
