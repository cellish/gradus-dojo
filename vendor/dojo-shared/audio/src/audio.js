/* dojo-shared audio — audio.js
 * DojoAudio.create(opts) → player: the part apps call (audio/docs/DESIGN.md 2.2).
 * Load order: schedule.js, osc.js, (clock.js,) audio.js (worklet.js is loaded by the player itself;
 * clock.js only for player.clock()).
 *
 * The player knows nothing about chords, keys or scores (D21): it takes notes as
 * {t, midi, dur, vel, part, cents} and plays them through TinySoundFont in an AudioWorklet, or
 * through plain oscillators when that cannot run. Timing comes from schedule.js; this file owns
 * the AudioContext, the master chain, loading, and the look-ahead timer.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode ? Object.assign({}, require('./schedule.js'), require('./osc.js'), require('./clock.js')) : root.DojoAudio;
  if (!deps || !deps.createPlanner || !deps.createOscEngine) throw new Error('audio.js must be loaded after schedule.js and osc.js');
  const ns = factory(deps);
  if (isNode) module.exports = ns;
  else root.DojoAudio = Object.assign(root.DojoAudio || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (D) {
  'use strict';

  const VERSION = '0.8.1';
  const DEFAULTS = {
    base: '',                          // URL of the audio/ directory, ending in '/' (e.g. 'vendor/dojo-shared/audio/')
    sf2: 'assets/dojo-basic-2.sf2',    // relative to base; numbered: see audio/docs/DESIGN.md 2.5
    extra: null,                       // optional second SoundFont (slot 1), relative to base
    wasm: 'assets/synth-1.wasm',
    worklet: 'src/worklet.js',
    parts: {},                         // name -> {program, drums, volume, pan, slot}
    lookahead: 0.15, interval: 0.025,  // seconds; the web-proto measured these (REPORT.md)
    release: 3,
    volume: 0.8, reverb: 0.12, compressor: true,
    fallback: 'osc',                   // 'osc' or 'none' (stay silent instead)
  };

  /* ---- Fetching the engine and SoundFonts, shared by prefetch() and unlock() ----
   * Bytes are kept per absolute URL for the life of the page, so a prefetch started at start-up
   * and the unlock() after the first click read each file once. A failed fetch is forgotten, so a
   * later call tries again. */
  const fetched = new Map();   // absolute URL -> Promise<ArrayBuffer>
  function envOf(env) {
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    const e = Object.assign({ fetch: g.fetch && g.fetch.bind(g), navigator: g.navigator, location: g.location }, env || {});
    if (!e.baseURI) e.baseURI = (typeof document !== 'undefined' && document.baseURI) || (e.location && e.location.href) || undefined;
    return e;
  }
  const urlOf = (o, p, e) => new URL(o.base + p, e.baseURI).href;
  function fetchOnce(url, e) {
    if (fetched.has(url)) return fetched.get(url);
    const p = e.fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      return r.arrayBuffer();
    });
    p.catch(() => fetched.delete(url));
    fetched.set(url, p);
    return p;
  }
  // Why not to fetch ahead: the person asked to save data, or the page is a file (fetch fails there).
  function whyNoPrefetch(e) {
    if (e.navigator && e.navigator.connection && e.navigator.connection.saveData) return 'save-data';
    if (e.location && e.location.protocol === 'file:') return 'file';
    if (typeof e.fetch !== 'function') return 'no-fetch';
    return null;
  }
  /* prefetch(opts, env?) → Promise<{state: 'done' | 'skipped' | 'failed', reason?}>
   * Fetches synth-N.wasm and the SoundFont(s) named in opts (the same opts as create) without an
   * AudioContext, so it needs no user gesture. Call it once the page has settled (requestIdleCallback
   * or a few seconds after start); a later unlock() then starts on the SoundFont at once instead of
   * the oscillators. `env` replaces fetch / navigator / location / baseURI (for tests). */
  function prefetch(options, env) {
    const o = Object.assign({}, DEFAULTS, options || {}), e = envOf(env);
    const why = whyNoPrefetch(e);
    if (why) return Promise.resolve({ state: 'skipped', reason: why });
    const paths = [o.wasm, o.sf2].concat(o.extra ? [o.extra] : []);
    return Promise.all(paths.map((p) => fetchOnce(urlOf(o, p, e), e)))
      .then(() => ({ state: 'done' }), (err) => ({ state: 'failed', reason: String(err && err.message || err) }));
  }

  // A short synthetic room, like the reverbs the apps build today (no impulse response files).
  function roomImpulse(ctx, seconds) {
    const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = lp * Math.pow(1 - i / len, 2.6); }
    }
    return buf;
  }

  function create(options) {
    const o = Object.assign({}, DEFAULTS, options || {});
    const listeners = new Set();
    let ctx = null, master = null, planner = null, engine = null, osc = null, node = null, synthEng = null;
    const router = D.createRouter();   // synthesised parts (slot 2) go to synthEng, the rest to engine
    let timer = null, unlocking = null, loadedResolve, reqId = 1;
    const waiting = new Map();   // worklet request id -> {resolve, reject}
    // Keyboard notes (noteOn) by id -> the engine that started them. A note pressed while the SoundFont loads
    // starts on the oscillators; if the switch comes before its noteOff, that note-off must still reach the
    // oscillators, or the note rings on (QUEUE T130). Scheduled notes need no such book: schedule() sends a
    // note's on and off together, to one engine.
    const keyEngine = new Map();
    const engineOf = (ch) => (router.isSynth(ch) ? synthEng : engine);
    const player = { state: 'idle', reason: null, onstate: null };
    player.loaded = new Promise((res) => { loadedResolve = res; });

    function setState(s, reason) {
      player.state = s; player.reason = reason || null;
      if (typeof player.onstate === 'function') player.onstate(s, player.reason);
      if (s === 'sf2' || s === 'osc' || s === 'silent') loadedResolve(s);
    }
    function send(msgs) {
      if (!msgs.length) return;
      const r = router.route(msgs);
      if (r.synth.length && synthEng) synthEng.post(r.synth);
      if (r.other.length && engine) engine.post(r.other);
    }
    function pump() { if (planner) send(planner.pump(ctx.currentTime)); }
    function needCtx() { if (!ctx) throw new Error('DojoAudio: call unlock() first (in a click or key handler)'); }
    function ask(msg, transfer) {
      const id = reqId++;
      return new Promise((resolve, reject) => {
        waiting.set(id, { resolve, reject });
        node.port.postMessage(Object.assign({ id }, msg), transfer || []);
      });
    }

    function buildMaster() {
      master = ctx.createGain(); master.gain.value = o.volume;
      let tail = ctx.destination;
      if (o.compressor) {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4;
        comp.connect(ctx.destination); tail = comp;
      }
      master.connect(tail);
      if (o.reverb > 0) {
        const conv = ctx.createConvolver(), wet = ctx.createGain();
        conv.buffer = roomImpulse(ctx, 1.3); wet.gain.value = o.reverb;
        master.connect(conv); conv.connect(wet); wet.connect(tail);
      }
    }

    // Starts the worklet, loads synth.wasm and the SoundFont(s), then switches from the
    // oscillators to the SoundFont. Any failure leaves the oscillators playing.
    async function loadSynth() {
      const e = envOf(), url = (p) => urlOf(o, p, e);
      // The bytes go to the worklet as transfers, which empties the buffer, so send a copy and keep
      // the fetched one for any other player on the page.
      const fetchBytes = async (p) => (await fetchOnce(url(p), e)).slice(0);
      const [wasm, sf2] = await Promise.all([fetchBytes(o.wasm), fetchBytes(o.sf2), ctx.audioWorklet.addModule(url(o.worklet))]);
      node = new AudioWorkletNode(ctx, 'dojo-synth', { numberOfInputs: 0, outputChannelCount: [2] });
      await new Promise((resolve, reject) => {
        node.port.onmessage = (e) => {
          const m = e.data, w = m.id != null && waiting.get(m.id);
          if (m.type === 'ready') return resolve();
          if (w) { waiting.delete(m.id); return m.type === 'error' ? w.reject(new Error(m.message)) : w.resolve(m); }
          if (m.type === 'error') reject(new Error(m.message));
        };
        node.port.postMessage({ type: 'init', wasm }, [wasm]);
      });
      await ask({ type: 'load', slot: 0, sf2 }, [sf2]);
      if (o.extra) { const ex = await fetchBytes(o.extra); await ask({ type: 'load', slot: 1, sf2: ex }, [ex]); }
      node.connect(master);
      const sf = { kind: 'sf2', post(msgs) { node.port.postMessage({ type: 'events', events: msgs }); } };
      // Notes already sent keep playing on the oscillators; everything from here on is the SoundFont's.
      engine = sf;
      send(planner.resetChannels());
      setState('sf2');
    }

    function whyNoSynth() {
      if (typeof location !== 'undefined' && location.protocol === 'file:') return 'file';
      if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return 'no-worklet';
      if (typeof WebAssembly === 'undefined') return 'no-wasm';
      return null;
    }

    /* unlock() → Promise<state>. Call it from a click or key handler (browsers only start audio
     * after a user gesture). It resolves as soon as sound can play: on the oscillators while the
     * SoundFont loads in the background (player.loaded resolves when that settles). */
    player.unlock = function () {
      if (unlocking) { if (ctx && ctx.state === 'suspended') ctx.resume(); return unlocking; }
      unlocking = (async () => {
        const C = typeof AudioContext !== 'undefined' ? AudioContext : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);
        if (!C) { setState('silent', 'no-webaudio'); return player.state; }
        ctx = new C({ latencyHint: 'interactive' });
        if (ctx.state === 'suspended') ctx.resume();
        buildMaster();
        planner = D.createPlanner({ sampleRate: ctx.sampleRate, lookahead: o.lookahead, release: o.release });
        for (const [name, cfg] of Object.entries(o.parts)) planner.setPart(name, cfg);
        osc = o.fallback === 'osc' ? D.createOscEngine(ctx, master) : { kind: 'none', post() {} };
        // Synthesised timbres always play on oscillators, from the first note, SoundFont or not.
        synthEng = osc.kind === 'osc' ? osc : D.createOscEngine(ctx, master);
        engine = osc;
        send(planner.resetChannels());
        timer = setInterval(pump, o.interval * 1000);
        const why = whyNoSynth();
        if (why) { setState(o.fallback === 'osc' ? 'osc' : 'silent', why); return player.state; }
        setState('loading');
        loadSynth().catch((err) => {
          if (typeof console !== 'undefined') console.warn('DojoAudio: SoundFont unavailable, using oscillators:', err);
          setState(o.fallback === 'osc' ? 'osc' : 'silent', 'load-failed');
        });
        return player.state;
      })();
      return unlocking;
    };

    /* prefetch() → Promise: DojoAudio.prefetch with this player's files (no user gesture needed). */
    player.prefetch = function () { return prefetch(o); };
    /* setPart(name, {program, drums, volume, pan, slot}): before or after unlock. */
    player.setPart = function (name, cfg) {
      o.parts = Object.assign({}, o.parts, { [name]: cfg });
      if (planner) send(planner.setPart(name, cfg));
    };
    /* schedule(events, at) → {at, end}: queue notes; t and dur in seconds, t relative to `at`
     * (AudioContext time; default: a little after now). */
    player.schedule = function (events, at) {
      needCtx();
      const start = at == null ? ctx.currentTime + 0.06 : at;
      planner.add(events, start);
      pump();
      const end = events.reduce((m, e) => Math.max(m, e.t + e.dur), 0);
      return { at: start, end: start + end };
    };
    /* noteOn(midi, {part, vel, cents}) → id; noteOff(id). Sound at once (keyboards). */
    player.noteOn = function (midi, opt) {
      needCtx();
      const r = planner.noteOn(midi, opt || {}, ctx.currentTime);
      send(r.msgs);
      const on = r.msgs[r.msgs.length - 1];
      keyEngine.set(r.id, engineOf(on[2]));
      return r.id;
    };
    player.noteOff = function (id) {
      if (!planner) return;
      const msgs = planner.noteOff(id, ctx.currentTime), was = keyEngine.get(id);
      keyEngine.delete(id);
      send(msgs);
      // started on another engine (the oscillators, before the SoundFont took over): stop it there too
      if (msgs.length && was && was !== engineOf(msgs[0][2])) was.post(msgs);
    };
    /* stop(part?, {hard}): drop queued notes and silence a part, or everything. */
    player.stop = function (part, opt) {
      if (!planner) return;
      const msgs = planner.stop(part == null ? null : part, !!(opt && opt.hard));
      send(msgs);
      // Notes started on the oscillators before the switch to the SoundFont may still ring there.
      if (osc && engine !== osc && osc !== synthEng) osc.post(msgs);
      else if (osc && engine !== osc) osc.post(msgs.filter((m) => !router.isSynth(m[2])));
    };
    player.setVolume = function (v) { o.volume = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.02); };
    player.now = function () { return ctx ? ctx.currentTime : 0; };
    /* Output latency in seconds; now() - latency() is what is being heard (RY's heardNow). WebKit
     * may report too little (adlib-dojo-web-proto REPORT.md). */
    player.latency = function () { return ctx ? (ctx.baseLatency || 0) + (ctx.outputLatency || 0) : 0; };
    /* at(time, cb): call cb when the audio clock reaches `time` (e.g. a note's start, for a
     * playback cursor). Returns a function that cancels it. */
    player.at = function (time, cb) {
      needCtx();
      let h = null, done = false;
      const tick = () => {
        if (done) return;
        const left = time - ctx.currentTime;
        if (left <= 0.004) { done = true; cb(time); listeners.delete(cancel); return; }
        h = setTimeout(tick, Math.max(4, left * 1000 - 2));
      };
      const cancel = () => { done = true; clearTimeout(h); listeners.delete(cancel); };
      listeners.add(cancel);
      tick();
      return cancel;
    };
    /* stats() → Promise: the worklet's counters (late and dropped events, voices). */
    // synthVoices: notes sounding on the synthesised timbres (audio 0.3.0), which the worklet does not count.
    player.stats = function () {
      const sv = synthEng && synthEng.voices ? synthEng.voices() : 0;
      if (!node || player.state !== 'sf2') return Promise.resolve({ engine: engine ? engine.kind : null, voices: osc ? osc.voices() : 0, synthVoices: sv });
      return ask({ type: 'stats' }).then((s) => Object.assign({ engine: 'sf2', synthVoices: sv }, s));
    };
    /* clock(opts) → a playback clock on this player (clock.js, audio 0.5.0): look-ahead, loop seams,
     * pause/resume/seek/stop, tempo. See audio/docs/CLOCK.md. Needs src/clock.js loaded. */
    player.clock = function (opts) {
      if (typeof D.createClock !== 'function') throw new Error('DojoAudio: load src/clock.js before audio.js to use player.clock()');
      return D.createClock(player, opts);
    };
    player.context = function () { return ctx; };
    player.close = function () {
      clearInterval(timer); timer = null;
      listeners.forEach((c) => c());
      if (ctx) ctx.close();
      ctx = null; planner = null; engine = null; node = null; keyEngine.clear();
      setState('idle');
    };
    return player;
  }

  return { version: VERSION, create, prefetch, DEFAULTS: Object.freeze(Object.assign({}, DEFAULTS)) };
});
