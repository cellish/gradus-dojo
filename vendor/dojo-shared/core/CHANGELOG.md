# core の変更履歴

書法の部品(`DojoCore`)。版番号の上げ方は `../CLAUDE.md`。タグは `core-v<版>`(例 `core-v0.1.0`)。

## 0.16.0(2026-12-06)
QUEUE T125。コード名の表示に、maj7 の書き方を選ぶ選択肢を足した。**既定の文字列と判定は変わらない**(ほかのファイルは版の番号だけ)。
- `formatChord(c, { maj })`: `'maj'`(既定。今までの `Cmaj7`)・`'M'`・`'tri'`。`style: 'ascii'` と `dim` とは別に効く(`dim: 'circle'` と一緒に使える)。知らない値は RangeError
- `majSuffix(suffix, maj)`・`majName(name, maj)`: 表示の接尾辞・コード名の文字列の maj を書き換える(自分の表でコード名を書くアプリ向け)。`MAJS`(選べる値の一覧)
- 書き換えの規則は1つ: 先頭の `maj` を `M`・`△` に、`m(maj…)` は括弧を外して `mM…`・`m△…` に。種類表で maj の付く種類は3つ:

  | 種類 | maj(既定) | M | tri |
  |---|---|---|---|
  | maj7 | Cmaj7 | CM7 | C△7 |
  | maj9 | Cmaj9 | CM9 | C△9 |
  | mM7 | Cm(maj7) | CmM7 | Cm△7 |

  6・6(9)・add9 などは maj を含まないので変わらない。maj13 などは種類表に無い(足すときは同じ規則で書かれる)
- どの形ももとから種類表の別名にあるので、`parseChord` で読み直すと同じ和音(`CM7`・`C△7`・`Cm(M7)` も読める)。種類表は変えていない
- テスト `core/test/chord.test.js` に1件(全種類 × 根音 × 分数コード × dim の2つで、既定は今と同じ文字列、M・tri は3種類だけが変わり、読み直すと同じ。`majName` も同じ結果)

アプリ側の移し方: 変える所は無い。maj7 の書き方を選べるようにするアプリは `src/chord.js` をコピーし直し(ほかのファイルは版の番号だけ)、表示のときに `formatChord(c, { dim, maj: DojoUI.chordName.get().maj })` と書く(ui 0.10.0)。自分の表で名前を書くアプリは `majSuffix`・`majName` を通す。

## 0.15.0(2026-12-05)
QUEUE T106(D82)。コード名の表示に、dim・半減七を丸印で書く選択肢を足した。**既定の文字列と判定は変わらない**(ほかのファイルは版の番号だけ)。
- `formatChord(c, { dim: 'circle' })`: dim → `°`、dim7 → `°7`、m7b5 → `ø7`(`C♯°7/E`・`Bø7`・`E♭°`)。ほかの種類と `style: 'ascii'` は変わらない。`dim` の既定は `'text'`(今までの `Cdim`・`Cdim7`・`Cm7(♭5)`)。知らない値は RangeError
- 種類表 `data/chord-qualities.json`(と `.js`): dim・dim7・m7b5 に `displayCircle`(丸印の接尾辞)を足し、`_about` に D82 と欄の説明。丸印の形はもとから別名にあるので、`parseChord` で読み直すと同じ和音(保存の形と読める書き方は変わらない)
- テスト `core/test/chord.test.js` に1件(全種類 × 根音 × 分数コードで、既定は今と同じ文字列、丸印は3種類だけが変わり、読み直すと同じ)

アプリ側の移し方: 変える所は無い。丸印を選べるようにするアプリ(QUEUE T107)は `src/chord.js` と `data/chord-qualities.js` をコピーし直し、表示のときに `formatChord(c, { dim: DojoUI.chordName.get().dim })` と書く(ui 0.8.0)。AD は種類表をコピーし直す(`ChordQualityTableTests` が見ない欄が増えるだけ)。

## 0.14.0(2026-12-05)
QUEUE T89(A10 の部品。D61・D62・D64)。伴奏・リズムの型(dojo-pattern/1)から音の列を作る `playback.js` を足した。**判定は変わらない**(ほかのファイルは版の番号だけ)。設計と決定は `core/docs/PLAYBACK.md`。

