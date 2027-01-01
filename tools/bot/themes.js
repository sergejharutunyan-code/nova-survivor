// Release 3.2: the looks (Original, Comic, Tarot).  node tools/bot/themes.js [--root DIR] [--file nova-survivor.html] [--only save,flight,earn,switch,taps,hand,sizes,bars,cards,line,words,inks,calm,frames,memory,css]
// save     the field "theme": old, odd and hostile values, a reload, a transfer code
// flight   the same seeded flight on every map, pictures included, gives the same ship, hostiles, coins and cards in every look: a look never changes the rules
// earn     (3.5) Comic opens with a clear of wave 40 on the Frontier, Tarot with one on the Veil; old saves keep the look they wear; a locked tile says how, and dresses nothing
// switch   the tiles in Settings with real taps, in the menu and in a paused run; after the way back the page is exactly the original again
// taps     every button of both menus with real taps and all motion on: the right screen opens, the arrow leads back, no picture stays
// hand     a menu card that rises under the mouse (or a finger) never slips away from it: every point of every card, at every moment of the way up
// sizes    both menus on 26 screens, with a new and an old save: nothing wider than the page, every button free
// bars     on every page of a look the back arrow and the title do not touch, on seven screens
// cards    (3.5) all sixteen relics and the cards of all seven ultimates, in the original look too, on twelve screens: words inside their card, buttons in view, nothing below the bar
// line     the bonus map's field has the same rows and columns in every look, on ten screens
// words    no shouted text is left, and names keep their capitals
// inks     on every screen, no colour, font or letter spacing of the original is left, texts stand out from their ground, and icons from their own fill and their ground
// calm     with Reduced effects nothing moves and no picture covers a change
// frames   nothing that can happen to one picture stops a run or turns its clock back: a frame older than the last tap, one drawing error, a window of almost no size
// memory   two rounds through all twelve sectors: the second makes no new large picture, and what stays is small
// css      every rule of themes.css belongs to a look; nothing newer than Chrome 87 and Safari 14
// Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const root = path.resolve(args.root || path.join(__dirname, '..', '..')), url = 'file://' + path.join(root, args.file || 'index.html'), LOOKS = ['', 'comic', 'tarot'], SKINS = ['comic', 'tarot'];
const D = new Date(), TODAY = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 36000, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, skipV: 3, viewHint: 1, exp: { clears: 4 }, unlocks: { look: ['comic', 'tarot'] }, guide: { n40: 1 }, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, rung: { max: 3 }, lifeStats: { runs: 4 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 } };
const mk = (o) => Object.assign(JSON.parse(JSON.stringify(SAVE)), o), bad = [], fail = (m) => bad.push(m), only = args.only ? String(args.only).split(',') : null;
const at = (e) => { const m = /([a-z]+\.js|nova-survivor\.html):(\d+)/.exec(String(e.stack || '')); return m ? ' (' + m[1] + ':' + m[2] + ')' : ''; };
let browser;
async function open(save, o) {                       // a tab on this save (a string is stored as it is)
  o = o || {}; const cx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: !o.mouse, reducedMotion: o.move ? 'no-preference' : 'reduce' }), page = await cx.newPage();
  page.on('pageerror', e => fail('page error: ' + e.message + at(e))); page.on('console', m => { if (m.type() === 'error') fail('console: ' + m.text()); });
  if (o.init) await page.addInitScript(o.init);
  await page.addInitScript((s) => { try { if (!sessionStorage.kept) { localStorage.clear(); if (s) localStorage.setItem('nova_survivor_save_v2', s); sessionStorage.kept = 1; } } catch (_) {} }, typeof save === 'string' ? save : JSON.stringify(save));
  await page.goto(url); await ready(page); page.done = () => cx.close(); return page;
}
const ready = (page) => page.waitForFunction(() => window.NOVA && NOVA.p5 && !document.getElementById('splash'), null, { timeout: 20000 });
const look = (page) => page.evaluate(() => ({ cls: ['th', 'comic', 'tarot'].filter(c => document.documentElement.classList.contains(c)).join(' '), id: NOVA.theme.get(), save: NOVA.save.theme, own: document.querySelectorAll('.th-own').length }));
const want = (id) => (id ? 'th ' + id : '');
async function press(p, sel, mouse) {                 // a real tap on the label: the cards of a hand lie over each other
  const r = await p.evaluate((q) => { const e = document.querySelector(q), l = e && (e.querySelector('.t-label,.sb-label,.b-label') || e), b = l && l.getBoundingClientRect(); return b && b.width ? [(Math.max(0, b.left) + Math.min(innerWidth, b.right)) / 2, (b.top + b.bottom) / 2] : null; }, sel);
  if (!r) { fail(sel + ' is not there'); return; } if (mouse) { await p.mouse.move(r[0], r[1]); await p.waitForTimeout(60); await p.mouse.click(r[0], r[1]); } else await p.touchscreen.tap(r[0], r[1]);
}
// another screen size: goes on when the page's own listeners have seen it and two frames are drawn (a fixed wait is too short on a busy machine)
async function size(p, s) {
  await p.evaluate(() => { if (window.__at) return; const now = () => { window.__at = innerWidth + 'x' + innerHeight; }; now(); addEventListener('resize', now); });
  await p.setViewportSize({ width: s[0], height: s[1] }); await p.waitForFunction((q) => window.__at === q, s.join('x'), { timeout: 9000 }).catch(() => fail('harness: the page never became ' + s.join('x')));
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}
const T = {};

T.save = async () => {                                // [stored, shown, stored after a load]: a look of a later version stays in the save and shows as the original
  const odd = [[undefined, '', ''], ['', '', ''], ['comic', 'comic', 'comic'], ['tarot', 'tarot', 'tarot'], ['neon', '', 'neon'], ['constructor', '', 'constructor'], ['__proto__', '', ''], [7, '', ''], [null, '', ''], [{ a: 1 }, '', ''], [['comic'], '', ''], ['<b>', '', ''], ['COMIC', '', '']];
  await Promise.all([0, 1, 2].map(async () => { while (odd.length) {
    const [v, id, kept] = odd.shift(), s = mk({}); if (v !== undefined) s.theme = v; const p = await open(s), a = await look(p);
    if (a.cls !== want(id) || a.id !== id || a.save !== kept) fail('theme ' + JSON.stringify(v) + ' became ' + JSON.stringify(a));
    if (!!a.own !== !!id) fail('theme ' + JSON.stringify(v) + ': ' + a.own + ' nodes of a look on the page');
    await p.reload(); await ready(p); const z = await look(p); if (JSON.stringify(z) !== JSON.stringify(a)) fail('theme ' + JSON.stringify(v) + ' changed on a reload: ' + JSON.stringify(z));
    const c = await p.evaluate(() => NOVA.save.coins); if (c !== 36000) fail('theme ' + JSON.stringify(v) + ' changed the coins: ' + c); await p.done(); } }));
  const q = await open(''), e = await look(q); if (e.cls || e.id) fail('a new player does not start in the original look: ' + JSON.stringify(e)); await q.done();
  // a transfer code takes the look along; Undo brings the device's own back
  const A = await open(mk({ theme: 'tarot', coins: 12345 })), code = await A.evaluate(() => NOVA.p4.xferEncode(false)); await A.done(); let done = 0;
  for (let i = 0; i < 6 && !done; i++) {            // headless Chromium sometimes starts a file:// reload without the storage: once more
    const p = await open(mk({ theme: 'comic' })), hit = (id) => p.evaluate((q) => document.querySelector(q).click(), id), over = async (id) => { await Promise.all([p.waitForEvent('load', { timeout: 15000 }), hit(id)]); await ready(p); return p.evaluate(() => NOVA.save.coins); };
    await hit('#settingsBtn'); await hit('#setData'); await hit('#p4xPaste'); await p.fill('#p4xCode', code); await hit('#p4xCheck'); await p.waitForTimeout(150);
    if (await over('#p4xGo') === 12345) { const a = await look(p); if (a.id !== 'tarot' || a.cls !== 'th tarot') fail('after the import the look is ' + JSON.stringify(a)); await hit('#settingsBtn'); await hit('#setData'); await hit('#p4xUndo'); await p.waitForTimeout(150);
      if (await over('#p4xUndoGo') === 36000) { const z = await look(p); if (z.id !== 'comic') fail('after Undo the look is ' + JSON.stringify(z)); done = 1; } }
    await p.done(); }
  if (!done) fail('harness: no import went through');
};

