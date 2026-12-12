# ui の変更履歴

保存・言語・テーマの部品(`DojoUI`)。版番号の上げ方は `../CLAUDE.md`。タグは `ui-v<版>`(例 `ui-v0.1.0`)。

## 0.12.0(2026-12-10)
QUEUE T133(アドリブ道場の Web 版の鍵盤)。画面の鍵盤に音の役目の色を足した。今までの関数の形と動きは変わらない(使わなければ何も変わらない。各ファイルの `version` が 0.12.0 になる)。
- `src/keyboard.js`: `setTones({[midi]: 'guide' | 'chord' | 'scale'})`。鍵に `is-tone-guide`・`is-tone-chord`・`is-tone-scale` を付ける(空のオブジェクトで消す)。どの音にどの役目を付けるかはアプリが決める(AD: ガイドトーン 3・7、ほかのコードトーン、推奨スケールの音)
- `src/keyboard.css`: 3つの塗り(AD の Swift 版の色: ガイドトーンは濃い橙、コードトーンは薄い橙、スケール音は水色。白鍵・黒鍵それぞれ)。押した鍵の色とヒントの黄が上に来る。変数 `--kb-tone-guide`・`--kb-tone-chord`・`--kb-tone-scale` とそれぞれの `-black`
- 確かめ: `demo/keyboard.html` に「音の役目の色」(C7 を AD の形で)。押した鍵の紺とスケール音の水色の見分けは、Chromium のスクリーンショットで見た(QUEUE T133 の報告)

アプリ側の移し方: `src/` を写し直す。使うのは AD Web 版だけ。sw.js の `version` を上げる。

## 0.11.0(2026-12-06)
QUEUE T147。⚙の区分(`.dojo-sec`)を、見出しを押して開け閉めできる形を足した(使うかはアプリが選ぶ)。今までの関数の形と動きは変わらない(使わなければ何も変わらない。各ファイルの `version` が 0.11.0 になる)。
- `src/menu.js`: `DojoUI.menu.fold(scope, {key, open})`。各区分の見出し(`.dojo-head` か `<legend>`)の中身を `<button class="dojo-fold" aria-expanded>` に包み(文字と `data-en` はそのまま)、折りたたんだ区分は見出しだけを出す。ボタンなので Enter・Space で開け閉めできる。区分が2つより少ないポップは何もしない。何度呼んでもよい(折りたたみ済みの区分は触らない)。最初に開く区分は `open` に区分の id の配列(id は `data-fold`、なければ `id`、見出しの `data-en`、位置の順)。本人が開け閉めした結果は `key` の1つのキーに `{id: 1|0}` の JSON で書く(押したときだけ。`DojoUI.createValue` が読み込まれていれば。アプリごとの記憶)。`foldOpen(ids, saved, open)` は純粋な関数(本人の選びが先、なければ `open`)
- `src/menu.css`: 見出しのボタン `.dojo-fold`(右に ⌄ の印。折りたたむと › に向く。枠線で描き、どの OS でも同じ形)、折りたたんだ区分 `.is-folded`(見出し以外を隠す)。動きを減らす設定では印を回さない
- `src/chordname.js`: `section()` の区分に `data-fold="chordname"` を付けた(折りたたみの id)
- 確かめ: `test/menu.test.js` に2件(`foldOpen`、DOM の無い所で `fold` が何もしない)。ブラウザでの動き(開閉・`aria-expanded`・キーボード・記憶)は、ハモリ道場の「歌う」の⚙で確かめた(QUEUE T147)

アプリ側の移し方: `src/` を写し直す(`fonts/` は同じ)。⚙の中身を組み終えたあとに `DojoUI.menu.fold(pop, {key: 'dojo.<アプリ>.gearfold.v1', open: ['…']})`(`store.js` を先に読む)。区分に `data-fold="…"` を付けると id が言語に左右されない。sw.js の `version` を上げる。

