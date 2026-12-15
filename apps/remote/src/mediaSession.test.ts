// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildMetadata, buildNativeState, dispatchNativeAction, positionStateFor, safeSetHandler, safeSetPositionState } from './mediaSession';
import type { BaseItem } from './jellyfin/types';

const SERVER = 'http://jf';

describe('buildMetadata', () => {
  it('describes a movie with its year and artwork', () => {
    const item = { Id: 'm1', Name: 'Heat', Type: 'Movie', ProductionYear: 1995, ImageTags: { Primary: 'p', Thumb: 't' } } as BaseItem;
    const m = buildMetadata(item, SERVER);
    expect(m.title).toBe('Heat');
    expect(m.artist).toBe('1995');
    expect(m.album).toBe('Thuisbios');
    expect(m.artwork.length).toBeGreaterThan(0);
    expect(m.artwork.every((a) => a.src.startsWith(SERVER) && a.type === 'image/jpeg' && /^\d+x\d+$/.test(a.sizes))).toBe(true);
  });

  it('describes an episode with series and number', () => {
    const item = { Id: 'e1', Name: 'Pilot', Type: 'Episode', SeriesName: 'Show', ParentIndexNumber: 1, IndexNumber: 2 } as BaseItem;
    expect(buildMetadata(item, SERVER).artist).toBe('Show · S1:E2');
  });

  it('skips missing images and a missing year', () => {
    const item = { Id: 'm2', Name: 'Bare', Type: 'Movie' } as BaseItem;
    const m = buildMetadata(item, SERVER);
    expect(m.artwork).toEqual([]);
    expect(m.artist).toBe('');
  });
});

describe('positionStateFor', () => {
  it('clamps the position and defaults the rate', () => {
    expect(positionStateFor(100, 150, undefined)).toEqual({ duration: 100, position: 100, playbackRate: 1 });
    expect(positionStateFor(100, -5, 2)).toEqual({ duration: 100, position: 0, playbackRate: 2 });
    expect(positionStateFor(100, 10, 0)?.playbackRate).toBe(1);
  });
  it('rejects invalid durations', () => {
    expect(positionStateFor(NaN, 0)).toBeNull();
    expect(positionStateFor(Infinity, 0)).toBeNull();
    expect(positionStateFor(0, 0)).toBeNull();
  });
});

describe('safe wrappers', () => {
  afterEach(() => {
    delete (navigator as unknown as Record<string, unknown>).mediaSession;
    vi.unstubAllGlobals();
  });

  it('registers and clears an action handler, and survives browsers that reject it', () => {
    vi.stubGlobal('MediaMetadata', class {});
    const setActionHandler = vi.fn();
    Object.defineProperty(navigator, 'mediaSession', { value: { setActionHandler }, configurable: true });
    const handler = () => undefined;
    safeSetHandler('play', handler);
    safeSetHandler('play', null);
    expect(setActionHandler).toHaveBeenNthCalledWith(1, 'play', handler);
    expect(setActionHandler).toHaveBeenNthCalledWith(2, 'play', null);
    setActionHandler.mockImplementation(() => {
      throw new TypeError('unknown action');
    });
    expect(() => safeSetHandler('play', handler)).not.toThrow();
  });

  it('do not throw without mediaSession', () => {
    expect(() => safeSetHandler('play', null)).not.toThrow();
    expect(() => safeSetPositionState({ duration: 1, position: 0, playbackRate: 1 })).not.toThrow();
  });

  it('do not throw when the browser throws', () => {
    vi.stubGlobal('MediaMetadata', class {});
    const setActionHandler = vi.fn(() => {
      throw new TypeError('unsupported');
    });
    const setPositionState = vi.fn(() => {
      throw new TypeError('bad');
    });
    Object.defineProperty(navigator, 'mediaSession', { value: { setActionHandler, setPositionState }, configurable: true });
    expect(() => safeSetHandler('previoustrack', () => undefined)).not.toThrow();
    expect(() => safeSetPositionState({ duration: 1, position: 0, playbackRate: 1 })).not.toThrow();
    expect(setActionHandler).toHaveBeenCalled();
    expect(setPositionState).toHaveBeenCalled();
  });
});

describe('buildNativeState', () => {
  const item = { Id: 'e1', Name: 'Pilot', Type: 'Episode', SeriesName: 'Show', ParentIndexNumber: 1, IndexNumber: 2, ImageTags: { Primary: 'p' } } as BaseItem;
  it('carries metadata, the first artwork and the playback facts', () => {
    const s = buildNativeState(item, SERVER, { duration: 100, position: 30, rate: 1.5, playing: true, hasPrevious: false, hasNext: true });
    expect(s).toMatchObject({ title: 'Pilot', artist: 'Show · S1:E2', duration: 100, position: 30, rate: 1.5, playing: true, hasPrevious: false, hasNext: true });
    expect(s.artworkUrl).toBe(buildMetadata(item, SERVER).artwork[0].src);
  });
  it('clamps the position and zeroes an unknown duration', () => {
    expect(buildNativeState(item, SERVER, { duration: 100, position: 500, playing: false, hasPrevious: false, hasNext: false }).position).toBe(100);
    const s = buildNativeState(item, SERVER, { duration: NaN, position: 5, playing: false, hasPrevious: false, hasNext: false });
    expect(s).toMatchObject({ duration: 0, position: 0, rate: 1 });
  });
  it('has an empty artwork url without images', () => {
    const bare = { Id: 'm', Name: 'B', Type: 'Movie' } as BaseItem;
    expect(buildNativeState(bare, SERVER, { duration: 1, position: 0, playing: false, hasPrevious: false, hasNext: false }).artworkUrl).toBe('');
  });
});

describe('dispatchNativeAction', () => {
  const cbs = () => ({ onPlay: vi.fn(), onPause: vi.fn(), onSeekBy: vi.fn(), onSeekTo: vi.fn(), onPrevious: vi.fn(), onNext: vi.fn() });
  it('maps every action to its callback', () => {
    const c = cbs();
    dispatchNativeAction({ action: 'play' }, c);
    dispatchNativeAction({ action: 'pause' }, c);
    dispatchNativeAction({ action: 'seekby', seconds: -10 }, c);
    dispatchNativeAction({ action: 'seekto', seconds: 42 }, c);
    dispatchNativeAction({ action: 'previous' }, c);
    dispatchNativeAction({ action: 'next' }, c);
    expect(c.onPlay).toHaveBeenCalledTimes(1);
    expect(c.onPause).toHaveBeenCalledTimes(1);
    expect(c.onSeekBy).toHaveBeenCalledWith(-10);
    expect(c.onSeekTo).toHaveBeenCalledWith(42);
    expect(c.onPrevious).toHaveBeenCalledTimes(1);
    expect(c.onNext).toHaveBeenCalledTimes(1);
  });
  it('ignores seeks without seconds, missing callbacks and unknown actions', () => {
    const c = cbs();
    dispatchNativeAction({ action: 'seekby' }, c);
    dispatchNativeAction({ action: 'seekto', seconds: NaN }, c);
    dispatchNativeAction({ action: 'bogus' as never }, c);
    expect(c.onSeekBy).not.toHaveBeenCalled();
    expect(c.onSeekTo).not.toHaveBeenCalled();
    const { onPrevious: _p, onNext: _n, ...rest } = c;
    expect(() => {
      dispatchNativeAction({ action: 'previous' }, rest);
      dispatchNativeAction({ action: 'next' }, rest);
    }).not.toThrow();
  });
});
