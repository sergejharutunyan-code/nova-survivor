/* =====================================================================
   NOVA SURVIVOR — procedural PRE-LIT sprite atlas ("baked 3D")
   ---------------------------------------------------------------------
   Every sprite is authored as layered material maps drawn with Canvas 2D
   paths at bake time — ALBEDO, HEIGHT, SEAMS, MATERIAL (metal/rough/coat),
   EMISSIVE — then shaded per pixel in JS: Sobel normals from height,
   world-fixed key light (upper-left) + cool fill + warm rim, metal-tinted
   studio reflections, cavity AO, soft height-field self-shadows, emissive
   + bloom.  No image files, no network, no ctx.filter: works offline in
   Android WebView / Safari.
   Rotating keys get lazily baked rotation frames with the light counter-
   rotated, so highlights stay world-fixed while the sprite turns.
   Sprites are authored nose-up (-Y); game.js rotates by (angle + PI/2).
   Public API at the bottom (window.Sprites).
   ===================================================================== */
(() => {
'use strict';
const TAU = Math.PI * 2;
const now = () => (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
const T_BOOT = now();
const PRN = () => (window.Theme && window.Theme.id ? window.Theme : null);   // a printed look (theme.js, release 3.2): sprites go through its print step

// ================================================================ canvases
function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
function ctxRF(c) { return c.getContext('2d', { willReadFrequently: true }) || c.getContext('2d'); }
let canvasBytes = 0;                               // bookkeeping for stats()
function outCanvas(S) { const c = newCanvas(S); canvasBytes += S * S * 4; return c; }

// ================================================================ lighting rig
// screen space: x right, y down, z toward the viewer. World-fixed.
const V3 = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const RIG = {
  key:  V3(-0.45, -0.70, 0.55), keyC: [1.00, 0.93, 0.84], keyI: 1.25,     // warm-white key, upper-left
  fill: V3( 0.55,  0.62, 0.48), fillC: [0.34, 0.48, 0.78], fillI: 0.26,   // dim cool fill, lower-right
  rim:  V3( 0.62,  0.66, -0.36), rimC: [1.00, 0.58, 0.28], rimI: 0.95,    // thin warm grazing rim
  amb:  [0.034, 0.040, 0.058],
  zen:  [0.060, 0.068, 0.092],     // studio env: reflection straight back at the camera
  hor:  [0.190, 0.220, 0.285],     // reflection toward the horizon (grazing)
  nad:  [0.050, 0.040, 0.036],     // reflection below the horizon
  envK: [1.00, 0.93, 0.82],        // key light colour (softbox + sun)
  soft: 0.95,                      // broad studio softbox around the key (gives flat metal a readable face)
  sun:  0.30,                      // small intense source (normalised lobe)
  ccSun: 26,                       // clear-coat glint intensity (glass / paint / chitin)
  envF: [0.16, 0.24, 0.42],        // fill softbox radiance
};
// light vectors in a sprite's BODY frame for screen rotation `th` and roll `ph`
function lightSet(th, ph) {
  const c = Math.cos(th), s = Math.sin(th), cp = Math.cos(ph || 0), sp = Math.sin(ph || 0);
  const tf = v => { const x = v[0] * c + v[1] * s, y = -v[0] * s + v[1] * c, z = v[2];
    return [x * cp - z * sp, y, x * sp + z * cp]; };
  return { k: tf(RIG.key), f: tf(RIG.fill), r: tf(RIG.rim), v: tf([0, 0, 1]) };
}

// roughness (0..255) -> lobe exponent 2^m (evaluated by m repeated squarings — no Math.pow per pixel),
// capped by bake resolution so glints stay >= ~1.5px; plus normalisation and grazing-fresnel attenuation
const LUTS = {};
function lobeLUT(S) {
  const cap = S >= 384 ? 9 : S >= 192 ? 7 : 6;
  if (LUTS[cap]) return LUTS[cap];
  const Mx = new Uint8Array(256), Nn = new Float32Array(256), F = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const r = i / 255, m = Math.max(1, Math.min(cap, Math.round(1.4 + 8.6 * (1 - r)))), e = 1 << m;
    Mx[i] = m; Nn[i] = (e + 2) / (2 * Math.PI) * RIG.sun; F[i] = (1 - r) * (1 - r);
  }
  return (LUTS[cap] = { M: Mx, N: Nn, F, ccM: cap, ccN: RIG.ccSun });
}

// ================================================================ blur (separable box, zero border, rect-restricted)
// blurs `src` (W wide) inside rect [x0,x1]x[y0,y1] (values outside the rect are treated as 0 and left untouched).
// Vertical passes run row-wise over a column accumulator (cache friendly).
let ACC = new Float32Array(2048 * 3);
function boxBlur(src, W, x0, y0, x1, y1, r, passes, tmp) {
  r = r | 0; if (r < 1) return src;
  const inv = 1 / (2 * r + 1), acc = ACC.length >= W ? ACC : (ACC = new Float32Array(W * 3));
  for (let p = 0; p < passes; p++) {
    for (let y = y0; y <= y1; y++) {
      const row = y * W; let a = 0;
      for (let x = x0; x <= x0 + r && x <= x1; x++) a += src[row + x];
      for (let x = x0; x <= x1; x++) {
        tmp[row + x] = a * inv;
        const xa = x + r + 1; if (xa <= x1) a += src[row + xa];
        const xr = x - r; if (xr >= x0) a -= src[row + xr];
      }
    }
    for (let x = x0; x <= x1; x++) acc[x] = 0;
    for (let y = y0; y <= y0 + r && y <= y1; y++) { const row = y * W; for (let x = x0; x <= x1; x++) acc[x] += tmp[row + x]; }
    for (let y = y0; y <= y1; y++) {
      const row = y * W;
      for (let x = x0; x <= x1; x++) src[row + x] = acc[x] * inv;
      const ya = y + r + 1; if (ya <= y1) { const ra = ya * W; for (let x = x0; x <= x1; x++) acc[x] += tmp[ra + x]; }
      const yr = y - r; if (yr >= y0) { const rr = yr * W; for (let x = x0; x <= x1; x++) acc[x] -= tmp[rr + x]; }
    }
  }
  return src;
}
// 3-channel interleaved variant (bloom)
function boxBlur3(src, W, x0, y0, x1, y1, r, passes, tmp) {
  r = r | 0; if (r < 1) return src;
  const inv = 1 / (2 * r + 1), acc = ACC.length >= W * 3 ? ACC : (ACC = new Float32Array(W * 3));
  const X0 = x0 * 3, X1 = x1 * 3 + 2;
  for (let p = 0; p < passes; p++) {
    for (let y = y0; y <= y1; y++) {
      const row = y * W; let a0 = 0, a1 = 0, a2 = 0;
      for (let x = x0; x <= x0 + r && x <= x1; x++) { const j = (row + x) * 3; a0 += src[j]; a1 += src[j + 1]; a2 += src[j + 2]; }
      for (let x = x0; x <= x1; x++) {
        const o = (row + x) * 3; tmp[o] = a0 * inv; tmp[o + 1] = a1 * inv; tmp[o + 2] = a2 * inv;
        const xa = x + r + 1; if (xa <= x1) { const j = (row + xa) * 3; a0 += src[j]; a1 += src[j + 1]; a2 += src[j + 2]; }
        const xr = x - r; if (xr >= x0) { const j = (row + xr) * 3; a0 -= src[j]; a1 -= src[j + 1]; a2 -= src[j + 2]; }
      }
    }
    for (let j = X0; j <= X1; j++) acc[j] = 0;
    for (let y = y0; y <= y0 + r && y <= y1; y++) { const row = y * W * 3; for (let j = X0; j <= X1; j++) acc[j] += tmp[row + j]; }
    for (let y = y0; y <= y1; y++) {
      const row = y * W * 3;
      for (let j = X0; j <= X1; j++) src[row + j] = acc[j] * inv;
      const ya = y + r + 1; if (ya <= y1) { const ra = ya * W * 3; for (let j = X0; j <= X1; j++) acc[j] += tmp[ra + j]; }
      const yr = y - r; if (yr >= y0) { const rr = yr * W * 3; for (let j = X0; j <= X1; j++) acc[j] -= tmp[rr + j]; }
    }
  }
  return src;
}
// pooled float scratch buffers (one shared pool covers every bake size <= 256; bigger bakes bring their own)
let POOL = null;
function makeBuffers(S) {
  const N = S * S, h = (S >> 1) + 1;
  return { S, H: new Float32Array(N), tmp: new Float32Array(N), v2: new Float32Array(h * h), b2: new Float32Array(h * h), t2: new Float32Array(h * h),
           q1: new Float32Array(h * h * 3), q2: new Float32Array(h * h * 3), qt: new Float32Array(h * h * 3), cm: null };
}
let POOL_S = 256;
function pool(S) { if (S > POOL_S) return makeBuffers(S); return POOL || (POOL = makeBuffers(POOL_S)); }
// compact shading-input arrays; pooled (per size) for keys whose maps are not retained
function compactArrays(S, B) {
  const N = B ? B.H.length : S * S;
  if (B && B.cm) { B.cm.a.fill(0); B.cm.glow.fill(0); B.cm.H.fill(0); return B.cm; }   // H too: the shadow march reads it outside the hull
  const cm = { a: new Uint8Array(N), n: new Int8Array(N * 3), kd: new Uint16Array(N * 3), f0: new Uint16Array(N * 3),
               ro: new Uint8Array(N), cc: new Uint8Array(N), H: new Float32Array(N), glow: new Uint16Array(N * 3) };
  if (B) B.cm = cm;
  return cm;
}
// pooled ImageData per size for frame shading (putImageData copies, so it is reusable)
const IMGS = {};
function frameImage(S) { let im = IMGS[S]; if (!im) im = IMGS[S] = new ImageData(S, S); else im.data.fill(0); return im; }
const SRGB2LIN = new Float32Array(256); for (let i = 0; i < 256; i++) SRGB2LIN[i] = (i / 255) * (i / 255);

// ================================================================ path helpers (authoring units: content box = [-1,1]^2)
function polyP(pts, p) { p = p || new Path2D(); pts.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); return p; }
function lineP(pts, p) { p = p || new Path2D(); pts.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); return p; }
const mirX = pts => pts.map(q => [-q[0], q[1]]);
// one closed outline from its right half (listed top -> bottom, x >= 0)
function symP(half) { return polyP(half.concat(mirX(half).reverse())); }
// a shape and its mirror image (two separate polygons)
function bothP(pts) { const p = polyP(pts); return polyP(mirX(pts), p); }
function bothLine(pts, p) { p = lineP(pts, p); return lineP(mirX(pts), p); }
function circP(x, y, r, p) { p = p || new Path2D(); p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); p.closePath(); return p; }
function ellP(x, y, rx, ry, rot, p) { p = p || new Path2D(); p.moveTo(x + rx * Math.cos(rot || 0), y + rx * Math.sin(rot || 0)); p.ellipse(x, y, rx, ry, rot || 0, 0, TAU); p.closePath(); return p; }
function ringP(x, y, r0, r1) { const p = new Path2D(); p.arc(x, y, r1, 0, TAU); p.closePath(); p.moveTo(x + r0, y); p.arc(x, y, r0, 0, TAU, true); p.closePath(); return p; }
function rrectP(x, y, w, h, r, p) {
  p = p || new Path2D(); r = Math.min(r, w / 2, h / 2);
  p.moveTo(x + r, y); p.arcTo(x + w, y, x + w, y + h, r); p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r); p.arcTo(x, y, x + w, y, r); p.closePath(); return p;
}
// smooth closed (or open) Catmull-Rom spline through points
function smoothP(pts, closed, p) {
  p = p || new Path2D(); const n = pts.length; closed = closed !== false;
  const P = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    p.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
                    p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (closed) p.closePath();
  return p;
}
const rot2 = (q, a) => { const c = Math.cos(a), s = Math.sin(a); return [q[0] * c - q[1] * s, q[0] * s + q[1] * c]; };
const rotPts = (pts, a) => pts.map(q => rot2(q, a));
// k-fold radial repeat of a polygon / smooth outline
function radialP(pts, k, a0, smooth) { const p = new Path2D(); for (let i = 0; i < k; i++) { const r = rotPts(pts, (a0 || 0) + i * TAU / k); smooth ? smoothP(r, true, p) : polyP(r, p); } return p; }
function starP(n, ro, ri, a0) { const pts = []; for (let i = 0; i < n * 2; i++) { const a = (a0 || 0) - Math.PI / 2 + i * Math.PI / n, r = i % 2 ? ri : ro; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return polyP(pts); }
function ngonPts(n, r, a0) { const pts = []; for (let i = 0; i < n; i++) { const a = (a0 || 0) + i * TAU / n; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } return pts; }


// ================================================================ painter: one authoring call writes all maps
const GRAY = v => { const g = Math.max(0, Math.min(255, Math.round(v * 255))); return 'rgb(' + g + ',0,0)'; };       // height -> R
const SEAMC = v => { const g = Math.max(0, Math.min(255, Math.round(v * 255))); return 'rgb(0,' + g + ',0)'; };     // seam -> G
const MATC = m => 'rgb(' + Math.round(m[0] * 255) + ',' + Math.round(m[1] * 255) + ',' + Math.round((m[2] || 0) * 255) + ')';
// material presets: [metalness, roughness, clear-coat]
const MAT = {
  gun:    [0.55, 0.40, 0.00],   // gunmetal hull plating
  ti:     [0.70, 0.30, 0.00],   // brushed titanium (lighter panels)
  dark:   [0.45, 0.55, 0.00],   // dark machinery / recesses
  paint:  [0.05, 0.42, 0.55],   // glossy livery paint
  gold:   [1.00, 0.24, 0.00],
  ivory:  [0.00, 0.36, 0.60],   // ceramic ivory panels
  glass:  [0.00, 0.04, 0.00],
  nozzle: [0.60, 0.30, 0.00],
  chitin: [0.08, 0.50, 1.00],   // xeno shell — glossy coat over a rough base
  obsid:  [0.30, 0.30, 0.90],
  flesh:  [0.00, 0.62, 0.70],
  bone:   [0.05, 0.45, 0.40],
  lens:   [0.00, 0.06, 1.00],
};

const SCRATCH = {};
function scratch(S) {
  if (SCRATCH[S]) return SCRATCH[S];
  const mk = () => { const c = newCanvas(S); return ctxRF(c); };
  const A = mk(), H = mk();
  return (SCRATCH[S] = { A, H, Q: H, M: mk(), E: mk() });      // seams live in the height canvas' G channel
}

// L (rigs, release 3.3) = { g: { <group>: 1 … }, ph }: paint only these groups of a creature, at phase ph (0 … 1) of its own movement
function Painter(S, u, L) {
  const sc = scratch(S);
  this.S = S; this.u = u; this.fops = [];
  this.only = L ? L.g : null; this.ph = L ? L.ph || 0 : 0; this.off = !!L && !L.g._;
  this.A = sc.A; this.H = sc.H; this.Q = sc.Q; this.M = sc.M; this.E = sc.E;
  const all = [this.A, this.H, this.M, this.E];
  for (const g of all) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.lineJoin = 'round'; g.lineCap = 'round';
  }
  this.A.clearRect(0, 0, S, S);
  for (const g of [this.H, this.E]) { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); }
  this.M.fillStyle = MATC(MAT.gun); this.M.fillRect(0, 0, S, S);
  for (const g of all) g.setTransform(u, 0, 0, u, S / 2, S / 2);
}
const PP = Painter.prototype;
// on('legs'): what follows belongs to the group 'legs'. The whole picture (no L) takes every group; a layer of a rig only its own ones.
PP.on = function (id) { this.off = !!this.only && !this.only[id]; return this; };
PP.few = function (n) { return this.only ? 1 : n; };          // a part that repeats round the centre: a rig bakes the first one and places it n times
// style may be a CSS colour or fn(ctx) -> gradient/pattern
PP._st = function (g, st) { return typeof st === 'function' ? st(g) : st; };
// generic part. o = { c: albedo, m: material, h: height, e: emissive, a: albedo alpha }
//   h: number (set level 0..1) | {max:v} | {add:v} | {lin:[x0,y0,x1,y1,h0,h1]} | {rad:[x,y,r,hc,he,'dome'|'cone']}
//      | {tube:[x0,y0,x1,y1,hEdge,hTop]}   (cross-section profile between the two edge points)
PP.part = function (path, o) {
  if (this.off) return this;
  if (o.c != null) { const g = this.A; g.globalAlpha = o.a == null ? 1 : o.a; g.fillStyle = this._st(g, o.c); g.fill(path); g.globalAlpha = 1; }
  if (o.m) { this.M.fillStyle = MATC(o.m); this.M.fill(path); }
  if (o.h != null) this._height(path, o.h);
  if (o.e !== undefined) { const g = this.E; g.fillStyle = o.e ? this._st(g, o.e) : '#000'; g.fill(path); }
  if (o.seam) this.seam(path, o.seam, o.seamD);
  return this;
};
PP._height = function (path, h) {
  const g = this.H;
  if (typeof h === 'number') { g.globalCompositeOperation = 'source-over'; g.fillStyle = GRAY(h); g.fill(path); return; }
  g.globalCompositeOperation = h.max != null ? 'lighten' : h.add != null ? 'lighter' : 'source-over';
  if (h.max != null) g.fillStyle = GRAY(h.max);
  else if (h.add != null) g.fillStyle = GRAY(h.add);
  else if (h.lin) {
    const [x0, y0, x1, y1, h0, h1] = h.lin, gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, GRAY(h0)); gr.addColorStop(1, GRAY(h1)); g.fillStyle = gr;
  } else if (h.rad) {
    const [x, y, r, hc, he, prof] = h.rad, gr = g.createRadialGradient(x, y, 0, x, y, r);
    if (prof === 'cone') { gr.addColorStop(0, GRAY(hc)); gr.addColorStop(1, GRAY(he)); }
    else for (let i = 0; i <= 8; i++) { const t = i / 8; gr.addColorStop(t, GRAY(he + (hc - he) * Math.sqrt(Math.max(0, 1 - t * t)))); }
    g.fillStyle = gr;
  } else if (h.tube) {
    const [x0, y0, x1, y1, he, ht] = h.tube, gr = g.createLinearGradient(x0, y0, x1, y1);
    for (let i = 0; i <= 10; i++) { const t = i / 10, d = t * 2 - 1; gr.addColorStop(t, GRAY(he + (ht - he) * Math.sqrt(Math.max(0, 1 - d * d)))); }
    g.fillStyle = gr;
  }
  g.fill(path); g.globalCompositeOperation = 'source-over';
};
// engraved seam / groove (stroke into the seam map: lowers height, darkens, kills reflections)
PP.seam = function (path, w, d) { if (this.off) return this; const g = this.Q; g.globalCompositeOperation = 'lighter'; g.strokeStyle = SEAMC(d == null ? 1 : d); g.lineWidth = w || 0.022; g.stroke(path); g.globalCompositeOperation = 'source-over'; return this; };
PP.groove = function (pts, w, d) { return this.seam(lineP(pts), w, d); };
// recessed area (seam map fill)
PP.recess = function (path, d) { if (this.off) return this; const g = this.Q; g.globalCompositeOperation = 'lighter'; g.fillStyle = SEAMC(d == null ? 1 : d); g.fill(path); g.globalCompositeOperation = 'source-over'; return this; };
// emissive-only light (adds, no surface)
PP.glow = function (path, st, alpha) { if (this.off) return this; const g = this.E; g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha == null ? 1 : alpha; g.fillStyle = this._st(g, st); g.fill(path); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return this; };
PP.glowStroke = function (path, st, w, alpha) { if (this.off) return this; const g = this.E; g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha == null ? 1 : alpha; g.strokeStyle = this._st(g, st); g.lineWidth = w; g.stroke(path); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return this; };
// stroke decal into albedo (+ optional material)
PP.stroke = function (path, st, w, m, alpha) { if (this.off) return this; const g = this.A; g.globalAlpha = alpha == null ? 1 : alpha; g.strokeStyle = this._st(g, st); g.lineWidth = w; g.stroke(path); g.globalAlpha = 1;
  if (m) { this.M.strokeStyle = MATC(m); this.M.lineWidth = w; this.M.stroke(path); } return this; };
// radial glow blob helper (emissive): hot core -> colour -> transparent
PP.hot = function (x, y, r, col, core, alpha) {
  if (this.off) return this;
  const g = this.E, gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, core || '#fff4e0'); gr.addColorStop(0.35, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha == null ? 1 : alpha; g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return this;
};
// analytic float-precision height primitives (added after the painted maps; units)
PP.dome = function (x, y, rx, ry, h, rot, pw) { if (this.off) return this; this.fops.push({ t: 0, x, y, rx, ry: ry || rx, h, rot: rot || 0, pw: pw || 0.5 }); return this; };
PP.tube = function (x0, y0, x1, y1, r, h, pw) { if (this.off) return this; this.fops.push({ t: 1, x0, y0, x1, y1, r, h, pw: pw || 0.5 }); return this; };
PP.rivet = function (x, y, r, h) { return this.dome(x, y, r, r, h == null ? r * 0.8 : h, 0, 0.7); };
PP.rivets = function (pts, r, h) { pts.forEach(q => this.rivet(q[0], q[1], r, h)); return this; };

function applyFops(H, S, u, fops) {
  const c = S / 2;
  for (const f of fops) {
    if (f.t === 0) {
      const cx = c + f.x * u, cy = c + f.y * u, rx = f.rx * u, ry = f.ry * u, hp = f.h * u;
      const R = Math.max(rx, ry), cs = Math.cos(f.rot), sn = Math.sin(f.rot);
      const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(S - 1, Math.ceil(cx + R));
      const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(S - 1, Math.ceil(cy + R));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const lx = (dx * cs + dy * sn) / rx, ly = (-dx * sn + dy * cs) / ry;
        const d2 = lx * lx + ly * ly; if (d2 >= 1) continue;
        H[y * S + x] += hp * Math.pow(1 - d2, f.pw);
      }
    } else {
      const ax = c + f.x0 * u, ay = c + f.y0 * u, bx = c + f.x1 * u, by = c + f.y1 * u, r = f.r * u, hp = f.h * u;
      const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)), x1 = Math.min(S - 1, Math.ceil(Math.max(ax, bx) + r));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r)), y1 = Math.min(S - 1, Math.ceil(Math.max(ay, by) + r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - ax, py = y + 0.5 - ay;
        let t = (px * vx + py * vy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = px - vx * t, dy = py - vy * t, d2 = (dx * dx + dy * dy) / (r * r);
        if (d2 >= 1) continue;
        H[y * S + x] += hp * Math.pow(1 - d2, f.pw);
      }
    }
  }
}

// planar facet: polygon with per-vertex heights (first 3 vertices define the plane)
PP.facet = function (pts, hts, o) {
  const [x1, y1] = pts[0], [x2, y2] = pts[1], [x3, y3] = pts[2], h1 = hts[0], h2 = hts[1], h3 = hts[2];
  const det = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
  let a = 0, b = 0;
  if (Math.abs(det) > 1e-9) { a = ((h2 - h1) * (y3 - y1) - (h3 - h1) * (y2 - y1)) / det; b = ((x2 - x1) * (h3 - h1) - (x3 - x1) * (h2 - h1)) / det; }
  const g2 = a * a + b * b;
  let h;
  if (g2 < 1e-9) h = h1;
  else { const t0 = -h1 / g2, t1 = (1 - h1) / g2; h = { lin: [x1 + a * t0, y1 + b * t0, x1 + a * t1, y1 + b * t1, 0, 1] }; }
  return this.part(polyP(pts), Object.assign({}, o, { h }));
};
// run fn with every map clipped to `path`
PP.clip = function (path, fn) {
  if (this.off) return this;
  const all = [this.A, this.H, this.M, this.E];
  all.forEach(g => { g.save(); g.clip(path); }); fn(this); all.forEach(g => g.restore()); return this;
};
// knock emissive out along a stroke (dark bars / blades over a glowing core)
PP.occlude = function (path, w) { if (this.off) return this; const g = this.E; g.strokeStyle = '#000'; g.lineWidth = w; g.stroke(path); return this; };
PP.occludeFill = function (path) { if (this.off) return this; const g = this.E; g.fillStyle = '#000'; g.fill(path); return this; };
// gradient factories (units)
const lg = (x0, y0, x1, y1, stops) => g => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(s => gr.addColorStop(s[0], s[1])); return gr; };
const rg = (x, y, r1, stops, r0, x1, y1) => g => { const gr = g.createRadialGradient(x, y, r0 || 0, x1 == null ? x : x1, y1 == null ? y : y1, r1); stops.forEach(s => gr.addColorStop(s[0], s[1])); return gr; };
// rounded-rect as polygon points (rotatable)
function rrectPts(x, y, w, h, r, seg) {
  seg = seg || 4; const pts = [], cs = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= seg; i++) { const a = a0 + i / seg * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return pts;
}

// ================================================================ bake: maps -> compact shading inputs
// def fields: S (nominal size: the content box is k*S), k (content fraction), draw(P), hs (height range, units),
//             va/vr (volume amp/radius), sd (seam depth), eg (emissive gain), bloom [r1,w1,r2,w2] (radii in units),
//             bw (bloom gain), ao, wear, shK (shadow length)
// The baked canvas is PADDED around the nominal box so the bloom fades to exactly 0 well inside the canvas
// edge (no square halo when drawn / rotated). draw() scales by rec.pad so the on-screen size is unchanged.
// The bake is split into stages so big (hero) bakes can be spread over several frames.
// opt: { B: float buffers, retain: keep maps (rotating keys), mask: build hit-flash mask, flat: no bloom (a printed look does not use it) }
const BLOOM_DEF = [0.035, 0.60, 0.11, 0.42];
function bloomRadii(def, u) { const bl = def.bloom || BLOOM_DEF; return [Math.max(1, Math.round(bl[0] * u / 2)), Math.max(1, Math.round(bl[2] * u / 2))]; }
// canvas size for a nominal content box Sn: margin covers the visible bloom reach (+ a clean 4px ring), multiple of 4
function bakeDims(def, Sn) {
  const u = Sn * (def.k || 0.84) / 2, rr = bloomRadii(def, u);
  const reach = def.nb ? 3 : 2 * Math.min(3 * (rr[0] + rr[1]), 2.6 * Math.hypot(rr[0], rr[1])) + 5;   // nb: no emissive -> no bloom margin
  const m = Math.max(0, Math.ceil((u * (def.ext || 1) + reach - Sn / 2) / 4) * 4);
  return { S: Sn + 2 * m, u, Sn };
}
function bakeStages(def, dims, opt) {
  opt = opt || {};
  const S = dims.S;
  const C = { def, S, Sn: dims.Sn, u: dims.u, B: opt.B || pool(S), retain: !!opt.retain, wantMask: opt.mask !== false, flat: !!opt.flat };
  return [() => stagePaint(C), () => stageHeight(C), () => stageNormals(C), () => stageMaterials(C), () => stageBloom(C), () => C.M];
}
function buildMaps(def, dims, opt) { const st = bakeStages(def, dims, opt); let r; for (const f of st) r = f(); return r; }

function stagePaint(C) {
  const S = C.S, P = new Painter(S, C.u, C.def.L);
  C.def.draw(P, S);
  C.fops = P.fops;
  if (S > POOL_S) C.dropScratch = true;
  if (C.wantMask) {                       // white hit-flash silhouette = albedo coverage (native compositing)
    const mc = outCanvas(S), mg = mc.getContext('2d');
    mg.drawImage(P.A.canvas, 0, 0); mg.globalCompositeOperation = 'source-in'; mg.fillStyle = '#fff'; mg.fillRect(0, 0, S, S);
    C.mask = mc;
  }
  C.A8 = P.A.getImageData(0, 0, S, S).data; C.H8 = P.H.getImageData(0, 0, S, S).data;
  C.M8 = P.M.getImageData(0, 0, S, S).data; C.E8 = P.E.getImageData(0, 0, S, S).data;
  if (C.dropScratch) delete SCRATCH[S];
  const A32 = new Uint32Array(C.A8.buffer, C.A8.byteOffset, S * S), E32 = new Uint32Array(C.E8.buffer, C.E8.byteOffset, S * S);
  let ax0 = S, ay0 = S, ax1 = -1, ay1 = -1, ex0 = S, ey0 = S, ex1 = -1, ey1 = -1;
  for (let y = 0; y < S; y++) {
    const row = y * S;
    for (let x = 0; x < S; x++) {
      if (A32[row + x] >>> 24) { if (x < ax0) ax0 = x; if (x > ax1) ax1 = x; if (y < ay0) ay0 = y; ay1 = y; }
      if (E32[row + x] & 0xffffff) { if (x < ex0) ex0 = x; if (x > ex1) ex1 = x; if (y < ey0) ey0 = y; ey1 = y; }
    }
  }
  if (ax1 < 0) { ax0 = ay0 = 0; ax1 = ay1 = 0; }
  C.ab = [ax0, ay0, ax1, ay1]; C.eb = [ex0, ey0, ex1, ey1];
}
// bilinear sample of a half-res buffer `src` (width W2, valid rect [X0..X1]x[Y0..Y1]) at full-res pixel (x,y) of scale f
function stageHeight(C) {
  const S = C.S, u = C.u, B = C.B, A8 = C.A8, H8 = C.H8, def = C.def;
  const [ax0, ay0, ax1, ay1] = C.ab;
  const H = B.H, tmp = B.tmp, v2 = B.v2, t2 = B.t2, W2 = (S >> 1) + 1;
  // --- rounded volume: blur of the silhouette, computed at half resolution
  const rv = Math.max(1, Math.round((def.vr || 0.16) * u / 2)), mg = rv * 3 + 2;
  const X0 = Math.max(0, (ax0 >> 1) - mg), Y0 = Math.max(0, (ay0 >> 1) - mg), X1 = Math.min(W2 - 1, (ax1 >> 1) + mg), Y1 = Math.min(W2 - 1, (ay1 >> 1) + mg);
  for (let y = Y0; y <= Y1; y++) v2.fill(0, y * W2 + X0, y * W2 + X1 + 1);
  for (let y = ay0; y <= ay1; y++) { const r2 = (y >> 1) * W2; for (let x = ax0; x <= ax1; x++) { const al = A8[(y * S + x) * 4 + 3]; if (al) v2[r2 + (x >> 1)] += al * (0.25 / 255); } }
  boxBlur(v2, W2, X0, Y0, X1, Y1, rv, 3, t2);
  const hs = (def.hs || 0.34) * u / 255, va = (def.va == null ? 0.16 : def.va) * u, sd = (def.sd || 0.05) * u / 255;
  const hx0 = Math.max(0, ax0 - 3), hy0 = Math.max(0, ay0 - 3), hx1 = Math.min(S - 1, ax1 + 3), hy1 = Math.min(S - 1, ay1 + 3);
  for (let y = hy0; y <= hy1; y++) H.fill(0, y * S + hx0, y * S + hx1 + 1);
  for (let y = ay0; y <= ay1; y++) {
    let fy = (y + 0.5) * 0.5 - 0.5; if (fy < 0) fy = 0;
    const iy = fy | 0, ty = fy - iy, r0 = iy * W2, r1 = r0 + W2;
    for (let x = ax0; x <= ax1; x++) {
      const i = y * S + x; if (!A8[i * 4 + 3]) continue;
      let fx = (x + 0.5) * 0.5 - 0.5; if (fx < 0) fx = 0;
      const ix = fx | 0, tx = fx - ix;
      const v = (v2[r0 + ix] * (1 - tx) + v2[r0 + ix + 1] * tx) * (1 - ty) + (v2[r1 + ix] * (1 - tx) + v2[r1 + ix + 1] * tx) * ty;
      let t = (v - 0.5) * 2.2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      H[i] = H8[i * 4] * hs + Math.sqrt(t * (2 - t)) * va - H8[i * 4 + 1] * sd;
    }
  }
  applyFops(H, S, u, C.fops);
  C.hb = [hx0, hy0, hx1, hy1];
  boxBlur(H, S, hx0, hy0, hx1, hy1, Math.max(1, Math.round(C.Sn / 200)), 1, tmp);
  for (let y = hy0; y <= hy1; y++) for (let x = hx0; x <= hx1; x++) { const i = y * S + x; if (!A8[i * 4 + 3]) H[i] = 0; }
}
function stageNormals(C) {
  const S = C.S, H = C.B.H, A8 = C.A8;
  const [ax0, ay0, ax1, ay1] = C.ab;
  const cm = C.cm = C.retain ? compactArrays(S) : compactArrays(S, C.B), n = cm.n;
  for (let y = ay0; y <= ay1; y++) for (let x = ax0; x <= ax1; x++) {
    const i = y * S + x;
    if (!A8[i * 4 + 3]) continue;
    const xm = x > 0 ? -1 : 0, xp = x < S - 1 ? 1 : 0, ym = y > 0 ? -S : 0, yp = y < S - 1 ? S : 0;
    const gx = (H[i + ym + xp] + 2 * H[i + xp] + H[i + yp + xp]) - (H[i + ym + xm] + 2 * H[i + xm] + H[i + yp + xm]);
    const gy = (H[i + yp + xm] + 2 * H[i + yp] + H[i + yp + xp]) - (H[i + ym + xm] + 2 * H[i + ym] + H[i + ym + xp]);
    const nx = -gx * 0.125, ny = -gy * 0.125, l = 127 / Math.sqrt(nx * nx + ny * ny + 1);
    n[i * 3] = nx * l; n[i * 3 + 1] = ny * l; n[i * 3 + 2] = l;
  }
}
function stageMaterials(C) {
  const S = C.S, u = C.u, B = C.B, H = B.H, A8 = C.A8, H8 = C.H8, M8 = C.M8, def = C.def;
  const [ax0, ay0, ax1, ay1] = C.ab, [hx0, hy0, hx1, hy1] = C.hb;
  // --- cavity reference: blurred height at half resolution
  const b2 = B.b2, t2 = B.t2, W2 = (S >> 1) + 1;
  const ra = Math.max(1, Math.round(0.07 * u / 2)), mg = ra * 2 + 2;
  const X0 = Math.max(0, (hx0 >> 1) - mg), Y0 = Math.max(0, (hy0 >> 1) - mg), X1 = Math.min(W2 - 1, (hx1 >> 1) + mg), Y1 = Math.min(W2 - 1, (hy1 >> 1) + mg);
  for (let y = Y0; y <= Y1; y++) b2.fill(0, y * W2 + X0, y * W2 + X1 + 1);
  for (let y = hy0; y <= hy1; y++) { const r2 = (y >> 1) * W2, r = y * S; for (let x = hx0; x <= hx1; x++) b2[r2 + (x >> 1)] += H[r + x] * 0.25; }
  boxBlur(b2, W2, X0, Y0, X1, Y1, ra, 2, t2);
  const aoK = (def.ao == null ? 2.6 : def.ao) / u, wearK = (def.wear == null ? 1.6 : def.wear) / u;
  const cm = C.cm, a = cm.a, kd = cm.kd, f0 = cm.f0, ro = cm.ro, cc = cm.cc, Hk = cm.H;
  let hmax = 0;
  for (let y = ay0; y <= ay1; y++) {
    let fy = (y + 0.5) * 0.5 - 0.5; if (fy < 0) fy = 0;
    const iy = fy | 0, ty = fy - iy, r0 = iy * W2, r1 = r0 + W2;
    for (let x = ax0; x <= ax1; x++) {
      const i = y * S + x, o = i * 4, al = A8[o + 3];
      if (!al) continue;
      let fx = (x + 0.5) * 0.5 - 0.5; if (fx < 0) fx = 0;
      const ix = fx | 0, tx = fx - ix;
      const hb = (b2[r0 + ix] * (1 - tx) + b2[r0 + ix + 1] * tx) * (1 - ty) + (b2[r1 + ix] * (1 - tx) + b2[r1 + ix + 1] * tx) * ty;
      const h = H[i]; a[i] = al; Hk[i] = h; if (h > hmax) hmax = h;
      const q = H8[o + 1] * (1 / 255), cav = hb - h;
      const ao = (cav > 0 ? 1 / (1 + cav * aoK) : 1) * (1 - 0.62 * q);
      const met = M8[o] * (1 / 255), wm = cav < 0 ? Math.min(0.35, -cav * wearK) * met * 0.6 : 0;
      ro[i] = M8[o + 1]; cc[i] = M8[o + 2] * (1 - q);
      const dm = (1 - met) * ao * 65535, sm = Math.sqrt(ao) * (1 - 0.5 * q) * 65535;
      let alb = SRGB2LIN[A8[o]]; alb += (1 - alb) * wm; kd[i * 3] = alb * dm; f0[i * 3] = (0.04 + (alb - 0.04) * met) * sm;
      alb = SRGB2LIN[A8[o + 1]]; alb += (1 - alb) * wm; kd[i * 3 + 1] = alb * dm; f0[i * 3 + 1] = (0.04 + (alb - 0.04) * met) * sm;
      alb = SRGB2LIN[A8[o + 2]]; alb += (1 - alb) * wm; kd[i * 3 + 2] = alb * dm; f0[i * 3 + 2] = (0.04 + (alb - 0.04) * met) * sm;
    }
  }
  C.hmax = hmax;
}
// emissive: sharp full-res term (shaded in, tonemapped) + bloom baked into a HALF-res canvas that is
// composited natively ('lighter', bilinear 2x) on every frame — cheap and identical for all rotations.
// Bloom = two cascaded 3-pass box blurs (~gaussian, round falloff), shown in display space with a small
// floor subtracted (the far tails end cleanly instead of leaving a faint tinted square) and a safety window
// that forces exactly 0 alpha in a ring along the canvas border.
function stageBloom(C) {
  const S = C.S, u = C.u, B = C.B, E8 = C.E8, def = C.def;
  const [ax0, ay0, ax1, ay1] = C.ab, [ex0, ey0, ex1, ey1] = C.eb, cm = C.cm, glow = cm.glow;
  let bloomC = null, gx0 = ax0, gy0 = ay0, gx1 = ax1, gy1 = ay1;
  if (ex1 >= 0) {
    const eg = def.eg || 1.7, bl = def.bloom || BLOOM_DEF;
    const hS = S >> 1, W2 = hS + 1, q1 = B.q1, q2 = B.q2, qt = B.qt;
    const rr = bloomRadii(def, u), r1 = rr[0], r2 = rr[1];
    const m2 = 3 * (r1 + r2) + 2;
    const X0 = Math.max(0, (ex0 >> 1) - m2), Y0 = Math.max(0, (ey0 >> 1) - m2), X1 = Math.min(hS - 1, (ex1 >> 1) + m2), Y1 = Math.min(hS - 1, (ey1 >> 1) + m2);
    for (let y = Y0; y <= Y1; y++) q1.fill(0, (y * W2 + X0) * 3, (y * W2 + X1) * 3 + 3);
    for (let y = ey0; y <= ey1; y++) {
      const r4 = (y >> 1) * W2;
      for (let x = ex0; x <= ex1; x++) {
        const o = (y * S + x) * 4; if (!(E8[o] | E8[o + 1] | E8[o + 2])) continue;
        const j = (y * S + x) * 3;
        const r = SRGB2LIN[E8[o]] * eg, g = SRGB2LIN[E8[o + 1]] * eg, b = SRGB2LIN[E8[o + 2]] * eg;
        glow[j] = r > 15.9 ? 65535 : r * 4096; glow[j + 1] = g > 15.9 ? 65535 : g * 4096; glow[j + 2] = b > 15.9 ? 65535 : b * 4096;
        const hj = (r4 + (x >> 1)) * 3; q1[hj] += r * 0.25; q1[hj + 1] += g * 0.25; q1[hj + 2] += b * 0.25;
      }
    }
    if (ex0 < gx0) gx0 = ex0; if (ey0 < gy0) gy0 = ey0; if (ex1 > gx1) gx1 = ex1; if (ey1 > gy1) gy1 = ey1;
    if (!C.flat) {
    boxBlur3(q1, W2, X0, Y0, X1, Y1, r1, 3, qt);
    for (let y = Y0; y <= Y1; y++) { const j0 = (y * W2 + X0) * 3, j1 = (y * W2 + X1) * 3 + 3; for (let j = j0; j < j1; j++) q2[j] = q1[j]; }
    boxBlur3(q2, W2, X0, Y0, X1, Y1, r2, 3, qt);
    const w1 = bl[1], w2 = bl[3], bw = def.bw == null ? 0.85 : def.bw;
    const FL = 0.035, FK = 1 / (1 - FL), EDGE = 2, RAMP = Math.max(3, hS * 0.06);
    const bc = newCanvas(hS), bg = bc.getContext('2d'), bi = bg.createImageData(hS, hS), bd = bi.data; let lx0 = hS, ly0 = hS, lx1 = -1, ly1 = -1;
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const j = (y * W2 + x) * 3;
      const v0 = Math.sqrt(q1[j] * w1 + q2[j] * w2) * bw, v1 = Math.sqrt(q1[j + 1] * w1 + q2[j + 1] * w2) * bw, v2 = Math.sqrt(q1[j + 2] * w1 + q2[j + 2] * w2) * bw;
      const m = v0 > v1 ? (v0 > v2 ? v0 : v2) : (v1 > v2 ? v1 : v2);
      if (m <= FL + 0.004) continue;
      let k = (m - FL) * FK / m;                       // hue-preserving floor subtraction
      const e = Math.min(x, y, hS - 1 - x, hS - 1 - y) - EDGE;
      if (e <= 0) continue;
      if (e < RAMP) { const w = e / RAMP; k *= w * w * (3 - 2 * w); }
      const mk = m * k; if (mk < 0.004) continue;
      const al = mk > 1 ? 1 : mk, inv = 255 * k / al, o = (y * hS + x) * 4;
      bd[o] = v0 * inv; bd[o + 1] = v1 * inv; bd[o + 2] = v2 * inv; bd[o + 3] = al * 255;
      if (al > 0.0117) { if (x < lx0) lx0 = x; if (x > lx1) lx1 = x; if (y < ly0) ly0 = y; if (y > ly1) ly1 = y; }     // 3 of 255: nobody sees where it ends, and a layer's picture gets 40% smaller
    }
    bg.putImageData(bi, 0, 0);
    bloomC = bc; canvasBytes += hS * hS * 4; if (lx1 >= 0) C.lb = [lx0 * 2, ly0 * 2, lx1 * 2 + 1, ly1 * 2 + 1];      // lb: the reach of the light
    }
  }
  C.M = { S, Sn: C.Sn, u, ab: C.ab, a: cm.a, n: cm.n, kd: cm.kd, f0: cm.f0, ro: cm.ro, cc: cm.cc, H: cm.H, hmax: C.hmax, glow, bloomC, lb: C.lb, mask: C.mask,
          bb: [gx0, gy0, gx1, gy1], shK: def.shK == null ? 1 : def.shK };
  C.A8 = C.H8 = C.M8 = C.E8 = null;
}

