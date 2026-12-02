// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { applyNativeAppClass, isNativeApp } from './nativeApp';

describe('isNativeApp', () => {
  it('matches the native app token', () => {
    expect(isNativeApp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 ThuisbiosApp/1.0')).toBe(true);
  });
  it('does not match browsers', () => {
    expect(isNativeApp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe(false);
    expect(isNativeApp('')).toBe(false);
  });
});

describe('applyNativeAppClass', () => {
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
