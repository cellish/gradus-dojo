# core の変更履歴

書法の部品(`DojoCore`)。版番号の上げ方は `../CLAUDE.md`。タグは `core-v<版>`(例 `core-v0.1.0`)。

## 0.9.0(2026-11-28)
段階5のコアの側(QUEUE T27、D09・D18・D31 ①)。MusicXML の読み書きを足した。**規則の判定と、既存の関数の入出力は変わらない**。

- `musicxml.js`(新。読み込み順は `pitch.js` → `time.js` → `key.js` → `chord.js` → `data/chord-qualities.js` → `score.js` → `musicxml.js`)。XML の読み書きは内蔵(npm・DOMParser を使わない。ブラウザ・Worker・Node で同じ)
  - `toMusicXML(score)` → `{ xml, warnings }`: MusicXML 4.0 の score-partwise(非圧縮 `.musicxml`、D18)
    - 未入力の音(`pitches: null`)は**休符として書き、warnings に `unentered` を出す**(D31 ①)
    - 小節線をまたぐ音・1つの音符で書けない長さは `splitToNotatable` で分けてタイでつなぐ
    - 和音(同時の音)は `<chord/>`、連符は `<time-modification>` と `<tuplet>` の括弧、`marks` の accent・staccato・tenuto・fermata
    - コード(Chord)は `<harmony>`(1つ目の声部)。`<kind>` と `<degree>` で種類表の30種類を表し、`text` 属性に D02 の表示(`7(♭9)` など)。`dur` で終わるコードの後に `<kind>none</kind>`
    - 数字付き低音(`figures`)は `<figured-bass>`(最後の声部)。`'6/5'` の `/` ごとに `<figure>`、`#`・`b`・`n`・`+` は prefix・suffix(`+` は `plus`)
    - 調・拍子・テンポ・音部記号、`meta` の `title`・`source`・`composer`
    - **役割(role)と版は書かない**(D09)。書けないもの(ja・en の組の名前、XML の名前にならない id、知らない印、`meta` のほかの欄)は warnings
  - `fromMusicXML(text, { roles })` → `{ score, warnings }`: 役割は `roles`(声部の id → role)で渡す(既定 `'reference'`)。1つの音符が1つの Event(書き出しで分けた音はタイでつながった別の Event になる)
    - 読み飛ばすもの(音楽の中身を持たない・ほかから決まる): 配置(`defaults`・`credit`・`print`)、符尾・連桁・臨時記号・`type`・`dot`、楽器の情報など
    - 捨てて warnings に出すもの(`unsupported`): 装飾音・キュー、1声部の2つ目の声、歌詞、強弱などの記号、反復、2段譜、知らない和音の種類など。`<mode>` の無い調号は長調とみなす(`keyMode`)
  - `detectUnsupported(text)` → 読み込むと捨てる要素の一覧(`{ code, element, count }`)
  - `parseXML(text)`: 内蔵の XML の読み(テスト・ほかの部品用)
- 確かめたこと(`core/test/musicxml.test.js`、9件):
  - ラウンドトリップ: GR の第1〜5類の模範例と悪い例、乱数の解答 240(未入力 100 以上・休符・タイを含む)、VL の記録の全解答 46(数字付き低音つき)、連符・和音・コード・数字・調・テンポを持つ楽譜、種類表の全30種類のコード。書き出して読み戻すと元の楽譜データと同じ(未入力は休符)。2回目の書き出しは1回目と同じ
  - 書き出した14ファイルを `core/test/fixtures/musicxml/` に置いた(作者が MuseScore などで開いて目視する。一覧は同じ場所の README)。テストが今の書き出しと比べる。xmllint で XML として正しいこと、**MusicXML 4.0 の公式スキーマ(W3C の musicxml.xsd)で14ファイルとも検証が通る**こと(スキーマはリポジトリに入れていない。環境変数 `DOJO_MUSICXML_XSD` に置き場所を渡すとテストでも検証する)
  - 読み込みの側を2か所わざと壊す(タイの終わりを読まない、数字の `+` を `#` に読む)と落ちる