## 0.10.0(2026-12-06)
QUEUE T125。コード名の設定に「maj7 の書き方」を足した。今までの関数の形と動きは変わらない(`get()` と通知に `maj` が増えるだけ。各ファイルの `version` が 0.10.0 になる)。
- `src/chordname.js`: 設定 `maj`(`'maj'` 既定 = Cmaj7・`'M'` = CM7・`'tri'` = C△7)。`get()`・`set({maj})`・`onChange` が持つ。保存は今までの JSON に、既定でないときだけ `"maj"` を足す(既定のままなら 0.9.0 と同じ文字列。0.9.0 の保存はそのまま読める)。`MAJS`・`DEFAULTS.maj`
- ⚙の欄 `section()` に3つ目の行「maj7 の書き方」(Cmaj7・CM7・C△7 のボタン)。maj7 の付く名前を出さないアプリは `section({maj: false})` で行を出さない
- △ の字形: `html()` は △ を `dojo-cn-maj` で包み(文字は残る)、`svg()` は読めたら組の字形を書く。案P は Leland Text のコード記号の三角(U+E873。大文字と同じ高さ)。案N・案L は Finale Jazz Text の ∆(U+2206)を 7 の高さで(Finale Jazz の U+E873 は 7 の半分ほどの高さしかなく、MuseJazz Text には三角が無い)。そのため案L は Finale Jazz Text も読む
- 名前を maj・M・△ のどれで書くかはアプリ(core 0.16.0 の `formatChord(c, {maj})`・`majName`)。この部品は書かれた文字を組むだけ
- 確かめ: `test/chordname.test.js` に2件(保存・通知・読めない値、△ の組み方)。見本 `overview/experiments/chord-font/maj.html`(3つの組 × 3つの書き方 × 大きさ4つと SVG)

アプリ側の移し方: `src/` を写し直す(`fonts/` は同じ)。コード名を書く所で `maj: DojoUI.chordName.get().maj` を core の `formatChord` に渡す(自分の表で書くアプリは `DojoCore.majName`・`majSuffix`)。`onChange` で描き直す所は、`maj` が変わったときも描き直す。sw.js の `version` を上げる。

## 0.9.0(2026-12-05)
QUEUE T107(アプリをコード名の部品に載せ替える)のために足した。今までの関数の形と動きは変わらない(各ファイルの `version` だけが 0.9.0 になる)。
- `src/chordname.js`: `svg(text, {font, ready})` → SVG の `<text class="dojo-cn">` の中に入れる `<tspan>` の列。SVG の中では CSS の `::before` が使えず、記号のフォント(Leland Text・Finale Jazz)には普通の ♭・♯ の字が無いので、記号は組の字形そのもの(SMuFL の私用の領域)を書く。°・ø の大きさ・位置と °7・ø7 の 7 は `chordname.css` と同じ値で、名前の終わりで高さが元に戻る。組のフォントが読めるまでは本物の ♭・♯・°・ø(HTML と同じ)。字形は読み上げで意味を持たないので、アプリは `<text>` に `aria-label` で文字列を付ける
- `onChange` は、選んでいる組のフォントが読み終わったときにも呼ぶ(SVG のコード名を字形で描き直すため)
- 確かめ: `test/chordname.test.js` に1件(読めるまでは文字のまま・組ごとの字形・高さが戻る・エスケープ)

アプリ側の移し方: `src/` を写し直す。SVG にコード名を描くアプリ(GR・VL・PH)は `<text class="dojo-cn" aria-label="…">` の中を `svg(name)` にし、`onChange` で描き直す。sw.js の `version` を上げる。

## 0.8.0(2026-12-05)
QUEUE T106(D81・D82)。コード名の見た目を全アプリでそろえる部品 `DojoUI.chordName` と、そのフォントを足した。今までの関数の形と動きは変わらない(各ファイルの `version` だけが 0.8.0 になる)。設計は `docs/DESIGN.md` 2.8、アプリのコード名の場所の一覧は `docs/chordname/APPS.md`。
- `src/chordname.js`: `html(text)`(♭・♯・°・ø を包み、°・ø の後の数字を上付きに。字はそのまま残る)・`render(el, text)`・設定 `init({key, env})`・`get()`・`set({font, dim})`・`onChange(fn)`(保存は1つの JSON `{font, dim}`、既定のままなら書かない)・⚙の欄 `section({doc, heading})`・`FONTS`・`DIMS`・`DEFAULTS`
- `src/chordname.css`: 3つの組(D81。`p` 既定 = Barlow Condensed + Leland Text のコード記号、`l` = MuseJazz Text、`n` = Finale Jazz Text + Finale Jazz)。近い祖先の `data-chord-font` で選ぶ。フォントが読めるまでは本物の ♭・♯ が出る(`<html data-cn-ready>`)。°・ø は `dim.html` の既定の値(大文字の 45%・下端 50%)を組ごとに測った大きさと高さ
- `fonts/`: 7つの woff2(約 244 KB。SIL OFL 1.1、手を加えていない)とライセンスの文、出どころ `fonts/SOURCES.md`。`THIRD_PARTY_NOTICES.md` に ui の表を足した
- 確かめ: `test/chordname.test.js`(5件)、確かめ用のページ `demo/chordname.html`(3つの組 × dim の2つ、大きさ4つ・譜表の枠・文の中・コピーした文字列)

