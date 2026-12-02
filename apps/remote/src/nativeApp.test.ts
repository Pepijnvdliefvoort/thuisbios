// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { applyNativeAppClass, isAndroidApp, isNativeApp } from './nativeApp';

describe('isNativeApp', () => {
  it('matches the native app token', () => {
    expect(isNativeApp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 ThuisbiosApp/1.0')).toBe(true);
  });
  it('does not match browsers', () => {
    expect(isNativeApp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe(false);
    expect(isNativeApp('')).toBe(false);
  });
});

describe('isAndroidApp', () => {
  it('matches the native app on Android only', () => {
    const ua = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
    expect(isAndroidApp(`${ua} ThuisbiosApp`)).toBe(true);
    expect(isAndroidApp(ua)).toBe(false);
    expect(isAndroidApp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 ThuisbiosApp')).toBe(false);
  });
});

describe('applyNativeAppClass', () => {
  it('adds native-android only on Android', () => {
    const doc = document.implementation.createHTMLDocument('t');
    applyNativeAppClass(doc, true, true);
    expect(doc.documentElement.classList.contains('native-android')).toBe(true);
    const other = document.implementation.createHTMLDocument('t');
    applyNativeAppClass(other, true, false);
    expect(other.documentElement.classList.contains('native-android')).toBe(false);
  });
  const makeDoc = () => document.implementation.createHTMLDocument('t');
  it('adds the class when native', () => {
    const doc = makeDoc();
    applyNativeAppClass(doc, true);
    expect(doc.documentElement.classList.contains('native-app')).toBe(true);
  });
  it('does not add the class when not native', () => {
    const doc = makeDoc();
    applyNativeAppClass(doc, false);
    expect(doc.documentElement.classList.contains('native-app')).toBe(false);
  });
});
