import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { JellyfinClient } from './jellyfin/client';
import type { BaseItem, Session } from './jellyfin/types';
import type { LiveChange } from './liveUpdates';
import type { ProgressSync } from './offline/progressSync';
import type { DownloadsApi } from './offline/useDownloads';
import type { RequestsState } from './useRequests';
import type { PrivacyApi } from './usePrivateLibrary';
import type { SyncPlayApp } from './useSyncPlay';
import type { TvApi } from './useTv';

export interface AppContext {
  /** The Jellyfin client for the screens: its lists leave out the private library while that is hidden. */
  client: JellyfinClient;
  /** The private library (hidden by default) and the switch that shows it on this device. */
  privacy: PrivacyApi;
  session: Session;
  tv: TvApi;
  /** Watch together (Jellyfin SyncPlay): the group this device is in and the actions around it. */
  syncplay: SyncPlayApp;
  /** Title requests (sent from Search) and the admin's open count. */
  requests: RequestsState;
  /** Offline downloads: the queue, live progress and the actions. Phone only in the UI. */
  downloads: DownloadsApi;
  /** Increments each time playback ends (TV stopped or phone Player closed), so screens can refresh. */
  playbackEnded: number;
  /** Increments when the user marks something watched or unwatched, so Home can refresh its rows. */
  libraryChanged: number;
  /** Tells Home that watched state changed. */
  refreshLibrary(): void;
  /** Listens to quiet server-pushed changes (debounced); returns the unsubscribe function. Reload visible data without a skeleton. */
  onLiveChange(listener: (change: LiveChange) => void): () => void;
  openItem(id: string): void;
  /** Opens a person's screen (from the cast row on Details). */
  openPerson(id: string, name: string): void;
  openNowPlaying(): void;
  /** Plays an item in the app's own player on this device (the phone, or the desktop browser). A finished download of it plays from the device, unless `remote` asks for the server's stream (watch together). */
  playHere(item: BaseItem, startTicks: number, remote?: boolean): void;
  /** Opens the Connect TV screen (enter the Quick Connect code shown on the TV). */
  openConnectTv(): void;
  /** Opens the owner's list of requests (account menu). */
  openRequests(): void;
  /** Plays a finished download in the normal player, resuming from the newest saved position. Works offline. */
  playDownload(id: string): Promise<void>;
  /** Sends watch progress made offline to Jellyfin (queued by the player), now if the device is online. */
  progress: ProgressSync;
  /** True while the phone is offline and Downloads is the only main screen (never on a desktop). */
  offline: boolean;
  toast(message: string): void;
}

export const Ctx = createContext<AppContext | null>(null);

export function useApp(): AppContext {
  const value = useContext(Ctx);
  if (!value) throw new Error('useApp outside provider');
  return value;
}
