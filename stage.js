/* stage.js - NOVA SURVIVOR: how a boss comes in and how it falls (release 4.0.2)  ->  window.Stage
 *
 * Nineteen bosses, three acts each, every one made of what that boss does in a fight:
 *   sign      from its announcement until it is in view: where it will come in, in its own handwriting
 *   entrance  from the first moment in view: a pose, light and dust, its name set the way it moves
 *   fall      from its last hit point on (for the rules it is dead at once)
 *
 * Pictures and sound only. WHEN a boss is in view, its way in and the moment it may attack are rules; they live in game.js (ARR, bossArrive) and are the same with
 * every setting. Nothing here takes from Math.random(): a seeded flight is the same with and without the show.
 *
 *   Stage.enter(e, name, hint)           game.js has put a boss on its way (e.arr holds its clock: t since the announcement, k in view or -1)
 *   Stage.fall(e, last)                  it is dead; true: the show does the blast · Stage.plan(e): what anim.js needs to let it fall to pieces part by part
 *   Stage.begin(view) · sky(g) · over(g) once per picture · over everything of the pilot's, under hostile shots
 *   Stage.pose(q, b, a, e)               anim.js: moves its parts while it comes in
 *   Stage.tick(dt, real) · show()        the clock · the name card
 *   Stage.set({ full, calm })            Settings: "Full boss entrances" off: the sign only · calm (Reduced effects): no jolt, no flash, no slow motion, a plain fall
 */
(function () {
'use strict';
const TAU = Math.PI * 2, PI = Math.PI, HP = PI / 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, floor = Math.floor;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, frac = (v) => v - floor(v);
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, out = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3), bell = (k) => (k <= 0 || k >= 1 ? 0 : sin(PI * k));
const back = (k) => { if (k <= 0) return 0; if (k >= 1) return 1; const u = k - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; };        // 0 to 1, a little beyond, and back
const hash = (n) => { const s = sin(n * 127.1 + 11.7) * 43758.5453; return s - floor(s); };
let sd = 20270101; const dice = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, rr = (a, b) => a + (b - a) * dice();

const L = [], F = [], B = [];                        // on their way or just in; falling; loose bits
const V = { w: 0, h: 0, z: 1, ox: 0, oy: 0, top: 112 }, H = { beep: null, boom: null, last: null };      // the view; what game.js lends: a sound, a blast, the pilot's kill effect
let full = true, calm = false, jolt = 0, jv = 0, pace = 1, slow = 0;      // jolt: the picture sinks and springs back; pace: how fast the run goes (the fall of a finale)
const thump = (v) => { if (!calm && full) jv += v; }, snd = (f, d, w, v) => { if (H.beep) H.beep(f, d, w || 'triangle', v || 0.035); };
const sx = (x) => V.w / 2 + (x + V.ox - V.w / 2) * V.z, sy = (y) => V.h / 2 + (y + V.oy - V.h / 2) * V.z;

// ================================================================ light and ink. Original: light on black, soft edges. Comic, Tarot: flat colour inside an ink line
let prn = false, cm = false, INK = '#04060c', PAPER = '#ffffff', OL = 1, FA = 1;      // FA: fades all that these helpers draw (a sign on its way out)
function look() { const T = window.Theme, id = T ? T.id : ''; prn = !!id; cm = id === 'comic'; OL = cm ? 2.3 : 1.1; if (prn) { INK = T.ink.ink; PAPER = T.ink.paper; } else { INK = '#04060c'; PAPER = '#ffffff'; } }
const C = (c) => (prn ? window.Theme.col(c) : c), lit = (g, on) => { if (!prn) g.globalCompositeOperation = on ? 'lighter' : 'source-over'; };
const P = (g, a) => { g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); }, O = (g, x, y, r, a0, a1) => { g.beginPath(); g.arc(x, y, max(0.1, r), a0 == null ? 0 : a0, a1 == null ? TAU : a1); };
// strokes the path of g: a line of light, or an inked one (it gets thinner instead of fainter). heart: white-hot inside
function ln(g, c, w, a, heart) {
  a *= FA; if (a <= 0.03) return; a = min(1, a);
  if (prn) { const q = w * (0.35 + 0.65 * a); g.globalAlpha = 1; g.strokeStyle = INK; g.lineWidth = q + OL * 2; g.stroke(); g.strokeStyle = C(c); g.lineWidth = q; g.stroke(); if (heart && q > 2.6) { g.strokeStyle = PAPER; g.lineWidth = q * 0.36; g.stroke(); } return; }
  lit(g, 1); g.strokeStyle = c; g.globalAlpha = a * 0.15; g.lineWidth = w * 3 + 4; g.stroke(); g.globalAlpha = a * (heart ? 0.7 : 0.95); g.lineWidth = heart ? w * 1.7 : w; g.stroke(); if (heart) { g.strokeStyle = '#ffffff'; g.globalAlpha = a; g.lineWidth = w * 0.6; g.stroke(); } g.globalAlpha = 1; lit(g, 0);
}
function fl(g, c, a, bare) {                         // fills it: solid in the original, flat with its ink line in print
  a *= FA; if (a <= 0.03) return; if (prn) { if (a < 0.2) return; if (!bare) { g.globalAlpha = 1; g.strokeStyle = INK; g.lineWidth = OL * 2; g.stroke(); } g.globalAlpha = bare ? min(1, a) : 1; g.fillStyle = C(c); g.fill(); g.globalAlpha = 1; return; }
  g.globalAlpha = min(1, a); g.fillStyle = c; g.fill(); g.globalAlpha = 1;
}
function wash(g, c, a) { g.globalAlpha = min(1, a * FA); g.fillStyle = C(c); lit(g, 1); g.fill(); lit(g, 0); g.globalAlpha = 1; }        // a see-through tint
function gl(g, x, y, r, c, a) { a *= FA; if (a > 0.02 && r > 1) window.FX.glow(g, x, y, r, c, min(1, a)); }                                // a glow: dots in Comic, rays in Tarot
let DARK = null;
function dark(g, x, y, r, a) {                       // a soft piece of night
  a *= FA; if (a <= 0.02) return; if (prn) { g.fillStyle = INK; for (const k of [1, 0.78, 0.56]) { g.globalAlpha = 0.34 * min(1, a * 1.2); O(g, x, y, r * k); g.fill(); } g.globalAlpha = 1; return; }
  if (!DARK) { DARK = document.createElement('canvas'); DARK.width = DARK.height = 128; const q = DARK.getContext('2d'), d = q.createRadialGradient(64, 64, 4, 64, 64, 64); d.addColorStop(0, 'rgba(2,3,8,1)'); d.addColorStop(0.45, 'rgba(2,3,8,.82)'); d.addColorStop(1, 'rgba(2,3,8,0)'); q.fillStyle = d; q.fillRect(0, 0, 128, 128); }
  g.globalAlpha = min(1, a); g.drawImage(DARK, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
}
function lamp(g, x, y, r, c, l, a) {                 // a position light, a: how bright
  if (prn) { O(g, x, y, r * (1 + 0.6 * a)); fl(g, a > 0.3 ? l : '#4a4a58', 1); return; }
  O(g, x, y, r + 1.6); fl(g, '#0a0d18', 0.85); O(g, x, y, r + 0.8); ln(g, c, 1.2, 0.55); if (a <= 0.03) return; gl(g, x, y, r * 6.5, c, 0.85 * a); gl(g, x, y, r * 2.8, l, a); O(g, x, y, r * 0.75); fl(g, '#ffffff', a);
}
function beam(g, x, y, a, w, al, c) {                // a cone of light from x, y towards a; w: half its opening
  al *= FA; const l = V.w + V.h; g.save(); g.translate(x, y); g.beginPath(); g.moveTo(0, 0); g.lineTo(cos(a - w) * l, sin(a - w) * l); g.lineTo(cos(a + w) * l, sin(a + w) * l); g.closePath();
  if (prn) { g.globalAlpha = min(0.5, al * 1.3); g.fillStyle = C(c); g.fill(); g.globalAlpha = 1; }
  else { const q = g.createRadialGradient(0, 0, 10, 0, 0, l * 0.7), h = parseInt(c.slice(1), 16), m = (h >> 16 & 255) + ',' + (h >> 8 & 255) + ',' + (h & 255); q.addColorStop(0, 'rgba(' + m + ',' + al.toFixed(3) + ')'); q.addColorStop(1, 'rgba(' + m + ',0)'); lit(g, 1); g.fillStyle = q; g.fill(); lit(g, 0); }
  g.restore();
}
// a limb that gets thinner: p = [x, y, half width, …]
function limb(g, p) { const n = p.length / 3, l = [], r = []; for (let i = 0; i < n; i++) { const a = max(0, i - 1) * 3, b = min(n - 1, i + 1) * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], d = Math.hypot(dx, dy) || 1, w = p[i * 3 + 2]; l.push(p[i * 3] - dy / d * w, p[i * 3 + 1] + dx / d * w); r.push(p[i * 3] + dy / d * w, p[i * 3 + 1] - dx / d * w); } g.beginPath(); g.moveTo(l[0], l[1]); for (let i = 1; i < n; i++) g.lineTo(l[i * 2], l[i * 2 + 1]); for (let i = n - 1; i >= 0; i--) g.lineTo(r[i * 2], r[i * 2 + 1]); g.closePath(); }

// ================================================================ loose bits: rock, dust, streak, arc, mote, chip
const bit = (o) => { o.t = o.wait ? -o.wait : 0; if (B.length < 170) B.push(o); };
const rock = (x, y, a, v, r, c, life, o) => { const n = 6, Q = []; for (let i = 0; i < n; i++) Q.push(rr(0.62, 1.05)); bit(Object.assign({ k: 'rock', x, y, vx: cos(a) * v, vy: sin(a) * v, r, c, life, a: rr(0, TAU), va: rr(-5, 5), Q, dr: 1.4, f: '#4a4552' }, o)); };
const dust = (x, y, a, v, r, c, life, o) => bit(Object.assign({ k: 'dust', x, y, vx: cos(a) * v, vy: sin(a) * v, r, c, life, dr: 2 }, o));
const streak = (x, y, a, v, len, c, life, o) => bit(Object.assign({ k: 'streak', x, y, vx: cos(a) * v, vy: sin(a) * v, a, len, c, life, dr: 2.6, lw: 2.6 }, o));
const arc = (x, y, a, w, r0, r1, c, life, lw, o) => bit(Object.assign({ k: 'arc', x, y, vx: 0, vy: 0, a, w, r0, r1, c, life, lw: lw || 5, dr: 0 }, o));
const mote = (x, y, a, v, r, c, life, o) => bit(Object.assign({ k: 'mote', x, y, vx: cos(a) * v, vy: sin(a) * v, r, c, life, dr: 1.1, ph: rr(0, 9) }, o));      // a small light that wavers; to: it is drawn to that point
const chip = (x, y, a, v, r, c, life, o) => bit(Object.assign({ k: 'chip', x, y, vx: cos(a) * v, vy: sin(a) * v, r, c, life, a, va: rr(-7, 7), dr: 1.5 }, o));
function step(dt) {
  let n = 0;
  for (const b of B) {
    b.t += dt; if (b.t >= b.life) continue;
    if (b.t > 0) { const f = Math.exp(-b.dr * dt); if (b.to) { const k = min(1, dt * (2 + 9 * b.t / b.life)); b.x += (b.to[0] - b.x) * k; b.y += (b.to[1] - b.y) * k; } b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= f; b.vy *= f; }
    B[n++] = b;
  }
  B.length = n;
}
function bits(g) {
  for (const b of B) {
    const k = b.t / b.life, x = b.x, y = b.y; if (k >= 1 || b.t < 0) continue;
    if (b.k === 'rock') { g.save(); g.translate(x, y); g.rotate(b.a + b.va * b.t); if (prn) { const z = 1 - k * k; g.scale(z, z); } g.globalAlpha = prn ? 1 : 1 - k * k; g.beginPath(); for (let i = 0; i < b.Q.length; i++) { const u = i * TAU / b.Q.length; g.lineTo(cos(u) * b.r * b.Q[i], sin(u) * b.r * b.Q[i]); } g.closePath(); g.fillStyle = prn ? C(b.c) : b.f; g.fill(); g.lineWidth = prn ? OL * 0.9 : 1.4; g.strokeStyle = prn ? INK : b.c; g.stroke(); g.restore(); }
    else if (b.k === 'chip') { const z = b.r * (prn ? 1 - k * k : 1); g.save(); g.translate(x, y); g.rotate(b.a + b.va * b.t); g.globalAlpha = prn ? 1 : 1 - k * k; P(g, [z * 1.5, 0, -z * 0.7, -z * 0.55, -z, z * 0.5]); g.closePath(); if (prn) { g.strokeStyle = INK; g.lineWidth = OL * 1.6; g.stroke(); } g.fillStyle = C(b.c); g.fill(); g.restore(); }
    else if (b.k === 'dust') { if (prn) { const q = b.r * 0.72 * (0.7 + 1.1 * out(k)) * (k > 0.55 ? 1 - (k - 0.55) / 0.45 : 1); if (q > 0.8) { g.globalAlpha = 1; O(g, x, y, q); g.strokeStyle = INK; g.lineWidth = OL * 1.4; g.stroke(); g.fillStyle = PAPER; g.fill(); } } else { g.globalAlpha = 0.5 * (1 - k) * (1 - k); g.fillStyle = b.c; O(g, x, y, b.r * (1 + 1.6 * out(k))); g.fill(); } }
    else if (b.k === 'streak') { const l = b.len * (1 - k), w = b.lw * (1 - 0.6 * k); g.lineCap = 'round'; P(g, [x, y, x - cos(b.a) * l, y - sin(b.a) * l]); if (prn) { g.globalAlpha = 1; g.strokeStyle = INK; g.lineWidth = w + OL * 1.5; g.stroke(); } g.globalAlpha = prn ? 1 : 1 - k; g.strokeStyle = C(b.c); g.lineWidth = w; g.stroke(); }
    else if (b.k === 'arc') { const r = b.r0 + (b.r1 - b.r0) * out(k), th = b.lw * (1 - k); if (th > 0.25) { g.lineCap = 'butt'; O(g, x, y, r, b.a - b.w, b.a + b.w); if (prn) { g.globalAlpha = 1; g.strokeStyle = INK; g.lineWidth = th + OL * 2; g.stroke(); } g.globalAlpha = prn ? 1 : 1 - k; g.strokeStyle = C(b.c); g.lineWidth = th; g.stroke(); } }
    else if (b.k === 'mote') { const a = bell(0.12 + 0.88 * k), r = b.r * (0.8 + 0.2 * sin(b.t * 11 + b.ph)), mx = x + 3 * sin(b.t * 5 + b.ph), my = y + 3 * cos(b.t * 4.3 + b.ph); if (prn) { O(g, mx, my, r * a); g.globalAlpha = 1; g.strokeStyle = INK; g.lineWidth = OL * 1.5; g.stroke(); g.fillStyle = C(b.c); g.fill(); } else { gl(g, mx, my, r * 3.6, b.c, 0.8 * a); g.globalAlpha = a; g.fillStyle = '#ffffff'; O(g, mx, my, r * 0.5); g.fill(); } }
  }
  g.globalAlpha = 1;
}
const once = (s, i, k, t) => { if (k < t || s.did & (1 << i)) return false; s.did |= 1 << i; return true; };       // the moment t of an entrance, one time
const ringOut = (s, c, l, k, w) => { for (let i = 0; i < 3; i++) arc(s.X, s.Y, 0, PI, s.R * (0.6 + 0.2 * i), s.R * (2.6 + 0.9 * i) * (k || 1), i ? c : l, 0.55 + 0.15 * i, (w || 9) - 2 * i); };
const pop = (f, k, x, y) => { const a = rr(0, TAU), r = f.R * rr(0.3, 0.75), px = x == null ? cos(a) * r : x * f.R, py = x == null ? sin(a) * r : y * f.R; blast(f.X + px, f.Y + py, f.d.c, k); };
const blast = (X, Y, c, k) => { if (H.boom) H.boom((X - V.w / 2) / V.z + V.w / 2 - V.ox, (Y - V.h / 2) / V.z + V.h / 2 - V.oy, c, k); };
function boom(f, k, tone) { f.lit = f.t; thump(700 * k); for (let i = 0; i < 3; i++) arc(f.X, f.Y, 0, PI, f.R * 0.4, f.R * (3.2 + 1.6 * i) * (0.7 + 0.3 * k), i ? f.d.c : f.d.l, 0.6 + 0.2 * i, (12 - 3 * i) * (0.7 + 0.3 * k)); blast(f.X, f.Y, f.d.c, 2.6 * k); if (H.last) H.last(f.x, f.y); snd(tone || 62, 0.55, 'sawtooth', 0.06); }
// a place on the body of a fallen boss, in its own frame (units of its radius), as an offset on the screen
const at = (f, x, y) => [cos(f.rot) * x - sin(f.rot) * y, sin(f.rot) * x + cos(f.rot) * y];

