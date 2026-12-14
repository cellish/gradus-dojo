# Gradus 対位法ドリル — 作業の手引き

フックス『Gradus ad Parnassum』(1725)の類別対位法(第1〜5類・2声)を練習するブラウザアプリ。
利用者は日本語話者(大学で教える音楽家)で、画面の文言はすべて日本語。

- リポジトリ: `cellish/gradus-dojo`。配布: Claude上のページ(Artifact、非公開)。リポジトリ直下はそのまま PWA として配信できる作りだが、GitHub Pages での web 公開は内容をもう少し作ってから(利用者の判断)。
- ビルドなし。`index.html` を配信すれば動く。フレームワークも npm 依存もない。
- 現状は `STATUS.md`、未完了の作業は `PLAN.md`、設計の決定は `docs/DESIGN.md`。**計画にない機能は足さない。**

## 作業の決まり

- `PLAN.md` の「作業」を上から順に進める。新しい機能は、`PLAN.md` に仕様と受け入れ条件を書いてから作る。1項目=1コミット。
- 仕様で迷ったら、推測で進めず、`PLAN.md` の「未決」に質問を書いて次へ進む。
- 理論にかかわる判断(規則の内容、判定の線引き、文言が述べる理論)を計画から変えない。変えたほうがよいと思ったら「未決」に書く。

## 文書の決まり

- 役割分担は親フォルダの `DOCS-POLICY.md`。`STATUS.md`(現状・上書き)、`PLAN.md`(未完了の全件)、`docs/DESIGN.md`(設計の決定・理由つき。設計が変わったときだけ更新)。
- 同じ内容を複数の文書に書かない。ほかに計画の文書を作らない。進み具合の記録は git に任せる。

## 確かめ方(コミットの前に必ず)

```
node test/engine.test.js        # 計算部のテスト(約35秒。判定の記録 test/baseline/ との照合を含む)
node test/tonal.test.js         # 調性版(js/tonal.js)のテスト
node test/exchange.test.js      # MusicXML の書き出し・読み込み(js/exchange.js)のテスト
node test/playback.test.js      # 再生する音の列(js/playback.js)と、DojoAudio の予約の部品に通したときの時刻
uv run python overview/tools/serve.py   # 別ターミナルで music-dojo/ に移って実行(キャッシュさせない)。http://localhost:8123/gradus-dojo/ をブラウザで開いて確かめる
```

- テストが通らないコミットは作らない。
- `test/baseline/record.json` は、乱数の種と時計を固定した判定・解答探索・出題・ドリルの記録。判定を意図して変えたときだけ `node test/baseline/generate.js` で作り直す(作り直したことをコミットに書く)。
- `js/engine.js` を変えたら、テストを足す(規則を足したら「違反する例」と「違反しない例」の両方)。
- 見た目を変えたら、幅 1280px と 390px、ライト/ダークでスクリーンショットを撮って自分の目で確かめる(Playwright が使えれば `uv run --with playwright python tools/shot.py`、なければ手で)。
- Playwright が使えない環境では、その旨を実装メモに書く。

## ファイル構成

スクリプトは `<script src>` で順に読み込む普通のスクリプトで、モジュール(import/export)ではない。
`index.html` の読み込み順が依存関係: 書法コア(`vendor/dojo-shared/core/` の `src/pitch.js` → `src/time.js` → `src/key.js` → `src/chord.js` → `data/chord-qualities.js` → `src/score.js` → `src/rules.js` → `src/rules/motion.js` → `src/rules/melodic.js` → `src/rules/harmonic.js` → `src/musicxml.js` → `data/rulesets/strict-2v.js` → `data/rulesets/tonal-2v.js`) → 浄書の部品(`vendor/dojo-shared/engrave/` の `vendor/vexflow-bravura.js` → `src/geo.js` → `src/engrave.js`) → `js/engine.js` → `js/tonal.js` → `js/exchange.js` → `js/drills.js` → `js/lessons.js` → `js/score.js` → `js/playback.js` → 音源(`vendor/dojo-shared/audio/` の `src/schedule.js` → `src/osc.js` → `src/audio.js`。`src/worklet.js` は音源が読む) → UI 基盤(`vendor/dojo-shared/ui/` の `src/i18n.js` → `src/bind.js` → `src/store.js` → `src/menu.js` → `src/pwa.js` → `src/input.js`) → `js/app.js`。`vendor/dojo-shared/ui/src/theme.js` だけは `<head>` で読み、その場でテーマを決める(ちらつかないように)。