- `playback.js`(新規。`pitch.js`・`chord.js` の後に読む): `checkPattern`(形を調べ、読めない形は場所と理由つきの例外)・`expandPattern(pattern, {segments, from})`(区間に打点を並べる)・`swingBeat(beat, {ratio, map})`(`offbeat`・`linear`)・`patternNotes(placed, {bpm, origin, swing, resolve})`(秒の音の列 `{t, midi, dur, vel, part}`)。打点の名札 `role` の意味は知らず、高さはアプリの `resolve` が返す(D61)
- `bassRoles(config)`: 名札 root・fifth・third・approach の標準の答え方(D61)。設定は `rootLow`・`slash`・`fifth`(`chord` なら `noFifth` も)・`fifthTop`・`noThird`・`approach`。**標準の値は QUEUE D75 で決めるので既定値を持たない**(足りなければ名前と説明を並べた例外)
- テスト `core/test/playback.test.js`(25件): 形と規則の1つずつ、RH の7スタイル(4/4・3/4、テンポ2つ、途中から、一部の範囲)が RH の今の規則(`core/test/helpers/rh-a10.js` に写した)と同じ音の列、RH・AD・PH の設定を `bassRoles` に渡すと今のルートと5度がそのまま出ること、隣に reharm-dojo があれば実物の `rangeEvents` との一致(全収録曲 × 7スタイル、259通り・31,788音)。型の値・規則をわざと崩すと落ちることも確かめた
- 試作 `tools/a10/proto.js` は、比べる関数 `compare` だけを残して core の関数を使うようにした。RH・PH・VO の比べ(T76)は core 0.14.0 でも全部一致(RH 31,788音・PH 964音・VO 13,024音)

アプリ側の移し方: 今は変える所は無い(使うのは RH・VO の載せ替え、QUEUE T91・T92)。使うアプリは `src/playback.js` をコピーして `chord.js` と種類表の後に読み込む。

## 0.13.0(2026-11-29)
QUEUE T48(D48。浄書の前準備)。楽譜データに**弱起**と**省ける休符**を足した。**判定は変わらない**(GR・VL・RH の parity テストを含む `node --test` が全部通る)。**弱起の無い楽譜の MusicXML の書き出しは前と同じ文字列**(見本14ファイルが1文字ずつ同じ。GR の調性版の全解答例と厳格版の例 128 通りを、GR の `toScore` から 0.12.0 と 0.13.0 で書き出して比べ、全部同じだった)。

- **弱起**(`time.js`): 拍子の列の最初の項目(か Meter 1つ)に `pickup: Dur`(0 < pickup < 1小節の長さ)。位置は今までどおり 0 以上で、曲の最初の音が 0。小節 0 は位置 0 から pickup までの短い小節で、小節 1 は位置 pickup から始まる。小節 0 の中の `pos`・`beat` は、完全な小節の後ろの部分として数える(4/4 で pickup = 1 なら位置 0 は4拍目。`columns` の `strong` は小節 1 の頭から)。拍子の変化の `from` は位置 0 からの実際の位置。`barPosition`・`barOf`・`beatOf`・`barStart`(小節 0 の頭は位置 0)・`splitToNotatable`・`validateBars` が対応。`pickup(meter)` を足した(弱起の長さか null)。形と理由は `engrave/docs/DESIGN.md` 6章(T49 で `core/docs/ENGRAVE.md` から移した)
- `score.js`: `createScore` が拍子の `pickup` を持つ。読めない弱起は `validate` の `meter`
- `musicxml.js`: 弱起の最初の小節を `<measure number="0" implicit="yes">` で書き(以後の小節は 1 から)、読むときは最初の小節の `implicit="yes"` を弱起として読む(長さは最初の声部のその小節の中身。2小節目以後の `implicit` は今までどおり対応外として warnings)。見本 `core/test/fixtures/musicxml/core-pickup.musicxml`(3/4 の4分音符1つの弱起)を足した
- **省ける休符**: Event の `marks` の `'optional'`(GR の第2・3類の頭の `optRest`。浄書で空のときに薄く描くための印)。形の検査は今までどおり通り、`columns` は印の無い休符と同じ。MusicXML には書かない(警告も出さない。読み戻すと普通の休符)
- 弱起の扱いをわざと壊す(pickup を無視する)と、弱起のテスト5件が落ちることを確かめた

