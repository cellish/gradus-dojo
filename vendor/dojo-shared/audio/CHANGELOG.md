# audio の変更履歴

音の部品(`DojoAudio`)。版番号の上げ方は `../CLAUDE.md`。タグは `audio-v<版>`(例 `audio-v0.1.0`)。

## 0.3.0(2026-11-29)
QUEUE T59(D51 を改めた決定)。
- **合成の音色**: パートに `synth: 'ha-organ' | 'ha-soft'` を書くと、SoundFont ではなく発振器で、ハモリ道場のオルガン・やわらかの倍音の表の音を鳴らす(ファイル不要。SoundFont の読み込みを待たずに鳴る)。予約・`noteOn`/`noteOff`・`cents`・止める・音量は SoundFont のパートと同じに使える(DESIGN 2.9)。`schedule.js` に `SYNTHS`・`SYNTH_SLOT`・`createRouter`、`osc.js` に `SYNTH_TABLES`・`synthAmps`、`player.stats()` に `synthVoices`
- **追加のセット**: `assets/dojo-organ-1.sf2`(672,576 バイト。チャーチオルガン 0:19 だけ)を足し、`assets/dojo-organ-flute-1.sf2` を消した(フルートをやめた。作者の了承 2026-11-29)
- **直した**: 発振器(`file://`・読み込み中の代わりの音と、合成の音色)で、途中で止める(`stop`)と、予約の長さの終わりまで鳴り続けていた。止めるときは、note off が先に決まっている音も今から消す。その場で切る(CC120・予約消し)ときは音量も 0 にする(2回目の `stop()` は例外になって音が止まらないことがあったため)
- 確かめ用のページの音色を、チャーチオルガン・ハモリ道場のオルガン・やわらか・ピアノに。「音量を比べる」を足した
- テスト: `test/synth.test.js`(倍音の表、`cents` の高さが 0.1 セント以内、伸びる音、止める、振り分け)、`schedule.test.js` に合成のパートと振り分け

アプリ側の移し方: `src/`・`assets/` を写し直す。**VL**(`dojo-organ-flute-1.sf2` を読んでいる): 古いファイルを消して `dojo-organ-1.sf2` を置き、`create({extra: 'assets/dojo-organ-1.sf2'})` に。フルート(`{program: 73, slot: 1}`)は追加のセットに無くなったので、音色の選択から外す(QUEUE T60)。合成の音色は `setPart(name, {synth: 'ha-organ'})` で。**GR・VO**: 基本のセットだけなので、`src/` を写し直すだけ(止めたときに発振器の音が残る不具合が直る)。sw.js で `assets/` をキャッシュしているアプリは、名前の変わったファイル(VL の追加のセット)を見直す。