// ================================================================ shade one frame (light given in body frame)
function shadeInto(M, L, img, ya, yb) {
  const S = M.S, d = img.data, a = M.a, n = M.n, kdA = M.kd, f0A = M.f0, roA = M.ro, ccA = M.cc, H = M.H, glow = M.glow;
  const [kx, ky, kz] = L.k, [fx, fy, fz] = L.f, [rx, ry, rz] = L.r, [vx, vy, vz] = L.v;
  const kc0 = RIG.keyC[0] * RIG.keyI, kc1 = RIG.keyC[1] * RIG.keyI, kc2 = RIG.keyC[2] * RIG.keyI;
  const fc0 = RIG.fillC[0] * RIG.fillI, fc1 = RIG.fillC[1] * RIG.fillI, fc2 = RIG.fillC[2] * RIG.fillI;
  const rc0 = RIG.rimC[0] * RIG.rimI, rc1 = RIG.rimC[1] * RIG.rimI, rc2 = RIG.rimC[2] * RIG.rimI;
  const am0 = RIG.amb[0], am1 = RIG.amb[1], am2 = RIG.amb[2];
  const z0 = RIG.zen[0], z1 = RIG.zen[1], z2 = RIG.zen[2], h0c = RIG.hor[0], h1c = RIG.hor[1], h2c = RIG.hor[2];
  const n0 = RIG.nad[0], n1 = RIG.nad[1], n2 = RIG.nad[2];
  const ek0 = RIG.envK[0], ek1 = RIG.envK[1], ek2 = RIG.envK[2], ef0 = RIG.envF[0], ef1 = RIG.envF[1], ef2 = RIG.envF[2];
  const LT = lobeLUT(M.Sn || S), LOBE_M = LT.M, LOBE_N = LT.N, FRES_K = LT.F, ccM = LT.ccM, ccN = LT.ccN, SOFT = RIG.soft;
  // height-field shadow march toward the key light
  const lxy = Math.hypot(kx, ky) || 1e-6, sdx = kx / lxy, sdy = ky / lxy;
  const slope = Math.max(0.25, kz / lxy) * 1.35 / (M.shK || 1), hmax = M.hmax, pen = 0.30;
  const bx0 = M.bb[0], bx1 = M.bb[2], by0 = Math.max(M.bb[1], ya == null ? 0 : ya), by1 = Math.min(M.bb[3], yb == null ? 1e9 : yb);
  const tm = v => v <= 0.72 ? v : 1 - 0.28 * Math.exp(-(v - 0.72) / 0.28);
  for (let y = by0; y <= by1; y++) {
    for (let x = bx0; x <= bx1; x++) {
      const i = y * S + x, o = i * 4, al = a[i];
      const g0 = glow[i * 3] * (1 / 4096), g1 = glow[i * 3 + 1] * (1 / 4096), g2 = glow[i * 3 + 2] * (1 / 4096);
      if (!al) {
        const gm = g0 > g1 ? (g0 > g2 ? g0 : g2) : (g1 > g2 ? g1 : g2);
        if (gm < 0.004) continue;
        const ga = gm > 1 ? 1 : gm, inv = 1 / ga;
        d[o] = Math.sqrt(tm(g0 * inv)) * 255; d[o + 1] = Math.sqrt(tm(g1 * inv)) * 255; d[o + 2] = Math.sqrt(tm(g2 * inv)) * 255;
        d[o + 3] = ga * 255;
        continue;
      }
      const nx = n[i * 3] * (1 / 127), ny = n[i * 3 + 1] * (1 / 127), nz = n[i * 3 + 2] * (1 / 127);
      // --- soft self-shadow
      let sh = 1;
      const hh = H[i];
      if (hh < hmax - 0.5) {
        let dist = 1.5;
        for (let s = 0; s < 14; s++) {
          const sx = (x + sdx * dist) | 0, sy = (y + sdy * dist) | 0;
          if (sx < 0 || sy < 0 || sx >= S || sy >= S) break;
          const ray = hh + slope * dist;
          if (ray >= hmax) break;
          const df = H[sy * S + sx] - ray;
          if (df > 0) { const oc = df / (pen * dist + 0.6); if (oc >= 1) { sh = 0; break; } const v = 1 - oc; if (v < sh) sh = v; }
          dist += 1 + dist * 0.35;
        }
      }
      const ndl = nx * kx + ny * ky + nz * kz, dk = ndl > 0 ? ndl * sh : 0;
      const ndf = nx * fx + ny * fy + nz * fz, dfl = ndf > 0 ? ndf : 0;
      const ndv = nx * vx + ny * vy + nz * vz, nv = ndv > 0 ? ndv : 0;
      const qx = 2 * ndv * nx - vx, qy = 2 * ndv * ny - vy, qz = 2 * ndv * nz - vz;
      const rk = qx * kx + qy * ky + qz * kz, rf = qx * fx + qy * fy + qz * fz, rv = qx * vx + qy * vy + qz * vz;
      const ri = roA[i];
      let sk = 0, lk = 0, pk = 0;
      if (rk > 0) {
        sk = rk * Math.sqrt(rk) * SOFT;                                   // broad softbox
        pk = rk; for (let q = LOBE_M[ri]; q > 0; q--) pk *= pk;           // sun lobe rk^(2^m)
        lk = (pk * LOBE_N[ri] + sk) * sh;
      }
      const lf = rf > 0 ? rf * rf * 0.9 : 0;
      let s0, s1, s2;
      if (rv >= 0) { s0 = h0c + (z0 - h0c) * rv; s1 = h1c + (z1 - h1c) * rv; s2 = h2c + (z2 - h2c) * rv; }
      else { const t = -rv; s0 = h0c + (n0 - h0c) * t; s1 = h1c + (n1 - h1c) * t; s2 = h2c + (n2 - h2c) * t; }
      const fr = 1 - nv, fr2 = fr * fr, fres = fr2 * fr2 * fr * FRES_K[ri];
      const nr = nx * rx + ny * ry + nz * rz, rim = nr > 0 ? nr * nr : 0;
      const lit0 = am0 + kc0 * dk + fc0 * dfl, lit1 = am1 + kc1 * dk + fc1 * dfl, lit2 = am2 + kc2 * dk + fc2 * dfl;
      let kd = kdA[i * 3] * (1 / 65535), f = f0A[i * 3] * (1 / 65535);
      let c0 = kd * lit0 + (s0 + ek0 * lk + ef0 * lf) * (f + (1 - f) * fres) + rc0 * rim * (0.18 + kd + f);
      kd = kdA[i * 3 + 1] * (1 / 65535); f = f0A[i * 3 + 1] * (1 / 65535);
      let c1 = kd * lit1 + (s1 + ek1 * lk + ef1 * lf) * (f + (1 - f) * fres) + rc1 * rim * (0.18 + kd + f);
      kd = kdA[i * 3 + 2] * (1 / 65535); f = f0A[i * 3 + 2] * (1 / 65535);
      let c2 = kd * lit2 + (s2 + ek2 * lk + ef2 * lf) * (f + (1 - f) * fres) + rc2 * rim * (0.18 + kd + f);
      const cc = ccA[i];
      if (cc) {   // clear-coat: sharp dielectric layer (paint, chitin, lenses, glass)
        let pc = rk > 0 ? rk : 0; for (let q = ccM; q > 0; q--) pc *= pc;
        const lc = (pc * ccN + sk) * sh, fc = (0.04 + 0.96 * fr2 * fr2 * fr) * cc * (1 / 255);
        c0 += (s0 + ek0 * lc + ef0 * lf) * fc; c1 += (s1 + ek1 * lc + ef1 * lf) * fc; c2 += (s2 + ek2 * lc + ef2 * lf) * fc;
      }
      // composite: premultiplied surface + glow
      const af = al * (1 / 255);
      let p0 = c0 * af + g0, p1 = c1 * af + g1, p2 = c2 * af + g2;
      let ao = af;
      if (af < 1) { const gm = g0 > g1 ? (g0 > g2 ? g0 : g2) : (g1 > g2 ? g1 : g2); ao = af + (1 - af) * (gm > 1 ? 1 : gm); }
      const inv = 1 / ao;
      d[o] = Math.sqrt(tm(p0 * inv)) * 255; d[o + 1] = Math.sqrt(tm(p1 * inv)) * 255; d[o + 2] = Math.sqrt(tm(p2 * inv)) * 255;
      d[o + 3] = ao * 255;
    }
  }
}
function renderFrame(M, th, ph) { const img = frameImage(M.S); shadeInto(M, lightSet(th, ph), img); return framePut(M, img); }
function framePut(M, img) {
  const c = outCanvas(M.S), g = c.getContext('2d');
  g.putImageData(img, 0, 0);
  if (M.bloomC) { g.globalCompositeOperation = 'lighter'; g.drawImage(M.bloomC, 0, 0, M.S, M.S); g.globalCompositeOperation = 'source-over'; }
  return c;
}

// ================================================================ palette
const NOVA = { amber: '#ff9a3c', core: '#fff1d6', glass: '#5fe3ff' };
// gunmetal hull albedo shades (lighting supplies the highs/lows)
const HULL = { a: '#939eb1', b: '#808b9e', c: '#6d788b', d: '#4d5668', e: '#2b313d', f: '#171b23' };

// ---- shared Nova Fleet pieces
function canopy(P, x, y, rx, ry, frame) {
  P.part(ellP(x, y, rx + frame, ry + frame), { c: HULL.e, m: MAT.dark, h: { max: 0.34 } });
  P.part(ellP(x, y, rx, ry), { c: '#0a2430', m: MAT.lens, h: { max: 0.34 } });
  P.dome(x, y, rx, ry, Math.min(rx, ry) * 1.1, 0, 0.5);
  P.glow(ellP(x, y + ry * 0.12, rx * 0.84, ry * 0.84), lg(x, y - ry, x, y + ry, [[0, 'rgba(0,0,0,0)'], [0.5, 'rgba(30,120,160,0.5)'], [1, 'rgba(95,227,255,1)']]), 0.6);
}
function nozzle(P, x, y, r, hot) {
  P.part(circP(x, y, r * 1.25), { c: HULL.e, m: MAT.nozzle, h: { max: 0.30 } });
  P.part(circP(x, y, r), { c: '#2a1a12', m: MAT.dark });
  P.recess(circP(x, y, r * 0.86), 0.9);
  P.hot(x, y, r * (hot || 1.9), NOZ_OVR || NOVA.amber, NOZ_OVR ? '#f6fbff' : NOVA.core, 1);
  P.part(circP(x, y, r * 0.62), { e: NOZ_OVR ? '#f6fbff' : NOVA.core });
}
const runLight = (P, x, y, col, r) => P.hot(x, y, r || 0.045, col, '#f4fdff', 0.9);

// ---- shared xeno pieces
// glowing vein that sits IN a groove of the shell
function vein(P, pts, hue, w, smooth, alpha) {
  const path = smooth ? smoothP(pts, false) : lineP(pts);
  P.seam(path, w * 1.9, 0.75);
  P.stroke(path, '#0c070b', w * 1.5, MAT.dark);
  P.glowStroke(path, hue, w, alpha == null ? 1 : alpha);
  return path;
}
// glowing eye: dark socket + emissive iris + glassy dome (glint)
function eye(P, x, y, rx, ry, hue, core, rot, hotA) {
  P.part(ellP(x, y, rx * 1.35, ry * 1.35, rot), { c: '#0b0609', m: MAT.dark });
  P.part(ellP(x, y, rx, ry, rot), { c: '#140a12', m: MAT.lens, e: hue });
  P.hot(x, y, Math.max(rx, ry) * 0.75, hue, core, hotA == null ? 0.8 : hotA);
  P.dome(x, y, rx, ry, Math.min(rx, ry) * 0.7, rot || 0, 0.5);
}

// ===== PHASE 3 · B: paints =====
// Ship accents read accOr(default). withAcc(hex, fn) overrides the accent while fn bakes a painted key; paintKey(baseKey,
// paintId, hex) lazily registers the DEFS / REC / cache entry '<baseKey>@<paintId>' cloned from the base def with its draw
// wrapped. Painted keys are deferred keys: baked on first draw (or by prewarm / drawHero) and released like any ship.
// Phase 4 · B (4.5): noz = the nozzle colour of a Flight Log trail (then hex may be null: the ship's own accent).
let ACC_OVR = null, NOZ_OVR = null;
function accOr(hex) { return ACC_OVR || hex; }
function withAcc(hex, fn) { const prev = ACC_OVR; ACC_OVR = hex; try { return fn(); } finally { ACC_OVR = prev; } }
function paintKey(baseKey, paintId, hex, noz) {
  const key = baseKey + '@' + paintId;
  if (REC[key]) return key;
  const base = DEFS[baseKey];
  if (!base || !base.draw || !(noz && hex == null) && !/^#[0-9a-f]{6}$/i.test(hex || '')) return baseKey;
  const def = DEFS[key] = Object.assign({}, base, { draw: (P, S) => { NOZ_OVR = noz || null; try { return withAcc(hex, () => base.draw(P, S)); } finally { NOZ_OVR = null; } } });
  DEFER[key] = 1;
  REC[key] = { key, def, S: 0, pad: 1, base: null, M: null, mask: null, shadowC: null, frames: null, sym: def.rot ? (def.rot.sym || 1) : 1 };
  Object.defineProperty(cache, key, { get: () => bakeKey(key).base, enumerable: true, configurable: true });
  return key;
}
// ===== end PHASE 3 · B: paints =====

// ================================================================ PLAYER SHIPS (Nova Fleet, gunmetal + livery)
// ---- 1) Vanguard — balanced interceptor, swept wings, ice-cyan livery
function drawVanguard(P) {
  const ACC = accOr('#5fe3ff');
  P.part(bothP([[0.18, 0.50], [0.46, 0.70], [0.47, 0.80], [0.20, 0.78]]), { c: HULL.c, m: MAT.gun, h: { lin: [0.2, 0, 0.47, 0, 0.18, 0.07] }, seam: 0.016 });
  const wing = [[0.14, -0.22], [0.80, 0.34], [0.93, 0.42], [0.93, 0.56], [0.22, 0.56]];
  P.part(bothP(wing), { c: HULL.b, m: MAT.gun, h: { lin: [0.14, 0, 0.93, 0, 0.30, 0.06] }, seam: 0.018 });
  P.part(bothP([[0.30, 0.42], [0.86, 0.47], [0.93, 0.56], [0.30, 0.56]]), { c: HULL.c, m: MAT.gun, h: { lin: [0.30, 0, 0.93, 0, 0.22, 0.04] } });
  P.seam(bothLine([[0.30, 0.42], [0.86, 0.47]]), 0.016);
  P.part(bothP([[0.42, 0.02], [0.66, 0.22], [0.66, 0.40], [0.42, 0.40]]), { c: '#768194' });
  P.seam(bothP([[0.42, 0.02], [0.66, 0.22], [0.66, 0.40], [0.42, 0.40]]), 0.014);
  P.part(bothP([[0.24, -0.10], [0.80, 0.34], [0.83, 0.38], [0.25, -0.03]]), { c: ACC, m: MAT.paint });
  P.part(bothP([[0.88, 0.28], [0.95, 0.33], [0.96, 0.64], [0.89, 0.64]]), { c: HULL.a, m: MAT.ti, h: 0.24, seam: 0.014 });
  P.part(bothP([[0.89, 0.28], [0.95, 0.32], [0.95, 0.38], [0.89, 0.38]]), { c: ACC, m: MAT.paint });
  runLight(P, 0.92, 0.62, ACC); runLight(P, -0.92, 0.62, ACC);
  for (const sx of [-1, 1]) {
    const x0 = sx * 0.07, x1 = sx * 0.28;
    P.part(rrectP(Math.min(x0, x1), 0.06, 0.21, 0.76, 0.07), { c: HULL.b, m: MAT.gun, h: { tube: [x0, 0, x1, 0, 0.18, 0.40] }, seam: 0.016 });
    P.part(rrectP(sx > 0 ? 0.10 : -0.25, 0.04, 0.15, 0.12, 0.03), { c: HULL.f, m: MAT.dark, h: 0.24 });
    P.recess(rrectP(sx > 0 ? 0.115 : -0.235, 0.05, 0.12, 0.08, 0.02), 0.9);
    P.seam(lineP([[sx * 0.09, 0.36], [sx * 0.27, 0.36]]), 0.014);
    P.seam(lineP([[sx * 0.09, 0.62], [sx * 0.27, 0.62]]), 0.014);
  }
  const fus = [[0, -1.0], [0.045, -0.90], [0.085, -0.70], [0.125, -0.44], [0.145, -0.16], [0.15, 0.20], [0.13, 0.52], [0.08, 0.70]];
  P.part(symP(fus), { c: HULL.a, m: MAT.ti, h: { tube: [-0.15, 0, 0.15, 0, 0.24, 0.50] }, seam: 0.018 });
  P.part(symP([[0, -1.0], [0.045, -0.90], [0.062, -0.82], [0, -0.82]]), { c: HULL.e, m: MAT.dark });
  P.seam(lineP([[-0.07, -0.82], [0.07, -0.82]]), 0.016);
  P.seam(lineP([[-0.14, 0.02], [0.14, 0.02]]), 0.016);
  P.seam(lineP([[-0.14, 0.34], [0.14, 0.34]]), 0.016);
  P.seam(bothLine([[0.075, 0.02], [0.075, 0.34]]), 0.012);
  P.part(bothP([[0.0, -0.70], [0.085, -0.60], [0.09, -0.54], [0.0, -0.63]]), { c: ACC, m: MAT.paint });
  P.part(symP([[0, 0.38], [0.02, 0.40], [0.02, 0.62], [0, 0.64]]), { c: ACC, m: MAT.paint });
  canopy(P, 0, -0.40, 0.068, 0.19, 0.028);
  P.rivets([[-0.10, 0.10], [0.10, 0.10], [-0.10, 0.26], [0.10, 0.26], [-0.075, -0.6], [0.075, -0.6]], 0.012, 0.012);
  nozzle(P, -0.175, 0.84, 0.085); nozzle(P, 0.175, 0.84, 0.085);
}

// ---- 2) Reaper — glass cannon: needle fuselage, forward-swept scythe blades, crimson livery
function drawReaper(P) {
  const ACC = accOr('#ff3b5c');
  // scythe blades (root aft, tips sweep forward)
  const blade = [[0.10, 0.66], [0.40, 0.62], [0.72, 0.42], [0.90, 0.06], [0.97, -0.46], [0.84, -0.20], [0.66, 0.04], [0.40, 0.20], [0.10, 0.22]];
  P.part(smoothP(blade), { c: HULL.b, m: MAT.gun, h: { lin: [0.10, 0.4, 0.97, -0.46, 0.30, 0.05] }, seam: 0.018 });
  P.part(smoothP(mirX(blade)), { c: HULL.b, m: MAT.gun, h: { lin: [-0.10, 0.4, -0.97, -0.46, 0.30, 0.05] }, seam: 0.018 });
  // crimson cutting edge (inner concave edge)
  const edge = [[0.97, -0.46], [0.84, -0.20], [0.66, 0.04], [0.40, 0.20], [0.20, 0.26], [0.22, 0.32], [0.44, 0.27], [0.70, 0.11], [0.88, -0.14]];
  P.part(smoothP(edge), { c: ACC, m: MAT.paint });
  P.part(smoothP(mirX(edge)), { c: ACC, m: MAT.paint });
  P.seam(bothLine([[0.30, 0.56], [0.52, 0.30]]), 0.014); P.seam(bothLine([[0.52, 0.50], [0.74, 0.18]]), 0.014);
  P.part(bothP([[0.50, 0.34], [0.62, 0.30], [0.60, 0.44], [0.48, 0.48]]), { c: HULL.d, m: MAT.gun, h: 0.20, seam: 0.012 });   // hardpoint
  // canards
  P.part(bothP([[0.06, -0.46], [0.28, -0.60], [0.30, -0.54], [0.07, -0.36]]), { c: HULL.c, m: MAT.gun, h: { lin: [0.06, 0, 0.3, 0, 0.24, 0.08] }, seam: 0.012 });
  // wing-root boosters
  for (const sx of [-1, 1]) P.part(rrectP(sx * 0.17 - 0.06, 0.30, 0.12, 0.40, 0.05), { c: HULL.c, m: MAT.gun, h: { tube: [sx * 0.11, 0, sx * 0.23, 0, 0.18, 0.36] }, seam: 0.012 });
  // needle fuselage
  const fus = [[0, -1.0], [0.035, -0.86], [0.07, -0.62], [0.10, -0.30], [0.12, 0.10], [0.125, 0.50], [0.11, 0.72], [0.07, 0.80]];
  P.part(symP(fus), { c: HULL.a, m: MAT.ti, h: { tube: [-0.125, 0, 0.125, 0, 0.26, 0.54] }, seam: 0.018 });
  P.part(symP([[0, -1.0], [0.035, -0.86], [0.045, -0.80], [0, -0.80]]), { c: ACC, m: MAT.paint });
  P.part(symP([[0, -0.20], [0.03, -0.16], [0.03, 0.62], [0, 0.66]]), { c: ACC, m: MAT.paint });    // spine stripe
  for (const y of [-0.62, 0.06, 0.40]) P.seam(lineP([[-0.12, y], [0.12, y]]), 0.014);
  canopy(P, 0, -0.48, 0.052, 0.15, 0.024);
  nozzle(P, 0, 0.86, 0.105, 2.0);
  nozzle(P, -0.17, 0.72, 0.05, 1.7); nozzle(P, 0.17, 0.72, 0.05, 1.7);
}

// ---- 3) Bastion — fortress: armoured brick hull, side pods with turrets, amber hazard livery
function drawBastion(P) {
  const ACC = accOr('#ffb03a');
  // side pods + pylons
  for (const sx of [-1, 1]) {
    P.part(rrectP(sx * 0.62 - 0.08, -0.12, 0.16, 0.38, 0.04), { c: HULL.d, m: MAT.gun, h: 0.16, seam: 0.012 });
    const px = sx * 0.76;
    P.part(rrectP(px - 0.16, -0.64, 0.32, 1.40, 0.15), { c: HULL.b, m: MAT.gun, h: { tube: [px - 0.16, 0, px + 0.16, 0, 0.20, 0.48] }, seam: 0.016 });
    P.seam(lineP([[px - 0.15, -0.06], [px + 0.15, -0.06]]), 0.014); P.seam(lineP([[px - 0.15, 0.40], [px + 0.15, 0.40]]), 0.014);
    P.part(rrectP(px - 0.16, 0.10, 0.32, 0.08, 0.02), { c: ACC, m: MAT.paint });
    // turret: twin barrels + dome
    P.part(rrectP(px - 0.075, -0.94, 0.045, 0.42, 0.02), { c: HULL.e, m: MAT.dark, h: { tube: [px - 0.075, 0, px - 0.03, 0, 0.40, 0.58] } });
    P.part(rrectP(px + 0.03, -0.94, 0.045, 0.42, 0.02), { c: HULL.e, m: MAT.dark, h: { tube: [px + 0.03, 0, px + 0.075, 0, 0.40, 0.58] } });
    P.part(circP(px, -0.40, 0.14), { c: HULL.a, m: MAT.ti, h: { max: 0.50 }, seam: 0.014 });
    P.dome(px, -0.40, 0.14, 0.14, 0.10);
    P.part(rrectP(px - 0.06, -0.47, 0.12, 0.035, 0.015), { c: '#0a2430', m: MAT.lens, e: '#2a90b0' });
    nozzle(P, px, 0.80, 0.075, 1.8);
  }
  // main hull
  const hull = [[0.26, -0.84], [0.48, -0.66], [0.54, -0.30], [0.56, 0.56], [0.42, 0.82]];
  P.part(symP(hull), { c: HULL.b, m: MAT.gun, h: { tube: [-0.56, 0, 0.56, 0, 0.30, 0.52] }, seam: 0.018 });
  // glacis plate with hazard stripes
  const glacis = symP([[0.22, -0.82], [0.42, -0.66], [0.40, -0.48], [0.0, -0.52]]);
  P.part(glacis, { c: HULL.a, m: MAT.ti, h: { lin: [0, -0.84, 0, -0.5, 0.48, 0.62] }, seam: 0.016 });
  P.clip(glacis, Q => { for (let i = -6; i <= 6; i++) { const x = i * 0.12; Q.part(polyP([[x, -0.86], [x + 0.06, -0.86], [x + 0.18, -0.46], [x + 0.12, -0.46]]), { c: ACC, m: MAT.paint }); } });
  // armour plates
  P.part(bothP([[0.08, -0.40], [0.44, -0.40], [0.46, 0.30], [0.08, 0.30]]), { c: HULL.a, m: MAT.ti, h: 0.60, seam: 0.018 });
  P.part(bothP([[0.08, 0.36], [0.46, 0.36], [0.44, 0.62], [0.08, 0.62]]), { c: HULL.c, m: MAT.gun, h: 0.56, seam: 0.018 });
  for (const sx of [-1, 1]) for (let j = 0; j < 4; j++) P.seam(lineP([[sx * 0.14, 0.42 + j * 0.05], [sx * 0.40, 0.42 + j * 0.05]]), 0.012, 0.8);
  P.part(symP([[0, -0.44], [0.05, -0.40], [0.05, 0.62], [0, 0.66]]), { c: HULL.d, m: MAT.dark, h: 0.52 });
  P.rivets([[0.12, -0.34], [0.40, -0.34], [0.12, 0.24], [0.40, 0.24], [-0.12, -0.34], [-0.40, -0.34], [-0.12, 0.24], [-0.40, 0.24]], 0.016, 0.016);
  // armoured cockpit visor
  P.part(rrectP(-0.24, -0.50, 0.48, 0.10, 0.04), { c: HULL.e, m: MAT.dark, h: 0.62 });
  P.part(rrectP(-0.20, -0.485, 0.40, 0.06, 0.025), { c: '#0a2430', m: MAT.lens, h: 0.66, e: lg(0, -0.49, 0, -0.42, [[0, '#0a3040'], [1, '#3ab8d8']]) });
  runLight(P, 0.50, -0.62, ACC, 0.04); runLight(P, -0.50, -0.62, ACC, 0.04);
  nozzle(P, -0.20, 0.86, 0.08, 1.8); nozzle(P, 0.20, 0.86, 0.08, 1.8);
}

// ---- 4) Specter — stealth flying wing, sharp facets, emerald livery
function drawSpecter(P) {
  const ACC = accOr('#3dffa8'), G1 = '#5d6676', G2 = '#4f5868', G3 = '#434b5a', M = [0.45, 0.52, 0.10];
  const N = [0, -0.92], R1 = [0, 0.06], R2 = [0, 0.58], S1 = [0.26, -0.08], S2 = [0.28, 0.40], T = [0.99, 0.38],
        E1 = [0.86, 0.52], E2 = [0.62, 0.38], E3 = [0.44, 0.58], E4 = [0.22, 0.44];
  const hN = 0.36, hR1 = 0.56, hR2 = 0.36, hS1 = 0.34, hS2 = 0.28, hT = 0.04, hE = 0.10;
  for (const sx of [1, -1]) {
    const m = q => [q[0] * sx, q[1]];
    P.facet([N, R1, S1].map(m), [hN, hR1, hS1], { c: G1, m: M, seam: 0.012, seamD: 0.6 });
    P.facet([R1, R2, S2].map(m), [hR1, hR2, hS2], { c: G2, m: M, seam: 0.012, seamD: 0.6 });
    P.facet([R1, S2, S1].map(m), [hR1, hS2, hS1], { c: G1, m: M, seam: 0.012, seamD: 0.6 });
    P.facet([N, S1, T].map(m), [hN, hS1, hT], { c: G2, m: M, seam: 0.012, seamD: 0.6 });
    P.facet([S1, S2, T].map(m), [hS1, hS2, hT], { c: G3, m: M, seam: 0.012, seamD: 0.6 });
    P.facet([S2, E4, E3].map(m), [hS2, hE + 0.06, hE], { c: G3, m: M, seam: 0.012, seamD: 0.6 });
    P.facet([S2, E3, E2].map(m), [hS2, hE, hE], { c: G3, m: M });
    P.facet([S2, E2, T].map(m), [hS2, hE, hT], { c: G3, m: M });
    P.facet([E2, E1, T].map(m), [hE, hE - 0.04, hT], { c: G3, m: M });
    P.facet([S2, E4, R2].map(m), [hS2, hE + 0.06, hR2], { c: G2, m: M, seam: 0.012, seamD: 0.6 });
    // emerald leading-edge pinstripe + tip lights
    P.stroke(lineP([m([0.06, -0.86]), m([0.95, 0.36])]), ACC, 0.022, MAT.paint);
    runLight(P, sx * 0.93, 0.40, ACC, 0.04);
    // recessed exhaust slit (dim amber, stealth)
    const slit = polyP([m([0.08, 0.34]), m([0.22, 0.30]), m([0.24, 0.36]), m([0.10, 0.40])]);
    P.part(slit, { c: '#1a1210', m: MAT.dark }); P.recess(slit, 0.8);
    P.glow(slit, NOZ_OVR || '#ff8a2a', 0.9); P.hot(sx * 0.16, 0.37, 0.09, NOZ_OVR || NOVA.amber, NOZ_OVR ? '#f6fbff' : NOVA.core, 0.55);
  }
  // faceted canopy
  P.facet([[0, -0.60], [0.075, -0.40], [0, -0.22]], [0.50, 0.50, 0.60], { c: '#0a2430', m: MAT.lens });
  P.facet([[0, -0.60], [-0.075, -0.40], [0, -0.22]], [0.50, 0.50, 0.60], { c: '#0c2a38', m: MAT.lens });
  P.glow(polyP([[0, -0.50], [0.05, -0.38], [0, -0.26], [-0.05, -0.38]]), 'rgba(60,200,235,0.6)');
  P.seam(polyP([[0, -0.60], [0.075, -0.40], [0, -0.22], [-0.075, -0.40]]), 0.014);
  P.stroke(lineP([[0, -0.20], [0, 0.50]]), ACC, 0.018, MAT.paint);
}

// ---- 5) Sovereign — flagship: long majestic hull, ivory panels, royal-gold trim, four engines
function drawSovereign(P) {
  const GOLD = accOr('#ffd36b'), IV = '#e9e2d2';
  // wings + forward winglets
  const wing = [[0.16, -0.12], [0.58, 0.20], [0.88, 0.50], [0.86, 0.62], [0.22, 0.54]];
  P.part(bothP(wing), { c: HULL.b, m: MAT.gun, h: { lin: [0.16, 0, 0.88, 0, 0.30, 0.06] }, seam: 0.016 });
  P.part(bothP([[0.26, 0.04], [0.56, 0.28], [0.56, 0.42], [0.26, 0.42]]), { c: IV, m: MAT.ivory, h: { lin: [0.16, 0, 0.88, 0, 0.32, 0.08] }, seam: 0.014 });
  P.stroke(bothLine([[0.17, -0.10], [0.58, 0.21], [0.87, 0.50]]), GOLD, 0.03, MAT.gold);
  P.part(bothP([[0.12, -0.56], [0.36, -0.42], [0.38, -0.34], [0.13, -0.38]]), { c: HULL.b, m: MAT.gun, h: { lin: [0.12, 0, 0.38, 0, 0.28, 0.10] }, seam: 0.012 });
  P.stroke(bothLine([[0.13, -0.56], [0.37, -0.42]]), GOLD, 0.022, MAT.gold);
  // wing nacelles
  for (const sx of [-1, 1]) {
    P.part(rrectP(sx * 0.56 - 0.07, 0.30, 0.14, 0.38, 0.06), { c: HULL.a, m: MAT.ti, h: { tube: [sx * 0.56 - 0.07, 0, sx * 0.56 + 0.07, 0, 0.22, 0.44] }, seam: 0.012 });
    P.part(rrectP(sx * 0.56 - 0.07, 0.40, 0.14, 0.03, 0.01), { c: GOLD, m: MAT.gold });
    nozzle(P, sx * 0.56, 0.70, 0.06, 1.8);
  }
  // hull: gunmetal keel + ivory dorsal panels + gold trim
  const hull = [[0, -1.0], [0.05, -0.88], [0.10, -0.66], [0.15, -0.38], [0.19, -0.08], [0.21, 0.30], [0.19, 0.62], [0.13, 0.84], [0.07, 0.92]];
  P.part(symP(hull), { c: HULL.b, m: MAT.gun, h: { tube: [-0.21, 0, 0.21, 0, 0.26, 0.50] }, seam: 0.016 });
  const ivory = [[0, -0.90], [0.045, -0.80], [0.085, -0.60], [0.12, -0.36], [0.15, -0.08], [0.16, 0.28], [0.14, 0.58], [0.09, 0.76], [0, 0.80]];
  P.part(symP(ivory), { c: IV, m: MAT.ivory, h: { tube: [-0.17, 0, 0.17, 0, 0.36, 0.56] }, seam: 0.016 });
  P.stroke(symP(ivory), GOLD, 0.022, MAT.gold);
  for (const y of [-0.62, -0.10, 0.36]) P.seam(lineP([[-0.15, y], [0.15, y]]), 0.014);
  P.part(symP([[0, -0.06], [0.06, 0.04], [0, 0.20]]), { c: GOLD, m: MAT.gold, h: { max: 0.62 } });     // royal crest
  P.part(symP([[0, 0.24], [0.02, 0.26], [0.02, 0.70], [0, 0.72]]), { c: GOLD, m: MAT.gold });
  P.part(symP([[0, -1.0], [0.05, -0.88], [0.06, -0.84], [0, -0.84]]), { c: GOLD, m: MAT.gold });
  canopy(P, 0, -0.34, 0.07, 0.15, 0.03);
  P.rivets([[-0.12, -0.20], [0.12, -0.20], [-0.13, 0.12], [0.13, 0.12]], 0.012, 0.012);
  nozzle(P, -0.11, 0.90, 0.07, 1.9); nozzle(P, 0.11, 0.90, 0.07, 1.9);
}

// ================================================================ HOSTILES (Xeno swarm: obsidian chitin + emissive signature)
// ---- grunt — beetle drone, violet
function drawGrunt(P) {
  const hue = '#b56bff', core = '#f5ebff';
  for (const sx of [-1, 1]) for (let j = 0; j < 3; j++) {
    const y = -0.30 + j * 0.36, bend = (j - 1) * 0.24; P.on((sx > 0) === (j !== 1) ? 'lA' : 'lB');
    const pts = [[sx * 0.40, y - 0.07], [sx * 0.72, y - 0.12 + bend * 0.5], [sx * 0.98, y + bend], [sx * 0.74, y + 0.04 + bend * 0.5], [sx * 0.40, y + 0.08]];
    P.part(smoothP(pts), { c: '#1c1424', m: MAT.chitin, h: { lin: [sx * 0.4, 0, sx * 0.98, 0, 0.26, 0.05] } });
    P.seam(lineP([[sx * 0.66, y - 0.10 + bend * 0.45], [sx * 0.68, y + 0.06 + bend * 0.45]]), 0.02, 0.8);
  }
  P.on('ab'); P.part(ellP(0, 0.16, 0.58, 0.66), { c: rg(-0.25, -0.1, 0.9, [[0, '#3b2a4d'], [1, '#160f1e']]), m: MAT.chitin, h: 0.34, seam: 0.02 });
  vein(P, [[0, -0.22], [0, 0.80]], hue, 0.035);
  for (const sx of [-1, 1]) {
    vein(P, [[sx * 0.14, -0.12], [sx * 0.33, 0.10], [sx * 0.36, 0.42], [sx * 0.20, 0.70]], hue, 0.018, true, 0.85);
    P.seam(smoothP([[sx * 0.46, -0.10], [sx * 0.52, 0.22], [sx * 0.44, 0.54]], false), 0.018, 0.7);
  }
  const head = smoothP([[0, -0.82], [0.30, -0.74], [0.46, -0.48], [0.34, -0.24], [0, -0.18], [-0.34, -0.24], [-0.46, -0.48], [-0.30, -0.74]]);
  P.on('hd'); P.part(head, { c: rg(-0.15, -0.6, 0.6, [[0, '#33263f'], [1, '#150e1c']]), m: MAT.chitin, h: 0.46, seam: 0.022 });
  P.part(bothP([[0.05, -0.80], [0.20, -0.98], [0.15, -0.78]]), { c: '#2e2236', m: MAT.bone, h: 0.30 });
  for (const sx of [-1, 1]) eye(P, sx * 0.19, -0.50, 0.11, 0.05, hue, core, sx * 0.38, 0.55);
  P.on('ab').hot(0, 0.82, 0.10, hue, core, 0.5);
}

// ---- swarm — small fast wasp, green
function drawSwarm(P) {
  const hue = '#34e07a', core = '#e4fff0';
  for (const sx of [-1, 1]) {
    const w1 = ellP(sx * 0.50, -0.16, 0.48, 0.15, sx * -0.42), w2 = ellP(sx * 0.40, 0.22, 0.36, 0.12, sx * 0.30);
    P.on('w2').part(w2, { c: '#1f3428', a: 0.92, m: [0.1, 0.25, 1], h: 0.08, seam: 0.016 });
    P.on('w1').part(w1, { c: '#243c2e', a: 0.94, m: [0.1, 0.25, 1], h: 0.10, seam: 0.016 });
    P.glowStroke(w1, hue, 0.022, 0.42); P.on('w2').glowStroke(w2, hue, 0.02, 0.32);         // lit wing membranes read at 35px
    P.on('w1').glowStroke(lineP([[sx * 0.12, -0.06], [sx * 0.86, -0.45]]), hue, 0.03, 1);
    P.on('w2').glowStroke(lineP([[sx * 0.10, 0.14], [sx * 0.70, 0.36]]), hue, 0.024, 0.85);
  }
  P.on('ab').part(ellP(0, 0.36, 0.20, 0.42), { c: '#15211a', m: MAT.chitin, h: 0.36, seam: 0.02 });
  for (let i = 0; i < 3; i++) { const y = 0.20 + i * 0.16; vein(P, [[-0.17, y], [0, y + 0.04], [0.17, y]], hue, 0.042, true, 1); }
  P.on('bd').part(ellP(0, -0.16, 0.17, 0.22), { c: '#1c2a22', m: MAT.chitin, h: 0.46, seam: 0.02 });
  P.part(circP(0, -0.52, 0.15), { c: '#18241d', m: MAT.chitin, h: 0.44, seam: 0.02 });
  P.part(bothP([[0.05, -0.62], [0.16, -0.80], [0.10, -0.62]]), { c: '#2a3a30', m: MAT.bone, h: 0.26 });
  for (const sx of [-1, 1]) eye(P, sx * 0.08, -0.57, 0.062, 0.055, hue, core, 0, 1);
  P.on('ab').hot(0, 0.80, 0.13, hue, core, 1);
}

// ---- tank — armoured crawler, orange furnace
function drawTank(P) {
  const hue = '#ff8a5b', core = '#fff2e4';
  P.on('ch'); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, cx = Math.cos(a) * 0.78, cy = Math.sin(a) * 0.78;
    P.part(ellP(cx, cy, 0.22, 0.14, a), { c: '#211714', m: MAT.chitin, h: 0.20, seam: 0.02 }); }
  P.part(rrectP(-0.76, -0.76, 1.52, 1.52, 0.36), { c: '#211611', m: MAT.obsid, h: 0.24, seam: 0.02 });
  const tones = ['#3a2a22', '#33241d', '#2e2019', '#36271f'];
  let q = 0;
  for (const sy of [-1, 1]) for (const sx of [-1, 1]) {
    const x = sx > 0 ? 0.07 : -0.69, y = sy > 0 ? 0.07 : -0.69; P.on(sx === sy ? 'pA' : 'pB');
    P.part(rrectP(x, y, 0.62, 0.62, 0.24), { c: tones[q++], m: MAT.obsid, h: { rad: [sx * 0.36, sy * 0.36, 0.52, 0.56, 0.36] }, seam: 0.022 });
    P.rivets([[sx * 0.62, sy * 0.20], [sx * 0.20, sy * 0.62], [sx * 0.56, sy * 0.56]], 0.022, 0.02);
    for (let j = 0; j < 3; j++) { const t = 0.28 + j * 0.08; vein(P, [[sx * t, sy * 0.46], [sx * (t + 0.05), sy * 0.40]], hue, 0.016, false, 0.7); }
  }
  P.on('co'); vein(P, [[0, -0.72], [0, 0.72]], hue, 0.04); vein(P, [[-0.72, 0], [0.72, 0]], hue, 0.04);
  P.part(circP(0, 0, 0.29), { c: '#3a2a22', m: MAT.dark, h: 0.40, seam: 0.02 });
  P.part(circP(0, 0, 0.23), { c: '#160b06', m: MAT.lens, h: 0.32, e: hue });
  P.hot(0, 0, 0.30, hue, core, 1);
  for (let j = -1; j <= 1; j++) { const bar = rrectP(-0.24, j * 0.10 - 0.028, 0.48, 0.056, 0.028); P.clip(circP(0, 0, 0.25), Q => Q.part(bar, { c: '#4a3a32', m: MAT.dark, h: 0.48, e: 0 })); }
}

