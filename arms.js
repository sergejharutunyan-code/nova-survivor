/* arms.js - NOVA SURVIVOR: what the pilot's weapons and ultimates look like (releases 3.4, 4.0 and 4.0.1, docs/arms.md)  ->  window.Arms
   Every weapon, each of its two forms, the evolution of each form, every ultimate and variant has a shot, a mark and a blow of its own, told by its outline and not only by its colour, in all
   three looks. fx.js keeps what belongs to nobody (explosions, smoke, hostile shots, numbers); the solid pieces (a_dragon, a_rock ...) are painted in
   sprites.js and placed here. Drawing only: the rules read nothing of this, and no chance is taken from Math.random (that stream is the flight's).
   The original look adds up light. A printed look (theme.js) lays flat ink with a dark line round it, and where light would fade the shape gets thinner.
   A kind is the weapon's key, with its form ('orbit.twin'), with the evolution of that form ('orbitE.twin'), or the ultimate's key ('meteor', its variant 'meteorV'). */
(function () {
'use strict';
const TAU = Math.PI * 2, HP = Math.PI / 2, T = window.Theme || null, FX = window.FX, cos = Math.cos, sin = Math.sin;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (k) => 1 - (1 - k) * (1 - k) * (1 - k), fract = (v) => v - Math.floor(v);
let seed = 20261226;                                 // mulberry32: this file's own stream
function dice() { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const rr = (a, b) => a + dice() * (b - a);
const raw = T && T.raw ? T.raw : (f) => f;           // printed looks: our colours are final, the pen of themeart.js stays off

// ================================================================ inks. kind: [original, comic, tarot], each 'body second [third]'. None is red: red is the hostile fire
const PAL = {
  blaster:  ['#3df0ff #2f8dff', '#FFE21F #FF8A1E', '#FFF3DC #E2B03A'],
  'blaster.lancer': ['#9fe0ff #4f9dff', '#FFFFFF #1FA8FF', '#FFF3DC #5C93C6'],    'blasterE.lancer': ['#3df0ff #a58bff', '#FFE21F #1FA8FF', '#FFF3DC #6CB0C8'],
  'blaster.fan': ['#6fb4ff #e2f3ff', '#18C8F8 #FFFFFF', '#6CB0C8 #FFF3DC'],       'blasterE.fan': ['#7df5ff #fff0b0', '#FFE21F #FFFFFF', '#FFE29A #FFF3DC'],
  spread:   ['#ffcf3a #ffab2e', '#FF9A1E #FFE21F', '#E9BE5C #DF8A33'],
  'spread.breacher': ['#ffa62b #fff0c8', '#FF8A1E #FFFFFF', '#DF8A33 #FFF3DC'],   'spreadE.breacher': ['#ffcf3a #fff0b0', '#FFE21F #FF8A1E', '#E5BC45 #DF8A33'],
  'spread.ricochet': ['#ffe27a #ffffff', '#FFE21F #FFFFFF', '#FFE29A #FFF3DC'],   'spreadE.ricochet': ['#dfe9fb #ffc23a', '#FFFFFF #FFA814', '#DDF0F5 #E29F33'],
  missile:  ['#ffa24a #8fa2cc', '#FF8A1E #F4F1FA', '#DF8A33 #EFE3CE'],
  'missile.hunter': ['#ffb23a #dfe6f2', '#FFA814 #FFFFFF', '#E29F33 #FFF3DC'],    'missileE.hunter': ['#ffb84a #4fe8c8', '#FFE21F #12D67E', '#FFE29A #5AAE86'],
  'missile.cluster': ['#ffc46a #d8c8a4', '#FFE21F #7CE638', '#FFE29A #A6B64C'],   'missileE.cluster': ['#ff8420 #ffe05a', '#FF6A1E #FFE21F', '#DF7A2B #F0C75A'],
  orbit:    ['#8a5bff #d9c8ff', '#A84FFF #FFFFFF', '#8F76B8 #FFF3DC'],
  'orbit.bulwark': ['#7fe8ff #ffffff', '#1FA8FF #FFFFFF', '#6CB0C8 #FFF3DC'],     'orbitE.bulwark': ['#ffe08a #ffffff', '#FFA814 #FFFFFF', '#E29F33 #FFF3DC'],
  'orbit.twin': ['#ff5bd8 #ffc4f0', '#F048E0 #FFFFFF', '#B76CAE #FFF3DC'],        'orbitE.twin': ['#ffcf3a #fff1a8 #ff8a2b', '#FFD21F #FFFFFF #FF8A1E', '#E5BC45 #FFF3DC #DF8A33'],
  nova:     ['#ff4d6d #ffd0d8', '#FF5CB8 #FFFFFF', '#DB8AA6 #FFF3DC'],
  'nova.overpressure': ['#ff8030 #ffcf3a', '#FF6A1E #FFE21F', '#DF7A2B #E5BC45'], 'novaE.overpressure': ['#ff7a24 #ffd23f', '#FF6A1E #FFE21F', '#DF7A2B #FFE29A'],
  'nova.sunder': ['#b06bff #e0b8ff', '#A84FFF #FFFFFF', '#8F76B8 #FFF3DC'],       'novaE.sunder': ['#d46bff #ffc46a', '#F048E0 #FFD21F', '#B76CAE #E5BC45'],
  laser:    ['#34e07a #c8ffdf', '#12D67E #FFFFFF', '#5AAE86 #FFF3DC'],
  'laser.lance': ['#c6ff4a #f6ffd8', '#7CE638 #FFFFFF', '#A6B64C #FFF3DC'],       'laserE.lance': ['#c8ff5a #5cf0c8', '#7CE638 #FFE21F', '#A6B64C #FFE29A'],
  'laser.prism': ['#ff5f8f #ffe14d #5fd0ff', '#FF5CB8 #FFE21F #18C8F8', '#DB8AA6 #E5BC45 #6CB0C8'], 'laserE.prism': ['#3dffc8 #fff2a0 #8fb4ff', '#10D0A0 #FFE21F #18C8F8', '#4FA39A #FFE29A #6CB0C8'],
  shield:   ['#39e3ff #d7f8ff', '#1FA8FF #FFFFFF', '#6CB0C8 #FFF3DC'],
  'shield.mirror': ['#a8f0ff #ffffff', '#C9F1FF #1FA8FF', '#DDF0F5 #6CB0C8'],     'shieldE.mirror': ['#39e3ff #ffd36a', '#1FA8FF #FFD21F', '#6CB0C8 #E5BC45'],
  'shield.ram': ['#5fb4ff #dcefff', '#1FA8FF #FFE21F', '#5C93C6 #FFE29A'],        'shieldE.ram': ['#6fc3ff #ffb35c', '#18C8F8 #FF9A1E', '#6CB0C8 #DF8A33'],
  tempest:  ['#6fa8ff #d2c4ff', '#6A6BFF #FFE21F', '#7C86C4 #FFE29A'],            tempestV: ['#b58cff #ffffff', '#A84FFF #FFE21F', '#8F76B8 #E2B03A'],
  meteor:   ['#ff8a3c #ffd98a', '#FF8A1E #FFE21F', '#DF8A33 #E2B03A'],            meteorV:  ['#7fc4ff #ffffff', '#1FA8FF #FFFFFF', '#5C93C6 #FFF3DC'],
  singularity: ['#b56bff #ffc07a', '#A84FFF #FF9A1E', '#8F76B8 #E2B03A'],         singularityV: ['#9fd4ff #ffffff', '#18C8F8 #FFFFFF', '#6CB0C8 #FFF3DC'],
  cryo:     ['#8fe6ff #ffffff', '#18C8F8 #FFFFFF', '#6CB0C8 #FFF3DC'],            cryoV:    ['#6fa6ff #cfe4ff', '#1FA8FF #C9F1FF', '#5C93C6 #DDF0F5'],
  chrono:   ['#8a5bff #e6dcff', '#6A6BFF #FFFFFF', '#7C86C4 #FFF3DC'],            chronoV:  ['#3dffa8 #dffff0', '#12D67E #FFE21F', '#5AAE86 #FFE29A'],
  annihilate: ['#ffcf3a #ffffff', '#FFD21F #FFFFFF', '#E5BC45 #FFF3DC'],          annihilateV: ['#fff0b8 #ffb02e', '#FFFFFF #FF5CB8', '#FFF3DC #DB8AA6'],
  goldrush: ['#ffd166 #fff3c4', '#FFD21F #FFFFFF', '#E5BC45 #FFF3DC'],            goldrushV: ['#7cf2a8 #e8fff0', '#12D67E #FFFFFF', '#5AAE86 #FFF3DC'],
  gravwell: ['#7b6bff #d5ceff', '#6A6BFF #FFFFFF', '#7C86C4 #FFF3DC'],            chain:    ['#ffb347 #fff1d6', '#FFA814 #FFFFFF', '#E29F33 #FFF3DC'],
};
const KINDS = Object.keys(PAL), CRIT = ['#ffd75a #ff9a3c', '#FFFFFF #FF8A1E', '#FFE29A #DF7A2B'];
let LK = null, prn = false, cm = false, INK = '#000000', PAPER = '#ffffff', OL = 0, KC = {}, STAMP = 0;      // the look; its ink, its paper, the width of its outline; STAMP grows with every change
const PICS = new Map(); let WANT = [];
function look() {
  const id = T ? T.id : ''; if (id === LK) return;
  LK = id; prn = !!id; cm = id === 'comic'; OL = cm ? 1.7 : 1; if (prn) { INK = T.ink.ink; PAPER = T.ink.paper; } else { INK = '#04060c'; PAPER = '#ffffff'; }
  KC = {}; PICS.clear(); GRD.clear(); STAMP++; clear(); if (WANT.length) want(WANT);
}
const inks = (list) => list[!prn ? 0 : cm ? 1 : 2].split(' ');
const K = (kind) => KC[kind] || (KC[kind] = inks(PAL[kind] || PAL.blaster));
const flat = (c) => (prn && T.col ? T.col(c) : c);

// ================================================================ how much: 3 = everything, 0 = the least a slow phone gets. calm = Reduced effects
let Q = 3, calm = false;
const CAPS = [46, 90, 160, 260];

// ================================================================ pictures of light and ink, baked once at double size. They point along +x.
// PD[name] = [x0, y0, x1, y1, bloom, paint(P)]. P.f(path, colour, alpha) fills, P.s(path, width, colour, alpha) strokes, P.h / P.hs = the white-hot heart (no outline of
// its own), P.d / P.ds = dark, P.fade = [x of nothing, x of everything] (light only). P.a P.b P.c: the colours it is asked for.
const PD = {};
function bake(D, a, b, c) {
  const S = 2, L = [], P = { a, b, c, prn, cm, fade: null, solid: 0 }, path = (p) => (typeof p === 'string' ? new Path2D(p) : p), put1 = (o) => { L.push(o); return P; };
  P.f = (p, col, al) => put1({ p: path(p), c: col || a, w: 0, al: al == null ? 1 : al, o: 1 }); P.s = (p, w, col, al) => put1({ p: path(p), c: col || a, w, al: al == null ? 1 : al, o: 1 });
  P.h = (p, al) => put1({ p: path(p), c: PAPER, w: 0, al: al == null ? 1 : al, o: 0, h: 1 }); P.hs = (p, w, al) => put1({ p: path(p), c: PAPER, w, al: al == null ? 1 : al, o: 0, h: 1 });
  P.d = (p, al) => put1({ p: path(p), c: INK, w: 0, al: al == null ? 1 : al, o: 0, d: 1 }); P.ds = (p, w, al) => put1({ p: path(p), c: INK, w, al: al == null ? 1 : al, o: 0, d: 1 });
  P.i = (p, col, al) => put1({ p: path(p), c: col || b, w: 0, al: al == null ? 1 : al, o: 0 }); P.is = (p, w, col, al) => put1({ p: path(p), c: col || b, w, al: al == null ? 1 : al, o: 0 });   // inside: a colour without an outline
  D[5](P);
  const w = D[2] - D[0], h = D[3] - D[1], cv = mk(w * S, h * S), g = cv.getContext('2d', prn ? { willReadFrequently: true } : undefined); g.setTransform(S, 0, 0, S, -D[0] * S, -D[1] * S); g.lineJoin = g.lineCap = 'round';
  const lay = (q) => { g.globalAlpha = q.al; if (q.w) { g.strokeStyle = q.c; g.lineWidth = q.w; g.stroke(q.p); } else { g.fillStyle = q.c; g.fill(q.p); } };
  if (prn) {
    g.strokeStyle = INK; for (const q of L) if (q.o) { g.lineWidth = q.w + OL * 2; g.stroke(q.p); }
    for (const q of L) lay(q);
    // print has no light round a picture: its empty margin goes, with one pixel to spare (a picture costs what it covers)
    const W = cv.width, H = cv.height, d = g.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < W; x++, i += 4) if (d[i]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; y1 = y + 1; }
    if (x1 > x0) { x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W, x1 + 1); y1 = Math.min(H, y1 + 1); const c2 = mk(x1 - x0, y1 - y0); c2.getContext('2d').drawImage(cv, -x0, -y0); return { c: c2, x: -D[0] - x0 / S, y: -D[1] - y0 / S, w: (x1 - x0) / S, h: (y1 - y0) / S }; }
  } else {
    if (D[4]) { for (const q of L) if (q.o) { g.shadowColor = q.c; g.shadowBlur = D[4] * S * 1.5; lay(q); } g.shadowBlur = 0; g.shadowColor = 'rgba(0,0,0,0)'; }     // the light round it first, then the colours as they are: laid over each other they stay readable
    for (const q of L) if (!q.d) lay(q);
    if (!P.solid) g.globalCompositeOperation = 'destination-out'; for (const q of L) if (q.d) lay(q);
    if (P.fade) { g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; const f = g.createLinearGradient(P.fade[0], 0, P.fade[1], 0); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = f; g.fillRect(D[0], D[1], w, h); }
  }
  return { c: cv, x: -D[0], y: -D[1], w, h };
}
function pic(name, a, b, c) { const k = name + '|' + a + '|' + b + '|' + c; let q = PICS.get(k); if (!q) { if (PICS.size > 150) PICS.clear(); PICS.set(k, q = bake(PD[name], a, b, c)); } return q; }
const pk = (name, kind) => { const k = K(kind); return pic(name, k[0], k[1], k[2]); };
// a picture at x, y, turned by (ca, sa), stretched kx, ky; no save / restore
function put(g, q, x, y, ca, sa, kx, ky) {
  g.transform(ca, sa, -sa, ca, x, y); g.drawImage(q.c, -q.x * kx, -q.y * ky, q.w * kx, q.h * ky); g.transform(ca, -sa, sa, ca, -(ca * x + sa * y), sa * x - ca * y);
}

// ================================================================ outlines
const poly = (pts, p) => { p = p || new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); return p; };
const spear = (a, r0, r1, w, p, at) => { const c = cos(a), s = sin(a), m = r0 + (r1 - r0) * (at == null ? 0.3 : at); return poly([[c * r0, s * r0], [c * m - s * w, s * m + c * w], [c * r1, s * r1], [c * m + s * w, s * m - c * w]], p); };   // a thin rhombus from r0 to r1
const circle = (r, x, y, p) => { p = p || new Path2D(); p.moveTo((x || 0) + r, y || 0); p.arc(x || 0, y || 0, r, 0, TAU); p.closePath(); return p; };
const hexa = (r, a0, p) => { const a = []; for (let i = 0; i < 6; i++) a.push([cos((a0 || 0) + i * TAU / 6) * r, sin((a0 || 0) + i * TAU / 6) * r]); return poly(a, p); };
const star = (n, r1, r2, a0, p) => { const a = []; for (let i = 0; i < n * 2; i++) { const t = (a0 || 0) + i * Math.PI / n, r = i & 1 ? r2 : r1; a.push([cos(t) * r, sin(t) * r]); } return poly(a, p); };
const hole = (p, r) => { p.moveTo(r, 0); p.arc(0, 0, r, 0, TAU, true); p.closePath(); return p; };
// rings of unit radius; th = 1 ... 0: how thick they still are
function teeth(n, th) { const p = new Path2D(), d = TAU / n, f = 1 - 0.075 * th; for (let i = 0; i < n; i++) { const a = i * d; p[i ? 'lineTo' : 'moveTo'](cos(a) * f, sin(a) * f); p.lineTo(cos(a + d / 2), sin(a + d / 2)); } p.closePath(); return hole(p, 1 - 0.15 * th); }
function tongues(n, th, lean, hi) { const p = new Path2D(), d = TAU / n, f = 1 - hi * th, m = 1 - hi * 0.45 * th; p.moveTo(f, 0); for (let i = 0; i < n; i++) { const a = i * d, q = i & 1 ? 1 - hi * 0.3 * th : 1; p.quadraticCurveTo(cos(a + d * 0.1) * m, sin(a + d * 0.1) * m, cos(a + d * lean) * q, sin(a + d * lean) * q); p.quadraticCurveTo(cos(a + d * 0.95) * m, sin(a + d * 0.95) * m, cos(a + d) * f, sin(a + d) * f); } p.closePath(); return hole(p, f - 0.05 * th); }
function fronts(n, gap, r0, r1) { const p = new Path2D(), d = TAU / n, l = d * (1 - gap), e = l * 0.10, m = (r0 + r1) / 2; for (let i = 0; i < n; i++) { const a = i * d; p.moveTo(cos(a) * m, sin(a) * m); p.arc(0, 0, r1, a + e, a + l - e); p.lineTo(cos(a + l) * m, sin(a + l) * m); p.arc(0, 0, r0, a + l - e, a + e, true); p.closePath(); } return p; }
function shards(n, th) { const p = new Path2D(), d = TAU / n; let s = 7; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < n; i++) { const a = i * d + q() * d * 0.2, l = d * (0.55 + 0.3 * q()), o = 1 - 0.06 * q(), h = (0.10 + 0.10 * q()) * th; poly([[cos(a) * (o - h * 0.4), sin(a) * (o - h * 0.4)], [cos(a + l * 0.45) * o, sin(a + l * 0.45) * o], [cos(a + l) * (o - h * 0.3), sin(a + l) * (o - h * 0.3)], [cos(a + l * 0.6) * (o - h), sin(a + l * 0.6) * (o - h)]], p); } return p; }
function rays(n, r0, r1, w, odd) { const p = new Path2D(); for (let i = 0; i < n; i++) spear(i * TAU / n, r0, i & 1 ? r0 + (r1 - r0) * odd : r1, w, p, 0.22); return p; }
function cracks(n, r0, r1) { const p = new Path2D(); let s = 31; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < n; i++) { let a = i * TAU / n + q() * 0.3, r = r0; p.moveTo(cos(a) * r, sin(a) * r); while (r < r1) { r = Math.min(r1, r + (r1 - r0) * (0.18 + 0.2 * q())); a += (q() - 0.5) * 0.34; p.lineTo(cos(a) * r, sin(a) * r); if (q() < 0.3) { p.lineTo(cos(a + 0.12) * (r + 0.08), sin(a + 0.12) * (r + 0.08)); p.moveTo(cos(a) * r, sin(a) * r); } } } return p; }
const SHP = new Map();
function shp(key, make) { let p = SHP.get(key); if (!p) { if (SHP.size > 260) SHP.clear(); SHP.set(key, p = make()); } return p; }
const soft = (w) => Math.min(w * 4.6, w + 11);      // the soft edge of a line of light: of a broad one it stays narrow
const step = (v) => Math.max(1, Math.ceil(clamp(v, 0, 1) * 8)) / 8;              // eight thicknesses are kept, not one per picture

// light that runs out towards the rim (or towards the middle): stops [radius, colour, alpha] in the unit space of an outline, kept by name. Original look, levels 2 and 3
const GRD = new Map(), rgba = (h, a) => 'rgba(' + parseInt(h.slice(1, 3), 16) + ',' + parseInt(h.slice(3, 5), 16) + ',' + parseInt(h.slice(5, 7), 16) + ',' + a + ')';
function fade(g, key, stops) {
  let q = GRD.get(key); if (q) return q; if (GRD.size > 160) GRD.clear(); const r0 = stops[0][0], r1 = stops[stops.length - 1][0]; q = g.createRadialGradient(0, 0, r0, 0, 0, r1);
  for (const s of stops) q.addColorStop(clamp((s[0] - r0) / (r1 - r0), 0, 1), rgba(s[1], s[2])); GRD.set(key, q); return q;
}
const FADE = {                                       // th: how thick the ring still is, c its colour, b the second
  teeth: (th, c, b) => [[1 - 0.16 * th, b, 1], [1 - 0.09 * th, c, 0.95], [1, c, 0.25]],
  tongues: (th, c, b) => [[1 - 0.26 * th, '#fff6d0', 1], [1 - 0.21 * th, b, 1], [1 - 0.12 * th, c, 0.95], [1, c, 0.35]],
  tongue2: (th, c, b) => [[1 - 0.17 * th, '#fff6d0', 1], [1 - 0.12 * th, b, 1], [1 - 0.05 * th, c, 0.9], [1, c, 0.35]],
  fronts: (th, c, b) => [[1 - 0.16 * th, c, 0.12], [1 - 0.05 * th, c, 0.8], [1, b, 1]],
  thin: (th, c, b) => [[1 - 0.06 * th, c, 0.3], [1, b, 1]], shards: null,
  rays: (th, c) => [[0, '#ffffff', 1], [0.22, c, 1], [0.7, c, 0.75], [1, c, 0]], disc: (th, c, b) => [[0.26, '#ffffff', 1], [0.31, '#fff0d0', 1], [0.37, b, 1], [0.45, b, 0.9], [0.52, c, 0.95], [0.60, c, 0.6], [0.70, c, 0]], tail: (th, c, b) => [[0, b, 1], [0.9, c, 0.95], [3.2, c, 0]], tail2: (th, c) => [[0, '#ffffff', 1], [0.8, c, 0.9], [2, c, 0]], spikes: (th, c, b) => [[0.72, c, 0.3], [0.86, c, 1], [1, b, 1]],
};
const fadeOf = (g, name, th, c, b) => (prn || Q < 2 || !FADE[name] ? null : fade(g, name + step(th) + c + b, FADE[name](step(th), c, b)));

