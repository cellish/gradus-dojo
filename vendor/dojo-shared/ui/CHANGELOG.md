# ui の変更履歴

保存・言語・テーマの部品(`DojoUI`)。版番号の上げ方は `../CLAUDE.md`。タグは `ui-v<版>`(例 `ui-v0.1.0`)。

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
| (まだ無い) | | |
