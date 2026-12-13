import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Logo } from './components/Logo';
import { PrivateGlow } from './components/PrivateGlow';
import { MiniPlayer } from './components/MiniPlayer';
import { TabBar } from './components/TabBar';
import { focusSearchInput } from './searchFocus';
import { Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import { HeaderActions } from './components/HeaderActions';
import { clientInfo } from './clientInfo';
import { Ctx, type AppContext } from './context';
import { forgetBitrate, warmBitrate } from './jellyfin/bitrate';
import { createClient } from './jellyfin/client';
import { resumeTicks } from './jellyfin/playTarget';
import type { BaseItem, Session } from './jellyfin/types';
import { useNav, type Screen } from './nav';
import { playbackJustEnded, type PlaybackState } from './playbackEnd';
import { ConnectTv } from './screens/ConnectTv';
import { Details } from './screens/Details';
import { PersonScreen } from './screens/Person';
import { Downloads } from './screens/Downloads';
import { Home } from './screens/Home';
import { Library } from './screens/Library';
import { NowPlaying } from './screens/NowPlaying';
import { Player } from './screens/Player';
import { Requests } from './screens/Requests';
import { Search } from './screens/Search';
import { SignIn } from './screens/SignIn';
import { enterLandscapeFullscreen } from './fullscreen';
import { isInPip, onPipChange } from './pip';
import { getPlayerVideo } from './playerVideo';
import { setStatusBarHidden } from './nativeStatusBar';
import { parseConnectParam } from './jellyfin/quickConnect';
import { clearSession, getDeviceId, loadAudioChoice, loadPendingConnect, loadProgressQueue, loadSession, saveProgressQueue, saveSession, savePendingConnect } from './storage';
import { openDetails } from './viewTransition';
import { cacheClear } from './queryCache';
import { SCROLLER_ID, getScroller, scrollOffset, scrollToOffset } from './scroller';
import { DownloadEngine } from './offline/downloadEngine';
import { itemJsonKey } from './offline/downloadKeys';
import { preferLocal } from './offline/localPlayback';
import { createProgressSync } from './offline/progressSync';
import { resolveStart } from './offline/startPosition';
import { readSavedJson } from './offline/useLocalAssets';
import { effectiveTab, needsDownloadsTab, offlineModeOn, visibleTop } from './offline/offlineMode';
import { activeCount } from './offline/downloadIndex';
import { useOnline } from './offline/useOnline';
import { createCacheStore, downloadsSupported } from './offline/downloadStore';
import { useDownloadsApi } from './offline/useDownloads';
import { createWakeLock } from './offline/wakeLock';
import { useRequests } from './useRequests';
import { isDesktop, useDesktop } from './useDesktop';
import { useBottomInset } from './useBottomInset';
import { useScrollerRefresh } from './useScrollerRefresh';
import { usePrivateLibrary } from './usePrivateLibrary';
import { useLiveUpdates, useServerSocket } from './useLiveUpdates';
import { useSyncPlay } from './useSyncPlay';
import { useTv } from './useTv';

/**
 * Reads `?connect=CODE` (from the TV's QR code) once at load and removes it from the URL. The code is kept
 * in sessionStorage so a reload while signing in does not lose it.
 */
function takeConnectCode(): string | null {
  try {
    const parsed = parseConnectParam(window.location.search);
    if (parsed.present) {
      history.replaceState(history.state, '', `${window.location.pathname}${parsed.search}${window.location.hash}`);
      if (parsed.code) savePendingConnect(parsed.code);
    }
  } catch (e) {
    // Unreadable URL or no history: nothing to connect.
  }
  return loadPendingConnect();
}

/** One-time cleanup: an early test build kept a copy of a video in this cache. Deleting it frees that space on phones that still have it. */
const RETIRED_CACHE = 'thuisbios-offline-test';

/** How long Downloads waits for the server's resume point before it plays from what this device knows. */
const FRESH_ITEM_MS = 2000;

/** The player variant of a screen. */
type PlayerScreen = Extract<Screen, { kind: 'player' }>;
/** Counts playbacks: the Player is keyed by it, so one playback keeps its instance while it moves to the background and back. */
let playSessionCounter = 0;
/** Look at the video this long after PiP closed: browsers pause it just after the event when the window is closed. */
const PIP_LEAVE_CHECK_MS = 300;

export function App() {
  const [session, setSession] = useState<Session | null>(() => loadSession());
  // True when the server rejected the token, so SignIn can say why.
  const [expired, setExpired] = useState(false);
  // A ref, not state: clearing it must not re-render the app while the Connect TV screen opens.
  const pending = useRef<string | null | undefined>(undefined);
  if (pending.current === undefined) pending.current = takeConnectCode();
  if (!session) {
    return (
      <SignIn
        connecting={!!pending.current}
        expired={expired}
        onSignedIn={(s) => {
          saveSession(s);
          setExpired(false);
          setSession(s);
        }}
      />
    );
  }
  return (
    <Shell
      session={session}
      connectCode={pending.current ?? null}
      onConnectTaken={() => {
        savePendingConnect(null);
        pending.current = null;
      }}
      onSignOut={(wasExpired) => {
        cacheClear();
        clearSession();
        setExpired(!!wasExpired);
        setSession(null);
      }}
    />
  );
}

function Shell({
  session,
  connectCode,
  onConnectTaken,
  onSignOut,
}: {
  session: Session;
  connectCode: string | null;
  onConnectTaken: () => void;
  onSignOut: (expired?: boolean) => void;
}) {
  useScrollerRefresh();
  const desktop = useDesktop();
  // The client is memoized on the session, so it reaches the latest callback through a ref.
  const onSignOutRef = useRef(onSignOut);
  onSignOutRef.current = onSignOut;
  const baseClient = useMemo(
    () =>
      createClient({
        serverUrl: session.serverUrl,
        info: clientInfo(),
        token: session.token,
        // Token revoked server-side: skip logout() and return to sign-in (may fire for several parallel requests).
        onUnauthorized: () => onSignOutRef.current(true),
      }),
    [session],
  );
  // `client` is for the screens: it hides the private library. Everything that acts on one item keeps the base client.
  const { client, privacy, ready: privacyReady } = usePrivateLibrary(baseClient, session);
  const nav = useNav();
  const online = useOnline();
  const [toastText, setToastText] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toast = (message: string) => {
    setToastText(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastText(''), 2600);
  };
  const tv = useTv(baseClient, session.userId, getDeviceId(), toast);
  const requests = useRequests(session);
  const socket = useServerSocket(session);
  const syncplay = useSyncPlay(baseClient, session, socket, toast);

  // The download queue lives as long as the app, so progress keeps going while the user browses.
  const engine = useMemo(() => {
    if (!downloadsSupported()) return null;
    const probe = document.createElement('video');
    return new DownloadEngine({
      client: baseClient,
      session,
      deviceId: getDeviceId(),
      store: createCacheStore(),
      canPlay: (mime) => probe.canPlayType(mime) !== '',
      audioLang: loadAudioChoice,
      wakeLock: createWakeLock(),
      requestPersist: () => {
        const storage = navigator.storage as StorageManager | undefined;
        if (storage && storage.persist) void storage.persist().catch(() => undefined);
      },
    });
  }, [baseClient, session]);
  useEffect(() => {
    if (!engine) return;
    void engine.start().catch(() => undefined);
    return () => engine.stop();
  }, [engine]);
  const downloads = useDownloadsApi(engine);
  // Offline, Downloads is the only main screen (phones that can store downloads; a desktop has no downloads UI).
  const offline = offlineModeOn(online, desktop, downloads.supported);

  // Watch progress made while offline goes to Jellyfin now, when the app opens and whenever the network is back.
  const progress = useMemo(
    () => createProgressSync({ client: baseClient, userId: session.userId, load: loadProgressQueue, save: saveProgressQueue }),
    [baseClient, session.userId],
  );
  useEffect(() => {
    const flush = () => void progress.flush();
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [progress]);
  // Measure the connection speed early so Play rarely waits for it; measure again when the network changes.
  useEffect(() => {
    if (!online) return;
    warmBitrate(baseClient);
    const onVisible = () => {
      if (document.visibilityState === 'visible') warmBitrate(baseClient);
    };
    document.addEventListener('visibilitychange', onVisible);
    // Only some browsers (Android Chrome) have navigator.connection.
    const connection = (navigator as Navigator & { connection?: EventTarget }).connection;
    const onChange = () => {
      forgetBitrate(baseClient.serverUrl);
      warmBitrate(baseClient);
    };
    if (connection && connection.addEventListener) connection.addEventListener('change', onChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (connection && connection.removeEventListener) connection.removeEventListener('change', onChange);
    };
  }, [baseClient, online]);
  useEffect(() => {
    // Once: delete the retired test cache (see RETIRED_CACHE).
    try {
      if (typeof caches !== 'undefined') void caches.delete(RETIRED_CACHE).catch(() => undefined);
    } catch (e) {
      // No Cache API here: nothing to delete.
    }
  }, []);

  // Server pushes (watched state, library changes) reload the visible data; never while offline.

  // Counts playback endings so Home can refresh its Resume watching row.
  const [playbackEnded, setPlaybackEnded] = useState(0);
  const [libraryChanged, setLibraryChanged] = useState(0);
  const playing: PlaybackState = {
    tv: !!tv.nowPlaying,
    phone: nav.stack.length > 0 && nav.stack[nav.stack.length - 1].kind === 'player',
  };
  const top = visibleTop(offline, nav.stack);

  // Picture-in-picture (native app): a player that leaves the top of the stack while its video floats stays mounted in
  // the background (hidden, still playing) so browsing does not stop it. Derived while rendering, from refs, so there
  // is no render in which the Player is gone (that would stop the stream and end PiP). Never set elsewhere, as the
  // shared video only floats from the native app's button.
  const [, setPipTick] = useState(0);
  const lastPlayer = useRef<PlayerScreen | null>(null);
  const background = useRef<PlayerScreen | null>(null);
  if (top && top.kind === 'player') {
    lastPlayer.current = top;
    background.current = null;
  } else if (lastPlayer.current) {
    const last = lastPlayer.current;
    lastPlayer.current = null;
    const el = getPlayerVideo();
    if (isInPip(el) && !el.ended) background.current = last;
  }
  const playerScreen: PlayerScreen | null = top && top.kind === 'player' ? top : background.current;
  const inBackground = !!playerScreen && playerScreen !== top;
  // Native app: the video uses the whole screen, so the status bar is hidden while the player is the visible top screen
  // (not while it only keeps playing in the background during picture-in-picture).
  const playerVisible = !!playerScreen && !inBackground;
  useEffect(() => {
    setStatusBarHidden(playerVisible);
    return () => setStatusBarHidden(false);
  }, [playerVisible]);
  const dropBackground = () => {
    background.current = null;
    setPipTick((n) => n + 1);
  };
  const pipNav = useRef(nav);
  pipNav.current = nav;
  useEffect(() => {
    const el = getPlayerVideo();
    let timer: number | undefined;
    const off = onPipChange(el, (inPip) => {
      window.clearTimeout(timer);
      if (inPip) return;
      const screen = background.current;
      if (!screen) return;
      // Browsers may pause the video just after the leave event, so look a moment later.
      timer = window.setTimeout(() => {
        if (background.current !== screen || isInPip(el)) return;
        if (!el.paused && !el.ended) pipNav.current.push(screen);
        else dropBackground();
      }, PIP_LEAVE_CHECK_MS);
    });
    return () => {
      window.clearTimeout(timer);
      off();
    };
  }, []);
  const onLiveChange = useLiveUpdates(socket, offline, playing.phone);
  const tab = effectiveTab(offline, nav.tab);
  const prevPlaying = useRef(playing);
  useEffect(() => {
    if (playbackJustEnded(prevPlaying.current, playing)) setPlaybackEnded((n) => n + 1);
    prevPlaying.current = playing;
  }, [playing.tv, playing.phone]);

  // Keep the tab's scroll position while a screen is open on top of it.
  const savedScroll = useRef(0);
  const open = !!top;
  // A layout effect: a closing Details transition looks for its card right after the update, so the scroll must be back by then.
  useLayoutEffect(() => {
    scrollToOffset(open ? 0 : savedScroll.current);
  }, [open]);
  // Screens stacked on top of each other are remounted when one is popped: put the page back where it was.
  // Cached data renders on the first pass, so the page is tall enough again at once.
  const stackScroll = useRef<number[]>([]);
  const lastScroll = useRef(0);
  const prevDepth = useRef(0);
  useEffect(() => {
    const el = getScroller();
    if (!el) return;
    const onScroll = () => {
      lastScroll.current = el.scrollTop;
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);
  useLayoutEffect(() => {
    const depth = nav.stack.length;
    const before = prevDepth.current;
    prevDepth.current = depth;
    if (depth > before && before > 0) {
      stackScroll.current[before] = lastScroll.current;
      scrollToOffset(0);
    } else if (depth < before && depth > 0) {
      scrollToOffset(stackScroll.current[depth] || 0);
    }
    stackScroll.current.length = Math.min(stackScroll.current.length, depth + 1);
  }, [nav.stack.length]);
  const remember = () => {
    if (nav.stack.length === 0) savedScroll.current = scrollOffset();
  };

  // A QR-code link: open the Connect TV screen, which authorizes the code straight away.
  useEffect(() => {
    // Offline there is no server to connect to: the code stays saved for the next start.
    if (!connectCode || offline) return;
    onConnectTaken();
    nav.push({ kind: 'connect', code: connectCode });
  }, []);

  // Offline: the screen shown is already Downloads (see `tab` and `top`); this moves the real navigation state there too,
  // so it stays on Downloads when the network is back. Never while a video plays: it lands on Downloads once the player closes.
  useEffect(() => {
    if (!needsDownloadsTab(offline, nav.tab, nav.stack)) return;
    savedScroll.current = 0;
    scrollToOffset(0);
    nav.setTab('downloads');
  }, [offline, nav.tab, nav.stack.length, top ? top.kind : '']);

  const shellRef = useRef<HTMLDivElement>(null);
  useBottomInset(shellRef, !desktop);

  const ctx: AppContext = {
    client,
    privacy,
    session,
    tv,
    syncplay,
    requests,
    downloads,
    playbackEnded,
    libraryChanged,
    refreshLibrary: () => setLibraryChanged((n) => n + 1),
    onLiveChange,
    offline,
    toast,
    openItem: (id) => {
      remember();
      openDetails(() => nav.push({ kind: 'details', id }), id);
    },
    openPerson: (id, name) => {
      remember();
      nav.push({ kind: 'person', id, name });
    },
    openConnectTv: () => {
      remember();
      nav.push({ kind: 'connect' });
    },
    openRequests: () => {
      remember();
      nav.push({ kind: 'requests' });
    },
    openNowPlaying: () => {
      remember();
      nav.push({ kind: 'nowPlaying' });
    },
    progress,
    playHere: (item, startTicks, remote = false) => {
      // Inside the tap that started playback, so the browser allows fullscreen and the orientation lock.
      // Not on a desktop: the player fills the window and has a fullscreen button.
      if (!isDesktop()) enterLandscapeFullscreen();
      remember();
      nav.push(playScreen(item, startTicks, remote));
    },
    playDownload: async (id) => {
      if (!isDesktop()) enterLandscapeFullscreen();
      const entry = downloads.get(id);
      if (!entry) return;
      const store = createCacheStore();
      // The item as saved with the download; the list's own facts when that file is missing.
      let item = await readSavedJson<BaseItem>(store, itemJsonKey(id)).catch(() => null);
      if (!item) item = { Id: id, Name: entry.name, Type: entry.type, SeriesId: entry.seriesId, SeriesName: entry.seriesName, ParentIndexNumber: entry.seasonNumber, IndexNumber: entry.episodeNumber };
      // Online, the server may know a newer position (watched on the TV meanwhile).
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        const fresh = await Promise.race([
          baseClient.item(session.userId, id).catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), FRESH_ITEM_MS)),
        ]);
        if (fresh && fresh.UserData) item = { ...item, UserData: fresh.UserData };
      }
      remember();
      nav.push(playScreen(item, resolveStart(downloads.entries, item, resumeTicks(item))));
    },
  };

  // A finished download plays from the device (it saves data); anything else asks Jellyfin. `startTicks` is final here.
  // `remote` (watch together) always asks Jellyfin: every member must play the same stream.
  const playScreen = (item: BaseItem, startTicks: number, remote = false): PlayerScreen => ({
    kind: 'player',
    sid: ++playSessionCounter,
    item,
    startTicks,
    ...(!remote && preferLocal(downloads.entries, item.Id) ? { local: true } : {}),
  });

  /** The brand: to Home, or back to the top when already there. */
  const goHome = () => {
    if (tab === 'home' && !open) {
      const el = getScroller();
      if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      nav.setTab('home');
    }
  };

  const signOut = () => {
    void syncplay.leave();
    void baseClient.logout().catch(() => undefined);
    onSignOut();
  };

  return (
    <Ctx.Provider value={ctx}>
      <div class="shell" ref={shellRef}>
        {desktop && !(top && top.kind === 'player') ? <TopBar tab={tab === 'downloads' ? 'home' : tab} onChange={nav.setTab} onHome={goHome} onSignOut={signOut} /> : null}
        <div class={top && top.kind === 'nowPlaying' ? 'scroller fixed' : 'scroller'} id={SCROLLER_ID}>
          <div hidden={open}>
            {desktop ? null : (
              <header class="header">
                <button type="button" class="brand" aria-label="Thuisbios, go to Home" onClick={goHome}>
                  <Logo size={30} />
                </button>
                <HeaderActions onSignOut={signOut} />
              </header>
            )}
            <main hidden={tab !== 'home'}>
              {privacyReady ? <Home active={tab === 'home' && !open} /> : null}
            </main>
            <main hidden={tab !== 'search'}>
              {privacyReady ? <Search /> : null}
            </main>
            <main hidden={tab !== 'library'}>
              {privacyReady ? <Library /> : null}
            </main>
            {tab === 'downloads' ? (
              <main>
                <Downloads />
              </main>
            ) : null}
          </div>
          {top && top.kind === 'details' ? <Details key={`${nav.stack.length}:${top.id}`} id={top.id} onBack={nav.back} /> : null}
          {top && top.kind === 'person' ? <PersonScreen key={`${nav.stack.length}:${top.id}`} id={top.id} name={top.name} onBack={nav.back} /> : null}
          {top && top.kind === 'connect' ? <ConnectTv key={`${nav.stack.length}:connect`} initialCode={top.code} onBack={nav.back} /> : null}
          {top && top.kind === 'requests' ? <Requests key={`${nav.stack.length}:requests`} onBack={nav.back} /> : null}
          {top && top.kind === 'nowPlaying' ? <NowPlaying onBack={nav.back} onClose={() => nav.setTab('home')} /> : null}
          {playerScreen ? (
            <Player
              key={`player:${playerScreen.sid}`}
              item={playerScreen.item}
              startTicks={playerScreen.startTicks}
              local={playerScreen.local}
              background={inBackground}
              onBack={inBackground ? dropBackground : nav.back}
              onPlayEpisode={(episode) => nav.replace(playScreen(episode, 0, syncplay.group !== null))}
            />
          ) : null}
        </div>
        {desktop ? (
          top && (top.kind === 'nowPlaying' || top.kind === 'connect' || top.kind === 'player') ? null : (
            <div class="mini-dock">
              <MiniPlayer />
            </div>
          )
        ) : (
          <div class="bottom">
            {offline || (top && (top.kind === 'nowPlaying' || top.kind === 'connect' || top.kind === 'player')) ? null : <MiniPlayer />}
            {top && (top.kind === 'connect' || top.kind === 'player') ? null : <TabBar
                tab={tab}
                onChange={(t) => {
                  // Re-tap on Search: focus inside the tap so iOS opens the keyboard.
                  if (t === 'search' && tab === 'search' && !top && focusSearchInput()) return;
                  nav.setTab(t);
                }}
                downloads={downloads.supported ? { active: activeCount(downloads.entries) } : undefined}
                offline={offline}
              />}
          </div>
        )}
        <PrivateGlow hidden={playerVisible} />
        <Toast message={toastText} />
      </div>
    </Ctx.Provider>
  );
}
