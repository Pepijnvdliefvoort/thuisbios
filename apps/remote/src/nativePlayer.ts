import { isNativeApp } from './nativeApp';
import type { OrientationKind } from './fullscreen';

interface PlayerPlugin {
  lockOrientation?: (options: { orientation: OrientationKind }) => unknown;
  unlockOrientation?: () => unknown;
  getBrightness?: () => unknown;
  setBrightness?: (options: { value: number }) => unknown;
  restoreBrightness?: () => unknown;
}

interface CapacitorGlobal {
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: { ThuisbiosPlayer?: PlayerPlugin };
}

interface PlayerEnv {
  native: boolean;
  capacitor?: CapacitorGlobal;
}

function env(): PlayerEnv {
  try {
    return { native: isNativeApp(), capacitor: (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor };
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

/** Turns the real screen to landscape or portrait (both landscape sides). Never throws. */
export function nativeLockOrientation(kind: OrientationKind, e: PlayerEnv = env()): void {
  call('lockOrientation', [{ orientation: kind }], e);
}

/** Lets the screen follow the phone again. Never throws. */
export function nativeUnlockOrientation(e: PlayerEnv = env()): void {
  call('unlockOrientation', [], e);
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
