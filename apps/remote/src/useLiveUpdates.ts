import { useEffect, useMemo, useRef } from 'preact/hooks';
import { createLiveUpdates, needsCatchUp, parseLiveChange, type LiveChange, type LiveUpdates } from './liveUpdates';
import type { Session } from './jellyfin/types';
import { getDeviceId } from './storage';
import { createServerSocket, type ServerSocket } from './syncplay/socket';

/** Hidden for at least this long: the socket may be dead (iOS), so it is replaced instead of trusted. */
const REPLACE_AFTER_HIDDEN_MS = 5000;

/** The session's one WebSocket: connects while signed in, comes back with the app and with the network. */
export function useServerSocket(session: Session): ServerSocket {
  const socket = useMemo(
    () => createServerSocket({ serverUrl: session.serverUrl, token: session.token, deviceId: getDeviceId() }),
    [session],
  );
  useEffect(() => {
    socket.start();
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      socket.reconnect(hiddenAt > 0 && Date.now() - hiddenAt >= REPLACE_AFTER_HIDDEN_MS);
    };
    const onOnline = () => socket.reconnect();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      socket.stop();
    };
  }, [socket]);
  return socket;
}

/**
 * Turns server messages into debounced `LiveChange`s for the screens (see `liveUpdates.ts`). A reconnect and a
 * return to the app after a while count as "something may have changed", to catch up on missed messages.
 */
export function useLiveUpdates(socket: ServerSocket, offline: boolean, playingHere: boolean): (listener: (change: LiveChange) => void) => () => void {
  const offlineRef = useRef(offline);
  offlineRef.current = offline;
  const live: LiveUpdates = useMemo(() => createLiveUpdates(() => offlineRef.current), [socket]);
  // While this app's own player runs, the server echoes our progress reports: hold the changes until it closes.
  useEffect(() => live.setPaused(playingHere), [live, playingHere]);
  useEffect(() => {
    let wasOpen = false;
    let hiddenAt = 0;
    const offMessage = socket.subscribe((msg) => {
      const change = parseLiveChange(msg);
      if (change) live.push(change);
    });
    const offStatus = socket.subscribeStatus((status) => {
      if (status !== 'open') return;
      // Open again after a drop: whatever happened meanwhile was not delivered.
      if (wasOpen) live.push({ ids: [], all: true });
      wasOpen = true;
    });
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt > 0 && needsCatchUp(hiddenAt, Date.now())) live.push({ ids: [], all: true });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      offMessage();
      offStatus();
      live.dispose();
    };
  }, [socket, live]);
  return live.subscribe;
}
