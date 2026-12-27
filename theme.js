/* NOVA SURVIVOR - theme.js: which look the game wears (release 3.2, docs/themes.md).
   '' = the original look: nothing in this file acts. 'comic' and 'tarot' are printed looks beside it.
   Loaded first, in <head>: the attribute on <html> is set before anything is painted.
   Here: the choice, the inks, and the print step that turns a lit sprite into a printed one.
   themeart.js holds the pictures (space, effects, menu art, transitions); themes.css the screens. */
(function () {
'use strict';

const IDS = ['comic', 'tarot'], SAVE = 'nova_survivor_save_v2', root = document.documentElement;
const norm = (v) => (IDS.indexOf(v) >= 0 ? v : '');
let id = '';
// release 3.5: a look is earned. A save that keeps its list of looks (unlocks.look) shows only one of those; a save from before keeps the one it wears
try { const s = JSON.parse(localStorage.getItem(SAVE) || 'null'), own = s && s.unlocks && s.unlocks.look; id = norm(s && s.theme); if (id && Array.isArray(own) && own.indexOf(id) < 0) id = ''; } catch (_) {}
function mark() {
  if (id) root.setAttribute('data-theme', id); else root.removeAttribute('data-theme');
  root.classList.toggle('th', !!id); for (const k of IDS) root.classList.toggle(k, k === id);   // themes.css: .th = any printed look
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', id === 'comic' ? '#0C0810' : id === 'tarot' ? '#0C3B3F' : m.dataset.base || (m.dataset.base = m.getAttribute('content')));
}

// ================================================================ inks
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = (c) => '#' + c.map(v => ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2)).join('');
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const INK = {
  comic: { ink: '#0B080F', paper: '#FFFFFF', acc: '#FEF14A', red: '#FF3B4F', orange: '#FF8A1E', amber: '#FFA814', yellow: '#FFD21F', lime: '#7CE638', green: '#12D67E', teal: '#10D0A0',
           cyan: '#18C8F8', blue: '#1FA8FF', indigo: '#6A6BFF', violet: '#A84FFF', magenta: '#F048E0', pink: '#FF5CB8', hot: '#FF2E63', white: '#F4F1FA' },
  tarot: { ink: '#1C2635', paper: '#FFF3DC', acc: '#FFE29A', red: '#D8432B', orange: '#DF8A33', amber: '#E29F33', yellow: '#E5BC45', lime: '#A6B64C', green: '#5AAE86', teal: '#4FA39A',
           cyan: '#6CB0C8', blue: '#5C93C6', indigo: '#7C86C4', violet: '#8F76B8', magenta: '#B76CAE', pink: '#DB8AA6', hot: '#D8371F', white: '#EFE3CE' },
};
// the hue order of the named inks (degrees); a neon colour of the original goes to the nearest one
const HUES = [[0, 'red'], [22, 'orange'], [36, 'amber'], [48, 'yellow'], [80, 'lime'], [146, 'green'], [166, 'teal'], [190, 'cyan'], [212, 'blue'], [240, 'indigo'], [268, 'violet'], [302, 'magenta'], [328, 'pink'], [346, 'hot'], [360, 'red']];
const MEMO = { comic: {}, tarot: {} };
function hueOf(c) {
  const r = c[0], g = c[1], b = c[2], M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m;
  if (!d) return 0;
  const h = M === r ? (g - b) / d : M === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  return (h * 60 + 360) % 360;
}
function named(h) { let k = 'red', best = 999; for (const q of HUES) { const e = Math.abs(q[0] - h); if (e < best) { best = e; k = q[1]; } } return k; }
// col('#ff8a5b') -> the ink of the current theme for it (the colour itself without a theme)
function col(c) {
  if (!id || typeof c !== 'string') return c;
  const T = MEMO[id]; if (T[c]) return T[c];
  if (!/^#[0-9a-f]{6}$/i.test(c)) return (T[c] = c);
  const v = rgb(c), M = Math.max(v[0], v[1], v[2]), m = Math.min(v[0], v[1], v[2]);
  return (T[c] = M < 58 ? INK[id].ink : (M - m) / (M || 1) < 0.17 ? (M > 150 ? INK[id].white : INK[id].ink) : INK[id][named(hueOf(v))]);
}

// ================================================================ what is printed in which ink
// ships: base ink per hull; paints: [comic base, comic accent, tarot base, tarot accent] (null = the usual accent)
const SHIPS = {
  player: ['#1FA8FF', '#58B4D6'], ship_reaper: ['#FF2A3D', '#E8432B'], ship_bastion: ['#FF9A12', '#F0A12B'],
  ship_specter: ['#12D67E', '#4FBF8A'], ship_sovereign: ['#FFD21F', '#F0C53C'],
};
const PAINTS = {                                   // by paint slot (game.js, P3_PAINT_SLOTS): Arctic, Gilded, Ember, Apex, Logbook, Starlight; the Sovereign's shop paint is Regal
  board: ['#C9F1FF', '#1FA8FF', '#DDF0F5', '#58B4D6'], shop: ['#FFC516', null, '#EDB92F', null], regal: ['#A06BFF', null, '#8E77B8', null], r3: ['#FF5B1C', null, '#F0702B', null],
  r10: ['#FF35B5', '#4FF0FF', '#D656A0', null], log: ['#A8EA1E', '#FF2E63', '#AEC63C', '#A8220F'], sup: ['#7672FF', '#FFFFFF', '#7F8DE0', '#FFFFFF'],
};
// hostiles and pickups: '<ink> <accent> <flags>'. Accent: a = the theme's yellow / cream, w = paper, h = hot. Flags: s = strongly coloured parts
// of the original take the accent too (stripes, petals); l = the hottest lights take the accent's colour, not the hull's
const FOES = {
  grunt: 'violet a', swarm: 'green a', tank: 'amber w', shooter: 'cyan h', dasher: 'orange a', brute: 'red a', bomber: 'amber w s', splitter: 'lime w', healer: 'green w',
  f_marauder: 'violet a', f_ion: 'cyan w', f_ram: 'red a', f_maw: 'indigo a', f_forge: 'orange a', f_eye: 'pink a',
  u_overlord: 'violet a', u_warden: 'cyan w', u_colossus: 'orange a', u_leech: 'teal a',
  drifter: 'pink w', needle: 'cyan w', urchin: 'violet a', manta: 'blue a', spitter: 'lime a', eel: 'yellow h', shellback: 'orange a', nautilus: 'pink w s', hatch: 'pink w', grasper: 'hot a', angler: 'teal a l',
  b_matron: 'pink a', b_tyrant: 'red a', b_serpent: 'indigo a s', b_volt: 'indigo a s', b_dread: 'blue a', b_brood: 'orange a s', b_lantern: 'teal a l',
  v_leviathan: 'magenta a', v_levseg: 'magenta a', v_levtail: 'magenta a', v_kraken: 'violet a', v_queen: 'violet a s',
  coin: 'yellow a', gem: 'cyan w', missile: 'white h s',
  a_dragon: 'orange a', a_hunter: 'amber w', a_cluster: 'lime a s', a_wyvern: 'green a', a_raildragon: 'orange a', a_blade: 'yellow w', a_glaive: 'orange a', a_plate: 'blue w', a_goldplate: 'amber w', a_moon: 'magenta w', a_prism: 'cyan h', a_rock: 'orange a', a_iron: 'blue w', a_crown: 'yellow h',
};
const accOf = (c) => ({ a: INK[id].acc, w: INK[id].paper, h: INK[id].hot })[c] || INK[id].acc;
// inks(key): { base, acc, sat, lamp } of a sprite key ('ship_reaper@ember' too)
function inks(key) {
  // '<sprite>@<ship>.<paint slot>#<trail colour>'
  const c = id === 'comic', q = String(key).split('@'), sl = q[1] ? (q[1].split('#')[0].split('.')[1] || '') : '', P = PAINTS[sl === 'shop' && q[0] === 'ship_sovereign' ? 'regal' : sl], sh = SHIPS[q[0]];
  if (sh) {
    let base = sh[c ? 0 : 1], acc = null;
    if (P) { base = P[c ? 0 : 2]; acc = P[c ? 1 : 3]; }
    return { base, acc: acc || (base === sh[c ? 0 : 1] && q[0] === 'ship_sovereign' && c ? INK.comic.hot : INK[id].acc), sat: 1, lamp: 0 };
  }
  const f = (FOES[q[0]] || 'red a').split(' ');
  return { base: INK[id][f[0]], acc: accOf(f[1]), sat: f.indexOf('s') > 0 ? 1 : 0, lamp: f.indexOf('l') > 0 ? 1 : 0 };
}

// ================================================================ the print step
// job = print(M, img, key): works on the lit RGBA pixels of a bake, in place, before they reach a canvas.
//   M: the bake's maps (S, Sn, a = hull alpha, glow = emissive x4096, bb). The original is dark metal lit from the upper left:
//   its brightness, stretched per sprite, becomes ink / halftone (comic) or engraved lines (tarot); emissive and painted parts take the accent.
// job.rows(y0, y1) prints a band, job.end() adds the outline: a big hero bake is spread over frames like its shading.
const lum = (d, o) => 0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2];
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const TONES = {};                                  // look + sprite -> the tone range of the whole sprite: its layers (rigs, release 3.3) are printed in the same range
function print(M, img, key, part) {
  const S = M.S, Sn = M.Sn || S, d = img.data, a = M.a, G = M.glow, comic = id === 'comic', big = Sn >= 460;
  const q = inks(key), B = rgb(q.base), A = rgb(q.acc), K = rgb(INK[id].ink), W = rgb(INK[id].paper);
  const SH = comic ? mix([0, 0, 0], B, 0.42) : mix(B, K, 0.5), HI = mix(B, W, comic ? 0.80 : 0.66), HOT = q.lamp ? mix(A, W, 0.55) : HI, sat = q.sat, TINT = mix(B, SH, comic ? 0.20 : 0.10);
  const cell = big ? Sn / 104 : Sn >= 300 ? 5.6 : 5, line = big ? Sn / 70 : Sn >= 300 ? 6.4 : 5.4, soft = big ? 0.9 : 0.8;
  const E1 = big ? Math.round(Sn / 210) : Sn >= 300 ? 2 : 2, wMin = big ? 0.09 : 0.06, wK = big ? 0.60 : 0.50;
  const glowAt = (i) => { const g = G[i * 3], h = G[i * 3 + 1], k = G[i * 3 + 2]; return (g > h ? (g > k ? g : k) : (h > k ? h : k)) / 4096; };
  // 1) the tone range of this sprite (hull only: no glow, no painted stripes)
  const hist = new Uint32Array(256); let n = 0; const st = big ? 2 : 1;
  const x0 = 0, x1 = S - 1;
  for (let y = 0; y < S; y += st) for (let x = 0; x < S; x += st) {
    const i = y * S + x; if (a[i] < 200 || glowAt(i) > 0.05) continue;
    const o = i * 4, mx = Math.max(d[o], d[o + 1], d[o + 2]), mn = Math.min(d[o], d[o + 1], d[o + 2]);
    if (sat && mx > 95 && (mx - mn) / mx > 0.45) continue;
    hist[lum(d, o) | 0]++; n++;
  }
  const known = part && TONES[id + key]; let lo = 0, hi = 255, s = 0; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= n * 0.05) { lo = v; break; } }
  s = 0; for (let v = 255; v >= 0; v--) { s += hist[v]; if (s >= n * 0.05) { hi = v; break; } }
  if (hi - lo < 14) { hi = lo + 14; }
  if (known) { lo = known[0]; hi = known[1]; } else if (!part && !big) TONES[id + key] = [lo, hi];
  const rng = 1 / (hi - lo), solid = new Uint8Array(S * S);
  function rows(ya, yb) {
    for (let y = ya; y <= yb && y < S; y++) for (let x = x0; x <= x1; x++) {
      const i = y * S + x, o = i * 4, g = glowAt(i), al = a[i] / 255, on = Math.max(al, cl(g * 2.6 - 0.35));
      if (on < 0.02) { d[o + 3] = 0; continue; }
      const L = lum(d, o), t = (L - lo) * rng, mx = Math.max(d[o], d[o + 1], d[o + 2]), mn = Math.min(d[o], d[o + 1], d[o + 2]);
      let c0, c1, c2;
      if (g > 0.55 && al > 0.3 || g > 0.8) { c0 = HOT[0]; c1 = HOT[1]; c2 = HOT[2]; if (comic && g < 0.8) { c0 = A[0]; c1 = A[1]; c2 = A[2]; } }
      else if (g > 0.10 || (sat && mx > 95 && (mx - mn) / mx > 0.45 && al > 0.5)) { c0 = A[0]; c1 = A[1]; c2 = A[2]; }
      else if (comic) {
        c0 = B[0]; c1 = B[1]; c2 = B[2];
        const u = (x + y) * Math.PI / cell, v = (x - y) * Math.PI / cell, f = (Math.cos(u) + Math.cos(v)) * 0.25 + 0.5;
        let k = cl((f - 0.93) * cell * soft + 0.5);                                // the faint screen on the flat colour
        c0 += (TINT[0] - c0) * k; c1 += (TINT[1] - c1) * k; c2 += (TINT[2] - c2) * k;
        const dk = (0.64 - t) * 2.1;                                               // 0 .. 1: how much of the cell the dot fills
        if (dk > 0.04) { k = cl((f - (1 - dk)) * cell * soft + 0.5); c0 += (SH[0] - c0) * k; c1 += (SH[1] - c1) * k; c2 += (SH[2] - c2) * k; }
        if (t > 1.12) { k = cl((t - 1.12) * 7); c0 += (HI[0] - c0) * k; c1 += (HI[1] - c1) * k; c2 += (HI[2] - c2) * k; }
        if (t < 0.17) { k = cl((0.17 - t) * 12); c0 += (K[0] - c0) * k; c1 += (K[1] - c1) * k; c2 += (K[2] - c2) * k; }
      } else {
        c0 = B[0]; c1 = B[1]; c2 = B[2];
        let k = cl((t - 0.92) * 5); c0 += (HI[0] - c0) * k; c1 += (HI[1] - c1) * k; c2 += (HI[2] - c2) * k;
        const ph = (y + Math.sin(x * 6.2 / Sn * 3 + y * 0.013) * line * 0.34 - cl(t) * line * 0.30) / line, fr = Math.abs(ph - Math.floor(ph) - 0.5) * 2;   // 0 on the line's middle .. 1
        const w = t > 1.05 ? 0.04 : wMin + wK * Math.pow(cl(1 - t), 1.4);              // the line's width as a share of the gap
        // the lines stop short of the edge: on the dark sky every shape keeps a closed contour
        const rim = al < 0.9 || a[i - E1] < 200 || a[i + E1] < 200 || a[i - E1 * S] < 200 || a[i + E1 * S] < 200;
        if (!rim) { k = cl((w - fr) * line * 0.5 + 0.5) * (t > 0.92 ? 0.45 : 1); c0 += (K[0] - c0) * k; c1 += (K[1] - c1) * k; c2 += (K[2] - c2) * k; }
        if (!rim && t < 0.10) { k = cl((0.10 - t) * 10); c0 += (K[0] - c0) * k; c1 += (K[1] - c1) * k; c2 += (K[2] - c2) * k; }
      }
      d[o] = c0; d[o + 1] = c1; d[o + 2] = c2; d[o + 3] = on * 255; solid[i] = on * 255;
    }
  }
  // 2) the outline: ink around the solid shape (a disc stamped along its edge)
  function end() {
    const R = comic ? (big ? Sn * 0.0165 : Sn >= 300 ? 4.6 : 3.4) : (big ? Sn * 0.0056 : Sn >= 300 ? 2.4 : 1.9), r = Math.ceil(R), O = new Uint8Array(S * S), kern = [];
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const v = cl(R + 0.5 - Math.hypot(x, y)); if (v > 0) kern.push([x, y, v * 255]); }
    for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
      const i = y * S + x; if (solid[i] < 128 || (solid[i - 1] >= 128 && solid[i + 1] >= 128 && solid[i - S] >= 128 && solid[i + S] >= 128)) continue;
      for (const q of kern) { const X = x + q[0], Y = y + q[1]; if (X < 0 || Y < 0 || X >= S || Y >= S) continue; const j = Y * S + X; if (O[j] < q[2]) O[j] = q[2]; }
    }
    for (let i = 0; i < S * S; i++) {
      const v = O[i], o = i * 4, s = solid[i]; if (!v && !s) { d[o + 3] = 0; continue; }
      if (s >= 250) continue;
      const k = s / 255, ink = v / 255, al = k + ink * (1 - k); if (al <= 0) { d[o + 3] = 0; continue; }
      const w = k / al; d[o] = K[0] + (d[o] - K[0]) * w; d[o + 1] = K[1] + (d[o + 1] - K[1]) * w; d[o + 2] = K[2] + (d[o + 2] - K[2]) * w; d[o + 3] = al * 255;
    }
  }
  return { rows, end, S };
}
// ---- pictures the print step cannot make from the original: the coin and the experience gem
function star(g, x, y, r, r2, n, a0) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = a0 + i * Math.PI / n, q = i & 1 ? r2 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
function art(key, g, S, Sn) {
  if (key !== 'coin' && key !== 'gem') return false;
  const I = INK[id], c = id === 'comic', m = S / 2, u = Sn / 2, U = Math.PI * 2; g.lineJoin = 'round';
  if (key === 'coin') {
    const r = u * 0.80; g.fillStyle = c ? '#FFE21F' : '#E2B03A'; g.strokeStyle = I.ink; g.lineWidth = u * (c ? 0.17 : 0.09);
    g.beginPath(); g.arc(m, m, r, 0, U); g.fill(); g.stroke();
    g.strokeStyle = c ? '#FF9A12' : I.ink; g.lineWidth = u * (c ? 0.10 : 0.045); g.beginPath(); g.arc(m, m, r * 0.76, 0, U); g.stroke();
    star(g, m, m + (c ? u * 0.02 : 0), r * (c ? 0.60 : 0.62), r * (c ? 0.27 : 0.26), c ? 5 : 8, -Math.PI / 2); g.fillStyle = c ? '#FF9A12' : I.paper; g.fill(); if (c) { g.strokeStyle = I.ink; g.lineWidth = u * 0.075; g.stroke(); }
  } else {
    const w = u * 0.56, h = u * 0.84, B = c ? '#1FA8FF' : '#6FAFC4', L = c ? '#9BE3FF' : '#CFE4E4', D = c ? '#0F5FA8' : '#3F7A92';
    const P = (pts, f) => { g.beginPath(); pts.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](m + q[0] * w, m + q[1] * h)); g.closePath(); g.fillStyle = f; g.fill(); };
    P([[0, -1], [1, 0], [0, 1], [-1, 0]], B); P([[0, -1], [0, -0.1], [-1, 0]], L); P([[1, 0], [0, 1], [0, 0.1]], D);
    g.beginPath(); [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](m + q[0] * w, m + q[1] * h)); g.closePath(); g.strokeStyle = I.ink; g.lineWidth = u * (c ? 0.17 : 0.09); g.stroke();
  }
  return true;
}
function printAll(M, img, key) { const J = print(M, img, key); J.rows(0, M.S - 1); J.end(); }

mark();
window.Theme = {
  IDS, INK, FOES, norm, rgb, hex, mix, col, inks, print, printAll, art, star,
  get id() { return id; }, get on() { return !!id; },
  is: (t) => id === t,
  // the ink object of the current look (the original has none)
  get ink() { return INK[id] || null; },
  _set(v) { id = norm(v); mark(); return id; },
};
})();
