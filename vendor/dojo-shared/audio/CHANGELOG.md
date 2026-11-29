# audio の変更履歴

音の部品(`DojoAudio`)。版番号の上げ方は `../CLAUDE.md`。タグは `audio-v<版>`(例 `audio-v0.1.0`)。

## 0.1.1(2026-11-29)
- 直した: `stop()` のすぐ後に `schedule()` すると(同じクリックの中で「止めてから鳴らす」)、新しく予約した音が鳴らないことがあった。`stop` の「予約を消す」(CLEAR_PENDING、時刻 0)が、worklet の次の描く区切りまで待ってから働き、その間に届いた新しい予約まで消していた。`synth.c` の `dojo_push` で、時刻 0 の CLEAR_PENDING は届いたときにすぐ予約を消すようにした(`assets/synth.wasm` を作り直した)。QUEUE T50 で GR に載せ替えたときに見つけた(Playwright で、1音を鳴らすと鳴らないことがあった)
- テストを1件足した(`test/wasm.test.js`: stop と新しい予約が同じ区切りの中で届いても、新しい音が自分の時刻に鳴る。0.1.0 の wasm では落ちる)
- 関数の形・音の列の形は変わらない。アプリの側の移し方: `src/`・`assets/` を写し直すだけ。ただし `synth.wasm` は中身が変わったのにファイル名が同じなので、sw.js で `assets/` をキャッシュ優先にしているアプリは、古い wasm がキャッシュに残る(下の注意)
- 注意: DESIGN 2.5 は「中身が変わるときはファイル名を変える」としているが、今回は名前を変えていない(取り込み済みのアプリは GR だけで、GR は 0.1.1 から取り込むため)。次に wasm・SF2 を変えるときは名前に番号を付ける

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
