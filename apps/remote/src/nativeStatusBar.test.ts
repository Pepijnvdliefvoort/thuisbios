import { afterEach, describe, expect, it, vi } from 'vitest';
import { setStatusBarHidden } from './nativeStatusBar';

const g = globalThis as unknown as { window?: unknown };
const original = g.window;

function install(cap: unknown) {
  g.window = { Capacitor: cap };
}

afterEach(() => {
  g.window = original;
});

describe('setStatusBarHidden', () => {
  it('hides and shows with a fade in the native app', () => {
    const StatusBar = { hide: vi.fn(() => Promise.resolve()), show: vi.fn(() => Promise.resolve()) };
    install({ Plugins: { StatusBar } });
    setStatusBarHidden(true, true);
    expect(StatusBar.hide).toHaveBeenCalledWith({ animation: 'FADE' });
    setStatusBarHidden(false, true);
    expect(StatusBar.show).toHaveBeenCalledWith({ animation: 'FADE' });
  });

  it('does nothing outside the native app', () => {
    const StatusBar = { hide: vi.fn(), show: vi.fn() };
    install({ Plugins: { StatusBar } });
    setStatusBarHidden(true, false);
    expect(StatusBar.hide).not.toHaveBeenCalled();
  });

  it('survives a shell without the plugin', () => {
    install(undefined);
    expect(() => setStatusBarHidden(true, true)).not.toThrow();
    install({ Plugins: {} });
    expect(() => setStatusBarHidden(true, true)).not.toThrow();
    install({ Plugins: { StatusBar: {} } });
    expect(() => setStatusBarHidden(false, true)).not.toThrow();
  });

  it('swallows a throwing or rejecting plugin', () => {
    install({ Plugins: { StatusBar: { hide: () => { throw new Error('x'); }, show: () => Promise.reject(new Error('y')) } } });
    expect(() => setStatusBarHidden(true, true)).not.toThrow();
    expect(() => setStatusBarHidden(false, true)).not.toThrow();
  });
});
