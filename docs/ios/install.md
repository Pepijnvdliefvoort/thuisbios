# Install the Thuisbios iPhone app (free, from a Windows PC)

The iPhone app is the same Thuisbios you open in Safari, in a small app of its own. Its main extra:
**picture-in-picture**. Tap the picture-in-picture button in the player and the video keeps playing
in a small floating window while you use other apps.

The app is not in the App Store. You put it on your iPhone yourself ("sideloading") with the free
app **SideStore** and your normal Apple ID. You need no Mac and no paid Apple developer account.

Good to know first:

- With a free Apple ID an app works for **7 days**. SideStore renews it on the iPhone before that
  runs out, as long as you open SideStore now and then.
- A free Apple ID can have **3 such apps** at the same time, and SideStore counts as one.
- You need your Windows PC **once**, to put SideStore on the iPhone.
- The app opens only when it can reach your server (home Wi-Fi, or Tailscale on). Watching
  downloads without internet still goes through the home-screen web app.
- New iOS versions sometimes break SideStore for a while until it is updated. If refreshing stops
  working after an iOS update, check the [SideStore site](https://sidestore.io).

## 1. Put SideStore on the iPhone (once, with the PC)

On the iPhone:

1. Install **LocalDevVPN** from the App Store. Open it, tap **Connect** and allow the VPN.
   SideStore uses it to install and renew apps on the phone itself.

On the Windows PC:

1. Install **iTunes** with Apple's own Windows installer from
   <https://www.apple.com/itunes/> (not from the Microsoft Store). Windows needs it to talk to the
   iPhone.
2. Install **iloader** from its official site, <https://iloader.app> (the Windows `.msi`).
3. Connect the iPhone with a cable. On the iPhone, tap **Trust** and enter your passcode.
4. Open iloader, press **Refresh** and check that your iPhone is listed. Sign in with your Apple ID
   and enter the code that appears on the iPhone. The sign-in request names a "MacBook Pro"; that is
   iloader, so allow it.
5. Click your iPhone, tap **Trust** on the iPhone again, and click **SideStore (Stable)** when it
   lights up. iloader installs SideStore and sets up the pairing for you.

Back on the iPhone:

1. **Settings > General > VPN & Device Management**: tap your Apple ID under "Developer App" and
   tap **Trust**.
2. **Settings > Privacy & Security > Developer Mode**: switch it on and restart. After the restart
   tap **Turn On** and enter your passcode.
3. Open LocalDevVPN and tap **Connect**, then open **SideStore**. Allow local network access and
   notifications.
4. In SideStore, open **Settings** and sign in with the same Apple ID.

The PC is no longer needed after this.

## 2. Install Thuisbios

1. On the iPhone, open the
   [latest release](https://github.com/Pepijnvdliefvoort/thuisbios/releases/latest) in Safari and
   tap **Thuisbios.ipa** under **Assets**. Safari saves it in **Files > Downloads**.
2. Open LocalDevVPN and tap **Connect**.
3. Open SideStore, go to **My Apps**, tap **+** and pick `Thuisbios.ipa` from Downloads.
4. Open Thuisbios. Type the address you use for Thuisbios in Safari, for example
   `https://server.tailnet.ts.net`, and tap **Connect**. The app remembers it.
5. Sign in with your Jellyfin account, the same as in Safari.

## 3. Keep it working

- **Every few days:** SideStore renews the app by itself in the background. If an app shows only a
  day or two left, open LocalDevVPN (**Connect**), then SideStore, and tap **Refresh All** in
  **My Apps**.
- **New version of Thuisbios:** most updates need nothing, because the app shows what your server
  runs. Only when the app itself changes, download the new `Thuisbios.ipa` from the latest release
  and install it again with **+** in SideStore. Your address and sign-in are kept.
- **Change the server address:** the start screen shows **Change address** briefly on each launch
  while it connects, and also when the server can't be reached. Tap it, enter the new address and
  tap **Connect**. Use the Thuisbios address, not the Jellyfin one (usually the one with `:8920`).

## Picture-in-picture

Start a film or episode on the phone and tap the picture-in-picture button in the player bar. The
video moves to a small window; you can browse Thuisbios or switch to other apps while it plays.
Tap the window to go back to the player. iOS normally allows picture-in-picture only after a tap on the
button. The app also tries to start it automatically when you swipe to the home screen while a video
plays, and ends it when you return; iOS may refuse this, so the button stays the reliable way.
