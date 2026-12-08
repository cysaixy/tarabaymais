/**
 * DA-based scan advice, remembered per disease in this server's memory.
 * The advice is written from the knowledge base, which rarely changes, so a
 * disease that was scanned before does not need a second AI call.
 * Cleared whenever the knowledge base changes (RagService.clearChunkCache).
 */

const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 200;

interface Entry<T> {
  value: T;
  expires: number;
}

const store = new Map<string, Entry<unknown>>();

export const adviceKey = (disease: string) => disease.trim().toLowerCase().replace(/\s+/g, " ");

export function getCachedAdvice<T>(disease: string, now = Date.now()): T | undefined {
  const key = adviceKey(disease);
  const entry = store.get(key);
  if (!entry) return undefined;
  if (entry.expires <= now) {
    store.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function setCachedAdvice<T>(disease: string, value: T, now = Date.now()): void {
  if (store.size >= MAX_ENTRIES) {
    // Oldest first: Map keeps insertion order.
    const oldest = store.keys().next().value;
    if (oldest !== undefined) store.delete(oldest);
  }
  store.set(adviceKey(disease), { value, expires: now + TTL_MS });
}

export function clearAdviceCache(): void {
  store.clear();
}
