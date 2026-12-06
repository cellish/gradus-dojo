# audio の変更履歴

音の部品(`DojoAudio`)。版番号の上げ方は `../CLAUDE.md`。タグは `audio-v<版>`(例 `audio-v0.1.0`)。

## 0.6.2(2026-12-06)
- 直した: SoundFont の音色(ピアノ・チャーチオルガンなど)で、SoundFont を読み込んでいる間に `noteOn` で鳴らした音が、読み込みが終わった後に `noteOff` しても止まらず、鳴り続けた。読み込み中の音は発振器で鳴るが、読み込みが終わると送り先が SoundFont に替わり、note off が発振器に届かなかった。ページを開いてすぐ MIDI 鍵盤や画面の鍵盤で弾いた最初の音で起きる(QUEUE T130。和声道場で作者が見つけた。先に読んであっても、wasm の立ち上げの間に起きる)。`noteOn` の音ごとに鳴らした先を覚え、違う先に替わっていたら note off をそこにも送る。合成の音色(電子オルガン)は初めから発振器なので起きない
- `schedule()` の音は、note on と note off を一緒に同じ先へ送るので、この不具合は無い
- テスト `test/keyboard.test.js`(2件。作り物の AudioContext と worklet の上で player を動かし、読み込み中に押して読み込みの後に離す。0.6.1 では SoundFont の音色の1件が落ちる)

アプリ側の移し方: `src/audio.js` を写し直す(関数の形と音は変わらない)。`noteOn` で弾くアプリ(GR の MIDI・VL の MIDI・VO・RY)は写し直す。sw.js の `version` を上げる。

## 0.6.1(2026-12-05)
- 直した: `hold(beat)` で止める拍の音が、窓を core の `expandPattern` で作る `source` では渡されず、`release()` の後に鳴っていた(止める拍の少し先までの窓の終わりが、`expandPattern` の許す誤差(1e-6 拍)と同じ近さだったため。VO の載せ替え(T92)の比べで見つけた)。窓の終わりを止める拍の 1e-4 拍先にした
- テスト: リポジトリ直下の `test/clock-patterns.test.js` に1件(`expandPattern` の窓で、止める拍の音がその拍で1回だけ鳴る。0.6.0 では落ちる。audio と core を一緒に使うので、互いに読み込まない決まりの外の直下に置いた)

アプリ側の移し方: `src/clock.js` を写し直す(hold を使うのは VO だけ)。

## 0.6.0(2026-12-05)
QUEUE T92(ボイシング道場の載せ替え)のために、時計に `hold(beat)`・`release()` を足した。ほかの関数の形と音は変わらない。

- `hold(beat)`: 判定の線で待つゲーム(VO のじっくりモード)のため。その拍までの音(その拍の音も)は渡して鳴らし、位置はその拍で止まる(`position()` がその拍を返し、終わりにもならない)
- `release()`: その拍から続ける。その拍に着いていたら、次の拍は release の1拍後に来る(待った分だけ後ろへずれる)。着く前なら何も動かない(早く弾けた)
- `holding`: hold の間 true。`start`・`seek` で hold は消える。hold の間の一時停止は、その拍で止まる
- テスト3件(`test/clock.test.js`。止める拍までの音・位置・release の後の時刻・着く前の release・一時停止・createClock から)。hold の上限・release の時刻・その拍の音を含める所をわざと壊すと、それぞれ落ちることを確かめた

アプリ側の移し方: 時計を使うアプリ(RH)は `src/` を写し直すだけでよい(hold を使わなければ動きは同じ)。

## 0.5.0(2026-12-05)
QUEUE T90(D63: 先読みとくり返しの時計も audio に)。**再生の時計** `src/clock.js` を足した。設計は `docs/CLOCK.md`、今の VO・RH・RY の時計の調べは `docs/clock/apps.md`。ほかの関数の形と音は変わらない。