アプリ側の移し方(QUEUE T107): `src/` と `fonts/` を写し、`chordname.css` と `chordname.js`(`menu.js`・`bind.js` の後)を読み込む。head で `DojoUI.chordName.init({key: 'dojo.<アプリ>.chordname.v1'})`。コード名の要素に `dojo-cn` を付けて中を `html()` で、文字列は `formatChord(c, {dim: get().dim})`。⚙に `section().el` を入れ、`onChange` で描き直す。sw.js の `shell` に使うフォントを足し、`version` を上げる。

## 0.7.0(2026-12-05)
QUEUE T113(⚙のボタンを全アプリで同じ大きさの絵にし、「設定」の文字を消す。作者の確認 2026-12-05)。今までの関数の形と動きは変わらない(各ファイルの `version` だけが 0.7.0 になる)。
- `src/menu.js`: `icon('gear')`(歯車の SVG。8つの歯と真ん中の穴。地球儀・◐ と同じく 16×16・`currentColor`・読み上げない)。`init()` は空の `<span class="dojo-ico" data-ico="gear">` にも入れる。読み込んだページでは、`init()` を待たずにページを読み終えた時点(`DOMContentLoaded`)でも入れる(起動に時間のかかるアプリで⚙が空のボタンに見えないように)
- `src/menu.css`: ⚙のボタンの決まり `.dojo-gear`。正方形で、1辺は `--dojo-gear-size`(既定 36px。アプリが上部のほかのボタンの高さを入れる)、歯車は `--dojo-gear-icon`(既定 20px)。余白は 0。アプリのボタンの class(`.btn.icon` など)と並べて付け、色・枠・角の丸みはアプリのボタンのまま
- 文字の「⚙」は OS とフォントで大きさ・形が変わる(13〜20px とまちまちだった)ので SVG にした。ボタンの横の「設定」の文字は書かない(`aria-label`・`title` の「設定」は残す)
- 確かめ: `test/menu.test.js` の `icon` に歯車を足した。`demo/` の6章の⚙を歯車に

アプリ側の移し方: `src/` を写し直す。⚙のボタンに `dojo-gear` を足し、中身を `<span class="dojo-ico" data-ico="gear"></span>` にする(「設定」の文字は消す)。`--dojo-gear-size` に上部のほかのボタンの高さを入れる。`DojoUI.menu.init()` を呼ばないボタンは `DojoUI.menu.icon('gear')` を入れる。sw.js の `version` を上げる。

## 0.6.0(2026-12-05)
QUEUE T103(ボイシング道場の入力と鍵盤の載せ替え)のために、押した鍵の色の既定を D84 の D(紺)にした。関数の形と動きは変わらない(各ファイルの `version` だけが 0.6.0 になる)。
- `src/keyboard.css`: 押した鍵の既定の色を水色・青(`#bfdbfe`・`#2563eb`・文字 `#1e3a8a`)から紺(白鍵 `#b9cde3`・黒鍵 `#2f5d8a`・文字 `#1d3a57`)に。`--kb-on`・`--kb-on-black`・`--kb-on-ink` を入れているアプリは変わらない
- `demo/keyboard.html`: ライトは D、ダークは明るめの紺(`#9dbbd9`・`#4f7fb0`)

アプリ側の移し方: `src/` を写し直す。鍵盤を使うアプリで押した色を変数で決めていないものは、紺になる(今は使っているアプリが無い)。sw.js の `version` を上げる。

## 0.5.0(2026-12-05)
QUEUE T108(⚙のメニューの中身の形をフレージング道場にそろえる。D83)。今までの関数の形と動きは変わらない(各ファイルの `version` だけが 0.5.0 になる)。
- `src/menu.css`: ⚙の中身の形。見出しつきの区分 `.dojo-sec`(2つ目からは上に線。区分が2つ以上のときに使う)、欄のラベル `.dojo-lbl` と印 `.dojo-ico`、並んだボタン `.dojo-seg`(フレージング道場の `.seg.lang` の形。選んだボタンは `aria-pressed="true"`(または `aria-selected`)でアクセント色に塗る)、`.dojo-row` の中の `<select>`。新しい変数 `--dojo-menu-accent-ink`(選んだボタンの文字の色。既定は `--dojo-menu-bg`)。ポップは中身の幅に合わせ(前はボタンの幅を元に縮んで折り返した)、画面の幅 − 24px で止まる。520px より狭い画面では欄がラベルの下に折り返す
- `src/menu.js`: `DojoUI.menu.choice({label, icon, options: [{v, label, lang}], kind, id, doc})` → `{row, label, control}`(選択肢が4つまでは `.dojo-seg` のボタン、5つからは `<select>`。`kind: 'seg' | 'select'` で決めてもよい。`control` はどちらも `DojoUI.bindChoice` でつなげる)・`kindOf(n, kind)`・`icon(name)`(`'globe'`・`'theme'` の SVG の文字列。`currentColor` で描き、読み上げない)。`init()` は空の `<span class="dojo-ico" data-ico="globe">` に SVG を入れる
- 印(D83): 言語は地球儀、テーマ(配色)は半分塗った丸 ◐。絵文字でなく SVG(どの OS でも同じ形)。言語の選択肢は文字のまま(日本語・EN)で、旗は使わない
- 確かめ: `test/menu.test.js` に4件(`kindOf`・`icon`・`choice` のボタンとプルダウン)。`demo/` の6章の⚙を区分(表示・音・ほか)・並んだボタン・印・プルダウン(再生テンポ)に

