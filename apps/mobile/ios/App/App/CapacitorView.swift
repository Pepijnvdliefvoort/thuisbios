import SwiftUI
import UIKit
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
        // Our own plugin for the player: real landscape and screen brightness (see ThuisbiosPlayerPlugin).
        bridge?.registerPluginInstance(ThuisbiosPlayerPlugin())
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

/// Capacitor plugin "ThuisbiosPlayer", used by the phone web app's player (apps/remote/src/nativePlayer.ts).
///
/// - Orientation: iOS has no web orientation lock, so the web app asks the app to turn the real screen.
///   `lockOrientation` limits the bridge view controller to both landscape sides (or portrait) and asks the
///   window scene to turn; `unlockOrientation` puts the original list back so the app follows the device again.
/// - Brightness: `setBrightness` changes the screen brightness (the first change remembers the original),
///   `restoreBrightness` puts it back. iOS keeps an app's brightness system-wide, so the plugin also restores
///   the original when the app resigns active and applies the app's value again when it becomes active.
///
/// Every method resolves and all UIKit work runs on the main thread.
@objc(ThuisbiosPlayerPlugin)
public class ThuisbiosPlayerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ThuisbiosPlayerPlugin"
    public let jsName = "ThuisbiosPlayer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "lockOrientation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlockOrientation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getBrightness", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBrightness", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restoreBrightness", returnType: CAPPluginReturnPromise)
    ]

    /// The supported orientations the bridge view controller started with.
    private var originalOrientations: [Int]?
    /// The brightness before the first change, and the value the app last set (both nil when untouched).
    private var originalBrightness: CGFloat?
    private var appBrightness: CGFloat?

    override public func load() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(appWillResignActive),
                           name: UIApplication.willResignActiveNotification, object: nil)
        center.addObserver(self, selector: #selector(appDidBecomeActive),
                           name: UIApplication.didBecomeActiveNotification, object: nil)
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let vc = self.bridge?.viewController as? CAPBridgeViewController else { return }
            if self.originalOrientations == nil { self.originalOrientations = vc.supportedOrientations }
        }
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    @objc public func lockOrientation(_ call: CAPPluginCall) {
        let landscape = call.getString("orientation", "landscape") != "portrait"
        DispatchQueue.main.async { [weak self] in
            self?.applyOrientation(landscape: landscape)
            call.resolve()
        }
    }

    @objc public func unlockOrientation(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            if let self = self, let vc = self.bridgeController, let original = self.originalOrientations {
                vc.supportedOrientations = original
                self.refreshOrientations()
            }
            call.resolve()
        }
    }

    @objc public func getBrightness(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            let value = self?.screen?.brightness ?? 0.5
            call.resolve(["value": Double(value)])
        }
    }

    @objc public func setBrightness(_ call: CAPPluginCall) {
        let requested = call.getDouble("value", 0.5)
        let value = CGFloat(min(1.0, max(0.0, requested.isFinite ? requested : 0.5)))
        DispatchQueue.main.async { [weak self] in
            if let self = self, let screen = self.screen {
                if self.originalBrightness == nil { self.originalBrightness = screen.brightness }
                screen.brightness = value
                self.appBrightness = value
            }
            call.resolve()
        }
    }

    @objc public func restoreBrightness(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            if let self = self, let original = self.originalBrightness {
                self.screen?.brightness = original
                self.originalBrightness = nil
                self.appBrightness = nil
            }
            call.resolve()
        }
    }

    @objc private func appWillResignActive() {
        // Leaving the app: give the user their own brightness back (the app's value is kept for later).
        if let original = originalBrightness { screen?.brightness = original }
    }

    @objc private func appDidBecomeActive() {
        // The user may have changed the system brightness (Control Center) while the app was inactive. The screen
        // now shows their own value, because appWillResignActive put the original back, so keep that as the new
        // original before applying the app value again.
        guard let value = appBrightness, let screen = screen else { return }
        originalBrightness = screen.brightness
        screen.brightness = value
    }

    private var bridgeController: CAPBridgeViewController? {
        return bridge?.viewController as? CAPBridgeViewController
    }

    private var windowScene: UIWindowScene? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first
    }

    private var screen: UIScreen? {
        return windowScene?.screen
    }

    private func refreshOrientations() {
        bridgeController?.setNeedsUpdateOfSupportedInterfaceOrientations()
        let window = windowScene?.windows.first(where: { $0.isKeyWindow }) ?? windowScene?.windows.first
        window?.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
    }

    private func applyOrientation(landscape: Bool) {
        guard let vc = bridgeController else { return }
        if originalOrientations == nil { originalOrientations = vc.supportedOrientations }
        vc.supportedOrientations = landscape
            ? [UIInterfaceOrientation.landscapeLeft.rawValue, UIInterfaceOrientation.landscapeRight.rawValue]
            : [UIInterfaceOrientation.portrait.rawValue]
        refreshOrientations()
        let mask: UIInterfaceOrientationMask = landscape ? .landscape : .portrait
        windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: mask)) { _ in
            // The system may refuse (for example while the app is not active): nothing to do.
        }
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        ThuisbiosViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