// ---- shooter — trefoil gun-pod with a cyan lens
function drawShooter(P) {
  const hue = '#3df0ff', core = '#ecfeff';
  P.on('pr'); for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    const pts = rotPts([[-0.15, -0.30], [-0.07, -0.80], [0, -0.98], [0.07, -0.80], [0.15, -0.30]], a);
    const b0 = rot2([0, -0.34], a), b1 = rot2([0, -0.96], a);
    P.part(polyP(pts), { c: lg(b0[0], b0[1], b1[0], b1[1], [[0, '#1b2a32'], [1, '#3a5260']]), m: MAT.bone, h: { lin: [b0[0], b0[1], b1[0], b1[1], 0.42, 0.10] }, seam: 0.016 });
    const sp = rotPts([[0, -0.40], [0, -0.86]], a); vein(P, sp, hue, 0.018, false, 0.8);
    const t = rot2([0, -0.88], a); P.part(circP(t[0], t[1], 0.05), { c: '#06161b', m: MAT.lens, e: hue }); P.hot(t[0], t[1], 0.13, hue, core, 0.9);
  }
  P.on('hu').part(circP(0, 0, 0.58), { c: rg(-0.2, -0.2, 0.7, [[0, '#24343c'], [1, '#0e171c']]), m: MAT.chitin, h: 0.34, seam: 0.02 });
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + Math.PI / 3; P.seam(lineP(rotPts([[0, -0.36], [0, -0.58]], a)), 0.02); }
  P.part(ringP(0, 0, 0.27, 0.38), { c: '#1c2a31', m: MAT.obsid, h: 0.46, seam: 0.016 });
  P.on('le').part(circP(0, 0, 0.27), { c: '#03161c', m: MAT.lens, h: 0.40, e: rg(0, 0, 0.27, [[0, '#04232b'], [0.3, '#0c5866'], [0.62, hue], [0.85, '#b8fbff'], [1, '#0a3a44']]) });
  P.part(circP(0, 0, 0.085), { c: '#010708', e: 0 });
  P.dome(0, 0, 0.27, 0.27, 0.15);
}

// ---- dasher — lancer arrowhead (faces the player), red
function drawDasher(P) {
  const hue = '#ff4d6d', core = '#ffe8ec';
  if (P.only) for (const sx of [-1, 1]) {                    // rig: each wing alone
    P.on(sx < 0 ? 'wL' : 'wR').part(polyP([[sx * 0.10, -0.26], [sx * 0.84, 0.68], [sx * 0.72, 0.80], [sx * 0.42, 0.52], [sx * 0.10, 0.44]]), { c: lg(sx * 0.16, 0, sx * 0.84, 0.7, [[0, '#3c1c24'], [1, '#64343f']]), m: MAT.chitin, h: { lin: [sx * 0.16, 0, sx * 0.84, 0.6, 0.34, 0.05] }, seam: 0.02 });
    vein(P, [[sx * 0.22, -0.10], [sx * 0.76, 0.66]], hue, 0.024, false, 0.95); P.glowStroke(lineP([[sx * 0.17, -0.22], [sx * 0.83, 0.67]]), hue, 0.014, 0.22);
  }
  P.on('_').part(bothP([[0.16, -0.24], [0.84, 0.68], [0.72, 0.80], [0.42, 0.52], [0.16, 0.42]]), { c: lg(0.16, 0, 0.84, 0.7, [[0, '#3c1c24'], [1, '#64343f']]), m: MAT.chitin, h: { lin: [0.16, 0, 0.84, 0.6, 0.34, 0.05] }, seam: 0.02 });
  vein(P, [[0.22, -0.10], [0.76, 0.66]], hue, 0.024, false, 0.95); vein(P, [[-0.22, -0.10], [-0.76, 0.66]], hue, 0.024, false, 0.95);
  P.glowStroke(bothLine([[0.17, -0.22], [0.83, 0.67]]), hue, 0.014, 0.22);          // faint lit leading edges
  const body = [[0, -1.0], [0.10, -0.70], [0.20, -0.28], [0.22, 0.20], [0.17, 0.52], [0.09, 0.74], [0, 0.80]];
  P.on('bo').part(symP(body), { c: rg(-0.08, -0.3, 0.9, [[0, '#552a35'], [1, '#26121a']]), m: MAT.chitin, h: { tube: [-0.22, 0, 0.22, 0, 0.28, 0.60] }, seam: 0.02 });
  for (const y of [-0.30, 0.04, 0.36]) P.seam(lineP([[-0.20, y], [0.20, y]]), 0.022);
  vein(P, [[0, -0.30], [0, 0.56]], hue, 0.042);
  eye(P, 0, -0.52, 0.055, 0.13, hue, core, 0, 1);
  P.hot(-0.10, 0.80, 0.13, hue, core, 1); P.hot(0.10, 0.80, 0.13, hue, core, 1);
}

// ---- splitter — dividing cell, two nuclei, green
function drawSplitter(P) {
  const hue = '#34e07a', core = '#e8fff2';
  for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) {
    P.on(sx < 0 ? 'cL' : 'cR');
    const a = (sx > 0 ? -1.1 : Math.PI - 1.1) + i * 0.275, r = 0.56;
    const cx = sx * 0.40 + Math.cos(a) * r, cy = Math.sin(a) * r;
    P.part(circP(cx, cy, 0.05), { c: '#1f3328', m: MAT.flesh, h: 0.14 });
  }
  const lobes = circP(-0.40, 0, 0.56); circP(0.40, 0, 0.56, lobes);
  if (P.only) for (const sx of [-1, 1]) P.on(sx < 0 ? 'cL' : 'cR').part(circP(sx * 0.40, 0, 0.56), { c: rg(sx * 0.40 - 0.2, -0.3, 0.9, [[0, '#22382b'], [1, '#0d1811']]), m: MAT.flesh, h: 0.26 });   // rig: each cell alone
  P.on('_').part(lobes, { c: rg(-0.3, -0.3, 1.0, [[0, '#22382b'], [1, '#0d1811']]), m: MAT.flesh, h: 0.26 });
  P.on('me').seam(lineP([[0, -0.46], [0, 0.46]]), 0.06, 1);
  if (P.only) P.part(rrectP(-0.045, -0.42, 0.09, 0.84, 0.04), { c: '#0b140e', m: MAT.dark, h: 0.10 });
  P.glowStroke(lineP([[0, -0.40], [0, 0.40]]), hue, 0.03, 0.9);
  for (const sx of [-1, 1]) {
    P.on(sx < 0 ? 'cL' : 'cR'); vein(P, [[sx * 0.14, -0.30], [sx * 0.30, -0.42], [sx * 0.56, -0.40], [sx * 0.76, -0.22]], hue, 0.014, true, 0.6);
    vein(P, [[sx * 0.16, 0.32], [sx * 0.36, 0.44], [sx * 0.62, 0.38]], hue, 0.014, true, 0.6);
    const cx = sx * 0.40;
    P.part(circP(cx, -0.02, 0.27), { c: '#04120a', m: MAT.lens, h: 0.40, e: rg(cx + sx * 0.04, 0.02, 0.27, [[0, core], [0.22, hue], [0.55, '#0f5a2e'], [1, '#03140a']]) });
    P.dome(cx, -0.02, 0.27, 0.27, 0.16);
    P.part(ringP(cx, -0.02, 0.27, 0.31), { c: '#2a4434', m: MAT.flesh, h: 0.36 });
  }
}

// ---- bomber — spiked mine, hazard band, orange
function drawBomber(P) {
  const hue = '#ff8a5b', core = '#fff1df';
  P.on('sp'); for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + Math.PI / 8, pts = rotPts([[-0.10, -0.50], [0, -0.99], [0.10, -0.50]], a);
    const b0 = rot2([0, -0.5], a), b1 = rot2([0, -0.99], a);
    P.part(polyP(pts), { c: lg(b0[0], b0[1], b1[0], b1[1], [[0, '#2a221e'], [1, '#6a5a50']]), m: [0.5, 0.35, 0.3], h: { lin: [b0[0], b0[1], b1[0], b1[1], 0.44, 0.05] } });
  }
  P.on('bo').part(circP(0, 0, 0.58), { c: '#261d19', m: MAT.obsid, h: { rad: [0, 0, 0.58, 0.66, 0.24] } });
  const band = ringP(0, 0, 0.40, 0.53);
  P.part(band, { c: '#17110d', m: MAT.paint, h: { add: 0.03 } });
  P.clip(band, Q => { for (let i = 0; i < 16; i++) { const a = i * TAU / 16; Q.part(polyP(rotPts([[-0.05, -0.36], [0.03, -0.36], [0.09, -0.58], [0.01, -0.58]], a)), { c: '#ff9a3c', m: MAT.paint }); } });
  P.seam(circP(0, 0, 0.40), 0.016); P.seam(circP(0, 0, 0.53), 0.016);
  P.part(circP(0, 0, 0.27), { c: '#3a2c26', m: MAT.dark, h: 0.50 });
  P.part(circP(0, 0, 0.21), { c: '#140a05', m: MAT.lens, h: 0.46, e: hue });
  P.hot(0, 0, 0.24, hue, core, 1);
  P.occlude(lineP([[-0.21, 0], [0.21, 0]]), 0.035); P.occlude(lineP([[0, -0.21], [0, 0.21]]), 0.035);
  P.stroke(lineP([[-0.21, 0], [0.21, 0]]), '#2a1e18', 0.035, MAT.dark); P.stroke(lineP([[0, -0.21], [0, 0.21]]), '#2a1e18', 0.035, MAT.dark);
  P.dome(0, 0, 0.21, 0.21, 0.08);
}

// ---- healer — plus-shaped support pod, cross glyph + halo, green
function drawHealer(P) {
  const hue = '#34e07a', core = '#effff6';
  P.on('ri').glowStroke(circP(0, 0, 0.94), hue, 0.03, 0.75);
  if (P.only) for (let i = 0; i < 4; i++) { const q = rot2([0, -0.94], i * TAU / 4 + TAU / 8); P.hot(q[0], q[1], 0.10, hue, core, 0.9); }   // rig: beads that show the ring's turn
  P.on('ar');
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, arm = rotPts(rrectPts(-0.19, -0.84, 0.38, 0.84, 0.17), a);
    const p0 = rot2([-0.19, -0.5], a), p1 = rot2([0.19, -0.5], a);
    P.part(polyP(arm), { c: rg(0, 0, 0.9, [[0, '#24382c'], [1, '#101a14']]), m: MAT.chitin, h: { tube: [p0[0], p0[1], p1[0], p1[1], 0.20, 0.42] }, seam: 0.02 });
    const t = rot2([0, -0.70], a); P.part(circP(t[0], t[1], 0.06), { c: '#06140c', m: MAT.lens, e: hue }); P.hot(t[0], t[1], 0.12, hue, core, 0.8);
    P.seam(lineP(rotPts([[-0.17, -0.48], [0.17, -0.48]], a)), 0.018);
  }
  P.on('co').part(circP(0, 0, 0.36), { c: '#1e3026', m: MAT.chitin, h: { rad: [0, 0, 0.36, 0.62, 0.40] }, seam: 0.02 });
  const cross = new Path2D(); rrectP(-0.075, -0.24, 0.15, 0.48, 0.04, cross); rrectP(-0.24, -0.075, 0.48, 0.15, 0.04, cross);
  P.part(cross, { c: '#0a1a10', m: MAT.lens, e: hue });
  P.hot(0, 0, 0.22, hue, core, 0.9);
}

// ---- brute — horned armoured beast, red
function drawBrute(P) {
  const hue = '#ff4d6d', core = '#ffe9ed';
  for (const sx of [-1, 1]) {
    P.on(sx < 0 ? 'hL' : 'hR');
    const horn = smoothP([[sx * 0.22, -0.40], [sx * 0.40, -0.66], [sx * 0.66, -0.88], [sx * 0.96, -0.98], [sx * 0.76, -0.74], [sx * 0.56, -0.48], [sx * 0.42, -0.26]]);
    P.part(horn, { c: lg(sx * 0.3, -0.4, sx * 0.96, -0.98, [[0, '#2a1c1e'], [0.6, '#5a4644'], [1, '#a89286']]), m: MAT.bone, h: { lin: [sx * 0.3, -0.4, sx * 0.96, -0.98, 0.56, 0.10] } });
    for (let j = 0; j < 4; j++) { const t = 0.2 + j * 0.17; P.seam(lineP([[sx * (0.30 + t * 0.55), -0.42 - t * 0.48], [sx * (0.42 + t * 0.52), -0.30 - t * 0.48]]), 0.018, 0.7); }
    P.part(polyP([[sx * 0.62, -0.18], [sx * 0.94, -0.30], [sx * 0.70, 0.02]]), { c: '#4a3434', m: MAT.bone, h: { lin: [sx * 0.6, -0.1, sx * 0.94, -0.3, 0.36, 0.05] } });
  }
  P.on('bo').part(ellP(0, 0.14, 0.76, 0.74), { c: '#1f0c12', m: MAT.obsid, h: 0.26 });
  const bands = [[-0.10, 0.20, '#3a1820'], [0.18, 0.46, '#34151c'], [0.44, 0.74, '#2c1218']];
  P.clip(ellP(0, 0.14, 0.72, 0.70), Q => {
    for (const [y0, y1, c] of bands) Q.part(smoothP([[-0.80, y0 + 0.10], [0, y0 - 0.06], [0.80, y0 + 0.10], [0.80, y1 + 0.08], [0, y1 - 0.06], [-0.80, y1 + 0.08]]), { c, m: MAT.obsid, h: 0.44 - y0 * 0.12, seam: 0.024 });
  });
  for (const y of [0.17, 0.43]) vein(P, [[-0.62, y + 0.10], [0, y - 0.05], [0.62, y + 0.10]], hue, 0.024, true, 0.9);
  P.rivets([[-0.40, 0.02], [0.40, 0.02], [-0.30, 0.30], [0.30, 0.30], [-0.22, 0.58], [0.22, 0.58]], 0.03, 0.03);
  const head = smoothP([[0, -0.68], [0.30, -0.60], [0.42, -0.38], [0.28, -0.14], [0, -0.10], [-0.28, -0.14], [-0.42, -0.38], [-0.30, -0.60]]);
  P.on('hd').part(head, { c: rg(-0.1, -0.5, 0.6, [[0, '#46222a'], [1, '#1c0a0f']]), m: MAT.obsid, h: 0.62, seam: 0.024 });
  P.seam(lineP([[0, -0.66], [0, -0.48]]), 0.02);
  for (const sx of [-1, 1]) eye(P, sx * 0.16, -0.40, 0.085, 0.045, hue, core, sx * 0.30, 0.65);
  P.part(ellP(0, -0.22, 0.13, 0.03), { c: '#10050a', m: MAT.dark, e: hue }); P.hot(0, -0.22, 0.10, hue, core, 0.6);
}

