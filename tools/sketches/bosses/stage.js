/* stage.js - NOVA SURVIVOR, a sketch (not part of any release): how a boss comes and how it falls  ->  window.Stage
   Pictures only: no rule reads anything from here, and the dice are its own. Three acts:
     omen      from the moment the boss is there until it comes into view: a sign at the edge, where it will come in
     entrance  from the first frame in view, a second or so
     fall      from its last hit point on; for the rules it is dead at once */
(function () {
'use strict';
const TAU = Math.PI * 2, PI = Math.PI, HP = PI / 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, out = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3), bell = (k) => (k <= 0 || k >= 1 ? 0 : sin(PI * k));
let sd = 11; const dice = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, rr = (a, b) => a + (b - a) * dice();
const L = [], F = [], B = [];                         // on their way or just in; falling; loose bits (rocks, dust, sparks)
const V = { w: 0, h: 0, z: 1, ox: 0, oy: 0, top: 112, calm: false };
let jolt = 0, jv = 0, pace = 1, slow = 0;             // jolt: the picture sinks and springs back; pace: how fast the picture runs (a finale's fall)

const sx = (x) => V.w / 2 + (x + V.ox - V.w / 2) * V.z, sy = (y) => V.h / 2 + (y + V.oy - V.h / 2) * V.z;
function place(s) {                                   // the point of the edge where it will come in, its way in, how near it is (0 = just announced, 1 = at the edge)
  const e = s.e, X = sx(e.x), Y = sy(e.y), cx = V.w / 2, cy = V.h / 2, a = Math.atan2(Y - cy, X - cx), c = cos(a), n = sin(a);
  const q = min((cx - 2) / max(1e-6, abs(c)), (n < 0 ? cy - V.top : cy - 2) / max(1e-6, abs(n)));
  s.X = X; s.Y = Y; s.a = a; s.ex = cx + c * q; s.ey = cy + n * q; if (s.ey < 178) s.ex = clamp(s.ex, 2, V.w - 92); if (n < 0 && s.ey <= V.top + 2) s.ex = clamp(s.ex, 78, V.w - 150); s.R = e.r * 1.35 * V.z; s.far = Math.hypot(X - cx, Y - cy) - q - s.R * 0.75;
  if (s.far0 == null) s.far0 = max(60, s.far); s.near = 1 - clamp(s.far / s.far0, 0, 1); s.flat = abs(s.ex - cx) < cx - 3;      // flat: it comes from above or below
}
const bit = (o) => { o.t = 0; if (B.length < 160) B.push(o); };
const rock = (x, y, vx, vy, r, c, life, o) => { const n = 6, P = []; for (let i = 0; i < n; i++) P.push(rr(0.62, 1.05)); bit(Object.assign({ k: 'rock', x, y, vx, vy, r, c, life, a: rr(0, TAU), va: rr(-5, 5), P, dr: 1.4 }, o)); };
const dust = (x, y, vx, vy, r, c, life, o) => bit(Object.assign({ k: 'dust', x, y, vx, vy, r, c, life, dr: 2 }, o));
const streak = (x, y, a, v, len, c, life, o) => bit(Object.assign({ k: 'streak', x, y, vx: cos(a) * v, vy: sin(a) * v, a, len, c, life, dr: 2.6 }, o));
const arc = (x, y, a, w, r0, r1, c, life, lw) => bit({ k: 'arc', x, y, vx: 0, vy: 0, a, w, r0, r1, c, life, lw: lw || 5, dr: 0 });

function bits(g) {
  for (const b of B) {
    const k = b.t / b.life, x = b.x, y = b.y; if (k >= 1 || b.t < 0) continue;
    if (b.k === 'rock') { g.save(); g.translate(x, y); g.rotate(b.a + b.va * b.t); g.globalAlpha = 1 - k * k; g.beginPath(); for (let i = 0; i < b.P.length; i++) { const u = i * TAU / b.P.length; g.lineTo(cos(u) * b.r * b.P[i], sin(u) * b.r * b.P[i]); } g.closePath(); g.fillStyle = '#4a4552'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = b.c; g.stroke(); g.restore(); }
    else if (b.k === 'dust') { g.globalAlpha = 0.5 * (1 - k) * (1 - k); g.fillStyle = b.c; g.beginPath(); g.arc(x, y, b.r * (1 + 1.6 * out(k)), 0, TAU); g.fill(); }
    else if (b.k === 'streak') { const l = b.len * (1 - k); g.globalAlpha = 1 - k; g.strokeStyle = b.c; g.lineWidth = 2.6 * (1 - 0.6 * k); g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - cos(b.a) * l, y - sin(b.a) * l); g.stroke(); }
    else if (b.k === 'arc') { const r = b.r0 + (b.r1 - b.r0) * out(k), th = b.lw * (1 - k); if (th > 0.2) { g.globalAlpha = 1 - k; g.strokeStyle = b.c; g.lineWidth = th; g.lineCap = 'butt'; g.beginPath(); g.arc(x, y, r, b.a - b.w, b.a + b.w); g.stroke(); } }
  }
  g.globalAlpha = 1;
}
function step(dt) { let n = 0; for (const b of B) { b.t += dt; if (b.t >= b.life) continue; if (b.t > 0) { const f = Math.exp(-b.dr * dt); b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= f; b.vy *= f; } B[n++] = b; } B.length = n; }
const inward = (s, g) => { g.translate(s.ex, s.ey); g.rotate(s.a + PI); };          // x: from the edge towards the ship

