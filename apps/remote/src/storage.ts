import { createDeviceId } from './jellyfin/auth';
import { parsePrivateSet, serializePrivateSet, type PrivateSet } from './jellyfin/privateLibrary';
import { parseView, type LibraryType, type LibraryView } from './jellyfin/libraryQuery';
import type { Session } from './jellyfin/types';
import type { SubtitleChoice } from './jellyfin/subtitles';
import { DEFAULT_QUALITY, isQuality, type DownloadQuality } from './offline/downloadQuality';
import { parseProgressMap, type LocalProgress } from './offline/localProgress';
import { parseQueue, serializeQueue, type PendingProgress } from './offline/progressQueue';
import { parseRecentSearches } from './searchGroups';

const SESSION_KEY = 'thuisbios.remote.session';
const DEVICE_KEY = 'thuisbios.remote.deviceId';
const SERVER_KEY = 'thuisbios.remote.serverUrl';
const TV_KEY = 'thuisbios.remote.tvDeviceId';
const TV_DISCONNECTED_KEY = 'thuisbios.remote.tvDisconnected';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (e) {
    // Storage unavailable (private mode): the app keeps working, it just will not remember.
  }
}

export function getDeviceId(): string {
  let id = read(DEVICE_KEY);
  if (!id) {
    id = createDeviceId();
    write(DEVICE_KEY, id);
  }
  return id;
}

export function loadSession(): Session | null {
  const raw = read(SESSION_KEY);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Session;
    return s.serverUrl && s.token && s.userId ? s : null;
  } catch (e) {
    return null;
  }
}

export const saveSession = (session: Session): void => write(SESSION_KEY, JSON.stringify(session));
export const clearSession = (): void => {
  write(SESSION_KEY, null);
  // The ids belong to the account that signed in.
  write(PRIVATE_IDS_KEY, null);
};
export const loadServerUrl = (): string => read(SERVER_KEY) ?? '';
export const saveServerUrl = (url: string): void => write(SERVER_KEY, url);
export const loadTvDeviceId = (): string | null => read(TV_KEY);
export const saveTvDeviceId = (id: string): void => write(TV_KEY, id);
export const loadTvDisconnected = (): boolean => read(TV_DISCONNECTED_KEY) === '1';
export const saveTvDisconnected = (disconnected: boolean): void =>
  write(TV_DISCONNECTED_KEY, disconnected ? '1' : null);

const PENDING_KEY = 'thuisbios.remote.pendingConnect';

/** A Quick Connect code from a QR link, kept for the tab while the phone signs in (survives a reload). */
export function loadPendingConnect(): string | null {
  try {
    return sessionStorage.getItem(PENDING_KEY);
  } catch (e) {
    return null;
  }
}

export function savePendingConnect(code: string | null): void {
  try {
    if (code === null) sessionStorage.removeItem(PENDING_KEY);
    else sessionStorage.setItem(PENDING_KEY, code);
  } catch (e) {
    // Storage unavailable: the code only lives in memory.
  }
}

const subOffsetKey = (itemId: string): string => `thuisbios.remote.subOffset.${itemId}`;

/** The subtitle timing offset (ms) last sent for an item; 0 when none. */
export function loadSubtitleOffset(itemId: string): number {
  const n = parseInt(read(subOffsetKey(itemId)) || '', 10);
  return isFinite(n) ? n : 0;
}

export const saveSubtitleOffset = (itemId: string, ms: number): void =>
  write(subOffsetKey(itemId), ms === 0 ? null : String(Math.round(ms)));

const SUB_LANG_KEY = 'thuisbios.remote.subtitleLang';

/** The subtitle language last picked in the player ('' = off, null = never chosen). */
export const loadSubtitleLang = (): string | null => read(SUB_LANG_KEY);
export const saveSubtitleLang = (lang: string): void => write(SUB_LANG_KEY, lang);

const SUB_CHOICE_PREFIX = 'thuisbios.remote.subChoice.';
const SUB_CHOICE_MAX = 200;
const SUB_CHOICE_MAX_AGE_MS = 365 * 24 * 3600 * 1000;

