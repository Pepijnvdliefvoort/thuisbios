import { beforeEach, describe, expect, it } from 'vitest';
import { cacheClear, cacheGeneration, cacheGet, cacheSet, cacheSize, MAX_ENTRIES } from './queryCache';

beforeEach(() => cacheClear());

describe('queryCache', () => {
  it('misses, then hits after a set', () => {
    expect(cacheGet('a')).toBeNull();
    cacheSet('a', [1, 2]);
    expect(cacheGet<number[]>('a')).toEqual({ value: [1, 2] });
  });

  it('refreshes an entry by setting it again', () => {
    cacheSet('a', 1);
    cacheSet('a', 2);
    expect(cacheGet('a')).toEqual({ value: 2 });
    expect(cacheSize()).toBe(1);
  });

  it('keeps falsy values as hits', () => {
    cacheSet('a', null);
    expect(cacheGet('a')).toEqual({ value: null });
  });

  it('evicts the least recently used entry beyond the limit', () => {
    for (let i = 0; i < MAX_ENTRIES; i++) cacheSet(`k${i}`, i);
    cacheGet('k0'); // k0 is now the newest, k1 the oldest
    cacheSet('extra', 1);
    expect(cacheSize()).toBe(MAX_ENTRIES);
    expect(cacheGet('k1')).toBeNull();
    expect(cacheGet('k0')).not.toBeNull();
    expect(cacheGet('extra')).not.toBeNull();
  });

  it('clears everything and bumps the generation', () => {
    cacheSet('a', 1);
    const before = cacheGeneration();
    cacheClear();
    expect(cacheGet('a')).toBeNull();
    expect(cacheSize()).toBe(0);
    expect(cacheGeneration()).toBe(before + 1);
  });
});
