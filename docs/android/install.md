# Install the Thuisbios Android app

The Android app is the same Thuisbios you open in the browser, in an app of its own: its own icon,
full screen, and no browser bars. It is not in the Play Store. You download it once from GitHub,
and a free app called **Obtainium** keeps it up to date after that.

Good to know first:

- The app opens only when it can reach your server (home Wi-Fi, or Tailscale on).
- Downloads for offline watching only work in the browser version of Thuisbios (Chrome, added to the
  home screen), not in the Android app.
- Most updates need nothing. The app shows what your server runs, so changes to Thuisbios arrive
  instantly without updating the app. The `.apk` only changes when the app itself changes, which is rare.

## 1. Install the app (once)

1. On the phone, open the
   [latest release](https://github.com/Pepijnvdliefvoort/thuisbios/releases/latest) in Chrome and tap
   **Thuisbios.apk** under **Assets**. Accept the warning that this type of file can be harmful; it is
   your own app.
2. Open the downloaded file. Android asks to allow installing apps from this source ("Install unknown
   apps"). Tap **Settings**, switch on **Allow from this source** for Chrome, go back and tap **Install**.
3. Open Thuisbios. Type the address you use for Thuisbios in the browser, for example
   `https://server.tailnet.ts.net` or `http://192.168.1.20:4174`, and tap **Connect**. The app remembers it.
4. Sign in with your Jellyfin account, the same as in the browser.

If Play Protect shows a warning that it does not know the app, tap **More details** and **Install anyway**.

## 2. Automatic updates with Obtainium

[Obtainium](https://obtainium.imranr.dev) is a free app that installs and updates apps straight from
GitHub. Get it from its GitHub page or from F-Droid.

1. Open Obtainium and tap **Add App**.
2. Paste `https://github.com/Pepijnvdliefvoort/thuisbios` and tap **Add**. Obtainium picks the `.apk`
   file of the latest release by itself.
3. If you already installed Thuisbios by hand in step 1, Obtainium recognises it. Tap **Install** only
   when it asks.
4. In Obtainium **Settings**, set a **background update check** interval (for example every 6 hours)
   and allow Obtainium to install updates in the background when Android offers that choice.

From now on every new release is found and installed by Obtainium. Your server address and sign-in
are kept.

## Change the server address

The start screen shows **Change address** briefly on each launch while it connects, and also when the
server can't be reached. Tap it, enter the new address and tap **Connect**. Use the Thuisbios address,
not the Jellyfin one (usually the one with `:8920`).

## If something goes wrong

- **"App not installed" or an update is refused:** the new file was signed with a different key than
  the installed app. Uninstall Thuisbios and install it again; you sign in once more.
- **A white or empty screen:** the server can't be reached. Check Wi-Fi or Tailscale, then use
  **Change address**.
