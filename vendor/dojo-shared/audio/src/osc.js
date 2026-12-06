/* dojo-shared audio — osc.js
 * A plain Web Audio stand-in for the SoundFont engine, used when the worklet cannot run (file://,
 * no AudioWorklet or WebAssembly, a failed download) and while the SoundFont is still loading
 * (audio/docs/DESIGN.md 2.4). It reads the same messages as synth.wasm, so schedule.js does not
 * care which engine plays: program changes pick one of a few simple timbres, CC7/CC10 set volume
 * and pan, RPN fine tune shifts the pitch (so cents work here too), and drum channels make short
 * noise and sine hits.
 * It is also the engine for the synthesised timbres (audio 0.3.0): channels set to slot 2 play one
 * of SYNTH_TABLES, whether or not the SoundFont is in use (audio.js routes them here).
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoAudio = Object.assign(root.DojoAudio || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EV = { NOTE_OFF: 0, NOTE_ON: 1, CC: 2, ALL_NOTES_OFF: 3, PROGRAM: 4, CLEAR_PENDING: 5, SET_SLOT: 6 };

  // Timbre families by General MIDI program: harmonic amplitudes, whether the sound decays like a
  // struck string, and the release time. Close to the oscillator sounds the apps use today.
  function family(program) {
    if (program >= 32 && program < 40) return { amps: [1, 0.5, 0.18, 0.06, 0.02], decay: 0.9, sustain: 0.35, release: 0.12 };   // bass
    if (program >= 16 && program < 24) return { amps: [1, 0.55, 0.32, 0.26, 0.1, 0.1, 0, 0.09], decay: 0, sustain: 1, release: 0.08 };   // organ
    if (program >= 4 && program < 8) return { amps: [1, 0.3, 0.12, 0.05], decay: 1.4, sustain: 0.2, release: 0.3 };   // electric piano
    return { amps: [1, 0.42, 0.2, 0.1, 0.055, 0.025, 0.012], decay: 1.2, sustain: 0.18, release: 0.25 };   // piano and the rest
  }

  /* Harmonic tables of the synthesised timbres, in schedule.js's SYNTHS order. They are the
   * harmony app's (harmony-dojo singing.html organWave and softWave; the same tables the author
   * listened to in overview/experiments/timbre-compare). The harmony app's `boost` (raising the
   * harmonic that beats, per interval) is left out: it depends on the interval being practised.
   * level: a gain so a note peaks about as high as the SoundFont church organ at the same velocity
   * (a PeriodicWave is normalised to peak 1; rendered through synth-1.wasm at velocity 0.8, the
   * church organ of dojo-organ-1.sf2 peaked at 1.59-1.70 times this engine's level for C3, C4, C5).
   * The author balances them by ear on the demo page. */
  const SYNTH_TABLES = [
    { name: 'ha-organ', N: 16, amp: (n) => ({ 1: 1, 2: 0.55, 3: 0.32, 4: 0.26, 5: 0.1, 6: 0.1, 8: 0.09 }[n] ?? (n <= 12 ? 0.25 / (n * n) : 0)), attack: 0.03, release: 0.08, level: 1.6 },
    { name: 'ha-soft', N: 10, amp: (n) => ({ 1: 1, 2: 0.38, 3: 0.17, 4: 0.08 }[n] ?? 0.4 / (n * n * n)), attack: 0.04, release: 0.15, level: 1.6 },
  ];
  const tableAmps = (t) => Array.from({ length: t.N }, (_, i) => t.amp(i + 1));
  const SYNTH_SLOT = 2;

  function createOscEngine(ctx, out) {
    const ch = [];   // per channel: { program, drums, gain, pan, rpn, data, cents }
    const chan = (c) => ch[c] || (ch[c] = { program: 0, drums: false, slot: 0, gain: 1, pan: 0, rpn: 0x3fff, data: 8192, cents: 0 });
    let voices = [];   // { c, key, start, nodes, gain, released }
    const waves = new Map();
    let noise = null;
    const timeOf = (frame) => (frame <= 0 ? ctx.currentTime : (frame - 1) / ctx.sampleRate);

    function wave(amps) {
      const k = amps.join();
      if (!waves.has(k)) {
        const re = new Float32Array(amps.length + 1), im = new Float32Array(amps.length + 1);
        amps.forEach((a, i) => { im[i + 1] = a; });
        waves.set(k, ctx.createPeriodicWave(re, im));
      }
      return waves.get(k);
    }
    function noiseBuffer() {
      if (!noise) {
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      return noise;
    }
    function output(c, t) {
      const g = ctx.createGain();
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner(); p.pan.setValueAtTime(c.pan, t);
        g.connect(p); p.connect(out);
      } else g.connect(out);
      return g;
    }

    function noteOn(cn, key, vel, t) {
      const c = chan(cn), level = (vel / 127) * c.gain * 0.22;
      if (level <= 0) return;
      const g = output(c, t), nodes = [];
      if (c.drums) {
        // Kick 35/36, snare 37-40, everything else a hi-hat or cymbal-like noise.
        if (key <= 36) {
          const o = ctx.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
          o.connect(g); nodes.push(o);
          g.gain.setValueAtTime(level * 2.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        } else {
          const n = ctx.createBufferSource(); n.buffer = noiseBuffer();
          const f = ctx.createBiquadFilter(); f.type = key <= 40 ? 'bandpass' : 'highpass'; f.frequency.value = key <= 40 ? 1800 : 7000;
          n.connect(f); f.connect(g); nodes.push(n);
          const len = key <= 40 ? 0.18 : key === 46 || key === 51 ? 0.5 : 0.06;
          g.gain.setValueAtTime(level * (key === 51 ? 0.6 : 1.2), t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        }
        nodes.forEach((x) => { x.start(t); x.stop(t + 0.6); });
        // release: the fade when everything is stopped (stop()); without it releaseNow gave setTargetAtTime a NaN.
        voices.push({ c: cn, key, start: t, nodes, gain: g, released: true, endAt: t + 0.3, release: 0.03 });
        return;
      }
      if (c.slot === SYNTH_SLOT && SYNTH_TABLES[c.program]) {
        // A sustained synthesised timbre: steady level until the note-off, no decay.
        const tb = SYNTH_TABLES[c.program], o = ctx.createOscillator(), lv = level * tb.level;
        o.setPeriodicWave(wave(tableAmps(tb)));
        o.frequency.setValueAtTime(440 * Math.pow(2, (key - 69 + c.cents / 100) / 12), t);
        o.connect(g); o.start(t);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(lv, t + tb.attack);
        voices.push({ c: cn, key, start: t, nodes: [o], gain: g, release: tb.release, released: false });
        return;
      }
      const fam = family(c.program), o = ctx.createOscillator();
      o.setPeriodicWave(wave(fam.amps));
      o.frequency.setValueAtTime(440 * Math.pow(2, (key - 69 + c.cents / 100) / 12), t);
      o.connect(g); o.start(t);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.01);
      if (fam.decay) g.gain.setTargetAtTime(level * fam.sustain, t + 0.01, fam.decay / 3);
      voices.push({ c: cn, key, start: t, nodes: [o], gain: g, release: fam.release, released: false });
    }
    function release(v, t) {
      if (v.released) return;
      v.released = true;
      const at = Math.max(t, v.start + 0.02);
      v.endAt = at + v.release;
      v.gain.gain.cancelScheduledValues(at);
      v.gain.gain.setTargetAtTime(0, at, v.release / 3);
      v.nodes.forEach((x) => x.stop(at + v.release * 2));
    }
    // Silence a voice that already has its note-off scheduled (every scheduled note does): ramp
    // its gain down from t again. Its oscillator keeps its scheduled stop; calling stop() twice throws.
    function releaseNow(v, t) {
      if (!v.released) return release(v, t);
      if (v.endAt != null && v.endAt <= t) return;
      const at = Math.max(t, v.start + 0.02);
      v.gain.gain.cancelScheduledValues(at);
      v.gain.gain.setTargetAtTime(0, at, v.release / 3);
      v.endAt = Math.min(v.endAt == null ? Infinity : v.endAt, at + v.release);
    }
    function cut(v) {
      const now = ctx.currentTime;
      // The gain goes to 0 too: stop() throws on a node whose stop is already scheduled.
      try { v.gain.gain.cancelScheduledValues(now); v.gain.gain.setValueAtTime(0, now); } catch (e) { /* ignore */ }
      v.nodes.forEach((x) => { try { x.stop(); } catch (e) { /* already stopped */ } });
      v.released = true;
      v.endAt = Math.min(v.endAt == null ? Infinity : v.endAt, now);
    }
    function prune() {
      const now = ctx.currentTime;
      voices = voices.filter((v) => !(v.released && now - v.start > 10));
    }

    function apply(m) {
      const [frame, type, cn, d1, d2] = m, t = Math.max(ctx.currentTime, timeOf(frame)), c = chan(cn);
      if (type === EV.NOTE_ON) return noteOn(cn, d1, d2, t);
      if (type === EV.NOTE_OFF) {
        // Like TinySoundFont: end the oldest held voice with this key.
        const v = voices.find((x) => x.c === cn && x.key === d1 && !x.released);
        if (v) release(v, t);
      } else if (type === EV.PROGRAM) { c.program = d1; c.drums = !!d2; }
      else if (type === EV.SET_SLOT) c.slot = d1;
      else if (type === EV.ALL_NOTES_OFF) voices.filter((v) => v.c === cn).forEach((v) => releaseNow(v, t));
      else if (type === EV.CLEAR_PENDING) {
        const now = ctx.currentTime;
        voices.filter((v) => (d1 === 255 || v.c === d1) && v.start > now).forEach(cut);
      } else if (type === EV.CC) {
        if (d1 === 7) c.gain = Math.pow(d2 / 127, 3);
        else if (d1 === 10) c.pan = (d2 - 64) / 63;
        else if (d1 === 120) voices.filter((v) => v.c === cn).forEach(cut);
        else if (d1 === 101) c.rpn = (c.rpn & 0x7f) | (d2 << 7);
        else if (d1 === 100) c.rpn = (c.rpn & 0x3f80) | d2;
        else if (d1 === 6 || d1 === 38) {
          c.data = d1 === 6 ? (c.data & 0x7f) | (d2 << 7) : (c.data & 0x3f80) | d2;
          if (c.rpn === 1) c.cents = (c.data - 8192) / 8192 * 100;
        }
      }
    }

    return {
      kind: 'osc',
      post(msgs) { msgs.forEach(apply); prune(); },
      // Voices sounding now: started, and not yet past their scheduled end. (`released` only says a
      // note-off has been scheduled, which may still lie in the future.)
      voices() { const now = ctx.currentTime; return voices.filter((v) => v.start <= now && (v.endAt == null || v.endAt > now)).length; },
    };
  }

  return { createOscEngine, SYNTH_TABLES, synthAmps: (name) => { const t = SYNTH_TABLES.find((x) => x.name === name); return t ? tableAmps(t) : null; } };
});
