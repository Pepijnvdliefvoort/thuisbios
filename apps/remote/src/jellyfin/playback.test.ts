import { describe, expect, it } from 'vitest';
import { buildStaticUrl, createThrottle, resolveStreamUrl, selectPlayMethod, withAudioStreamIndex, withMaxSize, withNoVideoStreamCopy, videoCopyAllowed, withSubtitleStreamIndex } from './playback';
import type { MediaSource } from './types';

const params = { itemId: 'item1', deviceId: 'dev', playSessionId: 'ps' };
const base: MediaSource = { Id: 'src1', Container: 'mkv' };

describe('selectPlayMethod', () => {
  it('prefers direct play and builds a static url', () => {
    const s = selectPlayMethod({ ...base, SupportsDirectPlay: true, SupportsDirectStream: true }, params);
    expect(s).toEqual({
      method: 'DirectPlay',
      url: '/Videos/item1/stream?static=true&mediaSourceId=src1&deviceId=dev&playSessionId=ps',
      hls: false,
    });
  });

  it('falls back to direct stream, using the server url when present', () => {
    const s = selectPlayMethod({ ...base, SupportsDirectStream: true, DirectStreamUrl: '/Videos/x/stream.mp4?a=b' }, params);
    expect(s).toEqual({ method: 'DirectStream', url: '/Videos/x/stream.mp4?a=b', hls: false });
  });

  it('transcodes with an HLS playlist otherwise', () => {
    const s = selectPlayMethod({ ...base, TranscodingUrl: '/videos/item1/master.m3u8?VideoCodec=h264', TranscodingSubProtocol: 'hls' }, params);
    expect(s).toMatchObject({ method: 'Transcode', hls: true });
    expect(selectPlayMethod({ ...base, TranscodingUrl: '/videos/item1/master.m3u8' }, params)?.hls).toBe(true);
    expect(selectPlayMethod({ ...base, TranscodingUrl: '/videos/item1/stream.mp4' }, params)?.hls).toBe(false);
  });

  it('skips direct play when a non-default audio stream is chosen', () => {
    const all: MediaSource = {
      ...base,
      SupportsDirectPlay: true,
      SupportsDirectStream: true,
      DirectStreamUrl: '/Videos/x/stream.mp4?a=b',
      TranscodingUrl: '/videos/item1/master.m3u8?VideoCodec=h264',
    };
    expect(selectPlayMethod(all, { ...params, audioStreamIndex: 3 })).toEqual({
      method: 'DirectStream',
      url: '/Videos/x/stream.mp4?a=b&AudioStreamIndex=3',
      hls: false,
    });
    const { SupportsDirectStream, ...noStream } = all;
    expect(SupportsDirectStream).toBe(true);
    expect(selectPlayMethod(noStream, { ...params, audioStreamIndex: 3 })).toMatchObject({
      method: 'Transcode',
      url: '/videos/item1/master.m3u8?VideoCodec=h264&AllowVideoStreamCopy=false&AudioStreamIndex=3',
      hls: true,
    });
  });

  it('asks server-made streams for a pinned audio stream without skipping direct play', () => {
    const all: MediaSource = {
      ...base,
      SupportsDirectPlay: true,
      SupportsDirectStream: true,
      DirectStreamUrl: '/Videos/x/stream.mp4?a=b',
      TranscodingUrl: '/videos/item1/master.m3u8?AudioStreamIndex=2',
    };
    const pin = { ...params, pinAudioStreamIndex: 1 };
    expect(selectPlayMethod(all, pin)?.method).toBe('DirectPlay');
    expect(selectPlayMethod({ ...all, SupportsDirectPlay: false }, pin)?.url).toBe('/Videos/x/stream.mp4?a=b&AudioStreamIndex=1');
    expect(selectPlayMethod({ ...all, SupportsDirectPlay: false, SupportsDirectStream: false }, pin)?.url).toBe(
      '/videos/item1/master.m3u8?AllowVideoStreamCopy=false&AudioStreamIndex=1',
    );
  });

  it('falls back to the default order when the server offers no remux for a chosen audio stream', () => {
    expect(selectPlayMethod({ ...base, SupportsDirectPlay: true }, { ...params, audioStreamIndex: 3 })?.method).toBe('DirectPlay');
  });

  it('transcodes to burn in an image subtitle, and keeps the URL in step with the choice', () => {
    const all: MediaSource = {
      ...base,
      SupportsDirectPlay: true,
      SupportsDirectStream: true,
      DirectStreamUrl: '/Videos/x/stream.mp4?a=b',
      TranscodingUrl: '/videos/item1/master.m3u8?VideoCodec=h264&SubtitleStreamIndex=2&SubtitleMethod=Encode',
    };
    expect(selectPlayMethod(all, { ...params, subtitleStreamIndex: 4 })).toEqual({
      method: 'Transcode',
      url: '/videos/item1/master.m3u8?VideoCodec=h264&SubtitleMethod=Encode&SubtitleStreamIndex=4&AllowVideoStreamCopy=false',
      hls: true,
    });
    // No burn-in asked: a transcode URL the server filled with a default track is cleaned.
    const { SupportsDirectPlay, SupportsDirectStream, ...transcode } = all;
    expect(SupportsDirectPlay && SupportsDirectStream).toBe(true);
    expect(selectPlayMethod(transcode, params)?.url).toBe('/videos/item1/master.m3u8?VideoCodec=h264&AllowVideoStreamCopy=false');
  });

  it('leaves the video copy to the server only when allowed and no subtitle is burned in', () => {
    const src: MediaSource = { ...base, TranscodingUrl: '/v/master.m3u8?VideoCodec=h264&AllowVideoStreamCopy=true' };
    expect(selectPlayMethod(src, { ...params, allowVideoStreamCopy: true })?.url).toBe('/v/master.m3u8?VideoCodec=h264&AllowVideoStreamCopy=true');
    expect(selectPlayMethod(src, { ...params, allowVideoStreamCopy: false })?.url).toBe('/v/master.m3u8?VideoCodec=h264&AllowVideoStreamCopy=false');
    expect(selectPlayMethod(src, { ...params, allowVideoStreamCopy: true, subtitleStreamIndex: 4 })?.url).toContain('AllowVideoStreamCopy=false');
  });

  it('returns null when nothing is playable', () => {
    expect(selectPlayMethod(base, params)).toBeNull();
  });
});

