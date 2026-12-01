/** Subset of the Jellyfin API types the remote uses. */

export interface ClientInfo {
  client: string;
  device: string;
  deviceId: string;
  version: string;
}

export interface Session {
  serverUrl: string;
  token: string;
  userId: string;
  userName: string;
}

export interface AuthenticationResult {
  AccessToken: string;
  User: { Id: string; Name: string };
}

export interface UserData {
  PlaybackPositionTicks?: number;
  PlayedPercentage?: number;
  Played?: boolean;
  /** True when the title is in My list. */
  IsFavorite?: boolean;
  LastPlayedDate?: string;
}

export interface ImageTags {
  Primary?: string;
  Backdrop?: string;
  Thumb?: string;
  Logo?: string;
}

/** Blurhash strings per image type and image tag, as Jellyfin returns them next to `ImageTags`. */
export type ImageBlurHashes = Partial<Record<'Primary' | 'Backdrop' | 'Thumb', Record<string, string>>>;

/** One entry of an item's `People` (only present when requested with Fields=People). */
export interface Person {
  /** Id of the person item, which has its own image and filmography. */
  Id: string;
  Name: string;
  /** The character for an actor. */
  Role?: string;
  /** Actor, Director, Writer, Producer, ... */
  Type?: string;
  PrimaryImageTag?: string;
  /** Blurhash of the person's photo, when the server has one. */
  PrimaryImageBlurHash?: string;
}

/** A movie, series, season or episode. */
export interface BaseItem {
  Id: string;
  Name: string;
  Type?: 'Movie' | 'Series' | 'Season' | 'Episode' | string;
  /** Only on a library (from /UserViews): movies, tvshows, boxsets, ... */
  CollectionType?: string;
  ProductionYear?: number;
  /** ISO date (release date; a person's birth date); only present when requested with Fields=PremiereDate. */
  PremiereDate?: string;
  SeriesName?: string;
  SeriesId?: string;
  SeasonId?: string;
  SeasonName?: string;
  ParentIndexNumber?: number;
  IndexNumber?: number;
  Overview?: string;
  Genres?: string[];
  OfficialRating?: string;
  CommunityRating?: number;
  RunTimeTicks?: number;
  ChildCount?: number;
  ImageTags?: ImageTags;
  ImageBlurHashes?: ImageBlurHashes;
  BackdropImageTags?: string[];
  ParentBackdropItemId?: string;
  ParentBackdropImageTags?: string[];
  ParentThumbItemId?: string;
  ParentThumbImageTag?: string;
  SeriesPrimaryImageTag?: string;
  UserData?: UserData;
  /** Only present when requested with Fields=People. */
  People?: Person[];
  /** Only present when requested with Fields=ProviderIds (Tmdb, Imdb, ...). */
  ProviderIds?: Record<string, string>;
  /** Only present when requested with Fields=MediaSources. */
  MediaSources?: MediaSource[];
  /** Trailer files stored next to the item in the library. */
  LocalTrailerCount?: number;
  /** Only present when requested with Fields=RemoteTrailers (usually YouTube links). */
  RemoteTrailers?: { Url?: string; Name?: string }[];
  /** Only present when requested with Fields=Trickplay: scrub preview tile sheets per media source and width. */
  Trickplay?: Record<string, Record<string, TrickplayInfo>>;
  /** Only present when requested with Fields=Chapters. */
  Chapters?: ChapterInfo[];
}

/** One width of scrub preview tile sheets (see jellyfin/trickplay.ts). */
/** A chapter as Jellyfin sends it. */
export interface ChapterInfo {
  StartPositionTicks: number;
  Name?: string;
  ImageTag?: string;
  ImageDateModified?: string;
}

export interface TrickplayInfo {
  Width: number;
  Height: number;
  TileWidth: number;
  TileHeight: number;
  ThumbnailCount: number;
  /** Milliseconds between two thumbnails. */
  Interval: number;
  Bandwidth?: number;
}

export interface ItemsResult {
  Items: BaseItem[];
  TotalRecordCount: number;
}

export interface PlayState {
  PositionTicks?: number;
  IsPaused?: boolean;
  CanSeek?: boolean;
  /** Jellyfin stream index of the audio the player reports using. */
  AudioStreamIndex?: number;
  /** Jellyfin stream index of the subtitles shown; -1 or missing for none. */
  SubtitleStreamIndex?: number;
  MediaSourceId?: string;
}

/** One entry of `GET /Sessions`. */
export interface RemoteSession {
  Id: string;
  DeviceId: string;
  DeviceName?: string;
  Client?: string;
  UserId?: string;
  LastActivityDate?: string;
  SupportsRemoteControl?: boolean;
  PlayableMediaTypes?: string[];
  NowPlayingItem?: BaseItem;
  PlayState?: PlayState;
}

export interface MediaStream {
  Type?: 'Video' | 'Audio' | 'Subtitle' | string;
  Codec?: string;
  Index?: number;
  DisplayTitle?: string;
  Title?: string;
  Language?: string;
  IsDefault?: boolean;
  IsForced?: boolean;
  /** Audio channel count (2 = stereo, 6 = 5.1). */
  Channels?: number;
  /** False for image subtitles (PGS, dvdsub). */
  IsTextSubtitleStream?: boolean;
  /** Video picture size in pixels. */
  Height?: number;
  Width?: number;
  /** "SDR" or "HDR". */
  VideoRange?: string;
  /** "SDR", "HDR10", "HDR10Plus", "HLG", "DOVI", "DOVIWithHDR10" and so on. */
  VideoRangeType?: string;
  /** Codec profile, e.g. "Dolby Digital Plus + Dolby Atmos" or "DTS-HD MA + DTS:X". */
  Profile?: string;
  ChannelLayout?: string;
}

/** One playable version of an item, from a PlaybackInfo response. */
export interface MediaSource {
  Id: string;
  Container?: string;
  SupportsDirectPlay?: boolean;
  SupportsDirectStream?: boolean;
  SupportsTranscoding?: boolean;
  DirectStreamUrl?: string;
  TranscodingUrl?: string;
  TranscodingSubProtocol?: string;
  MediaStreams?: MediaStream[];
  DefaultAudioStreamIndex?: number;
  DefaultSubtitleStreamIndex?: number;
}

export interface PlaybackInfoResponse {
  MediaSources: MediaSource[];
  PlaySessionId?: string;
  ErrorCode?: string;
}

export type PlayMethod = 'DirectPlay' | 'DirectStream' | 'Transcode';

/** What the phone tells Jellyfin about its own playback (start, progress, stopped). */
export interface PlaybackReport {
  itemId: string;
  mediaSourceId: string;
  playSessionId?: string;
  positionTicks: number;
  playMethod: PlayMethod;
  isPaused?: boolean;
  /** Jellyfin stream index of the audio being played. */
  audioStreamIndex?: number;
  /** Jellyfin stream index of the subtitles shown (ours or burned in); -1 for none. */
  subtitleStreamIndex?: number;
}
