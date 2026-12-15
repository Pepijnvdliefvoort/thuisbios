package nl.thuisbios.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.provider.Settings;
import android.view.Window;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor plugin "ThuisbiosPlayer", used by the phone web app's player (apps/remote/src/nativePlayer.ts).
 *
 * <ul>
 *   <li>Orientation: the web view has no reliable orientation lock, so the web app asks the activity to turn the
 *       real screen (sensor landscape, both sides, or sensor portrait). The activity lists
 *       {@code orientation|screenSize} in configChanges, so it is not recreated.</li>
 *   <li>Brightness: the window's own brightness. Android applies it only while our window is shown, so leaving the
 *       app restores the user's brightness by itself.</li>
 *   <li>Picture-in-picture: the web view has no PiP API, so the web app reports whether a video is playing
 *       ({@code setPip}) and the activity floats the whole window when the user leaves the app. The web page then
 *       shows only the video. {@code pipChange} tells the page when the window floats, was expanded, or was closed.</li>
 * </ul>
 *
 * Every method resolves; all window work runs on the UI thread.
 */
@CapacitorPlugin(name = "ThuisbiosPlayer")
public class ThuisbiosPlayerPlugin extends Plugin {

    @PluginMethod
    public void lockOrientation(PluginCall call) {
        final boolean portrait = "portrait".equals(call.getString("orientation", "landscape"));
        runOnUi(call, activity ->
            activity.setRequestedOrientation(
                portrait ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            )
        );
    }

    @PluginMethod
    public void unlockOrientation(PluginCall call) {
        runOnUi(call, activity -> activity.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
    }

    @PluginMethod
    public void getBrightness(final PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null) {
            reply(call, 0.5f);
            return;
        }
        activity.runOnUiThread(() -> {
            float value = 0.5f;
            try {
                float window = activity.getWindow().getAttributes().screenBrightness;
                if (window >= 0f) {
                    value = window;
                } else {
                    value = Settings.System.getInt(activity.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS) / 255f;
                }
            } catch (Exception e) {
                value = 0.5f;
            }
            reply(call, Math.min(1f, Math.max(0f, value)));
        });
    }

    @PluginMethod
    public void setBrightness(PluginCall call) {
        final Double requested = call.getDouble("value", 0.5);
        final float value = (float) Math.min(1.0, Math.max(0.01, requested == null ? 0.5 : requested));
        runOnUi(call, activity -> {
            Window window = activity.getWindow();
            WindowManager.LayoutParams params = window.getAttributes();
            params.screenBrightness = value;
            window.setAttributes(params);
        });
    }

    @PluginMethod
    public void restoreBrightness(PluginCall call) {
        runOnUi(call, activity -> {
            Window window = activity.getWindow();
            WindowManager.LayoutParams params = window.getAttributes();
            params.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
            window.setAttributes(params);
        });
    }

    /** Whether this phone can float the app. Old shells do not have this method, so the web app treats an error as no. */
    @PluginMethod
    public void isPipSupported(final PluginCall call) {
        boolean supported = false;
        try {
            Activity activity = getActivity();
            supported = activity instanceof MainActivity && ((MainActivity) activity).isPipSupported();
        } catch (Exception e) {
            supported = false;
        }
        JSObject result = new JSObject();
        result.put("value", supported);
        call.resolve(result);
    }

    /** The web app tells whether a video is playing in the player and how big the picture is (for the aspect ratio). */
    @PluginMethod
    public void setPip(PluginCall call) {
        final boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
        final Integer w = call.getInt("width", 0);
        final Integer h = call.getInt("height", 0);
        final int width = w == null ? 0 : w;
        final int height = h == null ? 0 : h;
        runOnUi(call, activity -> {
            if (activity instanceof MainActivity) ((MainActivity) activity).setPipState(active, width, height);
        });
    }

    /** Floats the app now (the player's button). Resolves {@code ok: false} when the system refuses. */
    @PluginMethod
    public void enterPip(final PluginCall call) {
        final Activity activity = getActivity();
        if (!(activity instanceof MainActivity)) {
            replyOk(call, false);
            return;
        }
        activity.runOnUiThread(() -> {
            boolean ok = false;
            try {
                ok = ((MainActivity) activity).enterPipNow();
            } catch (Exception e) {
                ok = false;
            }
            replyOk(call, ok);
        });
    }

    /**
     * The start page hands over the server address just before it opens it. Capacitor only injects its bridge script
     * into the app's own origin on Android, so the server page would get no window.Capacitor (and none of our plugins).
     * Resolves {@code ok: true} when the origin was saved and registered; never throws.
     */
    @PluginMethod
    public void trustServer(final PluginCall call) {
        boolean ok = false;
        try {
            final String origin = originOf(call.getString("url"));
            final Activity activity = getActivity();
            if (origin != null && activity instanceof MainActivity) {
                activity.getSharedPreferences(MainActivity.PREFS, Activity.MODE_PRIVATE).edit().putString(MainActivity.KEY_SERVER_ORIGIN, origin).apply();
                activity.runOnUiThread(() -> ((MainActivity) activity).injectBridgeInto(origin));
                ok = true;
            }
        } catch (Exception e) {
            ok = false;
        }
        replyOk(call, ok);
    }

    /** scheme://host[:port] for an http(s) address that is not the app's own origin, else null. */
    static String originOf(String url) {
        if (url == null) return null;
        try {
            Uri uri = Uri.parse(url.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null) return null;
            scheme = scheme.toLowerCase(java.util.Locale.ROOT);
            if (!scheme.equals("http") && !scheme.equals("https")) return null;
            host = host.toLowerCase(java.util.Locale.ROOT);
            if (host.equals("localhost")) return null;
            int port = uri.getPort();
            String hostPart = host.contains(":") ? "[" + host + "]" : host;
            return scheme + "://" + hostPart + (port > 0 ? ":" + port : "");
        } catch (Exception e) {
            return null;
        }
    }

    /** Called by the activity: the window floats ({@code inPip}) or not, and {@code dismissed} when it was closed. */
    void emitPip(boolean inPip, boolean dismissed) {
        JSObject data = new JSObject();
        data.put("inPip", inPip);
        data.put("dismissed", dismissed);
        notifyListeners("pipChange", data);
    }

    private static void replyOk(PluginCall call, boolean ok) {
        JSObject result = new JSObject();
        result.put("ok", ok);
        call.resolve(result);
    }

    private interface UiWork {
        void run(Activity activity);
    }

    /** Runs the work on the UI thread and resolves the call, also when the work fails. */
    private void runOnUi(final PluginCall call, final UiWork work) {
        final Activity activity = getActivity();
        if (activity == null) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                work.run(activity);
            } catch (Exception e) {
                // Best effort: the player works without it.
            }
            call.resolve();
        });
    }

    private static void reply(PluginCall call, float value) {
        JSObject result = new JSObject();
        result.put("value", (double) value);
        call.resolve(result);
    }
}