| ファイル | 中身 |
|---|---|
| `js/engine.js` | **純粋な計算部**。音程 `interval`・`vInfo`、判定 `analyze`、楽譜データとの変換 `toScore`・`fromScore`、採点 `grade`、判定の基準 `RULE_LV`・`PRESETS`、解答探索 `solve`/`solveFor`、定旋律の規則 `cfIssues`・生成 `genCF`・入力 `parseCF`、復習問題 `makeQuestion`、データ(`FUX`・`MODES`・`SPECIES`・`PATTERNS`・`RULES`・`INJECT`・`POINTS`)。`globalThis.GE` に公開し、Node では `module.exports`。 |
| `js/tonal.js` | **調性版の純粋な計算部**(段階7a)。課題(`docs/DESIGN.md` 4.2): 進行 `PROGS`(長調形・短調形)× 調 → `makeTask`(id は `進行:調`。今までの id は `LEGACY` で読み替え)、選び方からの `pickTask`(ランダムを含む)、代表の10題 `TASKS`、課題 ⇔ 楽譜データ(`toScore`・`taskFromScore`。声部 `S`・`B`、調・和音つき)、判定 `analyze(ctx, task)`(声部対・和音の規則はコアの `judge` と ruleset `tonal-2v`、旋律の規則(ruleset の `app`)は厳格版の `analyze` の指摘をそのまま使う)と採点 `grade`(点数は `tonal-2v`)、音の役割の印(`dis`: R・3・5・7 / 経・刺・カ・二・掛・非)。`globalThis.GT`、Node では `module.exports`。 |
| `js/exchange.js` | **MusicXML の受け渡し**(純粋。DESIGN 4.5)。`exportAnswer`(MusicXML と課題の情報の JSON `.gradus.json`)・`importAnswer`(課題の情報があれば類・版をそこから、無ければ `fromScore` の `candidates` が2つ以上なら `needChoice` を返す)。`globalThis.GX`。Worker では読み込まない。 |
| `js/drills.js` | ドリルの出題(純粋)。`GD.make(id)`、`DRILLS`。判定は engine をそのまま使い、規則を二重に書かない。 |
| `js/lessons.js` | 「学ぶ」タブの教材(純粋)。`GL.LESSONS`(解説・模範例・悪い例・誘導付き課題)、`build`(譜例を組み立てる)。模範例の出典と書き起こしは `docs/FUX-EXAMPLES.md`。 |
| `js/worker.js` | `engine.js`・`drills.js` を読み込み、重い計算(solve・genCF・question・cfSolvable・drill)を別スレッドで行う。 |
| `js/score.js` | 浄書の部品 `DojoEngrave` への受け渡し(段階6、T52)。`GScore.engrave(score, o)` が、楽譜データ(`toScore`。抜粋は `snippetScore`)に GR の音部記号(`pickClef`。D50)を書き、GR の描き方の opts で `DojoEngrave.engrave` を呼んで、SVG の中身・`geo` と、重ね描きがよく使う値(`slotX`・`slotL/R`(`cells`)・`cfX`・段 `cp`・`cf` など)を返す。 |
| `js/playback.js` | 再生する音の列(純粋)。`GP.piece`(練習の全体・ドリルと「学ぶ」の抜粋。再生位置の印 `marks` と終わり `end` も)・`dyad`(1音)・`cols`(指摘の位置を順に)が `DojoAudio` の形 `{t, midi, dur, part}`(秒。パート `cf`・`cp`)を返す。 |
| `js/app.js` | 画面・操作・保存(localStorage)・音(`DojoAudio` の player に `GP` の列を渡す)・MIDI。`state`、`render`、各パネルの描画、イベント。版(`state.edition`: `strict`|`tonal`)で、判定 `judgeNow`(engine / tonal の `analyze`)・下書き `drafts()`・記録 `hist()`・集計 `stats()` を切り替える。調性版は「練習」「記録」だけ。版は URL の `?ed=tonal`・`#ed=tonal` でも選べる。 |
| `css/app.css` | 見た目。色はすべて `:root` のトークン(ライト)と `prefers-color-scheme: dark` / `[data-theme]` の上書き。 |
| `vendor/` | 共有部品のコピー(下の4行)と、VexFlow・Bravura・Academico のライセンス文(VexFlow 本体は `vendor/dojo-shared/engrave/vendor/` に移った)。 |
| `vendor/dojo-shared/core/` | 道場シリーズの書法コアのコピー(下の「書法コア」)。**編集しない。** 読み込むのは `src/` の全部・`data/chord-qualities.js`・`data/rulesets/strict-2v.js`・`tonal-2v.js`(Worker は厳格版の計算だけなので `harmonic.js`・`musicxml.js`・`tonal-2v.js` を読まない)。 |
| `vendor/dojo-shared/audio/` | 道場シリーズの共通の音源 `DojoAudio` のコピー(下の「音源」)。**編集しない。** |
| `vendor/dojo-shared/ui/` | 道場シリーズの UI 基盤 `DojoUI` のコピー(下の「UI 基盤」)。**編集しない。** |
| `vendor/dojo-shared/engrave/` | 道場シリーズの浄書の部品 `DojoEngrave` のコピー(VexFlow を `vendor/` に含む)。**編集しない。** 直すときは dojo-shared で直して版を上げ、写し直す。写し直したら dojo-shared の `engrave/tools/parity/` の GR の比較と、前後のスクリーンショットの比較(`overview/tools/pixdiff.py`)を走らせる。 |
| `THIRD_PARTY_NOTICES.md` | 同梱・利用している他者の著作物。ライブラリやフォントを足したらここにも書く。 |
| `test/engine.test.js` | 計算部のテスト。`node test/engine.test.js`。 |
| `test/exchange.test.js` | MusicXML の書き出し・読み込みのテスト。`node test/exchange.test.js`。 |
| `test/playback.test.js` | 再生する音の列のテスト。`node test/playback.test.js`。 |
| `test/tonal.test.js` | 調性版のテスト。`node test/tonal.test.js`。`test/tonal-solutions.json`(課題 × 第1〜5類の「誤り」なしの解答例。`node tools/tonal-solve.js > test/tonal-solutions.json` で作る。約3分)を判定し直す。 |
| `docs/legacy/gradus-v5.html` | 分割前の1ファイル版(v5)。参照用。編集しない。 |
| `STATUS.md`・`PLAN.md` | 現状のスナップショット / 未完了の作業と未決の全件。 |
| `docs/` | `DESIGN.md`(設計の決定)、`FUX-EXAMPLES.md`(模範例の書き起こし)、`INVENTORY.md`(部品の棚卸し)。アプリからはリンクしない。 |
| `sw.js`・`manifest.webmanifest`・`icons/` | PWA。`sw.js` は設定(`self.DOJO_SW`)だけで、中身は UI 基盤の雛形(`importScripts`)。同じサイトのファイルはネットワーク優先(オフライン時だけキャッシュ。音源の `assets/` だけは別のキャッシュにキャッシュ優先。下の「音源」)。アプリのファイルを変えたら `sw.js` の `version` を上げ、新しいファイルは `shell` に足す。 |
| `tools/midi-check.py` | MIDI の入力の比較(偽の Web MIDI で同じ音を送り、書かれる音・鳴る音・保存と、イベントから鳴らすまでの待ちを記録する。2つの版の出力を比べる)。 |
| `tools/storage-check.py` | 保存の比較(UI 基盤に載せ替える前の版 `dc75707` が作った保存データ `test/fixtures/storage/` と、読み込み・書き出し・保存の文字列が同じか。`--old` で前の版でも開き直す)。公開中の main(v1.0.0)が作った保存 `test/fixtures/storage-main/`(`--make-main main の写し` で作る)を今の版が読めることも見る(D25)。保存にかかわる所を変えたら走らせる。 |
| `tools/shot.py` | スクリーンショット(1280/390px、ライト/ダーク)。 |
| `LICENSE` | 著作権表示(All rights reserved)。 |

