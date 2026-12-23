/* audio.js - NOVA SURVIVOR procedural soundtrack + reward sounds  ->  window.Music
 *
 * No audio files and no build step: every note is synthesised with WebAudio at play time.
 *   - contexts: 'menu', 'sector' (12 themes, 6 per map: key / tempo / timbre), 'boss', 'finale', 'victory',
 *     'none' (silence). Switching context crossfades (~1.5 s).
 *   - lookahead scheduler (a 40 ms timer schedules ~0.2 s ahead on the audio clock), 16 steps per bar
 *   - percussion from ONE cached noise buffer; a handful of short-lived oscillator nodes per beat
 *   - starts on the first user gesture (autoplay policy) and resumes a suspended AudioContext
 *   - pauses with the game (Music.pause(true)) and suspends while the page is hidden
 *
 * API (all calls are safe before the first gesture and on browsers without WebAudio - they no-op):
 *   Music.play(name, theme)   switch context: 'menu' | 'sector' | 'boss' | 'finale' | 'victory' | 'none';
 *                             theme = sector theme index (0-11, used by 'sector'; boss/finale take it as a tint)
 *   Music.sting(name)         one-shot over the music: 'victory' | 'defeat' | 'boss' | 'sector' | 'ultimate'
 *   Music.sfx(name, arg)      reward sounds: 'level' | 'coin' | 'crate' (arg = rarity 0-4) | 'evolve' | 'bossdown' | 'buy'
 *   Music.pause(bool)         pause / resume the soundtrack (game pause)
 *   Music.duck(k)             0..1 music level multiplier (e.g. 0.6 on the level-up screen), smoothed
 *   Music.setLevels(musicVol, sfxVol, sfxMuted)   0..1 volumes; called every frame by game.js (cheap, change-only)
 *   Music.context()           the shared AudioContext (created lazily; game.js beeps reuse it)
 *   Music.current()           { name, theme } of the playing context
 *   Music.stats()             { state, unlocked, ticks, tickMsAvg, tickMsMax, nodes, ... } for tests
 */
