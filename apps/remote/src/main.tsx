import { render } from 'preact';
import { App } from './app';
import { applyIosGlass } from './iosGlass';
import { applyNativeAppClass } from './nativeApp';
import { lockDocumentScroll } from './nativeScroll';
import { trackViewportHeight } from './viewport';
import { applyTheme, loadTheme } from './theme';
import './styles.css';
import './themes.css';

applyIosGlass();
applyTheme(loadTheme());
applyNativeAppClass();
trackViewportHeight();
lockDocumentScroll();

// Keeps a copy of the app on the phone so it opens without a network. Failure is silent: the app works without it.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    } catch (e) {
      // Registration unavailable (private mode, blocked): carry on without offline start.
    }
  });
}

render(<App />, document.getElementById('app') as HTMLElement);
