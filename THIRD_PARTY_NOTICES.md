# 同梱・利用している他者の著作物

Gradus 対位法ドリル(gradus-dojo)は、次のソフトウェアとフォントを使っています。このアプリ自身の著作権表示は `LICENSE` にあります。それぞれの著作権は各権利者にあり、各ライセンスに従って利用しています。

## 同梱しているもの(`vendor/`)

| 名前 | 用途 | 権利者 | ライセンス | ライセンス文 |
|---|---|---|---|---|
| VexFlow 5.0.0 | 楽譜の描画(`vendor/dojo-shared/engrave/vendor/vexflow-bravura.js`。道場シリーズの共有部品 dojo-shared の engrave/) | VexFlow contributors、Mohit Muthanna Cheppudira | MIT License | `vendor/dojo-shared/engrave/vendor/VEXFLOW-LICENSE` |
| Bravura 1.392 | 楽譜の記号のフォント(`vexflow-bravura.js` に埋め込み) | Steinberg Media Technologies GmbH | SIL Open Font License 1.1 | `vendor/dojo-shared/engrave/vendor/BRAVURA-LICENSE.txt` |
| Academico 0.902 | 楽譜の文字のフォント(同上) | Steinberg Media Technologies GmbH | SIL Open Font License 1.1 | `vendor/dojo-shared/engrave/vendor/ACADEMICO-LICENSE.txt` |
| [TinySoundFont](https://github.com/schellingb/TinySoundFont) v0.9(改変あり。adlib-dojo の改変: 16 bit の波形をそのまま持つ) | 音を鳴らす音源(wasm にした `vendor/dojo-shared/audio/assets/synth-1.wasm`。道場シリーズの共有部品 dojo-shared の audio/) | Bernhard Schelling(SFZero を元にする: Steve Folta) | MIT License | `vendor/dojo-shared/audio/assets/TinySoundFont-LICENSE.txt` |
| [GeneralUser GS](https://schristiancollins.com/generaluser.php) v2.0.3(抜き出し版) | 音色(`vendor/dojo-shared/audio/assets/dojo-basic-2.sf2`: ピアノ・エレピ・アコースティックベース・ドラムの基本。このアプリでは使っていない(読み込むのは音源の決まりのため)。`dojo-organ-1.sf2`: チャーチオルガン(再生の音色の既定)) | S. Christian Collins | GeneralUser GS License v2.0(商用を含め自由に使える。改変・同梱も可) | `vendor/dojo-shared/audio/assets/GeneralUser-GS-LICENSE.txt` |

`vexflow-bravura.js` はリハモ道場(cellish/reharm-dojo)で使っているものと同じファイルです(md5 が一致)。

GeneralUser GS のライセンス文には、一部のサンプルの出所を作者が完全には確かめられていない旨が書かれています(抜き出しても変わりません)。

## コード名のフォント（同梱。`vendor/dojo-shared/ui/fonts/`）

コード名の字体（⚙の「コード名」で選ぶ。D81、QUEUE T107）に使う。どれも SIL Open Font License 1.1 で、ファイルに手を加えていない。出どころは `vendor/dojo-shared/ui/fonts/SOURCES.md`。

| 名前 | 用途 | 権利者 | ライセンス文 |
|---|---|---|---|
| Barlow Condensed（500・600・700） | コード名の字（既定の組） | The Barlow Project Authors | `vendor/dojo-shared/ui/fonts/BarlowCondensed-OFL.txt` |
| Leland Text | コード名の ♭・♯・°・ø（既定の組） | MuseScore BVBA（予約名 Leland） | `vendor/dojo-shared/ui/fonts/Leland-OFL.txt` |
| MuseJazz Text | 手書きの組の字と記号 | Torsten Hämmerle・Abraham Lee | `vendor/dojo-shared/ui/fonts/MuseJazzText-OFL.txt` |
| Finale Jazz Text・Finale Jazz | 手書き（Finale）の組の字と記号 | MakeMusic（予約名 Finale・Jazz など） | `vendor/dojo-shared/ui/fonts/Finale-OFL.txt` |

## 外部から読み込んでいるもの(同梱していない)

| 名前 | 用途 | 提供元 | ライセンス |
|---|---|---|---|
| Noto Sans JP、Shippori Mincho、IBM Plex Mono | 本文・見出し・数字のフォント | Google Fonts | SIL Open Font License 1.1 |
| Noto Music | VexFlow が読み込めないときの予備の楽譜表示 | Google Fonts | SIL Open Font License 1.1 |

外部から読み込んでいるフォントをアプリに同梱する場合(オフライン専用の配布など)は、SIL Open Font License 1.1 のライセンス文も同梱する必要があります。

## 収めている作品(譜例・定旋律)

| 作品 | 作者と没年 | 状態 |
|---|---|---|
| 6つの定旋律(ドリア・フリギア・リディア・ミクソリディア・エオリア・イオニア) | J. J. フックス(1741年没)『Gradus ad Parnassum』1725年 | 保護期間終了(日本・米国とも) |
| 「学ぶ」タブの模範例(第1〜5類、上声・下声の計10例) | 同上の英訳『Practical Rules for Learning Composition』(ロンドン、Welcker 刊、18世紀) | 保護期間終了(日本・米国とも) |
| 自動生成した定旋律、解答例、復習・練習の課題 | このアプリが作成 | jun の著作物として扱う |

定旋律はフックスの1725年原典(IMSLP などのスキャン)から、模範例は18世紀の英訳(IMSLP #370587)から書き起こしたものです。書き起こしの方法と原書のページは [`docs/FUX-EXAMPLES.md`](docs/FUX-EXAMPLES.md) にあります。現代の翻訳や校訂版からは写していません。
