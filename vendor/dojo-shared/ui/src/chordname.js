/* dojo-shared ui — chordname.js (ui 0.8.0, QUEUE T106; decisions D81, D82; maj in ui 0.10.0, QUEUE T125)
 * DojoUI.chordName: how chord names look, the same in every app. Three settings the user picks in the ⚙:
 *   font: 'p' (default; Barlow Condensed with Leland Text's ♭ ♯) | 'l' (MuseJazz Text) | 'n' (Finale Jazz Text)
 *   dim:  'text' (default; Cdim7, Bm7(♭5)) | 'circle' (C°7, Bø7)
 *   maj:  'maj' (default; Cmaj7) | 'M' (CM7) | 'tri' (C△7). The app writes the name that way (the core's
 *         formatChord({maj}) or majName); △ is drawn from the set's chord-symbol triangle, like ♭ ♯.
 * This file only typesets a string it is given and keeps the settings. It does not know chords: the app writes
 * the name (with ♭ ♯, and with ° ø when dim is 'circle') and passes it to html(). The look is chordname.css
 * (load it with this file); the fonts are ui/fonts/.
 *
 *   el.classList.add('dojo-cn'); el.innerHTML = DojoUI.chordName.html('C♯°7/E');
 *
 * html() keeps every character of the string as text (copying gives the same string); ♭ ♯ ° ø are wrapped so the
 * CSS can draw the glyphs of the chosen set, and the digits after ° ø are raised. The set is the nearest
 * data-chord-font attribute (init() puts it on <html>), so a change needs no redraw; a change of dim does (the
 * string changes), which is why apps listen with onChange().
 * The settings are one JSON value {font, dim} under the key the app gives (see ui/docs/DESIGN.md 2.8).
 * Inside an SVG <text> (ui 0.9.0, QUEUE T107) CSS cannot draw ::before, so svg(text) writes <tspan>s with the
 * glyphs themselves (the symbol fonts have no plain ♭ ♯ to fall back on); onChange also fires when a set's
 * fonts have loaded, so an app redraws its SVG names with the glyphs.
 */
