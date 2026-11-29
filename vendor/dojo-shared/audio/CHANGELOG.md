# audio の変更履歴

音の部品(`DojoAudio`)。版番号の上げ方は `../CLAUDE.md`。タグは `audio-v<版>`(例 `audio-v0.1.0`)。

## 0.1.0(2026-11-29)
最初の版(QUEUE T47。設計は `docs/DESIGN.md`、決定は D44〜D46)。
- `DojoAudio.create(opts)` → player: `unlock`・`loaded`・`state`/`onstate`・`setPart`・`schedule(events, at)`・`noteOn`/`noteOff`・`stop`・`setVolume`・`now`・`latency`・`at`・`stats`・`context`・`close`。音の列は `{t, midi, dur, vel?, part, cents?}`(秒)。
- 音源は TinySoundFont を wasm にしたもの(`assets/synth.wasm`。作り方は `native/Makefile`)を AudioWorklet(`src/worklet.js`)で鳴らす。SoundFont は2つまで(基本のセットと、追加のセット `extra`)。
- SoundFont は基本のセット `assets/dojo-basic.sf2`(GeneralUser GS v2.0.3 から、ピアノ・エレピ・アコースティックベース・ドラムの基本(キック 35/36・スネア 38・ハイハット 42/44/46・ライド 51)、3.3 MB。`tools/sf2subset.py` で抜き出した)。
- `cents`(MIDI 番号からのずれ、±100 未満)は、1音ずつ音律用のチャンネル(16〜63)の RPN fine tune で鳴らす(D44)。余韻の間はそのチャンネルの高さを変えない(`release`、既定 3 秒)。
- SoundFont を使えないとき(`file://`・AudioWorklet や WebAssembly が無い・読み込みの失敗)と読み込み中は、同じイベントを発振器(`src/osc.js`)で鳴らす。
- 読み込む順: `src/schedule.js` → `src/osc.js` → `src/audio.js`。取り込むアプリは `THIRD_PARTY_NOTICES.md` に、リポジトリ直下の `THIRD_PARTY_NOTICES.md` の audio/ の2行(TinySoundFont・GeneralUser GS)を書き写す。
- 確かめ: `node --test`(`test/schedule.test.js` 予約の部品、`test/wasm.test.js` worklet と wasm の音)。ブラウザは `demo/`(開き方は `demo/README.md`)。

## 0.0.0(2026-11-28)
- 骨組みだけ。`src/` は空

## 取り込み済みのアプリ
版を上げたら、下のアプリの確認手順を全部走らせる。

| アプリ | 取り込んだ版 | 確認手順 |
|---|---|---|
| (まだ無い) | | |
