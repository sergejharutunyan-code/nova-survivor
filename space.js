/* =====================================================================
   NOVA SURVIVOR — cinematic space backdrops (menu hero + gameplay field).

   Space.draw(ctx, W, H, t)                         menu / shell backdrop
   Space.drawPlay(ctx, W, H, camX, camY, t, sector) gameplay backdrop (sector optional, int >= 0)
   Space.sectorAccent(sector) -> '#rrggbb'          accent colour for UI banners / chips
   Space.sectorName(sector)   -> 'Ion Belt', 'Outer Rim II', ...
   Space.prewarm(sector)                            bake a sector in idle slices (no hitch later)
   Space.SECTORS                                    [{name, accent}] for the 6 themes
   Space.setMenuTheme(id)                           menu backdrop: ''|ion|crimson|void|horizon (Phase 4 · B, cosmetic)

   Art direction: one world-fixed key light from the upper-left, low-contrast play field so
   ships, enemies and bullets pop, glow only on emissive things (stars, accretion, embers).

   Performance model (Canvas 2D on phones): everything expensive — fbm nebulae, planets,
   vignettes, dense star fields — is baked once per (resize | sector) into DEVICE-resolution
   canvases and blitted pixel-aligned (1:1, no resampling) every frame. Per frame there is
   no gradient creation, no shadowBlur, no getImageData: a couple of blits plus a few hundred
   tiny arcs. Sector bakes run in idle slices (prewarm) so sector changes don't hitch.
   ===================================================================== */
(() => {
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rng = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash2 = (i, j, s) => { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mkC = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const now = () => (window.performance && performance.now ? performance.now() : Date.now());
const idle = (fn) => { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 400 }); else setTimeout(fn, 24); };
const devRatio = (ctx, w) => clamp((ctx.canvas.width / (w || 1)) || 1, 0.5, 4);

// ---------------------------------------------------------------- value noise / fbm
const NT = new Float32Array(65536);
{ const r = rng(0x9e3779b9); for (let i = 0; i < 65536; i++) NT[i] = r(); }
function vn(x, y) {
  const xf = Math.floor(x), yf = Math.floor(y), fx = x - xf, fy = y - yf;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);   // quintic: no lattice creases
  const x0 = xf & 255, x1 = (xf + 1) & 255, y0 = (yf & 255) << 8, y1 = ((yf + 1) & 255) << 8;
  const a = NT[y0 | x0], b = NT[y0 | x1], c = NT[y1 | x0], d = NT[y1 | x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// fbm with a rotate+scale between octaves (kills value-noise grid artefacts)
function fbm(x, y, o) {
  let s = 0, a = 0.5, n = 0; const X0 = 0.8 * x - 0.6 * y; y = 0.6 * x + 0.8 * y; x = X0;   // rotated lattice: no screen-aligned features
  for (let i = 0; i < o; i++) { s += a * vn(x, y); n += a; const X = 1.6 * x + 1.2 * y + 7.31, Y = -1.2 * x + 1.6 * y + 3.17; x = X; y = Y; a *= 0.5; }
  return s / n;
}

// ---------------------------------------------------------------- shared star colour mix
// Real colour-temperature distribution (O/B blue-white -> G white -> K/M orange), weighted.
const STAR_T = [['#9db4ff', 7], ['#b5c7ff', 12], ['#d3ddff', 18], ['#f4f6ff', 26], ['#fff4e8', 17], ['#ffe2c0', 12], ['#ffc98e', 6], ['#ffb27a', 2]];
const STAR_COLS = STAR_T.map(s => s[0]);
const STAR_RGB = STAR_COLS.map(hex);
const starColIdx = (r) => { let tot = 0; for (const s of STAR_T) tot += s[1]; let x = r * tot; for (let i = 0; i < STAR_T.length; i++) { x -= STAR_T[i][1]; if (x <= 0) return i; } return 3; };

// Dither tile: breaks 8-bit banding in the dark baked gradients (applied once per bake).
let ditherTile = null;
function dither(g, w, h) {
  if (!ditherTile) {
    ditherTile = mkC(96, 96); const dg = ditherTile.getContext('2d'), im = dg.createImageData(96, 96), D = im.data, r = rng(77);
    for (let i = 0; i < D.length; i += 4) { D[i] = D[i + 1] = D[i + 2] = 255; D[i + 3] = (r() * 2.3) | 0; }   // +0..2 levels: enough to break 8-bit banding, below visible grain
    dg.putImageData(im, 0, 0);
  }
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = g.createPattern(ditherTile, 'repeat'); g.fillRect(0, 0, w, h); g.restore();
}

// Smooth big upscale of a low-res bake: bicubic 2x steps, then one short bilinear step (fast, no Mach bands).
function upscale(g, src, dw, dh) {
  while (dw / src.width > 2.4) { const m = mkC(src.width * 2, src.height * 2), mg = m.getContext('2d'); mg.imageSmoothingEnabled = true; mg.imageSmoothingQuality = 'high'; mg.drawImage(src, 0, 0, m.width, m.height); src = m; }
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low'; g.drawImage(src, 0, 0, dw, dh); g.imageSmoothingQuality = 'high';
}
// Rasterise a bake canvas now (inside its time slice) instead of lazily on first use: sampling it
// into a 1x1 sink forces the recorded ops to resolve, without a pixel readback (no getImageData).
let sink = null;
const flush = (g) => { try { if (!sink) sink = mkC(1, 1).getContext('2d'); sink.drawImage(g.canvas, 0, 0, 1, 1); } catch (e) {} };

// Bake a field of tiny crisp stars straight into a device-res canvas (no per-frame cost).
function bakeStars(g, x0, y0, w, h, count, dpr, seed, bright, mask) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = x0 + r() * w, y = y0 + r() * h, m = Math.pow(r(), 3.2) * bright, c = STAR_RGB[starColIdx(r())];
    if (mask && r() > mask((x - x0) / w, (y - y0) / h)) continue;
    const rad = (0.42 + 1.05 * m) * dpr;
    g.fillStyle = rgba(c, clamp(0.16 + 0.75 * m + r() * 0.12, 0, 1));
    if (rad < 0.9) g.fillRect(x, y, 1, 1);
    else { g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill(); }
  }
}

// ---------------------------------------------------------------- nebula (chunkable)
// Volumetric-looking emission nebula: a soft low-frequency ENVELOPE decides where gas lives,
// a gently domain-warped fbm adds wisps inside it, density is self-shadowed toward the key
// light (density difference along the light direction lifts the lit rims), broad soft dark
// dust lanes cut through the bright parts. Writes an opaque low-res canvas (upscaled later).
function nebulaJob(lw, lh, o) {
  const cv = mkC(lw, lh), g = cv.getContext('2d'), img = g.createImageData(lw, lh), D = img.data;
  const N = new Float32Array(lw * lh);
  const R = rng(o.seed), sx = R() * 180 + 10, sy = R() * 180 + 10, lx = R() * 180, ly = R() * 180, ex = R() * 180, ey = R() * 180;
  const S = o.freq / Math.min(lw, lh);
  const k = Math.max(1, Math.round(Math.min(lw, lh) * 0.012));
  const T = o.top, Bo = o.bot, A = o.A, B = o.B, C = o.C;
  const amb = o.amb || 0, soft = o.soft == null ? 0.45 : o.soft, eLo = o.envLo == null ? 0.36 : o.envLo, eHi = o.envHi == null ? 0.72 : o.envHi;
  let j = 0, lum = 0;
  return {
    canvas: cv,
    step(budget) {
      const t0 = now();
      for (; j < lh; j++) {
        if (j % 4 === 0 && now() - t0 > budget) return false;
        const v = j / (lh - 1 || 1), jj = (j >= k ? j - k : 0) * lw;
        const br = T[0] + (Bo[0] - T[0]) * v, bgc = T[1] + (Bo[1] - T[1]) * v, bb = T[2] + (Bo[2] - T[2]) * v;
        for (let i = 0; i < lw; i++) {
          const u = i / (lw - 1 || 1), px = i * S + sx, py = j * S + sy;
          const e = fbm(px * 0.42 + ex, py * 0.42 + ey, 2), mk = o.mask ? o.mask(u, v) : 1, env = sstep(eLo, eHi, e) * mk;
          const qx = fbm(px, py, 2), qy = fbm(px + 5.2, py + 1.3, 2);
          const n = fbm(px + o.warp * (qx - 0.5) * 3, py + o.warp * (qy - 0.5) * 3, 4);
          const d = env * (soft + (1 - soft) * sstep(o.lo, o.hi, n));
          const idx = j * lw + i; N[idx] = d;
          const sh = clamp((d - N[jj + (i >= k ? i - k : 0)]) * o.shade, -1, 1);
          const cm = sstep(0.38, 0.62, qy), lit = d * (0.72 + 0.42 * sh), core = d * d * d * o.core;
          const hz = amb * e * (0.5 + 0.5 * mk);   // ambient colour wash (theme identity everywhere)
          let r = br + (A[0] + (B[0] - A[0]) * cm) * (lit + hz) + C[0] * core;
          let gg = bgc + (A[1] + (B[1] - A[1]) * cm) * (lit + hz) + C[1] * core;
          let b = bb + (A[2] + (B[2] - A[2]) * cm) * (lit + hz) + C[2] * core;
          if (o.lane) {
            const L = fbm(px * 1.1 + lx, py * 1.1 + ly, 3);
            const f = 1 - (1 - sstep(0, o.laneW, Math.abs(L - 0.5))) * o.lane * sstep(0.08, 0.45, d);
            r *= f; gg *= f; b *= f;
          }
          const p = idx << 2; D[p] = r; D[p + 1] = gg; D[p + 2] = b; D[p + 3] = 255;
          lum += 0.2126 * D[p] + 0.7152 * D[p + 1] + 0.0722 * D[p + 2];
        }
      }
      // brightness guard: every seed / tier stays within the theme's luminance budget
      const mean = lum / (lw * lh);
      if (o.maxMean && mean > o.maxMean) { const f = o.maxMean / mean; for (let p = 0; p < D.length; p += 4) { D[p] *= f; D[p + 1] *= f; D[p + 2] *= f; } }
      g.putImageData(img, 0, 0);
      return true;
    },
  };
}

