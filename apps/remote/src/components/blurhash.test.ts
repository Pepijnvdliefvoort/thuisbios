import { describe, expect, it } from 'vitest';
import { blurhashUrl } from './blurhash';

describe('blurhashUrl', () => {
  it('is empty for no hash and for an invalid hash', () => {
    expect(blurhashUrl('')).toBe('');
    expect(blurhashUrl('not a hash')).toBe('');
  });
});
