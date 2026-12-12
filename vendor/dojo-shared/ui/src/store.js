/* dojo-shared ui — store.js
 * Saving an app's data in localStorage, and backups as files (ui/docs/DESIGN.md 2.1).
 * Built on Gradus's storage (persist, normStore, readStore, the export format), which grew out of
 * real breakages: a hand-edited export, a full storage quota, and renamed ids after an update.
 *
 * Rules every app gets from here:
 * - One JSON value per key. The app's `normalize` checks it entry by entry and drops only what is
 *   broken, so one bad entry never stops the app.
 * - Writes are batched (`delay` ms) and flushed when the page is hidden or closed.
 * - A failed write is reported once (onFail) until a write works again.
 * - Migration reads the new key first, then the legacy keys, and writes only the new key: legacy
 *   keys are never changed or removed, so an older version of the app still finds its data (D25).
 * - Existing keys keep their names (B8). New keys follow `dojo.<app>.<content>.v<n>` (keyName).
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.12.0';
  const isPlain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  // The key name new apps and new data use (B8). Existing keys are not renamed.
  function keyName(app, content, n) {
    const ok = (s) => typeof s === 'string' && /^[a-z][a-z0-9-]*$/.test(s);
    if (!ok(app) || !ok(content) || !(Number.isInteger(n) && n >= 1)) throw new Error(`keyName: bad parts ${app}, ${content}, ${n}`);
    return `dojo.${app}.${content}.v${n}`;
  }

  /* readFirst(get, keys, migrate?) → {data, from}. Pure.
   * get(key) returns the stored string or null. Keys are tried in order (newest first); a key that
   * is missing, not JSON, or not a plain object counts as absent. The first one found goes through
   * migrate(data, key) (when given) and is returned with the key it came from. */
  function readFirst(get, keys, migrate) {
    for (const k of keys) {
      let d = null;
      try { const s = get(k); d = s ? JSON.parse(s) : null; } catch (e) { d = null; }
      if (isPlain(d)) return { data: migrate ? migrate(d, k) : d, from: k };
    }
    return { data: null, from: null };
  }

  function defaultStorage() {
    // Reading localStorage itself throws in some private modes and sandboxed frames.
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  /* createStore(opts) → store
   *   key        the key to write (required)
   *   legacy     older keys, read only when `key` has nothing (newest first)
   *   defaults   the empty data (object, or a function returning one); copied, never shared
   *   migrate    (data, fromKey) → data, for data read from a legacy key or an import
   *   normalize  (data) → data: checks entry by entry and keeps what is valid (the app writes it)
   *   delay      ms to batch writes (default 400)
   *   storage    {getItem, setItem} (default localStorage); timers {set, clear}; events: an object
   *              with addEventListener for pagehide/visibilitychange (default window/document)
   * store.data is the live data: change it, then call store.save(). */
  function createStore(opts) {
    const o = Object.assign({ legacy: [], defaults: {}, delay: 400 }, opts);
    if (typeof o.key !== 'string' || !o.key) throw new Error('createStore: key is required');
    const storage = o.storage !== undefined ? o.storage : defaultStorage();
    const timers = o.timers || { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t) };
    const fresh = () => clone(typeof o.defaults === 'function' ? o.defaults() : o.defaults) || {};
    const norm = (d) => { if (!o.normalize) return d; const r = o.normalize(d); return r === undefined ? d : r; };
    const failSubs = [];
    let timer = null, ok = true;

    const get = (k) => (storage ? storage.getItem(k) : null);
    const read = readFirst(get, [o.key, ...o.legacy], o.migrate ? (d, k) => (k === o.key ? d : o.migrate(d, k)) : null);

    const store = {
      key: o.key,
      from: read.from,   // the key the data came from (null: nothing saved yet)
      data: norm(Object.assign(fresh(), read.data || {})),
      save() { if (timer === null) timer = timers.set(() => store.saveNow(), o.delay); },
      saveNow() {
        if (timer !== null) { timers.clear(timer); timer = null; }
        try {
          if (!storage) throw new Error('no storage');
          storage.setItem(o.key, JSON.stringify(store.data));
          ok = true;
          return true;
        } catch (e) {
          if (ok) { ok = false; failSubs.forEach((f) => { try { f(e); } catch (err) { /* a listener must not stop saving */ } }); }
          return false;
        }
      },
      pending() { return timer !== null; },
      // Called once per run of failures (e.g. the quota is full), again only after a write worked.
      onFail(f) { failSubs.push(f); },
      // Replace everything (an import, a reset): migrate when the data is older, then normalize, then write.
      // Remove the key (a reset): the data goes back to the defaults; nothing is written until the next save.
      remove() {
        if (timer !== null) { timers.clear(timer); timer = null; }
        store.data = norm(fresh());
        try { if (storage) storage.removeItem(o.key); return true; } catch (e) { return false; }
      },
      replace(data, fromKey) {
        const d = isPlain(data) ? data : {};
        store.data = norm(Object.assign(fresh(), o.migrate && fromKey && fromKey !== o.key ? o.migrate(d, fromKey) : d));
        return store.saveNow();
      },
      dispose() { if (unlisten) unlisten(); unlisten = null; },
    };

    // Data found only under a legacy key is written to the new key now (the legacy key stays).
    if (read.from && read.from !== o.key) store.saveNow();

    // Flush a batched write when the page goes away (mobile browsers may not run timers after that).
    let unlisten = null;
    const win = o.events !== undefined ? o.events : (typeof window !== 'undefined' ? window : null);
    const doc = o.events !== undefined ? o.events : (typeof document !== 'undefined' ? document : null);
    if (win && win.addEventListener) {
      const onHide = () => { if (timer !== null) store.saveNow(); };
      const onVis = () => { if ((!doc || doc.hidden !== false) && timer !== null) store.saveNow(); };
      win.addEventListener('pagehide', onHide);
      if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', onVis);
      unlisten = () => {
        if (win.removeEventListener) win.removeEventListener('pagehide', onHide);
        if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', onVis);
      };
    }
    return store;
  }

  /* createValue(opts) → value: one key holding one value, for apps that keep each setting under its
   * own key (harmony-dojo, phrasing-dojo, voicing-dojo). Their keys and stored strings stay exactly as
   * they are (B8, D25), so the value may be anything the app wrote: a raw string ("dark", "440", "1"),
   * a JSON array or a JSON object. Small values, so each set() writes at once (no batching).
   *   key       the key
   *   legacy    older keys, read only when `key` has nothing (never changed or removed)
   *   raw       true: the stored string is the value (written with String(v)); default: JSON
   *   parse / serialize   for other forms (override raw)
   *   fallback  the value when nothing readable is stored (copied for objects and arrays)
   *   storage   {getItem, setItem, removeItem} (default localStorage)
   * value.get() → the current value; set(v) → true when written; remove(); onFail(fn) (once per run
   * of failures, as createStore); from: the key the value came from (null: nothing stored). */
  function createValue(opts) {
    const o = Object.assign({ legacy: [], fallback: null }, opts);
    if (typeof o.key !== 'string' || !o.key) throw new Error('createValue: key is required');
    const storage = o.storage !== undefined ? o.storage : defaultStorage();
    const parse = o.parse || (o.raw ? (s) => s : JSON.parse);
    const serialize = o.serialize || (o.raw ? (v) => String(v) : JSON.stringify);
    const fb = () => clone(o.fallback) ?? o.fallback;
    const failSubs = [];
    let ok = true, value = fb(), from = null;
    for (const k of [o.key, ...o.legacy]) {
      let s = null;
      try { s = storage ? storage.getItem(k) : null; } catch (e) { s = null; }
      if (s === null || s === undefined) continue;
      try { value = parse(s); from = k; break; } catch (e) { /* unreadable: treat the key as absent */ }
    }
    const fail = (e) => { if (ok) { ok = false; failSubs.forEach((f) => { try { f(e); } catch (err) { /* keep going */ } }); } return false; };
    const write = () => {
      try { if (!storage) throw new Error('no storage'); storage.setItem(o.key, serialize(value)); ok = true; return true; } catch (e) { return fail(e); }
    };
    const v = {
      key: o.key,
      from,
      get: () => value,
      set(x) { value = x; return write(); },
      remove() { value = fb(); try { if (storage) storage.removeItem(o.key); return true; } catch (e) { return false; } },
      onFail(f) { failSubs.push(f); },
    };
    // A value found only under a legacy key is written to the new key now (the legacy key stays).
    if (from && from !== o.key) write();
    return v;
  }

  /* ---- Backups: the whole record as one JSON file (Gradus's export format, B5) ---- */
  const MSG = {
    json: { ja: '読み込めませんでした。書き出したときのテキストをそのまま貼り付けてください。', en: 'Could not read this. Paste the text exactly as it was exported.' },
    app: { ja: 'このアプリの記録として読み取れませんでした。', en: 'This is not a record from this app.' },
    newer: { ja: 'この記録は新しい版のアプリで書き出されたものです。アプリを更新してから読み込んでください。', en: 'This record comes from a newer version of the app. Update the app, then load it.' },
  };

  const backup = {
    /* make({app, format, data, extra}) → JSON text {app, format, exported, data, ...extra} */
    make(p) {
      if (!p || typeof p.app !== 'string' || !Number.isInteger(p.format)) throw new Error('backup.make: app and format are required');
      const o = { app: p.app, format: p.format, exported: (p.now || new Date()).toISOString(), data: p.data };
      if (isPlain(p.extra)) for (const [k, v] of Object.entries(p.extra)) if (!(k in o)) o[k] = v;
      return JSON.stringify(o, null, 1);
    },
    /* read(text, app, {maxFormat}) → {ok, format, data, raw} or {ok: false, error: {code, ja, en}}. Pure.
     * Checks only the envelope; the app's normalize checks the contents. */
    read(text, app, opts) {
      const fail = (code) => ({ ok: false, error: Object.assign({ code }, MSG[code]) });
      let o;
      try { o = JSON.parse(text); } catch (e) { return fail('json'); }
      if (!isPlain(o) || o.app !== app || !isPlain(o.data)) return fail('app');
      const format = Number.isInteger(o.format) ? o.format : 1;
      if (opts && Number.isInteger(opts.maxFormat) && format > opts.maxFormat) return fail('newer');
      return { ok: true, format, data: o.data, raw: o };
    },
    /* fileName(prefix, date?) → '<prefix>-YYYYMMDD.json' */
    fileName(prefix, date) {
      const d = date || new Date(), p2 = (n) => String(n).padStart(2, '0');
      return `${prefix}-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}.json`;
    },
    /* save(name, text) → true when a download was started. Some pages (an app inside Claude, some
     * in-app browsers) never start it, so the app should also show the text to copy (as Gradus does). */
    save(name, text, env) {
      const d = (env && env.document) || (typeof document !== 'undefined' ? document : null);
      const U = (env && env.URL) || (typeof URL !== 'undefined' ? URL : null);
      if (!d || !U || typeof Blob === 'undefined') return false;
      try {
        const url = U.createObjectURL(new Blob([text], { type: 'application/json' }));
        const a = d.createElement('a');
        a.href = url; a.download = name;
        d.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => U.revokeObjectURL(url), 1000);
        return true;
      } catch (e) { return false; }
    },
  };

  return { version, keyName, readFirst, createStore, createValue, backup };
});
