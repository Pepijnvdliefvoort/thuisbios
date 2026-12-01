export interface PlayerLayoutInput {
  /** The viewport is taller than wide. */
  portrait: boolean;
  /** The primary pointer is a finger. */
  coarse: boolean;
  /** A mouse or trackpad drives the page. */
  mouse: boolean;
  /** The phone's "play upright" choice. */
  upright: boolean;
}

export interface PlayerLayout {
  /** The stage is turned 90° with CSS (phone held upright, landscape playback). */
  rotated: boolean;
  /** The portrait layout is shown: the video on top, the information and controls below it. */
  uprightLayout: boolean;
  /** The phone can switch between landscape and portrait playback (touch, no mouse). */
  canChoose: boolean;
}

/**
 * How the player is laid out. A mouse never changes: the stage turns only on a touch device held upright.
 * With the portrait choice on, the stage is never turned; it shows the portrait layout while the viewport is
 * portrait and the normal landscape layout while the phone is physically turned sideways.
 */
export function playerLayout({ portrait, coarse, mouse, upright }: PlayerLayoutInput): PlayerLayout {
  const canChoose = coarse && !mouse;
  const on = canChoose && upright;
  return { rotated: on ? false : portrait && coarse, uprightLayout: on && portrait, canChoose };
}
