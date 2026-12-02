import SwiftUI
import WebKit
import Capacitor

/// Capacitor bridge view controller with the web view settings picture-in-picture needs.
/// Capacitor already enables inline playback and autoplay; the rest is set explicitly so it
/// does not depend on WebKit defaults. The element Fullscreen API is turned off so the web
/// view behaves like iPhone Safari.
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
