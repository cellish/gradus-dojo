/* dojo-shared engrave — geo.js
 * Pure helpers over the coordinates engrave.js returns (`geo`). No DOM, so Node tests cover them
 * (engrave/docs/DESIGN.md 2.2). They reproduce how GR and RH used their own coordinates:
 *   xAt / edgeAt   RH's vfMap x(t) and edge(t)
 *   yOf / stepAt   GR's yOn(staff, s) and its inverse
 *   cells          GR's slotL / slotR (a note's box: halfway to its neighbours, or the barline)
 *
 * geo = {
 *   W, H,
 *   systems: [ {
 *     x0, x1, clefW, top, bottom, t0, t1,          t in quarter notes (numbers) from the score's position 0
 *     bars: [ { bar, t0, t1, x, w, staveX, staveW, noteStartX, pts: [[t, x], …], pickup? } ],
 *         x, w           the bar's content area (after clef/key/time on the system's first bar)
 *         staveX, staveW the stave segment as drawn (the first one includes the clef)
 *         pts            time → x points: the bar start, each note or rest start, the bar end
 *         pickup         true on a pickup bar (bar 0 of a score with a pickup)
 *     staves: [ { parts: [id…], topY, topStep, step, clef } ],   topY: y of the top line; topStep: its diatonic step
 *   } ],
 *   notes: { [partId]: [ { ev, sys, bar, t, kind: 'note'|'rest'|'ghost', x, mid, left, right } ] }
 *         x     notehead centre (ghost notes: their x + 6, as GR placed boxes for unentered slots)
 *         mid   centre of the note's whole width (RH used it for rests)
 *         left  left edge including accidentals (rests and ghosts: their x)
 *         right notehead's right edge
 * }
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoEngrave = Object.assign(root.DojoEngrave || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EPS = 1e-6;

  function systemAt(geo, t) {
    const s = geo.systems.find((x) => t >= x.t0 - EPS && t < x.t1 - EPS);
    return s || geo.systems[geo.systems.length - 1];
  }
  function barAt(sys, t) {
    return sys.bars.find((b) => t >= b.t0 - EPS && t < b.t1 - EPS) || sys.bars[sys.bars.length - 1];
  }

  /* xAt(geo, t) → x: between the points of the bar holding t, by straight lines (RH's x(t)). */
  function xAt(geo, t) {
    const b = barAt(systemAt(geo, t), t), p = b.pts;
    let j = 0;
    while (j < p.length - 2 && t >= p[j + 1][0] - EPS) j++;
    const f = (t - p[j][0]) / (p[j + 1][0] - p[j][0] || 1);
    return p[j][1] + f * (p[j + 1][1] - p[j][1]);
  }

  /* edgeAt(geo, t) → x where a cell starting at t begins (RH's edge(t)): a bar's content start,
   * the system's right end, just left of a note starting there, or a little left of xAt. */
  function edgeAt(geo, t) {
    const sys = systemAt(geo, t);
    // A pickup bar's start is not a cell edge (RH skipped its pickup segment here too).
    const bar = sys.bars.find((b) => Math.abs(b.t0 - t) < EPS && !b.pickup);
    if (bar) return bar.x;
    const last = sys.bars[sys.bars.length - 1];
    if (Math.abs(t - last.t1) < EPS) return last.staveX + last.staveW;
    const si = geo.systems.indexOf(sys);
    for (const id of Object.keys(geo.notes)) {
      const n = geo.notes[id].find((x) => x.sys === si && Math.abs(x.t - t) < EPS);
      if (n) return n.left - 6;
    }
    return xAt(geo, t) - 10;
  }

  /* yOf(staff, step) → y of a diatonic step (core's {step}: octave * 7 + letter) on that staff. */
  function yOf(staff, step) { return staff.topY + (staff.topStep - step) * staff.step; }
  /* stepAt(staff, y) → the nearest step at height y (for clicks). */
  function stepAt(staff, y) { return Math.round(staff.topStep - (y - staff.topY) / staff.step); }

  /* cells(geo, partId) → [ { ev, left, right } ]: each note's box, as GR drew its slots. The box
   * reaches halfway to the neighbouring notes of the same bar; at the ends it reaches the barline
   * (on a system's first bar, 8 px before the first note instead of the clef). */
  function cells(geo, partId) {
    const ns = geo.notes[partId] || [], out = [];
    geo.systems.forEach((sys, si) => sys.bars.forEach((b, bi) => {
      const inBar = ns.filter((n) => n.sys === si && n.bar === b.bar);
      const L0 = bi === 0 ? b.noteStartX - 8 : b.staveX, R0 = b.staveX + b.staveW;
      inBar.forEach((n, k) => out.push({
        ev: n.ev,
        left: k === 0 ? L0 : (inBar[k - 1].x + n.x) / 2,
        right: k === inBar.length - 1 ? R0 : (n.x + inBar[k + 1].x) / 2,
      }));
    }));
    return out.sort((a, b) => a.ev - b.ev);
  }

  return { xAt, edgeAt, yOf, stepAt, cells };
});
