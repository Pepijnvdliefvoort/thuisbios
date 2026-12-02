import SwiftUI
import WebKit
import Capacitor

/// Capacitor bridge view controller with the web view settings picture-in-picture needs.
/// Capacitor already enables inline playback and autoplay; the rest is set explicitly so it
/// does not depend on WebKit defaults. The element Fullscreen API is turned off so the web
/// view behaves like iPhone Safari.
///
/// Automatic picture-in-picture: when the app is about to leave the foreground while a video is
/// playing, the video is put into PiP; when the app becomes active again, a PiP that was started
/// this way is ended. This runs as self-contained JavaScript, so the hosted web app needs no
/// changes. Apple says programmatic PiP in a WKWebView needs a user gesture, so this is best
/// effort and may be refused by iOS; the manual PiP button in the player stays as the fallback.
public class ThuisbiosViewController: CAPBridgeViewController {
    override public func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let configuration = super.webViewConfiguration(for: instanceConfiguration)
        configuration.allowsInlineMediaPlayback = true
        configuration.allowsPictureInPictureMediaPlayback = true
        // The web app autoplays the next episode.
        configuration.mediaTypesRequiringUserActionForPlayback = []
        // Capacitor enables the element Fullscreen API, which iPhone Safari does not have. The
        // web app then calls document.documentElement.requestFullscreen() when playback starts,
        // a path never used on iPhone, and the app crashed on starting a video. Turning it off
        // makes the web view behave like iPhone Safari (the player handles orientation itself).
        configuration.preferences.isElementFullscreenEnabled = false
        return configuration
    }

    override public func capacitorDidLoad() {
        // The phone web app keeps its screens in browser history (pushState in apps/remote/src/nav.ts,
        // which already tells an iOS swipe-back pop from its own Back button), so the system edge swipe
        // goes back one screen, as in Safari and the home-screen app. The start page uses
        // location.replace, so swiping back never returns to it.
        webView?.allowsBackForwardNavigationGestures = true
        // No link previews.
        webView?.allowsLinkPreview = false
        // The page is a fixed full-screen layout that scrolls inside its own container. The outer
        // scroll view must never move, bounce or inset the page, or it slides under the status bar.
        webView?.scrollView.bounces = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
        hideScrollEdgeEffects()

        // willResignActive (not didEnterBackground) because PiP must start before the app is
        // backgrounded. Trade-off: it also fires when Control Center or Notification Center is
        // pulled down, so a playing video can enter PiP then too; it is ended on return.
        NotificationCenter.default.addObserver(
            self, selector: #selector(appWillResignActive),
            name: UIApplication.willResignActiveNotification, object: nil)
        NotificationCenter.default.addObserver(
            self, selector: #selector(appDidBecomeActive),
            name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    @objc private func appWillResignActive() {
        guard UIApplication.shared.applicationState == .active else { return }
        let js = """
        (function () {
          try {
            var v = Array.from(document.querySelectorAll('video')).find(function (v) {
              return !v.paused && !v.ended && v.readyState >= 2;
            });
            if (!v) return 'no-playing-video';
            if (typeof v.webkitSetPresentationMode !== 'function') return 'unsupported';
            if (!(v.webkitSupportsPresentationMode && v.webkitSupportsPresentationMode('picture-in-picture'))) return 'pip-unsupported';
            if (v.webkitPresentationMode === 'picture-in-picture') return 'already-pip';
            try { v.autoPictureInPicture = true; } catch (e) {}
            v.webkitSetPresentationMode('picture-in-picture');
            window.__thuisbiosAutoPip = true;
            return 'pip-requested';
          } catch (e) {
            return 'error: ' + e;
          }
        })();
        """
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc private func appDidBecomeActive() {
        let js = """
        (function () {
          try {
            if (!window.__thuisbiosAutoPip) return 'not-auto';
            window.__thuisbiosAutoPip = false;
            var v = Array.from(document.querySelectorAll('video')).find(function (v) {
              return v.webkitPresentationMode === 'picture-in-picture';
            });
            if (!v) return 'no-pip-video';
            v.webkitSetPresentationMode('inline');
            return 'inline-requested';
          } catch (e) {
            return 'error: ' + e;
          }
        })();
        """
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    override public func viewDidLoad() {
        super.viewDidLoad()
        hideScrollEdgeEffects()
    }

    override public func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        hideScrollEdgeEffects()
    }

    /// iOS 26 added UIScrollView scroll edge effects, and WKWebView's scroll view applies a blur
    /// and fade under the status bar and at the bottom. The web app paints its own opaque
    /// status-bar strip and bottom tab bar, so the system fade only made the header look cut off
    /// (logo and buttons clipped). Hide both effects. This runs from capacitorDidLoad, viewDidLoad
    /// and viewWillAppear because the web view may be replaced or reconfigured before it is final.
    private func hideScrollEdgeEffects() {
        if #available(iOS 26.0, *) {
            webView?.scrollView.topEdgeEffect.isHidden = true
            webView?.scrollView.bottomEdgeEffect.isHidden = true
        }
    }

    override public var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        ThuisbiosViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