## 設計の要点(壊しやすい所)

**1. engine.js は DOM・localStorage・state に触れない。**
ブラウザ本体・Worker・Node のどこでも同じに動くこと。画面の都合(色、座標)は app.js と score.js に置く。

**2. 音の表現は `{s, a}`。**
`s` = オクターヴ×7 + 音名番号(C=0 … B=6)、`a` = 臨時記号(−1/0/+1)。C4 = 28。`midi(n)` で MIDI 番号、`nameOf(n)` で「F♯4」、`noteStr(n)` で保存用の「F#4」。
`N`・`midi`・`interval`・`motion` は書法コアの関数を呼ぶ薄い包み(`{s, a}` ⇔ コアの `{step, alter}`)。`N` が読むのは今までどおり `[A-G][#b]?数字` だけ。
音程は**綴りで**判定する(`interval` が `{d, dn, q, perfect, cons}` を返す。`d` は度数−1、`q` は P/M/m/A/d)。MIDI 番号の差で代用しない(増4度と減5度を区別するため)。

**3. 対旋律は「スロット」の並び。**
`buildSlots(sp, n, rhythm, ties)` が `{i, m, b, dur, rest, optRest, tiedFrom, tieTo}` の配列を作る(`m` 小節、`b` 拍(0〜3)、`dur` 拍数)。
値は `cp["m:b"]`(`skey(slot)`)に保存し、`valsOf(S, cp)` で各スロットの音に展開する。タイで続く側(`tiedFrom != null`)は編集不可で、値は元のスロットから引く。
判定 `analyze(ctx)` の `ctx` は `{sp, cf, above, slots, vals, rhythm, ties, levels?}`。`levels`(`{規則id: 'err'|'warn'|'off'}`)は判定の基準で、指摘の段階を置き換えるだけで線引きは変えない。解答探索・復習・ドリル・「学ぶ」には渡さない(常にフックス厳格)。

