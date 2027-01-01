// Release 2.5: the Normal / Wide view.  node tools/bot/view.js [--root DIR] [--file nova-survivor.html]
// At four screen sizes: the button and the Z key switch the view, the choice survives a reload, the attack ring fits the screen in Wide at
// every range, hostiles enter from beyond the edge and reach the normal ring about as fast, Annihilation hits what is on the screen, and
// nothing in the HUD overlaps.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + path.join(path.resolve(args.root || path.join(__dirname, '..', '..')), args.file || 'index.html');
const D = new Date(), TODAY = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');   // claimed today: no daily popup over the HUD
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, guide: { n40: 1 }, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, skipV: 3, lifeStats: { runs: 9, kills: 900, bosses: 9, bestWave: 30 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 } };
const SIZES = [[390, 844], [360, 640], [640, 360], [1280, 800]];
async function one(browser, [w, h]) {
  const bad = [], f = (m) => bad.push(`${w}×${h} ${m}`); let cx, page;
  const boot = async (store) => {                  // a fresh tab on the given storage (headless Chromium can lose it on a file:// reload)
    if (cx) await cx.close();
    cx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 }); page = await cx.newPage();
    page.on('pageerror', e => f(e.message)); page.on('console', m => { if (m.type() === 'error') f(m.text()); });
    await page.addInitScript((s) => { try { localStorage.clear(); for (const k in s) localStorage.setItem(k, s[k]); } catch (_) {} }, store);
    await page.goto(url); await page.waitForFunction(() => window.NOVA && NOVA.p4 && !document.getElementById('splash'), null, { timeout: 20000 }); await page.waitForTimeout(400);
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; NOVA.G.state = 'menu'; document.getElementById('playBtn').click(); NOVA.G.player.invuln = 1e9; NOVA.step(1 / 60, 5); }); };
  await boot({ nova_survivor_save_v2: JSON.stringify(SAVE) });
  const st = () => page.evaluate(() => { const b = document.getElementById('viewBtn'); return { view: NOVA.save.view, on: b.classList.contains('on'), label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'), stored: JSON.parse(localStorage.getItem('nova_survivor_save_v2')).view }; });
  let s = await st(); if (s.view || s.on || s.label !== 'Wide view' || s.pressed !== 'false') f('starts as ' + JSON.stringify(s));
  if (w < 900) await page.tap('#viewBtn'); else await page.click('#viewBtn');
  s = await st(); if (s.view !== 1 || !s.on || s.label !== 'Normal view' || s.pressed !== 'true' || s.stored !== 1) f('after the button ' + JSON.stringify(s));
  await page.keyboard.press('z'); s = await st(); if (s.view !== 0 || s.on) f('after Z ' + JSON.stringify(s));
  await page.keyboard.press('Control+z'); s = await st(); if (s.view !== 0) f('Ctrl+Z switched the view');
  await page.keyboard.press('Z'); s = await st(); if (s.view !== 1) f('after a second Z ' + JSON.stringify(s));
  const hud = await page.evaluate(() => { const R = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { id, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const chips = [...document.querySelectorAll('#hud *')].filter(e => e.id && !['viewBtn', 'speedBtn', 'pauseBtn', 'hud'].includes(e.id) && getComputedStyle(e).display !== 'none' && !e.contains(document.getElementById('viewBtn')) && e.getBoundingClientRect().width > 0 && !/banner/i.test(e.id) && getComputedStyle(e).position !== 'fixed').map(e => R(e.id));
    return { b: ['pauseBtn', 'speedBtn', 'viewBtn'].map(R), chips, W: innerWidth, H: innerHeight }; });
  const V = hud.b[2], hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  if (V.w < 40 || V.h < 40 || V.r > hud.W || V.b > hud.H) f('the button is ' + JSON.stringify(V));
  for (const o of hud.b.slice(0, 2).concat(hud.chips)) if (hit(V, o)) f('the button overlaps #' + o.id);
  await boot(await page.evaluate(() => Object.assign({}, localStorage))); s = await st(); if (s.view !== 1 || !s.on) f('after a restart ' + JSON.stringify(s));
  const r = await page.evaluate(() => {
    const N = NOVA, G = N.G, p = G.player, W = innerWidth, H = innerHeight, out = { ring: [], spawn: [], reach: {}, ann: null };
    for (const rm of [1, 1.15, 1.32, 1.6, 2.2]) { p.rangeMult = rm; for (const v of [0, 1]) { N.save.view = v; G.enemies = []; for (let i = 0; i < 180; i++) { G.state = 'play'; N.step(1 / 60, 1); }
      out.ring.push([rm, v, +G.zoom.toFixed(4), Math.round(N.firingRange(p) * G.zoom), Math.min(W, H) / 2]);
      let inside = 0; for (let i = 0; i < 60; i++) { const e = N.spawnEnemy(5, 'grunt'); if (N.inView(e, 0)) inside++; } out.spawn.push(inside); } }
    // the time a grunt needs from its spawn to the player's reach, both views
    p.rangeMult = 1; p.weapons = [];
    for (const v of [0, 1]) { N.save.view = v; for (let i = 0; i < 180; i++) N.step(1 / 60, 1); const T = [];
      for (let k = 0; k < 12; k++) { G.enemies = []; G.state = 'play'; const e = N.spawnEnemy(1, 'grunt'); e.spd = 62; e.hp = e.maxHp = 1e9; e.x = p.x + N.spawnRange(); e.y = p.y; let t = 0;
        while (Math.hypot(e.x - p.x, e.y - p.y) > 260 && t < 40) { G.waveT = 0; N.step(1 / 60, 1); t += 1 / 60; } T.push(t); } out.reach[v] = +(T.reduce((a, x) => a + x, 0) / T.length).toFixed(2); }
    // one the pilot leaves behind moves at its own speed in both views, and is moved ahead at the same distance (not while it can be seen)
    out.left = []; for (const v of [0, 1]) { N.save.view = v; for (let i = 0; i < 180; i++) N.step(1 / 60, 1); G.enemies = []; const e = N.spawnEnemy(1, 'grunt'); e.spd = 62; e.hp = e.maxHp = 1e9; e.inb = 0; e.x = p.x + 1.3 * N.spawnRange() * N.viewK(); e.y = p.y; const x0 = e.x;
      G.relocT = 9; for (let i = 0; i < 60; i++) { G.state = 'play'; N.step(1 / 60, 1); } out.left.push(Math.round(x0 - e.x)); }
    out.reloc = []; for (const v of [0, 1]) { N.save.view = v; for (let i = 0; i < 180; i++) N.step(1 / 60, 1); const R0 = N.spawnRange() * N.viewK(), far = 1.6 * Math.hypot(W, H) / N.zoomNormal(p); let hit = 0; void R0;
      for (const k of [0.9, 1.1]) { G.enemies = []; const e = N.spawnEnemy(1, 'grunt'); e.x = p.x + k * far; e.y = p.y; e.inb = 0; G.relocT = 0; const x = e.x; G.state = 'play'; N.step(1 / 60, 1); if (Math.abs(e.x - x) > 40) hit += k > 1 ? 1 : 10; } out.reloc.push(hit); }
    // Annihilation: every enemy on the screen, none far outside it
    N.save.view = 1; for (let i = 0; i < 180; i++) N.step(1 / 60, 1); G.enemies = []; const z = G.zoom, on = [], off = [];
    for (const [fx, fy] of [[0.45, 0], [-0.45, 0.3], [0, 0.46], [0.3, -0.45]]) { const e = N.spawnEnemy(5, 'grunt'); e.x = p.x + fx * W / z; e.y = p.y + fy * H / z; e.hp = e.maxHp = 1e6; on.push(e); }
    for (const [fx, fy] of [[1.2, 0], [0, 1.4]]) { const e = N.spawnEnemy(5, 'grunt'); e.x = p.x + fx * W / z; e.y = p.y + fy * H / z; e.hp = e.maxHp = 1e6; off.push(e); }
    p.abil = [{ key: 'annihilate', abil: 5, level: 3, _cd: 0 }]; G.state = 'play'; N.step(1 / 60, 1); out.ann = [on.every(e => e.hp < e.maxHp), off.every(e => e.hp === e.maxHp)];
    return out; });
  for (const [rm, v, z, ring, half] of r.ring) { if (v === 1 && ring > half) f(`range ×${rm}: the ring (${ring} px) leaves the screen (${half})`); if (v === 0 && Math.abs(z - Math.max(0.8, Math.min(1, 1 - (rm - 1) * 0.12))) > 0.003) f(`range ×${rm}: the normal zoom is ${z}`); }
  for (let i = 0; i < r.ring.length; i += 2) if (r.ring[i + 1][2] > r.ring[i][2] * 0.76) f('Wide is not wider at range ×' + r.ring[i][0] + ': ' + r.ring[i][2] + ' → ' + r.ring[i + 1][2]);
  if (r.spawn.some(n => n > 0)) f('hostiles appear on the screen: ' + r.spawn);
  if (r.reach[1] > r.reach[0] + 1.6 || r.reach[1] < r.reach[0] - 0.3) f('a grunt needs ' + r.reach[0] + ' s in Normal, ' + r.reach[1] + ' s in Wide');
  if (Math.abs(r.left[0] - r.left[1]) > 3) f('one left behind covers ' + r.left[0] + ' px a second in Normal, ' + r.left[1] + ' in Wide');
  if (r.reloc[0] !== 1 || r.reloc[1] !== 1) f('stragglers move ahead at another distance: ' + r.reloc);
  if (!r.ann[0] || !r.ann[1]) f('Annihilation ' + JSON.stringify(r.ann));
  await cx.close();
  return { bad, note: `${w}×${h} zoom ${r.ring[0][2]} → ${r.ring[1][2]} (×2.2 range ${r.ring[9][2]}), a grunt arrives after ${r.reach[0]} / ${r.reach[1]} s` };
}
(async () => {
  const browser = await chromium.launch(); const R = await Promise.all(SIZES.map(s => one(browser, s).catch(e => ({ bad: [s.join('×') + ' ' + e.message.split('\n')[0]], note: '' }))));
  for (const r of R) console.log((r.bad.length ? 'FAIL ' : 'PASS ') + 'view ' + r.note + (r.bad.length ? '\n  ' + r.bad.join('\n  ') : ''));
  await browser.close(); process.exit(R.some(r => r.bad.length) ? 1 : 0);
})();
