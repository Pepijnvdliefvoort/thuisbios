/**
 * In-memory cache of screen data (stale-while-revalidate): a screen that was loaded before shows its data at once
 * and refreshes quietly. Per session only (never persisted), bounded as an LRU, and cleared whenever what a user may
 * see changes (sign-out, another user, the private-library switch). Keys must name everything the result depends on.
 */

export const MAX_ENTRIES = 100;

const entries = new Map<string, unknown>();
let generation = 0;

/** The cached value for `key` (and marks it as recently used), or `null` on a miss. */
export function cacheGet<T>(key: string): { value: T } | null {
  if (!entries.has(key)) return null;
  const value = entries.get(key) as T;
  entries.delete(key);
  entries.set(key, value);
  return { value };
}

export function cacheSet<T>(key: string, value: T): void {
  entries.delete(key);
  entries.set(key, value);
  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value as string;
    entries.delete(oldest);
  }
}

/** Drops everything. Loads that started before the clear must not write their (possibly private) results back: see `cacheGeneration`. */
export function cacheClear(): void {
  entries.clear();
  generation += 1;
}

/** Changes on every `cacheClear`; a load stores its result only when this is still the value it started with. */
export const cacheGeneration = (): number => generation;

export const cacheSize = (): number => entries.size;
