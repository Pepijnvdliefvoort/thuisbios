import { describe, expect, it } from 'vitest';
import { canAnimate, shouldAnimateBack } from './viewTransition';

describe('canAnimate', () => {
  it('needs the API and no reduced-motion preference', () => {
    expect(canAnimate(true, false)).toBe(true);
    expect(canAnimate(false, false)).toBe(false);
    expect(canAnimate(true, true)).toBe(false);
  });
});

describe('shouldAnimateBack', () => {
  it('animates every pop outside iOS', () => {
    expect(shouldAnimateBack(false, false)).toBe(true);
    expect(shouldAnimateBack(false, true)).toBe(true);
  });
  it('on iOS leaves a swipe-back to the system and animates the Back button', () => {
    expect(shouldAnimateBack(true, false)).toBe(false);
    expect(shouldAnimateBack(true, true)).toBe(true);
  });
});
