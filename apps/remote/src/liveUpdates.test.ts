import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { affectsItem, createLiveUpdates, mergeChanges, needsCatchUp, parseLiveChange } from './liveUpdates';

describe('parseLiveChange', () => {
  it('reads UserDataChanged', () => {
    const msg = { MessageType: 'UserDataChanged', Data: { UserId: 'u', UserDataList: [{ ItemId: 'a', Played: true }, { ItemId: 'b' }, {}, null] } };
    expect(parseLiveChange(msg)).toEqual({ ids: ['a', 'b'], all: false });
  });
  it('reads LibraryChanged', () => {
    const msg = { MessageType: 'LibraryChanged', Data: { ItemsAdded: ['a'], ItemsUpdated: ['b', 3], ItemsRemoved: ['c'], FoldersAddedTo: [] } };
    expect(parseLiveChange(msg)).toEqual({ ids: ['a', 'b', 'c'], all: false });
  });
  it('ignores everything else without throwing', () => {
    expect(parseLiveChange({ MessageType: 'Sessions', Data: [] })).toBeNull();
    expect(parseLiveChange({ MessageType: 'UserDataChanged' })).toBeNull();
    expect(parseLiveChange({ MessageType: 'UserDataChanged', Data: { UserDataList: 'x' } })).toEqual({ ids: [], all: false });
    expect(parseLiveChange(null as never)).toBeNull();
  });
});

describe('affectsItem', () => {
  const change = { ids: ['ep1'], all: false };
  it('matches the page, its series or season', () => {
    expect(affectsItem(change, ['ep1'])).toBe(true);
    expect(affectsItem(change, ['x', 'ep1', undefined])).toBe(true);
    expect(affectsItem(change, ['x', undefined])).toBe(false);
  });
  it('broad pages and catch-ups always match', () => {
    expect(affectsItem(change, ['x'], true)).toBe(true);
    expect(affectsItem({ ids: [], all: true }, ['x'])).toBe(true);
  });
});

describe('needsCatchUp', () => {
  it('only after a while hidden', () => {
    expect(needsCatchUp(0, 29_999)).toBe(false);
    expect(needsCatchUp(0, 30_000)).toBe(true);
  });
});

describe('createLiveUpdates', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('debounces and merges a burst into one call', () => {
    const live = createLiveUpdates(() => false, 1000, 0);
    const seen: unknown[] = [];
    live.subscribe((c) => seen.push(c));
    live.push({ ids: ['a'], all: false });
    vi.advanceTimersByTime(900);
    live.push({ ids: ['a', 'b'], all: false });
    vi.advanceTimersByTime(900);
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(seen).toEqual([{ ids: ['a', 'b'], all: false }]);
  });

  it('drops changes while offline', () => {
    let offline = true;
    const live = createLiveUpdates(() => offline, 1000, 0);
    const fn = vi.fn();
    live.subscribe(fn);
    live.push({ ids: ['a'], all: false });
    vi.advanceTimersByTime(2000);
    expect(fn).not.toHaveBeenCalled();
    offline = false;
    live.push({ ids: ['a'], all: false });
    offline = true; // went offline during the wait
    vi.advanceTimersByTime(2000);
    expect(fn).not.toHaveBeenCalled();
  });

  it('unsubscribe and dispose stop delivery', () => {
    const live = createLiveUpdates(() => false, 10, 0);
    const fn = vi.fn();
    const off = live.subscribe(fn);
    off();
    live.push({ ids: [], all: true });
    vi.advanceTimersByTime(20);
    expect(fn).not.toHaveBeenCalled();
  });

  it('holds changes while paused and delivers them on resume', () => {
    const live = createLiveUpdates(() => false, 1000, 0);
    const fn = vi.fn();
    live.subscribe(fn);
    live.setPaused(true);
    live.push({ ids: ['a'], all: false });
    vi.advanceTimersByTime(60_000);
    expect(fn).not.toHaveBeenCalled();
    live.setPaused(false);
    vi.advanceTimersByTime(1000);
    expect(fn).toHaveBeenCalledWith({ ids: ['a'], all: false });
  });

  it('spaces rounds minGapMs apart', () => {
    vi.setSystemTime(0);
    const live = createLiveUpdates(() => false, 1000, 5000);
    const fn = vi.fn();
    live.subscribe(fn);
    live.push({ ids: ['a'], all: false });
    vi.advanceTimersByTime(1000);
    expect(fn).toHaveBeenCalledTimes(1);
    live.push({ ids: ['b'], all: false });
    vi.advanceTimersByTime(2000);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(4000);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('mergeChanges ors all', () => {
    expect(mergeChanges({ ids: ['a'], all: false }, { ids: [], all: true })).toEqual({ ids: ['a'], all: true });
  });
});