(function (root, factory) {
  const ns = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const version = '0.12.0';

  // the sets (D81) and what each needs loaded before its glyphs replace the plain characters
  const FONTS = [
    { v: 'p', ja: 'ゴシック(Barlow Condensed・Leland Text)', en: 'Sans (Barlow Condensed, Leland Text)', load: ['600 16px "Barlow Condensed"', '16px "Leland Text"'], probe: '' },
    { v: 'l', ja: '手書き(MuseJazz Text)', en: 'Handwritten (MuseJazz Text)', load: ['16px "MuseJazz Text"', '16px "Finale Jazz Text"'], probe: '♭' },
    { v: 'n', ja: '手書き(Finale Jazz)', en: 'Handwritten (Finale Jazz)', load: ['16px "Finale Jazz Text"', '16px "Finale Jazz"'], probe: '' },
  ];
  const DIMS = ['text', 'circle'];
  const MAJS = ['maj', 'M', 'tri'];
  // maj: [font, glyph, size in em, lift] of △ (ui 0.10.0). p: Leland Text's chord-symbol triangle, as tall as the
  // capitals. l, n: Finale Jazz Text's ∆ (Finale Jazz's own U+E873 is half the height of the 7; MuseJazz Text has
  // no triangle), at the height of the set's 7.
  // The glyphs and the place of ° ø per set, for svg(): the same values as chordname.css (fs: size in em of the
  // letters; top, ml, mr: in em of the glyph, as the CSS ::before uses them).
  const SVG_SETS = {
    p: { sym: 'Leland Text', flat: '\uED60', sharp: '\uED62', maj: ['Leland Text', '\uE873', 1, 0], dim: ['\uE870', 0.424, -0.851, 0.093, 0.093], half: ['\uE871', 0.414, -0.878, 0.106, 0.106] },
    l: { sym: 'MuseJazz Text', flat: '\u266D', sharp: '\u266F', maj: ['Finale Jazz Text', '\u2206', 0.88, 0], dim: ['\u00B0', 1.295, 0.215, 0.02, 0.012], half: ['\u00F8', 0.578, -0.724, 0.053, 0.059] },
    n: { sym: 'Finale Jazz', flat: '\uED60', sharp: '\uED62', maj: ['Finale Jazz Text', '\u2206', 1, 0], dim: ['\uE870', 1.123, -0.368, 0.036, 0.036], half: ['\uE871', 0.748, -0.623, 0.053, 0.053] },
  };
  const DEFAULTS = { font: 'p', dim: 'text', maj: 'maj' };

  /* ---------- the string → HTML ---------- */
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const SIGN = { '♭': 'flat', '♯': 'sharp', '°': 'dim', 'ø': 'half', '△': 'maj' };
  const wrap = (c) => `<span class="dojo-cn-${SIGN[c]}"><span class="dojo-cn-t">${c}</span></span>`;
  function html(text) {
    return esc(String(text == null ? '' : text)).replace(/([°ø])(\d*)|[♭♯△]/g, (m, ring, digits) =>
      ring ? wrap(ring) + (digits ? `<sup class="dojo-cn-sup">${digits}</sup>` : '') : wrap(m));
  }
  // Put a chord name into an element: the class, and html() inside.
  function render(el, text) {
    el.classList.add('dojo-cn');
    el.innerHTML = html(text);
    return el;
  }

  /* ---------- the string → SVG <tspan>s (ui 0.9.0) ---------- */
  const fmt = (x) => String(Math.round(x * 1000) / 1000) + 'em';
  // Whether the set's fonts have loaded (chordName marks them on <html data-cn-ready>).
  function isReady(v) {
    const d = st.env.document, h = d && d.documentElement;
    const r = h && h.getAttribute ? h.getAttribute('data-cn-ready') || '' : '';
    return r.split(/\s+/).includes(v);
  }
  /**
   * The <tspan>s of a chord name, for inside <text class="dojo-cn"> (the letters' font comes from the CSS, as
   * in HTML). opts.font: the set (default: the chosen one); opts.ready: draw the glyphs (default: whether that
   * set's fonts have loaded; before that the plain ♭ ♯ ° ø show, as in HTML). The glyphs are the fonts'
   * symbols, not the characters, so give the <text> an aria-label with the string for reading aloud.
   */
  function svg(text, opts) {
    const o = opts || {};
    const v = o.font || st.font, set = SVG_SETS[v] || SVG_SETS.p;
    const ready = 'ready' in o ? !!o.ready : isReady(v);
    const parts = [];
    let pend = { dx: 0, dy: 0 };   // shifts owed to the next piece (dx, dy in em of the letters)
    const piece = (str, attrs) => {
      const a = Object.assign({}, attrs || {});
      const own = a._own || 1; delete a._own;    // the piece's size in em of the letters
      if (pend.dx) a.dx = (a.dx || 0) + pend.dx / own;
      if (pend.dy) a.dy = (a.dy || 0) + pend.dy / own;
      pend = { dx: 0, dy: 0 };
      const at = Object.entries(a).map(([k, x]) => ` ${k}="${typeof x === 'number' ? fmt(x) : esc(String(x))}"`).join('');
      parts.push(at ? `<tspan${at}>${esc(str)}</tspan>` : esc(str));
    };
    const s = String(text == null ? '' : text);
    const re = /([°ø])(\d*)|[♭♯△]/g;
    let last = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > last) piece(s.slice(last, m.index));
      if (m[1]) {
        const g = set[m[1] === '°' ? 'dim' : 'half'];
        if (ready) {
          const [ch, fs, top, ml, mr] = g;
          piece(ch, { _own: fs, 'font-family': set.sym, 'font-weight': '400', 'font-size': fs, dx: ml, dy: top });
          pend = { dx: mr * fs, dy: -top * fs };
        } else piece(m[1]);
        if (m[2]) {
          // the 7 of °7 ø7: .68em and raised .52em of itself, as in the CSS
          piece(m[2], { _own: 0.68, 'font-size': 0.68, dy: -0.52 });
          pend = { dx: pend.dx, dy: pend.dy + 0.52 * 0.68 };
        }
      } else if (ready && m[0] === '△') {
        // the triangle of maj7 (ui 0.10.0): the set's chord-symbol glyph, size and lift as in the CSS
        const [fam, ch, fs, top] = set.maj, a = { _own: fs, 'font-family': fam, 'font-weight': '400' };
        if (fs !== 1) a['font-size'] = fs;
        if (top) { a.dy = top; }
        piece(ch, a);
        if (top) pend = { dx: 0, dy: -top * fs };
      } else if (ready) piece(set[m[0] === '♭' ? 'flat' : 'sharp'], { 'font-family': set.sym, 'font-weight': '400' });
      else piece(m[0]);
      last = re.lastIndex;
    }
    if (last < s.length) piece(s.slice(last));
    return parts.join('');
  }

  /* ---------- the settings ---------- */
  let st = { key: null, font: DEFAULTS.font, dim: DEFAULTS.dim, maj: DEFAULTS.maj, subs: [], env: {}, ready: new Set() };
  const valid = (o) => ({
    font: o && FONTS.some((f) => f.v === o.font) ? o.font : DEFAULTS.font,
    dim: o && DIMS.includes(o.dim) ? o.dim : DEFAULTS.dim,
    maj: o && MAJS.includes(o.maj) ? o.maj : DEFAULTS.maj,
  });
  const isDefault = () => st.font === DEFAULTS.font && st.dim === DEFAULTS.dim && st.maj === DEFAULTS.maj;

  function load() {
    try {
      const s = st.env.localStorage && st.key ? st.env.localStorage.getItem(st.key) : null;
      return s ? JSON.parse(s) : null;
    } catch (e) { return null; }   // unreadable: the defaults
  }
  function save() {
    try {
      const s = st.env.localStorage;
      if (!s || !st.key) return;
      // nothing is written while all are the defaults, so an app that never shows the ⚙ rows stores nothing;
      // maj is written only when it is not the default, so the string is the one ui 0.9.0 wrote until it is used
      if (isDefault()) s.removeItem(st.key);
      else s.setItem(st.key, JSON.stringify(st.maj === DEFAULTS.maj ? { font: st.font, dim: st.dim } : { font: st.font, dim: st.dim, maj: st.maj }));
    } catch (e) { /* ignore: the choice still holds for this page */ }
  }
  function apply() {
    const d = st.env.document, h = d && d.documentElement;
    if (h && h.setAttribute) h.setAttribute('data-chord-font', st.font);
    ensureFonts(st.font);
  }
  // Once a set's fonts are in, mark it in <html data-cn-ready> so the CSS swaps the glyphs in (before that the
  // plain ♭ ♯ show, not empty boxes). A page without chordname.css loads nothing and stays plain.
  function ensureFonts(v) {
    const d = st.env.document, f = FONTS.find((x) => x.v === v);
    if (!f || st.ready.has(v) || !d || !d.fonts || typeof d.fonts.load !== 'function') return;
    st.ready.add(v);
    Promise.all(f.load.map((spec) => d.fonts.load(spec, f.probe + 'C'))).then((lists) => {
      if (!lists.every((l) => l && l.length)) { st.ready.delete(v); return; }
      const h = d.documentElement, cur = (h.getAttribute('data-cn-ready') || '').split(/\s+/).filter(Boolean);
      if (!cur.includes(v)) h.setAttribute('data-cn-ready', cur.concat(v).join(' '));
      // SVG names (svg()) carry the glyphs themselves, so the app redraws them now that they can show
      if (v === st.font) st.subs.slice().forEach((fn) => fn(get()));
    }, () => { st.ready.delete(v); });
  }

  /**
   * opts: key (the app's storage key; required to remember the choice), env: {localStorage, document} for tests.
   * Reads the saved choice, puts data-chord-font on <html> and starts loading that set's fonts. Returns get().
   */
  function init(opts) {
    const o = opts || {};
    const env = o.env || {};
    let ls; try { ls = root.localStorage; } catch (e) { ls = undefined; }
    st = {
      key: o.key || null, font: DEFAULTS.font, dim: DEFAULTS.dim, maj: DEFAULTS.maj, subs: [], ready: new Set(),
      env: { localStorage: 'localStorage' in env ? env.localStorage : ls, document: 'document' in env ? env.document : root.document },
    };
    Object.assign(st, valid(load()));
    apply();
    return get();
  }

  const get = () => ({ font: st.font, dim: st.dim, maj: st.maj });
  // set({font}) / set({dim}) / set({maj}) / several. Unknown values are ignored. Listeners get the new {font, dim, maj}.
  function set(patch) {
    const next = valid(Object.assign(get(), patch || {}));
    for (const k of ['font', 'dim', 'maj']) if (patch && k in patch && next[k] !== patch[k]) next[k] = st[k];
    if (next.font === st.font && next.dim === st.dim && next.maj === st.maj) return;
    st.font = next.font; st.dim = next.dim; st.maj = next.maj;
    save(); apply();
    st.subs.slice().forEach((fn) => fn(get()));
  }
  function onChange(fn) {
    st.subs.push(fn);
    return () => { const i = st.subs.indexOf(fn); if (i >= 0) st.subs.splice(i, 1); };
  }

  /* ---------- the ⚙ rows ---------- */
  /**
   * A section for the ⚙ (ui 0.5.0's form): heading コード名, a row of three buttons for the font (each shows
   * B♭7 in its own set), a row of two for dim (Cdim7 · Bm7(♭5) / C°7 · Bø7, in the chosen set) and a row of three
   * for maj (Cmaj7 / CM7 / C△7; ui 0.10.0).
   * opts: doc, heading (false: rows only, for a pop with one section), maj (false: no maj row, for an app whose
   * names never have maj7). Labels follow DojoUI.i18n when it is
   * loaded. Returns {el, dispose}. Needs menu.js (choice) and bind.js (bindChoice) loaded before it is called.
   */
  function section(opts) {
    const o = opts || {};
    const d = o.doc || st.env.document || root.document;
    const UI = root.DojoUI || {};
    const I = UI.i18n;
    const tr = (ja, en) => (I && I.tr ? I.tr(ja, en) : ja);
    const el = d.createElement('div'); el.className = 'dojo-sec'; el.dataset.fold = 'chordname';   // the id menu.fold() keeps its open/closed choice under (ui 0.11.0)
    const head = d.createElement('h3'); head.className = 'dojo-head';
    if (o.heading !== false) el.appendChild(head);
    const font = UI.menu.choice({ doc: d, kind: 'seg', options: FONTS.map((f) => ({ v: f.v })) });
    font.control.querySelectorAll('button').forEach((b) => {
      b.classList.add('dojo-cn'); b.setAttribute('data-chord-font', b.dataset.v); b.innerHTML = html('B♭7');
      ensureFonts(b.dataset.v);   // the samples need every set
    });
    const dim = UI.menu.choice({ doc: d, kind: 'seg', options: DIMS.map((v) => ({ v })) });
    dim.control.querySelectorAll('button').forEach((b) => {
      b.classList.add('dojo-cn'); b.innerHTML = html(b.dataset.v === 'circle' ? 'C°7・Bø7' : 'Cdim7・Bm7(♭5)');
    });
    el.appendChild(font.row); el.appendChild(dim.row);
    const MAJ_SAMPLE = { maj: 'Cmaj7', M: 'CM7', tri: 'C△7' };
    const maj = o.maj === false ? null : UI.menu.choice({ doc: d, kind: 'seg', options: MAJS.map((v) => ({ v })) });
    if (maj) {
      maj.control.querySelectorAll('button').forEach((b) => { b.classList.add('dojo-cn'); b.innerHTML = html(MAJ_SAMPLE[b.dataset.v]); });
      el.appendChild(maj.row);
    }
    function label() {
      head.textContent = tr('コード名', 'Chord names');
      font.label.textContent = tr('字体', 'Font');
      dim.label.textContent = tr('dim の書き方', 'Diminished');
      font.control.querySelectorAll('button').forEach((b) => {
        const f = FONTS.find((x) => x.v === b.dataset.v), name = tr(f.ja, f.en);
        b.setAttribute('aria-label', name); b.title = name;
      });
      dim.control.querySelectorAll('button').forEach((b) => {
        const t = b.dataset.v === 'circle' ? tr('丸印(C°7・Bø7)', 'Circles (C°7, Bø7)') : tr('文字(Cdim7・Bm7(♭5))', 'Letters (Cdim7, Bm7(♭5))');
        b.setAttribute('aria-label', t); b.title = t;
      });
      if (maj) {
        maj.label.textContent = tr('maj7 の書き方', 'Major 7th');
        maj.control.querySelectorAll('button').forEach((b) => { b.setAttribute('aria-label', MAJ_SAMPLE[b.dataset.v]); b.title = MAJ_SAMPLE[b.dataset.v]; });
      }
    }
    label();
    const offs = [
      UI.bindChoice(font.control, { get: () => st.font, set: (v) => set({ font: v }), onChange }),
      UI.bindChoice(dim.control, { get: () => st.dim, set: (v) => set({ dim: v }), onChange }),
    ];
    if (maj) offs.push(UI.bindChoice(maj.control, { get: () => st.maj, set: (v) => set({ maj: v }), onChange }));
    if (I && I.onChange) { const off = I.onChange(label); if (typeof off === 'function') offs.push(off); }
    return { el, dispose: () => offs.forEach((f) => f()) };
  }

  return { version, chordName: { version, FONTS: FONTS.map((f) => ({ v: f.v, ja: f.ja, en: f.en })), DIMS: DIMS.slice(), MAJS: MAJS.slice(), DEFAULTS: Object.assign({}, DEFAULTS), html, render, svg, init, get, set, onChange, section } };
});
