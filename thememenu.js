/* NOVA SURVIVOR - thememenu.js: the menu of a printed look, and the pictures that turn one screen into the next (release 3.2, docs/themes.md).
   The menu keeps the game's own buttons: they get a drawing each and are placed by layout(), which writes one style sheet (#thGeo). */
(function () {
'use strict';
const T = window.Theme; if (!T || !T.put) return;
const $ = (id) => document.getElementById(id), root = document.documentElement, G = () => T.game || {}, cm = () => T.id === 'comic';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = (v) => Math.round(v * 10) / 10;
const TILES = ['hangarBtn', 'goalsBtn', 'statsBtn', 'metaBtn', 'premiumBtn'];
let M = null;                                                     // the pieces of the menu now on the page

// ================================================================ the menu: its pieces
const SIZE = { hangarBtn: [196, 170, 1], goalsBtn: [176, 192, 0.35], statsBtn: [136, 170, 1], metaBtn: [128, 170, 1], premiumBtn: [110, 170, 1] };   // a drawing's own measures, and which end is cut when its panel is too low
const DRAW = {
  comic: { hangarBtn: 'c_floor', goalsBtn: 'c_flag', statsBtn: 'c_gun', metaBtn: 'c_engine', premiumBtn: 'c_chest', playBtn: 'c_play' },
  tarot: { hangarBtn: 't_rays', goalsBtn: 't_stars', statsBtn: 't_swords', metaBtn: 't_wheel', premiumBtn: 't_chest', playBtn: 't_play' },
};
const TIP = { hangarBtn: 'Ships and<br>their paints', premiumBtn: 'Crates, relics<br>and packs', statsBtn: 'Weapons and<br>abilities', goalsBtn: 'Goals with<br>coin rewards', metaBtn: 'Lasting<br>upgrades' };
const lab = (b) => b.querySelector('.t-label,.sb-label,.b-label'), CV = '<canvas width="8" height="8"></canvas>';
function menuDress() {
  const m = $('menu'); if (!m) return; const c = cm(), D = DRAW[T.id], F = 'none';
  M = { ships: [], st: {} }; T.cls(m, 'th-menu');
  M.box = T.put(m, T.el('i', 'th-m-box'), m.firstChild);          // the part of the screen that is safe to use
  M.money = T.put(m.querySelector('.wallet'), T.el('span', 'th-m-money'), m.querySelector('.wallet').firstChild); M.keys = T.put(M.money.parentNode, T.el('span', 'th-m-keys'), M.money.nextSibling);
  if (c) {
    const h = T.put(m, T.el('div', 'th-m-hero', T.pic('c_lines', '10 58 370 238', 'xMidYMid slice') + CV), m.querySelector('.menu-stage')); M.ships.push([h.lastChild, 236]);
    T.put(m, T.el('span', 'th-m-cap')).textContent = 'Forty waves. One ship.'; T.inkText(m.querySelector('.wm-nova')); T.inkText(m.querySelector('.wm-survivor'));
    M.frames = T.put(m, T.el('div', 'th-m-frames'));
  }
  for (const id of TILES.concat('playBtn')) {
    const b = $(id); T.cls(b, 'mi'); let d = T.pic(D[id], id === 'playBtn' && c ? '10 654 370 180' : '', id === 'playBtn' && c ? 'none' : F);
    if (id === 'hangarBtn') d = d + '<span class="lift">' + (c ? T.pic('c_jets') : '') + CV + '</span>' + T.pic(c ? 'c_doors' : 't_stage', '', F);
    if (id === 'playBtn' && !c) d += CV + '<b class="th-rm"></b>';
    const p = T.put(b, T.el('span', 'th-mp', c ? d : '<span class="pin">' + d + '</span>'), b.firstChild), cv = p.querySelector('canvas'); if (cv) M.ships.push([cv, id === 'playBtn' ? 60 : 100]);
    if (id === 'playBtn') { M.roman = p.querySelector('.th-rm'); if (c) T.inkText(lab(b)); continue; }
    M.st[id] = T.put(b, T.el('span', 'th-st')); if (!c) T.put(b, T.el('span', 'th-tip', TIP[id]));
  }
  M.threat = T.put($('rungSelect').querySelector('.rs-label'), T.el('b', 'th-tv')); M.map = T.put($('mapOpen'), T.el('b', 'th-tv'));
  layout(); menuTexts(); window.addEventListener('resize', layout); m.addEventListener('scroll', stay);
}
function stay() { const m = $('menu'); if (M && !M.roll && (m.scrollTop || m.scrollLeft)) { m.scrollTop = 0; m.scrollLeft = 0; } }   // the hand hangs over the lower edge: a focused card must not pull the page up
function menuOff() { window.removeEventListener('resize', layout); if ($('menu')) $('menu').removeEventListener('scroll', stay); const g = $('thGeo'); if (g) g.remove(); if ($('mapSelect')) $('mapSelect').classList.remove('nu'); M = null; }
const put = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
function menuTexts() {                                            // the lines that follow the save
  if (!M) return; const g = G(), c = cm(), n = g.claims(), a = g.afford(), k = g.keys(), t = /\d+/.exec($('rungVal').textContent), rung = t ? +t[0] : 0;
  put(M.money, g.coins().toLocaleString('en-US') + ' coins'); put(M.keys, k + (c ? '' : ' crate') + (k === 1 ? ' key' : ' keys'));
  put(M.st.goalsBtn, c ? (n ? String(n) : '') : n ? n + ' to claim' : 'All claimed'); M.st.goalsBtn.classList.toggle('hot', n > 0);
  put(M.st.metaBtn, c ? '' : a + ' affordable'); put(M.st.hangarBtn, c ? '' : g.shipName()); put(M.st.statsBtn, c ? '' : 'Power ' + g.power()); put(M.st.premiumBtn, c ? '' : k + (k === 1 ? ' crate' : ' crates'));
  put(M.threat, rung ? 'Threat ' + (c ? rung : T.roman(rung)) : 'Standard'); put(M.roman, rung ? T.roman(rung) : '0'); const mn = $('mapName'); put(M.map, (mn.querySelector('b') || mn).textContent); $('mapSelect').classList.toggle('nu', !!mn.querySelector('.map-new'));
  M.ships.forEach(q => { const key = g.ship(''); if (q[0].dataset.key !== key) T.portrait(q[0], '', Math.round(q[1] * M.s * Math.min(3, window.devicePixelRatio || 1))); });
  const solo = [$('mapSelect'), $('rungSelect')].map(e => +e.classList.contains('hidden')).join(''); if (solo !== M.solo) layout();
}

// ================================================================ the menu: its places
// comic: panels in the measures of the design, portrait 390 x 844 and landscape 844 x 390. The page bends them to its own size
const PORT = { hero: [10, 58, 380, 58, 380, 250, 10, 296], hangarBtn: [10, 310, 206, 286, 190, 456, 10, 456], goalsBtn: [220, 284, 380, 264, 380, 456, 204, 456], statsBtn: [10, 470, 130, 470, 146, 640, 10, 640], metaBtn: [144, 470, 272, 470, 256, 640, 160, 640], premiumBtn: [286, 470, 380, 470, 380, 640, 270, 640], playBtn: [10, 654, 380, 654, 380, 834, 10, 834] };
const LAND = { hero: [10, 56, 388, 56, 374, 190, 10, 214], playBtn: [10, 228, 372, 204, 358, 380, 10, 380], hangarBtn: [402, 56, 630, 56, 616, 210, 387, 210], goalsBtn: [644, 56, 834, 56, 834, 210, 630, 210], statsBtn: [386, 224, 546, 224, 562, 380, 371, 380], metaBtn: [560, 224, 712, 224, 696, 380, 576, 380], premiumBtn: [726, 224, 834, 224, 834, 380, 710, 380] };
const ROWS = [58, 280, 463, 647, 834], SHARE = [222, 183, 184, 187], LEAST = [120, 108, 108, 156];
function bend(W, H) {                                             // [x, y] of the design -> the page; also the scale of lettering
  if (W > H) { const kx = (W - 20) / 824, ky = (H - 66) / 324; return { P: LAND, x: (x) => 10 + (x - 10) * kx, y: (y) => 56 + (y - 56) * ky, s: clamp(Math.min(kx * 1.12, ky), 0.78, 1.7), H }; }
  const sum = LEAST.reduce((a, b) => a + b, 0), room = Math.max(sum, H - 68), h = LEAST.slice(); let left = room - sum, w = 0; SHARE.forEach((v, i) => { w += Math.max(0, v - LEAST[i]); });
  SHARE.forEach((v, i) => { h[i] += left * Math.max(0, v - LEAST[i]) / w; }); const B = [58]; h.forEach((v, i) => B.push(B[i] + v)); const k = clamp(room / 776, 0.62, 1.5);
  return { P: PORT, x: (x) => x * W / 390, y: (y) => { let i = 0; ROWS.forEach((r, j) => { if (Math.abs(y - r) < Math.abs(y - ROWS[i])) i = j; }); return B[i] + (y - ROWS[i]) * k; }, s: clamp(Math.min(W / 390, room / 700), 0.8, 1.7), H: B[4] + 10 };
}
function comicPlaces(X, Y, W, H) {
  const b = bend(W, H), css = [], polys = [], s = b.s, pan = {};
  for (const id in b.P) {
    const q = b.P[id], p = []; for (let i = 0; i < 8; i += 2) p.push([X + b.x(q[i]), Y + b.y(q[i + 1])]);
    const xs = p.map(v => v[0]), ys = p.map(v => v[1]), l = Math.min.apply(0, xs), t = Math.min.apply(0, ys), w = Math.max.apply(0, xs) - l, h = Math.max.apply(0, ys) - t; pan[id] = [l, t, w, h];
    const cp = 'polygon(' + p.map(v => r1(v[0] - l) + 'px ' + r1(v[1] - t) + 'px').join(',') + ')';
    css.push((id === 'hero' ? '.th-m-hero' : '#' + id) + '{left:' + r1(l) + 'px;top:' + r1(t) + 'px;width:' + r1(w) + 'px;height:' + r1(h) + 'px;-webkit-clip-path:' + cp + ';clip-path:' + cp + '}');
    polys.push('<path d="M' + p.map(v => r1(v[0]) + ' ' + r1(v[1])).join('L') + 'Z"/>');
  }
  for (const id of TILES) { const w = pan[id][2], h = pan[id][3], q = SIZE[id], hh = Math.max(h, w * q[1] / q[0] * 0.84), ww = Math.max(w, h * q[0] / q[1] * 0.84); css.push('#' + id + ' .th-mp{left:' + r1((w - ww) / 2) + 'px;top:' + r1((h - hh) * q[2]) + 'px;width:' + r1(ww) + 'px;height:' + r1(hh) + 'px}'); }
  const he = pan.hero, pl = pan.playBtn, solo = M.solo === '11', rc = solo ? 0 : 122 * s, fs = Math.min((pl[2] - rc - 34 * s) / 2.42, pl[3] * 0.54), lk = Math.min(he[2] / 370, he[3] / 238), ship = Math.min(he[3] * 0.99, he[2] * 0.64);
  css.push('.wordmark{left:' + r1(he[0] + 22 * lk) + 'px;top:' + r1(he[1] + 72 * lk) + 'px;--lk:' + r1(lk * 100) / 100 + '}', '.th-m-cap{left:' + r1(he[0] + 8) + 'px;top:' + r1(he[1] + 8) + 'px' + (lk < 0.66 ? ';display:none' : '') + '}');
  css.push('.th-m-hero canvas{width:' + r1(ship) + 'px;height:' + r1(ship) + 'px;right:' + r1(-0.09 * ship) + 'px;top:' + r1(-0.06 * ship) + 'px}');
  css.push('#playBtn .b-label{font-size:' + r1(fs) + 'px;width:' + r1(pl[2] - rc) + 'px}');
  const right = r1(X * 2 + W - (pl[0] + pl[2]) + 10 * s - X), bottom = r1($('menu').clientHeight - (pl[1] + pl[3]) + 10 * s); M.ph = pl[3];
  css.push('#rungSelect{right:' + right + 'px;bottom:' + bottom + 'px}', '#mapSelect{right:' + right + 'px;bottom:' + r1(bottom + (M.solo[1] === '1' ? 0 : 88 * s + Math.min(8, (pl[3] - 150 * s) / 2))) + 'px}');
  M.frames.innerHTML = '<svg width="100%" height="100%" fill="none" stroke="#0C0810" stroke-width="' + r1(5 * Math.min(1.3, s)) + '" stroke-linejoin="round">' + polys.join('') + '</svg>';
  return { css, s, H: b.H };
}
// tarot: the Play card in the middle, the hand along the lower edge (landscape: the Play card on the left, everything else beside it)
function tarotPlaces(X, Y, W, H) {
  const css = [], at = (q, l, t, w, h, more) => css.push(q + '{left:' + r1(l) + 'px;top:' + r1(t) + 'px;' + (w ? 'width:' + r1(w) + 'px;' : '') + (h ? 'height:' + r1(h) + 'px;' : '') + (more || '') + '}'), wide = W > H, two = M.solo === '00', rows = M.solo === '11' ? 0 : two ? 2 : 1;
  let s, hs, cx, hand, cardL, cardT, cardH, rowT, title;
  if (wide) {
    const w = Math.min(W, 1180, H * 2.1), x0 = X + (W - w) / 2; cardH = Math.min(H - 24, 640, w * 0.36 * 371 / 216); const cw = cardH * 216 / 371; cardL = x0 + 18; cardT = Y + (H - cardH) / 2;
    const l = cardL + cw + 14, rw = x0 + w - l - 8; cx = l + rw / 2; hs = clamp(Math.min(rw / 402, H * 0.56 / 256), 0.7, 1.75); hand = Y + H - 256 * hs * (H < 420 ? 0.94 : 1); s = clamp(Math.min(rw / 400, H / 420), 0.72, 1.8);
    const top = Y + 48, room = hand - top - 44 * (rows ? 1 : 0); title = top + Math.max(0, (room - 62 * s) / 2); rowT = title + 60 * s + Math.max(0, (hand - title - 60 * s - 44) / 2);
    at('.menu-top', l, Y + 4, rw, 44); const rr = Math.min(rw, 460), u = rr / 2; at('#mapSelect', two ? cx - u - 12 : cx - 105, rowT, two ? u - 8 : 210); at('#rungSelect', two ? cx + 4 : cx - 105, rowT, two ? u - 46 : 210);
  } else {
    cx = X + W / 2; hs = clamp(Math.min(W / 402, H / 760), 0.7, 1.7); s = clamp(Math.min(W / 390, H / 800), 0.72, 1.7); hand = Y + H - 256 * hs; title = Y + 48; const rh = 38, end = hand - rows * rh - 4;
    cardT = title + 60 * s + 8; cardH = Math.min(end - cardT - 6, 371 * s * 1.05); cardT += Math.max(0, (end - cardT - 6 - cardH) / 2); cardL = cx - cardH * 216 / 371 / 2; rowT = cardT + cardH + Math.max(4, (hand - cardT - cardH - rows * rh) / 2);
    at('.menu-top', X + 16, Y + 4, W - 28, 44); at('#mapSelect', cx - 112, rowT, 224); at('#rungSelect', cx - 112, rowT + (two ? rh : 0), 224);
  }
  at('.wordmark', cx, title, 0, 0, 'font-size:' + r1(55 * s) + 'px'); at('#playBtn', cardL, cardT, cardH * 216 / 371, cardH, '--pk:' + r1(cardH / 371 * 100) / 100);
  for (const id of TILES) at('#' + id, cx - 50, hand - 560 * (1 - hs), 0, 0, '--hs:' + Math.round(hs * 1000) / 1000);
  return { css, s: Math.max(hs, 1), H };
}
function layout() {
  if (!M) return; const m = $('menu'); M.solo = [$('mapSelect'), $('rungSelect')].map(e => +e.classList.contains('hidden')).join('');
  const b = M.box; if (!b.offsetWidth) { M.s = M.s || 1; return; } const X = b.offsetLeft, Y = b.offsetTop, W = b.offsetWidth, H = b.offsetHeight, R = (cm() ? comicPlaces : tarotPlaces)(X, Y, W, Math.max(H, cm() || W > H ? 0 : 470));
  let g = $('thGeo'); if (!g) { g = document.createElement('style'); g.id = 'thGeo'; document.head.appendChild(g); }
  g.textContent = '.' + T.id + ' #app #menu{--ms:' + r1(R.s * 100) / 100 + ';overflow-y:' + (R.H > H + 1 ? 'auto' : 'hidden') + '}\n' + R.css.map(q => '.' + T.id + ' #app #menu ' + q).join('\n'); M.s = R.s; M.W = W; M.roll = R.H > H + 1;
}
// ================================================================ from one screen to the next
// A picture covers the page, the screen changes under it, the picture leaves. [ms until the change, ms in all]
const TIME = { doors: [500, 1000], flag: [450, 900], blast: [400, 820], fire: [450, 900], coins: [450, 900], warp: [500, 1000], page: [330, 660], pow: [320, 660], ink: [400, 820], card: [620, 1150], flip: [620, 1150], back: [330, 660], sun: [525, 1050] };
const WAY = {
  comic: { hangarBtn: ['doors', 'Meanwhile, in the hangar\u2026'], goalsBtn: ['flag', 'New orders came in\u2026'], statsBtn: ['blast', 'ZAP!'], metaBtn: ['fire', 'Down in the engine room\u2026'], premiumBtn: ['coins', 'At the black market\u2026'], playBtn: ['warp'], settingsBtn: ['page', 'Behind the scenes\u2026'], back: ['page', 'Back at base\u2026'], claimBtn: ['page', 'Back at base\u2026'] },
  tarot: { hangarBtn: ['card', 'Hangar'], goalsBtn: ['card', 'Missions'], statsBtn: ['card', 'Loadout'], metaBtn: ['card', 'Upgrades'], premiumBtn: ['card', 'Store'], playBtn: ['sun'], settingsBtn: ['flip'], back: ['back'], claimBtn: ['back'] },
};
const TILT = { hangarBtn: -15, statsBtn: -8, metaBtn: 0, goalsBtn: 8, premiumBtn: 15 };
let busy = 0, pass = 0, wall = '', DN = null; const OPEN = ['hangar', 'goals', 'stats', 'metashop', 'premiumshop', 'settings'];   // the screens that open with a picture, and so close with one
const still = () => !!(G().calm && G().calm()), box = (c, h) => '<div class="' + c + '">' + (h || '') + '</div>', cap = (t) => t ? box('tv-fit', box('tv-cap', t)) : '';
function coins() {                                                // the wall of coins of the black market
  if (wall) return wall; let s = ''; for (let r = 0; r < 14; r++) for (let c = 0; c < 6; c++) { const x = c * 86 + (r % 2 ? 43 : 0), y = r * 86 + 20; s += '<use href="#tvC" x="' + x + '" y="' + y + '"/>'; }
  return (wall = '<svg viewBox="0 0 430 1180" preserveAspectRatio="none"><defs><g id="tvC"><circle r="58" fill="#FFE21F" stroke="#0C0810" stroke-width="7"/><circle r="43" fill="none" stroke="#FF9A12" stroke-width="6"/><path d="M0-27L8-9L27-7L12 6L17 25L0 15L-17 25L-12 6L-27-7L-8-9Z" fill="#FF9A12"/></g></defs><rect width="430" height="1180" fill="#12D67E"/>' + s + '</svg>');
}
const VIEW = {
  doors: (t) => box('tv-dl', T.pic('o_doorL')) + box('tv-dr', T.pic('o_doorR')) + cap(t), flag: (t) => box('tv-cov', box('tv-flag', T.pic('o_flag'))) + cap(t), fire: (t) => box('tv-cov', box('tv-fire', T.pic('o_fire'))) + cap(t), coins: (t) => box('tv-cov', box('tv-coins', coins())) + cap(t),
  blast: (t) => box('tv-burst', T.pic('o_burst')) + box('tv-fit', box('tv-word', t)), pow: (t) => box('tv-burst', T.pic('o_burst2')) + box('tv-fit', '<div class="tv-word" style="font-size:' + (t.length > 6 ? 76 : 110) + 'px">' + t + '</div>'), ink: (t) => box('tv-burst', T.pic('o_burst3')) + cap(t),
  warp: () => box('tv-warp', T.pic('o_warp', '', 'xMidYMid slice')) + box('tv-fit', box('tv-fly', CV)), page: (t) => box('tv-page') + cap(t),
  card: (t, id) => box('tv-tab') + box('tv-fit', box('tv-fc', '<div class="tv-art live">' + (id === 'hangarBtn' ? T.pic('t_rays', '', 'none') + '<span class="tv-lift">' + CV + '</span>' + T.pic('t_stage', '', 'none') : T.pic(DRAW.tarot[id], '', 'none')) + '</div><b>' + t + '</b>')) + box('tv-fs'),
  flip: () => box('tv-tab') + box('tv-fit', box('tv-fc tv-bk', T.pic('o_card'))) + box('tv-fs'), back: () => box('tv-tab') + box('tv-fr') + box('tv-fit', box('tv-b2', T.pic('o_card'))), sun: () => box('tv-sun', T.pic('o_sun')) + box('tv-hole', '<i></i>'),
};
// kind: a picture of VIEW, text: its caption, go: the change, o.at: the button it starts from, o.half: only the way out
function turn(kind, text, go, o) {
  o = o || {}; if (busy || still() || !TIME[kind] || !document.body) { go(); return; }
  const a = TIME[kind][0], z = TIME[kind][1], W = window.innerWidth, H = window.innerHeight, fit = Math.min(1.7, W / 390, H / 700), e = document.createElement('div'), S = (k, v) => e.style.setProperty(k, v), r = o.at ? o.at.getBoundingClientRect() : null, id = o.at ? o.at.id : '';
  e.className = 'th-ov tv-' + kind + '-k'; e.setAttribute('aria-hidden', 'true'); e.innerHTML = VIEW[kind](text || '', id); S('--t', z + 'ms'); S('--fit', fit); S('--cov', Math.max(W / 390, H / 844)); if (o.half) S('--d', -a + 'ms');
  S('--px', (r ? r.left + r.width / 2 : W / 2) + 'px'); S('--py', (r ? r.top + r.height / 2 : H / 2) + 'px'); S('--big', Math.hypot(W, H) / 62); S('--x', ((r ? r.left + r.width / 2 : W / 2) - W / 2) / fit + 'px'); S('--y', H * 0.455 / fit + 'px'); S('--r', (TILT[id] || 0) + 'deg');
  document.body.appendChild(e); busy = 1; const cv = e.querySelector('canvas'); if (cv) T.portrait(cv, '', 300);
  const end = () => { e.remove(); busy = 0; }; if (o.half) { go(); setTimeout(end, z - a); return; }
  setTimeout(() => { try { go(); } catch (x) { setTimeout(() => { throw x; }); } }, a); setTimeout(end, z);
}
document.addEventListener('click', (ev) => {                      // a real tap on a button of the menu, or on the way back to it: first the picture, then the button's own work
  if (!T.id || pass || !ev.isTrusted) return; let b = ev.target && ev.target.closest ? ev.target.closest('button') : null; const hold = () => { ev.preventDefault(); ev.stopImmediatePropagation(); };
  const d = DN; DN = null; if (d && ev.detail && performance.now() - d.t < 900 && Math.abs(ev.clientX - d.x) + Math.abs(ev.clientY - d.y) < 24 && b !== d.b && (!b || b.classList.contains('mi'))) { b = d.b; if (still() && !busy) { hold(); pass = 1; try { b.click(); } finally { pass = 0; } return; } }   // a card that rose away from the finger is still the card that was meant
  if (!b || b.disabled) return; if (busy) { hold(); return; }
  let id = ''; if (b.classList.contains('th-back') || b.dataset.close) { const s = G().state() === 'menu' ? document.querySelectorAll('#app .screen:not(.hidden):not(#menu):not(#hud)') : []; if (s.length === 1 && OPEN.indexOf(s[0].id) >= 0) id = 'back'; } else if (WAY[T.id][b.id]) id = b.id;
  if (!id || still()) return; hold(); const w = WAY[T.id][id]; if (TILES.indexOf(id) >= 0 || id === 'playBtn') b.classList.add('go');
  turn(w[0], w[1], () => { b.classList.remove('go'); pass = 1; try { b.click(); } finally { pass = 0; } }, { at: b });
}, true);
// the drawings move under the mouse, with the keyboard and while a finger is on them
const on = (b, v) => { b.classList.toggle('go', v); const p = b.querySelector('.th-mp'); if (p) p.classList.toggle('live', v); }, tile = (e) => T.id && e.target && e.target.closest ? e.target.closest('.mi') : null;
document.addEventListener('pointerover', (e) => { const b = tile(e); if (b && (e.pointerType === 'mouse' || e.buttons)) on(b, true); });
document.addEventListener('pointerout', (e) => { const b = tile(e); if (b && !(e.relatedTarget && b.contains(e.relatedTarget)) && !busy) on(b, false); });
document.addEventListener('pointerdown', (e) => { const b = tile(e); DN = b ? { b, x: e.clientX, y: e.clientY, t: performance.now() } : null; if (b) on(b, true); });
document.addEventListener('focusin', (e) => { const b = tile(e); let f = false; try { f = b && b.matches(':focus-visible'); } catch (_) { f = false; } if (f) on(b, true); });
document.addEventListener('focusout', (e) => { const b = tile(e); if (b && !busy) on(b, false); });

// a change of the look itself (Settings): the new look brings its own picture
function turnTo(id, go) { if (id === 'tarot') turn('flip', '', go); else if (id === 'comic') turn('pow', 'KRAK!', go); else turn(T.id === 'tarot' ? 'back' : 'page', '', go); }
function shown(id) {                                             // the game has put a screen up
  if (id === 'gameover' && cm()) turn('ink', 'And then\u2026', () => {}, { half: 1 }); else if (id === 'menu' && M) { document.querySelectorAll('.mi.go').forEach(b => on(b, false)); layout(); menuTexts(); }
}
Object.assign(T, { menuDress, menuOff, menuTexts, menuLayout: layout, shown, turn, turnTo, turning: () => busy });
})();
