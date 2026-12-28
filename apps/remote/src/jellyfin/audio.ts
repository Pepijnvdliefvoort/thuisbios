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

/** The part of Safari's `video.audioTracks` we use (missing from the TypeScript DOM typings). */
export interface NativeAudioTracks {
  length: number;
  [i: number]: { enabled: boolean };
}

/**
 * Safari picks an audio track of a direct-played file itself (by system language): enable only the one at the
 * position of stream `index`. Does nothing when the browser's list does not line up with `list`.
 */
export function enableAudioTrack(native: NativeAudioTracks | undefined, list: AudioTrack[], index: number | null): void {
  if (!native || native.length < 2 || native.length !== list.length) return;
  const at = list.map((t) => t.index).indexOf(index as number);
  if (at < 0) return;
  // Enable first, so there is never a moment without an audio track.
  native[at].enabled = true;
  for (let i = 0; i < native.length; i++) if (i !== at && native[i].enabled) native[i].enabled = false;
}
