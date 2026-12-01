import { useState } from 'preact/hooks';

let nextId = 0;

/** The Thuisbios mark: a clapperboard with a teal-to-blue gradient. Decorative; the parent supplies the accessible name. */
export function Logo({ size = 32 }: { size?: number }) {
  // Unique ids per instance so gradients and masks never collide when two logos are in the DOM.
  const [id] = useState(() => 'logo' + nextId++);
  const g = id + 'g';
  const m = id + 'm';
  return (
    <svg class="logo" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#5eead4" />
          <stop offset="1" stop-color="#38bdf8" />
        </linearGradient>
        <mask id={m}>
          <rect x="-10" y="-10" width="84" height="84" fill="#fff" />
          <polygon points="15.28,26.2 20.78,14.2 25.62,14.2 20.12,26.2" fill="#000" />
          <polygon points="27.6,26.2 33.1,14.2 37.94,14.2 32.44,26.2" fill="#000" />
          <polygon points="39.92,26.2 45.42,14.2 50.26,14.2 44.76,26.2" fill="#000" />
        </mask>
      </defs>
      <rect x="10" y="27" width="44" height="27" rx="4.3" fill={`url(#${g})`} />
      <g transform="rotate(-14 10 25.2)">
        <rect x="10" y="15.2" width="44" height="10" rx="2.5" fill={`url(#${g})`} mask={`url(#${m})`} />
      </g>
    </svg>
  );
}
