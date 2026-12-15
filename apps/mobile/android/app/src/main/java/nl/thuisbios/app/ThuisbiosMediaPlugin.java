package nl.thuisbios.app;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;

/**
 * Capacitor plugin "ThuisbiosMedia", used by the phone web app (apps/remote/src/nativeMedia.ts).
 *
 * Android's web view has no Media Session API, so the web app mirrors what it plays to this plugin. The plugin hands
 * it to {@link MediaPlaybackService}, which shows the lock-screen and notification controls and keeps playback alive
 * with the screen off. Presses on those controls come back as the {@code mediaAction} event.
 *
 * <ul>
 *   <li>{@code isAvailable()} resolves {@code { value: true }}. Shells without this plugin reject the call.</li>
 *   <li>{@code update({ title, artist, artworkUrl, duration, position, rate, playing, hasPrevious, hasNext })}
 *       (seconds, numbers).</li>
 *   <li>{@code clear()} removes the notification and stops the service.</li>
 *   <li>Event {@code mediaAction}: {@code { action: 'play'|'pause'|'seekby'|'seekto'|'previous'|'next', seconds? }}.</li>
 * </ul>
 *
 * Every method resolves and never throws.
 */
@CapacitorPlugin(name = "ThuisbiosMedia")
public class ThuisbiosMediaPlugin extends Plugin {

    private static volatile WeakReference<ThuisbiosMediaPlugin> instance = new WeakReference<>(null);
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        instance = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        try {
            ThuisbiosMediaPlugin current = instance.get();
            if (current == this) instance = new WeakReference<>(null);
            // The web view is gone with the activity, so there is nothing left to control.
            MediaPlaybackService.stop(getContext());
        } catch (Exception e) {
            // Best effort.
        }
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("value", true);
        call.resolve(result);
    }

    @PluginMethod
    public void update(PluginCall call) {
        try {
            final MediaPlaybackService.State state = new MediaPlaybackService.State(
                orEmpty(call.getString("title", "")),
                orEmpty(call.getString("artist", "")),
                orEmpty(call.getString("artworkUrl", "")),
                number(call.getDouble("duration", 0.0), 0.0),
                number(call.getDouble("position", 0.0), 0.0),
                number(call.getDouble("rate", 1.0), 1.0),
                Boolean.TRUE.equals(call.getBoolean("playing", false)),
                Boolean.TRUE.equals(call.getBoolean("hasPrevious", false)),
                Boolean.TRUE.equals(call.getBoolean("hasNext", false))
            );
            final Context context = getContext();
            MAIN.post(() -> MediaPlaybackService.push(context, state));
        } catch (Exception e) {
            // Best effort: the player works without notification controls.
        }
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        try {
            final Context context = getContext();
            MAIN.post(() -> MediaPlaybackService.stop(context));
        } catch (Exception e) {
            // Best effort.
        }
        call.resolve();
    }

    /** Sends a lock-screen or notification press to the web app. Called by the service; never throws. */
    static void dispatch(String action, Double seconds) {
        try {
            ThuisbiosMediaPlugin plugin = instance.get();
            if (plugin == null) return;
            plugin.emit(action, seconds);
        } catch (Exception e) {
            // Best effort.
        }
    }

    private void emit(String action, Double seconds) {
        JSObject data = new JSObject();
        data.put("action", action);
        if (seconds != null) data.put("seconds", seconds.doubleValue());
        notifyListeners("mediaAction", data);
    }

    private static String orEmpty(String value) {
        return value == null ? "" : value;
    }

    private static double number(Double value, double fallback) {
        return value == null || value.isNaN() || value.isInfinite() ? fallback : value;
    }
}
