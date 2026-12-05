/* dojo-shared core — score.js
 * 楽譜データ(Score)を組み立て・検査し、判定の入力(View)などの派生データを作る。純粋な計算だけ。
 *
 * データの形(review 4.2、D13・D16・D22(c)(d))
 *   Score { schema: 'dojo-score/1', meta: { title?, source?, … },
 *           meter: [ { from: Pos, beats, beatType }, … ],      拍子の変化(小節の頭で起きる。from の昇順、最初は [0, 1])
 *           keys:  [ { from: Pos, key: { tonic: PitchClass, mode: 'major' | 'minor' } }, … ],
 *           tempo: [ { from: Pos, bpm }, … ],
 *           parts: [ Part, … ],                                上の声部から順に
 *           chords: [ Chord, … ],                              各拍の和音(Gradus の版の課題で与える進行もここ。D16)
 *           figures: [ { t: Pos, fig: '6/5' }, … ] }            数字付き低音(VL の課題の入力。D16)
 *   Part  { id, name?: 文字列 | { ja, en }, role: 'given' | 'answer' | 'reference', clef?, events: [ Event, … ] }
 *   Event { t: Pos, dur: Dur, pitches: [ Pitch, … ] | null, tieNext?, tieFrom?, marks?: [ 文字列 ], tuplet?: { actual, normal } }
 *     pitches: []   休符
 *     pitches: null 未入力(解答の、まだ書いていない音。判定では「打鍵する位置だが音が無い」)
 *     tieFrom: true 前の音からタイで続く(打鍵しない)。tieNext は次の音へタイで続く
 *     events は t の昇順。1つの Part の中で時間が重ならない
 *   Chord { t: Pos, dur?: Dur, root: PitchClass, quality: '<種類表の id>', bass: PitchClass | null }
 *     dur を省くと、次の和音まで(最後なら曲の終わりまで)
 *   Pitch は { step, alter }、PitchClass は { letter, alter }、Pos・Dur は [分子, 分母](4分音符 = 1)
 *
 * 派生データ
 *   columns(score) → View(rules.js の judge の入力)。列は、どれかの声部が音・休符・未入力を始める時点
 *     { voices: [ { id, name, role } ], columns: [ { t, notes, attack, ev } ] }
 *     ev[v] はその時点で声部 v に鳴っている Event の番号(parts[v].events の添字。無ければ null)
 *     judge は列に ev があると、Issue の refs に { part, ev } も足す({ col, voice } も残す。D28 ①)
 *     0.11.0 から、列に pos(小節の頭からの位置)・strong(小節の頭 = 拍頭か)、楽譜に調があれば key(その時点の調。keyAt)、
 *     和音があれば chord(その時点の和音の綴り。chord.js の chordSpelling。和音が無い所は null)も付き、
 *     View に key(最初の調)と、opts.species(類 1〜5)があれば species も付く(和音と調を使う規則 rules/harmonic.js 用)
 * 読み込み順: pitch.js → time.js → … → score.js(chord.js があれば和音の種類も検査する)
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode ? Object.assign({}, require('./pitch.js'), require('./time.js'), require('./key.js'), require('./chord.js')) : root.DojoCore;
  if (!deps || !deps.formatPitch || !deps.frac) throw new Error('score.js は pitch.js と time.js の後に読み込む');
  const ns = factory(deps);
  if (isNode) module.exports = ns;
  else root.DojoCore = Object.assign(root.DojoCore || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const version = '0.15.0';
  const SCHEMA = 'dojo-score/1';
  const ROLES = ['given', 'answer', 'reference'];
  const MODES = ['major', 'minor'];

  const clone = (x) => JSON.parse(JSON.stringify(x));
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const end = (e) => C.add(e.t, e.dur);
  const samePitch = (a, b) => a.step === b.step && a.alter === b.alter;

  /* ---------- 組み立て ---------- */
  /* createScore({ meta?, meter, keys?, tempo? }) → Score(parts・chords・figures は空)
   *   meter は Meter 1つ({ beats, beatType, pickup? })か、拍子の変化の列(弱起 pickup は最初の項目にだけ。time.js)。
 *   keys は Key 1つか、{ from, key } の列。tempo は bpm の数か列 */
  function createScore(opts) {
    opts = opts || {};
    if (opts.meter === undefined) throw new TypeError('createScore: meter(拍子)が無い');
    const one = (m, from) => {
      const x = { from: C.toFrac(from), beats: m.beats, beatType: m.beatType };
      if (m.pickup !== undefined && m.pickup !== null) x.pickup = C.toFrac(m.pickup);
      return x;
    };
    const meter = Array.isArray(opts.meter) ? opts.meter.map((m) => one(m, m.from)) : [one(opts.meter, [0, 1])];
    meter.forEach((m) => C.meter(m));
    C.barPosition([0, 1], meter);   // 拍子の変化の列として読めること
    let keys = [];
    if (Array.isArray(opts.keys)) keys = opts.keys.map((k) => ({ from: C.toFrac(k.from), key: clone(k.key) }));
    else if (opts.keys !== undefined) keys = [{ from: [0, 1], key: clone(opts.keys) }];
    keys.forEach((k, i) => { if (!isKey(k.key)) throw new TypeError(`createScore: keys[${i}] が調でない`); });
    let tempo = [];
    if (Array.isArray(opts.tempo)) tempo = opts.tempo.map((x) => ({ from: C.toFrac(x.from), bpm: x.bpm }));
    else if (opts.tempo !== undefined) tempo = [{ from: [0, 1], bpm: opts.tempo }];
    tempo.forEach((x, i) => { if (!(typeof x.bpm === 'number' && x.bpm > 0)) throw new TypeError(`createScore: tempo[${i}] の bpm が正の数でない`); });
    return { schema: SCHEMA, meta: clone(opts.meta || {}), meter, keys, tempo, parts: [], chords: [], figures: [] };
  }
  function isKey(k) { return isObj(k) && C.isPitchClass(k.tonic) && MODES.includes(k.mode); }

  function checkScore(score) {
    if (!isObj(score) || score.schema !== SCHEMA || !Array.isArray(score.parts)) throw new TypeError(`楽譜データ(${SCHEMA})でない`);
  }

  // addPart(score, { id, name?, role, clef?, events? }) → 新しい Score(下に足す)
  function addPart(score, part) {
    checkScore(score);
    if (!isObj(part) || typeof part.id !== 'string' || !part.id) throw new TypeError('addPart: id が無い');
    if (score.parts.some((p) => p.id === part.id)) throw new Error(`addPart: 声部 ${part.id} はもうある`);
    if (!ROLES.includes(part.role)) throw new TypeError(`addPart: 声部 ${part.id} の role が不明: ${part.role}`);
    let s = clone(score);
    const p = clone(part);
    const events = p.events || [];
    p.events = [];
    s.parts.push(p);
    for (const e of events) s = addEvent(s, p.id, e);
    return s;
  }

  function normEvent(e, where) {
    if (!isObj(e)) throw new TypeError(`${where}: Event がオブジェクトでない`);
    if (!C.isFrac(e.t) && !Number.isInteger(e.t)) throw new TypeError(`${where}: t が有理数でない`);
    if (!C.isFrac(e.dur) && !Number.isInteger(e.dur)) throw new TypeError(`${where}: dur が有理数でない`);
    const out = clone(e);
    out.t = C.toFrac(e.t); out.dur = C.toFrac(e.dur);
    if (C.cmp(out.t, 0) < 0) throw new RangeError(`${where}: t が負`);
    if (C.cmp(out.dur, 0) <= 0) throw new RangeError(`${where}: dur が正でない`);
    if (e.pitches !== null) {
      if (!Array.isArray(e.pitches)) throw new TypeError(`${where}: pitches は Pitch の配列か null`);
      e.pitches.forEach((p, i) => { if (!C.isPitch(p)) throw new TypeError(`${where}: pitches[${i}] が音高でない`); });
    }
    for (const k of ['tieNext', 'tieFrom']) if (e[k] !== undefined && typeof e[k] !== 'boolean') throw new TypeError(`${where}: ${k} が真偽値でない`);
    if (e.marks !== undefined && !(Array.isArray(e.marks) && e.marks.every((m) => typeof m === 'string'))) throw new TypeError(`${where}: marks は文字列の配列`);
    if (e.tuplet !== undefined && !(isObj(e.tuplet) && Number.isInteger(e.tuplet.actual) && Number.isInteger(e.tuplet.normal) && e.tuplet.actual > 0 && e.tuplet.normal > 0)) {
      throw new TypeError(`${where}: tuplet は { actual, normal }(正の整数)`);
    }
    return out;
  }

  // addEvent(score, partId, event) → 新しい Score。event は t の順の位置に入る(同じ t の後ろ)。重なりは validate が見る
  function addEvent(score, partId, event) {
    checkScore(score);
    const i = score.parts.findIndex((p) => p.id === partId);
    if (i < 0) throw new Error(`addEvent: 声部 ${partId} が無い`);
    const e = normEvent(event, `addEvent(${partId})`);
    const s = clone(score), evs = s.parts[i].events;
    let k = evs.length;
    while (k > 0 && C.cmp(evs[k - 1].t, e.t) > 0) k--;
    evs.splice(k, 0, e);
    return s;
  }

  /* ---------- 検査 ---------- */
  /* validate(score) → [ { code, level: 'error' | 'warn', part?, ev?, t?, bar?, … }, … ](空なら問題なし)
   *   構造: schema・part・event・meter・key・tempo・chord・figure(形が読めない)、partId(id の重なり)
   *   声部の重なり: overlap(1つの声部の中で音が時間で重なる)、order(events が t の順でない)
   *   小節の拍数: time.js の validateBars(gap・barCross・barIncomplete)
   *   タイと異名同音の整合: tieBroken(タイの片側が無い)、tieEnharmonic(異名同音にタイ。F#4 → G♭4)、
   *     tiePitch(違う音にタイ)、enharmonicInEvent(同じ時に同じ音高を2つの綴りで書いた。warn)
   *   和音: chordOverlap、chordQuality(種類表に無い id。chord.js があるときだけ) */
  function validate(score) {
    const out = [];
    const put = (code, level, x) => out.push(Object.assign({ code, level }, x || {}));
    if (!isObj(score) || score.schema !== SCHEMA) { put('schema', 'error', { expected: SCHEMA }); return out; }
    let meterOk = true;
    try { C.barPosition([0, 1], score.meter); } catch (e) { meterOk = false; put('meter', 'error', { detail: e.message }); }
    (score.keys || []).forEach((k, i) => { if (!isObj(k) || !C.isFrac(k.from) || !isKey(k.key)) put('key', 'error', { index: i }); });
    (score.tempo || []).forEach((x, i) => { if (!isObj(x) || !C.isFrac(x.from) || !(typeof x.bpm === 'number' && x.bpm > 0)) put('tempo', 'error', { index: i }); });
    if (!Array.isArray(score.parts)) { put('part', 'error', { detail: 'parts が配列でない' }); return out; }
    const ids = new Set();
    let shapesOk = true;
    score.parts.forEach((p, pi) => {
      if (!isObj(p) || typeof p.id !== 'string' || !p.id || !ROLES.includes(p.role) || !Array.isArray(p.events)) { put('part', 'error', { index: pi }); shapesOk = false; return; }
      if (ids.has(p.id)) put('partId', 'error', { part: p.id });
      ids.add(p.id);
      p.events.forEach((e, ei) => { try { normEvent(e, ''); } catch (err) { put('event', 'error', { part: p.id, ev: ei, detail: err.message.replace(/^: /, '') }); shapesOk = false; } });
    });
    if (!shapesOk) return out;
    for (const p of score.parts) {
      const evs = p.events;
      for (let i = 1; i < evs.length; i++) {
        if (C.cmp(evs[i].t, evs[i - 1].t) < 0) put('order', 'error', { part: p.id, ev: i, t: evs[i].t });
        else if (C.cmp(evs[i].t, end(evs[i - 1])) < 0) put('overlap', 'error', { part: p.id, ev: i, t: evs[i].t, with: i - 1 });
      }
      evs.forEach((e, i) => {
        const next = evs[i + 1], prev = evs[i - 1];
        const joined = (a, b) => !!a && !!b && C.eq(end(a), b.t);
        if (e.tieNext && !(joined(e, next) && next.tieFrom)) put('tieBroken', 'error', { part: p.id, ev: i, t: e.t, side: 'next' });
        if (e.tieFrom && !(joined(prev, e) && prev.tieNext)) put('tieBroken', 'error', { part: p.id, ev: i, t: e.t, side: 'from' });
        if (e.tieNext && joined(e, next) && next.tieFrom && e.pitches && next.pitches) {
          const a = e.pitches, b = next.pitches;
          const same = a.length === b.length && a.every((x) => b.some((y) => samePitch(x, y)));
          if (!same) {
            const midi = (ps) => ps.map(C.toMidi).sort((x, y) => x - y).join(',');
            put(midi(a) === midi(b) ? 'tieEnharmonic' : 'tiePitch', 'error', { part: p.id, ev: i + 1, t: next.t });
          }
        }
        if (e.pitches) {
          for (let a = 0; a < e.pitches.length; a++) for (let b = a + 1; b < e.pitches.length; b++) {
            const x = e.pitches[a], y = e.pitches[b];
            if (!samePitch(x, y) && C.toMidi(x) === C.toMidi(y)) put('enharmonicInEvent', 'warn', { part: p.id, ev: i, t: e.t });
          }
        }
      });
    }
    if (meterOk && !out.some((x) => x.code === 'order')) for (const x of C.validateBars(score)) out.push(x);
    const chords = score.chords || [];
    chords.forEach((c, i) => {
      const ok = isObj(c) && C.isFrac(c.t) && (c.dur === undefined || C.isFrac(c.dur)) && C.isPitchClass(c.root) &&
        typeof c.quality === 'string' && (c.bass === null || c.bass === undefined || C.isPitchClass(c.bass));
      if (!ok) { put('chord', 'error', { index: i }); return; }
      if (C.chordQuality && hasTable() && !C.chordQuality(c.quality)) put('chordQuality', 'error', { index: i, quality: c.quality });
      const prev = chords[i - 1];
      if (prev && C.isFrac(prev.t)) {
        if (C.cmp(c.t, prev.t) <= 0) put('chordOverlap', 'error', { index: i, t: c.t });
        else if (prev.dur && C.isFrac(prev.dur) && C.cmp(c.t, C.add(prev.t, prev.dur)) < 0) put('chordOverlap', 'error', { index: i, t: c.t });
      }
    });
    (score.figures || []).forEach((f, i) => { if (!isObj(f) || !C.isFrac(f.t) || typeof f.fig !== 'string') put('figure', 'error', { index: i }); });
    return out;
  }
  function hasTable() { try { return C.chordQualityIds().length > 0; } catch (e) { return false; } }

  /* ---------- 派生データ ---------- */
  function eventsOf(score, partId) {
    const p = score.parts.find((x) => x.id === partId);
    if (!p) throw new Error(`声部 ${partId} が無い`);
    return p.events;
  }

  /* columns(score, { parts? }) → View(rules.js の judge の入力)
   *   parts は声部の id の配列(この順で、上の声部から。省くと score.parts の順で全部)
   *   列は、どれかの声部の Event が始まる時点(t の昇順)。notes[v] はその時点で鳴っている音、
   *   attack[v] はその時点で打鍵するか(Event がそこで始まり、タイで続く音でも休符でもない。未入力は打鍵する)。
   *   音を2つ以上持つ Event(声部の中の和音)は View にできないので例外 */
  function columns(score, opts) {
    checkScore(score);
    const ids = (opts && opts.parts) || score.parts.map((p) => p.id);
    const parts = ids.map((id) => {
      const p = score.parts.find((x) => x.id === id);
      if (!p) throw new Error(`columns: 声部 ${id} が無い`);
      p.events.forEach((e, i) => {
        if (i > 0 && C.cmp(e.t, end(p.events[i - 1])) < 0) throw new Error(`columns: 声部 ${id} の音が重なるか t の順でない(${i})`);
        if (e.pitches && e.pitches.length > 1) throw new Error(`columns: 声部 ${id} の ${i} 番目の音が和音(View は1声部1音)`);
      });
      return p;
    });
    const times = [];
    for (const p of parts) for (const e of p.events) times.push(e.t);
    times.sort(C.cmp);
    const ts = times.filter((t, i) => i === 0 || !C.eq(t, times[i - 1]));
    const ptr = parts.map(() => 0);
    const cols = ts.map((t) => {
      const notes = [], attack = [], ev = [];
      parts.forEach((p, v) => {
        const evs = p.events;
        while (ptr[v] < evs.length && C.cmp(end(evs[ptr[v]]), t) <= 0) ptr[v]++;
        const e = evs[ptr[v]];
        if (!e || C.cmp(e.t, t) > 0) { notes.push(null); attack.push(false); ev.push(null); return; }
        const starts = C.eq(e.t, t) && !e.tieFrom;
        if (e.pitches === null) { notes.push(null); attack.push(starts); }
        else if (e.pitches.length === 0) { notes.push(null); attack.push(false); }
        else { notes.push(clone(e.pitches[0])); attack.push(starts); }
        ev.push(ptr[v]);
      });
      return { t: clone(t), notes, attack, ev };
    });
    const voices = parts.map((p) => {
      const v = { id: p.id, role: p.role };
      if (p.name !== undefined) v.name = clone(p.name);
      return v;
    });
    // 拍の位置・調・和音(和音と調を使う規則のため。声部の音だけを見る規則は使わない)
    const keys = score.keys || [], chords = score.chords || [];
    if (keys.length && !C.keyAt) throw new Error('columns: 調のある楽譜には key.js が要る');
    if (chords.length && !C.chordSpelling) throw new Error('columns: 和音のある楽譜には chord.js(と data/chord-qualities.js)が要る');
    for (const col of cols) {
      const bp = C.barPosition(col.t, score.meter);
      col.pos = bp.pos;
      col.strong = C.eq(bp.pos, 0);
      if (keys.length) { const k = C.keyAt(score, col.t); if (k) col.key = clone(k); }
      if (chords.length) { const ch = chordAt(score, col.t); col.chord = ch ? C.chordSpelling(ch) : null; }
    }
    const view = { voices, columns: cols };
    if (keys.length) { const k0 = C.keyAt(score, cols.length ? cols[0].t : [0, 1]) || keys[0].key; view.key = clone(k0); }
    if (opts && opts.species !== undefined) view.species = opts.species;
    return view;
  }

  /* voicePairs(score, kind?, { parts? }) → [ [上の声部の id, 下の声部の id], … ]
   *   kind: 'all'(既定。全部の組)・'adjacent'(隣どうし)・'outer'(外声)。rules.js の規則が使う組と同じ並び */
  function voicePairs(score, kind, opts) {
    checkScore(score);
    const ids = (opts && opts.parts) || score.parts.map((p) => p.id);
    const n = ids.length, out = [];
    if (kind === 'outer') { if (n > 1) out.push([ids[0], ids[n - 1]]); }
    else if (kind === 'adjacent') { for (let i = 0; i + 1 < n; i++) out.push([ids[i], ids[i + 1]]); }
    else if (kind === 'all' || kind === undefined) { for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push([ids[i], ids[j]]); }
    else throw new RangeError(`声部の組の指定が不明: ${kind}`);
    return out;
  }

  // chordAt(score, t) → その時点で鳴っている和音(Chord の写し)か null。dur の無い和音は次の和音まで
  function chordAt(score, t) {
    checkScore(score);
    t = C.toFrac(t);
    const cs = score.chords || [];
    for (let i = cs.length - 1; i >= 0; i--) {
      const c = cs[i];
      if (C.cmp(c.t, t) > 0) continue;
      if (c.dur && C.cmp(t, C.add(c.t, c.dur)) >= 0) return null;
      return clone(c);
    }
    return null;
  }

  /* autoClefs(score, partId, { ignoreExplicit }) → [ { bar, clef: 'treble' | 'bass' }, … ](bar は 0 から。最初は bar 0)
   *   声部の音域から音部記号を選ぶ(MusicXML の書き出し・浄書用)。Part に clef があればそれだけを返す(ignoreExplicit で無視)。
   *   小節ごとに、ト音記号とヘ音記号で要る加線の本数を数え(GR の js/score.js の pickClef と同じ数え方)、
   *   「加線の合計 + 切り替え1回につき CLEF_CHANGE_COST 本」が最も少ない並びを選ぶ。1つの音部記号は CLEF_MIN_BARS 小節以上続ける
   *   (頻繁に変えない。切り替えは小節の頭だけ)。切り替えが無く、両方の合計が同じなら、平均の音高が中央ハより下ならヘ音記号 */
  const CLEF_STAFF = { treble: { bot: 30, top: 38 }, bass: { bot: 18, top: 26 } };   // 第1線・第5線の音(step)。E4–F5、G2–A3
  const CLEF_CHANGE_COST = 3, CLEF_MIN_BARS = 4;
  function ledgerLines(step, clef) {
    const c = CLEF_STAFF[clef];
    if (step > c.top + 1) return Math.floor((step - c.top) / 2);
    if (step < c.bot - 1) return Math.floor((c.bot - step) / 2);
    return 0;
  }
  function autoClefs(score, partId, opts) {
    checkScore(score);
    const p = score.parts.find((x) => x.id === partId);
    if (!p) throw new Error(`autoClefs: 声部 ${partId} が無い`);
    if (p.clef && !(opts && opts.ignoreExplicit)) return [{ bar: 0, clef: p.clef }];
    const steps = [], cost = [];   // cost[bar] = [ト音記号の加線, ヘ音記号の加線]
    for (const e of p.events) {
      if (!e.pitches || !e.pitches.length) continue;
      const bar = C.barOf(e.t, score.meter);
      while (cost.length <= bar) cost.push([0, 0]);
      for (const x of e.pitches) { steps.push(x.step); cost[bar][0] += ledgerLines(x.step, 'treble'); cost[bar][1] += ledgerLines(x.step, 'bass'); }
    }
    const NAMES = ['treble', 'bass'];
    const avgClef = steps.length && steps.reduce((a, x) => a + x, 0) / steps.length < 28 ? 1 : 0;
    const n = cost.length;
    if (n === 0) return [{ bar: 0, clef: NAMES[avgClef] }];
    // 状態: [音部記号, 今の音部記号が続いた小節数(CLEF_MIN_BARS で頭打ち), 切り替えたか]。値は [費用, 切り替えの回数, 道筋]
    const L = CLEF_MIN_BARS;
    let states = new Map();
    const put = (m, key, v) => { const o = m.get(key); if (!o || v[0] < o[0] || (v[0] === o[0] && v[1] < o[1])) m.set(key, v); };
    for (const c of [0, 1]) put(states, `${c},1,0`, [cost[0][c], 0, [c]]);
    for (let i = 1; i < n; i++) {
      const next = new Map();
      for (const [key, v] of states) {
        const [c, r, sw] = key.split(',').map(Number);
        put(next, `${c},${Math.min(r + 1, L)},${sw}`, [v[0] + cost[i][c], v[1], v[2].concat(c)]);
        if (r >= L) put(next, `${1 - c},1,1`, [v[0] + cost[i][1 - c] + CLEF_CHANGE_COST, v[1] + 1, v[2].concat(1 - c)]);
      }
      states = next;
    }
    let best = null;
    for (const [key, v] of states) {
      const [, r, sw] = key.split(',').map(Number);
      if (sw && r < L) continue;   // 最後の音部記号も CLEF_MIN_BARS 小節以上
      if (!best || v[0] < best[0] || (v[0] === best[0] && v[1] < best[1])) best = v;
    }
    let path = best[2];
    if (best[1] === 0) {
      const tot = [0, 1].map((c) => cost.reduce((a, x) => a + x[c], 0));
      path = path.map(() => (tot[0] === tot[1] ? avgClef : tot[0] < tot[1] ? 0 : 1));
    }
    const out = [];
    path.forEach((c, bar) => { if (!out.length || out[out.length - 1].clef !== NAMES[c]) out.push({ bar, clef: NAMES[c] }); });
    return out;
  }

  /* diff(a, b) → [ { kind, change: 'added' | 'removed' | 'changed', part?, t?, a, b }, … ](同じなら空)
   *   kind: 'meter'・'keys'・'tempo'(列ごと)、'part'(声部の有無と name・role・clef)、'event'(声部ごと、t で対応を付ける)、
   *   'chord'・'figure'(t で対応を付ける)。a・b はそれぞれの側の値(無ければ null)。
   *   event の a・b には ev(events の添字)も付ける。解答例との比較・課題の穴埋めに使う */
  function diff(a, b) {
    checkScore(a); checkScore(b);
    const out = [];
    const J = (x) => JSON.stringify(x);
    for (const k of ['meter', 'keys', 'tempo']) if (J(a[k] || []) !== J(b[k] || [])) out.push({ kind: k, change: 'changed', a: clone(a[k] || []), b: clone(b[k] || []) });
    const head = (p) => ({ id: p.id, name: p.name, role: p.role, clef: p.clef });
    const ids = a.parts.map((p) => p.id).concat(b.parts.map((p) => p.id).filter((id) => !a.parts.some((p) => p.id === id)));
    const byT = (list, withIndex) => {
      const m = new Map();
      list.forEach((x, i) => {
        const k = J(C.toFrac(x.t));
        if (!m.has(k)) m.set(k, withIndex ? Object.assign(clone(x), { ev: i }) : clone(x));
      });
      return m;
    };
    const pairUp = (la, lb, kind, part, withIndex) => {
      const ma = byT(la, withIndex), mb = byT(lb, withIndex);
      const keys = [...new Set([...ma.keys(), ...mb.keys()])].sort((x, y) => C.cmp(JSON.parse(x), JSON.parse(y)));
      for (const k of keys) {
        const x = ma.get(k) || null, y = mb.get(k) || null;
        const strip = (z) => { if (!z) return z; const c = clone(z); delete c.ev; return c; };
        if (x && y && J(strip(x)) === J(strip(y))) continue;
        const d = { kind, change: !x ? 'added' : !y ? 'removed' : 'changed', t: JSON.parse(k), a: x, b: y };
        if (part !== undefined) d.part = part;
        out.push(d);
      }
    };
    for (const id of ids) {
      const pa = a.parts.find((p) => p.id === id), pb = b.parts.find((p) => p.id === id);
      if (!pa || !pb) { out.push({ kind: 'part', change: pa ? 'removed' : 'added', part: id, a: pa ? head(pa) : null, b: pb ? head(pb) : null }); }
      else if (J(head(pa)) !== J(head(pb))) out.push({ kind: 'part', change: 'changed', part: id, a: head(pa), b: head(pb) });
      pairUp(pa ? pa.events : [], pb ? pb.events : [], 'event', id, true);
    }
    pairUp(a.chords || [], b.chords || [], 'chord');
    pairUp(a.figures || [], b.figures || [], 'figure');
    return out;
  }

  return {
    version,
    createScore, addPart, addEvent, validate, columns, voicePairs, chordAt, diff, eventsOf, autoClefs,
  };
});
