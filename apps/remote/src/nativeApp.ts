/** The native iOS app (a web view shell around this app) adds this token to the user agent. */
const NATIVE_APP_TOKEN = 'ThuisbiosApp';

/** Whether this page runs inside the native app. Browsers and the home-screen app never match. */
export function isNativeApp(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return ua.includes(NATIVE_APP_TOKEN);
}

/** Marks the root element so CSS can tell the native app apart from the home-screen app. Never throws. */
export function applyNativeAppClass(doc: Document = document, native: boolean = isNativeApp()): void {
  try {
    if (native) doc.documentElement.classList.add('native-app');
  } catch {
    // Styling hint only; ignore.
  }
}