(function () {
'use strict';
var AC = window.AudioContext || window.webkitAudioContext;
var Music = { available: !!AC };
window.Music = Music;

var ctx = null, musicBus = null, sfxBus = null, echoIn = null, noiseBuf = null;
var musicVol = 0.7, sfxVol = 0.8, sfxMuted = false, duckK = 1, paused = false, hidden = false, unlocked = false;
var want = { name: null, theme: 0 };         // desired context (remembered before the first gesture)
var cur = null, fading = [];                 // playing track + tracks fading out
var timer = null;
var LOOKAHEAD = 0.2, TICK_MS = 40;
var st = { ticks: 0, tickMs: 0, tickMax: 0, nodes: 0, stings: 0, sfx: 0, switches: 0 };
var now = (window.performance && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };

// ------------------------------------------------------------------ context + graph
function ensureCtx() {
  if (!AC) return null;
  if (ctx) return ctx;
  try { ctx = new AC(); } catch (e) { ctx = null; return null; }
  try {
    var comp = ctx.createDynamicsCompressor ? ctx.createDynamicsCompressor() : null;
    musicBus = ctx.createGain(); musicBus.gain.value = 0;
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxVol;
    if (comp) {
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
      musicBus.connect(comp); comp.connect(ctx.destination);
    } else musicBus.connect(ctx.destination);
    sfxBus.connect(ctx.destination);
    // one shared feedback echo for lead/arp voices (cheap "space")
    echoIn = ctx.createGain(); echoIn.gain.value = 0.22;
    var dl = ctx.createDelay ? ctx.createDelay(1) : ctx.createDelayNode(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
    dl.delayTime.value = 0.27; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2400;
    echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(musicBus);
    // cached noise (1 s, mono) for every percussion hit and whoosh
    var n = ctx.sampleRate | 0; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { /* partial graph: sounds that need missing pieces simply no-op */ }
  applyLevels(true);
  return ctx;
}
Music.context = ensureCtx;

function musicTarget() { return paused || hidden ? 0 : musicVol * musicVol * 0.55 * duckK; }
var lastLv = '';
function applyLevels(force) {
  if (!ctx || !musicBus) return;
  var key = musicTarget().toFixed(3) + '|' + (sfxMuted ? 0 : sfxVol).toFixed(3);
  if (!force && key === lastLv) return; lastLv = key;
  var t = ctx.currentTime;
  try {
    musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(musicTarget(), t, 0.08);
    sfxBus.gain.cancelScheduledValues(t); sfxBus.gain.setTargetAtTime(sfxMuted ? 0 : sfxVol, t, 0.03);
  } catch (e) {}
}
Music.setLevels = function (mv, sv, muted) {
  mv = +mv; sv = +sv;
  if (isFinite(mv)) musicVol = Math.max(0, Math.min(1, mv));
  if (isFinite(sv)) sfxVol = Math.max(0, Math.min(1, sv));
  sfxMuted = !!muted;
  applyLevels(false);
  ensureTimer();
};
Music.duck = function (k) { k = +k; duckK = isFinite(k) ? Math.max(0, Math.min(1, k)) : 1; applyLevels(false); };

// ------------------------------------------------------------------ unlock on the first gesture
var GESTURES = ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown', 'click'];
// WebKit (iOS) also reports 'interrupted' after a call / Siri / lock: anything but running or closed is resumable
function needsResume(c) { return !!c && c.state !== 'running' && c.state !== 'closed'; }
Music.needsResume = needsResume;
function unlock() {
  var c = ensureCtx(); if (!c) return;
  var was = c.state;
  try { if (needsResume(c) && c.resume && !hidden) { c.resume(); if (unlocked && was !== 'running') resync(); } } catch (e) {}
  if (!unlocked) {
    unlocked = true;
    try { var b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch (e) {}   // iOS unlock
    if (want.name && !cur) startTrack(want.name, want.theme);
  }
  ensureTimer();
  // listeners stay attached: a later tap must be able to revive a context iOS interrupted (cost: one state check)
}
GESTURES.forEach(function (ev) { window.addEventListener(ev, unlock, true); });
document.addEventListener('visibilitychange', function () {
  hidden = !!document.hidden;
  if (!ctx) return;
  try {
    if (hidden) { if (ctx.suspend && ctx.state === 'running') ctx.suspend(); }
    else if (unlocked && ctx.resume && needsResume(ctx)) { ctx.resume(); resync(); }
  } catch (e) {}
  applyLevels(true); ensureTimer();
});

// ------------------------------------------------------------------ synthesis primitives
var A4 = 440;
function hz(m) { return A4 * Math.pow(2, (m - 69) / 12); }
function env(g, t, vol, a, hold, r) {           // attack / hold / exponential release on a GainNode
  var p = g.gain; p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(vol, t + a);
  if (hold > 0) p.setValueAtTime(vol, t + a + hold);
  p.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
}
// one voice: oscillator(s) -> optional lowpass (with optional sweep) -> gain -> dest (+ optional echo send)
function tone(dest, t, midi, dur, o) {
  if (!ctx) return;
  o = o || {};
  var vol = o.vol == null ? 0.1 : o.vol, a = o.a == null ? 0.005 : o.a, r = o.r == null ? 0.12 : o.r, end = t + a + dur + r + 0.02;
  var g = ctx.createGain(), node = g, f = null;
  if (o.cut) {
    f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || 0.8;
    f.frequency.setValueAtTime(o.cut, t);
    if (o.cutTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.cutTo), t + (o.sweep || dur + r));
    f.connect(g); node = f;
  }
  var waves = o.wave2 ? [o.wave || 'sawtooth', o.wave2] : [o.wave || 'triangle'];
  for (var i = 0; i < waves.length; i++) {
    var os = ctx.createOscillator(); os.type = waves[i];
    var fr = o.hz || hz(midi + (i ? (o.oct2 || 0) : 0));
    os.frequency.setValueAtTime(fr, t);
    if (o.slideTo) os.frequency.exponentialRampToValueAtTime(o.slideTo, t + (o.slideT || dur));
    if (o.det) os.detune.value = i ? -o.det : o.det;
    os.connect(node); os.start(t); os.stop(end); st.nodes++;
  }
  env(g, t, vol / waves.length * (o.wave2 ? 1.4 : 1), a, dur, r);
  g.connect(dest);
  if (o.echo && echoIn) { var s = ctx.createGain(); s.gain.value = o.echo; g.connect(s); s.connect(echoIn); }
}
function noise(dest, t, dur, vol, type, freq, q, freqTo) {
  if (!ctx || !noiseBuf) return;
  var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = type || 'highpass'; f.frequency.setValueAtTime(freq || 6000, t); f.Q.value = q || 0.7;
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  env(g, t, vol, 0.002, 0, dur);
  s.start(t, Math.random() * 0.7, dur + 0.05); st.nodes++;
}
function kick(dest, t, vol) {
  if (!ctx) return;
  var o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
  o.connect(g); g.connect(dest); env(g, t, vol, 0.003, 0.02, 0.2); o.start(t); o.stop(t + 0.3); st.nodes++;
}
function snare(dest, t, vol) { noise(dest, t, 0.16, vol, 'bandpass', 1900, 0.9); tone(dest, t, 0, 0.02, { hz: 185, wave: 'triangle', vol: vol * 0.5, r: 0.08 }); }
function hat(dest, t, vol, open) { noise(dest, t, open ? 0.14 : 0.035, vol, 'highpass', 7200, 0.7); }

// ------------------------------------------------------------------ tracks
// scales (semitones) and per-context definitions. prog = chord roots as scale degrees, one per bar.
var SC = {
  minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10],
  harm: [0, 2, 3, 5, 7, 8, 11], major: [0, 2, 4, 5, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10], lyd: [0, 2, 4, 6, 7, 9, 11],
};
// pattern strings: 16 steps; bass chars: x=root o=octave 5=fifth 3=third .=rest ; drums: x=hit, X=accent, o=open hat
var SECTOR_TRACKS = [
  { // 0 Outer Rim - steady, hopeful synthwave
    bpm: 112, root: 45, scale: 'minor', prog: [0, 5, 3, 4], bassW: 'sawtooth', bassCut: 520, bass: 'x..x..x.x..x.o..',
    padW: 'triangle', padVol: 0.05, arpW: 'triangle', arp: 'x.x.x.x.x.x.x.x.', arpOct: 2, arpVol: 0.045,
    k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' },
  { // 1 Ion Belt - bright, electric, quicker arps
    bpm: 120, root: 50, scale: 'dorian', prog: [0, 3, 6, 4], bassW: 'square', bassCut: 700, bass: 'x.x.x.x.o.x.x.5.',
    padW: 'sine', padVol: 0.05, arpW: 'square', arp: 'xxxxxxxxxxxxxxxx', arpOct: 2, arpVol: 0.026, arpCut: 2600,
    k: 'x...x...x...x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
  { // 2 Crimson Expanse - heavy half-time, phrygian
    bpm: 100, root: 43, scale: 'phryg', prog: [0, 1, 0, 6], bassW: 'sawtooth', bassCut: 380, bass: 'x.....xx..x...5.',
    padW: 'sawtooth', padVol: 0.035, padCut: 900, arpW: 'triangle', arp: 'x...x...x..x.x..', arpOct: 1, arpVol: 0.05,
    k: 'x.....x...x.....', s: '........x.......', h: '..x...x...x...xo' },
  { // 3 Void Reach - sparse, eerie, wide pads
    bpm: 92, root: 42, scale: 'harm', prog: [0, 5, 1, 4], bassW: 'sine', bassCut: 0, bass: 'x.......x.....5.',
    padW: 'sawtooth', padVol: 0.04, padCut: 700, arpW: 'sine', arp: 'x.....x.....x...', arpOct: 3, arpVol: 0.05,
    k: 'x...............', s: '........x.......', h: '....x.......x...' },
  { // 4 Solar Forge - driving, bright mixolydian
    bpm: 126, root: 43, scale: 'mixo', prog: [0, 6, 3, 4], bassW: 'sawtooth', bassCut: 640, bass: 'xoxoxoxoxoxoxoxo',
    padW: 'triangle', padVol: 0.04, arpW: 'triangle', arp: 'x.xx.xx.x.xx.xx.', arpOct: 2, arpVol: 0.04,
    k: 'x...x...x...x...', s: '....x.......x...', h: '..o...o...o...o.' },
  { // 5 Event Horizon - fast, tense harmonic minor
    bpm: 132, root: 46, scale: 'harm', prog: [0, 5, 3, 4], bassW: 'triangle', bassCut: 0, bass: 'x.xox.xox.xox.xo',
    padW: 'sawtooth', padVol: 0.03, padCut: 1200, arpW: 'square', arp: 'x.xxx.xxx.xxx.xx', arpOct: 2, arpVol: 0.024, arpCut: 2200,
    k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  // ---- map 2, the Veil (release 3.0): softer drums, water-like arps
  { // 6 Glow Shallows - floating, lydian
    bpm: 104, root: 48, scale: 'lyd', prog: [0, 4, 1, 5], bassW: 'sine', bassCut: 0, bass: 'x.....x...x.....',
    padW: 'sine', padVol: 0.06, arpW: 'sine', arp: 'x..x..x..x..x.x.', arpOct: 3, arpVol: 0.045,
    k: 'x.......x.......', s: '............x...', h: '..x...x...x...x.' },
  { // 7 Coral Drift - warm, swinging dorian
    bpm: 110, root: 45, scale: 'dorian', prog: [0, 6, 3, 0], bassW: 'triangle', bassCut: 620, bass: 'x..x....x..x..5.',
    padW: 'triangle', padVol: 0.05, arpW: 'triangle', arp: 'x.xx..x.x.xx..x.', arpOct: 2, arpVol: 0.042,
    k: 'x.....x.x.......', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' },
  { // 8 Kelp Dark - low and slow
    bpm: 90, root: 40, scale: 'minor', prog: [0, 0, 5, 3], bassW: 'sawtooth', bassCut: 300, bass: 'x.......x..x....',
    padW: 'sawtooth', padVol: 0.035, padCut: 620, arpW: 'sine', arp: 'x...x.....x.x...', arpOct: 2, arpVol: 0.05,
    k: 'x.........x.....', s: '........x.......', h: '....x.......x..x' },
  { // 9 Storm Trench - charged, fast sixteenths
    bpm: 128, root: 42, scale: 'phryg', prog: [0, 1, 5, 6], bassW: 'square', bassCut: 560, bass: 'x.x.xx.x.x.xx.x.',
    padW: 'sawtooth', padVol: 0.03, padCut: 1000, arpW: 'square', arp: 'xx.xx.xx.xx.xx.x', arpOct: 2, arpVol: 0.024, arpCut: 2400,
    k: 'x...x...x...x...', s: '....x.......x.x.', h: 'xxxxxxxxxxxxxxxx' },
  { // 10 Brood Deep - uneasy harmonic minor in halves
    bpm: 98, root: 41, scale: 'harm', prog: [0, 3, 1, 4], bassW: 'triangle', bassCut: 480, bass: 'x..x..x...x..x..',
    padW: 'sawtooth', padVol: 0.035, padCut: 760, arpW: 'triangle', arp: '..x..x..x..x..x.', arpOct: 2, arpVol: 0.046,
    k: 'x.....x.....x...', s: '........x.......', h: '..x..x..x..x..x.' },
  { // 11 Leviathan Maw - heavy, driving
    bpm: 134, root: 38, scale: 'phryg', prog: [0, 0, 1, 6], bassW: 'sawtooth', bassCut: 540, bass: 'x.xxx.xxx.xxx.xo',
    padW: 'sawtooth', padVol: 0.032, padCut: 900, arpW: 'square', arp: 'x..x..x.x..x..x.', arpOct: 2, arpVol: 0.026, arpCut: 2000,
    k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xo' },
];
var TRACKS = {
  menu: { bpm: 84, root: 45, scale: 'lyd', prog: [0, 4, 5, 3], bassW: 'sine', bassCut: 0, bass: 'x...............',
    padW: 'triangle', padVol: 0.06, padBars: 1, arpW: 'sine', arp: 'x..x..x...x..x..', arpOct: 2, arpVol: 0.045,
    k: '', s: '', h: '' },
  boss: { bpm: 138, root: 40, scale: 'phryg', prog: [0, 0, 1, 0], bassW: 'sawtooth', bassCut: 600, bass: 'xxoxxxoxxxoxxxox',
    padW: 'sawtooth', padVol: 0.03, padCut: 1000, arpW: 'square', arp: 'x..x..x.x..x..x.', arpOct: 1, arpVol: 0.03, arpCut: 1800,
    k: 'x.x.x.x.x.x.x.x.', s: '....X.......X..x', h: 'xxxxxxxxxxxxxxxx' },
  finale: { bpm: 146, root: 38, scale: 'harm', prog: [0, 5, 6, 4], bassW: 'sawtooth', bassCut: 700, bass: 'xoxoxoxoxoxoxoxo',
    padW: 'sawtooth', padVol: 0.035, padCut: 1400, arpW: 'square', arp: 'xxxxxxxxxxxxxxxx', arpOct: 2, arpVol: 0.022, arpCut: 2400,
    lead: [7, -1, -1, 9, 7, -1, 4, -1, 6, -1, -1, 7, 4, -1, 2, -1], leadW: 'sawtooth', leadVol: 0.035,
    k: 'x...x...x...x.x.', s: '....X.......X...', h: 'x.xox.xox.xox.xo' },
  victory: { bpm: 100, root: 48, scale: 'major', prog: [0, 4, 5, 3], bassW: 'triangle', bassCut: 0, bass: 'x...x...x...x.5.',
    padW: 'triangle', padVol: 0.055, arpW: 'triangle', arp: 'x.x.x.x.x.x.x.x.', arpOct: 2, arpVol: 0.045,
    k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' },
};
function trackDef(name, theme) {
  if (name === 'sector') { var n = SECTOR_TRACKS.length, th = ((theme | 0) % n + n) % n; return SECTOR_TRACKS[th]; }   // 0-5 the Frontier, 6-11 the Veil
  return TRACKS[name] || null;
}
function chordMidi(def, degree, idx) {     // scale degree + chord tone idx (0=root,1=third,2=fifth,3=octave...)
  var s = SC[def.scale] || SC.minor, d = degree + idx * 2, oct = Math.floor(d / 7);
  return def.root + s[((d % 7) + 7) % 7] + 12 * oct;
}
function startTrack(name, theme) {
  if (!ctx) return;
  var def = trackDef(name, theme), t = ctx.currentTime;
  if (cur) {                                  // crossfade out
    try { cur.g.gain.cancelScheduledValues(t); cur.g.gain.setValueAtTime(cur.g.gain.value, t); cur.g.gain.linearRampToValueAtTime(0.0001, t + 1.3); } catch (e) {}
    cur.until = t + 1.35; fading.push(cur); cur = null;
  }
  if (!def) { ensureTimer(); return; }
  var g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + 1.5); g.connect(musicBus);
  cur = { name: name, theme: theme | 0, def: def, g: g, step: 0, bar: 0, nextT: t + 0.08, spb: 60 / def.bpm / 4 };
  st.switches++;
  ensureTimer();
}
function resync() { if (ctx && cur) cur.nextT = Math.max(cur.nextT, ctx.currentTime + 0.05); }

function scheduleStep(tr, t) {
  var d = tr.def, i = tr.step & 15, bar = tr.bar, deg = d.prog[bar % d.prog.length], out = tr.g, spb = tr.spb;
  var c;
  // pad: a soft chord at the top of every bar (or every padBars)
  if (i === 0 && d.padW && (bar % (d.padBars || 1)) === 0) {
    var len = spb * 16 * (d.padBars || 1);
    for (var k = 0; k < 3; k++) tone(out, t, chordMidi(d, deg, k) + 12, len * 0.8, { wave: d.padW, vol: d.padVol, a: 0.25, r: len * 0.35, cut: d.padCut || 1600, det: 6 });
  }
  // bass
  c = d.bass.charAt(i);
  if (c && c !== '.') {
    var m = chordMidi(d, deg, 0) - 12 + (c === 'o' ? 12 : c === '5' ? 7 : c === '3' ? (SC[d.scale][2] || 3) : 0);
    tone(out, t, m, spb * 0.75, { wave: d.bassW, vol: 0.12, r: 0.06, cut: d.bassCut || 0, cutTo: d.bassCut ? d.bassCut * 0.45 : 0, q: 2 });
  }
  // arp (chord tones cycling, skipped every 8th bar for breathing room)
  c = d.arp.charAt(i);
  if (c && c !== '.' && (bar % 8) !== 7) {
    var seq = [0, 1, 2, 3, 2, 1], n = chordMidi(d, deg, seq[tr.step % seq.length]) + 12 * ((d.arpOct || 2) - 1);
    tone(out, t, n, spb * 0.5, { wave: d.arpW, vol: d.arpVol, r: 0.1, cut: d.arpCut || 0, echo: 0.6 });
  }
  // lead melody (finale)
  if (d.lead && bar % 4 >= 2) {
    var ld = d.lead[i];
    if (ld >= 0) tone(out, t, chordMidi(d, ld, 0) + 24, spb * 1.6, { wave: d.leadW, vol: d.leadVol, a: 0.01, r: 0.18, cut: 2600, echo: 0.5, det: 8 });
  }
  // drums
  if (d.k.charAt(i) === 'x') kick(out, t, 0.32);
  c = d.s.charAt(i); if (c === 'x' || c === 'X') snare(out, t, c === 'X' ? 0.16 : 0.1);
  c = d.h.charAt(i); if (c === 'x' || c === 'o') hat(out, t, (i % 4 === 2 ? 0.05 : 0.03), c === 'o');
  // a little fill every 8 bars
  if ((bar % 8) === 7 && i >= 12 && d.s) snare(out, t, 0.05 + 0.02 * (i - 12));
}

function tick() {
  if (!ctx) return;
  var t0 = now(), t = ctx.currentTime;
  if (!paused && !hidden && cur) {
    if (cur.nextT < t - 0.25) cur.nextT = t + 0.05;          // fell behind (tab throttled): skip ahead, don't burst
    var guard = 0;
    while (cur.nextT < t + LOOKAHEAD && guard++ < 16) {
      try { scheduleStep(cur, cur.nextT); } catch (e) {}
      cur.nextT += cur.spb; cur.step++; if ((cur.step & 15) === 0) cur.bar++;
    }
  }
  for (var i = fading.length - 1; i >= 0; i--) if (t > fading[i].until) { try { fading[i].g.disconnect(); } catch (e) {} fading.splice(i, 1); }
  var ms = now() - t0; st.ticks++; st.tickMs += ms; if (ms > st.tickMax) st.tickMax = ms;
  ensureTimer();
}
function ensureTimer() {
  var need = !!ctx && unlocked && !hidden && ((cur && !paused) || fading.length > 0);
  if (need && !timer) timer = setInterval(tick, TICK_MS);
  else if (!need && timer) { clearInterval(timer); timer = null; }
}

// ------------------------------------------------------------------ public: contexts, pause
Music.play = function (name, theme) {
  name = name || 'none'; theme = theme | 0;
  if (want.name === name && (name !== 'sector' || want.theme === theme) && (cur || name === 'none' || !unlocked)) return;
  want.name = name; want.theme = theme;
  if (!ctx || !unlocked) return;              // starts on the first gesture
  startTrack(name, theme);
};
Music.stop = function () { Music.play('none'); };
Music.current = function () { return { name: want.name, theme: want.theme, playing: cur ? cur.name : null }; };
Music.pause = function (on) {
  on = !!on; if (on === paused) return;
  paused = on; applyLevels(true);
  if (!on) resync();
  ensureTimer();
};
Music.isPaused = function () { return paused; };

// ------------------------------------------------------------------ stings (one-shots on the music bus)
function stingOut(t, len) {
  var g = ctx.createGain(); g.gain.value = 1; g.connect(musicBus);
  if (cur) { try { var p = cur.g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0.35, t + 0.08); p.setValueAtTime(0.35, t + len); p.linearRampToValueAtTime(1, t + len + 0.8); } catch (e) {} }
  return g;
}
Music.sting = function (name) {
  var c = ctx; if (!c || !unlocked || paused) return;
  var t = c.currentTime + 0.03, g, i;
  st.stings++;
  switch (name) {
    case 'victory': {
      g = stingOut(t, 2.2);
      var up = [60, 64, 67, 72, 76, 79];
      for (i = 0; i < up.length; i++) tone(g, t + i * 0.09, up[i], 0.12, { wave: 'triangle', vol: 0.12, r: 0.25, echo: 0.5 });
      [60, 64, 67, 72].forEach(function (m) { tone(g, t + 0.6, m, 1.0, { wave: 'sawtooth', vol: 0.07, a: 0.04, r: 0.9, cut: 2400, cutTo: 900, det: 7 }); });
      tone(g, t + 0.6, 48, 1.0, { wave: 'triangle', vol: 0.16, r: 0.8 });
      kick(g, t + 0.6, 0.4); noise(g, t + 0.6, 1.2, 0.05, 'highpass', 6000);
      break;
    }
    case 'defeat': {
      g = stingOut(t, 2.0);
      var dn = [67, 63, 60, 55];
      for (i = 0; i < dn.length; i++) tone(g, t + i * 0.22, dn[i], 0.22, { wave: 'triangle', vol: 0.1, r: 0.35, echo: 0.4 });
      [43, 46, 50].forEach(function (m) { tone(g, t + 0.9, m, 0.9, { wave: 'sawtooth', vol: 0.06, a: 0.1, r: 1.0, cut: 900, cutTo: 160 }); });
      break;
    }
    case 'boss': case 'ultimate': {
      g = stingOut(t, 1.4);
      var low = name === 'ultimate' ? 26 : 31;
      tone(g, t, low, 1.1, { wave: 'sawtooth', wave2: 'square', oct2: 12, vol: 0.14, a: 0.25, r: 0.6, cut: 200, cutTo: 1400, sweep: 1.0, det: 10 });
      noise(g, t, 1.2, 0.05, 'bandpass', 300, 1.2, 3000);
      kick(g, t + 1.1, 0.5); noise(g, t + 1.1, 0.4, 0.08, 'lowpass', 1800);
      if (name === 'ultimate') tone(g, t + 1.1, low + 13, 0.6, { wave: 'sawtooth', vol: 0.08, r: 0.6, cut: 1600, cutTo: 300 });
      break;
    }
    case 'sector': {
      g = stingOut(t, 0.8);
      [69, 76, 81].forEach(function (m, k) { tone(g, t + k * 0.08, m, 0.1, { wave: 'sine', vol: 0.08, r: 0.4, echo: 0.6 }); });
      break;
    }
  }
};

// ------------------------------------------------------------------ reward SFX (sfx bus, effects volume)
var coinT = 0, coinN = 0;
Music.sfx = function (name, arg) {
  var c = ensureCtx(); if (!c || !sfxBus || sfxMuted || sfxVol <= 0) return false;
  try { if (needsResume(c) && c.resume && !hidden) c.resume(); } catch (e) {}
  var t = c.currentTime + 0.005, o = sfxBus, i;
  st.sfx++;
  switch (name) {
    case 'coin': {                          // soft two-partial ping; a quick pickup streak climbs a pentatonic ladder
      var w = now();
      if (w - coinT < 45) return true;      // throttle (boss showers): at most ~22 pings/s
      coinN = w - coinT < 380 ? Math.min(coinN + 1, 9) : 0; coinT = w;
      var lad = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21], m = 84 + lad[coinN];
      tone(o, t, m, 0.03, { wave: 'sine', vol: 0.05, r: 0.09 });
      tone(o, t + 0.012, m + 7, 0.02, { wave: 'triangle', vol: 0.025, r: 0.07 });
      return true;
    }
    case 'level': {                         // bright rising triad + sparkle
      [72, 76, 79, 84].forEach(function (mm, k) { tone(o, t + k * 0.055, mm, 0.05, { wave: 'triangle', vol: 0.11, r: 0.18 }); tone(o, t + k * 0.055, mm + 12, 0.03, { wave: 'sine', vol: 0.04, r: 0.12 }); });
      noise(o, t + 0.15, 0.25, 0.03, 'highpass', 8000);
      return true;
    }
    case 'buy': {
      tone(o, t, 76, 0.04, { wave: 'triangle', vol: 0.09, r: 0.1 }); tone(o, t + 0.06, 83, 0.06, { wave: 'triangle', vol: 0.09, r: 0.14 });
      return true;
    }
    case 'crate': {                         // whoosh, then a pop chord that grows with rarity (0 common .. 4 mythic)
      var rar = Math.max(0, Math.min(4, arg | 0));
      noise(o, t, 0.3, 0.07, 'bandpass', 400, 1.4, 4000);
      var pop = t + 0.28, ch = [72, 76, 79, 84, 88, 91];
      for (i = 0; i < 3 + rar; i++) tone(o, pop + i * 0.045, ch[i], 0.08 + rar * 0.03, { wave: 'triangle', vol: 0.09, r: 0.25 + rar * 0.1 });
      if (rar >= 2) noise(o, pop, 0.5 + rar * 0.15, 0.03 + rar * 0.01, 'highpass', 7500);
      if (rar >= 3) tone(o, pop, 60, 0.5, { wave: 'sawtooth', vol: 0.06, a: 0.02, r: 0.6, cut: 2400, cutTo: 600, det: 9 });
      return true;
    }
    case 'evolve': {                        // filter-sweep rise into a major-7 bloom
      tone(o, t, 48, 0.45, { wave: 'sawtooth', wave2: 'sawtooth', oct2: 7, vol: 0.09, a: 0.05, r: 0.2, cut: 300, cutTo: 4000, sweep: 0.45, det: 12 });
      [72, 76, 79, 83, 88].forEach(function (mm, k) { tone(o, t + 0.42 + k * 0.05, mm, 0.12, { wave: 'triangle', vol: 0.09, r: 0.4 }); });
      noise(o, t + 0.42, 0.6, 0.035, 'highpass', 7000);
      return true;
    }
    case 'bossdown': {                      // boom + triumphant fifth
      kick(o, t, 0.55); noise(o, t, 0.5, 0.12, 'lowpass', 2200, 0.7, 200);
      [55, 62, 67, 74].forEach(function (mm, k) { tone(o, t + 0.12 + k * 0.07, mm, 0.25, { wave: 'triangle', vol: 0.09, r: 0.45 }); });
      tone(o, t + 0.4, 43, 0.4, { wave: 'sawtooth', vol: 0.06, r: 0.5, cut: 1200, cutTo: 300 });
      return true;
    }
  }
  return false;
};

Music.stats = function () {
  return { available: !!AC, state: ctx ? ctx.state : 'none', unlocked: unlocked, paused: paused, hidden: hidden,
    playing: cur ? cur.name : null, theme: cur ? cur.theme : null, fading: fading.length, ticks: st.ticks,
    tickMsAvg: st.ticks ? +(st.tickMs / st.ticks).toFixed(3) : 0, tickMsMax: +st.tickMax.toFixed(3), nodes: st.nodes,
    stings: st.stings, sfx: st.sfx, switches: st.switches, musicGain: musicBus ? +musicBus.gain.value.toFixed(3) : 0 };
};
})();
