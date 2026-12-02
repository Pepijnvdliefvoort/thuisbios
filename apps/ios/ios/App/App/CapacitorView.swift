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
        // The web app has its own navigation; no swipe-back gesture, no link previews.
        webView?.allowsBackForwardNavigationGestures = false
        webView?.allowsLinkPreview = false
        // The page is a fixed full-screen layout that scrolls inside its own container. The outer
        // scroll view must never move, bounce or inset the page, or it slides under the status bar.
        webView?.scrollView.bounces = false
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
    }

    override public var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        ThuisbiosViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
