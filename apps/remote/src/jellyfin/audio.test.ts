import { describe, expect, it } from 'vitest';
import { audioLabel, defaultAudioIndex, enableAudioTrack, listAudio, pickInitialAudio } from './audio';
import type { MediaSource } from './types';

const source: MediaSource = {
  Id: 'ms1',
  MediaStreams: [
    { Type: 'Video', Index: 0 },
    { Type: 'Audio', Index: 1, Language: 'eng', Codec: 'ac3', Channels: 6, IsDefault: true },
    { Type: 'Audio', Index: 2, Language: 'nld', Codec: 'aac', Channels: 2 },
    { Type: 'Audio', Index: 3, Title: 'Commentary', Codec: 'eac3', Channels: 2 },
    { Type: 'Subtitle', Index: 4, Language: 'eng' },
  ],
};

describe('audioLabel', () => {
  it('shows language, codec, channels and the default flag', () => {
    expect(audioLabel(source.MediaStreams![1], 1)).toBe('English · AC3 5.1 · Default');
    expect(audioLabel(source.MediaStreams![2], 2)).toBe('Dutch · AAC 2.0');
  });
  it('uses the title or a number when there is no language', () => {
    expect(audioLabel(source.MediaStreams![3], 3)).toBe('Commentary · E-AC3 2.0');
    expect(audioLabel({ Type: 'Audio' }, 2)).toBe('Audio 2');
  });
});

describe('listAudio', () => {
  it('lists audio streams only, with their Jellyfin index', () => {
    const list = listAudio(source);
    expect(list.map((t) => t.index)).toEqual([1, 2, 3]);
    expect(list[0]).toEqual({ index: 1, label: 'English · AC3 5.1 · Default', lang: 'eng', isDefault: true });
  });
  it('is empty without streams', () => {
    expect(listAudio({ Id: 'x' })).toEqual([]);
  });
});

describe('defaultAudioIndex', () => {
  it('is the flagged track, else the first, else null', () => {
    const list = listAudio(source);
    expect(defaultAudioIndex(list)).toBe(1);
    expect(defaultAudioIndex(list.slice(1))).toBe(2);
    expect(defaultAudioIndex([])).toBeNull();
  });
});

describe('pickInitialAudio', () => {
  const list = listAudio(source);
  it('follows the remembered language', () => {
    expect(pickInitialAudio(list, 'NLD')).toBe(2);
  });
  it('keeps the server default when nothing was remembered, nothing matches or the match is the default', () => {
    expect(pickInitialAudio(list, null)).toBeNull();
    expect(pickInitialAudio(list, '')).toBeNull();
    expect(pickInitialAudio(list, 'spa')).toBeNull();
    expect(pickInitialAudio(list, 'eng')).toBeNull();
  });
});

describe('pickInitialAudio with a differing server default', () => {
  const list = listAudio(source);
  it('asks for the file default when no remembered language applies', () => {
    expect(pickInitialAudio(list, null, 2)).toBe(1);
    expect(pickInitialAudio(list, 'spa', 2)).toBe(1);
    expect(pickInitialAudio(list, 'eng', 2)).toBe(1);
  });
  it('still follows the remembered language', () => {
    expect(pickInitialAudio(list, 'nld', 2)).toBe(2);
  });
  it('asks nothing when the server agrees, says nothing or there is one track', () => {
    expect(pickInitialAudio(list, null, 1)).toBeNull();
    expect(pickInitialAudio(list, null, undefined)).toBeNull();
    expect(pickInitialAudio(list.slice(0, 1), null, 2)).toBeNull();
    expect(pickInitialAudio([], null, 2)).toBeNull();
  });
});

describe('enableAudioTrack', () => {
  const list = listAudio(source);
  const native = (...on: boolean[]) => on.map((enabled) => ({ enabled }));
  it('enables only the track at the position of the stream', () => {
    const tracks = native(true, false, false);
    enableAudioTrack(tracks, list, 2);
    expect(tracks.map((t) => t.enabled)).toEqual([false, true, false]);
  });
  it('leaves the browser alone when the lists do not line up or the index is unknown', () => {
    const short = native(false, true);
    enableAudioTrack(short, list, 1);
    expect(short.map((t) => t.enabled)).toEqual([false, true]);
    const tracks = native(false, true, false);
    enableAudioTrack(tracks, list, 9);
    enableAudioTrack(tracks, list, null);
    enableAudioTrack(undefined, list, 1);
    expect(tracks.map((t) => t.enabled)).toEqual([false, true, false]);
  });
});
