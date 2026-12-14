import { describe, expect, it } from 'vitest';
import { playerLayout } from './playerOrientation';

const phone = { coarse: true, mouse: false };

describe('playerLayout', () => {
  it('turns the stage on a phone held upright (today)', () => {
    expect(playerLayout({ ...phone, portrait: true, upright: false })).toEqual({ rotated: true, uprightLayout: false, canChoose: true });
  });
  it('does not turn it in landscape', () => {
    expect(playerLayout({ ...phone, portrait: false, upright: false })).toEqual({ rotated: false, uprightLayout: false, canChoose: true });
  });
  it('shows the portrait layout, unturned, when upright is on and the phone is held upright', () => {
    expect(playerLayout({ ...phone, portrait: true, upright: true })).toEqual({ rotated: false, uprightLayout: true, canChoose: true });
  });
  it('shows the landscape layout when upright is on but the phone is turned sideways', () => {
    expect(playerLayout({ ...phone, portrait: false, upright: true })).toEqual({ rotated: false, uprightLayout: false, canChoose: true });
  });
  it('never changes for a mouse', () => {
    expect(playerLayout({ portrait: true, coarse: false, mouse: true, upright: true })).toEqual({ rotated: false, uprightLayout: false, canChoose: false });
    expect(playerLayout({ portrait: false, coarse: false, mouse: true, upright: true })).toEqual({ rotated: false, uprightLayout: false, canChoose: false });
  });
  it('keeps the old turn for a touch screen with a mouse attached', () => {
    expect(playerLayout({ portrait: true, coarse: true, mouse: true, upright: true })).toEqual({ rotated: true, uprightLayout: false, canChoose: false });
  });
  it('never turns the stage when the native app turns the screen', () => {
    expect(playerLayout({ ...phone, portrait: true, upright: false, nativeLock: true })).toEqual({ rotated: false, uprightLayout: false, canChoose: true });
    expect(playerLayout({ ...phone, portrait: true, upright: true, nativeLock: true })).toEqual({ rotated: false, uprightLayout: true, canChoose: true });
    expect(playerLayout({ portrait: true, coarse: true, mouse: true, upright: true, nativeLock: true }).rotated).toBe(false);
  });
  it('never turns a fine-pointer narrow window', () => {
    expect(playerLayout({ portrait: true, coarse: false, mouse: false, upright: false }).rotated).toBe(false);
  });
});
