/* NOVA SURVIVOR - themeart.js: the pictures of the Comic and Tarot looks (release 3.2, docs/themes.md).
   Part 1, the run: space, effects, and the pen that inks what the game draws on its canvas.
   While a look is on, its versions stand in for the functions of window.Space and window.FX (same names, same arguments);
   the original's come back untouched when it goes off. Nothing here changes a rule: no hit box, no timing, no number.
   Effects use their own random numbers, never Math.random (the run's stream). */
(function () {
'use strict';
const T = window.Theme; if (!T) return;
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), DOC = document;
const mk = (w, h) => { const c = DOC.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h == null ? w : h)); return c; };
let seed = 20261224;                                 // mulberry32: the effects' own stream
function rnd() { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const rr = (a, b) => a + rnd() * (b - a), oneOf = (a) => a[(rnd() * a.length) | 0];
const comic = () => T.id === 'comic', INK = () => T.ink;

// ================================================================ colour: rgb()/#hex of the original -> the look's inks, alpha kept
let MAPC = {}, mapN = 0;
function flat(c) {                                   // 'rgba(255,154,60,.85)' -> the look's orange at .85
  if (typeof c !== 'string') return c;
  const hit = MAPC[c]; if (hit) return hit;
  let out = c, m;
  if (/^#[0-9a-f]{6}$/i.test(c)) out = T.col(c);
  else if (/^#[0-9a-f]{3}$/i.test(c)) out = T.col('#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]);
  else if ((m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(c))) {
    const q = T.rgb(T.col(T.hex([+m[1], +m[2], +m[3]]))); out = 'rgba(' + q[0] + ',' + q[1] + ',' + q[2] + ',' + (m[4] == null ? 1 : m[4]) + ')';
  }
  if (++mapN > 900) { MAPC = {}; mapN = 1; }
  return (MAPC[c] = out);
}
const rgba = (h, a) => { const q = T.rgb(h); return 'rgba(' + q[0] + ',' + q[1] + ',' + q[2] + ',' + a + ')'; };

// ================================================================ the pen: the game's own strokes and fills, inked
// Set on the game's canvas context while a look is on: colours go through flat(), 'lighter' prints normally, and a coloured stroke gets an ink
// line under it. RAW > 0 while this file draws (its colours are final already).
let RAW = 0, PENNED = null;
const CP = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype, prop = (k) => Object.getOwnPropertyDescriptor(CP, k);
function pen(ctx, on) {
  if (!on) { if (PENNED) { ['strokeStyle', 'fillStyle', 'globalCompositeOperation', 'stroke'].forEach(k => { delete PENNED[k]; }); PENNED = null; } return; }
  if (PENNED === ctx) return;
  const ss = prop('strokeStyle'), fs = prop('fillStyle'), go = prop('globalCompositeOperation'), stroke = CP.stroke; if (!ss || !fs || !go) return;
  const keep = { configurable: true, enumerable: true };
  Object.defineProperty(ctx, 'strokeStyle', Object.assign({ get() { return ss.get.call(this); }, set(v) { ss.set.call(this, RAW ? v : flat(v)); } }, keep));
  Object.defineProperty(ctx, 'fillStyle', Object.assign({ get() { return fs.get.call(this); }, set(v) { fs.set.call(this, RAW ? v : flat(v)); } }, keep));
  Object.defineProperty(ctx, 'globalCompositeOperation', Object.assign({ get() { return go.get.call(this); }, set(v) { go.set.call(this, RAW || v !== 'lighter' ? v : 'source-over'); } }, keep));
  ctx.stroke = function (p) {
    if (!RAW && this.lineWidth >= 1.15) {
      const c = ss.get.call(this), w = this.lineWidth, I = INK();
      if (typeof c === 'string' && c.toLowerCase() !== I.ink.toLowerCase()) { ss.set.call(this, inkFor(c)); this.lineWidth = w + (comic() ? 3 : 2); p ? stroke.call(this, p) : stroke.call(this); ss.set.call(this, c); this.lineWidth = w; }
    }
    return p ? stroke.call(this, p) : stroke.call(this);
  };
  PENNED = ctx;
}
function inkFor(c) { const m = /rgba\([^)]*,\s*([\d.]+)\)/.exec(c); return m && +m[1] < 1 ? rgba(INK().ink, Math.min(1, +m[1] * 1.15)) : INK().ink; }
const raw = (f) => function () { RAW++; try { return f.apply(this, arguments); } finally { RAW--; } };

// ================================================================ shapes
function starPath(n, r2, jag, sd) {                   // a star of unit radius; jag: how uneven its points are
  const p = new Path2D(); let s = sd || 1; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, r = (i & 1 ? r2 : 1) * (1 - jag * q()); p[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  p.closePath(); return p;
}
const BURST = [starPath(11, 0.62, 0.16, 11), starPath(12, 0.60, 0.20, 29), starPath(10, 0.64, 0.18, 53)];
const SUN12 = starPath(12, 0.52, 0, 1), SUN8 = starPath(8, 0.45, 0, 1), STAR4 = starPath(4, 0.26, 0, 1), STAR5 = starPath(5, 0.45, 0, 1), SHARD = (() => { const p = new Path2D(); p.moveTo(-1, -0.5); p.lineTo(1, 0); p.lineTo(-0.7, 0.7); p.closePath(); return p; })();
// a unit path at x, y, radius r, with an ink line of w pixels
function shape(g, p, x, y, r, rot, fill, ink, w, sx) {
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(r * (sx || 1), r); if (fill) { g.fillStyle = fill; g.fill(p); }
  if (ink) { g.strokeStyle = ink; g.lineWidth = w / r; g.lineJoin = 'round'; g.stroke(p); } g.restore();
}

// ================================================================ SPACE
// Twelve sectors (six per sky). comic: [sky, dots above, dots below]; tarot: [sky, chart lines, stars]
const SKY = {
  comic: [['#170F4A', '#3A2BA8', '#8A1F6E'], ['#082A4C', '#125E9C', '#0E7F7A'], ['#3A0A2C', '#8E1444', '#5A1C80'], ['#200C44', '#5E26A8', '#2C329E'], ['#3A1509', '#933C0C', '#8A1A34'], ['#18151F', '#4E475E', '#6E5C1E'],
    ['#07312F', '#0F7C68', '#1B5092'], ['#3A0F36', '#9C2C6C', '#363292'], ['#13310E', '#317C1C', '#0F6054'], ['#0D1752', '#2D48B8', '#5C2C9E'], ['#38190B', '#98520F', '#7C1C46'], ['#280A40', '#7020A2', '#0F5476']],
  tarot: [['#152737', '#4C8794', '#E2B03A'], ['#0F2F3A', '#4C9AA2', '#E2B03A'], ['#351A20', '#A25E66', '#E9BE5C'], ['#241D3C', '#7A6DAC', '#E2B03A'], ['#352211', '#AE7A42', '#F0D08A'], ['#1E2026', '#8A8470', '#E6D3A0'],
    ['#0C3334', '#4EA391', '#E2B03A'], ['#36212F', '#AE6E8A', '#EBC468'], ['#1B2D1B', '#7A9A56', '#E2C050'], ['#17223F', '#627EBA', '#E2B03A'], ['#302314', '#B08A48', '#F0D08A'], ['#291939', '#986AB2', '#E2B03A']],
};
let skySet = 0, skyFrom = null, skyTo = null, skyT = 0, skyId = '';
const skyKey = (s, m) => (m == null ? skySet : m) * 6 + (((s | 0) % 6) + 6) % 6;
const TEX = {}, RING = {};                            // cached tiles of the current look
function slot(kind, n, k, s) {                        // a clean s x s canvas for the picture k: one of n that are painted over in turn. (A blend from one sector to
  const q = RING[kind] || (RING[kind] = []); let c;   // the next makes inks of its own; a new canvas for each would fill a phone's memory.)
  if (q.length < n) c = mk(s); else { const o = q.shift(); c = TEX[o]; delete TEX[o]; c.width = c.height = s; }
  q.push(k); return (TEX[k] = c);
}
function dotTile(col, a, r) {                         // a 45-degree dot grid as a repeating tile
  const k = 'dot' + col + a + r; if (TEX[k]) return TEX[k];
  const D = 2, c = mk(a * D), g = c.getContext('2d'); g.scale(D, D); g.fillStyle = col;
  for (const q of [[0, 0], [a, 0], [0, a], [a, a], [a / 2, a / 2]]) { g.beginPath(); g.arc(q[0], q[1], r, 0, TAU); g.fill(); }
  return (TEX[k] = c);
}
function tiled(ctx, tile, size, x0, y0, x1, y1, ox, oy) {   // covers the box with a tile whose origin sits at ox, oy
  let sx = ox % size; if (sx > 0) sx -= size; let sy = oy % size; if (sy > 0) sy -= size;
  sx += Math.floor((x0 - sx) / size) * size; sy += Math.floor((y0 - sy) / size) * size;
  for (let y = sy; y < y1; y += size) for (let x = sx; x < x1; x += size) ctx.drawImage(tile, x, y, size, size);
}
// ---- the far layers. Nothing here covers the whole page but the ground colour: stars, lines and signs are drawn one by one, and the dot screens
// lie on whole device pixels. (Full-page layers of mostly nothing cost more than the rest of the frame.)
function rngOf(kind) { let s = 7 + kind.length * 31; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
function screen(col, px) {                            // 20 x 20 cells of a dot screen, px device pixels wide
  const k = 'scr' + col + px; if (TEX[k]) return TEX[k];
  const c = slot('scr', 6, k, px), g = c.getContext('2d'); g.scale(px / 260, px / 260); tiled(g, dotTile(col, 13, 3.05), 13, 0, 0, 260, 260, 0, 0); return c;
}
function dots(ctx, col, x0, y0, x1, y1, ox, oy) {     // a dot screen over a box, its corner stone at ox, oy
  const q = ctx.getTransform().a || 1, px = Math.max(1, Math.round(260 * q)), t = screen(col, px), R = Math.round, mod = (v) => ((v % px) + px) % px, u0 = R(ox * q), v0 = R(oy * q), X1 = R(x1 * q), Y1 = R(y1 * q);
  for (let y = R(y0 * q); y < Y1;) { const v = mod(y - v0), h = Math.min(px - v, Y1 - y); for (let x = R(x0 * q); x < X1;) { const u = mod(x - u0), w = Math.min(px - u, X1 - x); ctx.drawImage(t, u, v, w, h, x / q, y / q, w / q, h / q); x += w; } y += h; }
}
const FAR = {};                                       // the places of the small signs on a sheet that repeats every w units
function places(kind, w) {
  const k = kind + w; if (FAR[k]) return FAR[k]; const q = rngOf(kind), L = [];
  if (kind === 'stars') for (let i = 0; i < 26; i++) { const r = q() < 0.2 ? 2.5 : 0.8 + q() * 1.2, x = 4 + q() * (w - 8), y = 4 + q() * (w - 8); L.push([x, y, r]); }
  else if (kind === 'gold') for (let i = 0; i < 17; i++) { const r = q() < 0.3 ? 6 : 2.6 + q() * 2.4, x = 8 + q() * (w - 16), y = 8 + q() * (w - 16); L.push([x, y, r]); }
  else for (let n = 0; n < 3; n++) { let x = 40 + q() * (w - 220), y = 60 + q() * (w - 220); const P = [[x, y]]; for (let i = 0; i < 4; i++) { x = clamp(x + 26 + q() * 46, 10, w - 10); y = clamp(y + (q() - 0.5) * 96, 10, w - 10); P.push([x, y]); } L.push(P); }   // constellations
  return (FAR[k] = L);
}
function sheets(w, ox, oy, W, H, f) { let sx = ox % w, sy = oy % w; if (sx > 0) sx -= w; if (sy > 0) sy -= w; for (let y = sy; y < H; y += w) for (let x = sx; x < W; x += w) f(x, y); }
function stars(ctx, W, H, w, ox, oy) {
  const L = places('stars', w); ctx.fillStyle = '#FFFFFF';
  sheets(w, ox, oy, W, H, (sx, sy) => { for (const p of L) { const x = sx + p[0], y = sy + p[1], r = p[2]; if (x < -r || y < -r || x > W + r || y > H + r) continue; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); } });
}
function golds(ctx, col, W, H, w, ox, oy) {
  const k = 'sign' + col, L = places('gold', w); let c = TEX[k]; if (!c) { c = TEX[k] = mk(40); shape(c.getContext('2d'), STAR4, 20, 20, 18, 0, col, null, 0); }
  sheets(w, ox, oy, W, H, (sx, sy) => { for (const p of L) { const x = sx + p[0], y = sy + p[1], r = p[2] * 20 / 18; if (x < -r || y < -r || x > W + r || y > H + r) continue; ctx.drawImage(c, x - r, y - r, r * 2, r * 2); } });
}
function charts(ctx, col, W, H, ox, oy) {             // far constellations
  const L = places('chart', 700); ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = 1;
  sheets(700, ox, oy, W, H, (sx, sy) => { for (const P of L) {
    if (sx + P[0][0] > W + 4 || sx + P[4][0] < -4) continue;   // left to right by birth
    ctx.globalAlpha = 0.45; ctx.beginPath(); P.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](sx + p[0], sy + p[1])); ctx.stroke(); ctx.globalAlpha = 0.8; for (const p of P) { ctx.beginPath(); ctx.arc(sx + p[0], sy + p[1], 1.9, 0, TAU); ctx.fill(); } } });
  ctx.globalAlpha = 1;
}
function planet(k, C) {                               // one far world per map cell, tone on tone so it never reads as a hostile
  const key = 'pl' + k + C.join(''); if (TEX[key]) return TEX[key];
  const S = 260, c = slot('pl', 12, key, S), g = c.getContext('2d'), m = S / 2, r = S * 0.36, cm = comic(); g.lineJoin = 'round';
  const ring = k % 3 === 1;
  if (ring) { g.save(); g.translate(m, m); g.rotate(-0.4); g.strokeStyle = cm ? T.hex(T.mix(T.rgb(C[0]), T.rgb(C[1]), 0.6)) : C[1]; g.lineWidth = 9; g.beginPath(); g.ellipse(0, 0, r * 1.32, r * 0.36, 0, Math.PI, TAU); g.stroke(); g.restore(); }
  if (cm) {
    const lit = T.hex(T.mix(T.rgb(C[0]), T.rgb(C[1]), 0.72)), dim = T.hex(T.mix(T.rgb(C[0]), T.rgb(C[2]), 0.42)), rim = T.hex(T.mix(T.rgb(C[0]), [12, 8, 16], 0.5));
    g.fillStyle = dim; g.beginPath(); g.arc(m, m, r, 0, TAU); g.fill(); g.save(); g.clip(); g.fillStyle = lit; g.beginPath(); g.arc(m - r * 0.34, m - r * 0.3, r * 0.98, 0, TAU); g.fill();
    g.globalAlpha = 0.45; tiled(g, dotTile(C[0], 12, 3.2), 12, 0, m, S, S, 0, 0); g.globalAlpha = 1; g.restore(); g.strokeStyle = rim; g.lineWidth = 5; g.beginPath(); g.arc(m, m, r, 0, TAU); g.stroke();
  } else {
    g.strokeStyle = C[1]; g.lineWidth = 2; g.beginPath(); g.arc(m, m, r, 0, TAU); g.stroke(); g.save(); g.clip(); g.globalAlpha = 0.55; g.lineWidth = 1.5; for (let i = -9; i < 10; i++) { g.beginPath(); g.ellipse(m + r * 0.6, m, Math.abs(r * 1.25 - (i + 9) * 9), r * 1.15, 0, 0, TAU); g.stroke(); } g.restore();
  }
  if (ring) { g.save(); g.translate(m, m); g.rotate(-0.4); g.strokeStyle = cm ? T.hex(T.mix(T.rgb(C[0]), [12, 8, 16], 0.5)) : C[0]; g.lineWidth = 15; g.beginPath(); g.ellipse(0, 0, r * 1.32, r * 0.36, 0, 0, Math.PI); g.stroke(); g.strokeStyle = C[1]; g.lineWidth = cm ? 8 : 2; g.beginPath(); g.ellipse(0, 0, r * 1.32, r * 0.36, 0, 0, Math.PI); g.stroke(); g.restore(); }
  return c;
}
const hash = (x, y, k) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 974634777); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function planets(ctx, W, H, cx, cy, C, key) {
  const cell = 760, f = 0.24, px = cx * f, py = cy * f, x0 = Math.floor((px - 160) / cell), x1 = Math.floor((px + W + 160) / cell), y0 = Math.floor((py - 160) / cell), y1 = Math.floor((py + H + 160) / cell);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
    if (hash(i, j, key + 3) < 0.34) continue;
    const s = 70 + 120 * hash(i, j, key + 5), x = (i + 0.2 + 0.6 * hash(i, j, 1)) * cell - px, y = (j + 0.2 + 0.6 * hash(i, j, 2)) * cell - py;
    if (x < -s || x > W + s || y < -s || y > H + s) continue;
    ctx.drawImage(planet((hash(i, j, 4) * 6) | 0, C), x - s / 2, y - s / 2, s, s);
  }
}
let speedP = null, speedK = '';
function speedLines(ctx, W, H) {                      // wedges from the upper and lower edges toward the middle; still, like a printed panel
  const k = W + 'x' + H; if (speedK !== k) {
    speedK = k; speedP = []; let s = 97; const q = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, cx = W / 2, cy = H * 0.5, R = Math.hypot(W, H) * 0.62;
    for (let i = 0; i < 34; i++) { const up = i & 1, a = (up ? -Math.PI / 2 : Math.PI / 2) + (q() - 0.5) * 2.0, w = 0.004 + q() * 0.010, r0 = H * (0.30 + 0.16 * q()); if (Math.abs(Math.cos(a)) * r0 > W * 0.62) continue;
      speedP.push([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R, cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R]); } }
  ctx.globalAlpha = 0.34; ctx.fillStyle = '#FFFFFF'; for (const p of speedP) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.lineTo(p[4], p[5]); ctx.closePath(); ctx.fill(); } ctx.globalAlpha = 1;
}
const lerpC = (a, b, k) => a.map((c, i) => T.hex(T.mix(T.rgb(c), T.rgb(b[i]), k)));
function skyOf(s, m, t) {                             // the sector's inks; a new sector blends in over a second
  const k = skyKey(s, m), to = SKY[T.id][k], tag = T.id + k;
  if (skyId !== tag) { skyFrom = skyId.slice(0, 5) === T.id && skyTo ? skyTo : to; skyTo = to; skyId = tag; skyT = t; }
  const q = clamp((t - skyT) / 0.9, 0, 1); return q >= 1 || skyFrom === skyTo ? to : lerpC(skyFrom, to, Math.round(q * 6) / 6);
}
function space(ctx, W, H, cx, cy, t, C, key) {
  ctx.fillStyle = C[0]; ctx.fillRect(0, 0, W, H);
  if (comic()) {
    // two dot screens with a torn edge: the screen is laid down as whole rows, then the ground colour cuts the edge out of it
    const wave = (y, x, s) => y + 24 * Math.sin((x + cx * 0.10) * 0.0125 + s) + 13 * Math.sin((x + cx * 0.10) * 0.029 + s * 2.3), up = H * 0.33, dn = H * 0.73, S = 16;
    dots(ctx, C[1], 0, 0, W, up + 38, -cx * 0.10, -cy * 0.10); dots(ctx, C[2], 0, dn - 38, W, H, -cx * 0.10, -cy * 0.10); ctx.fillStyle = C[0];
    for (const b of [[up, 0.6, up + 39], [dn, 3.1, dn - 39]]) for (let x = 0; x < W; x += S) { const r = x + S + 0.6; ctx.beginPath(); ctx.moveTo(x, wave(b[0], x, b[1])); ctx.lineTo(r, wave(b[0], r, b[1])); ctx.lineTo(r, b[2]); ctx.lineTo(x, b[2]); ctx.closePath(); ctx.fill(); }
    planets(ctx, W, H, cx, cy, C, key);
    stars(ctx, W, H, 420, -cx * 0.34, -cy * 0.34); stars(ctx, W, H, 560, -cx * 0.62 + 90, -cy * 0.62 + 40);
    speedLines(ctx, W, H);
  } else {
    planets(ctx, W, H, cx, cy, C, key); charts(ctx, C[1], W, H, -cx * 0.16, -cy * 0.16);
    const mx = W / 2, my = H / 2, R = Math.min(W, H, 520) * 0.44, a = t * 0.012 + (cx + cy) * 0.0005, line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
    ctx.strokeStyle = C[1]; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.85;
    for (const r of [R, R * 1.13, R * 1.72]) { ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.stroke(); }
    for (let i = 0; i < 4; i++) { const g = i * Math.PI / 4, r = i % 2 ? Math.max(W, H) : R * 1.72; line(mx + Math.cos(g) * r, my + Math.sin(g) * r, mx - Math.cos(g) * r, my - Math.sin(g) * r); }
    for (let i = 0; i < 48; i++) { const g = a + i * TAU / 48, l = i % 4 ? 0.055 : 0.13, c = Math.cos(g) * R, s = Math.sin(g) * R; line(mx + c * 1.13, my + s * 1.13, mx + c * (1.13 - l), my + s * (1.13 - l)); }
    ctx.globalAlpha = 1;
    golds(ctx, C[2], W, H, 380, -cx * 0.36, -cy * 0.36); golds(ctx, C[2], W, H, 610, -cx * 0.64 + 70, -cy * 0.64 + 30);
  }
}
const SP = {
  drawPlay: raw((ctx, W, H, cx, cy, t, s) => { space(ctx, W, H, cx, cy, t, skyOf(s, null, t), skyKey(s)); }),
  // behind the menu: the screens cover it
  draw: raw((ctx, W, H) => { ctx.fillStyle = comic() ? '#FFFFFF' : '#0C3B3F'; ctx.fillRect(0, 0, W, H); }),
  setMap(m) { OSP.setMap && OSP.setMap(m); skySet = m ? 1 : 0; },
  thumb: raw((m, s, w, h, dpr) => {
    const k = 'th' + [m, s, w, h, dpr].join(); if (TEX[k]) return TEX[k];
    const c = mk(w * dpr, h * dpr), g = c.getContext('2d'); g.scale(dpr, dpr); const C = SKY[T.id][skyKey(s, m)];
    space(g, w, h, 300 + m * 900 + s * 700, 260, 0, C, skyKey(s, m)); const S = Math.min(h * 1.15, w * 0.6); g.drawImage(planet(m * 3 + s + 1, C), w * 0.72 - S / 2, h * 0.52 - S / 2, S, S);
    return (TEX[k] = c);
  }),
  sectorAccent: (s, m) => T.col(OSP.sectorAccent(s, m)),
  setMenuTheme(v) { OSP.setMenuTheme && OSP.setMenuTheme(v); },
};

