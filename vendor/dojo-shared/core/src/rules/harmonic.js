/* dojo-shared core — rules/harmonic.js
 * 和音と調を使う規則: 第7音の解決(seventh)、導音の重複(ltDouble)。VL(voice-leading-dojo js/theory.js の check)から移した。
 * 0.11.0 から調性版(tonal-2v)の規則: chordTone・nct・susp・prep・bassNote・sixFour・third・ltOuter・first・last・outOfKey(下)。
 * 判定の入力 View の view.key(と columns[i].key)・columns[i].chord を使う(rules.js の先頭のコメント)。無い列では何も出さない。
 * 声部の数は決めていない(四声の VL にも、二声の Gradus の調性版にも使う。見る声部は params.roles)。
 * 読み込み順: pitch.js → time.js → key.js → rules.js → rules/harmonic.js
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode ? Object.assign({}, require('../pitch.js'), require('../key.js'), require('../rules.js')) : root.DojoCore;
  if (!deps || !deps.toMidi || !deps.leadingTone || !deps.registerRule) throw new Error('rules/harmonic.js は pitch.js・key.js・rules.js の後に読み込む');
  const ns = factory(deps);
  if (isNode) module.exports = ns;
  else root.DojoCore = Object.assign(root.DojoCore || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const version = '0.13.0';
  const ALL = ['answer', 'given', 'reference'];
  // 音高・音名の綴りが同じ(オクターヴは見ない)
  const sameName = (p, q) => !!p && !!q && C.sameSpelling(p, q);
  const keyOf = (view, c) => view.columns[c].key || view.key || null;

  /* 第7音の解決: 和音の第7音(columns[c].chord.seventh と同じ綴り)を鳴らしている声部が、次の列で和音が変わる(chord.id が違う)のに、
   * 2度下行(度数で1つ下、半音で1か2下)しない。refs は前後の2音、vars は voice・note(第7音の音高)
   * params.roles(既定 ['answer']。VL は与えたバスを見ない)
   * 列は打鍵にかかわらず隣どうしを比べる(四声体の和音の列。和音の中で鳴り続ける音は、和音が変わる所で見る) */
  function seventhResolution(view, params, ctx) {
    const out = [];
    const voices = ctx.voicesOf(params.roles);
    for (let c = 0; c + 1 < view.columns.length; c++) {
      const ch = view.columns[c].chord, ch2 = view.columns[c + 1].chord;
      if (!ch || !ch.seventh) continue;
      if (ch2 && ch2.id === ch.id) continue;
      for (const v of voices) {
        const p = view.columns[c].notes[v], q = view.columns[c + 1].notes[v];
        if (!p || !q || !sameName(p, ch.seventh)) continue;
        const dd = q.step - p.step, dm = C.toMidi(q) - C.toMidi(p);
        if (dd === -1 && (dm === -1 || dm === -2)) continue;
        const id = view.voices[v].id;
        out.push({ refs: [{ col: c, voice: id }, { col: c + 1, voice: id }], vars: { voice: ctx.voice(v).name, note: p } });
      }
    }
    return out;
  }

  /* 導音の重複: 同じ列で2つ以上の声部が調の導音(key.js の leadingTone。短調は和声的短音階の導音)を鳴らす。
   * refs はその声部ぜんぶ、vars.note は導音(PitchClass)
   * params.roles(既定は全部の声部。VL は与えたバスも数える)
   * params.requireComplete(既定 true): 見る声部のどれかが音を持たない(未入力・休符)列は見ない(VL と同じ) */
  function leadingToneDouble(view, params, ctx) {
    const out = [];
    const voices = ctx.voicesOf(params.roles || ALL), complete = params.requireComplete !== false;
    view.columns.forEach((col, c) => {
      const key = keyOf(view, c);
      if (!key) return;
      if (complete && voices.some((v) => !col.notes[v])) return;
      const lt = C.leadingTone(key);
      const hits = voices.filter((v) => sameName(col.notes[v], lt));
      if (hits.length > 1) out.push({ refs: hits.map((v) => ({ col: c, voice: view.voices[v].id })), vars: { note: lt } });
    });
    return out;
  }

  /* ================= 調性版(tonal-2v)の和音の文脈の規則(0.11.0。T31、D34〜D37) =================
   * どれも columns[i].chord(和音の綴り)と調を使い、無い列では何も出さない。拍頭 = columns[i].strong(省くと拍頭)。
   * 「打鍵する」は columns[i].attack(省くと打鍵)。和音の構成音かは綴りで比べる(異名同音の書き違いは構成音でない)。 */
  const isStrong = (col) => col.strong !== false;
  const attacks = (col, v) => !col.attack || col.attack[v];
  const isCT = (p, ch) => !!ch && ch.tones.some((t) => sameName(p, t));
  const chordName = (ch) => ch.name || ch.id;
  // 声部 v の打鍵の列で、列 c の前後の音(無ければ undefined、未入力なら null)
  function around(view, ctx, v, c) {
    const P = ctx.attacks(v), i = P.indexOf(c);
    const at = (k) => (k < 0 || k >= P.length ? undefined : view.columns[P[k]].notes[v]);
    return { i, P, prev2: at(i - 2), prev: at(i - 1), next: at(i + 1), next2: at(i + 2) };
  }
  const step = (a, b) => Math.abs(b.step - a.step) === 1;
  const sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);

  /* chordTone: 拍頭で打鍵する音が、その和音の構成音でない(D35。タイで拍頭へ続く音は掛留の規則 susp・prep が見る)。
   * params.roles(既定 ['answer']) */
  function chordToneRule(view, params, ctx) {
    const out = [];
    view.columns.forEach((col, c) => {
      if (!col.chord || !isStrong(col)) return;
      for (const v of ctx.voicesOf(params.roles)) {
        const p = col.notes[v];
        if (!p || !attacks(col, v) || isCT(p, col.chord)) continue;
        out.push({ refs: [{ col: c, voice: view.voices[v].id }], vars: { voice: ctx.voice(v).name, note: p, chord: chordName(col.chord) } });
      }
    });
    return out;
  }

  /* 非和声音の形(D35): 拍頭でない所で打鍵する、和音の構成音でない音が、類ごとに許す形でない。
   *   第1類・第4類: 許す形なし(第4類の弱拍は構成音)。第2類: 経過音・刺繍音。第3類・第5類: これにカンビアータ・二重刺繍
   *   経過音   前の音から2度で入り、同じ向きに2度で出る
   *   刺繍音   前の音から2度で入り、2度で前の音へ戻る
   *   カンビアータ 前の音から2度下(上)で入り、同じ向きに3度跳躍し、次に反対向きに2度進む
   *   二重刺繍 前の音 a から2度で入り、反対側の2度へ3度跳び、a へ戻る(上から入っても下から入ってもよい。2つの非和声音のどちらにも当てはめる)
   * 前後が未入力なら保留(出さない)。類は view.species(省くと第5類)。params.roles(既定 ['answer']) */
  const NCT_FORMS = { 1: [], 2: ['passing', 'neighbor'], 3: ['passing', 'neighbor', 'cambiata', 'doubleNeighbor'], 4: [],
    5: ['passing', 'neighbor', 'cambiata', 'doubleNeighbor'] };
  function nctForm(a0, a, p, b, b2) {
    // a0: 前の前、a: 前、p: この音、b: 次、b2: 次の次(undefined は無し、null は未入力)
    const forms = [];
    if (a && b && step(a, p) && step(p, b)) {
      if (sign(p.step - a.step) === sign(b.step - p.step)) forms.push('passing');
      else if (b.step === a.step) forms.push('neighbor');
    }
    if (a && b && step(a, p) && b.step - p.step === 2 * sign(p.step - a.step) && b2 && step(b, b2) && sign(b2.step - b.step) === -sign(p.step - a.step)) forms.push('cambiata');
    // 二重刺繍の1つ目(a → p → b → a)と2つ目(a0 → a → p → a0)
    if (a && b && b2 && step(a, p) && b.step === a.step - (p.step - a.step) && b2.step === a.step) forms.push('doubleNeighbor');
    if (a0 && a && b && step(a0, a) && p.step === a0.step - (a.step - a0.step) && b.step === a0.step) forms.push('doubleNeighbor');
    const pending = a === null || b === null || (a && b && step(a, p) && b.step - p.step === 2 * sign(p.step - a.step) && b2 === null);
    return { forms, pending };
  }
  function nonChordTone(view, params, ctx) {
    const out = [], allowed = NCT_FORMS[view.species || 5];
    view.columns.forEach((col, c) => {
      if (!col.chord || isStrong(col)) return;
      for (const v of ctx.voicesOf(params.roles)) {
        const p = col.notes[v];
        if (!p || !attacks(col, v) || isCT(p, col.chord)) continue;
        const r = around(view, ctx, v, c), f = nctForm(r.prev2, r.prev, p, r.next, r.next2);
        if (f.forms.some((x) => allowed.includes(x))) continue;
        if (f.pending) continue;
        out.push({ refs: [{ col: c, voice: view.voices[v].id }], case: allowed.length ? 'form' : 'none',
          vars: { voice: ctx.voice(v).name, note: p, chord: chordName(col.chord) } });
      }
    });
    return out;
  }

  /* 掛留(D35 の第4類。厳格版の susp・prep を和音に読み替え): 拍頭へタイで続く音(その列で打鍵しない)が、今の和音の構成音でないとき、
   *   prep  その音を打鍵した列の和音の構成音でない(準備されていない)
   *   susp  次に打鍵する音が、2度下行(度数で1つ下、半音で1か2下)で、その列の和音の構成音になっていない(次が未入力なら保留)
   * params.roles(既定 ['answer'])
   * 掛留の見分け方と解決の条件は suspensionAt(third も使う。同じ条件を2か所に書かない) */
  // 声部 v の列 c の音が掛留(拍頭へタイで続き、その列で打鍵せず、今の和音の構成音でない音)なら
  //   { p: その音, prepCol: 打鍵した列(無ければ undefined), resCol: 次に打鍵する列(無ければ undefined),
  //     q: その音(未入力なら null), resolved: q が2度下行(度数で1つ下、半音で1か2下)で、resCol の和音の構成音 }、掛留でなければ null
  function suspensionAt(view, ctx, v, c) {
    const col = view.columns[c], p = col.notes[v];
    if (!col.chord || !isStrong(col) || !p || attacks(col, v) || isCT(p, col.chord)) return null;
    const P = ctx.attacks(v), before = P.filter((x) => x < c), resCol = P.find((x) => x > c);
    const q = resCol === undefined ? undefined : view.columns[resCol].notes[v];
    const resolved = !!q && q.step - p.step === -1 && [-1, -2].includes(C.toMidi(q) - C.toMidi(p)) && isCT(q, view.columns[resCol].chord);
    return { p, prepCol: before[before.length - 1], resCol, q, resolved };
  }
  function suspensions(view, ctx, roles, kind) {
    const out = [];
    view.columns.forEach((col, c) => {
      for (const v of ctx.voicesOf(roles)) {
        const sp = suspensionAt(view, ctx, v, c);
        if (!sp) continue;
        const { p, prepCol: ca, resCol: nb } = sp;
        const id = view.voices[v].id, vars = { voice: ctx.voice(v).name, note: p, chord: chordName(col.chord) };
        if (kind === 'prep') {
          const ch = ca === undefined ? null : view.columns[ca].chord;
          if (ca !== undefined && isCT(p, ch)) continue;
          out.push({ refs: ca === undefined ? [{ col: c, voice: id }] : [{ col: ca, voice: id }, { col: c, voice: id }], vars });
        } else {
          if (nb === undefined) { out.push({ refs: [{ col: c, voice: id }], case: 'none', vars }); continue; }
          if (sp.q === null || sp.resolved) continue;
          out.push({ refs: [{ col: c, voice: id }, { col: nb, voice: id }], case: 'resolve', vars });
        }
      }
    });
    return out;
  }
  const suspRule = (view, params, ctx) => suspensions(view, ctx, params.roles, 'susp');
  const prepRule = (view, params, ctx) => suspensions(view, ctx, params.roles, 'prep');

  /* bassNote(D34): 一番下の声部が、拍頭で打鍵する音が、和音のバス音(分数コードならそのベース、無ければ根音)でない。
   * params.roles(既定 ['answer']。一番下の声部がこの役割のときだけ見る) */
  function bassNoteRule(view, params, ctx) {
    const out = [], v = view.voices.length - 1;
    if (!ctx.voicesOf(params.roles).includes(v)) return out;
    view.columns.forEach((col, c) => {
      const p = col.notes[v];
      if (!col.chord || !isStrong(col) || !p || !attacks(col, v)) return;
      const want = col.chord.bass || col.chord.root;
      if (!sameName(p, want)) out.push({ refs: [{ col: c, voice: view.voices[v].id }], vars: { voice: ctx.voice(v).name, note: p, want, chord: chordName(col.chord) } });
    });
    return out;
  }

  /* sixFour(D34): 拍頭で一番下の声部が和音の第5音を鳴らす(第2転回形)のに、コード名がそのベースを指定していない
   * (指定された終止・経過の 6/4、たとえば C/G は当てない)。params.roles(既定は全部の声部。一番下の声部の役割) */
  function sixFourRule(view, params, ctx) {
    const out = [], v = view.voices.length - 1;
    if (!ctx.voicesOf(params.roles || ALL).includes(v)) return out;
    view.columns.forEach((col, c) => {
      const p = col.notes[v], ch = col.chord;
      if (!ch || !ch.fifth || !isStrong(col) || !p || !attacks(col, v)) return;
      if (sameName(p, ch.fifth) && !(ch.bass && sameName(ch.bass, ch.fifth))) out.push({ refs: [{ col: c, voice: view.voices[v].id }], vars: { note: p, chord: chordName(ch) } });
    });
    return out;
  }

  /* third(D36 ②): 拍頭で全部の声部が鳴っているのに、和音の第3音が無い(空虚5度・8度)。最初と最後の和音(の拍頭の列)は除く。
   * 0.12.0(D39): その列のどれかの声部が掛留(suspensionAt)で、同じ和音のうちに解決し、解決の列で第3音が鳴っていれば
   * (解決の音でも、そのとき鳴っている他の声部の音でも)出さない(4-3 の掛留など)。指摘の位置は拍頭の列のまま。
   * 解決の音が未入力なら保留する(出さない。作者の確認)。解決しない・解決の前に和音が変わる、のときは今までどおり出す */
  function thirdRule(view, params, ctx) {
    const out = [];
    const cols = view.columns.map((col, c) => c).filter((c) => view.columns[c].chord && isStrong(view.columns[c]));
    const firstId = cols.length ? view.columns[cols[0]].chord.id : null, lastId = cols.length ? view.columns[cols[cols.length - 1]].chord.id : null;
    const firstEnd = cols.findIndex((c) => view.columns[c].chord.id !== firstId);
    let lastStart = cols.length; while (lastStart > 0 && view.columns[cols[lastStart - 1]].chord.id === lastId) lastStart--;
    cols.forEach((c, k) => {
      if (k < (firstEnd < 0 ? cols.length : firstEnd) || k >= lastStart) return;
      const col = view.columns[c], ch = col.chord;
      if (!ch.third || col.notes.some((x) => !x)) return;
      if (col.notes.some((x) => sameName(x, ch.third))) return;
      const thirdAtResolution = col.notes.some((x, v) => {
        const sp = suspensionAt(view, ctx, v, c);
        if (!sp || sp.resCol === undefined) return false;
        const rc = view.columns[sp.resCol];
        if (!rc.chord || rc.chord.id !== ch.id) return false;
        if (sp.q === null) return true;   // 同じ和音のうちの解決が未入力: 保留
        return sp.resolved && rc.notes.some((y) => sameName(y, ch.third));
      });
      if (thirdAtResolution) return;
      out.push({ refs: col.notes.map((x, v) => ({ col: c, voice: view.voices[v].id })), vars: { chord: chordName(ch), third: ch.third } });
    });
    return out;
  }

  /* ltOuter(二声版。D36 ④): 属和音(根音が調の第5音か第7音)から主音を含む和音へ変わる所で、導音を鳴らしていた声部が
   * 半音上の主音へ進まない。VL の ltOuter と同じ線引き(VL の四声の ltOuter・ltInner は VL の側に残る)。params.roles(既定 ['answer']) */
  function leadingToneResolution(view, params, ctx) {
    const out = [];
    for (let c = 0; c + 1 < view.columns.length; c++) {
      const ch = view.columns[c].chord, ch2 = view.columns[c + 1].chord, key = keyOf(view, c);
      if (!ch || !ch2 || !key || ch.id === ch2.id) continue;
      const deg = (ch.root.letter - key.tonic.letter + 7) % 7;
      if (deg !== 4 && deg !== 6) continue;
      if (!ch2.tones.some((t) => sameName(t, key.tonic))) continue;
      const lt = C.leadingTone(key);
      for (const v of ctx.voicesOf(params.roles)) {
        const p = view.columns[c].notes[v], q = view.columns[c + 1].notes[v];
        if (!p || !q || !sameName(p, lt)) continue;
        if (sameName(q, key.tonic) && C.toMidi(q) - C.toMidi(p) === 1) continue;
        const id = view.voices[v].id;
        out.push({ refs: [{ col: c, voice: id }, { col: c + 1, voice: id }], vars: { voice: ctx.voice(v).name, note: p } });
      }
    }
    return out;
  }

  // 調の音階の音(主和音は 1・3・5 度)。短調は自然短音階(旋律的短音階で上げる6・7度は raised で返す)
  function scaleTones(key) {
    const sig = C.keySignature(key).alters, t = key.tonic.letter;
    const deg = (n, up) => { const letter = (t + n - 1) % 7; return { letter, alter: sig[letter] + (up ? 1 : 0) }; };
    const scale = [1, 2, 3, 4, 5, 6, 7].map((n) => deg(n));
    return { scale, triad: [deg(1), deg(3), deg(5)], raised: key.mode === 'minor' ? [deg(6, true), deg(7, true)] : [], deg };
  }

  /* first(調性版。D36 ⑤): 各声部の最初の音(打鍵する最初の音)が、主和音(調の1・3・5度)の構成音でない。params.roles(既定 ['answer']) */
  function firstTonal(view, params, ctx) {
    const out = [];
    for (const v of ctx.voicesOf(params.roles)) {
      const P = ctx.attacks(v);
      if (!P.length) continue;
      const c = P[0], p = view.columns[c].notes[v], key = keyOf(view, c);
      if (!p || !key) continue;
      if (scaleTones(key).triad.some((t) => sameName(p, t))) continue;
      out.push({ refs: [{ col: c, voice: view.voices[v].id }], vars: { voice: ctx.voice(v).name, note: p } });
    }
    return out;
  }

  /* last(調性版。D36 ⑤): 終わり方。case
   *   bass      一番下の声部が属音から主音へ(5→1)終わらない
   *   top       一番上の声部が主音に、2→1(2度下行)か 7→1(導音から半音上行)で終わらない
   *   interval  最後の2声が8度(か同度)でない
   * 見るのは params.roles(既定 ['answer'])の声部が関わるものだけ。最後の音が未入力なら保留 */
  function lastTonal(view, params, ctx) {
    const out = [], n = view.voices.length, roles = ctx.voicesOf(params.roles);
    const lastNotes = (v) => { const P = ctx.attacks(v); return { c: P[P.length - 1], c0: P[P.length - 2], p: P.length ? view.columns[P[P.length - 1]].notes[v] : null, p0: P.length > 1 ? view.columns[P[P.length - 2]].notes[v] : null }; };
    const lastCol = view.columns.length - 1;
    if (lastCol < 0) return out;
    const key = keyOf(view, lastCol);
    if (!key) return out;
    const st = scaleTones(key), tonic = st.deg(1), dom = st.deg(5), sup = st.deg(2), lt = C.leadingTone(key);
    const top = 0, bot = n - 1;
    if (roles.includes(bot) && n > 1) {
      const b = lastNotes(bot);
      if (b.p && b.p0 !== null && !(sameName(b.p, tonic) && b.p0 && sameName(b.p0, dom))) out.push({ refs: [b.c0, b.c].filter((x) => x !== undefined).map((x) => ({ col: x, voice: view.voices[bot].id })), case: 'bass', vars: { voice: ctx.voice(bot).name } });
    }
    if (roles.includes(top)) {
      const s = lastNotes(top);
      const ok = s.p && sameName(s.p, tonic) && s.p0 && ((sameName(s.p0, sup) && s.p.step - s.p0.step === -1) || (sameName(s.p0, lt) && s.p.step - s.p0.step === 1));
      if (s.p && s.p0 !== null && !ok) out.push({ refs: [s.c0, s.c].filter((x) => x !== undefined).map((x) => ({ col: x, voice: view.voices[top].id })), case: 'top', vars: { voice: ctx.voice(top).name } });
    }
    if (n > 1 && (roles.includes(top) || roles.includes(bot))) {
      const a = view.columns[lastCol].notes[top], b = view.columns[lastCol].notes[bot];
      if (a && b && !(sameName(a, b) && (a.step - b.step) % 7 === 0)) out.push({ refs: [{ col: lastCol, voice: view.voices[top].id }, { col: lastCol, voice: view.voices[bot].id }], case: 'interval', vars: {} });
    }
    return out;
  }

  /* outOfKey(D37): 打鍵する音について
   *   scale  調の音階に無い(短調は自然短音階と、旋律的短音階で上げる6・7度を音階の音とみなす)。和音の構成音なら当てない
   *   clash  短調で上げた6度・7度を非和声音に使い、今の和音がその音の上げない形を構成音に持つ(イ短調の Dm・F の上の F♯)
   * params.roles(既定 ['answer']) */
  function outOfKeyRule(view, params, ctx) {
    const out = [];
    view.columns.forEach((col, c) => {
      const key = keyOf(view, c);
      if (!key) return;
      const st = scaleTones(key), ch = col.chord;
      for (const v of ctx.voicesOf(params.roles)) {
        const p = col.notes[v];
        if (!p || !attacks(col, v)) continue;
        const ct = isCT(p, ch), id = view.voices[v].id;
        const keyName = { ja: C.formatKey(key, { style: 'ja' }), en: C.formatKey(key) };
        if (!ct && !st.scale.some((t) => sameName(p, t)) && !st.raised.some((t) => sameName(p, t))) {
          out.push({ refs: [{ col: c, voice: id }], case: 'scale', vars: { voice: ctx.voice(v).name, note: p, key: keyName } });
          continue;
        }
        if (!ct && ch && st.raised.some((t) => sameName(p, t))) {
          const other = ch.tones.find((t) => t.letter === (((p.step % 7) + 7) % 7) && t.alter !== p.alter);
          if (other) out.push({ refs: [{ col: c, voice: id }], case: 'clash', vars: { voice: ctx.voice(v).name, note: p, other, chord: chordName(ch) } });
        }
      }
    });
    return out;
  }

  C.registerRule('seventh', seventhResolution);
  C.registerRule('ltDouble', leadingToneDouble);
  C.registerRule('chordTone', chordToneRule);
  C.registerRule('nct', nonChordTone);
  C.registerRule('susp', suspRule);
  C.registerRule('prep', prepRule);
  C.registerRule('bassNote', bassNoteRule);
  C.registerRule('sixFour', sixFourRule);
  C.registerRule('third', thirdRule);
  C.registerRule('ltOuter', leadingToneResolution);
  C.registerRule('first', firstTonal);
  C.registerRule('last', lastTonal);
  C.registerRule('outOfKey', outOfKeyRule);

  return { version, seventhResolution, leadingToneDouble, chordToneRule, nonChordTone, nctForm, suspensionAt, suspRule, prepRule,
    bassNoteRule, sixFourRule, thirdRule, leadingToneResolution, firstTonal, lastTonal, outOfKeyRule };
});