アプリ側の移し方: `src/` を写し直す。⚙の言語・テーマは `.dojo-row` に `.dojo-lbl`(`.dojo-ico` の印と文字)と `.dojo-seg`(3つまでならボタン)を置き、`DojoUI.bindChoice` でつなぐ(保存のキーと形はそのまま)。テーマが4つより多いアプリ(VO)は `<select>` のまま。アプリの `--dojo-menu-accent` の上で文字が読みにくいときは `--dojo-menu-accent-ink` を入れる。sw.js の `version` を上げる。

## 0.4.0(2026-12-05)
QUEUE T102(A9・B11 の部品。設計は `docs/INPUT.md`、決定は D70・D71・D74)。今までの関数の形と動きは変わらない(各ファイルの `version` だけが 0.4.0 になる)。使わないアプリは読み込まない。
- `src/input.js`: `DojoUI.input.create({pc, pcMap, ignore, octave, vel, autoRelease, trace, env})` → 入力の口。`press(midi, source, vel?, time?)`・`release(midi, source, time?)`(source ごとに数え、最初で `on`・最後で `off`。VO の `noteSources` と同じ列になることをテストで確かめた)・`onNote(fn)`(`{type, midi, vel, source, time}` を登録順にその場で呼ぶ。`time` は `event.timeStamp`)・`onPedal(fn)`・`held()`・`sounding()`(ペダルで残る音を含む)・`pedal()`・`setPedal(down)`・`octave(n?)`・`releaseAll()`(ウィンドウを離れた・隠れたときも自動で)・`traces()`(`trace: true` のとき、イベントから最初のリスナーまでの待ち)・`midi.supported`・`midi.enable({auto})`・`midi.disable()`・`midi.status()`(`unsupported`・`off`・`denied`・`no-device`・`ready` と入力の一覧)・`midi.onChange(fn)`・`dispose()`。MIDI は note on・off(vel 0 は off)と CC64、チャンネルは見ない。PC のキーは VO の A W S E D F T G Y H U J K O L(`e.code`)、リピート・修飾キー・入力欄・`ignore` は無視。既定は PC のキーを受けない(`pc: true` で受ける)
- `src/keyboard.js`: `DojoUI.keyboard.create(el, {from, to, rows, narrow, input, labels})` → 画面の鍵盤(D30)。`setRange`・`setRows`・`rows()`・`setHint(midis, {low})`・`setMarks({midi: 'good'|'bad'|'missing'})`(緑と ✓・赤と ✕・破線)・`setLabels`・`setDots`・`setBand({from, to, label})`・`keyRect`・`keyElement`・`dispose()`、並びの純粋な関数 `layout(from, to, rows)`。タッチ(`passive:false`・`elementFromPoint` でなぞる・`e.touches` の全部の指)とマウスは VO の作りをそのまま移した(pointer events ではない)。`input` を渡すと押した音を `input.press`・`release` に送り、`input` の on・off で鍵を光らせる(MIDI・PC のキーでも)。2段は真ん中の C で分け、上の段が高い
- `src/keyboard.css`: D30 の見た目(白鍵は手前の2隅だけ丸い、黒鍵は高さ 60%・幅 62%、押した鍵は明るく、下の縁が 3px → 1px に沈む、判定だけが赤・緑で ✓・✕ も出す)。色はアプリが `--kb-*` の変数に自分の色を入れる(押した鍵はアクセント色、赤・緑に見えない色に限る)。高さは `--kb-height`・`--kb-row-height`
- 確かめ: `test/input.test.js`(11件。INPUT.md 7章の項目)と `demo/keyboard.html`(MIDI の状態・押した音・ペダルで伸ばす例・1段/2段/自動・ヒント・判定の印・帯・点・文字・テーマ・遅れの計り)。Chromium でマウスでなぞる・PC のキー・ウィンドウを離れたら離す・2本の指(片方をなぞる・片方を離す)を確かめた

アプリ側の移し方: 使うアプリ(D74 の順で VO → GR)は `src/input.js`(と鍵盤を出すなら `keyboard.js`・`keyboard.css`)を読み込み、音を鳴らすリスナーを最初に `onNote` に登録する(INPUT.md 6章)。sw.js の `shell` に足して `version` を上げる。ほかのアプリは写し直すだけでよい(使わないファイルは読み込まない)。

