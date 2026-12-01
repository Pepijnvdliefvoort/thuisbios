import SwiftUI
import WebKit
import Capacitor

/// Capacitor bridge view controller with the web view settings picture-in-picture needs.
/// Capacitor already enables inline playback and autoplay; the rest is set explicitly so it
/// does not depend on WebKit defaults.
public class ThuisbiosViewController: CAPBridgeViewController {
    override public func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let configuration = super.webViewConfiguration(for: instanceConfiguration)
        configuration.allowsInlineMediaPlayback = true
        configuration.allowsPictureInPictureMediaPlayback = true
        // The web app autoplays the next episode.
        configuration.mediaTypesRequiringUserActionForPlayback = []
        return configuration
    }

    override public func capacitorDidLoad() {
        // The web app has its own navigation; no swipe-back gesture, no link previews.
        webView?.allowsBackForwardNavigationGestures = false
        webView?.allowsLinkPreview = false
    }

    override public var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        ThuisbiosViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
