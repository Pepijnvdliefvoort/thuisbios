package nl.thuisbios.app;

import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.FrameLayout;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {

    /** Android only allows aspect ratios between 1:2.39 and 2.39:1. */
    private static final double MAX_PIP_RATIO = 2.39;

    /** A video is playing in the player (reported by the web app): leaving the app floats it. */
    private boolean pipActive = false;
    private int pipWidth = 16;
    private int pipHeight = 9;
    /** The window is floating right now (set by the system's mode callback). */
    private boolean inPip = false;
    /** The window just stopped floating; onResume (expanded) or onStop (closed) comes next. */
    private boolean leftPip = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Our own plugin (real landscape, screen brightness). Plugins must be registered before super.onCreate.
        registerPlugin(ThuisbiosPlayerPlugin.class);
        registerPlugin(ThuisbiosMediaPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        Bridge bridge = getBridge();
        if (bridge == null) return;
        WebView webView = bridge.getWebView();
        // The player reuses one <video> element and starts the next episode from script, without a tap.
        webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        webView.setWebChromeClient(new FullscreenChromeClient(bridge));
    }

    /** Whether this phone can float the app (Android 8+ with the picture-in-picture feature). */
    boolean isPipSupported() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
    }

    /** Stores what the web app reports and gives it to the system, so Android 12+ floats the video by itself on leaving. */
    void setPipState(boolean active, int width, int height) {
        pipActive = active;
        if (width > 0 && height > 0) {
            pipWidth = width;
            pipHeight = height;
        }
        updatePipParams();
    }

    /** The aspect ratio of the video, clamped to what Android accepts (16:9 when unknown). */
    private Rational pipRatio() {
        double ratio = (double) pipWidth / (double) pipHeight;
        if (ratio > MAX_PIP_RATIO) return new Rational(239, 100);
        if (ratio < 1.0 / MAX_PIP_RATIO) return new Rational(100, 239);
        return new Rational(pipWidth, pipHeight);
    }

    private void updatePipParams() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !isPipSupported()) return;
        try {
            PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder().setAspectRatio(pipRatio());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                builder.setAutoEnterEnabled(pipActive).setSeamlessResizeEnabled(false);
            }
            setPictureInPictureParams(builder.build());
        } catch (IllegalStateException | IllegalArgumentException e) {
            // Not allowed right now; the player works without it.
        }
    }

    /** Floats the app now (the player's button). Returns whether the system accepted. */
    boolean enterPipNow() {
        if (!isPipSupported()) return false;
        try {
            return enterPictureInPictureMode(
                new PictureInPictureParams.Builder().setAspectRatio(pipRatio()).build()
            );
        } catch (IllegalStateException | IllegalArgumentException e) {
            return false;
        }
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        // Android 12+ floats by itself (auto enter); before that the activity must ask when the user leaves.
        if (pipActive && Build.VERSION.SDK_INT < Build.VERSION_CODES.S) enterPipNow();
    }

    @Override
    public void onPictureInPictureModeChanged(boolean isInPictureInPictureMode, Configuration newConfig) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig);
        boolean was = inPip;
        inPip = isInPictureInPictureMode;
        if (isInPictureInPictureMode) {
            leftPip = false;
            emitPip(true, false);
        } else if (was) {
            // Expanding and closing both end here while the activity is still started (only paused), so the two cannot
            // be told apart yet: show the full page now, and let onStop (closed) or onResume (expanded) decide.
            leftPip = true;
            emitPip(false, false);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        leftPip = false;
    }

    @Override
    public void onStop() {
        super.onStop();
        // The floating window was closed (it stops the activity; expanding resumes it instead). Some Android versions
        // stop the activity before the mode callback, so also check the window that is still floating.
        if (inPip || leftPip) {
            inPip = false;
            leftPip = false;
            emitPip(false, true);
        }
    }

    private void emitPip(boolean floating, boolean dismissed) {
        try {
            Bridge bridge = getBridge();
            if (bridge == null) return;
            PluginHandle handle = bridge.getPlugin("ThuisbiosPlayer");
            if (handle != null && handle.getInstance() instanceof ThuisbiosPlayerPlugin) {
                ((ThuisbiosPlayerPlugin) handle.getInstance()).emitPip(floating, dismissed);
            }
        } catch (Exception e) {
            // Best effort: the web page only loses the hint.
        }
    }

    /**
     * Capacitor's own chrome client hides every fullscreen request at once (it calls onCustomViewHidden), so the
     * player's fullscreen button would do nothing. This one shows the fullscreen view over the whole window and
     * hides the system bars while it is up; everything else (file picker, permissions, dialogs) is inherited.
     */
    private class FullscreenChromeClient extends BridgeWebChromeClient {

        private View customView;
        private WebChromeClient.CustomViewCallback customViewCallback;

        FullscreenChromeClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public void onShowCustomView(View view, WebChromeClient.CustomViewCallback callback) {
            if (customView != null) {
                callback.onCustomViewHidden();
                return;
            }
            customView = view;
            customViewCallback = callback;
            ((FrameLayout) getWindow().getDecorView()).addView(
                view,
                new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            );
            setSystemBarsHidden(true);
        }

        @Override
        public void onHideCustomView() {
            if (customView == null) return;
            ((FrameLayout) getWindow().getDecorView()).removeView(customView);
            customView = null;
            setSystemBarsHidden(false);
            if (customViewCallback != null) customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }

        private void setSystemBarsHidden(boolean hidden) {
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            if (hidden) {
                controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsetsCompat.Type.systemBars());
            } else {
                controller.show(WindowInsetsCompat.Type.systemBars());
            }
        }
    }
}
