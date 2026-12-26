/* NOVA SURVIVOR - themeui.js: the screens of a printed look (release 3.2, docs/themes.md).
   index.html and the game stay as they are: dress() adds pieces of its own to the screens (class th-own), moves a few chips and
   counts on themes.css for the paint; undress() takes everything back, so the original look finds the page exactly as it was made.
   Every button here presses the game's own button. */
(function () {
'use strict';
const T = window.Theme, P = window.ThemePics || {}; if (!T) return;
const $ = (id) => document.getElementById(id), root = document.documentElement, app = () => $('app');
const G = () => T.game || {}, cm = () => T.id === 'comic';
const HOT = { comic: '#FF2E63', tarot: '#D8371F' }, VARS = {
  comic: { '--ink': '#0C0810', '--sun': '#FFE21F', '--hot': '#FF2E63', '--sky': '#1FA8FF', '--go': '#12D67E' },
  tarot: { '--ink': '#1C2636', '--sun': '#E2B03A', '--hot': '#D8371F', '--sky': '#6FAFC4', '--go': '#5FAE86' },
};
const ROMAN = (n) => { let o = ''; n = n | 0; for (const [v, r] of [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { o += r; n -= v; } return o; };

// ================================================================ drawings
let seq = 0;
// an inline copy of a drawing; its pattern ids are made its own. vb: another part of it, par: how it fills its box
function pic(name, vb, par) {
  const k = '_' + (++seq); let s = (P[name] || '').replace(/ id="([^"]+)"/g, ' id="$1' + k + '"').replace(/url\(#([^)]+)\)/g, 'url(#$1' + k + ')');
  if (vb) s = s.replace(/viewBox="[^"]*"/, 'viewBox="' + vb + '"');
  if (par) s = s.replace(/ preserveAspectRatio="[^"]*"/, '').replace('<svg', '<svg preserveAspectRatio="' + par + '"');
  return s.replace('<svg', '<svg aria-hidden="true" focusable="false"');
}
// the same drawing as a CSS picture
function uri(name, vb, par, inks) {
  let q = pic(name, vb, par); if (inks) for (const k in inks) q = q.split(k).join(inks[k]);
  const s = q.replace(/var\((--[a-z]+)\)/g, (m, v) => VARS[T.id][v] || '#000').replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  return 'url("data:image/svg+xml,' + encodeURIComponent(s) + '")';
}
// the large icons of the cards and tiles: the drawings of the design where one fits the thing, else the line icon in print (themes.css)
const BIG = { gun: 'i_shots', scatter: 'i_fan', rocket: '', comet: 'i_meteor', orbit: 'i_orbit', shield: 'i_guard', tempest: 'i_bolt', snow: 'i_freeze' };
function icon(name, size) {
  if (!T.id || size < 24 || !BIG[name]) return '';
  return P[BIG[name]].replace('<svg', '<svg class="sic th-big-ic ic-' + name + '" width="' + size + '" height="' + size + '" aria-hidden="true"');
}

// ================================================================ own pieces, moved pieces
const own = [], moved = [], marked = [];
function el(tag, cls, html) { const e = document.createElement(tag); e.className = 'th-own ' + cls; if (html) e.innerHTML = html; return e; }
function put(parent, e, before) { parent.insertBefore(e, before || null); own.push(e); return e; }
function move(e, to, before) { const m = document.createComment('th'); e.parentNode.insertBefore(m, e); to.insertBefore(e, before || null); moved.push([e, m]); cls(e, 'th-mv'); }
function cls(e, c) { if (!e) return; for (const k of c.split(' ')) if (!e.classList.contains(k)) { e.classList.add(k); marked.push([e, k]); } }

// lettering with an ink edge: the edge is a second copy behind the text (paint-order works on page text only from Chrome 123 on)
const inked = [];
function ink(e) { if (!e) return; cls(e, 'th-ink'); if (inked.indexOf(e) < 0) inked.push(e); reink(e); }
function reink(e) { const t = e.textContent.replace(/\s+/g, ' ').trim(); if (e.dataset.t !== t) { e.dataset.t = t; e.classList.toggle('th-long', t.length > (cm() ? 11 : 10)); e.classList.toggle('th-xl', t.length > 18); } }

// ================================================================ sentence case: the original shouts, the printed looks do not
const KEEP = { HP: 1, XP: 1, EVO: 1, DPS: 1, AD: 1, OK: 1, II: 1, III: 1, IV: 1, VI: 1, VII: 1, VIII: 1, IX: 1, XI: 1, XII: 1, JSON: 1, ID: 1, CSV: 1, PC: 1 }, shown = new WeakMap();
const LOUDLY = /\b[A-Z]{2,}(?: [A-Z]{2,})+\b|\b(?:CLEAN|BOOSTED|PLAY|FINALE)\b/g, ASIS = /\b(?:NOVA|HP|XP|DPS|[IVXLC]+)\b/;   // "FINALE BOSS: The Kraken": the shouted part of a sentence
function say(s, title) {
  if (!/[A-Z]{2}/.test(s)) return s;
  if (/[a-z]/.test(s)) return s.replace(LOUDLY, (w) => (ASIS.test(w) ? w : w[0] + w.slice(1).toLowerCase()));
  let up = true;
  return s.replace(/[A-Z][A-Z'\u2019]*|[\u00b7.!?\u2605|\u2013]/g, (w) => {
    if (!/[A-Z]/.test(w[0])) { up = true; return w; }
    if (KEEP[w]) { up = false; return w; }
    const o = up || title ? w[0] + w.slice(1).toLowerCase() : w.toLowerCase(); up = false; return o;
  });
}
let NAMES = null;                                                  // names (maps, bosses, ships, weapons, rules) keep their capitals inside a sentence
function names(s, all) {
  if (!NAMES) { const m = {}, L = G().names ? G().names() : []; L.forEach(n => { m[n.toLowerCase()] = n; }); const k = Object.keys(m).sort((a, b) => b.length - a.length).map(x => x.replace(/[^a-z0-9 ]/g, '\\$&')); NAMES = [k.length ? new RegExp('\\b(?:' + k.join('|') + ')\\b', 'gi') : null, m]; }
  return NAMES[0] ? s.replace(NAMES[0], (w) => all || w.length > 2 && w === w.toUpperCase() ? NAMES[1][w.toLowerCase()] : w) : s;
}
const LOUD = { 'YOU FELL': 'YOU FELL!', PLAY: 'PLAY!' }, SKIP = /^(TEXTAREA|INPUT|SCRIPT|STYLE|OUTPUT)$/;
function fix(n) {
  const s = n.nodeValue, h = shown.get(n); if (h && h[1] === s) return;
  if (!/[A-Z]{2}/.test(s)) return;
  const p = n.parentElement; if (!p || SKIP.test(p.tagName) || p.closest('.cs,[data-raw]')) return;
  const o = p.closest('.th-own,.th-mv'); if (o && !o.classList.contains('th-mv')) return;
  if (cm() && p.closest('.wordmark')) return;
  const u = say(s, !!p.closest('.wb-sub')), t = cm() && LOUD[s] || names(u, u !== s); if (t !== s) { shown.set(n, [s, t]); n.nodeValue = t; }
}
function texts(e, fn) { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; const all = []; while ((n = w.nextNode())) all.push(n); all.forEach(fn); }
const back = (n) => { const h = shown.get(n); if (h) { if (n.nodeValue === h[1]) n.nodeValue = h[0]; shown.delete(n); } };

// what the game writes into a screen is looked at once, before it is painted
const MO = typeof MutationObserver === 'function' ? new MutationObserver((list) => {
  if (!T.id) return; const dirty = {};
  for (const m of list) {
    if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(n => { if (n.nodeType === 3) fix(n); else if (n.nodeType === 1 && !n.classList.contains('th-own')) texts(n, fix); });
    const e = m.target.nodeType === 1 ? m.target : m.target.parentElement, s = e && e.closest('.screen'); if (s) dirty[s.id] = 1;
  }
  inked.forEach(reink); for (const id in dirty) post(id);
  MO.takeRecords();
}) : null;

// ================================================================ the screens
const ARROW = '<svg viewBox="0 0 26 26" width="26" height="26" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M15 4L6 13L15 22M7 13H22"/></svg>';
const SIDE = (d) => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="' + (d < 0 ? 'M15 4L7 12L15 20' : 'M9 4L17 12L9 20') + '"/></svg>';
// page: a full sheet with a bar on top. pic: [comic drawing, its paper, tarot drawing]; bar: the title stands in the bar; box: the line in the corner of the picture
const PAGES = {
  hangar: { bar: 1 }, flightLog: { pic: ['c_flag', '#FFE21F', 't_stars'] }, metashop: { pic: ['c_engine', '#0C0810', 't_wheel'], box: 'afford' }, stats: { pic: ['c_gun', '#FF2E63', 't_swords'], box: 'chip' },
  abilPick: { pic: ['c_gun', '#FF2E63', 't_swords'] }, goals: { pic: ['c_flag', '#FFE21F', 't_stars'], box: 'claims' }, premiumshop: { pic: ['c_chest', '#12D67E', 't_chest'], box: 'chip' },
  buildView: { bar: 1, name: 'Build' }, settings: { bar: 1 }, p4Data: { bar: 1 }, guide: { bar: 1 }, runSetup: { bar: 1 }, mapsSheet: { bar: 1 },
};
const POPS = ['pause', 'daily', 'p35Notice', 'p4Consent', 'adOverlay'];
const closer = (s) => s.querySelector('[data-close="' + s.id + '"]:not(.th-own)');

function pages() {
  for (const id in PAGES) {
    const s = $(id), O = PAGES[id]; if (!s) continue; cls(s, 'th-page');
    const host = s.querySelector('.modal-card,.bv-sheet') || s, bar = put(host, el('div', 'th-bar', '<button type="button" class="th-back" aria-label="Back">' + ARROW + '</button><span class="th-name"></span>'), host.firstChild);
    bar.firstChild.onclick = () => { const c = closer(s); if (c) c.click(); };
    const head = s.querySelector('.shop-head'), h2 = s.querySelector('h2'), name = bar.lastChild;
    if (O.name) name.textContent = O.name;
    else if (O.bar && h2) move(h2, name);
    if (!head) continue;
    cls(head, 'th-hero');
    const chip = head.querySelector('.wallet') || head.querySelector('.chip');
    if (chip && !(O.box === 'chip' && chip.classList.contains('power'))) move(chip, bar);
    if (O.pic) {
      const p = put(head, el('div', 'th-pic live', pic(cm() ? O.pic[0] : O.pic[2], '', cm() ? 'xMidYMid meet' : 'xMidYMid slice'))); if (cm()) head.style.setProperty('--hb', O.pic[1]);
      p.dataset.p = cm() ? O.pic[0] : O.pic[2];
      ink(h2);
      if (O.box === 'chip') { const c = id === 'stats' ? head.querySelector('.chip.power') : bar.querySelector('.chip.key'); if (c) { cls(c, 'th-box'); if (c.parentNode !== head) move(c, head); } }
      else if (O.box) put(head, el('span', 'th-box')).dataset.box = O.box;
    }
  }
  for (const id of POPS) cls($(id), 'th-pop');
  for (const id of ['levelup', 'cache', 'gachaResult']) cls($(id), 'th-deal');
  for (const id of ['gameover', 'victory']) cls($(id), 'th-end');
  const lu = $('levelup'); if (lu && cm()) put(lu, el('i', 'th-burst'), lu.firstChild);
  const stage = () => '<canvas width="8" height="8"></canvas>', nova = () => cm() ? stage() : '<div class="th-nova">' + pic('t_play', '', 'none') + stage() + '<b>The Nova</b></div>';
  const go = $('gameover'), gc = go && go.querySelector('.modal-card'); if (gc) { const st = put(gc, el('div', 'th-stage', nova()), gc.firstChild); T._fell = st.querySelector('canvas'); move(gc.querySelector('h2'), st); move($('goRung'), st); }
  const vi = $('victory'), vc = vi && vi.querySelector('.modal-card'); if (vc) { const st = put(vc, el('div', 'th-stage won', nova()), vc.firstChild); T._won = st.querySelector('canvas'); move(vc.querySelector('h2'), st); }
  ink($('luTitle')); document.querySelectorAll('#cache .cache-h,#cache .evo-h,#gachaTitle,#gameover h2,#victory h2,#pause h2,#daily h2').forEach(ink);
}
function post(id) {                                // after the game has written into a screen
  if (id === 'gameover' && T._fell) { const st = T._fell.closest('.th-stage'); st.classList.toggle('won', st.querySelector('h2').classList.contains('win')); portrait(T._fell, '', 520); }
  if (id === 'victory' && T._won) portrait(T._won, '', 520);
  if (id === 'hangar') ships(); else if (id === 'menu' && T.menuTexts) T.menuTexts();
  const s = $(id); if (!s) return;
  s.querySelectorAll('.th-box[data-box]').forEach(b => {
    const k = b.dataset.box, n = k === 'afford' ? G().afford() : G().claims(), t = k === 'afford' ? n + ' you can afford' : n ? n + ' to claim' : 'Nothing to claim yet';
    if (b.textContent !== t) b.textContent = t;
  });
}

// ---------------------------------------------------------------- the ships: one page per ship, and large pictures
// a ship painted into a page canvas: at once from the flying sprite, then from the showcase bake
function portrait(cv, ship, px) {
  const S = window.Sprites, key = G().ship ? G().ship(ship) : 'player'; cv.dataset.key = key;
  const draw = () => {
    if (!T.id || cv.dataset.key !== key) return; const J = S._HERO[key], x = cv.getContext('2d'); cv.width = cv.height = px; x.clearRect(0, 0, px, px);
    if (J && J.ready && J.base) { const s = px * 0.94 * J.pad; x.drawImage(J.base, px / 2 - s / 2, px / 2 - s / 2, s, s); return true; }
    S.draw(x, key, px / 2, px / 2, px * 0.94, 0);
  };
  if (!draw()) S.prewarmHero(key, Math.min(704, Math.max(512, px)), draw);
}
let at = 0;
function ships() {
  const L = $('shipList'); if (!L || $('hangar').classList.contains('hidden')) return; const items = [].slice.call(L.children), dpr = Math.min(3, window.devicePixelRatio || 1);
  items.forEach((it, i) => {
    const cv = it.querySelector('canvas.ship-cv'); if (!cv || cv.dataset.key) return;
    const n = el('span', 'th-no'); n.textContent = cm() ? (i + 1) + ' of ' + items.length : ROMAN(i + 1); it.insertBefore(n, it.firstChild);
    const h = it.querySelector('h4'), t0 = h && h.firstChild; if (t0 && t0.nodeType === 3) { const nm = el('span', 'th-nm'); nm.textContent = t0.nodeValue.trim(); h.insertBefore(nm, t0); t0.nodeValue = ''; ink(nm); }
    const b = it.querySelector(':scope > button'); if (b && b.disabled) b.textContent = 'Ready to fly';
  });
  const go = (k, smooth) => { at = Math.max(0, Math.min(items.length - 1, k)); L.scrollTo({ left: at * L.clientWidth, behavior: smooth ? 'smooth' : 'auto' }); near(); };
  const near = () => { [at, at - 1, at + 1].forEach(k => { const it = items[k], cv = it && it.querySelector('canvas.ship-cv'); if (cv && !cv.dataset.key) portrait(cv, cv.dataset.ship, Math.round(300 * dpr)); }); const w = L.parentNode; w.classList.toggle('first', at <= 0); w.classList.toggle('last', at >= items.length - 1); L.style.height = items[at] ? items[at].offsetHeight + 'px' : ''; };
  T._ship = go; T._shipNear = () => { const k = Math.round(L.scrollLeft / Math.max(1, L.clientWidth)); if (k !== at) { at = k; near(); } };
  if (T._shipNew) { T._shipNew = 0; shipPage(); } else go(at);
}
function hangar() {
  const L = $('shipList'), s = $('hangar'); if (!L || !s) return;
  const w = put(s, el('div', 'th-ships'), L); move(L, w);
  for (const d of [-1, 1]) { const b = put(w, el('button', 'th-side ' + (d < 0 ? 'th-prev' : 'th-next'), SIDE(d))); b.type = 'button'; b.setAttribute('aria-label', d < 0 ? 'Previous ship' : 'Next ship'); b.onclick = () => T._ship && T._ship(at + d, true); }
  L.onscroll = () => T._shipNear && T._shipNear();
}
const shipPage = () => { const L = $('shipList'); if (!L) return; let k = 0; [].forEach.call(L.children, (it, i) => { const c = it.querySelector('canvas'); if (c && c.dataset.ship === G().sel()) k = i; }); at = k; if (T._ship) T._ship(k); };
const shipOpen = () => { T._shipNew = 1; };                // the hangar was asked for: it opens on the ship in use

// ---------------------------------------------------------------- the level-up cards: the number first
function bigOf(c, tag, desc) {
   if (c.kind === 'wnew') return 'New';
  if (c.kind === 'wlvl') { const m = /(\d+)\D*$/.exec(tag); return m && /\u2192/.test(tag) ? 'Level ' + m[1] : 'Max'; }
  const t = String(desc || c.desc || '').replace(/<[^>]*>/g, ''), m = /[+\u2212\u00d7-]\s?\d+(?:[.,]\d+)?\s?%?/.exec(t); return m ? m[0].replace(/\s/g, '') : /MAX/.test(tag) ? 'Max' : 'New';
}
function card(e, c, tag, desc) {
  if (c.kind === 'fork') { e.classList.add('th-big'); return; }        // a fork: the name of the form is the big word, its tag says what it is for
  const b = document.createElement('b'); b.className = 'th-num'; b.textContent = bigOf(c, tag, desc) + (cm() && /^(New|Max)$/.test(bigOf(c, tag, desc)) ? '!' : ''); e.insertBefore(b, e.children[1]);
  const l = e.querySelector('.lvl'); if (l && c.kind === 'wlvl') { const r = l.textContent.split(' \u00b7 ').slice(1).join(' \u00b7 '); if (r) l.textContent = r; else l.style.display = 'none'; }        // the big word says the level already
  const q = l && !l.children.length ? l.textContent.split(' \u00b7 ') : []; if (q.length === 2) { l.textContent = ''; q.forEach((t, i) => { const s = document.createElement('span'); s.className = 'th-tg'; s.textContent = t + (i ? '' : ' \u00b7'); if (i) l.appendChild(document.createTextNode(' ')); l.appendChild(s); }); }   // "New passive /  Upgrade 1/10": breaks only at the dot
}

// ================================================================ the HUD
const H = {};
function line(k, v) { const e = H[k]; if (e && e._v !== v) { e._v = v; e.textContent = v; } }
function hudDress() {
  const hud = $('hud'), hp = hud && hud.querySelector('.bar.hp'), xp = hud && hud.querySelector('.bar.xp'); if (!hp || !xp) return;
  const b = (p, c) => put(p, el('b', c)); H.hp = b(hp, 'th-hp'); H.lv = b(xp, 'th-lv');
  if (!cm()) { H.hpn = b(hp, 'th-n'); H.lvn = b(xp, 'th-n'); }
  const w = put(hud.querySelector('.hud-top'), el('div', 'th-wave')); H.wave = b(w, 'th-w1'); H.next = b(w, 'th-w2'); H.rung = b(w, 'th-w3'); if (!cm()) H.roman = put(w, el('b', 'th-roman'), w.firstChild);
  const t = put(hud, el('div', 'th-tally')); H.time = b(t, 't1'); H.coins = b(t, 't2'); H.kills = b(t, 't3');
}
// the bonus map counts its ranks from the lower end of the HUD. A look must not change the rules: this is the end of the original's HUD, whose chips stand in two lines on a narrow screen
function hudEnd(r, w, rung) { return r.height ? r.top + (cm() ? 0 : 2) + (w >= (rung ? 490 : 457) ? 65.5 : w > 400 ? 93.9 : 92.6) : r.bottom; }
const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
function hud(p, g) {
  if (!H.hp) return; const c = cm(), hp = Math.ceil(p.hp), mx = Math.ceil(p.maxHp), w = g.wave | 0, left = 10 - w % 10;
  line('hp', c ? 'Hull ' + hp + '/' + mx : 'Hull'); line('lv', 'Level ' + p.level);
  if (!c) { line('hpn', hp + '/' + mx); line('lvn', Math.floor(100 * Math.min(1, p.xp / p.xpNext)) + '%'); line('roman', ROMAN(w)); }
  line('wave', 'Wave ' + w); line('next', left === 10 ? (w % 40 ? 'Boss' : 'Finale') : g.endless ? 'Endless' : (w % 40 > 30 ? 'Finale in ' : 'Boss in ') + left);
  const r = $('rungTag'), m = r && !r.classList.contains('hidden') ? /\d+/.exec(r.textContent) : null; line('rung', m ? 'Threat ' + (c ? m[0] : ROMAN(+m[0])) : '');
  line('time', $('timeText').textContent); line('coins', $('coinRun').textContent + ' coins'); line('kills', num(g.kills) + ' kills');
}

// ================================================================ on and off
function sheet() {                                 // the drawings that are plain pictures behind things
  const R = (s, n, vb, par, inks) => '.' + T.id + ' #app ' + s + '{background-image:' + uri(n, vb, par, inks) + '}';
  return cm() ? [R('.th-deal::before', 'c_rays', '', 'xMidYMin slice'), R('#levelup .th-burst', 'c_burst', '', 'none'), R('.th-ships .shop-item::before', 'c_hangar', '', 'xMidYMid slice'), R('.th-stage', 'c_fell', '', 'xMaxYMid slice'), R('.th-stage.won', 'c_fell', '', 'xMaxYMid slice', { '#FF2E63': '#FFFFFF' }), R('.wave-banner.boss::before', 'o_burst2')].join('\n')
    : [R('.th-deal::before', 't_astro', '', 'xMidYMid slice'), R('.th-ships .shop-item::before', 't_sunny', '', 'xMidYMid slice')].join('\n');
}
const SHEETS = {};
function dress() {
  undress(); fillTiles(); if (!T.id) return;
  const st = document.createElement('style'); st.id = 'thPics'; st.textContent = SHEETS[T.id] || (SHEETS[T.id] = sheet()); document.head.appendChild(st);
  pages(); hangar(); hudDress(); if (T.menuDress) T.menuDress();
  document.querySelectorAll('#app .screen,#toast,#waveBanner,#ctrlHint').forEach(e => { texts(e, fix); if (MO) MO.observe(e, { childList: true, characterData: true, subtree: true }); });
  inked.forEach(reink); ['menu', 'metashop', 'goals'].forEach(post); if (MO) MO.takeRecords();
  T.calm();
}
function undress() {
  if (MO) MO.disconnect(); const st = $('thPics'); if (st) st.remove(); if (T.menuOff) T.menuOff();
  while (moved.length) { const q = moved.pop(); if (q[1].parentNode) { q[1].parentNode.insertBefore(q[0], q[1]); q[1].remove(); } }
  own.forEach(e => e.remove()); own.length = 0; document.querySelectorAll('.th-own').forEach(e => e.remove());
  const bare = (e) => { if (e.getAttribute('class') === '') e.removeAttribute('class'); }; marked.forEach(q => { q[0].classList.remove(q[1]); bare(q[0]); }); marked.length = 0; inked.forEach(e => { e.removeAttribute('data-t'); e.classList.remove('th-long', 'th-xl'); bare(e); }); inked.length = 0;
  document.querySelectorAll('.shop-head').forEach(e => { e.style.removeProperty('--hb'); if (!e.getAttribute('style')) e.removeAttribute('style'); }); for (const k in H) delete H[k];
  const L = $('shipList'); if (L) { L.onscroll = null; L.style.height = ''; } T._ship = T._shipNear = null; if (app()) texts(app(), back);
}
// the two printed tiles in Settings (also in the original look)
function fillTiles() { document.querySelectorAll('[data-pic]').forEach(e => { if (!e.firstChild) e.innerHTML = pic(e.dataset.pic); }); }

Object.assign(T, { hudEnd, pic, uri, icon, card, hud, dress, undress, say, roman: ROMAN, portrait, shipPage, shipOpen,
  put, el, move, cls, inkText: ink, vars: () => VARS[T.id], hot: () => HOT[T.id], SIDE,
  calm() { root.classList.toggle('calm', !!(T.id && G().calm && G().calm())); } });
})();