// a unit outline at x, y, radius r: light with a soft edge of glow px, or flat ink with its line
function blot(g, p, x, y, r, rot, c, a, glow, sx, fd, bare) {      // bare: no line round it (it lies on something of its own)
  if (r < 0.5 || a <= 0.01) return; g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(r * (sx || 1), r); g.lineJoin = 'round';
  if (prn) { if (!bare) { g.strokeStyle = INK; g.lineWidth = OL * 2 / r; g.stroke(p); } g.fillStyle = c; g.fill(p); }
  else { if (glow && Q > 1) { g.globalAlpha = a * 0.22; g.strokeStyle = c; g.lineWidth = glow / r; g.stroke(p); } g.globalAlpha = a; g.fillStyle = fd || c; g.fill(p); }
  g.restore();
}
// strokes the path of g (or p) as a line of light, or as ink + colour + heart. a: 1 ... 0
function line(g, c, w, a, heart, p) {
  if (a <= 0.02) return; const st = () => { p ? g.stroke(p) : g.stroke(); };
  if (prn) { const q = w * (0.3 + 0.7 * a); g.globalAlpha = 1; g.strokeStyle = INK; g.lineWidth = q + OL * 2; st(); g.strokeStyle = c; g.lineWidth = q; st(); if (heart && q > 2.2) { g.strokeStyle = PAPER; g.lineWidth = q * 0.38; st(); } return; }
  g.strokeStyle = c; if (Q > 1) { g.globalAlpha = a * 0.13; g.lineWidth = soft(w); st(); } g.globalAlpha = a * (heart ? 0.55 : 0.9); g.lineWidth = heart ? w * 1.9 : w; st();
  if (heart) { g.strokeStyle = '#ffffff'; g.globalAlpha = a; g.lineWidth = w * 0.72; st(); } g.globalAlpha = 1;
}
// the same for a unit outline
function rim(g, p, x, y, r, rot, c, w, a, heart, sx) { if (r < 0.5 || a <= 0.02) return; g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(r * (sx || 1), r); g.lineJoin = 'bevel'; g.lineCap = 'square'; const q = 1 / r; lineK(g, c, w, a, heart, p, q); g.restore(); }      // ends cut square: round ones cost twice as much
function lineK(g, c, w, a, heart, p, k) {
  if (prn) { const q = w * (0.3 + 0.7 * a); g.strokeStyle = INK; g.lineWidth = (q + OL * 2) * k; g.stroke(p); g.strokeStyle = c; g.lineWidth = q * k; g.stroke(p); if (heart && q > 2.2) { g.strokeStyle = PAPER; g.lineWidth = q * 0.38 * k; g.stroke(p); } return; }
  g.strokeStyle = c; if (Q > 1) { g.globalAlpha = a * 0.13; g.lineWidth = soft(w) * k; g.stroke(p); } g.globalAlpha = a * (heart ? 0.55 : 0.9); g.lineWidth = (heart ? w * 1.9 : w) * k; g.stroke(p);
  if (heart) { g.strokeStyle = '#ffffff'; g.globalAlpha = a; g.lineWidth = w * 0.72 * k; g.stroke(p); } g.globalAlpha = 1;
}
const DISC = circle(1), HEX = hexa(1), HEXP = hexa(1, HP);

// ================================================================ the pictures
const ell = (x, y, rx, ry) => 'M' + (x + rx) + ' ' + y + 'A' + rx + ' ' + ry + ' 0 1 1 ' + (x - rx) + ' ' + y + 'A' + rx + ' ' + ry + ' 0 1 1 ' + (x + rx) + ' ' + y + 'Z';
// ---- shots
PD.dart = [-31, -12, 21, 12, 4, (P) => {                                          // Plasma Blaster: a dart with a swallow's tail
  P.f('M16 0L0 -4L-14 -2.6L-26 -7.2L-20.5 0L-26 7.2L-14 2.6L0 4Z'); P.i('M-13 -2.8L-26 -7.2L-20.5 0L-26 7.2L-13 2.8L-16 0Z', P.b, prn ? 1 : 0.85); P.h('M13.5 0L0 -1.5L-15 0L0 1.5Z'); P.fade = [-31, -14]; }];
const ZIG = [[21, 1.4], [-4, -7.4], [-3, -2], [-21, -2.2], [2, 7.4], [2.4, 2]], zigP = (a, z, p) => { const c = cos(a) * z, n = sin(a) * z; return poly(ZIG.map(q => [q[0] * c - q[1] * n, q[0] * n + q[1] * c]), p); };      // a stroke of lightning, lying down
PD.zig = [-27, -11, 25, 11, 4, (P) => { P.f(zigP(0, 1)); P.h('M15 1L-1 -4L0 -0.8L-14 -1.4L0 3.8L0.6 1Z'); P.fade = [-26, -12]; }];                                                                                       // Storm Fan
PD.halberd = [-58, -17, 44, 17, 5, (P) => {                                       // Lancer: one heavy lance, a guard behind its head
  P.f('M40 0L17 -9L20 -2.6L-44 -1.8L-52 0L-44 1.8L20 2.6L17 9Z'); P.f('M9 -13L13 -3L13 3L9 13L3.4 3L3.4 -3Z', P.b); P.h('M35 0L20.6 -4.4L22.4 -1.2L-34 -0.8L-34 0.8L22.4 1.2L20.6 4.4Z'); P.fade = [-58, -30]; }];
PD.flare = [-38, -13, 27, 13, 5, (P) => { P.f('M25 0L10.5 -2.7L5 -10.5L0.6 -2.6L-34 0L0.6 2.6L5 10.5L10.5 2.7Z'); P.h('M19 0L8.6 -1.4L5 -5.6L2 -1.3L-14 0L2 1.3L5 5.6L8.6 1.4Z'); P.fade = [-38, -18]; }];                                     // Corona: a star drawn out into a ray
PD.slug = [-24, -11, 12, 11, 3, (P) => { P.f('M8 -6.4L8 6.4L2.6 9L-4 3.8L-4 -3.8L2.6 -9Z', P.c || P.a); P.i('M6 -4.8L6 4.8L2.4 5.6L-1 2.6L-1 -2.6L2.4 -5.6Z', P.b); P.f('M-6 -5.4L-21 -4.4L-6 -2.4ZM-6 5.4L-21 4.4L-6 2.4Z', P.a); if (!P.c) P.h('M4.8 -3.4L4.8 3.4L2 3.6L2 -3.6Z'); }];      // Breacher: a blunt hammer of metal, wider than it is long
PD.shuri = [-14, -14, 14, 14, 4, (P) => { const a = []; for (let i = 0; i < 4; i++) { const t = i * HP; a.push([cos(t) * 11, sin(t) * 11], [cos(t + 0.42) * 4.2, sin(t + 0.42) * 4.2], [cos(t + 1.05) * 4.6, sin(t + 1.05) * 4.6]); } P.f(poly(a)); P.d(circle(1.9), 0.9); P.hs('M4 0L8.6 0M-4 0L-8.6 0M0 4L0 8.6M0 -4L0 -8.6', 1); }];           // Ricochet: a throwing star
PD.shard = [-15, -11, 16, 11, 3, (P) => { P.f('M14 -3L2 -8.6L-3 -4.4L-13 -6.6L-7.4 0.4L-10 8.6L0.6 3.6L5 5.4Z', P.a, P.prn ? 1 : 0.7); P.i('M14 -3L2 -8.6L-1.4 -0.6Z', P.b); P.s('M-13 -6.6L-1.4 -0.6L14 -3M-1.4 -0.6L-10 8.6', 1.1, P.prn ? P.b : '#ffffff'); }];                                                              // Shrapnel Storm: a splinter of steel
PD.glint = [-17, -11, 19, 11, 5, (P) => { P.f('M16 0L2 -7.6L-12 0L2 7.6Z', P.a, P.prn ? 1 : 0.6); P.s('M16 0L2 -7.6L-12 0L2 7.6Z', 1.6, P.a); P.i('M16 0L2 -7.6L-3.4 -4.6L7 1.2L2.6 3.4L5.4 5.8Z', P.b, 0.9); P.hs('M-7 0L2 -4.8', 1.4); P.fade = [-17, -8]; }];     // Mirror Plate: the shot flies back as a chip of glass
PD.bomblet = [-20, -10, 12, 10, 4, (P) => { P.f('M11.4 0L5.6 -3.2L-0.6 -3.2L-7.4 -9.8L-9.4 -8.6L-5.8 -2.2L-5.8 2.2L-9.4 8.6L-7.4 9.8L-0.6 3.2L5.6 3.2Z'); P.f('M-7.2 -1.8L-18.6 0L-7.2 1.8Z', P.b, P.prn ? 1 : 0.8); P.h('M8.4 0L4.6 -1.5L-3 -1.5L-3 1.5L4.6 1.5Z'); }];                                                              // what a cluster breaks into: little darts with fins
PD.ember = [-22, -10, 12, 10, 5, (P) => { P.f('M9.6 0C8.4 -4.6 4 -6 -1 -4.4C-7 -2.8 -11 -8 -20 -7C-14 -4 -12 -1.4 -7 0C-12 1.4 -14 4 -20 7C-11 8 -7 2.8 -1 4.4C4 6 8.4 4.6 9.6 0Z'); P.i('M7.4 0C6 -2.6 3 -3.2 -0.6 -1.6L-5 0L-0.6 1.6C3 3.2 6 2.6 7.4 0Z', P.b); }];      // Rail Dragons: a small warhead, a flame with a swallow's tail
PD.king = [-66, -27, 40, 27, 6, (P) => {                                          // Kingslayer: one great bolt of plasma that wears its crown behind it
  P.f('M37 0C27 -8.5 15 -13.6 0 -14.4L-13 -24L-14 -12.4L-32 -17.4L-26 -6.4L-60 0L-26 6.4L-32 17.4L-14 12.4L-13 24L0 14.4C15 13.6 27 8.5 37 0Z'); P.i('M31 0C23 -5 12 -8.6 -1 -8.6L-12 -14.6L-12.6 -6.6L-24 -8.6L-20 -2.6L-44 0L-20 2.6L-24 8.6L-12.6 6.6L-12 14.6L-1 8.6C12 8.6 23 5 31 0Z', P.b);
  P.h('M27 0C19 -2.6 9 -4 -2 -3.6L-16 0L-2 3.6C9 4 19 2.6 27 0Z'); P.fade = [-66, -30]; }];
PD.pel = [-23, -10, 12, 10, 5, (P) => { P.f('M1 -5.3A5.3 5.3 0 0 1 1 5.3C-5 5.3 -9 2 -18 0C-9 -2 -5 -5.3 1 -5.3Z'); P.h(ell(2, 0, 2.8, 2.8)); P.fade = [-22, -4]; }];      // Scatter Cannon: a round pellet that cools as it flies
PD.sun = [-18, -18, 18, 18, 5, (P) => {                                           // Supernova Burst: a small sun that turns
  let d = ''; for (let i = 0; i < 8; i++) { const a = i * TAU / 8, f = (t, r) => (cos(t) * r).toFixed(2) + ' ' + (sin(t) * r).toFixed(2); d += 'M' + f(a - 0.32, 6) + 'Q' + f(a + 0.02, 11) + ' ' + f(a + 0.5, 15) + 'Q' + f(a + 0.42, 9) + ' ' + f(a + 0.36, 6) + 'Z'; }
  P.f(d, P.a); P.f(ell(0, 0, 7.4, 7.4), P.prn ? P.b : '#ff9a1f'); P.i(ell(0, 0, 5.2, 5.2), P.prn ? P.a : P.b); }];
PD.jet = [-26, -8, 5, 8, 4, (P) => { P.f('M0 -2.6C-5 -3.4 -11 -1.6 -21 0C-11 1.6 -5 3.4 0 2.6Z'); P.h('M0 -1.3C-4 -1.7 -7 -.8 -12 0C-7 .8 -4 1.7 0 1.3Z'); P.fade = [-26, -7]; }];     // the flame behind a homing missile
PD.jetD = [-44, -15, 8, 15, 6, (P) => { P.f('M1 -5C-8 -9 -13 -3 -20 -7.5C-18 -2 -27 -2.6 -39 2C-27 4 -20 3 -17 7.5C-12 4 -7 8 1 5Z'); P.i('M1 -2.8C-8 -4.6 -13 0 -25 1C-13 3 -7 4.6 1 2.8Z', P.b); P.h('M1 -1.4C-5 -2 -8 0 -13 .4C-8 1.6 -4 2 1 1.4Z'); }];
PD.jetH = [-40, -9, 5, 9, 5, (P) => { P.f('M1 -3.4L-9 -2.6L-34 -5.4L-14 0L-34 5.4L-9 2.6L1 3.4Z'); P.h('M1 -1.6L-8 -1.2L-18 -1.4L-10 0L-18 1.4L-8 1.2L1 1.6Z'); P.fade = [-40, -12]; }];                                                          // Hunter-Killer: a forked afterburner
PD.spark = [-15, -6, 13, 6, 3, (P) => { P.f('M10 0L0 -2L-12 0L0 2Z'); if (!P.cm) P.h('M8 0L0 -0.8L-6 0L0 0.8Z'); P.fade = [-15, -2]; }];
PD.puff = [-18, -17, 18, 17, 4, (P) => { const s = P.prn ? 1 : 0.32; P.f(ell(0, 0, 8, 8) + ell(7, -4, 6, 6) + ell(-7, -4, 6, 6) + ell(-5, 6, 6, 6) + ell(6, 6, 5, 5), P.b, s); }];
// ---- at the gun
PD.mzFork = [-6, -16, 34, 16, 5, (P) => { P.f(spear(0, 0, 28, 3.4)); P.f(spear(0.55, 1, 18, 2.8), P.b); P.f(spear(-0.55, 1, 18, 2.8), P.b); P.h(spear(0, 0, 18, 1.5)); }];
PD.mzKing = [-14, -30, 54, 30, 6, (P) => { P.s(ell(0, 0, 6.4, 23), 3.2, P.a); P.s(ell(15, 0, 4.4, 14.5), 2.6, P.b); P.f('M-6 -4.4L46 0L-6 4.4Z'); P.h('M-2 -1.8L34 0L-2 1.8Z'); }];      // two rings of plasma, and the bolt through them
PD.mzFan = [-6, -24, 34, 24, 5, (P) => { const a = [[0, 0]]; for (let i = 0; i < 11; i++) { const t = -0.68 + i * 0.136, r = i & 1 ? 28 : 16; a.push([cos(t) * r, sin(t) * r]); } P.f(poly(a)); const b = [[2, 0]]; for (let i = 0; i < 7; i++) { const t = -0.44 + i * 0.147, r = i & 1 ? 17 : 10; b.push([cos(t) * r, sin(t) * r]); } P.h(poly(b)); }];
PD.mzSun = [-10, -30, 34, 30, 5, (P) => { const p = new Path2D(); for (let i = 0; i < 7; i++) spear(-1.2 + i * 0.4, 13, i & 1 ? 21 : 29, 2.4, p); P.f(p, P.b); P.s('M3.6 -10.4A11 11 0 0 1 3.6 10.4', 3.2, P.a); P.hs('M4 -9A10 10 0 0 1 4 9', 1.2); }];
PD.mzClaw = [-6, -24, 36, 24, 5, (P) => { for (const s of [-1, 1]) { const m = (y) => (y * s).toFixed(1); P.f('M0 0C8 ' + m(-3) + ' 14 ' + m(-9) + ' 12 ' + m(-20) + 'C24 ' + m(-13) + ' 26 ' + m(-3) + ' 14 0Z'); } P.i('M0 0C9 -4 18 -4 30 0C18 4 9 4 0 0Z', P.b); }];
PD.mzLance = [-8, -19, 44, 19, 5, (P) => { P.f(spear(0, 0, 40, 4.6)); P.f('M6 -3L3 -17L12 -12L13 -3ZM6 3L3 17L12 12L13 3Z', P.b); P.h(spear(0, 0, 26, 2)); }];
PD.mzStorm = [-6, -30, 34, 30, 5, (P) => { const p = new Path2D(); for (const a of [-1.05, -0.35, 0.35, 1.05]) poly(ZIG.map(q => [(q[0] * 0.5 + 18) * cos(a) - q[1] * 0.6 * sin(a), (q[0] * 0.5 + 18) * sin(a) + q[1] * 0.6 * cos(a)]), p); P.f(p, P.a); P.h(ell(3, 0, 4.4, 4.4)); }];
PD.mzBreach = [-6, -24, 38, 24, 5, (P) => { P.f('M-2 -5L16 -20L31 -14L22 0L31 14L16 20L-2 5Z'); P.f('M27 -4L35 -9L34 0L35 9L27 4Z', P.b); P.h('M2 -3L14 -10L19 -7L14 0L19 7L14 10L2 3Z'); }];
PD.mzRic = [-6, -20, 32, 20, 5, (P) => { for (const q of [[9, 2.6, 0.75], [17, 2.4, 0.62], [25, 2, 0.5]]) P.s('M' + cos(q[2]) * q[0] + ' ' + -sin(q[2]) * q[0] + 'A' + q[0] + ' ' + q[0] + ' 0 0 1 ' + cos(q[2]) * q[0] + ' ' + sin(q[2]) * q[0], q[1], P.a); P.h(ell(3, 0, 3, 3)); }];
PD.mzShrap = [-8, -26, 38, 26, 5, (P) => { P.f('M4 -3L18 -5L10 1ZM14 -9L26 -20L19 -5ZM20 0L35 -4L27 4ZM13 7L20 21L22 6ZM3 -9L6 -21L10 -10ZM3 8L4 19L9 10Z'); P.h('M0 -3L12 0L0 3Z'); }];
PD.mzKick = [-8, -18, 34, 18, 4, (P) => { P.f('M30 -15L10 -4L10 4L30 15L20 0Z', P.b); P.f('M22 0L6 -5L-3 0L6 5Z', P.a); }];
PD.mzPop = [-18, -22, 26, 22, 4, (P) => { const z = P.prn ? 1 : 0.5; P.f(ell(2, -11, 8, 8) + ell(2, 11, 8, 8) + ell(13, 0, 8.6, 8.6), P.b, z); P.f(ell(3, 0, 6, 6), P.a, P.prn ? 1 : 0.8); }];
// ---- where a hit lands. +x looks back at the gun
PD.cross = [-16, -13, 22, 13, 5, (P) => { const p = spear(0, 0, 18, 2.6); spear(Math.PI, 0, 12, 2.4, p); spear(HP, 0, 10, 2.2, p); spear(-HP, 0, 10, 2.2, p); P.f(p); P.h(ell(0, 0, 2.6, 2.6)); }];
PD.needle = [-38, -13, 38, 13, 5, (P) => { P.s('M0 -9.5L11.5 0L0 9.5L-11.5 0Z', 1.9, P.b); P.f('M34 0L2 -2.5L-34 0L2 2.5Z'); P.hs('M-22 0L22 0', 1); }];
PD.rift = [-34, -19, 30, 19, 5, (P) => { P.f('M-30 -2.4Q-6 -21 26 -5Q0 -9.6 -30 -2.4Z'); P.f('M-30 2.4Q-6 21 26 5Q0 9.6 -30 2.4Z'); P.f('M22 0L-4 -2.2L-24 0L-4 2.2Z', P.b); }];                                                              // Lancer: the wound it opens
PD.splat = [-37, -28, 30, 28, 5, (P) => { P.f('M-8 0C-6 -11 4 -21 24 -25C14 -17 9 -9 9 0C9 9 14 17 24 25C4 21 -6 11 -8 0Z'); P.f('M-33 0L-8 -3.6L2 0L-8 3.6Z', P.b); P.f('M-13 -13L-20 -22L-8 -18ZM-13 13L-20 22L-8 18Z', P.b); P.h('M-5 0C-3 -7 3 -13 12 -17C7 -11 5 -6 5 0C5 6 7 11 12 17C3 13 -3 7 -5 0Z'); }];      // Kingslayer: plasma splashes back from the wound
PD.brand = [-10, -11, 17, 11, 3, (P) => { P.f('M13 -8L-7 0L13 8L6.5 0Z'); P.h('M8 -3.6L-2.4 0L8 3.6L4.4 0Z', 0.85); }];                                                                                                                                    // ... and one blade for every hit closes in on the foe
PD.zap = [-20, -20, 20, 20, 5, (P) => { P.f(zigP(0.8, 0.86)); P.f(zigP(-0.8, 0.86), P.b); P.h(ell(0, 0, 2.4, 2.4)); }];                                                                                                                              // Storm Fan: two strokes that cross
PD.nimbus = [-27, -21, 13, 21, 5, (P) => { const p = new Path2D(); for (let i = -2; i <= 2; i++) spear(Math.PI + i * 0.5, 10, 25 - Math.abs(i) * 3, 2.2, p); P.f(p); P.s(circle(6.6), 2.3, P.b); }];                                                      // Corona: a ring with rays behind it
PD.breach = [-24, -22, 15, 22, 4, (P) => { P.f('M2 -20L9 -18L8 -6L1 -5ZM2 20L9 18L8 6L1 5Z'); P.f('M-20 0L-4 -5L4 0L-4 5Z', P.b); P.f('M-9 -14L-3 -12L-7 -8ZM-9 14L-3 12L-7 8Z'); }];                                                                    // Breacher: a wall with a hole in it
PD.bounce = [-22, -19, 25, 16, 4, (P) => { P.s('M22 -11L1 4L-12 -8', 2.8, P.a); P.f('M-19 -14L-8.6 -11.6L-15 -4.6Z', P.a); P.s('M-9 12L13 10.6', 2.4, P.b); }];                                                                                    // Ricochet: in, and out again
PD.burr = [-22, -22, 22, 22, 4, (P) => { P.f('M3 -2L18 -7L10 2ZM-1 -4L4 -19L-6 -9ZM-4 0L-19 -5L-10 5ZM-1 4L-8 18L4 9Z'); P.f('M4 3L16 12L5 11Z', P.b); P.h('M3 0L-1 -3L-3 1L0 3Z'); }];                                                           // Shrapnel Storm
PD.pow = [-25, -21, 27, 21, 5, (P) => { P.f('M25 -1L11 -5L13 -17L3 -8L-7 -19L-8 -7L-23 -7L-12 0L-21 11L-8 7L-5 18L4 8L15 14L11 5Z'); P.h('M13 -1L5 -3L3 -6L-2 -4L-8 -3L-5 0L-7 4L-1 4L4 5L6 2Z'); }];                                                 // Hunter-Killer: one heavy blow
PD.tri = [-21, -19, 20, 19, 4, (P) => { let d = ''; for (let i = 0; i < 3; i++) { const a = i * TAU / 3, f = (r, o) => (cos(a + o) * r).toFixed(1) + ' ' + (sin(a + o) * r).toFixed(1); d += 'M' + f(4, 0) + 'L' + f(12, -0.36) + 'Q' + f(21, -0.2) + ' ' + f(18, 0) + 'Q' + f(21, 0.2) + ' ' + f(12, 0.36) + 'Z'; } P.f(d); P.h(ell(0, 0, 2.4, 2.4)); }];     // Cluster Warheads: it breaks into three
PD.jaws = [-21, -20, 21, 20, 5, (P) => { for (const e of [-1, 1]) { const y = (v) => (v * e).toFixed(1); P.f('M-18 ' + y(-4) + 'Q0 ' + y(-28) + ' 18 ' + y(-4) + 'L13 ' + y(-8) + 'L10 ' + y(-1) + 'L5.6 ' + y(-9.6) + 'L1.6 ' + y(-1) + 'L-3 ' + y(-9.6) + 'L-7 ' + y(-1) + 'L-11.6 ' + y(-8) + 'Z', e < 0 ? P.a : P.b); } }];                         // Wyvern Pair: a bite
PD.fault = [-25, -20, 25, 20, 4, (P) => { P.f('M-23 -3L-15 -7L-9 -2.6L-1 -8L7 -3.6A15 15 0 0 0 -23 -3Z'); P.f('M23 3L15 7L9 2.6L1 8L-7 3.6A15 15 0 0 0 23 3Z', P.b); }];                                                                             // Faultline: a disc that has slipped along its crack
PD.mesh = [-22, -22, 22, 22, 4, (P) => { P.s('M-19 -4.4L19 -4.4M-19 4.4L19 4.4M-4.4 -19L-4.4 19M4.4 -19L4.4 19', 1.9, P.a); P.h('M-2.4 -2.4L2.4 -2.4L2.4 2.4L-2.4 2.4Z'); }];                                                                                    // Live Grid
PD.post = [-9, -9, 9, 9, 4, (P) => { P.f('M0 -6.4L6.4 0L0 6.4L-6.4 0Z', P.a); P.i('M0 -3.4L3.4 0L0 3.4L-3.4 0Z', P.b); }];                                                                                                                                 // ... and what its wires hold on to
PD.glass = [-15, -20, 20, 20, 5, (P) => { P.s('M0 -16L9 0L0 16L-9 0Z', 2, P.a); P.f('M0 -16L9 0L0 16Z', P.a, P.prn ? 1 : 0.75); P.f('M11 -11L17 -15L15 -8ZM11 11L17 15L15 8Z', P.b); P.hs('M2.4 -8L5.8 -2', 1.6); }];                               // Mirror Plate
PD.thud = [-24, -19, 11, 19, 4, (P) => { P.f('M2 -7.4A7.4 7.4 0 0 0 2 7.4Z'); P.s('M-6.6 -9.6A12.6 12.6 0 0 0 -6.6 9.6', 3, P.a); P.s('M-12.4 -13.6A19 19 0 0 0 -12.4 13.6', 2.4, P.b); }];                                                          // Ram Plate: a dull blow
PD.fling = [-28, -17, 24, 17, 5, (P) => { P.f('M-25 0L-8 -13L-11 -4L6 -4L6 4L-11 4L-8 13Z'); P.f('M9 -3.4L21 -2.2L9 3.4ZM2 -8L16 -11L4 -5.4ZM2 8L16 11L4 5.4Z', P.b); }];                                                                             // Comet Hull: thrown aside
PD.lock = [-27, -27, 27, 27, 3, (P) => { const p = new Path2D(); for (let i = 0; i < 4; i++) { const a = i * HP, c = cos(a), n = sin(a), q = (r, o) => [c * r - n * o, n * r + c * o]; poly([q(16, 0), q(25, -4.6), q(22.6, 0), q(25, 4.6)], p); } P.f(p, P.a); }];      // Hunter-Killer: whom they want
PD.splint = [-8, -20, 24, 20, 4, (P) => { P.f('M5 -1.6L19 -3L12 2.6Z'); P.f('M4 4L15 12L6 10Z', P.b); P.f('M4 -5L12 -15L9 -5Z', P.b); P.h('M8 -.8L15 -1.8L11 1Z'); }];
PD.brk = [-4, -17, 20, 17, 5, (P) => { P.f('M5 -12.6A14 14 0 0 1 5 12.6A34 34 0 0 0 5 -12.6Z'); P.hs('M9.5 -7.6A12 12 0 0 1 9.5 7.6', 1.3); }];
PD.slash = [-52, -14, 52, 11, 5, (P) => { P.f('M-46 4Q0 -13 46 4Q0 -3.5 -46 4Z'); P.h('M-30 0Q0 -9.6 30 0Q0 -5 -30 0Z'); }];
PD.slash2 = [-46, -40, 46, 40, 5, (P) => { P.f('M-38 -26Q6 -6 34 30Q-6 6 -38 -26Z'); P.f('M38 -26Q-6 -6 -34 30Q6 6 38 -26Z', P.b); P.h(ell(0, 0, 3, 3)); }];
PD.hexw = [-17, -17, 17, 17, 5, (P) => { P.s(hexa(12.5), 2.6, P.a); P.hs(hexa(12.5), 0.9); P.s(hexa(6), 1.4, P.a, 0.7); }];
PD.tooth = [-10, -14, 16, 14, 4, (P) => { P.f('M12 0L0 -11L-5 -8.6L3 0L-5 8.6L0 11Z'); if (!P.prn) P.h('M10 0L1 -7.6L-1 -6.8L5.4 0L-1 6.8L1 7.6Z', 0.7); }];
PD.tooth2 = [-22, -18, 20, 18, 4, (P) => { P.f('M16 0L2 -14L-6 -14L5 0L-6 14L2 14Z'); P.f('M1 0L-11 -12L-18 -12L-9 0L-18 12L-11 12Z', P.b); }];
PD.crk = [-21, -20, 14, 22, 4, (P) => { const d = 'M0 0L7 -7L5 -11L11 -17M0 0L-8 -3L-12 2L-18 0M0 0L4 8L-1 12L3 19'; P.s(d, 2.5, P.a); P.hs(d, 0.9); }];
PD.tong = [-12, -21, 12, 8, 4, (P) => { P.f('M0 3C-6.4 3 -7.8 -2.6 -5 -7.4C-4.2 -4.6 -3 -4.2 -2.2 -5.8C-1.4 -10 0 -13.6 3.8 -17C3 -12 7.6 -9 7.2 -2.6C6.8 1.4 3.6 3 0 3Z'); P.i('M.4 2.2C-2.8 2.2 -3.8 -1 -2.2 -3.8C-1.2 -2.2 .4 -4.2 1.6 -8C2.4 -5.2 4.6 -3.8 4.2 -.9C3.8 1.4 2.2 2.2 .4 2.2Z', P.b); }];
PD.fleur = [-18, -23, 28, 23, 4, (P) => { P.f('M-3 0C3 -6 13 -5.4 24 0C13 5.4 3 6 -3 0Z'); for (const s of [-1, 1]) { const m = (y) => (y * s).toFixed(1); P.f('M-5 ' + m(-4) + 'C0 ' + m(-12) + ' 6 ' + m(-18) + ' 17 ' + m(-19) + 'C11 ' + m(-14) + ' 10 ' + m(-9) + ' 2 ' + m(-3) + 'Z'); } P.f('M-8 -10L-14 -7L-9 0L-14 7L-8 10L-2 0Z', P.b); P.i('M1 0C5 -2.8 10 -2.6 16 0C10 2.6 5 2.8 1 0Z', P.b); }];
PD.coil = [-18, -18, 18, 18, 4, (P) => { P.s('M8 2L8 13M-8 -2L-8 -13M-2 8L-13 8M2 -8L13 -8', 2, P.b); P.s(circle(8), 2.4, P.a); P.h(ell(0, 0, 2.2, 2.2)); }];
PD.diam = [-14, -20, 14, 20, 5, (P) => { P.f('M0 -17L8.5 -3L-8.5 -3Z'); P.f('M0 17L8.5 3L-8.5 3Z'); P.hs('M-12 0L12 0', 1.6); }];
PD.slit = [-14, -21, 14, 21, 5, (P) => { P.f('M-4 -18C3 -8 3 8 -4 18C-10 8 -10 -8 -4 -18Z'); P.f('M7 -11.5C11.5 -5 11.5 5 7 11.5C4 5 4 -5 7 -11.5Z', P.b); P.h('M-4 -10C-1.4 -4 -1.4 4 -4 10C-6.6 4 -6.6 -4 -4 -10Z'); }];      // Pulsar: a slit the beam has burnt
PD.fan3 = [-6, -20, 30, 20, 4, (P) => { P.f(spear(-0.5, 3, 24, 2.6), P.a); P.f(spear(0, 3, 26, 2.6), P.b); P.f(spear(0.5, 3, 24, 2.6), P.c); }];
PD.spect = [-20, -13, 20, 13, 4, (P) => { P.f('M-7 -9L-1 0L-7 9L-13 0Z', P.a); P.f('M0 -11L7 0L0 11L-7 0Z', P.b); P.f('M7 -9L13 0L7 9L1 0Z', P.c); }];
PD.cres = [-16, -34, 40, 34, 6, (P) => { P.f('M-6 -30Q46 0 -6 30Q22 0 -6 -30Z'); P.is('M-4 -28Q43 0 -4 28', 2.4, P.b); }];                                                    // the blade of Riposte Field
// ---- ultimates
PD.fork = [-13, -22, 14, 22, 5, (P) => { P.f('M6 -19L-8 3L-1 3L-6 19L10 -4L2 -4Z'); P.h('M3.4 -11L-3.4 .8L1.6 .8L-1.6 10L5.4 -2L0.6 -2Z'); }];
PD.trid = [-16, -26, 16, 22, 5, (P) => { P.s('M0 18L0 -14M-10 -10C-10 1 -5 4 0 4C5 4 10 1 10 -10', 2.8, P.a); P.f('M0 -24L-4 -13L4 -13ZM-10 -19L-13.4 -9L-6.6 -9ZM10 -19L13.4 -9L6.6 -9Z'); P.hs('M0 14L0 -10', 1); }];
PD.cloud = [-58, -36, 58, 34, 0, (P) => { P.solid = 1;
  const b = ell(-34, 6, 17, 15) + ell(-14, -8, 22, 20) + ell(13, -9, 24, 21) + ell(36, 5, 18, 15) + ell(0, 11, 24, 15), hi = ell(-18, -13, 15, 11) + ell(9, -15, 17, 11) + ell(35, 0, 10, 7) + ell(-36, 2, 10, 7);
  if (P.prn) { P.f(b, P.cm ? '#5B5FD9' : '#5C6A9E'); P.i(hi, P.cm ? '#C9CBFF' : '#C9CDE6'); P.ds('M-30 13Q-22 19 -12 14M4 18Q16 23 26 14', P.cm ? 2.4 : 1.2); }
  else { P.f(b, '#1d2644', 0.92); P.f(ell(-34, 4, 14, 11) + ell(-15, -10, 18, 15) + ell(12, -12, 20, 15) + ell(35, 3, 14, 11), '#33426f', 0.9); P.f(hi, '#5b6ea8', 0.75); P.s('M-46 14Q-30 22 -14 22M2 25Q22 26 42 17', 2, P.a, 0.8); } }];