// ---- THE FRONTIER: sector bosses (release 3.3). Each has its own body, and the part that attacks is the part that moves.
// a tapering horn along a centre line: bone tube with ridges
function hornTube(P, pts, w0, w1, stops, ridges) {
  const L = [], R = [], n = pts.length, W = (i) => w0 + (w1 - w0) * Math.pow(i / (n - 1), 1.15);
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = W(i); L.push([pts[i][0] - dy / l * w, pts[i][1] + dx / l * w]); R.push([pts[i][0] + dy / l * w, pts[i][1] - dx / l * w]); }
  P.part(smoothP(L.concat(R.reverse())), { c: lg(pts[0][0], pts[0][1], pts[n - 1][0], pts[n - 1][1], stops), m: MAT.bone, h: 0.26, seam: 0.018 });
  for (let i = 0; i < n - 1; i++) P.tube(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], W(i) * 0.96, W(i) * 0.75);
  R.reverse(); if (ridges) for (let i = 1; i < n - 1; i++) for (const t of [0, 0.5]) { const q = (A) => [A[i][0] + (A[i + 1][0] - A[i][0]) * t, A[i][1] + (A[i + 1][1] - A[i][1]) * t]; P.seam(lineP([q(L), q(R)]), 0.016, 0.75); }
}
// f_marauder — Rim Marauder: a crescent carrier with pincers ahead and four launch bays (violet)
function drawMarauder(P) {
  const hue = '#b56bff', core = '#f6ecff';
  for (const sx of [-1, 1]) {
    P.on(sx < 0 ? 'pL' : 'pR').part(smoothP([[sx * 0.62, -0.02], [sx * 0.90, -0.18], [sx * 0.995, -0.50], [sx * 0.86, -0.82], [sx * 0.52, -0.985], [sx * 0.17, -0.91], [sx * 0.46, -0.84], [sx * 0.64, -0.66], [sx * 0.68, -0.42], [sx * 0.52, -0.20]]),
      { c: lg(sx * 0.8, 0, sx * 0.25, -0.98, [[0, '#2c2138'], [0.55, '#5b4478'], [1, '#c9b0e2']]), m: MAT.bone, h: { lin: [sx * 0.8, -0.05, sx * 0.3, -0.98, 0.52, 0.12] }, seam: 0.018 });
    for (const [x, y] of [[0.665, -0.54], [0.60, -0.70], [0.47, -0.81]]) P.part(polyP([[sx * (x + 0.02), y - 0.06], [sx * (x - 0.12), y + 0.05], [sx * (x + 0.04), y + 0.07]]), { c: '#e4d6f2', m: MAT.bone, h: 0.34, seam: 0.010 });
    vein(P, [[sx * 0.76, -0.14], [sx * 0.87, -0.46], [sx * 0.74, -0.76], [sx * 0.46, -0.905]], hue, 0.024, true, 0.95);
  }
  const hull = smoothP([[0, 0.92], [0.36, 0.84], [0.68, 0.60], [0.88, 0.24], [0.90, -0.10], [0.76, -0.32], [0.62, -0.10], [0.48, 0.06], [0.26, 0.14], [0, 0.16], [-0.26, 0.14], [-0.48, 0.06], [-0.62, -0.10], [-0.76, -0.32], [-0.90, -0.10], [-0.88, 0.24], [-0.68, 0.60], [-0.36, 0.84]]);
  P.on('bo'); for (const x of [-0.30, 0, 0.30]) { P.part(rrectP(x - 0.075, 0.76, 0.15, 0.18, 0.05), { c: '#1a1422', m: MAT.nozzle, h: 0.24, seam: 0.014 }); P.hot(x, 0.93, 0.12, hue, core, 1); }
  P.part(hull, { c: rg(-0.2, 0.2, 1.1, [[0, '#4a3a62'], [0.6, '#241a32'], [1, '#120c1a']]), m: MAT.obsid, h: { rad: [0, 0.34, 0.92, 0.50, 0.16] }, seam: 0.022 });
  P.clip(hull, Q => { for (const t of [0, 0.72, -0.72, 1.32, -1.32]) Q.seam(lineP(rotPts([[0, 0.10], [0, 1.0]], t)), 0.022, 0.9); Q.glowStroke(smoothP([[-0.72, -0.18], [-0.52, 0.10], [-0.26, 0.20], [0, 0.22], [0.26, 0.20], [0.52, 0.10], [0.72, -0.18]], false), hue, 0.030, 0.75); });
  P.rivets([1.12, 1.52].concat([-1.12, -1.52], [0.16, -0.16, 0.56, -0.56, 0.90, -0.90]).map(t => rot2([0, 0.80], t)), 0.022, 0.02);
  for (const t of [-0.98, -0.36, 0.36, 0.98]) {                                    // the bays: a lit well with an escort waiting in it, under two sliding doors
    const at = (pts) => rotPts(pts, t); P.on('bo').part(polyP(at(rrectPts(-0.135, 0.42, 0.27, 0.30, 0.05))), { c: '#160c22', m: MAT.dark, h: 0.20, seam: 0.022 });
    const c = rot2([0, 0.57], t); P.part(polyP(at(rrectPts(-0.105, 0.45, 0.21, 0.24, 0.035))), { c: '#1a0c2a', m: MAT.lens, h: 0.12, e: rg(c[0], c[1], 0.19, [[0, '#f0dcff'], [0.45, hue], [1, '#4a1f7a']]) });
    P.part(polyP(at([[0, 0.66], [0.075, 0.50], [0, 0.54], [-0.075, 0.50]])), { c: '#0c0714', m: MAT.dark, h: 0.20, e: 0 });
  }
  for (const [id, s] of [['dA', -1], ['dB', 1]]) for (const t of P.only ? [0] : [-0.98, -0.36, 0.36, 0.98]) {
    const w = P.only ? 0.105 : 0.040, x0 = s < 0 ? -0.105 : 0.105 - w;
    P.on(id).part(polyP(rotPts(rrectPts(x0, 0.45, w, 0.24, 0.02), t)), { c: '#6a5488', m: [0.55, 0.34, 0.4], h: 0.40, seam: 0.014 });
    if (P.only) for (const y of [0.51, 0.57, 0.63]) P.seam(lineP([[x0 + 0.02, y], [x0 + w - 0.02, y]]), 0.012, 0.8);
  }
  P.on('br'); for (const sx of [-1, 1]) P.part(smoothP([[sx * 0.05, -0.30], [sx * 0.10, -0.50], [sx * 0.24, -0.66], [sx * 0.20, -0.44], [sx * 0.20, -0.24]]), { c: '#b59ad0', m: MAT.bone, h: 0.40, seam: 0.014 });
  P.part(smoothP([[0, -0.40], [0.19, -0.31], [0.30, -0.06], [0.27, 0.20], [0.13, 0.36], [0, 0.40], [-0.13, 0.36], [-0.27, 0.20], [-0.30, -0.06], [-0.19, -0.31]]), { c: rg(-0.1, -0.12, 0.6, [[0, '#7c62a2'], [0.55, '#3a2a50'], [1, '#1a1226']]), m: MAT.chitin, h: { rad: [0, 0, 0.42, 0.84, 0.44] }, seam: 0.022 });
  P.seam(smoothP([[-0.24, 0.06], [0, 0.14], [0.24, 0.06]], false), 0.018); vein(P, [[0, 0.02], [0, 0.34]], hue, 0.032, false, 1);
  for (const sx of [-1, 1]) { eye(P, sx * 0.125, -0.13, 0.085, 0.045, hue, core, sx * 0.55, 1); eye(P, sx * 0.20, 0.02, 0.045, 0.026, hue, core, sx * 0.6, 0.8); }
}
// f_ion — Ion Warden: a burning core in three gimbal rings with emitters (cyan). In the rig each ring is two flat halves (far, near) that are tilted by scaling.
function drawIon(P) {
  const hue = '#3df0ff', core = '#f2feff';
  const band = (r0, r1, k, a, t0, t1) => { const p = new Path2D(), full = t1 - t0 > 6; p.ellipse(0, 0, r1, r1 * k, a, t0, t1); if (full) p.closePath(); const e = rot2([Math.cos(t1) * r0, Math.sin(t1) * r0 * k], a); full ? p.moveTo(e[0], e[1]) : p.lineTo(e[0], e[1]); p.ellipse(0, 0, r0, r0 * k, a, t1, t0, true); p.closePath(); return p; };
  const arc = (r, k, a, t0, t1) => { const p = new Path2D(); p.ellipse(0, 0, r, r * k, a, t0, t1); return p; };
  const ring = (k, a, t0, t1, nodes) => {
    P.part(band(0.74, 0.95, k, a, t0, t1), { c: '#33505e', m: [0.62, 0.30, 0.5], h: 0.42, seam: 0.018 });
    P.part(band(0.80, 0.89, k, a, t0, t1), { c: '#0c2029', m: MAT.dark, h: 0.34, seam: 0.012 }); P.glowStroke(arc(0.845, k, a, t0, t1), hue, 0.030, 0.9);
    for (const t of nodes) { const q = rot2([Math.cos(t) * 0.845, Math.sin(t) * 0.845 * k], a); P.part(circP(q[0], q[1], 0.082), { c: '#5b7f90', m: [0.6, 0.3, 0.4], h: 0.60, seam: 0.014 }); P.part(circP(q[0], q[1], 0.050), { c: '#062029', m: MAT.lens, h: 0.60, e: hue }); P.hot(q[0], q[1], 0.105, hue, core, 1); }
  };
  const PI = Math.PI;
  if (P.only) { P.on('rF'); ring(1, 0, PI, TAU, [PI * 1.17, PI * 1.5, PI * 1.83]); P.on('rN'); ring(1, 0, 0, PI, [PI * 0.17, PI * 0.5, PI * 0.83]); }
  else for (let i = 0; i < 3; i++) ring(0.34, i * TAU / 6 + TAU / 12, 0, TAU, [PI * 0.25, PI * 0.75, PI * 1.25, PI * 1.75]);
  P.on('ar'); for (let i = 0; i < 5; i++) { const a = i * TAU / 5, z = rotPts([[0, -0.30], [0.07, -0.42], [-0.05, -0.50], [0.05, -0.62], [-0.02, -0.71]], a); P.glowStroke(lineP(z), hue, 0.030, 0.9); P.glowStroke(lineP(z), core, 0.012, 0.9); }
  P.on('co').part(circP(0, 0, 0.40), { c: '#22404c', m: [0.6, 0.3, 0.5], h: { rad: [0, 0, 0.40, 0.70, 0.40] }, seam: 0.020 });
  for (let i = 0; i < 12; i++) P.seam(lineP(rotPts([[0, -0.31], [0, -0.39]], i * TAU / 12)), 0.016, 0.9);
  P.part(circP(0, 0, 0.30), { c: '#04222b', m: MAT.lens, h: 0.62, e: rg(0, 0, 0.30, [[0, '#ffffff'], [0.30, '#c8fbff'], [0.62, hue], [1, '#0a4a58']]) }); P.hot(0, 0, 0.40, hue, core, 0.8);
  for (let i = 0; i < 3; i++) { P.occlude(ellP(0, 0, 0.29, 0.10, i * TAU / 6), 0.016); }
  P.dome(0, 0, 0.30, 0.30, 0.20);
}
// f_ram — Crimson Ram: a battering beast with coiled horns and two engines, always nose first (red)
function drawRam(P) {
  const hue = '#ff4d5e', core = '#fff0ee', fire = '#ff9a3c';
  for (const sx of [-1, 1]) {
    P.on(sx < 0 ? 'eL' : 'eR').part(smoothP([[sx * 0.44, 0.26], [sx * 0.70, 0.42], [sx * 0.90, 0.80], [sx * 0.70, 0.72], [sx * 0.48, 0.74]]), { c: lg(sx * 0.4, 0.3, sx * 0.9, 0.8, [[0, '#4a1a20'], [1, '#a34a4a']]), m: MAT.obsid, h: { lin: [sx * 0.4, 0.4, sx * 0.9, 0.8, 0.34, 0.06] }, seam: 0.016 });
    P.part(rrectP(sx * 0.34 - 0.155, 0.36, 0.31, 0.50, 0.09), { c: '#4a3a3e', m: MAT.gun, h: { tube: [sx * 0.34 - 0.155, 0, sx * 0.34 + 0.155, 0, 0.18, 0.50] }, seam: 0.018 });
    for (const y of [0.54, 0.64, 0.74]) P.seam(lineP([[sx * 0.34 - 0.15, y], [sx * 0.34 + 0.15, y]]), 0.018); P.part(ellP(sx * 0.34, 0.87, 0.135, 0.050), { c: '#1c0d0a', m: MAT.nozzle, h: 0.24 }); P.hot(sx * 0.34, 0.885, 0.20, fire, core, 1);
  }
  const body = smoothP([[0, -0.52], [0.34, -0.46], [0.56, -0.20], [0.60, 0.16], [0.46, 0.50], [0.22, 0.72], [0, 0.78], [-0.22, 0.72], [-0.46, 0.50], [-0.60, 0.16], [-0.56, -0.20], [-0.34, -0.46]]);
  P.on('bo').part(body, { c: '#2a0c10', m: MAT.obsid, h: { rad: [0, 0.10, 0.74, 0.62, 0.20] }, seam: 0.022 });
  P.clip(body, Q => { for (const [y, c] of [[0.42, '#5a1a22'], [0.14, '#6e2029'], [-0.14, '#832833']]) Q.part(polyP([[0, y - 0.24], [0.70, y + 0.10], [0.70, y + 0.36], [0, y + 0.06], [-0.70, y + 0.36], [-0.70, y + 0.10]]), { c, m: [0.35, 0.30, 0.8], h: 0.66 - y * 0.24, seam: 0.026 }); });
  for (const y of [0.42, 0.14]) for (const sx of [-1, 1]) vein(P, [[sx * 0.06, y + 0.085], [sx * 0.50, y + 0.30]], hue, 0.020, false, 0.9);
  P.rivets([[0.28, -0.12], [-0.28, -0.12], [0.36, 0.20], [-0.36, 0.20], [0.26, 0.46], [-0.26, 0.46]], 0.030, 0.03); vein(P, [[0, 0.52], [0, 0.74]], hue, 0.050, false, 1);
  for (const sx of [-1, 1]) { P.on(sx < 0 ? 'hL' : 'hR'); hornTube(P, [[0.16, -0.54], [0.40, -0.72], [0.68, -0.70], [0.88, -0.46], [0.90, -0.14], [0.72, 0.06], [0.52, -0.04], [0.54, -0.22]].map(q => [sx * q[0], q[1]]), 0.150, 0.022, [[0, '#6e4a40'], [0.5, '#b88f78'], [1, '#f4e2c8']], true); }
  P.on('hd').part(smoothP([[0, -0.995], [0.22, -0.95], [0.38, -0.76], [0.36, -0.52], [0.20, -0.34], [0, -0.28], [-0.20, -0.34], [-0.36, -0.52], [-0.38, -0.76], [-0.22, -0.95]]), { c: rg(-0.1, -0.74, 0.6, [[0, '#c04850'], [0.55, '#6a1c26'], [1, '#2c0a10']]), m: MAT.obsid, h: { rad: [0, -0.68, 0.46, 0.98, 0.52] }, seam: 0.024 });
  P.part(smoothP([[0, -0.97], [0.17, -0.92], [0.24, -0.78], [0.12, -0.68], [0, -0.64], [-0.12, -0.68], [-0.24, -0.78], [-0.17, -0.92]]), { c: '#d9c4b8', m: MAT.ti, h: 0.98, seam: 0.022 });      // the battering plate
  P.seam(lineP([[0, -0.95], [0, -0.66]]), 0.022); P.rivets([[0.13, -0.86], [-0.13, -0.86], [0.13, -0.76], [-0.13, -0.76]], 0.024, 0.022);
  for (const sx of [-1, 1]) eye(P, sx * 0.20, -0.56, 0.085, 0.045, hue, core, sx * 0.55, 1); vein(P, [[0, -0.52], [0, -0.32]], hue, 0.030, false, 1);
}
// f_maw — Void Maw: a round mouth in a turning disc: jaw petals, two rings of teeth, a black throat with a ring of light (violet)
function drawMaw(P) {
  const hue = '#a77bff', core = '#f6f0ff', rose = '#ff8ad8';
  P.on('di'); for (let i = 0; i < 3; i++) for (const [o, w, al, c] of [[0, 0.060, 0.55, hue], [0.34, 0.030, 0.55, rose], [0.70, 0.022, 0.45, hue]]) { const sp = []; for (let j = 0; j <= 10; j++) { const t = j / 10, g = i * TAU / 3 + o + t * 1.75, r = 0.72 + t * 0.26; sp.push([Math.cos(g) * r, Math.sin(g) * r]); } P.glowStroke(smoothP(sp, false), c, w, al); }
  for (let i = 0; i < 9; i++) { const q = rot2([0, -(0.86 + (i % 3) * 0.05)], i * TAU / 9 + (i % 3) * 0.13); P.hot(q[0], q[1], 0.040, i % 2 ? rose : hue, core, 0.9); }
  const rim = []; for (let i = 0; i < 48; i++) { const a = i * TAU / 48, r = 0.775 + 0.030 * Math.cos(a * 12); rim.push([Math.sin(a) * r, -Math.cos(a) * r]); }
  P.on('bo').part(smoothP(rim), { c: rg(-0.26, -0.28, 1.2, [[0, '#6a4c98'], [0.5, '#33214e'], [1, '#150c22']]), m: MAT.flesh, h: { rad: [0, 0, 0.80, 0.60, 0.22] }, seam: 0.022 });
  for (let i = 0; i < 24; i++) P.seam(smoothP(rotPts([[0, -0.58], [0.025, -0.67], [0, -0.77]], i * TAU / 24), false), 0.018, 0.75); lights(P, ngonPts(12, 0.700, TAU / 24), 0.024, hue, core, 0.65);
  P.part(ringP(0, 0, 0.50, 0.60), { c: '#7a5aa8', m: MAT.flesh, h: 0.76, seam: 0.018 });
  P.on('co').part(circP(0, 0, 0.525), { c: '#040108', m: MAT.lens, h: 0.10, e: rg(0, 0, 0.525, [[0, '#000000'], [0.38, '#05010c'], [0.48, '#d9a8e8'], [0.56, '#b0549a'], [0.72, '#3a1a66'], [1, '#0c0418']]) });
  for (const [id, n, r0, r1, w, c] of [['t2', 12, 0.38, 0.215, 0.050, '#cfc0de'], ['t1', 18, 0.535, 0.370, 0.056, '#efe6f6']]) { P.on(id); for (let i = 0; i < n; i++) { const a = i * TAU / n; P.part(polyP(rotPts([[-w, -r0], [w, -r0], [0.010, -r1]], a)), { c, m: MAT.bone, h: { lin: [...rot2([0, -r0], a), ...rot2([0, -r1], a), 0.62, 0.30] }, seam: 0.010, e: 0 }); } }
  P.on('ja'); const k = P.only ? 1 : 0.40, y = (v) => -0.67 + (v + 0.67) * k;           // the petals: shut in the rig (scaled about the hinge they open), ajar in the still picture
  for (let i = 0; i < P.few(6); i++) { const a = i * TAU / 6, b0 = rot2([0, -0.70], a), b1 = rot2([0, y(-0.10)], a);
    P.part(smoothP(rotPts([[-0.30, y(-0.62)], [-0.16, y(-0.72)], [0, y(-0.75)], [0.16, y(-0.72)], [0.30, y(-0.62)], [0.17, y(-0.34)], [0, y(-0.09)], [-0.17, y(-0.34)]], a)), { c: lg(...b0, ...b1, [[0, '#2e1c48'], [0.6, '#7c58ba'], [1, '#c6a6f0']]), m: MAT.chitin, h: { lin: [...b0, ...b1, 0.70, 0.96] }, seam: 0.020 });
    vein(P, rotPts([[0, y(-0.66)], [0.02, y(-0.44)], [0, y(-0.24)]], a), hue, 0.026, true, 1); const t = rot2([0, y(-0.12)], a); P.hot(t[0], t[1], 0.050, hue, core, 0.8); }
}
// f_forge — Forge Tyrant: a rolling foundry: two tracks, a furnace mouth ahead, four mortars on a turntable (orange)
function drawForge(P) {
  const hue = '#ff9a3c', core = '#fff4dc';
  for (const sx of [-1, 1]) {
    const x = sx * 0.755, tr = rrectP(x - 0.205, -0.88, 0.41, 1.76, 0.17);
    P.on(sx < 0 ? 'tL' : 'tR').part(tr, { c: '#17110d', m: MAT.dark, h: { tube: [x - 0.205, 0, x + 0.205, 0, 0.08, 0.30] }, seam: 0.022 });
    P.clip(tr, Q => { for (let j = -1; j < 11; j++) { const y = -0.88 + (j + P.ph) * 0.176; Q.part(rrectP(x - 0.185, y + 0.022, 0.37, 0.118, 0.035), { c: '#54443a', m: [0.55, 0.42, 0.2], h: { tube: [x - 0.185, 0, x + 0.185, 0, 0.26, 0.42] }, seam: 0.014 }); } });
  }
  P.on('hu').part(polyP([[-0.32, -0.94], [0.32, -0.94], [0.60, -0.70], [0.60, 0.66], [0.40, 0.92], [-0.40, 0.92], [-0.60, 0.66], [-0.60, -0.70]]), { c: rg(-0.2, -0.3, 1.2, [[0, '#4e3a2c'], [0.6, '#2c2019'], [1, '#17100c']]), m: MAT.obsid, h: 0.40, seam: 0.024 });
  for (const sx of [-1, 1]) {
    P.part(polyP([[sx * 0.40, -0.60], [sx * 0.56, -0.62], [sx * 0.56, 0.58], [sx * 0.46, 0.50], [sx * 0.52, 0]]), { c: '#6a5140', m: [0.5, 0.36, 0.5], h: 0.52, seam: 0.018 }); P.rivets([[sx * 0.53, -0.46], [sx * 0.55, -0.22], [sx * 0.55, 0.22], [sx * 0.53, 0.46]], 0.022, 0.02);
    P.part(circP(sx * 0.33, 0.68, 0.145), { c: '#3a2c23', m: MAT.gun, h: 0.66, seam: 0.018 }); P.part(circP(sx * 0.33, 0.68, 0.092), { c: '#1a0a04', m: MAT.lens, h: 0.30, e: rg(sx * 0.33, 0.68, 0.092, [[0, core], [0.5, hue], [1, '#7a2c08']]) }); P.hot(sx * 0.33, 0.68, 0.13, hue, core, 0.6);
  }
  P.part(rrectP(-0.12, 0.56, 0.24, 0.27, 0.04), { c: '#1c130e', m: MAT.dark, h: 0.36, seam: 0.016 }); for (const y of [0.62, 0.69, 0.76]) P.part(rrectP(-0.09, y - 0.018, 0.18, 0.036, 0.016), { c: '#2a1408', m: MAT.lens, h: 0.34, e: hue });
  P.on('fu').part(rrectP(-0.36, -0.90, 0.72, 0.36, 0.10), { c: '#5e4636', m: [0.55, 0.36, 0.4], h: 0.62, seam: 0.022 }); P.part(rrectP(-0.29, -0.85, 0.58, 0.26, 0.07), { c: '#1c0803', m: MAT.lens, h: 0.24, e: lg(0, -0.86, 0, -0.58, [[0, '#ffd890'], [0.4, hue], [1, '#c23a08']]) });
  P.hot(0, -0.72, 0.26, hue, core, 0.7); for (let i = -2; i <= 2; i++) { const p = polyP([[i * 0.112 - 0.034, -0.87], [i * 0.112 + 0.034, -0.87], [i * 0.112 + 0.012, -0.66], [i * 0.112 - 0.012, -0.66]]); P.part(p, { c: '#33251c', m: MAT.dark, h: 0.70, e: 0, seam: 0.010 }); }
  P.on('tt').part(circP(0, 0, 0.47), { c: rg(-0.14, -0.16, 0.7, [[0, '#6a5240'], [0.6, '#3a2b21'], [1, '#1d1510']]), m: [0.5, 0.36, 0.6], h: 0.60, seam: 0.024 });
  const band = ringP(0, 0, 0.375, 0.445); P.part(band, { c: '#17110d', m: MAT.paint, h: 0.62 }); P.clip(band, Q => { for (let i = 0; i < 20; i++) Q.part(polyP(rotPts([[-0.045, -0.35], [0.020, -0.35], [0.072, -0.47], [0.007, -0.47]], i * TAU / 20)), { c: hue, m: MAT.paint }); }); P.seam(circP(0, 0, 0.375), 0.016); P.seam(circP(0, 0, 0.445), 0.014);
  P.on('ba'); for (let i = 0; i < P.few(4); i++) { const a = P.only ? 0 : i * TAU / 4 + TAU / 8, q0 = rot2([-0.115, -0.4], a), q1 = rot2([0.115, -0.4], a);
    P.part(polyP(rotPts(rrectPts(-0.105, -0.62, 0.21, 0.50, 0.05), a)), { c: '#5c4a3e', m: MAT.gun, h: { tube: [q0[0], q0[1], q1[0], q1[1], 0.62, 0.90] }, seam: 0.018 }); P.part(polyP(rotPts(rrectPts(-0.130, -0.685, 0.26, 0.15, 0.04), a)), { c: '#7d6656', m: [0.6, 0.32, 0.3], h: { tube: [q0[0], q0[1], q1[0], q1[1], 0.70, 0.98] }, seam: 0.018 });
    for (const v of [-0.46, -0.38, -0.30]) P.seam(lineP(rotPts([[-0.10, v], [0.10, v]], a)), 0.016); const m = rot2([0, -0.665], a); P.part(ellP(m[0], m[1], 0.080, 0.040, a), { c: '#1a0a04', m: MAT.lens, h: 0.60, e: hue }); P.hot(m[0], m[1], 0.10, hue, core, 0.9); }
  P.on('ho').part(circP(0, 0, 0.20), { c: '#7d6656', m: [0.6, 0.32, 0.4], h: 0.96, seam: 0.022 }); P.part(circP(0, 0, 0.135), { c: '#1c0a04', m: MAT.lens, h: 0.88, e: rg(0, 0, 0.135, [[0, core], [0.45, hue], [1, '#8a300a']]) }); P.hot(0, 0, 0.17, hue, core, 0.6); P.occlude(lineP([[-0.13, 0], [0.13, 0]]), 0.022); P.occlude(lineP([[0, -0.13], [0, 0.13]]), 0.022); P.dome(0, 0, 0.135, 0.135, 0.06);
}
// f_eye — Horizon Eye: one lidded eye on a blade of light, lashes above and below (pink). The lids are baked from wide open (P.ph 0) to shut (1).
function drawEye(P) {
  const hue = '#ff4d8d', core = '#fff2f7', X = [0, 0.16, 0.32, 0.48, 0.62, 0.74, 0.84];
  const almond = (w, h) => { const t = X.map(x => [x / 0.84 * w, 0]).map(q => [q[0], -h * Math.pow(Math.max(0, 1 - Math.pow(q[0] / w, 2)), 0.78)]); const top = mirX(t).reverse().concat(t.slice(1)), bot = top.slice(1, -1).reverse().map(q => [q[0], -q[1]]); return smoothP(top.concat(bot)); };
  for (const sy of [-1, 1]) { P.on(sy < 0 ? 'sU' : 'sD'); for (let i = -3; i <= 3; i++) { const a = i * 0.34, L = 0.985 - Math.abs(i) * 0.035, f = (pts) => rotPts(pts, a).map(q => [q[0], q[1] * -sy]), b0 = f([[0, -0.40]])[0], b1 = f([[0, -L]])[0];
    P.part(smoothP(f([[-0.075, -0.36], [-0.050, -0.62], [0, -L], [0.050, -0.62], [0.075, -0.36]])), { c: lg(...b0, ...b1, [[0, '#3a1626'], [0.7, '#a0486c'], [1, '#ffd0e0']]), m: MAT.bone, h: { lin: [...b0, ...b1, 0.40, 0.08] }, seam: 0.014 }); P.hot(b1[0] * 0.965, b1[1] * 0.965, 0.050, hue, core, 0.8); } }
  for (const sx of [-1, 1]) { P.on(sx < 0 ? 'bL' : 'bR').part(smoothP([[sx * 0.52, -0.13], [sx * 0.80, -0.085], [sx * 0.995, 0], [sx * 0.80, 0.085], [sx * 0.52, 0.13]]), { c: lg(sx * 0.5, 0, sx, 0, [[0, '#4a1c30'], [1, '#f0a0c0']]), m: MAT.bone, h: { lin: [sx * 0.5, 0, sx, 0, 0.50, 0.10] }, seam: 0.016 }); P.glowStroke(lineP([[sx * 0.56, 0], [sx * 0.97, 0]]), hue, 0.034, 1); }
  P.on('so').part(almond(0.84, 0.56), { c: rg(-0.2, -0.24, 1.1, [[0, '#6a2a46'], [0.6, '#341422'], [1, '#170810']]), m: MAT.obsid, h: { rad: [0, 0, 0.84, 0.60, 0.26] }, seam: 0.024 });
  P.rivets([-1, 1].reduce((o, sy) => o.concat([-0.42, -0.21, 0, 0.21, 0.42].map(x => [x, sy * 0.51 * Math.pow(1 - Math.pow(x / 0.84, 2), 0.78)])), []), 0.020, 0.02);
  const ball = almond(0.74, 0.445);
  P.on('wh').part(ball, { c: rg(-0.1, -0.12, 0.80, [[0, '#fff4f7'], [0.40, '#f2b9cc'], [0.75, '#a04668'], [1, '#4a1428']]), m: MAT.lens, h: { rad: [0, 0, 0.76, 0.76, 0.24] }, seam: 0.022, e: rg(0, 0, 0.74, [[0, '#6a2440'], [1, '#1a0610']]) });
  P.clip(ball, Q => { for (const sx of [-1, 1]) for (const [y0, y1, y2] of [[-0.03, -0.10, -0.06], [0.02, 0.06, 0.13], [0.0, -0.02, 0.03]]) Q.glowStroke(smoothP([[sx * 0.72, y0], [sx * 0.52, y1], [sx * 0.34, y2]], false), hue, 0.014, 0.8); });
  P.on('ir').part(circP(0, 0, 0.315), { c: '#3a0a1c', m: MAT.lens, h: 0.78, seam: 0.018, e: rg(0, 0, 0.315, [[0, '#40081c'], [0.30, '#a01848'], [0.62, hue], [0.86, '#ffc4d8'], [1, '#5a1230']]) });
  for (let i = 0; i < 28; i++) P.occlude(lineP(rotPts([[0, -0.13], [0, -0.285]], i * TAU / 28)), 0.008);
  P.dome(0, 0, 0.315, 0.315, 0.16);
  P.on('pu').part(ellP(0, 0, 0.075, 0.225), { c: '#08020a', m: MAT.lens, h: 0.80, e: 0 }); P.glowStroke(ellP(0, 0, 0.078, 0.228), core, 0.014, 0.9);
  const lid = (sy, k) => { const n = 12, o = [], q = []; for (let i = 0; i <= n; i++) { const x = -0.80 + 1.60 * i / n, f = Math.pow(Math.max(0, 1 - Math.pow(x / 0.80, 2)), 0.78); o.push([x, sy * 0.505 * f]); q.push([x * 0.985, sy * f * (0.43 - k * 0.45)]); } return o.concat(q.reverse()); };
  for (const [idk, sy] of [['lD', 1], ['lU', -1]]) { const k = P.only ? P.ph : 0.30, pts = lid(sy, k); P.on(idk).part(polyP(pts), { c: lg(0, sy * 0.52, 0, sy * (0.43 - k * 0.45), [[0, '#8a3a5c'], [1, '#4a1a2e']]), m: MAT.chitin, h: { lin: [0, sy * 0.52, 0, sy * (0.40 - k * 0.45), 0.70, 0.98] }, seam: 0.020 }); P.glowStroke(lineP(pts.slice(13)), hue, 0.022, 0.9);
    if (k > 0.2) for (const x of [-0.36, 0, 0.36]) P.seam(lineP([[x * 1.05, sy * 0.47 * Math.pow(1 - Math.pow(x / 0.80, 2), 0.78)], [x, sy * (0.46 - k * 0.42) * Math.pow(1 - Math.pow(x / 0.80, 2), 0.78)]]), 0.016, 0.8); }
}

// ---- ULTIMATES ----------------------------------------------------------
// u_overlord — summoner: crowned eye, spire crown, floating halo. violet, 8-fold
function drawOverlord(P) {
  const hue = '#b56bff', core = '#f8f0ff';
  P.on('ha').glowStroke(circP(0, 0, 0.955), hue, 0.022, 0.8);
  for (let i = 0; i < 16; i++) { const q = rot2([0, -0.955], i * TAU / 16); P.hot(q[0], q[1], 0.04, hue, core, 0.8); }
  P.on('sp'); for (let i = 0; i < P.few(8); i++) {
    const a = P.only ? 0 : i * TAU / 8 + TAU / 16, pts = rotPts([[-0.06, -0.50], [0, -0.72], [0.06, -0.50]], a);
    P.part(polyP(pts), { c: '#241a2e', m: MAT.obsid, h: { lin: [...rot2([0, -0.5], a), ...rot2([0, -0.72], a), 0.36, 0.08] } });
  }
  P.on('bl'); for (let i = 0; i < P.few(8); i++) {
    const a = i * TAU / 8, pts = rotPts([[-0.12, -0.48], [-0.05, -0.80], [0, -0.93], [0.05, -0.80], [0.12, -0.48]], a);
    const p0 = rot2([-0.12, -0.62], a), p1 = rot2([0.12, -0.62], a);
    P.part(polyP(pts), { c: lg(...rot2([0, -0.5], a), ...rot2([0, -0.93], a), [[0, '#221a2c'], [1, '#4a3a5c']]), m: MAT.obsid, h: { tube: [p0[0], p0[1], p1[0], p1[1], 0.20, 0.50] }, seam: 0.016 });
    const r = rotPts([[0, -0.60], [0.035, -0.66], [0, -0.72], [-0.035, -0.66]], a);
    P.part(polyP(r), { c: '#120a18', m: MAT.lens, e: hue }); const rc = rot2([0, -0.66], a); P.hot(rc[0], rc[1], 0.07, hue, core, 0.7);
    const t = rot2([0, -0.90], a); P.hot(t[0], t[1], 0.06, hue, core, 0.8);
  }
  P.on('hu').part(circP(0, 0, 0.56), { c: rg(-0.2, -0.2, 0.8, [[0, '#2e2238'], [1, '#120c18']]), m: MAT.obsid, h: 0.36, seam: 0.02 });
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + TAU / 16; P.seam(lineP(rotPts([[0, -0.40], [0, -0.56]], a)), 0.018); const l = rot2([0, -0.49], a); P.hot(l[0], l[1], 0.05, hue, core, 0.7); }
  P.part(ringP(0, 0, 0.30, 0.40), { c: '#3a2c4c', m: [0.65, 0.28, 0.5], h: 0.50, seam: 0.016 });
  P.rivets(ngonPts(16, 0.35, 0), 0.016, 0.014);
  P.on('ir').part(circP(0, 0, 0.30), { c: '#0d0614', m: MAT.lens, h: 0.44, e: rg(0, 0, 0.30, [[0, '#1a0b26'], [0.30, '#5a2a8a'], [0.60, hue], [0.82, '#e6ccff'], [1, '#2a1240']]) });
  for (let i = 0; i < 24; i++) P.occlude(lineP(rotPts([[0, -0.11], [0, -0.27]], i * TAU / 24)), 0.008);
  P.part(circP(0, 0, 0.09), { c: '#05020a', e: 0 });
  P.dome(0, 0, 0.30, 0.30, 0.17);
}
// u_warden — turret-ring fortress, cyan, 8-fold
function drawWarden(P) {
  const hue = '#3df0ff', core = '#eafeff';
  P.on('dk').part(polyP(ngonPts(8, 0.94, TAU / 16)), { c: '#141e25', m: MAT.obsid, h: 0.22, seam: 0.02 });
  P.part(polyP(ngonPts(8, 0.82, TAU / 16)), { c: '#1d2a33', m: [0.45, 0.35, 0.6], h: 0.32, seam: 0.02 });
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    P.on('ba'); if (i < P.few(8)) for (const dx of [-0.045, 0.045]) {
      const br = rotPts([[dx - 0.024, -0.66], [dx - 0.024, -0.99], [dx + 0.024, -0.99], [dx + 0.024, -0.66]], a);
      const p0 = rot2([dx - 0.024, -0.8], a), p1 = rot2([dx + 0.024, -0.8], a);
      P.part(polyP(br), { c: HULL.e, m: MAT.gun, h: { tube: [p0[0], p0[1], p1[0], p1[1], 0.42, 0.56] } });
      const m = rot2([dx, -0.98], a); P.hot(m[0], m[1], 0.06, hue, core, 0.9);
    }
    const tc = rot2([0, -0.70], a);
    P.on(i < P.few(8) ? 'tu' : 'no').part(circP(tc[0], tc[1], 0.13), { c: '#2a3a46', m: [0.55, 0.32, 0.5], h: { max: 0.46 }, seam: 0.014 });
    P.dome(tc[0], tc[1], 0.13, 0.13, 0.09);
    const sl = rotPts([[-0.05, -0.76], [0.05, -0.76], [0.05, -0.74], [-0.05, -0.74]], a);
    P.part(polyP(sl), { c: '#04141a', e: hue }); P.hot(...rot2([0, -0.75], a), 0.06, hue, core, 0.6);
    P.on('dk'); vein(P, rotPts([[0, -0.42], [0, -0.62]], a + TAU / 16), hue, 0.02, false, 0.9);
  }
  P.on('co').part(ringP(0, 0, 0.30, 0.44), { c: '#1a2830', m: MAT.obsid, h: 0.48, seam: 0.018 });
  for (let i = 0; i < 8; i++) P.seam(lineP(rotPts([[0, -0.31], [0, -0.43]], i * TAU / 8 + TAU / 16)), 0.016);
  P.part(circP(0, 0, 0.30), { c: '#03141a', m: MAT.lens, h: 0.42, e: rg(0, 0, 0.30, [[0, core], [0.2, '#9af6ff'], [0.55, hue], [1, '#063a46']]) });
  P.occlude(circP(0, 0, 0.13), 0.012); P.occlude(circP(0, 0, 0.21), 0.012);
  for (let i = 0; i < 8; i++) P.occlude(lineP(rotPts([[0, -0.13], [0, -0.30]], i * TAU / 8)), 0.012);
  P.dome(0, 0, 0.30, 0.30, 0.16);
}
// u_colossus — armoured juggernaut with four ram horns (pinwheel), orange, 4-fold
function drawColossus(P) {
  const hue = '#ff8a5b', core = '#fff2e3';
  P.on('ho'); for (let i = 0; i < P.few(4); i++) {
    const a = i * TAU / 4;
    const horn = rotPts([[-0.36, -0.46], [-0.34, -0.72], [-0.14, -0.90], [0.20, -0.97], [0.56, -0.88], [0.80, -0.70], [0.52, -0.66], [0.26, -0.60], [0.06, -0.50]], a);
    const b0 = rot2([-0.1, -0.55], a), b1 = rot2([0.62, -0.82], a);
    P.part(smoothP(horn), { c: lg(b0[0], b0[1], b1[0], b1[1], [[0, '#2e2019'], [0.7, '#5c4434'], [1, '#9a826c']]), m: [0.5, 0.36, 0.3], h: { lin: [b0[0], b0[1], b1[0], b1[1], 0.52, 0.10] }, seam: 0.018 });
    for (let j = 0; j < 3; j++) { const t = 0.25 + j * 0.22; P.seam(lineP(rotPts([[-0.1 + t * 0.55, -0.50 - t * 0.38], [-0.24 + t * 0.62, -0.78 - t * 0.12]], a)), 0.018, 0.8); }
  }
  P.on('hu').part(polyP(ngonPts(8, 0.66, TAU / 16)), { c: '#1c130f', m: MAT.obsid, h: 0.30, seam: 0.02 });
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4, pl = rotPts([[-0.24, -0.30], [-0.22, -0.60], [0.22, -0.60], [0.24, -0.30], [0, -0.20]], a + TAU / 8);
    P.part(polyP(pl), { c: '#33241c', m: [0.45, 0.4, 0.6], h: 0.48, seam: 0.022 });
    P.rivets(rotPts([[-0.17, -0.54], [0.17, -0.54], [-0.18, -0.34], [0.18, -0.34]], a + TAU / 8), 0.022, 0.02);
    vein(P, rotPts([[0, -0.24], [0, -0.64]], a), hue, 0.03);
  }
  P.on('co').part(circP(0, 0, 0.27), { c: '#3a2a22', m: MAT.dark, h: 0.52, seam: 0.018 });
  P.part(circP(0, 0, 0.21), { c: '#140a05', m: MAT.lens, h: 0.44, e: hue });
  P.hot(0, 0, 0.26, hue, core, 1);
  for (const r of [0, Math.PI / 2]) { const bar = polyP(rotPts([[-0.21, -0.03], [0.21, -0.03], [0.21, 0.03], [-0.21, 0.03]], r)); P.clip(circP(0, 0, 0.22), Q => Q.part(bar, { c: '#4a3a30', m: MAT.dark, h: 0.56, e: 0 })); }
}
// u_leech — organic parasite: toothed maw + five curling tentacles, green, 5-fold
function drawLeech(P) {
  const hue = '#34e07a', core = '#eafff3';
  const cu = P.only ? 0.30 + P.ph * 1.3 : 0.95;      // the curl of an arm: P.ph 0 stretched … 1 curled
  P.on('te'); for (let i = 0; i < P.few(5); i++) {
    const a0 = i * TAU / 5, L = [], R = [], cl = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8, r = 0.46 + t * 0.52, ang = a0 + t * cu, w = 0.14 * (1 - t * 0.78);
      const c = [Math.sin(ang) * r, -Math.cos(ang) * r];
      const tx = Math.cos(ang) * 0.52 + Math.sin(ang) * cu * r, ty = Math.sin(ang) * 0.52 - Math.cos(ang) * cu * r;   // tangent-ish
      const tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl;
      L.push([c[0] + nx * w, c[1] + ny * w]); R.push([c[0] - nx * w, c[1] - ny * w]); cl.push([c, w]);
    }
    const outline = L.concat(R.reverse());
    P.part(smoothP(outline), { c: '#16241b', m: MAT.flesh, h: 0.18 });
    for (let j = 0; j < cl.length - 1; j++) P.tube(cl[j][0][0], cl[j][0][1], cl[j + 1][0][0], cl[j + 1][0][1], cl[j][1] * 0.95, cl[j][1] * 0.65);
    vein(P, cl.map(q => q[0]), hue, 0.016, true, 0.75);
    for (let j = 1; j < 8; j += 2) { const [c, w] = cl[j]; P.part(ringP(c[0], c[1], w * 0.25, w * 0.42), { c: '#0b130e', m: MAT.flesh }); }
  }
  P.on('bo').part(circP(0, 0, 0.58), { c: rg(-0.2, -0.2, 0.8, [[0, '#22362a'], [1, '#0c1610']]), m: MAT.flesh, h: 0.30, seam: 0.02 });
  for (let i = 0; i < 15; i++) P.seam(smoothP(rotPts([[0, -0.40], [0.03, -0.48], [0, -0.56]], i * TAU / 15), false), 0.016, 0.7);
  P.part(circP(0, 0, 0.36), { c: '#2c4434', m: MAT.flesh, h: 0.42, seam: 0.018 });
  P.on('mw').part(circP(0, 0, 0.30), { c: '#050a07', m: MAT.lens, h: 0.20, e: rg(0, 0, 0.30, [[0, '#000000'], [0.28, '#04140a'], [0.6, hue], [0.85, '#0c4a24'], [1, '#03100a']]) });
  for (const [r0, r1, n, off] of [[0.30, 0.20, 15, 0], [0.22, 0.13, 15, TAU / 30]]) for (let i = 0; i < n; i++) {
    const t = polyP(rotPts([[-0.03, -r0], [0.03, -r0], [0, -r1]], i * TAU / n + off));
    P.part(t, { c: '#d9d0b8', m: MAT.bone, h: { lin: [...rot2([0, -r0], i * TAU / n + off), ...rot2([0, -r1], i * TAU / n + off), 0.46, 0.30] }, e: 0 });
  }
}

// ================================================================ THE VEIL (map 2, release 3.0): living nebula, bioluminescent hulls
// Shared pieces: a tapering tentacle (flesh tube with a lit vein), a fan of them, a rim of small lights.
function tentacle(P, pts, w0, w1, col, hue, lit) {
  const L = [], R = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = w0 + (w1 - w0) * i / (n - 1);
    L.push([pts[i][0] - dy / l * w, pts[i][1] + dx / l * w]); R.push([pts[i][0] + dy / l * w, pts[i][1] - dx / l * w]);
  }
  P.part(smoothP(L.concat(R.reverse())), { c: col, m: MAT.flesh, h: 0.14 });
  for (let i = 0; i < n - 1; i++) P.tube(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], (w0 + (w1 - w0) * i / (n - 1)) * 0.95, w0 * 0.6);
  if (lit) P.glowStroke(smoothP(pts, false), hue, w0 * 0.34, lit);
}
const wave = (x0, y0, len, amp, turns, ph, n, lean) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push([x0 + (lean || 0) * t + Math.sin(ph + t * turns * TAU) * amp * t, y0 + len * t]); } return o; };
function lights(P, pts, r, hue, core, a) { for (const q of pts) { P.part(circP(q[0], q[1], r * 0.62), { c: '#0a1014', m: MAT.lens, e: hue }); P.hot(q[0], q[1], r * 1.7, hue, core, a == null ? 0.9 : a); } }

// ---- drifter — jellyfish: a ribbed glass bell ahead, frilled arms behind (rose)
function drawDrifter(P) {
  const hue = '#ff7fd0', core = '#ffeaf8';
  const pw = P.ph * TAU; P.on('ar'); for (const [x, ph, l] of [[-0.34, 0.4, 0.92], [-0.12, 2.2, 1.04], [0.12, 0.9, 1.0], [0.34, 2.9, 0.88]]) tentacle(P, wave(x, -0.02, l, 0.13, 0.9, ph - pw, 7, x * 0.35), 0.055, 0.012, '#3a1630', hue, 0.75);
  for (const sx of [-1, 1]) tentacle(P, wave(sx * 0.52, -0.08, 0.62, 0.10, 0.8, (sx > 0 ? 0 : 3.1) - pw, 6, sx * 0.20), 0.038, 0.010, '#30122a', hue, 0.5);
  const bell = smoothP([[0, -0.94], [0.42, -0.82], [0.68, -0.46], [0.72, -0.10], [0.52, 0.06], [0.26, -0.02], [0, 0.08], [-0.26, -0.02], [-0.52, 0.06], [-0.72, -0.10], [-0.68, -0.46], [-0.42, -0.82]]);
  P.on('be').part(bell, { c: rg(-0.2, -0.6, 1.0, [[0, '#8a3a74'], [0.6, '#4a1c44'], [1, '#26102a']]), m: MAT.lens, h: { rad: [0, -0.34, 0.80, 0.70, 0.12] }, seam: 0.014 });
  P.clip(bell, Q => {
    for (let i = -3; i <= 3; i++) Q.glowStroke(smoothP([[i * 0.03, -0.90], [i * 0.15, -0.50], [i * 0.20, 0.10]], false), hue, 0.020, 0.55);
    Q.glow(ellP(0, 0.02, 0.76, 0.24), lg(0, -0.20, 0, 0.12, [[0, 'rgba(0,0,0,0)'], [1, hue]]), 0.75);
  });
  P.part(ellP(0, -0.40, 0.25, 0.28), { c: '#5a1f50', m: MAT.lens, h: { max: 0.62 }, e: rg(0, -0.36, 0.30, [[0, '#ff9ad8'], [0.45, '#b04a94'], [1, '#3a1032']]) });
  P.hot(0, -0.38, 0.30, '#c0508f', core, 0.30);
  lights(P, [[-0.60, -0.10], [-0.36, 0.0], [0, 0.03], [0.36, 0.0], [0.60, -0.10]], 0.042, hue, core, 0.8);
}

// ---- needle — a slim silver fish, always seen in schools (ice blue)
function drawNeedle(P) {
  const hue = '#8fe4ff', core = '#f2fcff';
  P.on('ta').part(polyP([[0, 0.42], [0.34, 0.96], [0.10, 0.80], [0, 0.90], [-0.10, 0.80], [-0.34, 0.96]]), { c: '#27414e', m: MAT.chitin, h: 0.16, seam: 0.02 });
  P.on('bo'); for (const sx of [-1, 1]) { const fin = polyP([[sx * 0.12, -0.12], [sx * 0.52, 0.22], [sx * 0.44, 0.34], [sx * 0.12, 0.20]]);
    P.part(fin, { c: '#203844', m: MAT.chitin, h: { lin: [sx * 0.12, 0, sx * 0.5, 0, 0.26, 0.06] }, seam: 0.018 }); P.glowStroke(lineP([[sx * 0.14, -0.06], [sx * 0.48, 0.26]]), hue, 0.026, 0.8); }
  const body = smoothP([[0, -0.98], [0.10, -0.66], [0.20, -0.20], [0.17, 0.24], [0.07, 0.62], [-0.07, 0.62], [-0.17, 0.24], [-0.20, -0.20], [-0.10, -0.66]]);
  P.part(body, { c: lg(0, -0.98, 0, 0.62, [[0, '#d5ecf5'], [0.35, '#6d93a5'], [1, '#26404c']]), m: MAT.ti, h: { tube: [-0.20, 0, 0.20, 0, 0.18, 0.62] }, seam: 0.018 });
  for (let i = 0; i < 4; i++) P.seam(smoothP([[-0.17, -0.28 + i * 0.16], [0, -0.22 + i * 0.16], [0.17, -0.28 + i * 0.16]], false), 0.016, 0.6);
  P.glowStroke(lineP([[0, -0.50], [0, 0.52]]), hue, 0.040, 1);
  for (const sx of [-1, 1]) eye(P, sx * 0.095, -0.48, 0.055, 0.070, hue, core, 0, 1);
  P.hot(0, 0.62, 0.15, hue, core, 0.9);
}

// ---- urchin — a dark core in a crown of spines with lit tips (violet)
function drawUrchin(P) {
  const hue = '#a97bff', core = '#f4ecff';
  for (const [n, r0, r1, w, off, c0, c1] of [[16, 0.40, 0.98, 0.052, 0, '#1a1228', '#5c4a86'], [16, 0.36, 0.80, 0.060, TAU / 32, '#221836', '#7a63ac']]) for (let i = 0; i < n; i++) {
    P.on(r1 > 0.9 ? 's1' : 's2'); const a = off + i * TAU / n, t = rotPts([[-w, -r0], [0, -r1], [w, -r0]], a), b0 = rot2([0, -r0], a), b1 = rot2([0, -r1], a);
    P.part(polyP(t), { c: lg(b0[0], b0[1], b1[0], b1[1], [[0, c0], [1, c1]]), m: MAT.bone, h: { lin: [b0[0], b0[1], b1[0], b1[1], 0.40, 0.08] }, seam: 0.012 });
    if (r1 > 0.9) P.hot(b1[0] * 0.97, b1[1] * 0.97, 0.075, hue, core, 0.75);
  }
  P.on('co').part(circP(0, 0, 0.52), { c: rg(-0.2, -0.22, 0.85, [[0, '#4a3670'], [0.55, '#241838'], [1, '#100a1c']]), m: MAT.chitin, h: { rad: [0, 0, 0.52, 0.86, 0.36] }, seam: 0.02 });
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5; vein(P, rotPts([[0, -0.12], [0.03, -0.28], [0, -0.46]], a), hue, 0.026, true, 0.9); lights(P, rotPts([[0.15, -0.30], [-0.15, -0.30]], a), 0.030, hue, core, 0.6); }
  P.part(circP(0, 0, 0.15), { c: '#0c0716', m: MAT.lens, h: { max: 0.90 }, e: hue }); P.hot(0, 0, 0.22, hue, core, 0.45);
}

