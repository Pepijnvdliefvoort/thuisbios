// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyTheme, loadTheme, parseTheme, saveTheme, THEMES } from './theme';

const KEY = 'thuisbios.remote.theme';
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.head.innerHTML = '<meta name="theme-color" content="#07101a">';
  });

  const themeColor = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

  it('falls back to night for a missing or unknown value', () => {
    expect(parseTheme(null)).toBe('night');
    expect(parseTheme('')).toBe('night');
    expect(parseTheme('neon')).toBe('night');
    expect(parseTheme('ocean')).toBe('ocean');
    expect(loadTheme()).toBe('night');
    localStorage.setItem(KEY, 'neon');
    expect(loadTheme()).toBe('night');
  });

  it('remembers the choice and stores nothing for the default', () => {
    saveTheme('violet');
    expect(loadTheme()).toBe('violet');
    saveTheme('night');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(loadTheme()).toBe('night');
  });

  it('sets data-theme and the theme colour, and clears them for night', () => {
    applyTheme('graphite');
    expect(document.documentElement.getAttribute('data-theme')).toBe('graphite');
    expect(themeColor()).toBe('#0e0e10');
    applyTheme('night');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(themeColor()).toBe('#07101a');
  });

  it('matches the colours in the stylesheets', () => {
    const css = ['styles.css', 'themes.css'].map((f) => readFileSync(resolve(__dirname, f), 'utf8')).join('\n');
    for (const t of THEMES) {
      const selector = t.id === 'night' ? ':root {' : `html[data-theme="${t.id}"] {`;
      const start = css.indexOf(selector);
      expect(start, t.id).toBeGreaterThanOrEqual(0);
      const block = css.slice(start, css.indexOf('\n}', start));
      expect(block, t.id).toContain(`--bg: ${t.bg};`);
      expect(block, t.id).toContain(`--accent: ${t.accent};`);
      expect(block, t.id).toContain(`--bg-rgb: ${rgb(t.bg)};`);
      expect(block, t.id).toContain(`--accent-rgb: ${rgb(t.accent)};`);
    }
  });
});
