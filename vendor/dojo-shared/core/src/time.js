/* dojo-shared core — time.js
 * 有理数・拍子・小節。純粋な計算だけ。
 *
 * データの形(review 4.2、D13)
 *   Dur / Pos  有理数 [分子, 分母]。単位は4分音符 = 1(例 [1, 3] は3連8分)
 *   Meter      { beats, beatType }(例 6/8 は { beats: 6, beatType: 8 })
 *   拍子の変化 [ { from: Pos, beats, beatType, pickup? }, … ](Score の meter。変化は小節の頭で起きる)
 *   弱起(0.13.0)  最初の項目の pickup: Dur(0 < pickup < 1小節の長さ)。曲の頭(位置 0)から pickup までが短い小節 0 で、
 *                 小節 1 は位置 pickup から始まる。位置は負にしない(最初の音が 0)。小節 0 の中の位置(pos・beat)は、
 *                 完全な小節の後ろの部分として数える(4/4 で pickup = 1 なら、位置 0 は4拍目)。PH の pickup はそのまま、
 *                 RH の負の start は start + pickup にすれば、この形になる(engrave/docs/DESIGN.md 6章)
 * 読み込み順: pitch.js → time.js → key.js
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoCore = Object.assign(root.DojoCore || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.16.0';

  /* ---------- 有理数 ---------- */
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }

  // 約分し、分母を正にした [n, d] を返す。整数でない・分母が 0・安全な整数を超える場合は例外
  function frac(n, d) {
    if (d === undefined) d = 1;
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) throw new TypeError(`有理数の分子・分母が整数でない: ${n}/${d}`);
    if (d === 0) throw new RangeError('有理数の分母が 0');
    if (n === 0) return [0, 1];
    const g = gcd(n, d), s = d < 0 ? -1 : 1;
    return [s * n / g, s * d / g];
  }
  // [n, d] か整数を受け取り、約分した [n, d] にする
  function toFrac(x) {
    if (Number.isInteger(x)) return frac(x, 1);
    if (Array.isArray(x) && x.length === 2) return frac(x[0], x[1]);
    throw new TypeError(`有理数として読めない: ${JSON.stringify(x)}`);
  }
  function isFrac(x) {
    return Array.isArray(x) && x.length === 2 && Number.isSafeInteger(x[0]) && Number.isSafeInteger(x[1]) && x[1] !== 0;
  }

  function add(a, b) { a = toFrac(a); b = toFrac(b); return frac(a[0] * b[1] + b[0] * a[1], a[1] * b[1]); }
  function sub(a, b) { a = toFrac(a); b = toFrac(b); return frac(a[0] * b[1] - b[0] * a[1], a[1] * b[1]); }
  function mul(a, b) { a = toFrac(a); b = toFrac(b); return frac(a[0] * b[0], a[1] * b[1]); }
  function div(a, b) {
    a = toFrac(a); b = toFrac(b);
    if (b[0] === 0) throw new RangeError('0 で割った');
    return frac(a[0] * b[1], a[1] * b[0]);
  }
  // a < b なら −1、等しければ 0、a > b なら 1
  function cmp(a, b) { a = toFrac(a); b = toFrac(b); return Math.sign(a[0] * b[1] - b[0] * a[1]); }
  function eq(a, b) { return cmp(a, b) === 0; }
  function toNumber(a) { a = toFrac(a); return a[0] / a[1]; }
  // 小さい方へ切り捨てた整数
  function floorFrac(a) { a = toFrac(a); return Math.floor(a[0] / a[1]); }

  /* ---------- 拍子 ---------- */
  const BEAT_TYPES = [1, 2, 4, 8, 16, 32, 64];
  function meter(m) {
    const beats = m && m.beats, beatType = m && m.beatType;
    if (!Number.isInteger(beats) || beats < 1) throw new RangeError(`拍子の拍数が正の整数でない: ${beats}`);
    if (!BEAT_TYPES.includes(beatType)) throw new RangeError(`拍子の単位が2のべき乗でない: ${beatType}`);
    return { beats, beatType };
  }
  // 1小節の長さ(4分音符 = 1)。3/4 → [3, 1]、6/8 → [3, 1]
  function barLength(m) { m = meter(m); return frac(4 * m.beats, m.beatType); }

  // 弱起の長さ(無ければ null)。0 < pickup < 1小節の長さ でなければ例外
  function pickupOf(m, first) {
    if (m.pickup === undefined || m.pickup === null) return null;
    const p = toFrac(m.pickup), len = barLength(first);
    if (cmp(p, 0) <= 0 || cmp(p, len) >= 0) throw new RangeError(`弱起の長さが 0 より大きく1小節より短くない: ${JSON.stringify(m.pickup)}`);
    return p;
  }
  /* Meter 1つか、拍子の変化の列を、from の昇順の列にそろえる。弱起があれば、最初の区間の origin(小節の頭の数え始め)を
   * pickup − 1小節の長さ(負)にする。小節 0 は origin から数えた完全な小節で、そのうち位置 0 からの部分だけを書く */
  function segmentsOf(m) {
    const list = Array.isArray(m) ? m : [Object.assign({ from: [0, 1] }, m)];
    if (list.length === 0) throw new RangeError('拍子の変化の列が空');
    const segs = list.map((x) => ({ from: toFrac(x.from), meter: meter(x), src: x })).sort((a, b) => cmp(a.from, b.from));
    if (!eq(segs[0].from, 0)) throw new RangeError('拍子の変化の列が 0 から始まっていない');
    segs.forEach((s, i) => {
      if (i > 0 && s.src.pickup !== undefined && s.src.pickup !== null) throw new RangeError('弱起は拍子の変化の列の最初にだけ書ける');
      s.origin = s.from;
      delete s.src;
    });
    const pk = pickupOf(Array.isArray(m) ? list.find((x) => eq(toFrac(x.from), 0)) : m, segs[0].meter);
    if (pk) segs[0].origin = sub(pk, barLength(segs[0].meter));
    return segs;
  }
  // 弱起の長さ(無ければ null)。Meter 1つか拍子の変化の列
  function pickup(m) {
    const s0 = segmentsOf(m)[0];
    return cmp(s0.origin, 0) < 0 ? add(s0.origin, barLength(s0.meter)) : null;
  }

  /* 位置 t(4分音符 = 1)が何小節目の、小節の頭からどれだけの所か。
   *   bar   0 から数えた小節の番号
   *   pos   小節の頭からの長さ(4分音符 = 1)
   *   beat  小節の頭からの拍(拍子の単位の音符 = 1。6/8 なら8分音符 = 1。0 から数える)
   *   meter その位置の拍子
   * 拍子の変化が小節の途中にあれば例外 */
  function barPosition(t, m) {
    t = toFrac(t);
    if (cmp(t, 0) < 0) throw new RangeError(`位置が負: ${JSON.stringify(t)}`);
    const segs = segmentsOf(m);
    let bar = 0;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i], len = barLength(s.meter), next = segs[i + 1];
      if (next) {
        const span = sub(next.from, s.origin), bars = div(span, len);
        if (bars[1] !== 1) throw new RangeError(`拍子の変化が小節の途中にある: ${JSON.stringify(next.from)}`);
        if (cmp(t, next.from) >= 0) { bar += bars[0]; continue; }
      }
      const rel = sub(t, s.origin), k = floorFrac(div(rel, len));
      const pos = sub(rel, mul(len, k));
      return { bar: bar + k, pos, beat: mul(pos, frac(s.meter.beatType, 4)), meter: s.meter };
    }
    throw new Error('到達しない');
  }
  function barOf(t, m) { return barPosition(t, m).bar; }
  function beatOf(t, m) { return barPosition(t, m).beat; }

  // 小節の番号(0 から)→ その小節の頭の位置。弱起の小節 0 は、書く部分の頭(位置 0)
  function barStart(bar, m) {
    if (!Number.isInteger(bar) || bar < 0) throw new RangeError(`小節の番号が 0 以上の整数でない: ${bar}`);
    const segs = segmentsOf(m);
    let first = 0;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i], len = barLength(s.meter), next = segs[i + 1];
      const bars = next ? div(sub(next.from, s.origin), len) : null;
      if (bars && bars[1] !== 1) throw new RangeError(`拍子の変化が小節の途中にある: ${JSON.stringify(next.from)}`);
      if (!bars || bar < first + bars[0]) {
        const at = add(s.origin, mul(len, bar - first));
        return cmp(at, s.from) < 0 ? s.from : at;
      }
      first += bars[0];
    }
    throw new Error('到達しない');
  }

  /* ---------- 記譜できる音価 ---------- */
  // 記譜できる長さ: 2のべき乗の音符(倍全音符 8 〜 64分音符 1/16)と、その付点
  const BASES = [];
  for (let k = 3; k >= -4; k--) BASES.push(k >= 0 ? frac(2 ** k, 1) : frac(1, 2 ** -k));
  const NOTE_VALUES = [];
  for (const b of BASES) for (const dots of [0, 1]) {
    NOTE_VALUES.push({ value: mul(b, frac(2 ** (dots + 1) - 1, 2 ** dots)), base: b, dots });
  }
  NOTE_VALUES.sort((x, y) => cmp(y.value, x.value));
  const isWhole = (x) => toFrac(x)[1] === 1;
  // 拍の長さ(4分音符 = 1)。複合拍子(6/8・9/8・12/8 など)は付点の拍
  function beatLength(m) {
    m = meter(m);
    const unit = frac(4, m.beatType);
    return m.beats % 3 === 0 && m.beats > 3 && m.beatType >= 8 ? mul(unit, 3) : unit;
  }

  /* splitToNotatable(dur, meter, pos) → [ { t, dur, base, dots }, … ](前から順に、タイでつなぐ)
   *   位置 pos から長さ dur の音を、小節線で切り、小節の中は記譜できる音価(付点まで)に分ける。
   *   拍の途中から始まる音は、まず次の拍の頭で切る。そのうえで音価は大きいものから選び、置ける位置は
   *   付点の無い音価: その音価の長さの倍数の位置か、拍の頭。付点の音価: 拍の頭で、元の音符の長さの倍数の位置
   *   (複合拍子では拍の頭ならどこでも)。4/4 では小節の中央(3拍目)を見せる: 小節の頭より後から始まって3拍目を
   *   またぐ音は3拍目で切る。ただし2拍目からの付点の無い2分音符(シンコペーション)は分けない(D31 ②)。
   *   例 4/4: 2拍目からの2分音符はそのまま、2拍目からの付点2分音符は 4分 + 2分、2拍目からの付点4分音符は 4分 + 8分、
   *   1拍目の裏からの付点4分音符は 8分 + 4分。6/8: 2拍目(付点4分の拍)からの付点4分音符はそのまま。
   *   meter は Meter か拍子の変化の列。連符の長さ(分母に3などを含む)は今は扱えず例外 */
  function splitToNotatable(dur, m, pos) {
    dur = toFrac(dur); pos = toFrac(pos === undefined ? 0 : pos);
    if (cmp(dur, 0) <= 0) throw new RangeError('長さが正でない');
    const dyadic = (x) => (x[1] & (x[1] - 1)) === 0;
    if (!dyadic(dur) || !dyadic(pos)) throw new RangeError(`連符の長さ・位置は今は分けられない: 位置 ${JSON.stringify(pos)}・長さ ${JSON.stringify(dur)}`);
    const out = [];
    let t = pos, rem = dur;
    while (cmp(rem, 0) > 0) {
      const bp = barPosition(t, m), len = barLength(bp.meter), beat = beatLength(bp.meter);
      let p = bp.pos, seg = cmp(rem, sub(len, p)) < 0 ? rem : sub(len, p);
      const compound = !eq(beat, frac(4, bp.meter.beatType));
      const fourFour = bp.meter.beats === 4 && bp.meter.beatType === 4;
      // 4/4 で小節の中央(3拍目 = 2)を隠す音価か。2拍目から始まる、ちょうど2分音符の長さの音(シンコペーション)だけは許す(D31 ②)
      const hidesMiddle = (q, x, rest) => fourFour && cmp(q, 0) > 0 && cmp(q, 2) < 0 && cmp(add(q, x.value), 2) > 0 &&
        !(eq(q, 1) && x.dots === 0 && eq(x.value, 2) && eq(rest, 2));
      while (cmp(seg, 0) > 0) {
        const onBeat = isWhole(div(p, beat));
        const limit = onBeat ? seg : (() => { const nb = mul(beat, Math.ceil(toNumber(div(p, beat)))); return cmp(sub(nb, p), seg) < 0 ? sub(nb, p) : seg; })();
        const v = NOTE_VALUES.find((x) => cmp(x.value, limit) <= 0 && !hidesMiddle(p, x, seg) &&
          (x.dots === 0 ? isWhole(div(p, x.base)) || onBeat : onBeat && (compound || isWhole(div(p, x.base)))));
        if (!v) throw new RangeError(`記譜できる音価に分けられない(連符は未対応): 位置 ${JSON.stringify(t)}・長さ ${JSON.stringify(seg)}`);
        out.push({ t, dur: v.value, base: v.base, dots: v.dots });
        t = add(t, v.value); p = add(p, v.value); seg = sub(seg, v.value); rem = sub(rem, v.value);
      }
    }
    return out;
  }

  /* validateBars(score) → [ { code, level, part, ev?, t?, bar? }, … ](楽譜データ score.js の形を読む)
   *   声部ごとに、音・休符・未入力の Event が小節を埋めているか(PH の課題で未検査だった問題、review 4.1)。
   *   gap            前の音の終わりから次の音まで空いている(休符も書く)。error
   *   barIncomplete  声部の終わりが小節線に来ない(最後の小節の拍数が足りない)。error
   *   barCross       音が小節線をまたぐ(記譜では splitToNotatable で分けてタイでつなぐ)。warn
   *   partLength     声部によって終わりの位置が違う。warn
   *   重なり・並び順は score.js の validate が見る。弱起(拍子の pickup)の小節 0 は、位置 0 から pickup までを埋めればよい */
  function validateBars(score) {
    if (!score || !Array.isArray(score.parts)) throw new TypeError('validateBars: 楽譜データでない');
    const m = score.meter, out = [];
    const ends = [];
    for (const p of score.parts) {
      let reach = frac(0, 1);
      p.events.forEach((e, i) => {
        const t = toFrac(e.t), d = toFrac(e.dur), en = add(t, d);
        if (cmp(t, reach) > 0) out.push({ code: 'gap', level: 'error', part: p.id, ev: i, t: reach, dur: sub(t, reach), bar: barOf(reach, m) });
        const bp = barPosition(t, m), barEnd = add(t, sub(barLength(bp.meter), bp.pos));
        if (cmp(en, barEnd) > 0) out.push({ code: 'barCross', level: 'warn', part: p.id, ev: i, t, bar: bp.bar });
        if (cmp(en, reach) > 0) reach = en;
      });
      if (p.events.length) {
        const bp = barPosition(reach, m);
        if (cmp(bp.pos, 0) !== 0) out.push({ code: 'barIncomplete', level: 'error', part: p.id, t: reach, bar: bp.bar });
        ends.push([p.id, reach]);
      }
    }
    if (ends.some(([, x]) => !eq(x, ends[0][1]))) for (const [id, x] of ends) out.push({ code: 'partLength', level: 'warn', part: id, t: x });
    return out;
  }

  return {
    version,
    frac, toFrac, isFrac, add, sub, mul, div, cmp, eq, toNumber, floorFrac,
    meter, barLength, barPosition, barOf, beatOf, barStart, pickup,
    beatLength, splitToNotatable, validateBars,
  };
});
