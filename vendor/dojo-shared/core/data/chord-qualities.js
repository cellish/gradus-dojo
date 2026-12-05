/* dojo-shared core — data/chord-qualities.js
 * chord-qualities.json(正準のコード種類表)と同じ中身を、<script>・Worker の importScripts・Node の require で読める形にしたもの
 * (core はネットワークに触れないので、ブラウザでは JSON を fetch しない)。
 * 正本は chord-qualities.json。直したら node tools/embed-data.mjs で作り直す(core/test/chord.test.js が一致を確かめる)。
 * ブラウザ・Worker: chord.js の後に読み込むと DojoCore.loadChordQualities に渡す。Node: データをそのまま返す。
 */
(function (root, def) {
  if (typeof module === 'object' && module.exports) module.exports = def;
  else if (root.DojoCore && root.DojoCore.loadChordQualities) root.DojoCore.loadChordQualities(def);
  else throw new Error('data/chord-qualities.js は chord.js の後に読み込む');
})(typeof globalThis !== 'undefined' ? globalThis : this,
  {
    "_about": {
      "title": "正準のコード種類表",
      "task": "QUEUE T03 で作った案(dojo-core-prep.md 5.1 の表 + D01・D02)を、D22(f) の確認の後 T19 で core/data/ へ移した。正本はこのファイル。chord-qualities.js は node tools/embed-data.mjs で作る。T23 で RH の和声音・テンション・アボイドの表(Q の ct・tn・av)を toneNames・tensions・avoid として移した",
      "decisions": {
        "D01": "dim = 減3和音(0,3,6)、dim7 = 減7(0,3,6,9)。AD・RH の保存データの dim は移行で dim7 に書き換える",
        "D02": "表示は ♭・♯ の記号+テンションは括弧(B♭7・m7(♭5))。入力・データは英字(Bb7・m7b5)",
        "D22": "30種類を正本として認める。5(パワーコード)は入れる。7alt の構成音は AD の 0・4・10。11th 系・13 は 9度を省いた形のまま(T04 で VO のデータと食い違い0件)",
        "D82": "dim・m7(♭5) を丸印で書くかは利用者が選ぶ(既定は丸印なし = display)。丸印は dim → °、dim7 → °7、m7(♭5) → ø7(displayCircle)。保存の形と読める書き方は変えない",
        "T23": "テンション・アボイドの中身は RH の判定そのまま(理論の判断は変えていない)。名前の # は RH のまま(D02 はコード名の表示の決まりで、度数の名前には当てていない)"
      },
      "fields": {
        "id": "入力・データの正準な接尾辞(ルートの後ろに付ける文字列)。長3和音だけ空文字列。D02 の「入力・データは英字」",
        "name": "人が読む英語名(識別用。データには使わない)",
        "tones": "ルートからの半音数(0〜11、重ねた順)。ボイシングは含めない(PH の 12・19 は含めない)。11th 系・13 は既存アプリのデータに合わせ 9度を省いた形(推測: 省略は慣習)",
        "aliases": "入力で受ける別名(大文字小文字を区別して完全一致)。出所は RH の QALIAS・AD の ChordSymbolParser・prep 8章(°・o・ø)・VO のラベル。解析の前に ( ) を除き、♭→b・♯→# にそろえる(RH の normQ と同じ処理)ので、括弧付き・記号付きの書き方は別名に書かない",
        "display": "表示(画面・楽譜)の接尾辞。D02 の表示の正準形",
        "apps": "今その種類を持つアプリ(5.1 の表・各アプリのコードを読んだ事実)。AD/PH/RH/VO",
        "note": "備考",
        "toneNames": "和声音(tones)の名前。ルートからの半音数(文字列)→ 名前(R・♭3・♭7・°7 など)。RH の Q の ct と同じ。RH に無い7種類(5・7alt・9sus4・69・m69・m11・m11b5)は RH の名前の付け方にならって付けた",
        "tensions": "(任意)使えるテンション。半音数 → 名前。RH の Q の tn を移した(T23)。RH にある23種類(dim を含む)だけにある",
        "avoid": "(任意)アボイド。半音数 → 名前。RH の Q の av を移した(T23)。tensions と同じ23種類だけ。roleOf は和声音 → テンション → アボイドの順に見る",
        "displayCircle": "(任意)丸印を使う表示(D82。formatChord の dim: 'circle')の接尾辞。dim・dim7・m7b5 の3種類だけ。別名にもあるので読み直せる"
      },
      "root": {
        "input": "A〜G の後ろに b・#(♭・♯ の記号も受ける)を1つまで",
        "display": "♭・♯ の記号",
        "slash": "分数コードは '/' の後ろが A〜G(小文字も受ける。+b/#/♭/♯)のときだけベースとみなす(m/maj7・6/9 は種類の別名として先に読む)。ベースが根音と同じ音(異名同音を含む)なら、ベースは無いものとする(RH と同じ)"
      },
      "unresolved": [
        "sus2・7#11・maj7#11・m7#5・maj13・m13・7b5 などは、どのアプリのデータにも無いので入れていない(データに出たら足す。足すときは core の MINOR を上げる)"
      ]
    },
    "qualities": [
      {"id": "", "name": "major", "tones": [0, 4, 7], "aliases": ["maj", "M"], "display": "", "apps": ["AD", "PH", "RH", "VO"], "note": "AD は内部 id が maj、RH の QALIAS は maj・M を空文字列に向ける", "toneNames": {"0": "R", "4": "3", "7": "5"}, "tensions": {"2": "9", "6": "#11", "9": "6", "11": "M7"}, "avoid": {"5": "11"}},
      {"id": "m", "name": "minor", "tones": [0, 3, 7], "aliases": ["min", "-"], "display": "m", "apps": ["AD", "PH", "RH", "VO"], "note": "", "toneNames": {"0": "R", "3": "♭3", "7": "5"}, "tensions": {"2": "9", "5": "11", "9": "6", "10": "♭7"}, "avoid": {"8": "♭13"}},
      {"id": "dim", "name": "diminished triad", "tones": [0, 3, 6], "aliases": ["°", "o"], "display": "dim", "displayCircle": "°", "apps": ["VO"], "note": "D01。いま AD・RH は dim を dim7 として読む(移行が要る)。VO の Ddim・Adim がこの意味", "toneNames": {"0": "R", "3": "♭3", "6": "♭5"}, "tensions": {}, "avoid": {}},
      {"id": "aug", "name": "augmented", "tones": [0, 4, 8], "aliases": ["+"], "display": "aug", "apps": ["RH"], "note": "", "toneNames": {"0": "R", "4": "3", "8": "#5"}, "tensions": {"2": "9", "6": "#11", "10": "♭7", "11": "M7"}, "avoid": {}},
      {"id": "sus4", "name": "suspended 4th", "tones": [0, 5, 7], "aliases": ["sus"], "display": "sus4", "apps": ["RH"], "note": "", "toneNames": {"0": "R", "5": "4", "7": "5"}, "tensions": {"2": "9", "9": "6", "10": "♭7"}, "avoid": {"4": "3"}},
      {"id": "5", "name": "power chord", "tones": [0, 7], "aliases": [], "display": "5", "apps": ["PH"], "note": "PH は 0,7,12,19 で持つ(ボイシング込み)。D22(f) で入れると決めた", "toneNames": {"0": "R", "7": "5"}},
      {"id": "6", "name": "major 6th", "tones": [0, 4, 7, 9], "aliases": [], "display": "6", "apps": ["AD", "PH", "RH", "VO"], "note": "", "toneNames": {"0": "R", "4": "3", "7": "5", "9": "6"}, "tensions": {"2": "9", "6": "#11", "11": "M7"}, "avoid": {"5": "11"}},
      {"id": "m6", "name": "minor 6th", "tones": [0, 3, 7, 9], "aliases": ["min6", "-6"], "display": "m6", "apps": ["AD", "RH", "VO"], "note": "", "toneNames": {"0": "R", "3": "♭3", "7": "5", "9": "6"}, "tensions": {"2": "9", "5": "11", "11": "M7"}, "avoid": {"8": "♭13"}},
      {"id": "maj7", "name": "major 7th", "tones": [0, 4, 7, 11], "aliases": ["M7", "Maj7", "MAJ7", "ma7", "△7", "△", "Δ7", "Δ"], "display": "maj7", "apps": ["AD", "PH", "RH", "VO"], "note": "", "toneNames": {"0": "R", "4": "3", "7": "5", "11": "M7"}, "tensions": {"2": "9", "6": "#11", "9": "13"}, "avoid": {"5": "11"}},
      {"id": "7", "name": "dominant 7th", "tones": [0, 4, 7, 10], "aliases": [], "display": "7", "apps": ["AD", "PH", "RH", "VO"], "note": "", "toneNames": {"0": "R", "4": "3", "7": "5", "10": "♭7"}, "tensions": {"1": "♭9", "2": "9", "3": "#9", "6": "#11", "8": "♭13", "9": "13"}, "avoid": {"5": "11"}},
      {"id": "m7", "name": "minor 7th", "tones": [0, 3, 7, 10], "aliases": ["min7", "-7"], "display": "m7", "apps": ["AD", "PH", "RH", "VO"], "note": "", "toneNames": {"0": "R", "3": "♭3", "7": "5", "10": "♭7"}, "tensions": {"2": "9", "5": "11", "9": "13"}, "avoid": {"1": "♭9", "8": "♭13"}},
      {"id": "mM7", "name": "minor-major 7th", "tones": [0, 3, 7, 11], "aliases": ["mmaj7", "mMaj7", "minMaj7", "m△7", "mΔ7", "mΔ", "-maj7", "m/maj7"], "display": "m(maj7)", "apps": ["AD", "RH"], "note": "id は RH の mM7。AD の内部名は m(maj7)(括弧を除けば mmaj7 になるので別名で受ける)", "toneNames": {"0": "R", "3": "♭3", "7": "5", "11": "M7"}, "tensions": {"2": "9", "5": "11", "9": "13"}, "avoid": {"8": "♭13"}},
      {"id": "m7b5", "name": "half-diminished 7th", "tones": [0, 3, 6, 10], "aliases": ["m7-5", "min7b5", "ø", "ø7"], "display": "m7(♭5)", "displayCircle": "ø7", "apps": ["AD", "PH", "RH", "VO"], "note": "D02: 表示は括弧付き。AD の m7♭5・VO の m7(b5) は解析前の正規化で受ける", "toneNames": {"0": "R", "3": "♭3", "6": "♭5", "10": "♭7"}, "tensions": {"2": "9", "5": "11", "8": "♭13"}, "avoid": {"1": "♭9"}},
      {"id": "dim7", "name": "diminished 7th", "tones": [0, 3, 6, 9], "aliases": ["°7", "o7"], "display": "dim7", "displayCircle": "°7", "apps": ["AD", "RH"], "note": "D01。収録データはすべて dim7 と明示", "toneNames": {"0": "R", "3": "♭3", "6": "♭5", "9": "°7"}, "tensions": {"2": "T", "5": "T", "8": "T", "11": "T"}, "avoid": {}},
      {"id": "7alt", "name": "altered dominant", "tones": [0, 4, 10], "aliases": ["alt"], "display": "7alt", "apps": ["AD"], "note": "AD は5度を抜いた3音(HTML 版の仕様)。RH は 7b9・7#9・7b13・7#5 を個別に持つ(5.1 食い違い3)", "toneNames": {"0": "R", "4": "3", "10": "♭7"}},
      {"id": "7b9", "name": "7th flat 9", "tones": [0, 4, 7, 10, 1], "aliases": [], "display": "7(♭9)", "apps": ["RH", "VO"], "note": "", "toneNames": {"0": "R", "1": "♭9", "4": "3", "7": "5", "10": "♭7"}, "tensions": {"3": "#9", "6": "#11", "8": "♭13", "9": "13"}, "avoid": {"5": "11"}},
      {"id": "7#9", "name": "7th sharp 9", "tones": [0, 4, 7, 10, 3], "aliases": [], "display": "7(♯9)", "apps": ["RH"], "note": "", "toneNames": {"0": "R", "3": "#9", "4": "3", "7": "5", "10": "♭7"}, "tensions": {"1": "♭9", "6": "#11", "8": "♭13", "9": "13"}, "avoid": {"5": "11"}},
      {"id": "7b13", "name": "7th flat 13", "tones": [0, 4, 7, 10, 8], "aliases": [], "display": "7(♭13)", "apps": ["RH"], "note": "", "toneNames": {"0": "R", "4": "3", "7": "5", "8": "♭13", "10": "♭7"}, "tensions": {"1": "♭9", "2": "9", "3": "#9", "6": "#11"}, "avoid": {"5": "11"}},
      {"id": "7#5", "name": "7th sharp 5", "tones": [0, 4, 8, 10], "aliases": ["7+5", "aug7", "+7"], "display": "7(♯5)", "apps": ["RH"], "note": "", "toneNames": {"0": "R", "4": "3", "8": "#5", "10": "♭7"}, "tensions": {"1": "♭9", "2": "9", "3": "#9", "6": "#11"}, "avoid": {"5": "11"}},
      {"id": "7sus4", "name": "7th sus4", "tones": [0, 5, 7, 10], "aliases": [], "display": "7sus4", "apps": ["RH", "VO"], "note": "", "toneNames": {"0": "R", "5": "4", "7": "5", "10": "♭7"}, "tensions": {"1": "♭9", "2": "9", "8": "♭13", "9": "13"}, "avoid": {"4": "3"}},
      {"id": "9sus4", "name": "9th sus4", "tones": [0, 5, 7, 10, 2], "aliases": [], "display": "9sus4", "apps": ["VO"], "note": "RH の Q に無い(5.1 食い違い4)", "toneNames": {"0": "R", "2": "9", "5": "4", "7": "5", "10": "♭7"}},
      {"id": "add9", "name": "add 9", "tones": [0, 4, 7, 2], "aliases": [], "display": "add9", "apps": ["RH", "VO"], "note": "", "toneNames": {"0": "R", "2": "9", "4": "3", "7": "5"}, "tensions": {"6": "#11", "9": "6", "11": "M7"}, "avoid": {"5": "11"}},
      {"id": "maj9", "name": "major 9th", "tones": [0, 4, 7, 11, 2], "aliases": ["M9", "△9", "Δ9"], "display": "maj9", "apps": ["RH", "VO"], "note": "", "toneNames": {"0": "R", "2": "9", "4": "3", "7": "5", "11": "M7"}, "tensions": {"6": "#11", "9": "13"}, "avoid": {"5": "11"}},
      {"id": "m9", "name": "minor 9th", "tones": [0, 3, 7, 10, 2], "aliases": ["-9", "min9"], "display": "m9", "apps": ["RH", "VO"], "note": "", "toneNames": {"0": "R", "2": "9", "3": "♭3", "7": "5", "10": "♭7"}, "tensions": {"5": "11", "9": "13"}, "avoid": {"8": "♭13"}},
      {"id": "9", "name": "dominant 9th", "tones": [0, 4, 7, 10, 2], "aliases": [], "display": "9", "apps": ["RH", "VO"], "note": "", "toneNames": {"0": "R", "2": "9", "4": "3", "7": "5", "10": "♭7"}, "tensions": {"6": "#11", "9": "13"}, "avoid": {"5": "11"}},
      {"id": "13", "name": "dominant 13th", "tones": [0, 4, 7, 10, 9], "aliases": [], "display": "13", "apps": ["RH"], "note": "RH の和声音(9度は含まない)に合わせた", "toneNames": {"0": "R", "4": "3", "7": "5", "9": "13", "10": "♭7"}, "tensions": {"2": "9", "6": "#11"}, "avoid": {"5": "11"}},
      {"id": "69", "name": "6/9", "tones": [0, 4, 7, 9, 2], "aliases": ["6/9", "6add9"], "display": "6(9)", "apps": ["VO"], "note": "RH の Q に無い。括弧を除くと 69 になるので id は 69(表示は 6(9))", "toneNames": {"0": "R", "2": "9", "4": "3", "7": "5", "9": "6"}},
      {"id": "m69", "name": "minor 6/9", "tones": [0, 3, 7, 9, 2], "aliases": ["m6/9", "m6add9"], "display": "m6(9)", "apps": ["VO"], "note": "RH の Q に無い", "toneNames": {"0": "R", "2": "9", "3": "♭3", "7": "5", "9": "6"}},
      {"id": "m11", "name": "minor 11th", "tones": [0, 3, 7, 10, 5], "aliases": [], "display": "m11", "apps": ["VO"], "note": "VO のデータ(Em11 = E・G・B・D・A)に合わせ、9度を含まない形。RH の Q に無い", "toneNames": {"0": "R", "3": "♭3", "5": "11", "7": "5", "10": "♭7"}},
      {"id": "m11b5", "name": "minor 11th flat 5", "tones": [0, 3, 6, 10, 5], "aliases": [], "display": "m11(♭5)", "apps": ["VO"], "note": "VO のデータ(Dm11(b5) = D・F・A♭・C・G)に合わせ、9度を含まない形。RH の Q に無い", "toneNames": {"0": "R", "3": "♭3", "5": "11", "6": "♭5", "10": "♭7"}}
    ]
  }
);
