/** Live updates: the server tells the app what changed (Jellyfin's `UserDataChanged` and `LibraryChanged`), the visible data reloads quietly. Pure logic, no DOM. */
import type { SocketMessage } from './syncplay/socket';

/** What changed: the item ids the server named, or `all` when only "something may have changed" is known (catch-up). */
export interface LiveChange {
  ids: string[];
  all: boolean;
}

/** Wait this long after the last message, so a burst (a whole season marked watched) causes one reload. */
export const LIVE_DEBOUNCE_MS = 1500;
/** Coming back to the app after this long in the background reloads Home once, in case messages were missed. */
export const CATCH_UP_AFTER_MS = 30_000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** The change a socket message describes; null for every other message. Never throws. */
export function parseLiveChange(msg: SocketMessage): LiveChange | null {
  if (!isObj(msg) || !isObj(msg.Data)) return null;
  const data = msg.Data;
  if (msg.MessageType === 'UserDataChanged') {
    const list = Array.isArray(data.UserDataList) ? data.UserDataList : [];
    const ids = list.map((u) => (isObj(u) ? u.ItemId : undefined)).filter((id): id is string => typeof id === 'string');
    return { ids, all: false };
  }
  if (msg.MessageType === 'LibraryChanged') {
    return { ids: [...strings(data.ItemsAdded), ...strings(data.ItemsUpdated), ...strings(data.ItemsRemoved)], all: false };
  }
  return null;
}

export const mergeChanges = (a: LiveChange, b: LiveChange): LiveChange => ({
  ids: Array.from(new Set([...a.ids, ...b.ids])),
  all: a.all || b.all,
});

/** True when a page about `pageIds` (its own id, its series and season) shows data this change touches. `broad` pages (series, season, collection) list children the app does not know the ids of, so any change counts. */
export function affectsItem(change: LiveChange, pageIds: Array<string | null | undefined>, broad = false): boolean {
  if (change.all || broad) return true;
  return pageIds.some((id) => !!id && change.ids.includes(id));
}

/** True after the app was hidden long enough that messages may have been missed. */
export const needsCatchUp = (hiddenAtMs: number, nowMs: number): boolean => nowMs - hiddenAtMs >= CATCH_UP_AFTER_MS;

export interface LiveUpdates {
  /** Hands a change in; listeners get the merged result after the debounce. */
  push(change: LiveChange): void;
  /** Listens to debounced changes; returns the unsubscribe function. */
  subscribe(listener: (change: LiveChange) => void): () => void;
  dispose(): void;
}

/** Debounces and merges changes; drops them while `isOffline()` is true. */
export function createLiveUpdates(isOffline: () => boolean, debounceMs = LIVE_DEBOUNCE_MS): LiveUpdates {
  const listeners = new Set<(change: LiveChange) => void>();
  let pending: LiveChange | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    timer = undefined;
    const change = pending;
    pending = null;
    if (!change || isOffline()) return;
    listeners.forEach((fn) => fn(change));
  };
  return {
    push(change) {
      if (isOffline()) return;
      pending = pending ? mergeChanges(pending, change) : change;
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(flush, debounceMs);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      pending = null;
      listeners.clear();
    },
  };
}