- テストの道具: GR の判定の ctx → 楽譜データの変換を `core/test/helpers/gr-score.js` に移した(`gr-rules-parity` と共用。GR の側の変換は T26)

アプリ側の移し方: 今は取り込まなくてよい(画面は 7a・7c で付ける)。取り込むときは `src/` をコピーし直し、`musicxml.js` を `score.js` の後に読み込む。

## 0.8.1(2026-11-28)
D31 ②(作者の決定)。`splitToNotatable` の分け方だけを直した。**規則の判定と、ほかの関数の入出力は変わらない**。

- `time.js` の `splitToNotatable`: 4/4 では小節の中央(3拍目)を見せる。小節の頭より後から始まって3拍目をまたぐ音は3拍目で切る。2拍目から始まるちょうど2分音符の長さの音(シンコペーション)だけは分けない
  - 変わる例(4/4): 2拍目からの付点2分音符 2分 + 4分 → **4分 + 2分**、2拍目からの付点4分音符 付点4分 → **4分 + 8分**、2拍目から次の小節へ続く音 2分 + … → **4分 + 2分 + …**
  - 変わらない例: 2拍目からの2分音符、1拍目からの付点2分音符、3拍目からの付点4分音符、4/4 以外の拍子
- D31 ①: 未入力の音は `pitches: null` のまま(0.8.0 の形を作者が確認した)

アプリ側の移し方: まだどのアプリも `splitToNotatable` を使っていない。

## 0.8.0(2026-11-28)
段階7のコアの側(QUEUE T25)。楽譜データ(`score.js`)と、`time.js` の記譜・小節の検査を足した。**規則の判定(GR・VL)と既存の関数の入出力は変わらない**。`judge` の Issue の `refs` に、楽譜データから作った View のときだけ `{part, ev}` が付く(下)。

