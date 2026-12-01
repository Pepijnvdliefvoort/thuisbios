import { useEffect, useRef, useState } from 'preact/hooks';
import type { AudioTrack } from '../jellyfin/audio';
import { chapterAt, markerFractions, type Chapter } from '../jellyfin/chapters';
import type { QualityId, QualityOption } from '../jellyfin/quality';
import { formatClock } from '../jellyfin/format';
import type { SubtitleTrack } from '../jellyfin/subtitles';
import { scrubFraction } from '../scrub';
import { Icon } from './Icon';
import { Img } from './Img';
import { ScrubPreview, type ScrubSource } from './ScrubPreview';

/** Extras for a mouse: volume, fullscreen and hover time on the scrub bar. Absent on a phone. */
export interface DesktopControls {
  /** 0 to 1. */
  volume: number;
  muted: boolean;
  fullscreen: boolean;
  canFullscreen: boolean;
  onVolume(volume: number): void;
  onToggleMute(): void;
  onToggleFullscreen(): void;
}

/** The picture-in-picture button; only passed where the video can float (the native app). */
export interface PipControl {
  onToggle(): void;
}

/** Previous and next episode buttons; only passed for episodes. A missing neighbour (first or last episode) disables its button. */
export interface EpisodeNav {
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious(): void;
  onNext(): void;
}

interface Props {
  eyebrow: string;
  title: string;
  visible: boolean;
  paused: boolean;
  buffering: boolean;
  /** Seconds. */
  position: number;
  duration: number;
  buffered: number;
  /** The stage is turned 90° clockwise (phone held upright), so the scrub bar runs top to bottom on screen. */
  rotated: boolean;
  tracks: SubtitleTrack[];
  /** Index into `tracks`, -1 for Off. */
  selected: number;
  /** Audio streams of the item; the Audio section of the menu only shows with 2 or more. */
  audioTracks: AudioTrack[];
  /** Jellyfin stream index of the audio playing; null when unknown. */
  audioSelected: number | null;
  /** Picture quality choices (Auto first); the Quality menu (cog button) only shows with 2 or more. */
  qualityOptions: QualityOption[];
  qualitySelected: QualityId;
  onBack(): void;
  onTogglePlay(): void;
  onSkip(seconds: number): void;
  onSeek(seconds: number): void;
  onSelectSubtitle(index: number): void;
  onSelectAudio(index: number): void;
  onSelectQuality(id: QualityId): void;
  /** Reports whether the user is busy with the bar or one of the menus, which keeps the controls up. */
  onBusy(busy: boolean): void;
  /** Any touch on the controls, so the hide timer restarts. */
  onInteract(): void;
  desktop?: DesktopControls;
  episodeNav?: EpisodeNav;
  pip?: PipControl;
  /** Watch together: shows the "Together · N" pill in the top bar; `onOpen` opens the group sheet. */
  together?: { count: number; onOpen(): void };
  /** Preview frames for the scrub bar (server tile sheets); absent offline or when the server has none. */
  scrubSource?: ScrubSource | null;
  /** Chapters of the item (2 or more, else empty): markers on the bar, the name in the tooltip and a list to jump to. */
  chapters?: Chapter[];
  /** Phone only: the portrait / landscape switch. `upright` is the current choice; absent on desktop. */
  orientation?: { upright: boolean; onToggle(): void };
  /** Show the portrait layout (the video is on top, these controls fill the rest of the screen and stay visible). */
  uprightLayout?: boolean;
  /** The item's description, shown under the title in the portrait layout. */
  overview?: string;
}

