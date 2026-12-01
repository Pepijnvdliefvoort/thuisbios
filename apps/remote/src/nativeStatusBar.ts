import { isNativeApp } from './nativeApp';

interface StatusBarPlugin {
  hide?: (options?: { animation?: string }) => unknown;
  show?: (options?: { animation?: string }) => unknown;
}

function plugin(): StatusBarPlugin | null {
  try {
    const cap = (window as unknown as { Capacitor?: { Plugins?: { StatusBar?: StatusBarPlugin } } }).Capacitor;
    return cap && cap.Plugins && cap.Plugins.StatusBar ? cap.Plugins.StatusBar : null;
  } catch (e) {
    return null;
  }
}

/**
 * Native app: shows or hides the iOS status bar through the Capacitor StatusBar plugin that the shell injects as a
 * global. Shells installed before the plugin existed have no such global: then this does nothing. Never throws.
 */
export function setStatusBarHidden(hidden: boolean, native: boolean = isNativeApp()): void {
  if (!native) return;
  const p = plugin();
  if (!p) return;
  try {
    const fn = hidden ? p.hide : p.show;
    if (typeof fn !== 'function') return;
    const result = fn.call(p, { animation: 'FADE' });
    if (result && typeof (result as Promise<unknown>).catch === 'function') (result as Promise<unknown>).catch(() => undefined);
  } catch (e) {
    // The status bar is cosmetic: carry on.
  }
}
