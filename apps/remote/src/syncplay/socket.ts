import { parseSyncPlayMessage, type SyncPlayMessage } from './protocol';

/** Reconnect delay for the nth failed attempt (0 based): 1 s, 2 s, 5 s, 10 s, then 30 s. */
const BACKOFF_MS = [1000, 2000, 5000, 10_000, 30_000];
export const reconnectDelayMs = (attempt: number): number => BACKOFF_MS[Math.max(0, Math.min(attempt, BACKOFF_MS.length - 1))];

/** Keep-alive interval for a server `ForceKeepAlive` of `seconds` (half of it, at least 1 s), like the TV app. */
export const keepAliveIntervalMs = (seconds: number): number => Math.max(1000, Math.round((seconds * 1000) / 2));
/** Used until the server's ForceKeepAlive says otherwise. */
const DEFAULT_KEEP_ALIVE_MS = 30_000;

/** `ws://host/socket?...` for a server URL (https becomes wss). `api_key` is the legacy name, `ApiKey` the 10.11+ one. */
export function socketUrl(serverUrl: string, token: string, deviceId: string): string {
  return `${serverUrl.replace(/^http/, 'ws')}/socket?api_key=${encodeURIComponent(token)}&ApiKey=${encodeURIComponent(token)}&deviceId=${encodeURIComponent(deviceId)}`;
}

export type SocketStatus = 'closed' | 'connecting' | 'open';

/** One decoded frame from the server (`MessageType` and `Data`, anything else is ignored). */
export interface SocketMessage {
  MessageType?: string;
  Data?: unknown;
}

export interface ServerSocketOptions {
  serverUrl: string;
  token: string;
  deviceId: string;
  /** Injectable for tests. */
  WebSocketCtor?: typeof WebSocket;
}

/**
 * The ONE Jellyfin WebSocket of a signed-in session. It answers the server's keep-alive request, reconnects with
 * backoff (capped at 30 s) and fans every message out to its listeners: SyncPlay and live updates.
 */
export interface ServerSocket {
  /** Starts connecting (no-op when already started) and keeps reconnecting until `stop()`. */
  start(): void;
  /** Closes for good and stops reconnecting. */
  stop(): void;
  status(): SocketStatus;
  /** Listens to every message; returns the unsubscribe function. */
  subscribe(listener: (msg: SocketMessage) => void): () => void;
  /** Listens to status changes (a reconnect shows as connecting -> open again). */
  subscribeStatus(listener: (status: SocketStatus) => void): () => void;
  /** Connects again now, skipping the backoff wait. With `force` an open socket is replaced too (it may be dead after the app slept). */
  reconnect(force?: boolean): void;
}

