import { afterEach, describe, expect, it, vi } from 'vitest';
import * as nativePlayer from './nativePlayer';
import { enterLandscapeFullscreen, exitLandscapeFullscreen, lockOrientation, supportsElementFullscreen } from './fullscreen';

vi.mock('./nativePlayer', () => ({
  hasNativePlayer: vi.fn(() => false),
  nativeLockOrientation: vi.fn(),
  nativeUnlockOrientation: vi.fn(),
}));

interface FakeOptions {
  enabled?: boolean;
  fullscreen?: boolean;
  requestRejects?: boolean;
}

function fakeDoc({ enabled = true, fullscreen = false, requestRejects = false }: FakeOptions = {}) {
  const requestFullscreen = vi.fn(() => (requestRejects ? Promise.reject(new Error('denied')) : Promise.resolve()));
  const exitFullscreen = vi.fn(() => Promise.resolve());
  const doc = {
    fullscreenEnabled: enabled,
    fullscreenElement: fullscreen ? {} : null,
    documentElement: enabled ? { requestFullscreen } : {},
    exitFullscreen,
  };
  return { doc: doc as unknown as Document, requestFullscreen, exitFullscreen };
}

function fakeScreen(lock?: () => Promise<void>) {
  const unlock = vi.fn();
  const scr = { orientation: { lock, unlock } };
  return { scr: scr as unknown as Screen, unlock };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('supportsElementFullscreen', () => {
  it('is true when the document can go fullscreen', () => {
    expect(supportsElementFullscreen(fakeDoc().doc)).toBe(true);
  });
  it('is false when it cannot (iPhone)', () => {
    expect(supportsElementFullscreen(fakeDoc({ enabled: false }).doc)).toBe(false);
  });
});

describe('enterLandscapeFullscreen', () => {
  it('requests fullscreen, then locks landscape', async () => {
    const { doc, requestFullscreen } = fakeDoc();
    const lock = vi.fn(() => Promise.resolve());
    enterLandscapeFullscreen(doc, fakeScreen(lock).scr);
    expect(requestFullscreen).toHaveBeenCalledWith({ navigationUI: 'hide' });
    expect(lock).not.toHaveBeenCalled();
    await flush();
    expect(lock).toHaveBeenCalledWith('landscape');
  });
  it('does nothing when fullscreen is unsupported', async () => {
    const { doc, requestFullscreen } = fakeDoc({ enabled: false });
    const lock = vi.fn(() => Promise.resolve());
    enterLandscapeFullscreen(doc, fakeScreen(lock).scr);
    await flush();
    expect(requestFullscreen).not.toHaveBeenCalled();
    expect(lock).not.toHaveBeenCalled();
  });
  it('does nothing when already fullscreen', async () => {
    const { doc, requestFullscreen } = fakeDoc({ fullscreen: true });
    const lock = vi.fn(() => Promise.resolve());
    enterLandscapeFullscreen(doc, fakeScreen(lock).scr);
    await flush();
    expect(requestFullscreen).not.toHaveBeenCalled();
    expect(lock).not.toHaveBeenCalled();
  });
  it('survives a rejected orientation lock', async () => {
    const { doc } = fakeDoc();
    const lock = vi.fn(() => Promise.reject(new Error('NotSupportedError')));
    expect(() => enterLandscapeFullscreen(doc, fakeScreen(lock).scr)).not.toThrow();
    await flush();
    expect(lock).toHaveBeenCalled();
  });
  it('survives a missing orientation API', async () => {
    const { doc, requestFullscreen } = fakeDoc();
    expect(() => enterLandscapeFullscreen(doc, {} as unknown as Screen)).not.toThrow();
    expect(() => enterLandscapeFullscreen(doc, fakeScreen(undefined).scr)).not.toThrow();
    await flush();
    expect(requestFullscreen).toHaveBeenCalled();
  });
  it('survives a rejected fullscreen request', async () => {
    const { doc } = fakeDoc({ requestRejects: true });
    const lock = vi.fn(() => Promise.resolve());
    expect(() => enterLandscapeFullscreen(doc, fakeScreen(lock).scr)).not.toThrow();
    await flush();
    expect(lock).not.toHaveBeenCalled();
  });
});

describe('exitLandscapeFullscreen', () => {
  it('unlocks and exits fullscreen when fullscreen', () => {
    const { doc, exitFullscreen } = fakeDoc({ fullscreen: true });
    const { scr, unlock } = fakeScreen();
    exitLandscapeFullscreen(doc, scr);
    expect(unlock).toHaveBeenCalled();
    expect(exitFullscreen).toHaveBeenCalled();
  });
  it('only unlocks when not fullscreen', () => {
    const { doc, exitFullscreen } = fakeDoc();
    const { scr, unlock } = fakeScreen();
    exitLandscapeFullscreen(doc, scr);
    expect(unlock).toHaveBeenCalled();
    expect(exitFullscreen).not.toHaveBeenCalled();
  });
  it('does not throw without an orientation API', () => {
    expect(() => exitLandscapeFullscreen(fakeDoc().doc, {} as unknown as Screen)).not.toThrow();
  });
});

describe('lockOrientation', () => {
  // The preferred orientation is module state: put it back so the other tests see landscape.
  afterEach(() => lockOrientation('landscape', fakeDoc().doc, fakeScreen().scr));

  it('locks the orientation while fullscreen', () => {
    const { doc } = fakeDoc({ fullscreen: true });
    const lock = vi.fn(() => Promise.resolve());
    lockOrientation('portrait', doc, fakeScreen(lock).scr);
    expect(lock).toHaveBeenCalledWith('portrait');
  });
  it('does not lock outside fullscreen', () => {
    const lock = vi.fn(() => Promise.resolve());
    lockOrientation('portrait', fakeDoc().doc, fakeScreen(lock).scr);
    expect(lock).not.toHaveBeenCalled();
  });
  it('makes the next fullscreen entry lock that orientation', async () => {
    lockOrientation('portrait', fakeDoc().doc, fakeScreen().scr);
    const lock = vi.fn(() => Promise.resolve());
    enterLandscapeFullscreen(fakeDoc().doc, fakeScreen(lock).scr);
    await flush();
    expect(lock).toHaveBeenCalledWith('portrait');
  });
  it('survives a rejected lock, a missing API and a throwing lock', async () => {
    const { doc } = fakeDoc({ fullscreen: true });
    expect(() => lockOrientation('landscape', doc, fakeScreen(() => Promise.reject(new Error('x'))).scr)).not.toThrow();
    expect(() => lockOrientation('landscape', doc, {} as unknown as Screen)).not.toThrow();
    expect(() => lockOrientation('landscape', doc, fakeScreen(() => { throw new Error('x'); }).scr)).not.toThrow();
    await flush();
  });
});

describe('native player', () => {
  afterEach(() => {
    vi.mocked(nativePlayer.hasNativePlayer).mockReturnValue(false);
    vi.clearAllMocks();
    lockOrientation('landscape', fakeDoc().doc, fakeScreen().scr);
    vi.clearAllMocks();
  });

  it('locks the real screen without fullscreen', () => {
    vi.mocked(nativePlayer.hasNativePlayer).mockReturnValue(true);
    const lock = vi.fn(() => Promise.resolve());
    lockOrientation('portrait', fakeDoc().doc, fakeScreen(lock).scr);
    expect(nativePlayer.nativeLockOrientation).toHaveBeenCalledWith('portrait');
    expect(lock).not.toHaveBeenCalled();
  });
  it('frees the real screen on exit', () => {
    vi.mocked(nativePlayer.hasNativePlayer).mockReturnValue(true);
    exitLandscapeFullscreen(fakeDoc().doc, fakeScreen().scr);
    expect(nativePlayer.nativeUnlockOrientation).toHaveBeenCalled();
  });
  it('leaves the native plugin alone in a browser', () => {
    lockOrientation('landscape', fakeDoc().doc, fakeScreen().scr);
    exitLandscapeFullscreen(fakeDoc().doc, fakeScreen().scr);
    expect(nativePlayer.nativeLockOrientation).not.toHaveBeenCalled();
    expect(nativePlayer.nativeUnlockOrientation).not.toHaveBeenCalled();
  });
});