// Electric filaments (ION BELT): long meandering plasma strands stroked at bake time — soft glow
// passes + a thin core, brightness varying along the length and fading out at both ends.
function strands(g, x0, y0, w, h, dpr, rgb, seed, n) {
  const r = rng(seed), D = Math.max(w, h);
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (let s = 0; s < n; s++) {
    const vert = r() < 0.5, side = r() < 0.5, px0 = vert ? (side ? 0.03 + r() * 0.1 : 0.87 + r() * 0.1) : r(), py0 = vert ? r() : (side ? 0.03 + r() * 0.1 : 0.87 + r() * 0.1);
    let x = x0 + px0 * w, y = y0 + py0 * h, ang = (vert ? Math.PI / 2 : 0) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.9;
    const len = D * (0.18 + r() * 0.2), N = 64, stepL = len / N, pts = [], amp = (1.5 + r() * 2.5) * dpr;
    for (let i = 0; i <= N; i++) {
      const jx = (r() - 0.5) * amp, jy = (r() - 0.5) * amp;     // fine electric jitter
      pts.push(x + jx, y + jy);
      ang += (vn(i * 0.22 + s * 13.1, s * 7.7) - 0.5) * 0.55; x += Math.cos(ang) * stepL; y += Math.sin(ang) * stepL;
    }
    for (const [lwid, a] of [[12, 0.016], [4.5, 0.036]]) {      // soft glow: one path per pass
      g.lineWidth = lwid * dpr; g.strokeStyle = rgba(rgb, a);
      g.beginPath(); g.moveTo(pts[4], pts[5]); for (let i = 3; i < N - 1; i++) g.lineTo(pts[i * 2], pts[i * 2 + 1]); g.stroke();
    }
    g.lineWidth = 1.3 * dpr;                                       // core: brightness varies, ends fade
    for (let i = 0; i < N; i++) {
      const t = i / N, env = Math.pow(Math.sin(Math.PI * t), 0.8) * (0.45 + 0.55 * vn(i * 0.3 + s * 3.3, 5.5 + s));
      g.strokeStyle = rgba(rgb, 0.26 * env);
      g.beginPath(); g.moveTo(pts[i * 2], pts[i * 2 + 1]); g.lineTo(pts[i * 2 + 2], pts[i * 2 + 3]); g.stroke();
    }
  }
  g.restore();
}

// Living ornaments of map 2 (The Veil), baked once per sector: dim, near the edges, never brighter than a hostile.
const ORN = {
  // a point near the frame's edge: [x, y, inward angle]
  _edge(r, x0, y0, w, h) { const v = r() < 0.5, far = r() < 0.5; return v ? [x0 + (far ? 1 - r() * 0.12 : r() * 0.12) * w, y0 + r() * h, far ? Math.PI : 0] : [x0 + r() * w, y0 + (far ? 1 - r() * 0.1 : r() * 0.1) * h, far ? -Math.PI / 2 : Math.PI / 2]; },
  _line(g, pts, wide, rgb, a, dpr) { for (const [k, q] of [[7, 0.10], [3, 0.28], [1, 1]]) { g.lineWidth = wide * k * dpr; g.strokeStyle = rgba(rgb, a * q); g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); } },
  // far jellyfish: a faint bell and trailing threads
  jelly(g, x0, y0, w, h, dpr, c, seed) {
    const r = rng(seed); g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const [ex, ey] = ORN._edge(r, x0, y0, w, h), x = ex + (r() - 0.5) * w * 0.2, y = ey + (r() - 0.5) * h * 0.2, R = (12 + r() * 30) * dpr, an = (r() - 0.5) * 1.4, col = c[(r() * c.length) | 0], a = 0.05 + r() * 0.09;
      g.save(); g.translate(x, y); g.rotate(an);
      const gr = g.createRadialGradient(0, -R * 0.2, R * 0.1, 0, 0, R * 1.5); gr.addColorStop(0, rgba(col, a * 1.5)); gr.addColorStop(0.55, rgba(col, a * 0.7)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.beginPath(); g.moveTo(-R, R * 0.2); g.bezierCurveTo(-R * 1.1, -R * 1.25, R * 1.1, -R * 1.25, R, R * 0.2); g.quadraticCurveTo(0, R * 0.55, -R, R * 0.2); g.fill();
      g.strokeStyle = rgba(col, a * 2.2); g.lineWidth = 1.1 * dpr; g.beginPath(); g.moveTo(-R, R * 0.2); g.bezierCurveTo(-R * 1.1, -R * 1.25, R * 1.1, -R * 1.25, R, R * 0.2); g.stroke();
      for (let k = -3; k <= 3; k++) { const L = R * (1.6 + r() * 1.6), p = r() * TAU, pts = []; for (let j = 0; j <= 12; j++) { const q = j / 12; pts.push(k * R * 0.28 + Math.sin(p + q * 5) * R * 0.16 * q, R * 0.28 + q * L); } g.lineWidth = 0.9 * dpr; g.strokeStyle = rgba(col, a * 1.1); g.beginPath(); g.moveTo(pts[0], pts[1]); for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j], pts[j + 1]); g.stroke(); }
      g.restore();
    } g.restore();
  },
  // coral growing in from the frame
  reef(g, x0, y0, w, h, dpr, c, seed) {
    const r = rng(seed); g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const grow = (x, y, a, L, wd, d, col, al) => { const n = 6, pts = [x, y]; for (let i = 0; i < n; i++) { a += (r() - 0.5) * 0.35; x += Math.cos(a) * L / n; y += Math.sin(a) * L / n; pts.push(x, y); } ORN._line(g, pts, wd, col, al, dpr);
      if (d <= 0) { const gr = g.createRadialGradient(x, y, 0, x, y, 7 * dpr); gr.addColorStop(0, rgba(col, al * 2.6)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(x - 7 * dpr, y - 7 * dpr, 14 * dpr, 14 * dpr); return; }
      const k = 2 + (r() < 0.4 ? 1 : 0); for (let i = 0; i < k; i++) grow(x, y, a + (i - (k - 1) / 2) * 0.75 + (r() - 0.5) * 0.3, L * 0.72, wd * 0.72, d - 1, col, al); };
    for (let i = 0; i < 9; i++) { const [x, y, a] = ORN._edge(r, x0, y0, w, h); grow(x, y, a + (r() - 0.5) * 0.7, Math.min(w, h) * (0.07 + r() * 0.05), 2.4, 3, c[(r() * c.length) | 0], 0.07 + r() * 0.05); }
    g.restore();
  },
  // kelp: long swaying stems with leaves, rising along the sides
  kelp(g, x0, y0, w, h, dpr, c, seed) {
    const r = rng(seed); g.save(); g.lineCap = 'round';
    for (let i = 0; i < 13; i++) {
      const side = i % 2, bx = x0 + (side ? 1 - r() * 0.24 : r() * 0.24) * w, L = h * (0.5 + r() * 0.6), col = c[(r() * c.length) | 0], al = 0.06 + r() * 0.08, p = r() * TAU, pts = [], N = 44;
      for (let j = 0; j <= N; j++) { const q = j / N; pts.push(bx + Math.sin(p + q * 6.5) * 22 * dpr * (0.3 + q) + (side ? -1 : 1) * q * q * 40 * dpr, y0 + h + 46 * dpr - q * L); }
      g.globalCompositeOperation = 'lighter'; ORN._line(g, pts, 1.6, col, al, dpr);
      for (let j = 3; j < N; j += 2) { const x = pts[j * 2], y = pts[j * 2 + 1], dx = pts[j * 2 + 2] - x, dy = pts[j * 2 + 3] - y, a = Math.atan2(dy, dx) + (j % 4 === 1 ? 0.75 : -0.75), l = (10 + 12 * r()) * dpr * (1 - j / N * 0.5), ax = Math.cos(a), ay = Math.sin(a);
        g.fillStyle = rgba(col, al * 0.8); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + ax * l * 0.5 - ay * l * 0.24, y + ay * l * 0.5 + ax * l * 0.24, x + ax * l, y + ay * l); g.quadraticCurveTo(x + ax * l * 0.5 + ay * l * 0.24, y + ay * l * 0.5 - ax * l * 0.24, x, y); g.fill(); }
    } g.restore();
  },
  // frozen lightning between dark walls
  bolt(g, x0, y0, w, h, dpr, c, seed) {
    const r = rng(seed); g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
    const zap = (x, y, a, L, wd, d, col, al) => { const n = 9, pts = [x, y]; for (let i = 0; i < n; i++) { const b = a + (r() - 0.5) * 1.5; x += Math.cos(b) * L / n; y += Math.sin(b) * L / n; pts.push(x, y); if (d > 0 && r() < 0.26) zap(x, y, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), L * 0.42, wd * 0.6, d - 1, col, al * 0.75); } ORN._line(g, pts, wd, col, al, dpr); };
    for (let i = 0; i < 6; i++) { const [x, y, a] = ORN._edge(r, x0, y0, w, h); zap(x, y, a + (r() - 0.5) * 1.4, Math.max(w, h) * (0.16 + r() * 0.14), 1.3, 2, c[(r() * c.length) | 0], 0.10 + r() * 0.08); }
    g.restore();
  },
  // clusters of glowing roe
  roe(g, x0, y0, w, h, dpr, c, seed) {
    const r = rng(seed); g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) { const [ex, ey] = ORN._edge(r, x0, y0, w, h), col = c[(r() * c.length) | 0], n = 8 + (r() * 16 | 0), al = 0.05 + r() * 0.06;
      for (let k = 0; k < n; k++) { const a = r() * TAU, d = Math.sqrt(r()) * 46 * dpr, x = ex + Math.cos(a) * d, y = ey + Math.sin(a) * d, R = (4 + r() * 8) * dpr, gr = g.createRadialGradient(x - R * 0.2, y - R * 0.2, 0, x, y, R);
        gr.addColorStop(0, rgba(col, al * 3)); gr.addColorStop(0.35, rgba(col, al)); gr.addColorStop(0.86, rgba(col, al * 0.8)); gr.addColorStop(0.95, rgba(col, al * 2)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); } }
    g.restore();
  },
  // the maw: ribs of something vast on both sides
  maw(g, x0, y0, w, h, dpr, c, seed) {
    const r = rng(seed); g.save(); g.lineCap = 'round';
    for (const side of [0, 1]) for (let i = 0; i < 8; i++) { const y = y0 + h * (0.02 + i * 0.135 + r() * 0.03), L = w * (0.13 + 0.12 * Math.sin(i / 7 * Math.PI)) + 60 * dpr, d = side ? -1 : 1, bx = side ? x0 + w + 46 * dpr : x0 - 46 * dpr, wd = h * 0.030, tx = bx + d * L, ty = y + h * 0.075;
      g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(2,1,6,0.55)'; g.beginPath(); g.moveTo(bx, y - wd); g.quadraticCurveTo(bx + d * L * 0.72, y - wd * 0.6, tx, ty); g.quadraticCurveTo(bx + d * L * 0.5, y + wd * 1.7, bx, y + wd); g.fill();
      g.globalCompositeOperation = 'lighter'; const pts = []; for (let j = 0; j <= 14; j++) { const q = j / 14, u = 1 - q; pts.push(u * u * bx + 2 * u * q * (bx + d * L * 0.72) + q * q * tx, u * u * (y - wd) + 2 * u * q * (y - wd * 0.6) + q * q * ty); } ORN._line(g, pts, 1.2, c[i % 2 ? 1 : 0], 0.15, dpr); }
    g.restore();
  },
};

