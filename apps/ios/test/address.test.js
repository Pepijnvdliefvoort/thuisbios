import { describe, expect, it } from 'vitest';
import { normalizeAddress } from '../www/address.js';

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