T.flight = async () => {                              // effects draw from a chance of their own, so the rest of the flight must be the same to the last digit
  const R = {}; await Promise.all(LOOKS.map(async (th) => {
    for (const map of ['frontier', 'veil', 'line']) {
      const p = await open(mk({ theme: th, map }));
      R[map] = R[map] || {}; R[map][th || 'original'] = await p.evaluate((map) => {
        const N = NOVA, G = N.G, rng = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, main = rng(77);
        window.requestAnimationFrame = () => 0; Math.random = main;                    // since 3.4 no effect takes from it, neither when it starts nor when it is drawn
        N.p5.force(map); document.getElementById('playBtn').click(); const P = G.player; P.weapons = [['blaster', 4], ['missile', 3], ['nova', 2]].map(([key, level]) => ({ key, level })); P.damageMult = 2.4; P.maxHp = P.hp = 400; G.wave = 8; N.advanceWave();
        const K = ['d', 's', 'a', 'w'], key = (k, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { key: k, bubbles: true })), out = []; let held = '', t = 0, cards = 0;
        for (let i = 0; i < 4200; i++) { t += 1 / 60; const k = K[Math.floor(t / 1.7) % 4]; if (k !== held) { if (held) key(held, 0); key(k, 1); held = k; }
          for (let j = 0; j < 12 && (G.state === 'levelup' || G.state === 'cache'); j++) { const L = document.querySelectorAll((G.state === 'cache' ? '#cacheCards' : '#cards') + ' .card'); if (!L.length) break; cards++; L[cards % L.length].click(); }
          if (G.state !== 'play') { out.push(G.state); break; } P.hp = Math.max(P.hp, 150); N.step(1 / 60, 1); if (i % 10 === 0) N.render();
          if (i % 300 === 299) { let q = 0; for (const e of G.enemies) q += e.x * 1.3 + e.y * 0.7 + e.hp; out.push([P.x, P.y, P.hp, G.kills, G.runCoins, G.wave, G.level || P.level, G.enemies.length, q, G.bullets.length, cards, main()].map(v => typeof v === 'number' ? +v.toFixed(5) : v).join(' ')); } }
        out.push(P.weapons.map(w => w.key + w.level).join(',') + ' ' + JSON.stringify(P.statLvl || {})); return out; }, map); await p.done();
    } }));
  for (const map in R) { const o = R[map].original; if (o.length < 8) fail(map + ': the flight ended early: ' + o.slice(-2).join(' / '));
    for (const th of SKINS) { const i = o.findIndex((l, n) => l !== R[map][th][n]); if (i >= 0 || o.length !== R[map][th].length) fail(map + ' in ' + th + ' differs at mark ' + i + ':\n    ' + o[i] + '\n    ' + R[map][th][i]); }
    if (SKINS.every(th => R[map][th].join() === o.join())) console.log('  ' + map + ': ' + o.length + ' marks equal, ends with ' + o[o.length - 1].slice(0, 90)); }
};

// the page as text; what only says "a dialog was painted once more" is left out
const PAGE = () => document.getElementById('app').innerHTML.replace(/ disabled=""/g, '').replace(/\s+/g, ' ').split('<').map(s => '<' + s);
T.earn = async () => {
  const WAY = { frontier: 'comic', veil: 'tarot' }, J = JSON.stringify, st = (p) => p.evaluate(() => ({ id: NOVA.theme.get(), kept: NOVA.save.theme, own: NOVA.save.unlocks.look, nu: NOVA.save.lookNu, dot: !document.getElementById('setDot').classList.contains('hidden') }));
  const m = (f, v, l) => ({ frontier: { w: 25, c: f }, veil: { w: 12, c: v, open: 1 }, line: { w: 40, c: l, open: 1 } }), P35 = { k2: 1, s4: 1, n35: { shown: 1 } }, odd = [   // [what a save holds, the look on show, the looks owned, the stored field]
    [{}, '', []], [{ theme: 'comic' }, 'comic', ['comic']], [{ theme: 'tarot' }, 'tarot', ['tarot']], [{ exp: { clears: 2, firstClear: 5 } }, '', ['comic']], [{ exp: { clears: 3 }, maps: m(2, 1, 0) }, '', ['comic', 'tarot']], [{ exp: { clears: 1 }, maps: m(0, 0, 1) }, '', []],
    [{ theme: 'tarot', unlocks: { look: [] } }, '', [], ''], [{ theme: 'tarot', unlocks: { look: ['tarot'] } }, 'tarot', ['tarot']], [{ theme: 'noir', unlocks: { look: ['noir'] } }, '', ['noir'], 'noir'], [{ theme: 'comic', unlocks: { look: 'comic' } }, 'comic', ['comic']], [{ theme: 'comic', unlocks: { look: ['tarot'] }, maps: m(1, 0, 0) }, '', ['tarot', 'comic'], '']];
  await Promise.all([0, 1, 2].map(async () => { while (odd.length) { const [set, id, own, kept] = odd.shift(), s = mk({ exp: {} }); delete s.unlocks; Object.assign(s, set); const p = await open(s), a = await st(p), n = J(set); if (a.id !== id || J(a.own) !== J(own) || (kept !== undefined && a.kept !== kept) || a.dot) fail(n + ' became ' + J(a));
    await p.reload(); await ready(p); const z = await st(p); if (J(z) !== J(a)) fail(n + ' changed on a reload: ' + J(z)); await p.done(); } }));
  // a locked tile, then the whole way: a real run to the finale on every map, the row on the victory card, Wear it
  await Promise.all(['frontier', 'veil', 'line'].map(async (map) => { const s = mk({ map, exp: {}, maps: m(0, 0, 0), p35: P35 }); delete s.unlocks; const look0 = WAY[map] || '', p = await open(s);
    await p.evaluate(() => document.getElementById('settingsBtn').click()); await p.waitForTimeout(200); for (const id of SKINS) { await p.locator(tile(id)).scrollIntoViewIfNeeded(); await press(p, tile(id)); await p.waitForTimeout(80); const r = await p.evaluate((q) => { const b = document.querySelector(q); return [b.classList.contains('locked'), b.getAttribute('aria-disabled'), b.querySelector('small').textContent, document.getElementById('toast').textContent]; }, tile(id));
      const how = 'lear wave 40 on ' + (id === 'comic' ? 'The Frontier' : 'The Veil'); if (!r[0] || r[1] !== 'true' || r[2].indexOf(how) < 0 || r[3].indexOf(how) < 0) fail(map + ': the locked tile "' + id + '" says ' + J(r)); if (await p.evaluate((q) => NOVA.theme.wear(q) !== false || NOVA.theme.get() !== '', id)) fail(map + ': a locked look can be worn'); }
    await p.evaluate(() => { document.getElementById('settings').classList.add('hidden'); document.getElementById('playBtn').click(); }); await p.waitForFunction(() => NOVA.G.state === 'play');
    const end = await p.evaluate(() => { const G = NOVA.G; G.player.invuln = 1e9; for (let i = 0; i < 39; i++) NOVA.advanceWave(); for (let i = 0; i < 4000 && G.state !== 'victory'; i++) { if (G.state === 'play') { NOVA.step(1 / 30, 1); G.player.invuln = 1e9; for (const e of G.enemies) if (e.boss || e.ultra) NOVA.killEnemy(e); } else if (G.state === 'levelup') NOVA.applyCard(G.pendingCards.find(c => !c.off)); else if (G.state === 'cache') NOVA.p2.pickCache(0); else break; } return G.state + ' ' + G.wave; });
    await p.waitForFunction(() => !document.getElementById('victory').classList.contains('hidden'), null, { timeout: 9000 }).catch(() => fail(map + ': no victory card (' + end + ')')); await p.waitForTimeout(200); const a = await st(p), row = await p.evaluate(() => { const e = document.querySelector('#vRewards li.look'); return e ? e.textContent : ''; });
    if (look0 ? J(a.own) !== J([look0]) || a.nu !== 1 || !a.dot || row.toLowerCase().indexOf('new look: ' + look0) < 0 : a.own.length || a.nu || row) fail(map + ': after the clear ' + J(a) + ' ' + J(row));
    if (look0) { await p.evaluate(() => document.querySelector('.lk-wear').click()); await p.waitForFunction((q) => NOVA.theme.get() === q && !NOVA.theme.turning(), look0, { timeout: 4000 }).catch(() => fail(map + ': Wear it did nothing')); const z = await st(p); if (z.nu || z.dot || z.kept !== look0) fail(map + ': after Wear it ' + J(z)); }
    await p.done(); }));
};