// ---------------------------------------------------------------- shaded spheres
// Per-pixel lit sphere (planet / moon) incl. atmosphere halo, into an RGBA canvas covering the
// region [rx, ry, rw, rh] (CSS px) at scale q. Key light from the upper-left: soft terminator,
// limb darkening, fresnel scattering + a thin bright rim on the lit limb, warm scattering where
// the limb crosses the terminator, faint airglow on the night side. Analytic edge AA.
function sphereCanvas(cx, cy, R, rx, ry, rw, rh, q, P) { const j = sphereJob(cx, cy, R, rx, ry, rw, rh, q, P); j.step(1e9); return j.canvas; }
function sphereJob(cx, cy, R, rx, ry, rw, rh, q, P) {
  const lw = Math.max(2, Math.ceil(rw * q)), lh = Math.max(2, Math.ceil(rh * q));
  const cv = mkC(lw, lh), g = cv.getContext('2d'), img = g.createImageData(lw, lh), D = img.data;
  const L = P.light, Lm = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]), lx = L[0] / Lm, ly = L[1] / Lm, lz = L[2] / Lm;
  const lxy = Math.sqrt(lx * lx + ly * ly) || 1;
  const ax = P.axis[0], ay = P.axis[1], az = P.axis[2];
  const halo = P.halo, pxR = R * q, hmax = (1 + halo * 5) * (1 + halo * 5);
  const S0 = P.surf0, S1 = P.surf1, S2 = P.surf2, AT = P.atm, NG = P.night, TW = P.term, RL = P.rim;
  let j = 0;
  return { canvas: cv, step(budget) {
  const t0 = now();
  for (; j < lh; j++) {
    if (j % 4 === 0 && now() - t0 > budget) return false;
    const Y = (ry + (j + 0.5) / q - cy) / R;
    for (let i = 0; i < lw; i++) {
      const X = (rx + (i + 0.5) / q - cx) / R, rr = X * X + Y * Y, p = (j * lw + i) << 2;
      if (rr > hmax) { D[p + 3] = 0; continue; }
      const dist = Math.sqrt(rr), cover = clamp((1 - dist) * pxR + 0.5, 0, 1);
      const face = sstep(-0.4, 0.8, (X * lx + Y * ly) / ((dist * lxy) || 1));
      const hal = Math.exp(-Math.max(0, dist - 1) / halo) * (0.1 + 0.9 * face) * P.haloA;
      let r = AT[0], gg = AT[1], b = AT[2], a = hal;
      if (cover > 0) {
        const nz = Math.sqrt(Math.max(0, 1 - Math.min(rr, 1))), nx = X, ny = Y;
        const ndl = nx * lx + ny * ly + nz * lz;
        const lat = nx * ax + ny * ay + nz * az;
        const tq = fbm(nx * P.tf + 3.1, ny * P.tf + nz * 1.7 + 8.3, 3);
        const band = fbm(lat * P.bands + (tq - 0.5) * P.turb, (nx * 0.8 + nz * 0.6) * 1.3 + 11.3, 3);
        const bv = sstep(0.36, 0.64, band);
        let sr = S0[0] + (S1[0] - S0[0]) * bv, sg = S0[1] + (S1[1] - S0[1]) * bv, sb = S0[2] + (S1[2] - S0[2]) * bv;
        const hi = sstep(0.6, 0.85, tq) * P.spots; sr += (S2[0] - sr) * hi; sg += (S2[1] - sg) * hi; sb += (S2[2] - sb) * hi;
        const day = sstep(-0.05, 0.3, ndl), diff = Math.pow(clamp(ndl, 0, 1), 1.25) * (0.5 + 0.5 * Math.sqrt(nz));
        const mu = 1 - nz, fres = mu * mu * Math.sqrt(mu), lim = sstep(-0.12, 0.45, ndl);
        const rimL = Math.pow(mu, 9) * lim * P.rimA;
        const term = fres * Math.exp(-((ndl - 0.04) * (ndl - 0.04)) / 0.008) * P.termA;
        const glow = fres * (1 - lim);
        const cr = sr * diff + AT[0] * fres * lim * P.atmA + RL[0] * rimL + TW[0] * term + NG[0] * (1 - day) + NG[0] * glow * 3;
        const cg = sg * diff + AT[1] * fres * lim * P.atmA + RL[1] * rimL + TW[1] * term + NG[1] * (1 - day) + NG[1] * glow * 3;
        const cb = sb * diff + AT[2] * fres * lim * P.atmA + RL[2] * rimL + TW[2] * term + NG[2] * (1 - day) + NG[2] * glow * 3;
        const ha = a * (1 - cover), oa = cover + ha;
        r = (cr * cover + AT[0] * ha) / oa; gg = (cg * cover + AT[1] * ha) / oa; b = (cb * cover + AT[2] * ha) / oa; a = oa;
      }
      D[p] = r; D[p + 1] = gg; D[p + 2] = b; D[p + 3] = a * 255;
    }
  }
  g.putImageData(img, 0, 0);
  return true;
  } };
}

// =====================================================================  MENU BACKDROP
const MENU = { key: '', bake: null, old: null, job: null, reqKey: '', reqT: 0, fade0: -9, stars: null, bright: null, spikes: {}, streak: null, shoots: [], nextShoot: 4, lastT: 0, lastSeen: 0, firstSeen: 0 };
let ptx = 0.5, pty = 0.5, pcx = 0.5, pcy = 0.5;
try { window.addEventListener('pointermove', e => { ptx = e.clientX / (window.innerWidth || 1); pty = e.clientY / (window.innerHeight || 1); }, { passive: true }); } catch (e) {}

function menuLayout(w, h) {
  const portrait = h > w * 1.12;
  const R = portrait ? w * 1.02 : Math.max(w * 0.9, h * 1.15);
  const capH = portrait ? Math.min(h * 0.205, R * 0.52) : h * 0.215;
  const cx = w * (portrait ? 0.30 : 0.28), cy = h + R - capH;
  const mr = clamp(Math.min(w, h) * 0.021, 7, 20);
  const mx = w * (portrait ? 0.88 : 0.84), my = h * (portrait ? 0.255 : 0.17);   // portrait: clear of the NOVA wordmark
  return { portrait, R, cx, cy, mr, mx, my };
}
const MENU_NEB = { top: hex('#070b1a'), bot: hex('#04050c'), A: hex('#3d3aa6'), B: hex('#186f90'), C: hex('#c4aaff'),
  freq: 2.2, warp: 0.8, lo: 0.36, hi: 0.78, soft: 0.38, envLo: 0.3, envHi: 0.68, shade: 4, core: 0.6, lane: 0.55, laneW: 0.1 };
const PLANET = { light: [-0.8, -0.4, 0.44], axis: [0.3, -0.92, 0.25], tf: 3.0, bands: 13, turb: 3.2, spots: 0.5,
  surf0: hex('#06131f'), surf1: hex('#2f6d8a'), surf2: hex('#a6d8e2'), atm: hex('#5fbcff'), rim: hex('#d9f6ff'), night: [2, 4, 9], term: hex('#ff8a4a'),
  atmA: 1.0, rimA: 0.6, termA: 0.18, halo: 0.02, haloA: 0.5 };
const MOON = { light: [-0.8, -0.4, 0.44], axis: [0, -1, 0], tf: 6, bands: 1.2, turb: 5, spots: 0.6,
  surf0: hex('#46423f'), surf1: hex('#857e77'), surf2: hex('#2e2b29'), atm: hex('#cfd8e6'), rim: hex('#f0f0f0'), night: [2, 2, 4], term: hex('#ffb07a'),
  atmA: 0.12, rimA: 0.25, termA: 0.0, halo: 0.04, haloA: 0.08 };
