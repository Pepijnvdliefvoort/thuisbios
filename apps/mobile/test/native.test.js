import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('ThuisbiosPlayer plugin (iOS)', () => {
  const swift = read('../ios/App/App/CapacitorView.swift');
  it('is registered in the bridge view controller', () => {
    expect(swift).toContain('bridge?.registerPluginInstance(ThuisbiosPlayerPlugin())');
  });
  it('uses the js name the web app calls', () => {
    expect(swift).toContain('public let jsName = "ThuisbiosPlayer"');
  });
  it('exports every method it implements', () => {
    for (const name of ['lockOrientation', 'unlockOrientation', 'getBrightness', 'setBrightness', 'restoreBrightness']) {
      expect(swift).toContain(`CAPPluginMethod(name: "${name}"`);
      expect(swift).toContain(`@objc public func ${name}(_ call: CAPPluginCall)`);
    }
  });
  it('allows both landscape sides', () => {
    expect(swift).toContain('UIInterfaceOrientation.landscapeLeft.rawValue, UIInterfaceOrientation.landscapeRight.rawValue');
  });
});

describe('ThuisbiosPlayer plugin (Android)', () => {
  const java = read('../android/app/src/main/java/nl/thuisbios/app/ThuisbiosPlayerPlugin.java');
  const main = read('../android/app/src/main/java/nl/thuisbios/app/MainActivity.java');
  it('has the name the web app calls', () => {
    expect(java).toContain('@CapacitorPlugin(name = "ThuisbiosPlayer")');
  });
  it('exposes every method', () => {
    for (const name of ['lockOrientation', 'unlockOrientation', 'getBrightness', 'setBrightness', 'restoreBrightness']) {
      expect(java).toMatch(new RegExp(`@PluginMethod\\s+public void ${name}\\(`));
    }
  });
  it('is registered before super.onCreate', () => {
    const register = main.indexOf('registerPlugin(ThuisbiosPlayerPlugin.class);');
    expect(register).toBeGreaterThan(-1);
    expect(register).toBeLessThan(main.indexOf('super.onCreate('));
  });
  it('locks sensor landscape (both sides)', () => {
    expect(java).toContain('SCREEN_ORIENTATION_SENSOR_LANDSCAPE');
  });
  it('has picture-in-picture methods and the pipChange event', () => {
    for (const name of ['isPipSupported', 'setPip', 'enterPip']) {
      expect(java).toMatch(new RegExp(`@PluginMethod\\s+public void ${name}\\(`));
    }
    expect(java).toContain('notifyListeners("pipChange"');
  });
  it('floats the activity: auto enter on Android 12+, leave hint before, close detected', () => {
    expect(main).toContain('setAutoEnterEnabled(pipActive)');
    expect(main).toContain('setSeamlessResizeEnabled(false)');
    expect(main).toContain('protected void onUserLeaveHint()');
    expect(main).toContain('public void onPictureInPictureModeChanged(boolean isInPictureInPictureMode, Configuration newConfig)');
    expect(main).toContain('super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)');
    expect(main).toContain('public void onStop()');
    expect(main).toContain('FEATURE_PICTURE_IN_PICTURE');
  });
  it('declares picture-in-picture and keeps the configChanges that avoid a restart', () => {
    const manifest = read('../android/app/src/main/AndroidManifest.xml');
    expect(manifest).toContain('android:supportsPictureInPicture="true"');
    for (const c of ['screenSize', 'smallestScreenSize', 'screenLayout', 'orientation']) {
      expect(manifest).toMatch(new RegExp(`android:configChanges="[^"]*\\b${c}\\b`));
    }
  });
});
