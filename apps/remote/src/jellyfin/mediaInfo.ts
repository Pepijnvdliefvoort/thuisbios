import { sourceLevel, sourceResolutionLabel } from './quality';
import type { MediaSource, MediaStream } from './types';

/** The HDR format of a video stream ("Dolby Vision", "HDR10+", "HDR10", "HLG", "HDR"), null for SDR or unknown. */
export function hdrLabel(stream: MediaStream | undefined): string | null {
  if (!stream) return null;
  const type = stream.VideoRangeType ?? '';
  if (type.startsWith('DOVI')) return 'Dolby Vision';
  if (type === 'HDR10Plus') return 'HDR10+';
  if (type === 'HDR10') return 'HDR10';
  if (type === 'HLG') return 'HLG';
  return stream.VideoRange === 'HDR' ? 'HDR' : null;
}

/** The audio stream that plays by default: the source's own pick, else the flagged one, else the first. */
function defaultAudio(source: MediaSource): MediaStream | undefined {
  const audio = (source.MediaStreams ?? []).filter((s) => s.Type === 'Audio');
  if (source.DefaultAudioStreamIndex !== undefined) {
    const picked = audio.find((s) => s.Index === source.DefaultAudioStreamIndex);
    if (picked) return picked;
  }
  return audio.find((s) => s.IsDefault) ?? audio[0];
}

/** The channel layout of the default audio track: "Mono", "Stereo", "5.1", "7.1". Null when unknown. */
export function audioQualityLabel(source: MediaSource): string | null {
  const n = defaultAudio(source)?.Channels;
  if (!n || n < 1) return null;
  if (n === 1) return 'Mono';
  if (n === 2) return 'Stereo';
  if (n === 6) return '5.1';
  if (n === 8) return '7.1';
  return `${n - 1}.1`;
}

/** "Atmos" or "DTS:X" when the default audio track says so, otherwise null. */
export function audioExtraLabel(source: MediaSource): string | null {
  const a = defaultAudio(source);
  if (!a) return null;
  const text = [a.Profile, a.DisplayTitle, a.Title].filter(Boolean).join(' ');
  if (/atmos/i.test(text)) return 'Atmos';
  if (/dts[:-]?x/i.test(text)) return 'DTS:X';
  return null;
}

/** The version with the highest picture level; the first wins a tie, and the first one is the fallback. */
function bestSource(sources: MediaSource[]): MediaSource | undefined {
  let best: MediaSource | undefined;
  let bestHeight = -1;
  for (const s of sources) {
    const h = sourceLevel(s)?.height ?? -1;
    if (h > bestHeight) {
      best = s;
      bestHeight = h;
    }
  }
  return best ?? sources[0];
}

function videoOf(source: MediaSource): MediaStream | undefined {
  return (source.MediaStreams ?? []).find((s) => s.Type === 'Video');
}

/** Quality badges for a details page: resolution, HDR format, audio channels, Atmos / DTS:X. Empty when nothing is known. */
export function qualityBadges(sources: MediaSource[]): string[] {
  const source = bestSource(sources);
  if (!source) return [];
  return [sourceResolutionLabel(source), hdrLabel(videoOf(source)), audioQualityLabel(source), audioExtraLabel(source)].filter(
    (b): b is string => !!b,
  );
}

/** A compact label for an episode row: the resolution plus "HDR" for any HDR format ("4K HDR", "1080p"). Null when unknown. */
export function shortQualityLabel(sources: MediaSource[]): string | null {
  const source = bestSource(sources);
  if (!source) return null;
  const res = sourceResolutionLabel(source);
  if (!res) return null;
  return hdrLabel(videoOf(source)) ? `${res} HDR` : res;
}
