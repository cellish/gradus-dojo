#!/usr/bin/env python3
"""Feed fake Web MIDI notes into Gradus and record what is written, what is played and the delay
(QUEUE T104: moving the MIDI input onto DojoUI.input must write and play the same notes).

Usage: python3 tools/midi-check.py ROOT OUT.json [--port N] [--reps N]
  ROOT is a checkout of gradus-dojo (this one, or an older one: git worktree add /tmp/gr-old <rev>).
  For each species it enables MIDI with the button, sends the same note-ons (each let go 120 ms later)
  and keeps the notes played (schedule, noteOn and noteOff) and the saved drafts; --reps N also sends N notes and records the time from the MIDI event to
  the first player.schedule or noteOn (the first note includes starting the audio). Compare two OUT.json files.
Needs Playwright (Python) with Chromium.
"""
import sys, json, http.server, socketserver, threading, functools, statistics
from playwright.sync_api import sync_playwright
root, out = sys.argv[1], sys.argv[2]
port = int(sys.argv[sys.argv.index('--port')+1]) if '--port' in sys.argv else 8795
reps = int(sys.argv[sys.argv.index('--reps')+1]) if '--reps' in sys.argv else 0
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
# A longer listen queue: the page asks for ~40 files at once and the default (5) drops some (ERR_CONNECTION_RESET)
class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address=True; request_queue_size=128; daemon_threads=True
srv=Server(('127.0.0.1',port),functools.partial(Q,directory=root))
threading.Thread(target=srv.serve_forever,daemon=True).start()
INIT = r"""
(() => {
  const input = { id: 'fake', name: 'Fake Keys', state: 'connected', onmidimessage: null };
  const access = { inputs: new Map([['fake', input]]), outputs: new Map(), onstatechange: null };
  Object.defineProperty(navigator, 'requestMIDIAccess', { value: () => Promise.resolve(access), configurable: true });
  window.__fire = (note, vel = 100) => { const ts = performance.now();
    input.onmidimessage && input.onmidimessage({ data: new Uint8Array([0x90, note, vel]), timeStamp: ts }); return ts; };
  window.__off = (note) => { input.onmidimessage && input.onmidimessage({ data: new Uint8Array([0x80, note, 0]), timeStamp: performance.now() }); };
  window.__log = [];
  let DA;
  Object.defineProperty(window, 'DojoAudio', { configurable: true, get: () => DA, set: (v) => {
    DA = v;
    if (v && v.create && !v.create.__w) { const c = v.create; v.create = function (...a) {
      const p = c.apply(this, a); const s = p.schedule.bind(p);
      p.schedule = (ev, at) => { window.__log.push({ t: performance.now(), ev: JSON.parse(JSON.stringify(ev)) }); return s(ev, at); };
      const on = p.noteOn.bind(p), off = p.noteOff.bind(p);
      p.noteOn = (m, o) => { const id = on(m, o); window.__log.push({ t: performance.now(), on: [m, o && o.part, id] }); return id; };
      p.noteOff = (id) => { window.__log.push({ t: performance.now(), off: id }); return off(id); };
      return p; }; v.create.__w = true; }
  }});
})();
"""
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    errs = []
    def run(sp, notes, measure=False):
        pg = b.new_page(viewport={'width': 1280, 'height': 1000})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.add_init_script(INIT)
        pg.goto(f'http://127.0.0.1:{port}/index.html'); pg.wait_for_timeout(800)
        pg.click('#midiBtn'); pg.wait_for_timeout(300)
        if sp != 1: pg.click(f'#spSeg [data-sp="{sp}"]'); pg.wait_for_timeout(300)
        rec = {'button': pg.inner_text('#midiBtn'), 'steps': []}
        for n in notes:
            pg.evaluate('window.__log.length = 0')
            ts = pg.evaluate(f'window.__fire({n})'); pg.wait_for_timeout(120)
            pg.evaluate(f'window.__off({n})'); pg.wait_for_timeout(40)
            lg = pg.evaluate('window.__log')
            rec['steps'].append({'note': n, 'played': [x.get('ev') or (['on', x['on'][0], x['on'][1]] if 'on' in x else 'off') for x in lg], 'delay': (lg[0]['t'] - ts) if lg else None})
        rec['store'] = pg.evaluate('JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k])=>!/prefs/.test(k))))')
        rec['cp'] = pg.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('gradus-v3')||'null');return d&&d.drafts})()")
        pg.close(); return rec
    # spelling: every pitch class around middle C, out-of-range notes, a repeated note
    seq = [60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,30,100,60,60]
    for sp in (1,2,3,4,5): res[f'sp{sp}'] = run(sp, seq)
    if reps:
        d = run(1, [60 + (k % 12) for k in range(reps)], True)
        ds = [s['delay'] for s in d['steps'] if s['delay'] is not None]
        res['delay'] = {'n': len(ds), 'median': statistics.median(ds), 'max': max(ds), 'all': ds}
    res['errors'] = errs
    b.close()
json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
for k, v in res.items():
    if k.startswith('sp'): print(k, v['button'], sum(1 for s in v['steps'] if s['played']), 'played of', len(v['steps']))
if 'delay' in res: print('delay', res['delay']['n'], 'median %.2f max %.2f' % (res['delay']['median'], res['delay']['max']))
print('errors', errs)