const tile = (id) => '#setTheme [data-thm="' + id + '"]';
async function pick(p, id) { await p.locator(tile(id)).scrollIntoViewIfNeeded(); await press(p, tile(id)); await p.waitForFunction((id) => NOVA.theme.get() === id && !NOVA.theme.turning() && !document.querySelector('.th-ov'), id, { timeout: 4000 }).catch(() => fail('Settings: the look "' + id + '" did not come')); }
T.switch = async () => {
  await Promise.all([true, false].map(async (move) => {
    const p = await open(mk({}), { move }), tag = move ? 'with motion: ' : 'calm: '; await press(p, '#settingsBtn'); await p.waitForTimeout(400); const before = await p.evaluate(PAGE);
    for (const id of ['comic', 'tarot', 'comic', '']) {
      await pick(p, id); const a = await look(p), on = await p.evaluate(() => [...document.querySelectorAll('#setTheme [data-thm]')].filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.dataset.thm)), s = await p.evaluate(() => JSON.parse(localStorage.nova_survivor_save_v2).theme);
      if (a.cls !== want(id) || s !== id || on.length !== 1 || on[0] !== id) fail(tag + 'after a tap on "' + id + '": ' + JSON.stringify(a) + ', stored ' + JSON.stringify(s) + ', marked ' + JSON.stringify(on));
      if (!(await p.evaluate(() => !document.getElementById('settings').classList.contains('hidden')))) fail(tag + 'Settings closed itself');
    }
    await p.waitForTimeout(200); const after = await p.evaluate(PAGE), d = before.findIndex((l, i) => l !== after[i]); if (d >= 0 || before.length !== after.length) fail(tag + 'the way back leaves a trace: ' + before.slice(d, d + 2).join('').slice(0, 200) + ' | ' + after.slice(d, d + 2).join('').slice(0, 200));
    await p.done();
    // in a paused run
    const r = await open(mk({}), { move }); await press(r, '#playBtn'); await r.waitForFunction(() => NOVA.G.state === 'play'); await r.evaluate(() => { NOVA.G.wave = 6; NOVA.advanceWave(); NOVA.step(1 / 60, 90); }); await r.waitForTimeout(300);
    await press(r, '#pauseBtn'); await r.waitForTimeout(150); await press(r, '#pauseSettingsBtn'); await r.waitForTimeout(150); const S = () => { const G = NOVA.G, P = G.player; return JSON.stringify([G.state, G.wave, G.kills, P.x, P.y, P.hp, G.enemies.length, G.runCoins]); }, was = await r.evaluate(S);
    for (const id of ['comic', 'tarot', '']) { await pick(r, id); if ((await r.evaluate(S)) !== was) fail(tag + 'a paused run changed with the look "' + id + '"'); }
    await pick(r, 'tarot'); await r.evaluate(() => { document.querySelector('#settings [data-close]').click(); document.getElementById('resumeBtn').click(); }); await r.waitForTimeout(500);
    const h = await r.evaluate(() => ({ st: NOVA.G.state, wave: NOVA.G.wave, hud: document.getElementById('hud').innerText.replace(/\s+/g, ' ') })); if (h.st !== 'play' || h.hud.toLowerCase().indexOf('wave ' + h.wave) < 0) fail(tag + 'the run does not go on in the new look: ' + JSON.stringify(h)); await r.done();
  }));
};

T.taps = async () => {
  const WHERE = [['hangarBtn', 'hangar'], ['goalsBtn', 'goals'], ['statsBtn', 'stats'], ['metaBtn', 'metashop'], ['premiumBtn', 'premiumshop'], ['settingsBtn', 'settings']], jobs = [];
  for (const th of SKINS) for (const s of [[390, 844], [360, 640], [640, 360], [1280, 800, 'mouse']]) jobs.push([th, s]);
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const [th, s] = jobs.shift(), tag = th + ' ' + s.join('x') + ': ', p = await open(mk({ theme: th }), { w: s[0], h: s[1], mouse: !!s[2], move: true });
    const calm = () => p.waitForFunction(() => !NOVA.theme.turning() && !document.querySelector('.th-ov'), null, { timeout: 4000 }).catch(() => fail(tag + 'a picture stayed on the page')), open1 = () => p.evaluate(() => [...document.querySelectorAll('#app .screen:not(.hidden)')].map(e => e.id).filter(i => i !== 'hud'));
    for (const [b, id] of WHERE) { const t0 = Date.now(); await press(p, '#' + b, s[2]); await p.waitForFunction((id) => !document.getElementById(id).classList.contains('hidden'), id, { timeout: 4000 }).catch(() => fail(tag + b + ' does not open ' + id)); const ms = Date.now() - t0; await calm(); if (ms > 2500) fail(tag + id + ' took ' + ms + ' ms');
      await p.evaluate((id) => { document.getElementById(id).scrollTop = 0; }, id); await press(p, '#' + id + ' .th-back', s[2]); await p.waitForFunction((id) => document.getElementById(id).classList.contains('hidden'), id, { timeout: 4000 }).catch(() => fail(tag + 'the arrow does not close ' + id)); await calm(); const L = await open1(); if (L.join() !== 'menu') fail(tag + 'after ' + id + ' these are open: ' + L); }
    await press(p, '#playBtn', s[2]); await p.waitForFunction(() => NOVA.G.state === 'play', null, { timeout: 4000 }).catch(() => fail(tag + 'Play does not start')); await calm(); await p.done(); } }));
};

