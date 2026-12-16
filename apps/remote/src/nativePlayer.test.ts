import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IOS_UNLOCK_DELAY_MS,
  resetNativeOrientationTimer,
  hasNativePlayer,
  nativeEnterPip,
  nativePipSupported,
  nativeSetPip,
  onNativePipChange,
  pipSize,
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
    nativeUnlockOrientation({ ...e, android: true });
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

describe('native orientation unlock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetNativeOrientationTimer();
  });
  afterEach(() => {
    resetNativeOrientationTimer();
    vi.useRealTimers();
  });

  it('iPhone: turns upright first, unlocks after the delay', () => {
    const p = plugin();
    nativeUnlockOrientation(envOf(p));
    expect(p.lockOrientation).toHaveBeenCalledWith({ orientation: 'portrait' });
    expect(p.unlockOrientation).not.toHaveBeenCalled();
    vi.advanceTimersByTime(IOS_UNLOCK_DELAY_MS - 1);
    expect(p.unlockOrientation).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(p.unlockOrientation).toHaveBeenCalledTimes(1);
  });
  it('Android: unlocks at once without a portrait lock', () => {
    const p = plugin();
    nativeUnlockOrientation({ ...envOf(p), android: true });
    expect(p.unlockOrientation).toHaveBeenCalledTimes(1);
    expect(p.lockOrientation).not.toHaveBeenCalled();
    vi.advanceTimersByTime(IOS_UNLOCK_DELAY_MS * 2);
    expect(p.unlockOrientation).toHaveBeenCalledTimes(1);
  });
  it('a lock during the delay cancels the pending unlock', () => {
    const p = plugin();
    const e = envOf(p);
    nativeUnlockOrientation(e);
    nativeLockOrientation('landscape', e);
    vi.advanceTimersByTime(IOS_UNLOCK_DELAY_MS * 2);
    expect(p.unlockOrientation).not.toHaveBeenCalled();
    expect(p.lockOrientation).toHaveBeenLastCalledWith({ orientation: 'landscape' });
  });
  it('a second unlock restarts the delay, without double calls', () => {
    const p = plugin();
    const e = envOf(p);
    nativeUnlockOrientation(e);
    vi.advanceTimersByTime(IOS_UNLOCK_DELAY_MS - 100);
    nativeUnlockOrientation(e);
    vi.advanceTimersByTime(IOS_UNLOCK_DELAY_MS - 1);
    expect(p.unlockOrientation).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(p.unlockOrientation).toHaveBeenCalledTimes(1);
  });
  it('does nothing without the plugin and never throws', () => {
    expect(() => nativeUnlockOrientation(envOf(undefined))).not.toThrow();
    expect(() => nativeUnlockOrientation({ native: false })).not.toThrow();
    vi.advanceTimersByTime(IOS_UNLOCK_DELAY_MS);
  });
});

describe('native picture-in-picture (Android)', () => {
  const pipPlugin = (value = true) => ({
    ...plugin(),
    isPipSupported: vi.fn(() => Promise.resolve({ value })),
    setPip: vi.fn(() => Promise.resolve()),
    enterPip: vi.fn(() => Promise.resolve({ ok: true })),
    addListener: vi.fn(() => Promise.resolve({ remove: vi.fn(() => Promise.resolve()) })),
  });
  const android = (p: unknown) => ({ ...envOf(p as ReturnType<typeof plugin>), android: true });

  it('is supported only on the Android app when the plugin says so', async () => {
    expect(await nativePipSupported(android(pipPlugin()))).toBe(true);
    expect(await nativePipSupported(android(pipPlugin(false)))).toBe(false);
    expect(await nativePipSupported(envOf(pipPlugin() as never))).toBe(false);
  });
  it('is false for an old shell whose plugin rejects the call', async () => {
    const p = { ...plugin(), isPipSupported: vi.fn(() => Promise.reject(new Error('not implemented'))) };
    expect(await nativePipSupported(android(p))).toBe(false);
    expect(await nativePipSupported(android(plugin()))).toBe(false);
  });
  it('sends the state with a rounded size, or none when unknown', () => {
    const p = pipPlugin();
    nativeSetPip(true, 1919.6, 1080, android(p));
    nativeSetPip(false, 0, 0, android(p));
    expect(p.setPip).toHaveBeenNthCalledWith(1, { active: true, width: 1920, height: 1080 });
    expect(p.setPip).toHaveBeenNthCalledWith(2, { active: false });
    expect(pipSize(Number.NaN, 5)).toEqual({});
  });
  it('does not call setPip off Android', () => {
    const p = pipPlugin();
    nativeSetPip(true, 10, 10, envOf(p as never));
    expect(p.setPip).not.toHaveBeenCalled();
  });
  it('enters and reports the result, never throwing', async () => {
    expect(await nativeEnterPip(android(pipPlugin()))).toBe(true);
    expect(await nativeEnterPip(envOf(pipPlugin() as never))).toBe(false);
    const bad = { ...plugin(), enterPip: vi.fn(() => Promise.reject(new Error('x'))) };
    expect(await nativeEnterPip(android(bad))).toBe(false);
  });
  it('listens and unsubscribes through the handle', async () => {
    const remove = vi.fn(() => Promise.resolve());
    let fire: (d: { inPip?: boolean; dismissed?: boolean }) => void = () => undefined;
    const p = {
      ...pipPlugin(),
      addListener: vi.fn((_n: string, cb: typeof fire) => {
        fire = cb;
        return Promise.resolve({ remove });
      }),
    };
    const cb = vi.fn();
    const off = onNativePipChange(cb, android(p));
    await Promise.resolve();
    fire({ inPip: false, dismissed: true });
    expect(p.addListener).toHaveBeenCalledWith('pipChange', expect.any(Function));
    expect(cb).toHaveBeenCalledWith({ inPip: false, dismissed: true });
    off();
    expect(remove).toHaveBeenCalled();
    fire({ inPip: true });
    expect(cb).toHaveBeenCalledTimes(1);
  });
  it('unsubscribing before the handle arrives still removes it', async () => {
    const remove = vi.fn(() => Promise.resolve());
    const p = { ...pipPlugin(), addListener: vi.fn(() => Promise.resolve({ remove })) };
    onNativePipChange(() => undefined, android(p))();
    await Promise.resolve();
    await Promise.resolve();
    expect(remove).toHaveBeenCalled();
  });
});
