import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context';
import { initialOf, serverHost } from '../accountMenu';
import { LONG_PRESS_MS, movedTooFar, type Point } from '../longPress';
import { Avatar, ConfirmButton, MenuButton, MenuSheet } from './MenuSheet';

/**
 * Header avatar that opens the Account sheet: who is signed in, on which server, and Sign out.
 * Holding the avatar shows or hides the private library on this device. There is no visible switch,
 * so the menu does not tell anyone the library exists; the avatar only pulses briefly.
 */
export function AccountButton({ onSignOut }: { onSignOut: () => void }) {
  const { session, requests, openRequests, privacy } = useApp();
  const pending = requests.isAdmin ? requests.badge : 0;
  const [open, setOpen] = useState(false);
  const [pulse, setPulse] = useState(false);
  const hold = useRef<{ start: Point; timer: ReturnType<typeof setTimeout> } | null>(null);
  // True after a hold fired, so the click that follows the release does not open the sheet.
  const fired = useRef(false);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const letter = initialOf(session.userName);
  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };
  useEffect(
    () => () => {
      cancelHold();
      clearTimeout(pulseTimer.current);
    },
    [],
  );
  const onPointerDown = (e: PointerEvent) => {
    fired.current = false;
    cancelHold();
    if (!privacy.hasPrivate || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const timer = setTimeout(() => {
      hold.current = null;
      fired.current = true;
      privacy.setShowPrivate(!privacy.showPrivate);
      try {
        navigator.vibrate?.(15);
      } catch {
        // Not supported (iOS): the pulse is the only feedback.
      }
      setPulse(true);
      clearTimeout(pulseTimer.current);
      pulseTimer.current = setTimeout(() => setPulse(false), 320);
    }, LONG_PRESS_MS);
    hold.current = { start: { x: e.clientX, y: e.clientY }, timer };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (hold.current && movedTooFar(hold.current.start, { x: e.clientX, y: e.clientY })) cancelHold();
  };
  return (
    <>
      <button
        type="button"
        class={pulse ? 'account-btn pulse' : 'account-btn'}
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
        {pending > 0 ? <span class="badge">{pending > 99 ? '99+' : pending}</span> : null}
      </button>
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