// ================================================================ the nineteen. c: its colour, l: its light, n: three notes, w: their voice
// sign(g, s, n, t)     n 0…1 how near, t seconds since it was announced. Drawn from the point of the edge where it comes in: +x into the view, y along the edge
// screen(g, s, n, t)   the same in the coordinates of the screen · sky(g, s, n, k) under the hostiles; k: seconds in view or -1
// off [t0, t1, how]    the sign goes away between these seconds in view: 0 it fades, 1 it is drawn in again (n back to 0)
// s.gap                how far the real edge of the screen lies behind the point of entry: from above a boss comes out from under the bars
// live(s, n, dt, t)    loose bits meanwhile · enter(s) the first moment in view · after(s, k, dt) then · over(g, s, k) drawn on it
// pose(q, b, a, e, k, s)  its parts (RIG in anim.js), on top of its usual pose · shift(s, k) · fade(k)
// name(k, s) → [transform, opacity, line 0…1] · type(i, n, k, s) → [transform, opacity] letter by letter
// fall { T: the last blow, at(id, o): when a part lets go, beats: [[s, f => …]], draw(g, f, t), wreck(q, id, o, t, f), body(b, t, f), gone: nothing is left after T }
const say = (k, t, d) => ease((k - t) / (d || 0.3));
const ACT = {
  // ---------------------------------------------------------------- the Frontier
  // Rim Marauder: a carrier on approach. Landing lights run in on both sides in turn; its bays open and the first lights leave them
  f_marauder: { c: '#b56bff', l: '#ffe2b0', n: [196, 247, 294], w: 'triangle', off: [0.45, 0.95, 0],
    sign(g, s, n, t) {
      const w = s.R * 0.98, q = t * (1.3 + 1.7 * n);
      for (const d of [-1, 1]) { P(g, [2, d * w, 118, d * (w - 30)]); ln(g, this.c, 1.5, 0.22 + 0.35 * n); for (let i = 0; i < 5; i++) { const f = frac(q + (d > 0 ? 0.5 : 0)) * 6.4 - 0.7; lamp(g, 9 + i * 26, d * (w - 1 - i * 6.6), 4.6, this.c, this.l, clamp(1.2 - abs(f - i), 0, 1)); } }
    },
    enter(s) { for (const d of [-1, 1]) arc(s.X, s.Y, s.a + PI + d * HP, 0.7, s.R * 0.9, s.R * 2.1, this.c, 0.5, 6); },
    after(s, k) { for (let i = 0; i < 6; i++) if (once(s, i, k, 0.62 + i * 0.07)) { const d = i % 2 ? 1 : -1, a = s.a + PI + d * (1.9 - i * 0.16); mote(s.X + cos(a) * s.R * 0.5, s.Y + sin(a) * s.R * 0.5, a, 210, 4.4, this.l, 0.9); if (!(i % 2)) snd(520 + i * 40, 0.05, 'triangle', 0.02); } },
    pose(q, b, a, e, k) { const o = ease((k - 0.2) / 0.45) * (1 - 0.6 * ease((k - 1.4) / 0.4)), w = 0.50 * bell((k - 0.2) / 1.15); for (let n = 0; n < 4; n++) { q.dA[n].x = min(q.dA[n].x, -0.100 * o); q.dB[n].x = max(q.dB[n].x, 0.100 * o); } q.pL.r -= w; q.pR.r += w; q.br.y -= 0.05 * bell((k - 0.5) / 0.9); },
    type(i, n, k) { const d = i < n / 2 ? -1 : 1, u = out((k - 0.02) / 0.34); return ['translateX(' + (d * 170 * (1 - u)).toFixed(1) + 'px)', u]; }, name: (k) => ['', 1, out((k - 0.24) / 0.25)],
    fall: { T: 0.82, at: (id) => (id === 'pL' ? 0.10 : id === 'pR' ? 0.32 : id === 'dA' || id === 'dB' ? 0.52 : 0.82),
      beats: [[0.10, (f) => pop(f, 0.6, ...at(f, -0.7, -0.1))], [0.32, (f) => pop(f, 0.6, ...at(f, 0.7, -0.1))], [0.56, (f) => pop(f, 0.5, ...at(f, 0, 0.1))], [0.82, (f) => boom(f, 0.9)]] } },

  // Ion Warden: arcs leap along the edge towards each other; its rings stand still, snap apart and spin up
  f_ion: { c: '#3df0ff', l: '#e6fdff', n: [392, 494, 587], w: 'square', off: [0.05, 0.38, 0], late: 0.15,
    sign(g, s, n, t) {
      const hop = floor(t * 15), y0 = lerp(196, 30, ease(n)); g.lineJoin = 'bevel';
      for (const d of [-1, 1]) { const Q = [3, d * (y0 + 118)]; for (let i = 8; i >= 0; i--) Q.push(4 + (i % 2 ? 1 : 0.15) * (9 + 20 * n) * (0.45 + 0.9 * hash(i * 1.9 + hop * 3.1 + d)) * (1 - i / 10), d * (y0 + i * 13)); P(g, Q); ln(g, this.c, 2.6, 0.55 + 0.45 * n, 1); gl(g, 9, d * y0, 24 + 24 * n, this.c, 0.9); O(g, 9, d * y0, 3.4 + 2 * n); fl(g, '#ffffff', 1); }
      if (n > 0.55) { const Q = []; for (let i = 0; i <= 7; i++) Q.push(10 + (i % 2 ? 26 : 8) * hash(i + hop * 7.7) * n, lerp(-y0, y0, i / 7)); P(g, Q); ln(g, this.c, 2, (n - 0.55) * 2.2, 1); }
      O(g, 0, 0, s.R * (0.55 + 0.35 * n), -HP * n, HP * n); ln(g, this.c, 2, 0.25 + 0.5 * n);
    },
    live(s, n, dt) { if (n > 0.3 && (s.q = (s.q || 0) + dt * 15 * n) > 1) { s.q = 0; const u = rr(-1, 1) * lerp(196, 30, ease(n)), A = s.a + PI; streak(s.ex - sin(s.a) * u, s.ey + cos(s.a) * u, A + rr(-0.8, 0.8), rr(60, 200), rr(8, 22), this.c, rr(0.15, 0.3), { lw: 1.8 }); } },
    after(s, k) { if (once(s, 0, k, 0.38)) { ringOut(s, this.c, '#ffffff', 0.72, 7); thump(260); snd(880, 0.14, 'square', 0.03); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; streak(s.X + cos(a) * s.R * 0.9, s.Y + sin(a) * s.R * 0.9, a, 360, 34, this.c, 0.32); } } },
    over(g, s, k) { if (k > 0.3 && k < 1.25) { const a = bell((k - 0.3) / 0.95), hop = floor(k * 17); for (let i = 0; i < 3; i++) { const w = hash(hop + i * 5.3) * TAU, Q = [s.X, s.Y]; for (let j = 1; j <= 4; j++) Q.push(s.X + cos(w + (hash(hop * 3 + i + j) - 0.5) * 0.7) * s.R * 0.27 * j, s.Y + sin(w + (hash(hop * 3 + i + j) - 0.5) * 0.7) * s.R * 0.27 * j); P(g, Q); ln(g, this.c, 1.8, a, 1); } } },
    pose(q, b, a, e, k) { const z = k < 0.36 ? 0.52 : lerp(0.52, 1, back((k - 0.36) / 0.34)); if (k >= 0.36) a.k1 += a.dt * 11 * bell((k - 0.3) / 1.2); for (let n = 0; n < 3; n++) for (const h of [q.rF[n], q.rN[n]]) { if (k < 0.36) h.sy = (h.sy < 0 ? -1 : 1) * 0.16; h.sx *= z; h.sy *= z; } const c = lerp(0.55, 1, ease(k / 0.36)) + 0.28 * bell((k - 0.32) / 0.5); q.co.sx *= c; q.co.sy *= c; },
    type(i, n, k) { const u = (k - 0.10 - i * 0.055) / 0.16; return ['', u <= 0 ? 0 : u < 0.5 ? 1 : u < 0.8 ? 0.35 : 1]; }, name: (k) => ['', 1, out((k - 0.3) / 0.5)],
    fall: { T: 0.92, at: (id, o) => (id[0] === 'r' ? (o === 0 ? 0.14 : 0.92) : 0.92),
      draw(g, f, t) { if (t > 0.18 && t < 0.92) { const u = (t - 0.18) / 0.74, w = f.rot - 1.2 + TAU * ease(u); for (let i = 0; i < 7; i++) { const v = w - i * 0.11; gl(g, f.X + cos(v) * f.R * 0.95, f.Y + sin(v) * f.R * 0.95, 22 - 2 * i, i ? f.d.c : '#ffffff', 0.9 - 0.12 * i); } O(g, f.X, f.Y, f.R * 0.95, w - 1.6, w); ln(g, f.d.c, 3, 0.9, 1); } },
      beats: [[0.14, (f) => { pop(f, 0.5, ...at(f, 0.8, -0.3)); snd(988, 0.1, 'square', 0.03); }], [0.92, (f) => boom(f, 0.9)]] } },

  // Crimson Ram (the owner's yes of 2027-01-01): a red lane lights up like a runway, rubble is pushed ahead of it, it shoots in and brakes hard
  f_ram: { c: '#ff3648', l: '#ffe0a0', n: [110, 110, 165], w: 'sawtooth', off: [0, 0.25, 0],
    sign(g, s, n) {
      const w = s.R * 0.62, D = 110 + 150 * n, c = this.c, o = -s.gap; g.beginPath(); g.moveTo(o, -w); g.lineTo(D, -w * 0.8); g.lineTo(D, w * 0.8); g.lineTo(o, w); g.closePath();
      if (prn) { g.globalAlpha = (0.22 + 0.2 * n) * FA; g.fillStyle = C(c); g.fill(); g.globalAlpha = 1; } else { const q = g.createLinearGradient(0, 0, D, 0); q.addColorStop(0, 'rgba(255,54,72,' + ((0.20 + 0.34 * n) * FA).toFixed(3) + ')'); q.addColorStop(1, 'rgba(255,54,72,0)'); lit(g, 1); g.fillStyle = q; g.fill(); lit(g, 0); }
      g.lineCap = 'butt'; g.setLineDash([13, 9]); g.lineDashOffset = -s.ph * 60; P(g, [o, -w, D, -w * 0.8]); g.moveTo(o, w); g.lineTo(D, w * 0.8); ln(g, c, 2.4, 0.45 + 0.5 * n); g.setLineDash([]); g.lineJoin = 'miter';
      for (let i = 0; i < 4; i++) { const u = (s.ph * 0.9 + i / 4) % 1, x = u * D * 0.94, h = w * (0.66 - 0.16 * u); P(g, [x - h * 0.45, -h, x + h * 0.25, 0, x - h * 0.45, h]); ln(g, c, 5.5, bell(u) * (0.45 + 0.55 * n)); }
    },
    live(s, n, dt) { s.ph += dt * (0.7 + 2.6 * n); if (n > 0.45 && (s.q = (s.q || 0) + dt * (3 + 16 * (n - 0.45))) > 1) { s.q = 0; const u = rr(-1, 1) * s.R * 0.6; rock(s.ex - sin(s.a) * u, s.ey + cos(s.a) * u, s.a + PI + rr(-0.25, 0.25), rr(120, 300), rr(3, 8), '#ff6a6a', rr(0.7, 1.3)); } },
    enter(s) {
      const a = s.a + PI; for (let i = 0; i < 3; i++) arc(s.X, s.Y, a, 0.95 - 0.12 * i, s.R * 0.9, s.R * (2.3 + 0.8 * i), i ? '#ff7a5a' : '#ffffff', 0.45 + 0.13 * i, 9 - 2 * i);
      for (let i = 0; i < 16; i++) { const b = a + (i % 2 ? 1 : -1) * rr(0.7, 1.5); rock(s.X + cos(a) * s.R * 0.6, s.Y + sin(a) * s.R * 0.6, b, rr(220, 520), rr(3, 11), '#ff6a6a', rr(0.7, 1.2)); }
      for (let i = 0; i < 12; i++) streak(s.X + rr(-0.5, 0.5) * s.R, s.Y + rr(-0.5, 0.5) * s.R, a + rr(-0.35, 0.35), rr(500, 900), rr(50, 120), i % 3 ? '#ff5a4a' : '#ffe0a0', rr(0.25, 0.5)); thump(420); snd(70, 0.35, 'sawtooth', 0.05);
    },
    shift(s, k) { const o = k > 0.30 && k < 0.75 ? 9 * bell((k - 0.30) / 0.45) : 0; return [-cos(s.a) * o, -sin(s.a) * o]; },
    name(k, s) { const u = out(k / 0.20), o = k > 0.20 && k < 0.42 ? sin(PI * (k - 0.20) / 0.22) * -10 : 0, d = cos(s.a) >= 0 ? 1 : -1; return ['translateX(' + (d * (260 * (1 - u) + o)).toFixed(1) + 'px) skewX(' + (-12 * d) + 'deg)', u, out((k - 0.16) / 0.25)]; },
    fall: { T: 1.05, at: (id) => (id === 'hL' ? 0.06 : id === 'hR' ? 0.30 : 1.05),
      draw(g, f, t) { if (t < 1.05) for (const d of [-1, 1]) for (let i = 0; i < 9; i++) { const u = t - i * 0.022; if (u < 0.12) continue; const w = f.h + PI + d * (0.35 + 2.6 * u), r = 30 + 250 * u; if (!prn) { lit(g, 1); g.globalAlpha = (1 - i / 9) * 0.8; g.fillStyle = i ? '#ff7a3a' : '#fff3c8'; O(g, f.X + cos(w) * r, f.Y + sin(w) * r, (i ? 9 : 7) * (1 - i / 11)); g.fill(); lit(g, 0); g.globalAlpha = 1; } else if (!(i % 2)) { O(g, f.X + cos(w) * r, f.Y + sin(w) * r, 9 * (1 - i / 11)); fl(g, i ? '#ff7a3a' : '#ffe0a0', 1); } } },
      beats: [[0.05, (f) => pop(f, 0.5)], [0.28, (f) => pop(f, 0.6)], [0.5, (f) => pop(f, 0.6)], [1.05, (f) => { for (let i = 0; i < 26; i++) streak(f.X, f.Y, f.h + (i % 2 ? 0 : PI) + rr(-0.5, 0.5), rr(500, 1150), rr(70, 190), i % 3 ? '#ff4a4a' : '#ffe6b0', rr(0.4, 0.8)); boom(f, 1); }]] } },

  // Void Maw: the stars bend towards a dark spot; it is simply there, turns out of the point, and its teeth begin to grind
  f_maw: { c: '#a77bff', l: '#efe6ff', n: [98, 92, 82], w: 'sine',
    sign(g, s, n, t) {
      const x0 = s.R * 0.92, q = 4 + 25 * ease(n), D = 150; g.lineCap = 'round';
      for (let i = 0; i < 20; i++) { const u = frac(t * (0.34 + 0.4 * n) + hash(i * 3.7)), w0 = i * 2.4, pt = (v) => { const r = lerp(D, q, v * v), w = w0 + v * v * 2.8; return [x0 + cos(w) * r, sin(w) * r]; }, a = pt(max(0, u - 0.13)), m = pt(max(0, u - 0.06)), e = pt(u); P(g, [a[0], a[1], m[0], m[1], e[0], e[1]]); ln(g, i % 3 ? '#d9ccff' : this.c, 1.7, bell(u) * (0.4 + 0.6 * n), i % 3 === 0); }
      dark(g, x0, 0, q * 2.6, 0.9); O(g, x0, 0, q); fl(g, '#05030c', 1); O(g, x0, 0, q); ln(g, this.c, 2.6, 0.95, 1);
    },
    enter(s) { arc(s.X, s.Y, 0, PI, s.R * 3, s.R * 0.4, this.c, 0.42, 7); arc(s.X, s.Y, 0, PI, s.R * 2.2, s.R * 0.3, '#ffffff', 0.34, 4); for (let i = 0; i < 16; i++) { const a = i * TAU / 16; mote(s.X + cos(a) * s.R * 2.3, s.Y + sin(a) * s.R * 2.3, a + 1.9, 190, 3, i % 2 ? this.c : '#ffffff', 0.5, { to: [s.X, s.Y] }); } },
    after(s, k) { if (once(s, 0, k, 0.62)) { ringOut(s, this.c, '#ffffff', 0.8, 8); thump(420); snd(58, 0.5, 'sine', 0.07); } if (k > 0.8 && k < 1.5 && (s.q = (s.q || 0) + 0.25) > 1) { s.q = 0; const a = rr(0, TAU); mote(s.X + cos(a) * s.R * 2, s.Y + sin(a) * s.R * 2, a + 1.7, 120, 2.6, this.c, 0.5, { to: [s.X, s.Y] }); } },
    pose(q, b, a, e, k) { const u = back(k / 0.66), z = lerp(0.14, 1, u); b.sx *= z; b.sy *= z; b.r += 3.4 * (1 - ease(k / 0.66)); const y = k < 0.55 ? 0.96 : lerp(0.96, -0.42, ease((k - 0.55) / 0.3)); if (k < 1.5) { a.k2 = y; for (const h of q.ja) h.sy = abs(y) < 0.03 ? 0.03 : y; a.k1 += a.dt * 6 * bell((k - 0.5) / 1.1); } },
    name(k) { const u = (k - 0.16) / 0.5; return ['scale(' + (u <= 0 ? 0.01 : max(0.01, back(u))).toFixed(3) + ') rotate(' + (-26 * (1 - ease(u))).toFixed(1) + 'deg)', u > 0 ? 1 : 0, out((k - 0.6) / 0.3)]; },
    fall: { T: 0.86, gone: 1, at: () => 9, body(b, t) { const u = ease(t / 0.72), z = max(0.02, 1 - u); b.sx *= z; b.sy *= z; b.r += 5 * u * u; },
      draw(g, f, t) { if (t < 1.25) { const q = f.R * 0.34 * (t < 0.72 ? ease(t / 0.72) : t < 0.86 ? 1 : max(0, 1 - (t - 0.86) / 0.3)); if (t < 0.8) for (let i = 0; i < 14; i++) { const u = frac(t * 1.7 + hash(i * 2.3)), w = i * 2.4 + u * u * 2.4, r = lerp(f.R * 2.6, q, u * u), w2 = w - 0.22, r2 = r + f.R * 0.28; P(g, [f.X + cos(w2) * r2, f.Y + sin(w2) * r2, f.X + cos(w) * r, f.Y + sin(w) * r]); ln(g, i % 3 ? '#d9ccff' : f.d.c, 2.2, bell(u)); } dark(g, f.X, f.Y, q * 2.4, 0.9); O(g, f.X, f.Y, q); fl(g, '#05030c', 1); O(g, f.X, f.Y, q); ln(g, '#ffffff', 2.6, 0.95); } },
      beats: [[0.02, () => snd(140, 0.6, 'sine', 0.05)], [0.86, (f) => { boom(f, 1, 48); for (let i = 0; i < 22; i++) streak(f.X, f.Y, i * TAU / 22, rr(420, 800), rr(40, 110), i % 2 ? f.d.c : '#ffffff', rr(0.35, 0.6)); }]] } },

  // Forge Tyrant: a gate of heat stands at the edge and glows in the beat of a hammer; it comes in three steps, and the four mortars kick one after another
  f_forge: { c: '#ff9a3c', l: '#fff0c8', n: [131, 131, 131], w: 'square', off: [1.0, 1.35, 1],
    sign(g, s, n, t) {
      const w = s.R * 0.98, h = 22 + 66 * ease(n * 1.25), b = s.hot || 0, hot = b > 0.55 ? '#ffe9b0' : this.c, o = s.gap;
      g.beginPath(); g.rect(-6 - o, -w, h + 6 + o, w * 2); wash(g, this.c, 0.08 + 0.10 * n + 0.26 * b); g.lineCap = 'round';
      for (let i = -2; i <= 2; i++) { const Q = []; for (let j = 0; j <= 8; j++) { const x = (h - 8) * j / 8; Q.push(x, i * w * 0.34 + 4.5 * sin(x * 0.11 + t * 7 + i * 2)); } P(g, Q); ln(g, this.c, 1.5, 0.16 + 0.3 * n + 0.4 * b); }
      for (const d of [-1, 1]) { g.beginPath(); g.rect(-6 - o, d * w - 7, h + 12 + o, 14); fl(g, '#2e1408', 1); g.beginPath(); g.rect(-2 - o, d * w - 2.2, h + o, 4.4); fl(g, hot, 0.35 + 0.35 * n + 0.6 * b, 1); }
      g.beginPath(); g.rect(h - 4, -w - 13, 16, w * 2 + 26); fl(g, '#2e1408', 1); g.beginPath(); g.rect(h + 1.6, -w - 8, 4.8, w * 2 + 16); fl(g, hot, 0.35 + 0.35 * n + 0.6 * b, 1);
      if (b > 0.05) gl(g, h, 0, w * 1.5, this.c, 0.55 * b);
    },
    live(s, n, dt, t) { s.hot = max(0, (s.hot || 0) - dt * 2.9); if (t >= (s.next == null ? 0.3 : s.next)) { s.next = t + 0.5; s.hot = 1; thump(90 + 170 * n); snd(196, 0.05, 'square', 0.035); snd(98, 0.12, 'triangle', 0.05); const w = s.R * 0.98, h = 22 + 66 * ease(n * 1.25), A = s.a + PI, c = cos(A), z = sin(A); for (let i = 0; i < 12; i++) { const d = i % 2 ? 1 : -1, x = h, y = d * w; streak(s.ex + c * x - z * y, s.ey + z * x + c * y, A + d * rr(-0.2, 1.3), rr(120, 380), rr(10, 30), i % 3 ? this.c : this.l, rr(0.2, 0.45), { lw: 2 }); } } },
    after(s, k, dt) { s.hot = max(0, (s.hot || 0) - dt * 2.9); for (let i = 0; i < 3; i++) if (once(s, i, k, 0.15 + i * 0.45)) { s.hot = 1; thump(330 + 130 * i); snd(98 - 10 * i, 0.16, 'triangle', 0.06); snd(196, 0.05, 'square', 0.035); for (let j = 0; j < 9; j++) { const a = s.a + PI + rr(-1.5, 1.5); dust(s.X + cos(a) * s.R * 0.8, s.Y + sin(a) * s.R * 0.8, a, rr(50, 190), rr(5, 12), '#a07050', rr(0.4, 0.8)); } for (let j = 0; j < 8; j++) streak(s.X, s.Y, rr(0, TAU), rr(240, 480), rr(14, 36), j % 2 ? this.c : this.l, rr(0.2, 0.4)); } },
    over(g, s, k) { for (let i = 0; i < 4; i++) { const u = (k - 1.38 - i * 0.07) / 0.3; if (u > 0 && u < 1) { const w = (s.e.an ? s.e.an.rot + s.e.an.k1 : 0) - HP + i * HP + PI / 4, r = s.R * (0.95 + 0.25 * u); gl(g, s.X + cos(w) * r, s.Y + sin(w) * r, 34 * (1 - u) + 8, this.l, 1 - u); } } },
    pose(q, b, a, e, k, s) { const u = k < 1.35 ? (k % 0.45) / 0.3 : 9, d = bell(u); b.sx *= 1 + 0.05 * d; b.sy *= 1 - 0.07 * d; b.r += 0.05 * d * (floor(k / 0.45) % 2 ? 1 : -1); q.fu.sy += 0.35 * bell((k - 0.1) / 1.6); q.fu.sx += 0.12 * bell((k - 0.1) / 1.6); if (k >= 1.38 && !s.kick) { s.kick = 1; a.k3 = 0.0001; } },
    type(i, n, k, s) { const w = i <= s.split ? 0 : 1, u = clamp((k - 0.12 - w * 0.45) / 0.11, 0, 1); return ['scale(' + lerp(1.9, 1, u * u).toFixed(3) + ')', u > 0 ? min(1, u * 2) : 0]; }, name: (k) => ['', 1, out((k - 0.62) / 0.2)],
    fall: { T: 1.12, at: (id, o) => (id === 'ba' ? 0.08 + o * 0.15 : id === 'tt' || id === 'ho' ? 0.72 : id === 'fu' ? 0.9 : 1.12),
      beats: [[0.08, (f) => pop(f, 0.5, ...at(f, 0.55, -0.55))], [0.23, (f) => pop(f, 0.5, ...at(f, 0.55, 0.55))], [0.38, (f) => pop(f, 0.5, ...at(f, -0.55, 0.55))], [0.53, (f) => pop(f, 0.5, ...at(f, -0.55, -0.55))], [0.72, (f) => { pop(f, 1.0, 0, 0); thump(260); }], [0.92, (f) => { pop(f, 1.3, 0, 0); thump(380); }], [1.12, (f) => boom(f, 1.05)]] } },

  // Horizon Eye (the owner's yes of 2027-01-01): a slit of light opens in the sky and looks for the ship; the lids go up, one long look over the field
  f_eye: { c: '#ff5a9a', l: '#ffe6f1', n: [330, 311, 415], w: 'sine', off: [0, 0.22, 0],
    screen(g, s, n, t) {
      const o = ease(n * 1.15) * (t % 2.6 < 0.16 ? 0.12 : 1), l = 58 + 62 * n, h = 2 + 26 * o, wob = s.flat ? 0 : HP; g.save(); g.translate(s.ex - cos(s.a) * (10 + 16 * n), s.ey - sin(s.a) * (10 + 16 * n)); g.rotate(wob); gl(g, 0, 0, l * 1.5, '#ff78b4', 0.30 + 0.35 * n);
      const lens = () => { g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -h * 2, l, 0); g.quadraticCurveTo(0, h * 2, -l, 0); g.closePath(); }; lens(); fl(g, '#ffeef6', 1); g.save(); lens(); g.clip();
      const K = s.a + PI - wob, ix = cos(K) * 12 + 8 * sin(t * 1.7), iy = sin(K) * 5; O(g, ix, iy, 21); fl(g, '#ff4d8d', 1); O(g, ix, iy, 13); fl(g, '#7a1040', 1); g.beginPath(); g.ellipse(ix, iy, 4, 13, 0, 0, TAU); fl(g, '#16040c', 1); g.restore(); lens(); ln(g, this.c, 2.6, 1); g.restore(); beam(g, s.ex, s.ey, s.a + PI + 0.16 * sin(t * 1.3), 0.05 + 0.05 * n, 0.10 + 0.16 * n, '#ff82b9');
    },
    enter(s) { arc(s.X, s.Y, 0, PI, s.R * 0.8, s.R * 3, '#ff9ac4', 0.7, 7); arc(s.X, s.Y, 0, PI, s.R * 0.6, s.R * 2, '#ffffff', 0.5, 5); snd(622, 0.5, 'sine', 0.035); },
    over(g, s, k) { if (k < 1.5) beam(g, s.X, s.Y, s.a + PI - 0.75 + 1.5 * ease((k - 0.25) / 1.1), 0.16, 0.34 * bell(k / 1.5), '#ff96c8'); },
    pose(q, b, a, e, k) { const s = 1 - ease((k - 0.05) / 0.6); if (s > 0) q.lD.f = q.lU.f = lerp(q.lU.f, 1, s); },
    name(k) { const u = ease((k - 0.15) / 0.55); return ['scaleY(' + max(0.02, u).toFixed(3) + ')', k > 0.15 ? 1 : 0, u]; },
    fall: { T: 0.95, at: () => 0.95, wreck(q, id, o, t) { if (id === 'lU' || id === 'lD') q.f = lerp(q.f, 1, ease((t / 0.95 - 0.5) / 0.45)); },
      draw(g, f, t) {
        const k = clamp(t / 0.95, 0, 1); g.save(); g.translate(f.X, f.Y); lit(g, 1); if (t < 0.95) for (let i = 0; i < 9; i++) { const w = i * 0.7 + f.sd, l = f.R * (0.4 + 2.4 * k * (0.6 + 0.4 * sin(i * 5))); g.globalAlpha = (prn ? 1 : 0.75) * k; g.fillStyle = C(i % 3 ? '#ff8abb' : '#ffffff'); P(g, [0, 0, cos(w - 0.05) * l, sin(w - 0.05) * l, cos(w + 0.05) * l, sin(w + 0.05) * l]); g.closePath(); g.fill(); }
        if (t >= 0.85 && t < 1.35) { const u = (t - 0.85) / 0.5, l = f.R * 3.4 * (1 - u * u); g.globalAlpha = 1 - u; g.fillStyle = C('#ffe6f1'); g.beginPath(); g.ellipse(0, 0, l, 5 * (1 - u) + 1, 0, 0, TAU); g.fill(); } lit(g, 0); g.globalAlpha = 1; g.restore();
      },
      beats: [[0.1, (f) => pop(f, 0.4)], [0.45, (f) => pop(f, 0.45)], [0.95, (f) => boom(f, 0.8)]] } },

  // ---------------------------------------------------------------- the Veil
  // Tide Matron: three swells roll in from the edge, it rides in on the third; a wave runs round its skirt and a ring goes out
  b_matron: { c: '#ff7fc8', l: '#ffe6f6', n: [294, 349, 440], w: 'sine', off: [0.05, 0.45, 0], late: 0.15,
    swell(g, r, w, a, t, am) { const Q = []; for (let i = 0; i <= 30; i++) { const v = -HP * 1.04 + i / 30 * PI * 1.04, q = r + am * sin(v * 13 + t * 5); Q.push(cos(v) * q, sin(v) * q); } P(g, Q); ln(g, this.c, w, a, a > 0.55); },
    sign(g, s, n, t) {
      g.lineJoin = 'round'; for (let i = 0; i < 3; i++) { const u = (t * 2.2 / s.come - 0.10 - i * 0.55) / 1.45; if (u <= 0 || u >= 1) continue; const r = 14 + 168 * (1 - (1 - u) * (1 - u)); this.swell(g, r, 7.5 * (1 - u) + 2, 1.1 * (1 - u * u), t + i, 5); this.swell(g, r * 0.84, 2, 0.5 * (1 - u), t + i + 1, 4); }
      const Q = []; for (let i = 0; i <= 28; i++) { const y = (i / 28 - 0.5) * 330, f = 1 - abs(y) / 165; Q.push(3 + (5 + 7 * n) * f + 4 * f * sin(y * 0.09 + t * 5), y); } P(g, Q); ln(g, this.c, 2.4, 0.5 + 0.4 * n);
    },
    live(s, n, dt) { if ((s.q = (s.q || 0) + dt * (3 + 8 * n)) > 1) { s.q = 0; const u = rr(-1, 1) * 120; mote(s.ex - sin(s.a) * u, s.ey + cos(s.a) * u, s.a + PI + rr(-0.5, 0.5), rr(40, 110), rr(1.6, 3.2), this.l, rr(0.6, 1)); } },
    enter(s) { for (let i = 0; i < 2; i++) arc(s.X, s.Y, s.a + PI, 1.25, s.R * (0.9 + 0.2 * i), s.R * (2.2 + 0.7 * i), i ? this.c : this.l, 0.6 + 0.15 * i, 8 - 2 * i); },
    after(s, k) { if (once(s, 0, k, 0.78)) { ringOut(s, this.c, this.l, 0.85, 9); thump(240); snd(440, 0.5, 'sine', 0.045); } },
    pose(q, b, a, e, k) { for (let n = 0; n < 8; n++) { const u = (k - 0.10 - n * 0.065) / 0.36, z = lerp(0.42, 1, ease(u)) + 0.34 * bell((u - 0.2) / 1.1); q.f1[n].sy *= z; q.f2[n].sy *= z; } const d = bell((k - 0.62) / 0.5); q.be.sx *= 1 - 0.10 * d; q.be.sy *= 1 - 0.10 * d; q.co.sx *= 1 + 0.25 * d; q.co.sy *= 1 + 0.25 * d; b.r += 0.5 * (1 - ease(k / 0.9)); },
    type(i, n, k) { const u = (k - 0.10 - i * 0.045) / 0.5; return ['translateY(' + (u >= 1 ? 0 : 34 * (1 - ease(u * 1.3)) - 9 * bell((u - 0.5) / 0.5)).toFixed(1) + 'px)', ease(u * 2)]; }, name: (k) => ['', 1, out((k - 0.3) / 0.5)],
    fall: { T: 0.98, at: (id, o) => (id === 'f2' ? 0.10 + o * 0.045 : id === 'f1' ? 0.42 + o * 0.045 : 0.98),
      draw(g, f, t) { for (let i = 0; i < 3; i++) { const u = (t - i * 0.24) / 0.5; if (u > 0 && u < 1) { O(g, f.X, f.Y, f.R * 1.9 * (1 - u * u)); ln(g, i === 1 ? f.d.l : f.d.c, 1.6 + 3 * u, 0.15 + 0.55 * u); } } },
      beats: [[0.5, (f) => { pop(f, 0.5, 0, 0); snd(440, 0.15, 'sine', 0.04); }], [0.74, (f) => pop(f, 0.6, 0, 0)], [0.98, (f) => boom(f, 0.95)]] } },

  // Coral Tyrant: thorns grow in from the edge; it breaks through them, draws its own in, and shoots them all out
  b_tyrant: { c: '#ff6f91', l: '#ffe2d6', n: [165, 196, 220], w: 'sawtooth',
    begin(s) { s.th = []; for (let i = 0; i < 13; i++) { const u = i - 6; s.th.push({ y: u * 23 + rr(-6, 6), a: u * 0.055 + rr(-0.12, 0.12), l: (70 + rr(0, 68)) * (1 - abs(u) / 11), w: rr(6.5, 10.5), d: abs(u) * 0.055 + rr(0, 0.28), b: rr(-0.3, 0.3), n: rr(0.35, 0.6), m: i % 2 ? 1 : -1 }); } },
    thorn(g, h, q, o) {
      if (q < 3) return; const c = cos(h.a), z = sin(h.a), at = (u, v) => [-4 + c * u * q - z * (v + h.b * q * u * u), h.y + z * u * q + c * (v + h.b * q * u * u)], w = h.w * min(1, 0.4 + q / 90), A = at(0, -w), B2 = at(0.55, -w * 0.42), T = at(1, 0), D = at(0.55, w * 0.42), E = at(0, w);
      const n1 = at(h.n, h.m * w * 0.4), n2 = at(h.n + 0.13, h.m * (w * 0.4 + 15 * min(1, q / 80))), n3 = at(h.n + 0.14, h.m * w * 0.3); P(g, [n1[0], n1[1], n2[0], n2[1], n3[0], n3[1]]); g.closePath(); fl(g, '#8f2a48', 1); P(g, [A[0], A[1], B2[0], B2[1], T[0], T[1], D[0], D[1], E[0], E[1]]); if (o) { g.lineTo(-o - 6, h.y * 1.25 + w * 1.1); g.lineTo(-o - 6, h.y * 1.25 - w * 1.1); } g.closePath(); fl(g, '#8f2a48', 1); P(g, (o ? [-o - 6, h.y * 1.25 - w * 1.1] : []).concat([A[0], A[1], B2[0], B2[1], T[0], T[1]])); ln(g, this.c, 2, 0.95); gl(g, T[0], T[1], 9, this.l, 0.9);
    },
    sign(g, s, n) { g.lineJoin = 'round'; for (const h of s.th) { const u = (n - h.d * 1.1) / 0.34; if (u > 0) this.thorn(g, h, h.l * back(u) * (0.9 + 0.1 * n), s.gap); } },
    live(s, n) { for (let i = 0; i < 3; i++) if (once(s, 20 + i, n, 0.18 + i * 0.25)) { snd(300 + 60 * i, 0.05, 'sawtooth', 0.02); for (let j = 0; j < 4; j++) { const u = rr(-1, 1) * 110; chip(s.ex - sin(s.a) * u, s.ey + cos(s.a) * u, s.a + PI + rr(-0.6, 0.6), rr(40, 130), rr(2, 4), this.c, rr(0.4, 0.8)); } } },
    enter(s) { for (const h of s.th) for (let j = 0; j < 2; j++) chip(s.ex - sin(s.a) * h.y - cos(s.a) * h.l * 0.4, s.ey + cos(s.a) * h.y - sin(s.a) * h.l * 0.4, s.a + PI + rr(-0.9, 0.9), rr(90, 360), rr(4, 10), j ? this.c : '#b8405f', rr(0.6, 1.1)); thump(330); snd(120, 0.16, 'sawtooth', 0.05); },
    after(s, k) { if (once(s, 0, k, 0.82)) { thump(420); snd(262, 0.2, 'sawtooth', 0.05); for (let i = 0; i < 12; i++) { const a = (s.e.an ? s.e.an.rot : 0) - HP + i * TAU / 12 + TAU / 24; streak(s.X + cos(a) * s.R, s.Y + sin(a) * s.R, a, 560, 52, i % 2 ? this.c : this.l, 0.34, { lw: 4 }); } arc(s.X, s.Y, 0, PI, s.R * 0.9, s.R * 2.6, this.c, 0.5, 8); } },
    pose(q, b, a, e, k) { const i = ease(k / 0.4) * (k < 0.80 ? 1 : 0), x = k >= 0.80 ? 1 - ease((k - 0.84) / 0.55) : 0; for (let n = 0; n < 12; n++) q.th[n].y += 0.20 * i - 0.27 * x + (i ? 0.010 * sin(a.t * 60 + n) * ease((k - 0.45) / 0.3) : 0); for (const h of q.br) { const z = 1 - 0.10 * i + 0.14 * x; h.sx *= z; h.sy *= z; } q.ey.sx *= 1 + 0.2 * x; q.ey.sy *= 1 + 0.2 * x; b.sx *= 1 - 0.05 * i + 0.05 * x; b.sy *= 1 - 0.05 * i + 0.05 * x; },
    type(i, n, k) { const u = back((k - 0.08 - hash(i * 3.3) * 0.3) / 0.26); return ['scaleY(' + max(0.01, u).toFixed(3) + ')', u > 0 ? 1 : 0, '50% 100%']; }, name: (k) => ['', 1, out((k - 0.45) / 0.3)],
    fall: { T: 1.05, at: (id, o) => (id === 'th' ? 0.04 + o * 0.045 : id === 'br' ? 0.60 + o * 0.05 : id === 'ey' ? 1.12 : 1.05),
      beats: [[0.05, (f) => pop(f, 0.35, ...at(f, 0.2, -0.9))], [0.22, (f) => pop(f, 0.35, ...at(f, 0.9, 0))], [0.40, (f) => pop(f, 0.35, ...at(f, 0, 0.9))], [0.56, (f) => pop(f, 0.4, ...at(f, -0.9, 0))], [0.78, (f) => { pop(f, 0.7, 0, 0); thump(220); }], [1.05, (f) => { for (let i = 0; i < 18; i++) chip(f.X, f.Y, rr(0, TAU), rr(160, 560), rr(4, 11), i % 2 ? f.d.c : '#b8405f', rr(0.6, 1.2)); boom(f, 0.95); }]] } },

  // Volt Serpent: a spark runs once round the whole edge; the serpent comes in where it stops, and the charge runs down its body
  b_serpent: { c: '#ffd84a', l: '#fffbe6', n: [440, 554, 659], w: 'square', off: [0, 0.2, 0], late: 0.15,
    screen(g, s, n, t) {
      const per = 2 * (V.w + V.h), rim = (p) => { p = ((p % per) + per) % per; const m = 5; if (p < V.w) return [p, m]; p -= V.w; if (p < V.h) return [V.w - m, p]; p -= V.h; if (p < V.w) return [V.w - p, V.h - m]; p -= V.w; return [m, V.h - p]; };
      if (s.p0 == null) s.p0 = s.flat ? (sin(s.a) < 0 ? s.ex : V.w + V.h + (V.w - s.ex)) : cos(s.a) > 0 ? V.w + s.ey : 2 * V.w + V.h + (V.h - s.ey);
      const u = n * n * (1.6 - 0.6 * n), p = s.p0 - per * (1 - u), N = 15, hop = floor(t * 20), E = rim(p); g.lineJoin = 'bevel'; g.lineCap = 'round';
      for (const [w, a, k0] of [[2, 0.5, N], [3.6, 1, 8]]) { const Q = []; for (let i = k0; i >= 0; i--) { const z = rim(p - i * 13), j = i && i < k0 ? (hash(i + hop * 2.3) - 0.5) * 13 : 0; Q.push(z[0] + (z[0] < 6 || z[0] > V.w - 6 ? abs(j) * (z[0] < 6 ? 1 : -1) : j * 0.4), z[1] + (z[1] < 6 || z[1] > V.h - 6 ? abs(j) * (z[1] < 6 ? 1 : -1) : j * 0.4)); } P(g, Q); ln(g, this.c, w, a, 1); }
      gl(g, E[0], E[1], 52, this.c, 0.95); gl(g, E[0], E[1], 20, '#ffffff', 1); if (prn) { O(g, E[0], E[1], 8); fl(g, this.l, 1); } s.sp = E;
      const q = ease((n - 0.35) / 0.6); if (q > 0) { O(g, s.ex, s.ey, s.R * (1.5 - 0.4 * q), s.a + PI - 1.2 * q, s.a + PI + 1.2 * q); ln(g, this.c, 2.2, 0.75 * q); }
    },
    live(s, n, dt) { if (s.sp && (s.q = (s.q || 0) + dt * 34) > 1) { s.q = 0; streak(s.sp[0], s.sp[1], Math.atan2(V.h / 2 - s.sp[1], V.w / 2 - s.sp[0]) + rr(-1.2, 1.2), rr(50, 190), rr(6, 18), this.c, rr(0.15, 0.35), { lw: 1.8 }); } },
    enter(s) { arc(s.ex, s.ey, s.a + PI, 1.3, 10, s.R * 3, this.c, 0.5, 8); for (let i = 0; i < 12; i++) streak(s.ex, s.ey, s.a + PI + rr(-1.3, 1.3), rr(200, 520), rr(20, 60), i % 3 ? this.c : this.l, rr(0.2, 0.45)); thump(240); snd(659, 0.12, 'square', 0.035); },
    over(g, s, k) { const S = s.e.segs; if (!S || k > 1.5) return; const hop = floor(k * 22), m = (k - 0.15) * 9.5, Q = [s.X, s.Y]; for (let i = 0; i < S.length; i++) { const d = m - i; if (d < 0 || d > 5) continue; const x = sx(S[i].x), y = sy(S[i].y); gl(g, x, y, 34, this.c, 0.8 * (1 - d / 5)); Q.push(x + (hash(hop + i) - 0.5) * 26, y + (hash(hop + i * 2.7) - 0.5) * 26); } if (Q.length > 4 && k > 0.15) { P(g, Q); ln(g, this.c, 2.2, 0.9 * (1 - ease((k - 1) / 0.5)), 1); } },
    pose(q, b, a, e, k) { const m = bell((k - 0.1) / 1.2) * 0.9; q.jL.r -= 0.34 * m; q.jR.r += 0.34 * m; },
    type(i, n, k) { const u = (k - 0.15 - i * 0.05) / 0.12; return ['', u <= 0 ? 0 : 1, '', u > 0 && u < 2.2]; }, name: (k) => ['', 1, clamp((k - 0.15) / 0.65, 0, 1)],
    fall: { T: 1.0, at: () => 1.0, tail: 0.095, beats: [[1.0, (f) => boom(f, 0.9)]], part(f, i) { pop(f, 0.55, 0, 0); snd(880 - i * 40, 0.05, 'square', 0.025); } } },

  // Dread Manta: its shadow passes over the whole view, from the far side to where it will come in; one beat of its wings pushes the air before it
  b_dread: { c: '#4a8dff', l: '#dbe9ff', n: [147, 175, 131], w: 'sine', off: [0.1, 0.5, 0],
    wings(g, r, f) { g.beginPath(); g.moveTo(r * 0.62, 0); for (const d of [1, -1]) { const w = d * f; if (d > 0) { g.bezierCurveTo(r * 0.5, r * 0.25 * w, r * 0.30, r * 0.8 * w, -r * 0.16, r * 1.45 * w); g.bezierCurveTo(-r * 0.20, r * 0.85 * w, -r * 0.42, r * 0.45 * w, -r * 0.52, r * 0.16 * w); g.lineTo(-r * 1.25, r * 0.05 * w); } else { g.lineTo(-r * 0.52, r * 0.16 * w); g.bezierCurveTo(-r * 0.42, r * 0.45 * w, -r * 0.20, r * 0.85 * w, -r * 0.16, r * 1.45 * w); g.bezierCurveTo(r * 0.30, r * 0.8 * w, r * 0.5, r * 0.25 * w, r * 0.62, 0); } } g.closePath(); },
    sky(g, s, n, k) {
      if (k >= 0) return; const u = (n - 0.04) / 0.90; if (u <= 0 || u >= 1) return; const l = Math.hypot(V.w, V.h) * 0.5 + 240, c = cos(s.a), z = sin(s.a), t = s.t, x = lerp(V.w / 2 - c * l, s.ex + c * 60, ease(u) * 0.4 + u * 0.6), y = lerp(V.h / 2 - z * l, s.ey + z * 60, ease(u) * 0.4 + u * 0.6);
      g.save(); g.translate(x, y); g.rotate(s.a); this.wings(g, 168, 0.82 + 0.26 * cos(t * 4.4)); g.globalAlpha = prn ? 0.5 : 0.62; g.fillStyle = prn ? INK : '#01020a'; g.fill(); if (!prn) { g.globalAlpha = 0.5; g.strokeStyle = this.c; g.lineWidth = 2; g.stroke(); } g.globalAlpha = 1; g.restore();
    },
    sign(g, s, n, t) { g.lineCap = 'round'; for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { const u = ease((n - 0.28 - i * 0.12) / 0.4); if (u <= 0) continue; const y = d * (20 + i * 27), x = 14 + 8 * sin(t * 4.4 + i); g.beginPath(); g.moveTo(2, y * 0.75); g.bezierCurveTo(x + 42 * u, y * 0.8, x + 46 * u, y + d * 34 * u, x + 6 * u, y + d * 62 * u); ln(g, i ? this.c : this.l, 3.4 - i * 0.7, 0.9 * u, i === 0); } },
    enter(s) { for (let i = 0; i < 16; i++) { const u = rr(-1, 1) * s.R * 1.6; streak(s.ex - sin(s.a) * u, s.ey + cos(s.a) * u, s.a + PI + rr(-0.1, 0.1), rr(420, 860), rr(40, 110), i % 3 ? this.c : this.l, rr(0.3, 0.55), { lw: 2 }); } snd(98, 0.5, 'sine', 0.06); },
    after(s, k) { if (once(s, 0, k, 0.52)) { const a = s.a + PI; thump(380); for (let i = 0; i < 3; i++) arc(s.X, s.Y, a, 1.15, s.R * (0.9 + 0.25 * i), s.R * (2.6 + 0.9 * i), i ? this.c : this.l, 0.55 + 0.12 * i, 10 - 2.5 * i); for (let i = 0; i < 12; i++) dust(s.X + cos(a) * s.R * 0.6, s.Y + sin(a) * s.R * 0.6, a + rr(-1, 1), rr(120, 420), rr(5, 11), '#6f9ae0', rr(0.5, 0.9)); snd(82, 0.35, 'sine', 0.07); } },
    pose(q, b, a, e, k) { const u = ease(k / 0.34), v = ease((k - 0.40) / 0.16), w = ease((k - 0.75) / 0.6), f = lerp(lerp(lerp(1.06, 0.42, u), 1.20, v), q.wL.sx, w), r = lerp(lerp(lerp(-0.08, 0.36, u), -0.20, v), q.wL.r, w); q.wL.sx = q.wR.sx = f; q.wL.r = r; q.wR.r = -r; b.sy *= 1 + 0.08 * (v - w > 0 ? v - w : 0); },
    name(k, s) { const u = ease((k - 0.05) / 0.55), d = cos(s.a) >= 0 ? -1 : 1; return ['translateX(' + (d * 330 * (1 - u)).toFixed(1) + 'px) skewX(' + (14 * d * bell(u)).toFixed(1) + 'deg)', ease(u * 1.5), out((k - 0.45) / 0.35)]; },
    fall: { T: 1.05, at: () => 1.05, wreck(q, id, o, t) { const u = ease((t - 0.08) / 0.75); if (id === 'wL' || id === 'wR') { q.sx *= lerp(1, 0.30, u); q.r += (id === 'wL' ? 1 : -1) * 0.5 * u; } if (id === 'tL' || id === 'tR') q.r += (id === 'tL' ? 1 : -1) * 0.5 * u; }, body(b, t) { const u = ease(t / 1.05); b.sx *= 1 - 0.36 * u; b.sy *= 1 - 0.36 * u; b.r += 0.9 * u; },
      draw(g, f, t) { if (t < 1.05) { const u = t / 1.05; dark(g, f.X, f.Y, f.R * (0.7 + 1.1 * u), 0.62 * u); for (let i = 0; i < 2; i++) { const v = frac(t * 1.5 + i / 2); O(g, f.X, f.Y, f.R * 2.2 * (1 - v)); ln(g, f.d.c, 2, 0.5 * bell(v)); } } }, beats: [[0.1, () => snd(196, 0.5, 'sine', 0.04)], [0.5, () => snd(147, 0.5, 'sine', 0.04)], [1.05, (f) => boom(f, 0.85)]] } },

  // Brood Mother: five eggs drift in, she comes slowly behind them; her arms unfold one by one and the sacs swell
  b_brood: { c: '#ffb060', l: '#fff0d4', n: [220, 262, 247], w: 'triangle',
    egg(g, x, y, r, a, t) { const p = 1 + 0.07 * sin(t * 6.5); g.save(); g.translate(x, y); g.rotate(a); gl(g, 0, 0, r * 2.6, this.c, 0.55); g.beginPath(); g.ellipse(0, 0, r * 1.22 * p, r * 0.92 / p, 0, 0, TAU); fl(g, '#c9783a', prn ? 1 : 0.72); g.beginPath(); g.ellipse(r * 0.1, 0, r * 0.66, r * 0.46, 0.5 * sin(t * 2), 0, TAU); fl(g, '#37180a', 0.9, 1); g.beginPath(); g.arc(r * 0.34, -r * 0.1, r * 0.15, 0, TAU); fl(g, this.l, 1, 1); g.beginPath(); g.ellipse(0, 0, r * 1.22 * p, r * 0.92 / p, 0, 0, TAU); ln(g, this.c, 1.8, 0.95); g.beginPath(); g.ellipse(-r * 0.35, -r * 0.42, r * 0.34, r * 0.13, -0.35, 0, TAU); fl(g, '#ffffff', 0.75, 1); g.restore(); },
    spot(s, i, n, t) { const u = ease((n - i * 0.07) / 0.75), d = [0, 1, -1, 2, -2][i]; return [-24 - s.gap * (1 - u) + (52 + 34 * (i % 2 ? 1 : 0.35) + (i === 0 ? 44 : 0)) * u + 4 * sin(t * 2.3 + i * 2), d * 43 * (0.7 + 0.3 * u) + 5 * sin(t * 1.7 + i), 0.5 * sin(t * 1.3 + i * 1.7)]; },
    sign(g, s, n, t) { for (let i = 4; i >= 0; i--) { const q = this.spot(s, i, n, t); this.egg(g, q[0], q[1], 13 + (i === 0 ? 4 : 0), q[2], t + i); } },
    live(s, n) { for (let i = 0; i < 5; i++) if (once(s, 20 + i, n, 0.08 + i * 0.12)) snd(262 + i * 33, 0.07, 'triangle', 0.025); },
    over(g, s, k) { if (k < 1.1) { g.save(); g.translate(s.ex, s.ey); g.rotate(s.a + PI); for (let i = 4; i >= 0; i--) if (k < 0.45 + i * 0.12) { const q = this.spot(s, i, 1, s.come + k); this.egg(g, q[0] + 14 * k, q[1], (13 + (i === 0 ? 4 : 0)) * (1 + 0.35 * ease((k - 0.25 - i * 0.12) / 0.2)), q[2], s.come + k + i); } g.restore(); } },
    after(s, k) { for (let i = 0; i < 5; i++) if (once(s, i, k, 0.45 + i * 0.12)) { const q = this.spot(s, i, 1, s.come + k), A = s.a + PI, x = s.ex + cos(A) * (q[0] + 14 * k) - sin(A) * q[1], y = s.ey + sin(A) * (q[0] + 14 * k) + cos(A) * q[1]; arc(x, y, 0, PI, 8, 34, this.c, 0.35, 5); for (let j = 0; j < 4; j++) mote(x, y, rr(0, TAU), rr(50, 130), rr(2.4, 3.6), this.l, 0.7, { to: [s.X, s.Y] }); for (let j = 0; j < 4; j++) chip(x, y, rr(0, TAU), rr(60, 190), rr(2, 4.5), '#c9783a', rr(0.3, 0.6)); snd(520 + i * 45, 0.05, 'triangle', 0.025); } },
    pose(q, b, a, e, k) { for (let n = 0; n < 11; n++) { const u = ease((k - 0.12 - n * 0.075) / 0.34); q.ar[n].sy *= lerp(0.22, 1, u) + 0.16 * bell((k - 0.2 - n * 0.075) / 0.5); q.ar[n].sx *= lerp(0.7, 1, u); const z = 1 + 0.55 * bell((k - 0.95 - n * 0.035) / 0.42); q.sa[n].sx *= z; q.sa[n].sy *= z; } const z = 1 + 0.18 * bell((k - 0.9) / 0.6); q.co.sx *= z; q.co.sy *= z; },
    name(k) { const u = (k - 0.15) / 1.1; return ['scale(' + (u >= 1 ? 1 : 0.84 + 0.16 * ease(u * 1.6) + 0.11 * bell((u - 0.25) / 0.75)).toFixed(3) + ')', ease((k - 0.15) / 0.3), out((k - 0.5) / 0.5)]; },
    fall: { T: 1.1, at: (id, o) => (id === 'sa' ? 0.06 + o * 0.07 : id === 'ar' ? 0.34 + o * 0.06 : 1.1),
      beats: [].concat(...Array.from({ length: 11 }, (_, i) => [[0.06 + i * 0.07, (f) => { const p = at(f, sin(i * TAU / 11) * 0.75, -cos(i * TAU / 11) * 0.75), x = f.X + p[0] * f.R, y = f.Y + p[1] * f.R; for (let j = 0; j < 3; j++) mote(x, y, Math.atan2(p[1], p[0]) + rr(-0.8, 0.8), rr(70, 170), rr(2.6, 4.2), j ? f.d.l : f.d.c, rr(1, 1.7), { dr: 0.5 }); if (i % 3 === 0) { pop(f, 0.4, p[0], p[1]); snd(392 - i * 14, 0.08, 'triangle', 0.03); } }]]), [[1.1, (f) => boom(f, 0.95)]]) } },

  // Deep Lantern: the sky goes dim and one lamp comes on; the lamp drifts in first, the body fades in behind it, its three lights go on one after another
  b_lantern: { c: '#ffe28a', l: '#fffae6', n: [185, 175, 233], w: 'sine', late: 0.3,
    dim: (s, k) => (k < 0 ? 0.60 * ease(s.t / 0.9) : 0.60 * (1 - ease((k - 1.0) / 0.9))),
    sky(g, s, n, k) { const d = this.dim(s, k); if (d > 0.02) { g.globalAlpha = d; g.fillStyle = prn ? INK : '#01020a'; g.fillRect(0, 0, V.w, V.h); g.globalAlpha = 1; } },
    bulb(g, s, x, y, a, t) { const A = s.a + PI, o = 6 + s.gap; P(g, [s.ex - cos(A) * o, s.ey - sin(A) * o]); g.quadraticCurveTo((s.ex + x) / 2 + 12 * sin(t * 1.9) * sin(A), (s.ey + y) / 2 - 12 * sin(t * 1.9) * cos(A) + 10, x, y); ln(g, '#8a7a50', 2, 0.7); if (a > 0.05) { gl(g, x, y, 92 * (0.95 + 0.05 * sin(t * 9)), this.c, 0.85 * a); gl(g, x, y, 34, this.l, a); } O(g, x, y, 9); fl(g, a > 0.3 ? this.l : '#35302a', 1); O(g, x, y, 9); ln(g, this.c, 2, 0.4 + 0.6 * a); },
    spot(s, n, t) { const A = s.a + PI, x = 20 + 42 * ease(n), y = 9 * sin(t * 1.9); return [s.ex + cos(A) * x - sin(A) * y, s.ey + sin(A) * x + cos(A) * y]; },
    screen(g, s, n, t) { const u = t / s.come * 2.2, a = u < 0.5 ? 0 : u < 0.58 ? 0.8 : u < 0.72 ? 0.15 : u < 0.8 ? 1 : u < 0.88 ? 0.3 : 1, p = this.spot(s, n, t); this.bulb(g, s, p[0], p[1], a, t); },
    live(s, n, dt, t) { const u = t / s.come * 2.2; if (once(s, 20, u, 0.5)) snd(740, 0.05, 'square', 0.015); if (once(s, 21, u, 0.72)) snd(740, 0.05, 'square', 0.015); if (once(s, 22, u, 0.88)) snd(740, 0.3, 'sine', 0.025); },
    over(g, s, k) {
      const t = s.come + k, u = ease(k / 0.9), p = this.spot(s, 1, t); if (k < 0.95) this.bulb(g, s, lerp(p[0], s.X, 0.25 * u), lerp(p[1], s.Y, 0.25 * u), 1 - ease((k - 0.65) / 0.3), t); const a = s.e.an; if (!a || k > 2.2) return;
      const D = [[-0.30, 0.30], [0.30, 0.30], [0, 0.55]]; for (let i = 0; i < 3; i++) { const v = (k - 0.62 - i * 0.24) / 0.5; if (v <= 0) continue; const c = cos(a.rot), z = sin(a.rot), x = s.X + (c * D[i][0] - z * D[i][1]) * s.R, y = s.Y + (z * D[i][0] + c * D[i][1]) * s.R; gl(g, x, y, 40 + 30 * bell(v), this.c, 0.75 * (v < 1 ? 1 : 1 - ease((k - 1.6) / 0.6))); }
    },
    after(s, k) { for (let i = 0; i < 3; i++) if (once(s, i, k, 0.62 + i * 0.24)) { snd([494, 587, 740][i], 0.25, 'sine', 0.035); arc(s.X, s.Y, 0, PI, s.R * 0.4, s.R * (1.5 + 0.3 * i), this.c, 0.45, 4); } },
    fade: (k) => 0.04 + 0.96 * ease((k - 0.15) / 0.95),
    pose(q, b, a, e, k) { const on = (t) => (k < t ? 0.05 : 1); q.l1.a = on(0.62); q.l2.a = on(0.86); q.l3.a = on(1.10); const m = 0.75 * bell((k - 0.95) / 0.9); q.mw.sy += 0.50 * m; q.tu.y -= 0.13 * m; q.tl.y += 0.13 * m; },
    type(i, n, k) { const d = abs(i - (n - 1) / 2) / max(1, n / 2), u = ease((k - 0.30 - d * 0.42) / 0.3); return ['', u]; }, name: (k) => ['', 1, out((k - 0.70) / 0.4)],
    fall: { T: 1.15, at: () => 1.15, wreck(q, id, o, t) { const off = { l1: 0.12, l2: 0.36, l3: 0.60 }[id]; if (off != null && t > off) q.a = id === 'l3' && t > 0.95 ? 1 : 0.04; },
      sky(g, f, t) { const d = t < 1.15 ? 0.68 * ease(t / 0.6) : 0.68 * (1 - ease((t - 1.15) / 0.5)); if (d > 0.02) { g.globalAlpha = d; g.fillStyle = prn ? INK : '#01020a'; g.fillRect(0, 0, V.w, V.h); g.globalAlpha = 1; } },
      draw(g, f, t) { const D = [[-0.30, 0.30], [0.30, 0.30], [0, 0.55]], T = [0.12, 0.36, 0.60]; for (let i = 0; i < 3; i++) { const p = at(f, D[i][0], D[i][1]), on = t < T[i] ? 0.8 : i === 2 && t > 0.95 && t < 1.15 ? 1 : 0; if (on) gl(g, f.X + p[0] * f.R, f.Y + p[1] * f.R, i === 2 && t > 0.95 ? 40 + 320 * (t - 0.95) : 44, f.d.c, on); } },
      beats: [[0.12, () => snd(740, 0.1, 'sine', 0.035)], [0.36, () => snd(587, 0.1, 'sine', 0.035)], [0.60, () => snd(494, 0.14, 'sine', 0.035)], [0.95, () => snd(988, 0.2, 'sine', 0.035)], [1.15, (f) => boom(f, 0.95)]] } },

  // ---------------------------------------------------------------- finales of the Frontier
  // The Overlord: three gates open at the edge and two close again; out of the last one comes the crown, blade by blade
  u_overlord: { c: '#b56bff', l: '#ffe6b0', n: [147, 220, 294], w: 'sawtooth', late: 0.3,
    gate(g, y, o, k, t) {
      if (o <= 0.02) return; const rx = 10 + 30 * k, ry = (40 + 60 * k) * o; gl(g, 4, y, ry * 1.5, this.c, 0.45 * o); g.beginPath(); g.ellipse(0, y, rx, ry, 0, 0, TAU); fl(g, '#12061f', 0.95, 1); g.beginPath(); g.ellipse(0, y, rx * 0.66, ry * 0.72, 0, 0, TAU); ln(g, this.l, 1.5, 0.5 * o); g.beginPath(); g.ellipse(0, y, rx, ry, 0, 0, TAU); ln(g, this.c, 3.4, o, 1);
      for (let i = 0; i < 12; i++) { const w = i * TAU / 12 + t * 1.1, c = cos(w), z = sin(w); P(g, [c * (rx + 4), y + z * (ry + 4), c * (rx + 11), y + z * (ry + 11)]); ln(g, i % 3 ? this.c : this.l, 2.4, 0.85 * o); }
    },
    sky(g, s, n, k) { const t = k < 0 ? s.t : s.come + k; if (k >= 0) { if (k < 1.15) { g.save(); g.translate(s.ex, s.ey); g.rotate(s.a + PI); this.gate(g, 0, 1 - ease((k - 0.80) / 0.35), 1, t); g.restore(); } return; } g.save(); g.translate(s.ex, s.ey); g.rotate(s.a + PI); const sh = ease((n - 0.60) / 0.16); this.gate(g, -132, out((n - 0.02) / 0.2) * (1 - sh), 0, t); this.gate(g, 132, out((n - 0.14) / 0.2) * (1 - sh), 0, -t); this.gate(g, 0, out((n - 0.26) / 0.2), ease((n - 0.62) / 0.35), t); g.restore(); },
    cut(g, s) { if (s.k > 1.1) return false; g.beginPath(); g.rect(0, -3000, 6000, 6000); g.ellipse(0, 0, 36, 92, 0, 0, TAU); return true; },
    live(s, n) { for (let i = 0; i < 3; i++) if (once(s, 20 + i, n, 0.02 + i * 0.12)) snd([147, 196, 220][i], 0.22, 'sawtooth', 0.035); if (once(s, 23, n, 0.72)) { snd(98, 0.14, 'square', 0.04); for (const y of [-132, 132]) { const x = s.ex - sin(s.a + PI) * y, z = s.ey + cos(s.a + PI) * y; for (let i = 0; i < 9; i++) streak(x, z, s.a + PI + rr(-1.4, 1.4), rr(80, 260), rr(10, 30), this.c, rr(0.2, 0.4), { lw: 2 }); } thump(160); } },
    over(g, s, k) { const u = bell((k - 0.45) / 1.1); if (u > 0) for (let i = 0; i < 8; i++) { const w = (s.e.an ? s.e.an.rot : 0) - HP + i * TAU / 8; P(g, [s.X + cos(w) * s.R * 1.05, s.Y + sin(w) * s.R * 1.05, s.X + cos(w) * s.R * (1.1 + 0.9 * u), s.Y + sin(w) * s.R * (1.1 + 0.9 * u)]); ln(g, i % 2 ? this.c : this.l, 3, 0.75 * u, 1); } },
    after(s, k) { if (once(s, 0, k, 0.95)) { ringOut(s, this.c, this.l, 1, 10); thump(560); snd(73, 0.6, 'sawtooth', 0.06); snd(294, 0.5, 'sawtooth', 0.03); } },
    pose(q, b, a, e, k) { for (let n = 0; n < 8; n++) { const m = min(n, 8 - n), u = back((k - 0.22 - m * 0.10) / 0.34), v = back((k - 0.34 - m * 0.10) / 0.34); q.bl[n].y += 0.36 * (1 - u); q.bl[n].sx *= lerp(0.55, 1, clamp(u, 0, 1)); q.sp[n].y += 0.30 * (1 - v); } const h = back((k - 0.72) / 0.4), i = lerp(0.30, 1, back((k - 0.84) / 0.3)); q.ha.sx *= lerp(0.45, 1, h); q.ha.sy *= lerp(0.45, 1, h); q.ha.a *= clamp(h, 0, 1); q.ir.sx *= i; q.ir.sy *= i; },
    name(k) { const u = out((k - 0.50) / 0.35); return ['translateY(' + (26 * (1 - u)).toFixed(1) + 'px) scale(' + (0.9 + 0.1 * u).toFixed(3) + ')', u, out((k - 0.7) / 0.35)]; },
    fall: { T: 1.42, at: (id, o) => (id === 'bl' ? 0.10 + o * 0.11 : id === 'sp' ? 0.15 + o * 0.11 : id === 'ha' ? 1.05 : id === 'ir' ? 1.5 : 1.42),
      beats: [].concat(Array.from({ length: 8 }, (_, i) => [0.10 + i * 0.11, (f) => { pop(f, 0.45, ...at(f, sin(i * TAU / 8) * 0.8, -cos(i * TAU / 8) * 0.8)); snd(294 - i * 18, 0.07, 'sawtooth', 0.03); }]), [[1.05, (f) => { pop(f, 0.9, 0, 0); thump(260); }], [1.42, (f) => boom(f, 1.35)]]) } },

  // The Warden: bars of light close round the whole view and spring open where it comes in; its eight turrets turn to the ship as one
  u_warden: { c: '#3df0ff', l: '#effeff', n: [262, 262, 196], w: 'square', late: 0.2,
    screen(g, s, n, t, k) {
      const W = V.w, H2 = V.h, cx = s.ex, cy = s.ey - s.gap; g.lineCap = 'butt'; const Q = [[], []], open = k == null ? ease((n - 0.86) / 0.14) : 1, go = k == null ? 0 : ease((k - 0.25) / 0.6);
      const bar = (x, y, dx, dy, i, N) => { const d = Math.hypot(x - cx, y - cy), q = out((n * 1.5 - 0.62 * (1 - i / N)) / 0.24) * (1 - go); if (q <= 0.02) return; let l = 30 * q, sh = 0; if (d < s.R * 1.7) { const u = 1 - d / (s.R * 1.7); sh = open * 40 * (1 - 0.3 * u); l *= 1 - 0.75 * open * u; } const px = dx ? 0 : Math.sign(x - cx || 1) * sh, py = dx ? Math.sign(y - cy || 1) * sh : 0; (i % 4 ? Q[0] : Q[1]).push([x + px, y + py, x + px + dx * l, y + py + dy * l]); };
      const nx = Math.round(W / 26), ny = Math.round(H2 / 26); for (let i = 0; i < nx; i++) { const x = (i + 0.5) * W / nx; bar(x, 0, 0, 1, i, nx); bar(x, H2, 0, -1, nx - i, nx); } for (let i = 0; i < ny; i++) { const y = (i + 0.5) * H2 / ny; bar(0, y, 1, 0, ny - i, ny); bar(W, y, -1, 0, i, ny); }
      for (const j of [0, 1]) { if (!Q[j].length) continue; g.beginPath(); for (const q of Q[j]) { g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); } ln(g, j ? this.l : this.c, j ? 5 : 3.6, 0.8, j === 1); }
      if (k == null && open > 0) gl(g, s.ex, s.ey, s.R * 1.6 * open, this.c, 0.6 * open);
    },
    live(s, n) { for (let i = 0; i < 4; i++) if (once(s, 20 + i, n, 0.12 + i * 0.17)) { snd(196, 0.05, 'square', 0.03); thump(70); } if (once(s, 25, n, 0.86)) { snd(523, 0.1, 'square', 0.04); thump(200); } },
    over(g, s, k) { if (k < 0.9) this.screen(g, s, 1, s.come + k, k); if (k > 0.3 && k < 1.5) { const u = bell((k - 0.3) / 1.2), w = s.a + PI; for (let i = -1; i <= 1; i++) { const d = s.R * 1.1, x = s.X + cos(w + i * 0.35) * d, y = s.Y + sin(w + i * 0.35) * d, tx = V.w / 2, ty = V.h / 2; g.setLineDash([3, 9]); P(g, [x, y, lerp(x, tx, 0.72 * ease((k - 0.55) / 0.35)), lerp(y, ty, 0.72 * ease((k - 0.55) / 0.35))]); ln(g, this.c, 1.6, 0.8 * u); g.setLineDash([]); } } },
    after(s, k) { if (once(s, 0, k, 0.95)) { ringOut(s, this.c, this.l, 0.95, 9); thump(460); snd(110, 0.3, 'square', 0.05); } },
    pose(q, b, a, e, k) { const u = ease((k - 0.30) / 0.42); for (let n = 0; n < 8; n++) { const r = (hash(n * 4.1 + 2) - 0.5) * 3.4; q.tu[n].r = lerp(r, q.tu[n].r, u); q.ba[n].r = lerp(r, q.ba[n].r, u); const d = 0.11 * bell((k - 0.93) / 0.4); q.ba[n].x -= sin(q.ba[n].r) * d; q.ba[n].y += cos(q.ba[n].r) * d; } const z = lerp(0.5, 1, back((k - 0.72) / 0.35)); q.co.sx *= z; q.co.sy *= z; },
    name(k) { const u = ease((k - 0.45) / 0.3), h = bell((k - 0.75) / 0.18); return ['scale(' + (1 + 0.07 * h).toFixed(3) + ')', u, out((k - 0.55) / 0.3)]; }, bolts: (k) => ease((k - 0.35) / 0.38),
    fall: { T: 1.38, at: (id, o) => (id === 'ba' ? 0.08 + o * 0.12 : id === 'tu' ? 0.12 + o * 0.12 : 1.38),
      beats: [].concat(Array.from({ length: 8 }, (_, i) => [0.08 + i * 0.12, (f) => { pop(f, 0.5, ...at(f, sin(i * TAU / 8) * 0.85, -cos(i * TAU / 8) * 0.85)); snd(262 - i * 12, 0.05, 'square', 0.03); }]), [[1.38, (f) => boom(f, 1.35)]]) } },

  // The Colossus (the owner's word of 2027-01-01: show off the spinning). Its steps come first; the tips of its scythes cut in over the edge; it rolls in as a saw, brakes,
  // winds back, its heart lights up, and it whirls up again
  u_colossus: { c: '#ff8a5b', l: '#fff0d8', n: [65, 62, 55], w: 'sawtooth', early: 1,
    begin(s) { s.at = -9; s.st = 0; s.next = 0.3; s.w = 0; },
    sign(g, s, n, t) {
      const w = s.R * (0.9 + 0.7 * n); dark(g, -w * 0.35, 0, w * 1.6, 0.55 + 0.35 * n); g.lineCap = 'butt';
      const cx = -s.R * (1.55 - 0.95 * n), Rr = s.R * 1.35; for (let i = 0; i < 4; i++) { const a1 = s.w + i * HP, sp = 0.55 + 0.5 * n; for (let j = 0; j < 3; j++) { O(g, cx, 0, Rr - j * 9, a1 - sp * (1 - j * 0.2), a1); ln(g, j ? this.c : this.l, (5 - 1.3 * j) * (0.6 + 0.4 * n), (0.95 - 0.25 * j) * (0.35 + 0.65 * n), j === 0); } const x = cx + cos(a1) * Rr, y = sin(a1) * Rr; if (x > -8) gl(g, x, y, 26 + 20 * n, this.l, 0.5 + 0.5 * n); }
      O(g, cx, 0, s.R * 1.72, -0.95, 0.95); ln(g, this.c, 1.6, 0.25 + 0.3 * n);
    },
    live(s, n, dt, t) {
      s.w += dt * (1.5 + 12 * n * n);
      if (t >= s.next && n < 0.93) { s.st++; s.at = t; s.next = t + 0.92 - 0.32 * n; thump(260 + 420 * n); snd(52, 0.22, 'sine', 0.05 + 0.04 * n); const c = cos(s.a), z = sin(s.a); for (let i = 0; i < 7 + 9 * n; i++) { const u = rr(-1, 1) * (70 + 60 * n), b = s.a + PI + rr(-0.6, 0.6), v = rr(40, 190); if (i % 3) dust(s.ex - z * u, s.ey + c * u, b, v, rr(5, 14), '#8d7a70', rr(0.6, 1.1)); else rock(s.ex - z * u, s.ey + c * u, b, v * 1.5, rr(2, 6), '#ff9a6a', rr(0.7, 1.2)); } }
      if (n > 0.4 && (s.q = (s.q || 0) + dt * 46 * (n - 0.3)) > 1) { s.q = 0; const A = s.a + PI, d = rr(-0.8, 0.8), Rr = s.R * 1.35, x = -s.R * (1.55 - 0.95 * n) + cos(d) * Rr, y = sin(d) * Rr; if (x > 0) streak(s.ex + cos(A) * x - sin(A) * y, s.ey + sin(A) * x + cos(A) * y, A + d + HP + rr(-0.2, 0.2), rr(160, 420), rr(14, 40), dice() < 0.4 ? this.l : this.c, rr(0.2, 0.42), { lw: 2.2 }); }
    },
    enter(s) { thump(520); snd(90, 0.5, 'sawtooth', 0.05); },
    after(s, k, dt) {
      if (k < 0.55 && (s.q = (s.q || 0) + dt * 90) > 1) { s.q = 0; for (let i = 0; i < 2; i++) { const d = rr(0, TAU); streak(s.X + cos(d) * s.R * 0.98, s.Y + sin(d) * s.R * 0.98, d + HP, rr(300, 700), rr(30, 80), i ? this.c : this.l, rr(0.18, 0.4), { lw: 3 }); } }      // sparks along the tangent
      if (once(s, 0, k, 0.50)) { thump(900); snd(46, 0.45, 'sine', 0.09); for (let i = 0; i < 20; i++) { const b = s.a + PI + rr(-1.2, 1.2); dust(s.X + cos(b) * s.R * 0.8, s.Y + sin(b) * s.R * 0.8, b, rr(80, 420), rr(8, 20), '#8d7a70', rr(0.6, 1.2)); } }
      if (once(s, 1, k, 0.80)) snd(196, 0.35, 'sawtooth', 0.03);
      if (once(s, 2, k, 1.16)) { ringOut(s, this.c, this.l, 1.15, 11); thump(520); snd(61, 0.7, 'sawtooth', 0.07); for (let i = 0; i < 24; i++) { const d = i * TAU / 24; streak(s.X + cos(d) * s.R, s.Y + sin(d) * s.R, d + 1.15, rr(420, 760), rr(40, 90), i % 3 ? this.c : this.l, rr(0.3, 0.5), { lw: 3 }); } }
    },
    over(g, s, k) {
      const sp = k < 0.5 ? 1 : k > 1.1 ? 1 - ease((k - 1.35) / 0.5) : 0, a = s.e.an; if (sp > 0.03 && a) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const w = a.rot - HP + a.k1 + i * HP + 0.3; O(g, s.X, s.Y, s.R * (1.02 - 0.16 * j), w - 0.95 * sp, w); ln(g, j ? this.c : this.l, 5 - 2 * j, 0.7 * sp, j === 0); }
      const h = bell((k - 0.62) / 0.9); if (h > 0) { gl(g, s.X, s.Y, s.R * (0.5 + 1.1 * h), '#ffb27a', 0.95 * h); gl(g, s.X, s.Y, s.R * (0.25 + 0.4 * h), '#fff4e0', h); }
    },
    pose(q, b, a, e, k) { if (k < 0.46) a.k2 = 17; else if (k < 0.60) a.k2 = 17 * (1 - ease((k - 0.46) / 0.14)); else if (k < 1.12) a.k2 = -2.6 * ease((k - 0.66) / 0.2); else if (k < 1.55) a.k2 = 18; const u = ease((k - 0.66) / 0.4) * (k < 1.12 ? 1 : 1 - ease((k - 1.12) / 0.3)), w = bell((k - 1.1) / 0.5); for (const h of q.ho) { h.sx *= 1 - 0.10 * u + 0.10 * w; h.sy *= 1 - 0.10 * u + 0.10 * w; } q.co.sx *= 1 + 0.35 * u; q.co.sy *= 1 + 0.35 * u; if (k > 0.46 && k < 0.75) { const v = bell((k - 0.46) / 0.29); b.sx *= 1 + 0.05 * v; b.sy *= 1 - 0.07 * v; } },
    name(k) { const u = out((k - 1.10) / 0.22); return ['scale(' + (1.8 - 0.8 * u).toFixed(3) + ') rotate(' + (-200 * (1 - u)).toFixed(1) + 'deg)', u, out((k - 1.28) / 0.25)]; }, late: 1.1,
    fall: { T: 1.5, at: (id, o) => (id === 'ho' ? 0.14 + o * 0.24 : 1.5),
      draw(g, f, t) { if (t < 1.5) { const k = clamp((t - 0.3) / 1.2, 0, 1); if (k > 0) { g.save(); g.translate(f.X, f.Y); lit(g, 1); for (let i = 0; i < 7; i++) { const w = i * TAU / 7 + f.sd + 0.35 * t, l = f.R * (0.7 + 3.4 * k * k), b = 0.035 + 0.05 * k; g.globalAlpha = prn ? 1 : 0.25 + 0.6 * k; g.fillStyle = C(i % 2 ? '#ffb27a' : '#fff4e0'); P(g, [0, 0, cos(w - b) * l, sin(w - b) * l, cos(w + b) * l, sin(w + b) * l]); g.closePath(); g.fill(); } lit(g, 0); g.globalAlpha = 1; g.restore(); } } },
      beats: [].concat(Array.from({ length: 4 }, (_, i) => [0.14 + i * 0.24, (f) => { const p = at(f, sin(i * HP), -cos(i * HP)), w = Math.atan2(p[1], p[0]); pop(f, 0.8, p[0] * 0.7, p[1] * 0.7); thump(240 + 60 * i); snd(110 - 9 * i, 0.16, 'sawtooth', 0.05); for (let j = 0; j < 7; j++) streak(f.X + p[0] * f.R * 0.8, f.Y + p[1] * f.R * 0.8, w + HP + rr(-0.5, 0.5), rr(300, 700), rr(40, 110), j % 2 ? f.d.c : f.d.l, rr(0.3, 0.6), { lw: 3.4 }); }]),
        [[1.5, (f) => { for (let i = 0; i < 34; i++) { const w = rr(0, TAU), v = rr(120, 620); if (i % 2) dust(f.X + cos(w) * f.R * 0.5, f.Y + sin(w) * f.R * 0.5, w, v, rr(10, 26), '#a08a7c', rr(0.9, 1.7)); else rock(f.X, f.Y, w, v * 1.2, rr(5, 15), '#ff9a6a', rr(0.9, 1.6)); } boom(f, 1.5); }]]) } },

  // The Leech: veins grow out of the edge and pulse; it slides in by fits, spreads its arms, and small lights are drawn into its mouth
  u_leech: { c: '#34e07a', l: '#dcffe8', n: [123, 117, 110], w: 'sine', off: [0.15, 1.05, 1], late: 0.5,
    begin(s) { s.ve = []; const grow = (x, y, a, w, n, d) => { const p = [x, y, w]; for (let i = 0; i < n; i++) { a += rr(-0.38, 0.38); const l = rr(11, 19); x += cos(a) * l; y += sin(a) * l; p.push(x, y, w * (1 - (i + 1) / (n + 0.4))); if (w > 3 && i > 0 && dice() < 0.42) grow(x, y, a + (dice() < 0.5 ? -1 : 1) * rr(0.5, 1), w * 0.55, max(3, (n - i) * 0.6 | 0), d + (i + 1) / n * 0.5); } s.ve.push({ p, d, n: n + 1 }); }; for (const a of [-1.38, -0.95, -0.45, 0.05, 0.5, 0.98, 1.4]) grow(-4, a * 16, a, 6.4 - abs(a) * 1.2, 7 + (abs(a) > 1.2 ? 3 : 0), 0); if (s.gap > 4) for (const v of s.ve) if (v.d === 0) { v.p = [-s.gap - 6, v.p[1] * 2.1, v.p[2] * 1.9, -s.gap * 0.55, v.p[1] * 1.3, v.p[2] * 1.45].concat(v.p); v.n += 2; } },
    sign(g, s, n, t) {
      for (const v of s.ve) { const q = clamp((n * 1.7 - v.d) / 0.95, 0, 1) * (v.n - 1); if (q < 0.25) continue; const m = floor(q), u = q - m, p = v.p.slice(0, (m + 1) * 3); if (m < v.n - 1) { const i = m * 3; p.push(lerp(v.p[i], v.p[i + 3], u), lerp(v.p[i + 1], v.p[i + 4], u), 0.4); } limb(g, p); fl(g, prn ? '#0f7a48' : '#0c5a33', 1); const Q = []; for (let i = 0; i < p.length; i += 3) Q.push(p[i], p[i + 1]); P(g, Q); ln(g, this.c, 1.6, 0.9); if (v.d === 0) for (let j = 0; j < 2; j++) { const w = (1 - frac(t * 0.75 + j / 2 + v.p[4] * 0.02)) * (Q.length / 2 - 1), i = min(Q.length / 2 - 2, floor(w)), f = w - i; if (i >= 0) { const x = lerp(Q[i * 2], Q[i * 2 + 2], f), y = lerp(Q[i * 2 + 1], Q[i * 2 + 3], f); gl(g, x, y, 15, this.c, 0.9); O(g, x, y, 2.6); fl(g, this.l, 1); } } }
    },
    live(s, n, dt, t) { if (t >= (s.next || 0.25)) { s.next = t + 0.62 - 0.2 * n; snd(65, 0.1, 'sine', 0.06); } },
    after(s, k, dt) { if (k > 0.35 && k < 1.5 && (s.q = (s.q || 0) + dt * 26) > 1) { s.q = 0; const a = rr(0, TAU), d = s.R * rr(2, 3); mote(s.X + cos(a) * d, s.Y + sin(a) * d, a + 1.5, 60, rr(2.4, 4), dice() < 0.5 ? this.c : this.l, 0.75, { to: [s.X, s.Y] }); } for (const [i, t] of [[0, 0.02], [1, 0.62]]) if (once(s, i, k, t)) { thump(200); snd(82, 0.3, 'sine', 0.06); for (let j = 0; j < 9; j++) { const u = rr(-1, 1) * s.R; dust(s.X - sin(s.a) * u + cos(s.a) * s.R * 0.6, s.Y + cos(s.a) * u + sin(s.a) * s.R * 0.6, s.a + rr(-0.6, 0.6), rr(40, 150), rr(4, 9), '#2c8a55', rr(0.5, 0.9)); } } if (once(s, 2, k, 1.2)) { arc(s.X, s.Y, 0, PI, s.R * 0.7, s.R * 2.5, this.c, 0.55, 9); snd(104, 0.5, 'sawtooth', 0.045); thump(300); } },
    pose(q, b, a, e, k) { const sl = (t) => bell((k - t) / 0.3), z = 0.14 * (sl(0) + sl(0.6)); b.sx *= 1 - z * 0.7; b.sy *= 1 + z; for (let n = 0; n < 5; n++) { const u = ease((k - 0.25 - n * 0.09) / 0.4); q.te[n].sy *= lerp(0.38, 1, u) + 0.24 * bell((k - 0.55 - n * 0.09) / 0.6); q.te[n].f += 0.5 * (1 - u); } const m = 0.45 * bell((k - 0.85) / 0.9); q.mw.sx *= 1 + m; q.mw.sy *= 1 + m; a.k1 += a.dt * 7 * bell((k - 0.6) / 1.1); },
    type(i, n, k) { const u = clamp((k - 0.45 - hash(i * 2.9) * 0.4) / 0.4, 0, 1), y = u < 0.7 ? -42 * (1 - (u / 0.7) * (u / 0.7)) : -7 * bell((u - 0.7) / 0.3); return ['translateY(' + y.toFixed(1) + 'px) scaleY(' + (u < 0.7 ? 1.25 : 1 + 0.12 * bell((u - 0.7) / 0.3)).toFixed(3) + ')', ease(u * 2.5)]; }, name: (k) => ['', 1, out((k - 0.9) / 0.3)],
    fall: { T: 1.45, pale: 0.72, at: (id, o) => (id === 'te' ? 0.30 + o * 0.17 : 1.45),
      beats: [].concat(Array.from({ length: 5 }, (_, i) => [0.30 + i * 0.17, (f) => { const p = at(f, sin(i * TAU / 5) * 0.8, -cos(i * TAU / 5) * 0.8); snd(110 - 7 * i, 0.14, 'sine', 0.055); for (let j = 0; j < 7; j++) dust(f.X + p[0] * f.R, f.Y + p[1] * f.R, rr(0, TAU), rr(20, 120), rr(5, 12), '#8fa398', rr(0.6, 1.2)); }]), [[1.45, (f) => { for (let i = 0; i < 44; i++) { const w = rr(0, TAU); dust(f.X + cos(w) * f.R * rr(0, 0.8), f.Y + sin(w) * f.R * rr(0, 0.8), w, rr(40, 330), rr(7, 20), i % 3 ? '#93a89b' : '#5f7f6c', rr(0.9, 1.8)); } boom(f, 1.0, 49); }]]) } },

  // ---------------------------------------------------------------- finales of the Veil
  // The Leviathan: its back passes under the view twice, far below; it rises where the back went out
  v_leviathan: { c: '#ff5ad0', l: '#ffe0f6', n: [73, 69, 87], w: 'sine', late: 0.7,
    hump(g, x0, y0, x1, y1, u, t) {                  // a long back on its way from one point to the other
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, N = 17, len = 560, hd = -60 + (l + len + 120) * u, p = []; for (let i = 0; i < N; i++) { const d = hd - i * len / N, s = sin(d * 0.011 + t * 0.8) * 30, k = i / (N - 1); p.push(x0 + ux * d - uy * s, y0 + uy * d + ux * s, (i === 0 ? 11 : 30 * Math.pow(1 - k, 0.55) + 2)); }
      limb(g, p); g.globalAlpha = prn ? 0.55 : 0.74; g.fillStyle = prn ? INK : '#0a0214'; g.fill(); g.globalAlpha = prn ? 0.9 : 0.55; g.strokeStyle = C(this.c); g.lineWidth = prn ? 2.4 : 1.8; g.stroke(); g.globalAlpha = prn ? 0.9 : 0.75; g.fillStyle = C(this.c); for (let i = 1; i < N - 2; i++) { const j = i * 3, a = Math.atan2(p[j + 1] - p[j + 4], p[j] - p[j + 3]), r = p[j + 2] * 0.42, c = cos(a), z = sin(a); P(g, [p[j] + c * r, p[j + 1] + z * r, p[j] - c * r * 1.3 - z * r * 0.55, p[j + 1] - z * r * 1.3 + c * r * 0.55, p[j] - c * r * 0.6, p[j + 1] - z * r * 0.6, p[j] - c * r * 1.3 + z * r * 0.55, p[j + 1] - z * r * 1.3 - c * r * 0.55]); g.closePath(); g.fill(); } g.globalAlpha = 1;
    },
    sky(g, s, n, k) { if (k >= 0) return; const W = V.w, H2 = V.h, c = cos(s.a), z = sin(s.a), l = Math.hypot(W, H2) * 0.5; const ox = z, oy = -c; if (n < 0.55) this.hump(g, W / 2 + c * l * 0.55 + ox * l, H2 / 2 + z * l * 0.55 + oy * l, W / 2 - c * l * 0.35 - ox * l, H2 / 2 - z * l * 0.35 - oy * l, n / 0.55, s.t); if (n > 0.42) this.hump(g, W / 2 - c * l * 0.9 + ox * l * 0.5, H2 / 2 - z * l * 0.9 + oy * l * 0.5, s.ex + c * 20, s.ey + z * 20, (n - 0.42) / 0.62, s.t + 2); },
    sign(g, s, n, t) { for (let i = 0; i < 3; i++) { const u = frac(t * 0.8 + i / 3), a = (0.25 + 0.75 * n) * bell(u); O(g, -8, 0, 22 + (58 + 50 * n) * u, -1.3, 1.3); ln(g, i === 1 ? this.l : this.c, 3.4 - 1.8 * u, a); } for (const d of [-1, 1]) { const q = ease((n - 0.5) / 0.45); if (q > 0) { g.beginPath(); g.moveTo(-4, d * 84 * q); g.quadraticCurveTo(44 * q, d * 76 * q, 62 * q, d * 20 * q); ln(g, this.c, 5, 0.9 * q, 1); } } },
    live(s, n, dt) { for (let i = 0; i < 2; i++) if (once(s, 20 + i, n, 0.1 + i * 0.42)) snd(49, 0.9, 'sine', 0.07); if (n > 0.55 && (s.q = (s.q || 0) + dt * 16) > 1) { s.q = 0; const u = rr(-1, 1) * 80; mote(s.ex - sin(s.a) * u, s.ey + cos(s.a) * u, s.a + PI + rr(-0.5, 0.5), rr(60, 170), rr(2, 4), dice() < 0.5 ? this.c : this.l, rr(0.5, 0.9)); } },
    enter(s) { for (let i = 0; i < 3; i++) arc(s.ex, s.ey, s.a + PI, 1.35, 14, s.R * (2.6 + 1.1 * i), i ? this.c : this.l, 0.6 + 0.15 * i, 10 - 2.5 * i); for (let i = 0; i < 20; i++) mote(s.ex, s.ey, s.a + PI + rr(-1.3, 1.3), rr(120, 420), rr(2.4, 5), i % 2 ? this.c : this.l, rr(0.5, 1)); thump(620); snd(55, 0.8, 'sawtooth', 0.06); },
    over(g, s, k) { const S = s.e.segs; if (!S || k > 2) return; const m = (k - 0.3) * 10; for (let i = 0; i < S.length; i++) { const d = m - i; if (d > 0 && d < 4) gl(g, sx(S[i].x), sy(S[i].y), 46, this.c, 0.7 * (1 - d / 4)); } },
    after(s, k) { if (once(s, 0, k, 0.95)) { thump(420); snd(82, 0.7, 'sawtooth', 0.05); arc(s.X, s.Y, s.e.hd || 0, 0.9, s.R * 0.8, s.R * 3.4, this.l, 0.5, 9); arc(s.X, s.Y, s.e.hd || 0, 0.8, s.R * 0.7, s.R * 4.4, this.c, 0.65, 7); } },
    pose(q, b, a, e, k) { const m = bell((k - 0.45) / 1.3); q.mL.r -= 0.42 * m; q.mR.r += 0.42 * m; const o = 0.5 * bell(k / 0.8); q.sL0.r += o; q.sL1.r += o; q.sR0.r -= o; q.sR1.r -= o; },
    type(i, n, k) { const u = (k - 0.15 - i * 0.055) / 0.6; return ['translate(' + (u >= 1 ? 0 : 120 * (1 - ease(u))).toFixed(1) + 'px,' + (u >= 1 ? 0 : 17 * sin(u * 8) * (1 - ease(u))).toFixed(1) + 'px)', ease(u * 2.2)]; }, name: (k) => ['', 1, clamp((k - 0.3) / 1.1, 0, 1)], wide: 1,
    fall: { T: 1.72, at: () => 1.72, tail: 0.11, beats: [[1.72, (f) => boom(f, 1.35)]], part(f, i) { pop(f, 0.8, 0, 0); thump(90); snd(165 - i * 6, 0.1, 'sawtooth', 0.03); } } },

  // The Kraken: arms reach in over the edge and feel for a hold; the body is drawn in after them in two pulls, the arms spread and the beak opens
  v_kraken: { c: '#b06bff', l: '#f0e2ff', n: [87, 82, 98], w: 'sawtooth', late: 0.4,
    arm(g, y0, q, d, t, i, o) { if (q < 0.03) return; const N = 12, p = [-16, y0 * 1.12, 15], L = () => limb(g, o > 1 ? [-o - 24, y0 * 1.3, 21].concat(p) : p); let x = -16, y = y0 * 1.12, a = -d * 0.16; for (let j = 1; j <= N; j++) { const k = j / N; a += (d * (0.05 + 0.030 * sin(t * 2.1 + i)) + (k > 0.55 ? -d * 0.30 * (k - 0.45) * 2 : 0)) * 1.0; x += cos(a) * 17 * q; y += sin(a) * 17 * q; p.push(x, y, 15 * (1 - 0.86 * k)); } L(); fl(g, '#4d2683', 1); const Q = []; for (let j = 0; j <= N; j++) Q.push(p[j * 3], p[j * 3 + 1]); L(); ln(g, this.c, 2, 0.85); for (let j = 2; j < N - 1; j++) { const w = p[j * 3 + 2], ax = Q[j * 2 + 2] - Q[j * 2 - 2], ay = Q[j * 2 + 3] - Q[j * 2 - 1], l = Math.hypot(ax, ay) || 1; O(g, Q[j * 2] + ay / l * w * 0.45 * d, Q[j * 2 + 1] - ax / l * w * 0.45 * d, max(0.9, w * 0.27)); fl(g, this.l, 0.9, 1); } },
    sign(g, s, n, t) { g.lineJoin = 'round'; const D = [[-58, 1], [58, -1], [-126, 1], [126, -1]]; D.forEach((h, i) => this.arm(g, h[0], out((n - 0.05 - i * 0.13) / 0.5) * (i < 2 ? 0.82 : 0.95), h[1], t, i, s.gap)); },
    live(s, n) { for (let i = 0; i < 4; i++) if (once(s, 20 + i, n, 0.2 + i * 0.13)) { snd(98 - i * 5, 0.12, 'sawtooth', 0.035); thump(120); const y = [-58, 58, -126, 126][i]; for (let j = 0; j < 5; j++) dust(s.ex - sin(s.a + PI) * y, s.ey + cos(s.a + PI) * y, s.a + PI + rr(-0.8, 0.8), rr(40, 150), rr(4, 9), '#7a55a8', rr(0.4, 0.8)); } },
    over(g, s, k) { if (k < 1.0) { g.save(); g.translate(s.ex, s.ey); g.rotate(s.a + PI); g.lineJoin = 'round'; const D = [[-58, 1], [58, -1], [-126, 1], [126, -1]]; D.forEach((h, i) => this.arm(g, h[0], (i < 2 ? 0.82 : 0.95) * (1 - ease((k - 0.28 - (i >> 1) * 0.22) / 0.34)), h[1], s.come + k * 2.2, i, s.gap * (1 - ease((k - 0.28 - (i >> 1) * 0.22) / 0.34)))); g.restore(); } },
    after(s, k) { for (const [i, t] of [[0, 0.02], [1, 0.60]]) if (once(s, i, k, t)) { thump(300 + 120 * i); snd(65, 0.25, 'sawtooth', 0.055); arc(s.X, s.Y, s.a + PI, 1.2, s.R * 0.9, s.R * 2, this.c, 0.45, 7); } if (once(s, 2, k, 1.18)) { ringOut(s, this.c, this.l, 1, 10); thump(480); snd(52, 0.7, 'sawtooth', 0.07); } },
    pose(q, b, a, e, k) { const pl = (t) => bell((k - t) / 0.34), w = 0.12 * (pl(0.04) + pl(0.6)); b.sx *= 1 - 0.7 * w; b.sy *= 1 + w; const s = ease((k - 0.75) / 0.4), d = bell((k - 1.05) / 0.6); for (let n = 0; n < 8; n++) { q.a1[n].sy *= lerp(0.62, 1, s) + 0.24 * d; q.a1[n].f -= 0.5 * d; q.a2[n].sy *= lerp(0.5, 1, s) + 0.20 * d; q.a2[n].f -= 0.4 * d; } for (const h of q.bk) h.y -= 0.13 * d; q.mo.sx *= 1 + 0.45 * d; q.mo.sy *= 1 + 0.45 * d; },
    name(k) { const u = (k - 0.55) / 0.5, v = ease(u); return ['scaleX(' + (u >= 1 ? 1 : lerp(1.45, 1, v) - 0.14 * bell((u - 0.45) / 0.55)).toFixed(3) + ')', ease(u * 2), out((k - 0.85) / 0.3)]; },
    fall: { T: 1.5, at: (id, o) => (id === 'a1' ? 0.10 + o * 0.13 : id === 'a2' ? 0.18 + o * 0.13 : 1.5),
      beats: [].concat(Array.from({ length: 8 }, (_, i) => [0.10 + i * 0.13, (f) => { const p = at(f, sin(i * TAU / 8) * 0.9, -cos(i * TAU / 8) * 0.9); pop(f, 0.45, p[0], p[1]); snd(98 - i * 5, 0.12, 'sawtooth', 0.04); thump(110); }]), [[1.24, (f) => { pop(f, 1, 0, 0); thump(260); }], [1.5, (f) => boom(f, 1.4)]]) } },

  // The Abyss Queen: a curtain of small lights is let down along the edge; it parts, and her petals open in two rows
  v_queen: { c: '#c77bff', l: '#fff0ff', n: [330, 392, 494], w: 'sine', late: 0.7,
    curtain(g, s, n, t, o) {
      const N = 6; g.lineCap = 'butt'; for (let i = -N; i <= N; i++) { const u = ease((n * 1.45 - (1 - abs(i) / N) * 0.62) / 0.5) * (1 - 0.75 * ease(o * 1.1 - 0.1)); if (u <= 0.02) continue; const y = i * 21 + (i < 0 ? -1 : 1) * 96 * ease(o) * (i ? 1 : 0.6), sw = 5 * sin(t * 1.6 + i * 0.8) * u, D = (96 - abs(i) * 4.5) * u, a = 1 - ease((o - 0.55) / 0.45); g.beginPath(); g.moveTo(-3 - s.gap, y); g.lineTo(-3, y); g.quadraticCurveTo(D * 0.5, y + sw * 0.4, D, y + sw); ln(g, this.c, 1, 0.5 * a); for (let j = 1; j <= 5; j++) { const k = j / 5, x = D * k, yy = y + sw * k * k, tw = 0.55 + 0.45 * sin(t * 5.5 + i * 1.9 + j * 2.3), c = (i + j + 20) % 3 ? this.c : this.l; if (prn) { O(g, x, yy, (j === 5 ? 4.4 : 3) * a); fl(g, c, a > 0.1 ? 1 : 0); } else { gl(g, x, yy, (j === 5 ? 15 : 10), c, tw * a); O(g, x, yy, j === 5 ? 2.5 : 1.7); fl(g, '#ffffff', tw * a); } } }
    },
    sign(g, s, n, t) { this.curtain(g, s, n, t, 0); },
    live(s, n) { for (let i = 0; i < 6; i++) if (once(s, 20 + i, n, 0.05 + i * 0.12)) snd([330, 370, 415, 494, 554, 659][i], 0.16, 'sine', 0.022); },
    over(g, s, k) { if (k < 1.0) { g.save(); g.translate(s.ex, s.ey); g.rotate(s.a + PI); this.curtain(g, s, 1, s.come + k, k / 1.0); g.restore(); } const u = bell((k - 0.9) / 0.9); if (u > 0) { gl(g, s.X, s.Y, s.R * (0.4 + 0.9 * u), this.c, 0.8 * u); gl(g, s.X, s.Y, s.R * 0.35, '#ffffff', 0.8 * u); } },
    after(s, k) { if (once(s, 0, k, 0.02)) snd(494, 0.4, 'sine', 0.03); if (once(s, 1, k, 1.08)) { ringOut(s, this.c, this.l, 1, 8); thump(300); snd(659, 0.7, 'sine', 0.04); for (let i = 0; i < 18; i++) { const a = i * TAU / 18; mote(s.X + cos(a) * s.R, s.Y + sin(a) * s.R, a, rr(120, 260), rr(2.2, 4), i % 2 ? this.c : this.l, rr(0.7, 1.2)); } } },
    pose(q, b, a, e, k) { for (let n = 0; n < 12; n++) { const m = min(n, 12 - n), u = back((k - 0.25 - m * 0.055) / 0.4); q.p2[n].sy *= lerp(0.18, 1, u); q.p2[n].sx *= lerp(0.5, 1, clamp(u, 0, 1)); } for (let n = 0; n < 6; n++) { const m = min(n, 6 - n), u = back((k - 0.62 - m * 0.10) / 0.4); q.p1[n].sy *= lerp(0.16, 1, u); q.p1[n].sx *= lerp(0.5, 1, clamp(u, 0, 1)); const z = lerp(0.2, 1, clamp(u, 0, 1)); q.bd[n].sx *= z; q.bd[n].sy *= z; } const i = lerp(0.35, 1, back((k - 1.0) / 0.3)); q.ir.sx *= i; q.ir.sy *= i; },
    type(i, n, k) { const u = ease((k - 0.45 - hash(i * 5.7 + 1) * 0.6) / 0.3); return ['scale(' + (1.7 - 0.7 * u).toFixed(3) + ')', u, '', u > 0 && u < 0.98]; }, name: (k) => ['', 1, out((k - 0.95) / 0.4)],
    fall: { T: 1.48, at: (id, o) => (id === 'p2' ? 0.08 + o * 0.055 : id === 'p1' ? 0.70 + o * 0.09 : id === 'bd' ? 1.28 : id === 'ir' ? 1.54 : 1.48),
      beats: [].concat(Array.from({ length: 9 }, (_, i) => [0.10 + i * 0.13, (f) => { const w = i * 2.4, p = [cos(w) * 0.8, sin(w) * 0.8]; for (let j = 0; j < 4; j++) mote(f.X + p[0] * f.R, f.Y + p[1] * f.R, w + rr(-0.8, 0.8), rr(70, 220), rr(2.4, 4.4), j % 2 ? f.d.c : f.d.l, rr(0.9, 1.7), { dr: 0.6 }); if (i % 2 === 0) pop(f, 0.4, p[0], p[1]); snd(659 - i * 44, 0.09, 'sine', 0.03); }]), [[1.48, (f) => { for (let i = 0; i < 30; i++) mote(f.X, f.Y, i * TAU / 30, rr(160, 460), rr(3, 5.4), i % 2 ? f.d.c : '#ffffff', rr(1, 1.9), { dr: 1 }); boom(f, 1.35); }]]) } },
};