// ================================================================ EFFECTS
const BOLT = { comic: { '#3df0ff': '#FFE21F', '#5fe3ff': '#FFE21F', '#ffcf3a': '#FF8A1E' }, tarot: { '#3df0ff': '#FFF3DC', '#5fe3ff': '#FFF3DC', '#ffcf3a': '#E9BE5C' } };
const WORDS = ['POW!', 'BAM!', 'ZAP!', 'BOOM!', 'KRAK!', 'WHAM!', 'BIFF!'];
let L = [], cap = 260, wordsOn = 0;
const F0 = () => window.FX, detail = () => { const d = F0().detail; return d == null ? 1 : d; };
function add(k, x, y, life, o) { if (L.length >= cap && !(o && o.pri)) return null; const p = Object.assign({ k, x, y, vx: 0, vy: 0, age: 0, life, r: 10, rot: 0, vr: 0, drag: 0, c: '#fff', w: 2, d: 0 }, o); L.push(p); return p; }
const ease = (k) => 1 - (1 - k) * (1 - k) * (1 - k);
const pop = (k) => (k < 0.22 ? ease(k / 0.22) * 1.12 : k < 0.6 ? 1.12 - 0.12 * (k - 0.22) / 0.38 : Math.max(0, 1 - Math.pow((k - 0.6) / 0.4, 2)));   // out fast, a hold, gone
function word(x, y, s) {
  if (wordsOn >= 2 || (window.Theme.game && window.Theme.game.calm())) return; const t = oneOf(WORDS);
  add('W', clamp(x, x - 1, x + 1), y, 0.62, { txt: t, r: clamp(15 * s, 15, 40), rot: rr(-0.16, 0.06), pri: 1 }); wordsOn++;
}
function boom(x, y, col, s, noWord) {
  const c = flat(col), q = detail(), cm = comic();
  if (cm) {
    add('B', x, y, 0.30 + 0.08 * s, { r: 21 * Math.pow(s, 0.8) + 5, rot: rr(0, TAU), c, c2: c === INK().yellow || c === INK().amber ? '#FFFFFF' : '#FFE21F', v: (rnd() * 3) | 0, pri: s > 1.4 });
    if (s >= 1.5) add('D', x, y, 1.6, { r: 40 * Math.pow(s, 0.7) });
    const n = Math.round((3 + 3 * s) * q); for (let i = 0; i < n; i++) { const a = rr(0, TAU), v = rr(90, 230) * Math.sqrt(s); add('S', x, y, rr(0.28, 0.5), { vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 3.2, r: rr(3, 6) * Math.sqrt(s), rot: rr(0, TAU), vr: rr(-9, 9), c: rnd() < 0.5 ? c : '#FFFFFF' }); }
    const m = Math.round((s > 1.2 ? 4 : 1) * q); for (let i = 0; i < m; i++) { const a = rr(0, TAU), v = rr(20, 60) * s; add('P', x + Math.cos(a) * 8 * s, y + Math.sin(a) * 8 * s, rr(0.35, 0.6), { vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2, r: rr(5, 9) * Math.sqrt(s), d: 0.06 }); }
    if (!noWord && (s >= 1.5 || rnd() < 0.05)) word(x, y - 6 * s, s);
  } else {
    add('B', x, y, 0.34 + 0.09 * s, { r: 22 * Math.pow(s, 0.8) + 5, rot: rr(-0.3, 0.3), vr: 0.7, c: s < 0.9 ? c : '#D8371F', c2: s < 0.9 ? '#FFF3DC' : '#E2B03A', pri: s > 1.4 });
    if (s >= 1.5) add('R', x, y, 0.5, { r: 46 * Math.pow(s, 0.8), c: '#E2B03A', w: 2 });
    const n = Math.round((3 + 3 * s) * q); for (let i = 0; i < n; i++) { const a = rr(0, TAU), v = rr(70, 190) * Math.sqrt(s); add('T', x, y, rr(0.35, 0.65), { vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.8, r: rr(3.5, 6.5) * Math.sqrt(s), rot: rr(0, 1.5), vr: rr(-3, 3), c: rnd() < 0.55 ? '#E2B03A' : c }); }
  }
}
const FXT = {
  update(dt) {
    let j = 0; wordsOn = 0;
    for (let i = 0; i < L.length; i++) { const p = L[i]; if (p.d > 0) { p.d -= dt; L[j++] = p; continue; } p.age += dt; if (p.age >= p.life) continue; p.x += p.vx * dt; p.y += p.vy * dt; if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; } p.rot += p.vr * dt; if (p.k === 'W') wordsOn++; L[j++] = p; }
    L.length = j;
  },
  clear() { L.length = 0; wordsOn = 0; OFX.clear && OFX.clear(); },
  setCap(n) { cap = clamp(Math.round((n || 900) * 0.3), 90, 260); OFX.setCap && OFX.setCap(n); },
  prewarm() {}, batchBegin() {}, batchEnd() {},
  stats: () => ({ particles: L.length, look: T.id }),
  explosion: (x, y, c, s) => boom(x, y, c, s || 1),
  hit(x, y, c, a) { if (rnd() > 0.35 + 0.65 * detail()) return; add(comic() ? 'H' : 'T', x, y, comic() ? 0.13 : 0.2, { r: comic() ? 8 : 7, rot: rr(0, TAU), c: comic() ? '#FFFFFF' : '#FFF3DC' }); },
  muzzle(x, y, a) { add('H', x, y, 0.07, { r: comic() ? 9 : 7, rot: a, c: comic() ? '#FFE21F' : '#FFF3DC' }); },
  shockwave(x, y, r, c) { add('R', x, y, 0.42, { r, c: flat(c), w: comic() ? 6 : 3, pri: 1 }); },
  implode(x, y, r, c) { add('I', x, y, 0.4, { r, c: flat(c), w: 4, pri: 1 }); },
  sparkle(x, y, c) { add('T', x, y, 0.3, { r: 8, c: flat(c || '#ffffff'), rot: rr(0, 1) }); },
  levelUp(x, y) { add('R', x, y, 0.6, { r: 110, c: comic() ? '#1FA8FF' : '#E2B03A', w: comic() ? 8 : 3, pri: 1 }); add('Y', x, y, 0.55, { r: 120, c: comic() ? '#FFE21F' : '#E2B03A', pri: 1 }); },
  heal(x, y) { for (let i = 0; i < 3; i++) add('X', x + rr(-12, 12), y + rr(-6, 10), 0.6, { vy: -46, r: 6, c: comic() ? '#12D67E' : '#5FAE86', d: i * 0.07 }); },
  coinPop(x, y) { add('T', x, y, 0.24, { r: 9, c: comic() ? '#FFE21F' : '#E2B03A' }); },
  gemPop(x, y) { add('T', x, y, 0.2, { r: 7, c: comic() ? '#1FA8FF' : '#6FAFC4' }); },
  thruster(x, y, a, c, k) { if (rnd() > 0.42 * detail()) return; add(comic() ? 'P' : 'T', x, y, rr(0.25, 0.42), { vx: Math.cos(a) * rr(40, 90), vy: Math.sin(a) * rr(40, 90), drag: 1.5, r: comic() ? rr(2.6, 4.4) : rr(2, 3.6), c: c && c !== '#ff9a3c' ? flat(c) : comic() ? '#FFFFFF' : '#E2B03A' }); },
  killFx(kind, x, y, s) {                             // the Flight Log's kill effects
    const c = flat({ sparks: '#ffe08a', rings: '#8fe9ff', shards: '#c4b0ff', halo: '#ffd98a' }[kind] || '#ffffff'); s = s || 1;
    if (kind === 'rings') { add('R', x, y, 0.4, { r: 30 * s, c, w: 3 }); add('R', x, y, 0.4, { r: 46 * s, c, w: 2.5, d: 0.08 }); return; }
    if (kind === 'halo') { add('Y', x, y, 0.45, { r: 40 * s, c }); return; }
    const n = Math.round(6 * detail() + 1); for (let i = 0; i < n; i++) { const a = i / n * TAU + rr(0, 0.5), v = rr(110, 200) * Math.sqrt(s); add(kind === 'shards' ? 'S' : 'T', x, y, rr(0.35, 0.55), { vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.6, r: rr(4, 7), rot: a, vr: 4, c }); }
  },
  draw: raw((ctx, ox, oy, layer) => {
    const I = INK(), cm = comic(), under = layer === 'under';
    for (const p of L) {
      if ((p.k === 'D') !== under || p.d > 0) continue;
      const x = p.x + ox, y = p.y + oy, k = clamp(p.age / p.life, 0, 1);
      switch (p.k) {
        case 'D': ctx.globalAlpha = 0.5 * (1 - k); ctx.drawImage(halo(cm ? '#0B080F' : '#1C2635'), x - p.r, y - p.r, p.r * 2, p.r * 2); ctx.globalAlpha = 1; break;
        case 'B': { const q = pop(k) * p.r; if (q < 1) break; if (cm) { shape(ctx, BURST[p.v], x, y, q, p.rot, p.c, I.ink, 4.6); shape(ctx, BURST[(p.v + 1) % 3], x, y, q * 0.56, p.rot + 0.3, p.c2, null, 0); } else { shape(ctx, SUN12, x, y, q, p.rot, p.c, I.ink, 2); shape(ctx, SUN8, x, y, q * 0.62, p.rot, p.c2, I.ink, 1.5); } break; }
        case 'S': shape(ctx, SHARD, x, y, p.r * (1 - k * 0.8), p.rot, p.c, I.ink, 2.4); break;
        case 'P': { const q = p.r * Math.sin(Math.PI * Math.min(1, 0.25 + k * 0.75)); if (q > 0.6) { ctx.beginPath(); ctx.arc(x, y, q, 0, TAU); ctx.fillStyle = p.c; ctx.fill(); ctx.strokeStyle = I.ink; ctx.lineWidth = Math.min(2.2, q * 0.5); ctx.stroke(); } break; }
        case 'H': { const q = p.r * (1 - k * 0.5); if (cm) { shape(ctx, BURST[0], x, y, q, p.rot, p.c, I.ink, 2.4); } else shape(ctx, STAR4, x, y, q * 1.3, p.rot, p.c, null, 0); break; }
        case 'T': { const q = p.r * Math.sin(Math.PI * Math.min(1, 0.3 + k * 0.7)); if (q > 0.5) shape(ctx, STAR4, x, y, q * 1.35, p.rot, p.c, cm ? I.ink : null, cm ? 2 : 0); break; }
        case 'X': { const q = p.r * (1 - k * k); ctx.save(); ctx.translate(x, y); ctx.lineCap = 'butt'; for (const w of [q * 1.5, q * 0.8]) { ctx.strokeStyle = w > q ? I.ink : p.c; ctx.lineWidth = w; const l = w > q ? q * 1.35 : q; ctx.beginPath(); ctx.moveTo(-l, 0); ctx.lineTo(l, 0); ctx.moveTo(0, -l); ctx.lineTo(0, l); ctx.stroke(); } ctx.restore(); break; }
        case 'R': { const e = ease(k), q = p.r * (0.18 + 0.82 * e), w = p.w * (1 - k); if (w < 0.3) break; ctx.beginPath(); ctx.arc(x, y, q, 0, TAU); ctx.strokeStyle = I.ink; ctx.lineWidth = w + (cm ? 4 : 2); ctx.stroke(); ctx.strokeStyle = p.c; ctx.lineWidth = w; ctx.stroke();
          if (!cm) { ctx.beginPath(); for (let i = 0; i < 24; i++) { const g = i * TAU / 24; ctx.moveTo(x + Math.cos(g) * q * 0.95, y + Math.sin(g) * q * 0.95); ctx.lineTo(x + Math.cos(g) * q * 0.88, y + Math.sin(g) * q * 0.88); } ctx.lineWidth = 1.4; ctx.stroke(); } break; }
        case 'I': { const q = p.r * (1 - ease(k)), w = p.w * (0.4 + k); ctx.beginPath(); ctx.arc(x, y, Math.max(1, q), 0, TAU); ctx.strokeStyle = I.ink; ctx.lineWidth = w + 3; ctx.stroke(); ctx.strokeStyle = p.c; ctx.lineWidth = w; ctx.stroke(); break; }
        case 'Y': { const e = ease(k), r0 = p.r * (0.25 + 0.6 * e), r1 = p.r * (0.45 + 0.55 * e); ctx.beginPath(); for (let i = 0; i < 16; i++) { const g = i * TAU / 16 + 0.1, a = i & 1 ? 0.86 : 1; ctx.moveTo(x + Math.cos(g) * r0, y + Math.sin(g) * r0); ctx.lineTo(x + Math.cos(g) * r1 * a, y + Math.sin(g) * r1 * a); } const w = (cm ? 5 : 2.4) * (1 - k); if (w < 0.3) break; ctx.lineCap = 'round'; ctx.strokeStyle = I.ink; ctx.lineWidth = w + (cm ? 4 : 2); ctx.stroke(); ctx.strokeStyle = p.c; ctx.lineWidth = w; ctx.stroke(); ctx.lineCap = 'butt'; break; }
        case 'W': { const s = k < 0.14 ? 0.5 + 0.7 * k / 0.14 : k < 0.24 ? 1.2 - 0.2 * (k - 0.14) / 0.1 : 1; ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.scale(s, s); if (k > 0.8) ctx.globalAlpha = (1 - k) * 5; shape(ctx, BURST[1], 0, 0, p.r * 2.1, 0.1, '#FF2E63', I.ink, 5, 1.25); ctx.font = '400 ' + p.r * 1.3 + 'px ' + CF(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = p.r * 0.42; ctx.strokeStyle = I.ink; ctx.strokeText(p.txt, 0, 1); ctx.fillStyle = '#FFFFFF'; ctx.fillText(p.txt, 0, 1); ctx.restore(); break; }
      }
    }
  }),
  // ---- helpers the game calls every frame
  glow: raw((ctx, x, y, r, c, a) => {                 // light becomes a fading screen of dots, or fine rays
    if (a <= 0.02 || r <= 1) return; const p = ctx.globalAlpha; ctx.globalAlpha = p * Math.min(1, a * 1.25); ctx.drawImage(halo(flat(c)), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = p;
  }),
  drawBolt: raw((ctx, x, y, vx, vy, r, c, crit) => {
    const a = Math.atan2(vy, vx), I = INK(), col = BOLT[T.id][c || '#3df0ff'] || flat(c), k = crit ? 1.3 : 1;
    if (comic()) { const l = clamp(r * 5.2, 16, 40) * k, dx = Math.cos(a) * l, dy = Math.sin(a) * l, w = clamp(r * 0.95, 3, 8) * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - dx, y - dy); ctx.lineTo(x + dx * 0.15, y + dy * 0.15); ctx.strokeStyle = I.ink; ctx.lineWidth = w + 4; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); if (crit) { ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = w * 0.4; ctx.stroke(); } ctx.lineCap = 'butt'; }
    else { shape(ctx, STAR4, x, y, clamp(r * 1.9, 6.5, 15) * k, a + Math.PI / 4 * 0, col, I.ink, 1.2, 1.45); if (crit) shape(ctx, STAR4, x, y, clamp(r * 0.9, 3, 7) * k, a, '#D8371F', null, 0, 1.4); }
  }),
  drawEnemyBullet: raw((ctx, x, y, r, t) => {         // hostile fire is always the same red ball with a light heart
    const I = INK(), hot = comic() ? '#FF2E63' : '#D8371F', q = r * 1.12; ctx.beginPath(); ctx.arc(x, y, q + (comic() ? 1.6 : 1.4), 0, TAU); ctx.fillStyle = comic() ? I.ink : '#FFF3DC'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, q, 0, TAU); ctx.fillStyle = hot; ctx.fill(); ctx.beginPath(); ctx.arc(x, y, q * (0.42 + 0.08 * Math.sin(t * 14 + x)), 0, TAU); ctx.fillStyle = comic() ? '#FFFFFF' : '#FFE29A'; ctx.fill();
  }),
  drawBeam: raw((ctx, x1, y1, x2, y2, c, a, w) => {
    if (a <= 0.02) return; const I = INK(), W = (w || 5) * (0.35 + 0.65 * a); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = I.ink; ctx.lineWidth = W + (comic() ? 5 : 3); ctx.stroke(); ctx.strokeStyle = flat(c); ctx.lineWidth = W + 0.6; ctx.stroke(); ctx.strokeStyle = comic() ? '#FFFFFF' : '#FFF3DC'; ctx.lineWidth = Math.max(0.8, W * 0.36); ctx.stroke(); ctx.lineCap = 'butt';
  }),
  drawOrb: raw((ctx, x, y, r, c, t) => {
    const I = INK(), col = flat(c), a = t * 4; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = I.ink; ctx.lineWidth = comic() ? 3 : 1.8; ctx.stroke();
    if (comic()) { shape(ctx, STAR5, x, y, r * 0.62, a, '#FFFFFF', I.ink, 1.6); }
    else { ctx.save(); ctx.beginPath(); ctx.arc(x, y, r * 0.98, 0, TAU); ctx.clip(); ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.86, 0, TAU); ctx.fillStyle = '#FFF3DC'; ctx.fill(); ctx.restore(); }
  }),
  drawMissileTrail: raw((ctx, x, y, vx, vy, r, c) => { flame(ctx, x, y, Math.atan2(vy, vx) + Math.PI / 2, r * 0.8, r * 3.2, performance.now() * 0.001 + x, null, r * 0.9); }),
  drawThrusterFlame() {},
  drawBlackHole: raw((ctx, x, y, r, t, a) => {
    const I = INK(), cm = comic(), q = r * (0.9 + 0.03 * Math.sin(t * 9)); ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y);
    ctx.drawImage(halo(cm ? '#A84FFF' : '#8F76B8'), -q * 1.05, -q * 1.05, q * 2.1, q * 2.1);
    ctx.lineCap = 'round'; for (const pass of [0, 1]) { ctx.strokeStyle = pass ? (cm ? '#C98CFF' : '#E2B03A') : I.ink; ctx.lineWidth = pass ? (cm ? 4 : 2) : (cm ? 8 : 4.5); ctx.beginPath(); for (let i = 0; i < 6; i++) { const b = -t * 2.4 + i * TAU / 6; for (let j = 0; j <= 8; j++) { const g = b + j * 0.17, e = q * (0.96 - j * 0.082); ctx[j ? 'lineTo' : 'moveTo'](Math.cos(g) * e, Math.sin(g) * e); } } ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 0, q * 0.32, 0, TAU); ctx.fillStyle = I.ink; ctx.fill(); ctx.strokeStyle = cm ? '#FFFFFF' : '#E2B03A'; ctx.lineWidth = cm ? 3.5 : 2; ctx.stroke(); ctx.restore();
  }),
  drawMeteor: raw((ctx, x, y, r, k, t) => {           // the mark on the ground, and the rock that comes down on it
    const I = INK(), cm = comic(), hot = cm ? '#FF2E63' : '#D8371F', sun = cm ? '#FFE21F' : '#E2B03A'; ctx.save();
    ctx.globalAlpha = 0.22 + 0.2 * k; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = hot; ctx.fill(); ctx.globalAlpha = 1;
    ctx.setLineDash(cm ? [14, 9] : [3, 6]); ctx.lineDashOffset = -t * 40; for (const p of [0, 1]) { ctx.strokeStyle = p ? sun : I.ink; ctx.lineWidth = p ? 3 : 6; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); } ctx.setLineDash([]);
    const h = (1 - k) * 330, mx = x + h * 0.55, my = y - h, q = r * 0.34 + 3; flame(ctx, mx, my, Math.atan2(-h, h * 0.55) + Math.PI / 2 + Math.PI, q * 0.85, q * 3.4, t * 2, null, q * 0.2);
    ctx.beginPath(); ctx.arc(mx, my, q, 0, TAU); ctx.fillStyle = hot; ctx.fill(); ctx.strokeStyle = I.ink; ctx.lineWidth = cm ? 3.4 : 2; ctx.stroke(); ctx.fillStyle = I.ink; for (const d of [[-0.35, -0.2, 0.2], [0.3, 0.3, 0.15], [0.1, -0.5, 0.1]]) { ctx.beginPath(); ctx.arc(mx + d[0] * q, my + d[1] * q, d[2] * q, 0, TAU); ctx.fill(); } ctx.restore();
  }),
  drawText: raw((ctx, x, y, txt, c, big, a, age) => {
    const I = INK(), cm = comic(), k = age < 0.09 ? 0.6 + 6.6 * age : age < 0.18 ? 1.2 - 2.2 * (age - 0.09) : 1, s = (big ? 21 : 14.5) * (cm ? 1.06 : 1.1) * k, white = !c || /^#f{3,6}$/i.test(c); let col = white ? (cm ? '#FFFFFF' : '#FFF3DC') : flat(c);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); if (cm && big) ctx.rotate(-0.07); ctx.font = (cm ? '400 ' : '600 ') + s.toFixed(1) + 'px ' + (cm ? CF() : TF()); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = cm ? s * 0.30 : s * 0.22; ctx.strokeStyle = I.ink; ctx.strokeText(txt, 0, 0); ctx.fillStyle = col; ctx.fillText(txt, 0, 0); ctx.restore();
  }),
  drawVignette: raw((ctx, W, H, hp, t) => {           // low hull: a red printed edge that beats faster as it empties
    if (!(hp < 0.35)) return; const k = clamp((0.35 - hp) / 0.35, 0, 1), b = 0.5 + 0.5 * Math.sin(t * (4 + 5 * k)), a = 0.35 + 0.5 * k * b; ctx.save();
    if (comic()) { const d = 22 + 26 * k; ctx.globalAlpha = a; const side = (x, y, w, h) => dots(ctx, '#FF2E63', x, y, x + w, y + h, 0, 0); side(0, 0, W, d); side(0, H - d, W, d); side(0, d, d, H - 2 * d); side(W - d, d, d, H - 2 * d); ctx.strokeStyle = '#FF2E63'; ctx.lineWidth = 8 + 6 * k; ctx.strokeRect(0, 0, W, H); }
    else { ctx.globalAlpha = a; ctx.strokeStyle = '#D8371F'; ctx.lineWidth = 7; ctx.strokeRect(5, 5, W - 10, H - 10); ctx.lineWidth = 1.6; ctx.strokeRect(13, 13, W - 26, H - 26); } ctx.restore();
  }),
};
function halo(col) {                                  // comic: a round screen of dots, big in the middle; tarot: a sunburst of fine lines
  const k = 'halo' + T.id + col; if (TEX[k]) return TEX[k];
  const S = 160, c = mk(S), g = c.getContext('2d'), m = S / 2; g.fillStyle = col; g.strokeStyle = col;
  if (comic()) { const a = 10; for (let y = -1; y < S / a * 2 + 1; y++) for (let x = -1; x < S / a + 1; x++) { const px = (x + (y & 1) / 2) * a, py = y * a / 2, d = Math.hypot(px - m, py - m) / m, r = (1 - d) * 4.9; if (r > 0.5) { g.beginPath(); g.arc(px, py, Math.min(r, 4.4), 0, TAU); g.fill(); } } }
  else { for (let i = 0; i < 40; i++) { const a = i * TAU / 40, r = i & 1 ? 0.72 : 0.98; g.lineWidth = i & 1 ? 1.2 : 2; g.beginPath(); g.moveTo(m + Math.cos(a) * m * 0.26, m + Math.sin(a) * m * 0.26); g.lineTo(m + Math.cos(a) * m * r, m + Math.sin(a) * m * r); g.stroke(); } g.globalAlpha = 0.28; g.beginPath(); g.arc(m, m, m * 0.74, 0, TAU); g.fill(); }
  return (TEX[k] = c);
}
// ---- flames: a flat tongue that jumps between a few shapes, like frames of a cartoon
function flame(ctx, x, y, rot, w, len, t, cols, off) {
  const I = INK(), cm = comic(), f = Math.floor(t * 14), j = (n) => 0.82 + 0.36 * hash(f, n, 9), l = len * j(1), A = cols ? flat(cols[0]) : cm ? '#FF8A1E' : '#D8371F', B = cols ? flat(cols[1] || cols[0]) : cm ? '#FFE21F' : '#E2B03A';
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.translate(0, off || 0); ctx.lineJoin = 'round';
  const tongue = (W, H) => { ctx.beginPath(); ctx.moveTo(-W, 0); ctx.quadraticCurveTo(-W * 1.15, H * 0.42, -W * 0.38 * j(2), H * 0.62); ctx.lineTo(W * 0.08 * (j(3) - 1) * 8, H); ctx.lineTo(W * 0.46 * j(4), H * 0.58); ctx.quadraticCurveTo(W * 1.15, H * 0.40, W, 0); ctx.closePath(); };
  tongue(w, l); ctx.fillStyle = A; ctx.fill(); ctx.strokeStyle = I.ink; ctx.lineWidth = cm ? Math.min(3, w * 0.7) : Math.min(1.6, w * 0.45); ctx.stroke(); tongue(w * 0.52, l * 0.6); ctx.fillStyle = B; ctx.fill(); ctx.restore();
}
const flames = raw((ctx, eng, k, x, y, rot, power, t, trail) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < eng.length; i++) { const e = eng[i], ex = e[0] * k, ey = e[1] * k, w = e[2] * k * 0.95; flame(ctx, x + ex * c - ey * s, y + ex * s + ey * c, rot, w, e[2] * k * (2.0 + 4.0 * power), t + i * 0.37, trail, w * 0.5); }
});

