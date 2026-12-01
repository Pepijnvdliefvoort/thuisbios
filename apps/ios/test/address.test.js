import { describe, expect, it } from 'vitest';
import { looksLikeJellyfin, normalizeAddress } from '../www/address.js';

describe('normalizeAddress', () => {
  it('adds https and strips the trailing slash', () => {
    expect(normalizeAddress('  server.tailnet.ts.net/ ')).toBe('https://server.tailnet.ts.net');
  });
  it('keeps http for LAN addresses with a port', () => {
    expect(normalizeAddress('http://192.168.1.20:4174/')).toBe('http://192.168.1.20:4174');
  });
  it('keeps a path prefix', () => {
    expect(normalizeAddress('https://example.com/thuisbios//')).toBe('https://example.com/thuisbios');
  });
  it('rejects empty and non-web input', () => {
    expect(normalizeAddress('')).toBeNull();
    expect(normalizeAddress('   ')).toBeNull();
    expect(normalizeAddress('ftp://host')).toBeNull();
    expect(normalizeAddress('https://')).toBeNull();
  });
});

describe('looksLikeJellyfin', () => {
  it('flags Jellyfin ports', () => {
    expect(looksLikeJellyfin('https://host:8920')).toBe(true);
    expect(looksLikeJellyfin('http://192.168.1.20:8096')).toBe(true);
  });
  it('accepts other addresses', () => {
    expect(looksLikeJellyfin('https://host')).toBe(false);
    expect(looksLikeJellyfin('http://192.168.1.20:4174')).toBe(false);
    expect(looksLikeJellyfin('not a url')).toBe(false);
  });
});