- `player.clock(opts)` → 時計: 決まった音の列(`notes`、拍で)か窓ごとに作る関数(`source`)を、タイマー(25 ms)で 0.2 秒先まで少しずつ `schedule` に渡す。`start(beat)`・`pause()`(止めた拍を返す)・`resume()`・`seek(beat)`・`stop()`・`setTempo(bpm)`・`position({heard})`・`timeOf(beat, pass)`、`onLoop`・`onEnd`。くり返し(`loop: {start, end}`)の継ぎ目は切れ目なし。一時停止・頭出し・停止は、時計が鳴らしたパートだけを `stop(part, {hard})` で止める
- `DojoAudio.createTransport`(時刻を引数で受ける純粋な部分)・`createClock(player, opts)`・`toBeats(events, {bpm, origin})`
- `clock.js` は任意: `audio.js` の前に読んだときだけ `player.clock()` が使える(読まないページでは分かる例外)。読み込み順は `schedule.js` → `osc.js` → `clock.js` → `audio.js`
- テスト `test/clock.test.js`(15件。偽の時計で、窓をまたいでも欠けない・重ならない、継ぎ目、一時停止と再開、テンポ、player の上で)。確かめ用のページ `demo/` に「6. 再生の時計」

アプリ側の移し方: 今のアプリは変える所が無い(`src/` を写し直すだけでよい。版の番号が変わる)。時計を使うアプリ(RH は T91、VO は T92)は `src/clock.js` も写し、`audio.js` の前に読み込み、sw.js の `shell` に足す。

## 0.4.1(2026-12-03)
- 直した: 発振器で鳴らした打楽器(`file://` や SoundFont を読み込む前)を鳴っている途中で全部止める(`stop()`)と、例外で落ちた(打楽器の声に余韻の長さが無く、`setTargetAtTime` に NaN を渡していた。0.3.0 の「止めると今から消す」から)。打楽器の声は 0.03 秒で消える。QUEUE T74 で RY の確かめのときに見つけた
- テスト: `test/synth.test.js` に1件(0.4.0 では落ちる)

アプリ側の移し方: `src/` を写し直す(関数の形と音は変わらない)。打楽器を鳴らすアプリ(RY・VO)は写し直したほうがよい。GR・RH・VL は打楽器を鳴らさないので急がない。

## 0.4.0(2026-12-02)
QUEUE T72(D60: リズム道場の音を共通の音源に替える)。
- **追加のセット** `assets/dojo-rhythm-1.sf2`(1.41 MB): マリンバ・ジャズギター・ミュートギターと、RY が使う打楽器の鍵(メトロノームのクリック・ベル、キック、スネア、ハイハット、ライド、カウベル、コンガ、カバサ、マラカス、クラベス、ウッドブロック、トライアングル、シェイカーなど)のドラムキット(DESIGN 2.6)。関数の形は変わらない
- テスト: `test/wasm.test.js` に、リズムのセットの全部の鍵と3つの楽器が鳴り、鳴り始めの遅れが測った値(DESIGN 2.6)を超えないこと