/** Streaming-style overlay: top bar, centre buttons and a bottom bar with the scrub bar, the audio and subtitle menu and the quality menu. */
export function PlayerControls(p: Props) {
  // Which menu is open; only one at a time.
  const [open, setOpen] = useState<'cc' | 'quality' | 'chapters' | null>(null);
  // While dragging: the time under the finger. The video only seeks on release.
  const [preview, setPreview] = useState<number | null>(null);
  // Mouse: the fraction of the bar under the pointer, for the time tooltip.
  const [hover, setHover] = useState<number | null>(null);
  // Mouse: a brief play icon in the middle when playback resumes.
  const [pulse, setPulse] = useState(false);
  const wasPaused = useRef(p.paused);
  const scrubEl = useRef<HTMLDivElement>(null);
  const rootEl = useRef<HTMLDivElement>(null);
  const d = p.desktop;
  const nav = p.episodeNav;
  const pip = p.pip ? (
    <button type="button" class="pc-btn pc-pip" onClick={p.pip.onToggle} aria-label="Picture in picture">
      <Icon name="pip" size={d ? 26 : 24} />
    </button>
  ) : null;
  const chapters = p.chapters && p.chapters.length >= 2 ? p.chapters : [];
  const chapterPanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!d) return;
    const resumed = wasPaused.current && !p.paused;
    wasPaused.current = p.paused;
    if (!resumed) return;
    setPulse(true);
    const t = window.setTimeout(() => setPulse(false), 600);
    return () => window.clearTimeout(t);
  }, [p.paused, !!d]);

  const total = p.duration > 0 && isFinite(p.duration) ? p.duration : 0;
  const shown = preview !== null ? preview : p.position;
  const marks = markerFractions(chapters, total);
  const currentChapter = chapterAt(chapters, p.position);
  // Ticks are a layer of their own over the track (the track clips its fill), taller than the track and light with a
  // dark edge, so they read on the played (accent) and the unplayed part alike, also on a small phone screen.
  const markers =
    marks.length > 0 ? (
      <div class="pc-marks" aria-hidden="true">
        {marks.map((f, i) => (
          <i key={i} class="pc-mark" style={{ left: `${f * 100}%` }} />
        ))}
      </div>
    ) : null;
  const pct = (seconds: number): string => `${total > 0 ? Math.max(0, Math.min(100, (seconds / total) * 100)) : 0}%`;

  const fractionOf = (e: PointerEvent): number =>
    scrubFraction(e.clientX, e.clientY, (e.currentTarget as HTMLElement).getBoundingClientRect(), p.rotated);
  const onDown = (e: PointerEvent) => {
    if (!(total > 0)) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setPreview(fractionOf(e) * total);
    p.onBusy(true);
  };
  const onMove = (e: PointerEvent) => {
    if (d && e.pointerType === 'mouse') setHover(fractionOf(e));
    if (preview !== null) setPreview(fractionOf(e) * total);
  };
  const onUp = (e: PointerEvent) => {
    if (preview === null) return;
    p.onSeek(fractionOf(e) * total);
    setPreview(null);
    p.onBusy(open !== null);
  };
  const onCancel = () => {
    setPreview(null);
    p.onBusy(open !== null);
  };

  // Esc closes an open menu first (before the player's own Esc handling sees it).
  useEffect(() => {
    if (open === null || !d) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      setOpen(null);
      p.onBusy(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, !!d]);

  // The chapter list opens scrolled to the current chapter.
  useEffect(() => {
    const panel = chapterPanel.current;
    if (open !== 'chapters' || !panel) return;
    const row = panel.querySelector<HTMLElement>('[aria-checked="true"]');
    if (row) panel.scrollTop = Math.max(0, row.offsetTop - (panel.clientHeight - row.offsetHeight) / 2);
  }, [open]);

  const tipAt = preview !== null && total > 0 ? preview / total : hover;

  // The frame and time above the bar, placed from the bar's layout box (not affected by the stage's turn).
  const scrubTip = () => {
    const bar = scrubEl.current;
    const host = bar && (bar.offsetParent as HTMLElement | null);
    if (tipAt === null || !(total > 0) || !bar || !host) return null;
    const f = Math.max(0, Math.min(1, tipAt));
    const chapter = chapters[chapterAt(chapters, f * total)];
    return (
      <ScrubPreview
        source={p.scrubSource || null}
        seconds={f * total}
        x={bar.offsetLeft + f * bar.offsetWidth}
        y={bar.offsetTop - 4}
        containerWidth={host.offsetWidth}
        thumbWidth={d ? 220 : 160}
        label={chapter ? chapter.label : undefined}
      />
    );
  };

  const toggleMenu = (menu: 'cc' | 'quality' | 'chapters') => {
    const next = open === menu ? null : menu;
    setOpen(next);
    p.onBusy(next !== null);
  };
  const closeMenu = () => {
    setOpen(null);
    p.onBusy(false);
  };
  const pick = (index: number) => {
    p.onSelectSubtitle(index);
    closeMenu();
  };
  const pickAudio = (index: number) => {
    // The current track needs no restart of the stream.
    if (index !== p.audioSelected) p.onSelectAudio(index);
    closeMenu();
  };
  const pickChapter = (c: Chapter) => {
    p.onSeek(c.startSec);
    closeMenu();
  };
  const pickQuality = (id: QualityId) => {
    p.onSelectQuality(id);
    closeMenu();
  };
  const showAudio = p.audioTracks.length >= 2;
  const showQuality = p.qualityOptions.length >= 2;
  const menuLabel = showAudio ? 'Audio and subtitles' : 'Subtitles';

  const ccPanel =
    open === 'cc' ? (
      <div class="pc-panel" role="menu" aria-label={menuLabel}>
        {showAudio ? (
          <>
            <p class="pc-panel-h">Audio</p>
            {p.audioTracks.map((t) => (
              <button key={t.index} type="button" role="menuitemradio" aria-checked={p.audioSelected === t.index} onClick={() => pickAudio(t.index)}>
                <span class="pc-check">{p.audioSelected === t.index ? <Icon name="check" size={20} /> : null}</span>
                {t.label}
              </button>
            ))}
          </>
        ) : null}
        {showAudio ? <p class="pc-panel-h">Subtitles</p> : null}
        <button type="button" role="menuitemradio" aria-checked={p.selected < 0} onClick={() => pick(-1)}>
          <span class="pc-check">{p.selected < 0 ? <Icon name="check" size={20} /> : null}</span>Off
        </button>
        {p.tracks.map((t, i) => (
          <button key={t.index} type="button" role="menuitemradio" aria-checked={p.selected === i} onClick={() => pick(i)}>
            <span class="pc-check">{p.selected === i ? <Icon name="check" size={20} /> : null}</span>
            {t.label}
          </button>
        ))}
      </div>
    ) : null;

  const chaptersPanel =
    open === 'chapters' && chapters.length >= 2 ? (
      <div class="pc-panel pc-chapters" role="menu" aria-label="Chapters" ref={chapterPanel}>
        <p class="pc-panel-h">Chapters</p>
        {chapters.map((c, i) => (
          <button key={c.index} type="button" role="menuitemradio" aria-checked={currentChapter === i} onClick={() => pickChapter(c)}>
            <span class="pc-check">{currentChapter === i ? <Icon name="check" size={20} /> : null}</span>
            {c.image ? <Img class="pc-chap-img" src={c.image} /> : null}
            <span class="pc-chap-label">{c.label}</span>
            <span class="pc-chap-time">{formatClock(c.startSec)}</span>
          </button>
        ))}
      </div>
    ) : null;

  const qualityPanel =
    open === 'quality' && showQuality ? (
      <div class="pc-panel" role="menu" aria-label="Quality">
        <p class="pc-panel-h">Quality</p>
        {p.qualityOptions.map((o) => (
          <button key={o.id} type="button" role="menuitemradio" aria-checked={p.qualitySelected === o.id} onClick={() => pickQuality(o.id)}>
            <span class="pc-check">{p.qualitySelected === o.id ? <Icon name="check" size={20} /> : null}</span>
            {o.label}
          </button>
        ))}
      </div>
    ) : null;

  const rot = p.orientation;
  const rotLabel = rot ? (rot.upright ? 'Landscape' : 'Portrait') : '';

  // Portrait layout: the preview sits in the overlay root (not in the scrolling panel, which would clip it), placed from the bar's screen box.
  const scrubTipUp = () => {
    const bar = scrubEl.current;
    const root = rootEl.current;
    if (tipAt === null || !(total > 0) || !bar || !root) return null;
    const f = Math.max(0, Math.min(1, tipAt));
    const b = bar.getBoundingClientRect();
    const r = root.getBoundingClientRect();
    const chapter = chapters[chapterAt(chapters, f * total)];
    return (
      <ScrubPreview
        source={p.scrubSource || null}
        seconds={f * total}
        x={b.left - r.left + f * b.width}
        y={b.top - r.top - 4}
        containerWidth={r.width}
        thumbWidth={160}
        label={chapter ? chapter.label : undefined}
      />
    );
  };

  if (p.uprightLayout && !d) {
    const remaining = total > 0 ? `-${formatClock(Math.max(0, total - shown))}` : '';
    const chip = (label: string, icon: 'captions' | 'gear' | 'chapters' | 'rotate' | 'pip', onClick: () => void, extra = '', expanded?: boolean, aria = label) => (
      <button type="button" class={'pcu-chip' + extra} onClick={onClick} aria-label={aria} aria-expanded={expanded} aria-haspopup={expanded === undefined ? undefined : 'menu'}>
        <Icon name={icon} size={22} />
        <span>{label}</span>
      </button>
    );
    return (
      <div class={'pc pc-up' + (p.buffering ? ' buffering' : '') + (p.paused ? ' paused' : '')} ref={rootEl} onPointerDown={p.onInteract}>
        <div class="pcu-head">
          <button type="button" class="pc-btn" onClick={p.onBack} aria-label="Back">
            <Icon name="back" />
          </button>
        </div>
        <div class={'pcu-bigplay' + (p.paused && !p.buffering ? ' on' : '')} aria-hidden="true">
          <Icon name="play" size={34} />
        </div>
        <div class="pcu-panel">
          <div class="pcu-info">
            {p.eyebrow ? <p class="pcu-eyebrow">{p.eyebrow}</p> : null}
            <h1 class="pcu-title">{p.title}</h1>
            {p.overview ? <p class="pcu-overview">{p.overview}</p> : null}
          </div>
          <div class="pcu-controls">
            <div class="pcu-progress">
              <div
                ref={scrubEl}
                class={'pc-scrub pcu-scrub' + (preview !== null ? ' dragging' : '')}
                role="slider"
                aria-label="Position"
                aria-valuemin={0}
                aria-valuemax={Math.round(total)}
                aria-valuenow={Math.round(shown)}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onCancel}
              >
                <div class="pc-track">
                  <i class="pc-buffered" style={{ width: pct(p.buffered) }} />
                  <i class="pc-played" style={{ width: pct(shown) }} />
                </div>
                {markers}
                <i class="pc-thumb" style={{ left: pct(shown) }} />
              </div>
              <div class="pcu-times">
                <span>{formatClock(shown)}</span>
                <span>{remaining}</span>
              </div>
            </div>
            <div class="pcu-transport">
              {nav ? (
                <button type="button" class="pc-btn pcu-ep" onClick={nav.onPrevious} disabled={!nav.hasPrevious} aria-label="Previous episode">
                  <Icon name="prev" size={30} />
                </button>
              ) : null}
              <button type="button" class="pc-btn pcu-skip" onClick={() => p.onSkip(-10)} aria-label="Back 10 seconds">
                <Icon name="rewind10" size={36} />
              </button>
              <button type="button" class="pc-btn pcu-play" onClick={p.onTogglePlay} aria-label={p.paused ? 'Play' : 'Pause'}>
                <Icon name={p.paused ? 'play' : 'pause'} size={40} />
              </button>
              <button type="button" class="pc-btn pcu-skip" onClick={() => p.onSkip(10)} aria-label="Forward 10 seconds">
                <Icon name="forward10" size={36} />
              </button>
              {nav ? (
                <button type="button" class="pc-btn pcu-ep" onClick={nav.onNext} disabled={!nav.hasNext} aria-label="Next episode">
                  <Icon name="next" size={30} />
                </button>
              ) : null}
            </div>
            <div class="pcu-chips">
              {chip(showAudio ? 'Audio' : 'Subtitles', 'captions', () => toggleMenu('cc'), p.selected >= 0 ? ' on' : '', open === 'cc', menuLabel)}
              {showQuality ? chip('Quality', 'gear', () => toggleMenu('quality'), '', open === 'quality') : null}
              {chapters.length >= 2 ? chip('Chapters', 'chapters', () => toggleMenu('chapters'), '', open === 'chapters') : null}
              {rot ? chip(rotLabel, 'rotate', rot.onToggle) : null}
              {p.pip ? chip('PiP', 'pip', p.pip.onToggle, '', undefined, 'Picture in picture') : null}
              {p.together ? (
                <button type="button" class="pcu-chip pcu-together" onClick={p.together.onOpen} aria-label={`Watch together, ${p.together.count} watching`}>
                  <Icon name="group" size={20} />
                  <span>Together · {p.together.count}</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
        {open !== null ? <div class="pc-backdrop" onClick={closeMenu} /> : null}
        {ccPanel}
        {qualityPanel}
        {chaptersPanel}
        {scrubTipUp()}
        {p.buffering ? (
          <div class="pc-loading" role="status">
            <span class="pc-spinner" />
            <span>Loading...</span>
          </div>
        ) : null}
      </div>
    );
  }

  if (d) {
    return (
      <div
        class={'pc pc-desk' + (p.visible ? ' show' : '') + (p.buffering ? ' buffering' : '') + (p.paused ? ' paused' : '')}
        onPointerDown={p.onInteract}
      >
        {open !== null ? <div class="pc-backdrop" onClick={closeMenu} /> : null}
        <div class="pc-top">
          <button type="button" class="pc-btn pc-back" onClick={p.onBack} aria-label="Back">
            <Icon name="back" size={26} />
          </button>
          <div class="pc-title">
            {p.eyebrow ? <p class="pc-eyebrow">{p.eyebrow}</p> : null}
            <h1>{p.title}</h1>
          </div>
          {p.together ? (
            <button type="button" class="pc-together" onClick={p.together.onOpen} aria-label={`Watch together, ${p.together.count} watching`}>
              <Icon name="group" size={18} /> Together · {p.together.count}
            </button>
          ) : null}
        </div>

        <div class={'pc-bigplay' + (p.paused ? ' on' : pulse ? ' pulse' : '')} aria-hidden="true">
          <Icon name="play" size={44} />
        </div>

        <div class="pc-bottom">
          <div
            ref={scrubEl}
            class={'pc-scrub' + (preview !== null ? ' dragging' : '')}
            role="slider"
            aria-label="Position"
            aria-valuemin={0}
            aria-valuemax={Math.round(total)}
            aria-valuenow={Math.round(shown)}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onCancel}
            onPointerLeave={() => setHover(null)}
          >
            <div class="pc-track">
              <i class="pc-buffered" style={{ width: pct(p.buffered) }} />
              <i class="pc-played" style={{ width: pct(shown) }} />
            </div>
            {markers}
            <i class="pc-thumb" style={{ left: pct(shown) }} />
          </div>
          {scrubTip()}
          <div class="pc-row">
            <div class="pc-group">
              <button type="button" class="pc-btn" onClick={p.onTogglePlay} aria-label={p.paused ? 'Play' : 'Pause'}>
                <Icon name={p.paused ? 'play' : 'pause'} size={28} />
              </button>
              <button type="button" class="pc-btn" onClick={() => p.onSkip(-10)} aria-label="Back 10 seconds">
                <Icon name="rewind10" size={26} />
              </button>
              <button type="button" class="pc-btn" onClick={() => p.onSkip(10)} aria-label="Forward 10 seconds">
                <Icon name="forward10" size={26} />
              </button>
              {nav ? (
                <>
                  <button type="button" class="pc-btn" onClick={nav.onPrevious} disabled={!nav.hasPrevious} aria-label="Previous episode">
                    <Icon name="prev" size={26} />
                  </button>
                  <button type="button" class="pc-btn" onClick={nav.onNext} disabled={!nav.hasNext} aria-label="Next episode">
                    <Icon name="next" size={26} />
                  </button>
                </>
              ) : null}
              <div class="pc-vol">
                <button type="button" class="pc-btn" onClick={d.onToggleMute} aria-label={d.muted ? 'Unmute' : 'Mute'}>
                  <Icon name={d.muted || d.volume === 0 ? 'volumeMute' : d.volume < 0.4 ? 'volumeDown' : 'volumeUp'} size={26} />
                </button>
                <input
                  type="range"
                  class="pc-vol-slider"
                  min={0}
                  max={100}
                  step={1}
                  value={d.muted ? 0 : Math.round(d.volume * 100)}
                  style={{ '--fill': `${d.muted ? 0 : Math.round(d.volume * 100)}%` }}
                  aria-label="Volume"
                  onInput={(e) => d.onVolume(Number((e.target as HTMLInputElement).value) / 100)}
                />
              </div>
              <span class="pc-time">
                {formatClock(shown)}
                {total > 0 ? <span class="pc-time-total"> / {formatClock(total)}</span> : null}
              </span>
            </div>
            <div class="pc-group">
              {chapters.length >= 2 ? (
                <div class="pc-menu">
                  {chaptersPanel}
                  <button
                    type="button"
                    class="pc-btn"
                    onClick={() => toggleMenu('chapters')}
                    aria-label="Chapters"
                    aria-expanded={open === 'chapters'}
                    aria-haspopup="menu"
                  >
                    <Icon name="chapters" size={26} />
                  </button>
                </div>
              ) : null}
              {showQuality ? (
                <div class="pc-menu">
                  {qualityPanel}
                  <button
                    type="button"
                    class="pc-btn"
                    onClick={() => toggleMenu('quality')}
                    aria-label="Quality"
                    aria-expanded={open === 'quality'}
                    aria-haspopup="menu"
                  >
                    <Icon name="gear" size={26} />
                  </button>
                </div>
              ) : null}
              <div class="pc-menu">
                {ccPanel}
                <button
                  type="button"
                  class={'pc-btn pc-cc' + (p.selected >= 0 ? ' on' : '')}
                  onClick={() => toggleMenu('cc')}
                  aria-label={menuLabel}
                  aria-expanded={open === 'cc'}
                  aria-haspopup="menu"
                >
                  <Icon name="bubble" size={26} />
                </button>
              </div>
              {pip}
              {d.canFullscreen ? (
                <button type="button" class="pc-btn" onClick={d.onToggleFullscreen} aria-label={d.fullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
                  <Icon name={d.fullscreen ? 'exitFullscreen' : 'fullscreen'} size={26} />
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {p.buffering ? (
          <div class="pc-loading" role="status">
            <span class="pc-spinner" />
            <span>Loading...</span>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div class={'pc' + (p.visible ? ' show' : '') + (p.buffering ? ' buffering' : '')} onPointerDown={p.onInteract}>
      {open !== null ? <div class="pc-backdrop" onClick={closeMenu} /> : null}
      <div class="pc-top">
        <button type="button" class="pc-btn" onClick={p.onBack} aria-label="Back">
          <Icon name="back" />
        </button>
        <div class="pc-title">
          {p.eyebrow ? <p class="pc-eyebrow">{p.eyebrow}</p> : null}
          <h1>{p.title}</h1>
        </div>
        {p.together ? (
          <button type="button" class="pc-together" onClick={p.together.onOpen} aria-label={`Watch together, ${p.together.count} watching`}>
            <Icon name="group" size={18} /> Together · {p.together.count}
          </button>
        ) : null}
      </div>

      <div class={'pc-center' + (nav ? ' with-nav' : '')}>
        {nav ? (
          <button type="button" class="pc-btn pc-ep" onClick={nav.onPrevious} disabled={!nav.hasPrevious} aria-label="Previous episode">
            <Icon name="prev" size={32} />
          </button>
        ) : null}
        <button type="button" class="pc-btn" onClick={() => p.onSkip(-10)} aria-label="Back 10 seconds">
          <Icon name="rewind10" size={40} />
        </button>
        <button type="button" class="pc-btn pc-play" onClick={p.onTogglePlay} aria-label={p.paused ? 'Play' : 'Pause'}>
          <Icon name={p.paused ? 'play' : 'pause'} size={48} />
        </button>
        <button type="button" class="pc-btn" onClick={() => p.onSkip(10)} aria-label="Forward 10 seconds">
          <Icon name="forward10" size={40} />
        </button>
        {nav ? (
          <button type="button" class="pc-btn pc-ep" onClick={nav.onNext} disabled={!nav.hasNext} aria-label="Next episode">
            <Icon name="next" size={32} />
          </button>
        ) : null}
      </div>

      <div class="pc-bottom">
        {ccPanel}
        {qualityPanel}
        {chaptersPanel}
        {scrubTip()}
        <div class="pc-row">
          <span class="pc-time">{formatClock(shown)}</span>
          <div
            ref={scrubEl}
            class={'pc-scrub' + (preview !== null ? ' dragging' : '')}
            role="slider"
            aria-label="Position"
            aria-valuemin={0}
            aria-valuemax={Math.round(total)}
            aria-valuenow={Math.round(shown)}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onCancel}
          >
            <div class="pc-track">
              <i class="pc-buffered" style={{ width: pct(p.buffered) }} />
              <i class="pc-played" style={{ width: pct(shown) }} />
            </div>
            {markers}
            <i class="pc-thumb" style={{ left: pct(shown) }} />
          </div>
          <span class="pc-time">{total > 0 ? `-${formatClock(total - shown)}` : ''}</span>
          {chapters.length >= 2 ? (
            <button type="button" class="pc-btn" onClick={() => toggleMenu('chapters')} aria-label="Chapters" aria-expanded={open === 'chapters'}>
              <Icon name="chapters" />
            </button>
          ) : null}
          {showQuality ? (
            <button type="button" class="pc-btn" onClick={() => toggleMenu('quality')} aria-label="Quality" aria-expanded={open === 'quality'}>
              <Icon name="gear" />
            </button>
          ) : null}
          <button
            type="button"
            class={'pc-btn pc-cc' + (p.selected >= 0 ? ' on' : '')}
            onClick={() => toggleMenu('cc')}
            aria-label={menuLabel}
            aria-expanded={open === 'cc'}
          >
            <Icon name="captions" />
          </button>
          {pip}
          {rot ? (
            <button type="button" class="pc-btn pc-rot" onClick={rot.onToggle} aria-label={rotLabel}>
              <Icon name="rotate" />
            </button>
          ) : null}
        </div>
      </div>

      {p.buffering ? (
        <div class="pc-loading" role="status">
          <span class="pc-spinner" />
          <span>Loading...</span>
        </div>
      ) : null}
    </div>
  );
}