describe('withAudioStreamIndex', () => {
  it('adds the parameter, or replaces one the server already put there', () => {
    expect(withAudioStreamIndex('/a/master.m3u8', 2)).toBe('/a/master.m3u8?AudioStreamIndex=2');
    expect(withAudioStreamIndex('/a/master.m3u8?X=1&audioStreamIndex=1&Y=2', 2)).toBe('/a/master.m3u8?X=1&Y=2&AudioStreamIndex=2');
  });
});

describe('withSubtitleStreamIndex', () => {
  it('drops the subtitle parameters for -1', () => {
    expect(withSubtitleStreamIndex('/a/master.m3u8?X=1&SubtitleStreamIndex=2&subtitleMethod=Encode&Y=2', -1)).toBe('/a/master.m3u8?X=1&Y=2');
    expect(withSubtitleStreamIndex('/a/stream.mp4?SubtitleMethod=Encode', -1)).toBe('/a/stream.mp4');
    expect(withSubtitleStreamIndex('/a/stream.mp4', -1)).toBe('/a/stream.mp4');
  });
  it('sets the stream for another index', () => {
    expect(withSubtitleStreamIndex('/a/master.m3u8?X=1&subtitleStreamIndex=2&SubtitleMethod=Encode', 4)).toBe(
      '/a/master.m3u8?X=1&SubtitleMethod=Encode&SubtitleStreamIndex=4',
    );
  });
});