// ---- manta — broad blue wings with a lit leading edge, whip tail
function drawManta(P) {
  const hue = '#4f9dff', core = '#e6f2ff';
  P.on('ta'); tentacle(P, [[0, 0.30], [0.03, 0.52], [-0.03, 0.74], [0.02, 0.98]], 0.045, 0.010, '#13233e', hue, 0.8);
  for (const sx of [-1, 1]) {
    P.on(sx < 0 ? 'wL' : 'wR'); const wing = smoothP([[sx * 0.06, -0.52], [sx * 0.40, -0.44], [sx * 0.78, -0.10], [sx * 0.99, 0.32], [sx * 0.72, 0.18], [sx * 0.46, 0.30], [sx * 0.20, 0.42], [sx * 0.04, 0.36]]);
    P.part(wing, { c: lg(sx * 0.05, 0, sx * 0.98, 0.2, [[0, '#2d4a78'], [0.6, '#182b4c'], [1, '#0c1830']]), m: MAT.chitin, h: { lin: [sx * 0.04, 0, sx * 0.95, 0.2, 0.50, 0.05] }, seam: 0.018 });
    for (const t of [0.34, 0.56, 0.76]) P.seam(smoothP([[sx * 0.14, -0.34 + t * 0.3], [sx * (0.2 + t * 0.6), -0.10 + t * 0.24], [sx * (0.18 + t * 0.9), 0.10 + t * 0.18]], false), 0.016, 0.7);
    P.glowStroke(smoothP([[sx * 0.10, -0.50], [sx * 0.40, -0.42], [sx * 0.76, -0.09], [sx * 0.96, 0.28]], false), hue, 0.040, 1);
    lights(P, [[sx * 0.36, -0.10], [sx * 0.54, 0.04], [sx * 0.70, 0.17]], 0.034, hue, core, 0.75);
    P.on('bo').part(smoothP([[sx * 0.05, -0.50], [sx * 0.17, -0.58], [sx * 0.20, -0.86], [sx * 0.12, -0.74], [sx * 0.04, -0.60]]), { c: '#22395f', m: MAT.chitin, h: 0.30, seam: 0.016 });
  }
  P.part(smoothP([[0, -0.60], [0.20, -0.46], [0.22, -0.06], [0.12, 0.34], [0, 0.44], [-0.12, 0.34], [-0.22, -0.06], [-0.20, -0.46]]), { c: lg(0, -0.6, 0, 0.44, [[0, '#3f629a'], [1, '#14243f']]), m: MAT.chitin, h: { rad: [0, -0.10, 0.52, 0.76, 0.40] }, seam: 0.018 });
  vein(P, [[0, -0.34], [0, 0.34]], hue, 0.030, false, 0.9);
  for (const sx of [-1, 1]) eye(P, sx * 0.145, -0.42, 0.060, 0.045, hue, core, sx * 0.4, 1);
}

// ---- spitter — a rooted polyp seen from above: a ring of arms round an acid mouth (lime)
function drawSpitter(P) {
  const hue = '#b8f23a', core = '#fbffe0';
  P.on('ar'); for (let i = 0; i < 9; i++) { const a = i * TAU / 9, q = P.only ? Math.sin(P.ph * TAU - i * TAU * 2 / 9) : 0; tentacle(P, rotPts([[0, -0.40], [0.06 + q * 0.03, -0.58], [0.02 + q * 0.09, -0.76], [-0.08 + q * 0.17, -0.95]], a), 0.085, 0.030, '#2c3a14', hue, 0.55); const t = rot2([-0.08 + q * 0.17, -0.93], a); lights(P, [t], 0.050, hue, core, 0.9); }
  P.on('bo').part(circP(0, 0, 0.54), { c: rg(-0.2, -0.2, 0.8, [[0, '#4a5e22'], [0.6, '#26330f'], [1, '#131b08']]), m: MAT.flesh, h: { rad: [0, 0, 0.54, 0.44, 0.26] }, seam: 0.02 });
  for (let i = 0; i < 18; i++) P.seam(lineP(rotPts([[0, -0.36], [0, -0.52]], i * TAU / 18)), 0.018, 0.7);
  P.on('mo').part(ringP(0, 0, 0.25, 0.38), { c: '#566e26', m: MAT.flesh, h: 0.62, seam: 0.018 });
  P.part(circP(0, 0, 0.26), { c: '#0c1204', m: MAT.lens, h: 0.22, e: rg(0, 0, 0.26, [[0, '#e4ff9a'], [0.30, '#8fc41c'], [0.75, '#3c5408'], [1, '#141c04']]) });
  P.hot(0, 0, 0.26, '#8fc41c', core, 0.35);
  P.on('bo'); lights(P, [0, 1, 2, 3, 4, 5].map(i => rot2([0, -0.45], i * TAU / 6 + 0.26)), 0.026, hue, core, 0.55);
}

// ---- eel — a charged serpent's head and neck (its wake is drawn by the game), yellow
function drawEel(P) {
  const hue = '#ffd84a', core = '#fffbe0';
  P.on('bo'); const spine = []; for (let i = 0; i <= 9; i++) { const t = i / 9; spine.push([Math.sin(t * 5.4 - P.ph * TAU) * (P.only ? 0.21 : 0.17) * t, -0.46 + t * 1.42]); }
  for (const sx of [-1, 1]) P.part(smoothP(spine.map((q, i) => [q[0] + sx * (0.30 - i * 0.020), q[1]]).concat(spine.slice().reverse().map((q) => [q[0], q[1]]))), { c: '#3a3010', m: MAT.flesh, h: 0.10, a: 0.95 });
  tentacle(P, spine, 0.20, 0.045, '#2c2712', hue, 0);
  for (const sx of [-1, 1]) P.glowStroke(smoothP(spine.map((q, i) => [q[0] + sx * (0.29 - i * 0.020), q[1]]), false), hue, 0.026, 0.9);
  for (let i = 1; i < 9; i++) { const q = spine[i]; vein(P, [[q[0] - 0.10, q[1] - 0.03], [q[0], q[1] + 0.05], [q[0] + 0.10, q[1] - 0.03]], hue, 0.030, true, 1); }
  P.on('hd').part(smoothP([[0, -0.99], [0.17, -0.88], [0.27, -0.62], [0.22, -0.36], [0, -0.24], [-0.22, -0.36], [-0.27, -0.62], [-0.17, -0.88]]), { c: rg(-0.1, -0.7, 0.5, [[0, '#6e5e22'], [1, '#231e0c']]), m: MAT.chitin, h: { rad: [0, -0.62, 0.38, 0.80, 0.36] }, seam: 0.018 });
  P.seam(smoothP([[-0.15, -0.86], [0, -0.80], [0.15, -0.86]], false), 0.022);
  vein(P, [[0, -0.74], [0, -0.34]], hue, 0.032, false, 1);
  for (const sx of [-1, 1]) { eye(P, sx * 0.14, -0.66, 0.062, 0.045, hue, core, sx * 0.5, 1); tentacle(P, [[sx * 0.12, -0.92], [sx * 0.24, -0.98], [sx * 0.36, -0.90]], 0.026, 0.008, '#3a3010', hue, 0.8); }
}

// ---- shellback — a crab behind a great shell: the shell is its front (coral)
function drawShellback(P) {
  const hue = '#ff9a5a', core = '#fff0de';
  for (const sx of [-1, 1]) {
    for (let j = 0; j < 4; j++) { P.on((j + (sx > 0 ? 1 : 0)) % 2 ? 'lA' : 'lB'); const y = 0.06 + j * 0.20, k = 1 - j * 0.10; const leg = smoothP([[sx * 0.40, y], [sx * 0.72 * k, y - 0.05], [sx * 0.94 * k, y + 0.16], [sx * 0.84 * k, y + 0.12], [sx * 0.66 * k, y + 0.05], [sx * 0.40, y + 0.10]]);
      P.part(leg, { c: '#4a2418', m: MAT.chitin, h: { lin: [sx * 0.4, 0, sx * 0.95, 0, 0.28, 0.06] }, seam: 0.014 }); }
    P.on(sx < 0 ? 'cL' : 'cR'); const claw = smoothP([[sx * 0.44, -0.30], [sx * 0.76, -0.40], [sx * 0.96, -0.68], [sx * 0.88, -0.94], [sx * 0.78, -0.76], [sx * 0.68, -0.90], [sx * 0.62, -0.62], [sx * 0.42, -0.46]]);
    P.part(claw, { c: rg(sx * 0.7, -0.7, 0.4, [[0, '#a4543a'], [1, '#4a2016']]), m: MAT.chitin, h: { rad: [sx * 0.76, -0.62, 0.36, 0.52, 0.16] }, seam: 0.018 }); P.glowStroke(lineP([[sx * 0.76, -0.74], [sx * 0.72, -0.56]]), hue, 0.026, 0.9);
  }
  P.on('bo').part(ellP(0, 0.36, 0.44, 0.44), { c: rg(-0.1, 0.2, 0.6, [[0, '#7a3a28'], [1, '#2a120c']]), m: MAT.flesh, h: { rad: [0, 0.36, 0.44, 0.46, 0.18] }, seam: 0.018 });
  lights(P, [[-0.18, 0.56], [0, 0.66], [0.18, 0.56], [0, 0.44]], 0.050, hue, core, 1);
  const shell = smoothP([[0, -0.86], [0.44, -0.74], [0.72, -0.34], [0.66, 0.08], [0.34, 0.24], [0, 0.20], [-0.34, 0.24], [-0.66, 0.08], [-0.72, -0.34], [-0.44, -0.74]]);
  P.on('sh').part(shell, { c: rg(-0.22, -0.5, 1.0, [[0, '#f0b48c'], [0.45, '#b0603f'], [1, '#4a2016']]), m: MAT.ivory, h: { rad: [0, -0.24, 0.86, 0.96, 0.30] }, seam: 0.028 });
  P.clip(shell, Q => { for (let i = -4; i <= 4; i++) Q.seam(smoothP([[i * 0.02, 0.22], [i * 0.11, -0.22], [i * 0.20, -0.88]], false), 0.024, 0.9); for (const r of [0.34, 0.60, 0.86]) Q.seam(circP(0, 0.18, r), 0.018, 0.6); });
  for (let i = -2; i <= 2; i++) { const a = i * 0.42, x = Math.sin(a) * 0.86, y = 0.16 - Math.cos(a) * 0.94; P.dome(x * 0.9, y * 0.9 + 0.02, 0.09, 0.09, 0.12); P.hot(x * 0.9, y * 0.9 + 0.02, 0.09, hue, core, 0.45); }
}

// ---- nautilus — a spiral shell with a fringe of feelers, its brood glowing inside (pearl and rust)
function drawNautilus(P) {
  const hue = '#ff9ec2', core = '#fff2f7';
  P.on('fe'); for (let i = 0; i < 7; i++) { const t = i / 6, x = -0.30 - t * 0.02, y0 = 0.10 + t * 0.42, q = (k) => (P.only ? Math.sin(P.ph * TAU - k * 1.1 + i * 0.9) * 0.05 * k : 0); tentacle(P, [[x, y0], [x - 0.24, y0 + 0.04 - t * 0.05 + q(1)], [x - 0.46, y0 + (t - 0.5) * 0.34 + q(2)], [x - 0.64, y0 + (t - 0.5) * 0.62 + q(3)]], 0.048, 0.014, '#4a2230', hue, 0.6); }
  P.on('ho').part(ellP(-0.26, 0.30, 0.22, 0.32, 0.15), { c: '#5e2a3c', m: MAT.flesh, h: { rad: [-0.26, 0.30, 0.32, 0.42, 0.20] }, seam: 0.016 });
  eye(P, -0.32, 0.16, 0.085, 0.085, hue, core, 0, 1);
  P.on('sh').part(circP(0.12, -0.04, 0.80), { c: rg(-0.14, -0.4, 1.3, [[0, '#fbe9da'], [0.5, '#d8a489'], [1, '#6d3a30']]), m: MAT.ivory, h: { rad: [0.12, -0.04, 0.80, 0.78, 0.22] }, seam: 0.026 });
  P.clip(circP(0.12, -0.04, 0.80), Q => {
    for (let i = 0; i < 9; i++) { const a = -2.5 + i * 0.52; Q.part(smoothP([[0.12 + Math.cos(a) * 0.30, -0.04 + Math.sin(a) * 0.30], [0.12 + Math.cos(a + 0.10) * 0.58, -0.04 + Math.sin(a + 0.10) * 0.58], [0.12 + Math.cos(a + 0.03) * 0.84, -0.04 + Math.sin(a + 0.03) * 0.84], [0.12 + Math.cos(a + 0.22) * 0.84, -0.04 + Math.sin(a + 0.22) * 0.84], [0.12 + Math.cos(a + 0.26) * 0.56, -0.04 + Math.sin(a + 0.26) * 0.56]]), { c: '#8f4436', a: 0.85 }); }
    const sp = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = 2.2 - t * 11.2, r = 0.80 * Math.pow(1 - t, 1.25) + 0.03; sp.push([0.12 + Math.cos(a) * r, -0.04 + Math.sin(a) * r]); } Q.seam(smoothP(sp, false), 0.034, 1); Q.glowStroke(smoothP(sp.slice(16), false), hue, 0.020, 0.7);
  });
  P.part(circP(0.12, -0.04, 0.15), { c: '#3a1620', m: MAT.lens, h: { max: 0.84 }, e: hue }); P.hot(0.12, -0.04, 0.26, hue, core, 0.55);
}

// ---- hatchling — a nautilus' young: a bead with two feelers
function drawHatch(P) {
  const hue = '#ff9ec2', core = '#fff2f7';
  P.on('fe'); for (const sx of [-1, 1]) tentacle(P, wave(sx * 0.22, 0.20, 0.72, 0.16, 0.7, (sx > 0 ? 0 : 3.1) - P.ph * TAU, 5, sx * 0.1), 0.09, 0.02, '#5e2a3c', hue, 0.9);
  P.on('be').part(circP(0, -0.20, 0.62), { c: rg(-0.15, -0.4, 0.9, [[0, '#ffe6ee'], [0.5, '#c4788e'], [1, '#5c2636']]), m: MAT.lens, h: { rad: [0, -0.2, 0.62, 0.80, 0.24] }, seam: 0.03 });
  P.hot(0, -0.20, 0.42, hue, core, 0.7);
}

// ---- grasper — heavy squid: mantle behind, arms and two long tendrils ahead (crimson)
function drawGrasper(P) {
  const hue = '#ff4f7d', core = '#ffe6ee';
  for (const sx of [-1, 1]) {
    P.on(sx < 0 ? 'tL' : 'tR'); tentacle(P, [[sx * 0.10, -0.20], [sx * 0.26, -0.52], [sx * 0.16, -0.78], [sx * 0.26, -0.98]], 0.055, 0.030, '#4a1626', hue, 0.8); P.part(ellP(sx * 0.27, -0.92, 0.065, 0.10, sx * 0.4), { c: '#7a2a40', m: MAT.flesh, h: 0.30, seam: 0.014 });
    P.on(sx < 0 ? 'aL' : 'aR'); tentacle(P, [[sx * 0.24, -0.16], [sx * 0.50, -0.40], [sx * 0.56, -0.66], [sx * 0.44, -0.84]], 0.085, 0.022, '#4a1626', hue, 0.55);
    tentacle(P, [[sx * 0.30, -0.06], [sx * 0.66, -0.20], [sx * 0.84, -0.44], [sx * 0.76, -0.66]], 0.085, 0.022, '#431322', hue, 0.55);
    tentacle(P, [[sx * 0.30, 0.06], [sx * 0.68, 0.06], [sx * 0.94, -0.12], [sx * 0.97, -0.34]], 0.075, 0.020, '#3a101d', hue, 0.45);
    P.on(sx < 0 ? 'fL' : 'fR').part(smoothP([[sx * 0.22, 0.46], [sx * 0.62, 0.70], [sx * 0.50, 0.90], [sx * 0.10, 0.90]]), { c: '#5a1c30', m: MAT.flesh, h: { lin: [sx * 0.2, 0, sx * 0.6, 0, 0.34, 0.06] }, seam: 0.018 });
  }
  P.on('ma').part(smoothP([[0, -0.24], [0.32, -0.14], [0.44, 0.18], [0.38, 0.56], [0.18, 0.86], [0, 0.98], [-0.18, 0.86], [-0.38, 0.56], [-0.44, 0.18], [-0.32, -0.14]]), { c: rg(-0.18, 0.1, 1.0, [[0, '#a03a56'], [0.5, '#5a1a2e'], [1, '#260a14']]), m: MAT.chitin, h: { rad: [0, 0.28, 0.72, 0.88, 0.26] }, seam: 0.022 });
  vein(P, [[0, 0.02], [0, 0.84]], hue, 0.034, false, 1);
  for (const sx of [-1, 1]) { for (let j = 0; j < 3; j++) vein(P, [[sx * 0.05, 0.20 + j * 0.18], [sx * 0.20, 0.14 + j * 0.19], [sx * 0.33, 0.22 + j * 0.17]], hue, 0.022, true, 0.75); eye(P, sx * 0.21, -0.03, 0.095, 0.070, hue, core, sx * 0.35, 1); }
}

// ---- angler — a dark maw with a lure light ahead (the hull is near black: only the lure shows from afar)
function drawAngler(P) {
  const hue = '#ffe9a0', core = '#fffdf0', cold = '#3fd6b0';
  for (const sx of [-1, 1]) { P.on(sx < 0 ? 'fL' : 'fR').part(smoothP([[sx * 0.40, 0.04], [sx * 0.82, 0.10], [sx * 0.90, 0.34], [sx * 0.62, 0.36], [sx * 0.38, 0.30]]), { c: '#0f2a2a', m: MAT.flesh, h: { lin: [sx * 0.4, 0, sx * 0.9, 0, 0.26, 0.05] }, seam: 0.016 }); P.glowStroke(smoothP([[sx * 0.46, 0.10], [sx * 0.80, 0.16], [sx * 0.86, 0.30]], false), cold, 0.020, 0.6); }
  P.on('ta').part(smoothP([[0, 0.52], [0.34, 0.92], [0.12, 0.84], [0, 0.98], [-0.12, 0.84], [-0.34, 0.92]]), { c: '#0f2a2a', m: MAT.flesh, h: 0.14, seam: 0.016 });
  P.on('bo').part(smoothP([[0, -0.50], [0.40, -0.46], [0.60, -0.12], [0.50, 0.34], [0.20, 0.64], [0, 0.72], [-0.20, 0.64], [-0.50, 0.34], [-0.60, -0.12], [-0.40, -0.46]]), { c: rg(-0.15, -0.1, 0.9, [[0, '#1f4a48'], [0.6, '#0e2624'], [1, '#061211']]), m: MAT.flesh, h: { rad: [0, 0.02, 0.74, 0.72, 0.18] }, seam: 0.02 });
  P.on('mw').part(smoothP([[-0.46, -0.34], [-0.20, -0.58], [0, -0.62], [0.20, -0.58], [0.46, -0.34], [0.24, -0.16], [0, -0.10], [-0.24, -0.16]]), { c: '#020605', m: MAT.lens, h: 0.16, seam: 0.022, e: rg(0, -0.30, 0.46, [[0, '#0e5a48'], [1, '#000000']]) });
  for (let i = -4; i <= 4; i++) { const x = i * 0.10, y = -0.60 + Math.abs(i) * 0.055; P.on('tu').part(polyP([[x - 0.030, y], [x + 0.030, y], [x, y + 0.20 - Math.abs(i) * 0.012]]), { c: '#e6efe0', m: MAT.bone, h: 0.44 }); if (Math.abs(i) < 4) P.on('tl').part(polyP([[x - 0.026 + 0.05, -0.13 - Math.abs(i) * 0.03], [x + 0.026 + 0.05, -0.13 - Math.abs(i) * 0.03], [x + 0.05, -0.27 - Math.abs(i) * 0.02]]), { c: '#d5e0d0', m: MAT.bone, h: 0.40 }); }
  P.on('bo'); for (const sx of [-1, 1]) { eye(P, sx * 0.36, -0.02, 0.070, 0.070, cold, '#e8fff8', 0, 0.9); lights(P, [[sx * 0.30, 0.24], [sx * 0.20, 0.42]], 0.030, cold, '#e8fff8', 0.6); }
  P.on('lu'); tentacle(P, [[0, 0.02], [0.05, -0.34], [-0.04, -0.66], [0, -0.86]], 0.036, 0.014, '#16302e', hue, 0.7);
  P.part(circP(0, -0.87, 0.085), { c: '#40391a', m: MAT.lens, h: 0.60, e: core }); P.hot(0, -0.87, 0.20, hue, core, 1);
}

// ---- THE VEIL: sector bosses
// an arm that curls away from the hull (as in drawLeech): centre line r0 → r1 turned by `turn`, width w0 → w1
function armCurl(P, a0, r0, r1, turn, w0, w1, col, hue, lit, suck) {
  const L = [], R = [], cl = [], N = 9;
  for (let j = 0; j <= N; j++) {
    const t = j / N, r = r0 + t * (r1 - r0), g = a0 + turn * t * t, w = w0 + (w1 - w0) * t, c = [Math.sin(g) * r, -Math.cos(g) * r];
    const t2 = t + 0.02, r2 = r0 + t2 * (r1 - r0), g2 = a0 + turn * t2 * t2, dx = Math.sin(g2) * r2 - c[0], dy = -Math.cos(g2) * r2 - c[1], l = Math.hypot(dx, dy) || 1;
    L.push([c[0] + dy / l * w, c[1] - dx / l * w]); R.push([c[0] - dy / l * w, c[1] + dx / l * w]); cl.push([c, w]);
  }
  P.part(smoothP(L.concat(R.reverse())), { c: col, m: MAT.flesh, h: 0.18, seam: 0.012 });
  for (let j = 0; j < N; j++) P.tube(cl[j][0][0], cl[j][0][1], cl[j + 1][0][0], cl[j + 1][0][1], cl[j][1] * 0.95, cl[j][1] * 0.65);
  if (suck) for (let j = 1; j < N; j++) { const [c, w] = cl[j]; P.part(ringP(c[0], c[1], w * 0.22, w * 0.46), { c: '#e8c8c0', m: MAT.flesh, a: 0.8 }); }
  if (lit) vein(P, cl.map(q => q[0]), hue, 0.014, true, lit);
  return cl[N][0];
}

// b_matron — Tide Matron: a moon jellyfish from above: ribbed bell, clover core, sixteen frills (rose and pearl), 8-fold
function drawMatron(P) {
  const hue = '#ff7fc8', core = '#ffeefa';
  for (let i = 0; i < (P.only ? 2 : 16); i++) { P.on(i % 2 ? 'f2' : 'f1'); const e = armCurl(P, P.only ? 0 : i * TAU / 16, P.only ? 0.52 : 0.60, i % 2 ? 0.90 : 0.99, P.only ? P.ph * 0.9 - 0.1 : 0.34, 0.050, 0.012, '#4a1c3e', hue, 0.75); P.hot(e[0], e[1], 0.05, hue, core, 0.7); }
  const rim = []; for (let i = 0; i < 48; i++) { const a = i * TAU / 48, r = 0.70 + 0.035 * Math.cos(a * 16); rim.push([Math.sin(a) * r, -Math.cos(a) * r]); }
  P.on('be').part(smoothP(rim), { c: rg(-0.22, -0.24, 1.1, [[0, '#8e4a86'], [0.55, '#4c2350'], [1, '#231029']]), m: MAT.lens, h: { rad: [0, 0, 0.72, 0.72, 0.12] }, seam: 0.018 });
  P.clip(smoothP(rim), Q => { for (let i = 0; i < 16; i++) Q.glowStroke(smoothP(rotPts([[0, -0.36], [0.02, -0.52], [0, -0.72]], i * TAU / 16), false), hue, 0.016, 0.55); Q.glowStroke(circP(0, 0, 0.665), hue, 0.030, 0.6); });
  P.part(ringP(0, 0, 0.40, 0.45), { c: '#7a3a70', m: MAT.flesh, h: 0.66, seam: 0.014 });
  P.on('co'); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8, c = rot2([0, -0.205], a);
    P.part(ellP(c[0], c[1], 0.150, 0.125, a), { c: '#5e2050', m: MAT.flesh, h: { max: 0.74 }, seam: 0.014 });
    P.part(smoothP(rotPts([[0, -0.300], [0.095, -0.255], [0.100, -0.170], [0, -0.120], [-0.100, -0.170], [-0.095, -0.255]], a)), { c: '#2a0c24', m: MAT.lens, h: 0.70, e: rg(c[0], c[1], 0.13, [[0, '#ffb8e4'], [0.6, hue], [1, '#5a1648']]) }); }
  P.part(circP(0, 0, 0.085), { c: '#ffe6f6', m: MAT.lens, h: { max: 0.86 }, e: hue }); P.hot(0, 0, 0.13, hue, core, 0.6);
  P.on('be'); lights(P, ngonPts(8, 0.545, TAU / 16), 0.026, hue, core, 0.7);
}

// b_tyrant — Coral Tyrant: a crown of branching coral round one eye (coral red and violet), 6-fold
function drawTyrant(P) {
  const hue = '#ff6f91', core = '#fff0f3', tip = '#ffc0cc';
  P.on('th'); for (let i = 0; i < P.few(12); i++) { const a = P.only ? 0 : i * TAU / 12 + TAU / 24, b0 = rot2([0, -0.40], a), b1 = rot2([0, -0.90], a);
    P.part(polyP(rotPts([[-0.060, -0.40], [0, -0.88], [0.060, -0.40]], a)), { c: lg(...b0, ...b1, [[0, '#34162c'], [1, '#8a4a78']]), m: MAT.bone, h: { lin: [...b0, ...b1, 0.34, 0.06] }, seam: 0.014 }); P.hot(b1[0] * 0.965, b1[1] * 0.965, 0.045, '#b77bff', '#f3e8ff', 0.8); }
  P.on('br'); for (let i = 0; i < P.few(6); i++) {
    const a = i * TAU / 6, br = (pts, h0) => { const p0 = rot2(pts[0], a), q = rot2(pts[Math.floor(pts.length / 2)], a); P.part(smoothP(rotPts(pts, a)), { c: lg(...p0, ...q, [[0, '#6a2338'], [1, '#e0708a']]), m: MAT.bone, h: { lin: [...p0, ...q, h0, 0.14] }, seam: 0.016 }); };
    br([[-0.10, -0.38], [-0.12, -0.56], [-0.27, -0.72], [-0.31, -0.86], [-0.20, -0.76], [-0.06, -0.66], [0.02, -0.40]], 0.46); br([[0.10, -0.38], [0.02, -0.40], [0.06, -0.66], [0.20, -0.76], [0.31, -0.86], [0.27, -0.72], [0.12, -0.56]], 0.46);
    br([[-0.115, -0.36], [-0.085, -0.66], [-0.075, -0.84], [0, -0.99], [0.075, -0.84], [0.085, -0.66], [0.115, -0.36]], 0.60);
    for (const [x, y, r] of [[0, -0.95, 0.060], [-0.285, -0.82, 0.050], [0.285, -0.82, 0.050]]) { const q = rot2([x, y], a); P.hot(q[0], q[1], r, hue, tip, 0.9); }
    vein(P, rotPts([[0, -0.44], [0.018, -0.62], [0, -0.82]], a), hue, 0.020, true, 0.9);
  }
  P.on('hu').part(circP(0, 0, 0.45), { c: rg(-0.14, -0.16, 0.7, [[0, '#7c3450'], [0.6, '#3c1628'], [1, '#1c0a14']]), m: MAT.chitin, h: { rad: [0, 0, 0.45, 0.70, 0.40] }, seam: 0.022 });
  for (let i = 0; i < 18; i++) { const q = rot2([0, -0.375], i * TAU / 18); P.dome(q[0], q[1], 0.045, 0.045, 0.045); P.seam(circP(q[0], q[1], 0.047), 0.010, 0.6); }
  P.on('ey').part(ringP(0, 0, 0.21, 0.30), { c: '#9a5068', m: MAT.flesh, h: 0.76, seam: 0.018 });
  P.part(circP(0, 0, 0.21), { c: '#12060a', m: MAT.lens, h: 0.62, e: rg(0, 0, 0.21, [[0, '#200810'], [0.30, '#7a1c34'], [0.62, hue], [0.86, tip], [1, '#4a1020']]) });
  for (let i = 0; i < 18; i++) P.occlude(lineP(rotPts([[0, -0.085], [0, -0.19]], i * TAU / 18)), 0.007); P.dome(0, 0, 0.21, 0.21, 0.13);
}

// b_serpent — Volt Serpent: horned head; b_volt — its segments (yellow and storm blue)
function drawSerpent(P) {
  const hue = '#ffd84a', core = '#fffbe2', cold = '#6fd0ff';
  for (const sx of [-1, 1]) {
    P.on(sx < 0 ? 'fL' : 'fR').part(smoothP([[sx * 0.30, -0.10], [sx * 0.66, 0.02], [sx * 0.96, 0.40], [sx * 0.72, 0.32], [sx * 0.74, 0.62], [sx * 0.52, 0.44], [sx * 0.42, 0.74], [sx * 0.24, 0.42]]), { c: lg(sx * 0.3, 0, sx * 0.95, 0.4, [[0, '#3a4a5c'], [1, '#15202c']]), m: MAT.chitin, h: { lin: [sx * 0.3, 0, sx * 0.95, 0.4, 0.40, 0.05] }, seam: 0.016 });
    for (const [x, y] of [[0.94, 0.38], [0.72, 0.58], [0.42, 0.70]]) P.glowStroke(lineP([[sx * 0.32, 0.08], [sx * x, y]]), cold, 0.018, 0.75);
    P.on('hd').part(smoothP([[sx * 0.18, -0.30], [sx * 0.42, -0.36], [sx * 0.66, -0.18], [sx * 0.80, 0.14], [sx * 0.58, -0.02], [sx * 0.34, -0.08]]), { c: lg(sx * 0.2, -0.3, sx * 0.8, 0.14, [[0, '#8a7634'], [1, '#f0dfa0']]), m: MAT.bone, h: { lin: [sx * 0.2, -0.3, sx * 0.8, 0.14, 0.62, 0.10] }, seam: 0.018 });
    P.on(sx < 0 ? 'jL' : 'jR').part(smoothP([[sx * 0.06, -0.62], [sx * 0.24, -0.70], [sx * 0.27, -0.88], [sx * 0.12, -0.99], [sx * 0.15, -0.82]]), { c: '#efe2b0', m: MAT.bone, h: 0.40, seam: 0.014 });
  }
  P.on('nk').part(smoothP([[0, 0.98], [0.24, 0.86], [0.30, 0.40], [0.24, 0], [-0.24, 0], [-0.30, 0.40], [-0.24, 0.86]]), { c: lg(-0.3, 0, 0.3, 0, [[0, '#1c2a38'], [0.5, '#4a6076'], [1, '#1c2a38']]), m: MAT.chitin, h: { tube: [-0.30, 0, 0.30, 0, 0.16, 0.54] }, seam: 0.018 });
  for (const y of [0.52, 0.68, 0.84]) P.seam(smoothP([[-0.27, y - 0.05], [0, y + 0.04], [0.27, y - 0.05]], false), 0.018, 0.8);
  P.on('hd').part(smoothP([[0, -0.86], [0.17, -0.76], [0.30, -0.46], [0.36, -0.12], [0.28, 0.24], [0.12, 0.42], [0, 0.48], [-0.12, 0.42], [-0.28, 0.24], [-0.36, -0.12], [-0.30, -0.46], [-0.17, -0.76]]), { c: rg(-0.12, -0.30, 0.95, [[0, '#6f8aa4'], [0.55, '#33475a'], [1, '#141e28']]), m: MAT.chitin, h: { rad: [0, -0.14, 0.62, 0.92, 0.36] }, seam: 0.022 });
  P.seam(smoothP([[-0.20, -0.62], [0, -0.52], [0.20, -0.62]], false), 0.018); vein(P, [[0, -0.44], [0, 0.40]], hue, 0.032, false, 1);
  for (const sx of [-1, 1]) { vein(P, [[sx * 0.04, 0.06], [sx * 0.17, -0.02], [sx * 0.29, 0.06]], hue, 0.022, true, 0.9); vein(P, [[sx * 0.04, 0.24], [sx * 0.14, 0.18], [sx * 0.22, 0.24]], hue, 0.020, true, 0.8); eye(P, sx * 0.185, -0.30, 0.085, 0.055, hue, core, sx * 0.6, 1); P.hot(sx * 0.07, -0.76, 0.035, hue, core, 0.8); }
}
function drawVoltSeg(P) {
  const hue = '#ffd84a', cold = '#6fd0ff';
  for (const sx of [-1, 1]) { P.on(sx < 0 ? 'fL' : 'fR').part(smoothP([[sx * 0.40, -0.40], [sx * 0.94, 0.10], [sx * 0.66, 0.12], [sx * 0.76, 0.52], [sx * 0.40, 0.36]]), { c: lg(sx * 0.4, 0, sx * 0.94, 0.1, [[0, '#3a4a5c'], [1, '#15202c']]), m: MAT.chitin, h: { lin: [sx * 0.4, 0, sx * 0.94, 0.1, 0.36, 0.05] }, seam: 0.022 }); P.glowStroke(lineP([[sx * 0.46, -0.18], [sx * 0.88, 0.09]]), cold, 0.030, 0.9); P.glowStroke(lineP([[sx * 0.46, 0.10], [sx * 0.72, 0.46]]), cold, 0.026, 0.7); }
  P.on('bo').part(smoothP([[0, -0.84], [0.40, -0.70], [0.54, -0.20], [0.50, 0.40], [0.30, 0.78], [0, 0.88], [-0.30, 0.78], [-0.50, 0.40], [-0.54, -0.20], [-0.40, -0.70]]), { c: rg(-0.15, -0.3, 1.0, [[0, '#64809a'], [0.55, '#30424f'], [1, '#141e28']]), m: MAT.chitin, h: { rad: [0, 0, 0.86, 0.86, 0.26] }, seam: 0.030 });
  P.seam(smoothP([[-0.50, -0.16], [0, 0.06], [0.50, -0.16]], false), 0.030); P.seam(smoothP([[-0.46, 0.28], [0, 0.50], [0.46, 0.28]], false), 0.030); vein(P, [[0, -0.66], [0, 0.70]], hue, 0.052, false, 1); for (const sx of [-1, 1]) vein(P, [[sx * 0.10, -0.40], [sx * 0.34, -0.46]], hue, 0.036, false, 0.8);
}

// b_dread — Dread Manta: armoured wings with three lit rows, twin tails, ram horns (deep blue)
function drawDread(P) {
  const hue = '#4a8dff', core = '#e4eeff', red = '#ff5a7a';
  for (const sx of [-1, 1]) P.on(sx < 0 ? 'tL' : 'tR') && tentacle(P, [[sx * 0.08, 0.28], [sx * 0.16, 0.56], [sx * 0.07, 0.78], [sx * 0.18, 0.99]], 0.050, 0.010, '#101c34', hue, 0.9);
  for (const sx of [-1, 1]) {
    P.on(sx < 0 ? 'wL' : 'wR').part(smoothP([[sx * 0.08, -0.54], [sx * 0.36, -0.60], [sx * 0.74, -0.30], [sx * 0.99, 0.18], [sx * 0.94, 0.42], [sx * 0.78, 0.20], [sx * 0.66, 0.44], [sx * 0.50, 0.22], [sx * 0.36, 0.52], [sx * 0.22, 0.34], [sx * 0.06, 0.42]]), { c: lg(sx * 0.05, 0, sx * 0.98, 0.2, [[0, '#2a4270'], [0.6, '#142444'], [1, '#080f20']]), m: MAT.obsid, h: { lin: [sx * 0.05, 0, sx * 0.96, 0.24, 0.46, 0.06] }, seam: 0.018 });
    for (const [k, w] of [[0, 0.026], [0.13, 0.018], [0.26, 0.018]]) vein(P, [[sx * 0.20, -0.50 + k], [sx * (0.40), -0.50 + k * 1.1], [sx * (0.70 - k * 0.2), -0.24 + k * 0.9], [sx * (0.92 - k * 0.3), 0.18 + k * 0.4]], hue, w, true, 0.95);
    P.part(smoothP([[sx * 0.18, -0.46], [sx * 0.46, -0.42], [sx * 0.60, -0.16], [sx * 0.42, 0.02], [sx * 0.20, -0.04]]), { c: '#223764', m: [0.45, 0.35, 0.6], h: { max: 0.52 }, seam: 0.018 }); P.glowStroke(smoothP([[sx * 0.24, -0.34], [sx * 0.44, -0.30], [sx * 0.52, -0.14]], false), hue, 0.016, 0.8);
    P.on('bo').part(smoothP([[sx * 0.10, -0.50], [sx * 0.24, -0.62], [sx * 0.24, -0.88], [sx * 0.10, -0.98], [sx * 0.14, -0.80], [sx * 0.05, -0.62]]), { c: lg(0, -0.5, 0, -0.98, [[0, '#26395e'], [1, '#a9bde0']]), m: MAT.bone, h: { lin: [0, -0.5, 0, -0.98, 0.56, 0.12] }, seam: 0.016 });
    P.on(sx < 0 ? 'wL' : 'wR'); lights(P, [[sx * 0.30, 0.18], [sx * 0.46, 0.10], [sx * 0.62, 0.12], [sx * 0.78, 0.10]], 0.024, hue, core, 0.7);
  }
  P.on('bo').part(smoothP([[0, -0.68], [0.17, -0.58], [0.25, -0.22], [0.20, 0.18], [0.10, 0.42], [0, 0.50], [-0.10, 0.42], [-0.20, 0.18], [-0.25, -0.22], [-0.17, -0.58]]), { c: rg(-0.08, -0.28, 0.8, [[0, '#4a68a4'], [0.6, '#1e3058'], [1, '#0b1426']]), m: MAT.obsid, h: { rad: [0, -0.12, 0.56, 0.88, 0.44] }, seam: 0.02 });
  for (const y of [-0.16, 0.02, 0.20]) P.seam(smoothP([[-0.20, y - 0.05], [0, y + 0.05], [0.20, y - 0.05]], false), 0.018, 0.9);
  for (const sx of [-1, 1]) { eye(P, sx * 0.115, -0.46, 0.060, 0.038, red, '#fff0f3', sx * 0.55, 1); eye(P, sx * 0.165, -0.32, 0.040, 0.026, red, '#fff0f3', sx * 0.55, 0.8); }
  P.part(circP(0, -0.06, 0.080), { c: '#081024', m: MAT.lens, h: 0.84, e: hue }); P.hot(0, -0.06, 0.12, hue, core, 0.7);
}

