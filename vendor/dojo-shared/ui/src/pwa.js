/* dojo-shared ui — pwa.js
 * Registering the app's service worker (ui/docs/DESIGN.md 2.4). The worker itself is the app's
 * sw.js, which loads src/sw-template.js.
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.12.0';
  const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

  /* swAllowed({localhost}, env) → null when a worker may be registered here, else the reason.
   * Only on https (and on localhost when asked): not on file://, and not in pages served some
   * other way (an app opened inside Claude), where a worker would cache the wrong thing. */
  function swAllowed(opts, env) {
    const o = opts || {};
    const nav = env && 'navigator' in env ? env.navigator : (typeof navigator !== 'undefined' ? navigator : null);
    const loc = env && 'location' in env ? env.location : (typeof location !== 'undefined' ? location : null);
    if (!nav || !('serviceWorker' in nav)) return 'unsupported';
    if (!loc) return 'no-location';
    if (loc.protocol === 'https:') return null;
    if (o.localhost && loc.protocol === 'http:' && LOCAL.includes(loc.hostname)) return null;
    return 'not-https';
  }

  /* registerSW(path = 'sw.js', {localhost, scope}) → Promise<{ok, reason?, registration?}>
   * Waits for the load event so the worker's first install does not compete with the page.
   * updateViaCache 'none': the browser checks sw.js and the template it imports against the
   * server on every update check, never an HTTP-cached copy. Never rejects. */
  function registerSW(path, opts, env) {
    const o = opts || {};
    const why = swAllowed(o, env);
    if (why) return Promise.resolve({ ok: false, reason: why });
    const nav = env && env.navigator ? env.navigator : navigator;
    const doc = env && 'document' in env ? env.document : (typeof document !== 'undefined' ? document : null);
    const win = env && 'window' in env ? env.window : (typeof window !== 'undefined' ? window : null);
    const go = () => nav.serviceWorker.register(path || 'sw.js', Object.assign({ updateViaCache: 'none' }, o.scope ? { scope: o.scope } : {}))
      .then((registration) => ({ ok: true, registration }), (err) => ({ ok: false, reason: 'failed', error: String(err && err.message || err) }));
    if (!doc || doc.readyState === 'complete' || !win) return go();
    return new Promise((res) => win.addEventListener('load', () => res(go()), { once: true }));
  }

  return { version, swAllowed, registerSW };
});
