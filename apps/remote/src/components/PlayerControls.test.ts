// @vitest-environment jsdom
import { h, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlayerControls } from './PlayerControls';

const noop = () => undefined;
const props = {
  eyebrow: '',
  title: 'Film',
  visible: true,
  paused: false,
  buffering: false,
  position: 0,
  duration: 100,
  buffered: 0,
  rotated: false,
  tracks: [],
  selected: -1,
  audioTracks: [],
  audioSelected: null,
  qualityOptions: [],
  qualitySelected: 'auto' as const,
  onBack: noop,
  onTogglePlay: noop,
  onSkip: noop,
  onSeek: noop,
  onSelectSubtitle: noop,
  onSelectAudio: noop,
  onSelectQuality: noop,
  onBusy: noop,
  onInteract: noop,
};

afterEach(() => vi.restoreAllMocks());

function mount(extra: Record<string, unknown>): HTMLElement {
  const root = document.createElement('div');
  document.body.appendChild(root);
  render(h(PlayerControls, { ...props, ...extra } as never), root);
  return root;
}

describe('PlayerControls picture-in-picture button', () => {
  it('is absent without the pip control (browser, home-screen app)', () => {
    expect(mount({}).querySelector('[aria-label="Picture in picture"]')).toBeNull();
  });
  it('is present and calls onToggle with it (native app), in the phone and the portrait layout', () => {
    for (const extra of [{}, { uprightLayout: true }]) {
      const onToggle = vi.fn();
      const btn = mount({ ...extra, pip: { onToggle } }).querySelector('[aria-label="Picture in picture"]') as HTMLButtonElement;
      expect(btn).not.toBeNull();
      btn.click();
      expect(onToggle).toHaveBeenCalledTimes(1);
    }
  });
});
