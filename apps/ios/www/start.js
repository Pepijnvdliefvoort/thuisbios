import { looksLikeJellyfin, normalizeAddress } from './address.js';

const KEY = 'thuisbios.appUrl';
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

const MIN_SHOW_MS = 1500;
let cancelled = false;

async function connect(url) {
  cancelled = false;
  $('saved-address').textContent = url;
  show('connecting');
  // Keep the screen up long enough to tap "Change address".
  const [ok] = await Promise.all([reachable(url), new Promise((r) => setTimeout(r, MIN_SHOW_MS))]);
  if (cancelled) return;
  if (ok) location.replace(url);
  else show('error');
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
  location.replace(url);
});
$('retry').addEventListener('click', () => connect(load()));
$('change').addEventListener('click', () => showForm(load()));
$('change-now').addEventListener('click', () => showForm(load()));

const saved = load();
const wantsChange = location.search.includes('change') || location.hash.includes('change');
if (saved && !wantsChange) connect(saved);
else showForm(saved);
