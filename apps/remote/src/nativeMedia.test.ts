import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  nativeMediaAvailable,
  nativeMediaClear,
  nativeMediaUpdate,
  onNativeMediaAction,
  resetNativeMediaCache,
  type NativeMediaState,
} from './nativeMedia';

const state: NativeMediaState = {
  title: 'T',
  artist: 'A',
  artworkUrl: 'u',
  duration: 100,
  position: 5,
  rate: 1,
  playing: true,
  hasPrevious: false,
  hasNext: true,
};

function plugin(available: () => Promise<unknown> = () => Promise.resolve({ value: true })) {
  const remove = vi.fn(() => Promise.resolve());
  let listener: ((d: never) => void) | undefined;
  return {
    remove,
    emit: (d: unknown) => listener && listener(d as never),
    isAvailable: vi.fn(available),
    update: vi.fn(() => Promise.resolve()),
    clear: vi.fn(() => Promise.resolve()),
    addListener: vi.fn((_e: string, cb: (d: never) => void) => {
      listener = cb;
      return Promise.resolve({ remove });
    }),
  };
}
const envOf = (p: ReturnType<typeof plugin> | undefined, android = true, available?: boolean) => ({
  android,
  capacitor: {
    Plugins: p ? { ThuisbiosMedia: p } : {},
    ...(available === undefined ? {} : { isPluginAvailable: () => available }),
  },
});

beforeEach(() => resetNativeMediaCache());

describe('nativeMediaAvailable', () => {
  it('is true on Android with the plugin', async () => {
    expect(await nativeMediaAvailable(envOf(plugin()))).toBe(true);
  });
  it('is false outside the Android app, without the plugin or when Capacitor says no', async () => {
    expect(await nativeMediaAvailable(envOf(plugin(), false))).toBe(false);
    expect(await nativeMediaAvailable(envOf(undefined))).toBe(false);
    expect(await nativeMediaAvailable(envOf(plugin(), true, false))).toBe(false);
    expect(await nativeMediaAvailable({ android: true })).toBe(false);
  });
  it('is false when an old shell rejects the call, and caches that', async () => {
    const p = plugin(() => Promise.reject(new Error('not implemented')));
    expect(await nativeMediaAvailable(envOf(p))).toBe(false);
    expect(await nativeMediaAvailable(envOf(p))).toBe(false);
    expect(p.isAvailable).toHaveBeenCalledTimes(1);
  });
  it('does not cache a missing bridge', async () => {
    expect(await nativeMediaAvailable(envOf(undefined))).toBe(false);
    expect(await nativeMediaAvailable(envOf(plugin()))).toBe(true);
  });
});

describe('update and clear', () => {
  it('forward to the plugin', () => {
    const p = plugin();
    nativeMediaUpdate(state, envOf(p));
    nativeMediaClear(envOf(p));
    expect(p.update).toHaveBeenCalledWith(state);
    expect(p.clear).toHaveBeenCalled();
  });
  it('never throw', () => {
    const p = plugin();
    p.update.mockImplementation(() => {
      throw new Error('x');
    });
    p.clear.mockImplementation(() => Promise.reject(new Error('x')));
    expect(() => nativeMediaUpdate(state, envOf(p))).not.toThrow();
    expect(() => nativeMediaClear(envOf(p))).not.toThrow();
    expect(() => nativeMediaUpdate(state, envOf(undefined))).not.toThrow();
  });
});

describe('onNativeMediaAction', () => {
  it('delivers actions and removes the listener on unsubscribe', async () => {
    const p = plugin();
    const cb = vi.fn();
    const off = onNativeMediaAction(cb, envOf(p));
    await Promise.resolve();
    p.emit({ action: 'seekby', seconds: -10 });
    expect(cb).toHaveBeenCalledWith({ action: 'seekby', seconds: -10 });
    off();
    expect(p.remove).toHaveBeenCalledTimes(1);
    p.emit({ action: 'play' });
    expect(cb).toHaveBeenCalledTimes(1);
  });
  it('removes the listener when unsubscribed before the handle arrived', async () => {
    const p = plugin();
    const off = onNativeMediaAction(vi.fn(), envOf(p));
    off();
    await Promise.resolve();
    await Promise.resolve();
    expect(p.remove).toHaveBeenCalledTimes(1);
  });
  it('is a no-op without the plugin', () => {
    expect(() => onNativeMediaAction(vi.fn(), envOf(undefined))()).not.toThrow();
  });
});
