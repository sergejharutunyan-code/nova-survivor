/* fx.js - NOVA SURVIVOR premium VFX library  ->  window.FX
 *
 * Canvas-2D, phone friendly:
 *   - every glow is a pre-rendered texture (cached per colour, bounded LRU) drawn with 'lighter'
 *   - ZERO shadowBlur, no gradient creation per particle per frame
 *   - pooled particles, global cap (900) with graceful degradation (fewer emitted when busy)
 *   - FX.update(dt) uses only the dt passed in (speed-scaled game time)
 * Coordinates: world space; callers pass screen = world + ox/oy (ctx already zoomed).
 *
 * Core:     FX.update(dt)  FX.draw(ctx,ox,oy,'under'|'over')  FX.clear()  FX.stats()
 * Emitters: FX.explosion(x,y,color,scale)  FX.hit(x,y,color,angle)  FX.muzzle(x,y,angle,color)
 *           FX.shockwave(x,y,radius,color)  FX.sparkle(x,y,color)  FX.levelUp(x,y)  FX.heal(x,y)
 *           FX.coinPop(x,y)  FX.gemPop(x,y)  FX.thruster(x,y,angle,color,intensity,key)
 *           FX.implode(x,y,radius,color)
 * Helpers:  FX.drawBolt  FX.drawEnemyBullet  FX.drawBeam  FX.drawOrb  FX.glow  FX.drawText
 *           FX.drawVignette  FX.drawThrusterFlame  FX.drawBlackHole  FX.drawMeteor  FX.drawMissileTrail
 *           FX.batchBegin(ctx) / FX.batchEnd(ctx)  (wrap many additive helper calls)
 */