// Phase 4 · B (4.5): Flight Log backdrops, the menu seen from another sector: nebula, planet and limb colours (limb: lit → fading).
// Kept as dark as the home view: the menu's text sits on them (tools/bot/flightlog.js measures 4.5:1).
const menuT = (neb, planet, limb, hole) => ({ neb: rgbs(neb), planet: rgbs(planet), limb, hole });
const rgbs = (o) => { const r = {}; for (const k in o) r[k] = hex(o[k]); return r; };
const MENU_THEMES = {
  ion:     menuT({ top: '#04131c', bot: '#02070c', A: '#0d6076', B: '#1c4f9c', C: '#9ff2ff' }, { surf0: '#03161a', surf1: '#1c7f86', surf2: '#a4efe6', atm: '#3fe6ff', rim: '#d4fbff', term: '#6dffc4' }, ['225,255,252', '120,240,250', '60,215,235']),
  crimson: menuT({ top: '#16060a', bot: '#080305', A: '#8c1b38', B: '#6c1f5e', C: '#ffa48c' }, { surf0: '#1a0608', surf1: '#8a302c', surf2: '#eda17c', atm: '#ff5f6e', rim: '#ffdcd0', term: '#ffb04a' }, ['255,236,226', '255,160,140', '255,96,110']),
  void:    menuT({ top: '#0b0718', bot: '#04030a', A: '#4a259a', B: '#23206e', C: '#cfaaff' }, { surf0: '#0d0820', surf1: '#54368f', surf2: '#c3aaf0', atm: '#a77bff', rim: '#eadfff', term: '#ff7ad0' }, ['244,236,255', '196,165,255', '160,120,255']),
  horizon: menuT({ top: '#0c0b0d', bot: '#050506', A: '#4a4038', B: '#38323e', C: '#f0dcb4' }, { surf0: '#0e0c0a', surf1: '#5c5146', surf2: '#d8c39c', atm: '#e8cf9a', rim: '#fff3d8', term: '#ffb060' }, ['255,248,230', '240,214,164', '220,180,120'], true),
};
let menuTheme = '';
function setMenuTheme(id) { menuTheme = Object.prototype.hasOwnProperty.call(MENU_THEMES, id) ? id : ''; }   // '' = the home view; the new bake fades in

// The menu bake runs as a time-sliced job (a few ms per frame) so neither boot nor a resize
// ever produces a long main-thread task; until it lands we draw the previous bake stretched
// (resize) or a plain ink fill (boot), then fade the new bake in.
function menuJob(w, h, dpr, theme) {
  const T = theme ? MENU_THEMES[theme] : null, L = menuLayout(w, h), Md = Math.round(26 * dpr);
  const cw = Math.round(w * dpr), ch = Math.round(h * dpr), bw = cw + 2 * Md, bh = ch + 2 * Md;
  const q = Math.min(0.4, Math.sqrt(36000 / ((bw / dpr) * (bh / dpr))));
  const lw = Math.ceil(bw / dpr * q), lh = Math.ceil(bh / dpr * q), asp = w / h;
  const neb = nebulaJob(lw, lh, Object.assign({ seed: 9, mask: (u, v) => {
    const cxd = Math.abs(u - 0.5) * (asp < 0.9 ? 1 : 1.25);
    const tx = (u - 0.92) * asp, ty = v - 0.06, bx = (u - 0.04) * asp, by = v - 0.55;
    const edge = sstep(0.14, 0.5, cxd), corner = Math.max(1 - sstep(0.0, 0.6, Math.sqrt(tx * tx + ty * ty)), 0.85 * (1 - sstep(0.0, 0.5, Math.sqrt(bx * bx + by * by))));
    const low = sstep(0.6, 0.85, v) * 0.6;          // glow band behind the planet limb
    const calm = 1 - 0.55 * sstep(0.06, 0.22, v) * (1 - sstep(0.62, 0.8, v)) * (1 - 0.8 * edge);   // logo / hero-ship / button column
    return clamp(0.22 + 0.78 * Math.max(edge * 0.85, corner, low), 0, 1) * calm;
  } }, MENU_NEB, T && T.neb));
  const pm = 22, top = Math.max(-pm, L.cy - L.R * 1.12), rx = -pm, ry = top, rw = w + 2 * pm, rh = h + pm - top;
  const sph = sphereJob(L.cx, L.cy, L.R, rx, ry, rw, rh, Math.min(1, Math.sqrt(90000 / (rw * rh))), T ? Object.assign({}, PLANET, T.planet) : PLANET);
  const out = { key: w + 'x' + h + '@' + dpr + theme, w, h, dpr, L, Md, cw, ch, base: null, planet: null, plx: rx, ply: ry, ms: 0 };
  const job = pipeline([
    (b) => neb.step(b),
    () => { out.base = mkC(bw, bh); upscale(out.base.getContext('2d'), neb.canvas, bw, bh); flush(out.base.getContext('2d')); return true; },
    () => { menuBaseA(out.base.getContext('2d'), w, h, dpr, L, Md, cw, ch, bw, bh, T && T.hole); return true; },
    () => { menuBaseB(out.base.getContext('2d'), Md, cw, ch, bw, bh); return true; },
    (b) => sph.step(b),
    () => { out.planet = menuPlanet(sph.canvas, w, h, dpr, L, rx, ry, rw, rh, T ? T.limb : ['225,248,255', '160,220,255', '120,190,255']); return true; },
  ]);
  return { out, step(budget) { const d = job.step(budget); out.ms = job.ms; return d; } };
}

function menuBaseA(g, w, h, dpr, L, Md, cw, ch, bw, bh, hole) {
  // distant sun glare (justifies the upper-left key light), warm + a wider cool haze
  g.globalCompositeOperation = 'lighter';
  const sx = Md - 0.06 * cw, sy = Md - 0.05 * ch, sR = Math.max(cw, ch);
  const gr = g.createRadialGradient(sx, sy, 0, sx, sy, sR * 0.85);
  gr.addColorStop(0, 'rgba(255,186,120,0.30)'); gr.addColorStop(0.18, 'rgba(255,150,90,0.12)'); gr.addColorStop(0.5, 'rgba(120,110,200,0.04)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, bw, bh);
  g.globalCompositeOperation = 'source-over';
  // dense deep-field stars (crisp, device px)
  bakeStars(g, 0, 0, bw, bh, Math.round(w * h / 520), dpr, 31, 0.55, null);
  if (hole) { drawBlackHole(g, Md + (L.mx - L.mr) * dpr, Md + L.my * dpr, L.mr * 0.95 * dpr, dpr); flush(g); return; }   // Event Horizon has no moon
  // distant moon (lit like everything else)
  const mr = L.mr, pad = mr * 0.3;
  const mc = sphereCanvas(L.mx, L.my, mr, L.mx - mr - pad, L.my - mr - pad, 2 * (mr + pad), 2 * (mr + pad), Math.min(2, dpr), MOON);
  g.drawImage(mc, Md + (L.mx - mr - pad) * dpr, Md + (L.my - mr - pad) * dpr, 2 * (mr + pad) * dpr, 2 * (mr + pad) * dpr);
  flush(g);
}
function menuBaseB(g, Md, cw, ch, bw, bh) {
  // vignette (focus + depth), baked: the base layer only ever moves a few px
  const gr = g.createRadialGradient(Md + cw * 0.5, Md + ch * 0.42, Math.min(cw, ch) * 0.25, Md + cw * 0.5, Md + ch * 0.5, Math.max(cw, ch) * 0.78);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.65, 'rgba(1,2,6,0.22)'); gr.addColorStop(1, 'rgba(1,2,6,0.62)');
  g.fillStyle = gr; g.fillRect(0, 0, bw, bh);
  dither(g, bw, bh);
  flush(g);
}

function menuPlanet(lo, w, h, dpr, L, rx, ry, rw, rh, limb) {
  const pl = mkC(Math.round(rw * dpr), Math.round(rh * dpr)), pg = pl.getContext('2d');
  upscale(pg, lo, pl.width, pl.height);
  // crisp lit limb at device resolution (the shaded body is upscaled, the edge must not be)
  const cx = (L.cx - rx) * dpr, cy = (L.cy - ry) * dpr, R = L.R * dpr, lx = -0.8, ly = -0.4, ll = Math.sqrt(lx * lx + ly * ly);
  let gr = pg.createLinearGradient(cx + lx / ll * R, cy + ly / ll * R, cx - lx / ll * R * 0.2, cy - ly / ll * R * 0.2);
  gr.addColorStop(0, 'rgba(' + limb[0] + ',0.95)'); gr.addColorStop(0.45, 'rgba(' + limb[1] + ',0.55)'); gr.addColorStop(0.75, 'rgba(' + limb[2] + ',0.12)'); gr.addColorStop(1, 'rgba(' + limb[2] + ',0)');
  pg.globalCompositeOperation = 'lighter'; pg.strokeStyle = gr;
  pg.globalAlpha = 0.8; pg.lineWidth = 0.9 * dpr; pg.beginPath(); pg.arc(cx, cy, R - 0.5 * dpr, 0, TAU); pg.stroke();
  pg.globalAlpha = 0.2; pg.lineWidth = 3 * dpr; pg.beginPath(); pg.arc(cx, cy, R - 1.6 * dpr, 0, TAU); pg.stroke();
  pg.globalAlpha = 1;
  // fade the planet into the screen vignette (bottom corners) — keeps the frame cohesive
  pg.globalCompositeOperation = 'source-atop';
  gr = pg.createRadialGradient((w * 0.5 - rx) * dpr, (h * 0.42 - ry) * dpr, Math.min(w, h) * 0.25 * dpr, (w * 0.5 - rx) * dpr, (h * 0.5 - ry) * dpr, Math.max(w, h) * 0.78 * dpr);
  gr.addColorStop(0, 'rgba(1,2,6,0)'); gr.addColorStop(0.65, 'rgba(1,2,6,0.2)'); gr.addColorStop(1, 'rgba(1,2,6,0.6)');
  pg.fillStyle = gr; pg.fillRect(0, 0, pl.width, pl.height);
  flush(pg);
  return pl;
}

