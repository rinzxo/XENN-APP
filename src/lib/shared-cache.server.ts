/**
 * Short-lived, per-server-instance cache with single-flight: during a traffic
 * spike, concurrent requests for the same public data share one database read.
 * Only use for data that is identical for every visitor.
 */
type Entry = { at: number; value?: unknown; pending?: Promise<unknown> };
const store = new Map<string, Entry>();

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && "value" in hit && now - hit.at < ttlMs) return hit.value as T;
  if (hit?.pending) return hit.pending as Promise<T>;
  const pending = load()
    .then((value) => {
      store.set(key, { at: Date.now(), value });
      return value;
    })
    .catch((e) => {
      // Keep serving the last good value if the refresh fails.
      if (hit && "value" in hit) {
        store.set(key, { at: hit.at, value: hit.value });
        return hit.value as T;
      }
      store.delete(key);
      throw e;
    });
  store.set(key, { ...(hit ?? { at: 0 }), pending });
  return pending;
}

export function clearCached(prefix = "") {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}
