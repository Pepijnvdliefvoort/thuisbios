/**
 * Shared-element transition between a tapped card and the Details page, with the View Transitions API
 * (same document). The card art and the Details poster (phone) or hero (desktop) get the same
 * `view-transition-name` only while a transition runs, so the name is always unique. Without the API, or with
 * reduced motion, the update just runs and the screens keep their own fade (styles.css, "Screen transitions").
 */

/** The one name both ends share (styles.css styles `::view-transition-*(poster-hero)`). */
export const SHARED_NAME = 'poster-hero';
/** Set on <html> while a transition runs: the screens' own fade/rise animations are off then, so two never stack. */
export const ACTIVE_CLASS = 'vt-active';

/** The Details element that carries the shared name: phone poster (or its skeleton slot), desktop hero. */
const DETAILS_ART = '.details .poster, .details .skel-poster-slot, .details .details-hero';
const CARD_ART_MAX_AGE = 3000;

interface ViewTransitionLike {
  finished: Promise<unknown>;
}
type StartViewTransition = (update: () => Promise<void> | void) => ViewTransitionLike;

/** Forward and back animate when the browser can and the person did not ask for less motion. */
export const canAnimate = (supported: boolean, reducedMotion: boolean): boolean => supported && !reducedMotion;

/**
 * Whether a history pop animates. iOS animates a swipe-back itself (a snapshot of the page slides away), so a
 * second animation would double up; a pop cannot be told apart from the swipe, but one we start ourselves (the
 * on-screen Back button) can, so on iOS only those animate. Elsewhere (Android back button and gesture,
 * desktop) nothing animates natively and every pop does.
 */
export const shouldAnimateBack = (ios: boolean, viaButton: boolean): boolean => !ios || viaButton;

let lastCard: { el: HTMLElement; id: string; src: string; at: number } | null = null;

/** Remembers the tapped card art (the next `openDetails` shares it with the Details page). */
export function markCard(art: HTMLElement | null, id: string): void {
  if (!art) return;
  const img = art.querySelector('img');
  lastCard = { el: art, id, src: img ? img.currentSrc || img.src : '', at: Date.now() };
}

/** The image of the card just tapped for `id`, for the Details placeholder to show while the item loads. */
export function pendingArt(id: string): string {
  return lastCard && lastCard.id === id && Date.now() - lastCard.at < CARD_ART_MAX_AGE ? lastCard.src : '';
}

const supported = (): boolean => typeof document !== 'undefined' && typeof (document as unknown as { startViewTransition?: unknown }).startViewTransition === 'function';
const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** The visible card art for `id` that is on screen (a card that is scrolled away or hidden would fly in from nowhere). */
export function findCardArt(id: string): HTMLElement | null {
  const arts = document.querySelectorAll<HTMLElement>('[data-card-id]');
  for (let i = 0; i < arts.length; i++) {
    const el = arts[i];
    if (el.getAttribute('data-card-id') !== id || el.getClientRects().length === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth) return el;
  }
  return null;
}

/**
 * Runs `update` inside a view transition. `from` is the element that exists now, `to` finds its counterpart once
 * the update has rendered. Preact renders on a microtask, so the callback waits a tick before `to` is read.
 */
function run(update: () => void, from: HTMLElement | null, to: () => HTMLElement | null): void {
  if (!canAnimate(supported(), reduced())) return update();
  const html = document.documentElement;
  let named: HTMLElement | null = from;
  if (from) from.style.setProperty('view-transition-name', SHARED_NAME);
  const clear = () => {
    html.classList.remove(ACTIVE_CLASS);
    if (from) from.style.removeProperty('view-transition-name');
    if (named) named.style.removeProperty('view-transition-name');
  };
  html.classList.add(ACTIVE_CLASS);
  try {
    const start = (document as unknown as { startViewTransition: StartViewTransition }).startViewTransition.bind(document);
    const vt = start(async () => {
      update();
      // The old state is captured already: drop its name so only the new element carries it.
      if (from) from.style.removeProperty('view-transition-name');
      await tick();
      const dest = to();
      if (dest && dest !== from) {
        dest.style.setProperty('view-transition-name', SHARED_NAME);
        named = dest;
      }
    });
    void vt.finished.then(clear, clear);
  } catch (e) {
    clear();
    update();
  }
}

/** Opens Details: the tapped card art (if the tap came from a card) grows into the poster/hero. */
export function openDetails(update: () => void, id: string): void {
  const card = lastCard && lastCard.id === id && Date.now() - lastCard.at < CARD_ART_MAX_AGE ? lastCard.el : null;
  run(update, card && card.getClientRects().length > 0 ? card : null, () => document.querySelector<HTMLElement>(DETAILS_ART));
}

/** Leaves Details: the poster/hero shrinks back into its card when that card is on screen. */
export function closeDetails(update: () => void, id: string): void {
  run(update, document.querySelector<HTMLElement>(DETAILS_ART), () => findCardArt(id));
}
