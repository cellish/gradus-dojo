# engrave の変更履歴

浄書の部品(`DojoEngrave`)。VexFlow で楽譜を描き、アプリが重ね描きに使う座標を返す。設計は `docs/DESIGN.md`。版番号の上げ方は `../CLAUDE.md`。タグは `engrave-v<版>`(例 `engrave-v0.1.0`)。

## 0.1.0(2026-11-29)
最初の版(QUEUE T49。設計は `docs/DESIGN.md`、決定は D47〜D50、作ったものの形は 8章)。
- `engrave(score, opts) → { inner, geo }`: 楽譜データを VexFlow で描き、SVG の中身と座標を返す。GR の `GScore.engrave` と RH の `vfEngrave` の描き方を1つにし、違う所(小節の割り付け `layout`、臨時記号 `keySignature`、連桁 `beams`、描く順 `drawOrder`、音ごとの色 `style`)は `opts` で選ぶ。`whenReady`・`ready`・`failed`・`clearCache`
- `geo.js`(DOM を使わない): `xAt`・`edgeAt`(RH の `x(t)`・`edge(t)`)、`yOf`・`stepAt`(GR の `yOn` と、その逆)、`cells`(GR の `slotL`・`slotR`)。Node のテスト
- `vendor/`: VexFlow 5.0.0(GR・RH と同じファイル)とライセンス(VexFlow は MIT、Bravura・Academico は OFL)
- `tools/parity/`: GR・RH のページで、今の関数と同じ入力で同じ SVG・同じ座標になるかを比べる。GR 238件・RH 1,764件が全部同じ
- 読み込む順: core(`pitch`・`time`・`key`・`chord`・`score`。弱起を使うなら 0.13.0 以後)→ `vendor/vexflow-bravura.js` → `src/geo.js` → `src/engrave.js`

アプリ側の移し方: GR から(GR の浄書の載せ替え。QUEUE の項目はまだ無い)。`vendor/dojo-shared/engrave/` に写し、`GScore.engrave(model)` の代わりに `toScore` の Score と `opts` を渡す(渡し方は `tools/parity/gr.js` が今の絵と同じになることを確かめた形)。重ね描きは今のまま、座標は `geo` から読む(8.2)。

## 0.0.0(2026-11-29)
- 骨組みだけ。`vendor/` に VexFlow 5.0.0(GR・RH と同じファイル)

## 取り込み済みのアプリ
版を上げたら、下のアプリの確認手順を全部走らせる。

| アプリ | 取り込んだ版 | 確認手順 |
|---|---|---|
| (まだ無い) | | |
