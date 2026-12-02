/** The native app (iOS and Android: a web view shell around this app) adds this token to the user agent. */
const NATIVE_APP_TOKEN = 'ThuisbiosApp';

/** Whether this page runs inside the native app. Browsers and the home-screen app never match. */
export function isNativeApp(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return ua.includes(NATIVE_APP_TOKEN);
}

/** Whether the native app runs on Android (its web view user agent says so). */
export function isAndroidApp(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return isNativeApp(ua) && /Android/i.test(ua);
}

/** Marks the root element so CSS can tell the native app apart from the home-screen app (`native-android` on Android). Never throws. */
export function applyNativeAppClass(
  doc: Document = document,
  native: boolean = isNativeApp(),
  android: boolean = isAndroidApp(),
): void {
  try {
    if (native) doc.documentElement.classList.add('native-app');
    if (native && android) doc.documentElement.classList.add('native-android');
  } catch {
    // Styling hint only; ignore.
  }
}