// per-frame stars (arcs), two depths; bright spiked stars kept to the outer margins / top band
function menuStars(M, w, h, dpr, L) {
  const r = rng(1234), stars = [];
  const nA = Math.round(w * h / 2600), nB = Math.round(w * h / 9000);
  for (let i = 0; i < nA + nB; i++) {
    const far = i < nA, m = Math.pow(r(), 2.2);
    stars.push({ x: r() * (w + 60) - 30, y: r() * (h + 60) - 30, r: far ? 0.5 + 0.55 * m : 0.75 + 0.75 * m, a: far ? 0.3 + 0.45 * m : 0.55 + 0.4 * m,
      k: far ? 0.55 : 0.8, ci: starColIdx(r()), tw: r() < 0.35 ? r() * TAU : -1, ts: 0.6 + r() * 1.4 });
  }
  const keep = (x, y, pad) => { const dx = x - L.mx, dy = y - L.my; return dx * dx + dy * dy > (L.mr + pad) * (L.mr + pad); };
  M.stars = stars.filter(st => keep(st.x, st.y, 14)).sort((a, b) => a.ci - b.ci);
  const bright = [], nb = L.portrait ? 6 : 9;
  for (let i = 0, tries = 0; i < nb && tries < 200; tries++) {
    const x = r() * w, y = r() * h * 0.82, u = x / w;
    const side = L.portrait ? (u < 0.17 || u > 0.83) : (u < 0.2 || u > 0.8 || y < h * 0.1);
    if (!side) continue;
    if ((x - L.cx) * (x - L.cx) + (y - L.cy) * (y - L.cy) < L.R * L.R * 1.12) continue;
    if (!keep(x, y, 40)) continue;
    bright.push({ x, y, s: 0.55 + r() * 0.6, ci: [0, 1, 3, 4, 5, 6][(r() * 6) | 0], tw: r() * TAU });
    i++;
  }
  M.bright = bright;
  if (!M.streak || M.streakDpr !== dpr) { M.streak = streakSprite(dpr); M.streakDpr = dpr; }
}

