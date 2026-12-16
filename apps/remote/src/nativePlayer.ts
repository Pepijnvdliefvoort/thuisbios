import { isAndroidApp, isNativeApp } from './nativeApp';
import type { OrientationKind } from './fullscreen';

interface PlayerPlugin {
  lockOrientation?: (options: { orientation: OrientationKind }) => unknown;
  unlockOrientation?: () => unknown;
  getBrightness?: () => unknown;
  setBrightness?: (options: { value: number }) => unknown;
  restoreBrightness?: () => unknown;
  isPipSupported?: () => unknown;
  setPip?: (options: { active: boolean; width?: number; height?: number }) => unknown;
  enterPip?: () => unknown;
  addListener?: (event: string, cb: (data: { inPip?: boolean; dismissed?: boolean }) => void) => unknown;
}

interface CapacitorGlobal {
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: { ThuisbiosPlayer?: PlayerPlugin };
}

interface PlayerEnv {
  native: boolean;
  /** Whether the native app runs on Android (picture-in-picture is native there only). */
  android?: boolean;
  capacitor?: CapacitorGlobal;
}

function env(): PlayerEnv {
  try {
    return { native: isNativeApp(), android: isAndroidApp(), capacitor: (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor };
  } catch {
    return { native: false };
  }
}

function pluginOf(e: PlayerEnv): PlayerPlugin | null {
  if (!e.native) return null;
  const cap = e.capacitor;
  const p = cap && cap.Plugins ? cap.Plugins.ThuisbiosPlayer : undefined;
  if (!p || typeof p.lockOrientation !== 'function') return null;
  if (cap && typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable('ThuisbiosPlayer')) return null;
  return p;
}

/**
 * Whether the native app has the ThuisbiosPlayer plugin (real orientation lock and screen brightness). Shells
 * installed before the plugin existed, browsers and the home-screen app say false: everything then keeps its old behaviour.
 */
export function hasNativePlayer(e: PlayerEnv = env()): boolean {
  try {
    return pluginOf(e) !== null;
  } catch {
    return false;
  }
}

function call(name: keyof PlayerPlugin, args: unknown[], e: PlayerEnv): unknown {
  try {
    const p = pluginOf(e);
    const fn = p ? p[name] : undefined;
    if (!p || typeof fn !== 'function') return undefined;
    const result = (fn as (...a: unknown[]) => unknown).apply(p, args);
    if (result && typeof (result as Promise<unknown>).catch === 'function') (result as Promise<unknown>).catch(() => undefined);
    return result;
  } catch {
    return undefined;
  }
}

/** How long the iPhone app waits for the turn back to portrait before it lets the screen follow the phone. */
export const IOS_UNLOCK_DELAY_MS = 1000;

let unlockTimer: ReturnType<typeof setTimeout> | null = null;

function cancelPendingUnlock(): void {
  if (unlockTimer !== null) {
    clearTimeout(unlockTimer);
    unlockTimer = null;
  }
}

/** Cancels a pending delayed unlock (tests). */
export function resetNativeOrientationTimer(): void {
  cancelPendingUnlock();
}

/** Turns the real screen to landscape or portrait (both landscape sides). Cancels a pending unlock. Never throws. */
export function nativeLockOrientation(kind: OrientationKind, e: PlayerEnv = env()): void {
  cancelPendingUnlock();
  call('lockOrientation', [{ orientation: kind }], e);
}

/**
 * Lets the screen follow the phone again. iOS does not turn back by itself when the lock ends (the screen stays
 * landscape, especially with the rotation lock on), so the iPhone app first locks to portrait and unlocks after
 * `IOS_UNLOCK_DELAY_MS`. Android unlocks directly. Never throws.
 */
export function nativeUnlockOrientation(e: PlayerEnv = env()): void {
  try {
    cancelPendingUnlock();
    if (e.native && !e.android && pluginOf(e)) {
      call('lockOrientation', [{ orientation: 'portrait' }], e);
      unlockTimer = setTimeout(() => {
        unlockTimer = null;
        call('unlockOrientation', [], e);
      }, IOS_UNLOCK_DELAY_MS);
      return;
    }
    call('unlockOrientation', [], e);
  } catch {
    // Nothing to do.
  }
}

/** The screen brightness 0..1, or null when it cannot be read. Never throws or rejects. */
export async function nativeGetBrightness(e: PlayerEnv = env()): Promise<number | null> {
  try {
    const result = (await call('getBrightness', [], e)) as { value?: unknown } | undefined;
    const v = result ? result.value : undefined;
    return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : null;
  } catch {
    return null;
  }
}

/** Sets the screen brightness (0..1). Never throws. */
export function nativeSetBrightness(value: number, e: PlayerEnv = env()): void {
  if (!Number.isFinite(value)) return;
  call('setBrightness', [{ value: Math.min(1, Math.max(0, value)) }], e);
}

/** Puts the brightness back to what it was before the first change. Never throws. */
export function nativeRestoreBrightness(e: PlayerEnv = env()): void {
  call('restoreBrightness', [], e);
}

let pipSupportCache: Promise<boolean> | null = null;

/**
 * Whether the Android app can float the video (its plugin has picture-in-picture and the phone allows it). Shells
 * installed before this existed reject the call, the iPhone app and browsers never ask: all say false. Cached
 * (only when asked with the real environment). Never throws or rejects.
 */
export function nativePipSupported(e?: PlayerEnv): Promise<boolean> {
  if (!e && pipSupportCache) return pipSupportCache;
  const env0 = e ?? env();
  const result = (async () => {
    try {
      if (!env0.android) return false;
      const r = (await call('isPipSupported', [], env0)) as { value?: unknown } | undefined;
      return !!r && r.value === true;
    } catch {
      return false;
    }
  })();
  if (!e) pipSupportCache = result;
  return result;
}

/** Clears the cached answer of `nativePipSupported` (tests). */
export function resetNativePipCache(): void {
  pipSupportCache = null;
}

/** The video size as the plugin wants it: whole positive pixels, or nothing when unknown. */
export function pipSize(width: number, height: number): { width?: number; height?: number } {
  const ok = (n: number) => Number.isFinite(n) && n >= 1;
  return ok(width) && ok(height) ? { width: Math.round(width), height: Math.round(height) } : {};
}

/**
 * Tells the Android app whether a video is playing in the player (so leaving the app floats it) and how big the
 * picture is. Never throws.
 */
export function nativeSetPip(active: boolean, width: number, height: number, e: PlayerEnv = env()): void {
  if (!e.android) return;
  call('setPip', [{ active, ...pipSize(width, height) }], e);
}

/** Floats the video now (the button). Resolves whether the app went to picture-in-picture. Never throws or rejects. */
export async function nativeEnterPip(e: PlayerEnv = env()): Promise<boolean> {
  try {
    if (!e.android) return false;
    const r = (await call('enterPip', [], e)) as { ok?: unknown } | undefined;
    return !!r && r.ok === true;
  } catch {
    return false;
  }
}

/** What the app tells about its floating window: `inPip`, and `dismissed` when it was closed instead of expanded. */
export interface NativePipEvent {
  inPip: boolean;
  dismissed: boolean;
}

/** Listens to the floating window of the Android app. Returns the unsubscribe function. Never throws. */
export function onNativePipChange(cb: (ev: NativePipEvent) => void, e: PlayerEnv = env()): () => void {
  let off = false;
  let handle: unknown;
  try {
    const p = e.android ? pluginOf(e) : null;
    if (!p || typeof p.addListener !== 'function') return () => undefined;
    const listener = (data: { inPip?: boolean; dismissed?: boolean } | undefined) => {
      if (off) return;
      cb({ inPip: !!data && data.inPip === true, dismissed: !!data && data.dismissed === true });
    };
    const pending = Promise.resolve(p.addListener('pipChange', listener));
    pending.then(
      (h) => {
        handle = h;
        if (off) release(h);
      },
      () => undefined,
    );
  } catch {
    return () => undefined;
  }
  return () => {
    off = true;
    if (handle) release(handle);
  };
}

function release(h: unknown): void {
  try {
    const r = h && typeof (h as { remove?: () => unknown }).remove === 'function' ? (h as { remove: () => unknown }).remove() : undefined;
    if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => undefined);
  } catch {
    // Already gone.
  }
}