PD.crater = [-110, -78, 110, 78, 0, (P) => { P.solid = 1; const p = new Path2D(); let s = 3; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, a = []; for (let i = 0; i < 26; i++) { const r = 0.84 + 0.16 * q(); a.push([cos(i * TAU / 26) * 100 * r, sin(i * TAU / 26) * 70 * r]); } poly(a, p);
  const v = 'M-62 -6L-34 4L-12 -4L14 6L40 -6L70 4M-12 -4L-20 -34M14 6L6 44M40 -6L52 -34M-34 4L-46 34';
  if (P.prn) { P.f(p, P.cm ? '#3A1509' : '#352211'); P.is(v, P.cm ? 5 : 3, P.a); } else { P.f(p, '#0a0609', 0.66); P.s(ell(0, 0, 66, 45), 9, '#1b1012', 0.8); P.s(v, 3, '#000000', 0.7); } }];
PD.glowc = [-110, -78, 110, 78, 0, (P) => { P.solid = 1; const v = 'M-62 -6L-34 4L-12 -4L14 6L40 -6L70 4M-12 -4L-20 -34M14 6L6 44M40 -6L52 -34M-34 4L-46 34'; if (!P.prn) { P.s(v, 9, P.a, 0.3); P.s(v, 5, P.a, 0.6); P.s(v, 2, P.b, 0.95); } }];
PD.chip = [-10, -10, 10, 10, 0, (P) => { P.solid = 1; P.f('M-7 -3L0 -7.5L7.5 -2L5 5.5L-4.5 6.5Z', P.prn ? P.a : '#4a3a34'); P.i('M-7 -3L0 -7.5L7.5 -2L0 0Z', P.prn ? P.b : '#9a7458'); if (!P.prn) P.is('M-4.5 6.5L0 0L5 5.5', 1.2, P.a); }];
PD.nail = [-14, -7, 16, 7, 0, (P) => { P.solid = 1; P.f('M14 0L2 -4.6L-11 -2.6L-8 3L3 4.4Z', P.prn ? P.a : '#55647c'); P.i('M14 0L2 -4.6L-11 -2.6L1 0Z', P.prn ? P.b : '#c3d0e2'); }];
PD.icech = [-8, -13, 8, 13, 4, (P) => { P.f('M0 -10L5 -1L1 10L-5 2Z'); P.h('M0 -10L5 -1L0 1Z', 0.8); }];
PD.icecl = [-22, -27, 22, 9, 4, (P) => {                                          // Cryo Nova: crystals grow on what it froze
  const s = P.prn ? 1 : 0.62; P.f('M-3 4L-16 -5L-19 -15L-10 -11L0 1Z', P.a, s); P.f('M3 4L15 -3L19 -11L11 -10L0 1Z', P.a, s); P.f('M-5 5L-5.6 -13L0 -23L5.6 -13L5 5Z', P.a, s); P.i('M0 -23L5.6 -13L5 5L1 4L1 -13Z', P.b, P.prn ? 0.9 : 0.55); P.hs('M-5.6 -13L0 -23L5.6 -13M-16 -5L-19 -15L-10 -11', 1); }];
PD.block = [-25, -26, 25, 26, 4, (P) => {                                         // Permafrost: a block of ice, cut square
  P.s(hexa(21, HP), 2.4, P.b, 1); P.f(hexa(21, HP), P.a, P.prn ? 0.42 : 0.30); P.is('M0 0L0 21M0 0L18.2 -10.5M0 0L-18.2 -10.5', 1.8, P.b, 0.95); P.hs('M-13 -13L0 -20.4L13 -13', 1.2); P.is('M-12 -1L-5 5M6 6L13 0', 1.3, P.b, 0.8); }];
PD.pillar = [-10, -36, 10, 10, 5, (P) => { P.f('M-7 5L-7 -20L-1 -32L6 -23L7 5L0 9Z', P.a, P.prn ? 1 : 0.7); P.i('M-1 -32L6 -23L7 5L0 9L0 -20Z', P.b, 0.8); P.hs('M-7 -20L0 -20L6 -23', 1); }];
PD.chev = [-13, -12, 11, 12, 4, (P) => { P.f('M8 0L-3 -9L-9 -9L1.5 0L-9 9L-3 9Z'); P.h('M6 0L-2 -6.4L-4 -6.4L3 0L-4 6.4L-2 6.4Z', 0.8); }];
PD.sunx = [-28, -28, 28, 28, 5, (P) => { const p = new Path2D(); for (let i = 0; i < 4; i++) spear(i * HP, 8, 25, 3, p); P.f(p, P.a); const d = new Path2D(); for (let i = 0; i < 4; i++) spear(i * HP + 0.785, 9, 16, 2.4, d); P.f(d, P.a); P.s(circle(6.5), 2.4, P.a); P.h(ell(0, 0, 3, 3)); }];
PD.ret = [-24, -24, 24, 24, 4, (P) => { let d = ''; for (let i = 0; i < 4; i++) { const a = i * HP + 0.3, b = (i + 1) * HP - 0.3; d += 'M' + cos(a) * 17 + ' ' + sin(a) * 17 + 'A17 17 0 0 1 ' + cos(b) * 17 + ' ' + sin(b) * 17; } P.s(d, 2.6, P.b); P.s('M21 0L10 0M-21 0L-10 0M0 21L0 10M0 -21L0 -10', 2, P.a); P.h(ell(0, 0, 2, 2)); }];
[['run0', 'M-4 7L-4 -7L4.5 -2L-4 2.5'], ['run1', 'M0 7L0 -7M-5 -2L0 -7L5 -2M-4 4L4 4'], ['run2', 'M-5 -7L5 7M5 -7L-5 7M0 -7L0 -3'], ['run3', 'M-4 -7L-4 7M4 -7L4 7M-4 -1.5L4 1.5']].forEach(q => { PD[q[0]] = [-10, -12, 10, 12, 4, (P) => { P.s(q[1], 2.4, P.a); P.hs(q[1], 0.9); }]; });
// ---- the plates of the shield
PD.plate = [-9, -16, 10, 16, 4, (P) => { const d = 'M5 -9L5 9L0 12.6L-5 9L-5 -9L0 -12.6Z'; P.f(d, P.a, P.prn ? 1 : 0.38); P.s(d, 1.7, P.a, P.prn ? 0.01 : 1); P.hs('M4.4 -8L4.4 8', 1.5); if (P.prn) P.i('M-2 -7L1.6 -7L1.6 7L-2 7Z', P.b, 0.55); }];
PD.plateE = [-13, -21, 18, 21, 4, (P) => { const d = 'M14 -18C3 -12.6 -2 -6 -2 0C-2 6 3 12.6 14 18C-1 18 -10 10 -10 0C-10 -10 -1 -18 14 -18Z'; P.f(d, P.b, P.prn ? 1 : 0.85); P.hs('M8 -16.4C-1.6 -12.6 -6.6 -6.6 -6.6 0', 1.3); P.f('M13 0L6 -4.6L1.2 0L6 4.6Z', P.a); P.h('M10.4 0L6 -2.7L6 0Z'); }];      // Riposte Field: dishes that catch a blow and throw it back, a crystal at the focus
PD.plateM = [-11, -9, 23, 9, 4, (P) => { const d = 'M21 0L2 -6.4L-8 0L2 6.4Z'; P.f(d, P.a, P.prn ? 1 : 0.5); P.s(d, 1.6, P.a, P.prn ? 0.01 : 1); P.i('M21 0L2 6.4L-8 0Z', P.b, P.prn ? 0.9 : 0.6); P.hs('M-3 -1.6L8 -3', 1.4); }];                                                                 // Mirror Plate: long crystals, cut and polished
PD.plateR = [-12, -18, 17, 18, 4, (P) => { P.f('M15 0L-1.6 -15L-9 -13L2.6 0L-9 13L-1.6 15Z', P.a, P.prn ? 1 : 0.85); P.i('M11.6 0L-1.8 -11.6L-4.4 -11L6 0L-4.4 11L-1.8 11.6Z', P.b); }];                                                                                       // Ram Plate: a ploughshare
PD.plateC = [-13, -13, 17, 27, 4, (P) => { P.f('M9 4C10 12 6 16 5 25C2 19 1 20 -2 14C-4 11 -7 9 -7 3Z', P.b, P.prn ? 1 : 0.85); P.f('M14 -3L6 -11L-6 -9L-9 1L-6 6L9 6Z', P.a); P.i('M14 -3L6 -11L3 -4L9 6Z', P.prn ? PAPER : '#ffffff', 0.75); P.i('M7 7.5C7 12 4.6 14 4 19C2.4 15 -1 13 -2 8Z', P.prn ? PAPER : '#fff6d8', 0.9); }];   // Comet Hull: a heavy prow plate, its flame streams behind it as it turns
PD.slot = [-9, -16, 10, 16, 2, (P) => { P.s('M4 -9L4 9L0 12L-4 9L-4 -9L0 -12Z', 1, P.a, P.prn ? 0.7 : 0.35); }];
PD.sliver = [-9, -9, 11, 9, 4, (P) => { P.f('M8 0L-3 -6L-6 3Z', P.a, P.prn ? 1 : 0.7); P.hs('M8 0L-3 -6', 1.1); }];

// ================================================================ pieces: everything that lives for a moment
let N = [], POOL = [], CX = 0, CY = 0, V0 = -1e9, V1 = 1e9, V2 = -1e9, V3 = 1e9;      // CX, CY: the ship; V: the visible box (screen units of the world layer)
const NIL = {};                                      // handed out when the list is full, so that nobody has to ask
function add(f, x, y, life, pri) {
  if (N.length >= (pri ? 700 : CAPS[Q])) return NIL;
  const p = POOL.pop() || {}; p.f = f; p.x = x; p.y = y; p.life = life; p.t = 0; p.d = 0; p.vx = p.vy = p.drag = p.vr = p.rot = 0; p.s0 = p.s1 = p.sx = p.a = 1; p.R = 60; p.u = 0; p.o = 0; p.fw = 0; p.q = null; p.k = ''; p.c = p.b = ''; p.n = 0; p.hold = 0; p.path = null; p.w = 2; p.ang = 0; p.len = 0; p.x2 = p.y2 = 0;
  N.push(p); return p;
}
function update(dt) {
  if (!(dt > 0)) return; if (dt > 0.1) dt = 0.1; let j = 0;
  for (let i = 0; i < N.length; i++) {
    const p = N[i]; if (p.d > 0) { p.d -= dt; N[j++] = p; continue; }
    p.t += dt; if (p.t >= p.life) { POOL.push(p); continue; }
    if (p.vx || p.vy) { if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; } p.x += p.vx * dt; p.y += p.vy * dt; } if (p.vr) p.rot += p.vr * dt; N[j++] = p;
  }
  N.length = j;
}
function clear() { while (N.length) POOL.push(N.pop()); MX = {}; AIM.on = 0; }
function pass(g, ox, oy, under) {
  if (!N.length) return; g.save();
  for (let s = 0; s < 2; s++) {                      // what is solid first, then what shines
    g.globalCompositeOperation = s && !prn ? 'lighter' : 'source-over';
    for (let i = 0; i < N.length; i++) {
      const p = N[i]; if (p.u !== under || p.o === s || p.d > 0) continue;
      const x = (p.fw ? CX : 0) + p.x + ox, y = (p.fw ? CY : 0) + p.y + oy; if (x < V0 - p.R || x > V1 + p.R || y < V2 - p.R || y > V3 + p.R) continue;
      g.globalAlpha = 1; p.f(g, p, x, y, clamp(p.t / p.life, 0, 1));
    }
  }
  g.restore();
}
// a picture that grows from s0 to s1 and goes out: light fades, ink gets smaller
function dPic(g, p, x, y, k) {
  let s = p.s0 + (p.s1 - p.s0) * ease(k), a = p.a; const h = k < p.hold ? 0 : (k - p.hold) / (1 - p.hold);
  if (prn) { if (h > 0.45) { const q = (h - 0.45) / 0.55; s *= 1 - q * q; } if (s < 0.05) return; if (a < 0.99) g.globalAlpha = a; } else g.globalAlpha = a * (1 - h * h);
  put(g, p.q, x, y, cos(p.rot), sin(p.rot), s * p.sx, s);
}
function pp(q, x, y, life, s0, s1, rot, pri) { const p = add(dPic, x, y, life, pri); p.q = q; p.s0 = s0; p.s1 = s1; p.rot = rot || 0; p.o = 1; return p; }
function fly(p, a, v, drag, vr) { p.vx = cos(a) * v; p.vy = sin(a) * v; p.drag = drag || 0; p.vr = vr || 0; return p; }
const many = (n) => { const v = n * [0.25, 0.5, 0.8, 1][Q]; return Math.floor(v + dice()); };
function sparks(kind, x, y, a, n, wide, v, s, u) { const q = pk('spark', kind); for (let i = many(n); i > 0; i--) { const b = a + rr(-wide, wide); fly(pp(q, x, y, rr(0.12, 0.24), s, s * 0.5, b), b, rr(0.6, 1.2) * v, 5).u = u || 0; } }
// Rail Dragons, the blow of a warhead: what three talons of fire leave, as outlines of radius 1 (a picture of that size is mostly empty and costs three times as much)
const clawP = (i) => shp('claw' + i, () => { const p = new Path2D(), q = (x0, y0, cx, cy, x1, y1, c2) => { p.moveTo(x0 / 46, y0 / 46); p.quadraticCurveTo(cx / 46, cy / 46, x1 / 46, y1 / 46); p.quadraticCurveTo(cx / 46, c2 / 46, x0 / 46, y0 / 46); p.closePath(); }; for (const t of [[-26, 33, 4.6], [0, 46, 6.4], [26, 33, 4.6]]) { const y = t[0], l = t[1] * (i ? 0.72 : 1), w = t[2]; if (i) q(-l, y + 3.6, 0, y - w * 0.62 - 5, l, y + 2.4, y + w * 0.4 - 4); else q(-l, y + 7, 0, y - w - 6, l, y + 5, y + w - 4); } return p; });
function dClaw(g, p, x, y, k) {
  let r = p.len * (0.5 + 0.5 * ease(k)), a = 1; const h = k < 0.25 ? 0 : (k - 0.25) / 0.75; if (prn) { if (h > 0.45) { const q = (h - 0.45) / 0.55; r *= 1 - q * q; } } else a = 1 - h * h;
  blot(g, clawP(0), x, y, r, p.rot, p.c, a, 9, 1.05); blot(g, clawP(1), x, y, r, p.rot, p.b, a, 0, 1.05, null, 1);
}
function dSprite(g, p, x, y, k) { const S = window.Sprites, h = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4; g.globalAlpha = prn ? 1 : h; S.draw(g, p.k, x, y, p.s0 * (prn ? h : 1), p.rot); }
// a ring of unit outlines that grows to R: p.k names it, p.n its count, p.rot turns with p.vr
const RINGS = {
  teeth: (n, th) => teeth(n, th), tongues: (n, th) => tongues(n, th, 0.85, 0.20), tongue2: (n, th) => tongues(n, th, 0.75, 0.115), fronts: (n, th) => fronts(n, 0.20, 1 - 0.15 * th, 1), thin: (n, th) => fronts(n, 0.34, 1 - 0.05 * th, 1), shards: (n, th) => shards(n, th),
};
const ringOf = (name, n, th) => { const q = step(th); return shp(name + n + '/' + q, () => RINGS[name](n, q)); };
function dRing(g, p, x, y, k) {
  const e = p.back ? (k < 0.5 ? ease(k * 2) : 1 - 0.55 * Math.pow(k * 2 - 1, 2)) : ease(k), r = p.len * (p.s0 + (1 - p.s0) * e), th = p.back ? 1 - 0.8 * Math.max(0, k * 2 - 1) : 1 - k;
  const v = prn || Q < 2 ? Math.max(0.15, th) : 0.35 + 0.65 * th; blot(g, ringOf(p.k, p.n, v), x, y, r, p.rot, p.c, p.a * (prn ? 1 : Q < 2 ? 1 - k * k * k : Math.pow(1 - k, 0.7)), p.w, 1, fadeOf(g, p.k, v, p.c, p.b), p.bare);
}
function ringP(name, x, y, R, life, n, c, a, o) { const p = add(dRing, x, y, life, 1); p.u = 2; p.k = name; p.len = p.R = R; p.n = n; p.c = p.b = c; p.a = a; p.s0 = 0.14; p.w = 12; p.back = 0; p.bare = 0; if (o) for (const k in o) p[k] = o[k]; return p; }
function dCircle(g, p, x, y, k) { const r = p.len * (p.s0 + (p.s1 - p.s0) * ease(k)); rim(g, DISC, x, y, r, 0, p.c, p.w * (1 - 0.6 * k), p.a * (1 - k), p.n); }                       // a plain line that grows (or closes, s1 < s0); p.n: with a heart
function circ(x, y, R, life, c, w, a, s0, s1, heart, pri) { const p = add(dCircle, x, y, life, pri); p.u = 2; p.len = p.R = R; p.c = c; p.w = w; p.a = a; p.s0 = s0; p.s1 = s1; p.n = heart ? 1 : 0; return p; }
function dRays(g, p, x, y, k) { const e = ease(k); blot(g, p.path(step(1 - k * k)), x, y, p.len * (p.s0 + (1 - p.s0) * e), p.rot, p.c, p.a * (1 - k * k * k), prn ? p.w : p.w * (1 - k), 1, fadeOf(g, p.k, 1, p.c, p.b)); }
function raysP(path, x, y, R, life, c, a, rot, o) { const p = add(dRays, x, y, life, 1); p.u = 2; p.k = 'rays'; p.path = path; p.len = p.R = R; p.c = c; p.a = a; p.rot = rot || 0; p.s0 = 0.25; p.w = 8; if (o) for (const k in o) p[k] = o[k]; return p; }

