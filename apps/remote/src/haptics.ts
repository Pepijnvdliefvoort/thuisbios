interface HapticsPlugin {
  impact?: (options?: { style?: string }) => unknown;
}

interface HapticsEnv {
  /** The Capacitor global the native app injects (with the Haptics plugin in shells built after it was added). */
  capacitor?: { Plugins?: { Haptics?: HapticsPlugin } };
  vibrate?: (ms: number) => unknown;
}

function env(): HapticsEnv {
  try {
    const w = window as unknown as { Capacitor?: HapticsEnv['capacitor'] };
    const nav = typeof navigator === 'undefined' ? undefined : navigator;
    return { capacitor: w.Capacitor, vibrate: nav && typeof nav.vibrate === 'function' ? (ms) => nav.vibrate(ms) : undefined };
  } catch {
    return {};
  }
}

/**
 * A short tap the user feels. The native app (iPhone and Android) uses the Capacitor Haptics plugin; a browser falls
 * back to navigator.vibrate (Android only, iOS browsers have no vibration). Shells installed before the plugin existed
 * also fall back. Returns which one was used. Never throws.
 */
export function hapticTap(e: HapticsEnv = env()): 'native' | 'vibrate' | 'none' {
  try {
    const impact = e.capacitor?.Plugins?.Haptics?.impact;
    if (typeof impact === 'function') {
      const result = impact.call(e.capacitor!.Plugins!.Haptics, { style: 'MEDIUM' });
      if (result && typeof (result as Promise<unknown>).catch === 'function') (result as Promise<unknown>).catch(() => undefined);
      return 'native';
    }
    if (e.vibrate) {
      e.vibrate(15);
      return 'vibrate';
    }
  } catch {
    // Feedback only: carry on.
  }
  return 'none';
}