// b_brood — Brood Mother: a spiral shell ringed with egg sacs (pearl, rust and rose)
function drawBrood(P) {
  const hue = '#ffb060', core = '#fff6e6', egg = '#ff86b4';
  P.on('ar'); for (let i = 0; i < P.few(11); i++) armCurl(P, i * TAU / 11, 0.56, 0.99, P.only ? P.ph * 1.1 : 0.55, 0.052, 0.014, '#5a2a30', egg, 0.55);
  P.on('sa'); for (let i = 0; i < P.few(11); i++) { const q = rot2([0, -0.70], P.only ? 0 : i * TAU / 11 + 0.18); P.part(circP(q[0], q[1], 0.105), { c: rg(q[0] - 0.03, q[1] - 0.04, 0.16, [[0, '#ffd2e2'], [0.5, '#a84a6c'], [1, '#3e1424']]), m: MAT.lens, h: { rad: [q[0], q[1], 0.105, 0.50, 0.24] }, seam: 0.014 }); P.hot(q[0], q[1], 0.070, egg, '#fff0f6', 0.6); }
  P.on('sh').part(circP(0, 0, 0.64), { c: rg(-0.24, -0.28, 1.1, [[0, '#ffeeda'], [0.45, '#d59a72'], [1, '#5c2c20']]), m: MAT.ivory, h: { rad: [0, 0, 0.64, 0.86, 0.26] }, seam: 0.026 });
  P.clip(circP(0, 0, 0.64), Q => {
    for (let i = 0; i < 13; i++) { const g = i * TAU / 13, pt = (a, r) => [Math.cos(g + a) * r, Math.sin(g + a) * r]; Q.part(smoothP([pt(0, 0.24), pt(0.10, 0.46), pt(0.02, 0.68), pt(0.20, 0.68), pt(0.24, 0.44)]), { c: '#97492c', a: 0.85 }); }
    const sp = []; for (let i = 0; i <= 54; i++) { const t = i / 54, g = 1.2 - t * 14.4, r = 0.645 * Math.pow(1 - t, 1.15) + 0.02; sp.push([Math.cos(g) * r, Math.sin(g) * r]); } Q.seam(smoothP(sp, false), 0.030, 1); Q.glowStroke(smoothP(sp, false), hue, 0.014, 0.85);
  });
  lights(P, ngonPts(11, 0.585, 0.12), 0.022, hue, core, 0.65);
  P.on('co').part(circP(0, 0, 0.150), { c: '#2a0f0a', m: MAT.lens, h: { max: 0.92 }, e: rg(0, 0, 0.15, [[0, '#ffe0b0'], [0.5, hue], [1, '#5a2408']]) }); P.dome(0, 0, 0.150, 0.150, 0.10);
}

// b_lantern — Deep Lantern: a black hull with a wide maw and three lures (lantern gold, cold teal)
function drawLantern(P) {
  const hue = '#ffe28a', core = '#fffdf2', cold = '#35d8b4';
  for (const sx of [-1, 1]) {
    P.on(sx < 0 ? 'fL' : 'fR').part(smoothP([[sx * 0.46, 0], [sx * 0.86, -0.02], [sx * 0.99, 0.26], [sx * 0.80, 0.22], [sx * 0.78, 0.46], [sx * 0.60, 0.34], [sx * 0.42, 0.36]]), { c: '#0d2626', m: MAT.flesh, h: { lin: [sx * 0.45, 0, sx * 0.99, 0.2, 0.30, 0.05] }, seam: 0.016 }); for (const [x, y] of [[0.95, 0.24], [0.76, 0.42]]) P.glowStroke(lineP([[sx * 0.52, 0.12], [sx * x, y]]), cold, 0.014, 0.7);
  }
  P.on('ta').part(smoothP([[0, 0.60], [0.40, 0.98], [0.16, 0.86], [0, 0.96], [-0.16, 0.86], [-0.40, 0.98]]), { c: '#0d2626', m: MAT.flesh, h: 0.14, seam: 0.016 });
  P.on('bo').part(smoothP([[0, -0.52], [0.46, -0.50], [0.70, -0.16], [0.62, 0.30], [0.32, 0.66], [0, 0.78], [-0.32, 0.66], [-0.62, 0.30], [-0.70, -0.16], [-0.46, -0.50]]), { c: rg(-0.18, -0.05, 1.0, [[0, '#1d4b48'], [0.55, '#0c2523'], [1, '#040e0d']]), m: MAT.flesh, h: { rad: [0, 0.06, 0.84, 0.78, 0.20] }, seam: 0.022 });
  for (const [x, y, r] of [[0.30, 0.40, 0.09], [-0.34, 0.34, 0.08], [0.06, 0.52, 0.10], [-0.12, 0.30, 0.07], [0.42, 0.16, 0.07]]) { P.dome(x, y, r, r, r * 0.8); P.seam(circP(x, y, r), 0.012, 0.6); }
  P.on('mw').part(smoothP([[-0.60, -0.28], [-0.34, -0.60], [0, -0.68], [0.34, -0.60], [0.60, -0.28], [0.34, -0.08], [0, -0.02], [-0.34, -0.08]]), { c: '#010504', m: MAT.lens, h: 0.12, seam: 0.026, e: rg(0, -0.26, 0.60, [[0, '#18806a'], [0.6, '#06302a'], [1, '#000000']]) });
  for (let i = -6; i <= 6; i++) { const x = i * 0.092, y = -0.665 + Math.abs(i) * 0.052, l = 0.26 - Math.abs(i) * 0.016; P.on('tu').part(polyP([[x - 0.030, y], [x + 0.030, y], [x * 0.94, y + l]]), { c: '#eef4e6', m: MAT.bone, h: { lin: [x, y, x, y + l, 0.60, 0.30] }, seam: 0.008 }); if (Math.abs(i) < 6) { const x2 = x + 0.046, y2 = -0.045 - Math.abs(i + 0.5) * 0.036; P.on('tl').part(polyP([[x2 - 0.026, y2], [x2 + 0.026, y2], [x2, y2 - 0.19 + Math.abs(i) * 0.010]]), { c: '#dbe6d8', m: MAT.bone, h: 0.46, seam: 0.008 }); } }
  P.on('bo'); for (const sx of [-1, 1]) { eye(P, sx * 0.47, 0.02, 0.085, 0.075, cold, '#e8fff8', 0, 0.95); eye(P, sx * 0.36, 0.17, 0.045, 0.040, cold, '#e8fff8', 0, 0.8); }
  for (const [x, y, k] of [[-0.44, -0.80, 0.085], [0.44, -0.80, 0.085], [0, -0.90, 0.105]]) { P.on(x < 0 ? 'l1' : x > 0 ? 'l2' : 'l3'); tentacle(P, [[x * 0.22, 0.10], [x * 0.55 + (x ? 0 : 0.05), -0.30], [x * 1.05 - (x ? 0 : 0.05), -0.62], [x, y]], 0.034, 0.014, '#16302e', hue, 0.7); P.part(circP(x, y, k), { c: '#40391a', m: MAT.lens, h: 0.62, e: core }); P.hot(x, y, k * 2.1, hue, core, 1); }
}

// ---- THE VEIL: finales
// v_leviathan — an armoured sea dragon's head: four eyes, mandibles, a crest of lit plates (teal hull, magenta light); v_levseg / v_levtail its body
function drawLeviathan(P) {
  const hue = '#ff5ad0', core = '#fff0fb', cold = '#4ff0e0';
  for (const sx of [-1, 1]) {
    for (let j = 0; j < 4; j++) { const y = -0.18 + j * 0.24, k = 0.98 - j * 0.09; P.on((sx < 0 ? 'sL' : 'sR') + (j % 2));
      P.part(smoothP([[sx * 0.30, y], [sx * 0.62 * k, y - 0.10], [sx * k, y + 0.16], [sx * 0.66 * k, y + 0.12], [sx * 0.32, y + 0.20]]), { c: lg(sx * 0.3, y, sx * k, y + 0.16, [[0, '#1c4a4c'], [1, '#7fd8c8']]), m: MAT.bone, h: { lin: [sx * 0.3, y, sx * k, y + 0.16, 0.46, 0.06] }, seam: 0.016 }); P.glowStroke(lineP([[sx * 0.38, y + 0.06], [sx * 0.90 * k, y + 0.13]]), cold, 0.013, 0.8); }
    P.on(sx < 0 ? 'mL' : 'mR').part(smoothP([[sx * 0.12, -0.58], [sx * 0.36, -0.60], [sx * 0.46, -0.80], [sx * 0.30, -0.99], [sx * 0.12, -0.94], [sx * 0.27, -0.84], [sx * 0.24, -0.72]]), { c: lg(0, -0.55, 0, -0.98, [[0, '#2c5a58'], [1, '#f2ead0']]), m: MAT.bone, h: { lin: [0, -0.55, 0, -0.98, 0.56, 0.16] }, seam: 0.018 });
  }
  P.on('hd').part(smoothP([[0, -0.78], [0.22, -0.70], [0.38, -0.46], [0.46, -0.10], [0.42, 0.34], [0.28, 0.74], [0, 0.94], [-0.28, 0.74], [-0.42, 0.34], [-0.46, -0.10], [-0.38, -0.46], [-0.22, -0.70]]), { c: rg(-0.16, -0.26, 1.15, [[0, '#3f8a86'], [0.45, '#1a4648'], [1, '#081c20']]), m: MAT.chitin, h: { rad: [0, 0, 0.90, 0.80, 0.22] }, seam: 0.024 });
  for (let j = 0; j < 5; j++) { const y = 0.76 - j * 0.23, w = 0.24 + Math.sin(j * 0.8 + 0.4) * 0.09, pl = smoothP([[0, y - 0.25], [w * 0.72, y - 0.14], [w, y + 0.04], [0, y + 0.13], [-w, y + 0.04], [-w * 0.72, y - 0.14]]);
    P.part(pl, { c: lg(0, y - 0.25, 0, y + 0.13, [[0, '#56a49c'], [1, '#163c3e']]), m: [0.35, 0.34, 0.7], h: { lin: [0, y - 0.25, 0, y + 0.13, 0.94, 0.62] }, seam: 0.020 }); P.glowStroke(smoothP([[-w * 0.82, y + 0.03], [0, y + 0.10], [w * 0.82, y + 0.03]], false), hue, 0.018, 0.9); }
  P.part(circP(0, -0.40, 0.085), { c: '#2a0a22', m: MAT.lens, h: 0.98, e: hue }); P.hot(0, -0.40, 0.14, hue, core, 0.75);
  for (const sx of [-1, 1]) { eye(P, sx * 0.235, -0.40, 0.090, 0.055, hue, core, sx * 0.55, 1); eye(P, sx * 0.325, -0.20, 0.055, 0.034, hue, core, sx * 0.65, 0.85); P.hot(sx * 0.08, -0.68, 0.030, cold, '#eafffb', 0.8); }
}
function drawLevSeg(P) {
  const hue = '#ff5ad0', cold = '#4ff0e0';
  for (const sx of [-1, 1]) { P.on(sx < 0 ? 'fL' : 'fR').part(smoothP([[sx * 0.42, -0.34], [sx * 0.80, -0.26], [sx * 0.99, 0.22], [sx * 0.72, 0.14], [sx * 0.44, 0.34]]), { c: lg(sx * 0.42, 0, sx * 0.99, 0.2, [[0, '#1c4a4c'], [1, '#8fe4d4']]), m: MAT.bone, h: { lin: [sx * 0.42, 0, sx * 0.99, 0.2, 0.44, 0.06] }, seam: 0.022 }); P.glowStroke(smoothP([[sx * 0.48, -0.16], [sx * 0.76, -0.10], [sx * 0.93, 0.16]], false), cold, 0.024, 0.85); }
  P.on('bo').part(smoothP([[0, -0.90], [0.42, -0.74], [0.60, -0.22], [0.56, 0.38], [0.34, 0.80], [0, 0.92], [-0.34, 0.80], [-0.56, 0.38], [-0.60, -0.22], [-0.42, -0.74]]), { c: rg(-0.18, -0.3, 1.15, [[0, '#3f8a86'], [0.5, '#1a4648'], [1, '#081c20']]), m: MAT.chitin, h: { rad: [0, 0, 0.92, 0.72, 0.20] }, seam: 0.030 });
  for (const [y, w] of [[0.40, 0.42], [-0.04, 0.46]]) { P.part(smoothP([[0, y - 0.50], [w * 0.75, y - 0.30], [w, y + 0.06], [0, y + 0.24], [-w, y + 0.06], [-w * 0.75, y - 0.30]]), { c: lg(0, y - 0.5, 0, y + 0.24, [[0, '#56a49c'], [1, '#163c3e']]), m: [0.35, 0.34, 0.7], h: { lin: [0, y - 0.5, 0, y + 0.24, 0.98, 0.62] }, seam: 0.030 }); P.glowStroke(smoothP([[-w * 0.84, y + 0.05], [0, y + 0.19], [w * 0.84, y + 0.05]], false), hue, 0.036, 0.95); }
}
function drawLevTail(P) {
  const hue = '#ff5ad0', cold = '#4ff0e0';
  for (const sx of [-1, 1]) for (const [x, y, w] of [[0.86, 0.96, 1], [0.92, 0.46, 0.9]]) { P.on(sx < 0 ? 'fL' : 'fR').part(smoothP([[sx * 0.10, y - 0.62], [sx * x * 0.62, y - 0.40], [sx * x, y], [sx * x * 0.56, y - 0.10], [sx * 0.08, y - 0.22]]), { c: lg(sx * 0.1, y - 0.5, sx * x, y, [[0, '#1c4a4c'], [1, '#6fd0c2']]), m: MAT.chitin, h: { lin: [sx * 0.1, y - 0.5, sx * x, y, 0.40, 0.05] }, seam: 0.018 }); for (const t of [0.35, 0.7]) P.glowStroke(lineP([[sx * 0.12, y - 0.5 + t * 0.2], [sx * x * (0.95 - t * 0.2), y - 0.04 - t * 0.02]]), t < 0.5 ? cold : hue, 0.018, 0.75 * w); }
  P.on('bo').part(smoothP([[0, -0.94], [0.30, -0.80], [0.36, -0.36], [0.22, 0.14], [0.08, 0.66], [0, 0.90], [-0.08, 0.66], [-0.22, 0.14], [-0.36, -0.36], [-0.30, -0.80]]), { c: rg(-0.1, -0.5, 1.2, [[0, '#3f8a86'], [0.5, '#1a4648'], [1, '#081c20']]), m: MAT.chitin, h: { tube: [-0.34, 0, 0.34, 0, 0.20, 0.74] }, seam: 0.026 });
  for (const y of [-0.56, -0.24, 0.06]) P.seam(smoothP([[-0.33, y - 0.06], [0, y + 0.06], [0.33, y - 0.06]], false), 0.026, 0.9); vein(P, [[0, -0.76], [0, 0.72]], hue, 0.034, false, 1);
}

// v_kraken — eight suckered arms round a beaked mantle ringed with eyes (abyss violet, amber eyes), 8-fold
function drawKraken(P) {
  const hue = '#b06bff', core = '#fff6e0', amb = '#ffb84a';
  P.on('a2'); for (let i = 0; i < P.few(8); i++) { const e = armCurl(P, P.only ? 0 : i * TAU / 8 + TAU / 16, 0.30, 0.86, P.only ? 0.35 + P.ph * 1.4 : 1.05, 0.060, 0.016, '#241a3c', hue, 0.5, false); P.hot(e[0], e[1], 0.045, hue, '#f4ecff', 0.7); }
  P.on('a1'); for (let i = 0; i < P.few(8); i++) armCurl(P, i * TAU / 8, 0.34, 0.99, P.only ? 0.05 + P.ph * 1.5 : 0.80, 0.125, 0.020, '#3a2a5c', hue, 0.85, true);
  const m = []; for (let i = 0; i < 48; i++) { const a = i * TAU / 48, r = 0.50 + 0.035 * Math.cos(a * 8); m.push([Math.sin(a) * r, -Math.cos(a) * r]); }
  P.on('ma').part(smoothP(m), { c: rg(-0.18, -0.2, 0.9, [[0, '#6a4c9c'], [0.5, '#34224f'], [1, '#150c24']]), m: MAT.flesh, h: { rad: [0, 0, 0.52, 0.76, 0.40] }, seam: 0.024 });
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + TAU / 16; vein(P, rotPts([[0, -0.24], [0.02, -0.34], [0, -0.46]], a), hue, 0.018, true, 0.8); const q = rot2([0, -0.365], i * TAU / 8); eye(P, q[0], q[1], 0.060, 0.040, amb, core, i * TAU / 8, 0.9); }
  P.on('mo').part(circP(0, 0, 0.235), { c: '#4a3468', m: MAT.flesh, h: 0.80, seam: 0.018 });
  for (let i = 0; i < 24; i++) P.seam(lineP(rotPts([[0, -0.175], [0, -0.23]], i * TAU / 24)), 0.012, 0.8);
  P.part(circP(0, 0, 0.17), { c: '#0c0614', m: MAT.lens, h: 0.52, e: rg(0, 0, 0.17, [[0, '#ffe2a0'], [0.4, amb], [1, '#40200a']]) });
  P.on('bk'); for (let i = 0; i < P.few(4); i++) { const a = i * TAU / 4; P.part(smoothP(rotPts([[-0.105, -0.155], [0, -0.185], [0.105, -0.155], [0.040, -0.060], [0, -0.012], [-0.040, -0.060]], a)), { c: lg(...rot2([0, -0.18], a), ...rot2([0, 0], a), [[0, '#f0e2c4'], [1, '#6e5a3c']]), m: MAT.bone, h: { lin: [...rot2([0, -0.18], a), ...rot2([0, 0], a), 0.70, 0.98] }, seam: 0.014 }); }
}

// v_queen — Abyss Queen: a crowned lotus of lit fins round a bright core (royal violet and gold), 6-fold
function drawQueen(P) {
  const hue = '#c77bff', core = '#fffaf0', gold = '#ffcf6a';
  P.on('p2'); for (let i = 0; i < P.few(12); i++) { const a = P.only ? 0 : i * TAU / 12 + TAU / 24, b0 = rot2([0, -0.34], a), b1 = rot2([0, -0.90], a);
    P.part(smoothP(rotPts([[-0.06, -0.36], [-0.155, -0.62], [-0.07, -0.86], [0, -0.92], [0.07, -0.86], [0.155, -0.62], [0.06, -0.36]], a)), { c: lg(...b0, ...b1, [[0, '#2a1244'], [1, '#6a34a0']]), m: MAT.lens, h: { lin: [...b0, ...b1, 0.30, 0.08] }, seam: 0.012 });
    for (const x of [-0.07, 0, 0.07]) P.glowStroke(smoothP(rotPts([[x * 0.4, -0.42], [x * 1.2, -0.64], [x * 0.5, -0.88]], a), false), hue, 0.012, 0.75); }
  for (let i = 0; i < P.few(6); i++) { P.on('p1'); const a = i * TAU / 6, b0 = rot2([0, -0.34], a), b1 = rot2([0, -0.99], a), p0 = rot2([-0.10, -0.6], a), p1 = rot2([0.10, -0.6], a);
    P.part(smoothP(rotPts([[-0.09, -0.34], [-0.115, -0.60], [-0.045, -0.84], [0, -0.99], [0.045, -0.84], [0.115, -0.60], [0.09, -0.34]], a)), { c: lg(...b0, ...b1, [[0, '#6a4a22'], [0.6, '#c89a4a'], [1, '#ffe9b0']]), m: MAT.gold, h: { tube: [p0[0], p0[1], p1[0], p1[1], 0.30, 0.62] }, seam: 0.016 });
    vein(P, rotPts([[0, -0.42], [0, -0.84]], a), hue, 0.022, false, 1); const t = rot2([0, -0.95], a); P.hot(t[0], t[1], 0.055, gold, core, 0.9);
    P.on('bd'); const g = rot2([0, -0.555], P.only ? 0 : a + TAU / 12); P.part(circP(g[0], g[1], 0.055), { c: '#ffe0f0', m: MAT.lens, h: { max: 0.52 }, e: '#ff7fc8' }); P.hot(g[0], g[1], 0.065, '#ff7fc8', core, 0.6); }
  P.on('hu').part(circP(0, 0, 0.40), { c: rg(-0.14, -0.16, 0.66, [[0, '#6a3f92'], [0.6, '#341a50'], [1, '#160a24']]), m: MAT.chitin, h: { rad: [0, 0, 0.40, 0.72, 0.44] }, seam: 0.022 });
  P.part(ringP(0, 0, 0.275, 0.325), { c: '#d8a850', m: MAT.gold, h: 0.80, seam: 0.014 }); P.rivets(ngonPts(18, 0.30, 0), 0.013, 0.014);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + TAU / 12; P.part(polyP(rotPts([[-0.05, -0.31], [0, -0.45], [0.05, -0.31]], a)), { c: '#ffdf90', m: MAT.gold, h: 0.84, seam: 0.012 }); }
  P.on('ir').part(circP(0, 0, 0.255), { c: '#12061c', m: MAT.lens, h: 0.60, e: rg(0, 0, 0.255, [[0, '#ffe8ff'], [0.22, '#d79aff'], [0.6, '#7a2fc0'], [1, '#22083c']]) });
  for (let i = 0; i < 12; i++) P.occlude(smoothP(rotPts([[0, -0.09], [0.022, -0.17], [0, -0.245]], i * TAU / 12), false), 0.010); P.dome(0, 0, 0.255, 0.255, 0.16);
}

// ================================================================ PICKUPS & PROJECTILES
function drawCoin(P) {
  P.part(circP(0, 0, 0.96), { c: '#f2b938', m: MAT.gold, h: 0.30 });
  for (let i = 0; i < 36; i++) { const a = i * TAU / 36; P.seam(lineP([[Math.cos(a) * 0.86, Math.sin(a) * 0.86], [Math.cos(a) * 0.97, Math.sin(a) * 0.97]]), 0.04, 0.7); }
  P.part(circP(0, 0, 0.80), { c: '#ffc845', m: MAT.gold, h: 0.40, seam: 0.03 });
  P.part(circP(0, 0, 0.66), { c: '#e9a92c', m: MAT.gold, h: 0.26, seam: 0.02 });
  P.part(starP(5, 0.54, 0.23), { c: '#ffd75e', m: MAT.gold, h: { rad: [0, -0.02, 0.56, 0.60, 0.32, 'cone'] } });
}
function drawGem(P) {
  const O = [[0, -0.96], [0.56, -0.44], [0.56, 0.44], [0, 0.96], [-0.56, 0.44], [-0.56, -0.44]];
  const T = [[0, -0.44], [0.25, -0.20], [0.25, 0.22], [0, 0.46], [-0.25, 0.22], [-0.25, -0.20]];
  const tones = ['#2ee6bf', '#1fc9a6', '#12957c', '#0d7a66', '#159e84', '#27d6b4'];
  P.part(polyP(O), { c: '#0f8a72', m: [0, 0.1, 1], h: 0.1 });
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; P.facet([O[i], O[j], T[j], T[i]], [0.10, 0.10, 0.62, 0.62], { c: tones[i], m: [0, 0.1, 1], seam: 0.03, seamD: 0.35 }); }
  P.part(polyP(T), { c: '#3cf2cc', m: [0, 0.08, 1], h: 0.62, seam: 0.03, seamD: 0.35 });
  P.glow(polyP(O), rg(0.05, 0.12, 0.9, [[0, '#d6fff6'], [0.35, '#3ff0c0'], [1, 'rgba(0,0,0,0)']]), 0.8);
  P.glow(polyP([[0, -0.84], [-0.46, -0.40], [-0.20, -0.22], [0, -0.40]]), 'rgba(220,255,248,0.9)', 0.5);   // lit crown facet
}
function drawMissile(P) {
  P.part(bothP([[0.13, 0.12], [0.44, 0.50], [0.44, 0.66], [0.13, 0.52]]), { c: HULL.c, m: MAT.gun, h: { lin: [0.13, 0, 0.44, 0, 0.36, 0.10] }, seam: 0.03 });
  P.part(rrectP(-0.17, -0.60, 0.34, 1.12, 0.10), { c: '#b3bdcc', m: MAT.ti, h: { tube: [-0.17, 0, 0.17, 0, 0.22, 0.62] }, seam: 0.03 });
  P.part(symP([[0, -0.99], [0.08, -0.82], [0.15, -0.64], [0.17, -0.56], [0, -0.56]]), { c: HULL.d, m: MAT.gun, h: { tube: [-0.17, 0, 0.17, 0, 0.22, 0.62] } });
  P.part(rrectP(-0.17, -0.50, 0.34, 0.09, 0.02), { c: NOVA.amber, m: MAT.paint, e: 'rgba(255,154,60,0.55)' });
  P.seam(lineP([[-0.16, 0.06], [0.16, 0.06]]), 0.03);
  nozzle(P, 0, 0.56, 0.12, 1.5);
  P.hot(0, 0.80, 0.27, NOVA.amber, NOVA.core, 1);
}