アプリ側の移し方: 変える所は無い(弱起・省ける休符を使わない楽譜は今までと同じ)。GR は浄書の載せ替え(T48 の指示では QUEUE T50 と書かれていたが、T50 は GR の音の載せ替えになった。浄書の項目はまだ無い)のときに、`toScore` で空の `optRest` のスロットに `marks: ['optional']` を付け、`fromScore` は印を見なくてよい(類から `optRest` のスロットが分かるため)。RH は曲の Score への変換を作るときに、弱起 `pk` を `pickup: pk`、各音の `start` を `start + pk` にする。PH の `pickup` はそのまま `pickup` に。

## 0.12.0(2026-11-28)
QUEUE T34(D39)。**判定が変わる**: `third`(第3音が無い)を、掛留の拍頭では解決の音で見るようにした。tonal-2v を使うアプリ(GR の調性版)で、第4類の 4-3 などの掛留の拍頭に出ていた注意が消える。**GR(strict-2v)・VL(tonal-4v)の判定は変わらない**(parity テストが通る。どちらも `third` を使わない)。**足した例の期待値は作者が確認した**(`core/tasks/tonal-2v/CHECK.md` の先頭)。確認の後に `core-v0.12.0` のタグを付けた。

- `rules/harmonic.js`: 掛留の見分け方と解決の条件を `suspensionAt(view, ctx, v, c)` にまとめた(`susp`・`prep` と `third` が使う。公開もする)。`susp`・`prep` の判定は変わらない
- `third`: 拍頭の列に第3音が無くても、どれかの声部が掛留で、同じ和音(コード名が同じ)のうちに2度下行して解決し、解決の列で第3音が鳴っていれば(解決の音でも他の声部の音でも)出さない。指摘の位置は拍頭の列のまま。同じ和音のうちの解決の音が未入力なら保留する(出さない。作者の確認で直した)。解決しない・解決の前に和音が変わる、のときは今までどおり出す
- `core/tasks/tonal-2v/cases.json` に5例(4-3 は出ない、9-8 は出る、タイの無い拍頭は出る、解決の前に和音が変わると出る、解決が未入力なら出ない)。作者が確認した(`checked: true`)。CHECK.md の先頭に確認の結果を書いた
- 直した条件を4か所わざと壊す(和音の一致を見ない、解決の列の第3音を見ない、除外をやめる、タイを問わない、未入力を保留しない)と、それぞれ狙った例でテストが落ちることを確かめた

アプリ側の移し方: GR は `src/` と `data/rulesets/tonal-2v.js` をコピーし直す(ruleset の中身は変わらないが版をそろえる)。調性版の解答例(`test/tonal-solutions.json`)で `third` の指摘の一覧を取り込みの前後で比べ、作者に見せる(QUEUE T35)。`third` は「注意」なので合格の判定は変わらない。VL・RH・PH・AD は変える所が無い(取り込むなら `src/` をコピーし直すだけ)。

## 0.11.0(2026-11-28)
段階7a のコアの側(QUEUE T31、D33〜D38)。Gradus の調性版の規則と ruleset `tonal-2v` を足した。**GR(strict-2v)・VL(tonal-4v)の判定は変わらない**(parity テストが通る)。**規則ごとの期待値は作者が確認した**(`core/tasks/tonal-2v/CHECK.md`)。確認の後に `core-v0.11.0` のタグを付けた。