// ================================================================ what the game calls
const keyOf = (e) => e.sk || e.pk || e.type, of = (e) => { for (const s of L) if (s.e === e) return s; return null; };
function place(s) {                                  // the point of the edge where it comes in (game.js keeps it: e.arr), and where it is now
  const e = s.e, A = e.arr; if (A) { s.ex = V.w / 2 + A.ex; s.ey = V.h / 2 + A.ey; s.a = A.a; s.come = A.come; s.flat = abs(sin(A.a)) > 0.5; s.gap = s.flat && sin(A.a) < 0 ? s.ey : 0; }
  s.X = sx(e.x); s.Y = sy(e.y); s.R = e.r * 1.35 * V.z;
}
function enter(e, name, hint) {
  const key = keyOf(e), d = ACT[key]; if (!d || !e.arr) return false; look();
  const s = { e, key, d, name: String(name), hint: hint || '', t: 0, k: -1, seen: 0, ph: 0, did: 0, note: 0, come: e.arr.come, ex: 0, ey: 0, gap: 0, a: e.arr.a, X: 0, Y: 0, R: e.r * 1.35, split: 0 };
  for (let i = L.length - 1; i >= 0; i--) if (L[i].e.dead || !L[i].e.arr) L.splice(i, 1);      // nothing piles up where no pictures are drawn
  if (!V.w) { V.w = innerWidth; V.h = innerHeight; } place(s); if (d.begin) d.begin(s); L.push(s); return full;
}
const shown = (e) => !!(e.an && full && !calm && ACT[keyOf(e)]);
function plan(e) { return shown(e) ? ACT[keyOf(e)].fall : null; }
function fall(e, last) {                             // last: no other boss is left. A finale takes its time then
  const i = L.findIndex((s) => s.e === e); if (i >= 0) L.splice(i, 1); const d = ACT[keyOf(e)];
  if (!d || !shown(e) || !e.an.left) return false; look(); const b = d.fall.beats.slice();
  const f = { e, d, x: e.x, y: e.y, R: e.r * 1.35 * V.z, h: e.an.hd != null ? e.an.hd : e.hd != null ? e.hd : 0, rot: e.an.rot || 0, t: 0, b: 0, sd: rr(0, 6), lit: -1, X: sx(e.x), Y: sy(e.y), B: b };
  if (e.segs && d.fall.tail) { const S = e.segs, n = S.length; for (let j = 0; j < n; j++) { const q = S[j], t = (n - 1 - j) * d.fall.tail; b.push([t, () => d.fall.part({ X: sx(q.x), Y: sy(q.y), R: q.r * 1.35 * V.z, d, rot: 0 }, n - 1 - j)]); } }
  b.sort((p, q) => p[0] - q[0]); F.push(f); snd(d.n[2], 0.16, d.w, 0.04); f.nt = 0; if (e.ultra && last) slow = 1.0; return true;
}
function begin(o) { V.w = o.w; V.h = o.h; V.line = !!o.line; V.z = o.z || 1; V.ox = o.ox; V.oy = o.oy; V.now = o.t; if (!L.length && !F.length && !B.length) return; look(); for (const s of L) place(s); for (const f of F) { f.X = sx(f.x); f.Y = sy(f.y); } }
function tick(dt, real) {                            // dt: the run's own seconds, real: the clock on the wall
  if (slow > 0) { slow -= real; pace = 0.35; } else if (pace < 1) pace = min(1, pace + real * 2.2);
  if (jolt || jv) { const q = min(real, 0.033); jv += (-jolt * 700 - jv * 17) * q; jolt += jv * q; if (abs(jolt) < 0.05 && abs(jv) < 2) jolt = jv = 0; }
  let n = 0;
  for (const s of L) {
    const A = s.e.arr; if (s.e.dead) continue; const near = A ? clamp(A.t / A.come, 0, 1) : 1; s.n = near;
    if (!s.seen) {
      if (!A) continue; s.t = A.t; while (s.note < 3 && near >= [0.14, 0.43, 0.72][s.note]) snd(s.d.n[s.note++] * 1, 0.28, s.d.w, 0.032);
      if (A.k >= 0) { s.seen = 1; s.k = A.k; s.did = 0; s.q = 0; if (full) { if (s.d.enter) s.d.enter(s); snd(s.d.n[0] / 2, 0.5, 'sawtooth', 0.045); } } else if (full && s.d.live) s.d.live(s, near, dt, s.t);
    } else { s.k = A && A.k >= 0 ? A.k : s.k + dt; if (full && s.d.after && s.k < 2.4) s.d.after(s, s.k, dt); if (s.k > (full ? 3.4 : 0)) continue; }
    L[n++] = s;
  }
  L.length = n; n = 0;
  for (const f of F) { f.t += dt; if (f.nt < 2 && f.t > 0.22 * (f.nt + 1)) snd(f.d.n[1 - f.nt++] * 0.75, 0.2, f.d.w, 0.035); while (f.b < f.B.length && f.B[f.b][0] <= f.t) f.B[f.b++][1](f); if (f.t < f.d.fall.T + 1.4) F[n++] = f; }
  F.length = n; if (B.length) step(dt);
}
const raw = (f) => function (g) { const T = window.Theme; if (T && T.id && T.raw) { if (!f.raw) f.raw = T.raw(f); f.raw(g); } else f(g); };      // in a printed look the colours here are final already
const sky = raw((g) => {                             // right over the backdrop: the sector takes the colour of the boss, most of all where it is
  for (const s of L) {
    if (s.seen && !full) continue; const n = s.n || 0, k = s.seen ? 1 - ease((s.k - 2.2) / 1.0) : 0.35 + 0.65 * n; if (prn) { if (cm) { g.globalAlpha = 0.16 * k; g.fillStyle = C(s.d.c); g.fillRect(0, 0, V.w, V.h); g.globalAlpha = 1; } } else gl(g, s.ex, s.ey, max(V.w, V.h) * 0.95, s.d.c, 0.24 * k); if (s.d.sky) s.d.sky(g, s, n, s.seen ? s.k : -1);
  }
  for (const f of F) { if (f.d.fall.sky) f.d.fall.sky(g, f, f.t); if (f.lit < 0) continue; const k = 1 - (f.t - f.lit) / 1.2; if (k <= 0) continue; if (prn) { g.globalAlpha = 0.4 * k * k; g.fillStyle = C(f.d.l); g.fillRect(0, 0, V.w, V.h); g.globalAlpha = 1; } else { gl(g, f.X, f.Y, max(V.w, V.h), f.d.c, 0.6 * k * k); gl(g, f.X, f.Y, max(V.w, V.h) * 0.45, '#ffffff', 0.5 * k * k); } }
});
const over = raw((g) => {
  for (const s of L) {
    g.save(); if (!s.seen) { if (s.d.screen) s.d.screen(g, s, s.n || 0, s.t); if (s.d.sign) { g.translate(s.ex, s.ey); g.rotate(s.a + PI); s.d.sign(g, s, s.n || 0, s.t); } } else if (full) { const o = s.d.off; if (o && s.k < o[1]) { const u = ease((s.k - o[0]) / (o[1] - o[0])), n = o[2] ? 1 - u : 1, t = s.come + s.k; FA = o[2] ? 1 : 1 - u; g.save(); if (s.d.screen) s.d.screen(g, s, n, t); else { g.translate(s.ex, s.ey); g.rotate(s.a + PI); s.d.sign(g, s, n, t); } g.restore(); FA = 1; } if (s.d.over) s.d.over(g, s, s.k); } g.restore();
  }
  for (const f of F) if (f.d.fall.draw) { g.save(); f.d.fall.draw(g, f, f.t); g.restore(); }
  if (B.length) { g.save(); bits(g); g.restore(); }
});
function pose(q, b, a, e) { const s = of(e); if (!s || !full) return; a.un = 1; if ((s.k >= 0 || s.d.early) && s.k < 2.2 && s.d.pose) s.d.pose(q, b, a, e, s.k, s); }
function shift(e) { const s = of(e); return s && full && s.seen && s.d.shift && s.k < 0.8 ? s.d.shift(s, s.k) : null; }
// part of it may not be seen yet: clips g (which draws in the run's own coordinates) in the frame of its entry. true: the caller restores g when it is drawn
function cut(g, e) {
  const s = of(e); if (!s || !full || !s.d.cut || !V.w) return false; const a = s.a + PI, w = V.w / 2, h = V.h / 2, z = V.z; g.save();
  g.translate(w, h); g.scale(1 / z, 1 / z); g.translate(s.ex - w, s.ey - h); g.rotate(a); const on = s.d.cut(g, s); if (on) g.clip(); g.rotate(-a); g.translate(w - s.ex, h - s.ey); g.scale(z, z); g.translate(-w, -h); if (!on) g.restore(); return on;
}
function fade(e) { const s = of(e); return s && full && s.d.fade && s.k < 1.3 ? (s.seen ? s.d.fade(s.k) : 0) : 1; }
function bar(e) { const s = of(e); return !s || (s.seen && (!full || s.k > 0.9)); }
function left() { let t = 0; for (const f of F) t = max(t, f.d.fall.T + 0.35 - f.t); if (t <= 0) return 0; let q = 0, p = pace, z = slow; while (t > 0 && q < 6) { if (z > 0) { z -= 0.02; p = 0.35; } else p = min(1, p + 0.044); t -= 0.02 * p; q += 0.02; } return q; }      // real seconds until the last fall is through