// ---- the pilot's arms (release 3.4): solid pieces of weapons and ultimates. 24 to 90 px on the screen, so each one is told by its outline.
// arms.js places and turns them; what is only light (bolts, rings, arcs) is drawn there.
const hexP = (r, x, y, p) => { const a = []; for (let i = 0; i < 6; i++) a.push([(x || 0) + Math.cos(i * TAU / 6) * r, (y || 0) + Math.sin(i * TAU / 6) * r]); return polyP(a, p); };   // flat side ahead
const CRESCENT = 'M-0.381 -0.859A0.94 0.94 0 1 1 -0.381 0.859A0.86 0.86 0 0 0 -0.381 -0.859Z';      // thick in the middle, two horns
function drawDragon(P) {                       // the warheads of the Rail Dragons: a dragon's head on a missile, horns swept back, bat wings for fins
  const W = [[0.10, -0.10], [0.92, 0.22], [0.70, 0.36], [0.78, 0.66], [0.50, 0.54], [0.44, 0.84], [0.10, 0.56]];
  P.part(bothP(W), { c: '#8e2114', m: MAT.paint, h: { lin: [0.10, 0, 0.92, 0, 0.34, 0.06] }, seam: 0.035 });
  P.part(bothP([[0.10, -0.10], [0.92, 0.22], [0.80, 0.24], [0.12, 0.04]]), { c: '#ff9a2b', m: MAT.paint });
  P.seam(bothLine([[0.14, 0.02], [0.70, 0.36]]), 0.035); P.seam(bothLine([[0.13, 0.14], [0.50, 0.54]]), 0.035);
  P.part(rrectP(-0.17, -0.34, 0.34, 1.02, 0.13), { c: '#c8401c', m: MAT.paint, h: { tube: [-0.17, 0, 0.17, 0, 0.26, 0.62] }, seam: 0.03 });
  P.part(symP([[0, -0.24], [0.085, -0.16], [0.085, 0.50], [0, 0.58]]), { c: '#ffd27a', m: MAT.ivory });
  for (const y of [-0.06, 0.12, 0.30, 0.46]) P.seam(lineP([[-0.09, y], [0.09, y]]), 0.028);
  P.part(bothP([[0.10, -0.62], [0.24, -0.62], [0.52, -0.30], [0.60, -0.02], [0.40, -0.18], [0.16, -0.38]]), { c: '#ffe9bd', m: MAT.bone, h: { lin: [0.1, -0.6, 0.6, 0, 0.60, 0.30] }, seam: 0.025 });
  P.part(symP([[0, -1.0], [0.11, -0.94], [0.15, -0.76], [0.27, -0.60], [0.25, -0.38], [0.12, -0.24]]), { c: '#e2541f', m: MAT.paint, h: { rad: [0, -0.58, 0.44, 0.78, 0.34, 'dome'] }, seam: 0.03 });
  P.groove([[0, -0.94], [0, -0.60]], 0.03);
  for (const sx of [-1, 1]) { P.part(polyP([[sx * 0.08, -0.62], [sx * 0.23, -0.56], [sx * 0.16, -0.48]]), { c: '#2a0a06', m: MAT.dark, e: '#ffd23f' }); P.hot(sx * 0.15, -0.56, 0.12, '#ffb52e', '#fff6d0', 0.9); }
  nozzle(P, 0, 0.74, 0.12, 1.6); P.hot(0, 0.90, 0.20, NOVA.amber, NOVA.core, 1);
}
function drawHunter(P) {                       // Hunter-Killer: a heavy missile, an eye for a nose, four blades for fins
  P.part(bothP([[0.12, 0.10], [0.50, 0.60], [0.54, 0.98], [0.32, 0.74], [0.12, 0.78]]), { c: '#5a6272', m: MAT.gun, h: { lin: [0.12, 0, 0.54, 0, 0.34, 0.06] }, seam: 0.035 });
  P.part(bothP([[0.34, 0.39], [0.50, 0.60], [0.54, 0.98], [0.42, 0.70]]), { c: '#ffa51f', m: MAT.paint, e: 'rgba(255,150,40,0.35)' });
  P.part(bothP([[0.14, -0.56], [0.36, -0.36], [0.34, -0.18], [0.14, -0.30]]), { c: '#ffa51f', m: MAT.paint, h: { lin: [0.14, 0, 0.36, 0, 0.36, 0.10] }, seam: 0.03 });
  P.part(rrectP(-0.19, -0.66, 0.38, 1.36, 0.10), { c: '#c6cfdd', m: MAT.ti, h: { tube: [-0.19, 0, 0.19, 0, 0.26, 0.66] }, seam: 0.035 });
  P.part(symP([[0, -0.36], [0.075, -0.30], [0.075, 0.46], [0, 0.54]]), { c: '#39425a', m: MAT.dark, h: 0.60 });
  for (const y of [-0.12, 0.10, 0.32]) P.part(polyP([[-0.19, y - 0.045], [0, y - 0.13], [0.19, y - 0.045], [0.19, y + 0.035], [0, y - 0.05], [-0.19, y + 0.035]]), { c: '#ffa51f', m: MAT.paint });
  P.part(symP([[0, -1.0], [0.12, -0.92], [0.20, -0.74], [0.20, -0.60], [0, -0.56]]), { c: '#262d3c', m: MAT.lens, h: { rad: [0, -0.68, 0.34, 0.72, 0.36, 'dome'] }, seam: 0.03 });
  P.part(circP(0, -0.76, 0.105), { c: '#ffe08a', m: MAT.lens, e: '#ffcf3a', h: 0.74 }); P.hot(0, -0.76, 0.17, '#ffb02e', '#fff6d0', 0.95);
  nozzle(P, 0, 0.76, 0.14, 1.6); P.hot(0, 0.92, 0.22, NOVA.amber, NOVA.core, 1);
}
function drawCluster(P) {                      // Cluster Warheads: a fat pod with three warheads in its mouth
  P.part(bothP([[0.30, 0.22], [0.78, 0.50], [0.80, 0.86], [0.30, 0.74]]), { c: '#6d5434', m: MAT.gun, h: { lin: [0.30, 0, 0.80, 0, 0.34, 0.08] }, seam: 0.035 });
  for (const q of [[-0.30, -0.56], [0.30, -0.56], [0, -0.70]]) { P.part(rrectP(q[0] - 0.19, q[1] - 0.04, 0.38, 0.40, 0.04), { c: '#8b93a4', m: MAT.ti, h: { tube: [q[0] - 0.19, 0, q[0] + 0.19, 0, 0.20, 0.50] }, seam: 0.03 }); P.part(circP(q[0], q[1], 0.215), { c: '#ff9a2e', m: MAT.paint, h: 0.52, seam: 0.03 }); P.dome(q[0], q[1], 0.215, 0.215, 0.24); P.hot(q[0], q[1] - 0.07, 0.13, '#ffcf6a', '#fff6d8', 0.75); }
  P.part(symP([[0.20, -0.40], [0.50, -0.34], [0.54, 0.10], [0.46, 0.60], [0.28, 0.76]]), { c: '#e8d6b0', m: MAT.ivory, h: { tube: [-0.54, 0, 0.54, 0, 0.24, 0.64] }, seam: 0.035 });
  P.part(rrectP(-0.525, -0.10, 1.05, 0.16, 0.03), { c: '#ff9a2e', m: MAT.paint }); P.seam(lineP([[-0.50, 0.30], [0.50, 0.30]]), 0.03);
  for (const x of [-0.26, 0, 0.26]) P.seam(lineP([[x, -0.36], [x * 1.05, -0.12]]), 0.03);
  P.rivets([[-0.36, 0.18], [0, 0.18], [0.36, 0.18]], 0.035, 0.03);
  nozzle(P, 0, 0.78, 0.17, 1.6); P.hot(0, 0.94, 0.24, NOVA.amber, NOVA.core, 1);
}
function drawWyvern(P) {                       // Wyvern Pair: seen from above, wide leather wings on three fingers, a long neck, a barbed tail
  const W = [[0.08, -0.26], [0.30, -0.52], [0.60, -0.60], [0.99, -0.30], [0.86, -0.10], [0.90, 0.22], [0.64, 0.02], [0.56, 0.36], [0.36, 0.12], [0.24, 0.40], [0.08, 0.26]];
  P.part(bothP(W), { c: '#1c8f86', m: MAT.paint, h: { lin: [0.08, 0, 0.98, 0, 0.36, 0.05] }, seam: 0.03 });
  P.glow(bothP(W), rg(0, 0.10, 0.95, [[0, 'rgba(255,190,70,0.85)'], [0.55, 'rgba(120,240,200,0.30)'], [1, 'rgba(20,120,110,0)']]), 0.8);
  P.part(bothP([[0.10, -0.30], [0.30, -0.54], [0.60, -0.62], [0.99, -0.30], [0.58, -0.50], [0.32, -0.42], [0.12, -0.16]]), { c: '#ffd58a', m: MAT.bone, h: 0.52, seam: 0.02 });
  for (const q of [[0.90, 0.22], [0.56, 0.36], [0.24, 0.40]]) P.seam(bothLine([[0.54, -0.50], q]), 0.045);
  P.part(symP([[0, -0.66], [0.10, -0.56], [0.09, -0.36], [0.17, -0.14], [0.16, 0.12], [0.08, 0.36], [0.05, 0.72], [0, 0.80]]), { c: '#12635f', m: MAT.paint, h: { tube: [-0.17, 0, 0.17, 0, 0.30, 0.66] }, seam: 0.03 });
  P.part(polyP([[0, 0.64], [0.15, 0.82], [0.045, 0.84], [0, 0.99], [-0.045, 0.84], [-0.15, 0.82]]), { c: '#ffd58a', m: MAT.bone, h: 0.40, seam: 0.02 });
  for (const y of [-0.40, -0.22, -0.04, 0.14, 0.32]) P.part(polyP([[0, y - 0.09], [0.05, y + 0.05], [-0.05, y + 0.05]]), { c: '#ffd58a', m: MAT.bone, h: 0.72 });
  P.part(bothP([[0.06, -0.80], [0.16, -0.76], [0.30, -0.50], [0.13, -0.62]]), { c: '#ffe9bd', m: MAT.bone, h: 0.60, seam: 0.02 });
  P.part(symP([[0, -1.0], [0.07, -0.95], [0.13, -0.80], [0.12, -0.64], [0, -0.56]]), { c: '#1c8f86', m: MAT.paint, h: { rad: [0, -0.76, 0.26, 0.80, 0.42, 'dome'] }, seam: 0.03 });
  for (const sx of [-1, 1]) P.hot(sx * 0.075, -0.76, 0.075, '#ffb52e', '#fff6d0', 1);
}
function drawRailDragon(P) {                   // Rail Dragons: a dragon in armour. The two rails of a gun reach far ahead of its head, glowing coils between them; copper wings swept back like a jet's
  const W = [[0.10, -0.14], [0.32, -0.16], [1.0, 0.58], [0.71, 0.44], [0.68, 0.76], [0.44, 0.40], [0.36, 0.64], [0.11, 0.26]];
  P.part(bothP(W), { c: '#8a3c1c', m: MAT.paint, h: { lin: [0.10, 0, 1.0, 0, 0.40, 0.05] }, seam: 0.03 });
  P.part(bothP([[0.09, -0.22], [0.36, -0.24], [1.0, 0.58], [0.36, -0.03], [0.12, -0.02]]), { c: '#e0a45c', m: MAT.gold, h: 0.54, seam: 0.022 });
  for (const q of [[[0.42, 0.02], [0.68, 0.76]], [[0.24, 0.02], [0.36, 0.64]]]) P.seam(bothLine(q), 0.045);
  P.part(polyP([[0, 0.58], [0.17, 0.82], [0.12, 1.0], [0, 0.84], [-0.12, 1.0], [-0.17, 0.82]]), { c: '#e0a45c', m: MAT.gold, h: 0.42, seam: 0.02 });
  P.part(symP([[0, -0.42], [0.13, -0.34], [0.165, -0.06], [0.125, 0.26], [0.07, 0.52], [0.045, 0.72], [0, 0.76]]), { c: '#4c566b', m: MAT.gun, h: { tube: [-0.17, 0, 0.17, 0, 0.28, 0.68] }, seam: 0.03 });
  for (const [y, w] of [[-0.12, 0.10], [0.04, 0.09], [0.20, 0.075]]) P.part(rrectP(-w, y - 0.03, w * 2, 0.06, 0.022), { c: '#c8ffdf', m: MAT.lens, e: '#34e07a', h: 0.70 });
  P.part(bothP([[0.13, -0.50], [0.38, -0.36], [0.36, -0.06], [0.25, -0.27], [0.12, -0.33]]), { c: '#ffe9bd', m: MAT.bone, h: 0.60, seam: 0.02 });
  for (const y of [-0.68, -0.80, -0.92]) P.part(rrectP(-0.10, y - 0.022, 0.20, 0.044, 0.016), { c: '#c8ffdf', m: MAT.lens, e: '#34e07a', h: 0.5 });
  P.part(bothP([[0.055, -0.46], [0.175, -0.52], [0.17, -0.94], [0.125, -1.0], [0.075, -0.96]]), { c: '#dfe7f2', m: MAT.ti, h: { tube: [0.055, 0, 0.175, 0, 0.30, 0.62] }, seam: 0.024 });
  P.part(symP([[0, -0.60], [0.11, -0.58], [0.20, -0.44], [0.16, -0.31], [0.07, -0.25], [0, -0.24]]), { c: '#a84a20', m: MAT.paint, h: { rad: [0, -0.42, 0.24, 0.84, 0.44, 'dome'] }, seam: 0.03 });
  P.hot(0, -0.80, 0.10, '#34e07a', '#eafff2', 1);
  for (const sx of [-1, 1]) { P.part(polyP([[sx * 0.05, -0.48], [sx * 0.15, -0.44], [sx * 0.08, -0.37]]), { c: '#2a0a06', m: MAT.dark, e: '#ffd23f' }); P.hot(sx * 0.10, -0.43, 0.06, '#ffb52e', '#fff6d0', 1); }
}
function drawBlade(P) {                        // Halo of Ruin, the inner ring: a moon blade - a broad golden edge, white-hot outside, on a grip with a burning core
  const c = new Path2D(CRESCENT);
  P.part(rrectP(-0.15, -0.74, 0.13, 1.48, 0.05), { c: '#6b4416', m: MAT.gold, h: { tube: [-0.15, 0, -0.02, 0, 0.16, 0.40] }, seam: 0.03 });
  for (const y of [-0.50, -0.36, 0.36, 0.50]) P.seam(lineP([[-0.15, y], [-0.02, y]]), 0.03);
  P.part(c, { c: '#e8a728', m: MAT.gold, h: { rad: [-0.42, 0, 1.36, 0.10, 0.62, 'cone'] }, seam: 0.03 });
  P.clip(c, Q => { Q.part(ringP(0, 0, 0.76, 0.96), { c: '#fff0b4', m: MAT.gold, h: { rad: [0, 0, 0.96, 0.06, 0.66, 'cone'] } }); Q.seam(circP(0, 0, 0.76), 0.035); });
  P.groove([[0.52, -0.34], [0.60, 0], [0.52, 0.34]], 0.05);
  P.glowStroke(new Path2D('M-0.381 -0.859A0.94 0.94 0 1 1 -0.381 0.859'), '#ffb52e', 0.045, 0.85);
  P.part(circP(-0.085, 0, 0.21), { c: '#8a5a14', m: MAT.gold, h: 0.52, seam: 0.035 }); P.part(circP(-0.085, 0, 0.12), { c: '#fff1d6', m: MAT.lens, e: '#ffcf6a', h: 0.58 }); P.hot(-0.085, 0, 0.22, '#ff9a3c', '#fff6e0', 0.8);
}
function drawGlaive(P) {                       // Halo of Ruin, the outer ring: two crimson hooks round a hub
  const hook = [[0.10, -0.16], [0.52, -0.26], [0.84, -0.02], [0.90, 0.42], [0.62, 0.78], [0.70, 0.40], [0.52, 0.18], [0.12, 0.18]];
  P.part(radialP(hook, 2, 0, true), { c: '#c23a18', m: MAT.paint, h: { rad: [0, 0, 1, 0.56, 0.16, 'cone'] }, seam: 0.03 });
  const e = [[0.52, -0.26], [0.84, -0.02], [0.90, 0.42], [0.62, 0.78], [0.80, 0.42], [0.72, 0.08], [0.50, -0.12]];
  P.part(radialP(e, 2, 0, true), { c: '#ffb347', m: MAT.gold, h: 0.5 }); P.glow(radialP(e, 2, 0, true), '#ff7a1f', 0.75);
  P.part(circP(0, 0, 0.27), { c: '#7a4a10', m: MAT.gold, h: 0.56, seam: 0.03 }); P.part(circP(0, 0, 0.16), { c: '#fff1d6', m: MAT.lens, e: '#ffcf6a', h: 0.62 }); P.hot(0, 0, 0.26, '#ff9a3c', '#fff6e0', 0.8);
}
function drawPlate(P) {                        // Bulwark Ring: a shield plate, flat side out
  P.part(hexP(0.94), { c: HULL.a, m: MAT.ti, h: { rad: [0, 0, 0.96, 0.52, 0.12, 'cone'] }, seam: 0.03 });
  P.part(hexP(0.70), { c: '#0b2a38', m: MAT.lens, h: 0.30, seam: 0.05 });
  P.glow(hexP(0.70), rg(0, -0.30, 1.05, [[0, '#d8fbff'], [0.35, '#3fd6ff'], [1, 'rgba(0,60,90,0.25)']]), 0.85);
  for (let i = 0; i < 3; i++) { const a = -Math.PI / 6 + i * TAU / 3 + Math.PI / 3, c = Math.cos(a), n = Math.sin(a); P.occlude(lineP([[0, 0], [c * 0.62, n * 0.62]]), 0.09); P.part(polyP([[-n * 0.045, c * 0.045], [c * 0.62 - n * 0.045, n * 0.62 + c * 0.045], [c * 0.62 + n * 0.045, n * 0.62 - c * 0.045], [n * 0.045, -c * 0.045]]), { c: HULL.a, m: MAT.ti, h: 0.44 }); }
  P.part(polyP([[-0.52, -0.92], [0.52, -0.92], [0.62, -0.72], [-0.62, -0.72]]), { c: '#e8f1fb', m: MAT.ti, h: 0.66, seam: 0.03 });
}
function drawGoldPlate(P) {                    // Citadel: the plate in gold, a blade on each side
  const w = [[0.42, -0.62], [0.74, -0.66], [0.98, -0.28], [0.96, 0.24], [0.70, 0.74], [0.78, 0.22], [0.62, -0.06], [0.44, 0.10]];
  P.part(smoothP(w), { c: '#f0b433', m: MAT.gold, h: { lin: [0.42, 0, 0.98, 0, 0.42, 0.10] }, seam: 0.03 }); P.part(smoothP(mirX(w)), { c: '#f0b433', m: MAT.gold, h: { lin: [-0.42, 0, -0.98, 0, 0.42, 0.10] }, seam: 0.03 });
  P.part(hexP(0.70), { c: '#f7c64a', m: MAT.gold, h: { rad: [0, 0, 0.72, 0.62, 0.24, 'cone'] }, seam: 0.035 });
  P.part(hexP(0.46), { c: '#4a2a08', m: MAT.lens, h: 0.44, seam: 0.05 }); P.glow(hexP(0.46), rg(0, -0.1, 0.6, [[0, '#fffbe6'], [0.45, '#ffd76a'], [1, 'rgba(160,80,0,0.35)']]), 0.95);
  P.part(polyP([[-0.38, -0.86], [0.38, -0.86], [0.46, -0.66], [-0.46, -0.66]]), { c: '#fff0b8', m: MAT.gold, h: 0.70, seam: 0.03 });
}
function drawMoon(P) {                         // Twin Orbit, the outer ring: a small planet with a ring of its own
  const t = -0.38, ring = (a0, a1) => { const p = new Path2D(); p.ellipse(0, 0, 0.98, 0.34, t, a0, a1); p.ellipse(0, 0, 0.72, 0.20, t, a1, a0, true); p.closePath(); return p; };
  P.part(ring(Math.PI, TAU), { c: '#f7c6ec', m: MAT.ti, h: 0.20, seam: 0.02 });
  P.part(circP(0, 0, 0.56), { c: '#d23ab0', m: MAT.lens, h: 0.12 }); P.dome(0, 0, 0.56, 0.56, 0.52);
  P.clip(circP(0, 0, 0.56), Q => { Q.stroke(new Path2D('M-0.6 -0.16Q0 0.10 0.6 -0.30'), '#ff9be6', 0.12); Q.stroke(new Path2D('M-0.6 0.26Q0 0.46 0.6 0.12'), '#8e1f7a', 0.12); Q.glow(circP(0.12, 0.14, 0.52), rg(-0.16, -0.18, 0.75, [[0, 'rgba(255,190,245,0.75)'], [1, 'rgba(120,10,100,0)']]), 0.7); });
  P.part(ring(0, Math.PI), { c: '#ffe3f8', m: MAT.ti, h: 0.62, seam: 0.02 });
}
function drawPrism(P) {                        // Prism Array: a glass prism ahead of the ship, edge first
  const A = [0, -0.96], B = [0.88, 0.62], C = [-0.88, 0.62], M = [0, 0.08], g = [0, 0.05, 1];
  P.facet([A, B, M], [0.10, 0.10, 0.66], { c: PRN() ? '#8fd8ff' : '#2f7fa8', m: g, seam: 0.03 }); P.facet([B, C, M], [0.10, 0.10, 0.66], { c: PRN() ? '#5a7fb8' : '#28324e', m: g, seam: 0.03 }); P.facet([C, A, M], [0.10, 0.10, 0.66], { c: PRN() ? '#e6f6ff' : '#5a66b4', m: g, seam: 0.03 });
  if (PRN()) { P.part(polyP([B, C, M]), { c: '#ffffff', e: '#ffffff' }); return; }          // printed: two facets in the ink's tones, the base in the accent
  P.glow(polyP([A, B, M]), 'rgba(40,190,255,0.9)', 0.30); P.glow(polyP([C, A, M]), 'rgba(150,110,255,0.9)', 0.24); P.glow(polyP([B, C, M]), lg(-0.8, 0, 0.8, 0, [[0, '#ff2f7d'], [0.5, '#ffd21f'], [1, '#2fd0ff']]), 0.80);
  P.glowStroke(polyP([A, B, C]), '#cfe9ff', 0.035, 0.55);
}
function drawRock(P) {                         // Meteor Strike: basalt, glowing where it breaks open
  const O = [[0.10, -0.95], [0.52, -0.80], [0.84, -0.42], [0.92, 0.06], [0.70, 0.56], [0.40, 0.86], [-0.06, 0.94], [-0.52, 0.78], [-0.86, 0.36], [-0.92, -0.14], [-0.70, -0.56], [-0.34, -0.86]];
  const I = [[0.08, -0.46], [0.46, -0.24], [0.48, 0.24], [0.10, 0.50], [-0.40, 0.36], [-0.50, -0.16]], T = ['#6a5148', '#55413b', '#42322f', '#372a29', '#4a3833', '#725a4e'];
  P.part(polyP(O), { c: '#3c2d2a', m: MAT.obsid, h: 0.14 });
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, a = O[i * 2], b = O[i * 2 + 1], c = O[(i * 2 + 2) % 12]; P.facet([a, b, I[i]], [0.14, 0.18, 0.60], { c: T[i], m: [0.05, 0.75, 0.10], seam: 0.02 }); P.facet([b, c, I[j]], [0.18, 0.14, 0.60], { c: T[(i + 2) % 6], m: [0.05, 0.75, 0.10] }); P.facet([b, I[j], I[i]], [0.18, 0.60, 0.60], { c: T[(i + 1) % 6], m: [0.05, 0.75, 0.10] }); }
  P.part(polyP(I), { c: '#5d473f', m: [0.05, 0.75, 0.10], h: 0.62 });
  P.part(circP(0.30, -0.44, 0.13), { c: '#241a19', m: MAT.dark }); P.recess(circP(0.30, -0.44, 0.13), 0.7); P.part(circP(-0.46, 0.46, 0.10), { c: '#241a19', m: MAT.dark }); P.recess(circP(-0.46, 0.46, 0.10), 0.7);
  const v = '#ff7a1f'; vein(P, [[-0.90, -0.16], [-0.50, -0.14], [-0.22, 0.06], [0.08, 0.00], [0.40, 0.18], [0.72, 0.54]], v, 0.075); vein(P, [[-0.22, 0.06], [-0.18, 0.44], [-0.04, 0.92]], v, 0.06); vein(P, [[0.08, 0.00], [0.04, -0.42], [0.26, -0.72], [0.12, -0.94]], v, 0.055); vein(P, [[0.40, 0.18], [0.62, -0.10], [0.90, 0.02]], v, 0.045);
  P.hot(0.02, 0.02, 0.26, '#ff9a3c', '#fff1d6', 0.9);
}
function drawIron(P) {                         // Meteor Shower: an iron splinter, point first
  const T = [0, -1.0], R = [0.30, -0.30], S = [0.24, 0.52], E = [0.04, 0.96], L = [-0.26, 0.44], K = [-0.24, -0.36], M = [0.02, -0.10], N = [0.0, 0.46], m = [0.85, 0.30, 0];
  P.facet([T, R, M], [0.2, 0.12, 0.62], { c: '#6f8099', m, seam: 0.025 }); P.facet([K, T, M], [0.12, 0.2, 0.62], { c: '#c3d0e2', m, seam: 0.025 });
  P.facet([R, S, N], [0.12, 0.12, 0.58], { c: '#55647c', m }); P.facet([R, N, M], [0.12, 0.58, 0.62], { c: '#607089', m }); P.facet([L, K, M], [0.12, 0.12, 0.62], { c: '#a9b8ce', m }); P.facet([L, M, N], [0.12, 0.62, 0.58], { c: '#b7c5d9', m });
  P.facet([S, E, N], [0.12, 0.16, 0.58], { c: '#3f4c62', m, seam: 0.02 }); P.facet([E, L, N], [0.16, 0.12, 0.58], { c: '#7d8ca4', m, seam: 0.02 });
  if (!PRN()) P.hot(0, -0.94, 0.34, '#8fd0ff', '#ffffff', 1);
  P.glowStroke(lineP([T, M, N]), '#a9dcff', 0.05, 0.85); P.glowStroke(lineP([K, T, R]), '#6fbcff', 0.05, 0.8);
}
function drawCrown(P) {                        // Midas Protocol: one great coin with a crown
  P.part(circP(0, 0, 0.96), { c: '#f2b938', m: MAT.gold, h: 0.30 });
  for (let i = 0; i < 28; i++) { const a = i * TAU / 28; P.rivet(Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0.045, 0.05); }
  P.part(circP(0, 0, 0.76), { c: '#ffc845', m: MAT.gold, h: 0.42, seam: 0.03 }); P.part(circP(0, 0, 0.68), { c: '#d9951f', m: MAT.gold, h: 0.24, seam: 0.02 });
  P.part(polyP([[-0.48, 0.30], [-0.54, -0.26], [-0.27, 0.00], [0, -0.44], [0.27, 0.00], [0.54, -0.26], [0.48, 0.30]]), { c: '#ffe08a', m: MAT.gold, h: 0.56, seam: 0.03 });
  P.part(rrectP(-0.46, 0.35, 0.92, 0.13, 0.04), { c: '#ffe08a', m: MAT.gold, h: 0.56, seam: 0.03 });
  for (const q of [[-0.54, -0.31], [0, -0.50], [0.54, -0.31]]) P.part(circP(q[0], q[1], 0.075), { c: '#ff4d5e', m: MAT.lens, h: 0.66, e: 'rgba(255,60,80,0.35)' });
}

// ================================================================ atlas definition
// S: bake px, k: content fraction, hs: height range, va/vr: rounded-volume amp/radius (units)
// rot: rotation frames { n: frames per symmetry period, sym: k-fold symmetry, bank: roll variants (player ships) }
// eng: engine nozzles [x, y, r] in authoring units (for thrust plumes)
const SHIP = { S: 128, k: 0.84, hs: 0.40, va: 0.10, vr: 0.10, ao: 2.2, rot: { n: 24, bank: true } };
const ship = (draw, eng, extra) => Object.assign({}, SHIP, { draw, eng }, extra || {});
const DEFS = {
  player:         ship(drawVanguard,  [[-0.175, 0.84, 0.085], [0.175, 0.84, 0.085]]),
  ship_reaper:    ship(drawReaper,    [[0, 0.86, 0.105], [-0.17, 0.72, 0.05], [0.17, 0.72, 0.05]]),
  ship_bastion:   ship(drawBastion,   [[-0.76, 0.80, 0.075], [0.76, 0.80, 0.075], [-0.20, 0.86, 0.08], [0.20, 0.86, 0.08]]),
  ship_specter:   ship(drawSpecter,   [[-0.16, 0.37, 0.06], [0.16, 0.37, 0.06]], { va: 0.03, vr: 0.06 }),
  ship_sovereign: ship(drawSovereign, [[-0.11, 0.90, 0.07], [0.11, 0.90, 0.07], [-0.56, 0.70, 0.06], [0.56, 0.70, 0.06]]),
  grunt:      { S: 112, k: 0.80, draw: drawGrunt,    hs: 0.40, va: 0.22, vr: 0.20, eg: 1.8 },
  swarm:      { S: 96,  k: 0.82, draw: drawSwarm,    hs: 0.40, va: 0.16, vr: 0.14, eg: 2.2 },
  tank:       { S: 160, k: 0.82, draw: drawTank,     hs: 0.40, va: 0.20, vr: 0.18, eg: 1.7 },
  shooter:    { S: 128, k: 0.80, draw: drawShooter,  hs: 0.40, va: 0.18, vr: 0.16, eg: 1.8 },
  f_marauder: { S: 256, k: 0.86, draw: drawMarauder, hs: 0.38, va: 0.12, vr: 0.12, eg: 1.8, rot: { n: 24 } },      // the Frontier's sector bosses (release 3.3)
  f_ion:      { S: 256, k: 0.86, draw: drawIon,      hs: 0.36, va: 0.08, vr: 0.08, eg: 1.8, rot: { n: 12, sym: 6 } },
  f_ram:      { S: 256, k: 0.86, draw: drawRam,      hs: 0.40, va: 0.12, vr: 0.12, eg: 1.8, rot: { n: 24 } },
  f_maw:      { S: 256, k: 0.86, draw: drawMaw,      hs: 0.38, va: 0.12, vr: 0.12, eg: 1.8, rot: { n: 12, sym: 6 } },
  f_forge:    { S: 256, k: 0.86, draw: drawForge,    hs: 0.38, va: 0.08, vr: 0.08, eg: 1.8, rot: { n: 24 } },
  f_eye:      { S: 256, k: 0.86, draw: drawEye,      hs: 0.38, va: 0.12, vr: 0.12, eg: 1.8 },
  dasher:     { S: 112, k: 0.82, draw: drawDasher,   hs: 0.40, va: 0.12, vr: 0.12, eg: 2.1, rot: { n: 24 } },
  brute:      { S: 192, k: 0.82, draw: drawBrute,    hs: 0.40, va: 0.22, vr: 0.18, eg: 1.8 },
  bomber:     { S: 128, k: 0.80, draw: drawBomber,   hs: 0.40, va: 0.14, vr: 0.12, eg: 1.8 },
  splitter:   { S: 160, k: 0.82, draw: drawSplitter, hs: 0.40, va: 0.30, vr: 0.24, eg: 1.7 },
  healer:     { S: 128, k: 0.80, draw: drawHealer,   hs: 0.40, va: 0.16, vr: 0.14, eg: 1.8 },
  u_overlord: { S: 256, k: 0.84, draw: drawOverlord, hs: 0.36, va: 0.10, vr: 0.10, eg: 1.8, rot: { n: 12, sym: 8 } },
  u_warden:   { S: 256, k: 0.84, draw: drawWarden,   hs: 0.36, va: 0.10, vr: 0.10, eg: 1.8, rot: { n: 12, sym: 8 } },
  u_colossus: { S: 256, k: 0.84, draw: drawColossus, hs: 0.36, va: 0.12, vr: 0.12, eg: 1.7, rot: { n: 12, sym: 4 } },
  u_leech:    { S: 256, k: 0.84, draw: drawLeech,    hs: 0.36, va: 0.16, vr: 0.14, eg: 1.8, rot: { n: 12, sym: 5 } },
  // map 2, the Veil (release 3.0)
  drifter:    { S: 112, k: 0.82, draw: drawDrifter,  hs: 0.40, va: 0.16, vr: 0.16, eg: 2.0, rot: { n: 24 } },
  needle:     { S: 80,  k: 0.86, draw: drawNeedle,   hs: 0.40, va: 0.12, vr: 0.12, eg: 2.0, rot: { n: 24 } },
  urchin:     { S: 144, k: 0.84, draw: drawUrchin,   hs: 0.40, va: 0.18, vr: 0.18, eg: 1.9 },
  manta:      { S: 144, k: 0.86, draw: drawManta,    hs: 0.40, va: 0.14, vr: 0.14, eg: 2.0, rot: { n: 24 } },
  spitter:    { S: 128, k: 0.82, draw: drawSpitter,  hs: 0.40, va: 0.20, vr: 0.18, eg: 1.8 },
  eel:        { S: 128, k: 0.86, draw: drawEel,      hs: 0.40, va: 0.14, vr: 0.14, eg: 2.0, rot: { n: 24 } },
  shellback:  { S: 144, k: 0.84, draw: drawShellback, hs: 0.42, va: 0.20, vr: 0.18, eg: 1.8, rot: { n: 24 } },
  nautilus:   { S: 144, k: 0.86, draw: drawNautilus, hs: 0.42, va: 0.18, vr: 0.18, eg: 1.8 },
  hatch:      { S: 64,  k: 0.82, draw: drawHatch,    hs: 0.40, va: 0.16, vr: 0.16, eg: 2.0, rot: { n: 24 } },
  grasper:    { S: 192, k: 0.86, draw: drawGrasper,  hs: 0.42, va: 0.18, vr: 0.18, eg: 1.8, rot: { n: 24 } },
  angler:     { S: 128, k: 0.84, draw: drawAngler,   hs: 0.42, va: 0.18, vr: 0.16, eg: 2.0, rot: { n: 24 } },
  b_matron:   { S: 256, k: 0.86, draw: drawMatron,   hs: 0.36, va: 0.12, vr: 0.12, eg: 1.8, rot: { n: 12, sym: 4 } },
  b_tyrant:   { S: 256, k: 0.86, draw: drawTyrant,   hs: 0.36, va: 0.10, vr: 0.10, eg: 1.8, rot: { n: 12, sym: 6 } },
  b_serpent:  { S: 208, k: 0.86, draw: drawSerpent,  hs: 0.40, va: 0.12, vr: 0.12, eg: 1.9, rot: { n: 24 } },
  b_volt:     { S: 128, k: 0.84, draw: drawVoltSeg,  hs: 0.40, va: 0.16, vr: 0.14, eg: 1.9, rot: { n: 24 } },
  b_dread:    { S: 256, k: 0.88, draw: drawDread,    hs: 0.38, va: 0.10, vr: 0.10, eg: 1.9, rot: { n: 24 } },
  b_brood:    { S: 256, k: 0.86, draw: drawBrood,    hs: 0.38, va: 0.12, vr: 0.12, eg: 1.7, rot: { n: 24 } },
  b_lantern:  { S: 256, k: 0.86, draw: drawLantern,  hs: 0.40, va: 0.16, vr: 0.14, eg: 1.9, rot: { n: 24 } },
  v_leviathan:{ S: 256, k: 0.88, draw: drawLeviathan, hs: 0.40, va: 0.12, vr: 0.12, eg: 1.9, rot: { n: 24 } },
  v_levseg:   { S: 144, k: 0.86, draw: drawLevSeg,   hs: 0.40, va: 0.14, vr: 0.12, eg: 1.9, rot: { n: 24 } },
  v_levtail:  { S: 144, k: 0.88, draw: drawLevTail,  hs: 0.38, va: 0.12, vr: 0.12, eg: 1.9, rot: { n: 24 } },
  v_kraken:   { S: 288, k: 0.88, draw: drawKraken,   hs: 0.38, va: 0.14, vr: 0.12, eg: 1.8, rot: { n: 12, sym: 4 } },
  v_queen:    { S: 288, k: 0.88, draw: drawQueen,    hs: 0.36, va: 0.10, vr: 0.10, eg: 1.8, rot: { n: 12, sym: 6 } },
  coin:       { S: 64,  k: 0.88, draw: drawCoin,     hs: 0.30, va: 0.08, vr: 0.08, ao: 1.2, nb: 1 },
  gem:        { S: 64,  k: 0.86, draw: drawGem,      hs: 0.36, va: 0.02, vr: 0.06, eg: 1.9, ao: 1.0 },
  missile:    { S: 64,  k: 0.84, draw: drawMissile,  hs: 0.40, va: 0.06, vr: 0.08, eg: 1.9, rot: { n: 24 }, eng: [[0, 0.56, 0.12]] },
  // the pilot's arms (release 3.4)
  a_dragon:   { S: 96,  k: 0.86, draw: drawDragon,   hs: 0.40, va: 0.08, vr: 0.10, eg: 1.9, rot: { n: 24 }, eng: [[0, 0.74, 0.12]] },
  a_hunter:   { S: 96,  k: 0.86, draw: drawHunter,   hs: 0.40, va: 0.06, vr: 0.08, eg: 1.9, rot: { n: 24 }, eng: [[0, 0.76, 0.14]] },       // release 4.0
  a_cluster:  { S: 96,  k: 0.86, draw: drawCluster,  hs: 0.40, va: 0.08, vr: 0.10, eg: 1.8, rot: { n: 24 }, eng: [[0, 0.78, 0.17]] },
  a_wyvern:   { S: 128, k: 0.90, draw: drawWyvern,   hs: 0.38, va: 0.08, vr: 0.10, eg: 1.8, rot: { n: 24 } },
  a_raildragon: { S: 128, k: 0.90, draw: drawRailDragon, hs: 0.38, va: 0.08, vr: 0.10, eg: 1.9, rot: { n: 24 } },      // release 4.0.1
  a_blade:    { S: 96,  k: 0.90, draw: drawBlade,    hs: 0.36, va: 0.10, vr: 0.10, eg: 1.8 },
  a_glaive:   { S: 96,  k: 0.90, draw: drawGlaive,   hs: 0.36, va: 0.08, vr: 0.08, eg: 1.8 },
  a_plate:    { S: 96,  k: 0.86, draw: drawPlate,    hs: 0.36, va: 0.06, vr: 0.08, eg: 1.7, rot: { n: 12 } },
  a_goldplate:{ S: 96,  k: 0.88, draw: drawGoldPlate, hs: 0.36, va: 0.06, vr: 0.08, eg: 1.8, rot: { n: 12 } },
  a_moon:     { S: 96,  k: 0.88, draw: drawMoon,     hs: 0.40, va: 0.04, vr: 0.06, eg: 1.6 },
  a_prism:    { S: 80,  k: 0.86, draw: drawPrism,    hs: 0.36, va: 0.02, vr: 0.06, eg: 1.7, rot: { n: 12 } },
  a_rock:     { S: 160, k: 0.86, draw: drawRock,     hs: 0.40, va: 0.18, vr: 0.18, eg: 2.0 },
  a_iron:     { S: 96,  k: 0.88, draw: drawIron,     hs: 0.40, va: 0.04, vr: 0.08, eg: 1.9 },
  a_crown:    { S: 144, k: 0.88, draw: drawCrown,    hs: 0.30, va: 0.08, vr: 0.08, ao: 1.2, eg: 1.4 },
};

// ================================================================ build
// Only what the first seconds need bakes synchronously at load (default ship, wave-1 enemies, pickups).
// Every other key is DEFERRED: baked in idle time shortly after boot (one key per idle callback, in the order
// below: hangar ships, then enemies in roster order, then boss + ultimates), or synchronously on first use.
// _cache still lists all 22 keys (deferred entries are getters that bake on access).
const EAGER = { player: 1, grunt: 1, swarm: 1, coin: 1, gem: 1, missile: 1 };
const DEFER_ORDER = ['ship_reaper', 'ship_bastion', 'ship_specter', 'ship_sovereign', 'tank', 'shooter', 'dasher', 'splitter',
                     'bomber', 'healer', 'brute', 'u_overlord', 'u_warden', 'u_colossus', 'u_leech'];
// Hostiles of a later map (release 3.0) bake only for a player who can fly there: wake('veil') puts them in the idle queue; a first use bakes at once.
const LAZY = { arms: ['a_hunter', 'a_cluster', 'a_dragon', 'a_wyvern', 'a_raildragon', 'a_blade', 'a_glaive', 'a_plate', 'a_goldplate', 'a_moon', 'a_prism', 'a_rock', 'a_iron', 'a_crown'],
               front: ['f_marauder', 'f_ion', 'f_ram', 'f_maw', 'f_forge', 'f_eye'], veil: ['drifter', 'needle', 'urchin', 'manta', 'spitter', 'eel', 'shellback', 'nautilus', 'hatch', 'grasper', 'angler', 'b_matron', 'b_tyrant', 'b_serpent', 'b_volt',
                      'v_leviathan', 'v_levseg', 'v_levtail', 'v_kraken', 'v_queen', 'b_dread', 'b_brood', 'b_lantern'] };
const isLazy = (k) => Object.keys(LAZY).some(g => LAZY[g].indexOf(k) >= 0);
const DEFER = {}; for (const k in DEFS) if (!EAGER[k]) DEFER[k] = 1;
for (const k in DEFER) if (DEFER_ORDER.indexOf(k) < 0 && !isLazy(k)) DEFER_ORDER.push(k);
const REC = {}, cache = {};
let initPx = 0, mapBytes = 0, deferMs = 0;
const mapSize = M => M.a.length * (1 + 3 + 6 + 6 + 1 + 1 + 4 + 6);
const BAKE_LOG = {};
for (const key in DEFS) { const d = bakeDims(DEFS[key], DEFS[key].S); if (d.S > POOL_S && !isLazy(key)) POOL_S = d.S; }
// a printed look: the bake lit at angle 0 goes through the theme's print step and is the one picture for every rotation (it turns like a cut-out).
// A painted ship prints from the plain hull: the paint only changes the inks. The biggest ones bake larger: print has no soft pixels to hide behind.
const prnSize = (def) => (def.S >= 208 ? Math.round(def.S * 1.5 / 16) * 16 : def.S);
const baseDef = (key) => DEFS[String(key).split('@')[0]] || DEFS[key];
// the part of a printed picture that is painted, with one empty pixel round it: [x, y, w, h]. Half of a square picture of a thin thing is empty, and a
// picture costs what it covers. (The other look keeps its whole square: a halo of light reaches into the corners.)
function boxOf(img) {
  const S = img.width, d = img.data; let x0 = S, y0 = S, x1 = 0, y1 = 0;
  for (let y = 0, i = 3; y < S; y++) for (let x = 0; x < S; x++, i += 4) if (d[i]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; y1 = y + 1; }
  if (x1 <= x0) return null; x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(S, x1 + 1); y1 = Math.min(S, y1 + 1);
  return [x0, y0, x1 - x0, y1 - y0];
}
function bakePrinted(rec, P, pre) {
  const tk = now(), key = rec.key, def = baseDef(key), dims = bakeDims(def, prnSize(def));
  const c = outCanvas(dims.S), g = c.getContext('2d'); rec.S = dims.S; rec.pad = dims.S / dims.Sn; rec.frames = null; rec.M = null;
  rec.bx = null;
  if (pre) { g.putImageData(pre.img, 0, 0); rec.mask = pre.M.mask; pre.M.mask = null; rec.bx = boxOf(pre.img); }
  else if (P.art && P.art(key, g, dims.S, dims.Sn)) rec.mask = whiteOf(c);              // coin, gem: drawn by the theme
  else {
    const M = buildMaps(def, dims, { flat: 1 }), img = frameImage(M.S);
    shadeInto(M, lightSet(0, 0), img); P.printAll(M, img, key); g.putImageData(img, 0, 0);
    rec.mask = M.mask; M.mask = null; rec.bx = boxOf(img);
  }
  rec.base = c; BAKE_LOG[key] = [Math.round((now() - tk) * 10) / 10, 0];
  if (DEFER[key]) { deferMs += now() - tk; Object.defineProperty(cache, key, { value: c, enumerable: true, configurable: true, writable: true }); } else cache[key] = c;
  return rec;
}
function whiteOf(c) { const o = outCanvas(c.width), g = o.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.width); return o; }
function bakeKey(key, pre) {                   // pre: { M, img } made in slices (sliceKey)
  const rec = REC[key]; if (rec.base) return rec;
  const P = PRN(); if (P) return bakePrinted(rec, P, pre);
  const tk = now(), def = rec.def, dims = bakeDims(def, def.S), keep = !!def.rot && !DEFER[key];
  const M = pre ? pre.M : buildMaps(def, dims, { retain: keep });
  const tm = now();
  rec.S = dims.S; rec.pad = dims.S / dims.Sn;
  const f0 = pre ? framePut(M, pre.img) : renderFrame(M, 0, 0);
  rec.base = f0; rec.mask = M.mask; M.mask = null;
  if (def.rot) rec.frames = [[f0], [], []];
  if (keep) { rec.M = M; mapBytes += mapSize(M); }     // deferred rotating keys rebuild their maps on first rotated use
  initPx += dims.S * dims.S;
  BAKE_LOG[key] = [Math.round((tm - tk) * 10) / 10, Math.round((now() - tm) * 10) / 10];
  if (DEFER[key]) { deferMs += now() - tk; Object.defineProperty(cache, key, { value: f0, enumerable: true, configurable: true, writable: true }); }
  return rec;
}
for (const key in DEFS) {
  const def = DEFS[key];
  REC[key] = { key, def, S: 0, pad: 1, base: null, M: null, mask: null, shadowC: null, frames: null, bx: null, sym: def.rot ? (def.rot.sym || 1) : 1 };
  if (DEFER[key]) Object.defineProperty(cache, key, { get: () => bakeKey(key).base, enumerable: true, configurable: true });
  else cache[key] = bakeKey(key).base;
}
POOL = null;
const BAKE_MS = now() - T_BOOT;
const idle = typeof requestIdleCallback === 'function' ? f => requestIdleCallback(f, { timeout: 1200 }) : f => setTimeout(f, 40);
let deferDone = false;
function deferStep() {
  let k = null; for (const q of DEFER_ORDER) if (!REC[q].base) { k = q; break; }
  if (!k) { POOL = null; deferDone = true; return; }
  bakeKey(k); idle(deferStep);
}
setTimeout(() => idle(deferStep), 600);
function wake(group) {                        // (again) bake a map's sprites in idle time
  let n = 0; (LAZY[group] || []).forEach(k => { if (DEFER_ORDER.indexOf(k) < 0) { DEFER_ORDER.push(k); n++; } });
  if (n && deferDone) { deferDone = false; idle(deferStep); }
  return n;
}

// ================================================================ rotation frames (lazy, time-budgeted)
const PH_MAX = 35 * Math.PI / 180;            // roll angle at |bank| = 1
const nFrames = (rec, lvl) => lvl ? Math.max(8, Math.round(rec.def.rot.n * 2 / 3)) : rec.def.rot.n;
// shading maps of a rotating key (kept in memory while its frames are being produced; see release())
function ensureMaps(rec) {
  if (!rec.M) { const def = rec.def; rec.M = buildMaps(def, bakeDims(def, def.S), { retain: true, mask: false }); mapBytes += mapSize(rec.M); if (deferDone) POOL = null; }
  return rec.M;
}
function bakeFrame(rec, lvl, j) {
  if (!rec.base) bakeKey(rec.key);
  const list = rec.frames[lvl === 0 ? 0 : lvl > 0 ? 1 : 2];
  if (list[j]) return list[j];
  const per = TAU / rec.sym, n = nFrames(rec, lvl);
  return (list[j] = renderFrame(ensureMaps(rec), j * per / n, lvl * PH_MAX));
}
// release(keys): free rotation frames + shading maps of keys not needed now (e.g. unselected ships); they rebuild lazily
function release(keys) {
  (Array.isArray(keys) ? keys : [keys]).forEach(k => {
    const rec = REC[k]; if (!rec || !rec.base || PRN()) return;
    if (rec.frames) { rec.frames.forEach(l => l.forEach(c => { if (c && c !== rec.base) canvasBytes -= c.width * c.height * 4; })); rec.frames = [[rec.base], [], []]; }
    if (rec.M) { mapBytes -= mapSize(rec.M); rec.M = null; }
  });
}
// reset(): the look has changed. Every picture made so far is dropped; the first ones come back at once, the rest in idle time or on first use.
function reset() {
  const rigs = Object.keys(RIGS).filter(k => RIGS[k].want); rigDrop(rigs); RB = RIM = null; if (rigT) rigT.b = null;        // a still that was being baked starts again in the new look
  for (const k in REC) {
    const r = REC[k]; r.base = r.mask = r.shadowC = r.M = r.bx = null; r.frames = null; r.S = 0; r.pad = 1;
    if (DEFER[k]) Object.defineProperty(cache, k, { get: () => bakeKey(k).base, enumerable: true, configurable: true }); else delete cache[k];
  }
  for (const k in HERO) { if (HERO[k].timer) clearTimeout(HERO[k].timer); delete HERO[k]; }
  PLUME = null; canvasBytes = 96 * 96 * 4; mapBytes = 0; rigBytes = 0;
  for (const k in EAGER) cache[k] = bakeKey(k).base;
  if (deferDone) { deferDone = false; idle(deferStep); }
  rigWant(rigs);
}
let budT = 0, budUsed = 0;
// frame lit for rotation `rot` (nearest of n per symmetry period); bakes lazily within ~8ms per animation
// frame, otherwise returns the nearest already-baked frame
function frameOf(rec, rot, lvl) {
  const per = TAU / rec.sym, n = nFrames(rec, lvl);
  let r = rot % per; if (r < 0) r += per;
  const j = Math.round(r / per * n) % n;
  const list = rec.frames[lvl === 0 ? 0 : lvl > 0 ? 1 : 2];
  if (list[j]) return list[j];
  const t = now();
  if (t - budT > 14) { budT = t; budUsed = 0; }          // new animation frame -> fresh budget
  if (budUsed < 8) { const c = bakeFrame(rec, lvl, j); budUsed += now() - t; return c; }
  for (let s = 1; s < n; s++) { const a = list[(j + s) % n] || list[(j - s + n) % n]; if (a) return a; }
  return lvl ? frameOf(rec, rot, 0) : rec.base;
}
function reducedRot(rec, rot) { const per = TAU / rec.sym; let r = rot % per; if (r < 0) r += per; return r; }

