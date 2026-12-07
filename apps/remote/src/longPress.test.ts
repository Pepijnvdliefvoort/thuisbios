import { describe, expect, it } from 'vitest';
import { MOVE_TOLERANCE_PX, movedTooFar } from './longPress';

describe('movedTooFar', () => {
  it('keeps a hold that stays in place', () => {
    expect(movedTooFar({ x: 10, y: 10 }, { x: 10, y: 10 })).toBe(false);
  });

  it('keeps a hold that drifts within the tolerance', () => {
    expect(movedTooFar({ x: 0, y: 0 }, { x: 6, y: 8 })).toBe(false);
    expect(movedTooFar({ x: 0, y: 0 }, { x: MOVE_TOLERANCE_PX, y: 0 })).toBe(false);
  });

  it('cancels a hold that moves further, in any direction', () => {
    expect(movedTooFar({ x: 0, y: 0 }, { x: 0, y: MOVE_TOLERANCE_PX + 1 })).toBe(true);
    expect(movedTooFar({ x: 20, y: 20 }, { x: 11, y: 11 })).toBe(true);
  });
});