**4. 判定結果の形。**
`issues[]` の各要素は `{id, lv:'err'|'warn', cols:[slot index…], t:見出し, x:説明}`。声部対の規則(交差・平行・反行・隠伏・大きな跳躍・音域)は書法コアの `judge`(ruleset `strict-2v`)が判定し、`analyze` がこの形に戻して、今までと同じ位置に並べる(下の「書法コア」)。規則 id はコアと同じ(段階3a で `antiparallel`→`contrary`、`leapBig`→`leap`、`range`→`ambitus` に改めた)。`id` は `RULES` のキーで、復習の集計と出題(`INJECT`)がこれに依存する。**新しい規則は `RULES` に名前を足し、`INJECT` に出題できる類を書く。**
`err` は規則違反、`warn` は注意(様式上の推奨)。採点は `grade(r, ctx)`(授業用の罰点表: 規則ごとに3・2・1点、`POINTS`。3度・6度の連続は累進、完全協和の使いすぎは全体減点)。合格 = 書き終えていて `err` が0。

**5. 保存。**
localStorage キー `gradus-v3`、構造 `{drafts, prefs, history, stats, cfs, cfSeq, drillStats}`(`prefs` に判定の基準 `levels`・拡大率 `zoom` も入る)。読み書きは UI 基盤の `DojoUI.createStore`(T67。`mainStore`・`tonalStore`。`store`・`tstore` はアプリのデータのままで、`persist()` のたびに渡す)。`gradus-v3` が無ければ `gradus-v2` を読み、規則 id を新しいものに直して(`migrateIds`。`readStore` と同じ結果)、`gradus-v3` に書く。**`gradus-v2` は書き換えず消さない**(古い版に戻しても設定が残るように。D25)。書き出した記録(`format` 3)の読み込みも `migrateIds` を通す(format 2 以前は旧 id)。旧 `gradus-drafts-v1` は読み込み時に移行。**構造を変えるときは移行処理を書き、書き出し/読み込み(`exportJSON`・`importFrom`)も合わせる。**
**調性版**(段階7a)の下書き・記録・判定の基準は別のキー `gradus-tonal-v1`(`{drafts, prefs:{sp, task, levels}, history, stats}`。下書きの鍵は `類-課題id`)に置き、`gradus-v3` の構造は変えない(版の選択 `prefs.edition` だけを足した。古い版は読まない)。`gradus-tonal-v1` は調性版を使うまで作らない。書き出した記録は `tonal` に調性版の記録を入れる(`format` 3 のまま)。調性版の記録が無い記録を読み込んだときは、今の調性版の記録を残す。
保存のたびに `persist()`(書き込みは400msにまとめ、ページを閉じるときに書き切る。どちらも `createStore` がする。すぐ書く必要があるときは `persistNow()`)。書き出しは `DojoUI.backup.make`(形は前と同じ)。テーマの選択は別のキー `dojo.gradus.theme.v1`(`DojoUI.theme`。新しいキーなので命名の決まりに従う、B8)。保存を変えたら `tools/storage-check.py` も走らせる。保存データ・読み込んだデータは `normStore()` が1項目ずつ検査するので、項目を足したらそこにも検査を足す。`state` の変更で Undo に残すものは `commit(snapshot)` を通す。