// ================================================================ public draw
function fallback(ctx, x, y, size) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, size / 2, 0, TAU); ctx.fill(); }
// blit canvas c (padded bake) for nominal `size`, rotated by r about (x,y); unrotated draws skip save/restore
function blit(ctx, c, x, y, s, r) {
  const h = s / 2;
  if (!r) { ctx.drawImage(c, x - h, y - h, s, s); return; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.drawImage(c, -h, -h, s, s); ctx.restore();
}
// draw(ctx,key,x,y,size,rot): one drawImage; rotating keys pick the frame lit for `rot`
function draw(ctx, key, x, y, size, rot) {
  const rec = REC[key];
  if (!rec) return fallback(ctx, x, y, size * 0.4);
  if (!rec.base) bakeKey(key);
  let c = rec.base, r = rot || 0;
  if (r && rec.frames) { c = frameOf(rec, r, 0); r = reducedRot(rec, r); }
  const b = rec.bx, s = size * rec.pad; if (!b) return blit(ctx, c, x, y, s, r);
  const k = s / rec.S, h = s / 2;             // a printed look: only the painted part
  if (!r) { ctx.drawImage(c, b[0], b[1], b[2], b[3], x - h + b[0] * k, y - h + b[1] * k, b[2] * k, b[3] * k); return; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.drawImage(c, b[0], b[1], b[2], b[3], b[0] * k - h, b[1] * k - h, b[2] * k, b[3] * k); ctx.restore();
}
// white hit-flash silhouette (hull only, no bloom halo). Same geometry/transform as draw() for the same
// (size, rot) — rotation frames differ only in lighting. `bank` (optional) matches drawShip's foreshortening.
function drawMask(ctx, key, x, y, size, rot, alpha, bank) {
  const rec = REC[key]; if (!rec) return;
  if (!rec.base) bakeKey(key);
  let r = rot || 0; if (r && rec.frames) r = reducedRot(rec, r);
  const s = size * rec.pad, h = s / 2, ab = bank ? Math.min(1, Math.abs(bank)) : 0;
  ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha; ctx.translate(x, y); if (r) ctx.rotate(r);
  if (ab > 0.001) ctx.scale(1 - 0.18 * ab, 1);
  ctx.drawImage(rec.mask, -h, -h, s, s);
  ctx.restore();
}
// drawShip: roll into turns. bank in [-1,1] (+ = banking right / clockwise turn):
// hull foreshortens up to 18% and the light shifts toward the raised wing (pre-lit roll frames, crossfaded)
function drawShip(ctx, key, x, y, size, rot, bank) {
  const rec = REC[key];
  if (!rec) return fallback(ctx, x, y, size * 0.4);
  if (!rec.base) bakeKey(key);
  if (!rec.def.rot || !rec.def.rot.bank) return draw(ctx, key, x, y, size, rot);
  bank = bank > 1 ? 1 : bank < -1 ? -1 : (bank || 0);
  const r = rot || 0, ab = Math.abs(bank), base = rec.frames ? frameOf(rec, r, 0) : rec.base, s = size * rec.pad, h = s / 2;
  ctx.save(); ctx.translate(x, y); if (r) ctx.rotate(r);
  if (ab > 0.001) ctx.scale(1 - 0.18 * ab, 1);
  ctx.drawImage(base, -h, -h, s, s);
  if (ab > 0.04 && rec.frames) {
    const bf = frameOf(rec, r, bank > 0 ? 1 : -1);
    if (bf !== base) { ctx.globalAlpha *= Math.min(1, ab * 1.15); ctx.drawImage(bf, -h, -h, s, s); }
  }
  ctx.restore();
}

// ---- soft contact-shadow blob (gaussian-ish penumbra, nudged away from the key light toward lower-right)
const SHADOW = (() => {
  const S = 96, sc = newCanvas(S), sg = sc.getContext('2d');
  const gr = sg.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (let i = 0; i <= 12; i++) { const t = i / 12; gr.addColorStop(t, 'rgba(2,3,8,' + (0.60 * Math.exp(-t * t * 3.4) * (1 - t * t)).toFixed(3) + ')'); }
  sg.fillStyle = gr; sg.fillRect(0, 0, S, S);
  canvasBytes += S * S * 4;
  return sc;
})();
function shadow(ctx, x, y, w, h, alpha) {
  if (PRN()) return;                          // a printed look has no soft shadows
  if (alpha == null) alpha = 1;
  if (alpha !== 1) { ctx.save(); ctx.globalAlpha = alpha; }
  ctx.drawImage(SHADOW, x - w / 2 + w * 0.05, y - h / 2 + h * 0.06, w, h);
  if (alpha !== 1) ctx.restore();
}
// ---- shape-matched cast shadow: blurred silhouette, offset toward lower-right (world), rotates with the sprite
function makeCastShadow(rec) {
  // half-res silhouette with its own margin so the penumbra fades to 0 inside the canvas
  const s0 = Math.max(32, rec.S >> 1), r = Math.max(1, Math.round(s0 * 0.035)), m = 3 * r + 3, S = s0 + 2 * m;
  const c = newCanvas(S), g = ctxRF(c);
  g.drawImage(rec.mask, m, m, s0, s0);
  const img = g.getImageData(0, 0, S, S), d = img.data, a = new Float32Array(S * S), tmp = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) a[i] = d[i * 4 + 3] / 255;
  boxBlur(a, S, 0, 0, S - 1, S - 1, r, 3, tmp);
  for (let i = 0; i < S * S; i++) { d[i * 4] = 2; d[i * 4 + 1] = 3; d[i * 4 + 2] = 8; d[i * 4 + 3] = Math.min(255, a[i] * 170); }
  g.putImageData(img, 0, 0); canvasBytes += S * S * 4;
  rec.shScale = S / s0;
  return c;
}
function castShadow(ctx, key, x, y, size, rot, alpha) {
  const rec = REC[key]; if (!rec || PRN()) return;
  if (!rec.base) bakeKey(key);
  if (!rec.shadowC) rec.shadowC = makeCastShadow(rec);
  let r = rot || 0; if (r && rec.frames) r = reducedRot(rec, r);
  const s = size * 1.04 * rec.pad * rec.shScale;
  ctx.save(); if (alpha != null) ctx.globalAlpha = alpha;
  ctx.translate(x + size * 0.045, y + size * 0.075); if (r) ctx.rotate(r);
  ctx.drawImage(rec.shadowC, -s / 2, -s / 2, s, s);
  ctx.restore();
}

// ---- thrust plumes at a ship's nozzles (additive amber flame; power 0..1, t seconds)
// Phase 4 · B (4.5): setTrail(a, b) recolours every plume (a Flight Log trail; b: the tail of a two-tone one); no colours = amber.
let PLUME = null, TRAIL = null;
const hexRgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function setTrail(a, b) { const T = a ? [a, b || a] : null; if (JSON.stringify(T) === JSON.stringify(TRAIL)) return; TRAIL = T; if (PLUME) canvasBytes -= PLUME.width * PLUME.height * 4; PLUME = null; }
function plumeCanvas() {
  const A = TRAIL && hexRgb(TRAIL[0]), Z = TRAIL && hexRgb(TRAIL[1]);
  const W = 32, H = 96, c = newCanvas(W, H), g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1), wv = 0.22 + 0.78 * Math.pow(1 - v, 0.7), iv = Math.pow(1 - v, 1.6) * Math.min(1, v * 9 + 0.35);
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5 - W / 2) / (W / 2) / wv, a = Math.exp(-u * u * 3.2) * iv, hot = Math.exp(-u * u * 9) * Math.pow(1 - v, 5);
      const o = (y * W + x) * 4;
      d[o] = 255; d[o + 1] = Math.min(255, 120 + 125 * hot + 40 * (1 - v)); d[o + 2] = Math.min(255, 40 + 200 * hot); d[o + 3] = Math.min(255, a * 255);
      if (A) for (let i = 0; i < 3; i++) { const k = Math.min(1, v * 1.5), c = A[i] + (Z[i] - A[i]) * k; d[o + i] = c + (255 - c) * 0.8 * hot; }
    }
  }
  g.putImageData(img, 0, 0); canvasBytes += W * H * 4;
  return c;
}
function drawThrust(ctx, key, x, y, size, rot, power, t) {
  const def = DEFS[key]; if (!def || !def.eng) return;
  power = power == null ? 1 : power; if (power <= 0.02) return;
  const P = PRN(); if (P && P.flames) return P.flames(ctx, def.eng, def.k / 2 * size, x, y, rot || 0, power, t || 0, TRAIL);
  if (!PLUME) PLUME = plumeCanvas();
  const k = def.k / 2 * size; t = t || 0;
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < def.eng.length; i++) {
    const e = def.eng[i], fl = 0.86 + 0.10 * Math.sin(t * 31 + i * 1.7) + 0.06 * Math.sin(t * 57 + i * 2.3);
    const w = e[2] * k * 2.7, L = e[2] * k * (3.5 + 5.5 * power) * fl;
    ctx.globalAlpha = Math.min(1, 0.45 + 0.55 * power);
    ctx.drawImage(PLUME, e[0] * k - w / 2, e[1] * k - w * 0.12, w, L);
  }
  ctx.restore();
}
function engines(key) { const def = DEFS[key]; if (!def || !def.eng) return []; const f = def.k / 2; return def.eng.map(e => ({ x: e[0] * f, y: e[1] * f, r: e[2] * f })); }

// ================================================================ HERO showcase (menu): hi-res lazily baked in slices
// The hero bake is a separate, much larger bake (nominal box 512..704 px, ~1.25x the device pixels it is shown
// at) so panel lines, rivets and glints stay crisp on DPR 2-3 screens. Baked in ~7 ms slices.
const HERO = {};
const heroResFor = need => Math.max(512, Math.min(704, Math.ceil(need * 1.25 / 64) * 64));
function heroRes(ctx, size) {
  let sc = 1; try { const m = ctx.getTransform(); sc = Math.hypot(m.a, m.b) || 1; } catch (e) { sc = (window.devicePixelRatio || 1); }
  return heroResFor(size * sc);
}
function heroJob(key, Sn) {
  const def = PRN() ? baseDef(key) : DEFS[key], dims = bakeDims(def, Sn), B = makeBuffers(dims.S);
  return { key, Sn, S: dims.S, pad: dims.S / Sn, stages: bakeStages(def, dims, { B, retain: true, mask: false }), si: 0, row: -1, M: null, img: null, ready: false };
}
function heroStep(J, budget) {
  const t0 = now();
  while (!J.ready && now() - t0 < budget) {
    if (J.stages) { const r = J.stages[J.si++](); if (J.si === J.stages.length) { J.M = r; J.stages = null; J.L = lightSet(0, 0); J.img = new ImageData(J.S, J.S); J.row = r.bb[1]; } continue; }
    if (J.row <= J.M.bb[3]) { const y1 = J.row + 23; shadeInto(J.M, J.L, J.img, J.row, y1); J.row = y1 + 1; continue; }
    const P = PRN();
    if (P) {                                                 // the print step, a band at a time, then the outline
      if (!J.pr) { J.pr = P.print(J.M, J.img, J.key); J.prow = 0; continue; }
      if (J.prow < J.S) { J.pr.rows(J.prow, J.prow + 15); J.prow += 16; continue; }
      J.pr.end(); J.base = newCanvas(J.S); canvasBytes += J.S * J.S * 4; J.base.getContext('2d').putImageData(J.img, 0, 0);
      J.M = J.img = J.pr = null; J.ready = true; J.bytes = J.S * J.S * 4; J.used = now(); heroEvict(J.key); continue;
    }
    heroFinish(J);
  }
  return J.ready;
}
function heroFinish(J) {
  const S = J.S, M = J.M, N = S * S;
  const mk = () => { const c = newCanvas(S); canvasBytes += N * 4; return c; };
  J.base = mk(); const bgx = J.base.getContext('2d'); bgx.putImageData(J.img, 0, 0);
  if (M.bloomC) { bgx.globalCompositeOperation = 'lighter'; bgx.drawImage(M.bloomC, 0, 0, S, S); bgx.globalCompositeOperation = 'source-over'; }
  const gi = new ImageData(S, S), si = new ImageData(S, S), gd = gi.data, sd = si.data, G = M.glow;
  const [bx0, by0, bx1, by1] = M.bb;
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
    const i = y * S + x, o = i * 4, g0 = G[i * 3] / 4096, g1 = G[i * 3 + 1] / 4096, g2 = G[i * 3 + 2] / 4096, gm = Math.max(g0, g1, g2);
    if (gm > 0.004) { const a = Math.min(1, gm), inv = 1 / a; gd[o] = Math.min(255, Math.sqrt(g0 * inv) * 255); gd[o + 1] = Math.min(255, Math.sqrt(g1 * inv) * 255); gd[o + 2] = Math.min(255, Math.sqrt(g2 * inv) * 255); gd[o + 3] = a * 255; }
    const al = M.a[i];
    if (al) {
      const f = (M.f0[i * 3] + M.f0[i * 3 + 1] + M.f0[i * 3 + 2]) / (3 * 65535), nz = M.n[i * 3 + 2] / 127;
      const refl = Math.min(1, (Math.sqrt(f) * 1.5 + M.cc[i] / 255 * 0.35) * (0.35 + 0.65 * nz * nz));
      sd[o] = 255; sd[o + 1] = 246; sd[o + 2] = 228; sd[o + 3] = refl * al;
    }
  }
  J.glow = mk(); const ggx = J.glow.getContext('2d'); ggx.putImageData(gi, 0, 0);
  if (M.bloomC) { ggx.globalCompositeOperation = 'lighter'; ggx.drawImage(M.bloomC, 0, 0, S, S); ggx.globalCompositeOperation = 'source-over'; }
  J.sheen = mk(); J.sheen.getContext('2d').putImageData(si, 0, 0);
  J.tmp = mk(); J.tmpG = J.tmp.getContext('2d');
  J.M = J.img = null; J.ready = true; J.bytes = 4 * N * 4; J.used = now();
  heroEvict(J.key);
}
// keep at most 2 finished hero bakes (each ~4 canvases of S^2): the one just finished + the most recently drawn other
function heroEvict(keep) {
  const ready = Object.keys(HERO).filter(k => k.indexOf('#') < 0 && k !== keep && HERO[k].ready);
  ready.sort((a, b) => (HERO[a].used || 0) - (HERO[b].used || 0));
  while (ready.length > 1) { const k = ready.shift(); canvasBytes -= HERO[k].bytes || 0; delete HERO[k]; }
}
// prewarmHero(key, res?, done?): bake the hero variant in the background (7 ms slices on timers).
// res = nominal bake size in px (default: right for a ~260 CSS px stage at this devicePixelRatio).
function prewarmHero(key, res, done) {
  if (!DEFS[key]) return;
  if (typeof res === 'function') { done = res; res = 0; }
  const Sn = res || heroResFor(260 * ((typeof window !== 'undefined' && window.devicePixelRatio) || 1)), cur = HERO[key];
  if (cur && cur.Sn >= Sn) {
    if (cur.ready) { if (done) done(); return; }
    if (done) (cur.cbs || (cur.cbs = [])).push(done);
    if (!cur.timer) { const step = () => { cur.timer = 0; if (heroStep(cur, 7)) { (cur.cbs || []).forEach(f => f()); cur.cbs = null; } else cur.timer = setTimeout(step, 16); }; cur.timer = setTimeout(step, 0); }
    return;
  }
  const nx = HERO[key + '#next'];
  if (nx && nx.Sn >= Sn) { if (done) (nx.cbs || (nx.cbs = [])).push(done); return; }
  const J = heroJob(key, Sn); J.cbs = done ? [done] : [];
  if (!cur || !cur.ready) HERO[key] = J; else HERO[key + '#next'] = J;
  const step = () => { J.timer = 0; if (heroStep(J, 7)) { HERO[key] = J; delete HERO[key + '#next']; const cb = J.cbs; J.cbs = null; if (cb) cb.forEach(f => f()); } else J.timer = setTimeout(step, 16); };
  J.timer = setTimeout(step, 0);
}
// drawHero(ctx,key,cx,cy,size,t): showcase draw for the main-menu hero stage (nose-up), with hover,
// breathing engines, thrust plumes, a cast shadow and a periodic specular sweep. `t` in seconds.
// `size` = nominal sprite box in the ctx's units (same meaning as draw()).
function drawHero(ctx, key, cx, cy, size, t) {
  const rec = REC[key];
  if (!rec) return fallback(ctx, cx, cy, size * 0.2);
  if (!rec.base) bakeKey(key);
  t = t || 0;
  const want = heroRes(ctx, size);
  let J = HERO[key];
  if (!J) J = HERO[key] = heroJob(key, want);
  else if (J.ready && J.Sn < want && !HERO[key + '#next']) prewarmHero(key, want);
  if (!J.ready && heroStep(J, 7) && J.cbs) { const cb = J.cbs; J.cbs = null; cb.forEach(f => f()); }
  const bob = Math.sin(t * 1.55) * size * 0.014, tilt = Math.sin(t * 0.73) * 0.018;
  castShadow(ctx, key, cx - size * 0.01, cy + size * 0.02 - bob * 0.6, size * (0.98 - bob / size * 0.8), 0, 0.85 - bob / size * 6);
  drawThrust(ctx, key, cx, cy + bob, size, tilt, 0.75 + 0.12 * Math.sin(t * 4.3), t);
  ctx.save(); ctx.translate(cx, cy + bob); ctx.rotate(tilt);
  if (!J.ready) { const s = size * rec.pad; ctx.drawImage(rec.base, -s / 2, -s / 2, s, s); ctx.restore(); return; }
  const s = size * J.pad, h = -s / 2;
  J.used = now();
  ctx.drawImage(J.base, h, h, s, s);
  if (!J.glow) { ctx.restore(); return; }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.max(0, 0.20 + 0.10 * Math.sin(t * 7.1) + 0.05 * Math.sin(t * 16.3));
  ctx.drawImage(J.glow, h, h, s, s);
  const ph = (t % 6) / 6;                                    // specular sweep every 6 s
  if (ph < 0.28) {
    const p = ph / 0.28, S = J.S, g = J.tmpG, dx = 0.86, dy = 0.5, L = S * 1.7;
    const ax = S / 2 - dx * L / 2, ay = S / 2 - dy * L / 2;
    g.globalCompositeOperation = 'copy'; g.globalAlpha = 1; g.drawImage(J.sheen, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    const gr = g.createLinearGradient(ax, ay, ax + dx * L, ay + dy * L);
    gr.addColorStop(Math.max(0, p - 0.09), 'rgba(0,0,0,0)'); gr.addColorStop(p, 'rgba(0,0,0,1)'); gr.addColorStop(Math.min(1, p + 0.09), 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.85 * Math.sin(p * Math.PI);
    ctx.drawImage(J.tmp, h, h, s, s);
  }
  ctx.restore();
}

// ================================================================ background prewarm of rotation frames
// prewarm(keys?, done?): bake rotation frames (and deferred keys) in the background, ~6 ms per 24 ms tick.
function prewarm(keys, done) {
  if (typeof keys === 'function') { done = keys; keys = null; }
  const q = [];
  (keys || Object.keys(REC)).forEach(k => {
    const rec = REC[k]; if (!rec || !rec.def.rot) return;
    q.push([rec, null, 0]); if (PRN()) return;
    (rec.def.rot.bank ? [0, 1, -1] : [0]).forEach(l => { const n = nFrames(rec, l); for (let j = 0; j < n; j++) q.push([rec, l, j]); });
  });
  const step = () => {
    const t0 = now();
    while (q.length && now() - t0 < 6) { const [rec, l, j] = q.shift(); if (l === null) { if (!rec.base) bakeKey(rec.key); else if (rec.frames) ensureMaps(rec); } else if (!rec.frames) continue; else bakeFrame(rec, l, j); }
    if (q.length) setTimeout(step, 24); else if (done) done();
  };
  setTimeout(step, 0);
}

// ================================================================ rigs (release 3.3): a creature in moving layers
// rig(key, layers) names the layers of a sprite, back to front. A layer is one group (or several) of its painting, baked alone at the same scale and cropped:
//   { id, g: 'a b' (groups; default: the id), n: phases of a part that bends (P.ph 0 … 1; lin: from one end to the other, not a cycle), rot: light steps for a part that turns (original look), sym: its symmetry,
//     p: [x, y] pivot, x: how often it is placed round the centre (an arm painted once: P.few), off: the angle of the first one, at: [angles] instead of x and off, mk: 0 = not in the hit flash }
// anim.js moves them (rigDraw). The bakes are queued and cut into slices (rigWork); until every layer has its first picture the still sprite is shown.
const RIGS = {};
let rigQ = [], rigT = null, RB = null, RIM = null, rigIdle = false, rigBytes = 0;
const slot = () => ({ r: 0, x: 0, y: 0, sx: 1, sy: 1, f: 0, a: 1 });
function rig(key, specs) {
  if (!DEFS[key]) return null;
  const R = RIGS[key] = { key, want: 0, left: specs.length, bytes: 0, k: DEFS[key].k || 0.84, L: [], Q: [], q: {} };
  R.L = specs.map(q => {
    const g = {}, x = q.at ? q.at.length : q.x || 1; (q.g || q.id).split(' ').forEach(k => { g[k] = 1; });
    const at = R.Q.length, base = []; for (let i = 0; i < x; i++) { const t = q.at ? q.at[i] : (q.off || 0) + i * TAU / x; base.push([Math.cos(t), Math.sin(t), t]); R.Q.push(slot()); }
    R.q[q.id] = q.x || q.at ? R.Q.slice(at) : R.Q[at];
    return { id: q.id, g, n: q.n || 1, lin: q.lin && q.n > 1 ? 1 : 0, st: q.st ? 1 : 0, rot: q.rot || 1, sym: q.sym || 1, px: q.p ? q.p[0] : 0, py: q.p ? q.p[1] : 0, mk: q.mk == null ? 1 : q.mk, x, at, base, pic: [], msk: [], cx: 0, cy: 0 };
  });
  return R;
}
const rigReady = (key) => { const R = RIGS[key]; return R && R.want && !R.left ? R : null; };
function rigWant(keys, first) {                // queue the bakes of these rigs (first: before everything else)
  let q = [];
  for (const k of keys) {
    const R = RIGS[k]; if (!R) continue;
    if (R.want) { if (first && R.left) { q = q.concat(rigQ.filter(t => t.R === R)); rigQ = rigQ.filter(t => t.R !== R); } continue; }
    R.want = 1; R.L.forEach(L => q.push({ R, L, i: L.lin ? L.n >> 1 : 0, k: 0 }));            // a picture of each layer, then the other phases, widest steps first
    R.L.forEach(L => { const had = {}; had[L.lin ? L.n >> 1 : 0] = 1; if (L.lin) for (const i of [0, L.n - 1]) if (!had[i]) { had[i] = 1; q.push({ R, L, i, k: 0 }); }
      for (let st = L.n / 2; st > 0.4; st /= 2) for (let f = st; f < L.n; f += st) { const i = Math.round(f) % L.n; if (!had[i]) { had[i] = 1; q.push({ R, L, i, k: 0 }); } } });
  }
  if (!q.length) return;
  rigQ = first ? q.concat(rigQ) : rigQ.concat(q); rigKick();
}
// the still pictures of these keys, cut into slices and before everything else: what the pilot's arms may need in the next seconds (arms.js)
function stills(keys) {
  const L = keys.filter(k => REC[k] && !REC[k].base && !(rigT && rigT.still === k) && !rigQ.some(t => t.still === k)).map(k => ({ still: k }));
  if (L.length) { rigQ = L.concat(rigQ); rigKick(); }
  return L.length;
}
function rigDrop(keys) {                       // free them; they come back with rigWant
  for (const k of keys) {
    const R = RIGS[k]; if (!R || !R.want) continue;
    R.want = 0; R.left = R.L.length; canvasBytes -= R.bytes; rigBytes -= R.bytes; R.bytes = 0; R.L.forEach(L => { L.pic = []; L.msk = []; });
    rigQ = rigQ.filter(t => t.R !== R); if (rigT && rigT.R === R) rigT = null;
  }
}
// a busy browser gives idle time only when the timeout ends: a short one, or a slow phone would wait minutes for the parts of a boss
const rigSoon = typeof requestIdleCallback === 'function' ? f => requestIdleCallback(f, { timeout: 70 }) : f => setTimeout(f, 40);
function rigKick() { if (rigIdle || !(rigT || rigQ.length)) return; rigIdle = true; rigSoon(d => { rigIdle = false; rigWork(d && d.timeRemaining && !d.didTimeout ? Math.max(4, Math.min(12, d.timeRemaining())) : 5); rigKick(); }); }
function rigWork(ms) { const t = now(); let n = 0; while (rigStep()) { n++; if (now() - t >= ms) break; } return n; }
// the whole still picture in slices, for a boss that bakes while the pilot flies: maps, light in bands, print; bakeKey does the rest
function sliceKey(key) {
  const rec = REC[key], P = PRN(), def = P ? baseDef(key) : rec.def, dims = bakeDims(def, P ? prnSize(def) : def.S), S = dims.S; if (!RB || RB.S < S) RB = makeBuffers(S);
  const st = bakeStages(def, dims, { B: RB, flat: !!P }), img = new ImageData(S, S), lit = lightSet(0, 0); let i = 0, y = 0, M = null, J = null, r = 0;
  return () => {
    if (rec.base) return true;                                                                    // a first use was faster
    if (i < st.length) { M = st[i++](); return false; }
    if (y < S) { shadeInto(M, lit, img, y, y + 63); y += 64; return false; }
    if (P && !J) { J = P.print(M, img, key); return false; }
    if (P && r < S) { J.rows(r, r + 63); r += 64; return false; }
    if (P) J.end();
    bakeKey(key, { M, img }); return true;
  };
}
// one slice of the queue: maps, stage by stage, then per light step the shading and the print in bands, then the cropped pictures
function rigStep() {
  let T = rigT;
  if (!T) { T = rigT = rigQ.shift() || null; if (!T) { RB = RIM = null; return false; } }
  if (T.still) { if (!T.b) T.b = sliceKey(T.still); if (T.b()) rigT = null; return true; }
  const R = T.R, L = T.L, k = T.k;
  if (k === 0) { T.P = PRN(); T.k = 1; if (!REC[R.key].base) T.b = sliceKey(R.key); }             // the whole sprite first: a layer is printed in its tones
  if (T.b) { if (T.b()) T.b = null; return true; }
  if (T.k === 1) {
    const def = Object.assign({}, DEFS[R.key], { L: { g: L.g, ph: L.lin ? T.i / (L.n - 1) : T.i / L.n } }), dims = bakeDims(def, T.P ? prnSize(def) : def.S);
    if (!RB || RB.S < dims.S) RB = makeBuffers(dims.S); if (!RIM || RIM.width !== dims.S) RIM = new ImageData(dims.S, dims.S);
    T.def = def; T.st = bakeStages(def, dims, { B: RB, mask: !!L.mk, flat: !!T.P }); T.si = 0; T.j = 0; T.k = 2;
  }
  if (T.k === 2) {
    const r = T.st[T.si++](); if (T.si < T.st.length) return true;
    T.M = r; T.st = null; T.k = 3; T.row = -1; return true;
  }
  const M = T.M, S = M.S, P = T.P;
  if (T.k === 3) {                             // light step j
    if (T.row < 0) { RIM.data.fill(0); T.lit = lightSet(T.j * TAU / L.sym / L.rot, 0); T.row = M.bb[1]; }
    const y1 = T.row + 63; shadeInto(M, T.lit, RIM, T.row, y1); T.row = y1 + 1; if (T.row <= M.bb[3]) return true;
    T.k = P ? 4 : 6; T.row = 0; if (P) { T.pr = P.print(M, RIM, R.key, 1); return true; }
  }
  if (T.k === 4) { T.pr.rows(T.row, T.row + 63); T.row += 64; if (T.row >= S) T.k = 5; return true; }
  if (T.k === 5) { T.pr.end(); T.pr = null; T.k = 6; return true; }
  rigPut(T);
  if (!P && ++T.j < L.rot) { T.k = 3; T.row = -1; return true; }
  T.M = null; rigT = null; return true;
}
// a picture: its box in units (x y w h), the size of a cell (W H), the sheet c with one cell per light step (cols to a row), have: the steps that are baked
function rigPut(T) {
  const R = T.R, L = T.L, M = T.M, S = M.S, u = M.u, i = T.i; let [x0, y0, x1, y1] = M.bb, p = L.pic[i];
  if (!p) {                                    // the box: everything printed, or the hull and its light with the reach of the bloom
    if (T.P) {
      const d = RIM.data, a0 = Math.max(0, x0 - 12), b0 = Math.max(0, y0 - 12), a1 = Math.min(S - 1, x1 + 12), b1 = Math.min(S - 1, y1 + 12); x0 = S; y0 = S; x1 = -1; y1 = -1;
      for (let y = b0; y <= b1; y++) for (let x = a0; x <= a1; x++) if (d[(y * S + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
      if (x1 < 0) x0 = y0 = x1 = y1 = 0;
    } else if (M.lb) { x0 = Math.min(x0, M.lb[0]); y0 = Math.min(y0, M.lb[1]); x1 = Math.max(x1, M.lb[2]); y1 = Math.max(y1, M.lb[3]); }
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(S - 1, x1 + 1); y1 = Math.min(S - 1, y1 + 1);
    const W = x1 - x0 + 1, H = y1 - y0 + 1, n = T.P ? 1 : L.rot, cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * H / W))));
    p = L.pic[i] = { c: rigCanvas(R, W * cols, H * Math.ceil(n / cols)), cols, n, have: 0, x: (x0 - S / 2) / u, y: (y0 - S / 2) / u, w: W / u, h: H / u, X: x0, Y: y0, W, H };
    if (!L.pic.some(q => q && q !== p)) { const o = M.ab && M.ab[2] > M.ab[0] ? M.ab : [x0, y0, x1, y1]; L.cx = ((o[0] + o[2]) / 2 - S / 2) / u; L.cy = ((o[1] + o[3]) / 2 - S / 2) / u; R.left--; }
    if (L.lin && !L.st) {                      // where a bending arm points (its middle, from the pivot), and how far it reaches: rigPick glides between two shapes with it
      const d = RIM.data; let a = 0, b = 0, n = 0; for (let y = M.bb[1]; y <= M.bb[3]; y++) for (let x = M.bb[0]; x <= M.bb[2]; x++) { const v = d[(y * S + x) * 4 + 3]; if (v) { a += v * x; b += v * y; n += v; } }
      if (n) { a = (a / n - S / 2) / u - L.px; b = (b / n - S / 2) / u - L.py; p.o = [Math.atan2(b, a), Math.hypot(a, b) || 1]; }
    }
    if (M.mask) { const m = L.msk[i] = Object.assign({}, p, { c: rigCanvas(R, W, H), cols: 1, n: 1, have: 1 }); m.c.getContext('2d').drawImage(M.mask, -x0, -y0); canvasBytes -= S * S * 4; M.mask = null; }
  }
  const g = p.c.getContext('2d'), X = T.j % p.cols * p.W, Y = Math.floor(T.j / p.cols) * p.H;
  g.putImageData(RIM, X - p.X, Y - p.Y, p.X, p.Y, p.W, p.H);
  if (!T.P && M.bloomC) { g.save(); g.beginPath(); g.rect(X, Y, p.W, p.H); g.clip(); g.globalCompositeOperation = 'lighter'; g.drawImage(M.bloomC, X - p.X, Y - p.Y, S, S); g.restore(); if (T.j === p.n - 1) { canvasBytes -= M.bloomC.width * M.bloomC.height * 4; M.bloomC = null; } }
  p.have = T.j + 1;
}
function rigCanvas(R, w, h) { const c = newCanvas(w, h), b = w * h * 4; R.bytes += b; rigBytes += b; canvasBytes += b; return c; }
// the picture of a layer at phase f (0 … 1, wraps) lit for the angle th -> p: the picture, j: its light step, w: the angle within one period of its symmetry
// r, s: the turn and the stretch that carry a bending arm on toward its next shape, so five shapes move like fifty
const PICK = { p: null, j: 0, w: 0, r: 0, s: 1 };
function rigPick(L, f, th, mask) {
  const A = mask ? L.msk : L.pic; let i = 0; PICK.r = 0; PICK.s = 1;
  if (L.lin) {
    const v = (f < 0 ? 0 : f > 1 ? 1 : f) * (L.n - 1); i = Math.round(v); const g = v - i, a = A[i], b = g > 0 ? A[i + 1] : g < 0 ? A[i - 1] : null;
    if (a && b && a.o && b.o) { const k = g < 0 ? -g : g; let d = b.o[0] - a.o[0]; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; PICK.r = d * k; PICK.s = 1 + (b.o[1] / a.o[1] - 1) * k; }
  } else if (L.n > 1) i = Math.floor((f - Math.floor(f)) * L.n) % L.n;
  if (!A[i]) for (let s = 1; s < L.n; s++) { const q = A[(i + s) % L.n] || A[(i - s + L.n) % L.n]; if (q) { i = A.indexOf(q); break; } }   // a phase that is not baked yet: the nearest one
  const p = PICK.p = A[i] || null; PICK.w = th; PICK.j = 0; if (!p || (L.sym < 2 && p.n < 2)) return PICK;
  const per = TAU / L.sym; let w = th % per; if (w < 0) w += per; PICK.w = w;
  if (p.n > 1) { const j = Math.round(w / per * p.n) % p.n; PICK.j = j < p.have ? j : (p.n - j < j - p.have + 1 ? 0 : p.have - 1); }     // light steps still to come: the nearest baked one
  return PICK;
}
// rigDraw(ctx, R, m, th, al, mask): the layers of R in the pose its slots hold (R.q.<id>, or R.q.<id>[i] for a placed one: r turn about the pivot, x y shift, sx sy scale,
// f phase, a alpha). m = the creature's own matrix (sprite units -> device pixels, th = its turn in it); the caller sets the context's transform back.
function rigDraw(ctx, R, m, th, al, mask) {
  const a = m[0], b = m[1], c = m[2], d = m[3], e = m[4], g = m[5]; let ga = -1;
  for (let i = 0; i < R.L.length; i++) {
    const L = R.L[i]; if (mask && !L.mk) continue;
    for (let o = 0; o < L.x; o++) {
      const q = R.Q[L.at + o], A = q.a * al; if (A < 0.01) continue;
      const B = L.base[o], k = rigPick(L, q.f, th + B[2] + q.r, mask), p = k.p; if (!p) continue;
      const r = L.sym > 1 ? k.w - th - B[2] : q.r + k.r, cs = r ? Math.cos(r) : 1, sn = r ? Math.sin(r) : 0, sx = q.sx * k.s, sy = q.sy * k.s;
      let A0 = cs * sx, B0 = sn * sx, C0 = -sn * sy, D0 = cs * sy, E0 = L.px + q.x - (A0 * L.px + C0 * L.py), F0 = L.py + q.y - (B0 * L.px + D0 * L.py);
      if (B[2]) { const u = B[0], v = B[1], A1 = A0, C1 = C0, E1 = E0; A0 = u * A1 - v * B0; B0 = v * A1 + u * B0; C0 = u * C1 - v * D0; D0 = v * C1 + u * D0; E0 = u * E1 - v * F0; F0 = v * E1 + u * F0; }
      ctx.setTransform(a * A0 + c * B0, b * A0 + d * B0, a * C0 + c * D0, b * C0 + d * D0, a * E0 + c * F0 + e, b * E0 + d * F0 + g);
      if (A !== ga) { ga = A; ctx.globalAlpha = A > 1 ? 1 : A; }
      ctx.drawImage(p.c, k.j % p.cols * p.W, Math.floor(k.j / p.cols) * p.H, p.W, p.H, p.x, p.y, p.w, p.h);
    }
  }
  if (ga !== -1) ctx.globalAlpha = 1;
}

function stats() {
  let frames = 0, baked = 0; for (const k in REC) { if (REC[k].base) baked++; if (REC[k].frames) REC[k].frames.forEach(l => l.forEach(c => { if (c) frames++; })); }
  return { bakeMs: Math.round(BAKE_MS * 10) / 10, deferredMs: Math.round(deferMs * 10) / 10, initPx, keys: Object.keys(cache).length, baked, frames,
           heroes: Object.keys(HERO).filter(k => HERO[k].ready).map(k => k + '@' + HERO[k].Sn),
           canvasMB: Math.round(canvasBytes / 1048576 * 10) / 10, rigMB: Math.round(rigBytes / 1048576 * 10) / 10, rigs: Object.keys(RIGS).filter(k => rigReady(k)).length, rigQueue: rigQ.length + (rigT ? 1 : 0), mapsMB: Math.round(mapBytes / 1048576 * 10) / 10 };
}
const keys = () => Object.keys(cache);
const isRotating = key => !!(REC[key] && REC[key].def.rot);
window.Sprites = { reset, draw, drawMask, drawShip, drawHero, shadow, castShadow, drawThrust, setTrail, engines, prewarm, prewarmHero, release, wake, group: (g) => (LAZY[g] || []).slice(), paintKey, accOr, withAcc,
                   keys, isRotating, stats, rig, rigReady, rigWant, rigDrop, rigWork, stills, rigPick, rigDraw, _RIGS: RIGS, _cache: cache, _log: BAKE_LOG, _bakeStages: bakeStages, _REC: REC, _DEFS: DEFS, _HERO: HERO,
                   _buildMaps: buildMaps, _renderFrame: renderFrame, _bakeDims: bakeDims };
})();
