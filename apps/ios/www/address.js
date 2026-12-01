// Pure helpers for the start page; also imported by the unit test.

/** Normalises what the user typed into a base URL, or returns null when it is not a usable address. */
export function normalizeAddress(input) {
  let value = String(input == null ? '' : input).trim();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname) return null;
  return url.href.replace(/\/+$/, '');
}
