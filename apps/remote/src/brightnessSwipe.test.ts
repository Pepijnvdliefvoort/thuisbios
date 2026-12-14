import { describe, expect, it } from 'vitest';
import { brightnessAfterDrag, clickGuarded, IDLE, inBrightnessZone, swipeDown, swipeMove } from './brightnessSwipe';

const rect = { left: 0, top: 0, width: 800, height: 400 };

describe('inBrightnessZone', () => {
  it('accepts the left third, clear of the edges', () => {
    expect(inBrightnessZone(100, 200, rect, 0)).toBe(true);
    expect(inBrightnessZone(280, 56, rect, 0)).toBe(true);
    expect(inBrightnessZone(100, 344, rect, 0)).toBe(true);
  });
  it('rejects the system gesture edges and the rest of the stage', () => {
    expect(inBrightnessZone(15, 200, rect, 0)).toBe(false);
    expect(inBrightnessZone(100, 55, rect, 0)).toBe(false);
    expect(inBrightnessZone(100, 345, rect, 0)).toBe(false);
    expect(inBrightnessZone(281, 200, rect, 0)).toBe(false);
    expect(inBrightnessZone(500, 200, rect, 0)).toBe(false);
  });
  it('keeps clear of the safe area and follows the stage position', () => {
    expect(inBrightnessZone(50, 200, rect, 40)).toBe(false);
    expect(inBrightnessZone(56, 200, rect, 40)).toBe(true);
    expect(inBrightnessZone(110, 260, { ...rect, left: 10, top: 60 }, 0)).toBe(true);
    expect(inBrightnessZone(20, 260, { ...rect, left: 10, top: 60 }, 0)).toBe(false);
  });
});

describe('brightnessAfterDrag', () => {
  it('goes up when dragging up and clamps', () => {
    expect(brightnessAfterDrag(0.5, -120, 400)).toBeCloseTo(1);
    expect(brightnessAfterDrag(0.5, -24, 400)).toBeCloseTo(0.6);
    expect(brightnessAfterDrag(0.5, 24, 400)).toBeCloseTo(0.4);
    expect(brightnessAfterDrag(0.5, -999, 400)).toBe(1);
    expect(brightnessAfterDrag(0.5, 999, 400)).toBe(0);
  });
  it('is safe with bad input', () => {
    expect(brightnessAfterDrag(0.5, -10, 0)).toBe(0.5);
    expect(brightnessAfterDrag(0.5, Number.NaN, 400)).toBe(0.5);
  });
});

describe('swipe state', () => {
  it('ignores a touch outside the zone', () => {
    expect(swipeDown(1, 600, 200, rect, 0, 0.5)).toBe(IDLE);
    expect(swipeMove(IDLE, 1, 600, 100, rect)).toBe(IDLE);
  });
  it('waits within the slop, then becomes a brightness drag when mostly vertical', () => {
    let s = swipeDown(1, 100, 200, rect, 0, 0.5);
    s = swipeMove(s, 1, 103, 195, rect);
    expect(s.phase).toBe('pending');
    s = swipeMove(s, 1, 104, 180, rect);
    expect(s.phase).toBe('brightness');
    expect(s.value).toBeCloseTo(0.5 + 20 / 240);
    s = swipeMove(s, 1, 300, 140, rect);
    expect(s.phase).toBe('brightness');
    expect(s.value).toBeCloseTo(0.5 + 60 / 240);
  });
  it('abandons a drag that first moves sideways, for good', () => {
    let s = swipeDown(1, 100, 200, rect, 0, 0.5);
    s = swipeMove(s, 1, 130, 205, rect);
    expect(s.phase).toBe('abandoned');
    s = swipeMove(s, 1, 130, 100, rect);
    expect(s.phase).toBe('abandoned');
    expect(s.value).toBe(0.5);
  });
  it('ignores other pointers', () => {
    const s = swipeDown(1, 100, 200, rect, 0, 0.5);
    expect(swipeMove(s, 2, 100, 100, rect)).toBe(s);
  });
});

describe('clickGuarded', () => {
  it('blocks clicks shortly after a drag only', () => {
    expect(clickGuarded(null, 1000)).toBe(false);
    expect(clickGuarded(1000, 1300)).toBe(true);
    expect(clickGuarded(1000, 1401)).toBe(false);
  });
});
