/* dojo-shared ui — theme.js
 * Theme choice (auto / light / dark / app-added), applied synchronously at init so a script in
 * <head> avoids a colour flash. Built on harmony-dojo's prefs.js.
 * Everything that touches the browser comes from `env` so Node tests can drive it without a DOM.
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.12.0';
  const QUERY = '(prefers-color-scheme: dark)';

  let st = { key: null, themes: ['auto', 'light', 'dark'], bg: {}, theme: 'auto', subs: [], env: {} };
  // OS-scheme listener is attached once per matchMedia object, and reads the live state.
  let listened = null;

  function load() {
    try { return st.env.localStorage ? st.env.localStorage.getItem(st.key) : null; } catch (e) { return null; }
  }

  function applyTheme() {
    const d = st.env.document;
    if (!d) return;
    const html = d.documentElement;
    if (html) {
      if (st.theme === 'auto') html.removeAttribute('data-theme'); else html.setAttribute('data-theme', st.theme);
    }
    // Browser chrome colour: a chosen theme wins; auto restores the page's own per-scheme colours.
    d.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      if (!m.dataset.orig) m.dataset.orig = m.content;
      m.content = st.bg[st.theme] !== undefined ? st.bg[st.theme] : m.dataset.orig;
    });
  }

  function init(opts) {
    const o = opts || {};
    const env = o.env || {};
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    let ls; try { ls = g.localStorage; } catch (e) { ls = undefined; }
    st = {
      key: o.key,
      themes: (o.themes || ['auto', 'light', 'dark']).slice(),
      bg: o.bg || {},
      theme: 'auto',
      subs: [],
      env: {
        localStorage: 'localStorage' in env ? env.localStorage : ls,
        document: 'document' in env ? env.document : g.document,
        matchMedia: 'matchMedia' in env ? env.matchMedia : (typeof g.matchMedia === 'function' ? g.matchMedia.bind(g) : undefined),
      },
    };
    if (!st.themes.includes('auto')) st.themes.unshift('auto');
    const v = load();
    st.theme = st.themes.includes(v) ? v : 'auto';
    applyTheme();
    listen();
    return st.theme;
  }

  // When the OS scheme flips while on 'auto', CSS follows by itself but canvases need a redraw.
  function listen() {
    const mm = st.env.matchMedia;
    if (!mm) return;
    const mq = mm(QUERY);
    if (!mq || mq === listened) return;
    listened = mq;
    const fn = () => { if (st.theme === 'auto') st.subs.slice().forEach((f) => f(st.theme)); };
    if (mq.addEventListener) mq.addEventListener('change', fn);
    else if (mq.addListener) mq.addListener(fn);
  }

  function set(name) {
    if (!st.themes.includes(name) || name === st.theme) return;
    st.theme = name;
    try {
      const s = st.env.localStorage;
      if (s) { if (name === 'auto') s.removeItem(st.key); else s.setItem(st.key, name); }
    } catch (e) { /* ignore */ }
    applyTheme();
    st.subs.slice().forEach((f) => f(name));
  }

  const get = () => st.theme;
  const list = () => st.themes.slice();

  function onChange(fn) {
    st.subs.push(fn);
    return () => { const i = st.subs.indexOf(fn); if (i >= 0) st.subs.splice(i, 1); };
  }

  function isDark() {
    if (st.theme === 'dark') return true;
    if (st.theme !== 'auto') return false;
    const mm = st.env.matchMedia;
    return !!(mm && mm(QUERY).matches);
  }

  return { version, theme: { version, init, set, get, list, onChange, isDark } };
});
