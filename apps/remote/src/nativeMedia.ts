import { isAndroidApp } from './nativeApp';

/** What the native lock screen and notification show and need to know. Times are in seconds. */
export interface NativeMediaState {
  title: string;
  artist: string;
  artworkUrl: string;
  duration: number;
  position: number;
  rate: number;
  playing: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
}

export type NativeMediaActionName = 'play' | 'pause' | 'seekby' | 'seekto' | 'previous' | 'next';

export interface NativeMediaAction {
  action: NativeMediaActionName;
  seconds?: number;
}

interface ListenerHandle {
  remove?: () => unknown;
}

interface MediaPlugin {
  isAvailable?: () => unknown;
  update?: (state: NativeMediaState) => unknown;
  clear?: () => unknown;
  addListener?: (event: string, cb: (data: NativeMediaAction) => void) => unknown;
}

interface CapacitorGlobal {
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: { ThuisbiosMedia?: MediaPlugin };
}

interface MediaEnv {
  android: boolean;
  capacitor?: CapacitorGlobal;
}

function env(): MediaEnv {
  try {
    return { android: isAndroidApp(), capacitor: (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor };
  } catch {
    return { android: false };
  }
}

function pluginOf(e: MediaEnv): MediaPlugin | null {
  if (!e.android) return null;
  const cap = e.capacitor;
  const p = cap && cap.Plugins ? cap.Plugins.ThuisbiosMedia : undefined;
  if (!p || typeof p.isAvailable !== 'function') return null;
  if (cap && typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable('ThuisbiosMedia')) return null;
  return p;
}

let cached: boolean | null = null;

/** Test helper: forget the cached answer. */
export function resetNativeMediaCache(): void {
  cached = null;
}

/**
 * Whether the Android app has the ThuisbiosMedia plugin. Shells installed before it existed reject the call (false).
 * Only a definitive answer is cached; a missing bridge is not. Never throws.
 */
export async function nativeMediaAvailable(e: MediaEnv = env()): Promise<boolean> {
  if (cached !== null) return cached;
  try {
    const p = pluginOf(e);
    if (!p || !p.isAvailable) return false;
    const result = (await p.isAvailable()) as { value?: boolean } | undefined;
    cached = !!(result && result.value === true);
  } catch {
    cached = false;
  }
  return cached;
}

/** Sends the state to the native notification and lock screen. Never throws. */
export function nativeMediaUpdate(state: NativeMediaState, e: MediaEnv = env()): void {
  swallow('update', [state], e);
}

/** Removes the native notification and stops the service. Never throws. */
export function nativeMediaClear(e: MediaEnv = env()): void {
  swallow('clear', [], e);
}

function swallow(name: 'update' | 'clear', args: unknown[], e: MediaEnv): void {
  try {
    const p = pluginOf(e);
    const fn = p ? p[name] : undefined;
    if (!p || typeof fn !== 'function') return;
    const result = (fn as (...a: unknown[]) => unknown).apply(p, args);
    if (result && typeof (result as Promise<unknown>).catch === 'function') (result as Promise<unknown>).catch(() => undefined);
  } catch {
    // Ignore.
  }
}

/** Listens for lock-screen and notification button presses. Returns an unsubscribe function. Never throws. */
export function onNativeMediaAction(cb: (a: NativeMediaAction) => void, e: MediaEnv = env()): () => void {
  let stopped = false;
  let handle: ListenerHandle | null = null;
  const release = () => {
    try {
      const r = handle && typeof handle.remove === 'function' ? handle.remove() : undefined;
      if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => undefined);
    } catch {
      // Ignore.
    }
    handle = null;
  };
  try {
    const p = pluginOf(e);
    if (!p || typeof p.addListener !== 'function') return () => undefined;
    const pending = p.addListener('mediaAction', (data) => {
      if (stopped || !data) return;
      try {
        cb(data);
      } catch {
        // Ignore.
      }
    });
    Promise.resolve(pending).then(
      (h) => {
        handle = (h as ListenerHandle) || null;
        if (stopped) release();
      },
      () => undefined,
    );
  } catch {
    // Ignore.
  }
  return () => {
    if (stopped) return;
    stopped = true;
    release();
  };
}
