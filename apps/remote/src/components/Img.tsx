import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { blurhashUrl } from './blurhash';

/**
 * Lazy image on a dark placeholder. `src` may be a list of candidates: when one fails to load the next is tried.
 * Shows nothing (just the placeholder) when all fail or there is no src; `onExhausted` is then called once.
 * `hash` (one blurhash, or one per `src` candidate) turns the placeholder into a blurred colour preview of the image.
 */
export function Img({
  src,
  alt = '',
  class: cls = '',
  hash,
  onExhausted,
}: {
  src: string | string[];
  hash?: string | string[];
  alt?: string;
  class?: string;
  onExhausted?: () => void;
}) {
  const all = Array.isArray(src) ? src : [src];
  const list = all.filter(Boolean);
  const hashes = Array.isArray(hash) ? hash : [hash || ''];
  const hashList = all.map((_, i) => hashes[i] || '').filter((_, i) => all[i]);
  const key = list.join('\n');
  // Failures are remembered per list, so a new list starts again at its first image.
  const [state, setState] = useState({ key, failed: 0 });
  const failed = state.key === key ? state.failed : 0;
  const current = list[failed];
  // The image fades in once loaded. A cached image may finish before onLoad is attached, so check on mount.
  const [loadedSrc, setLoadedSrc] = useState('');
  const ref = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth > 0) setLoadedSrc(current || '');
  }, [current]);
  // Decoded after mount, so a long row paints first; decoded previews are cached per hash.
  const wanted = hashList[failed] || '';
  const [preview, setPreview] = useState('');
  useEffect(() => {
    setPreview(blurhashUrl(wanted));
  }, [wanted]);
  const fail = () => {
    setState({ key, failed: failed + 1 });
    if (failed + 1 >= list.length && onExhausted) onExhausted();
  };
  return (
    <span class={`img ${cls}`} style={preview ? { backgroundImage: `url(${preview})` } : undefined}>
      {current ? (
        <img
          key={current}
          ref={ref}
          class={loadedSrc === current ? 'loaded' : undefined}
          src={current}
          alt={alt}
          draggable={false}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoadedSrc(current)}
          onError={fail}
        />
      ) : null}
    </span>
  );
}

/**
 * Wide hero image: tries the backdrop candidates, then falls back to a blurred, enlarged copy of the poster
 * (`blurClass` styles that), and stays the dark placeholder only when the poster fails too.
 */
export function BackdropImg({
  backdrops,
  poster,
  backdropHashes,
  posterHash,
  class: cls = '',
  blurClass,
}: {
  backdrops: string[];
  poster: string;
  backdropHashes?: string[];
  posterHash?: string;
  class?: string;
  blurClass: string;
}) {
  const key = backdrops.join('\n');
  const [lost, setLost] = useState('');
  const useBlur = backdrops.length === 0 || lost === key;
  return useBlur ? (
    <Img class={`${cls} ${blurClass}`} src={poster} hash={posterHash} />
  ) : (
    <Img class={cls} src={backdrops} hash={backdropHashes} onExhausted={() => setLost(key)} />
  );
}
