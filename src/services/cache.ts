/**
 * A very small in-memory cache.
 *
 * A cache keeps the answer to a question for a short time, so the database does not
 * have to be asked again every time. It lives in the server's memory, needs no extra
 * service and is lost when the server restarts. For several servers, replace it with Redis.
 */

// One saved item: the value itself and the time (in milliseconds) when it expires.
type Entry = { value: unknown; expires: number };

// A Map is a lookup box: each key (text) points to one saved item.
const store = new Map<string, Entry>();

/**
 * Get a saved value. Returns undefined when nothing is saved or the copy is too old.
 */
export function cacheGet<T>(key: string): T | undefined {
  const hit = store.get(key);
  if (!hit) return undefined;

  // Too old: delete it and behave as if it was never saved.
  if (hit.expires < Date.now()) {
    store.delete(key);
    return undefined;
  }
  return hit.value as T;
}

/**
 * Save a value for a number of seconds. The * 1000 converts seconds to milliseconds.
 */
export function cacheSet(key: string, value: unknown, seconds: number): void {
  store.set(key, { value, expires: Date.now() + seconds * 1000 });
}

/**
 * Delete every saved item whose key starts with the given prefix.
 * Used when data changes, so nobody is shown out-of-date information.
 */
export function cacheClear(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}