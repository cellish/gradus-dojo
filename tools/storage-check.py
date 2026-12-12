#!/usr/bin/env python3
"""Check that saved data reads and writes exactly as before the move to DojoUI (QUEUE T67).

  uv run --with playwright python tools/storage-check.py                 compare with the fixtures
  uv run --with playwright python tools/storage-check.py --old DIR       also open this version's data in an older checkout
  uv run --with playwright python tools/storage-check.py --make DIR      (re)make the fixtures with an older checkout
  uv run --with playwright python tools/storage-check.py --make-main DIR (re)make the main-version saves (DIR: a checkout of main)

The fixtures (test/fixtures/storage/*.json) were made by the version before T67 (dc75707): for each
raw localStorage state below it recorded what that code wrote on load, the exported record (without
its time stamp), and what it wrote after one ordinary save (changing the zoom). This script loads
the same raw state into the current app in headless Chromium, does the same steps and compares the
strings. With --old it also takes the data the current app saved and opens it in the old checkout
(it must load without errors and export the same record): an older version still reads new saves (D25).
Make an old checkout with:  git worktree add /tmp/gr-old dc75707   (then git worktree remove)
"""
import functools, http.server, json, os, socketserver, sys, threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, 'test', 'fixtures', 'storage')
# What the published version (main, v1.0.0) saved for the same raw states (--make-main). The current
# app must read these saves without errors and show the same record (D25: dev reads what main wrote).
FIX_MAIN = os.path.join(ROOT, 'test', 'fixtures', 'storage-main')
KEYS = ['gradus-v3', 'gradus-v2', 'gradus-tonal-v1', 'gradus-drafts-v1']

V2 = {'drafts': {'1-dorian-above': {'cp': {'0:0': {'s': 33, 'a': 0}}, 'rhythm': [], 'ties': []}},
      'history': [{'id': 'x', 'sp': 1, 'cp': {}, 'preset': 'カスタム'}],
      'prefs': {'sp': 1, 'levels': {'antiparallel': 'warn', 'leapBig': 'off', 'range': 'err', 'hidden': 'warn'}},
      'stats': {'leapBig': {'n': 2, 'nw': 0, 'r': 1, 'w': 0, 'sp': 1, 't': 5}, 'leap': {'n': 1, 'nw': 1, 'r': 0, 'w': 2, 'sp': 3, 't': 9}}}
FULL = {'drafts': {'1-dorian-above': {'cp': {'0:0': {'s': 30, 'a': 0}, '1:0': {'s': 31, 'a': 0}, 'bad': {'s': 1, 'a': 0}}, 'rhythm': [], 'ties': []},
                   '_seen_1-dorian': 1, '2-lydian-below': 'broken'},
        'prefs': {'sp': 2, 'mode': 'dorian', 'above': True, 'hint': True, 'fb': 'check', 'ivMode': 'quality',
                  'levels': {'parallel': 'warn', 'leap': 'off'}, 'zoom': 1.3, 'tempo': 80, 'edition': 'strict'},
        'history': [{'id': 'h1', 'sp': 1, 'mode': 'dorian', 'above': True, 'cp': {'0:0': {'s': 30, 'a': 0}}, 'rhythm': [], 'ties': [],
                     'preset': 'フックス', 't': 1700000000000, 'cfNotes': 'D4 F4 E4 D4'}, {'id': 'h2', 'sp': 9, 'cp': {}}, 'x'],
        'stats': {'parallel': {'n': 3, 'nw': 1, 'r': 1, 'w': 0, 'sp': 1, 't': 5}, 'nosuchrule': {'n': 1}},
        'cfs': [{'id': 'u1', 'notes': 'D4 F4 E4 D4', 'src': 'user'}, {'id': 'u2', 'notes': 'X'}],
        'cfSeq': 2,
        'drillStats': {'intervals': {'n': 4, 'ok': 3, 'streak': 1, 'best': 2, 't': 5}, 'bad': {'n': 'x'}}}
TONAL = {'drafts': {'1-p1:C': {'cp': {'0:0': {'s': 35, 'a': 0}}, 'rhythm': [], 'ties': []}, '1-nosuch': {'cp': {}}},
         'prefs': {'sp': 1, 'task': 'p1:C', 'sel': {'prog': 'p1', 'root': 0, 'mode': 'major'}, 'levels': {}},
         'history': [], 'stats': {'parallel': {'n': 1, 'nw': 0, 'r': 0, 'w': 0}}}
