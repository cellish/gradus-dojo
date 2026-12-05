# ui/fonts の出どころ

コード名の部品 `DojoUI.chordName`(`src/chordname.css`)が使うフォント(QUEUE T106、D81)。どれも SIL Open Font License 1.1 で、**ファイルは手を加えていない**(サブセットにしていない)ので、予約名のあるフォントも元の名前のまま使える。アプリはこのフォルダごと写し、ライセンスの文も一緒に置く。

| ファイル | フォント | 組 | 権利者・ライセンス | 出どころ |
|---|---|---|---|---|
| `BarlowCondensed-500.woff2`・`-600`・`-700` | Barlow Condensed(ラテン文字の部分) | p の字 | The Barlow Project Authors、SIL OFL 1.1(予約名なし)。`BarlowCondensed-OFL.txt` | Google Fonts が配る woff2(ラテン文字の範囲)。2026-12-05。ライセンスの文は github.com/google/fonts の `ofl/barlowcondensed/OFL.txt` |
| `LelandText.woff2` | Leland Text | p の ♭・♯・°・ø(SMuFL のコード記号の字形 U+ED60・ED62・E870・E871) | MuseScore BVBA、SIL OFL 1.1(予約名 Leland)。`Leland-OFL.txt` | npm `@vexflow-fonts/lelandtext` 1.0.1。`overview/experiments/chord-font/fonts/` から写した |
| `MuseJazzText.woff2` | MuseJazz Text 1.0 | l の字と記号 | Torsten Hämmerle・Abraham Lee、SIL OFL 1.1(予約名なし)。`MuseJazzText-OFL.txt` | npm `@vexflow-fonts/musejazztext` 1.0.1。同上 |
| `FinaleJazzText.woff2` | Finale Jazz Text | n の字 | MakeMusic、SIL OFL 1.1(予約名 Finale・Maestro・Broadway・Engraver・Jazz・Ash・Legacy)。`Finale-OFL.txt` | npm `@vexflow-fonts/finalejazztext` 1.0.0。同上 |
| `FinaleJazz.woff2` | Finale Jazz 1.9 | n の ♭・♯・°・ø(SMuFL) | 同上 | npm `@vexflow-fonts/finalejazz`。同上 |

大きさは合わせて約 244 KB。アプリの sw.js の `shell` に、使う組のファイルを足す(オフラインでも記号が出るように。読めないうちは普通の ♭・♯ が代わりに出る)。