describe('url helpers', () => {
  it('omits the play session when unknown', () => {
    expect(buildStaticUrl(base, { itemId: 'a b', deviceId: 'd' })).toBe('/Videos/a%20b/stream?static=true&mediaSourceId=src1&deviceId=d');
  });

  it('makes urls absolute and appends the api key once', () => {
    expect(resolveStreamUrl('http://h:8096', '/v/x?a=1', 'tok')).toBe('http://h:8096/v/x?a=1&api_key=tok&ApiKey=tok');
    expect(resolveStreamUrl('http://h:8096', '/v/x', 'tok')).toBe('http://h:8096/v/x?api_key=tok&ApiKey=tok');
    expect(resolveStreamUrl('http://h:8096', '/v/x?api_key=zzz', 'tok')).toBe('http://h:8096/v/x?api_key=zzz');
    expect(resolveStreamUrl('http://h:8096', 'http://o/v/x', 'tok')).toBe('http://o/v/x?api_key=tok&ApiKey=tok');
  });
});

describe('createThrottle', () => {
  it('runs at once, drops calls inside the window and stops after cancel', () => {
    let t = 1000;
    let runs = 0;
    const th = createThrottle(() => runs++, 500, () => t);
    th.call();
    t += 100;
    th.call();
    expect(runs).toBe(1);
    t += 500;
    th.call();
    expect(runs).toBe(2);
    th.cancel();
    t += 10000;
    th.call();
    expect(runs).toBe(2);
  });
});

describe('withNoVideoStreamCopy', () => {
  it('adds or replaces AllowVideoStreamCopy', () => {
    expect(withNoVideoStreamCopy('/a/master.m3u8')).toBe('/a/master.m3u8?AllowVideoStreamCopy=false');
    expect(withNoVideoStreamCopy('/a/master.m3u8?X=1&AllowVideoStreamCopy=true&Y=2')).toBe('/a/master.m3u8?X=1&Y=2&AllowVideoStreamCopy=false');
  });

  it('is applied to transcode URLs only, not to direct streams', () => {
    const src: MediaSource = { ...base, SupportsDirectStream: true, DirectStreamUrl: '/Videos/x/stream.mp4?a=b', TranscodingUrl: '/v/master.m3u8?AllowVideoStreamCopy=true' };
    expect(selectPlayMethod(src, params)?.url).toBe('/Videos/x/stream.mp4?a=b');
    const { SupportsDirectStream, ...hlsOnly } = src;
    expect(SupportsDirectStream).toBe(true);
    expect(selectPlayMethod(hlsOnly, params)?.url).toBe('/v/master.m3u8?AllowVideoStreamCopy=false');
  });
});

describe('withMaxSize', () => {
  it('adds the size cap a transcode URL lacks and keeps what is there', () => {
    expect(withMaxSize('/v/master.m3u8?a=1', 720, 1280)).toBe('/v/master.m3u8?a=1&MaxHeight=720&MaxWidth=1280');
    expect(withMaxSize('/v/master.m3u8?maxHeight=480', 720, 1280)).toBe('/v/master.m3u8?maxHeight=480&MaxWidth=1280');
    expect(withMaxSize('/v/master.m3u8', 720, 1280)).toBe('/v/master.m3u8?MaxHeight=720&MaxWidth=1280');
  });
  it('leaves the URL alone without a cap', () => {
    expect(withMaxSize('/v/master.m3u8?a=1')).toBe('/v/master.m3u8?a=1');
  });
  it('is applied to a transcode selection', () => {
    const src: MediaSource = { Id: 'a', TranscodingUrl: '/v/master.m3u8?a=1', TranscodingSubProtocol: 'hls' };
    const sel = selectPlayMethod(src, { itemId: 'i', deviceId: 'd', maxHeight: 720, maxWidth: 1280 });
    expect(sel?.url).toContain('MaxHeight=720&MaxWidth=1280');
  });
});

describe('videoCopyAllowed', () => {
  it('allows copy for hls.js without a text subtitle', () => {
    expect(videoCopyAllowed({ nativeHls: false, textSubtitleOn: false })).toBe(true);
  });
  it('never allows copy with native HLS', () => {
    expect(videoCopyAllowed({ nativeHls: true, textSubtitleOn: false })).toBe(false);
    expect(videoCopyAllowed({ nativeHls: true, textSubtitleOn: true })).toBe(false);
  });
  it('does not allow copy while a text subtitle is on', () => {
    expect(videoCopyAllowed({ nativeHls: false, textSubtitleOn: true })).toBe(false);
  });
});
