/* dojo-shared core — chord.js
 * コード名(シンボル層)の読み書きと、正準のコード種類表(core/data/chord-qualities.json)を引く部品。
 * 純粋な計算だけ(DOM・保存・音・ネットワークに触れない)。pitch.js を使う。
 *
 * データの形(review 4.2、D22(c))
 *   Chord { root: PitchClass, quality: '<種類表の id>', bass: PitchClass | null }
 *   quality は正準の id(長3和音は ''、'm7b5'、'dim7' など)。dim は減3和音(D01)。
 * 表示(D02): 根音・ベースは ♭・♯ の記号、種類は表の display(B♭7・Dm7(♭5)・C/E)。
 * 丸印(D82、利用者が選ぶ。既定は使わない): formatChord の dim: 'circle' で表の displayCircle(C°・C°7・Cø7)。
 * maj7 の書き方(T125、利用者が選ぶ。既定は今の maj): formatChord の maj: 'M' で M7・M9・mM7、'tri' で △7・△9・m△7。
 *   表示の接尾辞の maj を書き換えるだけ(majSuffix。maj の付く種類は maj7・maj9・m(maj7) の3つ)。どの形も別名にあるので読み直せる。
 * 入力・データ: 英字(Bb7・Dm7b5)。記号・別名・括弧も受ける。
 * 種類表: Node では core/data/chord-qualities.json を読む。ブラウザ・Worker では chord.js の後に
 *   data/chord-qualities.js を読み込む(DojoCore.loadChordQualities に渡す。core は fetch しない)。
 * 読み込み順: pitch.js → … → chord.js → data/chord-qualities.js
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode ? require('./pitch.js') : root.DojoCore;
  if (!deps || !deps.formatPitchClass) throw new Error('chord.js は pitch.js の後に読み込む');
  const ns = factory(deps, isNode ? () => require('../data/chord-qualities.json') : null);
  if (isNode) module.exports = ns;
  else root.DojoCore = Object.assign(root.DojoCore || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, readTable) {
  'use strict';

  const version = '0.16.0';
  const LETTERS = 'CDEFGAB';
  const ACC = { '': 0, '#': 1, '♯': 1, 'b': -1, '♭': -1 };

  /* ---------- 種類表 ---------- */
  let table = null;   // { list: [quality, …], byId: {id: quality}, byKey: {正規化した接尾辞: id} }

  // RH の normQ と同じ: ( ) を除き、♭→b・♯→#
  const normSuffix = (s) => s.replace(/[()]/g, '').replace(/♭/g, 'b').replace(/♯/g, '#');

  function loadChordQualities(def) {
    if (!def || !Array.isArray(def.qualities)) throw new TypeError('コード種類表の形ではない(qualities が無い)');
    const byId = {}, byKey = {};
    const put = (key, id) => {
      const k = normSuffix(key);
      if (k in byKey && byKey[k] !== id) throw new Error(`コード種類表の矛盾: ${JSON.stringify(key)} が ${JSON.stringify(byKey[k])} と ${JSON.stringify(id)} の両方を指す`);
      byKey[k] = id;
    };
    for (const q of def.qualities) {
      if (typeof q.id !== 'string' || !Array.isArray(q.tones)) throw new TypeError(`コード種類表の項目の形ではない: ${JSON.stringify(q)}`);
      if (q.id in byId) throw new Error(`コード種類表の id が重なる: ${JSON.stringify(q.id)}`);
      byId[q.id] = q;
    }
    for (const q of def.qualities) {
      put(q.id, q.id); put(q.display, q.id); for (const a of q.aliases || []) put(a, q.id);
      if (q.displayCircle != null) put(q.displayCircle, q.id);   // the circled form reads back as the same chord
    }
    table = { list: def.qualities.slice(), byId, byKey };
    return table.list.length;
  }

  function tbl() {
    if (!table) {
      if (!readTable) throw new Error('コード種類表が読み込まれていない(ブラウザでは chord.js の後に data/chord-qualities.js を読み込む)');
      loadChordQualities(readTable());
    }
    return table;
  }

  // 種類表の1項目(id・name・tones・aliases・display …)。知らない id は null
  function chordQuality(id) { return tbl().byId[id] || null; }
  // 種類表の id の一覧(表の順)
  function chordQualityIds() { return tbl().list.map((q) => q.id); }

  /* ---------- 読む ---------- */
  const NOTE_RE = /^([A-G])([#b♭♯]?)$/u;
  const BASS_RE = /^(.*)\/([A-Ga-g][#b♭♯]?)$/u;
  const ROOT_RE = /^([A-G][#b♭♯]?)(.*)$/u;
  const pcOf = (s) => ({ letter: LETTERS.indexOf(s[0].toUpperCase()), alter: ACC[s.slice(1)] });

  // 接尾辞(根音の後ろ)→ 正準の id。読めなければ null
  function parseQuality(suffix) {
    if (typeof suffix !== 'string') return null;
    const id = tbl().byKey[normSuffix(suffix)];
    return id === undefined ? null : id;
  }

  // "Bb7"・"B♭7"・"Dm7(b5)"・"C△7"・"C-7"・"F/A"・"C6/9"・"Cm/maj7" など。読めなければ null。
  // 分数コードは '/' の後ろが音名のときだけベース(m/maj7・6/9 は種類として読む)。
  // ベースが根音と同じ音(異名同音を含む)なら bass は null(RH と同じ)。
  function parseChord(str) {
    if (typeof str !== 'string') return null;
    let s = str.trim(), bass = null;
    const sl = s.match(BASS_RE);
    if (sl) { s = sl[1]; bass = pcOf(sl[2]); }
    const m = s.match(ROOT_RE);
    if (!m) return null;
    const quality = parseQuality(m[2]);
    if (quality === null) return null;
    const rt = pcOf(m[1]);
    if (bass && C.samePitchClass(bass, rt)) bass = null;
    return { root: rt, quality, bass };
  }

  /* ---------- 書く ---------- */
  // How "maj" is written in a displayed suffix (QUEUE T125): 'maj' (default; maj7, maj9, m(maj7)), 'M' (M7, M9,
  // mM7) or 'tri' (△7, △9, m△7). One rule for every quality, so a quality added later with "maj" follows it:
  // m(maj…) loses its brackets (mM7 and m△7 are unambiguous and are how they are usually written), and a
  // leading maj becomes M or △. Every result is an alias in the table, so parseChord reads it back.
  const MAJS = ['maj', 'M', 'tri'];
  function majSuffix(suffix, maj) {
    const m = maj == null ? 'maj' : maj;
    if (!MAJS.includes(m)) throw new RangeError(`maj は maj・M・tri のどれか: ${JSON.stringify(maj)}`);
    if (m === 'maj' || typeof suffix !== 'string') return suffix;
    const f = m === 'M' ? 'M' : '△';
    return suffix.replace(/^m\(maj(\d+)\)/, (_, d) => 'm' + f + d).replace(/^maj/, f);
  }
  // The same for a whole displayed name ("Cmaj7/E", "B♭m(maj7)"), for apps that write names themselves.
  function majName(name, maj) {
    if (typeof name !== 'string') return name;
    const x = name.match(/^([A-G][#b♭♯]?)(.*?)(\/[A-Ga-g][#b♭♯]?)?$/u);
    return x ? x[1] + majSuffix(x[2], maj) + (x[3] || '') : name;
  }

  // style: 'display'(既定。D02 の表示: B♭7・Dm7(♭5)・C/E)/ 'ascii'(入力・データの形: Bb7・Dm7b5)
  // dim(表示のときだけ): 'text'(既定。Cdim・Cdim7・Cm7(♭5))/ 'circle'(D82: C°・C°7・Cø7。表の displayCircle)
  // maj(表示のときだけ): 'maj'(既定。Cmaj7)/ 'M'(CM7)/ 'tri'(C△7)。T125、majSuffix
  function formatChord(c, opts) {
    const style = (opts && opts.style) || 'display';
    const dim = (opts && opts.dim) || 'text';
    const maj = (opts && opts.maj) || 'maj';
    if (!MAJS.includes(maj)) throw new RangeError(`maj は maj・M・tri のどれか: ${JSON.stringify(maj)}`);
    if (style !== 'display' && style !== 'ascii') throw new RangeError(`style は display か ascii: ${JSON.stringify(style)}`);
    if (dim !== 'text' && dim !== 'circle') throw new RangeError(`dim は text か circle: ${JSON.stringify(dim)}`);
    const q = c && chordQuality(c.quality);
    if (!q || !C.isPitchClass(c.root) || (c.bass != null && !C.isPitchClass(c.bass))) throw new TypeError(`コードの形ではない: ${JSON.stringify(c)}`);
    const ps = style === 'display' ? 'unicode' : 'ascii';
    const nm = (p) => C.formatPitchClass(p, { style: ps });
    const suffix = style === 'ascii' ? q.id : majSuffix(dim === 'circle' && q.displayCircle != null ? q.displayCircle : q.display, maj);
    return nm(c.root) + suffix + (c.bass ? '/' + nm(c.bass) : '');
  }

  /* ---------- 構成音・役割 ---------- */
  // 構成音の音高クラスの番号(0〜11。C=0)。種類表の tones の順(根音から)。分数コードのベースは含めない
  function chordTones(c) {
    const q = chordQuality(c && c.quality);
    if (!q || !C.isPitchClass(c.root)) throw new TypeError(`コードの形ではない: ${JSON.stringify(c)}`);
    const r = C.pitchClassNumber(c.root);
    return q.tones.map((t) => (r + t) % 12);
  }

  /* 和音の綴り(判定の入力 View の columns[i].chord。rules.js の先頭のコメント)。
   *   { id, name, root, bass, tones, third, fifth, seventh, quality }
   *   tones は構成音の PitchClass(綴りつき。種類表の toneNames の度数から文字を決める。B♭7 の第7音は A♭)、
   *   third・fifth・seventh はその音(無ければ null)、bass は分数コードのベース(無ければ null)、
   *   id は ascii のコード名(同じ id なら同じ和音)、name は表示のコード名 */
  const NAT_PC = [0, 2, 4, 5, 7, 9, 11];
  function degreeOf(label) {
    if (label === 'R') return 1;
    const m = /(\d+)$/.exec(label);
    if (!m) throw new Error(`度数の名前が読めない: ${label}`);
    return Number(m[1]);
  }
  function chordSpelling(c) {
    const q = chordQuality(c && c.quality);
    if (!q || !C.isPitchClass(c.root)) throw new TypeError(`コードの形ではない: ${JSON.stringify(c)}`);
    const r = C.pitchClassNumber(c.root);
    let third = null, fifth = null, seventh = null;
    const tones = q.tones.map((semi) => {
      const label = (q.toneNames && q.toneNames[semi]) || DEGREE_NAMES[semi];
      const deg = degreeOf(label), letter = (c.root.letter + deg - 1) % 7;
      const alter = (((r + semi - NAT_PC[letter]) % 12) + 18) % 12 - 6;
      const pc = { letter, alter };
      if (deg === 3) third = pc;
      else if (deg === 5) fifth = pc;
      else if (deg === 7) seventh = pc;
      return pc;
    });
    return { id: formatChord(c, { style: 'ascii' }), name: formatChord(c), root: { letter: c.root.letter, alter: c.root.alter },
      bass: c.bass ? { letter: c.bass.letter, alter: c.bass.alter } : null, tones, third, fifth, seventh, quality: c.quality };
  }

  // 種類表に名前の無い音(和声音・テンション・アボイドのどれでもない音)の、ルートからの半音数ごとの名前(RH の FALLBACK と同じ)
  const DEGREE_NAMES = ['R', '♭9', '9', '#9', '3', '11', '#11', '5', '♭13', '13', '♭7', 'M7'];

  // 音(Pitch か PitchClass)がコードの何の音か(和音の文脈。RH の roleOf から移した、T23)。
  //   { kind: 'ct'(和声音)| 'tn'(テンション)| 'av'(アボイド)| 'nc'(どれでもない), semi: 根音からの半音数, label: 度数の名前 }
  // 和声音 → テンション → アボイドの順に、種類表の tones(名前は toneNames)・tensions・avoid を引く。
  // 調は見ない(書かれた調のまま。RH の「C の枠」や、コードが無いときの階名は RH の側に残す。D16 #9)。
  // 分数コードのベースは役割に関わらない(RH と同じ)。
  function roleOf(pitch, c) {
    const q = chordQuality(c && c.quality);
    if (!q || !C.isPitchClass(c.root)) throw new TypeError(`コードの形ではない: ${JSON.stringify(c)}`);
    if (!C.isPitch(pitch) && !C.isPitchClass(pitch)) throw new TypeError(`音の形ではない: ${JSON.stringify(pitch)}`);
    const semi = (C.pitchClassNumber(pitch) - C.pitchClassNumber(c.root) + 12) % 12;
    if (q.tones.includes(semi)) return { kind: 'ct', semi, label: (q.toneNames && q.toneNames[semi]) || DEGREE_NAMES[semi] };
    if (q.tensions && semi in q.tensions) return { kind: 'tn', semi, label: q.tensions[semi] };
    if (q.avoid && semi in q.avoid) return { kind: 'av', semi, label: q.avoid[semi] };
    return { kind: 'nc', semi, label: DEGREE_NAMES[semi] };
  }

  return {
    version,
    loadChordQualities, chordQuality, chordQualityIds,
    parseQuality, parseChord, formatChord, majSuffix, majName, MAJS: MAJS.slice(), chordTones, chordSpelling, roleOf,
  };
});
