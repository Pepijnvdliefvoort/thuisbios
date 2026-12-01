import { Icon } from './Icon';
import { RequestPoster } from './RequestPoster';
import { typeLabel, type Suggestion } from '../requests';

/** Identifies a suggestion in the list (TMDB id when it has one). */
export const suggestionKey = (s: Suggestion): string => `${s.type}:${s.tmdbId || `${s.title}:${s.year ?? ''}`}`;

/** Titles found by the lookup that are not in the library, each with a Request button. */
export function SuggestionList({
  items,
  stateOf,
  busyKey,
  onRequest,
  canWithdraw,
  onWithdraw,
}: {
  items: Suggestion[];
  /** 'requested' shows the (withdrawable) Requested button, 'added' a disabled Coming soon, 'none' the Request button. */
  stateOf: (s: Suggestion) => 'requested' | 'added' | 'none';
  busyKey: string | null;
  onRequest: (s: Suggestion) => void;
  /** Whether the current user's open request for this suggestion can be withdrawn. */
  canWithdraw?: (s: Suggestion) => boolean;
  onWithdraw?: (s: Suggestion) => void;
}) {
  return (
    <ul class="suggest-list">
      {items.map((s) => {
        const key = suggestionKey(s);
        const state = stateOf(s);
        const done = state === 'requested';
        const sub = [s.year ? String(s.year) : '', typeLabel(s.type)].filter(Boolean).join(' · ');
        return (
          <li key={key} class="rs-row suggest-row">
            <RequestPoster url={s.posterUrl} />
            <span class="rs-text">
              <span class="rs-name">{s.title}</span>
              <span class="rs-sub">{sub}</span>
            </span>
            {done && onWithdraw && canWithdraw && canWithdraw(s) ? (
              <button
                type="button"
                class="req-btn requested withdrawable"
                disabled={busyKey === key}
                aria-label="Requested. Press to withdraw"
                title="Withdraw request"
                onClick={() => onWithdraw(s)}
              >
                {busyKey === key ? (
                  'Withdrawing...'
                ) : (
                  <>
                    <Icon name="check" size={16} /> <span class="req-label-on">Requested</span>
                    <span class="req-label-hover">Withdraw</span>
                    <span class="req-x">
                      <Icon name="close" size={14} />
                    </span>
                  </>
                )}
              </button>
            ) : state === 'added' ? (
              <button type="button" class="req-btn requested" disabled>
                <Icon name="timer" size={16} /> Coming soon
              </button>
            ) : done ? (
              <button type="button" class="req-btn requested" disabled>
                <Icon name="check" size={16} /> Requested
              </button>
            ) : (
              <button type="button" class="req-btn primary" disabled={busyKey === key} onClick={() => onRequest(s)}>
                {busyKey === key ? 'Sending...' : 'Request'}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
