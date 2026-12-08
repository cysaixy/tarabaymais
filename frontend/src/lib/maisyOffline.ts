import { ALL_MAISY_IMAGES } from "./farmerStyle";

/**
 * Loads every Maisy picture once while there is signal, so the service worker
 * keeps them and she still shows offline in every mood. In the production build
 * they are already precached, so this reads from the phone and uses no data.
 */
export function saveMaisyForOffline(): void {
  if (typeof window === "undefined" || !navigator.onLine) return;
  const load = () => {
    for (const url of ALL_MAISY_IMAGES) {
      void fetch(url).catch(() => {
        /* no signal right now: tried again on the next visit */
      });
    }
  };
  if ("serviceWorker" in navigator) {
    // Wait for the service worker, so it is the one that saves them.
    navigator.serviceWorker.ready.then(load).catch(() => {});
  } else {
    load();
  }
}
