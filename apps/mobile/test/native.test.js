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

describe('Capacitor bridge in the server page (Android)', () => {
  const dir = '../android/app/src/main/java/nl/thuisbios/app/';
  const java = read(`${dir}ThuisbiosPlayerPlugin.java`);
  const main = read(`${dir}MainActivity.java`);
  const proguard = read('../android/app/proguard-rules.pro');
  const start = read('../www/start.js');
  it('has a trustServer plugin method that saves the origin and asks the activity to inject', () => {
    expect(java).toMatch(/@PluginMethod\s+public void trustServer\(/);
    expect(java).toContain('MainActivity.KEY_SERVER_ORIGIN');
    expect(java).toContain('injectBridgeInto(origin)');
    expect(java).toContain('equals("localhost")');
  });
  it('registers the bridge script for the server origin via reflection', () => {
    expect(main).toContain('void injectBridgeInto(String origin)');
    expect(main).toContain('WebViewCompat.addDocumentStartJavaScript(');
    expect(main).toContain('WebViewFeature.DOCUMENT_START_SCRIPT');
    expect(main).toContain('Bridge.class.getDeclaredMethod("getJSInjector")');
    expect(main).toContain('"getScriptString"');
  });
  it('re-applies the saved origin in onCreate', () => {
    const create = main.indexOf('protected void onCreate');
    const reuse = main.indexOf('injectBridgeInto(saved)');
    expect(reuse).toBeGreaterThan(main.indexOf('super.onCreate(', create));
  });
  it('keeps the reflected members in release builds and depends on androidx.webkit', () => {
    expect(proguard).toContain('-keep class com.getcapacitor.Bridge { private com.getcapacitor.JSInjector getJSInjector(); }');
    expect(proguard).toContain('-keep class com.getcapacitor.JSInjector { public java.lang.String getScriptString(); }');
    expect(read('../android/app/build.gradle')).toContain('androidx.webkit:webkit:$androidxWebkitVersion');
  });
  it('start page calls trustServer before redirecting, on Android only', () => {
    expect(start).toContain("getPlatform?.() === 'android'");
    expect(start).toContain('plugin.trustServer({ url })');
    expect(start.indexOf('await trustServer(url);')).toBeLessThan(start.indexOf('location.replace(url);'));
    expect(start.match(/location\.replace\(/g)).toHaveLength(1);
  });
});

describe('ThuisbiosMedia plugin and service (Android)', () => {
  const dir = '../android/app/src/main/java/nl/thuisbios/app/';
  const plugin = read(`${dir}ThuisbiosMediaPlugin.java`);
  const service = read(`${dir}MediaPlaybackService.java`);
  const main = read(`${dir}MainActivity.java`);
  const manifest = read('../android/app/src/main/AndroidManifest.xml');
  it('has the name the web app calls and every method', () => {
    expect(plugin).toContain('@CapacitorPlugin(name = "ThuisbiosMedia")');
    for (const name of ['isAvailable', 'update', 'clear']) {
      expect(plugin).toMatch(new RegExp(`@PluginMethod\\s+public void ${name}\\(`));
    }
    expect(plugin).toContain('notifyListeners("mediaAction", data)');
  });
  it('is registered before super.onCreate', () => {
    const register = main.indexOf('registerPlugin(ThuisbiosMediaPlugin.class);');
    expect(register).toBeGreaterThan(-1);
    expect(register).toBeLessThan(main.indexOf('super.onCreate('));
  });
  it('declares the service as a non-exported media playback service with its permissions', () => {
    expect(manifest).toMatch(/<service[^>]*android:name="\.MediaPlaybackService"/);
    expect(manifest).toMatch(/<service[^>]*android:exported="false"/);
    expect(manifest).toMatch(/<service[^>]*android:foregroundServiceType="mediaPlayback"/);
    for (const p of ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PLAYBACK', 'WAKE_LOCK']) {
      expect(manifest).toContain(`android.permission.${p}`);
    }
  });
  it('depends on androidx.media', () => {
    expect(read('../android/app/build.gradle')).toContain('androidx.media:media:$androidxMediaVersion');
    expect(read('../android/variables.gradle')).toMatch(/androidxMediaVersion = '1\.7\.\d+'/);
  });
  it('runs a media session with a media-style notification in the foreground', () => {
    expect(service).toContain('new MediaSessionCompat(');
    expect(service).toContain('MediaStyle');
    expect(service).toContain('FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK');
    expect(service).toContain('STOP_FOREGROUND_DETACH');
    expect(service).toContain('IMPORTANCE_LOW');
    expect(service).toContain('PendingIntent.FLAG_IMMUTABLE');
  });
  it('always calls startForeground for a foreground start, and stops if it is refused', () => {
    expect(service).toContain('EXTRA_FOREGROUND_START, true');
    expect(service).toContain('getBooleanExtra(EXTRA_FOREGROUND_START, false)');
    expect(service).toContain('foregroundOwed = true');
    expect(service).toContain('if (foregroundOwed) {');
    const start = service.indexOf('public int onStartCommand');
    expect(service.indexOf('tryStartForeground(', start)).toBeGreaterThan(start);
    expect(service.indexOf('tryStartForeground(', start)).toBeLessThan(service.indexOf('apply(next)', start));
    expect(service).toMatch(/if \(!foreground && !tryStartForeground\([^\n]*\) \{[\s\S]*?stopSelf\(\);/);
  });
  it('only holds the locks in the foreground, and the wake lock with a timeout', () => {
    expect(service).toContain('if (foreground) acquireLocks();');
    expect(service).toContain('wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS)');
  });
  it('forwards every action to the web app', () => {
    for (const a of ['play', 'pause', 'seekby', 'seekto', 'previous', 'next']) {
      expect(service).toContain(`dispatch("${a}"`);
    }
  });
});
