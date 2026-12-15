package nl.thuisbios.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.wifi.WifiManager;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Foreground service for the lock-screen and notification media controls (see {@link ThuisbiosMediaPlugin}).
 *
 * It owns a {@link MediaSessionCompat} (metadata, position, actions) and a media-style notification. While playing
 * it runs in the foreground (type mediaPlayback) with a Wi-Fi lock and a partial wake lock, so the web view keeps
 * streaming with the screen off. Paused, it detaches from the foreground but keeps the notification so playback can
 * be resumed from it. Every press is sent to the web app, which does the actual playing.
 *
 * All work runs on the main thread; the artwork download runs on a background thread.
 */
public class MediaPlaybackService extends Service {

    /** What the web app currently plays. Times are in seconds. */
    static final class State {

        final String title;
        final String artist;
        final String artworkUrl;
        final double duration;
        final double position;
        final double rate;
        final boolean playing;
        final boolean hasPrevious;
        final boolean hasNext;

        State(
            String title,
            String artist,
            String artworkUrl,
            double duration,
            double position,
            double rate,
            boolean playing,
            boolean hasPrevious,
            boolean hasNext
        ) {
            this.title = title;
            this.artist = artist;
            this.artworkUrl = artworkUrl;
            this.duration = Math.max(0, duration);
            this.position = Math.max(0, position);
            this.rate = rate > 0 ? rate : 1.0;
            this.playing = playing;
            this.hasPrevious = hasPrevious;
            this.hasNext = hasNext;
        }
    }

    private static final String CHANNEL_ID = "playback";
    private static final int NOTIFICATION_ID = 4101;
    private static final double SEEK_SECONDS = 10;
    private static final int ARTWORK_MAX_PX = 512;

    private static final String ACTION_START = "nl.thuisbios.app.media.START";
    private static final String ACTION_PLAY = "nl.thuisbios.app.media.PLAY";
    private static final String ACTION_PAUSE = "nl.thuisbios.app.media.PAUSE";
    private static final String ACTION_PREVIOUS = "nl.thuisbios.app.media.PREVIOUS";
    private static final String ACTION_NEXT = "nl.thuisbios.app.media.NEXT";
    private static final String ACTION_BACK = "nl.thuisbios.app.media.BACK";
    private static final String ACTION_FORWARD = "nl.thuisbios.app.media.FORWARD";
    private static final String ACTION_DISMISS = "nl.thuisbios.app.media.DISMISS";
    /** Set on intents sent with startForegroundService: onStartCommand must then call startForeground first. */
    private static final String EXTRA_FOREGROUND_START = "nl.thuisbios.app.media.FOREGROUND_START";
    private static final long WAKE_LOCK_TIMEOUT_MS = 3L * 60 * 60 * 1000;

    /** The running service, so updates reach it directly (also from the background, without starting anything). */
    private static volatile WeakReference<MediaPlaybackService> running = new WeakReference<>(null);
    /** State handed to a service that is about to start. */
    private static State pending;
    /** True from startForegroundService until onStartCommand has called startForeground (or given up). */
    private static volatile boolean foregroundOwed;

    private final Handler main = new Handler(Looper.getMainLooper());
    private ExecutorService artworkLoader;
    private MediaSessionCompat session;
    private State state;
    private Bitmap artwork;
    private String artworkFor = "";
    private boolean foreground;
    private String notificationKey = "";
    private WifiManager.WifiLock wifiLock;
    private PowerManager.WakeLock wakeLock;

    // --- Entry points for the plugin (main thread) ---

    /** Shows or updates the controls. Starts the service when needed; never throws. */
    static void push(Context context, State state) {
        try {
            MediaPlaybackService service = running.get();
            if (service != null) {
                service.apply(state);
                return;
            }
            pending = state;
            Intent intent = new Intent(context, MediaPlaybackService.class).setAction(ACTION_START);
            if (state.playing) {
                // Only the web app in the foreground gets here for a new service (playback starts from a tap).
                foregroundOwed = true;
                intent.putExtra(EXTRA_FOREGROUND_START, true);
                ContextCompat.startForegroundService(context, intent);
            } else if (!foregroundOwed) {
                context.startService(intent);
            }
            // else: a foreground start is on its way and picks up the newest pending state.
        } catch (Exception e) {
            pending = null;
            foregroundOwed = false;
        }
    }

