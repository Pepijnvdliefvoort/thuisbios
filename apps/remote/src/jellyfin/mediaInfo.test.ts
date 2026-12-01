import { describe, expect, it } from 'vitest';
import { audioExtraLabel, audioQualityLabel, hdrLabel, qualityBadges, shortQualityLabel } from './mediaInfo';
import type { MediaSource, MediaStream } from './types';

const video = (extra: Partial<MediaStream> = {}, Height = 2160, Width = 3840): MediaStream => ({ Type: 'Video', Index: 0, Height, Width, ...extra });
const audio = (extra: Partial<MediaStream> = {}): MediaStream => ({ Type: 'Audio', Index: 1, ...extra });
const source = (MediaStreams: MediaStream[], extra: Partial<MediaSource> = {}): MediaSource => ({ Id: 'a', MediaStreams, ...extra });

describe('hdrLabel', () => {
  it('names the HDR format from the range type', () => {
    expect(hdrLabel(video({ VideoRange: 'HDR', VideoRangeType: 'DOVIWithHDR10' }))).toBe('Dolby Vision');
    expect(hdrLabel(video({ VideoRange: 'HDR', VideoRangeType: 'DOVI' }))).toBe('Dolby Vision');
    expect(hdrLabel(video({ VideoRange: 'HDR', VideoRangeType: 'HDR10Plus' }))).toBe('HDR10+');
    expect(hdrLabel(video({ VideoRange: 'HDR', VideoRangeType: 'HDR10' }))).toBe('HDR10');
    expect(hdrLabel(video({ VideoRange: 'HDR', VideoRangeType: 'HLG' }))).toBe('HLG');
  });
  it('falls back to plain HDR and gives null for SDR or unknown', () => {
    expect(hdrLabel(video({ VideoRange: 'HDR' }))).toBe('HDR');
    expect(hdrLabel(video({ VideoRange: 'SDR', VideoRangeType: 'SDR' }))).toBeNull();
    expect(hdrLabel(video())).toBeNull();
    expect(hdrLabel(undefined)).toBeNull();
  });
});

describe('audioQualityLabel', () => {
  it('names the channel layout', () => {
    const label = (Channels?: number) => audioQualityLabel(source([audio({ Channels })]));
    expect(label(1)).toBe('Mono');
    expect(label(2)).toBe('Stereo');
    expect(label(6)).toBe('5.1');
    expect(label(8)).toBe('7.1');
    expect(label(4)).toBe('3.1');
    expect(label()).toBeNull();
  });
  it('prefers the source default, then the flagged track, then the first', () => {
    const streams = [audio({ Index: 1, Channels: 2 }), audio({ Index: 2, Channels: 6, IsDefault: true }), audio({ Index: 3, Channels: 8 })];
    expect(audioQualityLabel(source(streams, { DefaultAudioStreamIndex: 3 }))).toBe('7.1');
    expect(audioQualityLabel(source(streams))).toBe('5.1');
    expect(audioQualityLabel(source([audio({ Channels: 2 }), audio({ Index: 2, Channels: 6 })]))).toBe('Stereo');
    expect(audioQualityLabel(source([video()]))).toBeNull();
  });
});

describe('audioExtraLabel', () => {
  it('spots Atmos and DTS:X in the profile or titles', () => {
    expect(audioExtraLabel(source([audio({ Profile: 'Dolby Digital Plus + Dolby Atmos' })]))).toBe('Atmos');
    expect(audioExtraLabel(source([audio({ DisplayTitle: 'English - TrueHD Atmos - 7.1' })]))).toBe('Atmos');
    expect(audioExtraLabel(source([audio({ Title: 'DTS:X 7.1' })]))).toBe('DTS:X');
    expect(audioExtraLabel(source([audio({ Profile: 'DTS-X' })]))).toBe('DTS:X');
    expect(audioExtraLabel(source([audio({ Profile: 'DTS-HD MA' })]))).toBeNull();
  });
});

describe('qualityBadges', () => {
  it('lists resolution, HDR, channels and Atmos in order', () => {
    const s = source([video({ VideoRange: 'HDR', VideoRangeType: 'DOVIWithHDR10' }), audio({ Channels: 6, Profile: 'Dolby Digital Plus + Dolby Atmos' })]);
    expect(qualityBadges([s])).toEqual(['4K', 'Dolby Vision', '5.1', 'Atmos']);
  });
  it('skips what is unknown', () => {
    expect(qualityBadges([source([video({}, 1080, 1920), audio({ Channels: 2 })])])).toEqual(['1080p', 'Stereo']);
    expect(qualityBadges([source([audio({ Channels: 6 })])])).toEqual(['5.1']);
    expect(qualityBadges([])).toEqual([]);
    expect(qualityBadges([{ Id: 'a' }])).toEqual([]);
  });
  it('uses the highest version, the first one on a tie', () => {
    const hd = { ...source([video({}, 1080, 1920), audio({ Channels: 2 })]), Id: 'hd' };
    const uhd = { ...source([video({ VideoRange: 'HDR', VideoRangeType: 'HDR10' }), audio({ Channels: 8 })]), Id: 'uhd' };
    expect(qualityBadges([hd, uhd])).toEqual(['4K', 'HDR10', '7.1']);
    const other = { ...source([video({}, 1080, 1920), audio({ Channels: 6 })]), Id: 'other' };
    expect(qualityBadges([hd, other])).toEqual(['1080p', 'Stereo']);
  });
  it('falls back to the first source when no size is known', () => {
    expect(qualityBadges([source([audio({ Channels: 2 })]), source([audio({ Channels: 6 })])])).toEqual(['Stereo']);
  });
});

describe('shortQualityLabel', () => {
  it('gives the resolution, with HDR when any HDR format is present', () => {
    expect(shortQualityLabel([source([video({ VideoRange: 'HDR', VideoRangeType: 'DOVI' })])])).toBe('4K HDR');
    expect(shortQualityLabel([source([video({ VideoRange: 'SDR' }, 1080, 1920)])])).toBe('1080p');
  });
  it('is null when the size is unknown', () => {
    expect(shortQualityLabel([])).toBeNull();
    expect(shortQualityLabel([source([audio()])])).toBeNull();
  });
});
