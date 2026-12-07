import { useApp } from '../context';

/** Glow along the left, right and bottom screen edges while the private library is shown. Hidden under the full screen Player. */
export function PrivateGlow({ hidden }: { hidden: boolean }) {
  const { privacy } = useApp();
  const on = privacy.showPrivate && privacy.hasPrivate && !hidden;
  return <div class={on ? 'private-glow on' : 'private-glow'} aria-hidden="true" />;
}