T.hand = async () => {                                // the way up is stepped through by hand: nothing here depends on the machine's speed
  const jobs = []; for (const th of SKINS) for (const s of [[1280, 800], [844, 390], [390, 844]]) jobs.push([th, s]);
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const [th, s] = jobs.shift(), p = await open(mk({ theme: th }), { w: s[0], h: s[1], mouse: true, move: true }); await p.waitForTimeout(700);
    const r = await p.evaluate(() => { window.requestAnimationFrame = () => 0; const out = [], at = (x, y) => { const e = document.elementFromPoint(x, y), t = e && e.closest('.mi'); return t ? t.id : ''; }, G = Math.max(6, Math.round(innerWidth / 160)), pts = {}; let n = 0, way = 0;
      for (let y = 4; y < innerHeight; y += G) for (let x = 4; x < innerWidth; x += G) { const id = at(x, y); if (id) (pts[id] = pts[id] || []).push([x, y]); }
      for (const id of ['hangarBtn', 'statsBtn', 'metaBtn', 'goalsBtn', 'premiumBtn', 'playBtn']) { const e = document.getElementById(id), P = pts[id] || [], lost = {}; let k = 0; if (P.length < 40) { out.push(id + ': only ' + P.length + ' points to touch'); continue; } n += P.length;
        e.classList.add('go'); void e.offsetWidth; const A = document.getAnimations().filter(a => a.transitionProperty && a.effect && a.effect.target && e.contains(a.effect.target)); A.forEach(a => a.pause()); if (A.some(a => a.transitionProperty === 'transform' && a.effect.target === e)) way++;
        for (let t = 0; t <= 300; t += 20) { A.forEach(a => { a.currentTime = t; }); void e.offsetWidth; for (const [x, y] of P) if (at(x, y) !== id) { k++; if (!lost[x + ',' + y]) lost[x + ',' + y] = t; } }
        A.forEach(a => a.cancel()); e.classList.remove('go'); document.getAnimations().forEach(a => { if (a.transitionProperty) a.cancel(); }); const L = Object.keys(lost); if (L.length) out.push(id + ' slips away at ' + L.length + ' of ' + P.length + ' points, first at ' + L[0] + ' after ' + lost[L[0]] + ' ms'); }
      return { out, n, way }; });
    for (const x of r.out) fail(th + ' ' + s.join('x') + ': ' + x); if (r.n < 1500) fail(th + ' ' + s.join('x') + ': only ' + r.n + ' points tried'); if (th === 'tarot' && r.way !== 6) fail(th + ' ' + s.join('x') + ': harness: ' + r.way + ' of 6 cards rise'); await p.done(); } }));
};

T.sizes = async () => {
  const S = [[320, 480], [320, 568], [340, 700], [360, 640], [360, 800], [375, 667], [384, 854], [390, 844], [412, 915], [430, 880], [480, 1000], [568, 320], [600, 960], [640, 360], [667, 375], [740, 360], [768, 1024], [820, 1180], [844, 390], [915, 412], [1024, 768], [1180, 820], [1280, 720], [1280, 800], [1920, 1080], [2560, 1080]];
  await Promise.all(SKINS.map(async (th) => { for (const o of [{}, { exp: {}, rung: {}, lifeStats: { runs: 1 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 } }]) { const p = await open(mk(Object.assign({ theme: th }, o)));
    for (const s of S) { await size(p, s); await p.waitForTimeout(40);
      const r = await p.evaluate(() => { const m = document.getElementById('menu'), o = [], tiny = innerHeight < 500 && innerWidth < 400;   // 320 x 480 may scroll
        const P = document.getElementById('playBtn').getBoundingClientRect(); if (!tiny && (P.bottom > innerHeight + 1 || P.top < 0)) o.push('Play is cut'); if (P.width < 60 || P.height < 60) o.push('Play is small');
        m.scrollTop = 50; m.scrollLeft = 50; m.dispatchEvent(new Event('scroll')); if (m.scrollLeft || (m.scrollTop && !tiny)) o.push('the menu slides'); m.scrollTop = m.scrollLeft = 0;
        for (const id of ['hangarBtn', 'goalsBtn', 'statsBtn', 'metaBtn', 'premiumBtn', 'playBtn', 'settingsBtn', 'mapOpen', 'rungSetupBtn', 'rungDown', 'rungUp']) { const e = document.getElementById(id); if (!e || !e.offsetWidth) continue; const l = e.querySelector('.t-label,.sb-label,.b-label') || e, q = l.getBoundingClientRect(), x = Math.max(1, Math.min(innerWidth - 2, (q.left + q.right) / 2)), y = (q.top + q.bottom) / 2; if (tiny && y > innerHeight) continue; const h = document.elementFromPoint(x, y); if (!h || !(h === e || e.contains(h))) o.push(id + ' is covered by ' + (h ? h.id || h.className.baseVal || h.className : 'nothing')); if (id !== 'playBtn' && (q.left < -1 || q.right > innerWidth + 1)) o.push(id + ' leaves the page'); }
        return o; }); for (const m of r) fail(th + ' ' + s.join('x') + (o.exp ? ' (new save): ' : ': ') + m); } await p.done(); } }));
};

T.bars = async () => {
  const S = [[320, 568], [360, 640], [390, 844], [640, 360], [844, 390], [820, 1180], [1280, 800]];
  await Promise.all(SKINS.map(async (th) => { const p = await open(mk({ theme: th, unlockedWeapons: ['tempest'] }));
    for (const s of S) { await size(p, s); await p.waitForTimeout(60);
      const r = await p.evaluate(async () => { const o = [], $ = (i) => document.getElementById(i), nap = () => new Promise(q => setTimeout(q, 40)), hide = () => document.querySelectorAll('#app .screen').forEach(e => { if (e.id !== 'menu') e.classList.add('hidden'); }); NOVA.save.p35.hp = { w: 1, p: 1, a: 1 };
        const go = { hangar: ['hangarBtn'], goals: ['goalsBtn'], stats: ['statsBtn'], metashop: ['metaBtn'], premiumshop: ['premiumBtn'], settings: ['settingsBtn'], abilPick: ['statsBtn', '#abilSlots [data-abt]'], runSetup: ['rungSetupBtn'], mapsSheet: ['mapOpen'], flightLog: ['hangarBtn', '#p4LogBtn'] };
        for (const k in go) { hide(); $(go[k][0]).click(); const x = go[k][1] && document.querySelector(go[k][1]); if (x) x.click(); await nap(); const e = $(k); if (!e || e.classList.contains('hidden')) { o.push(k + ' did not open'); continue; }
          e.scrollTop = 0; e.querySelectorAll('.modal-card').forEach(c => { c.scrollTop = 0; }); await nap(); const a = e.querySelector('.th-back'), t = [...e.querySelectorAll('.th-name h2, .th-hero h2, .th-name')].filter(n => n.offsetWidth && n.textContent.trim())[0]; if (!a || !t) { o.push(k + ' has no ' + (a ? 'title' : 'arrow')); continue; }
          const g = document.createRange(); g.selectNodeContents(t); const A = a.getBoundingClientRect(), B = g.getBoundingClientRect(), row = B.top < A.bottom && B.bottom > A.top, out = B.right - innerWidth; if ((row && B.left - A.right < 6) || out > 0 || A.width < 40 || A.height < 40) o.push(k + ': arrow ' + [A.left, A.right].map(Math.round) + ', title ' + [B.left, B.right].map(Math.round)); }
        hide(); return o; }); for (const m of r) fail(th + ' ' + s.join('x') + ': ' + m); } await p.done(); }));
};

