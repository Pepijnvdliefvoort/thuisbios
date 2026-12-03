import type { MediaSource } from './types';

export interface SubtitleTrack {
  /** Jellyfin stream index, used in the subtitle URL. */
  index: number;
  label: string;
  lang: string;
  /** The stream's own title, trimmed ('' when none): tells two tracks of one language apart. */
  title: string;
  /** Lowercase codec name (subrip, ass, hdmv_pgs_subtitle). */
  codec: string;
  isDefault: boolean;
  isForced: boolean;
  /** Image subtitle (PGS, dvdsub): only shown by letting the server burn it into the picture. */
  burnIn: boolean;
}

/** Subtitle streams of a source. Text tracks are drawn by us; image tracks (PGS, dvdsub) are marked `burnIn` and labelled so. */
export function listSubtitles(source: MediaSource): SubtitleTrack[] {
  const streams = source.MediaStreams ?? [];
  const tracks: SubtitleTrack[] = [];
  let n = 0;
  for (const s of streams) {
    if (s.Type !== 'Subtitle') continue;
    n += 1;
    const burnIn = s.IsTextSubtitleStream === false;
    tracks.push({
      index: s.Index !== undefined ? s.Index : n,
      label: (s.DisplayTitle || s.Title || s.Language || `Subtitle ${n}`) + (burnIn ? ' (burned in)' : ''),
      lang: s.Language || '',
      title: (s.Title || '').trim(),
      codec: (s.Codec || '').toLowerCase(),
      isDefault: !!s.IsDefault,
      isForced: !!s.IsForced,
      burnIn,
    });
  }
  return tracks;
}

/** Jellyfin converts SRT, ASS and embedded text subtitles to WebVTT at this endpoint. */
export function subtitleVttUrl(
  serverUrl: string,
  itemId: string,
  mediaSourceId: string,
  index: number,
  token: string,
): string {
  return (
    `${serverUrl}/Videos/${encodeURIComponent(itemId)}/${encodeURIComponent(mediaSourceId)}` +
    `/Subtitles/${index}/0/Stream.vtt?api_key=${encodeURIComponent(token)}&ApiKey=${encodeURIComponent(token)}`
  );
}

/** The subtitle track (or Off) the viewer last chose for a series, or for a film or other item. */
export interface SubtitleChoice {
  off: boolean;
  itemId: string;
  index: number;
  lang: string;
  title: string;
  codec: string;
  forced: boolean;
  burnIn: boolean;
  at: number;
}

/** The remembered choice of a track in `list` (null for Off), stamped with the item it was made on. */
export function subtitleChoice(list: SubtitleTrack[], selected: number, itemId: string, now: number): SubtitleChoice {
  const t = selected >= 0 ? list[selected] : undefined;
  if (!t) return { off: true, itemId, index: -1, lang: '', title: '', codec: '', forced: false, burnIn: false, at: now };
  return { off: false, itemId, index: t.index, lang: t.lang, title: t.title, codec: t.codec, forced: t.isForced, burnIn: t.burnIn, at: now };
}

/**
 * Index into `list` of the track a remembered choice points to: -1 for Off, null when the choice cannot be used
 * (nothing matches, so the caller falls back to its normal pick). The same item gets the very same stream back;
 * another episode gets the track of the same language that looks most like it (title, then codec and flags).
 */
export function matchRememberedSubtitle(list: SubtitleTrack[], choice: SubtitleChoice | null, itemId: string): number | null {
  if (!choice) return null;
  if (choice.off) return -1;
  const lang = choice.lang.toLowerCase();
  if (choice.itemId === itemId) {
    for (let i = 0; i < list.length; i++) if (list[i].index === choice.index && list[i].lang.toLowerCase() === lang) return i;
  }
  const title = choice.title.toLowerCase();
  if (!lang) {
    // A track without a language: only an equal title, then the same stream index, will do.
    for (let i = 0; i < list.length; i++) {
      if (!list[i].lang && title && list[i].title.toLowerCase() === title) return i;
    }
    for (let i = 0; i < list.length; i++) if (!list[i].lang && list[i].index === choice.index) return i;
    return null;
  }
  let best: number | null = null;
  let bestScore = -1;
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t.lang.toLowerCase() !== lang) continue;
    const score =
      (title && t.title.toLowerCase() === title ? 4 : 0) +
      (t.codec === choice.codec ? 2 : 0) +
      (t.isForced === choice.forced ? 1 : 0) +
      (t.burnIn === choice.burnIn ? 1 : 0) +
      // Looks-alike tracks: the same stream position in the file is the best guess.
      (t.index === choice.index ? 0.5 : 0);
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Index into `list` of the text track to show first: forced, else default, else the first text track,
 * else -1 (none). Image tracks are never picked: burning one in forces a slow transcode, so the viewer asks for it.
 */
export function pickInitialSubtitle(list: SubtitleTrack[]): number {
  for (let i = 0; i < list.length; i++) if (!list[i].burnIn && list[i].isForced) return i;
  for (let i = 0; i < list.length; i++) if (!list[i].burnIn && list[i].isDefault) return i;
  for (let i = 0; i < list.length; i++) if (!list[i].burnIn) return i;
  return -1;
}

/** Short button label, for example "CC: English" or "CC: Off". */
export function subtitleButtonLabel(list: SubtitleTrack[], selected: number): string {
  return selected >= 0 && selected < list.length ? `CC: ${list[selected].label}` : 'CC: Off';
}

/** Next selection when the button is pressed: Off -> 0 -> 1 ... -> Off. */
export function nextSubtitle(count: number, selected: number): number {
  return selected + 1 >= count ? -1 : selected + 1;
}
