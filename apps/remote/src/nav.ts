import { useEffect, useRef, useState } from 'preact/hooks';
import { isIOS } from './iosGlass';
import type { BaseItem } from './jellyfin/types';
import { closeDetails, shouldAnimateBack } from './viewTransition';

/** A screen pushed on top of the current tab. */
export type Screen = { kind: 'details'; id: string } | { kind: 'nowPlaying' }
  | { kind: 'connect'; code?: string }
  /** The owner's list of requests (opened from the account menu). */
  | { kind: 'requests' }
  /** An actor or crew member: photo, details and the titles from the library they appear in. */
  | { kind: 'person'; id: string; name: string }
  /** `local`: play the finished download of this item (saved playlist, subtitles and markers) instead of asking Jellyfin. */
  /** `sid`: one playback session; it keeps the Player mounted while it floats in picture-in-picture behind other screens. */
  | { kind: 'player'; sid: number; item: BaseItem; startTicks: number; local?: boolean };

/** `downloads` is a phone tab only (it has no entry in the desktop top bar). */
export type Tab = 'home' | 'search' | 'library' | 'downloads';

interface HistoryState {
  thuisbios?: number;
}

/** Depth stored in a history entry (0 = the tab root). */
export const depthOf = (state: unknown): number => {
  const d = state && (state as HistoryState).thuisbios;
  return typeof d === 'number' && d > 0 ? d : 0;
};

/**
 * Screen stack on top of the browser history: each push adds a history entry, so the Android back
 * button and the iOS swipe pop one screen. A forward or back jump just truncates the stack to the depth
 * stored in the entry.
 */
export function useNav() {
  const [stack, setStack] = useState<Screen[]>([]);
  const [tab, setTabState] = useState<Tab>('home');
  const stackRef = useRef(stack);
  stackRef.current = stack;
  // Set by the on-screen Back button just before history.back(): lets a pop that we started be told from an iOS swipe-back.
  const viaButton = useRef(false);

  useEffect(() => {
    try {
      history.replaceState({ thuisbios: 0 }, '');
    } catch (e) {
      // History unavailable: navigation still works through the buttons.
    }
    const onPop = (event: PopStateEvent) => {
      const depth = depthOf(event.state);
      const pop = () => setStack((s) => (depth < s.length ? s.slice(0, depth) : s));
      const top = stackRef.current[stackRef.current.length - 1];
      // Only Details animates (the poster shrinks back into its card); the player and other screens just switch.
      if (top && top.kind === 'details' && depth < stackRef.current.length && shouldAnimateBack(isIOS(navigator), viaButton.current)) {
        closeDetails(pop, top.id);
      } else pop();
      viaButton.current = false;
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const push = (screen: Screen) => {
    const next = [...stackRef.current, screen];
    try {
      history.pushState({ thuisbios: next.length }, '');
    } catch (e) {
      // see above
    }
    setStack(next);
  };

  /** Swaps the top screen without a new history entry (next episode on the phone: Back still leaves the player). */
  const replace = (screen: Screen) => setStack((s) => replaceTop(s, screen));

  const back = () => {
    if (stackRef.current.length === 0) return;
    // popstate does the actual pop; fall back to a direct pop when history cannot go back.
    const before = stackRef.current.length;
    viaButton.current = true;
    history.back();
    setTimeout(() => setStack((s) => (s.length >= before ? s.slice(0, before - 1) : s)), 150);
  };

  const setTab = (next: Tab) => {
    const depth = stackRef.current.length;
    setTabState(next);
    if (depth > 0) {
      setStack([]);
      history.go(-depth);
    }
  };

  return { stack, tab, setTab, push, replace, back };
}

/** The stack with its top screen swapped for `screen` (a pushed screen when the stack is empty). */
export const replaceTop = (stack: Screen[], screen: Screen): Screen[] =>
  stack.length === 0 ? [screen] : [...stack.slice(0, -1), screen];

/**
 * Whether the Now Playing screen should close: nothing plays anymore after it did (the TV stopped or
 * finished) or after Stop was pressed. Not while it is merely opening with no state yet.
 */
export const shouldCloseNowPlaying = (wasPlaying: boolean, playing: boolean, stopRequested: boolean): boolean =>
  !playing && (wasPlaying || stopRequested);
