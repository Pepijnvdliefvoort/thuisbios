import { channelLayout, codecName, joinLabel } from './trackLabel';
import type { MediaSource, MediaStream } from './types';

export interface AudioTrack {
  /** Jellyfin stream index, sent as AudioStreamIndex. */
  index: number;
  /** For example "English · AC3 5.1 · Default". */
  label: string;
  lang: string;
  isDefault: boolean;
}

/** "English · AC3 5.1 · Default" for one audio stream; `n` numbers streams that carry no language or title. */
export function audioLabel(stream: MediaStream, n: number): string {
  const codec = codecName(stream.Codec);
  const format = [codec, channelLayout(stream.Channels)].filter(Boolean).join(' ');
  return joinLabel(stream, [format, stream.IsDefault ? 'Default' : ''], `Audio ${n}`);
}

/** All audio streams of a source, in file order. */
export function listAudio(source: MediaSource): AudioTrack[] {
  const tracks: AudioTrack[] = [];
  let n = 0;
  for (const s of source.MediaStreams ?? []) {
    if (s.Type !== 'Audio') continue;
    n += 1;
    tracks.push({
      index: s.Index !== undefined ? s.Index : n,
      label: audioLabel(s, n),
      lang: s.Language || '',
      isDefault: !!s.IsDefault,
    });
  }
  return tracks;
}

/** Stream index of the audio the server plays when none is asked for: the default-flagged one, else the first. */
export function defaultAudioIndex(list: AudioTrack[]): number | null {
  for (const t of list) if (t.isDefault) return t.index;
  return list.length > 0 ? list[0].index : null;
}

/**
 * Stream index of the audio to ask for: the first track in the remembered language. Else the file's default track
 * when the server would pick another one (`serverDefault`, from the user's language preference): a direct-playing
 * browser plays the file default, a server-made stream would not. Null keeps the server's choice.
 */
export function pickInitialAudio(list: AudioTrack[], lang: string | null, serverDefault?: number): number | null {
  const def = defaultAudioIndex(list);
  const want = (lang || '').toLowerCase();
  const hit = want ? list.filter((t) => t.lang.toLowerCase() === want)[0] : undefined;
  if (hit && hit.index !== def) return hit.index;
  if (list.length < 2 || serverDefault === undefined || serverDefault === def) return null;
  return def;
}

/**
 * True where the browser picks the audio track of a direct-played multi-audio file itself (Safari and iOS WKWebView,
 * by system language, ignoring the file's default flag), so the server has to make a stream with the wanted track.
 * Only those expose `audioTracks` by default (Chrome and Firefox do not), and iOS does not reliably honour enabling
 * one of them, hence the check instead of switching tracks on the video element.
 */
export function browserPicksOwnAudio(): boolean {
  return typeof HTMLMediaElement !== 'undefined' && 'audioTracks' in HTMLMediaElement.prototype;
}
