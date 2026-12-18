import { describe, expect, it } from 'vitest';
import { OFFLINE_TRY_MS, recentOfflineTry } from '../www/offline.js';

describe('recentOfflineTry', () => {
  const now = 1_000_000;
  it('is true for a fresh mark', () => {
    expect(recentOfflineTry(String(now - 2000), now)).toBe(true);
  });
  it('is false once the mark is old', () => {
    expect(recentOfflineTry(String(now - OFFLINE_TRY_MS), now)).toBe(false);
  });
  it('is false for a mark from the future', () => {
    expect(recentOfflineTry(String(now + 5000), now)).toBe(false);
  });
  it('is false for missing or garbage values', () => {
    expect(recentOfflineTry(null, now)).toBe(false);
    expect(recentOfflineTry('', now)).toBe(false);
    expect(recentOfflineTry('abc', now)).toBe(false);
  });
});
