// Gradus 対位法ドリル — service worker (the shared template, dojo-shared ui 0.3.0; ui/docs/DESIGN.md 2.4)
// Raise `version` whenever the app is published: that changes this file, so browsers install the new worker.
// Pages and JS/CSS: network first (cache: 'no-cache'), the cache only for offline. Audio assets: cache first
// in gradus-audio, stored on first use. Only Gradus's own caches are ever deleted.
self.DOJO_SW = {
  app: 'gradus',
  version: 38,
  // audio 0.2.0 numbered the asset names (synth-1.wasm, ...): drop the old names from gradus-audio
  oldAudio: ['synth.wasm', 'dojo-basic.sf2'],
  shell: [
    './',
    './index.html',
    './manifest.webmanifest',
    './css/app.css',
    './vendor/dojo-shared/ui/src/menu.css',
    './vendor/dojo-shared/core/src/pitch.js',
    './vendor/dojo-shared/core/src/time.js',
    './vendor/dojo-shared/core/src/key.js',
    './vendor/dojo-shared/core/src/chord.js',
    './vendor/dojo-shared/core/data/chord-qualities.js',
    './vendor/dojo-shared/core/src/score.js',
    './vendor/dojo-shared/core/src/rules.js',
    './vendor/dojo-shared/core/src/rules/motion.js',
    './vendor/dojo-shared/core/src/rules/melodic.js',
    './vendor/dojo-shared/core/src/rules/harmonic.js',
    './vendor/dojo-shared/core/src/musicxml.js',
    './vendor/dojo-shared/core/data/rulesets/strict-2v.js',
    './vendor/dojo-shared/core/data/rulesets/tonal-2v.js',
    './vendor/dojo-shared/engrave/vendor/vexflow-bravura.js',
    './vendor/dojo-shared/engrave/src/geo.js',
    './vendor/dojo-shared/engrave/src/engrave.js',
    './js/engine.js',
    './js/tonal.js',
    './js/exchange.js',
    './js/drills.js',
    './js/lessons.js',
    './js/score.js',
    './js/playback.js',
    './vendor/dojo-shared/audio/src/schedule.js',
    './vendor/dojo-shared/audio/src/osc.js',
    './vendor/dojo-shared/audio/src/audio.js',
    './vendor/dojo-shared/audio/src/worklet.js',
    './vendor/dojo-shared/ui/src/theme.js',
    './vendor/dojo-shared/ui/src/i18n.js',
    './vendor/dojo-shared/ui/src/bind.js',
    './vendor/dojo-shared/ui/src/store.js',
    './vendor/dojo-shared/ui/src/menu.js',
    './vendor/dojo-shared/ui/src/pwa.js',
    './vendor/dojo-shared/ui/src/input.js',
    './js/app.js',
    './js/worker.js',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png',
    './icons/apple-touch-icon.png'
  ]
};
importScripts('vendor/dojo-shared/ui/src/sw-template.js');
