import { describe, expect, it, vi } from 'vitest';
import {
  hasNativePlayer,
  nativeGetBrightness,
  nativeLockOrientation,
  nativeRestoreBrightness,
  nativeSetBrightness,
  nativeUnlockOrientation,
} from './nativePlayer';

function plugin() {
  return {
    lockOrientation: vi.fn(() => Promise.resolve()),
    unlockOrientation: vi.fn(() => Promise.resolve()),
    getBrightness: vi.fn(() => Promise.resolve({ value: 0.4 })),
    setBrightness: vi.fn(() => Promise.resolve()),
    restoreBrightness: vi.fn(() => Promise.resolve()),
  };
}
const envOf = (p: ReturnType<typeof plugin> | undefined, native = true, available?: boolean) => ({
  native,
  capacitor: {
    Plugins: p ? { ThuisbiosPlayer: p } : {},
    ...(available === undefined ? {} : { isPluginAvailable: () => available }),
  },
});

describe('hasNativePlayer', () => {
  it('is true in the native app with the plugin', () => {
    expect(hasNativePlayer(envOf(plugin()))).toBe(true);
    expect(hasNativePlayer(envOf(plugin(), true, true))).toBe(true);
  });
  it('is false in a browser, in an old shell, or when Capacitor says no', () => {
    expect(hasNativePlayer(envOf(plugin(), false))).toBe(false);
    expect(hasNativePlayer(envOf(undefined))).toBe(false);
    expect(hasNativePlayer(envOf(plugin(), true, false))).toBe(false);
    expect(hasNativePlayer({ native: true })).toBe(false);
  });
});

describe('native player calls', () => {
  it('passes the calls on', async () => {
    const p = plugin();
    const e = envOf(p);
    nativeLockOrientation('landscape', e);
    nativeUnlockOrientation(e);
    nativeSetBrightness(1.5, e);
    nativeSetBrightness(Number.NaN, e);
    nativeRestoreBrightness(e);
    expect(p.lockOrientation).toHaveBeenCalledWith({ orientation: 'landscape' });
    expect(p.unlockOrientation).toHaveBeenCalled();
    expect(p.setBrightness).toHaveBeenCalledTimes(1);
    expect(p.setBrightness).toHaveBeenCalledWith({ value: 1 });
    expect(p.restoreBrightness).toHaveBeenCalled();
    expect(await nativeGetBrightness(e)).toBe(0.4);
  });
  it('does nothing without the plugin', async () => {
    const e = envOf(undefined);
    expect(() => nativeLockOrientation('portrait', e)).not.toThrow();
    expect(() => nativeRestoreBrightness(e)).not.toThrow();
    expect(await nativeGetBrightness(e)).toBeNull();
  });
  it('swallows rejections and throws', async () => {
    const p = plugin();
    p.lockOrientation = vi.fn(() => Promise.reject(new Error('x')));
    p.setBrightness = vi.fn(() => {
      throw new Error('x');
    });
    p.getBrightness = vi.fn(() => Promise.reject(new Error('x')));
    const e = envOf(p);
    expect(() => nativeLockOrientation('landscape', e)).not.toThrow();
    expect(() => nativeSetBrightness(0.5, e)).not.toThrow();
    expect(await nativeGetBrightness(e)).toBeNull();
  });
  it('returns null for a bad brightness answer', async () => {
    const p = plugin();
    p.getBrightness = vi.fn(() => Promise.resolve({ value: 'x' as unknown as number }));
    expect(await nativeGetBrightness(envOf(p))).toBeNull();
  });
});