// ================================================================ the gun: muzzle flashes ride with the ship
const MZ = {                                         // picture, how long, how large
  blaster: ['mzFork', 0.075, 1], 'blaster.lancer': ['mzLance', 0.11, 1.05], 'blaster.fan': ['mzStorm', 0.085, 1], 'blasterE.lancer': ['mzKing', 0.13, 1.1],
  spread: ['mzFan', 0.085, 1.05], 'spread.breacher': ['mzBreach', 0.10, 1.1], 'spread.ricochet': ['mzRic', 0.10, 1], 'spreadE.breacher': ['mzSun', 0.12, 1.1], 'spreadE.ricochet': ['mzShrap', 0.10, 1.05],
  'missile.hunter': ['mzKick', 0.14, 1], 'missile.cluster': ['mzPop', 0.16, 1], 'missileE.cluster': ['mzClaw', 0.14, 1],
};
function muzzle(kind, ship, ang, tint, free) {           // free: it stands in the air (Rail Dragons), otherwise it rides with the ship
  look(); const k = shotInks(kind, tint, 0), m = MZ[kind], o = ship.r * 1.05, dx = cos(ang) * o, dy = sin(ang) * o, x = ship.x + dx, y = ship.y + dy; let p;
  if (m) { p = pp(pic(m[0], k[0], k[1], k[2]), free ? x : dx, free ? y : dy, m[1], 0.7 * m[2], 1.12 * m[2], ang, 1); p.fw = free ? 0 : 1; if (kind === 'spreadE.breacher' && Q > 1) sparks(kind, x, y, ang, 3, 0.9, 260, 0.7); return; }
  if (kind === 'blasterE.fan') { p = raysP(ray(Q ? 16 : 8, 0.52, 0.07, 0.72), 0, 0, ship.r + 34, 0.16, k[0], 0.9, ang, { s0: 0.7, vr: 1.5, w: 5 }); if (p) p.fw = 1; return; }      // Corona: the ship herself flares up
  for (let i = 0; i < 2; i++) { p = fly(pp(pk('puff', 'missile'), x, y, rr(0.32, 0.46), 0.35, 1.05, dice() * TAU), ang + rr(-0.6, 0.6), rr(30, 70), 3, rr(-2, 2)); if (!prn) p.a = 0.8; if (Q < 2) return; }     // the swarm leaves in a puff of smoke
}

// ================================================================ shots
const shotInks = (kind, tint, crit) => (crit ? inks(CRIT) : tint ? [flat(tint), K(kind)[1], K(kind)[2]] : K(kind));
const SHOT = { blaster: 'dart', 'blaster.lancer': 'halberd', 'blasterE.lancer': 'king', 'blaster.fan': 'zig', 'blasterE.fan': 'flare', 'spread.ricochet': 'shuri', 'spreadE.breacher': 'sun', 'spreadE.ricochet': 'shard', 'shield.mirror': 'glint', 'shieldE.mirror': 'cres' };
const SIZE = { 'blaster.lancer': 9.4, 'blasterE.lancer': 15, 'blasterE.fan': 7, 'spread.ricochet': 6.2, 'spreadE.breacher': 6.8, 'spreadE.ricochet': 6, 'shield.mirror': 7, 'shieldE.mirror': 22 }, SPIN = { 'spread.ricochet': 15, 'spreadE.breacher': 9, 'spreadE.ricochet': 21 };      // the radius a picture is drawn for; what turns in flight
function shotPic(b) {                                // b.tint: a colour of the Flight Log
  const k = shotInks(b.k, b.tint, b.crit), q = (n, x, y) => pic(n, x || k[0], y || k[1], k[2]);
  if (b.k === 'spread') { const h = K('spread'); return [q('pel', prn ? PAPER : '#fff0b8'), q('pel', cm ? h[1] : ''), q('pel', cm ? '' : h[1])]; }       // three heats: white, yellow, amber
  if (b.k === 'spread.ricochet') { const h = K(b.k); return [pic('shuri', prn ? h[0] : '#fff6d0', h[1]), pic('shuri', prn ? (cm ? '#FF9A1E' : '#DF8A33') : '#e2ac3c', h[1])]; }      // the star glows as long as it strikes twice as hard: near the ship, before its first leap
  if (b.k === 'spread.breacher') { const h = K(b.k); return [q('slug'), pic('slug', h[0], prn ? h[0] : '#7a3f08', prn ? INK : '#b8640f')]; }                      // white-hot as long as it strikes twice as hard, then it cools
  return q(SHOT[b.k] || 'dart');
}
function shots(g, L, ox, oy, uk, t) {                // every bolt; the missiles come later, over the beams. -> true if there are any
  pass(g, ox, oy, 2);                                // first the blows: over the foes, under what flies and under the ship, so that she is always seen
  let far = false, legs = null; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  for (let i = 0; i < L.length; i++) {
    const b = L[i]; if (b.emoji) { far = true; continue; }
    const x = b.x + ox, y = b.y + oy; if (x < V0 - 40 || x > V1 + 40 || y < V2 - 40 || y > V3 + 40) continue;
    if (b.qs !== STAMP) { b.qs = STAMP; b.q = shotPic(b); }
    const m = Math.sqrt(b.vx * b.vx + b.vy * b.vy), ca = m ? b.vx / m : 1, sa = m ? b.vy / m : 0, age = b.l0 - b.life, c = b.crit ? 1.26 : 1, w = SPIN[b.k]; let s = b.r * uk * c / (SIZE[b.k] || 6);
    if (b.k === 'spread') { const h = age / b.l0; s *= 1.2; put(g, b.q[h < 0.2 ? 0 : h < 0.55 ? 1 : 2], x, y, ca, sa, s * (h < 0.12 ? 1.5 : 1.05 - 0.2 * h), s * (1.08 - 0.25 * h)); }
    else if (b.k === 'spread.breacher') { const h = age * m < b.near; s *= h ? 1.35 : 0.95; put(g, b.q[h ? 0 : 1], x, y, ca, sa, s * (h ? 1.15 : 0.95), s); }
    else if (w) { if (b.sd == null) b.sd = dice() * TAU; const a = t * w + b.sd, h = b.q.length ? age * m < b.near : 0; s *= h ? 1.3 : b.fade ? 1.25 - 0.15 * b.hop : 1; put(g, b.q.length ? b.q[h ? 0 : 1] : b.q, x, y, cos(a), sin(a), s, s); if (b.leaps != null && Q > 1 && !calm && w !== 9) { const d = Math.min(age * m, 64); (legs || (legs = [])).push(b.k, x, y, x - ca * d, y - sa * d); } }
    else { const n = age < 0.10 ? 0.45 + 5.5 * age : 1; put(g, b.q, x, y, ca, sa, s * n * 1.05, s * (1.3 - 0.3 * n)); }        // squeezed out of the barrel, then it stretches
  }
  if (legs) { g.beginPath(); for (let i = 0; i < legs.length; i += 5) { g.moveTo(legs[i + 1], legs[i + 2]); g.lineTo(legs[i + 3], legs[i + 4]); } g.strokeStyle = K(legs[0])[0]; g.lineWidth = (prn ? 1.4 : 2) * uk; g.globalAlpha = prn ? 0.8 : 0.32; g.lineCap = 'butt'; g.stroke(); g.globalAlpha = 1; }     // where a pellet leapt from
  return far;
}
// missiles: a ribbon that keeps the curve they flew (all of one kind in one path per band), the flame, the sprite. [sprite, its size, the flame, how far behind, its length]
const MSL = { missile: ['missile', 3.5, 'jet', 9.5, 1], 'missile.hunter': ['a_hunter', 4.5, 'jetH', 13, 0.72], 'missile.cluster': ['a_cluster', 4.9, 'jet', 13, 1.1], 'missileE.cluster': ['a_dragon', 5.8, 'jetD', 13, 0.9] };
function trail(b, most, wave) {                      // the points it came by
  const h = b.h || (b.h = [b.x, b.y, b.x, b.y]), n = h.length, dx = b.x - (b.hx == null ? b.x : b.hx), dy = b.y - (b.hy == null ? b.y : b.hy), d = dx * dx + dy * dy;
  if (b.hx == null || d > 100) { b.hx = b.x; b.hy = b.y; const m = Math.sqrt(d) || 1, w = wave ? wave * sin((b.hn = (b.hn || 0) + 1) * 2.1) : 0; h.push(b.x - dy / m * w, b.y + dx / m * w); if (n > most) h.splice(0, 2); }
}
function missiles(g, L, ox, oy, uk, t) {
  const S = window.Sprites, by = {}, subs = [];
  for (const b of L) {
    if (!b.emoji) continue; const k = MSL[b.k] ? b.k : 'missile', x = b.x + ox, y = b.y + oy, seen = !(x < V0 - 60 || x > V1 + 60 || y < V2 - 60 || y > V3 + 60);
    if (b.sub) { if (seen) subs.push(b); continue; }
    if (Q > 1 && !calm) trail(b, 13, k === 'missileE.cluster' ? 3.4 : 0); if (seen) (by[k] || (by[k] = [])).push(b);
  }
  if (Q > 1 && !calm) for (const k in by) ribbon(g, by[k], ox, oy, uk, k);
  const H = by['missile.hunter']; if (H) { const q = pk('lock', 'missile.hunter'), T = []; g.globalAlpha = prn ? 1 : 0.8; for (const b of H) { const e = b.tgt; if (!e || e.dead || T.indexOf(e) >= 0) continue; T.push(e); const z = (e.r + 11) / 20, a = t * 1.5; put(g, q, e.x + ox, e.y + oy, cos(a), sin(a), z, z); } }
  g.globalAlpha = 1;
  for (const k in by) { const q = MSL[k], D = k === 'missileE.cluster', j = pk(q[2], k); for (const b of by[k]) {
    const m = Math.sqrt(b.vx * b.vx + b.vy * b.vy), ca = m ? b.vx / m : 1, sa = m ? b.vy / m : 0, x = b.x + ox, y = b.y + oy, s = b.r * uk / 7, f = 0.85 + 0.3 * fract(sin(t * 53 + b.l0 * 9 + b.spin) * 91.7), o = q[3] * s;
    if (!prn || !D || Q < 2 || calm) { g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; put(g, j, x - ca * o, y - sa * o, ca, sa, s * f * q[4], s); g.globalCompositeOperation = 'source-over'; }       // a printed dragon breathes its ribbon, that is fire enough
    S.draw(g, q[0], x, y, b.r * q[1] * uk, Math.atan2(b.vy, b.vx) + HP);
  } }
  if (!subs.length) return; g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
  for (const b of subs) { const m = Math.sqrt(b.vx * b.vx + b.vy * b.vy), z = b.r * uk / 5 * (1 + 0.12 * sin(t * 40 + b.x)); put(g, pk(b.k === 'missileE.cluster' ? 'ember' : 'bomblet', b.k), b.x + ox, b.y + oy, m ? b.vx / m : 1, m ? b.vy / m : 0, z, z); }
  g.globalCompositeOperation = 'source-over';
}
function ribbon(g, A, ox, oy, uk, kind) {
  const k = K(kind), draw = (i0, i1, c, w, a) => {             // points i0 ... i1 counted from the missile backwards
    g.beginPath(); for (const b of A) { const h = b.h, n = h.length / 2; if (n <= i0) continue; let q = n - 1 - i0; if (i0) g.moveTo(h[q * 2] + ox, h[q * 2 + 1] + oy); else g.moveTo(b.x + ox, b.y + oy); for (let i = i0 ? i0 + 1 : 0; i <= i1; i++) { q = n - 1 - i; if (q < 0) break; g.lineTo(h[q * 2] + ox, h[q * 2 + 1] + oy); } }
    if (a < 0) { g.strokeStyle = INK; g.lineWidth = w + OL * 2; g.stroke(); return; } g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w; g.stroke();
  };
  g.save(); g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
  if (kind === 'missile.cluster') { g.setLineDash([0.1, 9 * uk]); g.lineDashOffset = 0; if (prn) { draw(0, 6, '', 5 * uk, -1); draw(0, 6, k[1], 5 * uk, 1); } else { draw(2, 6, k[1], 9 * uk, 0.16); draw(0, 3, k[1], 6.4 * uk, 0.34); } }     // puffs of smoke on a string
  else if (kind === 'missile.hunter') { g.lineCap = 'butt'; if (prn) { draw(0, 6, '', 2.6 * uk, -1); draw(0, 6, k[0], 2.6 * uk, 1); } else { draw(0, 6, k[0], 6 * uk, 0.14); draw(0, 6, k[0], 2 * uk, 0.5); draw(0, 3, k[1], 1.6 * uk, 0.8); } }                         // one sharp line
  else if (kind === 'missileE.hunter') { if (prn) { draw(5, 11, '', 2.4 * uk, -1); draw(1, 6, '', 5 * uk, -1); draw(5, 11, k[1], 2.4 * uk, 1); draw(1, 6, k[1], 5 * uk, 1); draw(1, 4, k[0], 2.6 * uk, 1); } else { draw(5, 12, k[1], 5 * uk, 0.16); draw(1, 8, k[1], 8 * uk, 0.26); draw(1, 6, k[1], 4 * uk, 0.4); draw(1, 5, k[0], 2.4 * uk, 0.85); } }
  else if (kind === 'missileE.cluster') { if (prn) { draw(3, 6, '', 2 * uk, -1); draw(1, 3, '', 4.6 * uk, -1); draw(0, 1, '', 7.5 * uk, -1); draw(3, 6, k[0], 2 * uk, 1); draw(1, 3, k[0], 4.6 * uk, 1); draw(0, 1, k[0], 7.5 * uk, 1); draw(0, 2, k[1], 3.2 * uk, 1); } else { draw(3, 6, k[0], 4 * uk, 0.16); draw(1, 4, k[0], 5.4 * uk, 0.28); draw(0, 2, k[0], 6.6 * uk, 0.4); draw(0, 3, k[1], 2.4 * uk, 0.6); } }
  else if (prn) { draw(3, 6, '', 2 * uk, -1); draw(1, 3, '', 3.2 * uk, -1); draw(0, 1, '', 4.4 * uk, -1); draw(3, 6, k[1], 2 * uk, 1); draw(1, 3, k[1], 3.2 * uk, 1); draw(0, 1, k[1], 4.4 * uk, 1); }
  else { draw(3, 6, k[1], 5.4 * uk, 0.10); draw(1, 5, k[1], 4 * uk, 0.15); draw(0, 2, k[1], 3 * uk, 0.24); draw(0, 1, k[0], 2.6 * uk, 0.5); }
  g.restore();
}
function wyverns(g, L, ox, oy, uk, t) {               // Wyvern Pair: their wings beat, their fire keeps the way they came
  if (!L || !L.length) return; const S = window.Sprites, kind = 'missileE.hunter', k = K(kind); if (Q > 1 && !calm) { for (const v of L) trail(v, 25, 0); ribbon(g, L, ox, oy, uk, kind); }
  for (const v of L) {
    const x = v.x + ox, y = v.y + oy; if (x < V0 - 60 || x > V1 + 60 || y < V2 - 60 || y > V3 + 60) continue; const a = Math.atan2(v.vy, v.vx) + HP, f = 0.80 + 0.20 * sin(t * 12 + v.i * 2);
    if (!prn && Q > 1) { g.globalCompositeOperation = 'lighter'; FX.glow(g, x, y, 38 * uk, k[1], 0.3); g.globalCompositeOperation = 'source-over'; }
    g.save(); g.translate(x, y); g.rotate(a); g.scale(f, 1.06 - 0.06 * f); g.rotate(-a); g.globalAlpha = 1; S.draw(g, 'a_wyvern', 0, 0, 72 * uk, a); g.restore();
  }
}

