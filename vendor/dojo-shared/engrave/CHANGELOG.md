# engrave の変更履歴

浄書の部品(`DojoEngrave`)。VexFlow で楽譜を描き、アプリが重ね描きに使う座標を返す。設計は `docs/DESIGN.md`。版番号の上げ方は `../CLAUDE.md`。タグは `engrave-v<版>`(例 `engrave-v0.1.0`)。

## 0.1.1(2026-11-29)
QUEUE T61(RH の載せ替え T55 のメモから)。
- **直した**: `geo` の `bars[].pickup` が、弱起でない小節にも値 `undefined` のキーとして入っていた(JSON にすると消えるので、`geo` の写しや覚えたものと同じにならず、RH の smoke.py の「覚えるのは素の値だけ」の検査に落ちた)。今は弱起の小節にだけ `pickup: true` を持つ。ほかの `geo` の値に `undefined` は無い
- テスト(アプリに頼らない): `tools/geo-json.py`(headless の Chromium で、GR の形の `bars` の配置と RH の形の `beats` の配置(弱起あり・なし、最初の段・後の段)を描き、`geo` が JSON で往復しても同じことを、キーの有無も含めて確かめる。古い 0.1.0 では4件落ちる)。`tools/parity/` の比較にも同じ検査を足した(今の関数との比較は、アプリが載せ替え前の版のときだけ走る。`run.py --gr DIR --rh DIR` に載せ替え前のコピーを渡す)
- 関数の形・`geo` の値は変わらない(弱起の小節の `pickup: true` はそのまま)。GR 238件・RH 1,764件の比較は、載せ替え前のコピー(`6295562^`・`beaff1f^`)で全部同じ
- アプリ側の移し方: `engrave/` を写し直すだけ。RH は、次に写し直すときに、アプリ側で持っている `geo` の JSON の写し(`undefined` のキーを避けるためのもの)を外してよい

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
| Gradus(gradus-dojo、2026-11-29、QUEUE T52) | 0.1.0(core 0.13.0 と一緒に) | `engrave/tools/parity/run.py gr --gr 載せ替え前のコピー`(今のアプリには比べる元の関数が無い。`6295562^` を `git worktree` で取り出す)と `tools/geo-json.py`、`overview/tools/pixdiff.py` で前後のスクリーンショット(1280/390px・ライト/ダーク、厳格版・調性版・学ぶ・ドリル)の違う画素が 0 |
| リハモ道場(reharm-dojo、dev、2026-11-29、QUEUE T55) | 0.1.0(core 0.13.0 と一緒に) | `engrave/tools/parity/run.py rh --rh 載せ替え前のコピー`(`beaff1f^` を取り出す)と `tools/geo-json.py`、アプリの `vfSystem` の出力全体を前の関数と比べる。`overview/tools/pixdiff.py` で前後のスクリーンショット(1280/480/390px・ライト/ダーク、弱起・3連符・転調・ベース行・伴奏付け)の違う画素が 0。`node --test` と `python3 tools/smoke.py` |