## 0.3.0(2026-12-05)
QUEUE T79(配色の切り替えの置き場所を全アプリでそろえる。D68)のために足した。リハモ道場で作った⚙・⋯ のメニュー(T101)を部品にしたもの。今までの関数の形と動きは変わらない(各ファイルの `version` だけが 0.3.0 になる)。
- `src/menu.js`: `DojoUI.menu.init(scope)`(`.dojo-menu` の中の最初の `<button>` で、その中の `.dojo-pop` を開け閉めする。何度呼んでもよい)・`open(menu, {focus})`・`close(keep)`・`isOpen(menu)`。開くのは1つだけ(開いたメニューの中のメニューは外側を閉じない)、`.dojo-pop` の中を押しても閉じない、外を押すと閉じる、Esc でいちばん内側を閉じてボタンに戻る、キーボードで開くと中の最初の欄へ移る。ボタンの `aria-expanded` を合わせる。項目を選んで閉じたいときはアプリが `close()` を呼ぶ
- `src/menu.css`: 見た目(`.dojo-pop`・見出し `h3`・1行の欄 `.dojo-row`・項目 `.dojo-opt`)。色はアプリが `--dojo-menu-bg`・`-line`・`-ink`・`-sub`・`-soft`・`-accent` に自分の色を入れる。ボタンの見た目はアプリのボタンのまま
- 確かめ: `demo/` の6章(右上の⚙。中の配色・入れ子のメニュー・Esc・キーボード)。`test/menu.test.js`(DOM の無い所で読める)
- 版の番号: D70 で入力と鍵盤(`DojoUI.input`・`DojoUI.keyboard`)を ui 0.3.0 に足す予定だったが、こちらが先に 0.3.0 を使ったので、入力と鍵盤(T102)は 0.4.0 にする

アプリ側の移し方: `src/` を写し直す(`menu.js`・`menu.css` を使うアプリは読み込む)。配色の欄は、右上の⚙(`<span class="dojo-menu dojo-menu-right">`)の中に置き、`DojoUI.bindChoice` でつなぐ(保存のキーと形はそのまま)。sw.js を使うアプリは `shell` に足して `version` を上げる。

## 0.2.0(2026-12-02)
QUEUE T68(ハモリ道場の載せ替え)のために足した。今までの関数の形と動きは変わらない。
- `DojoUI.createValue({key, legacy, raw, parse, serialize, fallback})`: 1つのキーに1つの値(生の文字列・JSON の配列・オブジェクト)。値ごとのキーで保存するアプリ(HA・PH・VO)が、キーと保存の文字列を変えずに包むため(DESIGN 2.1.1)。`get`・`set`(すぐ書く)・`remove`・`onFail`・`from`
- `createStore` の `store.remove()`: キーを消し、データを既定の値に戻す
- テスト: `test/store.test.js` に5件

アプリ側の移し方: `src/` を写し直す。GR は何も変えなくてよい(sw.js の `version` を上げる)。

## 0.1.0(2026-12-02)
最初の版(QUEUE T66。設計は `docs/DESIGN.md`、決定は D52〜D56)。ファイルは別々に読めるので、アプリは使うものだけを読む(順番は自由)。
- **保存** `src/store.js`(土台は GR): `DojoUI.createStore({key, legacy, defaults, migrate, normalize, delay})` → `store`(`data`・`from`・`save()`(400 ms まとめて書く)・`saveNow()`・`onFail(fn)`(書けないとき一度だけ)・`replace(data, fromKey)`(読み込み)・`dispose()`)。ページを隠す・閉じるときに書き切る。古いキー(`legacy`)は読むだけで、書き換えず消さない(D25)。`DojoUI.readFirst(get, keys, migrate)`(純粋)、`DojoUI.keyName(app, content, n)`(新しいキーの名前 `dojo.<アプリ>.<中身>.v<番号>`、B8)
- **書き出しと読み込み** `DojoUI.backup`: `make({app, format, data, extra})`(GR の形 `{app, format, exported, data, …}`)・`read(text, app, {maxFormat})`(包みだけを確かめ、読めない理由を日英で返す)・`fileName(prefix)`・`save(name, text)`(ダウンロードが始まらないページのために、アプリはテキストも見せる)
- **言語** `src/i18n.js`(土台は HA の `prefs.js`): `DojoUI.i18n.init({key, langs, fallback, table})`・`tr(ja, en)` / `tr('キー')`(文言の表) / `tr(lang => …)`・`get`・`set`・`onChange`・`isEn`・`apply()`(`data-en`・`data-en-title` などを切り替える)・`appName({ja, en, manifest})`
- **テーマ** `src/theme.js`(土台は HA の `prefs.js`): `DojoUI.theme.init({key, themes, bg})`(head で呼ぶ。`<html data-theme>` と `theme-color`。アプリが足すテーマも持てる)・`set`・`get`・`list`・`onChange`(自動のときは OS の切り替えでも)・`isDark()`
- **選択の欄をつなぐ** `src/bind.js`: `DojoUI.bindChoice(el, {get, set, onChange, labels})`(`<select>` か `data-v` のボタン)
- **sw.js** `src/sw-template.js`(土台は GR の `sw.js`)と `src/pwa.js`: アプリの `sw.js` は `self.DOJO_SW = {app, version, shell, oldAudio}` を書いて `importScripts` で雛形を読む(DESIGN 2.4)。ページ・JS・CSS などはネットワーク優先で `cache: 'no-cache'`、音源のファイルは `<app>-audio` にキャッシュ優先、書体は裏で更新、消すのは自分のキャッシュだけ。`DojoUI.registerSW(path, {localhost})`(https だけ。`updateViaCache: 'none'`)・`swAllowed`
- 確かめ: `node --test`(`ui/test/`)。ブラウザは `demo/`(開き方は `demo/README.md`)

