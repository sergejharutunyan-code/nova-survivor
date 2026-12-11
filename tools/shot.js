#!/usr/bin/env node
// Screenshot smoke test for NOVA SURVIVOR (dev tool, not shipped to players).
//
//   node tools/shot.js [gameRoot] [outDir] [phone|phone360|desktop]
//
// Loads <gameRoot>/index.html over file:// in headless Chromium (Playwright) and saves:
//   <mode>-1-menu.png  <mode>-2-hangar.png  <mode>-3-upgrades.png  <mode>-4-play-early.png
//   <mode>-5-play-late.png  <mode>-6-premium.png
// plus <outDir>/<mode>-summary.json = { mode, errors[], summary{ state, wave, enemies, level, weapons }, p3 }.
// Phase 3 · A screens (spec 9.7) on a fixture save with the ladder open: <mode>-p3-1-menu … p3-9-results, and the
// layout checks (no horizontal scroll, buttons >= 32 px, text >= 9 px, PLAY above the fold, the 5x10 grid in 328 px
// at 360 px, the 4-card hand and #luActions inside the viewport at 360x640). phone = 430x880, phone360 = 360x640.
// Exit code 1 if any console or page error was captured or a Phase 3 layout check failed.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const outDir = path.resolve(process.argv[3] || path.join(__dirname, 'shots'));
const mode = process.argv[4] === 'desktop' ? 'desktop' : process.argv[4] === 'phone360' ? 'phone360' : 'phone';
const VIEW = mode === 'desktop' ? { width: 1280, height: 800, deviceScaleFactor: 1 }
  : mode === 'phone360' ? { width: 360, height: 640, deviceScaleFactor: 1 } : { width: 430, height: 880, deviceScaleFactor: 1 };

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: VIEW.deviceScaleFactor, hasTouch: mode !== 'desktop' });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = n => page.screenshot({ path: path.join(outDir, `${mode}-${n}.png`) });
  const closeOverlays = () => page.evaluate(() => {
    document.querySelectorAll('[data-close]').forEach(b => {
      const el = document.getElementById(b.dataset.close);
      if (el && !el.classList.contains('hidden')) b.click();
    });
  });

  await page.goto('file://' + path.join(root, 'index.html'));
  await page.waitForTimeout(2500);
  await closeOverlays(); await page.waitForTimeout(300);
  await shot('1-menu');

  for (const [btn, name] of [['#hangarBtn', '2-hangar'], ['#metaBtn', '3-upgrades'], ['#premiumBtn', '6-premium']]) {
    await page.click(btn).catch(() => {});
    await page.waitForTimeout(600);
    await shot(name);
    await closeOverlays(); await page.waitForTimeout(300);
  }

  await page.click('#playBtn').catch(() => {});
  await page.waitForTimeout(800);
  await page.evaluate(() => { if (window.NOVA && NOVA.G.player) { NOVA.G.player.invuln = 1e9; NOVA.step(0.016, 120); } });
  await page.waitForTimeout(400);
  await shot('4-play-early');

  await page.evaluate(() => {
    if (!window.NOVA || !NOVA.G.player) return;
    let guard = 0;
    while (NOVA.G.wave < 14 && guard++ < 60) {
      for (const e of NOVA.G.enemies) if (e.boss || e.ultra) e.hp = -1;
      NOVA.advanceWave(); NOVA.step(0.016, 3);
    }
    NOVA.G.player.xp = 0;
    for (let i = 0; i < 12; i++) NOVA.step(0.016, 20);
  });
  await page.waitForTimeout(500);
  await shot('5-play-late');

  const summary = await page.evaluate(() => {
    const G = window.NOVA && NOVA.G;
    if (!G) return null;
    return { state: G.state, wave: G.wave, enemies: G.enemies.length, level: G.player ? G.player.level : null,
             weapons: G.player ? (G.player.weapons || []).map(w => (w.key || w.id) + ':' + w.level) : [] };
  });
  const p3 = await phase3Shots(browser, errors).catch(e => ({ fail: ['phase3Shots: ' + (e && e.message || e)] }));
  fs.writeFileSync(path.join(outDir, `${mode}-summary.json`), JSON.stringify({ mode, errors, summary, p3 }, null, 2));
  console.log(JSON.stringify({ mode, errors: errors.length, summary, p3fail: p3.fail }));
  await browser.close();
  process.exit(errors.length || (p3.fail && p3.fail.length) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

// ---- Phase 3 · A screens + layout checks (spec 9.7) on a fixture save: ladder open, three ships cleared, wave skip owned
function p3Fixture() {
  const today = new Date(); const d = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  const z = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  return { saveVer: 2, coins: 12400, gems: 85, crateKeys: 4, muted: 1,
    meta: { might: 15, vitality: 15, swift: 15, greed: 15, magnet: 15, haste: 15 },
    ships: ['vanguard', 'reaper', 'bastion', 'sovereign'], ship: 'vanguard', maxWave: 40, skipMax: 21, startWave: 11, skipOn: true,
    lifeStats: { kills: 52000, coins: 91000, bosses: 64, runs: 41, bestTime: 900, bestLevel: 52, bestWeapons: 6, bestWave: 40, totalXp: 0, wavesPlayed: 0 },
    login: { last: d, streak: 3 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 },
    exp: { clears: 9, cleanClears: 2, firstClear: 1, bestTime: 812, endlessBest: 0,
           ship: { vanguard: { clears: 5, best: 812 }, bastion: { clears: 3, best: 860 }, reaper: { clears: 1, best: 905 } } },
    ladder: { vanguard: { c: [5, 3, 2, 0, 0, 0, 0, 0, 0, 0, 0], p: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
              bastion: { c: [3, 2, 1, 1, 1, 0, 0, 0, 0, 0, 0], p: z() }, reaper: { c: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], p: z() } },
    rungSel: { vanguard: 3, bastion: 2 }, skipV: 2 };
}
async function phase3Shots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p3): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p3): ' + m.text()); });
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && !sessionStorage.getItem('p3fix')) {
    localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); sessionStorage.setItem('p3fix', '1'); } } catch (_) {} }, JSON.stringify(p3Fixture()));
  const fail = [], shotsTaken = [];
  const shot = async (n) => { await page.screenshot({ path: path.join(outDir, `${mode}-p3-${n}.png`) }); shotsTaken.push(n); };
  const boot = async () => { await page.goto('about:blank'); await page.goto('file://' + path.join(root, 'index.html') + '#seed=5'); await page.waitForTimeout(1900);
    await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); }));
    await page.waitForTimeout(250); };
  const check = async (name) => {           // 9.7 layout checks on the visible screen
    const r = await page.evaluate(() => {
      const out = [], vis = (el) => { const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden') return false; const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight * 3; };
      const se = document.scrollingElement; if (se.scrollWidth > innerWidth) out.push('page scrollWidth ' + se.scrollWidth);
      document.querySelectorAll('.screen:not(.hidden)').forEach(sc => { if (sc.scrollWidth > sc.clientWidth + 1) out.push('#' + sc.id + ' scrollWidth ' + sc.scrollWidth + '>' + sc.clientWidth); });
      document.querySelectorAll('button').forEach(b => { if (!vis(b) || b.closest('.hidden')) return; const h = b.getBoundingClientRect().height; if (h < 31.5) out.push('button ' + (b.id || b.className || b.textContent.trim().slice(0, 18)) + ' h=' + h.toFixed(1)); });
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(), k = 0; n && k < 4000; n = walker.nextNode(), k++) {
        if (!n.nodeValue.trim()) continue; const el = n.parentElement; if (!el || el.closest('.hidden') || !vis(el)) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 8.95) out.push('text ' + fs + 'px "' + n.nodeValue.trim().slice(0, 16) + '"');
      }
      return out;
    });
    for (const x of r.slice(0, 12)) fail.push(name + ': ' + x);
  };
  await boot();
  await shot('1-menu'); await check('menu');
  const fold = await page.evaluate(() => { const b = document.getElementById('playBtn').getBoundingClientRect(), r = document.getElementById('rungSelect');
    return { play: b.bottom, h: innerHeight, rung: !!r && !r.classList.contains('hidden') }; });
  if (fold.play > fold.h) fail.push('menu: PLAY below the fold (' + fold.play + ' > ' + fold.h + ')');
  if (!fold.rung) fail.push('menu: #rungSelect hidden with the ladder open');
  await page.click('#rungSetupBtn'); await page.waitForTimeout(350); await shot('2-runsetup'); await check('runsetup');
  await page.click('#runSetup [data-close]'); await page.click('#statsBtn'); await page.waitForTimeout(350);
  await page.evaluate(() => { const g = document.getElementById('ladderHead'); if (g) g.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(200);
  await shot('3-loadout-grid'); await check('loadout');
  const gw = await page.evaluate(() => Math.max(...[...document.querySelectorAll('#ladderGrid .lg-row')].map(r => r.scrollWidth)));
  if (VIEW.width <= 360 && gw > 328) fail.push('grid ' + gw + ' px > 328');
  await page.click('#stats [data-close]'); await page.click('#hangarBtn'); await page.waitForTimeout(400); await shot('4-hangar'); await check('hangar');
  // a rung-5 run (forced) on the HUD
  await page.click('#hangar [data-close]'); await page.waitForTimeout(150);
  await page.evaluate(() => { NOVA.save.skipOn = false; NOVA.p3.setRung(5, true); document.getElementById('playBtn').click(); NOVA.G.player.invuln = 1e9; NOVA.step(1 / 60, 600); });
  await page.waitForTimeout(300); await shot('5-hud-r5'); await check('hud');
  // level-up hands: 4 cards (Sovereign, rung 0) and 2 cards (Vanguard, rung 7)
  for (const [ship, rung, n] of [['sovereign', 0, 4], ['vanguard', 7, 2]]) {
    await boot();
    await page.evaluate(({ ship, rung }) => { NOVA.save.ship = ship; NOVA.save.skipOn = false; NOVA.p3.setRung(rung, true); document.getElementById('playBtn').click();
      const p = NOVA.G.player; p.invuln = 1e9; NOVA.G.gems.push({ x: p.x, y: p.y, vx: 0, vy: 0, xp: p.xpNext * 1.2, r: 5 });   // one level's worth of XP
      for (let i = 0; i < 30 && NOVA.G.state !== 'levelup'; i++) NOVA.step(1 / 60, 1); }, { ship, rung });
    await page.waitForTimeout(400); await shot((n === 4 ? '6' : '7') + '-levelup-' + n); await check('levelup' + n);
    const fit = await page.evaluate(() => { const c = [...document.querySelectorAll('#cards .card')], a = document.getElementById('luActions').getBoundingClientRect();
      return { n: c.length, cards: Math.max(...c.map(x => x.getBoundingClientRect().bottom)), acts: a.bottom, h: innerHeight, sh: document.getElementById('levelup').scrollHeight }; });
    if (fit.n !== n) fail.push('levelup: ' + fit.n + ' cards, expected ' + n);
    if (VIEW.width <= 360 && n === 4 && (fit.cards > fit.h || fit.acts > fit.h || fit.sh > fit.h + 1)) fail.push('levelup4 overflow: cards ' + fit.cards + ' actions ' + fit.acts + ' scroll ' + fit.sh + ' > ' + fit.h);
  }
  // victory at rung 3 (first clear: key, Ember paint, Threat 4 unlocked) in a pure run, then the results card
  await boot();
  await page.evaluate(() => { NOVA.p3.setRung(null, true); NOVA.p3.setMeta(false); NOVA.save.ship = 'vanguard'; NOVA.save.skipOn = false; document.getElementById('playBtn').click();
    const G = NOVA.G; G.player.invuln = 1e9; G.wave = 39; G.waveT = 0; NOVA.advanceWave(); for (const e of G.enemies.slice()) if (e.boss && !e.dead) NOVA.killEnemy(e); NOVA.step(1 / 60, 2); NOVA.expShowVictory(); });
  await page.waitForTimeout(500); await shot('8-victory'); await check('victory');
  const vt = await page.evaluate(() => document.getElementById('vRewards').textContent);
  for (const want of ['FIRST THREAT 3 CLEAR', 'Paint unlocked', 'Threat 4 unlocked', 'Pure clear']) if (!vt.includes(want)) fail.push('victory: missing "' + want + '"');
  await page.evaluate(() => NOVA.expeditionExtract()); await page.waitForTimeout(400); await shot('9-results'); await check('results');
  const gr = await page.evaluate(() => document.getElementById('goRung').textContent);
  if (!/THREAT 3/.test(gr)) fail.push('results: #goRung "' + gr + '"');
  await page.close();
  return { shots: shotsTaken, fail };
}
