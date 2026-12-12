/* dojo-shared ui — i18n.js
 * Language choice (ja / en), the tr() lookup, data-en swapping, and the home-screen app name.
 * Built on harmony-dojo's prefs.js. The top bar UI is not here: each app owns its controls
 * (use bindChoice to connect them).
 * Everything that touches the browser comes from `env` so Node tests can drive it without a DOM.
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.12.0';
  const ATTRS = ['title', 'aria-label', 'placeholder'];

  // Module-level state; init() resets it so tests (and apps that re-init) start clean.
  let st = null;
  const fresh = () => ({ key: null, langs: ['ja', 'en'], fallback: 'en', table: null, lang: 'en', subs: [], env: {}, name: null });
  st = fresh();

  const doc = () => st.env.document;
  const storage = () => st.env.localStorage;

  function load() {
    // localStorage throws in some private modes; a missing preference is not an error.
    try { return storage() ? storage().getItem(st.key) : null; } catch (e) { return null; }
  }
  function save(v) { try { if (storage()) storage().setItem(st.key, v); } catch (e) { /* ignore */ } }

  function detect() {
    const stored = load();
    if (st.langs.includes(stored)) return stored;
    const nav = st.env.navigator || {};
    const ls = nav.languages && nav.languages.length ? nav.languages : [nav.language || ''];
    for (const l of ls) {
      const p = String(l).toLowerCase();
      // Take the first browser language we support, so ja before en picks ja.
      const hit = st.langs.find((c) => p === c || p.startsWith(c + '-') || p.startsWith(c));
      if (hit) return hit;
    }
    return st.fallback;
  }

  function init(opts) {
    const o = opts || {};
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    const env = o.env || {};
    st = fresh();
    st.env = {
      localStorage: 'localStorage' in env ? env.localStorage : safeGlobal(g, 'localStorage'),
      navigator: 'navigator' in env ? env.navigator : g.navigator,
      document: 'document' in env ? env.document : g.document,
    };
    st.key = o.key;
    if (o.langs) st.langs = o.langs.slice();
    if (o.fallback) st.fallback = o.fallback;
    st.table = o.table || null;
    st.lang = detect();
    if (doc() && doc().documentElement) doc().documentElement.lang = st.lang;
    return st.lang;
  }

  // Reading globalThis.localStorage itself can throw (blocked storage), so guard the access.
  function safeGlobal(g, name) { try { return g[name]; } catch (e) { return undefined; } }

  function tr(a, b) {
    if (typeof a === 'function') return a(st.lang);
    if (b !== undefined) return st.lang === 'en' ? b : a;
    const t = st.table;
    if (t) {
      const cur = t[st.lang] && t[st.lang][a];
      if (cur !== undefined) return cur;
      const base = t[st.langs[0]] && t[st.langs[0]][a];
      if (base !== undefined) return base;
    }
    return a;
  }

  const get = () => st.lang;
  const isEn = () => st.lang === 'en';

  function onChange(fn) {
    st.subs.push(fn);
    return () => { const i = st.subs.indexOf(fn); if (i >= 0) st.subs.splice(i, 1); };
  }

  function applyName() {
    const n = st.name, d = doc();
    if (!n || !d) return;
    if (n.manifest && n.manifest[st.lang]) {
      const m = d.querySelector('link[rel="manifest"]');
      if (m) m.setAttribute('href', n.manifest[st.lang]);
    }
    const t = d.querySelector('meta[name="apple-mobile-web-app-title"]');
    const name = n[st.lang] !== undefined ? n[st.lang] : n[st.fallback];
    if (t && name !== undefined) t.setAttribute('content', name);
  }

  function appName(n) { st.name = n || null; applyName(); }

  function apply(rootEl) {
    const d = doc();
    const r = rootEl || d;
    if (!d || !r) return;
    if (d.documentElement) d.documentElement.lang = st.lang;
    applyName();
    const en = st.lang === 'en';
    r.querySelectorAll('[data-en]').forEach((el) => {
      // Remember the Japanese original once, so switching back restores it exactly.
      if (el.dataset.ja === undefined) el.dataset.ja = el.innerHTML;
      el.innerHTML = en ? el.dataset.en : el.dataset.ja;
    });
    ATTRS.forEach((a) => r.querySelectorAll(`[data-en-${a}]`).forEach((el) => {
      if (!el.hasAttribute('data-ja-' + a)) el.setAttribute('data-ja-' + a, el.getAttribute(a) || '');
      el.setAttribute(a, el.getAttribute((en ? 'data-en-' : 'data-ja-') + a));
    }));
  }

  function set(lang) {
    if (!st.langs.includes(lang) || lang === st.lang) return;
    st.lang = lang;
    save(lang);
    if (doc()) apply();
    st.subs.slice().forEach((f) => f(lang));
  }

  return { version, i18n: { version, init, tr, get, set, onChange, isEn, apply, appName } };
});