アプリ側の移し方(載せ替えは D56 の順、1つずつ。**保存のキーと形は変えない**、B8・D25):
- `ui/src/` を `vendor/dojo-shared/ui/src/` に写す(編集しない)。
- 保存: 1つの JSON のキー(GR の `gradus-v3`、VL の本体など)は `createStore({key: 今のキー, legacy: 今の古いキー, migrate, normalize})` にし、今の `normStore` などを `normalize` に渡す。値ごとのキー(HA・PH・VO)は、キーはそのままで、載せ替えのときに包み方を決める(DESIGN 4)。書き出しは `backup.make` に今の `app`・`format` を渡す(形は変わらない)。
- 言語・テーマ: head で `theme.init({key: 今のキー})`、本体の初めに `i18n.init({key: 今のキー})`(HA は `hd-lang`・`hd-theme`)。HA の `tr`・`onLang`・`onTheme` は `DojoUI.i18n.tr`・`i18n.onChange`・`theme.onChange` にする。切替の画面(HA の上部の帯など)はアプリに残し、`bindChoice` でつなぐ。
- sw.js: 今の sw.js を `self.DOJO_SW = {…}; importScripts('vendor/dojo-shared/ui/src/sw-template.js');` に置き換え、`version` は今の番号より大きくする。キャッシュの名前は `<app>-v<番号>`・`<app>-audio`・`<app>-fonts`(GR の `gradus-v31`・`gradus-audio`・`gradus-fonts` と同じ形なので、`app: 'gradus'` なら音源のキャッシュはそのまま使える)。`shell` に `vendor/dojo-shared/ui/src/sw-template.js` は書かなくてよい(worker が自分で持つ)。登録は `DojoUI.registerSW('sw.js')`。
- 第三者の素材は無い(THIRD_PARTY の書き写しは要らない)。

## 0.0.0(2026-11-28)
- 骨組みだけ。`src/` は空

## 取り込み済みのアプリ
版を上げたら、下のアプリの確認手順を全部走らせる。