// ================================================================ bars and the range ring
const CF = () => "'Protest Strike', Impact, 'Arial Black', sans-serif", TF = () => "Grenze, Georgia, serif", GF = () => "'Grenze Gotisch', Georgia, serif";
const sent = (s) => { s = String(s); return s.toUpperCase() === s ? s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : s; };
const bossBar = raw((ctx, e, ex, y, w, h, k, ult, label) => {   // y: the bar's top, as the original places it
  const I = INK(), cm = comic(), x = ex - w / 2; ctx.save(); h += cm ? 5 : 2; ctx.lineJoin = 'miter';
  if (cm) { ctx.fillStyle = I.ink; ctx.fillRect(x - 3, y - 3, w + 6, h + 6); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, w, h); ctx.fillStyle = ult ? '#FF8A1E' : '#FF2E63'; ctx.fillRect(x, y, w * k, h); }
  else { ctx.fillStyle = '#FFF3DC'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2); ctx.fillStyle = '#D8371F'; ctx.fillRect(x, y, w * k, h); ctx.strokeStyle = I.ink; ctx.lineWidth = 1.5; ctx.strokeRect(x - 1, y - 1, w + 2, h + 2); }
  ctx.fillStyle = I.ink; for (let i = 1; i < 10; i++) ctx.fillRect(Math.round(x + w * i / 10), y, cm ? 1.5 : 1, h);
  ctx.font = (cm ? '400 ' : '600 ') + (ult ? 21 : 16) + 'px ' + (cm ? CF() : GF()); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.lineWidth = cm ? 5 : 3.5; ctx.strokeStyle = I.ink; const n = sent(label); ctx.strokeText(n, ex, y - 7); ctx.fillStyle = cm ? '#FFFFFF' : '#F7D9D5'; ctx.fillText(n, ex, y - 7); ctx.restore();
});
const miniBar = raw((ctx, x, y, w, h, k, shield) => { const I = INK(), cm = comic(); ctx.fillStyle = I.ink; ctx.fillRect(x - 2, y - 2, w + 4, h + 4); ctx.fillStyle = cm ? '#FFFFFF' : '#FFF3DC'; ctx.fillRect(x, y, w, h); ctx.fillStyle = shield ? (cm ? '#1FA8FF' : '#6FAFC4') : cm ? '#FF2E63' : '#D8371F'; ctx.fillRect(x, y, w * k, h); });
const rangeRing = raw((ctx, x, y, r, t, Z, wide) => {  // where your shots stop
  const cm = comic(), a = wide ? 0.95 : 0.62; ctx.save(); ctx.globalAlpha = a; const n = cm ? 18 : Math.round(r / 5.2), g = r * TAU / n;
  if (cm) { ctx.setLineDash([g * 0.56, g * 0.44]); ctx.lineDashOffset = -t * 5; ctx.strokeStyle = '#1FA8FF'; ctx.lineWidth = (wide ? 4.2 : 3) / Z; }
  else { ctx.setLineDash([0.1, g]); ctx.lineDashOffset = -t * 4; ctx.lineCap = 'round'; ctx.strokeStyle = '#E2B03A'; ctx.lineWidth = (wide ? 3 : 2.4) / Z; }
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.restore();
});

