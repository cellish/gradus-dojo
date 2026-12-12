/* dojo-shared engrave — engrave.js
 * DojoEngrave.engrave(score, opts) → { inner, geo }: draws a score with VexFlow and returns the SVG
 * content plus the coordinates apps overlay on (engrave/docs/DESIGN.md 2). Needs the DOM and
 * VexFlow (window.VexFlow, engrave/vendor/vexflow-bravura.js) and DojoCore (time.js, pitch.js,
 * score.js for autoClefs). Load order: core files, vendor/vexflow-bravura.js, src/geo.js, src/engrave.js.
 *
 * It merges GR's GScore.engrave (gradus-dojo js/score.js) and RH's vfEngrave (reharm-dojo
 * js/score.js). The two drew differently in a few places, and apps must get the same picture as
 * before, so those places are options rather than one fixed choice:
 *   layout 'bars'   GR: one system, every bar the same content width (barWidth), staves placed by
 *                   their range, formatted per bar.
 *   layout 'beats'  RH: one system per call (opts.system), width proportional to beats (beatWidth),
 *                   key and time signatures, pickup, formatted to the stave with a trailing ghost.
 *   keySignature    false: accidentals as GR wrote them (shown when a step's alteration changes
 *                   within the bar); true: key signature and VexFlow's applyAccidentals (RH).
 *   beams           'pairs' (GR: two eighth notes in a row) or 'auto' (RH: generateBeams by beat).
 *
 * opts = {
 *   layout: 'bars' | 'beats',
 *   staves: [ { parts: [partId…], clef? } ],   top to bottom. clef: Part.clef, else autoClefs (D50)
 *   drawOrder: [partId…]                        order voices are drawn in (GR drew the cantus first)
 *   barWidth, topPad, ranges: { partId: [step…] }   'bars': extra steps a staff must make room for
 *   beatWidth, system: { from, count, slots, first?, last? }, top, height, softmax   'beats'
 *   keySignature, timeSignature: 'first' | false, beams,
 *   colors: { ink, staff },                     drawing colours (omit to leave VexFlow's defaults)
 *   style(partId, evIndex, event) → { note?: {fillStyle, strokeStyle}, key?: {fillStyle},
 *                                      ledger?: {strokeStyle, lineWidth} }   per note or rest
 * }
 * Returned geo: see geo.js. Results are cached by input (the style results are part of the key).
 */
