/* dojo-shared core — rules/melodic.js
 * 声部ごとの規則: 大きな跳躍(leap)、旋律の音域の幅(ambitus。旧 GR の range)、声部の音域(range。VL)、増音程の旋律(augMel。VL)。
 * GR(gradus-dojo js/engine.js の analyze)と VL(voice-leading-dojo js/theory.js の check)の判定部から移した。
 * 読み込み順: pitch.js → time.js → key.js → rules.js → rules/melodic.js
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode ? Object.assign({}, require('../pitch.js'), require('../rules.js')) : root.DojoCore;
  if (!deps || !deps.toMidi || !deps.registerRule) throw new Error('rules/melodic.js は pitch.js と rules.js の後に読み込む');
  const ns = factory(deps);
  if (isNode) module.exports = ns;
  else root.DojoCore = Object.assign(root.DojoCore || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const version = '0.13.0';

  /* 大きな跳躍: 声部の、打鍵する隣り合う2音(途中が未入力なら見ない)の跳躍が
   * 「オクターヴを超える」(case 'over')か「7度」(case 'seventh')
   * params.roles    見る声部の役割(既定 ['answer'])
   * params.measure  オクターヴを超えるかの測り方: 'steps'(度数で9度以上。GR。既定)| 'semitones'(13半音以上。VL)
   * 同じ度数の動き(同音・半音階的な動き)は見ない(別の規則) */
  function melodicLeap(view, params, ctx) {
    const bySemi = params.measure === 'semitones';
    if (params.measure !== undefined && params.measure !== 'steps' && params.measure !== 'semitones') throw new RangeError(`leap の measure が不明: ${params.measure}`);
    const out = [];
    for (const v of ctx.voicesOf(params.roles)) {
      const P = ctx.attacks(v);
      for (let k = 1; k < P.length; k++) {
        const p = view.columns[P[k - 1]].notes[v], q = view.columns[P[k]].notes[v];
        if (!p || !q) continue;
        const ad = Math.abs(q.step - p.step), am = Math.abs(C.toMidi(q) - C.toMidi(p));
        if (ad === 0) continue;
        const over = bySemi ? am > 12 : ad > 7;
        const kase = over ? 'over' : ad === 6 ? 'seventh' : null;
        if (!kase) continue;
        const id = view.voices[v].id;
        out.push({ refs: [{ col: P[k - 1], voice: id }, { col: P[k], voice: id }], case: kase, vars: { voice: ctx.voice(v).name } });
      }
    }
    return out;
  }

  /* 旋律の音域の幅: 声部の打鍵した音の、最高音と最低音の度数の差が maxSteps を超える。
   * refs は最高音と最低音の列(何度でも)。vars.degrees は幅の度数(10度なら 10)
   * params.roles(既定 ['answer'])、params.maxSteps(既定 9 = 10度まで) */
  function ambitus(view, params, ctx) {
    const max = params.maxSteps === undefined ? 9 : params.maxSteps;
    const out = [];
    for (const v of ctx.voicesOf(params.roles)) {
      const filled = ctx.attacks(v).filter((c) => view.columns[c].notes[v]);
      if (filled.length < 2) continue;
      const ss = filled.map((c) => view.columns[c].notes[v].step), mx = Math.max(...ss), mn = Math.min(...ss);
      if (mx - mn <= max) continue;
      const id = view.voices[v].id;
      out.push({
        refs: filled.filter((c, k) => ss[k] === mx || ss[k] === mn).map((c) => ({ col: c, voice: id })),
        vars: { voice: ctx.voice(v).name, degrees: mx - mn + 1 },
      });
    }
    return out;
  }

  /* 声部の音域: 声部の音が、声部ごとの MIDI の範囲 params.ranges[声部id] = [下限, 上限] の外。
   * 打鍵する音ごとに見る。params.roles(既定 ['answer'])の声部はすべて ranges に入れること */
  function voiceRange(view, params, ctx) {
    const ranges = params.ranges || {};
    const out = [];
    for (const v of ctx.voicesOf(params.roles)) {
      const id = view.voices[v].id, r = ranges[id];
      if (!Array.isArray(r) || r.length !== 2) throw new Error(`range: 声部 ${id} の音域が params.ranges に無い`);
      for (const c of ctx.attacks(v)) {
        const p = view.columns[c].notes[v];
        if (!p) continue;
        const m = C.toMidi(p);
        if (m < r[0] || m > r[1]) out.push({ refs: [{ col: c, voice: id }], vars: { voice: ctx.voice(v).name, note: p } });
      }
    }
    return out;
  }

  /* 旋律の増音程と、解決しない減5度(VL の melodicAug。T18 で直したもの。D14)。a → b の進行を見る。c は b の次の音
   * (次が無ければ undefined、未入力なら null)。返り値は null か { case, up, oct, dn }
   *   case 'aug'     増2度・増4度・増5度(複音程も単音程に直して)
   *   case 'dim'     減5度で、次に反対方向へ2度進まない
   *   case 'dimLast' 減5度で最後の音へ入った(解決できない)
   * 同じ音名の動き(増1度 = C → C♯ の半音階的進行)は当てない。減5度の次が未入力(c === null)なら保留(null) */
  function augmentedMotion(a, b, c) {
    if (!a || !b || a.step === b.step) return null;
    const up = b.step > a.step, iv = C.interval(up ? a : b, up ? b : a);
    const oct = Math.floor(iv.d / 7), base = { up, oct, dn: iv.dn };
    if (iv.q === 'A' && (iv.dn === 1 || iv.dn === 3 || iv.dn === 4)) return Object.assign({ case: 'aug' }, base);
    if (iv.q !== 'd' || iv.dn !== 4) return null;
    if (c === null) return null;
    if (c !== undefined) { const d2 = c.step - b.step; if (Math.abs(d2) === 1 && (d2 > 0) !== up) return null; }
    return Object.assign({ case: c === undefined ? 'dimLast' : 'dim' }, base);
  }
  const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'];
  // 音程の名前(文言の {iv})。複音程は単音程の名前にオクターヴを添える(VL と同じ。「増4度（1オクターヴ上）」)
  function augName(r) {
    const aug = r.case === 'aug';
    return {
      ja: (aug ? '増' : '減') + (r.dn + 1) + '度' + (r.oct ? '（' + r.oct + 'オクターヴ' + (r.up ? '上' : '下') + '）' : ''),
      en: (aug ? 'augmented ' : 'diminished ') + ORD[r.dn] + (r.oct ? ` (${r.oct} octave${r.oct > 1 ? 's' : ''} ${r.up ? 'up' : 'down'})` : ''),
    };
  }
  /* augMel: 声部の、打鍵する隣り合う2音の進行が augmentedMotion に当たる。refs は2音、vars は voice・iv(音程の名前)
   * params.roles(既定 ['answer']。VL は与えたバスを見ない) */
  function melodicAug(view, params, ctx) {
    const out = [];
    for (const v of ctx.voicesOf(params.roles)) {
      const P = ctx.attacks(v), id = view.voices[v].id;
      for (let k = 0; k + 1 < P.length; k++) {
        const a = view.columns[P[k]].notes[v], b = view.columns[P[k + 1]].notes[v];
        const c = k + 2 < P.length ? view.columns[P[k + 2]].notes[v] : undefined;
        const r = augmentedMotion(a, b, c);
        if (r) out.push({ refs: [{ col: P[k], voice: id }, { col: P[k + 1], voice: id }], case: r.case, vars: { voice: ctx.voice(v).name, iv: augName(r) } });
      }
    }
    return out;
  }

  C.registerRule('leap', melodicLeap);
  C.registerRule('ambitus', ambitus);
  C.registerRule('range', voiceRange);
  C.registerRule('augMel', melodicAug);

  return { version, melodicLeap, ambitus, voiceRange, melodicAug, augmentedMotion };
});
