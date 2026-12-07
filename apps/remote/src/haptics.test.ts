import { describe, expect, it, vi } from 'vitest';
import { hapticTap } from './haptics';

describe('hapticTap', () => {
  it('uses the native Haptics plugin when the app shell has it', () => {
    const impact = vi.fn(() => Promise.resolve());
    const vibrate = vi.fn();
    expect(hapticTap({ capacitor: { Plugins: { Haptics: { impact } } }, vibrate })).toBe('native');
    expect(impact).toHaveBeenCalledWith({ style: 'MEDIUM' });
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('falls back to vibrate in a browser or an older shell', () => {
    const vibrate = vi.fn();
    expect(hapticTap({ capacitor: { Plugins: {} }, vibrate })).toBe('vibrate');
    expect(vibrate).toHaveBeenCalledWith(15);
  });

  it('does nothing without either, and never throws', () => {
    expect(hapticTap({})).toBe('none');
    const impact = () => {
      throw new Error('boom');
    };
    expect(hapticTap({ capacitor: { Plugins: { Haptics: { impact } } } })).toBe('none');
  });

  it('swallows a rejected plugin call', async () => {
    const impact = vi.fn(() => Promise.reject(new Error('no')));
    expect(hapticTap({ capacitor: { Plugins: { Haptics: { impact } } } })).toBe('native');
    await Promise.resolve();
  });
});
