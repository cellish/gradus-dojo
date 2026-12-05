# ui の変更履歴

保存・言語・テーマの部品(`DojoUI`)。版番号の上げ方は `../CLAUDE.md`。タグは `ui-v<版>`(例 `ui-v0.1.0`)。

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
| GR(gradus-dojo、dev `e5228b5`) | 0.1.0 | `node test/*.test.js`、`tools/storage-check.py`(前の版の保存データと文字列が同じか。`--old` で前の版でも開き直す)、ブラウザで配色の切り替え・保存して再読み込み・オフライン(T67) |
| HA(harmony-dojo、dev `ec90554`) | 0.2.0 | `tools/storage-check.py`(前の版 `c13f733` の保存と文字列が同じか、両ページ。`--old` で前の版でも開き直す)、ブラウザで3ページの言語(日英・manifest)・テーマ・オフライン、画素の比較(T68) |
| VL(voice-leading-dojo、dev `ee6af21`) | 0.2.0 | `node --test`、`tools/storage-check.py`(前の版 `d705a48` の保存と文字列が同じか。`--old` で前の版と 7c より前の版でも開き直す)、ブラウザで配色(ダークで数字・ローマ数字・斜線)・保存して再読み込み・オフラインで開いて音が鳴る(T69) |
| RH(reharm-dojo、dev `e93d87d`) | 0.2.0 | `node --test`、`tools/smoke.py`、`tools/storage-check.py`(前の版 `a78f9a0` の保存と `rehamo:*` の文字列が同じか。`--old` で前の版でも開き直す)、ブラウザで配色(楽譜の描き直し)・保存して再読み込み・オフラインで「全体を再生」(T70) |
| VO(voicing-dojo、dev `86cc260`) | 0.2.0 | `node --test`、`node tools/storage-check.mjs`(前の版 `389e7d1` の保存と文字列が同じか。コースの通しプレイを含む。`--old` で前の版でも開き直す)、ブラウザで6つのテーマ(前の版と画素の比較)・オフラインで弾いた音(T71)。テーマは `chord_master_prefs_v1` の `theme` を読むだけの窓口で `theme.init` に渡している |
| PH(phrasing-dojo、dev `5377296`) | 0.2.0 | `python3 tools/test.py`(全課題を日英で)、`tools/storage-check.py`(前の版 `383c18d` の保存と文字列が同じか。`--old` で前の版でも開き直す)、ブラウザでテーマ(前の版と画素の比較・ホストの `data-theme`)・日英と manifest・オフラインで鳴る(T73)。テーマは `phrasing-theme` を読むだけの窓口で `theme.init` に渡し、`'auto'` はアプリが書く。言語はブラウザの先頭の言語だけを `env.navigator` で渡す |
| RY(rhythm-dojo、dev `69c544e`) | 0.2.0 | `tools/storage-check.py`(前の版 `f8ec94c` の保存と文字列が同じか。作った打鍵で `finish()` した結果を含む。`--old` で前の版でも開き直す)、ブラウザで配色(ライトは前の版と画素の比較、ダークは目で)・結果のグラフの描き直し・オフラインで鳴る(T74) |
