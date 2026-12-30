import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context';
import { initialOf, serverHost } from '../accountMenu';
import { hapticTap } from '../haptics';
import { LONG_PRESS_MS, movedTooFar, type Point } from '../longPress';
import { Avatar, ConfirmButton, MenuButton, MenuSheet } from './MenuSheet';
import { ThemePicker } from './ThemePicker';

const WAVE_MS = 600;

/**
 * Header avatar that opens the Account sheet: who is signed in, on which server, the theme and Sign out.
 * Holding the avatar shows or hides the private library on this device. There is no visible switch,
 * so the menu does not tell anyone the library exists. Feedback is visible around a fingertip: a ring fills around
 * the avatar while the hold runs, and a wave leaves the avatar when it fires (outward = shown, inward = hidden).
 * A glow along the screen edges (PrivateGlow) stays on while the library is shown.
 */
export function AccountButton({ onSignOut }: { onSignOut: () => void }) {
  const { session, requests, openRequests, privacy } = useApp();
  const pending = requests.isAdmin ? requests.badge : 0;
  const [open, setOpen] = useState(false);
  const [holding, setHolding] = useState(false);
  const [wave, setWave] = useState<{ x: number; y: number; on: boolean; id: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const hold = useRef<{ start: Point; timer: ReturnType<typeof setTimeout> } | null>(null);
  // True after a hold fired, so the click that follows the release does not open the sheet.
  const fired = useRef(false);
  const waveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const letter = initialOf(session.userName);
  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
    setHolding(false);
  };
  useEffect(
    () => () => {
      cancelHold();
      clearTimeout(waveTimer.current);
    },
    [],
  );
  const onPointerDown = (e: PointerEvent) => {
    fired.current = false;
    cancelHold();
    if (!privacy.hasPrivate || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const timer = setTimeout(() => {
      hold.current = null;
      setHolding(false);
      fired.current = true;
      const on = !privacy.showPrivate;
      privacy.setShowPrivate(on);
      // iPhone and Android app: a native tap. Browser: vibrate where it exists (not iOS).
      hapticTap();
      // Fixed position: the scroller around the header clips anything that grows past it.
      const r = btn.current?.getBoundingClientRect();
      if (r) setWave({ x: r.left + r.width / 2, y: r.top + r.height / 2, on, id: Date.now() });
      clearTimeout(waveTimer.current);
      waveTimer.current = setTimeout(() => setWave(null), WAVE_MS + 100);
    }, LONG_PRESS_MS);
    hold.current = { start: { x: e.clientX, y: e.clientY }, timer };
    setHolding(true);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (hold.current && movedTooFar(hold.current.start, { x: e.clientX, y: e.clientY })) cancelHold();
  };
  return (
    <>
      <button
        type="button"
        ref={btn}
        class="account-btn"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (fired.current) {
            fired.current = false;
            return;
          }
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-label={pending > 0 ? `Account, ${pending} open requests` : 'Account'}
      >
        {letter}
        {holding ? (
          <svg class="hold-ring" viewBox="0 0 52 52" aria-hidden="true">
            <circle cx="26" cy="26" r="24" style={{ animationDuration: `${LONG_PRESS_MS}ms` }} />
          </svg>
        ) : null}
        {pending > 0 ? <span class="badge">{pending > 99 ? '99+' : pending}</span> : null}
      </button>
      {wave ? (
        <span
          key={wave.id}
          class={wave.on ? 'private-wave on' : 'private-wave off'}
          style={{ left: `${wave.x}px`, top: `${wave.y}px`, animationDuration: `${WAVE_MS}ms` }}
          aria-hidden="true"
        />
      ) : null}
      {open ? (
        <MenuSheet label="Account" onClose={() => setOpen(false)}>
          <div class="sheet-head">
            <Avatar letter={letter} size={56} />
            <div class="sheet-head-text">
              <strong>{session.userName}</strong>
              <span>{serverHost(session.serverUrl)}</span>
            </div>
          </div>
          <div class="sheet-divider" />
          {requests.isAdmin ? (
            <MenuButton
              label="Requests"
              icon="request"
              count={requests.badge}
              onClick={() => {
                setOpen(false);
                openRequests();
              }}
            />
          ) : null}
          <ThemePicker />
          <ConfirmButton
            label="Sign out"
            icon="signout"
            onConfirm={() => {
              setOpen(false);
              onSignOut();
            }}
          />
          <p class="sheet-version">Thuisbios v{__APP_VERSION__}</p>
        </MenuSheet>
      ) : null}
    </>
  );
}
