import { hasNativePlayer, nativeLockOrientation, nativeUnlockOrientation } from './nativePlayer';

/** Orientation lock is missing from the TypeScript DOM types, and from several browsers. */
interface LockableOrientation {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
}

const orientationOf = (scr: Screen): LockableOrientation | undefined =>
  (scr as unknown as { orientation?: LockableOrientation }).orientation;

export type OrientationKind = 'landscape' | 'portrait';

/** The orientation asked for when fullscreen starts or is locked; the player sets it from the phone's portrait choice. */
let preferred: OrientationKind = 'landscape';

/** True where the document itself can go fullscreen (Android, desktop); false on iPhone Safari. */
export function supportsElementFullscreen(doc: Document = document): boolean {
  return Boolean(doc.fullscreenEnabled) && typeof doc.documentElement.requestFullscreen === 'function';
}

/**
 * Fullscreen, then the preferred orientation (landscape unless `lockOrientation` chose portrait). Call it synchronously from a click handler: browsers only allow both with a
 * user gesture. Failures are swallowed on purpose (iPhone has neither API, desktop refuses the lock).
 */
export function enterLandscapeFullscreen(doc: Document = document, scr: Screen = screen): void {
  try {
    if (!supportsElementFullscreen(doc) || doc.fullscreenElement) return;
    doc.documentElement
      .requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        const orientation = orientationOf(scr);
        if (orientation && typeof orientation.lock === 'function') {
          return orientation.lock(preferred).catch(() => undefined);
        }
        return undefined;
      })
      .catch(() => undefined);
  } catch {
    // Never let a fullscreen problem block playback.
  }
}

/**
 * Remembers the orientation to use and, while the document is fullscreen, locks it (browsers only allow a lock in
 * fullscreen). Best effort: failures are swallowed (iPhone has no lock, desktop refuses it).
 */
export function lockOrientation(kind: OrientationKind, doc: Document = document, scr: Screen = screen): void {
  preferred = kind;
  // The native app turns the real screen, with or without fullscreen.
  if (hasNativePlayer()) nativeLockOrientation(kind);
  try {
    if (!doc.fullscreenElement) return;
    const orientation = orientationOf(scr);
    if (orientation && typeof orientation.lock === 'function') orientation.lock(kind).catch(() => undefined);
  } catch {
    // Locking is best effort.
  }
}

/** Undo `enterLandscapeFullscreen`: free the orientation (also the native app's) and leave fullscreen if we are in it. */
export function exitLandscapeFullscreen(doc: Document = document, scr: Screen = screen): void {
  if (hasNativePlayer()) nativeUnlockOrientation();
  try {
    const orientation = orientationOf(scr);
    if (orientation && typeof orientation.unlock === 'function') orientation.unlock();
  } catch {
    // Unlocking is best effort.
  }
  try {
    if (doc.fullscreenElement) void doc.exitFullscreen().catch(() => undefined);
  } catch {
    // Already out of fullscreen.
  }
}