| アプリ | 取り込んだ版 | 確認手順 |
|---|---|---|
| GR(gradus-dojo、dev `953e5ed`) | 0.9.0 | `node test/*.test.js`、`tools/storage-check.py`(前の版の保存データと文字列が同じか。`--old` で前の版でも開き直す)、ブラウザで配色の切り替え・保存して再読み込み・オフライン(T67)。0.3.0(T79): 右上の⚙(`DojoUI.menu`)の開け閉め・Esc・1280px と 390px のライトとダークの画面 0.5.0(T108): ⚙の中身(区分・並んだボタン・地球儀と ◐ の印)を 1280px と 390px のライトとダークで見る(`overview/experiments/menu/`)。 0.7.0(T113): ⚙ のボタンが歯車の絵(20px)で、上部のほかのボタンと同じ高さか、開け閉めできるかを 1280px と 390px のライトとダークで見る(`overview/experiments/menu/gear/`)。 0.9.0(T107): ⚙の「コード名」で字体3つと dim の書き方を切り替え、コード名が欄からはみ出さないかを 1280px と 390px で見る(`overview/experiments/chord-font/t107/`)。既定のままなら文字列・保存・書き出しが前と同じこと(storage-check)。 |
| HA(harmony-dojo、dev `be86d60`) | 0.11.0 | `tools/storage-check.py`(前の版 `c13f733` の保存と文字列が同じか、両ページ。`--old` で前の版でも開き直す)、ブラウザで3ページの言語(日英・manifest)・テーマ・オフライン、画素の比較(T68)。0.3.0(T79): 右上の⚙(`DojoUI.menu`)の開け閉め・Esc・1280px と 390px のライトとダークの画面 0.5.0(T108): ⚙の中身(区分・並んだボタン・地球儀と ◐ の印)を 1280px と 390px のライトとダークで見る(`overview/experiments/menu/`)。 0.7.0(T113): ⚙ のボタンが歯車の絵(20px)で、上部のほかのボタンと同じ高さか、開け閉めできるかを 1280px と 390px のライトとダークで見る(`overview/experiments/menu/gear/`)。 0.9.0(T107): ⚙の「コード名」で字体3つと dim の書き方を切り替え、コード名が欄からはみ出さないかを 1280px と 390px で見る(`overview/experiments/chord-font/t107/`)。既定のままなら文字列・保存・書き出しが前と同じこと(storage-check)。 0.10.0(T139): `section({maj: false})`(HA は maj7 を書かない)。0.11.0(T147): 歌うページの⚙で `menu.fold()`(開閉・`aria-expanded`・Space/Enter・開け閉めの記憶・言語を替えても閉じボタンが残ること、1280px と 390px。`storage-check` の「歌う」の失敗は、別の作業(調弦の対象の選択)が `drone-settings` に `inst`・`string`・`tunBy` を足したため。T147 の前の HEAD でも同じ) |
| VL(voice-leading-dojo、dev `1541d6c`) | 0.10.0 | `node --test`、`tools/storage-check.py`(前の版 `d705a48` の保存と文字列が同じか。`--old` で前の版と 7c より前の版でも開き直す)、ブラウザで配色(ダークで数字・ローマ数字・斜線)・保存して再読み込み・オフラインで開いて音が鳴る(T69)。0.3.0(T79): 右上の⚙(`DojoUI.menu`)の開け閉め・Esc・1280px と 390px のライトとダークの画面 0.5.0(T108): ⚙の中身(区分・並んだボタン・地球儀と ◐ の印)を 1280px と 390px のライトとダークで見る(`overview/experiments/menu/`)。 0.7.0(T113): ⚙ のボタンが歯車の絵(20px)で、上部のほかのボタンと同じ高さか、開け閉めできるかを 1280px と 390px のライトとダークで見る(`overview/experiments/menu/gear/`)。 0.9.0(T107): ⚙の「コード名」で字体3つと dim の書き方を切り替え、コード名が欄からはみ出さないかを 1280px と 390px で見る(`overview/experiments/chord-font/t107/`)。既定のままなら文字列・保存・書き出しが前と同じこと(storage-check)。 0.10.0(T125): ⚙の「コード名」の「maj7 の書き方」(Cmaj7・CM7・C△7)でコード名が変わり、3つの字体で △ が欄からはみ出さないかを 1280px と 390px で見る(`overview/experiments/chord-font/t125/`)。既定のままなら保存の文字列が前と同じこと(storage-check)。 |
| RH(reharm-dojo、dev `b83bd61`) | 0.10.0 | `node --test`、`tools/smoke.py`、`tools/storage-check.py`(前の版 `a78f9a0` の保存と `rehamo:*` の文字列が同じか。`--old` で前の版でも開き直す)、ブラウザで配色(楽譜の描き直し)・保存して再読み込み・オフラインで「全体を再生」(T70)。0.3.0(T79): 右上の⚙(`DojoUI.menu`)の開け閉め・Esc・1280px と 390px のライトとダークの画面 0.5.0(T108): ⚙の中身(区分・並んだボタン・地球儀と ◐ の印)を 1280px と 390px のライトとダークで見る(`overview/experiments/menu/`)。 0.7.0(T113): ⚙ のボタンが歯車の絵(20px)で、上部のほかのボタンと同じ高さか、開け閉めできるかを 1280px と 390px のライトとダークで見る(`overview/experiments/menu/gear/`)。 0.9.0(T107): ⚙の「コード名」で字体3つと dim の書き方を切り替え、コード名が欄からはみ出さないかを 1280px と 390px で見る(`overview/experiments/chord-font/t107/`)。既定のままなら文字列・保存・書き出しが前と同じこと(storage-check)。 0.10.0(T125): ⚙の「コード名」の「maj7 の書き方」(Cmaj7・CM7・C△7)でコード名が変わり、3つの字体で △ が欄からはみ出さないかを 1280px と 390px で見る(`overview/experiments/chord-font/t125/`)。既定のままなら保存の文字列が前と同じこと(storage-check)。 |
| VO(voicing-dojo、dev `1ae89de`) | 0.7.0 | `node --test`、`node tools/storage-check.mjs`(前の版 `389e7d1` の保存と文字列が同じか。コースの通しプレイを含む。`--old` で前の版でも開き直す)、ブラウザで6つのテーマ(前の版と画素の比較)・オフラインで弾いた音(T71)。テーマは `chord_master_prefs_v1` の `theme` を読むだけの窓口で `theme.init` に渡している。0.3.0(T79): 右上の⚙(`DojoUI.menu`)の開け閉め・Esc・1280px と 390px のライトとダークの画面 0.5.0(T108): ⚙の中身(区分・並んだボタン・地球儀と ◐ の印)を 1280px と 390px のライトとダークで見る(`overview/experiments/menu/`)。 0.6.0(T103): 入力と画面の鍵盤を `DojoUI.input`・`DojoUI.keyboard` に。`node --test`・`node tools/audiolog-dump.mjs`(通しプレイの予約した音の列を前の版と比べる)・`node tools/accomp-compare.mjs --base <前の版>`、6つのテーマ×(1280px 1段・390px 2段・390px 1段)の鍵盤を前の版と画素の比較(違ってよいのは押した鍵の色と下の縁だけ。`overview/experiments/vo-kb/`) 0.7.0(T113): ⚙ のボタンが歯車の絵(20px)で、上部のほかのボタンと同じ高さか、開け閉めできるかを 1280px と 390px のライトとダークで見る(`overview/experiments/menu/gear/`)。 |
| PH(phrasing-dojo、dev `7bb7f39`) | 0.10.0 | `python3 tools/test.py`(全課題を日英で)、`tools/storage-check.py`(前の版 `383c18d` の保存と文字列が同じか。`--old` で前の版でも開き直す)、ブラウザでテーマ(前の版と画素の比較・ホストの `data-theme`)・日英と manifest・オフラインで鳴る(T73)。テーマは `phrasing-theme` を読むだけの窓口で `theme.init` に渡し、`'auto'` はアプリが書く。言語はブラウザの先頭の言語だけを `env.navigator` で渡す。0.3.0(T79): 右上の⚙(`DojoUI.menu`)の開け閉め・Esc・1280px と 390px のライトとダークの画面 0.5.0(T108): ⚙の中身(区分・並んだボタン・地球儀と ◐ の印)を 1280px と 390px のライトとダークで見る(`overview/experiments/menu/`)。 0.7.0(T113): ⚙ のボタンが歯車の絵(20px)で、上部のほかのボタンと同じ高さか、開け閉めできるかを 1280px と 390px のライトとダークで見る(`overview/experiments/menu/gear/`)。 0.9.0(T107): ⚙の「コード名」で字体3つと dim の書き方を切り替え、コード名が欄からはみ出さないかを 1280px と 390px で見る(`overview/experiments/chord-font/t107/`)。既定のままなら文字列・保存・書き出しが前と同じこと(storage-check)。 0.10.0(T125): ⚙の「コード名」の「maj7 の書き方」(Cmaj7・CM7・C△7)でコード名が変わり、3つの字体で △ が欄からはみ出さないかを 1280px と 390px で見る(`overview/experiments/chord-font/t125/`)。既定のままなら保存の文字列が前と同じこと(storage-check)。 |
| RY(rhythm-dojo、dev `919b128`) | 0.7.0 | `tools/storage-check.py`(前の版 `f8ec94c` の保存と文字列が同じか。作った打鍵で `finish()` した結果を含む。`--old` で前の版でも開き直す)、ブラウザで配色(ライトは前の版と画素の比較、ダークは目で)・結果のグラフの描き直し・オフラインで鳴る(T74)。0.3.0(T79): 右上の⚙(`DojoUI.menu`)の開け閉め・Esc・1280px と 390px のライトとダークの画面 0.5.0(T108): ⚙の中身(区分・並んだボタン・地球儀と ◐ の印)を 1280px と 390px のライトとダークで見る(`overview/experiments/menu/`)。 0.7.0(T113): ⚙ のボタンが歯車の絵(20px)で、上部のほかのボタンと同じ高さか、開け閉めできるかを 1280px と 390px のライトとダークで見る(`overview/experiments/menu/gear/`)。 |
| AD Web 版(adlib-dojo-web、dev `855726a`。T131・T133) | 0.12.0(2026-12-10。`input`・`keyboard` と `setTones` を使う。前は 0.10.0(T131、写しただけ)) | `node --test test/`(`test/live.test.js`: 鳴らすのが最初のリスナー・ペダル・遅れの計り)。ブラウザ(http://localhost)の確かめ用の画面で、パソコンのキー・画面の鍵盤で弾いて鳴る・鍵が光る、鍵盤の和音の色(ガイドトーン・コードトーン・スケール音)と次のコードの点が再生に合わせて変わる、左手の帯、1280px・390px(2段)で横にはみ出さない、コンソールのエラー無し。包んだアプリ(`docs/SHELL.md`)で仮想 MIDI の6音が届く |