// ================================================================ the home world of Last Line: a strip w x h, its limb a circle of radius R around (w / 2, cy)
const home = raw((g, w, h, cy, R, sec) => {
  const I = INK(), cm = comic(), mx = w / 2, C = SKY[T.id][sec % 6]; g.save(); g.lineJoin = 'round';
  if (cm) {
    for (let i = 0; i < 4; i++) { g.save(); g.beginPath(); g.arc(mx, cy, R + h * (0.36 - i * 0.09), 0, TAU); g.clip(); g.globalAlpha = 0.28 + 0.2 * i; tiled(g, dotTile('#1FA8FF', 9, 1.2 + i * 0.75), 9, 0, 0, w, h, 0, 0); g.restore(); }
    g.beginPath(); g.arc(mx, cy, R, 0, TAU); g.fillStyle = '#154C9E'; g.fill(); g.save(); g.clip();
    for (let i = 0; i < 9; i++) { const x = hash(i, 1, 5) * w, y = h * (0.50 + 0.5 * hash(i, 2, 5)), a = 26 + 62 * hash(i, 3, 5), b = a * (0.16 + 0.12 * hash(i, 4, 5)); g.beginPath(); for (let j = 0; j < 11; j++) { const q = j * TAU / 11, r = 0.72 + 0.42 * hash(i, j, 8); g[j ? 'lineTo' : 'moveTo'](x + Math.cos(q) * a * r, y + Math.sin(q) * b * r); } g.closePath(); g.fillStyle = '#1D8F63'; g.fill(); g.strokeStyle = I.ink; g.lineWidth = 2.4; g.stroke(); }
    g.globalAlpha = 0.5; tiled(g, dotTile('#0C1E4C', 9, 2.6), 9, 0, h * 0.74, w, h, 0, 0); g.globalAlpha = 1;
    for (let i = 0; i < 26; i++) { g.fillStyle = '#FFE21F'; g.beginPath(); g.arc(hash(i >> 2, 6, 5) * w + (hash(i, 7, 5) - 0.5) * 60, h * (0.56 + 0.42 * hash(i, 8, 5)), 1.5, 0, TAU); g.fill(); }
    g.restore(); g.strokeStyle = I.ink; g.lineWidth = 9; g.beginPath(); g.arc(mx, cy, R, 0, TAU); g.stroke(); g.strokeStyle = '#FFFFFF'; g.lineWidth = 3; g.beginPath(); g.arc(mx, cy, R, 0, TAU); g.stroke();
  } else {
    g.strokeStyle = C[2]; for (let i = -40; i <= 40; i++) { const q = -Math.PI / 2 + i * 0.0165 * (390 / w), l = i % 4 ? 0.12 : i % 8 ? 0.2 : 0.3; g.lineWidth = i % 4 ? 1 : 1.8; g.beginPath(); g.moveTo(mx + Math.cos(q) * (R + 7), cy + Math.sin(q) * (R + 7)); g.lineTo(mx + Math.cos(q) * (R + 7 + h * l), cy + Math.sin(q) * (R + 7 + h * l)); g.stroke(); }
    g.beginPath(); g.arc(mx, cy, R, 0, TAU); g.fillStyle = '#12333C'; g.fill(); g.save(); g.clip(); g.strokeStyle = '#3F7D88'; g.lineWidth = 1;
    for (let i = 1; i < 22; i++) { g.beginPath(); for (let x = 0; x <= w; x += 6) { const r = R - i * 6.4 + 1.7 * Math.sin(x * 0.055 + i * 1.3), y = cy - Math.sqrt(Math.max(0, r * r - (x - mx) * (x - mx))); g[x ? 'lineTo' : 'moveTo'](x, y); } g.stroke(); }
    for (let i = 0; i < 7; i++) { const x = hash(i, 1, 6) * w, y = h * (0.54 + 0.44 * hash(i, 2, 6)), a = 24 + 52 * hash(i, 3, 6), b = a * 0.2; g.beginPath(); for (let j = 0; j < 10; j++) { const q = j * TAU / 10, r = 0.72 + 0.42 * hash(i, j, 9); g[j ? 'lineTo' : 'moveTo'](x + Math.cos(q) * a * r, y + Math.sin(q) * b * r); } g.closePath(); g.fillStyle = '#2B5A55'; g.fill(); g.strokeStyle = '#D9BE93'; g.lineWidth = 1.3; g.stroke(); }
    g.restore(); for (const q of [[0, 2.2], [-5, 1]]) { g.strokeStyle = '#E2B03A'; g.lineWidth = q[1]; g.beginPath(); g.arc(mx, cy, R + q[0], 0, TAU); g.stroke(); }
  }
  g.restore();
});