// Rail Dragons: a pair beside the ship. Their jaws are the rails of a gun; while they fire, the rails glow in the ink of the beam
PD.maw = [-8, -13, 34, 13, 5, (P) => { P.f('M0 -7L20 -5.4L30 -2.6L20 -3L4 -2.6ZM0 7L20 5.4L30 2.6L20 3L4 2.6Z'); P.h('M2 -1.6L26 0L2 1.6Z'); }];
function dragons(g, L, ox, oy, uk, t) {
  if (!L || !L.length) return; const S = window.Sprites, w = O && O.p.weapons.find(q => q.key === 'laser'), k = K(w ? kindOf(w) : 'laser');
  for (const v of L) {
    const x = v.x + ox, y = v.y + oy; if (x < V0 - 70 || x > V1 + 70 || y < V2 - 70 || y > V3 + 70) continue; const a = v.hd, f = 0.86 + 0.14 * sin(t * 7 + v.i * 2.4), z = 74 * uk, fire = clamp((v.look || 0) / 0.3, 0, 1), c = cos(a), s = sin(a);
    if (!prn && Q > 1) { g.globalCompositeOperation = 'lighter'; FX.glow(g, x, y, 40 * uk, k[0], 0.16 + 0.22 * fire); g.globalCompositeOperation = 'source-over'; }
    g.save(); g.translate(x, y); g.rotate(a + HP); g.scale(f, 1.05 - 0.05 * f); g.rotate(-a - HP); g.globalAlpha = 1; S.draw(g, 'a_raildragon', 0, 0, z, a + HP); g.restore();
    if (fire > 0) { g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; g.globalAlpha = prn ? 1 : fire; const q = (0.75 + 0.35 * fire) * uk; put(g, pic('maw', k[0], k[1], k[2]), x + c * z * 0.36, y + s * z * 0.36, c, s, q, q); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  }
}

// ================================================================ where something is struck: one mark per kind. a looks back at the gun, r: the foe's radius
const HIT = {
  blaster: (x, y, a, c, r, k) => { pp(pk('cross', k), x, y, 0.15, 0.5, c ? 1.45 : 1.05, a); sparks(k, x, y, a, 2, 0.6, 300, 0.8); },
  'blaster.lancer': (x, y, a, c, r, k) => { pp(pk('rift', k), x, y, 0.2, 0.55, c ? 1.35 : 1.05, a); }, 'blasterE.lancer': (x, y, a, c, r, k) => { pp(pk('splat', k), x, y, 0.24, 0.55, c ? 1.6 : 1.3, a); sparks(k, x, y, a, 4, 1.1, 380, 1.1); },
  'blaster.fan': (x, y, a, c, r, k) => { pp(pk('zap', k), x, y, 0.16, 0.5, c ? 1.35 : 0.95, a); }, 'blasterE.fan': (x, y, a, c, r, k) => { pp(pk('nimbus', k), x, y, 0.18, 0.5, c ? 1.35 : 1, a); },
  spread: (x, y, a, c, r, k) => { pp(pk('splint', k), x, y, 0.17, 0.5, c ? 1.4 : 1.05, a + rr(-0.3, 0.3)); },
  'spread.breacher': (x, y, a, c, r, k) => { pp(pk('breach', k), x, y, 0.19, 0.55, c ? 1.35 : 1.05, a); }, 'spreadE.breacher': () => {},           // its burst says it all
  'spread.ricochet': (x, y, a, c, r, k) => { pp(pk('bounce', k), x, y, 0.18, 0.55, c ? 1.3 : 1, a).sx = dice() < 0.5 ? 1 : 1.12; }, 'spreadE.ricochet': () => {},
  missile: (x, y, a, c, r, k) => { const p = pp(pk('puff', k), x, y, 0.34, 0.45, 1.15, dice() * TAU); p.vr = 1.5; pp(pk('splint', k), x, y, 0.2, 0.5, 1.15, a); },
  'missile.hunter': (x, y, a, c, r, k) => { pp(pk('pow', k), x, y, 0.2, 0.55, c ? 1.5 : 1.25, a); sparks(k, x, y, a + Math.PI, 3, 0.5, 320, 1); }, 'missileE.hunter': (x, y, a, c, r, k) => { pp(pk('jaws', k), x, y, 0.2, 1.25, 0.8 + r / 60, a + HP); },
  'missile.cluster': (x, y, a, c, r, k) => { const p = pp(pk('tri', k), x, y, 0.24, 0.5, c ? 1.45 : 1.15, a); p.vr = 2; }, 'missileE.cluster': (x, y, a, c, r, k) => { const q = K(k), p = add(dClaw, x, y, 0.26); p.rot = a + HP + rr(-0.4, 0.4); p.len = c ? 36 : 28; p.R = 44; p.c = q[0]; p.b = q[1]; p.o = 1; sparks(k, x, y, a, 2, 0.6, 300, 0.9); },
  orbit: (x, y, a, c, r, k) => { pp(pk('brk', k), x, y, 0.16, 0.8, 1.35, a); },
  'orbit.bulwark': (x, y, a, c, r, k) => { pp(pk('hexw', k), x, y, 0.2, 0.5, 1.15, dice()); },
  'orbit.twin': (x, y, a, c, r, k) => { const p = pp(pk('brk', k), x, y, 0.18, 0.8, 1.2, a - 0.5); p.sx = 1.1; pp(pk('brk', k), x, y, 0.18, 0.8, 1.2, a + Math.PI - 0.5); },
  'orbitE.bulwark': (x, y, a, c, r, k) => { pp(pk('hexw', k), x, y, 0.2, 0.6, 1.3, 0); pp(pk('slash', k), x, y, 0.17, 0.5, 0.8, a + HP); },
  'orbitE.twin': (x, y, a, c, r, k) => { pp(pk('slash2', k), x, y, 0.19, 0.5, 0.75 + r / 70, a); },
  nova: (x, y, a, c, r, k) => { fly(pp(pk('tooth', k), x, y, 0.22, 0.7, 1.15, a + Math.PI), a + Math.PI, 90, 4); },
  'nova.overpressure': (x, y, a, c, r, k) => { fly(pp(pk('tooth2', k), x, y, 0.26, 0.8, 1.3, a + Math.PI), a + Math.PI, 150, 4); },
  'nova.sunder': (x, y, a, c, r, k) => { pp(pk('crk', k), x, y, 0.3, 0.7, 1.1, dice() * TAU); },
  laser: (x, y, a, c, r, k) => { pp(pk('coil', k), x, y, 0.2, 0.45, c ? 1.4 : 1.1, a); },
  'laser.lance': (x, y, a, c, r, k) => { pp(pk('diam', k), x, y, 0.2, 0.6, c ? 1.5 : 1.2, a); },
  'laserE.lance': (x, y, a, c, r, k) => { pp(pk('slit', k), x, y, 0.2, 0.6, c ? 1.45 : 1.1, a); },
  'laser.prism': (x, y, a, c, r, k) => { pp(pk('spect', k), x, y, 0.22, 0.6, c ? 1.6 : 1.3, a); }, 'laserE.prism': (x, y, a, c, r, k) => { pp(pk('mesh', k), x, y, 0.2, 0.6, c ? 1.3 : 1.05, a + 0.4); },
  'shield.mirror': (x, y, a, c, r, k) => { pp(pk('glass', k), x, y, 0.2, 0.6, c ? 1.35 : 1.1, a); }, 'shieldE.mirror': (x, y, a, c, r, k) => { pp(pk('cres', k), x, y, 0.2, 0.35, 0.6, a + Math.PI); },
  'shield.ram': (x, y, a, c, r, k) => { fly(pp(pk('thud', k), x, y, 0.24, 0.6, 1.1, a), a + Math.PI, 120, 4); }, 'shieldE.ram': (x, y, a, c, r, k) => { fly(pp(pk('fling', k), x, y, 0.26, 0.6, 1.15, a), a + Math.PI, 260, 4); },
  tempest: (x, y, a, c, r, k) => { pp(pk('fork', k), x, y - r * 0.4, 0.3, 0.8, 1.25, rr(-0.2, 0.2)); }, tempestV: (x, y, a, c, r, k) => { pp(pk('trid', k), x, y - r * 0.4, 0.4, 0.8, 1.3, 0); },
  meteor: (x, y, a, c, r, k) => { fly(pp(pk('chip', k), x, y, 0.4, 0.9, 0.7, dice() * TAU), a + Math.PI, 180, 3, 8).o = 1; }, meteorV: (x, y, a, c, r, k) => { fly(pp(pk('nail', k), x, y, 0.35, 0.9, 0.7, a + Math.PI), a + Math.PI, 200, 3).o = 1; },
  singularity: (x, y, a, c, r, k) => { sparks(k, x, y, a, 2, 0.4, 160, 0.9); }, singularityV: (x, y, a, c, r, k) => { fly(pp(pk('chev', k), x, y, 0.24, 0.5, 0.9, a + Math.PI), a + Math.PI, 120, 3); },
  cryo: (x, y, a, c, r, k) => { const q = pk('icech', k); for (let i = many(3); i > 0; i--) { const b = dice() * TAU; fly(pp(q, x, y, rr(0.2, 0.34), 0.9, 0.5, b), b, rr(70, 150), 3, 6); } }, cryoV: (x, y, a, c, r, k) => { pp(pk('hexw', k), x, y, 0.24, 1.5, 0.8, HP); },
  annihilate: (x, y, a, c, r, k) => { pp(pk('sunx', k), x, y, 0.45, 0.5, 0.95 + r / 50, 0.4); }, annihilateV: () => {},       // its sight closes on the foe before the shot (beam)
  gravwell: (x, y, a, c, r, k) => { sparks(k, x, y, a, 1, 0.3, 120, 0.7); }, chain: () => {},
};
HIT['novaE.overpressure'] = (x, y, a, c, r, k) => { fly(pp(pk('fleur', k), x, y, 0.3, 0.75, 1.3, a + Math.PI), a + Math.PI, 150, 4); };
HIT['novaE.sunder'] = (x, y, a, c, r, k) => { pp(pk('fault', k), x, y, 0.3, 0.6, c ? 1.35 : 1.1, a + rr(-0.5, 0.5)); };
HIT.burn = () => {};                                 // the flames on the foe say it
const MID = { 'orbitE.twin': 0.9, 'laser.lance': 1, 'laser.prism': 1, 'laserE.lance': 1, 'laserE.prism': 1, 'nova.sunder': 1, 'novaE.sunder': 1, 'missileE.hunter': 1, tempest: 1, tempestV: 1, cryo: 1, cryoV: 1, annihilate: 1 };      // marks that lie on the foe, not on its rim
function hit(kind, x, y, a, crit, r) { const f = HIT[kind], m = MID[kind]; if (!f) return false; r = r || 14; if (m) { x -= cos(a) * r * 0.7 * m; y -= sin(a) * r * 0.7 * m; } f(x, y, a, crit ? 1 : 0, r, kind); return true; }

// ================================================================ blows: what bursts, and the rings of Nova Pulse
let bursts = 0;                                      // in this picture: a volley of twelve suns is not drawn twelve times in full
const nOf = (R, gap, lo, hi) => { if (prn || Q < 2) { gap *= 1.6; hi = Math.round(hi * 0.32) * 2; } return clamp(Math.round(R / gap) * 2, lo, Math.max(lo, hi)); };      // teeth of a ring: print is bolder, and a slow phone draws fewer
function dWeb(g, p, x, y, k) {
  if (prn && p.bare) { const r = p.len * (p.s0 + (p.s1 - p.s0) * ease(k)), a = 1 - k; if (r < 1 || a < 0.02) return; g.save(); g.translate(x, y); g.rotate(p.rot); g.scale(r, r); g.lineJoin = 'bevel'; g.lineCap = 'butt'; g.lineWidth = p.w * (0.25 + 0.75 * a) / r; g.strokeStyle = p.c; g.stroke(p.path); g.restore(); return; }      // chalk on the ground
  rim(g, p.path, x, y, p.len * (p.s0 + (p.s1 - p.s0) * ease(k)), p.rot, p.c, p.w * (1 - 0.5 * k), p.a * (1 - k), prn ? 0 : p.n);
}
function web(path, x, y, R, life, c, w, a, s0, s1, rot, heart) { const p = add(dWeb, x, y, life, 1); p.u = 2; p.path = path; p.len = p.R = R; p.c = c; p.w = w; p.a = a; p.s0 = s0; p.s1 = s1; p.rot = rot || 0; p.n = heart ? 1 : 0; p.bare = 0; return p; }
const flakes = (n) => (th) => shp('flakes' + n + '/' + th, () => {      // splinters that fly outwards, none like the other
  const p = new Path2D(); let s = 11; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < n; i++) { const a = (i + 0.5 * q()) * TAU / n, l = (0.36 + 0.22 * q()) * (0.35 + 0.65 * th), w = (0.09 + 0.07 * q()) * (0.4 + 0.6 * th), r = 0.86 + 0.14 * q() - l * 0.5, b = a + (q() - 0.5) * 1.1, c = cos(b) * l, z = sin(b) * l, u = -sin(b) * w, v = cos(b) * w, x = cos(a) * r, y = sin(a) * r; poly([[x + c * 0.5, y + z * 0.5], [x - c * 0.45 + u, y - z * 0.45 + v], [x - c * 0.15 - u, y - z * 0.15 - v]], p); }
  return p; });
const BLOW = {
  'spreadE.breacher'(x, y, R, k, full, kind) {       // a small sun bursts: its corona runs out to the edge of the blast
    ringP('tongue2', x, y, R, prn ? 0.28 : 0.34, prn ? 10 : 14, k[0], 0.95, { b: k[1], s0: 0.22, rot: dice() * TAU, vr: 2.6, w: 8 }); const p = pp(pk('sun', kind), x, y, 0.2, 0.9, 2.3, dice() * TAU, full); p.u = 2; p.vr = 6; if (full) sparks(kind, x, y, 0, 4, 3.2, 330, 0.9, 2);
  },
  'spreadE.ricochet'(x, y, R, k, full, kind) {       // a pellet flies apart: a wide burst of steel, then smaller and smaller ones
    const n = R > 60 ? 11 : R > 34 ? 8 : 6, m = R * 0.62; for (const p of N) if (p.k === 'flakes' && p.t < 0.14 && p.R >= R * 0.9 && (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < m * m) { if (full) sparks(kind, x, y, 0, 1, 3.2, 300, 0.8, 2); return; }
    const p = raysP(flakes(n), x, y, R, 0.32, k[0], 0.9, dice() * TAU, { s0: 0.30, k: 'flakes', vr: 1.4, w: 6 }); p.o = 1; p.b = k[1]; circ(x, y, R, 0.24, k[1], 2.2, 0.7, 0.2, 1, 0, 1); if (full && R > 60) sparks(kind, x, y, 0, 3, 3.2, 320, 0.9, 2);
  },
  'novaE.sunder'(x, y, R, k, full, kind) {           // the ground breaks where a cracked foe fell
    const r = dice() * TAU; web(shp('crack6', () => cracks(6, 0.06, 0.97)), x, y, R, 0.5, k[1], prn ? 2.6 : 3.4, 1, 0.3, 1, r, 1); ringP('shards', x, y, R * 0.92, 0.42, 8, k[0], 0.9, { rot: r, vr: 1.2, w: 5, s0: 0.3 }); if (full) sparks(kind, x, y, r, 4, 3.2, 300, 1, 2);
  },
};
const waveP = (th) => shp('wave' + th, () => { const p = new Path2D(), N = 18; p.arc(0, 0, 1, -HP, HP); for (let i = N; i >= 0; i--) { const a = -HP + Math.PI * i / N, c = Math.max(0, cos(a)), r = 1 - (0.03 + 0.24 * c) * th + (i & 1 ? 0.07 * c * th : 0); p.lineTo(cos(a) * r, sin(a) * r); } p.closePath(); return p; });      // half a circle, thick ahead, thin at its horns
const slimP = (th) => shp('slim' + th, () => { const p = new Path2D(), N = 14, w = 1.25; p.arc(0, 0, 1, -w, w); for (let i = N; i >= 0; i--) { const a = w * (2 * i / N - 1), r = 1 - 0.09 * th * Math.max(0, cos(a * HP / w)); p.lineTo(cos(a) * r, sin(a) * r); } p.closePath(); return p; });
function dWave(g, p, x, y, k) {                      // Riposte Field: half a circle of light runs to where the blow came from; its front is where the rules have it
  const u = clamp(p.t / p.u2, 0, 1), r = p.r0 + (p.len - p.r0) * u * (2 - u), a = p.t > p.u2 ? 1 - (p.t - p.u2) / (p.life - p.u2) : 1, th = step(a * (1 - 0.55 * u)); if (a < 0.05) return;
  blot(g, slimP(th), x, y, r * 0.80, p.ang, p.b, 0.75 * a, 7); blot(g, slimP(th), x, y, r * 0.62, p.ang, p.c, 0.45 * a, 5); blot(g, waveP(th), x, y, r, p.ang, p.c, 0.95 * a, 14, 1, prn || Q < 2 ? null : fade(g, 'wave' + th + p.c, [[1 - 0.27 * th, p.b, 0.25], [1 - 0.10 * th, p.c, 0.85], [1, '#ffffff', 1]]));
}
function wave(kind, q) { const k = K(kind), p = add(dWave, q.x, q.y, q.T + 0.16, 1); p.u = 2; p.ang = q.a; p.len = p.R = q.R; p.r0 = q.r; p.u2 = q.T; p.c = k[0]; p.b = k[1]; if (Q > 1) for (let i = -3; i <= 3; i++) fly(pp(pk('sliver', kind), q.x, q.y, q.T * 0.9, 1.5, 0.8, q.a + i * 0.4, 1), q.a + i * 0.4, q.R * 2.1, 2.2).u = 2; }
const bowwave = (th) => shp('bowwave' + th, () => { const p = new Path2D(), h = 0.30 * th; p.moveTo(1, 0); p.quadraticCurveTo(0.55, 0.62, -0.42, 1.02); p.quadraticCurveTo(0.30, 0.50, 1 - h * 2.2, 0); p.quadraticCurveTo(0.30, -0.50, -0.42, -1.02); p.quadraticCurveTo(0.55, -0.62, 1, 0); p.closePath(); return p; });      // two arms that sweep back from the bow
function ram(kind, p, e, a) {                        // Ram Plate: the bow cuts through: a wave parts at it, splinters fly to the side the foe is thrown to. a: from the ship to the foe
  look(); const k = K(kind), big = kind === 'shieldE.ram', d = wrap(a - p.face), s = d < 0 ? -1 : 1, q = pk('sliver', kind), f = p.face, w = raysP(bowwave, 0, 0, (p.r + 34) * (big ? 1.35 : 1), 0.28, k[0], 0.95, f, { s0: 0.55, k: 'bowwave', w: 8 }); w.fw = 1; w.u = 2;
  const v = raysP(bowwave, 0, 0, (p.r + 24) * (big ? 1.35 : 1), 0.22, k[1], 0.85, f, { s0: 0.6, k: 'bowwave', w: 5 }); v.fw = 1; v.u = 2;
  for (let i = Q > 1 ? 5 : 2; i > 0; i--) { const b = f + s * rr(0.5, 1.5); fly(pp(q, p.x + cos(a) * p.r * 1.4, p.y + sin(a) * p.r * 1.4, rr(0.25, 0.42), 1.4, 0.7, b, 1), b, rr(220, 420), 3, rr(-9, 9)).u = 2; }
}
function dToss(g, p, x, y, k) {                      // the way of a foe that was thrown: a wedge that shoots off and is gone
  const f = Math.exp(-7 * p.t), h = p.len * (1 - f), t = Math.max(0, h - 26 - 60 * f), c = cos(p.ang), s = sin(p.ang), w = p.s0 * (0.5 + 0.5 * f), a = (1 - k) * (1 - k); if (a < 0.04) return;
  g.beginPath(); g.moveTo(x + c * t, y + s * t); g.lineTo(x + c * (h - 7) - s * w, y + s * (h - 7) + c * w); g.lineTo(x + c * (h + 9), y + s * (h + 9)); g.lineTo(x + c * (h - 7) + s * w, y + s * (h - 7) - c * w); g.closePath();
  if (prn) { g.globalAlpha = 1; g.strokeStyle = INK; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(); } g.globalAlpha = prn ? 1 : 0.85 * a; g.fillStyle = p.c; g.fill(); g.globalAlpha = 1;
}
function toss(kind, x, y, a, far, r) { const p = add(dToss, x, y, 0.45, 1); p.u = 1; p.ang = a; p.len = p.R = far; p.s0 = clamp(r * 0.8, 7, 20); p.c = K(kind)[1]; }      // Ram Plate, Comet Hull: whoever was struck by the bow flies through the others
function burst(kind, x, y, R) { const f = BLOW[kind]; if (f) f(x, y, R, K(kind), ++bursts <= 5 && Q > 0, kind); }
const PULSE = {
  nova(x, y, R, k) {                                 // a cog of light
    ringP('teeth', x, y, R, 0.46, nOf(R, 13, 18, 44), k[0], 0.9, { b: k[1], rot: dice(), vr: 0.7 }); circ(x, y, R * 0.89, 0.44, k[0], 3.2, 1, 0.12, 1, 1, 1);
  },
  'nova.overpressure'(x, y, R, k) {                  // two heavy broken fronts, wedges flying ahead of them
    const r = dice() * TAU; ringP('fronts', x, y, R, 0.62, 5, k[0], 0.85, { b: k[1], rot: r, vr: 0.8, w: 14 }); const p = ringP('fronts', x, y, R * 0.8, 0.6, 5, k[1], 0.75, { b: '#fff6d0', rot: r + 0.6, vr: -0.8, w: 8 }); p.d = 0.05;
    if (Q) { const q = pk('tooth2', 'nova.overpressure'), n = Q > 1 ? 10 : 5; for (let i = 0; i < n; i++) { const a = r + i * TAU / n; fly(pp(q, x + cos(a) * R * 0.2, y + sin(a) * R * 0.2, 0.5, 1.1, 1.7, a, 1), a, R * 2.4, 2.4).u = 2; } }
  },
  'nova.sunder'(x, y, R, k) {                        // the ring is broken glass; it falls back in, and the space it crossed stays cracked
    const r = dice() * TAU; ringP('shards', x, y, R, 0.7, 15, k[0], 0.85, { back: 1, rot: r, vr: 0.9, w: 6 });
    web(shp('crack9', () => cracks(9, 0.18, 0.97)), x, y, R, 0.55, k[0], 2, 0.75, 0.5, 1, r, 1);
  },
};
PULSE['novaE.overpressure'] = (x, y, R, k) => { const r = dice() * TAU, n = nOf(R, 20, 16, 40); ringP('fronts', x, y, R * 0.9, 0.62, 5, k[0], 0.8, { b: k[1], rot: r, vr: 0.8, w: 14 }); ringP('tongues', x, y, R, 0.62, n, k[0], 0.9, { b: k[1], rot: r, vr: 0.8 }); const p = ringP('tongues', x, y, R * 0.72, 0.6, n, k[1], 0.85, { b: '#fff6d0', rot: r, vr: -0.9 }); p.d = 0.05; };
PULSE['novaE.sunder'] = (x, y, R, k) => {            // Faultline: the ground opens in long cracks that glow on; a ring of slabs rides over them
  const r = dice() * TAU; web(shp('crack13', () => cracks(13, 0.14, 0.98)), x, y, R, 0.95, k[1], prn ? 2.4 : 3, 0.95, 0.4, 1, r, 1); ringP('shards', x, y, R, 0.62, 18, k[0], 0.95, { rot: r, vr: 0.5, w: 8 }); const p = ringP('thin', x, y, R * 0.80, 0.6, 9, k[0], 0.7, { b: k[1], rot: r, vr: -0.4, w: 8 }); p.d = 0.06;
};
function pulse(kind, x, y, R) { (PULSE[kind] || PULSE.nova)(x, y, R, K(kind)); }

// ================================================================ beams
const AIM = { on: 0, rt: 0, f: 0, q: [0, 1, 2].map(() => ({ a: 0, to: 0, t: 0, dx: 0, dy: 0 })) };      // one prism beside the ship (Prism Array), or one for every beam (Live Grid): where it hangs, where it looks
function aim(p, uk, rt) {
  const w = p.weapons.find(q => q.key === 'laser' && q.fork === 'prism'), dt = clamp(rt - AIM.rt, 0, 0.1), n = w ? w.evolved ? 3 : 1 : 0, d = (p.r + 19) * uk; AIM.rt = rt; if (!n) { AIM.on = 0; return; }
  if (AIM.on !== n) { AIM.on = n; AIM.f = p.face; for (const q of AIM.q) { q.a = q.to = p.face; q.t = 0; } } AIM.f = wrap(AIM.f + wrap(p.face - AIM.f) * Math.min(1, dt * 10));
  for (let i = 0; i < n; i++) { const q = AIM.q[i]; if (q.t > 0) q.t -= dt; else q.to = p.face; q.a = wrap(q.a + wrap(q.to - q.a) * Math.min(1, dt * 14)); const h = n > 1 ? AIM.f + [0, 0.85, -0.85][i] : q.a; q.dx = cos(h) * d; q.dy = sin(h) * d; }
}
const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
function dCoils(g, p, x, y, k) {                     // Rail Beam: the coils it was driven through stay in the air for a moment and widen
  const c = cos(p.ang), s = sin(p.ang), r = 6 + 9 * ease(k), rx = r * 0.32; g.beginPath();
  for (let d = 40; d < p.len; d += 46) { const ex = x + c * d, ey = y + s * d; if (ex < V0 - 20 || ex > V1 + 20 || ey < V2 - 20 || ey > V3 + 20) continue; g.moveTo(ex + rx * c, ey + rx * s); g.ellipse(ex, ey, rx, r, p.ang, 0, TAU); }
  line(g, p.c, 1.9, 1 - k, 0);
}
function dSplit(g, p, x, y, k) {                     // Piercing Lance: the air it split closes behind it
  const c = cos(p.ang), s = sin(p.ang), o = 5 + 13 * ease(k), l = p.len; g.beginPath(); for (const e of [-o, o]) { g.moveTo(x + c * 40 - s * e * 0.3, y + s * 40 + c * e * 0.3); g.lineTo(x + c * l * 0.5 - s * e, y + s * l * 0.5 + c * e); g.lineTo(x + c * l, y + s * l); } line(g, p.c, 1.7, 1 - k, 0);
}
function flare(g, x, y, ang, L, w) {               // the path of a beam as wide as it strikes (w: half of that): it leaves the ship as a point
  const c = cos(ang), s = sin(ang), X = (d, o) => x + c * d - s * o, Y = (d, o) => y + s * d + c * o, m = Math.min(w * 1.7, L * 0.8), q = m * 0.3;
  g.beginPath(); g.moveTo(X(L, -w), Y(L, -w)); g.lineTo(X(m, -w), Y(m, -w)); g.quadraticCurveTo(X(q, -w), Y(q, -w), X(6, 0), Y(6, 0)); g.quadraticCurveTo(X(q, w), Y(q, w), X(m, w), Y(m, w)); g.lineTo(X(L, w), Y(L, w));
}
function band(g, x, y, ang, L, w, c, a) { if (!(w > 0) || a < 0.01) return; flare(g, x, y, ang, L, w); g.fillStyle = c; g.globalAlpha = a; g.fill(); }
function lanceAt(g, x1, y1, ang, L, a, c, w) {    // a thin shaft all the way, and the spearhead that runs along it
  const k = 1 - a, d = Math.min(L, 210 + (L - 210) * k * 0.9), W = 10.5; band(g, x1, y1, ang, L, w, c, (prn ? 0.3 : 0.17) * a); g.beginPath(); g.moveTo(x1 + cos(ang) * 16, y1 + sin(ang) * 16); g.lineTo(x1 + cos(ang) * L, y1 + sin(ang) * L); line(g, c, 3, 0.35 + 0.65 * a, 1);
  g.save(); g.translate(x1 + cos(ang) * d, y1 + sin(ang) * d); g.rotate(ang); const p = shp('lanceHead', () => new Path2D('M0 0L-52 -21L-44 -9L-190 -2L-190 2L-44 9L-52 21Z')), h = shp('lanceCore', () => new Path2D('M-8 0L-42 -7L-170 0L-42 7Z'));
  if (prn) { g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = OL * 2; g.stroke(p); g.fillStyle = c; g.fill(p); g.fillStyle = PAPER; g.fill(h); }
  else { g.fillStyle = c; g.globalAlpha = 0.7 * (0.3 + 0.7 * a); g.fill(p); if (Q > 1) { g.globalAlpha *= 0.3; g.strokeStyle = c; g.lineWidth = W; g.stroke(p); } g.fillStyle = '#ffffff'; g.globalAlpha = 0.85 * (0.3 + 0.7 * a); g.fill(h); }
  g.restore();
}
function splinters(g, x, y, ang, L, w, at) {          // a row of slender rhombi; at: how far they have moved on
  const c = cos(ang), s = sin(ang); for (let d = 16 + at; d < L; d += 74) { const l = Math.min(64, L - d); if (l < 20) break; const m = d + l * 0.62, e = d + l; g.moveTo(x + c * d, y + s * d); g.lineTo(x + c * m - s * w, y + s * m + c * w); g.lineTo(x + c * e, y + s * e); g.lineTo(x + c * m + s * w, y + s * m - c * w); g.closePath(); }
}
function facets(g, x, y, ang, L, a, c) {             // Prism Array: the ray flies as splinters of glass, one half of each in the light
  const at = 34 * (1 - a), w = 9.5 * (0.35 + 0.65 * a); g.beginPath(); splinters(g, x, y, ang, L, w, at);
  if (prn) { g.strokeStyle = INK; g.lineWidth = OL * 2; g.stroke(); g.fillStyle = c; g.fill(); } else { if (Q > 1) { g.globalAlpha = 0.16 * a; g.strokeStyle = c; g.lineWidth = 11; g.stroke(); } g.globalAlpha = 0.85 * a; g.fillStyle = c; g.fill(); }
  g.beginPath(); const q = cos(ang), s = sin(ang); for (let d = 16 + at; d < L; d += 74) { const l = Math.min(64, L - d); if (l < 20) break; const m = d + l * 0.62; g.moveTo(x + q * d, y + s * d); g.lineTo(x + q * m + s * w, y + s * m - q * w); g.lineTo(x + q * (d + l), y + s * (d + l)); g.closePath(); }
  g.fillStyle = PAPER; g.globalAlpha = prn ? 1 : 0.8 * a; g.fill(); g.globalAlpha = 1;
}
function dGlass2(g, p, x, y, k) { g.beginPath(); splinters(g, x, y, p.ang, p.len, 8 + 15 * ease(k), 34 + 26 * ease(k)); line(g, p.c, 1.6, 1 - k, 0); }      // what is left of them: their edges drift apart
function truss(g, x1, y1, x2, y2, h, ph) {           // Live Grid: two wires and a zigzag that runs between them
  const dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1, c = dx / L, s = dy / L, at = (d, o) => [x1 + c * d - s * o, y1 + s * d + c * o]; let a = at(0, h); g.moveTo(a[0], a[1]); a = at(L, h); g.lineTo(a[0], a[1]); a = at(0, -h); g.moveTo(a[0], a[1]); a = at(L, -h); g.lineTo(a[0], a[1]); if (!Q) return;      // at the low level the two wires say it
  const p = Math.max(11, L / 40); let e = Math.floor(ph) & 1 ? 1 : -1; for (let d = p * fract(ph), i = 0; d < L; d += p, i++, e = -e) { a = at(d, e * h); if (i) g.lineTo(a[0], a[1]); else g.moveTo(a[0], a[1]); }
}
function grid(g, L, ox, oy, t) {                     // Live Grid: the arcs of one volley stand for a while, with a post at every foe they held on to; bright when they are born, thinner when they go
  const k = K('laserE.prism'), q = pk('post', 'laserE.prism'), net = (e) => e.arc && e.k === 'laserE.prism'; g.lineJoin = 'bevel';
  for (let i = 0; i < L.length;) {
    const b = L[i]; if (!net(b)) { i++; continue; } const a = clamp(b.life / Math.min(0.3, b.ml), 0, 1), f = clamp(1 - (b.ml - b.life) / 0.2, 0, 1), P = []; let j = i; g.beginPath();
    for (; j < L.length && (L[j].life === b.life || !L[j].arc); j++) { const e = L[j]; if (!net(e)) continue; if (!e.i) P.push(e.x1 + ox, e.y1 + oy); P.push(e.x2 + ox, e.y2 + oy); truss(g, e.x1 + ox, e.y1 + oy, e.x2 + ox, e.y2 + oy, 4.6 + 3 * f, t * 5); }
    line(g, k[0], 1.5 + 1.8 * f, a * (0.7 + 0.12 * sin(t * 23 + i) + 0.18 * f), f > 0.3); g.globalAlpha = prn ? 1 : a; const z = (prn ? a : 1) * (1.1 + 0.6 * f); for (let n = 0; n < P.length; n += 2) put(g, q, P[n], P[n + 1], cos(t * 2), sin(t * 2), z, z); g.globalAlpha = 1; i = j;
  }
}
// ---- Pulsar: a broad beam that stays and turns. Its two edges are exactly as far apart as it strikes; fronts of light run outwards along it, and the way it came glows on for a moment
function pulsarAt(g, b, x, y, ang, L, k, t) {
  const age = b.ml - b.life, a = clamp(age / 0.10, 0, 1) * clamp(b.life / 0.20, 0, 1); if (a < 0.03) return; const c = cos(ang), s = sin(ang), W = (b.w || 30) * (0.35 + 0.65 * a), far = Math.min(L, Math.hypot(V1 - V0, V3 - V2)), X = (d, o) => x + c * d - s * o, Y = (d, o) => y + s * d + c * o;
  if (Q > 1 && b.sw && !prn) { const v = b.sw.tot / b.sw.T, q = Math.min(age, 0.26) * v; for (const f of [1, 0.5]) { g.beginPath(); g.moveTo(x, y); g.lineTo(X(far, 0), Y(far, 0)); g.lineTo(x + cos(ang + q * f / 2) * far * 1.02, y + sin(ang + q * f / 2) * far * 1.02); g.lineTo(x + cos(ang + q * f) * far, y + sin(ang + q * f) * far); g.closePath(); g.fillStyle = k[1]; g.globalAlpha = 0.07 * a; g.fill(); } }
  band(g, x, y, ang, far, W, k[0], (Q > 1 ? prn ? 0.26 : 0.13 : 0.2) * a); if (Q > 1) band(g, x, y, ang, far, W * 0.45, k[0], (prn ? 0.3 : 0.16) * a);
  flare(g, x, y, ang, far, W); line(g, k[0], 1.9, 0.75 * a, 0);
  if (Q) { const D = 118, d0 = (t * 760) % D, m = prn ? 0.8 : 0.86; g.beginPath(); for (let d = d0 + W * 1.5; d < far; d += D) { g.moveTo(X(d - W * 0.5, -W * m), Y(d - W * 0.5, -W * m)); g.quadraticCurveTo(X(d + W * 0.5, 0), Y(d + W * 0.5, 0), X(d - W * 0.5, W * m), Y(d - W * 0.5, W * m)); } line(g, k[1], 2.6, 0.8 * a, 0); }
  g.beginPath(); g.moveTo(X(16, 0), Y(16, 0)); g.lineTo(X(far, 0), Y(far, 0)); line(g, k[0], 6 + 1.6 * sin(t * 31), a, 1);
}
function jag(g, x1, y1, x2, y2, sd, amp, br) {       // lightning: a broken line, with br side branches
  let s = sd | 1; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / L, ny = dx / L, n = clamp(Math.round(L / 24), 3, 14), A = Math.min(amp, L * 0.16); let bx = 0;
  g.moveTo(x1, y1); let X = x1, Y = y1;
  for (let i = 1; i <= n; i++) { const t = i / n, o = i === n ? 0 : (q() * 2 - 1) * A; X = x1 + dx * t + nx * o; Y = y1 + dy * t + ny * o; g.lineTo(X, Y); if (br && bx < br && i < n && i > 0 && q() < 0.5) { bx++; const a = Math.atan2(dy, dx) + (q() < 0.5 ? -1 : 1) * (0.5 + 0.5 * q()), l = 16 + 26 * q(); g.lineTo(X + cos(a) * l, Y + sin(a) * l); g.lineTo(X + cos(a + 0.5) * l * 1.6, Y + sin(a + 0.5) * l * 1.6); g.moveTo(X, Y); } }
}
function dJag(g, p, x, y, k) { const st = Math.floor(p.t * 22); g.save(); g.lineJoin = 'bevel'; g.beginPath(); jag(g, x, y, x + p.x2, y + p.y2, p.n + st * 977, 22, Q > 1 ? 3 : 0); line(g, p.c, p.w, 1 - k * k, 1); g.restore(); }   // a bolt out of the sky
// the first time a beam is drawn it leaves what outlasts it
function beamBorn(b, k) {
  let a = Math.atan2(b.y2 - b.y1, b.x2 - b.x1), L = Math.hypot(b.x2 - b.x1, b.y2 - b.y1); const c = K(k)[b.i | 0] || K(k)[0]; b.sd = 1 + (dice() * 1e6 | 0); let X = b.x1, Y = b.y1;
  const Z = AIM.on && !b.arc && !b.o && (k === 'laser.prism' || k === 'laserE.prism') ? AIM.q[AIM.on > 1 ? b.i % 3 | 0 : 0] : null;
  if (Z) {                                           // the prism turns to its foe, the ray leaves from it
    if (AIM.on > 1 || !b.i) { Z.a = Z.to = a; Z.t = 0.45; if (AIM.on < 2) { const d = Math.hypot(Z.dx, Z.dy); Z.dx = cos(a) * d; Z.dy = sin(a) * d; } }
    if (Math.abs(wrap(a - Math.atan2(Z.dy, Z.dx))) < 1.7) { b.pz = Z; X = CX + Z.dx; Y = CY + Z.dy; a = Math.atan2(b.y2 - Y, b.x2 - X); L = Math.hypot(b.x2 - X, b.y2 - Y); }
  }
  if (k === 'laser') { const p = add(dCoils, b.x1, b.y1, 0.34, 1); p.ang = a; p.len = L; p.c = c; p.R = 1e9; }
  else if (k === 'laser.lance' || (k === 'laser.prism' && !b.arc)) { if (Q) { const p = add(k === 'laser.lance' ? dSplit : dGlass2, X, Y, 0.32, 1); p.ang = a; p.len = L; p.c = c; p.R = 1e9; } }
  else if (k === 'laserE.lance') { circ(X, Y, 74, 0.34, K(k)[1], 3, 0.9, 0.15, 1, 0, 1); }
  else if (k === 'annihilateV') { const p = pp(pk('ret', k), b.x2, b.y2, 0.5, 2.6, 0.95, 0.8, 1); p.vr = -2.4; p.hold = 0.5; pp(pk('needle', k), b.x2, b.y2, 0.3, 0.6, 1.3, a, 1); }
}
function beams(g, L, ox, oy, t) {
  if (!L.length) return; g.save(); g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; g.lineCap = g.lineJoin = 'round'; let arcs = null, net = 0;
  for (const b of L) {
    const born = !b.ml; if (born) b.ml = Math.max(0.05, b.life); const a = clamp(b.life / b.ml, 0, 1), k = b.k;
    if (!k || !PAL[k]) { FX.drawBeam(g, b.x1 + ox, b.y1 + oy, b.x2 + ox, b.y2 + oy, b.color, a, b.w || (b.ml > 0.17 ? 4 : 6)); g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; continue; }
    if (born) beamBorn(b, k); if (b.arc) { if (k === 'laserE.prism') net = 1; else (arcs || (arcs = {}))[k + (b.i | 0)] = 1; continue; }
    const c = K(k)[b.i | 0] || K(k)[0], Z = AIM.on ? b.pz : null, x1 = (Z ? CX + Z.dx : b.x1) + ox, y1 = (Z ? CY + Z.dy : b.y1) + oy, x2 = b.x2 + ox, y2 = b.y2 + oy;
    const ang = Math.atan2(y2 - y1, x2 - x1), D = Math.hypot(x2 - x1, y2 - y1);
    if (k === 'laser') { band(g, x1, y1, ang, D, b.w, c, (prn ? 0.22 : 0.12) * a); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); line(g, c, 4.4, a, 1); }
    else if (k === 'laser.lance') lanceAt(g, x1, y1, ang, D, a, c, b.w); else if (k === 'laserE.lance') pulsarAt(g, b, x1, y1, ang, D, K(k), t); else if (k === 'laser.prism') facets(g, x1, y1, ang, D, a, c);
    else if (k === 'laserE.prism') { g.beginPath(); truss(g, x1, y1, x2, y2, 8, t * 9); line(g, c, 2.6, a, 1); }
    else if (k === 'annihilateV') { g.save(); g.translate(x1, y1); g.rotate(ang); g.beginPath(); g.moveTo(24, 0); g.lineTo(D * 0.82, -3.4 * a); g.lineTo(D, 0); g.lineTo(D * 0.82, 3.4 * a); g.closePath(); if (prn) { g.strokeStyle = INK; g.lineWidth = OL * 2; g.stroke(); } g.fillStyle = c; g.globalAlpha = prn ? 1 : a; g.fill(); g.restore(); }
  }
  if (net) grid(g, L, ox, oy, t);
  if (arcs) for (const key in arcs) {                // all arcs of a kind (and colour) in one path
    const i = +key.slice(-1), k = key.slice(0, -1), c = K(k)[i]; let a = 0; g.beginPath(); g.lineJoin = 'bevel';
    for (const b of L) { if (b.k !== k || !b.arc || (b.i | 0) !== i) continue; a = Math.max(a, clamp(b.life / b.ml, 0, 1)); const x1 = b.x1 + ox, y1 = b.y1 + oy, x2 = b.x2 + ox, y2 = b.y2 + oy;
      if (k === 'tempest') jag(g, x1, y1, x2, y2, b.sd + Math.floor(t * 24) * 977, 17, Q > 1 ? 2 : 0); else if (k === 'tempestV') { const s = b.sd + Math.floor(t * 20) * 977; jag(g, x1, y1, x2, y2, s, 20, 0); jag(g, x1, y1, x2, y2, s + 5, 9, 0); } }
    line(g, c, k === 'tempestV' ? 3.4 : k === 'tempest' ? 2.8 : 2, a, 1);
  }
  g.restore();
}

