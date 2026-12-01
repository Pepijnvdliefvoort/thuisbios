import type { BaseItem } from './types';

export type ImageKind = 'Primary' | 'Backdrop' | 'Thumb';
export type ArtKind = 'backdrop' | 'thumb' | 'poster';

export interface Art {
  itemId: string;
  type: ImageKind;
  tag: string;
  /** Blurhash of this exact image, when the server sent one. */
  hash?: string;
}

/** Jellyfin keeps the blurhashes of an item (and of its parent's images) under `ImageBlurHashes[type][tag]`. */
const make = (itemId: string | undefined, type: ImageKind, tag: string | undefined, item: BaseItem): Art | null => {
  if (!itemId || !tag) return null;
  const hash = item.ImageBlurHashes && item.ImageBlurHashes[type] && item.ImageBlurHashes[type]![tag];
  return hash ? { itemId, type, tag, hash } : { itemId, type, tag };
};

/**
 * All images that fit an item for `kind`, best first and without duplicates, so a caller can try the next one when an
 * image fails to load (Jellyfin can report a tag for a file that is missing or broken on the server).
 * backdrop: wide hero image. thumb: 16:9 tile. poster: 2:3 cover. Falls back to the parent or series because episodes
 * usually have no backdrop of their own.
 */
export function artCandidates(item: BaseItem, kind: ArtKind): Art[] {
  const tags = item.ImageTags || {};
  const isEpisode = item.Type === 'Episode';
  const ownBackdrop = make(item.Id, 'Backdrop', (item.BackdropImageTags && item.BackdropImageTags[0]) || tags.Backdrop, item);
  const parentBackdrop = make(
    item.ParentBackdropItemId,
    'Backdrop',
    item.ParentBackdropImageTags && item.ParentBackdropImageTags[0],
    item,
  );
  const ownThumb = make(item.Id, 'Thumb', tags.Thumb, item);
  const parentThumb = make(item.ParentThumbItemId, 'Thumb', item.ParentThumbImageTag, item);
  const ownPrimary = make(item.Id, 'Primary', tags.Primary, item);
  const seriesPrimary = make(item.SeriesId, 'Primary', item.SeriesPrimaryImageTag, item);

  let candidates: Array<Art | null>;
  switch (kind) {
    case 'backdrop':
      candidates = [ownBackdrop, parentBackdrop, ownThumb, parentThumb, isEpisode ? ownPrimary : null];
      break;
    case 'thumb':
      candidates = isEpisode
        ? [ownPrimary, parentThumb, parentBackdrop, ownThumb, ownBackdrop]
        : [ownThumb, ownBackdrop, parentThumb, parentBackdrop, ownPrimary];
      break;
    default:
      candidates = isEpisode ? [seriesPrimary, ownPrimary] : [ownPrimary, seriesPrimary];
  }
  const out: Art[] = [];
  for (const c of candidates) {
    if (c && !out.some((o) => o.itemId === c.itemId && o.type === c.type && o.tag === c.tag)) out.push(c);
  }
  return out;
}

/** The best image for an item, or null when nothing fits. */
export function artFor(item: BaseItem, kind: ArtKind): Art | null {
  return artCandidates(item, kind)[0] || null;
}

/** Image URL resized by the server to exactly width x height. `serverUrl` has no trailing slash. */
export function imageUrl(serverUrl: string, art: Art, width: number, height: number): string {
  return `${serverUrl}/Items/${encodeURIComponent(art.itemId)}/Images/${art.type}?fillWidth=${width}&fillHeight=${height}&quality=80&tag=${encodeURIComponent(art.tag)}`;
}

/** Image URLs for every candidate of an item at the given size, best first (empty when it has none). */
export function artUrls(serverUrl: string, item: BaseItem, kind: ArtKind, width: number, height: number): string[] {
  return artCandidates(item, kind).map((a) => imageUrl(serverUrl, a, width, height));
}

/** Blurhashes parallel to {@link artUrls} (empty string where the server sent none). */
export function artHashes(item: BaseItem, kind: ArtKind): string[] {
  return artCandidates(item, kind).map((a) => a.hash || '');
}

/** Blurhash of the best image for an item, or '' when there is none. */
export function artHash(item: BaseItem, kind: ArtKind): string {
  const art = artFor(item, kind);
  return (art && art.hash) || '';
}

/** Convenience: art for an item at the given size, or '' when it has none. */
export function artUrl(serverUrl: string, item: BaseItem, kind: ArtKind, width: number, height: number): string {
  const art = artFor(item, kind);
  return art ? imageUrl(serverUrl, art, width, height) : '';
}

/** The title's logo (transparent PNG) scaled to at most `maxWidth` px wide, or '' when the item has none. */
export function logoUrl(serverUrl: string, item: BaseItem, maxWidth: number): string {
  const tag = item.ImageTags && item.ImageTags.Logo;
  return tag ? `${serverUrl}/Items/${encodeURIComponent(item.Id)}/Images/Logo?maxWidth=${maxWidth}&quality=90&tag=${encodeURIComponent(tag)}` : '';
}