// ================================================================ the name of a boss, set the way it moves. On the clock of the run, not of CSS, so it stops with the pause
let el = null, was = null, LT = [];
function make() { el = document.getElementById('bossCard'); if (!el) return false; el.innerHTML = '<div class="bc-box"><i class="bc-b"></i><div class="bc-n"></div><i class="bc-b r"></i><i class="bc-l"></i></div><div class="bc-h"></div>'; return true; }
function show() {
  if (!el && !make()) return; const s = full ? L.find((q) => q.seen && q.k < 3.2 && !q.e.dead) : null;
  if (!s) { if (was) { was = null; el.classList.add('hidden'); } return; }
  const nm = el.querySelector('.bc-n'), d = s.d, two = L.filter((q) => q.seen && q !== s);
  if (was !== s) {
    was = s; s.both = two.length > 0; const nam = s.both ? [s.name].concat(two.map((q) => q.name)).join(' + ') : s.name, tx = nam.toUpperCase(); LT = []; nm.textContent = ''; s.split = Math.max(0, tx.replace(/^THE /, 'THE_').indexOf(' '));
    if (d.type && !calm && !s.both) { let w = null, i = 0; for (const c of tx) { if (c === ' ') { nm.appendChild(document.createTextNode(' ')); w = null; i++; continue; } if (!w) { w = document.createElement('span'); w.className = 'bc-w'; nm.appendChild(w); } const b = document.createElement('b'); b.textContent = c; w.appendChild(b); LT.push([b, i++]); } s.len = tx.length; } else nm.textContent = tx;
    el.querySelector('.bc-h').textContent = s.hint; el.style.setProperty('--bc', window.Theme && window.Theme.id ? window.Theme.col(d.c) : d.c); el.classList.toggle('up', s.ey > V.h * 0.62); el.classList.toggle('line', !!V.line); el.classList.toggle('wide', !!d.wide); el.classList.toggle('bolts', !!d.bolts && !s.both && !calm); el.setAttribute('aria-label', nam + (s.hint ? '. ' + s.hint : ''));
  }
  el.classList.remove('hidden'); const k = s.k, late = d.late || 0, off = 1 - ease((k - 2.75) / 0.4), lay = calm || s.both ? ['', ease(k / 0.3), ease((k - 0.2) / 0.3)] : d.name(k, s), box = el.firstChild;
  let vis = LT.length && !calm ? 0 : 1; if (!vis) for (const q of LT) { const r = d.type(q[1], s.len, k, s), c = q[0].style; c.transform = r[0]; c.opacity = r[1].toFixed(3); if (r[2]) c.transformOrigin = r[2]; q[0].className = r[3] ? 'hot' : ''; vis = max(vis, r[1]); }
  el.style.opacity = off.toFixed(3); box.style.transform = lay[0]; box.style.opacity = (lay[1] * ease(k / 0.15) * min(1, vis * 2)).toFixed(3); box.lastChild.style.transform = 'scaleX(' + clamp(lay[2], 0, 1).toFixed(3) + ')'; el.lastChild.style.opacity = ease((k - 0.5 - late) / 0.3).toFixed(3);
  if (d.bolts && !calm && !s.both) { const u = d.bolts(k); el.querySelectorAll('.bc-b').forEach((b, i) => { b.style.transform = 'translateX(' + ((i ? 1 : -1) * 90 * (1 - u)).toFixed(1) + 'px)'; b.style.opacity = u.toFixed(3); }); }
}

window.Stage = { enter, fall, plan, begin, tick, sky, over, pose, cut, shift, fade, bar, left, show, ACT, _L: L, _F: F, _B: B, _V: V,
  set(o) { full = o.full == null || !!o.full; calm = !!o.calm; }, wire(o) { Object.assign(H, o); }, clear() { L.length = F.length = B.length = 0; jolt = jv = slow = 0; pace = 1; if (el) el.classList.add('hidden'); was = null; },
  get full() { return full; }, get jolt() { return jolt; }, get pace() { return pace; }, busy: () => F.length > 0 };
})();
