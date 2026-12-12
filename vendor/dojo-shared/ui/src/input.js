/* dojo-shared ui — input.js
 * DojoUI.input: notes from Web MIDI, the PC keys and an on-screen keyboard, as one state of held notes
 * (design: ui/docs/INPUT.md 3.1; decisions D70, D71). Knows MIDI numbers, velocities and times only: no pitch
 * names (the app asks the core for them) and no sound (the app plays the note from onNote).
 *
 * The state is Voicing Dojo's noteSources: each note keeps the set of sources holding it ('midi', 'mouse',
 * 'touch-<id>', 'pc-<code>', or any name the app uses), says 'on' when the first source presses it and 'off'
 * when the last one lets go. Listeners are called at once, in the order they were registered (INPUT.md 6): an
 * app registers the listener that sounds the note first, and keeps drawing and judging out of it.
 */
(function (root, factory) {
  const ns = factory();
  if (typeof module === 'object' && module.exports) module.exports = ns;
  else root.DojoUI = Object.assign(root.DojoUI || {}, ns);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const version = '0.12.0';

  // Voicing Dojo's keys: A W S E D F T G Y H U J K O L = C to the D an octave above (e.code, so any layout)
  const PC_MAP = {
    KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6,
    KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14,
  };

  const isEditable = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable === true);
  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  /**
   * opts: pc (listen to the PC keys; default false), pcMap (e.code → semitones above the octave's C),
   * ignore(e) (true: leave this key to the app; editable targets are always left alone), octave (PC keys, 3 =
   * C3..), vel (velocity of the keys and the on-screen keyboard, default 100), autoRelease (release everything
   * when the window loses focus or the page is hidden; default true), trace (record how long each note waits
   * from its event to the first listener). env: {window, document, navigator} for tests and wrapped apps.
   */
  function create(opts = {}) {
    const env = opts.env || {};
    const win = env.window !== undefined ? env.window : (typeof window !== 'undefined' ? window : null);
    const doc = env.document !== undefined ? env.document : (typeof document !== 'undefined' ? document : null);
    const nav = env.navigator !== undefined ? env.navigator : (typeof navigator !== 'undefined' ? navigator : null);
    const pcMap = opts.pcMap || PC_MAP;
    const defVel = opts.vel == null ? 100 : opts.vel;

    const sources = new Map();      // midi → Set of sources holding it
    const velOf = new Map();        // midi → velocity of its 'on'
    const sustained = new Set();    // let go of while the pedal is down
    const pcHeld = new Map();       // e.code → the midi it pressed (so an octave change releases the right note)
    const noteFns = [], pedalFns = [], midiFns = [];
    const traces = [];
    let pedalDown = false, oct = opts.octave == null ? 3 : opts.octave;
    const offs = [];                // removers of the DOM listeners
    const listen = (t, type, fn, o) => { if (!t || !t.addEventListener) return; t.addEventListener(type, fn, o); offs.push(() => t.removeEventListener(type, fn, o)); };

    function emit(type, midi, vel, source, time) {
      const ev = { type, midi, vel, source, time };
      const t0 = opts.trace ? clock() : 0;
      for (const fn of noteFns.slice()) fn(ev);
      if (opts.trace && type === 'on') traces.push({ midi, source, wait: t0 - time, listeners: clock() - t0 });
    }

    function press(midi, source, vel, time) {
      midi = Number(midi);
      if (!Number.isFinite(midi)) return;
      let set = sources.get(midi);
      const first = !set;
      if (first) { set = new Set(); sources.set(midi, set); }
      set.add(source);
      if (first) {
        sustained.delete(midi);
        const v = vel == null ? defVel : vel;
        velOf.set(midi, v);
        emit('on', midi, v, source, time == null ? clock() : time);
      }
    }

    function release(midi, source, time) {
      midi = Number(midi);
      const set = sources.get(midi);
      if (!set || !set.has(source)) return;
      set.delete(source);
      if (set.size) return;
      sources.delete(midi);
      const v = velOf.get(midi); velOf.delete(midi);
      if (pedalDown) sustained.add(midi);
      emit('off', midi, v, source, time == null ? clock() : time);
    }

    function setPedal(down, time) {
      if (down === pedalDown) return;
      pedalDown = down;
      if (!down) sustained.clear();
      const ev = { down, time: time == null ? clock() : time };
      for (const fn of pedalFns.slice()) fn(ev);
    }

    function releaseAll(time) {
      const t = time == null ? clock() : time;
      for (const midi of Array.from(sources.keys())) {
        const set = sources.get(midi);
        for (const s of Array.from(set)) release(midi, s, t);
      }
      pcHeld.clear();
      setPedal(false, t);
    }

    const on = (list) => (fn) => { list.push(fn); return () => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); }; };

    // ---- PC keys ----
    if (opts.pc) {
      listen(win, 'keydown', (e) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isEditable(e.target) || (opts.ignore && opts.ignore(e))) return;
        const off = pcMap[e.code];
        if (off === undefined || pcHeld.has(e.code)) return;
        const midi = (oct + 1) * 12 + off;
        pcHeld.set(e.code, midi);
        press(midi, 'pc-' + e.code, defVel, e.timeStamp);
      });
      // keyup is not filtered: a key pressed before the focus moved into a text box must still let go
      listen(win, 'keyup', (e) => {
        const midi = pcHeld.get(e.code);
        if (midi === undefined) return;
        pcHeld.delete(e.code);
        release(midi, 'pc-' + e.code, e.timeStamp);
      });
    }
    // A hidden page or a window without focus never hears the key-up or note-off: let go of everything then.
    if (opts.autoRelease !== false) {
      listen(win, 'blur', () => releaseAll());
      listen(doc, 'visibilitychange', () => { if (doc.hidden) releaseAll(); });
    }

    // ---- Web MIDI ----
    let access = null, midiState = (nav && typeof nav.requestMIDIAccess === 'function') ? 'off' : 'unsupported', midiInputs = [];
    function onMessage(e) {
      const d = e.data;
      if (!d || d.length < 2) return;
      const cmd = d[0] >> 4, a = d[1], b = d.length > 2 ? d[2] : 0;   // channels are not looked at (as every app so far)
      if (cmd === 9 && b > 0) press(a, 'midi', b, e.timeStamp);
      else if (cmd === 8 || cmd === 9) release(a, 'midi', e.timeStamp);
      else if (cmd === 11 && a === 64) setPedal(b >= 64, e.timeStamp);
    }
    function attach() {
      midiInputs = [];
      if (!access) return;
      for (const input of access.inputs.values()) {
        if (input.state && input.state !== 'connected') continue;
        input.onmidimessage = onMessage;
        midiInputs.push({ id: input.id, name: input.name || '' });
      }
      midiState = midiInputs.length ? 'ready' : 'no-device';
    }
    const status = () => ({ state: midiState, inputs: midiInputs.slice() });
    const changed = () => { const s = status(); for (const fn of midiFns.slice()) fn(s); };
    const midi = {
      get supported() { return midiState !== 'unsupported'; },
      enable({ auto = false } = {}) {
        if (midiState === 'unsupported') return Promise.resolve(status());
        if (access) { attach(); changed(); return Promise.resolve(status()); }
        return Promise.resolve().then(() => nav.requestMIDIAccess()).then((acc) => {
          access = acc;
          access.onstatechange = () => { attach(); changed(); };
          attach(); changed();
          return status();
        }, () => {
          // auto (asked at start-up, not from a button): a refusal stays quiet and leaves the state 'off'
          midiState = auto ? 'off' : 'denied'; changed();
          return status();
        });
      },
      disable() {
        if (access) {
          for (const input of access.inputs.values()) if (input.onmidimessage === onMessage) input.onmidimessage = null;
          access.onstatechange = null; access = null;
        }
        for (const m of Array.from(sources.keys())) release(m, 'midi');
        if (midiState !== 'unsupported') midiState = 'off';
        midiInputs = []; changed();
      },
      status,
      onChange: on(midiFns),
    };

    return {
      press: (m, source, vel, time) => press(m, source, vel, time),
      release: (m, source, time) => release(m, source, time),
      onNote: on(noteFns),
      onPedal: on(pedalFns),
      held: () => new Set(sources.keys()),
      sounding: () => new Set([...sources.keys(), ...sustained]),
      pedal: () => pedalDown,
      setPedal: (down, time) => setPedal(!!down, time),
      octave(n) { if (n === undefined) return oct; oct = n; return oct; },
      releaseAll: (time) => releaseAll(time),
      traces: () => traces.slice(),
      midi,
      dispose() { midi.disable(); offs.splice(0).forEach((f) => f()); noteFns.length = pedalFns.length = midiFns.length = 0; },
    };
  }

  return { version, input: { create, PC_MAP } };
});
