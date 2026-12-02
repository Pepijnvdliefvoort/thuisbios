import { isNativeApp } from './nativeApp';

/** Whether the document has been scrolled away from the top (the page is a fixed frame and must never move). */
export function documentScrolled(w: Pick<Window, 'scrollX' | 'scrollY'>): boolean {
  return w.scrollY !== 0 || w.scrollX !== 0;
}

/**
 * Native app: keeps the web view's own document from scrolling. Only .scroller scrolls; a document that moves slides the
 * fixed layout under the status bar. Returns a function that removes the listener (a no-op outside the native app).
 */
export function lockDocumentScroll(w: Window = window, native: boolean = isNativeApp()): () => void {
  if (!native) return () => undefined;
  const reset = () => {
    if (documentScrolled(w)) w.scrollTo(0, 0);
  };
  w.addEventListener('scroll', reset, { passive: true });
  reset();
  return () => w.removeEventListener('scroll', reset);
}
