import { buildAuthHeader } from './auth';
import type { Command } from './commands';
import type { DeviceProfile } from './phoneProfile';
import { libraryQuery, type LibraryView } from './libraryQuery';
import { parseSegments, type MediaSegment } from './segments';
import type {
  AuthenticationResult,
  BaseItem,
  ClientInfo,
  ItemsResult,
  MediaSource,
  MediaStream,
  PlaybackInfoResponse,
  PlaybackReport,
  RemoteSession,
} from './types';

export class JellyfinError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface ClientOptions {
  serverUrl: string;
  info: ClientInfo;
  token?: string;
  /** Injectable for tests; defaults to the global fetch. */
  fetchFn?: typeof fetch;
  /** Called when the server rejects the token with 401. */
  onUnauthorized?: () => void;
}

const LIST_FIELDS = 'ProductionYear,RunTimeTicks,ChildCount';
/** The recently added lists also feed the desktop spotlight, which shows a synopsis, rating and genres. */
const LATEST_FIELDS = `${LIST_FIELDS},Overview,OfficialRating,CommunityRating,Genres`;
const DETAIL_FIELDS = 'Overview,Genres,OfficialRating,CommunityRating,RunTimeTicks,ChildCount,ProductionYear,People,PremiereDate,RemoteTrailers,MediaSources';
const IMAGE_QUERY = 'EnableImageTypes=Primary,Backdrop,Thumb&ImageTypeLimit=1&EnableUserData=true';
const enc = encodeURIComponent;

/** Optional extras for {@link JellyfinClient.playbackInfo}. */
export interface PlaybackOptions {
  /**
   * Jellyfin only honours the audio and subtitle stream index together with the media source Id.
   * Left out: the item id, which is the media source Id of a single-version item.
   */
  mediaSourceId?: string;
  /** Start the transcode at this position (ticks). */
  startTicks?: number;
  /** Play this audio stream (Jellyfin stream index) instead of the default one. */
  audioStreamIndex?: number;
  /**
   * Burn this image subtitle (Jellyfin stream index) into the video. Left out: -1, which burns in nothing.
   * null sends nothing, so the server applies the user's subtitle preferences and reports its pick as
   * DefaultSubtitleStreamIndex (a probe: its stream URL may burn that track in and must not be played).
   */
  subtitleStreamIndex?: number | null;
  /** False asks for a remux or transcode: the original file would play its default audio only. */
  directPlay?: boolean;
  /** False also rules out a remux, so the server has to transcode (offered through TranscodingUrl). */
  directStream?: boolean;
  /** True lets the server copy the video into HLS (fast start, but segment times drift). Default false: re-encode. */
  allowVideoStreamCopy?: boolean;
}

export type MediaType = 'Movie' | 'Series';

