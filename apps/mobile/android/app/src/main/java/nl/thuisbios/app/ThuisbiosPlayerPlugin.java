package nl.thuisbios.app;

import android.app.Activity;
import android.content.pm.ActivityInfo;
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