**6. 重い計算は Worker。**
`task(type, args, chan)` が Promise を返す(`solve`・`genCF`・`question`・`cfSolvable`・`drill`)。`chan`(`'drill'`・`'review'`)を付けると、同じ `chan` の古い依頼は Worker ごと打ち切られ、reject される(呼ぶ側は try/catch で受ける)。Worker が作れない環境では本体スレッドで同じ関数を実行する。新しい重い処理は `worker.js` の `TASKS` と `app.js` の `runLocal` の両方に足す。

**7. 楽譜。**
音符・臨時記号・休符・タイ・音部記号は浄書の部品 `DojoEngrave`(VexFlow)が置く(`js/score.js` が受け渡す)。選択枠、誤り/注意の色、音程と進行の行、平行線、最高音の印、候補の点、解答例の重ね表示は、`engrave` の返す座標(各音の x、枠の左右 `DojoEngrave.cells`、段の第5線の y と音 `yOf`・`stepAt`)から app.js が描く。
`.vfw text{font-family:Bravura,Academico}` は必須(これがないと符頭が文字化けする)。
楽譜が横にはみ出すときは、画面の幅にかかわらず小節の縮小図を出し、選んだ音を追う(`staffOverflows`)。再生中は楽譜を描き直さず、再生位置の枠 `#playMark` だけを `markPlaying` で動かす。
VexFlow が使えないときは手描き表示(`drawStaffLegacy`)に切り替わる。この経路は壊さない範囲で放置してよい(新機能で対応しなくてよい)。

**8. 著作権。**
オープンソースのライセンスは付けない(`LICENSE`: All rights reserved、著作権者 jun)。ライブラリ・フォント・素材を足したら `THIRD_PARTY_NOTICES.md` と画面下の表示に書く。収める譜例は、保護期間の終わった出典(フックス1725年原典など)から書き起こしたものか、このアプリの解答例だけ。

**9. Claude上のページでは使えないもの。**
ダウンロード、MIDI、マイク、Service Worker、外部サイトへの fetch。機能は「使えなければ隠す/代替する」で作る(例: 書き出しはテキスト表示でも渡せる)。

## 書法コア(dojo-shared)