- 判定の入力 View(`score.js` の `columns`): 列に `pos`(小節の頭からの位置)・`strong`(拍頭か)、楽譜に調があれば `key`、和音があれば `chord`(その時点の和音の綴り。和音の無い所は `null`)。View に `key`(最初の調)と、`columns(score, { species })` で `species`(類)。和音・調の無い楽譜では今までと同じ(`pos`・`strong` だけが増える)
- `chord.js`: `chordSpelling(chord)` → `{ id, name, root, bass, tones, third, fifth, seventh, quality }`(綴りつき。種類表の `toneNames` の度数から文字を決める。B♭7 の第7音は A♭、E7(♯9) の ♯9 は F𝄪)。全種類 × 根音で音高クラスが `chordTones` と同じことを確かめた
- `rules.js`: View の `strong`・`species` の検査。文書に `chord` の `third`・`fifth`・`bass`・`name` を足した
- `rules/harmonic.js`: `chordTone`・`nct`(類ごとの非和声音の形。D35)・`susp`・`prep`(掛留を和音に読み替え)・`bassNote`(D34)・`sixFour`(D34)・`third`(D36 ②)・`ltOuter`(二声版。D36 ④)・`first`・`last`(調性版。D36 ⑤)・`outOfKey`(D37。旋律的短音階と、上げた6度・7度が和音の音と半音でぶつかる `clash`)。どれも和音の綴りと調を使い、無い列では何も出さない。構成音かは綴りで比べる
- `rules/motion.js`: `spacing`(組の間が `maxSteps` 度数を超える。既定 14 = 2オクターヴ)・`unison`(最初と最後を除く同度)。`overlap` の `compare` は `crossing` と同じ `'step'` も受ける(`'steps'` も残す)
- `data/rulesets/tonal-2v.json`(と `.js`): DESIGN 4.3 の表と D38 の段階・点数。声部は `S`・`B`、`params.minorForm: 'melodic'`(D37)。`spacing` は3オクターヴ(22度)を超えると注意(`maxSteps: 21`。D38 は2オクターヴだったが、作者の確認で広げた)。GR の旋律の規則(`repeat`・`sixth` など)は `app: true`(厳格版と同じ段階・点数、判定は GR のまま)
- 規則ごとの違反する例・しない例(66件): `core/tasks/tonal-2v/cases.json`。`core/test/tonal-2v.test.js` が楽譜データにして判定し、期待どおりかを確かめ、作者が確かめる一覧 `CHECK.md` を作る(DOJO_WRITE_FIXTURES=1 で作り直す)。コアが判定する規則は、どれも違反する例・しない例の両方を持つ。課題集の README の形(1件ごとの MusicXML と期待値の JSON)ではなく、この簡潔な形にした(作者が読み比べやすいため)
- 規則を4か所わざと壊す(第2類にカンビアータを許す、clash を出さない、終わりの近づき方を問わない、掛留の上行を許す)と、どれもテストが落ちることを確かめた
- **作者の確認**(CHECK.md の先頭の10項目): `spacing` を3オクターヴに広げた(課題のバスが低いので、2オクターヴを超えるのは普通の解答でもよく起きた)。二重刺繍は下から入る形(C→B→D→C)も認め、例を足した(実装はもとから両方の向きを認めていた)。ほかの8項目はそのまま。`cases.json` の `checked` は `true`。どちらの変更も、わざと壊すとテストが落ちることを確かめた

アプリ側の移し方: GR の調性版(T32)で取り込む。`src/`(`rules/harmonic.js`)・`data/chord-qualities.js`・`data/rulesets/tonal-2v.js` をコピーし、`chord.js`・`key.js` も読み込む(`columns` が和音と調を使う)。VL は判定が変わらないので、取り込むなら 0.10.0 の移し方のとおり。

## 0.10.0(2026-11-28)
VL の規則を4つコアへ移した(`overlap`・`augMel`・`seventh`・`ltDouble`)。**VL の判定は変わらない**(`core/test/vl-rules-parity.test.js` で、VL の記録 `examples.json` の全46解答 × 既定・全部 error が一致)。GR(strict-2v)の判定も変わらない。新しい規則と ruleset の変更があるので MINOR。