/** The key a subtitle choice is kept under: the series for an episode, else the item itself. */
export const subtitleChoiceKey = (item: { Id: string; Type?: string; SeriesId?: string }): string =>
  item.Type === 'Episode' && item.SeriesId ? item.SeriesId : item.Id;

/** Reads a stored choice; null when missing or damaged. */
export function parseSubtitleChoice(raw: string | null): SubtitleChoice | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Partial<SubtitleChoice> | null;
    if (!c || typeof c !== 'object' || typeof c.off !== 'boolean' || typeof c.itemId !== 'string') return null;
    return {
      off: c.off,
      itemId: c.itemId,
      index: typeof c.index === 'number' ? c.index : -1,
      lang: typeof c.lang === 'string' ? c.lang : '',
      title: typeof c.title === 'string' ? c.title : '',
      codec: typeof c.codec === 'string' ? c.codec : '',
      forced: !!c.forced,
      burnIn: !!c.burnIn,
      at: typeof c.at === 'number' ? c.at : 0,
    };
  } catch (e) {
    return null;
  }
}

/** The subtitle track (or Off) last chosen for this series or item; null when none was. */
export const loadSubtitleChoice = (key: string): SubtitleChoice | null => parseSubtitleChoice(read(SUB_CHOICE_PREFIX + key));

/** Remembers a choice. Choices older than a year go, and at most 200 are kept (the oldest go first). */
export function saveSubtitleChoice(key: string, choice: SubtitleChoice): void {
  write(SUB_CHOICE_PREFIX + key, JSON.stringify(choice));
  try {
    const kept: { key: string; at: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(SUB_CHOICE_PREFIX) === 0) {
        const c = parseSubtitleChoice(localStorage.getItem(k));
        kept.push({ key: k, at: c ? c.at : 0 });
      }
    }
    kept.sort((a, b) => b.at - a.at);
    const cutoff = choice.at - SUB_CHOICE_MAX_AGE_MS;
    kept.forEach((e, n) => {
      if (n >= SUB_CHOICE_MAX || e.at < cutoff) write(e.key, null);
    });
  } catch (e) {
    // Storage unavailable: nothing to tidy.
  }
}

const AUDIO_CHOICE_PREFIX = 'thuisbios.remote.audioLangFor.';

interface AudioChoice {
  lang: string;
  at: number;
}

/** Reads a stored audio choice; null when missing or damaged. */
export function parseAudioChoice(raw: string | null): AudioChoice | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Partial<AudioChoice> | null;
    if (!c || typeof c !== 'object' || typeof c.lang !== 'string' || !c.lang) return null;
    return { lang: c.lang, at: typeof c.at === 'number' ? c.at : 0 };
  } catch (e) {
    return null;
  }
}

/** The audio language last picked for this series or item; null when none was. */
export const loadAudioChoice = (key: string): string | null => {
  const c = parseAudioChoice(read(AUDIO_CHOICE_PREFIX + key));
  return c ? c.lang : null;
};

/** Remembers an audio language. Same pruning as subtitle choices: older than a year goes, at most 200 are kept. */
export function saveAudioChoice(key: string, lang: string, now: number = Date.now()): void {
  write(AUDIO_CHOICE_PREFIX + key, JSON.stringify({ lang, at: now }));
  try {
    const kept: { key: string; at: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(AUDIO_CHOICE_PREFIX) === 0) {
        const c = parseAudioChoice(localStorage.getItem(k));
        kept.push({ key: k, at: c ? c.at : 0 });
      }
    }
    kept.sort((x, y) => y.at - x.at);
    const cutoff = now - SUB_CHOICE_MAX_AGE_MS;
    kept.forEach((e, n) => {
      if (n >= SUB_CHOICE_MAX || e.at < cutoff) write(e.key, null);
    });
  } catch (e) {
    // Storage unavailable: nothing to tidy.
  }
}

const PLAYER_VOLUME_KEY = 'thuisbios.remote.playerVolume';