## 0.2.0(2026-11-29)
QUEUE T51(作者の希望、D51)。
- **先に読む**: `DojoAudio.prefetch(opts, env?)` と `player.prefetch()`。AudioContext を作らずに wasm・SF2(`extra` も)を fetch してためておき、後の `unlock()` はそれを使う(読み直さない)。利用者の操作は要らない。データ節約の設定(`saveData`)が有効なときと `file://` では読まない。読み終わる前に `unlock()` されたら、今までどおり読み終わるまで発振器(DESIGN 2.5)
- **追加のセット** `assets/dojo-organ-flute-1.sf2`(1.48 MB): チャーチオルガン(0:19)・フルート(0:73)。和声法道場の音色(D51)。SoundFont の枠 1 に読む(`create({extra})`、パートは `slot: 1`)
- **ファイル名に版の番号**: `synth.wasm` → `synth-1.wasm`、`dojo-basic.sf2` → `dojo-basic-1.sf2`(中身は 0.1.1 と同じ)。中身が変わったら番号を上げる(DESIGN 2.5、`../CLAUDE.md`)。`create` の既定の `wasm`・`sf2` も新しい名前
- `DojoAudio.DEFAULTS`(既定の設定。読むだけ)
- 確かめ用のページに「先に読む」と、音色の切り替え(オルガン・フルート・ピアノ。平均律と純正律の鳴らし比べと鍵盤)
- テスト: `test/prefetch.test.js`(1回だけ読む・読み直さない、saveData と file://、失敗したら読み直す、番号付きの名前)、`test/wasm.test.js` に追加のセット(枠 1 で鳴る、オルガンは減衰しない)

アプリ側の移し方: `src/`・`assets/` を写し直す(`assets/` の古い `synth.wasm`・`dojo-basic.sf2` は消し、新しい名前のものを置く)。`create` に `wasm`・`sf2` を書いていなければ、既定が新しい名前になる。**sw.js のキャッシュの対象を見直す**: 音源の JS を SHELL に並べているなら名前は変わらないが、`assets/` の名前を書いている所があれば新しい名前に。キャッシュ優先の `assets/` は、名前が変わるので新しいファイルを取り直す(古いものはアプリの `<app>-audio` キャッシュに残るので、必要なら消す処理を足す)。起動の後に `player.prefetch()` を呼ぶと、最初の音から SoundFont で鳴る(呼ばなくても今までと同じに動く)。VL は `extra: 'assets/dojo-organ-flute-1.sf2'` を渡す。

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
| GR(gradus-dojo、dev。T50・T53) | 0.2.0 | `node test/playback.test.js`(音の列と予約の時刻)。ブラウザ(http://localhost)で再生・止める・1音(Enter)・最後まで再生・「学ぶ」の「聴く」、起動のあと何も押さなくても SoundFont と wasm が先に読まれること(データ節約では読まれないこと)、sw.js を登録してオフラインで開き直しても SoundFont で鳴ること(古い名前が `<app>-audio` から消えること)、`file://` で発振器になること。手順は gradus-dojo の `CLAUDE.md`「音源」 |
| RH(reharm-dojo、dev、2026-11-29。T56) | 0.2.0(基本のセットだけ) | `node --test test/playback.test.mjs`(音の列が、発振器の時代の `tone()` の呼び出しの記録と同じ時刻・音高・長さ・強さ)。ブラウザ(http://localhost)で7つの伴奏スタイルの再生・くり返し・止める・テンポとメロディの割合の変更が、エラー無し・`stats()` の late・dropped が 0。初めて開いて待つと先に読まれること。手順は reharm-dojo の `CLAUDE.md`「音源」 |
| VL(voice-leading-dojo、dev。T54・T60) | 0.3.0(追加のセット `dojo-organ-1.sf2` も。2026-11-29 に 0.2.0 から) | `node --test`(`test/playback.test.mjs`: 純正律の各音の高さが発振器のころと 0.1 セント以内、時刻と長さが同じ。`baseline/examples.json` は変わらない)。ブラウザ(http://localhost)で全体の再生・1和音・聴き比べ(平均律 → 純正律の文言が音に合わせて変わる)・止める・入力した音・音色の切り替え(オルガン・フルート・ピアノ、保存)、起動の 1.5 秒後に先に読むこと、コンソールエラー無し。T60 で: 4つの音色(チャーチオルガン・ピアノ・ハモリ道場のオルガン・やわらか)それぞれで、純正律の各音が発振器のころと 0.1 セント以内(予約の部品と、合成の2つは発振器まで)。ブラウザで4つの音色の再生・聴き比べ、保存の `flute` がオルガンになること |
| VO(voicing-dojo、dev。T57) | 0.2.0(基本のセット) | `node --test`(`test/harness.mjs` は DojoAudio のスタブ。予約した音を `[パート, MIDI 番号, 長さ, 時刻]` で残す)。ブラウザ(http://localhost)で通しプレイ(カノン進行の全12調・96和音を外さずに結果の画面まで)、SoundFont で鳴る・間に合わなかった予約 0、CDN へのつなぎ無し、`file://` で発振器、コンソールエラー無し |