- `rules/motion.js`: `overlap`(声部の超越。VL の `check` から)。隣り合う列で、下の声部が前の列の上の声部より上へ(case `up`)、上の声部が前の列の下の声部より下へ(case `down`)。`params.pairs`(既定 `'adjacent'`)・`params.compare`(`'midi'` 既定 | `'steps'`)
- `rules/melodic.js`: `augMel`(関数 `melodicAug`。T18 で直した VL の `melodicAug` と同じ線引き)。増2度・増4度・増5度(複音程も単音程に直す)と、解決しない減5度(case `aug`・`dim`・`dimLast`。減5度の次が未入力なら保留)。同じ音名の半音の動きは当てない。`params.roles`(既定 `['answer']`)。文言の `{iv}` は音程の名前(日英。「増4度（1オクターヴ上）」)。VL の `parseExercise` のバスの知らせに使えるよう、判定だけの `augmentedMotion(a, b, c)` も公開した
- `rules/harmonic.js`(新。`pitch.js`・`key.js`・`rules.js` の後): 和音と調を使う規則
  - `seventh`(関数 `seventhResolution`): 和音の第7音を鳴らす声部が、和音の変わる所で2度下行しない(度数で1つ下、半音で1か2下)。`params.roles`(既定 `['answer']`)
  - `ltDouble`(関数 `leadingToneDouble`): 同じ列で2つ以上の声部が調の導音(短調は和声的短音階の導音)を鳴らす。`params.roles`(既定は全部の声部)・`params.requireComplete`(既定 true)
- `rules.js`: **判定の入力 View を広げた**(任意): `view.key`(Key)と `columns[i].key`(転調)、`columns[i].chord`(`{ id, root, tones, seventh }`。id は和音を区別する文字列、ほかは PitchClass)。無ければ `seventh`・`ltDouble` は何も出さない。形が違えば例外。文言の値に PitchClass も使える(`formatPitchClass` で書く)
- 4つの規則とも声部の数を決めていない(四声の VL にも、二声の Gradus の調性版にも使える。二声の例もテストにある)。ただし `overlap`・`seventh` は打鍵にかかわらず隣り合う列を比べる(四声体の和音の列の前提)。類別対位法の二声で拍ごとの列にするときの扱いは段階7a で決める
- `data/rulesets/tonal-4v`: `overlap`・`augMel`・`seventh`・`ltDouble` を `"app": true` からコアの判定に切り替えた(文言は VL の文そのまま)。VL の残りの `app` の規則: `chordTone`・`missingTone`・`missingFifth`・`spacing`・`ltOuter`・`ltInner`・`sameDir`
- `score.js` の `columns(score)` は、まだ `key`・`chord` を作らない(楽譜データの和音から和音の情報を作るのは段階7a)。`vl-rules-parity` は、VL の `parseExercise` が数字付き低音から求めた調と和音を View に入れて比べる
- 確かめたこと: VL の記録との一致(10規則。`overlap` 310・`augMel` 23・`seventh` 27・`ltDouble` 8 件の指摘を含む)、楽譜データ経由の View でも同じ判定。`core/test/rules.test.js` に4つの規則の違反する例・しない例(二声の例も)

アプリ側の移し方(VL。別の項目): `src/`(`src/rules/harmonic.js` を含む)と `data/rulesets/tonal-4v.js`・`.json` をコピーし、`index.html` と `js/theory.js` の `require` に `rules/harmonic.js` を足す。**VL の `check` も直す必要がある**: `CORE_RULES`(ruleset の `app` でない規則)に4つが入るので、`check` の中のこの4つの判定(`add('overlap' …)` など)を消し、`coreView` に `key: ex.key.core` と各列の `chord`(`{ id: ch.sig, root, tones, seventh }`。`vl-rules-parity.test.js` の `viewOf` と同じ)を足し、コアの指摘を今と同じ位置に並べる(`put` の鍵を足す)。そうしないと、同じ指摘が2回出るか、`check` が「並べられなかった」で例外になる。GR は `src/` をコピーし直すだけ(strict-2v は変わらない。`rules/harmonic.js` は読み込まなくてよい)。

## 0.9.2(2026-11-28)
D32(作者の決定)。MusicXML の数字付き低音の「+」の書き方と、数字を歌詞としても書く選択肢。**規則の判定は変わらない**。書き出しの既定の形が変わる(下)が、作者の指示で PATCH にした。

