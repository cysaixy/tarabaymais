const LAST_RELOAD_KEY = "tarabaymais.stale-chunk-reload-at";
/** Within this long of the last reload, show the error instead of reloading again. */
export const STALE_CHUNK_RELOAD_WINDOW_MS = 10_000;

/**
 * Handles Vite's `vite:preloadError`: a screen's code file failed to load.
 *
 * After a new version is deployed, an app that was already open can ask for
 * the old version's file, which no longer exists. Reloading once gets the new
 * version. If a reload already happened in the last 10 seconds, the error is
 * left to reach the error boundary, so a file that really is missing never
 * causes a reload loop.
 */
export function reloadOnceForStaleChunk(
  event: Event,
  storage: Pick<Storage, "getItem" | "setItem"> = window.sessionStorage,
  reload: () => void = () => window.location.reload(),
  now: number = Date.now(),
): void {
  let lastReload = 0;
  try {
    lastReload = Number(storage.getItem(LAST_RELOAD_KEY)) || 0;
  } catch {
    return; // storage blocked: without the guard a reload could loop
  }
  if (now - lastReload < STALE_CHUNK_RELOAD_WINDOW_MS) return;
  try {
    storage.setItem(LAST_RELOAD_KEY, String(now));
  } catch {
    return;
  }
  event.preventDefault();
  reload();
}
