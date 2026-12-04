import { describe, expect, it } from 'vitest';
import {
  listSubtitles,
  matchRememberedSubtitle,
  nextSubtitle,
  pickInitialSubtitle,
  subtitleButtonLabel,
  subtitleChoice,
  subtitleVttUrl,
  type SubtitleChoice,
  type SubtitleTrack,
} from './subtitles';
import type { MediaSource } from './types';

const src = (streams: MediaSource['MediaStreams']): MediaSource => ({ Id: 's', MediaStreams: streams });

describe('listSubtitles', () => {
  it('lists text and image subtitles and builds labels', () => {
    const list = listSubtitles(
      src([
        { Type: 'Video' },
        { Type: 'Subtitle', Index: 2, DisplayTitle: 'English - SRT', Language: 'eng', IsTextSubtitleStream: true },
        { Type: 'Subtitle', Index: 3, Title: 'Forced', IsForced: true },
        { Type: 'Subtitle', Index: 4, Language: 'nld', IsDefault: true },
        { Type: 'Subtitle', Index: 5, DisplayTitle: 'PGS', IsTextSubtitleStream: false },
        { Type: 'Subtitle', Index: 6 },
      ]),
    );
    expect(list).toEqual([
      { index: 2, label: 'English - SRT', lang: 'eng', title: '', codec: '', isDefault: false, isForced: false, burnIn: false },
      { index: 3, label: 'Forced', lang: '', title: 'Forced', codec: '', isDefault: false, isForced: true, burnIn: false },
      { index: 4, label: 'nld', lang: 'nld', title: '', codec: '', isDefault: true, isForced: false, burnIn: false },
      { index: 5, label: 'PGS (burned in)', lang: '', title: '', codec: '', isDefault: false, isForced: false, burnIn: true },
      { index: 6, label: 'Subtitle 5', lang: '', title: '', codec: '', isDefault: false, isForced: false, burnIn: false },
    ]);
  });

  it('returns an empty list without streams', () => {
    expect(listSubtitles({ Id: 's' })).toEqual([]);
  });
});

describe('subtitleVttUrl', () => {
  it('builds the WebVTT url', () => {
    expect(subtitleVttUrl('http://jf:8096', 'item1', 'src1', 3, 'tok')).toBe(
      'http://jf:8096/Videos/item1/src1/Subtitles/3/0/Stream.vtt?api_key=tok&ApiKey=tok',
    );
  });
  it('encodes ids and token', () => {
    expect(subtitleVttUrl('http://jf', 'a b', 'c/d', 0, 't&k')).toBe(
      'http://jf/Videos/a%20b/c%2Fd/Subtitles/0/0/Stream.vtt?api_key=t%26k&ApiKey=t%26k',
    );
  });
});

describe('pickInitialSubtitle', () => {
  const t = (isDefault: boolean, isForced: boolean, burnIn = false) => ({ index: 0, label: '', lang: '', title: '', codec: '', isDefault, isForced, burnIn });
  it('prefers forced, then default, then first, else -1', () => {
    expect(pickInitialSubtitle([t(true, false), t(false, true)])).toBe(1);
    expect(pickInitialSubtitle([t(false, false), t(true, false)])).toBe(1);
    expect(pickInitialSubtitle([t(false, false), t(false, false)])).toBe(0);
    expect(pickInitialSubtitle([])).toBe(-1);
  });
  it('never picks an image track', () => {
    expect(pickInitialSubtitle([t(true, true, true), t(false, false)])).toBe(1);
    expect(pickInitialSubtitle([t(true, true, true), t(false, false, true)])).toBe(-1);
  });
});

describe('cycling and label', () => {
  const list = [
    { index: 2, label: 'English', lang: 'eng', title: '', codec: '', isDefault: false, isForced: false, burnIn: false },
    { index: 3, label: 'Dutch', lang: 'nld', title: '', codec: '', isDefault: false, isForced: false, burnIn: false },
  ];
  it('cycles Off -> 0 -> 1 -> Off', () => {
    expect(nextSubtitle(2, -1)).toBe(0);
    expect(nextSubtitle(2, 0)).toBe(1);
    expect(nextSubtitle(2, 1)).toBe(-1);
  });
  it('labels the button', () => {
    expect(subtitleButtonLabel(list, 1)).toBe('CC: Dutch');
    expect(subtitleButtonLabel(list, -1)).toBe('CC: Off');
  });
});