// the crate result with every relic, and the card of every ultimate (3.5): words inside their card, buttons in view, nothing below the bar
T.cards = async () => {
  const S = [[320, 568], [360, 640], [375, 667], [390, 844], [600, 720], [640, 360], [700, 760], [740, 740], [844, 390], [820, 1180], [1280, 720], [1280, 800]];
  const WIDE = `(e, box) => { const r = document.createRange(); r.selectNodeContents(e); const a = r.getBoundingClientRect(), b = box.getBoundingClientRect(); return !a.width || a.left < b.left + 1 || a.right > b.right - 1 || a.top < b.top || a.bottom > b.bottom; }`;
  await Promise.all(LOOKS.map(async (th) => { const n = (th || 'original') + ' ';
    const still = { init: "addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.gacha-card { animation: none !important; }'; document.head.appendChild(s); });" };   // the cards pop in from half their size: on a busy machine that would be measured
    const p = await open(mk({ theme: th, crateKeys: 900 }), still);
    for (const s of S) { await size(p, s); await p.waitForTimeout(40);
      const r = await p.evaluate(async ([W]) => { const o = [], $ = (i) => document.getElementById(i), wide = eval(W), nap = () => new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q))), seen = {}, rnd = Math.random;
        // rarity shares 55, 28, 12, 4, 1 and the relics of each: a draw takes one number for the rarity and one for the relic (never nine dry draws in a row: pity would change the tenth)
        const at = [[27, 4], [69, 4], [89, 3], [97, 2 + 1], [99.5, 2]], all = []; for (const t of [3, 2, 1, 4, 0]) for (let i = 0; i < at[t][1]; i++) all.push([at[t][0] / 100, (i + .5) / at[t][1]]); while (all.length < 20) all.push(all[0]);
        $('premiumBtn').click();
        for (const part of [all.slice(0, 10), all.slice(10, 20)]) { const q = [].concat(...part); Math.random = () => (q.length ? q.shift() : rnd()); try { $('pull10').click(); } finally { Math.random = rnd; } await nap();
          const R = $('gachaResult'), B = R.querySelector('.gacha-again-row'); R.scrollTop = 0; await nap();
          for (const c of R.querySelectorAll('.gacha-card')) { seen[c.querySelector('.nm').textContent] = 1; for (const e of c.querySelectorAll('.nm, .rr, .g-desc')) if (wide(e, c)) o.push('"' + e.textContent + '" leaves its card'); }
          for (const y of [0, 9e9]) { R.scrollTop = y; await nap(); const g = $('gachaClose').getBoundingClientRect(), a = $('gachaAgain').getBoundingClientRect(), b = B.getBoundingClientRect(), more = R.scrollHeight > R.clientHeight + 1;
            if (g.bottom > innerHeight || a.top < 0 || g.width < 90 || a.width < 120 || g.height < 40) o.push('the buttons of the crate are at ' + [a.top, g.bottom].map(Math.round) + ' of ' + innerHeight);
            if (more && b.bottom < innerHeight - 1) o.push('the list shows ' + Math.round(innerHeight - b.bottom) + ' px below the bar'); }
          if (R.scrollWidth > R.clientWidth) o.push('the crate result slides sideways'); $('gachaClose').click(); }
        if (Object.keys(seen).length !== 16) o.push('harness: ' + Object.keys(seen).length + ' relics seen instead of 16'); return o; }, [WIDE]);
      for (const m of new Set(r)) fail(n + s.join('x') + ': ' + m); }
    await p.done();
    const u = await open(mk({ theme: th }), still);
    for (const s of S) { await size(u, s); const r = await u.evaluate(async ([W]) => { const o = [], $ = (i) => document.getElementById(i), wide = eval(W), nap = () => new Promise(q => requestAnimationFrame(() => requestAnimationFrame(q))), N = NOVA, V = N.save, F = N.QUEST_FIELDS.filter(f => f.weapon);
        for (const f of F) { V.unlockedWeapons = []; V.p35.abil = { eq: [null, null], lv: {} }; for (const g of N.QUEST_FIELDS) { V.quests[g.id] = g.steps.length - 1; V.questProg[g.id] = 9e15; }
          document.querySelectorAll('#app .screen').forEach(e => { if (e.id !== 'menu') e.classList.add('hidden'); }); $('goalsBtn').click(); const b = document.querySelector('#questList [data-qid="' + f.id + '"]'); if (!b || b.disabled) { o.push('harness: the last step of ' + f.id + ' cannot be claimed'); continue; }
          b.click(); await nap(); const R = $('gachaResult'), c = R.querySelector('.ult-card'); if (R.classList.contains('hidden') || !c) { o.push('no card for ' + f.weapon); continue; } R.scrollTop = 0; await nap();
          const t = c.innerText.toLowerCase(), g = $('gachaClose').getBoundingClientRect(), k = c.getBoundingClientRect(), kind = N.p35.tables().KIND[f.weapon] === 'u' ? 'utility' : 'weapon';
          if (t.indexOf(N.WEAPONS[f.weapon].name.toLowerCase()) < 0 || t.indexOf(kind + ' ultimate') < 0 || t.indexOf('equipped as your ' + kind) < 0) o.push('the card of ' + f.weapon + ' says ' + JSON.stringify(t));
          for (const e of c.querySelectorAll('.nm, .rr, p')) if (wide(e, c)) o.push(f.weapon + ': "' + e.textContent.slice(0, 40) + '" leaves the card');
          if (R.scrollHeight > R.clientHeight + 1 || g.bottom > innerHeight || g.top < k.bottom) o.push(f.weapon + ': the card needs ' + (R.scrollHeight - R.clientHeight) + ' px more, button at ' + [g.top, g.bottom].map(Math.round) + ' of ' + innerHeight);
          if (k.width < 250 || k.left < 0 || k.right > innerWidth) o.push(f.weapon + ': the card is ' + Math.round(k.width) + ' px wide'); $('gachaClose').click(); }
        return o; }, [WIDE]);
      for (const m of new Set(r)) fail(n + s.join('x') + ': ' + m); }
    await u.done(); }));
};

T.line = async () => {
  const S = [[320, 568], [360, 640], [390, 844], [430, 880], [640, 360], [844, 390], [820, 1180], [1180, 820], [1280, 800], [1920, 1080]], R = {};
  await Promise.all(LOOKS.map(async (th) => { const p = await open(mk({ theme: th, map: 'line' })); for (const s of S) { await p.setViewportSize({ width: s[0], height: s[1] }); await p.reload(); await ready(p);
    (R[s.join('x')] = R[s.join('x')] || {})[th || 'original'] = await p.evaluate(() => { NOVA.p5.force('line'); document.getElementById('playBtn').click(); NOVA.G.player.invuln = 1e9; NOVA.step(1 / 60, 30); const L = NOVA.p5.LN; return [L.rows, L.cols, L.low, L.y1, L.W].map(v => +(+v).toFixed(1)).join(' '); }); } await p.done(); }));
  for (const k in R) for (const th of SKINS) if (R[k][th] !== R[k].original) fail(k + ': the field in ' + th + ' is ' + R[k][th] + ', in the original ' + R[k].original);
};