// ================================================================ what circles the ship
function orbs(g, L, w, ox, oy, uk, t) {
  if (!L.length || !w) return; const E = !!w.evolved, S = window.Sprites, kind = kindOf(w), k = K(kind), twin = kind.slice(-5) === '.twin', bul = kind.slice(-8) === '.bulwark', k1 = twin && !E ? K('orbit') : k, x0 = CX + ox, y0 = CY + oy;      // k1: the inks of the inner ring
  const hal = Q > 1 && !prn && !E;                   // a halo of light; the endings glow by their rings (ten halos cost as much as the ten blades), in print the ink line sets them off
  let r0 = 0, r1 = 0; for (const o of L) { const r = Math.hypot(o.x - CX, o.y - CY); if (o.outer) r1 = r; else r0 = r; }
  g.save(); g.lineCap = 'round'; g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
  if (bul) { wall(g, x0, y0, (O && O.ring) || r0, L[0].a, E, k, uk); if (E && O && O.ring2) saw(g, x0, y0, O.ring2, k, uk, t); }
  if (E && twin && Q) for (const q of [[r0, k[0]], [r1, k[2]]]) if (q[0]) { g.beginPath(); g.arc(x0, y0, q[0], 0, TAU); if (prn) { g.strokeStyle = q[1]; g.lineWidth = 1.4; g.globalAlpha = 0.7; g.stroke(); g.globalAlpha = 1; } else line(g, q[1], 1.5, 0.4, 0); }     // Halo of Ruin: two rings of light that swing through each other
  if (twin && !E && r1) { g.beginPath(); g.arc(x0, y0, r1, 0, TAU); g.setLineDash([2, 9]); g.strokeStyle = k[0]; g.globalAlpha = prn ? 0.8 : 0.4; g.lineWidth = 1.6; g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  if (Q > 1 && !calm && !bul) for (const out of [0, 1]) { // the wakes: one path for a ring
    const r = out ? r1 : r0; if (!r) continue; const n = (E ? 46 : 30) / r, dir = out ? 1 : -1, c = out ? (E ? k[2] : k[0]) : k1[prn ? 1 : 0]; for (const q of [[n, E ? 3.4 : 2.6, E ? 0.42 : 0.3], [n * 0.55, 5.4, 0.3]]) { g.beginPath(); for (const o of L) if (!!o.outer === !!out) { const a0 = o.a + dir * n * 0.18, a1 = o.a + dir * q[0]; g.moveTo(x0 + cos(a0) * r, y0 + sin(a0) * r); g.arc(x0, y0, r, a0, a1, dir < 0); } g.strokeStyle = c; g.globalAlpha = prn ? 0.75 : q[2]; g.lineWidth = q[1]; g.stroke(); if (prn || E) break; }
    g.globalAlpha = 1;
  }
  g.restore();
  for (let i = 0; i < L.length; i++) {
    const o = L[i], x = o.x + ox, y = o.y + oy; if (x < V0 - 40 || x > V1 + 40 || y < V2 - 40 || y > V3 + 40) continue;
    if (bul) { if (hal) FX.glow(g, x, y, 25 * uk, k[0], 0.3); S.draw(g, E ? 'a_goldplate' : 'a_plate', x, y, (E ? 42 : 37) * uk, o.a + HP); }
    else if (E) { if (hal) FX.glow(g, x, y, 27 * uk, o.outer ? k[2] : k[0], 0.28); S.draw(g, o.outer ? 'a_glaive' : 'a_blade', x, y, 44 * uk, (o.outer ? -10 : 9) * t + i * 1.3); }
    else if (o.outer) { if (hal) FX.glow(g, x, y, 24 * uk, k[0], 0.26); S.draw(g, 'a_moon', x, y, 38 * uk, 0.35 * sin(t * 1.3 + i)); }
    else FX.drawOrb(g, x, y, (o.sz || 11) * uk, prn ? '#8a5bff' : k1[0], t);
  }
}
const honey = (n) => shp('honey' + n, () => { const p = new Path2D(), h = TAU / n / 1.732; for (let i = 0; i < n; i++) { const a = i * TAU / n, c = cos(a), s = sin(a); for (let j = 0; j < 6; j++) { const b = a + j * TAU / 6, x = c + cos(b) * h, y = s + sin(b) * h; if (j) p.lineTo(x, y); else p.moveTo(x, y); } p.closePath(); } return p; });      // one row of cells, bent to a ring
const battle = (n, w) => shp('battle' + n + '/' + w, () => { const p = new Path2D(), d = TAU / n; for (let i = 0; i < n; i++) { const a = i * d, m = a + d * 0.5, e = a + d; p[i ? 'lineTo' : 'moveTo'](cos(a) * (1 + w * 0.5), sin(a) * (1 + w * 0.5)); p.arc(0, 0, 1 + w * 0.5, a, m); p.arc(0, 0, 1 + w * 1.15, m, e); } p.closePath(); return hole(p, 1 - w * 0.5); });      // a wall with its battlements outside
const sawP = (n, w) => shp('saw' + n + '/' + w, () => { const p = new Path2D(), d = TAU / n; for (let i = 0; i < n; i++) { const a = i * d; p[i ? 'lineTo' : 'moveTo'](cos(a) * (1 - w * 0.2), sin(a) * (1 - w * 0.2)); p.quadraticCurveTo(cos(a + d * 0.55) * (1 + w * 0.05), sin(a + d * 0.55) * (1 + w * 0.05), cos(a + d * 1.12) * (1 + w), sin(a + d * 1.12) * (1 + w)); p.lineTo(cos(a + d) * (1 - w * 0.2), sin(a + d) * (1 - w * 0.2)); } p.closePath(); return hole(p, 1 - w * 0.62); });      // teeth that lean the way it turns
const width = (px, R) => clamp(Math.round(px / R * 50) / 50, 0.02, 0.5);      // the thickness of a ring as a part of its radius, in steps, so that few outlines are kept
function wall(g, x, y, R, a, E, k, uk) {             // Bulwark Ring: a curtain of cells from plate to plate, all the way round. Citadel: a wall of gold with battlements
  if (R < 1) return; const n = clamp(Math.round(TAU * R / ((E ? 34 : 25) * uk)), 10, 44);
  if (!E) { if (Q > 1 && !prn) { g.beginPath(); g.arc(x, y, R, 0, TAU); g.strokeStyle = k[0]; g.globalAlpha = 0.10; g.lineWidth = 22 * uk; g.stroke(); g.globalAlpha = 1; } rim(g, Q ? honey(n) : DISC, x, y, R, a, k[0], prn ? 1.7 : 1.5, prn ? 0.9 : 0.62, 0); return; }
  const w = width(13 * uk, R); blot(g, battle(n, w), x, y, R, a, k[0], prn ? 1 : 0.42, 0); if (!prn) rim(g, DISC, x, y, R * (1 - w * 0.5), 0, k[1], 1.3, 0.55, 0);
}
function saw(g, x, y, R, k, uk, t) {                 // the outer ring of the Citadel: a blade without an end, turning against the wall
  const n = clamp(Math.round(TAU * R / (30 * uk)), 12, 48), w = width(15 * uk, R); if (Q > 1 && !prn) { g.beginPath(); g.arc(x, y, R, 0, TAU); g.strokeStyle = k[0]; g.globalAlpha = 0.09; g.lineWidth = 30 * uk; g.stroke(); g.globalAlpha = 1; }
  blot(g, sawP(n, w), x, y, R, t * 2.1, k[0], prn ? 1 : 0.62, 6); if (Q) rim(g, DISC, x, y, R * (1 - w * 0.4), 0, prn ? PAPER : '#ffffff', prn ? 1.6 : 1.4, prn ? 0.9 : 0.7, 0);
}

// ================================================================ what the ship wears: the shield, the prism, Nova Pulse drawing breath
const PLATE = { shield: 'plate', 'shield.mirror': 'plateM', 'shield.ram': 'plateR', 'shieldE.mirror': 'plateE', 'shieldE.ram': 'plateC' }, plateOf = (w) => (w ? kindOf(w) : 'shield');
function shield(g, p, w, x, y, uk, t) {
  const n = p.shield, max = p.shieldMax || n; if (!w || !max) return; const kind = kindOf(w), k = K(kind), R = (p.r + 15) * uk, a0 = t * (w.evolved ? -0.9 : 0.6), q = pk(PLATE[kind] || 'plate', kind), sl = pk('slot', kind);
  if (n > 0 && Q > 0) FX.glow(g, x, y, R * 1.45, k[0], prn ? 0.10 + 0.04 * n : 0.07 + 0.03 * n);
  g.save(); g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
  if (n > 0 && !prn) { g.beginPath(); g.arc(x, y, R, 0, TAU); line(g, k[0], 1.1, 0.22 + 0.06 * n, 0); }
  const s = uk * clamp(5.4 / max, 0.86, 1.12); g.globalAlpha = 1; for (let i = 0; i < max; i++) { const a = a0 + i * TAU / max, ca = cos(a), sa = sin(a); const z = i === n - 1 && p.ram > 0 ? s * (1 - 0.09 * p.ram) : s; put(g, i < n ? q : sl, x + ca * R, y + sa * R, ca, sa, z, z); }      // p.ram: how many foes the plate in use has thrown already
  g.restore();
}
function block(p, w, ang) {                          // a charge is spent: the plate breaks where the blow came from
  const kind = plateOf(w), a = ang == null ? dice() * TAU : ang, R = p.r + 15, q = pk('sliver', kind), x = cos(a) * R, y = sin(a) * R;
  for (let i = Q > 1 ? 7 : 4; i > 0; i--) { const b = a + rr(-1.1, 1.1); fly(pp(q, p.x + x, p.y + y, rr(0.3, 0.5), rr(0.7, 1.2), 0.5, dice() * TAU, 1), b, rr(90, 260), 3, rr(-9, 9)); }
  const h = web(HEXP, x, y, 34, 0.32, K(kind)[0], 3, 1, 0.3, 1, a, 1); h.fw = 1; const c = raysP((th) => shp('flash' + th, () => { const o = new Path2D(), d = 0.35 + 0.55 * (1 - th), x = cos(0.8), y = sin(0.8), r = Math.hypot(x + d, y), t = Math.atan2(y, x + d); o.arc(0, 0, 1, -0.8, 0.8); o.arc(-d, 0, r, t, -t, true); o.closePath(); return o; }), 0, 0, (R + 6) * 1.25, 0.3, K(kind)[1], 1, a, { s0: 0.72, k: 'flash', w: 6 }); c.fw = 1;      // the flash of the plate, a sickle
}
function charge(p, w) { const kind = plateOf(w), q = add(dHome, 0, 0, 0.34, 1); q.fw = 1; q.q = pk(PLATE[kind] || 'plate', kind); q.ang = dice() * TAU; q.len = p.r + 15; }   // a plate flies home
function dHome(g, p, x, y, k) { const d = p.len * (1 + 2.2 * (1 - ease(k))), a = p.ang + 1.2 * (1 - k); if (!prn) g.globalAlpha = k; put(g, p.q, x + cos(a) * d, y + sin(a) * d, cos(a), sin(a), 1.4 - 0.4 * k, 1.4 - 0.4 * k); }
function gear(g, p, x, y, uk, t) {
  g.save();
  for (const w of p.weapons) {
    if (w.key === 'nova') {
      const kind = kindOf(w), k = K(kind); g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
      if (Q > 1 && w._cd > 0 && w._cd < 0.2) { const e = 1 - w._cd / 0.2, q = pk('spark', kind); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.3, d = p.r + 8 + 44 * (1 - e); if (!prn) g.globalAlpha = e; put(g, q, x + cos(a) * d, y + sin(a) * d, -cos(a), -sin(a), 0.9, 0.9); } g.globalAlpha = 1; }
    } else if (w.key === 'laser' && AIM.on) {        // Prism Array: one prism that splits the light; Live Grid: three
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; for (let i = 0; i < AIM.on; i++) { const q = AIM.q[i]; window.Sprites.draw(g, 'a_prism', x + q.dx, y + q.dy, (AIM.on > 1 ? 21 : 27) * uk * (1 + 0.24 * Math.max(0, q.t)), q.a + HP); }
    }
  }
  if (p.comet > 0) comet(g, p, x, y, uk, t); else if (p.hot) hot(g, p, x, y, uk, t);
  g.restore();
}
const tailsP = (q) => shp('tails' + q, () => { const p = new Path2D(); for (let i = -2; i <= 2; i++) spear(Math.PI + i * 0.30, 0.62, 0.9 + (1.9 - 0.3 * Math.abs(i)) * q, 0.17 - 0.02 * Math.abs(i), p, 0.16); return p; });
const bowP = () => shp('bow', () => { const p = new Path2D(), w = 1.3, d = 0.34, x = cos(w), y = sin(w), r = Math.hypot(x + d, y), t = Math.atan2(y, x + d); p.arc(0, 0, 1, -w, w); p.arc(-d, 0, r, t, -t, true); p.closePath(); return p; });
function comet(g, p, x, y, uk, t) {                   // Comet Hull: a bow wave ahead of the ship, five tails behind her, shorter as the time runs out
  const k = K('shieldE.ram'), q = step(clamp(p.comet / 1.6, 0.15, 1)), R = 44 * uk, a = p.face, f = 1 + 0.06 * sin(t * 37); g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; g.globalAlpha = 1;
  blot(g, tailsP(q), x, y, R * f, a + 0.05 * sin(t * 23), k[1], 0.85, 9, 1, prn || Q < 2 ? null : fade(g, 'tails' + k[1], [[0.6, '#fff6d8', 1], [1.3, k[1], 0.9], [2.8, k[1], 0]]));
  for (const e of [1.12, 0.92]) blot(g, bowP(), x, y, R * e * (2 - f), a, e > 1 ? k[0] : prn ? PAPER : '#ffffff', e > 1 ? 0.9 : 0.75, 9);
}
function hot(g, p, x, y, uk, t) {                     // Comet Hull, ready: the bow glows, the next ram starts the comet
  const k = K('shieldE.ram'), R = 41 * uk, u = 0.5 + 0.5 * sin(t * 7); g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; g.globalAlpha = 1;
  blot(g, bowP(), x, y, R * (1 + 0.05 * u), p.face, k[1], 0.5 + 0.35 * u, 8); if (Q > 1) blot(g, bowP(), x, y, R * 0.88, p.face, prn ? PAPER : '#ffffff', 0.25 + 0.3 * u, 0);
}
const F0 = { blaster: 'lancer', spread: 'breacher', missile: 'cluster', orbit: 'twin', nova: 'overpressure', laser: 'lance', shield: 'mirror' };      // FORK0 of the game: an evolution that names no form is the one its weapon had until 3.5
const kindOf = (w) => { const f = w.fork || (w.evolved && F0[w.key]); return w.key + (w.evolved ? 'E' : '') + (f ? '.' + f : ''); };

