import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusSearchInput, registerSearchInput } from './searchFocus';

afterEach(() => registerSearchInput(null));

describe('searchFocus', () => {
  it('does nothing without a registered input', () => {
    expect(focusSearchInput()).toBe(false);
  });

  it('focuses the registered input', () => {
    const focus = vi.fn();
    registerSearchInput({ focus } as unknown as HTMLInputElement);
    expect(focusSearchInput()).toBe(true);
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('forgets the input once unregistered', () => {
    const focus = vi.fn();
    registerSearchInput({ focus } as unknown as HTMLInputElement);
    registerSearchInput(null);
    expect(focusSearchInput()).toBe(false);
    expect(focus).not.toHaveBeenCalled();
  });
});