(function () {
'use strict';

var TAU = Math.PI * 2;
var CAP = 900, RESERVE = 70;          // normal emits stop at CAP-RESERVE; priority (flash/ring) may use the reserve
var FX = {};
FX.FONT = "Saira, 'Segoe UI', Arial, sans-serif";
FX.dice = dice; FX.rnd = rnd;        // for the little chance game.js needs while drawing
FX.detail = 1;                        // global emit multiplier (0.3..1) - lower on weak devices

// ------------------------------------------------------------------ utils
function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// the effects' own chance (mulberry32), never Math.random(): that stream belongs to the flight, and a seeded flight must come out the same
// in every look and at every level of detail
var dseed = 20261225;
function dice() { dseed = dseed + 0x6D2B79F5 | 0; var t = Math.imul(dseed ^ dseed >>> 15, 1 | dseed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
function rnd(a, b) { return a + dice() * (b - a); }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function seeded(s) {                  // mulberry32 - deterministic textures
  return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
var _pc = null;
function parseColor(col) {
  if (typeof col !== 'string') col = '#ffffff';
  var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(col.trim()), hex;
  if (m) hex = m[1];
  else {
    if (!_pc) _pc = mkCanvas(1, 1).getContext('2d');
    _pc.fillStyle = '#ffffff'; _pc.fillStyle = col; var s = String(_pc.fillStyle);
    if (s.charAt(0) === '#') hex = s.slice(1);
    else { var n = s.match(/[\d.]+/g); return n && n.length >= 3 ? [n[0] | 0, n[1] | 0, n[2] | 0] : [255, 255, 255]; }
  }
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  var v = parseInt(hex, 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function mix(c, d, t) { return [Math.round(c[0] + (d[0] - c[0]) * t), Math.round(c[1] + (d[1] - c[1]) * t), Math.round(c[2] + (d[2] - c[2]) * t)]; }
function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
var WHITE = [255, 255, 255], BLACK = [0, 0, 0];
var AMBER = '#ff9a3c', HOT = '#ffb35c', IVORY = '#fff1d6', GOLD = '#f5c451', CYAN = '#5fe3ff', GREEN = '#3ddc97';

// draw an image rotated (ca/sa = cos/sin) around (x,y) without save/restore and without allocations
function rimg(ctx, img, x, y, ca, sa, dx, dy, dw, dh) {
  ctx.transform(ca, sa, -sa, ca, x, y);
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.transform(ca, -sa, sa, ca, -(ca * x + sa * y), sa * x - ca * y);
}

// ------------------------------------------------------------------ texture cache (bounded LRU per colour)
var cache = new Map(), CACHE_MAX = 28, tick = 0;
function entry(col) {
  var e = cache.get(col);
  if (e) { e.used = tick; return e; }
  if (cache.size >= CACHE_MAX) {                    // evict least recently used
    var oldK = null, oldU = Infinity;
    cache.forEach(function (v, k) { if (v.used < oldU) { oldU = v.used; oldK = k; } });
    if (oldK !== null) cache.delete(oldK);
  }
  var c = parseColor(col);
  e = { c: c, str: rgba(c, 1), hi: rgba(mix(c, WHITE, 0.6), 1), used: tick,
        glow: null, streak: null, flare: null, fire: null, bolt: null, boltC: null, beam: null, orbB: null, orbS: null, flame: null, ring: null };
  cache.set(col, e);
  return e;
}
function texGlow(e) {
  if (e.glow) return e.glow;
  var S = 64, cv = mkCanvas(S, S), g = cv.getContext('2d'), c = e.c;
  var gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, rgba(mix(c, WHITE, 0.55), 1)); gr.addColorStop(0.2, rgba(mix(c, WHITE, 0.15), 0.78));
  gr.addColorStop(0.5, rgba(c, 0.3)); gr.addColorStop(0.8, rgba(c, 0.08)); gr.addColorStop(1, rgba(c, 0));
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return (e.glow = cv);
}
function texStreak(e) {          // 64x16, head at the right (x~58), tail fades to the left
  if (e.streak) return e.streak;
  var cv = mkCanvas(64, 16), g = cv.getContext('2d'), c = e.c;
  g.globalCompositeOperation = 'lighter';
  g.save(); g.translate(40, 8); g.scale(1, 0.26);
  var gr = g.createRadialGradient(0, 0, 0, 0, 0, 26);
  gr.addColorStop(0, rgba(c, 0.6)); gr.addColorStop(0.5, rgba(c, 0.2)); gr.addColorStop(1, rgba(c, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 26, 0, TAU); g.fill(); g.restore();
  var lg = g.createLinearGradient(4, 0, 60, 0);
  lg.addColorStop(0, rgba(c, 0)); lg.addColorStop(0.6, rgba(mix(c, WHITE, 0.5), 0.75)); lg.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = lg; g.beginPath(); g.moveTo(4, 8); g.lineTo(58, 6.3); g.arc(58, 8, 1.7, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill();
  return (e.streak = cv);
}
function texFlare(e) {           // symmetric 64x12 anamorphic line
  if (e.flare) return e.flare;
  var cv = mkCanvas(64, 12), g = cv.getContext('2d'), c = e.c;
  g.save(); g.translate(32, 6); g.scale(1, 6 / 32);
  var gr = g.createRadialGradient(0, 0, 0, 0, 0, 32);
  gr.addColorStop(0, rgba(mix(c, WHITE, 0.7), 1)); gr.addColorStop(0.18, rgba(c, 0.7)); gr.addColorStop(0.5, rgba(c, 0.2)); gr.addColorStop(1, rgba(c, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 32, 0, TAU); g.fill(); g.restore();
  return (e.flare = cv);
}
function buildFire(c, seed) {    // 128px puffy fireball lobe, tinted
  var S = 128, cv = mkCanvas(S, S), g = cv.getContext('2d'), R = seeded(seed), i;
  var core = mix(c, WHITE, 0.6), edge = c;
  g.globalCompositeOperation = 'lighter';
  for (i = 0; i < 9; i++) {
    var a = R() * TAU, d = R() * S * 0.2, bx = S / 2 + Math.cos(a) * d, by = S / 2 + Math.sin(a) * d, br = S * (0.13 + R() * 0.17);
    var gr = g.createRadialGradient(bx, by, 0, bx, by, br);
    gr.addColorStop(0, rgba(core, 0.42)); gr.addColorStop(0.5, rgba(c, 0.3)); gr.addColorStop(1, rgba(edge, 0));
    g.fillStyle = gr; g.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  for (i = 0; i < 46; i++) {     // fine turbulent detail
    var a2 = R() * TAU, d2 = Math.sqrt(R()) * S * 0.3, sx = S / 2 + Math.cos(a2) * d2, sy = S / 2 + Math.sin(a2) * d2, sr = 2 + R() * 6;
    g.fillStyle = rgba(R() < 0.5 ? core : c, 0.12 + R() * 0.12);
    g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
  }
  var cg = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.24);
  cg.addColorStop(0, rgba(core, 0.6)); cg.addColorStop(1, rgba(c, 0));
  g.fillStyle = cg; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'destination-in';
  var m = g.createRadialGradient(S / 2, S / 2, S * 0.16, S / 2, S / 2, S * 0.5);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, S, S);
  return cv;
}
function texFire(e, v) {
  if (!e.fire) e.fire = [null, null, null];
  return e.fire[v] || (e.fire[v] = buildFire(e.c, 101 + v * 977 + e.c[0] * 7 + e.c[2]));
}
function texBolt(e, crit) {      // 56x24 plasma bolt, head at (40,12), tail to the left
  var k = crit ? 'boltC' : 'bolt';
  if (e[k]) return e[k];
  var cv = mkCanvas(56, 24), g = cv.getContext('2d'), c = crit ? mix(e.c, [255, 207, 58], 0.75) : e.c, hx = 48, hy = 12;
  g.translate(-8, 0);                                 // crop the empty tail end (fill-rate)
  g.globalCompositeOperation = 'lighter';
  g.save(); g.translate(hx - 7, hy); g.scale(2.1, 1);
  var gr = g.createRadialGradient(0, 0, 0, 0, 0, 11);
  gr.addColorStop(0, rgba(c, crit ? 0.6 : 0.46)); gr.addColorStop(0.5, rgba(c, 0.15)); gr.addColorStop(1, rgba(c, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); g.restore();
  var lg = g.createLinearGradient(10, 0, hx, 0);
  lg.addColorStop(0, rgba(c, 0)); lg.addColorStop(1, rgba(mix(c, WHITE, 0.2), 0.8));
  g.fillStyle = lg; g.beginPath(); g.moveTo(10, hy); g.lineTo(hx, hy - 3.6); g.lineTo(hx, hy + 3.6); g.closePath(); g.fill();
  var cg = g.createLinearGradient(hx - 20, 0, hx + 2.5, 0);
  cg.addColorStop(0, 'rgba(255,255,255,0)'); cg.addColorStop(0.7, rgba(mix(c, WHITE, 0.75), 0.95)); cg.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = cg; g.beginPath(); g.moveTo(hx - 20, hy); g.lineTo(hx, hy - 2.3); g.arc(hx, hy, 2.3, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill();
  var hg = g.createRadialGradient(hx, hy, 0, hx, hy, 7);
  hg.addColorStop(0, 'rgba(255,255,255,0.95)'); hg.addColorStop(0.45, rgba(c, 0.45)); hg.addColorStop(1, rgba(c, 0));
  g.fillStyle = hg; g.fillRect(hx - 7, hy - 7, 14, 14);
  return (e[k] = cv);
}
function texRing(e) {            // 128px shock-front: bright leading edge, soft trailing pressure gradient inside
  if (e.ring) return e.ring;
  var S = 128, h = S / 2, cv = mkCanvas(S, S), g = cv.getContext('2d'), c = e.c;
  var gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, rgba(c, 0)); gr.addColorStop(0.55, rgba(c, 0)); gr.addColorStop(0.8, rgba(c, 0.08));
  gr.addColorStop(0.9, rgba(mix(c, WHITE, 0.3), 0.55)); gr.addColorStop(0.945, rgba(mix(c, WHITE, 0.7), 1));
  gr.addColorStop(0.975, rgba(c, 0.3)); gr.addColorStop(1, rgba(c, 0));
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return (e.ring = cv);
}
function texBeam(e) {            // 16x64 vertical soft profile, stretched along the beam
  if (e.beam) return e.beam;
  var cv = mkCanvas(16, 64), g = cv.getContext('2d'), c = e.c;
  var lg = g.createLinearGradient(0, 0, 0, 64);
  lg.addColorStop(0, rgba(c, 0)); lg.addColorStop(0.22, rgba(c, 0.1)); lg.addColorStop(0.38, rgba(c, 0.38));
  lg.addColorStop(0.45, rgba(mix(c, WHITE, 0.45), 0.85)); lg.addColorStop(0.5, 'rgba(255,255,255,1)');
  lg.addColorStop(0.55, rgba(mix(c, WHITE, 0.45), 0.85)); lg.addColorStop(0.62, rgba(c, 0.38));
  lg.addColorStop(0.78, rgba(c, 0.1)); lg.addColorStop(1, rgba(c, 0));
  g.fillStyle = lg; g.fillRect(0, 0, 16, 64);
  return (e.beam = cv);
}
function texOrb(e) {             // plasma sphere base (fixed key light) + swirl layer (rotated at draw)
  if (e.orbB) return e.orbB;
  var S = 64, c = e.c, cv = mkCanvas(S, S), g = cv.getContext('2d');
  var gr = g.createRadialGradient(S * 0.4, S * 0.38, 1, S / 2, S / 2, 22);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, rgba(mix(c, WHITE, 0.5), 1));
  gr.addColorStop(0.62, rgba(c, 1)); gr.addColorStop(1, rgba(mix(c, BLACK, 0.55), 1));
  g.fillStyle = gr; g.beginPath(); g.arc(S / 2, S / 2, 22, 0, TAU); g.fill();
  g.strokeStyle = rgba(mix(c, WHITE, 0.7), 0.55); g.lineWidth = 1.2;             // thin warm rim (lower right)
  g.beginPath(); g.arc(S / 2, S / 2, 21.2, -0.2, 1.9); g.stroke();
  e.orbB = cv;
  var sv = mkCanvas(S, S), s = sv.getContext('2d');
  s.globalCompositeOperation = 'lighter'; s.lineCap = 'round';
  for (var i = 0; i < 3; i++) {
    s.strokeStyle = rgba(mix(c, WHITE, 0.85), 0.8 - i * 0.15); s.lineWidth = 2.4 - i * 0.5;
    s.beginPath(); s.arc(S / 2, S / 2, 8 + i * 5, i * 2.1, i * 2.1 + 2.3); s.stroke();
  }
  e.orbS = sv;
  return cv;
}
function texFlame(e) {           // 64x24, nozzle at x=3, flame along +x
  if (e.flame) return e.flame;
  var cv = mkCanvas(64, 24), g = cv.getContext('2d'), c = e.c;
  g.globalCompositeOperation = 'lighter';
  g.save(); g.translate(3, 12); g.scale(5, 1);
  var gr = g.createRadialGradient(0, 0, 0, 0, 0, 12);
  gr.addColorStop(0, rgba(mix(c, WHITE, 0.8), 1)); gr.addColorStop(0.18, rgba(mix(c, WHITE, 0.3), 0.85));
  gr.addColorStop(0.45, rgba(c, 0.5)); gr.addColorStop(0.75, rgba(mix(c, [255, 40, 0], 0.5), 0.14)); gr.addColorStop(1, rgba(c, 0));
  g.fillStyle = gr; g.fillRect(0, -12, 13, 24); g.restore();
  g.save(); g.translate(3, 12); g.scale(3.2, 1);
  var cg = g.createRadialGradient(0, 0, 0, 0, 0, 4);
  cg.addColorStop(0, 'rgba(255,255,255,1)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = cg; g.fillRect(0, -4, 4, 8); g.restore();
  return (e.flame = cv);
}
// shared (colour-independent) textures
var shared = {};
function texSmoke(v) {
  var k = 'smoke' + v; if (shared[k]) return shared[k];
  var S = 128, cv = mkCanvas(S, S), g = cv.getContext('2d'), R = seeded(4242 + v * 131), i;
  for (i = 0; i < 11; i++) {
    var a = R() * TAU, d = R() * S * 0.19, bx = S / 2 + Math.cos(a) * d, by = S / 2 + Math.sin(a) * d, br = S * (0.14 + R() * 0.16);
    var gr = g.createRadialGradient(bx, by, 0, bx, by, br);
    gr.addColorStop(0, 'rgba(30,33,42,0.55)'); gr.addColorStop(0.6, 'rgba(24,27,35,0.25)'); gr.addColorStop(1, 'rgba(20,22,30,0)');
    g.fillStyle = gr; g.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  g.globalCompositeOperation = 'source-atop';      // key light upper-left, cool fill lower-right
  var lg = g.createLinearGradient(S * 0.2, S * 0.2, S * 0.8, S * 0.8);
  lg.addColorStop(0, 'rgba(150,160,184,0.30)'); lg.addColorStop(0.5, 'rgba(60,66,80,0.05)'); lg.addColorStop(1, 'rgba(50,80,130,0.12)');
  g.fillStyle = lg; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'destination-in';
  var m = g.createRadialGradient(S / 2, S / 2, S * 0.04, S / 2, S / 2, S * 0.5);
  m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.55, 'rgba(0,0,0,0.6)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = m; g.fillRect(0, 0, S, S);
  return (shared[k] = cv);
}
function texScorch() {
  if (shared.scorch) return shared.scorch;
  var S = 96, cv = mkCanvas(S, S), g = cv.getContext('2d'), R = seeded(777);
  for (var i = 0; i < 9; i++) {
    var a = R() * TAU, d = R() * S * 0.14, bx = S / 2 + Math.cos(a) * d, by = S / 2 + Math.sin(a) * d, br = S * (0.18 + R() * 0.2);
    var gr = g.createRadialGradient(bx, by, 0, bx, by, br);
    gr.addColorStop(0, 'rgba(4,3,6,0.45)'); gr.addColorStop(1, 'rgba(4,3,6,0)');
    g.fillStyle = gr; g.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  return (shared.scorch = cv);
}
function texDebris() {           // 4 pre-lit hull chunks, 32px each
  if (shared.debris) return shared.debris;
  var cv = mkCanvas(128, 32), g = cv.getContext('2d'), R = seeded(99);
  for (var v = 0; v < 4; v++) {
    var cx = v * 32 + 16, cy = 16, n = 5 + (R() * 3 | 0);
    g.beginPath();
    for (var i = 0; i < n; i++) { var a = i / n * TAU + R() * 0.5, r = 7 + R() * 7; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8); }
    g.closePath();
    var lg = g.createLinearGradient(cx - 12, cy - 12, cx + 12, cy + 12);
    lg.addColorStop(0, '#7a8293'); lg.addColorStop(0.45, '#2a303b'); lg.addColorStop(1, '#0a0c11');
    g.fillStyle = lg; g.fill();
    g.strokeStyle = 'rgba(255,170,90,0.55)'; g.lineWidth = 1.1; g.stroke();
  }
  return (shared.debris = cv);
}
function texEBullet() {
  if (shared.eb) return shared.eb;
  var S = 64, cv = mkCanvas(S, S), g = cv.getContext('2d'), h = S / 2;
  var gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, 'rgba(255,250,235,1)'); gr.addColorStop(0.12, 'rgba(255,214,130,1)'); gr.addColorStop(0.24, 'rgba(255,110,40,0.95)');
  gr.addColorStop(0.36, 'rgba(235,40,40,0.7)'); gr.addColorStop(0.55, 'rgba(170,10,40,0.25)'); gr.addColorStop(1, 'rgba(120,0,30,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgba(255,90,50,0.55)'; g.lineWidth = 1.6;
  g.beginPath(); g.arc(h, h, S * 0.3, 0, TAU); g.stroke();
  return (shared.eb = cv);
}
function texBed() {
  if (shared.bed) return shared.bed;
  var S = 64, cv = mkCanvas(S, S), g = cv.getContext('2d'), h = S / 2, gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, 'rgba(18,3,12,0.9)'); gr.addColorStop(0.55, 'rgba(18,3,12,0.75)'); gr.addColorStop(1, 'rgba(18,3,12,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return (shared.bed = cv);
}
function texVoid() {             // black-hole core (source-over)
  if (shared.vd) return shared.vd;
  var S = 96, cv = mkCanvas(S, S), g = cv.getContext('2d'), h = S / 2;
  var gr = g.createRadialGradient(h, h, 0, h, h, h);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(3,0,10,0.97)'); gr.addColorStop(0.72, 'rgba(18,6,36,0.6)'); gr.addColorStop(1, 'rgba(18,6,36,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return (shared.vd = cv);
}
function texSwirl() {            // accretion spiral arms
  if (shared.sw) return shared.sw;
  var S = 128, cv = mkCanvas(S, S), g = cv.getContext('2d'), h = S / 2, R = seeded(31);
  g.globalCompositeOperation = 'lighter';
  for (var arm = 0; arm < 3; arm++) {
    for (var j = 0; j < 40; j++) {
      var t = j / 40, a = arm * TAU / 3 + t * 3.4, r = 12 + t * 50;
      var x = h + Math.cos(a) * r, y = h + Math.sin(a) * r, s = 2 + (1 - t) * 4 + R() * 2;
      var col = t < 0.3 ? '255,220,255' : t < 0.65 ? '186,130,255' : '120,70,230';
      g.fillStyle = 'rgba(' + col + ',' + ((1 - t) * 0.32).toFixed(3) + ')';
      g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
    }
  }
  return (shared.sw = cv);
}

// ------------------------------------------------------------------ particles
var K_GLOW = 0, K_FIRE = 1, K_SMOKE = 2, K_SPARK = 3, K_DEBRIS = 4, K_RING = 5, K_SCORCH = 6, K_FLOOR = 7, K_STAR = 8;
var pool = [], live = [], clock = 0;
var frameCost = 0, costEma = 0, autoQ = 1, frameEma = 0, lastFrameT = 0;
// mass-kill guard: full-detail explosions per rendered frame, then a cheap path (fill-rate bound GPUs)
var EXP_FULL = 8, expCount = 0, SCORCH_MAX = 40, scorchQ = [], pSerial = 0;
FX.autoDetail = true;                                // set false to disable frame-time based emit scaling           // self-measured draw cost -> automatic detail (software canvases)
var perfNow = (window.performance && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };
function newP() { return { k: 0, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, s0: 1, s1: 1, a: 1, rot: 0, vr: 0, drag: 0, v: 0, t1: null, t2: null, e: null }; }
function spawn(k, x, y, life, delay, prio) {
  var n = live.length;
  if (n >= CAP || (!prio && n >= CAP - RESERVE)) return null;
  var p = pool.length ? pool.pop() : newP();
  p.k = k; p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.age = -(delay || 0); p.life = life;
  p.a = 1; p.rot = 0; p.vr = 0; p.drag = 0; p.v = 0; p.s0 = p.s1 = 1; p.t1 = p.t2 = null; p.e = null;
  p.sid = ++pSerial;
  live.push(p); return p;
}
function quality() {
  var n = live.length, lo = CAP * 0.35;
  var q = n < lo ? 1 : Math.max(0.15, 1 - (n - lo) / (CAP - lo));
  return q * FX.detail * autoQ;
}
function cnt(base, q) { return Math.floor(base * q + dice()); }
function vel(p, ang, spd) { p.vx = Math.cos(ang) * spd; p.vy = Math.sin(ang) * spd; }

FX.update = function (dt) {
  if (!(dt > 0)) return;
  if (dt > 0.1) dt = 0.1;
  clock += dt; tick++;
  for (var i = live.length - 1; i >= 0; i--) {
    var p = live[i];
    p.age += dt;
    if (p.age >= p.life) { live[i] = live[live.length - 1]; live.pop(); pool.push(p); continue; }
    if (p.age < 0) continue;
    if (p.drag) { var f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.vr) p.rot += p.vr * dt;
  }
};
FX.clear = function () { while (live.length) pool.push(live.pop()); thrLast = {}; thrAcc = {}; scorchQ.length = 0; expCount = kfxCount = 0; };
FX.stats = function () { return { alive: live.length, cap: CAP, pooled: pool.length, textures: cache.size, autoDetail: +autoQ.toFixed(2), drawMsEma: +costEma.toFixed(2), frameMsEma: +frameEma.toFixed(1) }; };
FX.setCap = function (n) { CAP = Math.max(200, n | 0); };

FX.draw = function (ctx, ox, oy, layer) {
  var n = live.length;
  var T0 = perfNow();
  if (layer === 'under') {                 // frame boundary: adapt to measured cost of the previous frame
    boltLod = boltCount > 160 ? Math.max(0.6, 1 - (boltCount - 160) / 800) : 1; boltCount = 0;
    costEma = costEma * 0.92 + frameCost * 0.08; frameCost = 0;
    if (lastFrameT) {                      // wall-clock frame interval (captures GPU/raster cost the submit timer can't see)
      var fd = T0 - lastFrameT;
      if (fd > 0 && fd < 400) frameEma = frameEma ? frameEma * 0.93 + fd * 0.07 : fd;
    }
    lastFrameT = T0; expCount = kfxCount = 0;
    if (FX.autoDetail) autoQ = frameEma > 24 ? Math.max(0.35, autoQ - 0.012) : frameEma < 19 ? Math.min(1, autoQ + 0.006) : autoQ;
    else autoQ = 1;
  }
  if (!n) return;
  ox = ox || 0; oy = oy || 0;
  var under = layer === 'under', i, p, k, t, a, sz;
  ctx.save();
  // ---- pass 1: normal blending (scorch / smoke / debris bodies)
  for (i = 0; i < n; i++) {
    p = live[i]; if (p.age < 0) continue;
    k = p.k; t = p.age / p.life;
    if (under) {
      if (k !== K_SCORCH) continue;
      a = p.a * (t < 0.04 ? t / 0.04 : 1) * (1 - t);
      if (a <= 0.005) continue;
      ctx.globalAlpha = a; sz = p.s0;
      ctx.drawImage(p.t1, p.x + ox - sz, p.y + oy - sz * 0.8, sz * 2, sz * 1.6);
    } else if (k === K_SMOKE) {
      a = p.a * (t < 0.15 ? t / 0.15 : 1) * Math.pow(1 - t, 1.3);
      if (a <= 0.005) continue;
      sz = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) * (1 - t));
      ctx.globalAlpha = a;
      ctx.drawImage(p.t1, p.x + ox - sz, p.y + oy - sz, sz * 2, sz * 2);
    } else if (k === K_DEBRIS) {
      a = p.a * (t > 0.7 ? (1 - t) / 0.3 : 1);
      ctx.globalAlpha = a; sz = p.s0;
      var ca = Math.cos(p.rot), sa = Math.sin(p.rot), x = p.x + ox, y = p.y + oy, img = p.t2;
      ctx.transform(ca, sa, -sa, ca, x, y);
      ctx.drawImage(img, p.v * 32, 0, 32, 32, -sz / 2, -sz / 2, sz, sz);
      ctx.transform(ca, -sa, sa, ca, -(ca * x + sa * y), sa * x - ca * y);
    }
  }
  // ---- pass 2: additive light
  ctx.globalCompositeOperation = 'lighter';
  for (i = 0; i < n; i++) {
    p = live[i]; if (p.age < 0) continue;
    k = p.k; t = p.age / p.life;
    var x2 = p.x + ox, y2 = p.y + oy;
    if (under) {
      if (k !== K_FLOOR) continue;
      a = p.a * (1 - t) * (1 - t); sz = (p.s0 + (p.s1 - p.s0) * (1 - (1 - t) * (1 - t))) * 0.8;
      ctx.globalAlpha = a; ctx.drawImage(p.t1, x2 - sz, y2 - sz, sz * 2, sz * 2);
      continue;
    }
    switch (k) {
      case K_GLOW: {
        a = p.v === 1 ? Math.sin(Math.PI * t) : p.v === 2 ? 1 - t : (1 - t) * (1 - t);
        a *= p.a; if (a <= 0.005) break;
        sz = (p.s0 + (p.s1 - p.s0) * (1 - (1 - t) * (1 - t))) * 0.8;
        ctx.globalAlpha = a > 1 ? 1 : a; ctx.drawImage(p.t1, x2 - sz, y2 - sz, sz * 2, sz * 2);
        break;
      }
      case K_FIRE: {
        a = p.a * (t < 0.08 ? t / 0.08 : 1) * (1 - t) * (1.15 - t * 0.6);
        if (a <= 0.005) break;
        sz = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) * (1 - t) * (1 - t));
        var c1 = Math.cos(p.rot), s1 = Math.sin(p.rot), hw = 1 - t * 2.4;
        if (hw > 0) { ctx.globalAlpha = a * hw; rimg(ctx, p.t1, x2, y2, c1, s1, -sz, -sz, sz * 2, sz * 2); }
        ctx.globalAlpha = a * (hw > 0 ? 1 - hw * 0.4 : 1); rimg(ctx, p.t2, x2, y2, s1, c1, -sz, -sz, sz * 2, sz * 2);
        break;
      }
      case K_SPARK: {
        var m = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
        a = p.a * (1 - t); if (a <= 0.01) break;
        var len = p.s0 * 2 + m * p.s1, w = p.s0 * (1 - t * 0.5);
        ctx.globalAlpha = a; rimg(ctx, p.t1, x2, y2, p.vx / m, p.vy / m, -len * 0.906, -w * 1.6, len, w * 3.2);
        break;
      }
      case K_DEBRIS: {
        a = p.a * (1 - t * 1.8); if (a <= 0.01) break;
        sz = p.s0 * 1.5; ctx.globalAlpha = a * 0.8;
        ctx.drawImage(p.t1, x2 - sz, y2 - sz, sz * 2, sz * 2);
        break;
      }
      case K_RING: {
        var e = p.e, kk = 1 - t, r = p.s0 + (p.s1 - p.s0) * (1 - kk * kk * kk);
        a = p.a * Math.pow(kk, 1.5); if (a <= 0.01) break;
        if (r < 130 && p.v > 0) {                       // textured shock-front (soft, volumetric)
          ctx.globalAlpha = a > 1 ? 1 : a; ctx.drawImage(texRing(e), x2 - r, y2 - r, r * 2, r * 2);
          break;
        }
        var th = Math.abs(p.v) * (1 - t * 0.55);
        ctx.beginPath(); ctx.arc(x2, y2, r, 0, TAU);
        ctx.strokeStyle = e.str; ctx.globalAlpha = a * 0.3; ctx.lineWidth = th * 2.6; ctx.stroke();
        ctx.strokeStyle = e.hi; ctx.globalAlpha = a > 1 ? 1 : a; ctx.lineWidth = th * 0.6; ctx.stroke();
        break;
      }
      case K_STAR: {
        var L = p.s0 * Math.sin(Math.PI * Math.min(1, t * 1.3)); a = p.a * (1 - t * 0.6);
        if (L < 0.5) break;
        var cr = Math.cos(p.rot), sr = Math.sin(p.rot), hh = L * (p.v === 1 ? 0.07 : 0.16);
        ctx.globalAlpha = a > 1 ? 1 : a;
        rimg(ctx, p.t1, x2, y2, cr, sr, -L, -hh, L * 2, hh * 2);
        if (p.v !== 1) rimg(ctx, p.t1, x2, y2, -sr, cr, -L * 0.7, -hh, L * 1.4, hh * 2);
        if (p.t2) { var gs = L * 0.35; ctx.drawImage(p.t2, x2 - gs, y2 - gs, gs * 2, gs * 2); }
        break;
      }
    }
  }
  ctx.restore();
  frameCost += perfNow() - T0;
};

// ------------------------------------------------------------------ emitter building blocks
function pGlow(x, y, tex, s0, s1, life, a, curve, delay, prio) {
  var p = spawn(K_GLOW, x, y, life, delay, prio); if (!p) return null;
  p.t1 = tex; p.s0 = s0; p.s1 = s1; p.a = a; p.v = curve || 0; return p;
}
function pRing(x, y, e, r0, r1, life, th, a, delay, fill) {
  var p = spawn(K_RING, x, y, life, delay, true); if (!p) return null;
  p.e = e; p.s0 = r0; p.s1 = r1; p.v = fill === false ? -th : th; p.a = a; return p;
}
function pSpark(x, y, e, ang, spd, life, w, streak, drag, delay) {
  var p = spawn(K_SPARK, x, y, life, delay); if (!p) return null;
  p.t1 = texStreak(e); vel(p, ang, spd); p.s0 = w; p.s1 = streak; p.drag = drag; return p;
}
function pStar(x, y, e, size, life, rot, delay, aniso, prio) {
  var p = spawn(K_STAR, x, y, life, delay, prio); if (!p) return null;
  p.t1 = texFlare(e); p.t2 = aniso ? null : texGlow(e); p.s0 = size; p.rot = rot; p.v = aniso ? 1 : 0; return p;
}

function blast(x, y, e, s, delay, q, primary) {
  var rs = Math.sqrt(s), i, p, a, hotE = entry(HOT), white = entry('#ffffff');
  // flash: white-hot pinpoint + tinted bloom
  pGlow(x, y, texGlow(white), 7 * s, 30 * s, 0.11 + 0.02 * s, 1, 0, delay, true);
  pGlow(x, y, texGlow(e), 16 * s, 58 * s, 0.22 + 0.04 * s, 0.8, 0, delay, true);
  if (primary && s >= 1.5) pStar(x, y, hotE, 110 * s, 0.26 + 0.04 * s, 0, delay, true, true);   // anamorphic streak
  if (primary) {   // floor light + scorch decal (under layer); dropped for small blasts when the pool is busy
    var busy = s < 1.5 && live.length > CAP * 0.4;
    if (!busy) { p = spawn(K_FLOOR, x, y, 0.35 + 0.08 * s, delay, true); if (p) { p.t1 = texGlow(e); p.s0 = 20 * s; p.s1 = 52 * s; p.a = 0.5; } }
    if (s >= 0.9 && !busy) {
      p = spawn(K_SCORCH, x, y, 2.2 + s * 0.4, delay);
      if (p) {
        p.t1 = texScorch(); p.s0 = 26 * s; p.a = 0.8;
        if (scorchQ.length >= SCORCH_MAX) {        // recycle the oldest decal still alive (fade it out fast)
          var o = scorchQ.shift();
          if (o.p.sid === o.sid && o.p.k === K_SCORCH && o.p.age < o.p.life) o.p.life = Math.max(0, o.p.age) + 0.25;
        }
        scorchQ.push({ p: p, sid: p.sid });
      }
    }
    pRing(x, y, e, 5 * s, 58 * s, 0.26 + 0.06 * s, 2.4 * rs, 0.85, delay + 0.015, true);
    if (s >= 1.6) pRing(x, y, hotE, 8 * s, 92 * s, 0.38 + 0.05 * s, 1.4 * rs, 0.45, delay + 0.07, false);
  }
  // fireball lobes (white-hot core -> tinted body), spinning and expanding
  var nF = Math.max(2, cnt(2 + 1.6 * s, q));
  for (i = 0; i < nF; i++) {
    a = dice() * TAU;
    p = spawn(K_FIRE, x + Math.cos(a) * rnd(0, 4 * s), y + Math.sin(a) * rnd(0, 4 * s), rnd(0.36, 0.6) * (0.85 + 0.12 * s), delay + i * 0.015);
    if (!p) break;
    vel(p, a, rnd(20, 70) * s); p.drag = 3.4;
    p.t1 = texFire(hotE, i % 3); p.t2 = texFire(e, (i + 1) % 3);
    p.s0 = rnd(7, 11) * s; p.s1 = rnd(20, 28) * s; p.rot = dice() * TAU; p.vr = rnd(-2.5, 2.5); p.a = 0.7;
  }
  // embers / sparks: long hot streaks that cool
  var nS = cnt(6 + 4 * s, q);
  for (i = 0; i < nS; i++) {
    pSpark(x, y, i & 1 ? hotE : e, dice() * TAU, rnd(200, 600) * rs, rnd(0.25, 0.65), rnd(1.6, 2.6) * Math.min(1.7, rs), 0.05, rnd(2.6, 4.2), delay);
  }
  // tumbling hull debris (hot edges cool down)
  if (primary) {
    var nD = cnt(2 + 1.5 * s, q), dt = texDebris();
    for (i = 0; i < nD; i++) {
      p = spawn(K_DEBRIS, x, y, rnd(0.6, 1.1) * (0.9 + 0.1 * s), delay); if (!p) break;
      vel(p, dice() * TAU, rnd(90, 260) * rs); p.drag = 1.8; p.rot = dice() * TAU; p.vr = rnd(-12, 12);
      p.s0 = rnd(6, 10) * Math.min(2.2, rs); p.v = i & 3; p.t2 = dt; p.t1 = texGlow(i & 1 ? hotE : e);
    }
  }
  // dissipating smoke (lit from upper-left)
  var nK = cnt(1.5 + 1.3 * s, q);
  for (i = 0; i < nK; i++) {
    a = dice() * TAU;
    p = spawn(K_SMOKE, x + Math.cos(a) * rnd(2, 10) * s, y + Math.sin(a) * rnd(2, 10) * s, rnd(0.9, 1.4) * (0.85 + 0.12 * s), delay + rnd(0.05, 0.12));
    if (!p) break;
    vel(p, a, rnd(14, 40) * s); p.drag = 1.3; p.t1 = texSmoke(i % 3);
    p.s0 = 12 * s; p.s1 = rnd(30, 42) * s; p.a = rnd(0.55, 0.75);
  }
}

// ------------------------------------------------------------------ public emitters
FX.explosion = function (x, y, color, scale) {
  var s = scale > 0 ? scale : 1, e = entry(color || AMBER), q = quality();
  if (++expCount > EXP_FULL && s < 1.5) {           // over this frame's budget: tinted bloom + 2 sparks only
    pGlow(x, y, texGlow(e), 14 * s, 46 * s, 0.2 + 0.04 * s, 0.75, 0, 0, true);
    for (var j = 0; j < 2; j++) pSpark(x, y, j ? entry(HOT) : e, dice() * TAU, rnd(200, 520) * Math.sqrt(s), rnd(0.25, 0.5), 2, 0.05, 3.4, 0);
    return;
  }
  blast(x, y, e, s, 0, q, true);
  if (s >= 2.4) {                                   // boss / mega: chained secondary detonations + lingering glow
    var m = s >= 3.5 ? 7 : 4, hot = entry(HOT);
    for (var i = 0; i < m; i++) {
      var a = dice() * TAU, d = rnd(18, 46) * s;
      blast(x + Math.cos(a) * d, y + Math.sin(a) * d, i & 1 ? hot : e, s * rnd(0.32, 0.45), 0.1 + i * rnd(0.07, 0.11), q * 0.7, false);
    }
    pGlow(x, y, texGlow(e), 40 * s, 70 * s, 1.1 + 0.2 * s, 0.35, 1, 0.05, true);
    pRing(x, y, entry('#ffffff'), 10 * s, 150 * s, 0.7, 2 * Math.sqrt(s), 0.5, 0.18, false);
  }
};
// Phase 4 · B (4.5): Flight Log kill effects: a small flourish on top of the explosion, at most 6 particles, at most 5 a frame
var KFX_MAX = 5, kfxCount = 0;
var KFX = {
  sparks: function (x, y, s) { var e = entry('#ffd76a'), a = dice() * TAU; for (var i = 0; i < 6; i++) { var b = a + i * TAU / 6, p = pStar(x + Math.cos(b) * 10 * s, y + Math.sin(b) * 10 * s, e, (i & 1 ? 9 : 13) * s, i & 1 ? 0.5 : 0.62, 0, 0.04, false, false); if (p) { vel(p, b, 125 * s); p.drag = 2.4; } } },
  rings:  function (x, y, s) { var e = entry('#8fe9ff'); pRing(x, y, e, 6 * s, 38 * s, 0.34, 1.8, 0.75, 0.02, false); pRing(x, y, e, 4 * s, 24 * s, 0.34, 1.4, 0.6, 0.11, false); },
  shards: function (x, y, s) { var e = entry('#a98bff'), a = dice() * TAU; for (var i = 0; i < 5; i++) { var b = a + i * TAU / 5; pSpark(x + Math.cos(b) * 12 * s, y + Math.sin(b) * 12 * s, e, b, 190 * s, 0.5, 5.5 * s, 0.15, 1.4, 0.05); } },
  halo:   function (x, y, s) { var e = entry('#ffd98a'); pGlow(x, y, texGlow(e), 16 * s, 26 * s, 0.4, 0.3, 0, 0, false); pRing(x, y, e, 20 * s, 23 * s, 0.46, 2.4, 0.85, 0, false); pStar(x, y, entry('#ffffff'), 13 * s, 0.3, 0, 0.04, false, false); }
};
FX.KILL_KINDS = Object.keys(KFX);
FX.killFx = function (kind, x, y, scale) {
  if (++kfxCount > KFX_MAX || !Object.prototype.hasOwnProperty.call(KFX, kind)) return;
  KFX[kind](x, y, scale > 0 ? Math.min(2.2, scale) : 1, quality());
};
FX.hit = function (x, y, color, angle) {
  var e = entry(color || '#ffffff'), q = quality(), n = Math.max(1, cnt(4, q)), ang = angle == null ? dice() * TAU : angle;
  pGlow(x, y, texGlow(entry('#ffffff')), 3, 8, 0.07, 1, 0, 0, false);
  pGlow(x, y, texGlow(e), 5, 18, 0.12, 0.8, 0, 0, false);
  for (var i = 0; i < n; i++) pSpark(x, y, i ? e : entry('#ffffff'), ang + rnd(-0.8, 0.8), rnd(220, 480), rnd(0.1, 0.22), rnd(1.4, 2), 0.045, 5, 0);
};
FX.muzzle = function (x, y, angle, color) {
  var e = entry(color || AMBER), q = quality();
  pGlow(x, y, texGlow(entry('#ffffff')), 3, 9, 0.06, 0.9, 0, 0, false);
  pGlow(x, y, texGlow(e), 6, 20, 0.09, 0.7, 0, 0, false);
  var p = spawn(K_SPARK, x, y, 0.07, 0); if (p) { p.t1 = texStreak(e); vel(p, angle, 60); p.s0 = 3.2; p.s1 = 0.32; }
  var n = cnt(2, q);
  for (var i = 0; i < n; i++) pSpark(x, y, e, angle + rnd(-0.35, 0.35), rnd(220, 420), rnd(0.06, 0.12), 1.2, 0.03, 6, 0);
};
FX.shockwave = function (x, y, radius, color) {
  var e = entry(color || CYAN), R = Math.max(12, radius || 60);
  var life = Math.min(0.9, 0.34 + R / 1400), th = Math.max(2.2, Math.min(9, R * 0.035));
  pRing(x, y, e, R * 0.12, R, life, th, 0.95, 0, R < 260);
  if (R > 80) pRing(x, y, e, R * 0.08, R * 0.82, life * 1.15, th * 0.45, 0.5, 0.05, false);
  var p = spawn(K_FLOOR, x, y, life * 0.8, 0, true); if (p) { p.t1 = texGlow(e); p.s0 = R * 0.25; p.s1 = Math.min(R, 260) * 0.9; p.a = 0.3; }
};
FX.implode = function (x, y, radius, color) {       // inward-collapsing ring (black-hole implosion wind-up)
  var e = entry(color || '#b56bff'), R = radius || 120;
  pRing(x, y, e, R, R * 0.05, 0.35, Math.max(2, R * 0.03), 0.8, 0, false);
};
FX.sparkle = function (x, y, color) {
  var e = entry(color || IVORY), q = quality(), n = Math.max(1, cnt(3, q));
  for (var i = 0; i < n; i++) pStar(x + rnd(-10, 10), y + rnd(-10, 10), e, rnd(7, 13), rnd(0.35, 0.6), rnd(-0.3, 0.3), i * 0.07, false, false);
};
FX.levelUp = function (x, y) {
  var am = entry('#ffb03a'), iv = entry(IVORY), cy = entry(CYAN), q = Math.max(0.5, quality()), i, p;
  pGlow(x, y, texGlow(iv), 20, 90, 0.4, 0.9, 0, 0, true);
  pRing(x, y, am, 14, 130, 0.6, 4, 1, 0, true);
  pRing(x, y, cy, 10, 95, 0.7, 2, 0.7, 0.1, false);
  pStar(x, y, iv, 90, 0.45, 0, 0.02, true, true);
  var n = cnt(18, q);
  for (i = 0; i < n; i++) {           // rising motes
    var a = dice() * TAU, r = rnd(10, 46);
    p = pGlow(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6, texGlow(i % 3 ? am : iv), rnd(3, 5), rnd(1, 2), rnd(0.7, 1.2), 0.9, 1, rnd(0, 0.25), false);
    if (p) { p.vy = -rnd(50, 120); p.vx = rnd(-15, 15); p.drag = 0.8; }
  }
  for (i = 0; i < 5; i++) pStar(x + rnd(-40, 40), y + rnd(-50, 20), iv, rnd(10, 18), rnd(0.4, 0.7), rnd(-0.3, 0.3), 0.12 + i * 0.06, false, false);
};
FX.heal = function (x, y) {
  var g = entry(GREEN), q = Math.max(0.4, quality());
  pRing(x, y, g, 10, 64, 0.45, 2.5, 0.85, 0, false);
  pGlow(x, y, texGlow(g), 10, 44, 0.35, 0.55, 0, 0, false);
  var n = cnt(10, q);
  for (var i = 0; i < n; i++) {
    var p = pGlow(x + rnd(-22, 22), y + rnd(-14, 14), texGlow(g), rnd(2.5, 4.5), 1.2, rnd(0.6, 1), 0.9, 1, rnd(0, 0.2), false);
    if (p) { p.vy = -rnd(40, 90); p.drag = 0.6; }
  }
};
FX.coinPop = function (x, y) {
  var e = entry(GOLD), q = quality();
  if (q < 0.4 && dice() > q * 2) return;
  pStar(x, y, entry('#ffe7a0'), 10, 0.32, 0.4, 0, false, false);
  for (var i = 0, n = cnt(3, q); i < n; i++) pSpark(x, y, e, dice() * TAU, rnd(60, 140), rnd(0.15, 0.3), 1, 0.03, 4, 0);
};
FX.gemPop = function (x, y) {
  var e = entry('#59e0ff'), q = quality();
  if (q < 0.4 && dice() > q * 2) return;
  pGlow(x, y, texGlow(e), 3, 12, 0.18, 0.7, 0, 0, false);
  if (dice() < 0.5 * q) pStar(x, y, e, 8, 0.25, 0, 0, false, false);
};
var thrLast = {}, thrAcc = {};
FX.thruster = function (x, y, angle, color, intensity, key) {
  key = key || 'p';
  var last = thrLast[key]; thrLast[key] = clock;
  if (last == null) return;
  var el = clock - last; if (el <= 0) return;      // paused / no game time passed
  if (el > 0.2) el = 0.2;
  var I = intensity == null ? 1 : intensity, e = entry(color || AMBER), q = quality();
  var acc = (thrAcc[key] || 0) + el * 110 * I * Math.max(0.35, q), n = Math.floor(acc);
  thrAcc[key] = acc - n; if (n > 10) n = 10;
  var ca = Math.cos(angle), sa = Math.sin(angle), gt = texGlow(e), wt = texGlow(entry(IVORY));
  for (var i = 0; i < n; i++) {
    var back = dice() * el * 120, j = rnd(-2.5, 2.5) * I;
    var p = pGlow(x + ca * back - sa * j, y + sa * back + ca * j, (i % 3) ? gt : wt, rnd(6, 9) * I, rnd(2.5, 4), rnd(0.14, 0.24), (i % 3) ? 0.55 : 0.45, 2, 0, false);
    if (!p) break;
    var sp = rnd(60, 120); p.vx = ca * sp - sa * rnd(-18, 18); p.vy = sa * sp + ca * rnd(-18, 18); p.drag = 2.5;
  }
};

// ------------------------------------------------------------------ draw helpers
var batch = false, prevOp = 'source-over', prevA = 1, boltCount = 0, boltLod = 1;
function addBegin(ctx) { if (batch) return; prevOp = ctx.globalCompositeOperation; prevA = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; }
function addEnd(ctx) { if (batch) return; ctx.globalCompositeOperation = prevOp; ctx.globalAlpha = prevA; }
FX.batchBegin = function (ctx) { addBegin(ctx); batch = true; };
FX.batchEnd = function (ctx) { batch = false; addEnd(ctx); };

FX.glow = function (ctx, x, y, radius, color, alpha) {
  addBegin(ctx);
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.drawImage(texGlow(entry(color || AMBER)), x - radius, y - radius, radius * 2, radius * 2);
  addEnd(ctx);
};
FX.drawBolt = function (ctx, x, y, vx, vy, r, color, crit) {
  var m = Math.sqrt(vx * vx + vy * vy); if (!m) { vx = 1; vy = 0; m = 1; }
  var e = entry(color || CYAN), img = texBolt(e, crit), k = (r || 6) / (crit ? 4.6 : 5.6), hk = k * boltLod;
  boltCount++;
  addBegin(ctx); ctx.globalAlpha = 1;
  rimg(ctx, img, x, y, vx / m, vy / m, -40 * k, -12 * hk, 56 * k, 24 * hk);
  addEnd(ctx);
};
FX.drawMissileTrail = function (ctx, x, y, vx, vy, r, color) {   // engine glow + short flame behind a missile sprite
  var m = Math.sqrt(vx * vx + vy * vy) || 1, ca = -vx / m, sa = -vy / m, L = (r || 7) * 5.5, e = entry(color || AMBER);
  addBegin(ctx);
  ctx.globalAlpha = 0.9; rimg(ctx, texFlame(e), x + ca * r * 0.9, y + sa * r * 0.9, ca, sa, -1, -L * 0.19, L, L * 0.38);
  ctx.globalAlpha = 0.5; var g = r * 2.2; ctx.drawImage(texGlow(e), x + ca * r - g, y + sa * r - g, g * 2, g * 2);
  addEnd(ctx);
};
FX.bedEnemyBullet = function (ctx, x, y, r) {        // the dark bed under a hostile shot: over the brightest blow it is still a red ball
  var s = (r || 7) * 2; ctx.drawImage(texBed(), x - s, y - s, s * 2, s * 2);
};
FX.drawEnemyBullet = function (ctx, x, y, r, t) {
  var s = (r || 7) * 2.3, ph = (t || 0) * 13 + x * 0.05 + y * 0.03, pu = 0.5 + 0.5 * Math.sin(ph);
  addBegin(ctx);
  ctx.globalAlpha = 1; ctx.drawImage(texEBullet(), x - s, y - s, s * 2, s * 2);
  var c = (r || 7) * (0.85 + 0.3 * pu);
  ctx.globalAlpha = 0.55 + 0.45 * pu; ctx.drawImage(texGlow(entry(IVORY)), x - c, y - c, c * 2, c * 2);
  addEnd(ctx);
};
FX.drawBeam = function (ctx, x1, y1, x2, y2, color, alpha, width) {
  var dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy); if (L < 1) return;
  var A = alpha == null ? 1 : alpha; if (A <= 0) return;
  var w = width || 6, e = entry(color || CYAN), ca = dx / L, sa = dy / L, H = w * 5.5;
  addBegin(ctx);
  ctx.globalAlpha = A > 1 ? 1 : A;
  rimg(ctx, texBeam(e), x1, y1, ca, sa, 0, -H / 2, L, H);
  ctx.globalAlpha = A * 0.5; rimg(ctx, texBeam(entry('#ffffff')), x1, y1, ca, sa, 0, -H * 0.12, L, H * 0.24);
  var g = texGlow(e), r1 = w * 3, r2 = w * 4.5;
  ctx.globalAlpha = A; ctx.drawImage(g, x1 - r1, y1 - r1, r1 * 2, r1 * 2);
  ctx.drawImage(g, x2 - r2, y2 - r2, r2 * 2, r2 * 2);
  var f = texFlare(e), fl = w * 7;
  ctx.globalAlpha = A * 0.9; rimg(ctx, f, x2, y2, -sa, ca, -fl, -w * 0.6, fl * 2, w * 1.2);   // impact flare across the beam
  rimg(ctx, f, x1, y1, -sa, ca, -fl * 0.6, -w * 0.45, fl * 1.2, w * 0.9);
  addEnd(ctx);
};
FX.drawOrb = function (ctx, x, y, r, color, t) {
  var e = entry(color || '#8a5bff'), base = texOrb(e), sw = e.orbS, T = t || 0, s = r * (64 / 44);
  addBegin(ctx);
  var gr = r * (3 + 0.35 * Math.sin(T * 6 + x * 0.02));
  ctx.globalAlpha = 0.6; ctx.drawImage(texGlow(e), x - gr, y - gr, gr * 2, gr * 2);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.drawImage(base, x - s, y - s, s * 2, s * 2);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; rimg(ctx, sw, x, y, Math.cos(T * 5), Math.sin(T * 5), -s, -s, s * 2, s * 2);
  ctx.globalAlpha = 0.5; rimg(ctx, sw, x, y, Math.cos(-T * 3.3 + 1), Math.sin(-T * 3.3 + 1), -s * 0.8, -s * 0.8, s * 1.6, s * 1.6);
  addEnd(ctx);
};
FX.drawThrusterFlame = function (ctx, x, y, angle, len, color, t) {   // angle = exhaust direction
  var T = t || 0, f = 0.84 + 0.1 * Math.sin(T * 47) + 0.07 * Math.sin(T * 29 + 1.7), L = len * f, e = entry(color || AMBER);
  var ca = Math.cos(angle), sa = Math.sin(angle);
  addBegin(ctx);
  ctx.globalAlpha = 0.75; var g = len * 0.42; ctx.drawImage(texGlow(e), x - g, y - g, g * 2, g * 2);
  ctx.globalAlpha = 1; rimg(ctx, texFlame(e), x, y, ca, sa, -L * 0.04, -L * 0.2, L, L * 0.4);
  addEnd(ctx);
};
FX.drawBlackHole = function (ctx, x, y, radius, t, fade) {
  var T = t || 0, A = fade == null ? 1 : fade, pulse = 0.92 + 0.08 * Math.sin(T * 9), R = radius * pulse, pe = entry('#8a5bff');
  var po = ctx.globalCompositeOperation, pa = ctx.globalAlpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.28 * A; ctx.drawImage(texGlow(pe), x - R, y - R, R * 2, R * 2);   // gravity-well haze
  ctx.globalAlpha = 0.95 * A; var s1 = R * 0.75; rimg(ctx, texSwirl(), x, y, Math.cos(T * 2.6), Math.sin(T * 2.6), -s1, -s1, s1 * 2, s1 * 2);
  ctx.globalAlpha = 0.55 * A; var s2 = R * 0.5; rimg(ctx, texSwirl(), x, y, Math.cos(-T * 1.7 + 2), Math.sin(-T * 1.7 + 2), -s2, -s2, s2 * 2, s2 * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = A; var v = R * 0.32; ctx.drawImage(texVoid(), x - v, y - v, v * 2, v * 2);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(236,214,255,0.85)'; ctx.lineWidth = 1.6; ctx.globalAlpha = (0.6 + 0.3 * Math.sin(T * 14)) * A;
  ctx.beginPath(); ctx.arc(x, y, R * 0.17, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 0.5 * A; var hz = R * 0.26; ctx.drawImage(texGlow(entry('#b56bff')), x - hz, y - hz, hz * 2, hz * 2);
  ctx.globalCompositeOperation = po; ctx.globalAlpha = pa;
};
FX.drawMeteor = function (ctx, x, y, radius, k, t) {   // k = fall progress 0..1 ; matches game.js streak geometry
  var T = t || 0, e = entry('#ff8a5b'), po = ctx.globalCompositeOperation, pa = ctx.globalAlpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.18 + 0.4 * k; var fg = radius * (0.4 + 0.6 * k); ctx.drawImage(texGlow(e), x - fg, y - fg, fg * 2, fg * 2);
  ctx.strokeStyle = e.str; ctx.lineWidth = 2; ctx.globalAlpha = 0.45 + 0.25 * Math.sin(T * 18);
  ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,140,1)'; ctx.lineWidth = 2.2; ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.arc(x, y, radius * (1 - k), 0, TAU); ctx.stroke();
  var hx = x + (1 - k) * 260, hy = y - (1 - k) * 460, L = 150, ca = 0.4921, sa = -0.8706;   // exhaust dir = away from impact
  ctx.globalAlpha = 1; rimg(ctx, texFlame(entry(HOT)), hx, hy, ca, sa, -6, -L * 0.17, L, L * 0.34);
  var hg = 26; ctx.drawImage(texGlow(entry(IVORY)), hx - hg, hy - hg, hg * 2, hg * 2);
  ctx.globalAlpha = 0.6; var og = 44; ctx.drawImage(texGlow(e), hx - og, hy - og, og * 2, og * 2);
  ctx.globalCompositeOperation = po; ctx.globalAlpha = pa;
};

var fontCache = [], fontFor = '';
FX.drawText = function (ctx, x, y, txt, color, big, alpha, age) {
  var A = alpha == null ? 1 : alpha; if (A <= 0) return;
  var ag = age == null ? 1 : age, sc;
  if (big) sc = ag < 0.07 ? 0.7 + ag / 0.07 * 0.75 : ag < 0.22 ? 1.45 - (ag - 0.07) / 0.15 * 0.45 : 1;
  else sc = ag < 0.1 ? 1.25 - ag / 0.1 * 0.25 : 1;
  var size = Math.max(6, Math.min(64, Math.round((big ? 23 : 15) * sc)));
  if (fontFor !== FX.FONT) { fontCache = []; fontFor = FX.FONT; }
  var f = fontCache[size] || (fontCache[size] = '800 ' + size + 'px ' + FX.FONT);
  var po = ctx.globalCompositeOperation, pa = ctx.globalAlpha;
  if (big) {
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = A * 0.55;
    var g = size * 1.3; ctx.drawImage(texGlow(entry(color || GOLD)), x - g, y - size * 0.35 - g * 0.7, g * 2, g * 1.4);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = A;
  ctx.font = f; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, size * 0.2); ctx.strokeStyle = 'rgba(5,7,13,0.88)';
  var s = String(txt);
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color || '#ffffff'; ctx.fillText(s, x, y);
  ctx.globalCompositeOperation = po; ctx.globalAlpha = pa;
};

var vig = null, vigW = 0, vigH = 0;
FX.drawVignette = function (ctx, W, H, hpFrac, t) {
  if (!(hpFrac < 0.35) || W <= 0 || H <= 0) return;
  if (!vig || vigW !== W || vigH !== H) {
    vigW = W; vigH = H;
    var cw = Math.max(2, Math.ceil(W / 2)), ch = Math.max(2, Math.ceil(H / 2));
    vig = mkCanvas(cw, ch); var g = vig.getContext('2d');
    g.save(); g.translate(cw / 2, ch / 2); g.scale(cw / 2 * 1.42, ch / 2 * 1.42);
    var gr = g.createRadialGradient(0, 0, 0.45, 0, 0, 1);
    gr.addColorStop(0, 'rgba(255,40,60,0)'); gr.addColorStop(0.45, 'rgba(220,20,45,0.16)');
    gr.addColorStop(0.75, 'rgba(180,8,32,0.5)'); gr.addColorStop(1, 'rgba(110,0,18,0.85)');
    g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore();
  }
  var I = clamp01((0.35 - Math.max(0, hpFrac)) / 0.35), rate = 3.5 + 5 * I;
  var pa = ctx.globalAlpha;
  ctx.globalAlpha = (0.35 + 0.65 * I) * (0.68 + 0.32 * Math.sin((t || 0) * rate));
  ctx.drawImage(vig, 0, 0, W, H);
  ctx.globalAlpha = pa;
};

// warm the most common textures (call once at boot / run start; optional)
FX.prewarm = function (colors) {
  var list = colors || [AMBER, HOT, IVORY, '#ffffff', CYAN, '#ff8a5b', '#ffcf3a', GOLD];
  for (var i = 0; i < list.length; i++) { var e = entry(list[i]); texGlow(e); texStreak(e); texFire(e, 0); texFire(e, 1); texFire(e, 2); }
  texSmoke(0); texSmoke(1); texSmoke(2); texDebris(); texScorch(); texEBullet();
};

window.FX = FX;
})();
