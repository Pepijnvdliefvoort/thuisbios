import { describe, expect, it, vi } from 'vitest';
import { documentScrolled, lockDocumentScroll } from './nativeScroll';

function fakeWindow(scrollY = 0, scrollX = 0) {
  const listeners: Record<string, () => void> = {};
  const w = {
    scrollX,
    scrollY,
    scrollTo: vi.fn((x: number, y: number) => {
      w.scrollX = x;
      w.scrollY = y;
    }),
    addEventListener: vi.fn((type: string, fn: () => void) => {
      listeners[type] = fn;
    }),
    removeEventListener: vi.fn((type: string) => {
      delete listeners[type];
    }),
  };
  return { w, listeners };
}

describe('documentScrolled', () => {
  it('is true only when moved away from the origin', () => {
    expect(documentScrolled({ scrollX: 0, scrollY: 0 })).toBe(false);
    expect(documentScrolled({ scrollX: 0, scrollY: 20 })).toBe(true);
    expect(documentScrolled({ scrollX: 5, scrollY: 0 })).toBe(true);
  });
});

describe('lockDocumentScroll', () => {
  it('does nothing outside the native app', () => {
    const { w } = fakeWindow(30);
    lockDocumentScroll(w as unknown as Window, false)();
    expect(w.addEventListener).not.toHaveBeenCalled();
    expect(w.scrollTo).not.toHaveBeenCalled();
  });

  it('resets a scrolled document, now and on every scroll event', () => {
    const { w, listeners } = fakeWindow(20);
    lockDocumentScroll(w as unknown as Window, true);
    expect(w.scrollTo).toHaveBeenCalledWith(0, 0);
    w.scrollTo.mockClear();
    listeners.scroll();
    expect(w.scrollTo).not.toHaveBeenCalled();
    w.scrollY = 18;
    listeners.scroll();
    expect(w.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('stops listening when disposed', () => {
    const { w, listeners } = fakeWindow();
    const stop = lockDocumentScroll(w as unknown as Window, true);
    expect(listeners.scroll).toBeDefined();
    stop();
    expect(listeners.scroll).toBeUndefined();
  });
});
