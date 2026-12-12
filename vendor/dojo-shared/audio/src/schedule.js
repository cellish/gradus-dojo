/* dojo-shared audio — schedule.js
 * Turns note lists into the worklet's event messages. Pure: no Web Audio, no timers; every call
 * takes the current AudioContext time (`now`, seconds), so Node tests can drive it directly.
 * audio.js owns the timers and posts the messages (audio/docs/DESIGN.md 2.2, 2.3).
 *
 * Message: [frame, type, channel, data1, data2]
 *   frame 0 = apply now (before anything scheduled); otherwise the absolute output frame,
 *   counted the way the worklet renders: frame = round(time * sampleRate) + 1.
 *   type: EV.NOTE_OFF 0, NOTE_ON 1, CC 2, ALL_NOTES_OFF 3, PROGRAM 4, CLEAR_PENDING 5, SET_SLOT 6
 *   (the first six are adlib-dojo's adm_ringbuffer.h values; SET_SLOT is audio/native/synth.c's).
 *
 * Channels (synth.c creates 0..63 in every SoundFont):
 *   0..15  one per part, in the order parts are first set up. Notes without cents play here.
 *   16..63 tuning channels: a note with cents gets a channel retuned by RPN fine tune. A channel
 *          is only retuned once its previous notes have had `release` seconds to die away,
 *          because retuning bends every voice still sounding on it (checked in T44). Notes with
 *          the same part and cents share a channel.
 *
 * Overlapping notes with the same key on one channel are fine: TinySoundFont's note-off ends the
 * oldest matching voice, so each note's own on/off pair stays matched.
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoAudio = Object.assign(root.DojoAudio || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EV = { NOTE_OFF: 0, NOTE_ON: 1, CC: 2, ALL_NOTES_OFF: 3, PROGRAM: 4, CLEAR_PENDING: 5, SET_SLOT: 6 };
  // Synthesised timbres (audio 0.3.0): a part with {synth} plays on the oscillator engine instead of
  // a SoundFont. Its channels get slot SYNTH_SLOT and the synth's index as the program, so the player
  // can route them (createRouter) and osc.js picks the harmonic table. Tables live in osc.js.
  const SYNTHS = ['ha-organ', 'ha-soft'];
  const SYNTH_SLOT = 2;
  const ALL_CHANNELS = 255;
  const PART_CHANNELS = 16, TUNING_FIRST = 16, CHANNELS = 64;
  // Below this a cents offset is treated as none (1/8192 semitone is the RPN step, ~0.012 cents).
  const CENTS_EPS = 0.006;

  function check(cond, msg) { if (!cond) throw new Error('DojoAudio: ' + msg); }

  // RPN fine tune: data entry value 8192 = no change, the full 14-bit range is -100..+100 cents.
  function fineTuneValue(cents) {
    check(typeof cents === 'number' && isFinite(cents) && cents > -100 && cents < 100, `cents must be between -100 and 100 (got ${cents})`);
    return Math.max(0, Math.min(16383, Math.round(8192 + cents / 100 * 8192)));
  }
  function fineTuneMsgs(frame, ch, cents) {
    const v = fineTuneValue(cents);
    return [[frame, EV.CC, ch, 101, 0], [frame, EV.CC, ch, 100, 1], [frame, EV.CC, ch, 6, v >> 7], [frame, EV.CC, ch, 38, v & 127]];
  }
  // CC7 goes through TinySoundFont's cube curve; the cube root makes `volume` a linear gain.
  const volumeCC = (v) => Math.round(127 * Math.cbrt(Math.max(0, Math.min(1, v))));
  const panCC = (p) => Math.round(64 + 63 * Math.max(-1, Math.min(1, p)));
  const velocity = (v) => Math.max(1, Math.min(127, Math.round((v == null ? 0.8 : v) * 127)));

  function normPart(cfg) {
    const c = Object.assign({ program: 0, drums: false, volume: 1, pan: 0, slot: 0 }, cfg || {});
    if (c.synth != null) {
      check(SYNTHS.includes(c.synth), `synth must be one of ${SYNTHS.join(', ')} (got ${c.synth})`);
      return Object.assign(c, { slot: SYNTH_SLOT, program: SYNTHS.indexOf(c.synth), drums: false });
    }
    check(Number.isInteger(c.program) && c.program >= 0 && c.program < 128, `program must be 0..127 (got ${c.program})`);
    check(c.slot === 0 || c.slot === 1, `slot must be 0 or 1 (got ${c.slot})`);
    return c;
  }

  /* createRouter() → { route(msgs) → { synth, other } }
   * Splits messages between the oscillator engine (channels set to SYNTH_SLOT) and the SoundFont
   * engine (the rest), remembering each channel's slot from the SET_SLOT messages it has seen, in
   * order. A CLEAR_PENDING for all channels goes to both. */
  function createRouter() {
    const synthCh = new Set();
    return {
      route(msgs) {
        const synth = [], other = [];
        for (const m of msgs) {
          if (m[1] === EV.SET_SLOT) { if (m[3] === SYNTH_SLOT) synthCh.add(m[2]); else synthCh.delete(m[2]); }
          if (m[1] === EV.CLEAR_PENDING && m[2] === ALL_CHANNELS) { synth.push(m); other.push(m); continue; }
          (synthCh.has(m[2]) ? synth : other).push(m);
        }
        return { synth, other };
      },
      isSynth: (ch) => synthCh.has(ch),
    };
  }
  // The messages that make channel `ch` sound like part config `c`.
  function setupMsgs(frame, ch, c) {
    return [[frame, EV.SET_SLOT, ch, c.slot, 0], [frame, EV.PROGRAM, ch, c.program, c.drums ? 1 : 0],
      [frame, EV.CC, ch, 7, volumeCC(c.volume)], [frame, EV.CC, ch, 10, panCC(c.pan)]];
  }

  function normNote(e, at) {
    check(e && Number.isInteger(e.midi) && e.midi >= 0 && e.midi < 128, `midi must be an integer 0..127 (got ${e && e.midi})`);
    check(typeof e.t === 'number' && isFinite(e.t), `t must be a number of seconds (got ${e.t})`);
    check(typeof e.dur === 'number' && e.dur > 0, `dur must be a positive number of seconds (got ${e.dur})`);
    const cents = e.cents == null ? 0 : e.cents;
    fineTuneValue(cents);
    return { start: at + e.t, end: at + e.t + e.dur, midi: e.midi, vel: velocity(e.vel), part: e.part, cents };
  }

  /* createPlanner(opts) → planner
   *   opts: { sampleRate (required), lookahead = 0.15 s, release = 3 s (how long a tuning channel
   *           stays untouched after its last note-off) }
   */
  function createPlanner(opts) {
    const o = Object.assign({ lookahead: 0.15, release: 3 }, opts || {});
    check(o.sampleRate > 0, 'sampleRate is required');
    const frameOf = (t) => Math.round(t * o.sampleRate) + 1;
    const parts = new Map();   // name -> { ch, cfg }
    const tuning = [];         // per tuning channel: { part, cents, freeAt }
    for (let ch = TUNING_FIRST; ch < CHANNELS; ch++) tuning.push({ ch, part: null, cents: null, freeAt: -Infinity });
    let queue = [];            // notes not yet sent, sorted by start
    let live = new Map(), nextId = 1;   // noteOn ids -> { ch, midi }

    function part(name) {
      const p = parts.get(name);
      check(p, `unknown part "${name}" (call setPart first)`);
      return p;
    }
    // Picks the channel for a note and returns [channel, setup messages].
    function channelFor(n) {
      const p = part(n.part);
      if (Math.abs(n.cents) < CENTS_EPS) return [p.ch, []];
      const key = Math.round(n.cents / CENTS_EPS);
      let c = tuning.find((x) => x.part === n.part && x.cents === key);
      if (!c) {
        // The free channel that has been free longest; if none is free, cut the oldest.
        const free = tuning.filter((x) => x.freeAt <= n.start).sort((a, b) => a.freeAt - b.freeAt);
        c = free[0] || tuning.slice().sort((a, b) => a.freeAt - b.freeAt)[0];
        const f = frameOf(n.start), msgs = [];
        if (c.freeAt > n.start) msgs.push([f, EV.CC, c.ch, 120, 0]);   // all sound off: stop what still rings
        msgs.push(...setupMsgs(f, c.ch, p.cfg), ...fineTuneMsgs(f, c.ch, n.cents));
        c.part = n.part; c.cents = key;
        c.freeAt = Math.max(c.freeAt, n.end + o.release);
        return [c.ch, msgs];
      }
      c.freeAt = Math.max(c.freeAt, n.end + o.release);
      return [c.ch, []];
    }

    return {
      sampleRate: o.sampleRate,
      frameOf,
      /* Sets up a part (new or changed). Returns messages to apply now. Tuning channels of this
       * part are forgotten, so the next tuned note sets its channel up again. */
      setPart(name, cfg) {
        check(typeof name === 'string' && name, 'part name must be a non-empty string');
        const c = normPart(cfg);
        let p = parts.get(name);
        const release = [];
        if (!p) {
          check(parts.size < PART_CHANNELS, `at most ${PART_CHANNELS} parts`);
          p = { ch: parts.size, cfg: c };
          parts.set(name, p);
        } else {
          // A note-off goes to the engine the channel is bound to when it arrives. If the part moves to
          // another slot (or between the SoundFont and the oscillators), the note-offs already queued
          // would reach the new engine and the notes ringing in the old one would never be released
          // (heard as a held damper pedal). So release them in the old engine first, before SET_SLOT.
          if (p.cfg.slot !== c.slot) {
            release.push([0, EV.ALL_NOTES_OFF, p.ch, 0, 0]);
            tuning.forEach((x) => { if (x.part === name) release.push([0, EV.ALL_NOTES_OFF, x.ch, 0, 0]); });
          }
          p.cfg = c;
        }
        tuning.forEach((x) => { if (x.part === name) { x.part = null; x.cents = null; } });
        return release.concat(setupMsgs(0, p.ch, c));
      },
      parts() { return [...parts.keys()]; },
      /* For a fresh engine (switching from the oscillators to the SoundFont): returns the setup
       * of every part as messages to apply now, and forgets how tuning channels were set. */
      resetChannels() {
        tuning.forEach((x) => { x.part = null; x.cents = null; x.freeAt = -Infinity; });
        const out = [];
        for (const p of parts.values()) out.push(...setupMsgs(0, p.ch, p.cfg));
        return out;
      },
      channelOf(name) { return part(name).ch; },
      /* Queues notes [{t, midi, dur, vel?, part, cents?}], t and dur in seconds, t relative to
       * `at` (AudioContext time). Throws on a malformed note (nothing is queued then). */
      add(events, at) {
        const ns = events.map((e) => normNote(e, at));
        ns.forEach((n) => part(n.part));
        queue = queue.concat(ns).sort((a, b) => a.start - b.start);
        return ns.length;
      },
      /* Messages for every queued note that starts before now + lookahead. Notes whose start has
       * already passed are still sent (the worklet counts them as late and plays them at once). */
      pump(now) {
        const until = now + o.lookahead, out = [];
        let k = 0;
        while (k < queue.length && queue[k].start < until) {
          const n = queue[k++];
          const [ch, setup] = channelFor(n);
          out.push(...setup, [frameOf(n.start), EV.NOTE_ON, ch, n.midi, n.vel], [frameOf(n.end), EV.NOTE_OFF, ch, n.midi, 0]);
        }
        queue = queue.slice(k);
        return out;
      },
      pending() { return queue.length; },
      nextStart() { return queue.length ? queue[0].start : null; },
      /* Plays a note at once (MIDI keyboard, on-screen keys). Returns { id, msgs }. */
      noteOn(midi, opt, now) {
        const n = normNote({ t: 0, dur: 1e9, midi, vel: opt && opt.vel, part: opt && opt.part, cents: opt && opt.cents }, now);
        const [ch, setup] = channelFor(n);
        const id = nextId++;
        live.set(id, { ch, midi, cents: n.cents, part: n.part });
        return { id, msgs: setup.map((m) => [0, m[1], m[2], m[3], m[4]]).concat([[0, EV.NOTE_ON, ch, midi, n.vel]]) };
      },
      noteOff(id, now) {
        const l = live.get(id);
        if (!l) return [];
        live.delete(id);
        if (Math.abs(l.cents) >= CENTS_EPS) {
          const c = tuning.find((x) => x.ch === l.ch);
          if (c) c.freeAt = now + o.release;
        }
        return [[0, EV.NOTE_OFF, l.ch, l.midi, 0]];
      },
      /* Drops queued notes and silences what was sent: of one part, or of everything when
       * `name` is omitted. `hard` cuts sound at once (CC120) instead of letting it release. */
      stop(name, hard) {
        const mine = (pn) => name == null || pn === name;
        queue = queue.filter((n) => !mine(n.part));
        const chans = [];
        for (const [pn, p] of parts) if (mine(pn)) chans.push(p.ch);
        for (const c of tuning) if (c.part != null && mine(c.part)) chans.push(c.ch);
        for (const [id, l] of live) if (mine(l.part)) live.delete(id);
        const out = [];
        if (name == null) out.push([0, EV.CLEAR_PENDING, ALL_CHANNELS, ALL_CHANNELS, 0]);
        for (const ch of chans) {
          if (name != null) out.push([0, EV.CLEAR_PENDING, ch, ch, 0]);
          out.push(hard ? [0, EV.CC, ch, 120, 0] : [0, EV.ALL_NOTES_OFF, ch, 0, 0]);
        }
        // Scheduled setup messages of tuning channels may have been dropped with the notes, so
        // forget what those channels were set to.
        for (const c of tuning) if (c.part != null && mine(c.part)) { c.part = null; c.cents = null; }
        return out;
      },
    };
  }

  return { EV, CHANNELS, PART_CHANNELS, TUNING_FIRST, SYNTHS, SYNTH_SLOT, fineTuneValue, createPlanner, createRouter };
});
