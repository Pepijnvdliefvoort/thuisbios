import { decode } from 'blurhash';

/** Preview size in px. Blurhash is smooth, so a tiny canvas stretched by CSS looks the same and costs almost nothing. */
const SIZE = 16;
const cache = new Map<string, string>();

/** Blurred colour preview of a blurhash as a data URL, memoized per hash. '' when the hash is invalid or canvas is missing. */
export function blurhashUrl(hash: string): string {
  if (!hash) return '';
  const hit = cache.get(hash);
  if (hit !== undefined) return hit;
  let url = '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const image = ctx.createImageData(SIZE, SIZE);
      image.data.set(decode(hash, SIZE, SIZE));
      ctx.putImageData(image, 0, 0);
      url = canvas.toDataURL();
    }
  } catch {
    url = ''; // an invalid hash throws; keep the plain placeholder
  }
  cache.set(hash, url);
  return url;
}