- 使っている版: `vendor/dojo-shared/core/VERSION` を見る。親フォルダの `dojo-shared/core/` からコピーしたもの。
- 使っているもの: `pitch.js`(`N`・`midi`・`interval`・`motion` の中身)、楽譜データ `time.js`・`score.js`(`toScore`・`fromScore`。下)、規則エンジン `rules.js`・`rules/*.js`・ruleset `data/rulesets/strict-2v.js`(声部対の規則6つ。`analyze` の `coreView` が判定の入力を作り、`fromCore` が結果を GR の形に戻す)。
- **楽譜データとの変換**(engine.js の `toScore(g)`・`fromScore(score)`。T26): GR の形 `{sp, cf, above, cp, rhythm, ties}` ⇔ コアの楽譜データ(dojo-score/1)。保存形式 `gradus-v3` は変えない。4/4・4分音符 = 1、対旋律はスロットごとの Event(休符と空の optRest は `[]`、未入力は `null`、タイで続く側は `tieFrom`)、定旋律は小節ごとの全音符。元の `sp`・`rhythm`・`ties` は `meta.gradus` に入れる(配列は音の並びだけでは元に戻らない所があるため)。`meta.gradus` が無い楽譜(MusicXML から読んだものなど)は音の並びから類・リズム型・タイを決める(第2類とタイの無い第4類のように音の並びが同じものは小さい類になる)。`cp` のうち書けないスロットの値は運ばない。`chord.js`・`key.js`・`musicxml.js` も読み込む(`score.js` の `columns` が和音と調を使う。`musicxml.js` は段階7a の書き出し・読み込み用)
- 規則 id はコアと同じ(`contrary`・`leap`・`ambitus` など)。旧 id は ruleset の `legacyId` にあり、`RENAMED`(engine.js)が保存データの移行に使う。
- **コアのコピーは直接編集しない。直すときは `dojo-shared` で直して版を上げ、コピーし直す。** アプリの都合はコアの外(engine.js の包み)で吸収する。
- 取り込み直す手順: `dojo-shared/core/` の `VERSION`・`CHANGELOG.md`・`src/` のうち読み込むもの(`pitch.js`・`time.js`・`key.js`・`chord.js`・`score.js`・`rules.js`・`rules/`・`musicxml.js`。`playback.js` は使わないので写さない。D100: core は使うファイルだけ写す)・`data/chord-qualities.js` と `.json`・`data/rulesets/` の `strict-2v`・`tonal-2v`(`.js` と `.json`)を `vendor/dojo-shared/core/` に上書きでコピー → 新しく読み込むファイルを `index.html`・`js/worker.js` の `importScripts`・`sw.js` の `shell` に足す → `sw.js` の `version` を上げる → `node test/engine.test.js` と画面の確認。コピーとアプリの変更は、dojo-shared の変更とは別のコミット。
- コアの版で何が変わったかは `vendor/dojo-shared/core/CHANGELOG.md`。判定結果が変わる版(MINOR が上がる)では、変わった判定を作者が確認してから取り込む。

## 音源(dojo-shared audio)