J = lambda o: json.dumps(o, ensure_ascii=False)
CASES = {
    'empty': ('', {}),
    'v3-full': ('', {'gradus-v3': J(FULL)}),
    'v2-only': ('', {'gradus-v2': J(V2)}),
    'v3-broken-v2': ('', {'gradus-v3': '{broken', 'gradus-v2': J(V2)}),
    'drafts-v1': ('', {'gradus-drafts-v1': J({'drafts': {'dorian-above': [{'s': 30, 'a': 0}, None, {'s': 31, 'a': 0}], '_seen_dorian': 1}, 'mode': 'dorian', 'above': True})}),
    'tonal': ('?ed=tonal', {'gradus-v3': J({'prefs': {'edition': 'tonal'}}), 'gradus-tonal-v1': J(TONAL)}),
}


def serve(directory):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=directory))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def snap(pg):
    return pg.evaluate('(ks) => Object.fromEntries(ks.map((k) => [k, localStorage.getItem(k)]))', KEYS)


def run(b, base, query, storage):
    """Open the app with this localStorage, return what it wrote, its export and what it wrote after a save."""
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
    pg.goto(base + 'icons/icon-192.png')   # same origin, no app code: set the storage before the app starts
    pg.evaluate('(s) => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }', storage)
    pg.goto(base + 'index.html' + query)
    pg.wait_for_timeout(1500)
    loaded = snap(pg)
    pg.click('[data-view="history"]')
    pg.click('#exText')
    exp = json.loads(pg.input_value('#ioText'))
    exp.pop('exported', None)
    pg.click('[data-view="practice"]')
    pg.select_option('#zoomSel', '1.6')
    pg.wait_for_timeout(700)
    saved = snap(pg)
    ctx.close()
    return {'loaded': loaded, 'export': exp, 'saved': saved}, errs


def main():
    from playwright.sync_api import sync_playwright
    make = sys.argv[sys.argv.index('--make') + 1] if '--make' in sys.argv else None
    old = sys.argv[sys.argv.index('--old') + 1] if '--old' in sys.argv else None
    make_main = sys.argv[sys.argv.index('--make-main') + 1] if '--make-main' in sys.argv else None
    here = serve(make or make_main or ROOT)
    other = serve(old) if old else None
    url = lambda s: f'http://127.0.0.1:{s.server_address[1]}/'
    bad = 0
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, (query, storage) in CASES.items():
            if make_main:
                if name == 'tonal': continue   # main has no tonal edition
                got, errs = run(b, url(here), query, storage)
                os.makedirs(FIX_MAIN, exist_ok=True)
                with open(os.path.join(FIX_MAIN, name + '.json'), 'w', encoding='utf-8') as f:
                    json.dump({'saved': got['saved'], 'export': got['export']}, f, ensure_ascii=False, indent=1)
                print(f'made main/{name}' + (f'  page errors: {errs}' if errs else ''))
                continue
            got, errs = run(b, url(here), query, storage)
            path = os.path.join(FIX, name + '.json')
            if make:
                os.makedirs(FIX, exist_ok=True)
                with open(path, 'w', encoding='utf-8') as f:
                    json.dump({'query': query, 'storage': storage, **got}, f, ensure_ascii=False, indent=1)
                print(f'made {name}' + (f'  page errors: {errs}' if errs else ''))
                continue
            want = json.load(open(path, encoding='utf-8'))
            diffs = [k for k in ('loaded', 'export', 'saved') if got[k] != want[k]]
            if errs: diffs.append('page errors: ' + '; '.join(errs))
            if other:
                # The current app's save, opened by the older version
                back, errs2 = run(b, url(other), query, {k: v for k, v in got['saved'].items() if v is not None})
                if errs2: diffs.append('old version: page errors: ' + '; '.join(errs2))
                if back['loaded'] != got['saved']: diffs.append('old version rewrote the data on load')
                if got['saved']['gradus-v3'] and back['export']['data'] != json.loads(got['saved']['gradus-v3']): diffs.append('old version reads a different record')
            bad += bool(diffs)
            print(('ok   ' if not diffs else 'FAIL ') + name + ('' if not diffs else '  ' + ', '.join(diffs)))
            mpath = os.path.join(FIX_MAIN, name + '.json')
            if os.path.exists(mpath):
                m = json.load(open(mpath, encoding='utf-8'))
                back, errs3 = run(b, url(here), '', {k: v for k, v in m['saved'].items() if v is not None})
                d2 = ['page errors: ' + '; '.join(errs3)] if errs3 else []
                # The save, as main wrote it. The current app may add `edition` and snap `tempo` to its slider step.
                want = json.loads(m['saved']['gradus-v3']) if m['saved'].get('gradus-v3') else None
                if want:
                    got_d = json.loads(json.dumps(back['export']['data']))
                    for d in (want['prefs'], got_d['prefs']):
                        d.pop('edition', None); d.pop('tempo', None)
                    diff = [k for k in want if got_d.get(k) != want[k]]
                    if diff: d2.append('different record: ' + ', '.join(diff))
                bad += bool(d2)
                print(('ok   ' if not d2 else 'FAIL ') + 'main-saved ' + name + ('' if not d2 else '  ' + ', '.join(d2)))
        b.close()
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
