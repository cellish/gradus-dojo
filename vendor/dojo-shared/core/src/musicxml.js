/* dojo-shared core — musicxml.js
 * 楽譜データ(score.js の dojo-score/1)と MusicXML 4.0(score-partwise、非圧縮の .musicxml。D18)の読み書き。
 * XML の読み書きは内蔵(npm・DOMParser に頼らない。ブラウザ・Worker・Node で同じに動く)。純粋な計算だけ。
 *
 * toMusicXML(score, opts)   → { xml, warnings }
 *   opts.figurePlus   数字付き低音の「+」の書き方。'accidental'(既定。調とバスから求めた ♯・♮・𝄪。外部の楽譜ソフトは plus を表示しないことがある)
 *                     | 'plus'(<prefix>plus</prefix> のまま。道場のアプリ間で「+」を保つとき)。D32
 *   opts.figureLyrics 真なら、数字をバスの音の歌詞(<lyric name="figures">。数字1段ごとに1行)としても書く(Sibelius など、<figured-bass> を読まないソフト用。既定は書かない。D32)
 * fromMusicXML(text, opts)  → { score, warnings }
 *   opts.figurePlus   'plus' なら、調の音を半音上げる臨時記号だけの数字(♯・♮・𝄪 と、その数字の前後)を「+」に読み替える(既定は書かれたまま '#'・'n'・'x')
 *                     <lyric name="figures">(figureLyrics で書いた数字の写し)は黙って読み飛ばす
 * detectUnsupported(text)   → [ { element, count, code } ](読み込むと捨てる・変わる要素の一覧)
 *   warnings は [ { code, … } ]。読めない・書けないものは黙って捨てずにここへ出す。
 *
 * 対応(review 4.2 の表)
 *   Pitch → <pitch><step><alter><octave>、Event の長さ → <duration>(<divisions> は全部の長さの分母の最小公倍数)
 *   Event の和音(同時の複数音)→ 2つ目から <chord/>、休符 → <rest/>、未入力(pitches: null)→ 休符として書き warnings に出す(D31 ①)
 *   タイ → <tie>・<tied>、連符(tuplet)→ <time-modification>・<tuplet>、marks → <articulations>(accent・staccato・tenuto)・<fermata>
 *   marks の 'optional'(GR の省ける休符。浄書と編集のための印)は書かない(読み戻すと普通の休符)
 *   弱起(拍子の pickup、time.js)→ 最初の小節を <measure number="0" implicit="yes"> にする(以後の小節は 1 から)。読むときは
 *     最初の小節の implicit="yes" だけを弱起として読む(長さは最初の声部のその小節の中身。2小節目以後の implicit は対応外)
 *   小節線をまたぐ音・記譜できない長さ → time.js の splitToNotatable で分けてタイでつなぐ(読み戻すと分けた音ごとの Event)
 *   Chord → <harmony>(<root>・<kind>・<degree>・<bass>。1つ目の声部に置く)。dur で終わる和音の後には <kind>none</kind>
 *   figures → <figured-bass>(最後の声部の、その時点で始まる音の前)。'6/5' の '/' ごとに <figure>。'#'・'b'・'n'・'+' は prefix・suffix
 *   Key → <key><fifths><mode>、Meter → <time>、tempo → <direction><sound tempo>、meta の title・source・composer → <work-title>・<source>・<creator>
 *   音部記号: Part の clef、無ければ score.js の autoClefs で音域から選ぶ(数小節以上続くときだけ小節の頭で変える)。
 *     読むときは、ファイルの音部記号が autoClefs と同じなら clef を持たせず、違えば clef に入れる(途中の変更は最初のものだけ)
 *   声部の id → <score-part id>(XML の名前として使えなければ P1… にして warnings)。name → <part-name>(ja・en の組なら ja)
 *   **role(課題の役割)と ruleset(版)は書かない**(D09)。読むときは opts.roles({ 声部の id: role })で与える(既定 'reference')
 * 読み込み順: pitch.js → time.js → key.js → chord.js → (data/chord-qualities.js) → score.js → musicxml.js
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? Object.assign({}, require('./pitch.js'), require('./time.js'), require('./key.js'), require('./chord.js'), require('./score.js'))
    : root.DojoCore;
  if (!deps || !deps.createScore || !deps.keySignature || !deps.parseChord) throw new Error('musicxml.js は pitch.js・time.js・key.js・chord.js・score.js の後に読み込む');
  const ns = factory(deps);
  if (isNode) module.exports = ns;
  else root.DojoCore = Object.assign(root.DojoCore || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const version = '0.13.0';
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

  /* ================= XML(小さな読み書き) ================= */
  // ノード: { name, attrs: {名前: 値}, children: [ノード | 文字列] }
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function decode(s, where) {
    return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (m, k) => {
      if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
      if (k in ENT) return ENT[k];
      throw new Error(`XML: 知らない実体参照 ${m}(${where})`);
    });
  }
  function parseXML(text) {
    if (typeof text !== 'string') throw new TypeError('XML の文字列を渡す');
    let i = 0;
    const doc = { name: '#document', attrs: {}, children: [] }, stack = [doc];
    const lineAt = (k) => text.slice(0, k).split('\n').length;
    const fail = (msg) => { throw new Error(`XML: ${msg}(${lineAt(i)}行目)`); };
    if (text.charCodeAt(0) === 0xFEFF) i = 1;
    while (i < text.length) {
      const top = stack[stack.length - 1];
      if (text[i] !== '<') {
        const j = text.indexOf('<', i), raw = text.slice(i, j < 0 ? text.length : j);
        if (raw.trim()) { if (top === doc) fail('要素の外に文字がある'); top.children.push(decode(raw, `${lineAt(i)}行目`)); }
        i = j < 0 ? text.length : j;
        continue;
      }
      if (text.startsWith('<?', i)) { const j = text.indexOf('?>', i); if (j < 0) fail('<? が閉じていない'); i = j + 2; continue; }
      if (text.startsWith('<!--', i)) { const j = text.indexOf('-->', i); if (j < 0) fail('コメントが閉じていない'); i = j + 3; continue; }
      if (text.startsWith('<![CDATA[', i)) {
        const j = text.indexOf(']]>', i); if (j < 0) fail('CDATA が閉じていない');
        top.children.push(text.slice(i + 9, j)); i = j + 3; continue;
      }
      if (text.startsWith('<!', i)) {   // DOCTYPE(内部サブセット [...] も読み飛ばす)
        let depth = 0, j = i + 2;
        for (; j < text.length; j++) { if (text[j] === '[') depth++; else if (text[j] === ']') depth--; else if (text[j] === '>' && depth <= 0) break; }
        i = j + 1; continue;
      }
      if (text[i + 1] === '/') {
        const m = /^<\/([^\s>]+)\s*>/.exec(text.slice(i, i + 200));
        if (!m) fail('閉じタグが読めない');
        if (top.name !== m[1]) fail(`閉じタグ </${m[1]}> が <${top.name}> と合わない`);
        stack.pop(); i += m[0].length; continue;
      }
      const m = /^<([A-Za-z_][\w.:-]*)/.exec(text.slice(i, i + 200));
      if (!m) fail('タグが読めない');
      const node = { name: m[1], attrs: {}, children: [] };
      i += m[0].length;
      for (;;) {
        while (/\s/.test(text[i])) i++;
        if (text.startsWith('/>', i)) { i += 2; top.children.push(node); break; }
        if (text[i] === '>') { i++; top.children.push(node); stack.push(node); break; }
        const a = /^([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/.exec(text.slice(i));
        if (!a) fail(`<${node.name}> の属性が読めない`);
        node.attrs[a[1]] = decode(a[3] !== undefined ? a[3] : a[4], `${lineAt(i)}行目`);
        i += a[0].length;
      }
      if (top === doc && doc.children.filter((x) => typeof x !== 'string').length > 1) fail('根の要素が2つある');
    }
    if (stack.length !== 1) fail(`<${stack[stack.length - 1].name}> が閉じていない`);
    const rootEl = doc.children.find((x) => typeof x !== 'string');
    if (!rootEl) throw new Error('XML: 要素が無い');
    return rootEl;
  }
  const kids = (n, name) => (n ? n.children.filter((c) => typeof c !== 'string' && (name === undefined || c.name === name)) : []);
  const kid = (n, name) => kids(n, name)[0] || null;
  const textOf = (n) => (n ? n.children.filter((c) => typeof c === 'string').join('').trim() : '');
  const kidText = (n, name) => textOf(kid(n, name));

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // el('note', {attrs}, [子 …])。子は el の結果か文字列(本文)。null・false は飛ばす
  const el = (name, attrs, children) => ({ name, attrs: attrs || {}, children: (children || []).filter((c) => c !== null && c !== false && c !== undefined) });
  const tx = (name, value, attrs) => el(name, attrs, [String(value)]);
  function writeNode(n, indent, out) {
    const a = Object.entries(n.attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
    if (!n.children.length) { out.push(`${indent}<${n.name}${a}/>`); return; }
    if (n.children.every((c) => typeof c === 'string')) { out.push(`${indent}<${n.name}${a}>${esc(n.children.join(''))}</${n.name}>`); return; }
    out.push(`${indent}<${n.name}${a}>`);
    for (const c of n.children) writeNode(c, indent + '  ', out);
    out.push(`${indent}</${n.name}>`);
  }

  /* ================= 共通の表 ================= */
  const STEPS = 'CDEFGAB';
  const TYPES = [[[8, 1], 'breve'], [[4, 1], 'whole'], [[2, 1], 'half'], [[1, 1], 'quarter'], [[1, 2], 'eighth'], [[1, 4], '16th'], [[1, 8], '32nd'], [[1, 16], '64th']];
  const typeOf = (base) => { const x = TYPES.find(([v]) => C.eq(v, base)); return x ? x[1] : null; };
  // 記譜の長さ → { base, dots }(付点2つまで)
  function notated(v) {
    for (const [b] of TYPES) for (const dots of [0, 1, 2]) {
      if (C.eq(C.mul(b, C.frac(2 ** (dots + 1) - 1, 2 ** dots)), v)) return { base: b, dots };
    }
    return null;
  }
  const CLEFS = { treble: ['G', 2, 0], bass: ['F', 4, 0], alto: ['C', 3, 0], tenor: ['C', 4, 0], 'treble-8vb': ['G', 2, -1], 'bass-8va': ['F', 4, 1] };
  const MARKS = { accent: 'articulations', staccato: 'articulations', tenuto: 'articulations', fermata: 'notations' };
  // 種類表の id ↔ MusicXML の <kind> と <degree>(値・変化・種類)
  const KINDS = {
    '': ['major'], m: ['minor'], dim: ['diminished'], aug: ['augmented'], sus4: ['suspended-fourth'], 5: ['power'],
    6: ['major-sixth'], m6: ['minor-sixth'], maj7: ['major-seventh'], 7: ['dominant'], m7: ['minor-seventh'], mM7: ['major-minor'],
    m7b5: ['half-diminished'], dim7: ['diminished-seventh'], '7#5': ['augmented-seventh'], 9: ['dominant-ninth'], maj9: ['major-ninth'],
    m9: ['minor-ninth'], 13: ['dominant-13th'], m11: ['minor-11th'],
    '7alt': ['dominant', [5, 0, 'subtract']], '7b9': ['dominant', [9, -1, 'add']], '7#9': ['dominant', [9, 1, 'add']],
    '7b13': ['dominant', [13, -1, 'add']], '7sus4': ['suspended-fourth', [7, -1, 'add']], '9sus4': ['suspended-fourth', [7, -1, 'add'], [9, 0, 'add']],
    add9: ['major', [9, 0, 'add']], 69: ['major-sixth', [9, 0, 'add']], m69: ['minor-sixth', [9, 0, 'add']], m11b5: ['minor-11th', [5, -1, 'alter']],
  };
  const kindKey = (kind, degrees) => kind + '|' + degrees.map((d) => d.join(',')).sort().join(';');
  const KIND_TO_ID = Object.fromEntries(Object.entries(KINDS).map(([id, [k, ...ds]]) => [kindKey(k, ds), id]));
  const FIG_ACC = { '#': 'sharp', '♯': 'sharp', b: 'flat', '♭': 'flat', n: 'natural', '♮': 'natural', x: 'double-sharp', '𝄪': 'double-sharp', '+': 'plus' };
  const FIG_SYM = { sharp: '#', flat: 'b', natural: 'n', 'double-sharp': 'x', 'sharp-sharp': 'x', plus: '+' };
  const FIG_SHOW = { sharp: '♯', flat: '♭', natural: '♮', 'double-sharp': '𝄪', plus: '+' };   // 歌詞として書くときの記号
  const FIG_PART = /^([#♯b♭n♮x𝄪+]?)(\d*)([#♯b♭n♮x𝄪+]?)$/;
  const ACC_OF = { '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' };   // 音の変化 → 臨時記号
  /* 数字付き低音の「+」の音の、実際の臨時記号(VL の parseFig と同じ読み方)。求められなければ null
   *   「+」の付いた音程(数字が無ければ3度)の音が、調の導音の文字なら導音の変化(短調は和声的短音階の導音、長調は調号どおり)、
   *   ほかの文字なら調号から半音上げた変化。臨時記号はその音の実際の変化で書く(イ短調の E の上の + → ♯、ハ短調の G の上 → ♮、
   *   ニ長調の A の上 → ♯) */
  function raisedAccidental(key, bass, num) {
    if (!key || !bass) return null;
    const letter = (((bass.step + (num ? Number(num) : 3) - 1) % 7) + 7) % 7;
    const lt = C.leadingTone(key);
    const alter = letter === lt.letter ? lt.alter : C.keySignature(key).alters[letter] + 1;
    return ACC_OF[alter] || null;
  }
  // その時点で最後の声部(バス)に鳴っている音(和音なら最も低い音)
  function bassAt(score, t) {
    const p = score.parts[score.parts.length - 1];
    const e = p && p.events.find((x) => C.cmp(x.t, t) <= 0 && C.cmp(t, C.add(x.t, x.dur)) < 0);
    if (!e || !e.pitches || !e.pitches.length) return null;
    return e.pitches.reduce((a, x) => (x.step < a.step ? x : a));
  }
  const ok = (x) => /^[A-Za-z_][\w.-]*$/.test(x);
  // fifths・mode → 主音(PitchClass)
  function tonicOf(fifths, mode) {
    const f = fifths + (mode === 'minor' ? 3 : 0), order = [3, 0, 4, 1, 5, 2, 6];   // F C G D A E B
    const k = f + 1;
    return { letter: order[((k % 7) + 7) % 7], alter: Math.floor(k / 7) };
  }
  const lcm = (a, b) => { const g = (x, y) => (y ? g(y, x % y) : x); return a / g(a, b) * b; };

  /* ================= 書き出し ================= */
  const FATAL = ['schema', 'part', 'event', 'order', 'overlap', 'meter', 'partId', 'key', 'tempo', 'chord', 'figure'];
  function toMusicXML(score, opts) {
    opts = opts || {};
    const warnings = [];
    const warn = (code, x) => warnings.push(Object.assign({ code }, x || {}));
    const probs = C.validate(score);
    const fatal = probs.filter((x) => FATAL.includes(x.code) && x.level === 'error');
    if (fatal.length) throw new Error(`toMusicXML: 書き出せない楽譜データ: ${fatal.map((x) => x.code + (x.part ? '(' + x.part + ')' : '')).join(', ')}`);
    for (const x of probs) if (x.code !== 'barCross' && x.code !== 'gap') warn('validate', { detail: x });
    const meter = score.meter;

    // 曲の終わり: 声部の音の終わり・和音・数字の位置の最大を、小節線まで
    let end = [0, 1];
    const upTo = (t) => { if (C.cmp(t, end) > 0) end = t; };
    for (const p of score.parts) for (const e of p.events) upTo(C.add(e.t, e.dur));
    for (const c of score.chords || []) upTo(c.dur ? C.add(c.t, c.dur) : c.t);
    for (const f of score.figures || []) upTo(f.t);
    let nBars = Math.max(1, C.barOf(end, meter) + (C.eq(C.barPosition(end, meter).pos, 0) ? 0 : 1));
    if (C.eq(end, 0)) nBars = 1;
    const barStart = (k) => C.barStart(k, meter);
    const scoreEnd = barStart(nBars);
    const pickup = C.pickup(meter);

    // 声部 → 長さのある項目(音・休符・forward)の列
    const ids = score.parts.map((p, i) => {
      if (ok(p.id)) return p.id;
      warn('partId', { part: p.id, written: 'P' + (i + 1) });
      return 'P' + (i + 1);
    });
    const streams = score.parts.map((p) => {
      const items = [];
      let cursor = [0, 1];
      const forward = (from, to) => {   // 空き(小節線で切る)
        let t = from;
        while (C.cmp(t, to) < 0) {
          const bar = C.barOf(t, meter), be = barStart(bar + 1), e = C.cmp(be, to) < 0 ? be : to;
          items.push({ kind: 'forward', t, dur: C.sub(e, t) });
          t = e;
        }
      };
      p.events.forEach((e, ei) => {
        if (C.cmp(e.t, cursor) > 0) forward(cursor, e.t);
        let pieces;
        if (e.tuplet) {
          const nv = notated(C.div(C.mul(e.dur, e.tuplet.actual), e.tuplet.normal));
          if (!nv) warn('tupletType', { part: p.id, ev: ei });
          if (C.barOf(e.t, meter) !== C.barOf(C.sub(C.add(e.t, e.dur), [1, 1024]), meter)) warn('tupletCross', { part: p.id, ev: ei });
          pieces = [{ t: e.t, dur: e.dur, base: nv && nv.base, dots: nv ? nv.dots : 0 }];
        } else {
          try { pieces = C.splitToNotatable(e.dur, meter, e.t); } catch (err) {
            warn('notatable', { part: p.id, ev: ei, detail: err.message });
            pieces = [{ t: e.t, dur: e.dur, base: null, dots: 0 }];
          }
        }
        const unentered = e.pitches === null;
        if (unentered) warn('unentered', { part: p.id, ev: ei, t: e.t });
        pieces.forEach((pc, k) => items.push({
          kind: 'note', t: pc.t, dur: pc.dur, base: pc.base, dots: pc.dots, ev: e, ei,
          pitches: unentered ? [] : e.pitches,
          tieFrom: !unentered && e.pitches.length > 0 && (k > 0 || !!e.tieFrom),
          tieNext: !unentered && e.pitches.length > 0 && (k < pieces.length - 1 || !!e.tieNext),
          first: k === 0, last: k === pieces.length - 1,
        }));
        cursor = C.add(e.t, e.dur);
      });
      if (C.cmp(cursor, scoreEnd) < 0) forward(cursor, scoreEnd);
      // 連符の括弧: 同じ比の連符が続く間を1組にし、記譜の長さの合計が「actual × 最初の音の音価」になったら閉じる
      let open = null;
      const close = () => { if (open) { open.lastItem.tupletStop = true; open = null; } };
      for (const it of items) {
        const tu = it.kind === 'note' && it.ev.tuplet;
        if (!tu || (open && (open.actual !== tu.actual || open.normal !== tu.normal))) close();
        if (!tu) continue;
        const nv = C.div(C.mul(it.dur, tu.actual), tu.normal);
        if (!open) { open = { actual: tu.actual, normal: tu.normal, sum: [0, 1], goal: C.mul(it.base || nv, tu.actual) }; it.tupletStart = true; }
        open.sum = C.add(open.sum, nv); open.lastItem = it;
        if (C.cmp(open.sum, open.goal) >= 0) close();
      }
      close();
      return items;
    });

    // 長さのない項目: 調・テンポ・和音(1つ目の声部)、数字(最後の声部)
    const zeros = score.parts.map(() => []);
    (score.keys || []).forEach((k) => {
      const ks = C.keySignature(k.key);
      if (Math.abs(ks.fifths) > 7) warn('keyFifths', { from: k.from, fifths: ks.fifths });
      score.parts.forEach((p, i) => zeros[i].push({ kind: 'key', t: k.from, order: 0, node: el('attributes', {}, [el('key', {}, [tx('fifths', ks.fifths), tx('mode', k.key.mode)])]) }));
    });
    (score.tempo || []).forEach((x) => zeros[0].push({ kind: 'tempo', t: x.from, order: 1, offsetOk: true, node: (off) => el('direction', { placement: 'above' }, [
      el('direction-type', {}, [el('metronome', {}, [tx('beat-unit', 'quarter'), tx('per-minute', x.bpm)])]), off, el('sound', { tempo: String(x.bpm) })]) }));
    const chords = score.chords || [];
    chords.forEach((c, i) => {
      const node = harmonyNode(c, warn, i);
      if (node) zeros[0].push({ kind: 'harmony', t: c.t, order: 2, offsetOk: true, node });
      if (c.dur) {
        const stop = C.add(c.t, c.dur), next = chords[i + 1];
        const until = next ? next.t : scoreEnd;
        if (C.cmp(stop, until) < 0) zeros[0].push({ kind: 'harmony', t: stop, order: 2, offsetOk: true, node: (off) => el('harmony', {}, [el('root', {}, [tx('root-step', 'C')]), tx('kind', 'none'), off]) });
      }
    });
    const last = score.parts.length - 1;
    const lyricsAt = new Map();   // 位置(JSON)→ 歌詞として書く数字の行(figureLyrics のとき)
    (score.figures || []).forEach((f, i) => {
      if (last < 0) return;
      const onset = score.parts[last].events.some((e) => C.eq(e.t, f.t));
      if (!onset) warn('figureOffset', { index: i, t: f.t });
      const fn = figureNode(f.fig, warn, i, opts.figurePlus === 'plus' ? null : { key: C.keyAt(score, f.t), bass: bassAt(score, f.t), t: f.t });
      zeros[last].push({ kind: 'figure', t: f.t, order: 3, node: fn.node });
      if (opts.figureLyrics) { if (onset) lyricsAt.set(JSON.stringify(C.toFrac(f.t)), fn.lines); else warn('figureLyric', { index: i, t: f.t }); }
    });

    // divisions
    let div = 1;
    const den = (x) => { div = lcm(div, C.toFrac(x)[1]); };
    for (const s of streams) for (const it of s) { den(it.t); den(it.dur); }
    for (const z of zeros) for (const it of z) den(it.t);
    meter.forEach((m) => den(m.from));
    const units = (x) => { const f = C.mul(x, div); if (f[1] !== 1) throw new Error('divisions の計算が合わない'); return f[0]; };

    // 声部ごとの小節。音部記号は Part の clef、無ければ音域から選ぶ(score.js の autoClefs。途中で変えることもある)
    const clefPlan = score.parts.map((p) => C.autoClefs(score, p.id));
    const partNodes = score.parts.map((p, pi) => {
      const s = streams[pi], z = zeros[pi].slice().sort((a, b) => C.cmp(a.t, b.t) || a.order - b.order);
      const measures = [];
      for (let k = 0; k < nBars; k++) {
        const ms = barStart(k), me = barStart(k + 1);
        const body = [];
        const bp = C.barPosition(ms, meter);
        const attrs = [];
        if (k === 0) attrs.push(tx('divisions', div));
        const key0 = (score.keys || []).find((x) => C.eq(x.from, ms));
        if (key0) { const ks = C.keySignature(key0.key); attrs.push(el('key', {}, [tx('fifths', ks.fifths), tx('mode', key0.key.mode)])); }
        const prevMeter = k > 0 ? C.barPosition(barStart(k - 1), meter).meter : null;
        if (k === 0 || prevMeter.beats !== bp.meter.beats || prevMeter.beatType !== bp.meter.beatType) {
          attrs.push(el('time', {}, [tx('beats', bp.meter.beats), tx('beat-type', bp.meter.beatType)]));
        }
        const clefHere = clefPlan[pi].find((x) => x.bar === k);   // 小節の頭の音部記号(最初の小節と、変える小節)
        if (clefHere) {
          const cd = CLEFS[clefHere.clef];
          if (!cd) warn('clef', { part: p.id, clef: clefHere.clef });
          else attrs.push(el('clef', {}, [tx('sign', cd[0]), tx('line', cd[1]), cd[2] ? tx('clef-octave-change', cd[2]) : null]));
        }
        if (attrs.length) body.push(el('attributes', {}, attrs));
        const inBar = s.filter((it) => C.cmp(it.t, ms) >= 0 && C.cmp(it.t, me) < 0);
        for (const it of z) if (it.kind === 'key' && C.eq(it.t, ms)) it.done = true;   // 小節の頭の調は上の attributes に書いた
        const zs = z.filter((it) => !it.done && C.cmp(it.t, ms) >= 0 && C.cmp(it.t, me) < 0);
        for (const it of inBar) {
          const end2 = C.add(it.t, it.dur);
          for (const zz of zs.filter((x) => !x.done && C.cmp(x.t, it.t) >= 0 && C.cmp(x.t, end2) < 0)) {
            zz.done = true;
            const off = C.sub(zz.t, it.t);
            if (C.eq(off, 0)) body.push(typeof zz.node === 'function' ? zz.node(null) : zz.node);
            else if (zz.offsetOk) body.push(zz.node(tx('offset', units(off))));
            else { warn(zz.kind === 'key' ? 'keyOffset' : 'figureOffset', { t: zz.t }); body.push(typeof zz.node === 'function' ? zz.node(null) : zz.node); }
          }
          if (it.kind === 'forward') { body.push(el('forward', {}, [tx('duration', units(it.dur)), tx('voice', 1)])); continue; }
          const lyr = pi === last && it.first ? lyricsAt.get(JSON.stringify(C.toFrac(it.ev.t))) : null;
          body.push(...noteNodes(it, units, warn, p.id, lyr));
        }
        // With a pickup the short first bar is measure 0 (implicit), so the first full bar is numbered 1.
        measures.push(el('measure', pickup ? (k === 0 ? { number: '0', implicit: 'yes' } : { number: String(k) }) : { number: String(k + 1) }, body));
      }
      for (const zz of z) if (!zz.done) warn('dropped', { part: p.id, kind: zz.kind, t: zz.t });
      return el('part', { id: ids[pi] }, measures);
    });

    // 見出し
    const meta = score.meta || {};
    for (const k of Object.keys(meta)) if (!['title', 'source', 'composer'].includes(k)) warn('meta', { field: k });
    const partList = el('part-list', {}, score.parts.map((p, i) => {
      let name = p.name;
      if (isObj(name)) { warn('partName', { part: p.id }); name = name.ja !== undefined ? name.ja : name.en; }
      return el('score-part', { id: ids[i] }, [tx('part-name', name === undefined ? '' : name)]);
    }));
    const ident = [];
    if (meta.composer) ident.push(tx('creator', meta.composer, { type: 'composer' }));
    ident.push(el('encoding', {}, [tx('software', 'dojo-shared core')]));   // スキーマの順: creator → encoding → source。版は入れない(版を上げるたびに書き出しが変わらないように)
    if (meta.source) ident.push(tx('source', meta.source));
    const rootEl = el('score-partwise', { version: '4.0' }, [
      meta.title !== undefined ? el('work', {}, [tx('work-title', meta.title)]) : null,
      el('identification', {}, ident), partList, ...partNodes]);
    const out = ['<?xml version="1.0" encoding="UTF-8" standalone="no"?>',
      '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">'];
    writeNode(rootEl, '', out);
    return { xml: out.join('\n') + '\n', warnings };
  }

  function noteNodes(it, units, warn, partId, lyrics) {
    const ps = it.pitches.length ? it.pitches : [null];
    const e = it.ev;
    const type = it.base ? typeOf(it.base) : null;
    const tm = e.tuplet ? el('time-modification', {}, [tx('actual-notes', e.tuplet.actual), tx('normal-notes', e.tuplet.normal)]) : null;
    return ps.map((p, k) => {
      const notations = [];
      if (it.tieFrom) notations.push(el('tied', { type: 'stop' }));
      if (it.tieNext) notations.push(el('tied', { type: 'start' }));
      if (k === 0 && e.tuplet) {
        if (it.tupletStart) notations.push(el('tuplet', { type: 'start' }));
        if (it.tupletStop) notations.push(el('tuplet', { type: 'stop' }));
      }
      if (k === 0 && it.first && e.marks) {
        const arts = [];
        for (const m of e.marks) {
          if (MARKS[m] === 'articulations') arts.push(el(m));
          else if (MARKS[m] === 'notations') notations.push(el(m));
          else if (m === 'optional') continue;   // no MusicXML element; the slot reads back as a plain rest
          else warn('mark', { part: partId, ev: it.ei, mark: m });
        }
        if (arts.length) notations.push(el('articulations', {}, arts));
      }
      return el('note', {}, [
        k > 0 ? el('chord') : null,
        p ? el('pitch', {}, [tx('step', STEPS[((p.step % 7) + 7) % 7]), p.alter ? tx('alter', p.alter) : null, tx('octave', Math.floor(p.step / 7))]) : el('rest'),
        tx('duration', units(it.dur)),
        it.tieFrom ? el('tie', { type: 'stop' }) : null,
        it.tieNext ? el('tie', { type: 'start' }) : null,
        tx('voice', 1),
        type ? tx('type', type) : null,
        ...Array.from({ length: it.dots }, () => el('dot')),
        tm,
        notations.length ? el('notations', {}, notations) : null,
        ...(k === 0 && lyrics ? lyrics.map((line, j) => el('lyric', { number: String(j + 1), name: 'figures' }, [tx('syllabic', 'single'), tx('text', line)])) : []),
      ]);
    });
  }

  function harmonyNode(c, warn, i) {
    const k = KINDS[c.quality];
    if (!k) { warn('chordQuality', { index: i, quality: c.quality }); return null; }
    const [kind, ...degs] = k;
    let text = '';
    try { text = C.formatChord({ root: c.root, quality: c.quality, bass: null }).replace(/^[A-G][♭♯𝄫𝄪]*/, ''); } catch (e) { text = c.quality; }
    return (off) => el('harmony', {}, [
      el('root', {}, [tx('root-step', STEPS[c.root.letter]), c.root.alter ? tx('root-alter', c.root.alter) : null]),
      tx('kind', kind, { text }),
      c.bass ? el('bass', {}, [tx('bass-step', STEPS[c.bass.letter]), c.bass.alter ? tx('bass-alter', c.bass.alter) : null]) : null,
      ...degs.map(([v, a, t]) => el('degree', {}, [tx('degree-value', v), tx('degree-alter', a), tx('degree-type', t)])),
      off,
    ]);
  }

  // 数字 '7/+' → { node: <figured-bass>, lines: 歌詞にする各段の文字 }。acc({key, bass})があれば「+」を臨時記号で書く
  function figureNode(fig, warn, i, acc) {
    const lines = [];
    const figs = String(fig).split('/').map((part) => {
      const m = FIG_PART.exec(part);
      if (!m || (!m[1] && !m[2] && !m[3])) { warn('figure', { index: i, fig }); lines.push(part); return el('figure', {}, [tx('figure-number', part)]); }
      const name = (sym) => {
        if (!sym) return null;
        if (sym !== '+' || !acc) return FIG_ACC[sym];
        const a = raisedAccidental(acc.key, acc.bass, m[2]);
        if (!a) { warn('figurePlus', { index: i, t: acc.t }); return 'plus'; }   // 調かバスが無い: plus のまま
        return a;
      };
      const pre = name(m[1]), suf = name(m[3]);
      lines.push((pre ? FIG_SHOW[pre] : '') + m[2] + (suf ? FIG_SHOW[suf] : ''));
      return el('figure', {}, [pre ? tx('prefix', pre) : null, m[2] ? tx('figure-number', m[2]) : null, suf ? tx('suffix', suf) : null]);
    });
    return { node: el('figured-bass', {}, figs), lines };
  }

  /* ================= 読み込み ================= */
  // 読んで使う要素と、読み飛ばしてよい(音楽の中身を持たない・ほかから決まる)要素
  const IGNORE = {
    'score-partwise': ['defaults', 'credit', 'movement-number'],
    identification: ['encoding', 'rights', 'miscellaneous'],
    'part-list': ['part-group'],
    'score-part': ['part-abbreviation', 'score-instrument', 'midi-device', 'midi-instrument', 'part-name-display', 'part-abbreviation-display', 'group', 'identification', 'player'],
    measure: ['print', 'sound', 'listening'],
    attributes: ['staves', 'staff-details', 'measure-style', 'instruments'],
    note: ['type', 'dot', 'accidental', 'stem', 'notehead', 'staff', 'beam', 'instrument', 'play', 'listen'],
    notations: ['slur', 'dynamics', 'ornaments', 'technical', 'arpeggiate'],
    direction: ['staff', 'voice', 'sound', 'listening'],
  };
  function fromMusicXML(text, opts) {
    opts = opts || {};
    const warnings = [];
    const seen = Object.create(null);
    const warn = (code, x) => warnings.push(Object.assign({ code }, x || {}));
    const unsupported = (element, where) => {
      const k = element;
      if (seen[k]) { seen[k].count++; return; }
      seen[k] = { code: 'unsupported', element, count: 1, where };
      warnings.push(seen[k]);
    };
    const doc = parseXML(text);
    if (doc.name === 'score-timewise') throw new Error('fromMusicXML: score-timewise は読めない(score-partwise だけ)');
    if (doc.name !== 'score-partwise') throw new Error(`fromMusicXML: MusicXML(score-partwise)でない: <${doc.name}>`);
    const ver = doc.attrs.version;
    if (ver && !/^[34]\./.test(ver)) warn('version', { version: ver });
    const known = (parent, name, handled) => {
      if (handled.includes(name) || (IGNORE[parent] || []).includes(name)) return true;
      unsupported(`${parent}/${name}`);
      return false;
    };

    // 見出し
    const meta = {};
    for (const c of kids(doc)) {
      if (c.name === 'work') { const t = kidText(c, 'work-title'); if (t) meta.title = t; for (const w of kids(c)) known('work', w.name, ['work-title']); }
      else if (c.name === 'movement-title') { if (meta.title === undefined) meta.title = textOf(c); }
      else if (c.name === 'identification') {
        for (const w of kids(c)) {
          if (w.name === 'creator') { if (w.attrs.type === 'composer') meta.composer = textOf(w); else unsupported('identification/creator@' + (w.attrs.type || '')); }
          else if (w.name === 'source') meta.source = textOf(w);
          else known('identification', w.name, []);
        }
      } else known('score-partwise', c.name, ['part-list', 'part', 'work', 'movement-title', 'identification']);
    }
    const names = {};
    const order = [];
    const pl = kid(doc, 'part-list');
    if (!pl) throw new Error('fromMusicXML: <part-list> が無い');
    for (const sp of kids(pl)) {
      if (!known('part-list', sp.name, ['score-part'])) continue;
      names[sp.attrs.id] = kidText(sp, 'part-name');
      order.push(sp.attrs.id);
      for (const c of kids(sp)) known('score-part', c.name, ['part-name']);
    }

    const meterList = [], keyList = [], tempoList = [], chords = [], figures = [];
    const parts = [];
    let pickupLen = null;   // the first part's implicit first measure decides the pickup for every part
    kids(doc, 'part').forEach((partEl, pi) => {
      const id = partEl.attrs.id;
      if (!(id in names)) warn('partList', { part: id });
      const events = [];
      const clefSeq = [];   // [{ bar, clef }](小節の頭の音部記号の並び)
      let divisions = null, meter = null, ms = [0, 1], voice = null, skipped = 0;
      for (const [k, m] of kids(partEl).entries()) {
        if (!known('part', m.name, ['measure'])) continue;
        const implicit = m.attrs.implicit === 'yes';
        if (implicit && k > 0) unsupported('measure@implicit', `${id} ${k + 1}`);
        let cursor = ms, maxT = ms, lastStart = null;
        const u = (n) => {
          if (!divisions) throw new Error(`fromMusicXML: <divisions> が無い(${id} の ${k + 1} 小節)`);
          return C.frac(Math.round(Number(n) * 1), divisions);
        };
        for (const c of kids(m)) {
          if (c.name === 'attributes') {
            for (const a of kids(c)) {
              if (a.name === 'divisions') divisions = Number(textOf(a));
              else if (a.name === 'key') {
                const fifths = Number(kidText(a, 'fifths')), mode = kidText(a, 'mode');
                if (kid(a, 'key-step') || Number.isNaN(fifths)) { unsupported('key(調号の指定)'); continue; }
                if (pi > 0) continue;
                let md = mode;
                if (md !== 'major' && md !== 'minor') { warn('keyMode', { mode: mode || null, t: cursor }); md = 'major'; }
                const kk = { from: cursor, key: { tonic: tonicOf(fifths, md), mode: md } };
                if (!keyList.length || JSON.stringify(keyList[keyList.length - 1].key) !== JSON.stringify(kk.key)) keyList.push(kk);
              } else if (a.name === 'time') {
                const beats = Number(kidText(a, 'beats')), bt = Number(kidText(a, 'beat-type'));
                if (!Number.isInteger(beats) || !Number.isInteger(bt)) { unsupported('time(複合の拍子記号など)'); continue; }
                meter = { beats, beatType: bt };
                if (pi === 0 && (!meterList.length || meterList[meterList.length - 1].beats !== beats || meterList[meterList.length - 1].beatType !== bt)) {
                  meterList.push({ from: ms, beats, beatType: bt });
                }
              } else if (a.name === 'clef') {
                const sign = kidText(a, 'sign'), line = Number(kidText(a, 'line')), oc = Number(kidText(a, 'clef-octave-change') || 0);
                const name = Object.keys(CLEFS).find((x) => CLEFS[x][0] === sign && CLEFS[x][1] === line && CLEFS[x][2] === oc);
                if (!name) unsupported(`clef ${sign}${line}${oc ? '(' + oc + ')' : ''}`);
                else if (!clefSeq.length || clefSeq[clefSeq.length - 1].clef !== name) {
                  if (C.cmp(cursor, ms) !== 0) warn('clefMidMeasure', { part: id, measure: k + 1 });   // 小節の途中の変更は、その小節の頭とみなす
                  const last = clefSeq[clefSeq.length - 1];
                  if (last && last.bar === k) last.clef = name; else clefSeq.push({ bar: k, clef: name });
                }
              } else if (a.name === 'staves' && Number(textOf(a)) > 1) unsupported('attributes/staves(2段以上)');
              else known('attributes', a.name, ['divisions', 'key', 'time', 'clef']);
            }
          } else if (c.name === 'note') {
            if (kid(c, 'grace')) { unsupported('note/grace'); continue; }
            if (kid(c, 'cue')) { unsupported('note/cue'); continue; }
            const isChord = !!kid(c, 'chord');
            const dur = u(kidText(c, 'duration') || 0);
            const v = kidText(c, 'voice') || '1';
            if (voice === null) voice = v;
            if (v !== voice) { skipped++; if (!isChord) cursor = C.add(cursor, dur); continue; }
            const pe = kid(c, 'pitch');
            let pitch = null;
            if (pe) {
              const step = STEPS.indexOf(kidText(pe, 'step')), oct = Number(kidText(pe, 'octave')), alt = Number(kidText(pe, 'alter') || 0);
              if (step < 0 || !Number.isInteger(oct) || !Number.isInteger(alt)) { unsupported('pitch(読めない音高・微分音)'); }
              else pitch = { step: oct * 7 + step, alter: alt };
            } else if (!kid(c, 'rest')) { unsupported('note/unpitched'); }
            const ties = kids(c, 'tie').map((x) => x.attrs.type);
            if (isChord) {
              const ev = events[events.length - 1];
              if (!ev || !lastStart || !C.eq(ev.t, lastStart)) { warn('chordNote', { part: id, t: cursor }); continue; }
              if (pitch) ev.pitches.push(pitch);
              if (ties.includes('start')) ev.tieNext = true;
              if (ties.includes('stop')) ev.tieFrom = true;
              continue;
            }
            const e = { t: cursor, dur, pitches: pitch ? [pitch] : [] };
            if (pitch && ties.includes('start')) e.tieNext = true;
            if (pitch && ties.includes('stop')) e.tieFrom = true;
            const tmEl = kid(c, 'time-modification');
            if (tmEl) e.tuplet = { actual: Number(kidText(tmEl, 'actual-notes')), normal: Number(kidText(tmEl, 'normal-notes')) };
            const marks = [];
            for (const nt of kids(c, 'notations')) {
              for (const x of kids(nt)) {
                if (x.name === 'articulations') {
                  for (const a of kids(x)) { if (MARKS[a.name] === 'articulations') marks.push(a.name); else unsupported('articulations/' + a.name); }
                } else if (x.name === 'fermata') marks.push('fermata');
                else known('notations', x.name, ['tied', 'tuplet']);
              }
            }
            if (marks.length) e.marks = marks;
            for (const x of kids(c)) known('note', x.name, ['chord', 'pitch', 'rest', 'duration', 'tie', 'voice', 'time-modification', 'notations', 'lyric']);
            // 歌詞: figureLyrics で書いた数字の写し(name="figures")は読み飛ばす。ほかの歌詞は捨てて warnings
            for (const ly of kids(c, 'lyric')) if (ly.attrs.name !== 'figures') unsupported('note/lyric');
            if (C.cmp(dur, 0) <= 0) { warn('zeroDuration', { part: id, t: cursor }); continue; }
            events.push(e);
            lastStart = cursor;
            cursor = C.add(cursor, dur);
          } else if (c.name === 'backup') {
            cursor = C.sub(cursor, u(kidText(c, 'duration')));
          } else if (c.name === 'forward') {
            cursor = C.add(cursor, u(kidText(c, 'duration')));
          } else if (c.name === 'harmony') {
            const t = C.add(cursor, kid(c, 'offset') ? u(kidText(c, 'offset')) : [0, 1]);
            readHarmony(c, t, chords, warn, unsupported);
          } else if (c.name === 'figured-bass') {
            figures.push({ t: cursor, fig: readFigures(c, unsupported) });
          } else if (c.name === 'direction') {
            const t = C.add(cursor, kid(c, 'offset') ? u(kidText(c, 'offset')) : [0, 1]);
            const snd = kid(c, 'sound');
            for (const dt of kids(c, 'direction-type')) for (const x of kids(dt)) if (x.name !== 'metronome') unsupported('direction-type/' + x.name);
            for (const x of kids(c)) known('direction', x.name, ['direction-type', 'offset']);
            if (snd && snd.attrs.tempo !== undefined && pi === 0) tempoList.push({ from: t, bpm: Number(snd.attrs.tempo) });
          } else if (c.name === 'barline') {
            for (const x of kids(c)) if (x.name === 'repeat' || x.name === 'ending' || x.name === 'segno' || x.name === 'coda') unsupported('barline/' + x.name);
          } else known('measure', c.name, []);
          if (C.cmp(cursor, maxT) > 0) maxT = cursor;
        }
        if (!meter) { warn('noTime', { part: id }); meter = { beats: 4, beatType: 4 }; if (pi === 0 && !meterList.length) meterList.push({ from: [0, 1], beats: 4, beatType: 4 }); }
        let barLen = C.barLength(meter);
        if (implicit && k === 0) {
          if (pi === 0) {
            const len = C.sub(maxT, ms);
            if (C.cmp(len, 0) > 0 && C.cmp(len, barLen) < 0) { pickupLen = len; meterList[0].pickup = len; }
          }
          if (pickupLen) barLen = pickupLen;
        }
        const me = C.add(ms, barLen);
        if (C.cmp(maxT, me) > 0) warn('measureLong', { part: id, measure: k + 1 });
        ms = me;
      }
      if (skipped) unsupported('note/voice(1声部に2つ以上の声)', `${id}: ${skipped}`);
      const part = { id, role: (opts.roles && opts.roles[id]) || 'reference', events };
      if (names[id] !== undefined && names[id] !== '') part.name = names[id];
      part.clefSeq = clefSeq;
      parts.push(part);
    });

    // 和音: <kind>none</kind> の前の和音に dur を付ける
    const chordList = [];
    for (const c of chords.sort((a, b) => C.cmp(a.t, b.t))) {
      if (c.none) { const prev = chordList[chordList.length - 1]; if (prev && !prev.dur) prev.dur = C.sub(c.t, prev.t); continue; }
      if (chordList.some((x) => C.eq(x.t, c.t))) { warn('chordDuplicate', { t: c.t }); continue; }
      delete c.none;
      chordList.push(c);
    }

    let score = C.createScore({ meta, meter: meterList.length ? meterList : { beats: 4, beatType: 4 }, keys: keyList, tempo: tempoList });
    score.parts = parts.map((p) => {
      const out = { id: p.id };
      if (p.name !== undefined) out.name = p.name;
      out.role = p.role;
      out.events = p.events;
      return out;
    });
    // 音部記号: ファイルの並びが、音域から選ぶもの(autoClefs)と同じなら clef を持たせない(書き出すとまた同じに選ばれる)。
    // 違えば、1つだけならそれを clef に。途中で変えていれば、最初のものを clef にし、変更は捨てて warnings(楽譜データは声部に1つしか持てない)
    parts.forEach((p, i) => {
      const seq = p.clefSeq;
      if (!seq.length) return;
      const auto = C.autoClefs(score, p.id, { ignoreExplicit: true });
      if (JSON.stringify(auto) === JSON.stringify(seq)) return;
      score.parts[i] = Object.assign({ id: p.id }, p.name !== undefined ? { name: p.name } : {}, { role: p.role, clef: seq[0].clef, events: p.events });
      if (seq.length > 1) warn('clefChanges', { part: p.id, clefs: seq });
    });
    score.chords = chordList;
    score.figures = figures;
    // 「+」に読み替える(figurePlus: 'plus'): 調の音を半音上げる臨時記号だけの数字を「+」に
    if (opts.figurePlus === 'plus') {
      score.figures = figures.map((f) => {
        const key = C.keyAt(score, f.t), bass = bassAt(score, f.t);
        const fig = f.fig.split('/').map((part) => {
          const m = FIG_PART.exec(part);
          if (!m) return part;
          const plus = (sym) => (sym && FIG_ACC[sym] === raisedAccidental(key, bass, m[2]) ? '+' : sym);
          return plus(m[1]) + m[2] + plus(m[3]);
        }).join('/');
        return { t: f.t, fig };
      });
    }
    score = clone(score);
    for (const x of C.validate(score)) warn('validate', { detail: x });
    return { score, warnings };
  }

  function readHarmony(h, t, chords, warn, unsupported) {
    const r = kid(h, 'root'), kindEl = kid(h, 'kind');
    const kind = textOf(kindEl);
    if (kind === 'none') { chords.push({ t, none: true }); return; }
    if (!r) { unsupported('harmony(root の無い和音・機能の表記)'); return; }
    const step = STEPS.indexOf(kidText(r, 'root-step'));
    if (step < 0) { unsupported('harmony/root'); return; }
    const root = { letter: step, alter: Number(kidText(r, 'root-alter') || 0) };
    const degrees = kids(h, 'degree').map((d) => [Number(kidText(d, 'degree-value')), Number(kidText(d, 'degree-alter') || 0), kidText(d, 'degree-type')]);
    let quality = KIND_TO_ID[kindKey(kind, degrees)];
    if (quality === undefined && kindEl && kindEl.attrs.text !== undefined) {
      const q = C.parseQuality(kindEl.attrs.text);
      if (q !== null) quality = q;
    }
    if (quality === undefined) { unsupported(`harmony/kind ${kind}${degrees.length ? '+degree' : ''}`); return; }
    const b = kid(h, 'bass');
    let bass = null;
    if (b) {
      const bs = STEPS.indexOf(kidText(b, 'bass-step'));
      if (bs < 0) unsupported('harmony/bass');
      else bass = { letter: bs, alter: Number(kidText(b, 'bass-alter') || 0) };
    }
    if (bass && bass.letter === root.letter && bass.alter === root.alter) bass = null;
    for (const x of kids(h)) if (!['root', 'kind', 'bass', 'degree', 'offset', 'staff', 'frame', 'function'].includes(x.name)) unsupported('harmony/' + x.name);
    if (kid(h, 'function')) unsupported('harmony/function');
    chords.push({ t, root, quality, bass });
  }

  function readFigures(fb, unsupported) {
    return kids(fb, 'figure').map((f) => {
      const pre = kidText(f, 'prefix'), num = kidText(f, 'figure-number'), suf = kidText(f, 'suffix');
      const sym = (x) => { if (!x) return ''; if (FIG_SYM[x] === undefined) { unsupported('figure/' + x); return ''; } return FIG_SYM[x]; };
      for (const x of kids(f)) if (!['prefix', 'figure-number', 'suffix', 'extend'].includes(x.name)) unsupported('figure/' + x.name);
      return sym(pre) + num + sym(suf);
    }).join('/');
  }

  /* detectUnsupported(text) → [ { code, element, count } ]
   *   読み込むと捨てる・別の形に変わる要素の一覧(fromMusicXML の warnings のうち code が 'unsupported' のもの)。
   *   読めない形(score-timewise・XML として壊れている)なら、その1件 */
  function detectUnsupported(text) {
    try {
      return fromMusicXML(text).warnings.filter((w) => w.code === 'unsupported').map(({ code, element, count }) => ({ code, element, count }));
    } catch (e) {
      return [{ code: 'unreadable', element: /score-timewise/.test(e.message) ? 'score-timewise' : 'document', count: 1, detail: e.message }];
    }
  }

  return { version, toMusicXML, fromMusicXML, detectUnsupported, parseXML };
});