- 使っている版: `vendor/dojo-shared/audio/VERSION` を見る。設計は親フォルダの `dojo-shared/audio/docs/DESIGN.md`。
- `app.js` の `player`(`DojoAudio.create`。パート `cf`・`cp` は定位 −0.3・+0.3。音色は ⚙ の「音」で選ぶ: チャーチオルガン(既定。追加のセット `assets/dojo-organ-1.sf2` の program 19、slot 1。player は常に `extra` 付きで作る)・電子オルガン(`ha-organ`)・電子オルガン(やわらか)(`ha-soft`。どちらも合成の音色で、ファイル不要)・ピアノ(基本のセットの program 0。T119)。選んだ音色は新しいキー `dojo.gradus.timbre.v1`(生の文字列。選んだときだけ書く)。QUEUE T110)。音律は ⚙ の「音律」(QUEUE T119): 平均律(既定)・ピタゴラス音律・純正律(T128、D86。定旋律はピタゴラス、対旋律の各音は鳴り始めの定旋律の音に対して協和音程は純正な比・不協和はピタゴラスの比。`GP.tuning(kind, ref)` が (音 `{s, a}`, そのとき鳴っている定旋律の音) → cents の関数を返し、`piece`・`dyad`・`cols` に渡すと各音に `cents` が付く。基準は定旋律の最後の音 `centsFor(cf)`)。保存は `dojo.gradus.temperament.v1`(生の文字列、選んだときだけ)。音を出す操作の中で `ensureAudio()`(= `player.unlock()`)を呼ぶ。鳴らす前に `stopAll()`(= `player.stop()`)、列は `GP` で作って `player.schedule(列, 時刻)`。再生位置の表示と再生の終わりは `player.at`。
- SoundFont を使えないとき(`file://`・Claude上のページ・初めての読み込みの間)は `DojoAudio` の発振器で鳴る。読み込みの間に始めた再生は、その時点で送った音が発振器で鳴り、続きは SoundFont になる。
- 起動の1.5秒後に `player.prefetch()` で SoundFont と wasm を先に読む(データ節約と `file://` では読まない)。素材のファイル名は番号付き(`synth-1.wasm`・`dojo-basic-2.sf2`。中身が変わったら番号が上がる)。
- `sw.js`: `vendor/dojo-shared/audio/assets/` の下は別のキャッシュ `gradus-audio` にキャッシュ優先(読んだときに入れる。UI 基盤の雛形がする)。古い名前(`oldAudio`)は activate で消す。追加のセットはチャーチオルガンの `dojo-organ-1.sf2` だけを写している(T110)。`src/` の JS は他の JS と同じくネットワーク優先で `shell` に入れる(`worklet.js` も)。
- 取り込み直す手順: `dojo-shared/audio/` の `VERSION`・`CHANGELOG.md`・`src/`・`assets/` を `vendor/dojo-shared/audio/` に上書きでコピー → `sw.js` の `version` を上げる(`assets/` のファイル名が変わったら、古い名前を `oldAudio` に足す) → `node test/playback.test.js` と、ブラウザで再生・止める・1音・オフラインでの再読み込み。dojo-shared の `audio/CHANGELOG.md` の「取り込み済みのアプリ」の GR の行を直す(dojo-shared の別のコミット)。

## UI 基盤(dojo-shared ui)