// ================================================================ ULTIMATES: the call. x, y: where; R: how far
const flakeP = () => shp('flake', () => { const p = new Path2D(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6, c = cos(a), s = sin(a); p.moveTo(0, 0); p.lineTo(c, s); for (const q of [[0.30, 0.24], [0.52, 0.24], [0.74, 0.17]]) for (const e of [1.02, -1.02]) { p.moveTo(c * q[0], s * q[0]); p.lineTo(c * q[0] + cos(a + e) * q[1], s * q[0] + sin(a + e) * q[1]); } } return p; });
const spikesP = (n) => (th) => shp('spikes' + n + '/' + th, () => { const p = new Path2D(); let s = 9; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < n; i++) spear(i * TAU / n, 0.76 - 0.04 * q(), i % 2 ? 0.90 : 0.96 + 0.04 * q(), 0.030 * th, p, 0.28); return p; });
const gridP = () => shp('hexgrid', () => { const p = hexa(1); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; p.moveTo(0, 0); p.lineTo(cos(a), sin(a)); } hexa(0.62, 0, p); hexa(0.3, 0, p); return p; });
const dialP = () => shp('dial', () => { const p = new Path2D(); for (let i = 0; i < 60; i++) { const a = i * TAU / 60, l = i % 15 ? i % 5 ? 0.95 : 0.88 : 0.78; p.moveTo(cos(a) * l, sin(a) * l); p.lineTo(cos(a), sin(a)); } return p; });
const ray = (n, r0, w, odd) => (th) => shp('ray' + n + '/' + r0 + '/' + th, () => rays(n, r0, 1, w * th, odd));
function dCloud(g, p, x, y, k) {                     // Tempest: a storm gathers over the ship
  const s = k < 0.16 ? ease(k / 0.16) : 1, e = k > 0.72 ? (k - 0.72) / 0.28 : 0; y -= 5 * sin(k * 5); if (!prn) g.globalAlpha = (1 - e) * 0.95; const q = s * (prn ? 1 - e * e : 1 + 0.12 * e); put(g, p.q, x, y, 1, 0, q, q);
  if (fract(p.t * 8.5) < 0.42 && k < 0.8) { const c = p.c, i = Math.floor(p.t * 8.5); if (prn) put(g, pk('fork', 'tempest'), x - 18 + 18 * (i % 3), y + 20, 1, 0, 0.8, 0.8); else { g.globalAlpha = 1; FX.glow(g, x - 26 + 26 * (i % 3), y + 2, 34, c, 0.75); FX.glow(g, x - 26 + 26 * (i % 3), y + 6, 14, '#ffffff', 0.8); } }
}
function dGlass(g, p, x, y, k) {                     // Permafrost: a hexagon of ice lies down on the ground
  const s = p.len * (k < 0.18 ? ease(k / 0.18) : 1), e = k > 0.6 ? (k - 0.6) / 0.4 : 0, a = 1 - e; g.save(); g.translate(x, y); g.scale(s, s); g.globalAlpha = (prn ? 0.34 : 0.17) * a; g.fillStyle = p.c; g.fill(HEX); g.restore(); g.globalAlpha = 1; rim(g, gridP(), x, y, s, 0, p.b, 2, prn ? a : 0.55 * a, 0); rim(g, HEX, x, y, s, 0, p.c, 4, a, 1);
}
function dPillar(g, p, x, y, k) { const h = k < 0.2 ? ease(k / 0.2) : k > 0.7 ? 1 - Math.pow((k - 0.7) / 0.3, 2) : 1; if (h < 0.05) return; if (!prn) g.globalAlpha = k > 0.7 ? h : 1; g.save(); g.translate(x, y); g.scale(1, h); g.drawImage(p.q.c, -p.q.x * p.s0, -p.q.y * p.s0, p.q.w * p.s0, p.q.h * p.s0); g.restore(); }
function dJudge(g, p, x, y, k) {                     // Annihilation: the star of judgement opens over the whole field, hollow, so that shots stay visible
  const e = ease(k), r = p.len * (0.08 + 0.92 * e), a = 1 - k, th = step(prn ? 1 - k : 1); blot(g, shp('judge' + th, () => { const q = star(8, 1, 0.52), h = [], f = 1 - 0.14 * th; for (let i = 15; i >= 0; i--) { const t = i * Math.PI / 8, z = (i & 1 ? 0.5 : 1) * f; h.push([cos(t) * z, sin(t) * z]); } return poly(h, q); }), x, y, r, HP + 0.12 * k, p.c, 0.7 * a, 16);
  blot(g, shp('cross4' + th, () => { const q = new Path2D(); for (let i = 0; i < 4; i++) spear(i * HP, 0, 1, 0.018 * th * th, q, 0.06); return q; }), x, y, p.len * 1.15, 0, prn ? p.b : p.c, a, 12, 1, fadeOf(g, 'rays', 1, p.c, '')); if (k < 0.3) blot(g, star(8, 1, 0.5), x, y, 70 * (1 - k * 3.2), HP, p.b, 0.9, 10);
}
function dCoin(g, p, x, y, k) {                      // Midas Protocol: one great coin turns over the ship
  const s = k < 0.12 ? ease(k / 0.12) : k > 0.86 ? 1 - Math.pow((k - 0.86) / 0.14, 2) : 1, w = cos(p.t * 7.5), f = Math.max(0.10, Math.abs(w)); y -= 10 * ease(k); if (s < 0.05) return;
  g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; blot(g, ray(12, 0.3, 0.035, 0.7)(1), x, y, 82 * s, p.t * 1.1, p.c, prn ? 1 : 0.8, 0, 1, fadeOf(g, 'rays', 1, p.c, ''), 1); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  g.save(); g.translate(x, y); g.scale(f, 1); window.Sprites.draw(g, 'a_crown', 0, 0, 62 * s, 0); g.restore();
}
function dEye(g, p, x, y, k) {                       // Insight Rush: an eye opens
  const o = k < 0.2 ? ease(k / 0.2) : k > 0.82 ? 1 - Math.pow((k - 0.82) / 0.18, 2) : fract(p.t * 1.1) > 0.93 ? 0.15 : 1, w = 38, h = 21 * o + 0.6, a = k > 0.9 && !prn ? (1 - k) * 10 : 1; g.lineCap = g.lineJoin = 'round';
  const lid = new Path2D(); lid.moveTo(x - w, y); lid.quadraticCurveTo(x, y - h * 1.9, x + w, y); lid.quadraticCurveTo(x, y + h * 1.9, x - w, y); lid.closePath();
  g.beginPath(); for (let i = 0; i < 7; i++) { const t = -HP + (i - 3) * 0.42, r = 27 + (i % 2 ? 0 : 6); g.moveTo(x + cos(t) * r * 1.12, y + sin(t) * (r - 6) * (0.5 + 0.5 * o)); g.lineTo(x + cos(t) * (r + 11) * 1.12, y + sin(t) * (r + 5) * (0.5 + 0.5 * o)); } line(g, p.c, 2, a, 0);
  if (prn) { g.fillStyle = PAPER; g.fill(lid); } else { g.globalAlpha = 0.16 * a; g.fillStyle = p.c; g.fill(lid); g.globalAlpha = 1; } line(g, p.c, 3, a, !prn, lid);
  if (o > 0.4) { g.save(); g.clip(lid); const d = 5 * sin(p.t * 3.1); blot(g, DISC, x + d, y, 13, 0, p.c, 0.75 * a, 4); blot(g, DISC, x + d, y, 6, 0, prn ? INK : '#ffffff', a, 0); g.restore(); }
}
function dAtom(g, p, x, y, k) {                      // Chain Reactor: the blast of an atom, three orbits and what flies on them
  const r = p.len * (0.2 + 0.8 * ease(k)); g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 3; i++) { const a = p.rot + i * Math.PI / 3; g.moveTo(x + cos(a) * r, y + sin(a) * r); g.ellipse(x, y, r, r * 0.34, a, 0, TAU); } line(g, p.c, 2.4 * (1 - 0.4 * k), 1 - k, 0);
  for (let i = 0; i < 3; i++) { const a = p.rot + i * Math.PI / 3, f = k * 7 + i * 2, u = cos(f) * r, v = sin(f) * r * 0.34; blot(g, DISC, x + u * cos(a) - v * sin(a), y + u * sin(a) + v * cos(a), 4 * (1 - 0.6 * k), 0, p.b, 1 - k, 3); } blot(g, DISC, x, y, 9 * (1 - k), 0, p.b, 1 - k, 8);
}
const CAST = {
  tempest(x, y, R, k) { const p = add(dCloud, 0, -66, 1.05, 1); p.fw = 1; p.o = 1; p.q = pk('cloud', 'tempest'); p.c = k[0]; },
  tempestV(x, y, R, k, o) {                          // Forked Tempest: the first blow falls from the sky
    if (!o) return; const p = add(dJag, o.x + rr(-70, 70), o.y - 560, 0.36, 1); p.x2 = o.x - p.x; p.y2 = 560; p.n = 1 + (dice() * 1e6 | 0); p.c = k[0]; p.w = 6; p.R = 700; web(shp('crack7', () => cracks(7, 0.12, 1)), o.x, o.y, 84, 0.6, k[0], 2.6, 0.9, 0.4, 1, dice() * TAU, 1).u = 1; circ(o.x, o.y, 60, 0.3, k[1], 4, 0.9, 0.1, 1, 1, 1);
  },
  cryo(x, y, R, k) {                                 // Cryo Nova: a snow crystal opens on the ground, spikes stand along its edge
    const r = dice(), w = web(flakeP(), x, y, R * 0.97, prn ? 0.9 : 1.2, k[0], prn ? 7 : 5, 1, 0.1, 1, r, 1); w.u = 1; w.bare = 1; raysP(spikesP(nOf(R, 15, 16, 34)), x, y, R, prn ? 0.65 : 0.8, k[0], 0.95, r, { k: 'spikes', b: k[1], s0: 0.35 });
    if (Q > 1) { const q = pk('icech', 'cryo'); for (let i = 0; i < 10; i++) { const a = dice() * TAU; fly(pp(q, x + cos(a) * R * 0.3, y + sin(a) * R * 0.3, rr(0.5, 0.9), 1.2, 0.6, a), a, rr(100, 240), 2.2, rr(-5, 5)); } }
  },
  cryoV(x, y, R, k) { const p = add(dGlass, x, y, 1.45, 1); p.u = 1; p.len = p.R = R; p.c = k[0]; p.b = k[1]; const q = pk('pillar', 'cryoV'); for (let i = 0; i < 6; i++) { const a = i * TAU / 6, z = add(dPillar, x + cos(a) * R * 0.94, y + sin(a) * R * 0.94, 1.3, 1); z.q = q; z.s0 = clamp(R / 150, 0.8, 1.5); z.d = 0.02 * i; } },
  chrono(x, y, R, k) { const p = web(dialP(), x, y, R, 0.7, k[0], 3, 0.9, 0.25, 1, 0, 1); p.vr = -1.6; circ(x, y, R, 0.6, k[0], 3, 0.8, 0.2, 1, 0, 1); },
  chronoV(x, y, R, k) { const q = pk('chev', 'chronoV'); for (let i = 0; i < 10; i++) { const a = i * TAU / 10; fly(pp(q, x + cos(a) * 26, y + sin(a) * 26, 0.5, 0.8, 1.7, a, 1), a, R * 3.6, 3.4); } circ(x, y, R * 0.6, 0.4, k[0], 2.4, 0.8, 0.2, 1, 0, 1); },
  annihilate(x, y, R, k) { if (calm) { circ(x, y, R, 0.6, k[0], 4, 0.7, 0.1, 1, 0, 1); return; } const p = add(dJudge, x, y, 0.8, 1); p.u = 2; p.len = R; p.R = 1e9; p.c = k[0]; p.b = k[1]; },
  annihilateV(x, y, R, k) { const p = pp(pk('ret', 'annihilateV'), 0, 0, 0.5, 1.6, 2.6, 0, 1); p.u = 2; p.fw = 1; p.vr = 3; },
  goldrush(x, y, R, k) { const p = add(dCoin, 0, -72, 1.5, 1); p.u = 2; p.fw = 1; p.o = 1; p.c = k[0]; circ(x, y, R, 0.5, k[0], 3, 0.8, 0.1, 1, 0, 1); },
  goldrushV(x, y, R, k) { const p = add(dEye, 0, -68, 1.6, 1); p.fw = 1; p.c = k[0]; circ(x, y, R, 0.5, k[0], 3, 0.8, 0.1, 1, 0, 1); },
  chain(x, y, R, k) { const p = add(dAtom, x, y, 0.42, 1); p.len = p.R = R; p.rot = dice() * TAU; p.c = k[0]; p.b = k[1]; },
};
function cast(kind, x, y, R, o) { if (CAST[kind]) CAST[kind](x, y, R || 100, K(kind), o); }