export interface JellyfinClient {
  serverUrl: string;
  /**
   * Set on a client that filters its lists (see privacy.ts). Caches that keep data across calls (collections.ts)
   * add it to their key, so a filtered and an unfiltered view never share an entry.
   */
  cacheKey?: string;
  /** The user's libraries (CollectionFolders with `Id`, `Name` and `CollectionType`). */
  userViews(userId: string): Promise<BaseItem[]>;
  /** The movies and series (only `Id` and `Type`) of one library, at any depth. */
  libraryItems(userId: string, libraryId: string): Promise<BaseItem[]>;
  resume(userId: string, limit: number): Promise<BaseItem[]>;
  nextUp(userId: string, limit: number, seriesId?: string): Promise<BaseItem[]>;
  /** Newest items by creation date (not the per-library "latest" endpoint). */
  latest(userId: string, type: MediaType, limit: number): Promise<BaseItem[]>;
  /** A library page of one type; `view` sorts and filters it (name order, no filters when left out). */
  library(userId: string, type: MediaType, limit?: number, view?: LibraryView): Promise<BaseItem[]>;
  /** Genre names used by the items of one type, of one library when `parentId` is given. */
  genres(userId: string, type: MediaType, parentId?: string): Promise<string[]>;
  /** Fully watched movies and episodes, most recently watched first. Episodes carry `SeriesId` and `SeriesName`. */
  recentlyWatched(userId: string, limit: number): Promise<BaseItem[]>;
  /** Movies and shows of one genre in random order. */
  genreTitles(userId: string, genre: string, limit: number): Promise<BaseItem[]>;
  search(userId: string, term: string, limit: number): Promise<BaseItem[]>;
  /** Titles like `itemId` (Jellyfin's "similar items"). */
  similar(userId: string, itemId: string, limit: number): Promise<BaseItem[]>;
  /** All collections (BoxSets) of the user, by name. */
  boxSets(userId: string): Promise<BaseItem[]>;
  /** The items of one collection in release order. */
  boxSetItems(userId: string, boxSetId: string): Promise<BaseItem[]>;
  item(userId: string, itemId: string): Promise<BaseItem>;
  /** The movies and shows from the library that a person (actor, director, ...) appears in, newest first. */
  personTitles(userId: string, personId: string): Promise<BaseItem[]>;
  /** The trailer files stored next to an item in the library. */
  localTrailers(userId: string, itemId: string): Promise<BaseItem[]>;
  seasons(userId: string, seriesId: string): Promise<BaseItem[]>;
  episodes(userId: string, seriesId: string, seasonId: string): Promise<BaseItem[]>;
  sessions(userId: string): Promise<RemoteSession[]>;
  /** The previous, current and next episode around `itemId` (the first or last one has only two). */
  adjacentEpisodes(userId: string, seriesId: string, itemId: string): Promise<BaseItem[]>;
  /** Marks an item as watched, so it leaves Resume watching. */
  markPlayed(userId: string, itemId: string): Promise<void>;
  /** Marks an item as not watched. On a season or series Jellyfin applies it to every episode. */
  markUnplayed(userId: string, itemId: string): Promise<void>;
  /** Saves a title to My list (a Jellyfin favorite). */
  addToList(userId: string, itemId: string): Promise<void>;
  /** Removes a title from My list. */
  removeFromList(userId: string, itemId: string): Promise<void>;
  /** The movies and series in My list, by name. */
  myList(userId: string, limit: number): Promise<BaseItem[]>;
  /** Saves the resume position of an item without playing it (progress made offline). */
  saveProgress(userId: string, itemId: string, positionTicks: number): Promise<void>;
  /** Intro, outro and similar markers (Jellyfin 10.10+ with a plugin). Any error means no segments. */
  mediaSegments(itemId: string): Promise<MediaSegment[]>;
  send(command: Command): Promise<void>;
  /** Approves the Quick Connect code shown on a device (the TV) for the signed-in user. */
  authorizeQuickConnect(code: string, userId?: string): Promise<void>;
  logout(): Promise<void>;
  /** The audio and subtitle streams of an item's first media source (empty when the server lists none). */
  mediaStreams(userId: string, itemId: string): Promise<MediaStream[]>;
  /** Every version (media source) of an item, with its streams. Empty when the server lists none. */
  mediaSources(userId: string, itemId: string): Promise<MediaSource[]>;
  /** The item with its scrub preview data and chapters (Fields=Trickplay,Chapters). */
  scrubInfo(userId: string, itemId: string): Promise<BaseItem>;
  /** Asks the server how this phone can play an item; see {@link PlaybackOptions}. */
  playbackInfo(userId: string, itemId: string, profile: DeviceProfile, options?: PlaybackOptions): Promise<PlaybackInfoResponse>;
  /**
   * Downloads `bytes` of filler from the server and returns how many bytes arrived (to time the link).
   * `onHeaders` is called when the response headers arrive, before the body, so the caller can leave the
   * request latency out of the timing.
   */
  bitrateTest(bytes: number, signal?: AbortSignal, onHeaders?: () => void): Promise<number>;
  /** Tells the server to stop (and clean up) the transcode of a play session. Used when a download has finished. */
  stopTranscode(deviceId: string, playSessionId: string): Promise<void>;
  reportStart(report: PlaybackReport): Promise<void>;
  reportProgress(report: PlaybackReport): Promise<void>;
  /** `keepalive` lets the request outlive a page that is being hidden or closed. */
  reportStopped(report: PlaybackReport, keepalive?: boolean): Promise<void>;
}

const playbackBody = (r: PlaybackReport) => ({
  ItemId: r.itemId,
  MediaSourceId: r.mediaSourceId,
  PlaySessionId: r.playSessionId,
  PositionTicks: r.positionTicks,
  PlayMethod: r.playMethod,
  IsPaused: !!r.isPaused,
  CanSeek: true,
  ...(r.audioStreamIndex !== undefined ? { AudioStreamIndex: r.audioStreamIndex } : {}),
  ...(r.subtitleStreamIndex !== undefined ? { SubtitleStreamIndex: r.subtitleStreamIndex } : {}),
});