/** The desktop player's volume (0 to 1) as last set; null when never set. */
export function loadPlayerVolume(): number | null {
  const v = parseFloat(read(PLAYER_VOLUME_KEY) || '');
  return isFinite(v) && v >= 0 && v <= 1 ? v : null;
}
export const savePlayerVolume = (volume: number): void => write(PLAYER_VOLUME_KEY, String(Math.round(volume * 100) / 100));

const libraryViewKey = (type: LibraryType): string => `thuisbios.remote.libraryView.${type}`;

/** The sort and filters last used in the Library for a type (defaults when none or unreadable). */
export function loadLibraryView(type: LibraryType): LibraryView {
  try {
    return parseView(JSON.parse(read(libraryViewKey(type)) || 'null'), type);
  } catch (e) {
    return parseView(null, type);
  }
}

export const saveLibraryView = (type: LibraryType, view: LibraryView): void => write(libraryViewKey(type), JSON.stringify(view));

const RECENT_SEARCHES_KEY = 'thuisbios.remote.recentSearches';

/** The desktop Search page's recent terms, newest first (empty when none or unreadable). */
export function loadRecentSearches(): string[] {
  try {
    return parseRecentSearches(JSON.parse(read(RECENT_SEARCHES_KEY) || 'null'));
  } catch (e) {
    return [];
  }
}

export const saveRecentSearches = (terms: string[]): void => write(RECENT_SEARCHES_KEY, terms.length > 0 ? JSON.stringify(terms) : null);

const LOCAL_PROGRESS_KEY = 'thuisbios.remote.downloadProgress';

/** The position saved on this device for a downloaded item (undefined when never played here). */
export const loadLocalProgress = (itemId: string): LocalProgress | undefined => parseProgressMap(read(LOCAL_PROGRESS_KEY))[itemId];

export function saveLocalProgress(itemId: string, progress: LocalProgress): void {
  const map = parseProgressMap(read(LOCAL_PROGRESS_KEY));
  map[itemId] = progress;
  write(LOCAL_PROGRESS_KEY, JSON.stringify(map));
}

const PROGRESS_QUEUE_KEY = 'thuisbios.remote.progressQueue';

/** Watch progress made offline that Jellyfin has not received yet. */
export const loadProgressQueue = (): PendingProgress[] => parseQueue(read(PROGRESS_QUEUE_KEY));
export const saveProgressQueue = (queue: PendingProgress[]): void => write(PROGRESS_QUEUE_KEY, queue.length > 0 ? serializeQueue(queue) : null);

const DOWNLOAD_QUALITY_KEY = 'thuisbios.remote.downloadQuality';

/** The quality last chosen for a download (medium when never chosen or unreadable). */
export function loadDownloadQuality(): DownloadQuality {
  const v = read(DOWNLOAD_QUALITY_KEY);
  return isQuality(v) ? v : DEFAULT_QUALITY;
}
export const saveDownloadQuality = (quality: DownloadQuality): void => write(DOWNLOAD_QUALITY_KEY, quality);

const SHOW_PRIVATE_KEY = 'thuisbios.remote.showPrivate';

/** Whether the private library is shown on this device (hidden unless switched on; never stored on the server). */
export const loadShowPrivate = (): boolean => read(SHOW_PRIVATE_KEY) === '1';
export const saveShowPrivate = (show: boolean): void => write(SHOW_PRIVATE_KEY, show ? '1' : null);

const PRIVATE_IDS_KEY = 'thuisbios.remote.privateIds';

/** The private library's item ids from the last start, so they are hidden at once and offline. Null when never saved. */
export const loadPrivateIds = (): PrivateSet | null => parsePrivateSet(read(PRIVATE_IDS_KEY));
export const savePrivateIds = (set: PrivateSet): void => write(PRIVATE_IDS_KEY, set.libraryIds.length > 0 ? serializePrivateSet(set) : '{}');

const THEME_KEY = 'thuisbios.remote.theme';

/** The theme id as stored on this device (unchecked, see theme.ts); null for the default. */
export const loadStoredTheme = (): string | null => read(THEME_KEY);
export const saveStoredTheme = (id: string | null): void => write(THEME_KEY, id);
