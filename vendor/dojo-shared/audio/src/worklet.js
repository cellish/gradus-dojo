/* dojo-shared audio — worklet.js
 * AudioWorkletProcessor 'dojo-synth' that runs ../assets/synth-N.wasm (TinySoundFont).
 * Loaded by audio.js with audioWorklet.addModule; derived from adlib-dojo-web-proto/web/worklet.js.
 * Only this thread touches the wasm. The main thread talks to it through the port alone (no
 * SharedArrayBuffer, so GitHub Pages needs no COOP/COEP headers).
 *
 * From the main thread:
 *   {type: 'init', wasm}            wasm bytes (an ArrayBuffer; fetch is not available here)
 *   {type: 'load', slot, sf2, id}   SoundFont bytes for slot 0 (basic) or 1 (extra)
 *   {type: 'unload', slot}
 *   {type: 'events', events}        [[frame, type, channel, data1, data2], …] from schedule.js
 *   {type: 'stats', id}
 * To the main thread:
 *   {type: 'ready'} / {type: 'loaded', slot, presets, id} / {type: 'stats', id, …} / {type: 'error', message, id?}
 */
'use strict';

class DojoSynth extends AudioWorkletProcessor {
  constructor() {
    super();
    this.w = null;
    this.port.onmessage = (e) => this.onMessage(e.data);
  }

  onMessage(msg) {
    try {
      if (msg.type === 'init') return this.init(msg.wasm);
      if (!this.w) throw new Error('synth.wasm is not loaded yet');
      const w = this.w;
      if (msg.type === 'load') {
        const bytes = new Uint8Array(msg.sf2), p = w.dojo_alloc(bytes.length);
        if (!p) throw new Error('not enough memory for the SoundFont');
        new Uint8Array(w.memory.buffer, p, bytes.length).set(bytes);
        const presets = w.dojo_load(msg.slot, p, bytes.length);
        w.dojo_free(p);
        if (!presets) throw new Error('not a SoundFont');
        this.port.postMessage({ type: 'loaded', slot: msg.slot, presets, id: msg.id });
      } else if (msg.type === 'unload') {
        w.dojo_unload(msg.slot);
      } else if (msg.type === 'events') {
        for (const ev of msg.events) w.dojo_push(ev[0], ev[1], ev[2], ev[3], ev[4]);
      } else if (msg.type === 'stats') {
        this.port.postMessage({ type: 'stats', id: msg.id, frame: currentFrame, late: w.dojo_late_count(), lateMax: w.dojo_late_max_samples(),
          dropped: w.dojo_dropped_count(), pending: w.dojo_pending_count(), voices: w.dojo_active_voices() });
      }
    } catch (err) {
      this.port.postMessage({ type: 'error', message: String(err && err.message || err), id: msg && msg.id });
    }
  }

  init(wasmBytes) {
    const instance = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), {
      // The output views are rebuilt in process() whenever the memory buffer changes.
      env: { emscripten_notify_memory_growth: () => {} },
    });
    const w = instance.exports;
    w._initialize();
    if (!w.dojo_init(sampleRate)) throw new Error('synth.wasm failed to initialise');
    this.w = w;
    this.port.postMessage({ type: 'ready', sampleRate });
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    if (!this.w || !out || !out.length) return true;
    const w = this.w, frames = out[0].length;
    // Frame 0 means "now" to the engine, so rendering counts from 1 (schedule.js does the same).
    w.dojo_render(currentFrame + 1, frames);
    // Keep the views between calls (allocating every quantum feeds the garbage collector on the
    // audio thread); rebuild them only when memory grew or the quantum size changed.
    if (!this.left || this.left.buffer !== w.memory.buffer || this.left.length !== frames) {
      this.left = new Float32Array(w.memory.buffer, w.dojo_out_left(), frames);
      this.right = new Float32Array(w.memory.buffer, w.dojo_out_right(), frames);
    }
    out[0].set(this.left);
    if (out.length > 1) out[1].set(this.right);
    return true;
  }
}

registerProcessor('dojo-synth', DojoSynth);
