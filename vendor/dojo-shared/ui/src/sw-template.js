/* dojo-shared ui — sw-template.js (0.2.0)
 * The service worker every dojo app uses (ui/docs/DESIGN.md 2.4). Not a page script: the app's own
 * sw.js, at the app's root, sets its settings and then loads this file:
 *
 *   self.DOJO_SW = { app: 'gradus', version: 31, shell: ['./', './index.html', ...] };
 *   importScripts('vendor/dojo-shared/ui/src/sw-template.js');
 *
 * The app raises `version` whenever it publishes; that changes sw.js, so the browser installs the
 * new worker. Keeping the logic here (instead of a copy in each app) means a fix reaches every app
 * with the next copy of dojo-shared, and the vendored copy is never edited.
 *
 * Strategy (as Gradus's sw.js, which settled it after real mix-ups of old and new files):
 * - Pages, scripts, styles, workers, worklets, the manifest and fetch()ed data: network first with
 *   `cache: 'no-cache'`, so the browser's HTTP cache is revalidated too; the cache is only for
 *   offline. Cache first would pair a new index.html with old JS whenever `version` was not raised.
 * - Audio assets (SoundFonts, wasm; several MB): cache first, in their own cache, stored the first
 *   time they are used. dojo-shared renames them when their content changes, so a cached file is
 *   never stale, and raising `version` does not fetch them again.
 * - Web fonts: the cached copy at once, refreshed in the background.
 * - Only this app's caches are ever deleted: on GitHub Pages every app shares one origin.
 */
(function (sw) {
  'use strict';
  const TEMPLATE_VERSION = '0.12.0';
  const cfg = sw.DOJO_SW;
  if (!cfg || typeof cfg.app !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(cfg.app) || !Number.isInteger(cfg.version) || !Array.isArray(cfg.shell)) {
    throw new Error('sw-template.js: set self.DOJO_SW = {app, version, shell} before importScripts');
  }
  const APP = cfg.app;
  const CACHE = `${APP}-v${cfg.version}`;
  const AUDIO_CACHE = `${APP}-audio`;
  const FONT_CACHE = `${APP}-fonts`;
  const AUDIO_ASSETS = cfg.audioAssets === undefined ? '/vendor/dojo-shared/audio/assets/' : cfg.audioAssets;
  const OLD_AUDIO = cfg.oldAudio || [];
  const FALLBACK = cfg.fallback || './index.html';
  const TIMEOUT = cfg.timeout || 0;
  const FONT_HOSTS = cfg.fontHosts || ['fonts.googleapis.com', 'fonts.gstatic.com'];
  // Cache names this worker owns. Anything else in the origin belongs to another app (or to a
  // page) and is left alone.
  const OWN = new RegExp(`^${APP}-(v\\d+|audio|fonts)$`);
  // Requests that would show the wrong thing if an old copy came back: always revalidate these.
  const STATIC_MEDIA = ['image', 'font', 'audio', 'video', 'track'];

  sw.DOJO_SW_TEMPLATE = TEMPLATE_VERSION;

  const scopeURL = (p) => new URL(p, sw.registration ? sw.registration.scope : sw.location.href).href;
  const keyOf = (url) => { const u = new URL(url); u.search = ''; u.hash = ''; return u.href; };
  function withTimeout(p) {
    if (!TIMEOUT) return p;
    return new Promise((ok, ng) => {
      const t = setTimeout(() => ng(new Error('timeout')), TIMEOUT);
      p.then((r) => { clearTimeout(t); ok(r); }, (e) => { clearTimeout(t); ng(e); });
    });
  }

  sw.addEventListener('install', (e) => {
    // cache: 'no-cache' so the shell is not filled from a stale HTTP cache.
    e.waitUntil(caches.open(CACHE)
      .then((c) => c.addAll(cfg.shell.map((p) => new Request(scopeURL(p), { cache: 'no-cache', credentials: 'same-origin' }))))
      .then(() => sw.skipWaiting()));
  });

  sw.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => OWN.test(k) && k !== CACHE && k !== AUDIO_CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => (OLD_AUDIO.length ? caches.open(AUDIO_CACHE).then((c) => c.keys().then((reqs) =>
        Promise.all(reqs.filter((r) => OLD_AUDIO.some((n) => new URL(r.url).pathname.endsWith('/' + n))).map((r) => c.delete(r))))) : null))
      .then(() => sw.clients.claim()));
  });

  sw.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    if (FONT_HOSTS.includes(url.hostname)) {
      e.respondWith(caches.open(FONT_CACHE).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit || Response.error());
        if (hit) e.waitUntil(net.catch(() => {}));
        return hit || net;
      }));
      return;
    }
    if (url.origin !== sw.location.origin) return;

    if (AUDIO_ASSETS && url.pathname.includes(AUDIO_ASSETS)) {
      e.respondWith(caches.open(AUDIO_CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      }));
      return;
    }

    if (req.mode === 'navigate') {
      // A navigation Request cannot be passed with a new init in every browser, so fetch by URL
      // (a static same-origin page needs no other headers). Stored without the query string.
      e.respondWith(withTimeout(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
        .then((res) => {
          if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(keyOf(req.url), copy))); }
          return res;
        })
        .catch(async () => {
          const c = await caches.open(CACHE);
          return (await c.match(keyOf(req.url))) || (await c.match(req, { ignoreSearch: true })) || (await c.match(scopeURL(FALLBACK))) || Response.error();
        }));
      return;
    }

    const revalidate = !STATIC_MEDIA.includes(req.destination);
    e.respondWith(withTimeout(fetch(req, revalidate ? { cache: 'no-cache' } : undefined))
      .then((res) => {
        if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy))); }
        return res;
      })
      .catch(async () => {
        const c = await caches.open(CACHE);
        return (await c.match(req)) || (await c.match(req, { ignoreSearch: true })) || Response.error();
      }));
  });
})(self);