async function doRequest<T>(
  { serverUrl, info, token, fetchFn, onUnauthorized }: ClientOptions,
  method: string,
  path: string,
  body?: unknown,
  keepalive?: boolean,
): Promise<T> {
  const headers: Record<string, string> = { Authorization: buildAuthHeader(info, token) };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await (fetchFn || fetch)(`${serverUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    ...(keepalive ? { keepalive: true } : {}),
  });
  if (response.status === 401 && token && onUnauthorized) onUnauthorized();
  if (!response.ok) throw new JellyfinError(response.status, `${method} ${path} -> HTTP ${response.status}`);
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Like doRequest, but reads the body as raw bytes and returns how many arrived. */
async function doDownload(
  { serverUrl, info, token, fetchFn, onUnauthorized }: ClientOptions,
  path: string,
  signal?: AbortSignal,
  onHeaders?: () => void,
): Promise<number> {
  const response = await (fetchFn || fetch)(`${serverUrl}${path}`, {
    method: 'GET',
    headers: { Authorization: buildAuthHeader(info, token) },
    signal,
  });
  if (response.status === 401 && token && onUnauthorized) onUnauthorized();
  if (!response.ok) throw new JellyfinError(response.status, `GET ${path} -> HTTP ${response.status}`);
  onHeaders?.();
  return (await response.arrayBuffer()).byteLength;
}

/** Signs in with a username and password. Throws JellyfinError (wrong password) or TypeError (unreachable). */
export function authenticateByName(
  options: Omit<ClientOptions, 'token'>,
  username: string,
  password: string,
): Promise<AuthenticationResult> {
  return doRequest<AuthenticationResult>(options, 'POST', '/Users/AuthenticateByName', { Username: username, Pw: password });
}

export function createClient(options: ClientOptions): JellyfinClient {
  const req = <T>(method: string, path: string, body?: unknown, keepalive?: boolean) =>
    doRequest<T>(options, method, path, body, keepalive);
  const items = async (path: string): Promise<BaseItem[]> => (await req<ItemsResult>('GET', path)).Items;
  const user = (id: string) => `/Users/${enc(id)}`;
  const mediaSources = async (userId: string, itemId: string): Promise<MediaSource[]> => {
    const item = await req<BaseItem>('GET', `${user(userId)}/Items/${enc(itemId)}?Fields=MediaSources,MediaStreams`);
    return item.MediaSources || [];
  };

  return {
    serverUrl: options.serverUrl,
    resume: (userId, limit) =>
      items(
        `${user(userId)}/Items?Filters=IsResumable&Recursive=true&IncludeItemTypes=Movie,Episode&SortBy=DatePlayed&SortOrder=Descending&Limit=${limit}&Fields=${LIST_FIELDS}&${IMAGE_QUERY}`,
      ),
    nextUp: (userId, limit, seriesId) =>
      items(
        `/Shows/NextUp?UserId=${enc(userId)}&Limit=${limit}${seriesId ? `&SeriesId=${enc(seriesId)}` : ''}&Fields=${LIST_FIELDS}&${IMAGE_QUERY}`,
      ),
    latest: (userId, type, limit) =>
      items(
        `${user(userId)}/Items?IncludeItemTypes=${type}&Recursive=true&SortBy=DateCreated&SortOrder=Descending&Limit=${limit}&Fields=${LATEST_FIELDS}&${IMAGE_QUERY}`,
      ),
    library: (userId, type, limit, view) =>
      items(
        `${user(userId)}/Items?${libraryQuery(type, view)}&Fields=${LIST_FIELDS}&${IMAGE_QUERY}${limit ? `&Limit=${limit}` : ''}`,
      ),
    userViews: (userId) => items(`/UserViews?userId=${enc(userId)}`),
    libraryItems: (userId, libraryId) =>
      items(`${user(userId)}/Items?ParentId=${enc(libraryId)}&Recursive=true&IncludeItemTypes=Movie,Series&Fields=&EnableImages=false&EnableUserData=false`),
    genres: async (userId, type, parentId) => {
      const r = await req<ItemsResult>(
        'GET',
        `/Genres?UserId=${enc(userId)}&IncludeItemTypes=${type}&Recursive=true&SortBy=SortName${parentId ? `&ParentId=${enc(parentId)}` : ''}`,
      );
      return r.Items.map((g) => g.Name).filter(Boolean);
    },
    recentlyWatched: (userId, limit) =>
      items(
        `${user(userId)}/Items?Filters=IsPlayed&Recursive=true&IncludeItemTypes=Movie,Episode&SortBy=DatePlayed&SortOrder=Descending&Limit=${limit}&Fields=${LIST_FIELDS}&EnableImages=false`,
      ),
    genreTitles: (userId, genre, limit) =>
      items(
        `${user(userId)}/Items?Genres=${enc(genre)}&IncludeItemTypes=Movie,Series&Recursive=true&SortBy=Random&Limit=${limit}&Fields=${LIST_FIELDS}&${IMAGE_QUERY}`,
      ),
    search: (userId, term, limit) =>
      items(
        `${user(userId)}/Items?searchTerm=${enc(term)}&IncludeItemTypes=Movie,Series,Episode&Recursive=true&Limit=${limit}&Fields=${LIST_FIELDS},ProviderIds&${IMAGE_QUERY}`,
      ),
    similar: (userId, itemId, limit) =>
      items(`/Items/${enc(itemId)}/Similar?userId=${enc(userId)}&limit=${limit}&Fields=${LIST_FIELDS}&${IMAGE_QUERY}`),
    boxSets: (userId) =>
      items(
        `${user(userId)}/Items?IncludeItemTypes=BoxSet&Recursive=true&SortBy=SortName&SortOrder=Ascending&Fields=${LIST_FIELDS}&${IMAGE_QUERY}`,
      ),
    boxSetItems: (userId, boxSetId) =>
      items(
        `${user(userId)}/Items?ParentId=${enc(boxSetId)}&SortBy=PremiereDate,ProductionYear,SortName&SortOrder=Ascending&Fields=${LIST_FIELDS},PremiereDate&${IMAGE_QUERY}`,
      ),
    item: (userId, itemId) =>
      req<BaseItem>('GET', `${user(userId)}/Items/${enc(itemId)}?Fields=${DETAIL_FIELDS}`),
    personTitles: (userId, personId) =>
      items(
        `${user(userId)}/Items?PersonIds=${enc(personId)}&IncludeItemTypes=Movie,Series&Recursive=true&SortBy=PremiereDate,ProductionYear,SortName&SortOrder=Descending&Fields=${LIST_FIELDS}&${IMAGE_QUERY}`,
      ),
    localTrailers: (userId, itemId) => req<BaseItem[]>('GET', `${user(userId)}/Items/${enc(itemId)}/LocalTrailers`),
    scrubInfo: (userId, itemId) =>
      req<BaseItem>('GET', `${user(userId)}/Items/${enc(itemId)}?Fields=Trickplay,Chapters`),
    mediaSources,
    mediaStreams: async (userId, itemId) => {
      const source = (await mediaSources(userId, itemId))[0];
      return (source && source.MediaStreams) || [];
    },
    seasons: (userId, seriesId) =>
      items(`/Shows/${enc(seriesId)}/Seasons?UserId=${enc(userId)}&Fields=ChildCount&EnableImageTypes=Primary&EnableUserData=true`),
    episodes: (userId, seriesId, seasonId) =>
      items(
        `/Shows/${enc(seriesId)}/Episodes?SeasonId=${enc(seasonId)}&UserId=${enc(userId)}&Fields=Overview,RunTimeTicks,MediaSources&EnableImageTypes=Primary,Thumb&ImageTypeLimit=1&EnableUserData=true`,
      ),
    adjacentEpisodes: (userId, seriesId, itemId) =>
      items(`/Shows/${enc(seriesId)}/Episodes?UserId=${enc(userId)}&AdjacentTo=${enc(itemId)}&Fields=${LIST_FIELDS}&${IMAGE_QUERY}`),
    markPlayed: async (userId, itemId) => {
      await req<void>('POST', `${user(userId)}/PlayedItems/${enc(itemId)}`);
    },
    markUnplayed: async (userId, itemId) => {
      await req<void>('DELETE', `${user(userId)}/PlayedItems/${enc(itemId)}`);
    },
    addToList: async (userId, itemId) => {
      await req<void>('POST', `${user(userId)}/FavoriteItems/${enc(itemId)}`);
    },
    removeFromList: async (userId, itemId) => {
      await req<void>('DELETE', `${user(userId)}/FavoriteItems/${enc(itemId)}`);
    },
    myList: (userId, limit) =>
      items(
        `${user(userId)}/Items?Filters=IsFavorite&IncludeItemTypes=Movie,Series&Recursive=true&SortBy=SortName&SortOrder=Ascending&Limit=${limit}&Fields=${LIST_FIELDS}&${IMAGE_QUERY}`,
      ),
    saveProgress: async (userId, itemId, positionTicks) => {
      const body = { PlaybackPositionTicks: positionTicks };
      try {
        await req<void>('POST', `/UserItems/${enc(itemId)}/UserData?userId=${enc(userId)}`, body);
      } catch (e) {
        // Servers before 10.9 only know the older path.
        if (!(e instanceof JellyfinError) || e.status !== 404) throw e;
        await req<void>('POST', `${user(userId)}/Items/${enc(itemId)}/UserData`, body);
      }
    },
    sessions: (userId) => req<RemoteSession[]>('GET', `/Sessions?ControllableByUserId=${enc(userId)}&ActiveWithinSeconds=960`),
    mediaSegments: async (itemId) => {
      try {
        return parseSegments(await req<unknown>('GET', `/MediaSegments/${enc(itemId)}`));
      } catch (e) {
        return [];
      }
    },
    send: async (command) => {
      await req<void>(command.method, command.path, command.body);
    },
    authorizeQuickConnect: async (code, userId) => {
      await req<void>('POST', `/QuickConnect/Authorize?code=${enc(code)}${userId ? `&userId=${enc(userId)}` : ''}`);
    },
    logout: async () => {
      await req<void>('POST', '/Sessions/Logout');
    },
    playbackInfo: (userId, itemId, profile, options = {}) => {
      const { startTicks, audioStreamIndex } = options;
      const mediaSourceId = options.mediaSourceId || itemId;
      // -1 stops the server from burning in the item's default subtitle track (our own overlay draws text subtitles).
      const subtitleStreamIndex = options.subtitleStreamIndex === undefined ? -1 : options.subtitleStreamIndex;
      const directPlay = options.directPlay !== false;
      const directStream = options.directStream !== false;
      const videoCopy = options.allowVideoStreamCopy === true;
      const query = [
        `UserId=${enc(userId)}`,
        `MediaSourceId=${enc(mediaSourceId)}`,
        `MaxStreamingBitrate=${profile.MaxStreamingBitrate}`,
        `EnableDirectPlay=${directPlay}`,
        `EnableDirectStream=${directStream}`,
        'EnableTranscoding=true',
        // Remuxed HLS segments do not line up with the playlist, so our subtitles drift: copy only without them.
        `AllowVideoStreamCopy=${videoCopy}`,
        ...(startTicks ? [`StartTimeTicks=${startTicks}`] : []),
        ...(audioStreamIndex !== undefined ? [`AudioStreamIndex=${audioStreamIndex}`] : []),
        ...(subtitleStreamIndex !== null ? [`SubtitleStreamIndex=${subtitleStreamIndex}`] : []),
      ].join('&');
      return req<PlaybackInfoResponse>('POST', `/Items/${enc(itemId)}/PlaybackInfo?${query}`, {
        UserId: userId,
        MediaSourceId: mediaSourceId,
        MaxStreamingBitrate: profile.MaxStreamingBitrate,
        EnableDirectPlay: directPlay,
        EnableDirectStream: directStream,
        EnableTranscoding: true,
        AllowVideoStreamCopy: videoCopy,
        AutoOpenLiveStream: false,
        ...(startTicks ? { StartTimeTicks: startTicks } : {}),
        ...(audioStreamIndex !== undefined ? { AudioStreamIndex: audioStreamIndex } : {}),
        ...(subtitleStreamIndex !== null ? { SubtitleStreamIndex: subtitleStreamIndex } : {}),
        DeviceProfile: profile,
      });
    },
    bitrateTest: (bytes, signal, onHeaders) => doDownload(options, `/Playback/BitrateTest?Size=${bytes}`, signal, onHeaders),
    stopTranscode: async (deviceId, playSessionId) => {
      await req<void>('DELETE', `/Videos/ActiveEncodings?deviceId=${enc(deviceId)}&playSessionId=${enc(playSessionId)}`);
    },
    reportStart: async (r) => {
      await req<void>('POST', '/Sessions/Playing', playbackBody(r));
    },
    reportProgress: async (r) => {
      await req<void>('POST', '/Sessions/Playing/Progress', playbackBody(r));
    },
    reportStopped: async (r, keepalive) => {
      await req<void>('POST', '/Sessions/Playing/Stopped', playbackBody(r), keepalive);
    },
  };
}