アプリ側の移し方: 基本のセットだけのアプリ(GR・RH・VO)と VL は、`src/` を写し直すだけでよい(版の番号だけが変わる。取り込み直さなくてもよい)。RY は `create({extra: 'assets/dojo-rhythm-1.sf2'})`、打楽器のパートは `{drums: true, slot: 1}`。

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
| GR(gradus-dojo、dev `8984fad`。T50・T53・T62・T110) | 0.3.0(2026-11-30 に 0.2.0 から。T110 で追加のセット `assets/dojo-organ-1.sf2` も写した) | `node test/playback.test.js`(音の列と予約の時刻)。ブラウザ(http://localhost)で再生・止める・1音(Enter)・最後まで再生・「学ぶ」の「聴く」、起動のあと何も押さなくても SoundFont と wasm が先に読まれること(データ節約では読まれないこと)、sw.js を登録してオフラインで開き直しても SoundFont で鳴ること(古い名前が `<app>-audio` から消えること)、`file://` で発振器になること。手順は gradus-dojo の `CLAUDE.md`「音源」。T62 で: `file://` で開いて長い音を鳴らし、途中で止めて 0.7 秒後の出力の大きさが 0 に近いこと(0.2.0 では止める前のほぼ同じ大きさで鳴り続けた)。T91 から: 時計を変えたら reharm-dojo の `node tools/clock-timing.mjs`(1回目の時刻が前と同じ、くり返しの継ぎ目に間が無い)と、ブラウザでくり返し・テンポの変更・止める。T110 から: ⚙ の3つの音色(チャーチオルガン=追加のセット・電子オルガン・電子オルガン(やわらか))で再生し、選んだ音色が再読み込みの後も残ること |
| RH(reharm-dojo、dev、2026-11-29。T56・T62・T91) | 0.5.0(基本のセットだけ。2026-12-05 に 0.3.0 から。再生の時計 `clock.js` も、T91) | `node --test test/playback.test.mjs`(音の列が、発振器の時代の `tone()` の呼び出しの記録と同じ時刻・音高・長さ・強さ)。ブラウザ(http://localhost)で7つの伴奏スタイルの再生・くり返し・止める・テンポとメロディの割合の変更が、エラー無し・`stats()` の late・dropped が 0。初めて開いて待つと先に読まれること。手順は reharm-dojo の `CLAUDE.md`「音源」。T62 で: `file://` で開いて長い音を鳴らし、途中で止めて 0.7 秒後の出力の大きさが 0 に近いこと(0.2.0 では止める前のほぼ同じ大きさで鳴り続けた) |
| VL(voice-leading-dojo、dev。T54・T60) | 0.3.0(追加のセット `dojo-organ-1.sf2` も。2026-11-29 に 0.2.0 から) | `node --test`(`test/playback.test.mjs`: 純正律の各音の高さが発振器のころと 0.1 セント以内、時刻と長さが同じ。`baseline/examples.json` は変わらない)。ブラウザ(http://localhost)で全体の再生・1和音・聴き比べ(平均律 → 純正律の文言が音に合わせて変わる)・止める・入力した音・音色の切り替え(オルガン・フルート・ピアノ、保存)、起動の 1.5 秒後に先に読むこと、コンソールエラー無し。T60 で: 4つの音色(チャーチオルガン・ピアノ・ハモリ道場のオルガン・やわらか)それぞれで、純正律の各音が発振器のころと 0.1 セント以内(予約の部品と、合成の2つは発振器まで)。ブラウザで4つの音色の再生・聴き比べ、保存の `flute` がオルガンになること |
| VO(voicing-dojo、dev。T57・T62・T75・T92 `9c76ff8`) | 0.6.1(基本のセット。2026-12-05 に 0.4.1 から。再生の時計 `clock.js` と hold も、T92) | `node --test`(`test/harness.mjs` は DojoAudio のスタブに本物の `clock.js` を載せる。予約した音を `[パート, MIDI 番号, 長さ, 時刻, 強さ]` で残す)。時計を変えたら `node tools/accomp-compare.mjs --base <前の版>`(伴奏の音の列が前と同じ)。ブラウザ(http://localhost)で通しプレイ(カノン進行の全12調・96和音を外さずに結果の画面まで)、SoundFont で鳴る・間に合わなかった予約 0、CDN へのつなぎ無し、`file://` で発振器、コンソールエラー無し。T62 で: `file://` で開いて長い音を鳴らし、途中で止めて 0.7 秒後の出力の大きさが 0 に近いこと(0.2.0 では止める前のほぼ同じ大きさで鳴り続けた) |
| RY(rhythm-dojo、dev `fdc3b62`。T72・T74 `69c544e`) | 0.4.1(基本のセットと追加のセット `dojo-rhythm-1.sf2`。T74 で 0.4.0 から) | 予約した時刻と鳴り始めの差を前の版と比べる(一定拍で 0.5 ms 以内)、遅延補正を理想のタイミングで走らせて前と同じ値、全モード・全ステップの組み立て、`file://` で発振器。新しい音色を足したら鳴り始めの遅れを測ってアプリの `PRE` に |