// ================================================================ one act for each boss. s: the boss on its way, n: how near it is, t: seconds since the omen began, k: seconds since it came into view
const SHOW = {
  // Crimson Ram: a red lane lights up like a runway, rubble is pushed ahead of him, he brakes hard
  f_ram: { c: '#ff3648',
    omen(g, s, n) {
      const w = s.R * 0.62, D = 110 + 150 * n, c = this.c; g.save(); inward(s, g); g.globalCompositeOperation = 'lighter';
      const q = g.createLinearGradient(0, 0, D, 0); q.addColorStop(0, 'rgba(255,54,72,' + (0.20 + 0.34 * n).toFixed(3) + ')'); q.addColorStop(1, 'rgba(255,54,72,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -w); g.lineTo(D, -w * 0.8); g.lineTo(D, w * 0.8); g.lineTo(0, w); g.closePath(); g.fill();
      g.lineCap = 'butt'; g.lineWidth = 2.4; g.strokeStyle = c; g.globalAlpha = 0.45 + 0.5 * n; g.setLineDash([13, 9]); g.lineDashOffset = -s.ph * 60; g.beginPath(); g.moveTo(0, -w); g.lineTo(D, -w * 0.8); g.moveTo(0, w); g.lineTo(D, w * 0.8); g.stroke(); g.setLineDash([]);
      for (let i = 0; i < 4; i++) { const u = (s.ph * 0.9 + i / 4) % 1, x = u * D * 0.94, h = w * (0.66 - 0.16 * u); g.globalAlpha = bell(u) * (0.45 + 0.55 * n); g.lineWidth = 5.5; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(x - h * 0.45, -h); g.lineTo(x + h * 0.25, 0); g.lineTo(x - h * 0.45, h); g.stroke(); }
      g.restore();
    },
    live(s, n, dt) { s.ph += dt * (0.7 + 2.6 * n); if (n > 0.45 && (s.q = (s.q || 0) + dt * (3 + 16 * (n - 0.45))) > 1) { s.q = 0; const u = rr(-1, 1) * s.R * 0.6, c = cos(s.a), z = sin(s.a), v = rr(120, 300), b = s.a + PI + rr(-0.25, 0.25); rock(s.ex - z * u, s.ey + c * u, cos(b) * v, sin(b) * v, rr(3, 8), '#ff6a6a', rr(0.7, 1.3)); } },
    enter(s) {
      const a = s.a + PI; for (let i = 0; i < 3; i++) { arc(s.X, s.Y, a, 0.95 - 0.12 * i, s.R * 0.9, s.R * (2.3 + 0.8 * i), i ? '#ff7a5a' : '#ffffff', 0.45 + 0.13 * i, 9 - 2 * i); }
      for (let i = 0; i < 16; i++) { const d = i % 2 ? 1 : -1, b = a + d * rr(0.7, 1.5), v = rr(220, 520); rock(s.X + cos(a) * s.R * 0.6, s.Y + sin(a) * s.R * 0.6, cos(b) * v, sin(b) * v, rr(3, 11), '#ff6a6a', rr(0.7, 1.2)); }
      for (let i = 0; i < 12; i++) streak(s.X + rr(-0.5, 0.5) * s.R, s.Y + rr(-0.5, 0.5) * s.R, a + rr(-0.35, 0.35), rr(500, 900), rr(50, 120), i % 3 ? '#ff5a4a' : '#ffe0a0', rr(0.25, 0.5)); jv += 420;
    },
    shift(s, k) { const over = k > 0.30 && k < 0.75 ? 9 * bell((k - 0.30) / 0.45) : 0; return [-cos(s.a) * over, -sin(s.a) * over]; },      // he shoots in, overshoots and settles
    fall(g, f, t) {                                   // the horn snaps, the engines run away with him, blast
      if (t < 1.05) { g.save(); g.globalCompositeOperation = 'lighter'; for (const d of [-1, 1]) for (let i = 0; i < 9; i++) { const u = t - i * 0.022; if (u < 0.12) continue; const w = f.h + PI + d * (0.35 + 2.6 * u), r = 30 + 250 * u; g.globalAlpha = (1 - i / 9) * 0.8; g.fillStyle = i ? '#ff7a3a' : '#fff3c8'; g.beginPath(); g.arc(f.X + cos(w) * r, f.Y + sin(w) * r, (i ? 9 : 7) * (1 - i / 11), 0, TAU); g.fill(); } g.restore(); }
    },
    beats: [[0.05, (f) => pop(f, 0.5)], [0.28, (f) => pop(f, 0.6)], [0.5, (f) => pop(f, 0.6)], [1.05, (f) => { for (let i = 0; i < 26; i++) { const w = f.h + (i % 2 ? 0 : PI) + rr(-0.5, 0.5); streak(f.X, f.Y, w, rr(500, 1150), rr(70, 190), i % 3 ? '#ff4a4a' : '#ffe6b0', rr(0.4, 0.8)); } boom(f, 1); }]] },

  // Horizon Eye: a slit of light opens in the sky and looks for the ship; the lids go up, one long look over the field
  f_eye: { c: '#ff5a9a',
    omen(g, s, n, t) {
      const o = ease(n * 1.15) * (t % 2.6 < 0.16 ? 0.12 : 1), l = 58 + 62 * n, h = 2 + 26 * o, wob = s.flat ? 0 : HP; g.save(); g.translate(s.ex - cos(s.a) * (10 + 16 * n), s.ey - sin(s.a) * (10 + 16 * n)); g.rotate(s.flat ? 0 : HP);
      g.globalCompositeOperation = 'lighter'; const q = g.createRadialGradient(0, 0, 4, 0, 0, l * 1.5); q.addColorStop(0, 'rgba(255,120,180,' + (0.30 + 0.35 * n).toFixed(3) + ')'); q.addColorStop(1, 'rgba(255,60,130,0)'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, l * 1.5, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
      const lens = () => { g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -h * 2, l, 0); g.quadraticCurveTo(0, h * 2, -l, 0); g.closePath(); }; lens(); g.fillStyle = '#ffeef6'; g.fill(); g.save(); lens(); g.clip();
      const look = s.a + PI - wob, ix = cos(look) * 12 + 8 * sin(t * 1.7), iy = sin(look) * 5; g.fillStyle = '#ff4d8d'; g.beginPath(); g.arc(ix, iy, 21, 0, TAU); g.fill(); g.fillStyle = '#7a1040'; g.beginPath(); g.arc(ix, iy, 13, 0, TAU); g.fill(); g.fillStyle = '#16040c'; g.beginPath(); g.ellipse(ix, iy, 4, 13, 0, 0, TAU); g.fill(); g.restore();
      lens(); g.lineWidth = 2.6; g.strokeStyle = this.c; g.stroke(); g.restore(); beam(g, s.ex, s.ey, s.a + PI + 0.16 * sin(t * 1.3), 0.05 + 0.05 * n, 0.10 + 0.16 * n, '255,130,185');
    },
    live() {},
    enter(s) { arc(s.X, s.Y, 0, PI, s.R * 0.8, s.R * 3, '#ff9ac4', 0.7, 7); arc(s.X, s.Y, 0, PI, s.R * 0.6, s.R * 2, '#ffffff', 0.5, 5); },
    over(g, s, k) { if (k < 1.5) { const u = clamp((k - 0.25) / 1.1, 0, 1); beam(g, s.X, s.Y, s.a + PI - 0.75 + 1.5 * ease(u), 0.16, 0.34 * bell(clamp(k / 1.5, 0, 1)), '255,150,200'); } },
    lid: (k) => 1 - ease((k - 0.05) / 0.6),
    fall(g, f, t) {                                   // the iris cracks, light leaks out, the lid closes for good
      const k = clamp(t / 0.95, 0, 1); g.save(); g.translate(f.X, f.Y); g.globalCompositeOperation = 'lighter'; if (t < 0.95) for (let i = 0; i < 9; i++) { const w = i * 0.7 + f.sd, l = f.R * (0.4 + 2.4 * k * (0.6 + 0.4 * sin(i * 5))); g.globalAlpha = 0.75 * k; g.fillStyle = i % 3 ? '#ff8abb' : '#ffffff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(cos(w - 0.05) * l, sin(w - 0.05) * l); g.lineTo(cos(w + 0.05) * l, sin(w + 0.05) * l); g.closePath(); g.fill(); }
      if (t >= 0.85 && t < 1.35) { const u = (t - 0.85) / 0.5, l = f.R * 3.4 * (1 - u * u); g.globalAlpha = 1 - u; g.fillStyle = '#ffe6f1'; g.beginPath(); g.ellipse(0, 0, l, 5 * (1 - u) + 1, 0, 0, TAU); g.fill(); } g.restore();
    },
    beats: [[0.1, (f) => pop(f, 0.4)], [0.45, (f) => pop(f, 0.45)], [0.95, (f) => boom(f, 0.8)]] },

  // The Colossus: its steps come first. The picture jolts, dust falls from the edge, cracks run in from it; then it stands there, dark, and its heart lights up
  u_colossus: { c: '#ff8a5b',
    omen(g, s, n) {
      g.save(); inward(s, g); const w = s.R * (0.9 + 0.7 * n), q = g.createRadialGradient(-w * 0.35, 0, w * 0.2, -w * 0.35, 0, w * 1.5); q.addColorStop(0, 'rgba(2,3,8,' + (0.55 + 0.35 * n).toFixed(3) + ')'); q.addColorStop(1, 'rgba(2,3,8,0)'); g.fillStyle = q; g.beginPath(); g.arc(-w * 0.35, 0, w * 1.5, 0, TAU); g.fill();
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'butt'; g.lineJoin = 'bevel'; const lit = clamp(1 - (s.t - s.at) / 0.7, 0, 1);
      for (const c of s.cr) { g.strokeStyle = lit > 0.5 ? '#ffd0a8' : this.c; g.globalAlpha = 0.35 + 0.65 * lit; g.beginPath(); g.moveTo(c[0], c[1]); const m = min(c.length / 2 - 1, 1 + s.st * 2); for (let i = 1; i <= m; i++) { g.lineTo(c[i * 2], c[i * 2 + 1]); } g.lineWidth = 1.6 + 2.4 * lit; g.stroke(); }
      g.restore();
    },
    begin(s) { s.at = 0; s.st = 0; s.next = 0.35; s.cr = []; for (let i = 0; i < 7; i++) { let x = 0, y = (i - 3) * 26 + rr(-8, 8), a = (i - 3) * 0.24 + rr(-0.15, 0.15); const c = [x, y]; for (let j = 0; j < 9; j++) { a += rr(-0.55, 0.55); const l = rr(9, 22); x += cos(a) * l; y += sin(a) * l; c.push(x, y); } s.cr.push(c); } },
    live(s, n) { if (s.t >= s.next) { s.st++; s.at = s.t; s.next = s.t + 1.05 - 0.4 * n; jv += 260 + 420 * n; const c = cos(s.a), z = sin(s.a); for (let i = 0; i < 7 + 9 * n; i++) { const u = rr(-1, 1) * (70 + 60 * n), b = s.a + PI + rr(-0.6, 0.6), v = rr(40, 190); if (i % 3) dust(s.ex - z * u, s.ey + c * u, cos(b) * v, sin(b) * v, rr(5, 14), '#8d7a70', rr(0.6, 1.1)); else rock(s.ex - z * u, s.ey + c * u, cos(b) * v * 1.5, sin(b) * v * 1.5, rr(2, 6), '#ff9a6a', rr(0.7, 1.2)); } if (Stage.thud) Stage.thud(n); } },
    enter(s) { jv += 900; for (let i = 0; i < 26; i++) { const b = s.a + PI + rr(-1.2, 1.2), v = rr(80, 420); dust(s.X + cos(b) * s.R * 0.7, s.Y + sin(b) * s.R * 0.7, cos(b) * v, sin(b) * v, rr(8, 20), '#8d7a70', rr(0.7, 1.4)); } s.horn = 0; },
    after(s, k) { if (!s.horn && k > 0.75) { s.horn = 1; for (let i = 0; i < 3; i++) { arc(s.X, s.Y, 0, PI, s.R * (0.6 + 0.2 * i), s.R * (3 + i), i ? '#ff8a5b' : '#fff0d8', 0.7 + 0.18 * i, 10 - 2 * i); } jv += 500; } },
    shade: (k) => 0.86 * (1 - ease((k - 0.55) / 0.5)),                                  // how dark it stands there
    fall(g, f, t) {                                   // it kneels and breaks at the joints: light out of every seam, then everything at once
      if (t < 1.25) { const k = clamp(t / 1.2, 0, 1); g.save(); g.translate(f.X, f.Y); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const w = i * TAU / 6 + f.sd + 0.35 * t, l = f.R * (0.7 + 3.4 * k * k), b = 0.035 + 0.05 * k; g.globalAlpha = 0.25 + 0.6 * k; g.fillStyle = i % 2 ? '#ffb27a' : '#fff4e0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(cos(w - b) * l, sin(w - b) * l); g.lineTo(cos(w + b) * l, sin(w + b) * l); g.closePath(); g.fill(); } g.restore(); }
    },
    beats: [[0.02, () => { slow = 1.0; jv += 600; }], [0.2, (f) => pop(f, 0.8)], [0.5, (f) => { pop(f, 0.9); jv += 300; }], [0.8, (f) => pop(f, 1)], [1.2, (f) => { for (let i = 0; i < 34; i++) { const w = rr(0, TAU), v = rr(120, 620); if (i % 2) dust(f.X + cos(w) * f.R * 0.5, f.Y + sin(w) * f.R * 0.5, cos(w) * v, sin(w) * v, rr(10, 26), '#a08a7c', rr(0.9, 1.7)); else rock(f.X, f.Y, cos(w) * v * 1.2, sin(w) * v * 1.2, rr(5, 15), '#ff9a6a', rr(0.9, 1.6)); } boom(f, 1.5); }]] },
};
function beam(g, x, y, a, w, al, c) { const l = V.w + V.h, q = g.createRadialGradient(x, y, 10, x, y, l * 0.7); q.addColorStop(0, 'rgba(' + c + ',' + al.toFixed(3) + ')'); q.addColorStop(1, 'rgba(' + c + ',0)'); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a - w) * l, y + sin(a - w) * l); g.lineTo(x + cos(a + w) * l, y + sin(a + w) * l); g.closePath(); g.fill(); g.restore(); }
function pop(f, k) { const a = rr(0, TAU), r = f.R * rr(0.3, 0.75); if (Stage.boom) Stage.boom((f.X + cos(a) * r - V.w / 2) / V.z + V.w / 2 - V.ox, (f.Y + sin(a) * r - V.h / 2) / V.z + V.h / 2 - V.oy, f.c, k); }
function boom(f, k) { f.lit = f.t; jv += 700 * k; for (let i = 0; i < 3; i++) arc(f.X, f.Y, 0, PI, f.R * 0.4, f.R * (3.2 + 1.6 * i) * (0.7 + 0.3 * k), i ? f.c : '#ffffff', 0.6 + 0.2 * i, (12 - 3 * i) * (0.7 + 0.3 * k)); if (Stage.boom) Stage.boom(f.x, f.y, f.c, 2.6 * k); }

// ================================================================ what the game calls
function enter(e, key, name, hint) { const d = SHOW[key]; if (!d) return false; const s = { e, key, d, name, hint, t: 0, ph: 0, seen: 0, k: 0 }; place(s); if (d.begin) d.begin(s); L.push(s); return true; }
function fall(e) { const i = L.findIndex((s) => s.e === e), s = i >= 0 ? L[i] : null; if (!s) return false; L.splice(i, 1); F.push({ d: s.d, x: e.x, y: e.y, R: e.r * 1.35 * V.z, h: e.hd != null ? e.hd : s.a + PI, c: s.d.c, t: 0, b: 0, sd: rr(0, 6), lit: -1, X: sx(e.x), Y: sy(e.y) }); return true; }
function begin(o) { V.w = o.w; V.h = o.h; V.z = o.z; V.ox = o.ox; V.oy = o.oy; V.calm = !!o.calm; for (const s of L) place(s); for (const f of F) { f.X = sx(f.x); f.Y = sy(f.y); } }
function tick(dt) {                                    // real seconds
  if (slow > 0) { slow -= dt; pace = 0.35; } else pace = min(1, pace + dt * 2.2);
  jv += (-jolt * 700 - jv * 17) * dt; jolt += jv * dt; if (abs(jolt) < 0.05 && abs(jv) < 2) jolt = jv = 0;
  for (const s of L) { s.t += dt; if (!s.seen) { if (s.far <= 0) { s.seen = 1; s.k = 0; s.d.enter(s); if (Stage.card) Stage.card(s); } else s.d.live(s, s.near, dt); } else { s.k += dt; if (s.d.after) s.d.after(s, s.k); } }
  let n = 0; for (const f of F) { f.t += dt * pace; while (f.b < f.d.beats.length && f.d.beats[f.b][0] <= f.t) f.d.beats[f.b++][1](f); if (f.t < 2.6) F[n++] = f; } F.length = n; step(dt * pace);
}
function sky(g) {                                      // right over the backdrop: the light of the sector takes the colour of the boss, most of all where it is
  for (const s of L) { const k = s.seen ? 1 : 0.35 + 0.65 * s.near, q = g.createRadialGradient(s.ex, s.ey, 10, s.ex, s.ey, max(V.w, V.h) * 0.9); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.20 * k; q.addColorStop(0, s.d.c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, V.w, V.h); g.restore(); }
  for (const f of F) if (f.lit >= 0) { const k = 1 - (f.t - f.lit) / 1.3; if (k <= 0) continue; const q = g.createRadialGradient(f.X, f.Y, 10, f.X, f.Y, max(V.w, V.h)); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.75 * k * k; q.addColorStop(0, '#ffffff'); q.addColorStop(0.25, f.c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, V.w, V.h); g.restore(); }
}
function over(g) { for (const s of L) { if (!s.seen) { g.save(); s.d.omen(g, s, s.near, s.t); g.restore(); } else if (s.d.over) s.d.over(g, s, s.k); } for (const f of F) f.d.fall(g, f, f.t); bits(g); }
function shift(e) { const s = L.find((q) => q.e === e); return s && s.seen && s.d.shift && s.k < 0.8 ? s.d.shift(s, s.k) : null; }
const of = (e) => L.find((q) => q.e === e);
// the rules that go with it (in the game they would live in game.js): every boss is at the edge COME seconds after it was announced, covers the last bit in its own way, and does not attack before HUSH
const COME = 2.2, HUSH = 1.3, WAY = { f_ram: (k) => (k < 0.34 ? 520 * (1 - k / 0.34) + 90 : -1), f_eye: (k) => (k < 0.9 ? 105 : -1), u_colossus: (k) => (k < 1.5 ? (k % 0.5 < 0.17 ? 330 : 0) : -1) };
function push(e, dt) {
  const s = of(e); if (!s) return false; let v = !s.seen ? (max(0, s.far) + 8) / V.z / max(0.05, COME - s.t) : WAY[s.key] ? WAY[s.key](s.k) : -1; if (v < 0) return false;
  if (!s.seen && s.key === 'u_colossus') v = s.t - s.at < 0.2 && s.st ? v * 2.6 : v * 0.35; e.x -= cos(s.a) * v * dt; e.y -= sin(s.a) * v * dt; return true;
}
window.Stage = { push, hush: (e) => { const s = of(e); return !!s && (!s.seen || s.k < HUSH); }, enter, fall, begin, tick, sky, over, shift, SHOW, _L: L, _F: F, _B: B,
  shade: (e) => { const s = of(e); return s && s.seen && s.d.shade ? s.d.shade(s.k) : 0; }, lid: (e) => { const s = of(e); return s && s.d.lid ? (s.seen ? s.d.lid(s.k) : 1) : 0; },
  hold: (e) => { const s = of(e); return s ? s.d.beats[s.d.beats.length - 1][0] : 0; }, bar: (e) => { const s = of(e); return !s || (s.seen && s.k > 0.9); }, show: () => {},
  get jolt() { return jolt; }, get pace() { return pace; }, clear() { L.length = F.length = B.length = 0; jolt = jv = slow = 0; pace = 1; }, card: null, thud: null, boom: null };
})();
