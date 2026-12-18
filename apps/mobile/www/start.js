import { looksLikeJellyfin, normalizeAddress } from './address.js';
import { recentOfflineTry } from './offline.js';

const KEY = 'thuisbios.appUrl';
const TRY_KEY = 'thuisbios.offlineTry';
const $ = (id) => document.getElementById(id);
const views = ['connecting', 'form', 'error'];

const show = (name) => {
  for (const v of views) $(v).hidden = v !== name;
};
const load = () => {
  try { return localStorage.getItem(KEY) || ''; } catch { return ''; }
};
const save = (url) => {
  try { localStorage.setItem(KEY, url); } catch { /* storage unavailable: the app just asks again next time */ }
};

// Set before opening a server that did not answer; read on the next start (see recentOfflineTry).
const markOfflineTry = () => {
  try { localStorage.setItem(TRY_KEY, String(Date.now())); } catch { /* storage unavailable: no loop guard */ }
};
const takeOfflineTry = () => {
  try {
    const stamp = localStorage.getItem(TRY_KEY);
    localStorage.removeItem(TRY_KEY);
    return stamp;
  } catch { return null; }
};

async function reachable(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// Android only gives Capacitor's bridge to the app's own origin. Handing the server address to the app first lets it
// inject the bridge into the server page too, which our native plugins need. iOS injects into every page: no call.
async function trustServer(url) {
  const isAndroid = window.Capacitor?.getPlatform?.() === 'android';
  const plugin = window.Capacitor?.Plugins?.ThuisbiosPlayer;
  if (!isAndroid || !plugin?.trustServer) return;
  try {
    await Promise.race([plugin.trustServer({ url }), new Promise((r) => setTimeout(r, 400))]);
  } catch { /* the page then just opens without the native extras */ }
}

async function open(url) {
  await trustServer(url);
  location.replace(url);
}

const MIN_SHOW_MS = 1500;
let cancelled = false;

async function connect(url) {
  cancelled = false;
  $('saved-address').textContent = url;
  show('connecting');
  // Keep the screen up long enough to tap "Change address".
  const [ok] = await Promise.all([reachable(url), new Promise((r) => setTimeout(r, MIN_SHOW_MS))]);
  if (cancelled) return;
  // Offline we still open the server: its service worker may serve the app and the downloads. If that fails, Capacitor's
  // errorPath brings us back here and recentOfflineTry shows the error view instead of trying again.
  if (ok) takeOfflineTry();
  else markOfflineTry();
  open(url);
}

function showForm(prefill) {
  cancelled = true;
  $('address').value = prefill;
  $('form-error').hidden = true;
  $('form-hint').hidden = true;
  show('form');
}

$('form-el').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = normalizeAddress($('address').value);
  $('form-error').hidden = !!url;
  $('form-hint').hidden = true;
  if (!url) return;
  if (looksLikeJellyfin(url)) {
    $('form-hint').hidden = false;
    return;
  }
  save(url);
  open(url);
});
$('retry').addEventListener('click', () => connect(load()));
$('change').addEventListener('click', () => showForm(load()));
$('change-now').addEventListener('click', () => showForm(load()));

const saved = load();
const wantsChange = location.search.includes('change') || location.hash.includes('change');
const failedJustNow = recentOfflineTry(takeOfflineTry());
if (saved && !wantsChange && failedJustNow) {
  $('saved-address').textContent = saved;
  show('error');
} else if (saved && !wantsChange) connect(saved);
else showForm(saved);