function spikeSprite(ci, dpr) {
  const S = Math.round(64 * dpr), m = S / 2, c = mkC(S, S), g = c.getContext('2d'), col = STAR_RGB[ci];
  let gr = g.createRadialGradient(m, m, 0, m, m, S * 0.2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, rgba(col, 0.95)); gr.addColorStop(0.3, rgba(col, 0.22)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  for (const [ang, len, a, th] of [[0, 0.5, 0.55, 1.0], [Math.PI / 2, 0.5, 0.55, 1.0], [Math.PI / 4, 0.2, 0.16, 0.8], [-Math.PI / 4, 0.2, 0.16, 0.8]]) {
    g.save(); g.translate(m, m); g.rotate(ang + 0.12);
    const Ln = S * len, lg = g.createLinearGradient(-Ln, 0, Ln, 0);
    lg.addColorStop(0, rgba(col, 0)); lg.addColorStop(0.42, rgba(col, a * 0.35)); lg.addColorStop(0.5, `rgba(255,255,255,${a})`); lg.addColorStop(0.58, rgba(col, a * 0.35)); lg.addColorStop(1, rgba(col, 0));
    g.fillStyle = lg; const t = th * dpr * 0.9; g.fillRect(-Ln, -t / 2, 2 * Ln, t); g.restore();
  }
  return c;
}
function streakSprite(dpr) {
  const L = Math.round(150 * dpr), T = Math.max(3, Math.round(3 * dpr)), c = mkC(L, T), g = c.getContext('2d');
  const lg = g.createLinearGradient(0, 0, L, 0);
  lg.addColorStop(0, 'rgba(160,200,255,0)'); lg.addColorStop(0.85, 'rgba(200,225,255,0.55)'); lg.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.fillStyle = lg; g.beginPath(); g.moveTo(0, T / 2); g.lineTo(L - T / 2, 0); g.lineTo(L, T / 2); g.lineTo(L - T / 2, T); g.closePath(); g.fill();
  return c;
}

function draw(ctx, w, h, t) {
  if (!(w > 0 && h > 0)) return;
  const M = MENU, dpr = devRatio(ctx, w), key = w + 'x' + h + '@' + dpr + menuTheme;
  if (!M.firstSeen || t - M.lastSeen > 1) M.firstSeen = t;
  M.lastSeen = t; PLAY.wantW = w; PLAY.wantH = h; PLAY.wantD = dpr; maybeFreePlay(t);
  // size bookkeeping: stars/layout follow immediately, the heavy bake is debounced + time-sliced
  if (key !== M.reqKey) { M.reqKey = key; M.reqT = t; M.L = menuLayout(w, h); menuStars(M, w, h, dpr, M.L); }
  if ((!M.bake || M.bake.key !== key) && (!M.job || M.job.out.key !== key) && (!M.bake || t - M.reqT > 0.25)) M.job = menuJob(w, h, dpr, menuTheme);
  if (M.job && M.job.step(M.bake ? 5 : 9)) { M.old = M.bake; M.bake = M.job.out; M.job = null; M.fade0 = t; }
  const B = M.bake, fresh = B && B.key === key;
  const dt = clamp(t - M.lastT, 0, 0.05); M.lastT = t;
  pcx += (ptx - pcx) * Math.min(1, dt * 2.2); pcy += (pty - pcy) * Math.min(1, dt * 2.2);
  // slow "floating camera" (Lissajous) + pointer parallax, both scaled by layer depth
  const fx = Math.sin(t * 0.093) * 0.8 + Math.sin(t * 0.041 + 1.3) * 0.5, fy = Math.cos(t * 0.071) * 0.7 + Math.sin(t * 0.029 + 0.4) * 0.45;
  const offX = (k) => (-(pcx - 0.5) * 30 + fx * 7) * k, offY = (k) => (-(pcy - 0.5) * 22 + fy * 6) * k;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  const fade = fresh ? clamp((t - M.fade0) / 0.6, 0, 1) : 1;
  if (fresh && fade >= 1) M.old = null;
  // under-layer while a bake is missing / fading in: previous bake stretched, else plain ink
  const under = !fresh ? B : (fade < 1 ? M.old : null);
  if (!B || (fresh && fade < 1)) {
    if (under) { ctx.drawImage(under.base, under.Md, under.Md, under.cw, under.ch, 0, 0, cw, ch); }
    else { ctx.fillStyle = '#05070d'; ctx.fillRect(0, 0, cw, ch); }
  }
  if (B && !fresh) ctx.drawImage(B.base, B.Md, B.Md, B.cw, B.ch, 0, 0, cw, ch);
  // base (nebula + deep field + moon + vignette): pixel-snapped 1:1 blit
  if (fresh) {
    const Md = B.Md;
    const bx = clamp(Math.round(offX(0.35) * dpr), -Md, Md), by = clamp(Math.round(offY(0.35) * dpr), -Md, Md);
    ctx.globalAlpha = fade; ctx.drawImage(B.base, bx - Md, by - Md); ctx.globalAlpha = 1;
  }
  // stars (arcs; grouped by colour), twinkle on a subset
  let ci = -1; const st = M.stars;
  const ax = offX(0.55), ay = offY(0.55), bxo = offX(0.8), byo = offY(0.8);
  for (let i = 0; i < st.length; i++) {
    const s = st[i];
    if (s.ci !== ci) { ci = s.ci; ctx.fillStyle = STAR_COLS[ci]; }
    const far = s.k < 0.7, x = (s.x + (far ? ax : bxo)) * dpr, y = (s.y + (far ? ay : byo)) * dpr;
    ctx.globalAlpha = s.tw >= 0 ? s.a * (0.62 + 0.38 * Math.sin(t * s.ts + s.tw)) : s.a;
    ctx.beginPath(); ctx.arc(x, y, s.r * dpr, 0, TAU); ctx.fill();
  }
  // bright stars with subtle diffraction spikes
  const sox = offX(0.65), soy = offY(0.65);
  for (const b of M.bright) {
    const sk = b.ci + '@' + dpr, spr = M.spikes[sk] || (M.spikes[sk] = spikeSprite(b.ci, dpr));
    const sz = spr.width * b.s;
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 0.9 + b.tw);
    ctx.drawImage(spr, (b.x + sox) * dpr - sz / 2, (b.y + soy) * dpr - sz / 2, sz, sz);
  }
  // shooting stars (rare, subtle, upper half)
  if (t > M.nextShoot) {
    M.nextShoot = t + 6 + Math.random() * 8;
    if (M.shoots.length < 2) M.shoots.push({ x: Math.random() * w * 0.8, y: Math.random() * h * 0.35, a: 0.32 + Math.random() * 0.3, v: 520 + Math.random() * 260, life: 1 });
  }
  if (M.shoots.length) {
    for (const sh of M.shoots) {
      sh.x += Math.cos(sh.a) * sh.v * dt; sh.y += Math.sin(sh.a) * sh.v * dt; sh.life -= dt * 1.1;
      ctx.globalAlpha = Math.max(0, Math.min(1, sh.life * 2.5, (1 - sh.life) * 6)) * 0.5;
      ctx.setTransform(Math.cos(sh.a), Math.sin(sh.a), -Math.sin(sh.a), Math.cos(sh.a), sh.x * dpr, sh.y * dpr);
      ctx.drawImage(M.streak, -M.streak.width, -M.streak.height / 2);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    M.shoots = M.shoots.filter(s => s.life > 0 && s.x < w + 200 && s.y < h);
  }
  // hero planet (nearest layer): pixel-snapped; stretched while a resize re-bake is pending
  if (B && B.planet) {
    if (fresh) {
      if (fade < 1 && M.old && M.old.planet && M.old.w === w && M.old.h === h && M.old.dpr === dpr) ctx.drawImage(M.old.planet, Math.round((M.old.plx + clamp(offX(1), -20, 20)) * dpr), Math.round((M.old.ply + clamp(offY(1), -20, 20)) * dpr));   // another backdrop: the old planet stays under the new one
      ctx.globalAlpha = fade;
      ctx.drawImage(B.planet, Math.round((B.plx + clamp(offX(1), -20, 20)) * dpr), Math.round((B.ply + clamp(offY(1), -20, 20)) * dpr));
    } else {
      const sx = w / B.w, sy = h / B.h;
      ctx.drawImage(B.planet, B.plx * sx * dpr, B.ply * sy * dpr, B.planet.width / B.dpr * sx * dpr, B.planet.height / B.dpr * sy * dpr);
    }
  }
  ctx.restore();
}

// =====================================================================  GAMEPLAY BACKDROP
// Sector themes (shared contract: 6 themes cycle by sector % 6).
const THEMES = [
  { name: 'Outer Rim', accent: '#7aa2ff', top: '#060a17', bot: '#03050b', A: '#1d2c68', B: '#2a1f5e', C: '#7f96f0', core: 0.3, lane: 0.3, amb: 0.16,
    stars: 1, mote: ['#9fb6ff', '#cfdcff'], moteKind: 'dust', rim: '#8fb0ff', plan: ['#18213f', '#090d1d'] },
  { name: 'Ion Belt', accent: '#3fe6ff', top: '#03101a', bot: '#02060b', A: '#0b4252', B: '#11325c', C: '#5fd8f0', core: 0.25, lane: 0.25, amb: 0.22,
    fil: '#43e8ff', stars: 0.9, mote: ['#7ff3ff', '#bffbff'], moteKind: 'ion', rim: '#62e9ff', plan: ['#0e2832', '#051015'] },
  { name: 'Crimson Expanse', accent: '#ff4d6d', top: '#10050a', bot: '#050205', A: '#5c102a', B: '#4a1046', C: '#e86a5a', core: 0.25, lane: 0.5, amb: 0.26,
    stars: 0.85, mote: ['#ff7a3d', '#ffb36b', '#ff4d6d'], moteKind: 'ember', rim: '#ff7a8a', plan: ['#34101c', '#14050a'] },
  { name: 'Void Reach', accent: '#a77bff', top: '#07050f', bot: '#020104', A: '#2a1450', B: '#150c30', C: '#7a5ae0', core: 0.35, lane: 0.45, amb: 0.35,
    stars: 0.38, mote: ['#9b7bff'], moteKind: 'void', rim: '#a98bff', plan: ['#170e2b', '#07040d'] },
  { name: 'Solar Forge', accent: '#ffa53a', top: '#0e0703', bot: '#050302', A: '#4a1f08', B: '#3c2709', C: '#d8904a', core: 0.42, lane: 0.4, amb: 0.14, seedOff: 5,
    glare: '#ffb24a', stars: 0.75, mote: ['#ffb45c', '#ffd79a', '#ff7f2a'], moteKind: 'spark', rim: '#ffbd70', plan: ['#331a0b', '#120803'] },
  { name: 'Event Horizon', accent: '#e8cf9a', top: '#09090b', bot: '#030304', A: '#2a2a30', B: '#201d28', C: '#a8a090', core: 0.25, lane: 0.5, amb: 0.3,
    hole: true, stars: 0.8, mote: ['#d8d2c6', '#f0e2c0'], moteKind: 'dust', rim: '#e8d6b0', plan: ['#222128', '#0a0a0d'] },
];
// Map 2, The Veil (release 3.0): a living nebula. orn = the ornament drawn into the far layer: kelp / reef / jelly / bolt / roe / maw
const THEMES_VEIL = [
  { name: 'Glow Shallows', accent: '#4ff0c0', top: '#03131a', bot: '#02080d', A: '#0c5450', B: '#123a66', C: '#6ff0d0', core: 0.34, lane: 0.22, amb: 0.24, seedOff: 41,
    orn: 'jelly', ornCol: ['#4ff0c0', '#7fb8ff'], stars: 0.6, mote: ['#7ff5d6', '#baffee', '#8fd0ff'], moteKind: 'spore', rim: '#7ff0d8', plan: ['#0d2c30', '#041014'] },
  { name: 'Coral Drift', accent: '#ff7fb0', top: '#140812', bot: '#07030a', A: '#6a1f4e', B: '#28306e', C: '#ff9fb8', core: 0.3, lane: 0.3, amb: 0.22, seedOff: 13,
    orn: 'reef', ornCol: ['#ff7fb0', '#ffb08a'], stars: 0.6, mote: ['#ff9fc4', '#ffd0de', '#ffb08a'], moteKind: 'spore', rim: '#ff9fc0', plan: ['#35142a', '#12060f'] },
  { name: 'Kelp Dark', accent: '#9be04a', top: '#060f06', bot: '#030703', A: '#28520f', B: '#0c4a44', C: '#b8f070', core: 0.24, lane: 0.42, amb: 0.26, seedOff: 29,
    orn: 'kelp', ornCol: ['#8fd63c', '#3fae7a'], stars: 0.45, mote: ['#c4f58a', '#e6ffc0'], moteKind: 'spore', rim: '#a8e870', plan: ['#182c10', '#080f05'] },
  { name: 'Storm Trench', accent: '#6f9bff', top: '#050a1a', bot: '#02040b', A: '#1a2f7a', B: '#3a1f70', C: '#8fb4ff', core: 0.22, lane: 0.5, amb: 0.3, seedOff: 3,
    orn: 'bolt', ornCol: ['#9fc0ff', '#d8b0ff'], stars: 0.5, mote: ['#a8c4ff', '#e0eaff'], moteKind: 'ion', rim: '#8fb0ff', plan: ['#161f44', '#070a18'] },
  { name: 'Brood Deep', accent: '#ffb84a', top: '#120a04', bot: '#060302', A: '#5a2a0a', B: '#4a1430', C: '#ffc070', core: 0.3, lane: 0.4, amb: 0.2, seedOff: 17,
    orn: 'roe', ornCol: ['#ffb84a', '#ff7f9a'], stars: 0.45, mote: ['#ffcf80', '#ffe8c0', '#ff9f8a'], moteKind: 'spore', rim: '#ffc880', plan: ['#361e0c', '#130904'] },
  { name: 'Leviathan Maw', accent: '#d66bff', top: '#0c0514', bot: '#040208', A: '#4a1470', B: '#0a3a50', C: '#e09aff', core: 0.26, lane: 0.55, amb: 0.36, seedOff: 7,
    orn: 'maw', ornCol: ['#d66bff', '#4fe8e0'], stars: 0.35, mote: ['#d8a0ff', '#8ff0ea'], moteKind: 'spore', rim: '#d090ff', plan: ['#261038', '#0b0413'] },
];
const SETS = [THEMES, THEMES_VEIL];
THEMES.concat(THEMES_VEIL).forEach(T => { ['top', 'bot', 'A', 'B', 'C', 'fil', 'rim', 'accent', 'glare'].forEach(k => { if (T[k]) T[k + 'Rgb'] = hex(T[k]); }); T.moteRgb = T.mote.map(hex); T.planRgb = T.plan.map(hex); if (T.ornCol) T.ornRgb = T.ornCol.map(hex); });
const ROMAN = ['', '', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const secIdx = (s) => { s = Math.floor(+s || 0); return s > 0 ? s : 0; };
// Maps (release 3.0): inside this module a sector key is map × SPAN + sector, so bakes of two maps never mix (SPAN is a multiple of 6)
const SPAN = 6000;
let mapIx = 0;
const absKey = (s, m) => (m == null ? mapIx : SETS[m] ? m : 0) * SPAN + Math.min(SPAN - 1, secIdx(s));
const themeOf = (k) => SETS[Math.floor(k / SPAN)][k % 6];
function sectorName(s, m) { const k = absKey(s, m), tier = Math.floor((k % SPAN) / 6) + 1; return themeOf(k).name + (tier >= 2 ? ' ' + (ROMAN[tier] || String(tier)) : ''); }
function sectorAccent(s, m) { return themeOf(absKey(s, m)).accent; }
function setMap(m) { m = SETS[m] ? m : 0; if (m === mapIx) return; mapIx = m; PLAY.jobs.clear(); if (PLAY.w) prewarmKey(absKey(0)); }   // the next run's first sector is baked ahead

const PLAY = { w: 0, h: 0, dpr: 0, cache: new Map(), jobs: new Map(), cur: null, prev: null, fade0: 0, lastT: -1, stars: null, lastSeen: -1, wanted: [], nextAt: 0 };
const PM = 40;                       // CSS px of overscan for the far layer's saturating parallax
const FADE = 1.5;

// Time-sliced pipeline: stages run in order; chunked stages (noise / sphere) take the remaining
// budget, monolithic ones (full-canvas fills, each followed by a raster flush) start only while
// the slice is still young, so a slice overshoots its budget by at most one stage.
function pipeline(stages) {
  let i = 0;
  const P = { ms: 0, done: false, step(budget) {
    if (P.done) return true;
    const t0 = now(); let ran = false;
    while (i < stages.length) {
      const el = now() - t0;
      if (ran && el > budget * 0.3) break;
      if (!stages[i](Math.max(1, budget - el))) { ran = true; break; }
      i++; ran = true;
    }
    P.ms += now() - t0; P.done = i >= stages.length;
    return P.done;
  } };
  return P;
}

function sectorJob(s, w, h, dpr) {
  const T = themeOf(s), tier = Math.floor((s % SPAN) / 6);
  const Md = Math.round(PM * dpr), cw = Math.round(w * dpr), ch = Math.round(h * dpr), bw = cw + 2 * Md, bh = ch + 2 * Md;
  const q = Math.min(0.36, Math.sqrt(30000 / ((bw / dpr) * (bh / dpr))));
  const lw = Math.ceil(bw / dpr * q), lh = Math.ceil(bh / dpr * q), asp = bw / bh;
  const mask = (u, v) => { const X = (u - 0.5) * asp, Y = v - 0.5, d = Math.sqrt(X * X + Y * Y) / Math.max(asp, 1); return 0.35 + 0.65 * sstep(0.08, 0.5, d); };
  const neb = nebulaJob(lw, lh, { seed: 101 + (s % 6) * 7 + tier * 131 + (T.seedOff || 0), top: T.topRgb, bot: T.botRgb, A: T.ARgb, B: T.BRgb, C: T.CRgb,
    freq: 2.1, warp: 0.8, lo: 0.38, hi: 0.8, soft: 0.42, envLo: 0.32, envHi: 0.72, shade: 4, core: T.core, lane: T.lane, laneW: 0.1, amb: T.amb, maxMean: T.maxMean || 17, mask });
  const cx = Md + cw / 2, cy = Md + ch / 2, D = Math.max(cw, ch);
  let base = null, g = null, out = null;
  const job = pipeline([
    (b) => neb.step(b),
    () => { base = mkC(bw, bh); g = base.getContext('2d'); upscale(g, neb.canvas, bw, bh); flush(g); return true; },
    () => {   // far star field (dense, dim, crisp) + ion filaments
      bakeStars(g, 0, 0, bw, bh, Math.round(w * h / 700 * T.stars), dpr, 500 + s * 17, 0.42, null);
      if (T.filRgb) strands(g, Md, Md, cw, ch, dpr, T.filRgb, 300 + s * 11, 5);
      flush(g); return true;
    },
    () => { if (T.orn) { ORN[T.orn](g, Md, Md, cw, ch, dpr, T.ornRgb, 700 + s * 7); flush(g); } return true; },   // map 2: living ornaments
    () => {   // vignette: darker periphery, centre untouched
      const gr = g.createRadialGradient(cx, cy, Math.min(cw, ch) * 0.3, cx, cy, D * 0.75);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.2)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = gr; g.fillRect(0, 0, bw, bh); flush(g); return true;
    },
    () => {   // theme hero element after the vignette so it isn't dimmed
      if (T.glareRgb) {                               // SOLAR FORGE: distant star glare, upper-left (key light side)
        g.globalCompositeOperation = 'lighter';
        const gx = Md - cw * 0.08, gy = Md - ch * 0.04;
        let gr = g.createRadialGradient(gx, gy, 0, gx, gy, D * 0.9);
        gr.addColorStop(0, 'rgba(255,226,170,0.62)'); gr.addColorStop(0.07, rgba(T.glareRgb, 0.26)); gr.addColorStop(0.22, rgba(T.glareRgb, 0.08)); gr.addColorStop(0.55, rgba(T.glareRgb, 0.02)); gr.addColorStop(1, rgba(T.glareRgb, 0));
        g.fillStyle = gr; g.fillRect(0, 0, bw, bh);
        gr = g.createLinearGradient(0, gy - 6 * dpr, 0, gy + 6 * dpr);   // faint anamorphic streak
        gr.addColorStop(0, 'rgba(255,190,110,0)'); gr.addColorStop(0.5, 'rgba(255,200,130,0.10)'); gr.addColorStop(1, 'rgba(255,190,110,0)');
        g.fillStyle = gr; g.fillRect(0, gy - 6 * dpr, bw * 0.75, 12 * dpr);
        g.globalCompositeOperation = 'source-over';
      }
      if (T.hole) drawBlackHole(g, Md + cw * 0.78, Md + ch * 0.2, Math.min(cw, ch) * 0.07, dpr);
      flush(g); return true;
    },
    () => {
      dither(g, bw, bh); flush(g);
      const r = rng(900 + s * 13), motes = [], nm = Math.round(w * h / (T.moteKind === 'void' ? 42000 : 16000));
      for (let i = 0; i < nm; i++) motes.push({ x: r() * (w + 40), y: r() * (h + 40), par: 0.5 + r() * 0.42, r: 0.6 + r() * 1.3, a: 0.12 + r() * 0.22,
        c: rgba(T.moteRgb[(r() * T.moteRgb.length) | 0], 1), ph: r() * TAU, sp: 0.5 + r() * 1.5, vy: 4 + r() * 10 });
      // planetoids are baked lazily on first sight (most sectors never show all three)
      out = { s, T, base, Md, cw, ch, sil: [null, null, null], motes };
      return true;
    },
  ]);
  return { s, step(budget) { const d = job.step(budget); if (d && out) out.ms = Math.round(job.ms); return d; }, result() { return out; } };
}

function drawBlackHole(g, x, y, r, dpr) {
  // halo
  let gr = g.createRadialGradient(x, y, r * 0.8, x, y, r * 6);
  gr.addColorStop(0, 'rgba(255,214,160,0.16)'); gr.addColorStop(0.3, 'rgba(220,190,150,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
  const tilt = -0.18, disk = (front) => {
    g.save(); g.translate(x, y); g.rotate(tilt); g.scale(1, 0.2);
    g.beginPath(); if (front) g.rect(-r * 4, 0, r * 8, r * 4); else g.rect(-r * 4, -r * 4, r * 8, r * 4); g.clip();
    const dg = g.createRadialGradient(0, 0, r * 1.15, 0, 0, r * 3.6);
    dg.addColorStop(0, 'rgba(255,236,200,0.95)'); dg.addColorStop(0.25, 'rgba(255,196,120,0.55)'); dg.addColorStop(0.6, 'rgba(200,140,90,0.18)'); dg.addColorStop(1, 'rgba(120,80,60,0)');
    g.fillStyle = dg; g.beginPath(); g.arc(0, 0, r * 3.6, 0, TAU); g.arc(0, 0, r * 1.1, 0, TAU, true); g.fill();
    // doppler beaming: approaching (left) side brighter
    const lg = g.createLinearGradient(-r * 3.6, 0, r * 3.6, 0);
    lg.addColorStop(0, 'rgba(255,240,210,0.35)'); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.globalCompositeOperation = front ? 'source-over' : 'source-over';
    g.fillStyle = lg; g.beginPath(); g.arc(0, 0, r * 3.6, 0, TAU); g.arc(0, 0, r * 1.1, 0, TAU, true); g.fill();
    g.restore();
  };
  disk(false);
  // lensed far side of the disk: a thin bright ring hugging the shadow, brighter on top
  g.save(); g.translate(x, y); g.rotate(tilt);
  let lr = g.createLinearGradient(0, -r * 1.5, 0, r * 1.5);
  lr.addColorStop(0, 'rgba(255,226,180,0.85)'); lr.addColorStop(0.5, 'rgba(255,200,140,0.25)'); lr.addColorStop(1, 'rgba(255,210,160,0.5)');
  g.strokeStyle = lr; g.lineWidth = r * 0.22; g.beginPath(); g.arc(0, 0, r * 1.22, 0, TAU); g.stroke();
  g.restore();
  // shadow
  g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  // photon ring
  g.strokeStyle = 'rgba(255,236,206,0.7)'; g.lineWidth = Math.max(1, r * 0.04); g.beginPath(); g.arc(x, y, r * 1.03, 0, TAU); g.stroke();
  disk(true);
}

// Distant planetoid for a sector: same per-pixel sphere shader as the menu planet, dim and tinted.
function silhouette(R, T, dpr, k) {
  const pad = R * 0.3, side = 2 * (R + pad), P = {
    light: [-0.8, -0.4, 0.44], axis: [0.35 - k * 0.3, -0.9, 0.2], tf: 2.5 + k, bands: 5 + k * 3, turb: 2.2, spots: 0.3,
    surf0: T.planRgb[1], surf1: T.planRgb[0].map(v => v * 1.9), surf2: T.rimRgb.map(v => v * 0.35), atm: T.rimRgb, rim: T.rimRgb,
    night: [1, 1, 2], term: T.rimRgb, atmA: 0.45, rimA: 0.75, termA: 0.0, halo: 0.035, haloA: 0.22 };
  const q = Math.min(1, Math.sqrt(30000 / (side * side)));
  const lo = sphereCanvas(R + pad, R + pad, R, 0, 0, side, side, q, P);
  const c = mkC(Math.round(side * dpr), Math.round(side * dpr)), g = c.getContext('2d');
  upscale(g, lo, c.width, c.height);
  return c;
}
function buildPlayStars(w, h) {
  const r = rng(4242), out = [];
  const L = [[0.05, w * h / 4200, 0.45, 0.85, 0.22, 0.5], [0.1, w * h / 9000, 0.6, 1.1, 0.35, 0.7], [0.16, w * h / 26000, 0.85, 1.45, 0.5, 0.85]];
  L.forEach(([par, n, r0, r1, a0, a1], li) => {
    for (let i = 0; i < n; i++) { const m = Math.pow(r(), 1.8); out.push({ x: r() * (w + 20), y: r() * (h + 20), par, r: r0 + (r1 - r0) * m, a: a0 + (a1 - a0) * m, ci: starColIdx(r()), rank: r(), tw: li > 0 && r() < 0.3 ? r() * TAU : -1 }); }
  });
  out.sort((a, b) => a.ci - b.ci);
  return out;
}

function getSector(s, sync) {
  let e = PLAY.cache.get(s);
  if (e) return e;
  let job = PLAY.jobs.get(s);
  if (!job) { job = sectorJob(s, PLAY.w, PLAY.h, PLAY.dpr); PLAY.jobs.set(s, job); }
  if (!sync) return null;
  job.step(1e9);
  return adopt(s, job);
}
function adopt(s, job) {
  const e = job.result(); PLAY.jobs.delete(s); PLAY.cache.set(s, e);
  // keep at most 2 baked sectors (current + fading-out, or current + prewarmed next): ~8 MB each at DPR 2
  if (PLAY.cache.size > 2) for (const k of [...PLAY.cache.keys()]) { if (PLAY.cache.size <= 2) break; if ((!PLAY.cur || k !== PLAY.cur.s) && (!PLAY.prev || k !== PLAY.prev.s) && k !== s) PLAY.cache.delete(k); }
  return e;
}
let pumping = false;
function pump() {
  if (pumping) return; pumping = true;
  idle(function slice() {
    let any = false;
    for (const [s, job] of PLAY.jobs) {
      if (!PLAY.w) break;
      if (job.step(6)) adopt(s, job);
      any = true; break;
    }
    if (any && PLAY.jobs.size) idle(slice); else pumping = false;
  });
}
function prewarm(s) { prewarmKey(absKey(s)); }
function prewarmKey(s) {
  if (!PLAY.w) { PLAY.wanted.push(s); return; }
  if (PLAY.cache.has(s) || PLAY.jobs.has(s)) return;
  getSector(s, false); pump();
}

function setPlaySize(w, h, dpr) {
  PLAY.w = w; PLAY.h = h; PLAY.dpr = dpr; PLAY.cache.clear(); PLAY.jobs.clear(); PLAY.cur = PLAY.prev = null;
  PLAY.stars = buildPlayStars(w, h);
}

// free the other mode's big canvases after a few seconds (memory on phones)
function maybeFreePlay(t) {
  if (!PLAY.stars && t - MENU.firstSeen > 2 && PLAY.wantW) { setPlaySize(PLAY.wantW, PLAY.wantH, PLAY.wantD); prewarm(0); return; }
  if (!PLAY.freed && PLAY.lastSeen >= 0 && t - PLAY.lastSeen > 3) {
    PLAY.freed = true;
    const home = absKey(0);
    for (const k of [...PLAY.cache.keys()]) if (k !== home) PLAY.cache.delete(k);
    PLAY.jobs.clear(); PLAY.cur = PLAY.prev = PLAY.stale = null;
    if (!PLAY.cache.has(home) && PLAY.w) prewarmKey(home);   // next run starts in the chosen map's first sector: have it ready
  }
}
function maybeFreeMenu(t) { if ((MENU.bake || MENU.job) && t - MENU.lastSeen > 3) { MENU.bake = MENU.old = MENU.job = null; MENU.reqKey = ''; } }

function drawStarsPlay(ctx, w, h, camX, camY, t, dpr, dens, alpha) {
  const st = PLAY.stars; let ci = -1; const TW = w + 20, TH = h + 20;
  for (let i = 0; i < st.length; i++) {
    const s = st[i]; if (s.rank > dens) continue;
    let x = s.x - camX * s.par; x -= Math.floor(x / TW) * TW; x -= 10;
    let y = s.y - camY * s.par; y -= Math.floor(y / TH) * TH; y -= 10;
    if (s.ci !== ci) { ci = s.ci; ctx.fillStyle = STAR_COLS[ci]; }
    // stars dim slightly toward the screen centre (keeps the action area calm)
    const dx = x / w - 0.5, dy = y / h - 0.5, cf = 0.55 + 0.45 * Math.min(1, (dx * dx + dy * dy) * 6);
    ctx.globalAlpha = alpha * cf * (s.tw >= 0 ? s.a * (0.65 + 0.35 * Math.sin(t * 1.3 + s.tw)) : s.a);
    ctx.beginPath(); ctx.arc(x * dpr, y * dpr, s.r * dpr, 0, TAU); ctx.fill();
  }
}

function drawSil(ctx, e, w, h, camX, camY, dpr, alpha) {
  // world-anchored planetoids on a sparse hashed grid in parallax space (deterministic, infinite)
  const par = 0.22, CS = Math.max(w, h) * 1.35, px = (camX + w / 2) * par, py = (camY + h / 2) * par;
  const i0 = Math.floor((px - w) / CS), i1 = Math.floor((px + w) / CS), j0 = Math.floor((py - h) / CS), j1 = Math.floor((py + h) / CS);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    if (hash2(i, j, 31 + e.s) > 0.42) continue;
    const k = (hash2(i, j, 7 + e.s) * 3) | 0, R = clamp(Math.min(w, h) * [0.05, 0.075, 0.11][k], 20, 110);
    const sx = (i + 0.15 + 0.7 * hash2(i, j, 3)) * CS - px + w / 2, sy = (j + 0.15 + 0.7 * hash2(i, j, 5)) * CS - py + h / 2;
    if (sx < -R * 1.4 || sx > w + R * 1.4 || sy < -R * 1.4 || sy > h + R * 1.4) continue;
    const spr = e.sil[k] || (e.sil[k] = silhouette(R, e.T, dpr, k));
    ctx.globalAlpha = alpha;
    ctx.drawImage(spr, Math.round(sx * dpr - spr.width / 2), Math.round(sy * dpr - spr.height / 2));
  }
}

function drawMotes(ctx, e, w, h, camX, camY, t, dpr, alpha) {
  const kind = e.T.moteKind, TW = w + 40, TH = h + 40;
  for (const m of e.motes) {
    let x = m.x - camX * m.par, y = m.y - camY * m.par, a = m.a;
    if (kind === 'ember' || kind === 'spark') { y -= t * m.vy; x += Math.sin(t * 0.6 * m.sp + m.ph) * 6; a *= 0.55 + 0.45 * Math.sin(t * 3.1 * m.sp + m.ph); }
    else if (kind === 'ion') a *= 0.5 + 0.5 * Math.pow(Math.max(0, Math.sin(t * 0.9 * m.sp + m.ph)), 6) * 2;
    else if (kind === 'spore') { x += Math.sin(t * 0.35 * m.sp + m.ph) * 14; y -= t * m.vy * 0.45; a *= 0.5 + 0.5 * Math.sin(t * 1.1 * m.sp + m.ph); }
    else if (kind === 'void') a *= 0.6 + 0.4 * Math.sin(t * 0.4 * m.sp + m.ph);
    x -= Math.floor(x / TW) * TW; x -= 20; y -= Math.floor(y / TH) * TH; y -= 20;
    ctx.globalAlpha = clamp(a * alpha, 0, 1); ctx.fillStyle = m.c;
    ctx.beginPath(); ctx.arc(x * dpr, y * dpr, m.r * dpr, 0, TAU); ctx.fill();
  }
}

function drawPlay(ctx, w, h, camX, camY, t, sector) {
  if (!(w > 0 && h > 0)) return;
  const P = PLAY, dpr = devRatio(ctx, w), s = absKey(sector);
  camX = +camX || 0; camY = +camY || 0;
  const gap = P.lastT < 0 ? 99 : t - P.lastT; P.lastT = t; P.lastSeen = t; P.freed = false;
  maybeFreeMenu(t);
  // resize: keep the old bake on screen (stretched) while the new size bakes in slices
  if (w !== P.w || h !== P.h || dpr !== P.dpr || !P.stars) { P.stale = P.cur || P.stale; setPlaySize(w, h, dpr); }
  if (P.wanted.length) { const wl = P.wanted; P.wanted = []; wl.forEach(prewarmKey); }
  // sector switch: use the prewarmed bake, else bake in ~6 ms slices while the old sector stays up
  if (!P.cur || P.cur.s !== s) {
    let next = P.cache.get(s);
    if (!next) {
      if (!P.cur && !P.stale) next = getSector(s, true);          // nothing on screen yet: bake now
      else { getSector(s, false); const job = P.jobs.get(s); if (job && job.step(6)) next = adopt(s, job); }
    }
    if (next) {
      if (P.cur && gap < 0.5) { P.prev = P.cur; P.fade0 = t; } else P.prev = null;
      P.cur = next; P.stale = null; P.nextAt = t + 4;
    }
  }
  if (P.nextAt && t > P.nextAt) { P.nextAt = 0; prewarmKey(s + 1); }     // next sector ready before it's needed
  let a = 1;
  if (P.prev) { a = clamp((t - P.fade0) / FADE, 0, 1); a = a * a * (3 - 2 * a); if (a >= 1) P.prev = null; }
  const cur = P.cur || P.stale, prev = P.cur ? P.prev : null;
  if (!cur) return;

  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
  if (!P.cur) ctx.drawImage(cur.base, cur.Md, cur.Md, cur.cw, cur.ch, 0, 0, ctx.canvas.width, ctx.canvas.height);   // stale, stretched
  else {
    // far layer: nebula + dense stars + vignette, saturating parallax (tanh), pixel-snapped 1:1 blit
    const Md = cur.Md, sat = (v) => PM * Math.tanh(v / PM);
    const fx = clamp(Math.round(-sat((camX + w / 2) * 0.035) * dpr), -Md, Md), fy = clamp(Math.round(-sat((camY + h / 2) * 0.035) * dpr), -Md, Md);
    if (prev) { ctx.drawImage(prev.base, fx - prev.Md, fy - prev.Md); ctx.globalAlpha = a; }
    ctx.drawImage(cur.base, fx - Md, fy - Md);
  }
  // parallax star layers (shared; density per theme)
  const dens = prev ? prev.T.stars + (cur.T.stars - prev.T.stars) * a : cur.T.stars;
  drawStarsPlay(ctx, w, h, camX, camY, t, dpr, dens, 1);
  // planetoids (nearer than every star layer, so they occlude stars)
  if (P.cur) { if (prev) drawSil(ctx, prev, w, h, camX, camY, dpr, 1 - a); drawSil(ctx, cur, w, h, camX, camY, dpr, a); }
  // near motes / embers / ion sparks
  if (prev) drawMotes(ctx, prev, w, h, camX, camY, t, dpr, 1 - a);
  drawMotes(ctx, cur, w, h, camX, camY, t, dpr, prev ? a : 1);
  ctx.restore();
}

// Debug / integration aid: bake timings and memory held by baked canvases.
function stats() {
  const px = (c) => (c ? c.width * c.height : 0); let mem = 0; const sectors = [];
  for (const [k, e] of PLAY.cache) { mem += px(e.base); e.sil.forEach(c => { mem += px(c); }); sectors.push({ s: k % SPAN, map: Math.floor(k / SPAN), name: sectorName(k % SPAN, Math.floor(k / SPAN)), bakeMs: e.ms }); }
  const B = MENU.bake; if (B) mem += px(B.base) + px(B.planet);
  return { menu: B ? { key: B.key, bakeMs: Math.round(B.ms || 0), ready: B.key === MENU.reqKey } : null, menuBaking: !!MENU.job,
    play: PLAY.cur ? { sector: PLAY.cur.s % SPAN, map: Math.floor(PLAY.cur.s / SPAN), fading: !!PLAY.prev } : null, sectors, pendingJobs: [...PLAY.jobs.keys()], memMB: +(mem * 4 / 1048576).toFixed(1) };
}

// a small still of a sector for the Maps sheet (its own canvas, not kept)
function thumb(m, s, w, h, dpr) {
  const j = sectorJob(absKey(s, m), w, h, dpr); j.step(1e9); const e = j.result(), c = mkC(e.cw, e.ch); c.getContext('2d').drawImage(e.base, -e.Md, -e.Md); return c;
}
const setInfo = (A) => A.map(T => ({ name: T.name, accent: T.accent }));
window.Space = { draw, drawPlay, setMenuTheme, MENU_THEMES: Object.keys(MENU_THEMES), setMap, thumb, sectorAccent, sectorName, prewarm, stats, SECTORS: setInfo(THEMES), MAPS: SETS.map(setInfo) };
})();
