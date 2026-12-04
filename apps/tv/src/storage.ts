import { createDeviceId } from './jellyfin/auth';
import type { Session } from './jellyfin/types';
import type { SubtitleChoice } from './jellyfin/subtitles';

const SESSION_KEY = 'thuisbios.session';
const DEVICE_KEY = 'thuisbios.deviceId';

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
    // Storage unavailable: the app keeps working, it just will not remember.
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
export const clearSession = (): void => write(SESSION_KEY, null);

const subOffsetKey = (itemId: string): string => `thuisbios.subOffset.${itemId}`;

/** Subtitle timing offset in ms for an item (0 when none was set). */
export function getSubtitleOffset(itemId: string): number {
  const n = parseInt(read(subOffsetKey(itemId)) || '', 10);
  return isFinite(n) ? n : 0;
}

export const setSubtitleOffset = (itemId: string, ms: number): void =>
  write(subOffsetKey(itemId), ms === 0 ? null : String(Math.round(ms)));

const SUB_CHOICE_PREFIX = 'thuisbios.subChoice.';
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
