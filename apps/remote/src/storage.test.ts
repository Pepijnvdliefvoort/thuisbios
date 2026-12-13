// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { loadAudioChoice, parseAudioChoice, saveAudioChoice } from './storage';

const P = 'thuisbios.remote.audioLangFor.';
const YEAR = 365 * 24 * 3600 * 1000;

describe('audio choice', () => {
  beforeEach(() => localStorage.clear());

  it('parses a stored choice and rejects damaged ones', () => {
    expect(parseAudioChoice('{"lang":"eng","at":5}')).toEqual({ lang: 'eng', at: 5 });
    expect(parseAudioChoice('{"lang":"eng"}')).toEqual({ lang: 'eng', at: 0 });
    expect(parseAudioChoice(null)).toBeNull();
    expect(parseAudioChoice('{oops')).toBeNull();
    expect(parseAudioChoice('{"lang":""}')).toBeNull();
    expect(parseAudioChoice('{"lang":3}')).toBeNull();
  });

  it('remembers per key and ignores the old global key', () => {
    localStorage.setItem('thuisbios.remote.audioLang', 'eng');
    expect(loadAudioChoice('a')).toBeNull();
    saveAudioChoice('a', 'jpn');
    saveAudioChoice('b', 'eng');
    expect(loadAudioChoice('a')).toBe('jpn');
    expect(loadAudioChoice('b')).toBe('eng');
    expect(loadAudioChoice('c')).toBeNull();
  });

  it('drops choices older than a year', () => {
    const now = 10 * YEAR;
    localStorage.setItem(P + 'old', JSON.stringify({ lang: 'eng', at: now - YEAR - 1 }));
    localStorage.setItem(P + 'fresh', JSON.stringify({ lang: 'nld', at: now - 1000 }));
    saveAudioChoice('new', 'jpn', now);
    expect(loadAudioChoice('old')).toBeNull();
    expect(loadAudioChoice('fresh')).toBe('nld');
    expect(loadAudioChoice('new')).toBe('jpn');
  });

  it('keeps at most 200, the oldest go first', () => {
    const now = 1000 * 1000;
    for (let i = 0; i < 200; i++) localStorage.setItem(P + 'k' + i, JSON.stringify({ lang: 'eng', at: now - 1000 + i }));
    saveAudioChoice('newest', 'jpn', now);
    expect(loadAudioChoice('k0')).toBeNull();
    expect(loadAudioChoice('k1')).toBe('eng');
    expect(loadAudioChoice('newest')).toBe('jpn');
  });
});
