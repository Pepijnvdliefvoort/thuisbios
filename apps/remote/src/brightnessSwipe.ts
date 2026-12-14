import type { ScrubRect } from './scrub';

/** A drag must move this far (px) before it counts as a brightness drag or as a sideways move. */
export const SLOP = 10;
/** Clicks this soon (ms) after a brightness drag ended are ignored (the browser may still send one). */
export const CLICK_GUARD_MS = 400;
/** A drag over this share of the stage height changes the brightness from nothing to full. */
const TRAVEL = 0.6;
const EDGE_X = 16;
const EDGE_Y = 56;
const ZONE_WIDTH = 0.35;

/**
 * Whether a touch starts inside the brightness zone: the viewer's left side of the landscape stage, clear of the
 * left edge (the system back swipe), the top edge and the home bar. `safeLeft` is the stage's left safe inset.
 */
export function inBrightnessZone(x: number, y: number, rect: ScrubRect, safeLeft: number): boolean {
  return (
    x >= rect.left + safeLeft + EDGE_X &&
    x <= rect.left + rect.width * ZONE_WIDTH &&
    y >= rect.top + EDGE_Y &&
    y <= rect.top + rect.height - EDGE_Y
  );
}

/** The new brightness 0..1 for a drag of `dy` px (negative = up = brighter) from `start`. */
export function brightnessAfterDrag(start: number, dy: number, stageHeight: number): number {
  if (!(stageHeight > 0) || !Number.isFinite(dy)) return clamp(start);
  return clamp(start - dy / (stageHeight * TRAVEL));
}

function clamp(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5;
}

export type SwipePhase = 'idle' | 'pending' | 'brightness' | 'abandoned';

export interface SwipeState {
  phase: SwipePhase;
  pointerId: number;
  x0: number;
  y0: number;
  /** The brightness when the drag began. */
  start: number;
  /** The latest brightness of a brightness drag. */
  value: number;
}

export const IDLE: SwipeState = { phase: 'idle', pointerId: -1, x0: 0, y0: 0, start: 0.5, value: 0.5 };

/** A finger went down. Starts watching it when it is inside the zone, otherwise the swipe stays idle. */
export function swipeDown(pointerId: number, x: number, y: number, rect: ScrubRect, safeLeft: number, current: number): SwipeState {
  if (!inBrightnessZone(x, y, rect, safeLeft)) return IDLE;
  return { phase: 'pending', pointerId, x0: x, y0: y, start: clamp(current), value: clamp(current) };
}

/**
 * A finger moved. A drag that moves more than SLOP px mostly up or down becomes a brightness drag; one that first
 * moves mostly sideways is abandoned for good (until the finger lifts).
 */
export function swipeMove(s: SwipeState, pointerId: number, x: number, y: number, rect: ScrubRect): SwipeState {
  if (s.pointerId !== pointerId || s.phase === 'idle' || s.phase === 'abandoned') return s;
  const dx = x - s.x0;
  const dy = y - s.y0;
  if (s.phase === 'pending') {
    if (Math.hypot(dx, dy) <= SLOP) return s;
    if (!(Math.abs(dy) > Math.abs(dx))) return { ...s, phase: 'abandoned' };
    return { ...s, phase: 'brightness', value: brightnessAfterDrag(s.start, dy, rect.height) };
  }
  return { ...s, value: brightnessAfterDrag(s.start, dy, rect.height) };
}

/** Whether a click at `now` should be ignored because a brightness drag ended at `endedAt` (null: none yet). */
export function clickGuarded(endedAt: number | null, now: number): boolean {
  return endedAt !== null && now - endedAt <= CLICK_GUARD_MS && now >= endedAt;
}