(function (root, factory) {
  const ns = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoEngrave = Object.assign(root.DojoEngrave || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const VF = () => root.VexFlow;
  const DC = () => root.DojoCore;
  const LET = 'cdefgab';
  const ACC = { 1: '#', [-1]: 'b', 0: 'n', 2: '##', [-2]: 'bb' };
  const CLEF_TOP = { treble: 38, bass: 26 };   // diatonic step of the top line
  const CLEF_BOT = { treble: 30, bass: 18 };
  // Durations VexFlow can draw as one note, longest first (RH's VDUR), and triplet values (RH's TRIP).
  const VDUR = [[4, 'w'], [3, 'hd'], [2, 'h'], [1.5, 'qd'], [1, 'q'], [0.75, '8d'], [0.5, '8'], [0.375, '16d'], [0.25, '16'], [0.125, '32']];
  const TRIP = [[2 / 3, 'q'], [1 / 3, '8'], [1 / 6, '16']];
  const EPS = 1e-6;

  // Splits a duration (quarters) into drawable values, tied in order; triplet values stay single.
  function splitDur(d) {
    const tp = TRIP.find((x) => Math.abs(x[0] - d) < EPS);
    if (tp) return [[tp[0], tp[1], true]];
    const out = []; let r = d;
    while (r > EPS) { const v = VDUR.find((x) => x[0] <= r + EPS); if (!v) break; out.push(v); r -= v[0]; }
    return out;
  }
  const num = (f) => DC().toNumber(f);
  const plainKey = (p) => `${LET[((p.step % 7) + 7) % 7]}/${Math.floor(p.step / 7)}`;
  const spelledKey = (p) => `${LET[((p.step % 7) + 7) % 7]}${p.alter > 0 ? '#'.repeat(p.alter) : 'b'.repeat(-p.alter)}/${Math.floor(p.step / 7)}`;
  // Key signature name VexFlow understands, from fifths.
  const SIG = { 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#', '-1': 'F', '-2': 'Bb', '-3': 'Eb', '-4': 'Ab', '-5': 'Db', '-6': 'Gb', '-7': 'Cb' };

  let host = null, fontOk = false, failed = false;
  const cache = new Map();

  function prepareHost() {
    if (!host) {
      host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden';
      document.body.appendChild(host);
    }
    host.innerHTML = '';
    return host;
  }

  function clefOf(score, partId, given) {
    if (given) return given;
    const p = score.parts.find((x) => x.id === partId);
    if (p && p.clef) return p.clef;
    return DC().autoClefs(score, partId)[0].clef;
  }

  /* engrave(score, opts) → { inner, geo } (cached). */
  function engrave(score, opts) {
    const styles = {};
    if (opts.style) for (const p of score.parts) styles[p.id] = p.events.map((e, i) => opts.style(p.id, i, e) || null);
    const key = JSON.stringify([score, Object.assign({}, opts, { style: undefined }), styles]);
    const hit = cache.get(key);
    if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
    const out = (opts.layout === 'beats' ? engraveBeats : engraveBars)(score, opts, styles);
    cache.set(key, out);
    if (cache.size > 40) cache.delete(cache.keys().next().value);
    return out;
  }

  // Applies a style result to a note (GR set the whole note and its ledger lines; RH set the head).
  function applyStyle(sn, st, isRest) {
    if (!st) return;
    if (st.note) sn.setStyle(st.note);
    if (st.ledger && !isRest) sn.setLedgerLineStyle(st.ledger);
    if (st.key && !isRest) sn.setKeyStyle(0, st.key);
  }

  // Builds the tickables of one part inside [t0, t1). Returns { tk, items } where items record
  // each event's first tickable for the coordinates, and ties between split pieces.
  function buildPart(V, score, part, clef, t0, t1, opts, styles, meter, ctxTies) {
    const tk = [], items = [], tups = [];
    let trip = [], tripDur = 0;
    const seen = {};   // step -> last alteration shown in this bar (manual accidentals)
    part.events.forEach((e, ei) => {
      const s = num(e.t);
      if (s < t0 - EPS || s >= t1 - EPS) return;
      const st = styles[part.id] ? styles[part.id][ei] : null;
      const rest = !!e.pitches && e.pitches.length === 0, empty = e.pitches === null;
      const pieces = splitDur(Math.min(num(e.dur), t1 - s));
      let prev = null;
      pieces.forEach(([d, code, isT], pi) => {
        let sn;
        if (empty) sn = new V.GhostNote({ duration: code });
        else if (rest) {
          const rk = clef === 'bass' ? 'd/3' : meter.beats === 3 && code === 'w' ? 'd/5' : 'b/4';
          sn = new V.StaveNote({ keys: [rk], duration: code + 'r', clef });
        } else {
          const p = e.pitches[0];
          sn = new V.StaveNote({ keys: [opts.keySignature ? spelledKey(p) : plainKey(p)], duration: code, clef, autoStem: true });
          if (!opts.keySignature) {
            // GR's rule: show an accidental when the step's alteration differs from the last one
            // shown in this bar (none means natural); not on a note tied from the previous one.
            const before = seen[p.step] == null ? 0 : seen[p.step];
            if (!e.tieFrom && pi === 0 && p.alter !== before) sn.addModifier(new V.Accidental(ACC[p.alter]), 0);
            seen[p.step] = p.alter;
          }
        }
        if (code.endsWith('d') && !empty) V.Dot.buildAndAttach([sn], { all: true });
        if (isT) {
          trip.push(sn); tripDur += d;
          if (trip.length >= 3 && Math.abs(tripDur - Math.round(tripDur)) < EPS) { tups.push(new V.Tuplet(trip, { numNotes: 3, notesOccupied: 2, bracketed: false })); trip = []; tripDur = 0; }
        } else if (trip.length) { trip = []; tripDur = 0; }
        if (!empty) applyStyle(sn, st, rest);
        tk.push(sn);
        if (pi === 0) items.push({ ev: ei, e, sn, kind: empty ? 'ghost' : rest ? 'rest' : 'note', first: sn, last: sn, t: s });
        else if (!empty && !rest) items[items.length - 1].last = sn;
        if (prev && !empty && !rest) ctxTies.push([prev, sn, st]);
        prev = empty || rest ? null : sn;
      });
    });
    return { tk, items, tups };
  }

  // Coordinates of one drawn event.
  function noteGeo(it, sys, bar) {
    const sn = it.sn, ghost = it.kind === 'ghost';
    let x = ghost || !sn.getNoteHeadBeginX ? sn.getAbsoluteX() + 6 : (sn.getNoteHeadBeginX() + sn.getNoteHeadEndX()) / 2;
    if (!isFinite(x)) x = sn.getAbsoluteX() + 6;
    const absX = sn.getAbsoluteX(), w = sn.getWidth ? sn.getWidth() : 0;
    const left = it.kind === 'note' ? sn.getNoteHeadBeginX() - (sn.getMetrics().modLeftPx || 0) : absX;
    const right = it.kind === 'note' ? sn.getNoteHeadEndX() : absX + w;
    return { ev: it.ev, sys, bar, t: it.t, kind: it.kind, x, mid: absX + w / 2, left, right };
  }
  // Time → x points of a bar (RH's pts): the bar start, each event start, the bar end.
  function barPts(t0, t1, startX, endX, items) {
    const pts = [[t0, startX]];
    for (const it of items.slice().sort((a, b) => a.t - b.t)) {
      const cx = it.kind === 'rest' ? it.g.mid : it.g.x;
      if (Math.abs(it.t - t0) < EPS) pts[0] = [t0, cx];
      else if (!pts.some((p) => Math.abs(p[0] - it.t) < EPS)) pts.push([it.t, cx]);
    }
    pts.push([t1, endX]);
    return pts;
  }
  function drawTies(V, ctx, ties, colors) {
    for (const [a, b, st] of ties) {
      const tie = new V.StaveTie({ firstNote: a, lastNote: b, firstIndexes: [0], lastIndexes: [0] });
      if (st && st.note) { ctx.setFillStyle(st.note.fillStyle); ctx.setStrokeStyle(st.note.strokeStyle); if (tie.setStyle) tie.setStyle(st.note); }
      tie.setContext(ctx).draw();
    }
    if (colors && ties.some((x) => x[2] && x[2].note)) { ctx.setFillStyle(colors.ink); ctx.setStrokeStyle(colors.ink); }
  }

  /* ---- layout 'bars' (GR) ---- */
  function engraveBars(score, opts, styles) {
    const V = VF(), C = DC(), col = opts.colors;
    const meter = C.barPosition([0, 1], score.meter).meter, barLen = num(C.barLength(meter));
    let end = 0;
    for (const p of score.parts) for (const e of p.events) end = Math.max(end, num(e.t) + num(e.dur));
    const n = Math.max(1, Math.ceil(end / barLen - EPS));
    const staves = opts.staves.map((s) => ({ parts: s.parts, clef: clefOf(score, s.parts[0], s.clef) }));
    // Vertical: room above the top staff and between staves for ledger notes (GR's spacing).
    const SP = 10, STEP = 5;
    const stepsOf = (s) => {
      const out = [];
      for (const id of s.parts) {
        const p = score.parts.find((x) => x.id === id);
        for (const e of p.events) if (e.pitches) for (const q of e.pitches) out.push(q.step);
        if (opts.ranges && opts.ranges[id]) out.push(...opts.ranges[id]);
      }
      return out.length ? out : [CLEF_BOT[s.clef] + 4];
    };
    const tops = [];
    staves.forEach((s, i) => {
      const ss = stepsOf(s), hi = Math.max(...ss) - CLEF_TOP[s.clef], lo = CLEF_BOT[s.clef] - Math.min(...ss);
      s.hi = hi; s.lo = lo;
      if (i === 0) tops.push(26 + (opts.topPad || 0) + Math.max(0, hi) * STEP + 10);
      else {
        const gap = Math.max(38, 20 + Math.max(0, staves[i - 1].lo) * STEP + Math.max(0, hi) * STEP);
        tops.push(tops[i - 1] + 4 * SP + gap);
      }
      s.topY = tops[i];
    });
    const last = staves[staves.length - 1];
    const bottom = last.topY + 4 * SP + Math.max(0, last.lo) * STEP + 14;
    const probe = (c) => new V.Stave(0, 0, 400).addClef(c).getNoteStartX();
    const clefW = Math.max(...staves.map((s) => probe(s.clef))) + 10;
    const MW = opts.barWidth;
    const W = Math.ceil(clefW + n * MW + 16), H = Math.ceil(bottom + 70);
    const R = new V.Renderer(prepareHost(), V.Renderer.Backends.SVG); R.resize(W, H);
    const ctx = R.getContext();
    if (col) { ctx.setFillStyle(col.ink); ctx.setStrokeStyle(col.ink); }
    const boxOff = new V.Stave(0, 0, 100).getYForLine(0);   // a Stave's y includes the room above its top line
    const order = opts.drawOrder || score.parts.map((p) => p.id);
    const staffOf = (id) => staves.findIndex((s) => s.parts.includes(id));
    const items = {}, ties = [], bars = [], drawn = {};   // drawn[partId][ev] = {first, last, kind}
    let firstSt = null, lastSt = null;
    for (let m = 0; m < n; m++) {
      const x = m === 0 ? 0 : clefW + m * MW, w = m === 0 ? clefW + MW : MW;
      const sts = staves.map((s) => {
        const st = new V.Stave(x, s.topY - boxOff, w);
        if (col) st.setStyle({ strokeStyle: col.staff, fillStyle: col.staff });
        if (m === 0) st.addClef(s.clef);
        st.setNoteStartX(x + (m === 0 ? clefW : 0) + 10);
        if (m > 0) st.setBegBarType(V.BarlineType.NONE);
        if (m === n - 1) st.setEndBarType(V.BarlineType.END);
        return st;
      });
      sts.forEach((st) => st.setContext(ctx).draw());
      if (m === 0) firstSt = sts;
      lastSt = sts;
      const t0 = m * barLen, t1 = t0 + barLen;
      const voices = [], beams = [], tupl = [], barItems = [];
      for (const id of order) {
        const part = score.parts.find((p) => p.id === id), si = staffOf(id);
        const b = buildPart(V, score, part, staves[si].clef, t0, t1, opts, styles, meter, ties);
        const voice = new V.Voice({ numBeats: meter.beats, beatValue: meter.beatType }).setMode(V.Voice.Mode.SOFT);
        voice.addTickables(b.tk);
        voices.push([voice, sts[si]]);
        b.items.forEach((it) => { it.part = id; barItems.push(it); (drawn[id] = drawn[id] || {})[it.ev] = it; });
        tupl.push(...b.tups);
        if (opts.beams === 'pairs') {
          const real = (it) => it && it.kind === 'note';
          for (let k = 0; k + 1 < b.items.length; k++) {
            const a = b.items[k], c = b.items[k + 1];
            if (Math.abs(num(a.e.dur) - 0.5) < EPS && Math.abs(num(c.e.dur) - 0.5) < EPS && real(a) && real(c)) {
              const bm = new V.Beam([a.sn, c.sn]);
              const st = styles[id] && styles[id][a.ev];
              if (st && st.note) bm.setStyle(st.note);
              beams.push([bm, st]); k++;
            }
          }
        }
      }
      const fmt = new V.Formatter();
      voices.forEach(([v]) => fmt.joinVoices([v]));
      fmt.format(voices.map(([v]) => v), x + w - sts[0].getNoteStartX() - 12);
      voices.forEach(([v, st]) => v.draw(ctx, st));
      if (beams.length) {
        const st = beams[0][1];
        if (st && st.note) { ctx.setFillStyle(st.note.fillStyle); ctx.setStrokeStyle(st.note.strokeStyle); }
        beams.forEach(([bm]) => bm.setContext(ctx).draw());
        if (col) { ctx.setFillStyle(col.ink); ctx.setStrokeStyle(col.ink); }
      }
      tupl.forEach((t) => t.setTupletLocation(V.Tuplet.LOCATION_TOP).setContext(ctx).draw());
      barItems.forEach((it) => { it.g = noteGeo(it, 0, m); (items[it.part] = items[it.part] || []).push(it.g); });
      bars.push({ bar: m, t0, t1, x: m === 0 ? clefW : x, w: MW, staveX: x, staveW: w, noteStartX: sts[0].getNoteStartX(),
        pts: barPts(t0, t1, sts[0].getNoteStartX(), sts[0].getNoteEndX(), barItems) });
    }
    // Ties written in the score (tieNext) between two drawn notes, in part order then event order,
    // after the ties inside split notes. They take the colour of the note they start from.
    for (const id of order) {
      const part = score.parts.find((p) => p.id === id), d = drawn[id] || {};
      part.events.forEach((e, i) => {
        const a = d[i], c = d[i + 1];
        if (e.tieNext && a && c && a.kind === 'note' && c.kind === 'note') ties.push([a.last, c.first, styles[id] ? styles[id][i] : null]);
      });
    }
    drawTies(V, ctx, ties, col);
    if (staves.length > 1) {
      if (col) { ctx.setFillStyle(col.staff); ctx.setStrokeStyle(col.staff); }
      const conn = (a, b, type) => {
        const c = new V.StaveConnector(a, b).setType(type);
        if (col && c.setStyle) c.setStyle({ strokeStyle: col.staff, fillStyle: col.staff });
        c.setContext(ctx).draw();
      };
      conn(firstSt[0], firstSt[firstSt.length - 1], V.StaveConnector.type.SINGLE_LEFT);
      conn(lastSt[0], lastSt[lastSt.length - 1], V.StaveConnector.type.BOLD_DOUBLE_RIGHT);
    }
    const inner = host.querySelector('svg').innerHTML;
    const notes = {};
    for (const id of Object.keys(items)) notes[id] = items[id].sort((a, b) => a.ev - b.ev);
    const geo = {
      W, H, notes,
      systems: [{ x0: 0, x1: clefW + n * MW, clefW, t0: 0, t1: n * barLen, top: staves[0].topY - 4, bottom: last.topY + 4 * SP + 4,
        extentBottom: bottom, bars,
        staves: staves.map((s) => ({ parts: s.parts.slice(), topY: s.topY, topStep: CLEF_TOP[s.clef], step: STEP, clef: s.clef })) }],
    };
    return { inner, geo };
  }

  /* ---- layout 'beats' (RH) ---- */
  function engraveBeats(score, opts, styles) {
    const V = VF(), C = DC(), col = opts.colors;
    const meter = C.barPosition([0, 1], score.meter).meter, bpb = num(C.barLength(meter));
    const pkF = C.pickup(score.meter), pk = pkF ? num(pkF) : 0;
    const sys = opts.system, bps = sys.slots, firstFull = pk ? 1 : 0;
    const first = sys.first != null ? sys.first : sys.from === firstFull;
    let end = 0;
    for (const p of score.parts) for (const e of p.events) end = Math.max(end, num(e.t) + num(e.dur));
    const nbars = Math.round((end - pk) / bpb);
    const last = sys.last != null ? sys.last : sys.from - firstFull + sys.count >= nbars;
    const staff = opts.staves[0], clef = clefOf(score, staff.parts[0], staff.clef), part = score.parts.find((p) => p.id === staff.parts[0]);
    const key = opts.keySignature ? SIG[C.keySignature(score.keys[0].key).fifths] : null;
    const BW = opts.beatWidth, BAR_PAD = 14, T = opts.top, HB = opts.height;
    const modW = (withTime) => {
      const s = new V.Stave(0, 0, 400).addClef(clef);
      if (key) s.addKeySignature(key);
      if (withTime) s.addTimeSignature(`${meter.beats}/${meter.beatType}`);
      return s.getNoteStartX();
    };
    // The pickup's room: its notes plus space matching the gap after its last note.
    const pkEvs = pk && first ? part.events.filter((e) => num(e.t) < pk - EPS && e.pitches && e.pitches.length) : [];
    const pkLast = pkEvs.length ? num(pkEvs.reduce((a, e) => (C.cmp(e.t, a.t) > 0 ? e : a)).dur) : 0;
    const PK_PAD = 16 + pkLast * BW * 0.5, mw = modW(first && opts.timeSignature === 'first');
    const pkW = first && pk ? pk * BW + 30 + PK_PAD : 0;
    const clefW = pkW ? mw + pkW : mw - 6;
    const W = modW(false) - 6 + bps * bpb * BW, barW = (W - clefW) / bps;
    const R = new V.Renderer(prepareHost(), V.Renderer.Backends.SVG); R.resize(W, HB);
    const ctx = R.getContext();
    const sys0 = pk + (sys.from - firstFull) * bpb;   // first full bar's start in score time
    const segs = [];
    if (pkW) segs.push({ t0: 0, t1: pk, x: 0, w: clefW, mods: true, bx: 0, bar: 0, pickup: true });
    for (let k = 0; k < sys.count; k++) {
      const own = k === 0 && !pkW;
      segs.push({ t0: sys0 + k * bpb, t1: sys0 + (k + 1) * bpb, x: own ? 0 : clefW + k * barW, w: own ? clefW + barW : barW, mods: own, bx: clefW + k * barW, bar: sys.from + k });
    }
    const ties = [], bars = [], notes = {}, items = [];
    const vn = {};   // event index -> {first, last} drawn note, for ties across bars
    segs.forEach((sg, si) => {
      const st = new V.Stave(sg.x, T - 40, sg.w);
      if (col) st.setStyle({ strokeStyle: col.staff, fillStyle: col.staff });
      if (sg.mods) { st.addClef(clef); if (key) st.addKeySignature(key); if (first && opts.timeSignature === 'first') st.addTimeSignature(`${meter.beats}/${meter.beatType}`); }
      st.setNoteStartX(st.getNoteStartX() + (sg.pickup ? PK_PAD : BAR_PAD));
      if (si > 0) st.setBegBarType(V.BarlineType.NONE);
      if (last && si === segs.length - 1) st.setEndBarType(V.BarlineType.END);
      st.setContext(ctx).draw();
      const b = buildPart(V, score, part, clef, sg.t0, sg.t1, opts, styles, meter, ties);
      b.items.forEach((it) => { vn[it.ev] = { first: it.first, last: it.last }; });
      if (b.tk.length) {
        // VexFlow pushes a bar's last note to the right edge; a ghost after it keeps room
        // proportional to that note's length.
        const lastCode = b.tk[b.tk.length - 1].getDuration();
        const voice = new V.Voice({ numBeats: meter.beats, beatValue: meter.beatType }).setMode(V.Voice.Mode.SOFT);
        voice.addTickables([...b.tk, new V.GhostNote({ duration: lastCode })]);
        if (key) V.Accidental.applyAccidentals([voice], key);
        const beams = opts.beams === 'auto' ? V.Beam.generateBeams(b.tk.filter((x) => !x.isRest()), { groups: [new V.Fraction(1, 4)] }) : [];
        new V.Formatter({ softmaxFactor: opts.softmax || 10 }).joinVoices([voice]).formatToStave([voice], st);
        voice.draw(ctx, st);
        beams.forEach((bm) => bm.setContext(ctx).draw());
        b.tups.forEach((t) => t.setTupletLocation(V.Tuplet.LOCATION_TOP).setContext(ctx).draw());
      }
      b.items.forEach((it) => { it.g = noteGeo(it, 0, sg.bar); items.push(it); });
      bars.push({ bar: sg.bar, t0: sg.t0, t1: sg.t1, x: sg.bx, w: sg.pickup ? sg.w : barW, staveX: sg.x, staveW: sg.w, noteStartX: st.getNoteStartX(),
        pts: barPts(sg.t0, sg.t1, st.getNoteStartX(), st.getNoteEndX(), b.items) });
      // Only a pickup bar has the key: a key set to undefined is lost in JSON, so a copy of geo (or a
      // cached one) would no longer equal it.
      if (sg.pickup) bars[bars.length - 1].pickup = true;
    });
    drawTies(V, ctx, ties.splice(0), col);
    // Ties written in the score (tieNext), possibly reaching into the next or previous system.
    part.events.forEach((e, i) => {
      if (!e.tieNext) return;
      const a = vn[i], c = vn[i + 1];
      if (!a && !c) return;
      new V.StaveTie({ firstNote: a ? a.last : undefined, lastNote: c ? c.first : undefined, firstIndexes: [0], lastIndexes: [0] }).setContext(ctx).draw();
    });
    const inner = host.querySelector('svg').innerHTML;
    notes[part.id] = items.map((it) => it.g).sort((a, b) => a.ev - b.ev);
    const geo = {
      W, H: HB, notes,
      systems: [{ x0: 0, x1: W, clefW, t0: segs[0].t0, t1: segs[segs.length - 1].t1, top: T, bottom: T + 40, bars,
        staves: [{ parts: staff.parts.slice(), topY: T, topStep: CLEF_TOP[clef], step: 5, clef }] }],
    };
    return { inner, geo };
  }

  /* whenReady(cb): calls cb once VexFlow and the Bravura font are usable (or have failed to
   * load: check ready()). GR and RH each polled document.fonts the same way. */
  function whenReady(cb) {
    if (!VF()) { failed = true; if (cb) cb(false); return; }
    let n = 0;
    const tick = () => {
      let ok = false;
      try { ok = document.fonts.check('30px Bravura'); } catch (e) { ok = true; }
      if (ok) { fontOk = true; cache.clear(); if (cb) cb(true); return; }
      if (++n < 80) setTimeout(tick, 100); else { failed = true; if (cb) cb(false); }
    };
    tick();
  }
  const ready = () => !!VF() && fontOk;
  const clearCache = () => cache.clear();

  return { version: '0.1.1', engrave, whenReady, ready, failed: () => failed, clearCache, splitDur };
});