export function createServerSocket(opts: ServerSocketOptions): ServerSocket {
  const Ctor = opts.WebSocketCtor ?? WebSocket;
  let ws: WebSocket | null = null;
  let started = false;
  let status: SocketStatus = 'closed';
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let keepAliveTimer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<(msg: SocketMessage) => void>();
  const statusListeners = new Set<(status: SocketStatus) => void>();

  const setStatus = (s: SocketStatus) => {
    if (status === s) return;
    status = s;
    statusListeners.forEach((fn) => fn(s));
  };
  const clearKeepAlive = () => {
    if (keepAliveTimer !== undefined) clearInterval(keepAliveTimer);
    keepAliveTimer = undefined;
  };
  const startKeepAlive = (socket: WebSocket, ms: number) => {
    clearKeepAlive();
    keepAliveTimer = setInterval(() => {
      if (socket.readyState === 1) socket.send(JSON.stringify({ MessageType: 'KeepAlive' }));
    }, ms);
  };
  const clearRetry = () => {
    if (retryTimer !== undefined) clearTimeout(retryTimer);
    retryTimer = undefined;
  };
  const detach = () => {
    const socket = ws;
    ws = null;
    clearKeepAlive();
    if (socket) {
      socket.onclose = null;
      socket.onmessage = null;
      socket.onopen = null;
      try {
        socket.close();
      } catch {
        // Already closed.
      }
    }
  };

  const schedule = () => {
    if (!started) return;
    clearRetry();
    retryTimer = setTimeout(connect, reconnectDelayMs(attempt));
    attempt++;
  };

  function connect() {
    if (!started) return;
    retryTimer = undefined;
    setStatus('connecting');
    let socket: WebSocket;
    try {
      socket = new Ctor(socketUrl(opts.serverUrl, opts.token, opts.deviceId));
    } catch {
      setStatus('closed');
      schedule();
      return;
    }
    ws = socket;
    socket.onopen = () => {
      if (ws !== socket) return;
      attempt = 0;
      startKeepAlive(socket, DEFAULT_KEEP_ALIVE_MS);
      setStatus('open');
    };
    socket.onmessage = (event) => {
      if (ws !== socket) return;
      let json: SocketMessage | null = null;
      try {
        json = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (!json || typeof json !== 'object') return;
      if (json.MessageType === 'ForceKeepAlive') {
        if (typeof json.Data === 'number') startKeepAlive(socket, keepAliveIntervalMs(json.Data));
        return;
      }
      listeners.forEach((fn) => fn(json as SocketMessage));
    };
    socket.onclose = () => {
      if (ws !== socket) return;
      ws = null;
      clearKeepAlive();
      setStatus('closed');
      schedule();
    };
    socket.onerror = () => undefined;
  }

  return {
    start() {
      if (started) return;
      started = true;
      attempt = 0;
      connect();
    },
    stop() {
      started = false;
      clearRetry();
      detach();
      setStatus('closed');
    },
    status: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    subscribeStatus(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    reconnect(force = false) {
      if (!started) return;
      if (status === 'open' && !force) return;
      if (status === 'connecting' && !force && retryTimer === undefined) return;
      clearRetry();
      detach();
      attempt = 0;
      connect();
    },
  };
}

export interface SyncPlaySocketOptions {
  /** The session's shared socket. */
  socket: ServerSocket;
  onMessage: (msg: SyncPlayMessage) => void;
  /** Called on every status change. A reconnect shows as connecting -> open again. */
  onStatus?: (status: SocketStatus) => void;
}

export interface SyncPlaySocket {
  /**
   * Starts listening (and starts the shared socket when it is not running) and resolves once it is open, so New /
   * Join can be posted without missing the replies. The promise rejects if `close()` is called before it opens.
   */
  open(): Promise<void>;
  /** Stops listening. The shared socket itself stays up for the other listeners. */
  close(): void;
  status(): SocketStatus;
}

/** SyncPlay's view of the shared socket: delivers parsed SyncPlay messages (everything else is dropped). */
export function createSyncPlaySocket(opts: SyncPlaySocketOptions): SyncPlaySocket {
  const { socket } = opts;
  let unsubscribe: Array<() => void> = [];
  let pending: { promise: Promise<void>; resolve: () => void; reject: (e: Error) => void } | null = null;

  const settle = (s: SocketStatus) => {
    opts.onStatus?.(s);
    if (s === 'open') {
      pending?.resolve();
      pending = null;
    }
  };

  return {
    open() {
      const open = socket.status() === 'open';
      if (!pending && !open) {
        let resolve!: () => void;
        let reject!: (e: Error) => void;
        const promise = new Promise<void>((res, rej) => {
          resolve = res;
          reject = rej;
        });
        pending = { promise, resolve, reject };
        promise.catch(() => undefined);
      }
      if (unsubscribe.length === 0) {
        unsubscribe = [
          socket.subscribe((raw) => {
            const msg = parseSyncPlayMessage(raw);
            if (msg) opts.onMessage(msg);
          }),
          socket.subscribeStatus(settle),
        ];
        socket.start();
      }
      return socket.status() === 'open' ? Promise.resolve() : pending!.promise;
    },
    close() {
      unsubscribe.forEach((fn) => fn());
      unsubscribe = [];
      pending?.reject(new Error('SyncPlay socket closed'));
      pending = null;
    },
    status: () => (unsubscribe.length > 0 ? socket.status() : 'closed'),
  };
}
