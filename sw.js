// Gradus 対位法ドリル — service worker
// アプリを更新したら CACHE の番号を上げてください。古いキャッシュは自動で削除されます。
const CACHE = 'gradus-v31';
const FONT_CACHE = 'gradus-fonts';
// The SoundFont and synth.wasm (several MB) live in their own cache, so raising CACHE does not fetch
// them again. They are cached the first time sound is played, not at install. When their content
// changes, dojo-shared gives them a new file name (audio/docs/DESIGN.md 2.5).
const AUDIO_CACHE = 'gradus-audio';
const AUDIO_ASSETS = '/vendor/dojo-shared/audio/assets/';
// audio 0.2.0 から素材のファイル名に番号が付いた(synth-1.wasm など)。古い名前は、キャッシュに残っていれば消す
const OLD_AUDIO = ['synth.wasm', 'dojo-basic.sf2'];
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './vendor/dojo-shared/core/src/pitch.js',
  './vendor/dojo-shared/core/src/time.js',
  './vendor/dojo-shared/core/src/key.js',
  './vendor/dojo-shared/core/src/chord.js',
  './vendor/dojo-shared/core/data/chord-qualities.js',
  './vendor/dojo-shared/core/src/score.js',
  './vendor/dojo-shared/core/src/rules.js',
  './vendor/dojo-shared/core/src/rules/motion.js',
  './vendor/dojo-shared/core/src/rules/melodic.js',
  './vendor/dojo-shared/core/src/rules/harmonic.js',
  './vendor/dojo-shared/core/src/musicxml.js',
  './vendor/dojo-shared/core/data/rulesets/strict-2v.js',
  './vendor/dojo-shared/core/data/rulesets/tonal-2v.js',
  './vendor/dojo-shared/engrave/vendor/vexflow-bravura.js',
  './vendor/dojo-shared/engrave/src/geo.js',
  './vendor/dojo-shared/engrave/src/engrave.js',
  './js/engine.js',
  './js/tonal.js',
  './js/exchange.js',
  './js/drills.js',
  './js/lessons.js',
  './js/score.js',
  './js/playback.js',
  './vendor/dojo-shared/audio/src/schedule.js',
  './vendor/dojo-shared/audio/src/osc.js',
  './vendor/dojo-shared/audio/src/audio.js',
  './vendor/dojo-shared/audio/src/worklet.js',
  './js/app.js',
  './js/worker.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FONT_CACHE && k !== AUDIO_CACHE).map((k) => caches.delete(k))))
      .then(() => caches.open(AUDIO_CACHE))
      .then((c) => c.keys().then((reqs) => Promise.all(reqs.filter((r) => OLD_AUDIO.some((n) => new URL(r.url).pathname.endsWith('/' + n))).map((r) => c.delete(r)))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Google Fonts: 一度読み込んだらキャッシュし、オフラインでも同じ書体で表示する
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.open(FONT_CACHE).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  if (url.origin !== location.origin) return;

  // Audio assets: cache first, stored on first use (see AUDIO_CACHE)
  if (url.pathname.includes(AUDIO_ASSETS)) {
    e.respondWith(
      caches.open(AUDIO_CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // ページ本体: ネットワーク優先(更新をすぐ反映)、オフライン時はキャッシュ。
  // cache: 'no-cache' でブラウザの HTTP キャッシュを必ず再検証させる(ネットワーク優先でも、HTTP キャッシュの古いものが返ることがあるため)。
  // navigate の Request には init を付けられない形があるので、URL から取り直す(同じサイトの静的なファイルなので、ほかのヘッダーは要らない)
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // それ以外(JS・CSS・アイコンなど)もネットワーク優先にし、取れたものでキャッシュを更新する。
  // キャッシュ優先だと、CACHE の番号を上げ忘れたとき、新しい index.html と古い JS が組み合わさって動いてしまう。
  // JS・CSS(Worker と importScripts、DojoAudio の worklet を含む)は cache: 'no-cache' で HTTP キャッシュを再検証させる(古い JS が返らないように)
  const revalidate = ['script', 'style', 'worker', 'audioworklet'].includes(req.destination);
  e.respondWith(
    fetch(req, revalidate ? { cache: 'no-cache' } : undefined)
      .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req))
  );
});
