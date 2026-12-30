import { loadStoredTheme, saveStoredTheme } from './storage';

/**
 * The visual themes, chosen per device. "night" is the default look (styles.css); the others
 * override its variables and restyle parts under html[data-theme="..."] (themes.css). `bg` and `accent` repeat that theme's --bg and --accent for
 * the browser's theme colour and the picker's swatch.
 */
export const THEMES = [
  { id: 'night', label: 'Night blue', bg: '#07101a', accent: '#2dd4bf' },
  { id: 'starlight', label: 'Starlight', bg: '#090d24', accent: '#2f6be6' },
  { id: 'violet', label: 'Violet', bg: '#0a0614', accent: '#7c4ae8' },
  { id: 'ocean', label: 'Ocean', bg: '#0f171e', accent: '#1aa7ec' },
  { id: 'graphite', label: 'Graphite', bg: '#0e0e10', accent: '#f5f5f7' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

export const DEFAULT_THEME: ThemeId = 'night';

/** A known theme id; anything else (missing, damaged, from a newer version) is the default. */
export function parseTheme(raw: string | null): ThemeId {
  const theme = THEMES.find((t) => t.id === raw);
  return theme ? theme.id : DEFAULT_THEME;
}

export const loadTheme = (): ThemeId => parseTheme(loadStoredTheme());

export const saveTheme = (id: ThemeId): void => saveStoredTheme(id === DEFAULT_THEME ? null : id);

/** Puts a theme on <html> (no attribute for the default) and updates <meta name="theme-color">. */
export function applyTheme(id: ThemeId, doc: Document = document): void {
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0];
  if (theme.id === DEFAULT_THEME) doc.documentElement.removeAttribute('data-theme');
  else doc.documentElement.setAttribute('data-theme', theme.id);
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.bg);
}
