import { describe, expect, it } from 'vitest';
import {
  activeCueText,
  listSubtitles,
  matchRememberedSubtitle,
  parseVtt,
  pickInitialSubtitle,
  subtitleChoice,
  subtitleLabel,
  subtitleVttUrl,
  type SubtitleChoice,
  type SubtitleTrack,
} from './subtitles';
import type { MediaSource } from './types';

const source: MediaSource = {
  Id: 'ms1',
  MediaStreams: [
    { Type: 'Video' },
    { Type: 'Audio', Language: 'eng' },
    { Type: 'Subtitle', Index: 2, Language: 'eng', DisplayTitle: 'English (SRT)', IsTextSubtitleStream: true, IsDefault: true },
    { Type: 'Subtitle', Index: 3, Language: 'nld', Title: 'Dutch forced', IsForced: true },
    { Type: 'Subtitle', Index: 4, Language: 'fre', IsTextSubtitleStream: false },
    { Type: 'Subtitle', Language: 'ger' },
  ],
};

describe('listSubtitles', () => {
  it('lists text streams, and image streams marked as burned in', () => {
    const list = listSubtitles(source);
    expect(list.map((t) => t.index)).toEqual([2, 3, 4, 4]);
    expect(list[0]).toEqual({ index: 2, label: 'English \u00b7 Default', lang: 'eng', title: '', codec: '', isDefault: true, isForced: false, burnIn: false });
    expect(list[1].label).toBe('Dutch \u00b7 Forced');
    expect(list[1].isForced).toBe(true);
    expect(list[2]).toMatchObject({ label: 'French (burned in)', lang: 'fre', burnIn: true });
    expect(list[3]).toMatchObject({ label: 'German', burnIn: false });
  });

  it('is empty without streams', () => {
    expect(listSubtitles({ Id: 'x' })).toEqual([]);
  });
});

describe('subtitleLabel', () => {
  it('shows language, codec and flags', () => {
    expect(subtitleLabel({ Language: 'eng', Codec: 'subrip', IsForced: true }, 1)).toBe('English \u00b7 SRT \u00b7 Forced');
  });
  it('keeps a title that adds something', () => {
    expect(subtitleLabel({ Language: 'nld', Title: 'SDH', Codec: 'srt' }, 1)).toBe('Dutch \u00b7 SDH \u00b7 SRT');
  });
  it('numbers a stream without language or title', () => {
    expect(subtitleLabel({}, 4)).toBe('Subtitle 4');
  });
});

describe('subtitleVttUrl', () => {
  it('builds the Jellyfin WebVTT endpoint with the token', () => {
    expect(subtitleVttUrl('http://jf', 'it 1', 'ms/1', 5, 'tok')).toBe(
      'http://jf/Videos/it%201/ms%2F1/Subtitles/5/0/Stream.vtt?api_key=tok&ApiKey=tok',
    );
  });
});

describe('pickInitialSubtitle', () => {
  const list = listSubtitles({
    Id: 'a',
    MediaStreams: [
      { Type: 'Subtitle', Index: 1, Language: 'eng' },
      { Type: 'Subtitle', Index: 2, Language: 'nld' },
    ],
  });
  const mixed = listSubtitles({
    Id: 'a',
    MediaStreams: [
      { Type: 'Subtitle', Index: 1, Language: 'eng', Codec: 'hdmv_pgs_subtitle', IsTextSubtitleStream: false },
      { Type: 'Subtitle', Index: 2, Language: 'eng', IsTextSubtitleStream: true },
      { Type: 'Subtitle', Index: 3, Language: 'fre', IsTextSubtitleStream: false },
    ],
  });
  it('prefers a forced track', () => {
    expect(pickInitialSubtitle(listSubtitles(source), 'eng')).toBe(1);
    expect(pickInitialSubtitle(listSubtitles(source), null, 2)).toBe(1);
  });
  it('follows the remembered language, text before image', () => {
    expect(pickInitialSubtitle(list, 'NLD')).toBe(1);
    expect(pickInitialSubtitle(mixed, 'eng')).toBe(1);
    expect(pickInitialSubtitle(mixed, 'fre')).toBe(2);
  });
  it('takes the default track when the viewer never chose', () => {
    expect(pickInitialSubtitle(list, null, 2)).toBe(1);
    expect(pickInitialSubtitle(mixed, null, 3)).toBe(2);
  });
  it('lets a remembered choice, Off included, win over the default', () => {
    expect(pickInitialSubtitle(list, 'eng', 2)).toBe(0);
    expect(pickInitialSubtitle(list, '', 2)).toBe(-1);
    expect(pickInitialSubtitle(list, 'spa', 2)).toBe(-1);
  });
  it('is off without a remembered language or a default in the list', () => {
    expect(pickInitialSubtitle(list, null)).toBe(-1);
    expect(pickInitialSubtitle(list, null, -1)).toBe(-1);
    expect(pickInitialSubtitle(list, null, 9)).toBe(-1);
    expect(pickInitialSubtitle(list, 'spa')).toBe(-1);
  });
});

describe('parseVtt', () => {
  it('parses hh:mm:ss.mmm and mm:ss.mmm, ids, settings and multi-line cues', () => {
    const vtt = [
      'WEBVTT',
      '',
      'NOTE a comment',
      'with --> an arrow',
      '',
      'STYLE',
      '::cue { color: red }',
      '',
      'intro-1',
      '00:01.500 --> 00:03.000 align:start position:10%',
      'Hello',
      'there',
      '',
      '01:02:03.250 --> 01:02:05.000',
      'Late line',
    ].join('\n');
    expect(parseVtt(vtt)).toEqual([
      { start: 1.5, end: 3, text: 'Hello\nthere' },
      { start: 3723.25, end: 3725, text: 'Late line' },
    ]);
  });

  it('handles CRLF and a byte order mark', () => {
    const vtt = '﻿WEBVTT\r\n\r\n00:00:01.000 --> 00:00:02.000\r\nOne\r\n\r\n00:00:03.000 --> 00:00:04.000\r\nTwo\r\n';
    expect(parseVtt(vtt).map((c) => c.text)).toEqual(['One', 'Two']);
  });

  it('strips tags and decodes entities but keeps line breaks', () => {
    const vtt = 'WEBVTT\n\n00:00.000 --> 00:01.000\n<v Bob><i>Hi</i> &amp; <c.yellow>bye</c>\n<b>again</b> &lt;3\n';
    expect(parseVtt(vtt)[0].text).toBe('Hi & bye\nagain <3');
  });

  it('skips broken and empty cues', () => {
    expect(parseVtt('WEBVTT\n\nnonsense --> here\ntext\n\n00:00.000 --> 00:01.000\n<i></i>\n')).toEqual([]);
    expect(parseVtt('')).toEqual([]);
  });
});

describe('activeCueText', () => {
  const cues = [
    { start: 1, end: 3, text: 'A' },
    { start: 2, end: 4, text: 'B' },
    { start: 6, end: 7, text: 'C' },
  ];
  it('returns cues with start <= time < end', () => {
    expect(activeCueText(cues, 0.5)).toBe('');
    expect(activeCueText(cues, 1)).toBe('A');
    expect(activeCueText(cues, 2.5)).toBe('A\nB');
    expect(activeCueText(cues, 3)).toBe('B');
    expect(activeCueText(cues, 4)).toBe('');
    expect(activeCueText(cues, 6.5)).toBe('C');
    expect(activeCueText(cues, 7)).toBe('');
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