// ================================================================ on and off
const OFX = {}, OSP = {};                             // the original's functions
let applied = '';
function hands(on) {
  const FX = window.FX, S = window.Space;
  if (FX) for (const k in FXT) { if (!(k in OFX)) OFX[k] = FX[k]; FX[k] = on ? FXT[k] : OFX[k]; }
  if (S) for (const k in SP) { if (!(k in OSP)) OSP[k] = S[k]; S[k] = on ? SP[k] : OSP[k]; }
}
// canvasLook(ctx): the run's side of a look follows Theme.id
function canvasLook(ctx) {
  if (applied !== T.id) { for (const k in TEX) delete TEX[k]; for (const k in RING) delete RING[k]; MAPC = {}; mapN = 0; L.length = 0; speedK = ''; skyId = ''; skyTo = null; hands(!!T.id); applied = T.id; }
  pen(ctx, !!T.id);
}
if (window.Space) { for (const k in SP) OSP[k] = window.Space[k]; }
if (window.FX) { for (const k in FXT) OFX[k] = window.FX[k]; }
Object.assign(T, { canvasLook, flames, flat, bossBar, miniBar, rangeRing, home, raw, sent, shape, mk, _fx: { L: () => L, FXT, SP, SKY }, fonts: { CF, TF, GF } });
if (T.id) hands(true), applied = T.id;
})();