- 使っている版: `vendor/dojo-shared/ui/VERSION` を見る(`src/` と `fonts/` を写す)。コード名(調性版)は `DojoUI.chordName`(QUEUE T107): 文字列は `T.chordNames`(dim の書き方は⚙の選択。調性版の課題に dim は今は無い)、楽譜の上は `<text class="chordsym dojo-cn">` の中を `svg()`、文の中は `cnH()`(HTML)。書き出し(MusicXML・`.gradus.json`)は今までどおり表示の設定に関係しない。設計は親フォルダの `dojo-shared/ui/docs/DESIGN.md`。T67 で載せ替えた(D56 の1番目)。 写すのは `src/` のうち読み込むもの(`bind.js`・`chordname.css`・`chordname.js`・`i18n.js`・`input.js`・`menu.css`・`menu.js`・`pwa.js`・`store.js`・`sw-template.js`・`theme.js`)・`fonts/`(コード名の字体とライセンスの文)と `VERSION`・`CHANGELOG.md` だけ(使うファイルだけ写す。D100 を ui にも、2026-12-13。`keyboard.css`・`keyboard.js` は使わないので外した)。
- 保存: `DojoUI.createStore`(上の「5. 保存」)。書き出し・読み込み: `DojoUI.backup`。
- 上部(QUEUE T110): フレージング道場の形の1行(タイトル・版の切り替え `#edSeg`・⚙)と、その下の画面のタブ。⚙ の中は区分「表示」(配色)と「音」(音色 `#timbreSel`)
- テーマ: ⚙ の「配色」 `#themeSel`(`DojoUI.theme`・`bindChoice`。D54。保存キーは変えていない)。メニューの色は `css/app.css` の `--dojo-menu-*`。色は今までどおり `css/app.css` のトークン。テーマが変わると楽譜を描き直す(`theme.onChange`)。
- MIDI 入力(QUEUE T104): `DojoUI.input`(`noteInput`、`pc: false`)の `onNote` の `on` だけを `midiNote` に渡す(綴りは `MIDI_SPELL` のまま。D71)。ボタンは `noteInput.midi.status()` から作り、Web MIDI の無いブラウザ(iPad の Safari など)では出さない。音を書いたら、描き直しの前に鳴らす(`setNote` の `commit(next, pre)`。ui の INPUT.md 6章 3)。鳴らすのはその位置の定旋律と対旋律で、MIDI の鍵は押している間(`playSlot` の `holdKey` で `noteOn`、`off` で `releaseHeld`)、クリック・キー操作は1秒(2026-12-05、作者の指示。前は0.9秒)。入力まわりを変えたら `uv run --with playwright python tools/midi-check.py` で前の版と比べる
- 言語: 仕組みだけ読み込み、日本語だけ(`DojoUI.i18n.init({langs: ['ja']})`。D53)。
- sw.js: `self.DOJO_SW = {app: 'gradus', version, shell, oldAudio}` と `importScripts('vendor/dojo-shared/ui/src/sw-template.js')`。キャッシュは `gradus-v<番号>`・`gradus-audio`・`gradus-fonts` で、消すのは Gradus の古いキャッシュだけ。登録は `DojoUI.registerSW('./sw.js')`(https のときだけ)。
- 取り込み直す手順: `dojo-shared/ui/` の `VERSION`・`CHANGELOG.md`・`src/` を `vendor/dojo-shared/ui/` に上書きでコピー → `sw.js` の `version` を上げる → テストと `tools/storage-check.py`、ブラウザでテーマ・保存・オフライン。dojo-shared の `ui/CHANGELOG.md` の「取り込み済みのアプリ」の GR の行を直す(dojo-shared の別のコミット)。

## 文言の決まり

- 画面の文は「です・ます」で、短く。専門用語は初めて出る所で一言説明する。
- 既存の用語を使う: 定旋律、対旋律、類、拍頭(強拍)・弱拍、協和・不協和、完全協和・不完全協和、反行・斜行・並行・平行、隠伏、経過音・刺繍音・カンビアータ・掛留(準備・解決)、導音、終止、頂点(最高音)、変化音。新しい呼び名を作らない。
- 指摘の文(`x`)は「何がだめか → どうすればよいか」の順で、1〜2文。
- コードの中のコメントは英語で、「なぜそうしているか」を書く。

## コミット

- コミットメッセージは英語。件名は命令形で50文字以内を目安、末尾にピリオドを付けない。詳細は1行空けて本文に、72文字程度で折り返す。本文に箇条書きで要点。
- 1項目=1コミット。テストが通ってから。

## ブランチと公開(D25)
- 作業は `dev` ブランチで行う。`main` は公開中の版だけにする。`main` への取り込みと push は作者が頼んだときだけ。
- 公開のたびに版のタグ(`v1.3.0` など)を打つ。問題が出たら直前のタグに戻す。
- 保存データ(localStorage など)の移行は新しいキーに書き、古いキーは消さずに残す(古い版に戻しても壊れないように)。
- `sw.js` があるので、公開のたびに `version` の番号を上げる。

## ドキュメント更新
- 作業の終わりに STATUS.md を上書き更新（50行以内、updated を更新）
- 完了した作業は PLAN.md から削除し、STATUS の「実装済み」に要約
- 外部素材を追加・削除したら THIRD_PARTY_NOTICES.md を更新
- OS・ブラウザ対応が変わったら STATUS の os: と対応状況を更新（未確認を「対応」と書かない）
- 詳細方針は道場シリーズ親フォルダの DOCS-POLICY.md を参照