describe('matchRememberedSubtitle', () => {
  const list: SubtitleTrack[] = [
    { index: 2, label: 'a', lang: 'eng', title: 'Full', codec: 'ass', isDefault: true, isForced: false, burnIn: false },
    { index: 3, label: 'b', lang: 'eng', title: 'Signs', codec: 'ass', isDefault: false, isForced: false, burnIn: false },
    { index: 4, label: 'c', lang: 'eng', title: 'Dialogue', codec: 'subrip', isDefault: false, isForced: false, burnIn: false },
    { index: 5, label: 'd', lang: 'nld', title: '', codec: 'subrip', isDefault: false, isForced: false, burnIn: false },
    { index: 6, label: 'e', lang: '', title: 'Commentary', codec: 'subrip', isDefault: false, isForced: false, burnIn: false },
    { index: 7, label: 'f', lang: '', title: '', codec: 'subrip', isDefault: false, isForced: false, burnIn: false },
  ];
  const choice = (over: Partial<SubtitleChoice>): SubtitleChoice => ({
    off: false, itemId: 'ep1', index: 3, lang: 'eng', title: 'Signs', codec: 'ass', forced: false, burnIn: false, at: 1, ...over,
  });
  it('has no memory without a choice', () => {
    expect(matchRememberedSubtitle(list, null, 'ep1')).toBeNull();
  });
  it('is off when the viewer chose Off', () => {
    expect(matchRememberedSubtitle(list, choice({ off: true }), 'ep2')).toBe(-1);
  });
  it('gives the same stream back for the same item', () => {
    expect(matchRememberedSubtitle(list, choice({ title: 'Other' }), 'ep1')).toBe(1);
  });
  it('matches by title in another episode, even when the index moved', () => {
    expect(matchRememberedSubtitle(list, choice({ index: 9 }), 'ep2')).toBe(1);
    expect(matchRememberedSubtitle(list, choice({ title: 'dialogue', codec: 'ass' }), 'ep2')).toBe(2);
  });
  it('falls back to codec, then to the first track of the language', () => {
    expect(matchRememberedSubtitle(list, choice({ title: 'Gone', codec: 'subrip' }), 'ep2')).toBe(2);
    expect(matchRememberedSubtitle(list, choice({ title: 'Gone', codec: 'srt', index: 99 }), 'ep2')).toBe(0);
  });
  it('prefers the same stream index when tracks look alike', () => {
    const twins: SubtitleTrack[] = [
      { index: 2, label: 'a', lang: 'eng', title: '', codec: 'subrip', isDefault: false, isForced: false, burnIn: false },
      { index: 3, label: 'b', lang: 'eng', title: '', codec: 'subrip', isDefault: false, isForced: false, burnIn: false },
    ];
    expect(matchRememberedSubtitle(twins, choice({ index: 3, title: '', codec: 'subrip' }), 'ep2')).toBe(1);
  });
  it('ignores empty titles when scoring', () => {
    expect(matchRememberedSubtitle(list, choice({ lang: 'NLD', title: '' }), 'ep2')).toBe(3);
  });
  it('has no memory when the language is not there', () => {
    expect(matchRememberedSubtitle(list, choice({ lang: 'fre' }), 'ep2')).toBeNull();
  });
  it('matches a track without language by title, then by index', () => {
    expect(matchRememberedSubtitle(list, choice({ lang: '', title: 'commentary', index: 1 }), 'ep2')).toBe(4);
    expect(matchRememberedSubtitle(list, choice({ lang: '', title: '', index: 7 }), 'ep2')).toBe(5);
    expect(matchRememberedSubtitle(list, choice({ lang: '', title: 'Nope', index: 99 }), 'ep2')).toBeNull();
  });
});

describe('subtitleChoice', () => {
  const list: SubtitleTrack[] = [
    { index: 3, label: 'b', lang: 'eng', title: 'Signs', codec: 'ass', isDefault: false, isForced: true, burnIn: false },
  ];
  it('describes the chosen track or Off', () => {
    expect(subtitleChoice(list, 0, 'ep1', 5)).toEqual({
      off: false, itemId: 'ep1', index: 3, lang: 'eng', title: 'Signs', codec: 'ass', forced: true, burnIn: false, at: 5,
    });
    expect(subtitleChoice(list, -1, 'ep1', 5)).toMatchObject({ off: true, itemId: 'ep1', at: 5 });
  });
});
