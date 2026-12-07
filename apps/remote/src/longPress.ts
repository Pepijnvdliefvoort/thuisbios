/** How long a finger (or mouse button) must stay down before a hold counts. */
export const LONG_PRESS_MS = 800;
/** How far the pointer may drift during a hold before it counts as a scroll or drag instead. */
export const MOVE_TOLERANCE_PX = 10;

export interface Point {
  x: number;
  y: number;
}

/** True when the pointer moved too far from where the hold started, so the hold is cancelled. */
export function movedTooFar(start: Point, now: Point): boolean {
  return Math.hypot(now.x - start.x, now.y - start.y) > MOVE_TOLERANCE_PX;
}