// ---- what hangs in the field: hz.k = meteor, meteorV, singularity, singularityV, gravwell
const TILT = -0.36;
const discP = (front) => shp('disc' + (front ? 1 : 0), () => { const p = new Path2D(), a = front ? 0 : Math.PI, b = front ? Math.PI : TAU; p.ellipse(0, 0, 0.62, 0.19, 0, a, b); p.ellipse(0, 0, 0.27, 0.07, 0, b, a, true); p.closePath(); return p; });
const discI = (front) => shp('disci' + (front ? 1 : 0), () => { const p = new Path2D(), a = front ? 0 : Math.PI, b = front ? Math.PI : TAU; p.ellipse(0, 0, 0.44, 0.125, 0, a, b); p.ellipse(0, 0, 0.29, 0.075, 0, b, a, true); p.closePath(); return p; });
const halfRing = (front) => shp('half' + (front ? 1 : 0), () => { const p = new Path2D(), a = front ? 0 : Math.PI; p.arc(0, 0, 0.70, a, a + Math.PI); p.arc(0, 0, 0.26, a + Math.PI, a, true); p.closePath(); return p; });
function disc(g, front, x, y, r, k, a) {
  const f = fadeOf(g, 'disc', 1, k[0], k[1]); if (f) { blot(g, halfRing(front), x, y, r * 0.3, TILT, k[0], a, 0, 1 / 0.3, f); return; }
  blot(g, discP(front), x, y, r, TILT, k[0], (front ? 0.7 : 0.6) * a, 6); g.globalCompositeOperation = 'source-over'; blot(g, discI(front), x, y, r, TILT, k[1], (front ? 0.9 : 0.75) * a, 0); if (!prn) g.globalCompositeOperation = 'lighter';
}
function core(g, x, y, r, c, w, a) { g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; g.fillStyle = prn ? INK : '#000000'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.globalAlpha = 1; g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; rim(g, DISC, x, y, r * 1.04, 0, c, w, a, 1); }
function blaze(g, hz, x, y, t, k, R) {               // Solar Flare: the ground burns behind the ring: flames all over it, a hem of fire at its edge, thin enough to see what crawls there
  const a = clamp(hz.life / 0.25, 0, 1), q = clamp(hz.t / 0.38, 0, 1), on = R * (1 - (1 - q) * (1 - q)), hem = clamp((hz.t - 0.30) / 0.2, 0, 1) * a; if (a < 0.03 || on < 4) return;
  if (prn) { g.globalAlpha = 0.24 * a; g.fillStyle = k[0]; g.beginPath(); g.arc(x, y, on, 0, TAU); g.arc(x, y, on * 0.80, 0, TAU, true); g.fill(); }
  else { g.save(); g.translate(x, y); g.scale(on, on); g.globalAlpha = a; g.fillStyle = fade(g, 'blaze' + k[0], [[0, k[0], 0.05], [0.6, k[0], 0.10], [0.93, k[0], 0.24], [1, k[0], 0]]); g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); }
  g.globalAlpha = 1; if (hem > 0.05) { const n = nOf(R, 22, 14, 40); blot(g, ringOf('tongues', n, 0.5), x, y, R * (1 + 0.012 * sin(t * 9)), 0.12 * t, k[0], (prn ? 1 : 0.55) * hem, 6, 1, fadeOf(g, 'tongues', 0.5, k[0], k[1]), prn && hem < 0.9 ? 1 : 0); }
  const f = pk('tong', 'novaE.overpressure'), n = clamp(Math.round(R * R / (Q > 2 ? 2300 : Q > 1 ? 3600 : 7000)), 7, 40);
  for (let i = 0; i < n; i++) { const d = R * 0.93 * Math.sqrt((i + 0.6) / n), b = i * 2.39996 + hz.x * 0.01, u = clamp((on - d) / 26, 0, 1) * a; if (u < 0.05) continue; const X = x + cos(b) * d, Y = y + sin(b) * d, z = (0.75 + 0.35 * fract(i * 0.37)) * (prn ? u : 1); g.globalAlpha = prn ? 1 : 0.85 * u; put(g, f, X, Y, 1, 0, z * 0.9, z * (0.85 + 0.3 * sin(t * (8 + i % 4) + i * 2.1))); }
}
function hazard(g, hz, x, y, t) {                    // under the foes. -> false: not one of ours
  const kind = hz.k; if (!kind || !PAL[kind]) return false; const k = K(kind), R = hz.radius, fade = Math.min(1, Math.max(0, hz.life) * 3), W = R + 30; if (x < V0 - W || x > V1 + W || y < V2 - W || y > V3 + W) return true;
  g.save(); g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; g.lineCap = 'round';
  if (hz.type === 'blaze') blaze(g, hz, x, y, t, k, R);
  else if (kind === 'meteor' || kind === 'meteorV') {     // its shadow grows on the ground, a sight closes round the place
    const V = kind === 'meteorV', q = clamp(hz.t / 0.85, 0, 1); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.12 + 0.45 * q; g.fillStyle = prn ? INK : '#000000'; g.beginPath(); g.ellipse(x, y, R * (0.14 + 0.32 * q), R * (0.10 + 0.22 * q), 0, 0, TAU); g.fill();
    g.globalAlpha = (prn ? 0.16 : 0.05) + 0.10 * q; g.fillStyle = k[0]; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); g.globalAlpha = 1; if (!prn) g.globalCompositeOperation = 'lighter';
    rim(g, V ? shp('mk3', () => { const p = new Path2D(); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; p.moveTo(cos(a + 0.7), sin(a + 0.7)); p.arc(0, 0, 1, a + 0.7, a + TAU / 3 - 0.7); poly([[cos(a - 0.16) * 1.02, sin(a - 0.16) * 1.02], [cos(a) * 0.70, sin(a) * 0.70], [cos(a + 0.16) * 1.02, sin(a + 0.16) * 1.02]], p); } return p; }) : shp('mk4', () => { const p = new Path2D(); for (let i = 0; i < 4; i++) { const a = i * HP; p.moveTo(cos(a + 0.24), sin(a + 0.24)); p.arc(0, 0, 1, a + 0.24, a + HP - 0.24); p.moveTo(cos(a - 0.11) * 1.10, sin(a - 0.11) * 1.10); p.lineTo(cos(a) * 0.87, sin(a) * 0.87); p.lineTo(cos(a + 0.11) * 1.10, sin(a + 0.11) * 1.10); } return p; }), x, y, R, (V ? -1.4 : 0.8) * hz.t, k[0], 2.8, 0.55 + 0.35 * q, 0);
    rim(g, DISC, x, y, R * (1 - q) + 5, 0, k[1], 2.4, 0.85, 0);
  } else if (kind === 'singularity') {               // a dark core, a ring of light round it, a tilted disc, and the light of its far side bent over the top
    const r = R * clamp(0.3 + hz.t * 3, 0.02, 1), n = Q > 1 ? 14 : 7; if (Q) FX.glow(g, x, y, r * 0.78, k[0], 0.3 * fade); g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
    g.beginPath(); for (let j = 0; j < n; j++) { const f = fract(t * 0.8 + j * 0.618); for (let i = 0; i < 4; i++) { const u = clamp(f - i * 0.045, 0, 1), d = r * (1 - 0.84 * u), a = j * 2.4 + 3.4 * u * u + t * 0.5; g[i ? 'lineTo' : 'moveTo'](x + cos(a) * d, y + sin(a) * d); } } line(g, k[0], 2, 0.62 * fade, 0);
    disc(g, 0, x, y, r, k, fade); core(g, x, y, r * 0.2, k[1], 2.6, fade);
    g.beginPath(); g.arc(x, y, r * 0.265, TILT + Math.PI + 0.24, TILT + TAU - 0.24); if (prn) line(g, k[1], r * 0.045, 0.85 * fade, 0); else { line(g, k[1], r * 0.034, 0.9 * fade, 0); g.strokeStyle = '#ffffff'; g.globalAlpha = 0.8 * fade; g.lineWidth = r * 0.012; g.stroke(); g.globalAlpha = 1; }
    disc(g, 1, x, y, r, k, fade);
    g.save(); g.translate(x, y); g.rotate(TILT); g.setLineDash([r * 0.16, r * 0.23]); g.lineDashOffset = t * r * 1.9; g.beginPath(); g.ellipse(0, 0, r * 0.52, r * 0.157, 0, 0.05, Math.PI - 0.05); g.strokeStyle = PAPER; g.globalAlpha = 0.8 * fade; g.lineWidth = 1.8; g.stroke(); g.restore();
  } else if (kind === 'singularityV') {              // White Hole: everything leaves it
    const r = R * clamp(0.3 + hz.t * 3, 0.02, 1); if (Q) FX.glow(g, x, y, r * 0.78, k[0], 0.3 * fade); g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
    for (let i = 0; i < 3; i++) { const f = fract(t * 0.85 + i / 3); rim(g, DISC, x, y, r * (0.2 + 0.8 * f), 0, k[0], 3, (1 - f) * 0.95 * fade, 0); } blot(g, ray(12, 0.18, 0.026, 0.72)(1), x, y, r * 0.86, t * 0.5, k[0], 0.5 * fade, 0);
    const q = pk('chev', kind); g.globalAlpha = fade; for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + t * 0.5 + 0.26, d = r * (0.34 + 0.52 * fract(t * 1.3 + (i & 1) * 0.5)); put(g, q, x + cos(a) * d, y + sin(a) * d, cos(a), sin(a), 1, 1); }
    blot(g, shp('white', () => star(12, 1, 0.8)), x, y, r * 0.2, -t, k[0], 0.8 * fade, 14); blot(g, DISC, x, y, r * 0.12, 0, k[1], 0.95 * fade, 10);
  } else {                                           // Gravity Well: a small dark lens, rings sinking into it
    for (let i = 0; i < 4; i++) { const f = fract(t * 1.05 + i / 4); rim(g, DISC, x, y, R * (1 - 0.86 * f), 0, k[0], 1.9, (0.25 + 0.7 * f) * fade, 0); }
    const q = pk('chev', kind); g.globalAlpha = 0.9 * fade; for (let i = 0; i < 4; i++) { const a = i * HP - t * 1.2, d = R * (0.86 - 0.42 * fract(t * 1.05)); put(g, q, x + cos(a) * d, y + sin(a) * d, -cos(a), -sin(a), 0.8, 0.8); } core(g, x, y, R * 0.13, k[1], 2, fade);
  }
  g.restore(); return true;
}
function falling(g, hz, x, y, t) {                   // the rock itself, over the foes
  if (hz.k !== 'meteor' && hz.k !== 'meteorV' || hz.t <= 0) return; const V = hz.k === 'meteorV', k = K(hz.k), q = clamp(hz.t / 0.85, 0, 1), z = (V ? clamp(hz.radius * 0.52, 40, 70) : clamp(hz.radius * 0.5, 70, 124)) * (0.72 + 0.28 * q), X = x + (1 - q) * 260, Y = y - (1 - q) * 460, a = Math.atan2(-0.8706, 0.4921);
  if (X < V0 - 260 || X > V1 + 160 || Y < V2 - 60 || Y > V3 + 280) return; g.save(); g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
  if (V) { g.lineCap = 'round'; const c = cos(a), s = sin(a); g.beginPath(); for (const e of [[-0.17, 3.4], [0.17, 2.7], [0, 4.4]]) { g.moveTo(X + c * z * 0.3 - s * z * e[0], Y + s * z * 0.3 + c * z * e[0]); g.lineTo(X + c * z * e[1], Y + s * z * e[1]); } line(g, k[0], 2.4, 0.9, 1); }
  else { const f = 0.88 + 0.24 * fract(sin(t * 61) * 47); blot(g, shp('ftail', () => new Path2D('M0 -.46C.7 -.62 1 -.3 1.6 -.42C1.5 -.16 2.4 -.2 3.2 .02C2.4 .14 1.9 .1 1.7 .4C1.1 .26 .7 .58 0 .46Z')), X, Y, z * f, a, k[0], 0.85, 0, 1, fadeOf(g, 'tail', 1, k[0], k[1])); blot(g, shp('ftail2', () => new Path2D('M0 -.3C.7 -.38 1.2 -.12 2 .02C1.2 .18 .7 .36 0 .3Z')), X, Y, z * f, a, k[1], 0.9, 0, 1, fadeOf(g, 'tail2', 1, k[1], k[1])); }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; window.Sprites.draw(g, V ? 'a_iron' : 'a_rock', X, Y, z, V ? a + Math.PI + HP : t * 3.6); g.restore();
}
function land(hz) {                                  // -> false: not one of ours
  const kind = hz.k, k = K(kind), x = hz.x, y = hz.y, R = hz.radius; if (!kind || !PAL[kind]) return false;
  if (kind === 'meteor') {
    FX.explosion(x, y, '#ff8a5b', 2.2); const c = pp(pk('crater', kind), x, y, 2.6, R * 0.0052, R * 0.0056, 0, 1); c.u = 1; c.hold = 0.5; c.R = R; if (!prn) { const h = pp(pk('glowc', kind), x, y, 1.1, R * 0.0052, R * 0.0056, 0, 1); h.u = 1; h.R = R; } ringP('tongues', x, y, R, 0.5, nOf(R, 16, 18, 40), k[0], 0.95, { b: k[1], rot: dice(), w: 10 }); raysP(ray(10, 0.12, 0.05, 0.6), x, y, R * 0.8, 0.34, k[0], 1, dice() * TAU);
    const q = pk('chip', kind); for (let i = Q > 1 ? 11 : 5; i > 0; i--) { const a = dice() * TAU, z = rr(0.9, 1.9); fly(pp(q, x, y, rr(0.5, 0.95), z, z * 0.7, a, 1), a, rr(0.9, 2.4) * R, 2.2, rr(-12, 12)).o = 1; }
  } else if (kind === 'meteorV') {
    FX.explosion(x, y, '#8fd0ff', 1.1); const c = pp(pk('crater', kind), x, y, 1.8, R * 0.0044, R * 0.0048, 0.4, 1); c.u = 1; c.hold = 0.4; c.R = R; if (!prn) { const h = pp(pk('glowc', kind), x, y, 0.8, R * 0.0044, R * 0.0048, 0.4, 1); h.u = 1; h.R = R; } raysP(ray(9, 0.05, 0.055, 0.66), x, y, R, 0.36, k[0], 1, dice() * TAU); circ(x, y, R, 0.34, k[1], 2.6, 0.9, 0.15, 1, 1, 1);
    const q = pk('nail', kind); for (let i = Q > 1 ? 7 : 4; i > 0; i--) { const a = dice() * TAU; fly(pp(q, x, y, rr(0.35, 0.6), 1.2, 0.8, a, 1), a, rr(2, 4) * R, 4).o = 1; }
  } else if (kind === 'singularity') {               // it closes, and two jets leave along its axis
    FX.explosion(x, y, '#8a5bff', 1.3); circ(x, y, R * 0.85, 0.28, k[0], 4, 0.9, 1, 0.05, 0, 1); raysP((th) => shp('jets' + th, () => { const p = spear(HP, 0, 1, 0.055 * th, null, 0.2); return spear(-HP, 0, 1, 0.055 * th, p, 0.2); }), x, y, R * 1.35, 0.55, k[1], 0.95, TILT, { s0: 0.1, w: 10 }); const p = ringP('thin', x, y, R, 0.5, 7, k[0], 0.9, { b: k[1], rot: dice() * TAU, vr: 2.4 }); p.d = 0.08;
  } else if (kind === 'singularityV') { raysP(ray(12, 0.1, 0.03, 0.7), x, y, R * 0.8, 0.4, k[0], 0.7, 0, { s0: 0.4 }); circ(x, y, R, 0.4, k[0], 3, 0.9, 0.2, 1, 1, 1);
  } else if (kind === 'gravwell') { circ(x, y, R, 0.26, k[0], 3, 0.9, 1, 0.05, 0, 1); circ(x, y, R, 0.34, k[1], 2.4, 0.8, 0.1, 1, 1, 1).d = 0.12; FX.explosion(x, y, '#7b6bff', 0.8); }
  return true;
}

// ================================================================ what an arm leaves on a foe, drawn with the foe: ice, fire, cracks. r: its radius
let VAR = {};
function frost(g, e, x, y, r) {
  const V = !!VAR.cryo, big = r > 40; g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = prn ? 1 : 0.92;
  if (V) { const s = r * 1.3 / 21; put(g, pk('block', 'cryoV'), x, y, 1, 0, s, s); }
  else { const q = pk('icecl', 'cryo'), s = Math.max(0.55, r / (big ? 34 : 20)), n = big ? 6 : Q > 1 ? 3 : 1; for (let i = 0; i < n; i++) { const a = big ? i * TAU / 6 + 0.4 : [HP, 2.75, 0.4][i], v = s * (i ? 0.52 : 0.72); put(g, q, x + cos(a) * r * 0.86, y + sin(a) * r * 0.8 + 2, 1, 0, v, v); } }
  g.restore();
}
function burn(g, e, x, y, r, t) {
  const q = pk('tong', 'novaE.overpressure'), n = Q > 1 ? r > 34 ? 4 : 2 : 1, s = clamp(r / 20, 0.6, 2.2); g.save(); g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
  for (let i = 0; i < n; i++) { const f = 0.8 + 0.3 * sin(t * 17 + e.x * 0.3 + i * 2.2), X = n < 2 ? 0 : (i / (n - 1) - 0.5) * 1.1 * r; put(g, q, x + X, y - r * (0.15 + 0.2 * (i & 1)), 1, 0, s * 0.9, s * f); } g.restore();
}
PD.sund = [-26, -26, 26, 26, 4, (P) => { const p = shards(7, 1.5), m = new Path2D(); m.addPath(p, new DOMMatrix([22, 0, 0, 22, 0, 0])); P.f(m, P.a, P.prn ? 1 : 0.8); P.hs('M-5 -9L0 -2L-3 3L4 9M0 -2L7 -5', 1.4); if (!P.prn) P.s('M-5 -9L0 -2L-3 3L4 9M0 -2L7 -5', 2.4, P.a, 0.7); }];
PD.sund2 = [-31, -31, 31, 31, 4, (P) => { for (let i = 0; i < 5; i++) { const a = i * TAU / 5, c = cos(a), s = sin(a), q = (r, o) => (c * r - s * o).toFixed(1) + ' ' + (s * r + c * o).toFixed(1); P.f('M' + q(20, 0) + 'L' + q(24, -3.4) + 'L' + q(28.5, 0) + 'L' + q(24, 3.4) + 'Z', P.b); const v = 'M' + q(18, 0) + 'L' + q(12.5, 2.6) + 'L' + q(8, -1.4); P.s(v, P.prn ? 2.2 : 2.4, P.b, P.prn ? 1 : 0.85); P.hs(v, 0.9); } }];
function sunder(g, e, x, y, r, t) {
  const s = r * 1.24 / 22, a = t * 0.7 + e.x * 0.01; g.save(); g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; if (!prn) g.globalAlpha = 0.9; put(g, pk('sund', 'nova.sunder'), x, y, cos(a), sin(a), s, s);
  if (e.sunderN > 1) { const z = s * (1 + 0.04 * sin(t * 14)); put(g, pk('sund2', 'novaE.sunder'), x, y, cos(-a), sin(-a), z, z); } g.restore();      // Faultline: with the next crack it shatters
}
function deep(g, e, x, y, r, t) {                    // Kingslayer: a blade for every hit, five at most; they close in on the foe
  const n = Math.min(5, e.dp | 0), q = pk('brand', 'blasterE.lancer'), z = clamp(r / 24, 0.85, 1.9), R = r + (15 - 1.7 * n) * z; if (!n) return; g.save(); g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
  for (let i = 0; i < n; i++) { const a = i * TAU / 5 - HP + t * 0.6; put(g, q, x + cos(a) * R, y + sin(a) * R, cos(a), sin(a), z, z); } g.restore();
}
function thaw(x, y, r) { const V = !!VAR.cryo, q = pk('icech', V ? 'cryoV' : 'cryo'); for (let i = many(V ? 6 : 4); i > 0; i--) { const a = dice() * TAU; fly(pp(q, x + cos(a) * r * 0.5, y + sin(a) * r * 0.5, rr(0.25, 0.45), V ? 1.3 : 1, 0.5, a), a, rr(70, 170), 3, rr(-8, 8)); } }

// ================================================================ fields that last as long as the ability does. share: how much of it is left
let MX = {};
const share = (k, v) => { if (!(v > 0)) { MX[k] = 0; return 0; } if (!(MX[k] >= v)) MX[k] = v; return v / MX[k]; };
function fields(g, o, x, y, uk, t, under) {
  const p = o.p; g.save(); g.globalCompositeOperation = prn ? 'source-over' : 'lighter'; g.lineCap = g.lineJoin = 'round';
  if (under) {
    const s = share('slow', o.slow);
    if (s > 0) {                                     // Chrono Field: a clock lies under the ship; its hand runs backwards, its rim is the time left
      const k = K('chrono'), a = Math.min(1, s * 8), R = 98 * uk * Math.min(1, (1 - s) * 14 + 0.25), h = -t * 2.4, H = -t * 0.2 - 1; if (!prn) { g.globalAlpha = 0.10 * a; g.fillStyle = k[0]; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); g.globalAlpha = 1; }
      if (prn) { g.save(); g.translate(x, y); g.scale(R, R); g.lineCap = 'butt'; g.lineWidth = 2.6 / R; g.strokeStyle = k[1]; g.stroke(dialP()); g.restore(); } else rim(g, dialP(), x, y, R, 0, k[0], 1.8, 0.75 * a, 0); g.beginPath(); g.arc(x, y, R * 1.08, -HP, -HP + TAU * s); line(g, k[0], 4, 0.85 * a, prn ? 0 : 1);
      g.beginPath(); g.moveTo(x - cos(h) * R * 0.14, y - sin(h) * R * 0.14); g.lineTo(x + cos(h) * R * 0.84, y + sin(h) * R * 0.84); line(g, k[0], 2.4, 0.9 * a, 1); g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(H) * R * 0.52, y + sin(H) * R * 0.52); line(g, k[0], 4.2, 0.9 * a, 1);
    }
  } else {
    const h = share('haste', o.haste), r = share('rush', o.rush);
    if (h > 0) {                                     // Haste Field: green arrows race round the ship; as many as there is time
      const k = K('chronoV'), R = (p.r + 27) * uk, n = Math.max(1, Math.ceil(h * 4)), q = pk('chev', 'chronoV'); g.beginPath(); for (let i = 0; i < n; i++) { const a = t * 8 + i * TAU / n; g.moveTo(x + cos(a - 1.05) * R, y + sin(a - 1.05) * R); g.arc(x, y, R, a - 1.05, a - 0.12); } line(g, k[0], 2.6, 0.75, 0); g.globalAlpha = 1; for (let i = 0; i < n; i++) { const a = t * 8 + i * TAU / n; put(g, q, x + cos(a) * R, y + sin(a) * R, -sin(a), cos(a), 1, 1); }
      if (p.moving && !calm) { const f = p.face + Math.PI, c = cos(f), s = sin(f); g.beginPath(); for (let i = -2; i <= 2; i++) { const e = i * 6.5 * uk, d = (p.r + 10 + 8 * Math.abs(i) * 0.4 + 10 * fract(t * 9 + i * 0.37)) * uk, l = (26 - 5 * Math.abs(i)) * uk; g.moveTo(x + c * d - s * e, y + s * d + c * e); g.lineTo(x + c * (d + l) - s * e, y + s * (d + l) + c * e); } line(g, k[0], 1.8, 0.8, 0); }
    }
    if (r > 0) {
      const V = !!VAR.goldrush, n = Math.max(1, Math.ceil(r * (V ? 8 : 10))), R = (p.r + (V ? 36 : 33)) * uk, w = (V ? -0.7 : 1.1) * t; g.globalAlpha = 1;
      if (V) for (let i = 0; i < n; i++) { const a = w + i * TAU / 8; put(g, pk('run' + (i % 4), 'goldrushV'), x + cos(a) * R, y + sin(a) * R, 1, 0, 0.92 * uk, 0.92 * uk); }                                                              // Insight Rush: runes
      else { g.globalCompositeOperation = 'source-over'; for (let i = 0; i < n; i++) { const a = w + i * TAU / 10; g.save(); g.translate(x + cos(a) * R, y + sin(a) * R); g.scale(Math.max(0.18, Math.abs(cos(t * 5 + i))), 1); window.Sprites.draw(g, 'coin', 0, 0, 14 * uk, 0); g.restore(); } }   // Midas Protocol: a crown of coins, one less with every tenth of the time
    }
  }
  g.restore();
}

// ================================================================ the picture, from below to above
let O = null;
function begin(o) {                                  // o: { rt: real time, p: the ship, uk: draw scale of the wide view, calm, view, slow, haste, rush, v: variants, hz: hazards, ring, ring2: the radius of the wall of the orbs and of the second ring of the Citadel }
  look(); O = o; calm = !!o.calm; VAR = o.v || {}; const d = FX.detail == null ? 1 : FX.detail; Q = d >= 0.9 ? 3 : d >= 0.5 ? 2 : d >= 0.35 ? 1 : 0; CX = o.p.x; CY = o.p.y; V0 = o.view[0]; V1 = o.view[1]; V2 = o.view[2]; V3 = o.view[3]; bursts = 0; aim(o.p, o.uk, o.rt);
}
function under(g, ox, oy) { pass(g, ox, oy, 1); fields(g, O, CX + ox, CY + oy, O.uk, O.rt, 1); }
function over(g, ox, oy) { for (const h of O.hz) if (h.k) falling(g, h, h.x + ox, h.y + oy, O.rt); fields(g, O, CX + ox, CY + oy, O.uk, O.rt, 0); pass(g, ox, oy, 0); }
function evolve(kind, x, y) { const k = K(kind); if (FORMS[kind]) window.Sprites.prewarm(FORMS[kind].split(' ')); raysP(ray(16, 0.2, 0.03, 0.66), x, y, 190, 0.6, k[0], 0.7, dice() * TAU, { vr: 0.6 }); circ(x, y, 210, 0.6, k[1], 4, 0.95, 0.1, 1, 1, 1); circ(x, y, 150, 0.6, k[0], 3, 0.8, 0.1, 1, 0, 1).d = 0.1; }   // a weapon has taken its last form, or a fork
// an evolution pod: a seed of light in the two inks of what is in it, rays turning behind it. t: how long it has been there
PD.seed = [-20, -27, 20, 27, 6, (P) => { const d = 'M0 -21C10 -13 14 -4 14 4C14 13 8 19 0 21C-8 19 -14 13 -14 4C-14 -4 -10 -13 0 -21Z'; P.f(d, P.a, P.prn ? 1 : 0.45); P.s(d, 2.2, P.a); P.i('M0 -13C6 -7 8 -1 8 5C8 10 5 13 0 14C-5 13 -8 10 -8 5C-8 -1 -6 -7 0 -13Z', P.b, P.prn ? 1 : 0.8); P.h(star(4, 9, 2.6, HP)); P.hs('M-9.5 -4C-8 -9 -5 -13 -2 -16', 1.6); }];
function pod(g, kind, x, y, t, rt) {
  look(); const k = K(kind), s = (t < 0.35 ? ease(t / 0.35) : 1) * (1 + 0.06 * sin(rt * 5)); y -= 4 * sin(rt * 2.6); g.save(); g.globalCompositeOperation = prn ? 'source-over' : 'lighter';
  if (Q) blot(g, ray(12, 0.24, 0.05, 0.62)(1), x, y, 62 * s, rt * 0.9, k[1], prn ? 0.9 : 0.55, 0, 1, fadeOf(g, 'rays', 1, k[1], ''), 1); if (!prn && Q) FX.glow(g, x, y, 44 * s, k[0], 0.4);
  g.globalAlpha = 1; put(g, pk('seed', kind), x, y, 1, 0, s * 1.15, s * 1.15); g.restore();
}
// the solid pieces a weapon or an ultimate may come to need, baked in slices before that: at the menu, when a run starts, when a weapon is picked
const SOLID = { missile: ['a_hunter', 'a_cluster', 'a_dragon', 'a_wyvern', 'a_raildragon'], orbit: ['a_plate', 'a_moon', 'a_blade', 'a_goldplate', 'a_glaive'], laser: ['a_prism'], meteor: ['a_rock'], meteorV: ['a_iron'], goldrush: ['a_crown'] };
const FORMS = { 'missile.hunter': 'a_hunter', 'missile.cluster': 'a_cluster', 'missileE.hunter': 'a_wyvern', 'missileE.cluster': 'a_raildragon a_dragon', 'orbit.bulwark': 'a_plate', 'orbitE.bulwark': 'a_goldplate', 'laser.prism': 'a_prism', 'laserE.prism': 'a_prism' };       // these turn with the light: their steps as well, once the form is taken
function want(kinds) { const L = []; WANT = kinds.slice(); for (const k of kinds) for (const s of SOLID[k] || []) if (L.indexOf(s) < 0) L.push(s); if (L.length) window.Sprites.stills(L); }
const stats = () => { let b = 0; PICS.forEach(q => { b += q.c.width * q.c.height * 4; }); return { pieces: N.length, pooled: POOL.length, pictures: PICS.size, shapes: SHP.size, kb: Math.round(b / 1024), level: Q }; };
window.Arms = {
  wave, ram, dragons: raw(dragons), deep: raw(deep),
  KINDS, kindOf, begin, muzzle, hit, burst, pulse, toss, cast, land, block, charge, thaw, evolve, pod, want, update, clear, stats, ink: (kind) => { look(); return K(kind); },
  under: raw(under), over: raw(over), shots: raw(shots), missiles: raw(missiles), wyverns: raw(wyverns), beams: raw(beams), orbs: raw(orbs), shield: raw(shield), gear: raw(gear), hazard: raw(hazard), frost: raw(frost), burn: raw(burn), sunder: raw(sunder),
  _PD: PD, _pic: (name, kind) => { look(); return pk(name, kind); }, _HIT: HIT, _PAL: PAL, _N: () => N,
};
})();