T.words = async () => {
  await Promise.all(SKINS.map(async (th) => { const p = await open(mk({ theme: th, map: 'veil', maps: { frontier: { w: 40, c: 3 }, veil: { w: 25 } } }));
    const r = await p.evaluate(async () => { const N = NOVA, $ = (i) => document.getElementById(i), nap = (ms) => new Promise(q => setTimeout(q, ms || 60)), out = [], all = [];
      const read = (where) => { const w = document.createTreeWalker($('app'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const e = n.parentElement; if (!e || !e.getClientRects().length || /SCRIPT|STYLE|TITLE/i.test(e.tagName) || e.closest('.cs,[data-raw],#playBtn,.logo,.th-logo')) continue; const s = n.nodeValue.trim(); if (!s) continue; all.push(s); if (/undefined|NaN|\[object/.test(s)) out.push(where + ': "' + s.slice(0, 60) + '"');
        const m = s.replace(/\bNOVA SURVIVOR\b/g, '').match(/\b[A-Z]{4,}\b/g); if (m && m.some(q => !/^(NOVA|PLAY|[IVXLC]+)$/.test(q)) && !/^YOU FELL!$/.test(s) && !/PILOT-/.test(s)) out.push(where + ' shouts: "' + s.slice(0, 60) + '"'); } };
      read('menu'); for (const b of ['hangarBtn', 'goalsBtn', 'statsBtn', 'metaBtn', 'premiumBtn', 'settingsBtn', 'mapOpen', 'rungSetupBtn']) { $(b).click(); await nap(); if (b === 'goalsBtn') for (const t of document.querySelectorAll('#goals [data-tab]')) { t.click(); await nap(); read(b + ' ' + t.dataset.tab); } read(b); document.querySelectorAll('#app .screen').forEach(e => { if (e.id !== 'menu') e.classList.add('hidden'); }); }
      window.requestAnimationFrame = () => 0; $('playBtn').click(); const G = N.G; G.player.maxHp = G.player.hp = 1e6; N.step(1 / 60, 30); await nap(); read('run'); G.wave = 9; N.advanceWave(); N.step(1 / 60, 60); await nap(); read('boss'); const ban = $('waveBanner') ? $('waveBanner').innerText.replace(/\s+/g, ' ') : ''; G.enemies.length = 0; G.wave = 39; N.advanceWave(); N.step(1 / 60, 60); await nap(); read('finale');
      G.enemies.length = 0; $('pauseBtn').click(); await nap(); read('pause'); return { out: [...new Set(out)], all: all.length, ban, names: ['The Veil', 'Vanguard', 'Plasma Blaster'].filter(n => !all.some(s => s.indexOf(n) >= 0)) }; });
    if (r.all < 200) fail(th + ': only ' + r.all + ' texts read'); if (r.names.length) fail(th + ': names without their capitals: ' + r.names); if (!/Glow Shallows/.test(r.ban)) fail(th + ': the banner says "' + r.ban + '"'); for (const m of r.out) fail(th + ' ' + m); console.log('  ' + th + ': ' + r.all + ' texts read'); await p.done(); }));
};

T.inks = async () => {                                // (3.2: a forced red of the original on the flag of a red button; a yellow plus on a yellow disc)
  const css = fs.readFileSync(path.join(root, 'themes.css'), 'utf8'), PAL = [...new Set(css.replace(/url\("data:[^"]*"\)/g, '').match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\([\d\s.,]+\)/gi))];
  await Promise.all(SKINS.map(async (th) => { const p = await open(mk({ theme: th, crateKeys: 14, coins: 125000, unlockedWeapons: ['tempest', 'meteor'], ships: ['vanguard', 'reaper'], maps: { frontier: { w: 40, c: 4, open: 1 }, veil: { w: 25, open: 1 } } }));
    const r = await p.evaluate(async (PAL) => { const N = NOVA, $ = (i) => document.getElementById(i), q = (s) => document.querySelector(s), raf = window.requestAnimationFrame.bind(window), frame = () => new Promise(f => raf(f)), nap = async (ms) => { await new Promise(f => setTimeout(f, ms || 50)); await frame(); await frame(); await frame(); }, out = {}, been = []; let n = 0;   // frames: a page that fades in is not there before one is drawn
      const all = (s) => { const o = []; String(s).replace(/rgba?\(([^)]+)\)/g, (m, v) => { v = v.split(/[ ,/]+/).map(Number); if (v.length < 4) v.push(1); o.push(v); return m; }); return o; }, t = document.createElement('i'); t.style.setProperty('transition', 'none', 'important'); document.body.appendChild(t); const inks = PAL.map(c => { t.style.color = ''; t.style.color = c; return all(getComputedStyle(t).color)[0]; }).concat([[0, 0, 0, 1], [255, 255, 255, 1]]); t.remove();
      const known = (c) => c[3] < 0.04 || inks.some(k => Math.abs(k[0] - c[0]) + Math.abs(k[1] - c[1]) + Math.abs(k[2] - c[2]) < 14), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }, ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
      const seen = (e) => { const r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3) return false; for (let k = e; k && k !== document.body; k = k.parentElement) { const c = getComputedStyle(k); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.08) return false; } return true; };
      const ground = (e) => { for (let k = e; k; k = k.parentElement) { const c = getComputedStyle(k), a = all(c.backgroundColor)[0]; if (a && a[3] > 0.6) return a; if (c.backgroundImage !== 'none') return null; } return null; };
      const read = (where) => { been.push(where); const add = (what, e) => { const h = e.closest('[id]'), k = what + ' at ' + (h ? '#' + h.id + ' ' : '') + e.tagName.toLowerCase() + '.' + String(e.getAttribute('class') || '').replace(/ +/g, '.').slice(0, 40); if (!out[k]) out[k] = where; };
        for (const e of document.querySelectorAll('#app *')) { if (e.namespaceURI.indexOf('svg') >= 0 && e.tagName !== 'svg') continue; if (e.closest('.th-mp, .th-pic, #setTheme, .sw, .paint-row, .fl-pv') || !seen(e)) continue; n++; const c = getComputedStyle(e);   // left out: pictures, the three tiles, paints and cosmetics, which show their own colours
          if (e.tagName === 'svg') { if (!e.classList.contains('sic')) continue; const kids = [...e.querySelectorAll('*')].map(k => { const z = getComputedStyle(k); return { line: z.stroke === 'none' ? null : all(z.stroke)[0], fill: z.fill === 'none' ? null : all(z.fill)[0], area: k.hasAttribute('opacity') }; }), name = (e.getAttribute('class').match(/ic-[\w-]+/) || [''])[0], line = (kids.find(k => k.line) || {}).line || (kids.find(k => k.fill) || {}).fill, g = ground(e);
            for (const k of kids) for (const v of [k.line, k.fill]) if (v && !known(v)) add('icon ' + name + ' in ' + v.slice(0, 3), e); if (!line) continue; if (g && far(g, line) < 70 && ratio(g, line) < 1.6) add('icon ' + name + ' lost on its ground', e); if (!e.closest('.lvltag') && kids.some(k => !k.area) && kids.some(k => k.area && k.fill && k.fill[3] > 0.5 && far(k.fill, line) < 60)) add('icon ' + name + ' lost on its own fill', e); continue; }
          const says = [...e.childNodes].some(k => k.nodeType === 3 && k.textContent.trim()); if (says) { const f = all(c.color)[0], g = ground(e); if (!known(f)) add('text in ' + f, e); if (c.letterSpacing !== 'normal') add('letter spacing ' + c.letterSpacing, e); if (!/^"?(Protest Strike|Comic Neue|Grenze)/.test(c.fontFamily)) add('font ' + c.fontFamily.slice(0, 20), e); if (g && f[3] > 0.3 && !e.classList.contains('th-ink') && ratio(f, g) < 3.5) add('text ' + ratio(f, g).toFixed(1) + ' against its ground', e); }
          for (const v of all(c.backgroundColor)) if (!known(v)) add('area in ' + v, e); if (c.backgroundImage !== 'none' && c.backgroundImage.indexOf('url') < 0) for (const v of all(c.backgroundImage)) if (!known(v)) add('gradient in ' + v, e); if (c.boxShadow !== 'none') for (const v of all(c.boxShadow)) if (!known(v)) add('shadow in ' + v, e); for (const s of ['Top', 'Bottom', 'Left', 'Right']) if (parseFloat(c['border' + s + 'Width']) > 0 && c['border' + s + 'Style'] !== 'none') for (const v of all(c['border' + s + 'Color'])) if (!known(v)) add('border in ' + v, e); } };
      const hide = () => document.querySelectorAll('#app .screen').forEach(e => { if (e.id !== 'menu') e.classList.add('hidden'); }), go = async (where, scr, i) => { const e = i[0] === '#' ? q(i) : $(i); if (!e) { out[where + ': ' + i + ' is not there'] = 'the walk'; return; } e.click(); const end = Date.now() + 5000; while (Date.now() < end && !($(scr) && !$(scr).classList.contains('hidden') && $(scr).getBoundingClientRect().width > 0)) await nap(20); await nap(); if ($(scr).classList.contains('hidden')) out[where + ': #' + scr + ' did not open'] = 'the walk'; read(where); };
      read('menu'); await go('hangar', 'hangar', 'hangarBtn'); await go('log', 'flightLog', '#p4LogPanel button'); hide(); await go('missions', 'goals', 'goalsBtn'); for (const b of document.querySelectorAll('#goals [data-tab]')) { b.click(); await nap(); read('missions ' + b.dataset.tab); } hide(); await go('loadout', 'stats', 'statsBtn'); await go('abilities', 'abilPick', '#abilSlots button:not(:disabled)'); hide(); await go('upgrades', 'metashop', 'metaBtn'); await go('respec', 'metashop', 'respecBtn'); hide(); await go('store', 'premiumshop', 'premiumBtn'); await go('ten crates', 'gachaResult', 'pull10'); await nap(300); read('ten crates'); hide(); await go('settings', 'settings', 'settingsBtn'); await go('data', 'p4Data', 'setData'); hide(); await go('maps', 'mapsSheet', 'mapOpen'); hide(); await go('setup', 'runSetup', 'rungSetupBtn'); hide();
      window.requestAnimationFrame = () => 0; $('playBtn').click(); const G = N.G, P = G.player, up = () => { P.hp = P.maxHp; P.invuln = 9; }; for (let i = 0; i < 40; i++) { up(); N.step(1 / 60, 1); } await nap(); read('run'); await go('wide view', 'hud', 'viewBtn'); await go('pause', 'pause', 'pauseBtn'); await go('build', 'buildView', 'pauseBuildBtn'); await go('combos', 'buildView', 'bvTabCombos'); hide(); G.state = 'pause'; $('pause').classList.remove('hidden'); await go('run stats', 'stats', 'pauseStatsBtn'); hide(); G.state = 'play'; $('hud').classList.remove('hidden');
      G.gems.push({ x: P.x, y: P.y, vx: 0, vy: 0, xp: P.xpNext * 1.2, r: 5 }); for (let i = 0; i < 90 && G.state !== 'levelup'; i++) { up(); N.step(1 / 60, 1); } await nap(); if (G.state !== 'levelup') out['no level-up came'] = 'the walk'; read('level-up'); await go('banish', 'levelup', 'banishBtn'); hide(); G.state = 'play'; N.p2.openCache('S'); await nap(300); read('cache'); hide(); G.state = 'play'; $('hud').classList.remove('hidden'); N.announceWave(20, true); await nap(); read('boss banner');
      P.shield = 0; for (let i = 0; i < 40 && G.state === 'play'; i++) { P.invuln = 0; P.shield = 0; P.hp = 1; N.hurtPlayer(9999); } await nap(1300); if ($('gameover').classList.contains('hidden')) out['no results came'] = 'the walk'; read('results'); return { n, been: been.length, out: Object.keys(out).map(k => out[k] + ': ' + k) }; }, PAL);
    if (r.n < 2500 || r.been < 25) fail(th + ': only ' + r.n + ' parts on ' + r.been + ' screens looked at'); for (const m of r.out.slice(0, 12)) fail(th + ' ' + m); console.log('  ' + th + ': ' + r.n + ' parts on ' + r.been + ' screens'); await p.done(); }));
};

T.calm = async () => {
  await Promise.all(SKINS.map(async (th) => { for (const how of ['system', 'setting']) { const p = await open(mk({ theme: th, settings: how === 'setting' ? { reducedFx: 1 } : { reducedFx: 0 } }), { move: how === 'setting' }), tag = th + ' (' + how + '): ', live = () => p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest('#app') && (a.effect.getComputedTiming().iterations === Infinity || a.effect.getComputedTiming().duration > 400)).map(a => (a.animationName || 'transition') + ' on ' + (a.effect.target.id || a.effect.target.className.baseVal || a.effect.target.className)));
    for (const b of ['hangarBtn', 'goalsBtn', 'settingsBtn']) { await press(p, '#' + b); if (await p.evaluate(() => !!document.querySelector('.th-ov'))) fail(tag + b + ' brings a picture'); await p.waitForTimeout(60); const L = await live(); if (L.length) fail(tag + 'after ' + b + ' these move: ' + [...new Set(L)].slice(0, 4).join(', ')); await p.evaluate(() => document.querySelector('#app .screen:not(.hidden):not(#menu):not(#hud) .th-back').click()); }
    await p.done(); } }));
};

T.frames = async () => {                              // on a busy phone the frame after a tap can carry a time from before it (3.2: a ring of negative size froze the picture for good)
  const init = () => { const raf = window.requestAnimationFrame.bind(window); window.__back = 0; window.requestAnimationFrame = (f) => (f.name === 'frame' ? raf((t) => { const s = window.__back, G = window.NOVA && NOVA.G, a = G ? G.time : 0; window.__back = 0; try { f(t - s); } finally { if (s && G) window.__step = G.time - a; } }) : raf(f)); };
  await Promise.all(LOOKS.map(async (th) => { const name = th || 'original', p = await open(mk({ theme: th }), { move: 1, init }), run = () => p.evaluate(async () => { const G = NOVA.G; if (G.state !== 'play') return 'play stopped: ' + G.state; const a = G.time; for (let i = 0; i < 100 && !(G.time > a + 0.05); i++) await new Promise(f => setTimeout(f, 20)); return G.time > a + 0.05 ? '' : 'the picture is frozen'; });
    const r = await p.evaluate(async () => { const G = NOVA.G, nap = (ms) => new Promise(f => setTimeout(f, ms)), out = []; document.getElementById('playBtn').click(); await nap(300); let n = 0;
      for (const back of [40, 90, 250, 4000]) { const F = window.FX, P = G.player, x = P.x, y = P.y; P.hp = P.maxHp = 1e9; if (G.state !== 'play') { out.push('harness: the state is ' + G.state); break; }
        F.levelUp(x, y); F.shockwave(x, y, 160, '#8fe9ff'); F.implode(x, y - 80, 150, '#b56bff'); F.heal(x, y); F.sparkle(x + 30, y, '#ffffff'); F.hit(x + 40, y, '#ffffff', 0); F.muzzle(x, y - 20, 0); F.coinPop(x - 30, y); F.gemPop(x - 40, y); for (const s of [0.6, 1, 2, 4]) F.explosion(x + 50 * s, y + 60, '#ff8a5b', s); for (const k of ['sparks', 'rings', 'shards', 'halo']) if (F.killFx) F.killFx(k, x, y - 120, 1.4);
        window.__step = null; window.__back = back; for (let i = 0; i < 100 && window.__step === null; i++) await nap(15); if (window.__step === null) { out.push('harness: no frame came'); break; } if (window.__step < 0) out.push('a frame ' + back + ' ms too old turned the run back by ' + (-window.__step).toFixed(3) + ' s'); n++; await nap(60); }
      return { n, out }; });
    r.out.forEach(m => fail(name + ': ' + m)); if (r.n < 4) fail(name + ': only ' + r.n + ' of 4 old frames'); let e = await run(); if (e) fail(name + ', after old frames: ' + e);
    await p.evaluate(() => { const F = window.FX, d = F.draw; F.draw = function () { F.draw = d; throw new Error('planted ' + NOVA.theme.get()); }; }); await p.waitForTimeout(150); const i = bad.findIndex(m => m.startsWith('page error: planted ' + th + '') && (th || !/planted (comic|tarot)/.test(m))); if (i < 0) fail(name + ': harness: the planted error did not happen'); else bad.splice(i, 1);
    e = await run(); if (e) fail(name + ', after one drawing error: ' + e);
    for (const s of [[1, 1], [40, 40], [900, 30], [30, 900]]) { await size(p, s); await p.waitForTimeout(80); } await size(p, [390, 844]); e = await run(); if (e) fail(name + ', after tiny windows: ' + e); await p.done(); }));
};

T.memory = async () => {                              // a blend from one sector to the next has inks of its own; its pictures must not pile up (3.2: 190 MB on a phone)
  await Promise.all(SKINS.map(async (th) => { const p = await open(mk({ theme: th })), r = await p.evaluate(() => {
    const make = document.createElement.bind(document), all = [], out = []; document.createElement = (t) => { const e = make(t); if (/^canvas$/i.test(t)) all.push(e); return e; };
    const c = make('canvas'), g = c.getContext('2d'); c.width = 824; c.height = 1830; g.scale(2, 2); let t = 0;
    for (let lap = 0; lap < 2; lap++) {
      for (const m of [0, 1]) { Space.setMap(m); for (let s = 0; s < 6; s++) for (let i = 0; i < 24; i++) { t += 0.05; Space.drawPlay(g, 412, 915, 1000 + t * 40, 500 + t * 30, t, s); } }
      const big = all.filter(e => e.width > 128); out.push([big.length, Math.round(big.reduce((a, e) => a + e.width * e.height * 4, 0) / 1048576)]);
    } return out; });
    if (!r[0][0]) fail(th + ': no large picture was counted'); if (r[1][0] !== r[0][0]) fail(th + ': the second round made ' + (r[1][0] - r[0][0]) + ' new large pictures'); if (r[1][1] > 20) fail(th + ': the backdrops keep ' + r[1][1] + ' MB');
    await p.done(); }));
};

T.css = async () => {
  const file = path.join(root, 'themes.css'), css = fs.readFileSync(file, 'utf8'), bare = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("data:[^"]*"\)/g, 'url()'), p = await open(mk({}));
  for (const [k, re] of Object.entries({ 'inset:': /\binset\s*:/, 'aspect-ratio': /aspect-ratio/, ':is()': /:is\(/, ':where()': /:where\(/, ':has()': /:has\(/, 'color-mix': /color-mix/, 'dvh/svh': /\d(dvh|svh|lvh)\b/, 'single transforms': /[;{]\s*(scale|rotate|translate)\s*:/, '@layer/@container': /@layer|@container/, 'overflow: clip': /overflow\s*:\s*clip/ })) if (re.test(bare)) fail('themes.css uses ' + k);
  for (const m of bare.match(/[^{}]+(?=\{)/g) || []) if (/:focus-visible/.test(m) && m.split(',').some(s => !/:focus-visible/.test(s))) fail('a list mixes :focus-visible with others (Safari 14 drops the rule): ' + m.trim().slice(0, 80));
  for (const m of bare.match(/:not\([^)]*\)/g) || []) if (/[\s,>]/.test(m.slice(5, -1).trim())) fail('a :not() with a complex list: ' + m);
  const r = await p.evaluate((css) => { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); const out = new Set(); let n = 0; const split = (t) => { const o = []; let d = 0, s = ''; for (const c of t) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) { o.push(s.trim()); s = ''; } else s += c; } o.push(s.trim()); return o; };
    const walk = (L) => { for (const r of L) { if (r.type === 7) continue; if (r.cssRules && !r.selectorText) { walk(r.cssRules); continue; } if (r.selectorText) for (const s of split(r.selectorText)) { n++; if (!/(^|\s|html|:root)\.(th|comic|tarot)(?![\w-])/.test(s) && !/\.(th-ov|tv-|thm|set-theme)/.test(s)) out.add(s); } } }; walk(st.sheet.cssRules); st.remove(); return { n, out: [...out] }; }, css);
  if (r.n < 1000) fail('only ' + r.n + ' selectors read'); for (const s of r.out) fail('a rule outside the looks: ' + s);
  for (const f of ['Protest Strike', 'Comic Neue', 'Grenze Gotisch', 'Grenze']) if (!(await p.evaluate(async (f) => { const L = await document.fonts.load('20px "' + f + '"', 'Nova 40'); return L.length > 0 && L.every(x => x.status === 'loaded'); }, f))) fail('the font ' + f + ' does not load'); await p.done();
};

(async () => {
  browser = await chromium.launch(); let red = 0;
  for (const k of only || Object.keys(T)) { if (!T[k]) { console.log('no part ' + k); red++; continue; } bad.length = 0; const t0 = Date.now(); try { await T[k](); } catch (e) { fail('stopped: ' + e.message.split('\n')[0]); } console.log((bad.length ? 'FAIL ' : 'PASS ') + k + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)'); for (const m of [...new Set(bad)].slice(0, 30)) console.log('  ' + m); red += bad.length ? 1 : 0; }
  await browser.close(); console.log(red ? red + ' part(s) failed' : 'themes: all parts passed'); process.exit(red ? 1 : 0);
})();