- `toMusicXML(score, opts)`:
  - **「+」は、調とバスから求めた実際の臨時記号で書くのを既定にした**(`opts.figurePlus: 'accidental'`)。外部の楽譜ソフトが `<prefix>plus</prefix>` を表示しないため(作者の MuseScore での確認)。読み方は VL の `parseFig` と同じ: 「+」の付いた音程(数字が無ければ3度)の音が調の導音の文字なら導音の変化(短調は和声的短音階の導音、長調は調号どおり)、ほかの文字なら調号から半音上げた変化。臨時記号はその音の実際の変化(♯・♮・♭・𝄪)。例: イ短調の E の上の `+` → ♯、`7/+` → 「7」と「♯」の2つの figure、ハ短調の G の上 → ♮、嬰ト短調の D♯ の上 → 𝄪、ニ長調の A の上 → ♯。調かバスが無ければ `plus` のまま書き、warnings に `figurePlus`
  - `opts.figurePlus: 'plus'`: 今までどおり `<prefix>plus</prefix>` で書く(道場のアプリどうしで「+」の形を保つとき)
  - `opts.figureLyrics: true`: 数字をバスの音の歌詞(`<lyric name="figures">`。数字1段ごとに1行、`number` は上の段から1・2…)としても書く(Sibelius など、`<figured-bass>` を読まないソフト用。既定は書かない)
- `fromMusicXML(text, opts)`: 臨時記号だけの数字(`#`・`n`・`b`・`x`)も「+」も読む。`opts.figurePlus: 'plus'` なら、上の読み方で導音などを上げる臨時記号を「+」に読み替える(既定は書かれたまま)。`<lyric name="figures">` は黙って読み飛ばす(ほかの歌詞は今までどおり `unsupported`)。重嬰(`double-sharp`・`sharp-sharp`)の prefix・suffix も読む
- **変わる書き出し**: 見本のうち `core-features`(ニ短調の `+`・`7/+` → ♯)と `vl-ex4-dense`(イ短調の `+`・`7/+` → ♯)。見本に `vl-ex4-dense-plus`(plus のまま)と `vl-ex4-dense-lyrics`(歌詞つき)を足した(16ファイル。どれも MusicXML 4.0 のスキーマの検証が通る)
- テスト: 調ごとの「+」の臨時記号(イ短調・ハ短調・嬰ト短調・ニ長調・変ロ長調)、plus のまま書く選択肢、読み戻し(書かれたまま・「+」に戻す)、調が無いとき、歌詞の選択肢(書く位置・行・読み飛ばし)。導音の扱いを外すとテストが落ちることを確かめた

アプリ側の移し方: GR は `src/` をコピーし直すだけ(数字付き低音を書き出していない)。VL が MusicXML を書き出すとき(段階7c)は、既定のままなら「+」が臨時記号になる。VL どうしで受け渡すなら `figurePlus: 'plus'` で書くか、読むときに `figurePlus: 'plus'` を渡す。

## 0.9.1(2026-11-28)
MusicXML の書き出しの音部記号を、声部の音域から選ぶようにした。**規則の判定と、ほかの関数の入出力は変わらない**(書き出す音部記号だけが変わる)。

- `score.js` に `autoClefs(score, partId, { ignoreExplicit })` → `[{ bar, clef }]` を足した。Part の `clef` があればそれだけを返す。無ければ、小節ごとにト音記号・ヘ音記号で要る加線の本数を数え(GR の `js/score.js` の `pickClef` と同じ数え方)、「加線の合計 + 切り替え1回につき3本」が最も少ない並びを選ぶ。1つの音部記号は4小節以上続ける(頻繁に変えない)。切り替えが無く両方の合計が同じなら、平均の音高が中央ハより下ならヘ音記号
- `musicxml.js` の書き出し: 音部記号は `autoClefs`(今までは平均の音高だけで、声部ごとに1つ)。変えるときは、その小節の頭の `<attributes>` に `<clef>` を書く
- `musicxml.js` の読み込み: ファイルの音部記号の並びが `autoClefs` で選ぶものと同じなら、Part に `clef` を持たせない(書き出すとまた同じに選ばれる)。違えば最初のものを `clef` にし、途中で変えていれば warnings に `clefChanges`(楽譜データは声部に1つしか持てない)。今までは途中の変更を `unsupported` にしていた。小節の途中の変更は、その小節の頭とみなす(`clefMidMeasure`)
- **変わる書き出し**: 見本のうち VL の7ファイル。アルトはヘ音記号(例題5は5小節目からト音記号)、例題1〜3のソプラノもヘ音記号(どちらも音域が中央ハのまわりより下にあるため)。GR の6ファイルと `core-features` は変わらない
- テスト: `autoClefs` の単体テスト、明示した `clef` が優先されること、途中で変えるときの書き出しと読み戻し。VL のアルトの音部記号が作者の見立て(dense の6曲と holes はヘ音記号、例題5の後半はト音記号)と合うこと。見本の14ファイルは MusicXML 4.0 のスキーマの検証が通る