- `score.js`(新。`pitch.js`・`time.js` の後。`chord.js` があれば和音の種類も検査する): 楽譜データ `{ schema: 'dojo-score/1', meta, meter, keys, tempo, parts, chords, figures }`(review 4.2。形はファイルの先頭のコメント)
  - `createScore({ meta, meter, keys, tempo })`・`addPart(score, part)`・`addEvent(score, partId, event)`: 新しい Score を返す(引数を変えない)。Event は `t` の順に入る
  - Event の `pitches`: `[]` は休符、**`null` は未入力**(解答のまだ書いていない音。review 4.2 に無かった区別で、GR の View が「打鍵する位置だが音が無い」として使う)。`tieFrom: true` はタイで続く側(打鍵しない)
  - `validate(score)` → `[{ code, level, part?, ev?, t?, bar? }]`: 形(`schema`・`part`・`event`・`meter`・`key`・`tempo`・`chord`・`figure`)、`partId`、声部の重なり(`overlap`・`order`)、小節の拍数(`validateBars` の `gap`・`barIncomplete`・`barCross`・`partLength`)、タイと異名同音の整合(`tieBroken`・`tieEnharmonic`(F#4 → G♭4 のタイ)・`tiePitch`・`enharmonicInEvent`(warn))、和音(`chordOverlap`・`chordQuality`)
  - `columns(score, { parts })` → **`judge` の入力の View**。列 = どれかの声部の Event が始まる時点。`notes`・`attack` は今まで各アプリが作っていたものと同じ意味で、列に `t`(位置)と `ev`(各声部で鳴っている Event の番号)が付く。1声部に2音以上の Event があれば例外
  - `voicePairs(score, kind)`(`'all'`・`'adjacent'`・`'outer'`。規則が使う組と同じ並び)、`chordAt(score, t)`(その時点の和音。`dur` を省いた和音は次の和音まで)、`diff(a, b)`(拍子・調・テンポ・声部・Event・和音・数字付き低音の差。Event と和音は `t` で対応を付ける)、`eventsOf(score, partId)`
  - `applyEdit`・`undo`(review 4.1)は今回は作っていない(PLAN)
- `time.js`: `splitToNotatable(dur, meter, pos)` → `[{ t, dur, base, dots }]`(小節線で切り、拍の途中から始まる音はまず次の拍の頭で切り、記譜できる音価(付点まで)に分ける。連符の長さは例外)、`validateBars(score)`(声部ごとの小節の拍数)、`beatLength(meter)`(複合拍子は付点の拍)
- `rules.js` の `judge`: View の列に `ev` があれば(`columns(score)` で作ったとき)、Issue の `refs` の各要素に `part`(= `voice`)と `ev` を足す。**`{ col, voice }` は残す**(D28 ①)。アプリが手で作った View(`ev` なし)の結果は1文字も変わらない
- 確かめたこと(`node --test`):
  - GR: `gr-rules-parity.test.js` の全入力(声部対の例7つ、「学ぶ」の模範例と悪い例、乱数の対旋律 2,400 通り)を楽譜データにし(対旋律 = スロットごとの Event、休符 `[]`・未入力 `null`・タイで続く側 `tieFrom`、定旋律 = 小節ごとの全音符)、`columns(score)` が GR と同じ View(`notes`・`attack`)になり、`validate` が空で、`judge` の結果が同じ。`refs` の `ev` は対旋律ではスロット、定旋律では小節を指す
  - VL: `vl-rules-parity.test.js` の全解答(既定・全部 error)を楽譜データ(和音1つ = 全音符1つ)にして、同じ View・同じ判定
  - 実装を4か所わざと壊す(タイで続く側を打鍵にする、未入力を打鍵しない、`ev` を1つずらす、別の声部の `ev` を付ける)と、どれも落ちる
  - `core/test/score.test.js`(10件): 組み立て・各検査の code・`columns`・`refs` の `{part, ev}`・`voicePairs`・`chordAt`・`diff`・`splitToNotatable`・`validateBars`

アプリ側の移し方: 今は取り込まなくてよい(T25 のメモ。GR・VL・RH の既存の関数は変えない)。取り込むときは `src/` をコピーし直し、`score.js` を使うなら `time.js`(と `chord.js`)の後に読み込む。GR のスロットとの接続は T26。

## 0.7.0(2026-11-28)
段階4a の前半(QUEUE T23)。和音の文脈(旋律音がその和音の何の音か)をコアへ移した。**規則の判定(GR・VL)は変わらない。** `roleOf` の戻り値が変わる(下)。

- `data/chord-qualities.json`: 各種類に `toneNames`(和声音の名前)、RH にある23種類(RH の22種類と `dim`)に `tensions`・`avoid` を足した。どれも「ルートからの半音数(文字列)→ 度数の名前」。中身は RH の `Q` の `ct`・`tn`・`av` そのまま(理論の判断は変えていない。名前の `#` も RH のまま)。RH に無い7種類(`5`・`7alt`・`9sus4`・`69`・`m69`・`m11`・`m11b5`)は `toneNames` だけで、名前は RH の付け方にならって付けた(`7alt` は R・3・♭7 など)
- `chord.js` の `roleOf(pitch, chord)`: 戻り値に `label`(度数の名前)を足し、`tensions`・`avoid` を引くようにした。`{ kind: 'ct'|'tn'|'av'|'nc', semi, label }`。和声音 → テンション → アボイドの順に見て、どれでもなければ `nc`(名前は半音数ごとの決まった名前。RH の `FALLBACK` と同じ)
  - **0.6.0 からの違い**: 0.6.0 は表にテンション・アボイドが無かったので `tn`・`av` を返さなかった。今は RH と同じに返す(例: Am7 の上の B は `nc` → `tn`「9」)
  - 調は見ない(書かれた調のまま)。RH の「C の枠」と、コードの無い所の階名(RH の `'un'`)は RH の側に残す(D16 #9)。RH の機能・度数の分析 `analyze` は移していない
- 確かめたこと(`core/test/rh-role-parity.test.js`。reharm-dojo が隣に無ければ飛ばす): 今のコアに RH を載せ、RH の `roleOf` とコアの `roleOf` が同じ役割・名前を返す。RH の全収録曲(11曲)の全音 × その時点の和音(原曲・ジャンルの土台・完成例。2,771音)、RH の全種類(23)× 12の根音 × 12の音(3,312通り)。RH の `Q` の `ct`・`tn`・`av` と種類表が同じ。表の1か所を壊すと3つとも落ちる

アプリ側の移し方(T24 RH): `src/` と `data/chord-qualities.js`・`.json` をコピーし直す。RH の `roleOf` は、コードがあればコアの `roleOf(音, {root, quality, bass})` の `kind`・`label` をそのまま使い、コードが無ければ今までどおり階名。`Q` の `ct`・`tn`・`av` は種類表の `toneNames`・`tensions`・`avoid` から作れる(`Q_ROLES` は消せる)。AD は種類表のデータだけを使うので、コピーし直す必要は無い(`ChordQualityTableTests` が見ない欄が増えただけ)

## 0.6.0(2026-11-28)
段階4の前半(QUEUE T19、D01・D02・D22(f))。コード名の部品を足した。**既存の関数の入出力と、規則の判定は変わらない**。

- `data/chord-qualities.json`: 正準のコード種類表(30種類)。`overview/chord-qualities.json` の案を、D22(f) の確認のとおりに移した(`5` を入れる、`7alt` は 0・4・10、11th 系・13 は9度を省いた形)。`data/chord-qualities.js` は `node tools/embed-data.mjs` で作る(D28 と同じ形)。項目は `id`(入力・データの英字の接尾辞)・`tones`・`aliases`・`display`(D02 の表示)など。`tensions`・`avoid` は任意の欄で、T23 で RH から移す
- `chord.js`(読み込み順は `pitch.js` の後ならどこでもよい。`data/chord-qualities.js` は `chord.js` の後):
  - Chord の形は `{ root: PitchClass, quality: '<種類表の id>', bass: PitchClass | null }`(review 4.2、D22(c))
  - `parseChord(str)`: 英字・記号(♭・♯)・括弧・別名(`CM7`・`C△7`・`C-7`・`Cø`・`C°` など)を受ける。分数コードは `/` の後ろが音名のときだけ(`C6/9`・`Cm/maj7` は種類)。ベースが根音と同じ音なら `bass: null`。読めなければ `null`
  - **`dim` は減3和音**(D01)。`dim7` は減7
  - `formatChord(c, { style })`: `'display'`(既定。`B♭7`・`Dm7(♭5)`・`F♯7(♯9)`・`B♭/D`)/ `'ascii'`(入力・データの形。`Bb7`・`Dm7b5`)
  - `chordTones(c)`(構成音の音高クラスの番号)・`roleOf(pitch, c)`(`{kind: 'ct'|'tn'|'av'|'nc', semi}`。表を引くだけで、`tn`・`av` は表に欄ができる T23 から)・`parseQuality`・`chordQuality`・`chordQualityIds`・`loadChordQualities`
- 確かめたこと(`core/test/rh-chord-parity.test.js`。reharm-dojo が隣に無ければ飛ばす): RH の `parseChord` が読むコード名は、コアも同じ根音・種類・ベースに読む。入力は、各アプリのデータの全コード名(`overview/tools/check-chords.py --tokens` が集めた RH 99・AD 55・VO 72・PH 29 種。`core/test/fixtures/chord-names.json`)、RH の収録曲の全コード名、種類表と RH の別名表の全接尾辞 × 根音 × 書き方(RH が読むもの 4,480 通り)。RH の `Q` の22の id はすべて種類表にあり、構成音も同じ
  - **意図した違い**: `dim` だけの表記(RH は `dim7`、コアは減3和音)。データの中では VO の `Ddim`・`Adim` だけ(VO はもともと減3和音の意味)。RH の収録曲には無い
  - コアだけが読む接尾辞(RH に無い種類・別名)はテストに一覧で書いた(`5`・`7alt`・`69`・`min7`・`°` など29)

アプリ側の移し方(T20 RH・T21 PH):
- `vendor/dojo-shared/core/` に `src/chord.js` と `data/chord-qualities.js`(と `.json`)をコピーし、`pitch.js` → `chord.js` → `data/chord-qualities.js` の順に読み込む
- RH: `Q` の id はそのまま種類表の id(保存はそのまま読める)。RH の `{root: 'B♭', q, bass?}` とは、`root`・`bass` を `formatPitchClass` / `parsePitchClass` で、`q` を `quality` で読み替える。**`dim` の入力は減3和音になる**ので、利用者の曲の `dim` を `dim7` に書き換える移行が要る(T20)
- 和声音・テンション・アボイド(RH の `ct`・`tn`・`av`)と RH の `roleOf` は、まだ RH に残す(T23)

(版は変えない追記)RH が 0.6.0 を取り込んだ(T20)ので、`rh-chord-parity.test.js` は、置き換える前の RH の `parseChord` との比較から、**今のコアに RH の `music.js` を載せた読み**の確かめに変えた(RH の読みがコアの読みを RH の形に直したものと同じ、RH が読まないのは RH の `Q` に無い種類だけ、収録曲とデータの RH の分がすべて読める)。置き換える前との比較の結果は上のとおり。

## 0.5.0(2026-11-28)
段階3b の前半(QUEUE T17、D27(a)(b))。**VL(tonal-4v)の判定が変わる。GR(strict-2v)の判定は1件も変わらない**(`core/test/gr-rules-parity.test.js` が変わらず通る)。

- `rules/motion.js`: `parallel`・`contrary` にパラメータ `caseFrom` を足した。`'arrival'`(既定。後の音程の種類で文言を選ぶ。今までどおり)/ `'both'`(1度→1度だけを `'unison'`、1度と8度が混ざるものは `'octave'`)
- `data/rulesets/tonal-4v`:
  - `parallel`・`contrary`: `caseFrom: 'both'`。1度の文言を「{upper}と{lower}が連続1度（同度）です」「…が反行で連続1度（同度）です」に(D27(a))
  - `hidden`: `prev` を `'notPerfect'` から `'notSameKind'` に(GR と同じ、教本の通常の定義: 同じ向きの動きで完全協和へ入り、前が同じ仲間の完全協和でないもの)。外声の5度→8度(D27(b))に加えて、**8度→5度も並達5度になる**
  - `augMel` の名前を「増2度・増4度・増5度と、解決しない減5度の旋律進行」に(判定は VL の側。T18)

**VL の判定が変わる点**(VL の記録 `test/baseline/examples.json` に対して。一覧は `core/test/vl-3b-changes.json`、10解答):
- 同度のまま並行する: 「連続8度」→「連続1度（同度）」(文言だけ。`manual/unison-parallel`・`ex5/shift-22`)
- 外声が5度→8度へ同じ向きに進みソプラノが跳躍する: `hidden`(並達8度)が新たに出る(`manual/fifth-to-octave-hidden` ほか5件)
- 外声が8度→5度へ同じ向きに進みソプラノが跳躍する: `hidden`(並達5度)が新たに出る(`ex2/shift-33`・`ex3/shift-33`・`ex4/shift-44`)
- 期待値は「正しい」側に更新した(`vl-rules-parity.test.js` は、記録との差がちょうどこの一覧になることを確かめる)。VL の記録を作り直すのは、作者の確認の後(T18)

アプリ側の移し方: GR は `src/` をコピーし直すだけ(判定は同じ)。VL は `src/` と `data/rulesets/tonal-4v.js`・`.json` をコピーし、変わる判定を作者が確認してから記録を作り直す(T18)。

## 0.4.1(2026-11-28)
速さだけの修正(QUEUE T14。GR の解答探索は候補ごとに判定するため)。入出力と判定は変わらない。

- `rules/motion.js`: 平行・反行・隠伏が、完全協和へ入る進行の一覧を1回の `judge` の中で共有する(今までは規則ごとに作り直していた)
- `rules.js`: 置き換える値(`{…}`)の無い文言は、そのまま返す
- GR の `analyze` 1回の時間(第3類、41スロット): 置き換え前 約29µs → 0.4.0 約47〜64µs → 0.4.1 約39µs

アプリ側の移し方: `src/` をコピーし直すだけ。

(版は変えない追記)`data/rulesets/<id>.js` は `node tools/embed-data.mjs` で `<id>.json` から作る(D28。`--check` で一致だけを確かめる。今ある2つと同じ出力)。

## 0.4.0(2026-11-28)
QUEUE T14(GR の取り込み)の準備。判定は変わらない。

- `data/rulesets/strict-2v.js`・`tonal-4v.js` を足した。`.json` と同じ中身を `<script>`・Worker の `importScripts`・Node の `require` で読める形にしたもの(core はネットワークに触れないので、ブラウザで JSON を fetch しない。作者の決定 2026-11-28)。`rules.js` の後に読み込むと `DojoCore.loadRuleset` で定義する。Node の `require` はデータをそのまま返す。**正本は `.json`**。直すときは両方を同じに直す(`core/test/rulesets.test.js` が一致を確かめる)
- `judge` の道具 `ctx.memo(key, make)`(1回の判定の中で規則どうしが計算を使い回す)。`rules/motion.js` の平行・反行・隠伏が、列ごとの完全協和の種類を使い回す(GR の解答探索は候補ごとに判定するため、速さのため)

アプリ側の移し方: 使う ruleset の `.js` を `vendor/dojo-shared/core/data/rulesets/` にコピーし、`rules/*.js` の後に読み込む(Worker なら `importScripts` にも)。0.3.0 からの入出力の変更はない。

## 0.3.0(2026-11-28)
段階3の前半(QUEUE T13)。規則エンジンと、声部対の規則6つ(7つの id)。読み込み順は `pitch.js` → `time.js` → `key.js` → `rules.js` → `rules/motion.js` → `rules/melodic.js`(`rules/` の2つは読み込むと規則を登録する)。

- `rules.js`: `registerRule`・`registeredRules`・`defineRuleset`・`loadRuleset`・`judge`・`grade`・`explain`
  - 判定の入力は **View** `{ voices: [{id, name, role}], columns: [{notes, attack}] }`(上の声部から順、列は時間順)。楽譜データ(`score.js`、段階7)ができるまでは、アプリがこの形を作る
  - 結果は **Issue** `{ rule, level: 'error'|'warn', refs: [{col, voice}], span: {from, to}, case, vars, msg, why, ruleset }`(review 4.2。`refs` は楽譜データができるまで列の番号で指す)。並び順に意味はない
  - `judge(view, ruleset, { levels, scope, lang, noteStyle })`。`levels` は段階だけを置き換える(GR の `levels`・VL の `cfg.sev` と同じ。`'off'` は出さない)
  - `loadRuleset` は Node では `core/data/rulesets/<id>.json` を読む。**ブラウザではアプリが JSON を渡す**(`loadRuleset(json)`。core はネットワークに触れないため)
  - `grade(issues, ruleset)` は ruleset の `points`(既定 1)を足す。GR の「3度・6度の連続」の累進と全体減点はアプリに残る
- `rules/motion.js`: `parallel`(`parallelPerfect`)・`contrary`(`contraryPerfect`)・`hidden`(`hiddenPerfect`)・`crossing`、`perfectKind`
- `rules/melodic.js`: `leap`(`melodicLeap`)・`ambitus`・`range`(`voiceRange`)
- `data/rulesets/strict-2v.json`(GR の「フックス厳格」)と `tonal-4v.json`(VL の既定)。どちらもアプリの**全規則**の段階・点数・名前を持ち、まだコアに無い規則は `"app": true`(judge は飛ばす)
- GR と VL の違いはパラメータで残した(D14、prep 5.4):

| 規則 | strict-2v(GR) | tonal-4v(VL) |
|---|---|---|
| `parallel`・`contrary` | `skipCrossed: true`(後の列で交差した組を除く) | 全6組、交差も見る |
| `hidden` | 前が同じ仲間の完全協和でなければ当てる(5度→8度も)、跳躍の条件なし、refs は前後4音、error | 外声だけ、前が完全協和でないときだけ、ソプラノが3半音以上、refs は後の2音、warn |
| `crossing` | 綴りの度数で比べる | 半音で比べる、全声部がそろったときだけ |
| `leap` | オクターヴ超を度数で測る、error | 半音で測る(13半音以上)、warn |
| `ambitus` | 対旋律の幅が10度を超える(旧 `range`)、warn | — |
| `range` | — | S 60–79・A 55–74・T 48–67(MIDI)、warn |

**判定は変えていない。** 確かめたこと(`node --test`):
- GR: `analyze` の6規則の結果(規則・段階・`cols`・見出し・説明)と同じ。`test/engine.test.js` の声部対の例7つ、「学ぶ」の模範例と悪い例(第1〜5類)、乱数の対旋律 2,400 通り(第1〜5類・上下・未入力・変化音・タイの切れ目。6規則とも数十〜数千回出る)、`lenient` の段階の置き換え(`core/test/gr-rules-parity.test.js`)
- VL: `test/baseline/examples.json` の全解答で、6規則の結果(規則・重さ・`cells`・文言)が既定・全部 error とも同じ(`core/test/vl-rules-parity.test.js`)
- 既知の怪しい挙動(D27 (a) 同度の並行を「連続8度」と言う、(b) 外声の5度→8度が `hidden` にならない)は**そのまま**移した。直すのは段階3b

アプリ側の移し方(T14・T15):
- `vendor/dojo-shared/core/` に `VERSION`・`CHANGELOG.md`・`src/`(`src/rules/` を含む)と、使う ruleset の `data/rulesets/<id>.json` をコピーする。`index.html` などの読み込みに `rules.js`・`rules/motion.js`・`rules/melodic.js` を足す
- ruleset の JSON をアプリが読んで `DojoCore.loadRuleset(json)` に渡す(fetch か、HTML への埋め込み。どちらにするかは各アプリで決める)
- 判定の入力の View を作る:
  - **GR**: 列 = スロット。声部は `above` なら `[対旋律, 定旋律]`、でなければ逆。`notes` は `valsOf` の値と `cf[slot.m]`(`{step: s, alter: a}` に読み替え)、`attack` は対旋律が `editable(slot)`、定旋律が `slot.b === 0`。対旋律の `role` は `answer`、定旋律は `given`
  - **VL**: 列 = 和音。声部は `S・A・T・B`(id はこのとおり。`range` の音域が id で引くため)、バスは `given`。`notes` は `toPitch` で読み替えた音
- Issue → アプリの形:
  - **GR**: `id` は旧 id に戻す(`contrary`→`antiparallel`、`leap`→`leapBig`、`ambitus`→`range`。ruleset の各項目の `legacyId`)、`lv` は `error`→`err`、`cols` は `refs` の `col` の重なりを除いた並び、`t` = `msg`、`x` = `why`。`levels` は新しい id に読み替えて渡す
  - **VL**: `sev` = `level`、`cells` = `refs` の `[col, 声部の番号]`、`msg` = `msg`、`where` はアプリが列から作る。並び順(和音ごと)はアプリが付け直す
- 判定の線引きは同じなので、取り込みの前後で GR の `node test/engine.test.js`、VL の `node --test`(`examples.json` は1文字も変えない)が通るはず

## 0.2.0(2026-11-28)
QUEUE T12(VL の音高の計算をコアに置き換える)で足りなかったもの。日本式の音名は VL(調の名前)と HA(`singing.html` の `JA_KEY`)が使う。

- `pitch.js`: `formatPitch`・`formatPitchClass` の `style` に `'ja'` を足した。ハ・ニ・ホ・ヘ・ト・イ・ロ、変化記号は前に付ける(嬰ヘ・変ロ・重嬰ハ・重変ロ)。`formatPitch` のオクターヴは数字のまま(`'変ホ4'`)
- `key.js`: `formatKey(key, { style: 'ja' })` は「変ロ長調」「嬰ヘ短調」
- 既存の関数の入出力・判定は変わらない(足しただけ。版の決まりで MINOR)

アプリ側の移し方: 0.1.0 からはそのままコピーし直すだけでよい。

## 0.1.0(2026-11-28)
段階1(QUEUE T08)。`core/src/` に最初の3ファイル。読み込み順は `pitch.js` → `time.js` → `key.js`(key.js は前の2つを使う)。

- `pitch.js`: 綴りつき音高 `{step, alter}`(C4=28、alter −2〜+2)とオクターヴの無い音名 `{letter, alter}`
  - `parsePitch`・`formatPitch`(`ascii`・`unicode`・`german`)・`parsePitchClass`・`formatPitchClass`
  - `toMidi`(C4=60)・`fromMidi(midi, ctx)`(綴りは `ctx.tones` → `ctx.key` → `ctx.prefer` の順で決める)
  - `samePitchClass`(異名同音を同じとみなす)・`sameSpelling`(文字と変化記号。オクターヴは見ない。VL の `same` と同じ)
  - `interval`・`intervalName`(ja・en)・`parseInterval`・`transpose`(綴りを保つ)・`motion`
  - **`interval` と `motion` は GR(gradus-dojo `js/engine.js`)の `interval`・`motion` から移した**。音高の形を GR の `{s, a}` から `{step, alter}` に読み替えただけで、計算と戻り値(`{d, dn, q, semi, perfect, cons}`、`'none'|'oblique'|'contrary'|'similar'`)は同じ。重増・重減も GR と同じく `'A'`・`'d'`。`intervalName` の ja は GR の `ivName` と同じ文字列。GR との一致は `core/test/gr-parity.test.js` で全組み合わせを比べる
- `time.js`: 有理数 `[n, d]`(`frac`・`add`・`sub`・`mul`・`div`・`cmp`・`eq`・`toNumber` など)、拍子(`meter`・`barLength`)、小節(`barPosition`・`barOf`・`beatOf`・`barStart`。拍子の変化の列にも対応)
- `key.js`: 調 `{tonic, mode}`(`parseKey`・`formatKey`・`keySignature`・`scaleOf(key, form)`・`leadingTone`・`degreeOf`・`transposeKey`・`keyAt`)。短音階の形 `natural`・`harmonic`・`melodic` は呼ぶ側が選ぶ
- まだ無いもの: `time.js` の `splitToNotatable`・`validateBars`、`key.js` の `modeOfFinal`(PLAN.md)

アプリ側の移し方(T09、GR): GR の `{s, a}` は `{step: s, alter: a}` に読み替える。保存形式(文字列 `'D4'`)は変えない。

## 0.0.0(2026-11-28)
- 骨組みだけ。`src/`・`data/`・`test/` は空。課題集は `tasks/README.md`(書き方)だけ

## 取り込み済みのアプリ
版を上げたら、下のアプリの確認手順を全部走らせる。

| アプリ | 取り込んだ版 | 確認手順 |
|---|---|---|
| GR | 0.4.1 | node test/engine.test.js(判定の記録 test/baseline/ との照合を含む)と 1280/390px の画面。版を上げたら core/test/gr-rules-parity.test.js も |
| VL | 0.5.0 | node --test(voice-leading-dojo 直下。test/baseline/examples.json は変えない)と 1280/480px の画面。版を上げたら core/test/vl-rules-parity.test.js も |
| RH | 0.7.0 | node --test と python3 tools/smoke.py(reharm-dojo 直下)と 1280/480/390px の画面。全収録曲の全音の役割(`roleOf`)と各枠の判定を JSON にして前後で同じこと。版を上げたら core/test/rh-chord-parity.test.js と rh-role-parity.test.js も |
| AD | 0.6.0(`data/chord-qualities.json` だけ。Swift なのでコードは使わない) | scripts/test.sh(adlib-dojo 直下。ChordQualityTableTests が vendor/dojo-shared/core/data/ のコピーを読み、StandardLibraryReadingTests が収録20曲の読みを記録と比べる)。種類表を変えたらコピーし直し、Swift の書き写しも直す |
