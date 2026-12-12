/* dojo-shared ui — keyboard.js
 * DojoUI.keyboard: the on-screen piano keyboard of D30 (design: ui/docs/INPUT.md 3.2; the look is keyboard.css).
 * Built from Voicing Dojo's buildKeyboard; clicks and touches are its handlers carried over as they are (touch
 * events with passive:false, elementFromPoint for glissandi, every finger of e.touches), not pointer events,
 * so what was tried on iPhone and iPad keeps working. It knows MIDI numbers and the text the app gives it.
 *
 * With an input (DojoUI.input.create()), a press calls input.press/release and the input's on/off light the
 * keys, so a MIDI keyboard or the PC keys light them too. Rebuilding is for range and row changes only; the
 * notes themselves change one class each.
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.12.0';
  const BLACK = new Set([1, 3, 6, 8, 10]);
  const isBlack = (m) => BLACK.has(((m % 12) + 12) % 12);
  const nameC = (m) => 'C' + (Math.floor(m / 12) - 1);
  // The roles a key can be coloured by (Adlib Dojo's keyboard: guide tones 3 and 7, the other chord tones, the
  // scale tones). The app decides which notes have which role; the keyboard only paints them.
  const TONES = ['guide', 'chord', 'scale'];

  /**
   * The keys of a range as rows (pure; tested in Node). The range is widened to start and end on white keys.
   * rows 2: split at the C nearest the middle (the upper row is the higher part, as in Voicing Dojo, which shows
   * an octave per row); without a C inside, at the white key nearest the middle.
   * Returns [{from, to}] from the top row down.
   */
  function layout(from, to, rows) {
    let a = Math.min(from, to), b = Math.max(from, to);
    if (isBlack(a)) a--;
    if (isBlack(b)) b++;
    if (rows !== 2 || b - a < 12) return [{ from: a, to: b }];
    const mid = (a + b) / 2;
    let split = null;
    for (let m = a + 1; m <= b; m++) if (m % 12 === 0 && (split === null || Math.abs(m - mid) < Math.abs(split - mid))) split = m;
    if (split === null) { split = Math.round(mid); if (isBlack(split)) split++; }
    let lowTo = split - 1; if (isBlack(lowTo)) lowTo--;
    return [{ from: split, to: b }, { from: a, to: lowTo }];
  }

  /**
   * el: the element to build in (emptied). opts: from, to (MIDI numbers), rows (1 | 2 | 'auto': 2 under
   * `narrow` px of width, default 600), input (DojoUI.input), labels ('c' = C3 and so on under each C, the
   * default; null for none).
   */
  function create(el, opts = {}) {
    const doc = el.ownerDocument, win = doc.defaultView;
    let from = opts.from == null ? 48 : opts.from, to = opts.to == null ? 71 : opts.to;
    let rowsOpt = opts.rows == null ? 1 : opts.rows;
    const narrow = opts.narrow || 600, input = opts.input || null;
    const keys = new Map();          // midi → element
    let labels = {}, hint = { midis: [], low: null }, marks = {}, tones = {}, dots = [], band = null, builtRows = 0;
    const offs = [];
    const listen = (t, type, fn, o) => { t.addEventListener(type, fn, o); offs.push(() => t.removeEventListener(type, fn, o)); };

    el.classList.add('dojo-kb');
    el.setAttribute('role', el.getAttribute('role') || 'group');

    const rowsNow = () => (rowsOpt === 'auto' ? ((el.clientWidth || win.innerWidth) < narrow ? 2 : 1) : rowsOpt);

    function build() {
      el.textContent = '';
      keys.clear();
      const rows = layout(from, to, rowsNow());
      builtRows = rows.length;
      el.classList.toggle('dojo-kb-2', rows.length === 2);
      const frag = doc.createDocumentFragment();
      for (const r of rows) {
        const row = doc.createElement('div');
        row.className = 'dojo-kb-row';
        // white keys in order, each black key a child of the white key before it (Voicing Dojo's layout)
        for (let m = r.from; m <= r.to; m++) {
          if (isBlack(m)) continue;
          const w = doc.createElement('div');
          w.className = 'dojo-kb-w';
          w.dataset.midi = String(m);
          keys.set(m, w);
          if (m < r.to && isBlack(m + 1)) {
            const k = doc.createElement('div');
            k.className = 'dojo-kb-b';
            k.dataset.midi = String(m + 1);
            w.appendChild(k);
            keys.set(m + 1, k);
          }
          row.appendChild(w);
        }
        if (band) {
          const bb = doc.createElement('div');
          bb.className = 'dojo-kb-band';
          bb.hidden = true;
          row.appendChild(bb);
        }
        frag.appendChild(row);
      }
      el.appendChild(frag);
      paint();
    }

    // Everything but the keys themselves: pressed, hint, marks, labels, dots, band. Cheap, so run after builds
    // and setters; a single note changes only its own class (onNote below).
    function paint() {
      const heldNow = input ? input.held() : new Set();
      for (const [m, k] of keys) {
        k.classList.toggle('is-on', heldNow.has(m));
        k.classList.toggle('is-hint', hint.midis.includes(m));
        k.classList.toggle('is-hint-low', hint.low === m);
        k.classList.toggle('is-dot', dots.includes(m));
        const tn = tones[m];
        for (const t of TONES) k.classList.toggle('is-tone-' + t, tn === t);
        const mk = marks[m];
        k.classList.toggle('is-good', mk === 'good'); k.classList.toggle('is-bad', mk === 'bad'); k.classList.toggle('is-missing', mk === 'missing');
        let text = labels[m];
        if (text === undefined && opts.labels !== null && (opts.labels === undefined || opts.labels === 'c') && m % 12 === 0) text = nameC(m);
        setPart(k, 'dojo-kb-label', text || '');
        setPart(k, 'dojo-kb-mark', mk === 'good' ? '✓' : mk === 'bad' ? '✕' : '');
      }
      el.querySelectorAll('.dojo-kb-band').forEach((bb) => placeBand(bb));
    }
    // a key's text parts live in their own spans, kept before the black key child so they sit at the bottom
    function setPart(k, cls, text) {
      let s = Array.from(k.children).find((c) => c.classList.contains(cls));
      if (!text) { if (s) s.remove(); return; }
      if (!s) { s = doc.createElement('span'); s.className = cls; k.insertBefore(s, k.firstChild); }
      if (cls === 'dojo-kb-mark') s.setAttribute('aria-hidden', 'true');
      s.textContent = text;
    }
    function placeBand(bb) {
      const row = bb.parentElement;
      const ws = Array.from(row.children).filter((c) => c.classList.contains('dojo-kb-w') && band && +c.dataset.midi >= band.from && +c.dataset.midi <= band.to);
      if (!ws.length) { bb.hidden = true; return; }
      const first = ws[0], last = ws[ws.length - 1];
      bb.hidden = false;
      bb.style.left = first.offsetLeft + 'px';
      bb.style.width = (last.offsetLeft + last.offsetWidth - first.offsetLeft) + 'px';
      bb.textContent = band.label || '';
    }

    // ---- input: presses go to the input, its on/off light the keys ----
    if (input) {
      offs.push(input.onNote((ev) => { const k = keys.get(ev.midi); if (k) k.classList.toggle('is-on', ev.type === 'on'); }));
    }
    const press = (m, src, t) => { if (input) input.press(m, src, undefined, t); };
    const release = (m, src, t) => { if (input) input.release(m, src, t); };
    function noteAt(x, y) {
      const hit = doc.elementFromPoint(x, y);
      const k = hit && hit.closest ? hit.closest('[data-midi]') : null;
      return k && el.contains(k) ? Number(k.dataset.midi) : null;
    }
    const pointers = new Map();      // 'mouse' | 'touch-<id>' → the note it holds (or null between keys)
    function move(id, note, t) {
      const prev = pointers.get(id);
      if (prev === note) return;
      if (prev !== undefined && prev !== null) release(prev, id, t);
      if (note !== null) press(note, id, t);
      pointers.set(id, note);
    }
    function onTouch(e) {
      e.preventDefault();
      const ids = new Set();
      // Only touches that began on the keyboard count (one that began elsewhere does not play when it slides
      // over). targetTouches would hold only the touches that began on the same key, so the second finger
      // would release the first: e.touches is used.
      for (let i = 0; i < e.touches.length; i++) {
        const t = e.touches[i];
        if (!el.contains(t.target)) continue;
        const id = 'touch-' + t.identifier;
        ids.add(id);
        move(id, noteAt(t.clientX, t.clientY), e.timeStamp);
      }
      for (const [id, note] of Array.from(pointers)) {
        if (id.startsWith('touch-') && !ids.has(id)) { if (note !== null) release(note, id, e.timeStamp); pointers.delete(id); }
      }
    }
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) listen(el, type, onTouch, { passive: false });
    let mouseDown = false;
    listen(el, 'mousedown', (e) => {
      const note = noteAt(e.clientX, e.clientY);
      if (note === null) return;
      mouseDown = true;
      move('mouse', note, e.timeStamp);
    });
    listen(win, 'mousemove', (e) => { if (mouseDown) move('mouse', noteAt(e.clientX, e.clientY), e.timeStamp); });
    listen(win, 'mouseup', (e) => {
      if (!mouseDown) return;
      mouseDown = false;
      const prev = pointers.get('mouse');
      if (prev !== undefined && prev !== null) release(prev, 'mouse', e.timeStamp);
      pointers.delete('mouse');
    });
    // rows 'auto' follows the width, rebuilding only when the number of rows changes
    if (rowsOpt === 'auto') listen(win, 'resize', () => { if (rowsNow() !== builtRows) build(); });

    build();

    return {
      el,
      setRange(a, b) { from = a; to = b; build(); },
      setRows(n) { rowsOpt = n; build(); },
      rows: () => builtRows,
      setHint(midis, { low = null } = {}) { hint = { midis: Array.from(midis || []), low }; paint(); },
      setMarks(m) { marks = Object.assign({}, m || {}); paint(); },
      // {[midi]: 'guide' | 'chord' | 'scale'}: a fill under the pressed colour and the hint (ui 0.12.0)
      setTones(t) { tones = Object.assign({}, t || {}); paint(); },
      setLabels(l) { labels = Object.assign({}, l || {}); paint(); },
      setDots(midis) { dots = Array.from(midis || []); paint(); },
      setBand(b) { const had = !!band; band = b || null; if (had !== !!band) build(); else paint(); },
      keyRect: (m) => { const k = keys.get(m); return k ? k.getBoundingClientRect() : null; },
      keyElement: (m) => keys.get(m) || null,
      dispose() { offs.splice(0).forEach((f) => f()); el.textContent = ''; el.classList.remove('dojo-kb', 'dojo-kb-2'); keys.clear(); },
    };
  }

  return { version, keyboard: { create, layout } };
});