アプリ側の移し方: GR は `src/` をコピーし直すだけ(今は MusicXML を書き出していないので、画面は変わらない)。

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
| GR | 0.15.0(gradus-dojo dev `953e5ed`、2026-12-05、T107) | node test/engine.test.js(判定の記録 test/baseline/ との照合を含む)と node test/tonal.test.js(調性版。課題集10題 × 第1〜5類の解答例 test/tonal-solutions.json が合格すること)と 1280/390px の画面。版を上げたら core/test/gr-rules-parity.test.js と tonal-2v.test.js も。楽譜データとの変換(`toScore`・`fromScore`)の往復と、楽譜データを通した記録の照合も engine.test.js にある |
| VL | 0.16.0(voice-leading-dojo dev `1541d6c`、2026-12-06、T125。`src/` の全部、`data/chord-qualities`、`data/rulesets/tonal-4v`) | node --test(voice-leading-dojo 直下。test/baseline/examples.json は変えない。`test/gradus.test.mjs` は Gradus の書き出しの読み込み)と 1280/480px の画面。版を上げたら core/test/vl-rules-parity.test.js も。0.10.0 から `overlap`・`augMel`・`seventh`・`ltDouble` もコアが判定する(`coreView` が調と和音を渡す)。段階7c から `musicxml.js`・`score.js`・`chord.js` で Gradus の MusicXML を読む |
| RH | 0.16.0(reharm-dojo dev `b83bd61`、2026-12-06、T125。`playback.js` も) | node --test と python3 tools/smoke.py(reharm-dojo 直下)と 1280/480/390px の画面。全収録曲の全音の役割(`roleOf`)と各枠の判定を JSON にして前後で同じこと。版を上げたら core/test/rh-chord-parity.test.js と rh-role-parity.test.js も。`playback.js` を変えたら reharm-dojo の `node tools/playback-compare.mjs --base <前の版>`(全曲×7スタイル×2調の音の列が同じ)と、dojo-shared の core/test/playback.test.js(実物の RH と一致) |
| PH | 0.16.0(phrasing-dojo dev `7bb7f39`、2026-12-06、T125。`src/pitch.js`・`src/chord.js`・`data/chord-qualities.js`) | python3 tools/test.py(phrasing-dojo 直下。Playwright と Chromium で全課題を日英で通し、「all good」と出れば合格)。種類表を変えたら、9th・sus など鳴らす4音が変わる課題がないかも見る |
| VO | 0.14.0(voicing-dojo dev、2026-12-05、T92。`src/pitch.js`・`src/chord.js`・`src/playback.js` だけ) | node --test(voicing-dojo 直下)と `node tools/accomp-compare.mjs --base <前の版>`(コース全段・スピードチャレンジ・じっくりモードの伴奏の音の列が前と同じ)。`playback.js` を変えたら dojo-shared の core/test/playback.test.js も |
| AD | 0.6.0(`data/chord-qualities.json` だけ。Swift なのでコードは使わない) | scripts/test.sh(adlib-dojo 直下。ChordQualityTableTests が vendor/dojo-shared/core/data/ のコピーを読み、StandardLibraryReadingTests が収録20曲の読みを記録と比べる)。種類表を変えたらコピーし直し、Swift の書き写しも直す |
