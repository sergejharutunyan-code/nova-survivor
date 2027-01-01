// NOVA SURVIVOR — the hostiles move (release 3.3). After sprites.js, before game.js.
//
// sprites.js bakes every part of a painting on its own (Sprites.rig); a pose function here puts the parts where they belong at this moment: legs
// walk by the way covered, wings beat, jaws open before the bite, barrels kick at a shot. What a hostile is about to do is read from the fields the
// game keeps anyway (its cooldowns, its wind-up, a boss's phase), so a pose is also a warning.
//
// Looks only: nothing here changes a rule, a number or a hit box, and nothing takes from Math.random(): a seeded flight is the same with and without it.
//
//   Anim.begin(ctx, o)                       once per picture, before the hostiles. o: t (game time), p (the pilot), view [x0, x1, y0, y1], slow, level (0 all parts, 1 fewer, 2 only bosses), lite (Reduced effects)
//   rot = Anim.pose(e, key, x, y, size, rot, grow)   its clock goes on, its pose is worked out; back: the angle it is drawn at (its shadow needs it)
//   Anim.draw(ctx, alpha) · Anim.mask(ctx, alpha)    the hostile just posed, and its silhouette (a hit, frost). Without its rig (still baking, or too many of them) the still picture moves as a whole
//   Anim.down(e) · Anim.wrecks(ctx, ox, oy)          it falls apart; what is left of the fallen, under the living
//   Anim.show(ctx, state, key, x, y, size, t)        one on its own, moving, for a picture in a sheet
//   Anim.want(keys) · Anim.only(keys, level) · Anim.boss(keys) · Anim.clear()   which rigs are kept baked; a run starts
(function () { 'use strict';
const SP = window.Sprites, TAU = Math.PI * 2, PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max;
if (!SP || !SP.rig) return;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const back = (k) => { if (k >= 1) return 1; const u = k - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; };              // 0 → 1, a little beyond, and back
const turnOf = (d) => { d %= TAU; return d > PI ? d - TAU : d < -PI ? d + TAU : d; };                                  // an angle as the short way round
const hash = (n) => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const beat = (u) => { u -= Math.floor(u); const a = (u - 0.12) / 0.055, b = (u - 0.34) / 0.07; return Math.exp(-a * a) + 0.6 * Math.exp(-b * b); };     // lub-dub

// ================================================================ rigs: the layers of every hostile, back to front (Sprites.rig explains the fields)
// L(id, rot, px, py, more): rot = light steps in the original look (1: the part never turns far)
const L = (id, rot, px, py, o) => Object.assign({ id, rot: rot || 1, p: px == null ? null : [px, py] }, o);
const RIG = {
  grunt:    [L('lA', 12), L('lB', 12), L('ab', 16), L('hd', 16, 0, -0.36)],
  swarm:    [L('w2', 12, 0, 0.10), L('w1', 12, 0, -0.06), L('ab', 12, 0, 0), L('bd', 12, 0, -0.3)],
  tank:     [L('ch', 8, 0, 0, { sym: 4 }), L('pA', 8), L('pB', 8), L('co', 6, 0, 0, { sym: 2 })],
  shooter:  [L('pr', 10, 0, 0, { sym: 3 }), L('hu'), L('le')],
  dasher:   [L('wL', 16, -0.12, -0.12), L('wR', 16, 0.12, -0.12), L('bo', 20)],
  splitter: [L('cL', 1, -0.43, 0), L('cR', 1, 0.43, 0), L('me')],
  bomber:   [L('sp', 6, 0, 0, { sym: 8 }), L('bo')],
  healer:   [L('ri', 1, 0, 0, { mk: 0 }), L('ar'), L('co')],
  brute:    [L('hL', 12, -0.38, -0.36), L('hR', 12, 0.38, -0.36), L('bo', 16), L('hd', 12, 0, -0.26)],
  // the Veil
  drifter:  [L('ar', 4, 0, -0.04, { n: 14 }), L('be', 16, 0, -0.12)],
  needle:   [L('ta', 10, 0, 0.46), L('bo', 20)],
  urchin:   [L('s1', 3, 0, 0, { sym: 16 }), L('s2', 3, 0, 0, { sym: 16 }), L('co', 10)],
  manta:    [L('ta', 8, 0, 0.30), L('wL', 16, -0.07, -0.10), L('wR', 16, 0.07, -0.10), L('bo', 16)],
  spitter:  [L('ar', 1, 0, 0, { n: 14 }), L('bo'), L('mo')],
  eel:      [L('bo', 6, 0, -0.46, { n: 14 }), L('hd', 12, 0, -0.44)],
  shellback:[L('lA', 10), L('lB', 10), L('cL', 12, -0.50, -0.40), L('cR', 12, 0.50, -0.40), L('bo', 12), L('sh', 16, 0, 0.10)],
  nautilus: [L('fe', 1, -0.32, 0.30, { n: 12 }), L('ho', 1, -0.12, 0.28), L('sh', 1, 0.10, -0.05)],
  hatch:    [L('fe', 4, 0, 0.1, { n: 10 }), L('be', 8, 0, -0.2)],
  grasper:  [L('tL', 8, -0.07, -0.18), L('tR', 8, 0.07, -0.18), L('aL', 9, -0.20, -0.02), L('aR', 9, 0.20, -0.02), L('fL', 9, -0.18, 0.58), L('fR', 9, 0.18, 0.58), L('ma', 14, 0, 0.2)],
  angler:   [L('fL', 12, -0.44, 0.14), L('fR', 12, 0.44, 0.14), L('ta', 12, 0, 0.52), L('bo', 16), L('mw', 10, 0, -0.36), L('tu', 8, 0, -0.42), L('tl', 8, 0, -0.24), L('lu', 4, 0, 0.0)],
  // sector bosses of the Frontier
  f_marauder: [L('pL', 12, -0.66, -0.14), L('pR', 12, 0.66, -0.14), L('bo', 16), L('dA', 16, 0, 0, { at: [-0.98, -0.36, 0.36, 0.98] }), L('dB', 16, 0, 0, { at: [-0.98, -0.36, 0.36, 0.98] }), L('br', 12, 0, 0.10)],
  f_ion:    [L('rF', 9, 0, 0, { at: [TAU / 12, TAU / 4, TAU * 5 / 12] }), L('ar', 1, 0, 0, { mk: 0 }), L('co', 6, 0, 0, { sym: 3 }), L('rN', 9, 0, 0, { at: [TAU / 12, TAU / 4, TAU * 5 / 12] })],
  f_ram:    [L('eL', 12, -0.34, 0.40), L('eR', 12, 0.34, 0.40), L('bo', 16), L('hL', 12, -0.22, -0.60), L('hR', 12, 0.22, -0.60), L('hd', 14, 0, -0.40)],
  f_maw:    [L('di', 1, 0, 0, { mk: 0 }), L('bo', 5, 0, 0, { sym: 6 }), L('co'), L('t2', 3, 0, 0, { sym: 12 }), L('t1', 3, 0, 0, { sym: 18 }), L('ja', 12, 0, -0.67, { x: 6 })],
  f_forge:  [L('tL', 6, 0, 0, { n: 4 }), L('tR', 6, 0, 0, { n: 4 }), L('hu', 16), L('fu', 8, 0, -0.72), L('tt', 12), L('ba', 12, 0, 0, { x: 4, off: TAU / 8 }), L('ho')],
  f_eye:    [L('sU', 1, 0, -0.40), L('sD', 1, 0, 0.40), L('bL'), L('bR'), L('so'), L('wh'), L('ir'), L('pu'), L('lD', 1, 0, 0, { n: 9, lin: 1, st: 1 }), L('lU', 1, 0, 0, { n: 9, lin: 1, st: 1 })],
  // sector bosses of the Veil
  b_matron: [L('f1', 5, 0, -0.52, { x: 8, n: 5, lin: 1 }), L('f2', 5, 0, -0.52, { x: 8, off: TAU / 16, n: 5, lin: 1 }), L('be', 6, 0, 0, { sym: 4 }), L('co', 4, 0, 0, { sym: 4 })],
  b_tyrant: [L('th', 8, 0, -0.40, { x: 12, off: TAU / 24 }), L('br', 16, 0, -0.36, { x: 6 }), L('hu', 5, 0, 0, { sym: 6 }), L('ey')],
  b_serpent:[L('fL', 16, -0.22, 0.08), L('fR', 16, 0.22, 0.08), L('jL', 12, -0.14, -0.68), L('jR', 12, 0.14, -0.68), L('nk', 12, 0, 0.02), L('hd', 16)],
  b_volt:   [L('fL', 12, -0.34, -0.10), L('fR', 12, 0.34, -0.10), L('bo', 20)],
  b_dread:  [L('tL', 8, -0.05, 0.28), L('tR', 8, 0.05, 0.28), L('wL', 12, -0.05, -0.24), L('wR', 12, 0.05, -0.24), L('bo', 16)],
  b_brood:  [L('ar', 6, 0, -0.56, { x: 11, n: 5, lin: 1 }), L('sa', 8, 0, -0.62, { x: 11, off: 0.18 }), L('sh', 14), L('co')],
  b_lantern:[L('fL', 12, -0.48, 0.12), L('fR', 12, 0.48, 0.12), L('ta', 10, 0, 0.62), L('bo', 16), L('mw', 10, 0, -0.34), L('tu', 8, 0, -0.42), L('tl', 8, 0, -0.22), L('l1', 3, -0.08, 0.12), L('l2', 3, 0.08, 0.12), L('l3', 3, 0, 0.12)],
  // finales
  u_overlord: [L('ha', 1, 0, 0, { mk: 0 }), L('sp', 8, 0, -0.52, { x: 8, off: TAU / 16 }), L('bl', 12, 0, -0.52, { x: 8 }), L('hu', 4, 0, 0, { sym: 8 }), L('ir')],
  u_warden: [L('dk', 4, 0, 0, { sym: 8 }), L('ba', 12, 0, -0.70, { x: 8 }), L('tu', 12, 0, -0.70, { x: 8 }), L('co', 12)],
  u_colossus: [L('ho', 20, 0, 0, { x: 4 }), L('hu', 6, 0, 0, { sym: 4 }), L('co', 4, 0, 0, { sym: 4 })],
  u_leech:  [L('te', 8, 0, -0.42, { x: 5, n: 5, lin: 1 }), L('bo', 16), L('mw', 2, 0, 0, { sym: 15 })],
  v_leviathan: [L('sL1', 10, -0.34, 0.34), L('sR1', 10, 0.34, 0.34), L('sL0', 10, -0.34, 0.06), L('sR0', 10, 0.34, 0.06), L('mL', 12, -0.17, -0.66), L('mR', 12, 0.17, -0.66), L('hd', 16)],
  v_levseg: [L('fL', 12, -0.46, -0.06), L('fR', 12, 0.46, -0.06), L('bo', 20)],
  v_levtail:[L('fL', 12, -0.10, 0.20), L('fR', 12, 0.10, 0.20), L('bo', 20)],
  v_kraken: [L('a2', 5, 0, -0.32, { x: 8, off: TAU / 16, n: 5, lin: 1 }), L('a1', 6, 0, -0.36, { x: 8, n: 5, lin: 1 }), L('ma', 4, 0, 0, { sym: 8 }), L('mo'), L('bk', 8, 0, 0, { x: 4 })],
  v_queen:  [L('p2', 12, 0, -0.34, { x: 12, off: TAU / 24 }), L('p1', 12, 0, -0.34, { x: 6 }), L('bd', 1, 0, 0, { x: 6, off: TAU / 12 }), L('hu', 5, 0, 0, { sym: 6 }), L('ir')],
};

// ================================================================ how it reads the game
// TURN: hostiles that had one fixed picture now look where they go: [rad/s, symmetry]. CD: the cooldown that ends in a shot, a heal, a brood: [field, wind-up in s]
const TURN = { grunt: [5, 1], swarm: [8, 1], brute: [2.6, 1], tank: [1.5, 4], f_marauder: [1.5, 1], f_ram: [2.4, 1], f_forge: [1.1, 1] };
const CD = { shooter: ['shootCD', 0.55], healer: ['healCD', 0.6], spitter: ['aCD', 0.6], nautilus: ['aCD', 1.0], u_overlord: ['atkCD', 0.9], u_warden: ['atkCD', 0.8], u_colossus: ['atkCD', 0.55], u_leech: ['atkCD', 0.8] };
const GHOST = { dasher: 1, manta: 1, angler: 1, f_ram: 1, u_colossus: 1, b_dread: 1 };          // after-images while it dashes
const BUDGET = [620, 160, 0], ELITE = 1.5;                                                   // layers in one picture, by level (game.js QA.anim: a slow device); elites may go beyond it by half, bosses always move
const phase = (e) => (e.bp ? (e.bp.phase === 'tele' ? 1 : e.bp.phase === 'act' ? 2 : 0) : e.ai === 'manta' ? (e.ms === 2 ? 1 : e.ms === 3 ? 2 : 0) : e.ai === 'grasp' ? e.gs | 0 : e.ai === 'lure' ? e.ms | 0
  : e.dash ? (e.dashState === 'telegraph' ? 1 : e.dashState === 'dash' ? 2 : 0) : e.chargeT > 0 ? 2 : e.type === 'u_colossus' && e.atkCD < 0.55 ? 1 : 0);

const C = { t: 0, wt: 0, real: 0, px: 0, py: 0, pr: 14, m: [1, 0, 0, 1, 0, 0], view: null, slow: 1, level: 0, lite: false, left: 0, cap: 0, used: 0, seq: 0, prn: false };
const B = { r: 0, x: 0, y: 0, sx: 1, sy: 1 };        // the body as a whole: turn, shift (units of the picture, its own frame), scale
const M = [1, 0, 0, 1, 0, 0], N = [1, 0, 0, 1, 0, 0];   // the matrix of the hostile just posed, and the one the canvas goes back to
let E = null, A = null, R = null, KEY = '', X = 0, Y = 0, SZ = 0, ROT = 0, TH = 0, UK = 1;

function begin(ctx, o) {
  const m = ctx.getTransform ? ctx.getTransform() : null, now = performance.now(), dg = o.t - C.t;
  if (m) { C.m[0] = m.a; C.m[1] = m.b; C.m[2] = m.c; C.m[3] = m.d; C.m[4] = m.e; C.m[5] = m.f; }
  C.wt += o.state === 'victory' ? min(0.05, (now - C.real) / 1000) * (o.pace || 1) : dg > 0 ? min(0.1, dg) : 0;      // the wrecks' clock goes on over the last picture of a won run
  C.real = now; C.t = o.t; C.px = o.p.x; C.py = o.p.y; C.pr = o.p.r || 14; C.view = o.view; C.slow = o.slow || 1; C.lite = !!o.lite; C.prn = !!o.prn; const lv = clamp(o.level | 0, 0, 2); if (lv !== C.level) { C.level = lv; bake(); }
  C.cap = BUDGET[C.level] * (C.lite ? 0.6 : 1); C.used = 0;
}
function born(e, x, y) {
  const s = hash(++C.seq), v = C.view, g = 36, inside = v && x > v[0] + g && x < v[1] - g && y > v[2] + g && y < v[3] - g;
  return { T: C.t, t: s * 20, s, x: e.x, y: e.y, v: 0, mx: 0, my: 0, w: s * TAU, hd: null, tn: 0, hf: e.hitFlash || 0, hit: 0, cd: 1e9, kick: 0, up: 0, ph: 0, pp: 0, pt: 9, k1: s * TAU, k2: 0, k3: 0, on: 0,
           b: C.t > 0.5 && inside ? C.t : -9, un: e.boss && !e.host && !inside ? 0 : 1, glow: 0, look: 0, px: 0, py: 1, far: 999, dmg: 0, dt: 0, i: 0, key: '', sz: 0, rot: 0, uk: 1 };
}
function pose(e, key, x, y, size, rot, grow) {
  const a = e.an || (e.an = born(e, x, y)), H = POSE[key], face = TURN[key], T = C.t; let dt = T - a.T; a.T = T;
  if (C.level > 1 && !e.boss) {                                                                  // the slowest devices: its one picture, as the game turns it. Upright pictures cost software painting a third of turned ones
    a.x = e.x; a.y = e.y; a.v = 0; a.b = -9; a.on = 0; E = e; A = a; KEY = a.key = key; R = null; X = x; Y = y; SZ = a.sz = size; ROT = a.rot = rot; UK = a.uk = grow || 1; a.glow = 0; B.r = B.x = B.y = 0; B.sx = B.sy = 1; matrix(); return rot;
  }
  if (dt < 0 || dt > 0.3) { a.x = e.x; a.y = e.y; a.v = 0; dt = 0; if (face) a.hd = null; }      // it comes back into view
  else if (dt > 0.09) dt = 0.09;
  let run = e.frozen > 0 ? 0 : C.slow; const hp = e.maxHp > 0 ? clamp(e.hp / e.maxHp, 0, 1) : 1; a.dmg = 1 - hp;
  if (e.boss && hp < 0.35) run *= 1 + (0.35 - hp) * 1.4;                                         // a boss near its end moves in haste
  const d = a.dt = dt * run; a.t += d;
  if (dt > 0) {                                                                                  // the way covered since the last picture
    const dx = e.x - a.x, dy = e.y - a.y; let q = Math.hypot(dx, dy); if (q > 50 + 900 * dt) q = 0;
    a.x = e.x; a.y = e.y; a.v += (q / dt - a.v) * min(1, dt * 9); a.w += q / max(8, e.r) * 2.6; if (q > 0.05) { a.mx = dx / q; a.my = dy / q; }
  }
  const ax = C.px - e.x, ay = C.py - e.y, at = Math.atan2(ay, ax); a.far = Math.hypot(ax, ay) || 1;
  if (face) {                                                                                    // toward the pilot (on the bonus map: where it flies), never faster than it can turn
    const b = e.bp, to = b && b.key === 'charge' && b.phase !== 'idle' ? b.ang : e.hd != null && !e.boss ? e.hd : at;
    if (a.hd == null) a.hd = to; const per = TAU / face[1], g = turnOf((to - a.hd) % per), gg = face[1] > 1 ? (g > per / 2 ? g - per : g < -per / 2 ? g + per : g) : g, st = face[0] * d; a.hd += clamp(gg, -st, st); rot = a.hd + PI / 2;
  } else if (e.dash && !e.face) { const to = e.hd != null ? e.hd : e.dashState === 'dash' && (e.dvx || e.dvy) ? Math.atan2(e.dvy, e.dvx) : at; a.hd = a.hd == null ? to : a.hd + turnOf(to - a.hd) * min(1, dt * 16); rot = a.hd + PI / 2; }
  else if (key === 'f_eye') rot = 0;
  const l = turnOf(at + PI / 2 - rot); a.look += turnOf(l - a.look) * min(1, d * 8); if (abs(a.look) > PI) a.look = turnOf(a.look);
  const ca = cos(at - rot), sa = sin(at - rot); a.px += (ca - a.px) * min(1, d * 7); a.py += (sa - a.py) * min(1, d * 7);      // where the pilot is, in its own frame
  if (e.hitFlash > a.hf + 0.015 && a.hit < 0.3) a.hit = 1; a.hf = e.hitFlash || 0; a.hit = max(0, a.hit - dt / 0.17);
  const ph = phase(e); if (ph !== a.ph) { a.pp = a.ph; a.ph = ph; a.pt = 0; if (ph === 2) a.kick = 1; } else a.pt += d;
  a.kick = max(0, a.kick - d / 0.4); a.up = 0;
  const c = CD[key]; if (c) { const v = e[c[0]]; if (v != null) { if (v > a.cd + 0.3) a.kick = 1; a.cd = v; if (ph !== 2) a.up = clamp(1 - v / c[1], 0, 1); } }
  if (e.bp && ph === 1) a.up = clamp(e.bp.t / (e.bp.teleT || 1), 0, 1);
  if (a.un < 1 && C.view && x > C.view[0] && x < C.view[1] && y > C.view[2] && y < C.view[3]) a.un = min(1, a.un + dt / 0.9);
  E = e; A = a; KEY = a.key = key; R = SP._RIGS[key] || null; X = x; Y = y; SZ = a.sz = size; ROT = a.rot = rot; UK = a.uk = grow || 1; a.glow = 0;
  body(H, a, e); matrix(); return rot;
}
// the pose function fills the slots of the rig and the body; what every hostile shares comes on top
function body(H, a, e) {
  B.r = B.x = B.y = 0; B.sx = B.sy = 1;
  if (R && H) { for (const q of R.Q) { q.r = q.x = q.y = q.f = 0; q.sx = q.sy = q.a = 1; } H(R.q, B, a, e, C.lite ? 0 : 1); if (e.arr && window.Stage) Stage.pose(R.q, B, a, e); }
  if (a.hit > 0) { const k = a.hit * a.hit * (e.boss ? 0.045 : 0.13); B.sx *= 1 + k; B.sy *= 1 - k; }
  if (a.b > 0) { const k = (C.t - a.b) / 0.3; if (k < 1) { const s = max(0.05, back(k)); B.sx *= s; B.sy *= s; } else a.b = -9; }      // born in view: it pops up
  if (a.un < 1) { const s = 0.62 + 0.38 * back(ease(a.un)); B.sx *= s; B.sy *= s; B.r += (1 - ease(a.un)) * 0.9; }                       // a boss unfolds
}
function matrix() {
  const s = (R ? R.k : 0.84) * SZ / 2 * UK, m = C.m; TH = ROT + B.r; const c = cos(TH), n = sin(TH), a = c * B.sx * s, b = n * B.sx * s, q = -n * B.sy * s, d = c * B.sy * s, x = X + (c * B.x - n * B.y) * s, y = Y + (n * B.x + c * B.y) * s;
  M[0] = m[0] * a + m[2] * b; M[1] = m[1] * a + m[3] * b; M[2] = m[0] * q + m[2] * d; M[3] = m[1] * q + m[3] * d; M[4] = m[0] * x + m[2] * y + m[4]; M[5] = m[1] * x + m[3] * y + m[5];
  if (UK === 1) for (let i = 0; i < 6; i++) N[i] = m[i];
  else { const ox = X * (1 - UK), oy = Y * (1 - UK); N[0] = m[0] * UK; N[1] = m[1] * UK; N[2] = m[2] * UK; N[3] = m[3] * UK; N[4] = m[0] * ox + m[2] * oy + m[4]; N[5] = m[1] * ox + m[3] * oy + m[5]; }
}
const home = (ctx) => ctx.setTransform(N[0], N[1], N[2], N[3], N[4], N[5]);
// in layers while the picture's budget lasts; whoever has them keeps them a little longer, so nobody flickers between the two
function rigged() {
  const r = R && SP.rigReady(KEY); if (!r) { A.on = 0; return null; }
  const n = r.Q.length; A.on = E.boss || C.used + n <= C.cap * (E.elite ? ELITE : 1) * (A.on ? 1.12 : 0.92) ? 1 : 0; if (A.on) C.used += n; return A.on ? r : null;
}
function still(ctx, fn) {                            // the whole picture, turned and squashed as its body
  if (B.r || B.x || B.y || B.sx !== 1 || B.sy !== 1) {
    const s = (R ? R.k : 0.84) * SZ / 2, c = cos(TH), n = sin(TH); ctx.translate(X + (c * B.x - n * B.y) * s, Y + (n * B.x + c * B.y) * s); ctx.rotate(TH); ctx.scale(B.sx, B.sy); ctx.rotate(-ROT); fn(0, 0); home(ctx);
  } else fn(X, Y);
}
function draw(ctx, al) {
  if (al == null) al = 1; const r = rigged();
  if (A.ph === 2 && GHOST[KEY] && A.v > 200 && !C.lite && C.level < 2) for (let i = 3; i > 0; i--) { ctx.globalAlpha = al * (0.30 - 0.075 * i); const g = min(A.v, 640) * 0.030 * i / UK; SP.draw(ctx, KEY, X - A.mx * g, Y - A.my * g, SZ, ROT); }
  if (r) {
    SP.rigDraw(ctx, r, M, TH, al);
    if (A.glow > 0.02) SP.rigDraw(ctx, r, M, TH, min(1, A.glow) * al, true);                         // it lights up by itself: a fuse
    home(ctx); ctx.globalAlpha = 1;
  } else { ctx.globalAlpha = al; still(ctx, (x, y) => SP.draw(ctx, KEY, x, y, SZ, ROT)); ctx.globalAlpha = 1; }
}
function mask(ctx, al) {
  if (A.on && R && SP.rigReady(KEY)) { SP.rigDraw(ctx, R, M, TH, al, true); home(ctx); } else still(ctx, (x, y) => SP.drawMask(ctx, KEY, x, y, SZ, ROT, al));
}

// ================================================================ the poses
// (q: the slots of the layers · b: the body · a: its state · e: the hostile · j: 1, or 0 with Reduced effects: no trembling)
// a: t clock, w way covered (rad), v speed, up wind-up 0…1, kick 1 → 0 after a shot, ph 0 / 1 winding up / 2 striking, pt s in that phase, hit, dmg 0…1, look the pilot against its nose, px py the pilot's direction, far px
const both = (q, s) => { q.sx = q.sy = s; };
function jaws(q, m) { q.mw.sy = 0.72 + 0.50 * m; q.mw.sx = 0.96 + 0.05 * m; q.tu.y = 0.05 - 0.13 * m; q.tl.y = -0.05 + 0.13 * m; }        // angler, lantern
const POSE = {
  grunt(q, b, a) {                                   // six legs in two tripods, a head that looks round
    const k = min(1, a.v / 26), s = sin(a.w) * k, br = 0.025 * sin(a.t * 3.1); q.lA.y = 0.10 * s; q.lB.y = -0.10 * s; q.lA.sx = 1 + 0.04 * cos(a.w) * k; q.lB.sx = 1 - 0.04 * cos(a.w) * k;
    b.r = 0.06 * cos(a.w) * k; q.ab.sx = 1 + br; q.ab.sy = 1 - br; q.ab.r = -0.05 * cos(a.w) * k; q.hd.r = clamp(a.look, -0.6, 0.6) * 0.5 + 0.09 * sin(a.t * 2.1);
  },
  swarm(q, b, a) {                                   // wings at 11 beats a second, the sting swings
    const f = cos(a.t * 69); q.w1.sx = 0.76 + 0.24 * f; q.w2.sx = 0.76 - 0.24 * f; q.w1.r = 0.05 * f; q.w2.r = -0.05 * f;
    q.ab.r = 0.20 * sin(a.t * 7.3 + a.s * 9); b.y = 0.07 * sin(a.t * 5.1); b.x = 0.06 * sin(a.t * 3.7); b.r = 0.10 * sin(a.t * 3.7 + 1);
  },
  tank(q, b, a, e, j) {                              // plates breathe apart, clamp shut at a hit, hang loose on a wreck
    const g = 0.030 + 0.030 * sin(a.t * 2.2) + 0.09 * a.dmg - 0.10 * a.hit, r = 0.07 * a.dmg; both(q.pA, 1 + g); both(q.pB, 1 + g); q.pA.r = r * sin(a.t * 2.9); q.pB.r = -r * sin(a.t * 3.3);
    both(q.co, 1 + 0.05 * sin(a.t * 4.4) + 0.10 * a.hit); b.y = 0.010 * sin(a.t * 40) * min(1, a.v / 16) * j;
  },
  shooter(q, b, a, e, j) {                           // the prongs spin up, the lens swells: a shot
    a.k1 += a.dt * (0.8 + 9 * a.up * a.up); q.pr.r = a.k1; both(q.pr, 1 + 0.05 * a.up - 0.20 * a.kick);
    q.le.x = 0.075 * a.px; q.le.y = 0.075 * a.py; both(q.le, 1 + 0.16 * a.up + 0.03 * sin(a.t * 46) * a.up * j + 0.22 * a.kick); b.x = -0.13 * a.px * a.kick; b.y = -0.13 * a.py * a.kick;
  },
  dasher(q, b, a, e, j) {                            // wings spread and tremble, then swept back
    let f = 0.09 * sin(a.t * 5.2); const p = a.pt;
    if (a.ph === 1) { const k = ease(p / 0.34); f = lerp(f, 0.66, k) + 0.035 * sin(a.t * 70) * k * j; b.y = 0.20 * k; b.sx = 1 + 0.10 * k; b.sy = 1 - 0.14 * k; }
    else if (a.ph === 2) { f = lerp(0.66, -0.34, ease(p / 0.06)); b.sx = 0.87; b.sy = 1.22; }
    else if (a.pp === 2 && p < 0.35) { const k = 1 - ease(p / 0.35); f = lerp(f, -0.34, k); b.sx = 1 - 0.13 * k; b.sy = 1 + 0.22 * k; }
    q.wL.r = f; q.wR.r = -f;
  },
  splitter(q, b, a) {                                // two cells that want to part, the more the fewer hull is left
    const g = 0.03 + 0.03 * sin(a.t * 2.6) + 0.15 * a.dmg + 0.06 * a.hit, s = 0.050 * sin(a.t * 3.3); q.cL.x = -g; q.cR.x = g; both(q.cL, 1 + s); both(q.cR, 1 - s);
    q.cL.r = 0.26 * sin(a.t * 1.7); q.cR.r = -0.26 * sin(a.t * 1.5 + 0.8); q.me.sx = 1 + g * 8; q.me.sy = 1 + 0.18 * sin(a.t * 5); q.me.a = 1 - 0.45 * a.dmg; b.r = 0.16 * sin(a.t * 0.9);
  },
  bomber(q, b, a, e) {                               // its blast reaches 115 px: within it the core blinks faster and faster
    const L = e.ln, n = L && L.fuse > 0 ? 1.4 : clamp(1.75 - a.far / 115, 0, 1); a.k1 += a.dt * (3.2 + 15 * n); const p = 0.5 + 0.5 * sin(a.k1);
    q.sp.r = a.t * 0.55; both(q.sp, 1 + 0.05 * p + 0.11 * n * p); both(q.bo, 1 + 0.045 * p + 0.06 * n * p); a.glow = n * p * p * 0.50;
  },
  healer(q, b, a) {                                  // a heartbeat; at a heal its ring runs out and grows again
    const k = a.kick, u = 1 - k, h = beat(a.t * 1.05); q.ri.r = a.t * 0.8;
    if (k > 0.4) { both(q.ri, 1 + 0.55 * ease(u / 0.6)); q.ri.a = 1 - u / 0.6; } else if (k > 0) { both(q.ri, 0.45 + 0.55 * back((0.4 - k) / 0.4)); q.ri.a = 1 - k; } else both(q.ri, 1 + 0.03 * sin(a.t * 2.2) - 0.10 * a.up);
    both(q.ar, 1 + 0.03 * sin(a.t * 2.2) - 0.08 * a.up + 0.14 * k); q.ar.r = 0.10 * sin(a.t * 1.1); both(q.co, 1 + 0.11 * h + 0.12 * a.up + 0.18 * k);
  },
  brute(q, b, a, e) {                                // waddles, lowers its horns, butts at arm's length
    const k = min(1, a.v / 18), s = sin(a.w * 0.8), n = clamp(1.6 - a.far / (e.r + C.pr + 26), 0, 1), u = n * (0.5 + 0.5 * sin(a.t * 9));
    b.r = 0.09 * s * k; b.x = 0.045 * s * k; q.bo.r = -0.05 * s * k; both(q.bo, 1 + 0.012 * sin(a.t * 2.4)); q.hd.r = clamp(a.look, -0.5, 0.5) * 0.45 - 0.05 * s * k; q.hd.y = -0.03 * abs(cos(a.w * 0.8)) * k - 0.13 * u;
    q.hL.r = q.hd.r * 0.6 + 0.05 * sin(a.t * 1.7) + 0.16 * u; q.hR.r = q.hd.r * 0.6 - 0.05 * sin(a.t * 1.7) - 0.16 * u; q.hL.y = q.hR.y = q.hd.y * 0.8;
  },
  // ---- the Veil
  drifter(q, b, a, e) {                              // the bell closes for a surge, opens in the glide
    a.k2 += (clamp((a.v / max(20, e.spd) - 0.7) / 1.3, 0, 1) - a.k2) * min(1, a.dt * 11); const c = a.k2, i = 0.055 * sin(a.t * 2.7 + a.s * 6) * (1 - c);
    q.be.sx = 1.05 - 0.23 * c + i; q.be.sy = 0.96 + 0.20 * c - i; q.ar.sx = 0.98 - 0.30 * c + i; q.ar.sy = 0.94 + 0.34 * c; q.ar.f = a.t * 0.75; b.r = 0.07 * sin(a.t * 1.6);
  },
  needle(q, b, a) { a.k1 += a.dt * (8 + min(260, a.v) * 0.075); q.ta.r = 0.60 * sin(a.k1); q.ta.sx = 1 - 0.18 * abs(cos(a.k1)); b.r = 0.075 * sin(a.k1 + 1.5); },
  urchin(q, b, a) {                                  // two crowns of spines turn against each other and bristle
    const i = sin(a.t * 2.3); q.s1.r = a.t * 0.24; q.s2.r = -a.t * 0.34; both(q.s1, 1 + 0.05 * i + 0.20 * a.hit); both(q.s2, 1 - 0.08 * i + 0.16 * a.hit); both(q.co, 1 + 0.03 * sin(a.t * 2.3 + 1)); q.co.r = 0.25 * sin(a.t * 0.5);
  },
  manta(q, b, a, e, j) {                             // slow beats; wings up at the wind-up, flat in the sweep
    a.k1 += a.dt * (3.6 + min(200, a.v) * 0.014); let f = 0.83 + 0.19 * cos(a.k1), r = 0.07 * sin(a.k1);
    if (a.ph === 1) { const k = ease(a.pt / 0.32); f = lerp(f, 0.56, k) + 0.02 * sin(a.t * 66) * k * j; r = lerp(r, 0.24, k); b.y = 0.12 * k; } else if (a.ph === 2) { const k = ease(a.pt / 0.09); f = lerp(0.56, 1.07, k); r = lerp(0.24, -0.09, k); b.sy = 1.08; }
    q.wL.sx = q.wR.sx = f; q.wL.r = r; q.wR.r = -r; q.ta.r = 0.34 * sin(a.k1 - 1.3); q.ta.sy = 1 + 0.10 * sin(a.k1);
  },
  spitter(q, b, a, e, j) {                           // draws in, swells, gapes: a lob of acid
    const u = a.up, k = a.kick; q.ar.f = a.t * 0.5; both(q.ar, 1 - 0.13 * u + 0.12 * k); both(q.mo, 1 + 0.05 * sin(a.t * 3.1) - 0.20 * u + 0.03 * sin(a.t * 50) * u * j + 0.48 * k * k); both(q.bo, 1 + 0.09 * u - 0.07 * k); b.r = 0.13 * sin(a.t * 0.7); both(b, 1 + 0.06 * u - 0.05 * k);
  },
  eel(q, b, a) { a.k1 += a.dt * (4.6 + min(200, a.v) * 0.045); const f = a.k1 / TAU; q.bo.f = f; q.hd.r = 0.20 * sin(TAU * f); q.hd.x = 0.02 * sin(TAU * f); },
  shellback(q, b, a, e) {                            // legs, pincers that snap when the shell stops a shot
    if (e.blk > a.k2 + 0.01) a.k3 = 1; a.k2 = e.blk > 0 ? e.blk : 0; a.k3 = max(0, a.k3 - a.dt / 0.30); const k = min(1, a.v / 20), s = sin(a.w) * k, n = a.k3 * a.k3, i = 0.10 * sin(a.t * 1.7);
    q.lA.y = 0.055 * s; q.lB.y = -0.055 * s; q.cL.r = i + 0.42 * n; q.cR.r = -i - 0.42 * n; q.cL.y = q.cR.y = -0.04 * n; q.sh.y = 0.06 * n; q.sh.sx = 1 + 0.02 * sin(a.t * 2) + 0.05 * n; q.sh.sy = 1 - 0.02 * sin(a.t * 2) - 0.05 * n; b.r = 0.035 * sin(a.w) * k;
  },
  nautilus(q, b, a, e, j) {                          // rocks in its shell; swells before it lets its young go
    const u = a.up, k = a.kick; q.fe.f = a.t * 0.6; q.ho.x = 0.035 * sin(a.t * 1.9) - 0.05 * k; q.fe.x = 0.03 * sin(a.t * 1.9) - 0.08 * k; q.sh.r = 0.09 * sin(a.t * 1.25); both(q.sh, 1 + 0.015 * sin(a.t * 2.4) + (0.09 + 0.012 * sin(a.t * 44) * j) * u - 0.07 * k); b.y = 0.05 * sin(a.t * 1.25 + 1.1);
  },
  hatch(q, b, a) { q.fe.f = a.t * 1.5; const i = 0.07 * sin(a.t * 6.3 + a.s * 6); q.be.sx = 1 + i; q.be.sy = 1 - i; b.r = 0.18 * sin(a.t * 5.1); },
  grasper(q, b, a, e, j) {                           // arms open wide, then close as it reels in
    const k = a.ph === 1 ? ease(a.pt / 0.4) : 0, h = a.ph === 2 ? ease(a.pt / 0.2) : a.pp === 2 ? 1 - ease(a.pt / 0.5) : 0, i = 0.08 * sin(a.t * 1.5), o = i + 0.42 * k - 0.36 * h + 0.03 * sin(a.t * 30) * h * j;
    q.aL.r = -o; q.aR.r = o; q.tL.r = 0.10 * sin(a.t * 2.1) + 0.12 * h; q.tR.r = 0.10 * sin(a.t * 2.1 + 2) - 0.12 * h; q.tL.sy = q.tR.sy = 1 + 0.05 * sin(a.t * 2.6) - 0.16 * k + 0.16 * h; q.fL.r = 0.20 * sin(a.t * 2.4); q.fR.r = -0.20 * sin(a.t * 2.4);
    const m = 0.035 * sin(a.t * 2.4 + 0.7); q.ma.sx = 1 + m + 0.05 * k; q.ma.sy = 1 - m - 0.04 * k; b.y = 0.04 * k - 0.05 * h;
  },
  angler(q, b, a, e, j) {                            // the lure sways; the jaws open before the lunge and snap at its end
    const m = a.ph === 1 ? ease(a.pt / 0.28) + 0.05 * sin(a.t * 50) * j : a.ph === 2 ? 1 : a.pp === 2 && a.pt < 0.4 ? -0.25 * (1 - a.pt / 0.4) : 0.28 + 0.16 * sin(a.t * 1.6); jaws(q, m);
    a.k1 += a.dt * (3 + min(500, a.v) * 0.03); q.ta.r = 0.34 * sin(a.k1); q.fL.r = 0.24 * sin(a.t * 3.4); q.fR.r = -0.24 * sin(a.t * 3.4); q.lu.r = 0.12 * sin(a.t * 1.9) + 0.03 * sin(a.t * 4.3); if (a.ph === 1) { const k = ease(a.pt / 0.3); b.y = 0.12 * k; b.sy = 1 - 0.07 * k; } else if (a.ph === 2) { b.sy = 1.12; b.sx = 0.94; }
  },
  // ---- sector bosses of the Frontier
  f_marauder(q, b, a, e, j) {                        // bay doors open, pincers wide: it calls its escorts
    a.k2 += ((a.ph > 0 || a.kick > 0 ? 1 : 0) - a.k2) * min(1, a.dt * (a.ph > 0 || a.kick > 0 ? 7 : 3)); const o = a.k2, i = 0.07 * sin(a.t * 1.3), w = i + 0.30 * a.up - 0.24 * a.kick;
    for (let n = 0; n < 4; n++) { q.dA[n].x = -0.092 * o; q.dB[n].x = 0.092 * o; }
    q.pL.r = -w; q.pR.r = w; q.br.r = clamp(a.look, -0.7, 0.7) * 0.35 + 0.05 * sin(a.t * 0.9); q.br.y = 0.02 * sin(a.t * 1.8) - 0.05 * a.up; both(q.bo, 1 + 0.008 * sin(a.t * 1.8)); b.r = 0.03 * sin(a.t * 0.7); b.y = 0.004 * sin(a.t * 36) * j;
  },
  f_ion(q, b, a) {                                   // three rings tumble round the core, faster and faster before a volley
    a.k1 += a.dt * (0.9 + 6 * a.up * a.up + 4 * a.kick);
    for (let n = 0; n < 3; n++) { const p = a.k1 * (n === 1 ? -0.9 : 1) + n * 2.1 + 1.2, c = cos(p), s = c * (sin(p) >= 0 ? 1 : -1), y = abs(s) < 0.10 ? (s < 0 ? -0.10 : 0.10) : s; for (const h of [q.rF[n], q.rN[n]]) { h.r = a.t * 0.16; h.sx = 1 + 0.05 * a.kick; h.sy = y * h.sx; } }
    const n = Math.floor(a.t * 13), f = hash(n + a.s * 99); q.ar.r = n * 2.39; q.ar.a = f < 0.30 + 0.5 * a.up ? 1 : 0.12; both(q.ar, 0.86 + 0.24 * f + 0.14 * a.up); both(q.co, 1 + 0.045 * sin(a.t * 5) + 0.17 * a.up - 0.10 * a.kick); q.co.r = -a.t * 0.4;
  },
  f_ram(q, b, a, e, j) {                             // digs in, head down, engines up: then it comes
    const f = 0.05 * sin(a.t * 31) * j; let k = 0, h = 0;
    if (a.ph === 1) { k = ease(a.pt / 0.55); b.y = 0.15 * k + 0.010 * sin(a.t * 64) * k * j; b.sy = 1 - 0.09 * k; b.sx = 1 + 0.05 * k; } else if (a.ph === 2) { h = 1; b.sy = 1.12; b.sx = 0.95; } else if (a.pp === 2 && a.pt < 0.5) { h = 1 - ease(a.pt / 0.5); b.sy = 1 + 0.12 * h; }
    q.hd.y = 0.05 * k - 0.05 * h; q.hd.r = clamp(a.look, -0.5, 0.5) * 0.4 * (1 - k) + 0.04 * sin(a.t * 1.3); const r = 0.045 * sin(a.t * 1.6) + 0.12 * k - 0.10 * h; q.hL.r = q.hd.r * 0.7 + r; q.hR.r = q.hd.r * 0.7 - r; q.hL.y = q.hR.y = q.hd.y;
    q.eL.sy = 1 + f + 0.10 * k + 0.26 * h; q.eR.sy = 1 - f + 0.10 * k + 0.26 * h; q.eL.r = 0.10 * k; q.eR.r = -0.10 * k; both(q.bo, 1 + 0.010 * sin(a.t * 2.1)); b.r = 0.03 * sin(a.t * 1.1) * (1 - k);
  },
  f_maw(q, b, a, e) {                                // the petals close, then fold back: it swallows space, the teeth grind
    const pull = a.ph === 2 && a.pt < 2.3 ? 1 : 0, to = a.ph === 1 ? 0.96 : pull ? -0.42 : 0.42; a.k2 = a.k2 === 0 ? 0.42 : a.k2 + (to - a.k2) * min(1, a.dt * (pull ? 9 : 5)); a.k3 += (pull - a.k3) * min(1, a.dt * 4);
    a.k1 += a.dt * (0.55 + 4.2 * a.k3 + 1.2 * a.up); for (let n = 0; n < 6; n++) { const y = a.k2 + 0.07 * sin(a.t * 2.2 + n * 1.05) * (1 - 0.6 * a.up); q.ja[n].sy = abs(y) < 0.03 ? 0.03 : y; }
    q.t1.r = a.k1; q.t2.r = -a.k1 * 1.5; both(q.t1, 1 + 0.03 * sin(a.t * 4)); both(q.t2, 1 + 0.09 * sin(a.t * 4 + 1.5) + 0.08 * a.k3); q.di.r = a.k1 * 1.5; const f = a.t * 1.7; both(q.di, 1 + 0.03 * sin(a.t * 1.9) + a.k3 * (0.10 - 0.22 * (f - Math.floor(f)))); q.bo.r = -a.t * 0.05; both(q.bo, 1 + 0.015 * sin(a.t * 2.2)); both(q.co, 1 + 0.03 * sin(a.t * 4) + 0.05 * a.k3);
  },
  f_forge(q, b, a, e, j) {                           // tracks roll with the way it goes, the turntable swings round, four mortars kick
    const f = -a.w * 0.62; q.tL.f = f - a.hd * 1.2; q.tR.f = f + a.hd * 1.2; a.k1 += a.dt * (0.35 + 2.2 * a.up); q.tt.r = a.k1;
    if (a.kick >= 1) a.k3 = 0.0001; if (a.k3 > 0) { a.k3 += a.dt; if (a.k3 > 0.9) a.k3 = 0; }
    const c = cos(a.k1), s = sin(a.k1); for (let n = 0; n < 4; n++) { const t = a.k3 > 0 ? a.k3 - n * 0.06 : -1, k = t > 0 ? max(0, 1 - t / 0.34) : 0, d = 0.13 * k * k; q.ba[n].r = a.k1; q.ba[n].x = -s * d; q.ba[n].y = c * d; }
    q.fu.a = 0.86 + 0.14 * sin(a.t * 17) * sin(a.t * 7.7); q.fu.sx = 1 + 0.02 * sin(a.t * 9) + 0.06 * a.up; q.fu.sy = 1 + 0.03 * sin(a.t * 11) + 0.10 * a.up; both(q.ho, 1 + 0.06 * sin(a.t * 3.3) + 0.14 * a.up); b.y = 0.005 * sin(a.t * 40) * j; b.x = 0.004 * sin(a.t * 33) * j;
  },
  f_eye(q, b, a, e, j) {                             // it follows the pilot, blinks, narrows, and opens wide for the beam
    let x = a.px, y = a.py, f = 0.30 + 0.05 * sin(a.t * 0.9), w = 1 + 0.10 * sin(a.t * 1.3); const c = (a.t + a.s * 4) % 3.7, bl = c < 0.18 ? sin(c / 0.18 * PI) : 0;
    if (a.ph === 1) { const k = ease(a.up / 0.7); f = lerp(f, 0.66, k); w = lerp(w, 0.55, k); } else if (a.ph === 2) { const k = ease(a.pt / 0.10), n = e.bp, g = n && n.key === 'beam' ? n.ang + n.dir * (n.sw != null && n.def.line ? n.sw : 1.9) * min(1, n.t / 1.7) : null; f = lerp(0.66, 0, k); w = lerp(0.55, 1.75, k); if (g != null) { x = cos(g); y = sin(g); } } else f = max(f, bl);
    q.ir.x = 0.17 * x; q.ir.y = 0.085 * y; q.ir.r = a.t * 0.3; both(q.ir, 1 + 0.06 * (a.ph === 2 ? 1 : 0)); q.pu.x = 0.20 * x; q.pu.y = 0.10 * y; q.pu.sx = w; q.pu.sy = 1 - 0.10 * (w - 1); q.lD.f = q.lU.f = f; q.wh.x = 0.015 * x;
    const u = a.ph === 2 ? 1 : a.up, i = 0.035 * sin(a.t * 1.9); q.sU.sy = q.sD.sy = 1 + i + 0.13 * u; q.sU.sx = q.sD.sx = 1 + 0.06 * u; q.sU.r = 0.03 * sin(a.t * 1.2); q.sD.r = -q.sU.r; q.bL.x = -0.03 - 0.03 * sin(a.t * 1.9) - 0.05 * u; q.bR.x = -q.bL.x; b.y = 0.03 * sin(a.t * 1.2) + 0.004 * sin(a.t * 55) * u * j; b.r = 0.05 * sin(a.t * 0.6);
  },
  // ---- sector bosses of the Veil
  b_matron(q, b, a) {                                // a wave runs round the skirt; she draws in and lets a ring go
    const u = a.up, k = a.kick; for (let n = 0; n < 8; n++) { q.f1[n].f = 0.5 + 0.42 * sin(a.t * 2.3 - n * 1.57) + 0.4 * u - 0.5 * k; q.f2[n].f = 0.5 + 0.42 * sin(a.t * 2.3 - n * 1.57 - 0.8) + 0.4 * u - 0.5 * k; const s = 1 - 0.14 * u + 0.16 * k; q.f1[n].sy = q.f2[n].sy = s; }
    const i = 0.028 * sin(a.t * 2.3); both(q.be, 1 + i - 0.09 * u + 0.09 * k); both(q.co, 1 - i + 0.16 * u - 0.10 * k); q.co.r = -0.3 * sin(a.t * 0.5); q.be.r = 0.06 * sin(a.t * 0.8);
  },
  b_tyrant(q, b, a, e, j) {                          // thorns drawn in, trembling: then they are out
    const u = a.up, act = a.ph === 2 && e.bp ? e.bp.t % 1.2 : 9, s = act < 0.30 ? 1 - ease(act / 0.30) : 0; for (let n = 0; n < 12; n++) q.th[n].y = 0.04 * sin(a.t * 2.4 + n * 2.1) + 0.16 * u + 0.012 * sin(a.t * 60 + n) * u * j - 0.24 * s;
    for (let n = 0; n < 6; n++) { q.br[n].r = 0.085 * sin(a.t * 1.6 + n * 1.05); both(q.br[n], 1 - 0.07 * u + 0.09 * s); } q.ey.x = 0.045 * a.px; q.ey.y = 0.045 * a.py; both(q.ey, 1 + 0.03 * sin(a.t * 2.4) + 0.12 * u); both(q.hu, 1 + 0.012 * sin(a.t * 1.6) + 0.05 * s);
  },
  b_serpent(q, b, a) {                               // jaws, fins, a neck that follows the turn
    const m = a.ph === 1 ? ease(a.pt / 0.4) : a.ph === 2 ? 0.8 : 0.3 + 0.3 * sin(a.t * 1.7); q.jL.r = -0.34 * m + 0.06; q.jR.r = 0.34 * m - 0.06; const s = sin(a.t * 4.2); q.fL.r = 0.20 * s; q.fR.r = -0.20 * s; q.fL.sx = q.fR.sx = 0.92 + 0.10 * cos(a.t * 4.2); q.nk.r = 0.10 * sin(a.t * 3.1); b.r = 0.05 * sin(a.t * 3.1 + 1);
  },
  b_volt(q, b, a, e) { fins(q, a, e, 0.26, 5.2); },
  b_dread(q, b, a, e, j) {                           // wide wings; folded up before each pass, flat in it
    a.k1 += a.dt * 3.1; let f = 0.86 + 0.15 * cos(a.k1), r = 0.05 * sin(a.k1); if (a.ph === 1) { const k = ease(a.pt / 0.4); f = lerp(f, 0.60, k) + 0.015 * sin(a.t * 60) * k * j; r = lerp(r, 0.22, k); b.y = 0.08 * k; } else if (a.ph === 2) { const k = ease(a.pt / 0.12); f = lerp(0.60, 1.05, k); r = lerp(0.22, -0.08, k); b.sy = 1.05; }
    q.wL.sx = q.wR.sx = f; q.wL.r = r; q.wR.r = -r; q.tL.r = 0.22 * sin(a.k1 - 1.1); q.tR.r = 0.22 * sin(a.k1 - 1.5); both(q.bo, 1 + 0.012 * sin(a.t * 2));
  },
  b_brood(q, b, a) {                                 // the shell turns; its sacs swell one after the other and give birth
    const u = a.up, k = a.kick; a.k1 += a.dt * (0.35 + (a.ph === 2 ? 2.6 : 1.6 * u)); q.sh.r = -a.k1; both(q.sh, 1 + 0.012 * sin(a.t * 2)); both(q.co, 1 + 0.10 * sin(a.t * 3.2) + 0.3 * u);
    for (let n = 0; n < 11; n++) { q.ar[n].f = 0.5 + 0.45 * sin(a.t * 2 - n * 1.14) - 0.3 * k; both(q.sa[n], (1 + 0.13 * sin(a.t * 2.6 + n * 1.7) + 0.42 * u) * (a.ph === 2 || a.kick > 0 ? 1 - 0.45 * k : 1)); }
  },
  b_lantern(q, b, a, e, j) {
    const m = a.ph === 1 ? ease(a.pt / 0.4) + 0.04 * sin(a.t * 44) * j : a.ph === 2 ? 0.5 + 0.5 * cos(a.pt * TAU / 0.5) : 0.30 + 0.18 * sin(a.t * 1.4); jaws(q, m); q.ta.r = 0.26 * sin(a.t * 3.2); q.fL.r = 0.20 * sin(a.t * 2.6); q.fR.r = -0.20 * sin(a.t * 2.6);
    q.l1.r = 0.10 * sin(a.t * 1.5); q.l2.r = 0.10 * sin(a.t * 1.5 + 2.2); q.l3.r = 0.08 * sin(a.t * 1.3 + 4); if (a.ph === 1) b.y = 0.06 * ease(a.pt / 0.4);
  },
  // ---- finales
  u_overlord(q, b, a) {                              // the crown breathes, blade by blade; a summons throws it open
    const u = a.up, k = a.kick; q.ha.r = -a.t * 0.35; both(q.ha, 1 + 0.015 * sin(a.t * 1.7) - 0.08 * u + 0.12 * k); for (let n = 0; n < 8; n++) { q.bl[n].y = -0.045 * sin(a.t * 2.6 - n * TAU / 8) + 0.10 * u - 0.15 * k; q.sp[n].y = 0.03 * sin(a.t * 2.6 - n * TAU / 8 + 2) - 0.10 * u; }
    q.ir.x = 0.055 * a.px; q.ir.y = 0.055 * a.py; both(q.ir, 1 + 0.03 * sin(a.t * 3.4) + 0.15 * u - 0.08 * k); q.hu.r = a.t * 0.10;
  },
  u_warden(q, b, a) {                                // eight turrets aim, all barrels kick at the volley
    const u = a.up, k = a.kick; for (let n = 0; n < 8; n++) { const g = turnOf(Math.atan2(a.py, a.px) + PI / 2 - n * TAU / 8), r = clamp(g, -0.7, 0.7) * (1 - u) + 0.10 * sin(a.t * 1.3 + n * 2); q.ba[n].r = q.tu[n].r = r; const d = 0.10 * k * k - 0.02 * u; q.ba[n].x = -sin(r) * d; q.ba[n].y = cos(r) * d; }
    both(q.co, 1 + 0.03 * sin(a.t * 2.8) + 0.12 * u - 0.07 * k); q.co.r = -a.t * 0.3; both(q.dk, 1 - 0.02 * k);
  },
  u_colossus(q, b, a, e, j) {                        // the scythes wind back, then it is a saw
    const to = a.ph === 2 ? 15 : a.up > 0 ? -1.4 * a.up : 0.5; a.k2 += (to - a.k2) * min(1, a.dt * (a.ph === 2 ? 9 : 4)); a.k1 += a.dt * a.k2; const s = 1 + 0.02 * sin(a.t * 1.9) - 0.07 * a.up + (a.ph === 2 ? 0.07 : 0); for (const h of q.ho) { h.r = a.k1; both(h, s); }
    q.hu.r = -a.k1 * 0.35; both(q.hu, 1 + 0.012 * sin(a.t * 2.2)); both(q.co, 1 + 0.05 * sin(a.t * 3.6) + 0.18 * a.up + 0.02 * sin(a.t * 50) * a.up * j);
  },
  u_leech(q, b, a) {                                 // arms curl in as it drinks; the ring of teeth grinds
    const u = a.up, k = a.kick; for (let n = 0; n < 5; n++) { q.te[n].f = 0.45 + 0.38 * sin(a.t * 1.9 - n * 1.26) - 0.40 * u + 0.60 * k; q.te[n].r = 0.05 * sin(a.t * 1.3 + n); } a.k1 += a.dt * (0.5 + 4 * u + 5 * k); q.mw.r = a.k1; both(q.mw, 1 + 0.06 * sin(a.t * 3.4) - 0.12 * u + 0.30 * k); both(q.bo, 1 + 0.02 * sin(a.t * 1.9) + 0.05 * k); q.bo.r = -a.t * 0.12;
  },
  v_leviathan(q, b, a) {                             // rows of spines beat like oars; the mandibles gape before a ram
    const s = (p) => 0.20 * sin(a.t * 3.4 - p), m = a.ph === 1 ? ease(a.pt / 0.4) : a.ph === 2 ? 0.7 : 0.25 + 0.25 * sin(a.t * 1.5); q.sL0.r = s(0); q.sR0.r = -s(0); q.sL1.r = s(1.1); q.sR1.r = -s(1.1); q.mL.r = -0.36 * m + 0.06; q.mR.r = 0.36 * m - 0.06; b.r = 0.045 * sin(a.t * 2.6); both(q.hd, 1 + 0.010 * sin(a.t * 2));
  },
  v_levseg(q, b, a, e) { fins(q, a, e, 0.24, 3.4); },
  v_levtail(q, b, a, e) { const t = clock(e, a) * 3.4 - 5, s = 0.24 * sin(t); q.fL.r = 0.05 + s; q.fR.r = -0.05 + s; b.r = 0.10 * sin(t - 0.6); },
  v_kraken(q, b, a, e) {                             // arms wave round it; drawn in for a slam, thrown out with it; the beak gapes
    const u = a.up, act = a.ph === 2 && e.bp && e.bp.key === 'slam' ? e.bp.t % 1.25 : 9, s = act < 0.35 ? 1 - ease(act / 0.35) : 0, p = a.ph === 2 && e.bp && e.bp.key === 'pull' ? 1 : 0; a.k2 += (p - a.k2) * min(1, a.dt * 3);
    for (let n = 0; n < 8; n++) { q.a1[n].f = 0.46 + 0.36 * sin(a.t * 1.7 - n * 0.79) + 0.42 * u - 0.60 * s + 0.35 * a.k2; q.a1[n].r = 0.10 * sin(a.t * 1.1 + n * 1.9); q.a1[n].sy = 1 - 0.10 * u + 0.16 * s; q.a2[n].f = 0.5 + 0.42 * sin(a.t * 2.1 + n * 0.79) + 0.3 * u - 0.5 * s; q.a2[n].r = -0.12 * sin(a.t * 1.3 + n * 1.3); }
    for (const h of q.bk) h.y = -0.015 - 0.035 * (0.5 + 0.5 * sin(a.t * 2.2)) - 0.06 * max(u, a.k2); both(q.mo, 1 + 0.05 * sin(a.t * 3.1) + 0.22 * max(u, a.k2)); both(q.ma, 1 + 0.025 * sin(a.t * 1.7) + 0.05 * u - 0.05 * s);
  },
  v_queen(q, b, a, e) {                              // petals open and close in two crowns; shut before an attack, flung wide with it
    const u = a.up, k = a.kick; for (let n = 0; n < 12; n++) { const h = q.p2[n], w = sin(a.t * 1.5 - n * TAU / 6); h.sy = 0.95 + 0.07 * w - 0.32 * u + 0.12 * k; h.sx = 1 - 0.05 * w - 0.12 * u; h.r = 0.05 * sin(a.t * 1.1 + n); }
    for (let n = 0; n < 6; n++) { const h = q.p1[n], w = sin(a.t * 1.5 - n * TAU / 6 + 2); h.sy = 0.96 + 0.06 * w - 0.24 * u + 0.14 * k; both(q.bd[n], 1 + 0.20 * sin(a.t * 3 + n * 1.05) + 0.5 * u); q.bd[n].y = 0.14 * u; } q.hu.r = -a.t * 0.14; q.ir.x = 0.04 * a.px; q.ir.y = 0.04 * a.py; both(q.ir, 1 + 0.05 * sin(a.t * 3) + 0.22 * u - 0.10 * k);
  },
};
const clock = (e, a) => (e.host && e.host.an ? e.host.an.t : a.t);                             // a serpent's parts beat to the clock of its head
function fins(q, a, e, w, sp) {                      // a part of a serpent's body: the beat runs down from the head
  if (!a.i && e.host && e.host.segs) a.i = e.host.segs.indexOf(e) + 1; const t = clock(e, a) * sp - a.i * 0.55, s = w * sin(t); q.fL.r = s; q.fR.r = -s; q.fL.sx = q.fR.sx = 0.95 + 0.07 * cos(t);
}

// ================================================================ what is left of the fallen: its layers fly apart
const FALLEN = [], F_CAP = [36, 12, 0], SAVE = 7;
function down(e) {
  const a = e.an, key = a && a.key; if (!a || C.lite || C.t - a.T > 0.3 || C.t < a.T) return;     // never seen, or not lately
  const r = SP.rigReady(key), big = e.boss && !e.host, plan = e.boss && window.Stage ? Stage.plan(e.host || e) : null; if (!r || (FALLEN.length >= F_CAP[C.level] && !big && !plan)) return;
  a.dt = 0; R = r; body(POSE[key], a, e); const hold = plan && !big ? (e.host.segs.length - 1 - e.host.segs.indexOf(e)) * (plan.tail || 0) : 0;
  const n = r.Q.length, P = new Float32Array(n * SAVE), V = new Float32Array(n * 4), s = r.k * a.sz / 2, h0 = ++C.seq; let i = 0;
  for (const q of r.Q) { P[i++] = q.r; P[i++] = q.x; P[i++] = q.y; P[i++] = q.sx; P[i++] = q.sy; P[i++] = q.f; P[i++] = q.a; }
  for (const l of r.L) for (let o = 0; o < l.x; o++) {                                            // outward from its middle, and away from the pilot, whose shots it was
    const j = l.at + o, u = l.base[o], m = Math.hypot(l.cx, l.cy), h = hash(h0 * 3.1 + j * 1.7), g = h * TAU, v = ((big ? 55 : 45) + (big ? 120 : 95) * hash(h0 + j * 2.3)) / s, w = (big ? 30 : 48) / s;
    const ox = m > 0.1 ? l.cx / m : cos(g), oy = m > 0.1 ? l.cy / m : sin(g), ax = -(a.px * u[0] + a.py * u[1]), ay = -(a.py * u[0] - a.px * u[1]);
    V[j * 4] = ox * v + ax * w; V[j * 4 + 1] = oy * v + ay * w; V[j * 4 + 2] = (h - 0.5) * (big ? 5 : 13); V[j * 4 + 3] = plan ? (big ? max(0, plan.at(l.id, o)) + 0.10 * hash(h0 + j * 5.9) : hold) : big ? 0.55 * hash(h0 + j * 5.9) : 0;
  }
  const last = plan && big ? plan.T : hold, drift = plan ? 0 : 0.45; a.left = 1;
  FALLEN.push({ key, P, V, t0: C.wt, hold: last, plan: big ? plan : null, link: !!plan && !big, life: plan && plan.gone ? last : last + (big ? (plan ? 1.25 : 1.55) : plan ? 0.9 : e.elite ? 0.95 : 0.60), x: e.x, y: e.y, vx: a.mx * a.v * drift, vy: a.my * a.v * drift, rot: a.rot, sz: a.sz, uk: a.uk, big, b: [B.r, B.x, B.y, B.sx, B.sy] });
}
function wrecks(ctx, ox, oy) {
  if (!FALLEN.length) return; const v = C.view; let n = 0;
  for (const f of FALLEN) {
    const t = C.wt - f.t0, r = SP.rigReady(f.key); if (t >= f.life || t < 0 || !r || r.Q.length * SAVE !== f.P.length) continue; FALLEN[n++] = f;
    const x = f.x + ox + f.vx * t, y = f.y + oy + f.vy * t, g = f.sz; if (v && (x < v[0] - g || x > v[1] + g || y < v[2] - g || y > v[3] + g)) continue;
    let i = 0;
    for (const l of r.L) for (let o = 0; o < l.x; o++) {
      const j = l.at + o, q = r.Q[j], T = f.plan ? max(0.1, min(1.15, f.life - f.V[j * 4 + 3])) : f.life - f.V[j * 4 + 3], u = max(0, t - f.V[j * 4 + 3]), k = min(1, u / T), go = (1 - Math.exp(-3.2 * u)) / 3.2, a0 = f.P[i], a1 = a0 + f.V[j * 4 + 2] * go, end = ease((k - 0.30) / 0.70), z = C.prn ? max(0.02, 1 - end) : 1 - 0.30 * k;
      const cx = (l.cx - l.px) * f.P[i + 3], cy = (l.cy - l.py) * f.P[i + 4], c0 = cos(a0), s0 = sin(a0), c1 = cos(a1) * z, s1 = sin(a1) * z;                                  // it spins about its own middle, not about its joint
      q.r = a1; q.x = f.P[i + 1] + c0 * cx - s0 * cy - (c1 * cx - s1 * cy) + f.V[j * 4] * go; q.y = f.P[i + 2] + s0 * cx + c0 * cy - (s1 * cx + c1 * cy) + f.V[j * 4 + 1] * go; q.sx = f.P[i + 3] * z; q.sy = f.P[i + 4] * z; q.f = f.P[i + 5]; q.a = f.P[i + 6] * (C.prn ? (k < 1 ? 1 : 0) : 1 - end); i += SAVE;
      if (f.plan && f.plan.wreck) f.plan.wreck(q, l.id, o, t, f);
    }
    R = r; X = x; Y = y; SZ = f.sz; ROT = f.rot; UK = f.uk; const w = f.plan ? (t < f.hold ? 0.008 + 0.018 * t / f.hold : 0) : f.big && t < 0.6 ? 0.022 * (1 - t / 0.6) : 0; B.r = f.b[0]; B.x = f.b[1] + w * sin(t * 83); B.y = f.b[2] + w * sin(t * 71 + 1); B.sx = f.b[3]; B.sy = f.b[4];
    if (f.plan && f.plan.body) f.plan.body(B, t, f); matrix();
    // one glow that swells until the last blow: a large area must not flicker (until 4.0.1 it did, 9 times a second)
    SP.rigDraw(ctx, r, M, TH, 1); const w2 = f.plan ? (t < f.hold ? (f.plan.pale || 0.75) * ease((t / f.hold - (f.plan.pale ? 0 : 0.5)) / (f.plan.pale ? 1 : 0.5)) : max(0, 1 - (t - f.hold) / 0.35)) : f.link ? (t < f.hold ? 0.8 * ease((t - f.hold + 0.2) / 0.2) : 1 - (t - f.hold) / 0.12) : f.big ? max(0, 1 - t / 0.5) : 1 - t / 0.10; if (w2 > 0) SP.rigDraw(ctx, r, M, TH, 0.85 * w2, true);
  }
  FALLEN.length = n; ctx.setTransform(C.m[0], C.m[1], C.m[2], C.m[3], C.m[4], C.m[5]);
}

// ================================================================ one on its own, for a picture in a sheet: it walks on the spot, looks round and shows its attack every few seconds
const AI = { manta: 'manta', grasper: 'grasp', angler: 'lure' }, ALL = [-1e6, 1e6, -1e6, 1e6];
function show(ctx, S, key, x, y, size, t) {          // S: an object of the caller's for this picture, empty at first
  const e = S.e || (S.e = { type: key, r: size / 2.7, x: 0, y: 0, hp: 1, maxHp: 1, spd: 40, hitFlash: 0, frozen: 0, boss: /^[fbuv]_/.test(key), dash: key === 'dasher', dvx: 0, dvy: -1, ai: AI[key], bp: /^[fbv]_/.test(key) ? { key: '', phase: 'idle', t: 0, teleT: 0.9 } : null, off: hash(size + key.length * 3.7 + key.charCodeAt(2)) * 4 });
  const u = (t + e.off) % 5.4, w = u >= 3 && u < 3.9, s = u >= 3.9 && u < 4.7, c = CD[key], b = e.bp; if (S.t != null) e.y -= clamp(t - S.t, 0, 0.05) * (w || s ? 6 : 34); S.t = t;
  if (c) e[c[0]] = u < 3.9 ? 3.9 - u : 9.3 - u; if (key === 'u_colossus') e.chargeT = s ? 1 : 0; if (e.dash) e.dashState = w ? 'telegraph' : s ? 'dash' : 'approach';
  if (b) { b.phase = w ? 'tele' : s ? 'act' : 'idle'; b.t = w ? u - 3 : s ? u - 3.9 : 0; } e.ms = key === 'manta' ? (w ? 2 : s ? 3 : 1) : w ? 1 : s ? 2 : 0; e.gs = w ? 1 : s ? 2 : 0; e.blk = key === 'shellback' && s && u < 4.05 ? 4.05 - u : 0;
  begin(ctx, { t, p: { x: e.x + 150 * sin(t * 0.7 + e.off), y: e.y - 300, r: 14 }, view: ALL, slow: 1, level: 0, lite: false, prn: !!(window.Theme && window.Theme.id), state: 'show' });
  pose(e, key, x, y, size, 0, 1); draw(ctx, 1);
}

// ================================================================ which rigs are baked
let run = [], bosses = [];
const known = (keys) => keys.filter((k) => RIG[k]);
const want = (keys, first) => SP.rigWant(known(keys), first);
function only(keys, level) { run = known(keys); if (level != null) C.level = clamp(level | 0, 0, 2); SP.rigDrop(Object.keys(RIG).filter((k) => run.indexOf(k) < 0 && bosses.indexOf(k) < 0)); bake(); }     // the hostiles of this run; the others are freed
function bake() { if (C.level < 2) want(run); else SP.rigDrop(run.filter((k) => !SP.rigReady(k) && bosses.indexOf(k) < 0)); }     // where they stay still pictures nothing is baked for them; what is ready stays, for the way back up
function boss(keys) { const o = known(keys); SP.rigDrop(bosses.filter((k) => o.indexOf(k) < 0 && run.indexOf(k) < 0)); bosses = o; want(o, true); }     // the boss that comes next, before everything else
function clear() { FALLEN.length = 0; C.seq = 0; C.t = C.wt = 0; bosses = []; }

for (const k in RIG) SP.rig(k, RIG[k]);
window.Anim = { begin, pose, draw, mask, down, wrecks, show, want, only, boss, clear, RIG, POSE, _C: C, _B: B, _F: FALLEN, _CAP: { layers: BUDGET, elite: ELITE, fallen: F_CAP } };
})();