    /** Removes the controls and stops the service; never throws. */
    static void stop(Context context) {
        try {
            pending = null;
            MediaPlaybackService service = running.get();
            if (service != null) {
                service.clear();
            }
        } catch (Exception e) {
            // Best effort.
        }
    }

    // --- Service lifecycle ---

    @Override
    public void onCreate() {
        super.onCreate();
        running = new WeakReference<>(this);
        artworkLoader = Executors.newSingleThreadExecutor();
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, getString(R.string.media_channel_name), NotificationManager.IMPORTANCE_LOW);
            channel.setSound(null, null);
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
        session = new MediaSessionCompat(this, "Thuisbios");
        session.setCallback(new SessionCallback());
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        boolean foregroundStart = intent != null && intent.getBooleanExtra(EXTRA_FOREGROUND_START, false);
        State next = null;
        if (action == null || ACTION_START.equals(action)) {
            next = pending;
            pending = null;
        }
        if (foregroundStart) {
            // Started with startForegroundService: startForeground must come first, whatever happened since.
            foregroundOwed = false;
            if (!foreground && !tryStartForeground(buildNotification(next != null ? next : state))) {
                state = null;
                notificationKey = "";
                if (running.get() == this) running = new WeakReference<>(null);
                stopSelf();
                return START_NOT_STICKY;
            }
            if (next == null && state == null) {
                // Cleared (or nothing to show) in the meantime.
                clear();
                return START_NOT_STICKY;
            }
        }
        if (action == null || ACTION_START.equals(action)) {
            if (next != null) apply(next);
            return START_NOT_STICKY;
        }
        switch (action) {
            case ACTION_PLAY:
                ThuisbiosMediaPlugin.dispatch("play", null);
                break;
            case ACTION_PAUSE:
                ThuisbiosMediaPlugin.dispatch("pause", null);
                break;
            case ACTION_PREVIOUS:
                ThuisbiosMediaPlugin.dispatch("previous", null);
                break;
            case ACTION_NEXT:
                ThuisbiosMediaPlugin.dispatch("next", null);
                break;
            case ACTION_BACK:
                ThuisbiosMediaPlugin.dispatch("seekby", -SEEK_SECONDS);
                break;
            case ACTION_FORWARD:
                ThuisbiosMediaPlugin.dispatch("seekby", SEEK_SECONDS);
                break;
            case ACTION_DISMISS:
                clear();
                break;
            default:
                break;
        }
        if (state == null) stopSelf();
        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // The app was swiped away: its web view is gone, so there is nothing left to control.
        clear();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        releaseLocks();
        main.removeCallbacksAndMessages(null);
        if (artworkLoader != null) artworkLoader.shutdownNow();
        if (session != null) {
            try {
                session.setActive(false);
                session.release();
            } catch (Exception e) {
                // Best effort.
            }
            session = null;
        }
        MediaPlaybackService current = running.get();
        if (current == this) running = new WeakReference<>(null);
        super.onDestroy();
    }

    // --- State ---

    /** Applies a new state from the web app (main thread). */
    private void apply(State next) {
        if (session == null) return;
        State previous = state;
        state = next;
        if (!next.artworkUrl.equals(artworkFor)) {
            artworkFor = next.artworkUrl;
            artwork = null;
            loadArtwork(next.artworkUrl);
        }
        publishSession();
        String key = notificationKeyFor(next);
        if (next.playing) {
            // Re-entering the foreground (or the first time) also needs the notification.
            if (!foreground || !key.equals(notificationKey)) {
                notificationKey = key;
                startForegroundNow(buildNotification(next));
            }
            if (foreground) acquireLocks();
            else releaseLocks();
        } else {
            releaseLocks();
            boolean wasForeground = foreground;
            if (wasForeground) {
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_DETACH);
                foreground = false;
            }
            if (wasForeground || previous == null || !key.equals(notificationKey)) {
                notificationKey = key;
                notifyQuietly(buildNotification(next));
            }
        }
    }

    /** Removes the notification, releases the session and stops the service (main thread). */
    private void clear() {
        if (foregroundOwed) {
            // startForegroundService was called but onStartCommand has not run yet: it must call startForeground
            // before this service may stop, and it clears again when it finds no state.
            state = null;
            notificationKey = "";
            releaseLocks();
            return;
        }
        // A new update must start a fresh service, not land in this one while it stops.
        if (running.get() == this) running = new WeakReference<>(null);
        state = null;
        notificationKey = "";
        releaseLocks();
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        } catch (Exception e) {
            // Best effort.
        }
        foreground = false;
        try {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.cancel(NOTIFICATION_ID);
        } catch (Exception e) {
            // Best effort.
        }
        stopSelf();
    }

    private String notificationKeyFor(State s) {
        return s.title + "|" + s.artist + "|" + s.playing + "|" + s.hasPrevious + "|" + s.hasNext + "|" + (artwork != null);
    }

    /** Enters the foreground; false (and not foreground) when the system refuses. */
    private boolean tryStartForeground(Notification notification) {
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            foreground = true;
        } catch (Exception e) {
            foreground = false;
        }
        return foreground;
    }

    /** For an already running service: when the foreground is refused, show a plain notification instead. */
    private void startForegroundNow(Notification notification) {
        if (!tryStartForeground(notification)) notifyQuietly(notification);
    }

    private void notifyQuietly(Notification notification) {
        try {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.notify(NOTIFICATION_ID, notification);
        } catch (Exception e) {
            // Best effort.
        }
    }

    // --- Media session ---

    private void publishSession() {
        try {
            State s = state;
            if (s == null || session == null) return;
            MediaMetadataCompat.Builder meta = new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, s.title)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, s.artist)
                .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, s.title)
                .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, s.artist)
                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, s.duration > 0 ? (long) (s.duration * 1000) : -1L);
            if (artwork != null) {
                meta.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, artwork);
                meta.putBitmap(MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON, artwork);
            }
            session.setMetadata(meta.build());

            long actions =
                PlaybackStateCompat.ACTION_PLAY |
                PlaybackStateCompat.ACTION_PAUSE |
                PlaybackStateCompat.ACTION_PLAY_PAUSE |
                PlaybackStateCompat.ACTION_SEEK_TO |
                PlaybackStateCompat.ACTION_REWIND |
                PlaybackStateCompat.ACTION_FAST_FORWARD;
            if (s.hasPrevious) actions |= PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS;
            if (s.hasNext) actions |= PlaybackStateCompat.ACTION_SKIP_TO_NEXT;
            PlaybackStateCompat playback = new PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(
                    s.playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED,
                    (long) (s.position * 1000),
                    s.playing ? (float) s.rate : 0f
                )
                .build();
            session.setPlaybackState(playback);
        } catch (Exception e) {
            // Best effort.
        }
    }

    private final class SessionCallback extends MediaSessionCompat.Callback {

        @Override
        public void onPlay() {
            ThuisbiosMediaPlugin.dispatch("play", null);
        }

        @Override
        public void onPause() {
            ThuisbiosMediaPlugin.dispatch("pause", null);
        }

        @Override
        public void onStop() {
            ThuisbiosMediaPlugin.dispatch("pause", null);
        }

        @Override
        public void onSeekTo(long pos) {
            ThuisbiosMediaPlugin.dispatch("seekto", pos / 1000.0);
        }

        @Override
        public void onRewind() {
            ThuisbiosMediaPlugin.dispatch("seekby", -SEEK_SECONDS);
        }

        @Override
        public void onFastForward() {
            ThuisbiosMediaPlugin.dispatch("seekby", SEEK_SECONDS);
        }

        @Override
        public void onSkipToPrevious() {
            ThuisbiosMediaPlugin.dispatch("previous", null);
        }

        @Override
        public void onSkipToNext() {
            ThuisbiosMediaPlugin.dispatch("next", null);
        }
    }

    // --- Notification ---

    private Notification buildNotification(State s) {
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_playback)
            .setContentTitle(s == null ? "Thuisbios" : s.title)
            .setContentText(s == null ? "" : s.artist)
            .setLargeIcon(artwork)
            .setContentIntent(openAppIntent())
            .setDeleteIntent(servicePress(ACTION_DISMISS, 7))
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(s != null && s.playing);

        // Button order; the compact view shows back, play/pause and forward.
        int index = 0;
        int[] compact = new int[3];
        int compactCount = 0;
        if (s != null && s.hasPrevious) {
            builder.addAction(android.R.drawable.ic_media_previous, getString(R.string.media_previous), servicePress(ACTION_PREVIOUS, 1));
            index++;
        }
        builder.addAction(android.R.drawable.ic_media_rew, getString(R.string.media_back), servicePress(ACTION_BACK, 2));
        compact[compactCount++] = index++;
        if (s != null && s.playing) {
            builder.addAction(android.R.drawable.ic_media_pause, getString(R.string.media_pause), servicePress(ACTION_PAUSE, 3));
        } else {
            builder.addAction(android.R.drawable.ic_media_play, getString(R.string.media_play), servicePress(ACTION_PLAY, 4));
        }
        compact[compactCount++] = index++;
        builder.addAction(android.R.drawable.ic_media_ff, getString(R.string.media_forward), servicePress(ACTION_FORWARD, 5));
        compact[compactCount++] = index++;
        if (s != null && s.hasNext) {
            builder.addAction(android.R.drawable.ic_media_next, getString(R.string.media_next), servicePress(ACTION_NEXT, 6));
        }

        MediaStyle style = new MediaStyle().setShowActionsInCompactView(compact);
        if (session != null) style.setMediaSession(session.getSessionToken());
        builder.setStyle(style);
        return builder.build();
    }

    private PendingIntent servicePress(String action, int requestCode) {
        Intent intent = new Intent(this, MediaPlaybackService.class).setAction(action);
        return PendingIntent.getService(this, requestCode, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private PendingIntent openAppIntent() {
        Intent intent = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    // --- Artwork ---

    private void loadArtwork(final String url) {
        if (url.isEmpty() || artworkLoader == null) return;
        try {
            artworkLoader.execute(() -> {
                final Bitmap bitmap = downloadArtwork(url);
                if (bitmap == null) return;
                main.post(() -> {
                    if (session == null || !url.equals(artworkFor)) return;
                    artwork = bitmap;
                    publishSession();
                    if (state != null) {
                        notificationKey = notificationKeyFor(state);
                        if (foreground) {
                            startForegroundNow(buildNotification(state));
                        } else {
                            notifyQuietly(buildNotification(state));
                        }
                    }
                });
            });
        } catch (Exception e) {
            // Best effort (executor shut down).
        }
    }

    /** Downloads and scales the artwork; null on any failure. */
    private static Bitmap downloadArtwork(String address) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(address).openConnection();
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(8000);
            InputStream in = connection.getInputStream();
            java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int read;
            int total = 0;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > 8 * 1024 * 1024) return null;
                bytes.write(buffer, 0, read);
            }
            byte[] data = bytes.toByteArray();
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data, 0, data.length, bounds);
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;
            int sample = 1;
            while (Math.max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= ARTWORK_MAX_PX) sample *= 2;
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = sample;
            Bitmap decoded = BitmapFactory.decodeByteArray(data, 0, data.length, options);
            if (decoded == null) return null;
            int longest = Math.max(decoded.getWidth(), decoded.getHeight());
            if (longest <= ARTWORK_MAX_PX) return decoded;
            float scale = (float) ARTWORK_MAX_PX / longest;
            return Bitmap.createScaledBitmap(decoded, Math.max(1, Math.round(decoded.getWidth() * scale)), Math.max(1, Math.round(decoded.getHeight() * scale)), true);
        } catch (Exception | OutOfMemoryError e) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    // --- Locks ---

    @SuppressWarnings("deprecation")
    private void acquireLocks() {
        try {
            if (wifiLock == null) {
                WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wifi != null) {
                    wifiLock = wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "Thuisbios:playback");
                    wifiLock.setReferenceCounted(false);
                }
            }
            if (wifiLock != null && !wifiLock.isHeld()) wifiLock.acquire();
            if (wakeLock == null) {
                PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (power != null) {
                    wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Thuisbios:playback");
                    wakeLock.setReferenceCounted(false);
                }
            }
            // With a timeout, so a missed release cannot hold the CPU forever; every playing update refreshes it.
            if (wakeLock != null) wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
        } catch (Exception e) {
            // Best effort.
        }
    }

    private void releaseLocks() {
        try {
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (Exception e) {
            // Best effort.
        }
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception e) {
            // Best effort.
        }
    }
}
