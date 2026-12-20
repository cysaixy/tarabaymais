import { describe, expect, it, vi } from "vitest";
import { reloadOnceForStaleChunk, STALE_CHUNK_RELOAD_WINDOW_MS } from "../lib/staleChunkReload";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("reloadOnceForStaleChunk", () => {
  it("reloads once and stops the error, to pick up a newly deployed version", () => {
    const event = new Event("vite:preloadError", { cancelable: true });
    const reload = vi.fn();
    reloadOnceForStaleChunk(event, memoryStorage(), reload, 1_000_000);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it("does not reload again within the window, so a missing file can't loop", () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    reloadOnceForStaleChunk(new Event("x", { cancelable: true }), storage, reload, 1_000_000);
    const second = new Event("x", { cancelable: true });
    reloadOnceForStaleChunk(second, storage, reload, 1_000_000 + STALE_CHUNK_RELOAD_WINDOW_MS - 1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(second.defaultPrevented).toBe(false);
  });

  it("reloads again once the window has passed", () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    reloadOnceForStaleChunk(new Event("x", { cancelable: true }), storage, reload, 1_000_000);
    reloadOnceForStaleChunk(new Event("x", { cancelable: true }), storage, reload, 1_000_000 + STALE_CHUNK_RELOAD_WINDOW_MS);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("never reloads when storage is blocked, since nothing could stop a loop", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    const reload = vi.fn();
    const event = new Event("x", { cancelable: true });
    reloadOnceForStaleChunk(event, blocked, reload, 1_000_000);
    expect(reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});
