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
// Phase 3 · B screens (<mode>-p3b-1-board … p3b-6-hangar-paints): Missions → Board, Upgrades (respec, Charge Rack, special-weapon
// variants), the armed respec, and the Hangar paint rows, with the same layout checks.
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
  const p3b = await phase3BShots(browser, errors).catch(e => ({ fail: ['phase3BShots: ' + (e && e.message || e)] }));   // Phase 3 · B screens
  p3.fail = (p3.fail || []).concat(p3b.fail || []); p3.shotsB = p3b.shots;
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
// 9.7 layout checks on the visible screen: no horizontal scroll, buttons >= 32 px, text >= 9 px
async function layoutCheck(page, fail, name) {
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
  const check = (name) => layoutCheck(page, fail, name);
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
  const va = await page.evaluate(() => { const b = (id) => document.getElementById(id).getBoundingClientRect();   // both actions on screen, no scrolling
    return { extract: [Math.round(b('vExtract').top), Math.round(b('vExtract').bottom)], endless: [Math.round(b('vEndless').top), Math.round(b('vEndless').bottom)], h: innerHeight }; });
  if (va.extract[0] < 0 || va.extract[1] > va.h || va.endless[0] < 0 || va.endless[1] > va.h) fail.push('victory: EXTRACT / CONTINUE off screen ' + JSON.stringify(va));
  const vt = await page.evaluate(() => document.getElementById('vRewards').textContent);
  for (const want of ['FIRST THREAT 3 CLEAR', 'Paint unlocked', 'Threat 4 unlocked', 'Pure clear']) if (!vt.includes(want)) fail.push('victory: missing "' + want + '"');
  await page.evaluate(() => NOVA.expeditionExtract()); await page.waitForTimeout(400); await shot('9-results'); await check('results');
  const gr = await page.evaluate(() => document.getElementById('goRung').textContent);
  if (!/THREAT 3/.test(gr)) fail.push('results: #goRung "' + gr + '"');
  await page.close();
  return { shots: shotsTaken, fail };
}

// ---- Phase 3 · B screens (spec 5.7-5.9, 9.7): Board tab, Upgrades (respec, Rack, variants), Hangar paints
function p3bFixture() {
  const f = p3Fixture();
  return Object.assign(f, { coins: 42400,   // + the respec refund: a Rack slot and a variant at the tuned prices
    unlockedWeapons: ['tempest', 'meteor', 'chrono'], ships: ['vanguard', 'reaper', 'bastion', 'sovereign'],
    codex: { mods: ['salvage', 'plating', 'glass', 'twincore'], forks: ['nova.sunder'], maxed: ['blaster'] },
    unlocks: { module: [], card: [], mutator: ['wilddraft'], paint: ['vanguard.board', 'vanguard.r3', 'bastion.r3'], variant: ['tempest'], rack: [] },
    board: { done: { t1_boss: 100, t1_arsenal: 200, t1_fork: 300, t1_caches: 400, t2_deep: 500 }, claimed: { t1_caches: 1 } },
    rack: { banish: 0, lock: 1, skip: 0, reroll: 0 }, varSel: { tempest: 1 }, paintSel: { vanguard: 'vanguard.r3' }, p3bv: 1 });
}
async function phase3BShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p3b): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p3b): ' + m.text()); });
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && !sessionStorage.getItem('p3bfix')) {
    localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); sessionStorage.setItem('p3bfix', '1'); } } catch (_) {} }, JSON.stringify(p3bFixture()));
  const fail = [], shots = [];
  const shot = async (n) => { await page.screenshot({ path: path.join(outDir, `${mode}-p3b-${n}.png`) }); shots.push(n); };
  const check = (name) => layoutCheck(page, fail, name);
  const tap = (sel) => page.evaluate((q) => { const el = document.querySelector(q); if (!el) throw new Error('no ' + q); el.click(); }, sel);   // claim / armed buttons pulse
  await page.goto('file://' + path.join(root, 'index.html') + '#seed=5'); await page.waitForTimeout(1900);
  await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); }));
  await page.waitForTimeout(250);
  // Missions → Board
  await tap('#goalsBtn'); await page.waitForTimeout(300); await tap('#goals .tab[data-tab="board"]'); await page.waitForTimeout(300);
  await shot('1-board'); await check('board');
  const bs = await page.evaluate(() => ({ claim: document.querySelectorAll('#boardList [data-feat]').length, badge: (document.getElementById('tabBadgeBoard') || {}).textContent,
    tiers: [...document.querySelectorAll('#boardList .board-tier')].map(t => t.classList.contains('locked') ? 0 : 1).join('') }));
  if (bs.claim !== 4 || bs.badge !== '4' || bs.tiers !== '1100') fail.push('board: ' + JSON.stringify(bs) + ' (want 4 claimable, badge 4, tiers 1100)');
  await tap('#boardList [data-feat="t1_arsenal"]'); await page.waitForTimeout(250);
  const cl = await page.evaluate(() => ({ card: NOVA.p3b.isUnlocked('card', 'overdrive'), badge: (document.getElementById('tabBadgeBoard') || {}).textContent }));
  if (!cl.card || cl.badge !== '3') fail.push('board claim: ' + JSON.stringify(cl));
  await page.evaluate(() => { const l = document.querySelectorAll('#boardList .board-tier'); if (l[2]) l[2].scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(200);
  await shot('2-board-locked'); await check('board-locked');
  await tap('#goals [data-close]'); await page.waitForTimeout(200);
  // Upgrades: respec + Charge Rack + variants
  await tap('#metaBtn'); await page.waitForTimeout(350); await shot('3-upgrades'); await check('upgrades');
  // every coin purchase here arms on the first tap and confirms on a second one 0.35-2.5 s later (a faster tap is ignored)
  await tap('#respecBtn'); await page.waitForTimeout(450); await shot('4-respec-armed'); await check('respec');
  const rs = await page.evaluate(() => ({ txt: document.getElementById('respecBtn').textContent, coins: NOVA.save.coins }));
  if (!/Tap again: refund 16,226/.test(rs.txt)) fail.push('respec armed text: ' + rs.txt);
  await tap('#respecBtn'); await page.waitForTimeout(250);
  const rs2 = await page.evaluate(() => ({ coins: NOVA.save.coins, respecs: NOVA.save.respecs, meta: NOVA.save.meta.might, txt: document.getElementById('respecBtn').textContent }));
  if (rs2.coins !== rs.coins + 16226 || rs2.respecs !== 1 || rs2.meta !== 0) fail.push('respec: ' + JSON.stringify([rs, rs2]));
  await page.evaluate(() => { const h = document.getElementById('rackHead'); if (h) h.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(200);
  await shot('5-rack'); await check('rack');
  await tap('#rackList [data-rack="reroll"]'); await page.waitForTimeout(60); await tap('#rackList [data-rack="reroll"]');   // a double tap
  await page.waitForTimeout(120);
  const rk0 = await page.evaluate(() => ({ rack: NOVA.save.rack.reroll, armed: document.querySelector('#rackList [data-rack="reroll"]').classList.contains('armed') }));
  if (rk0.rack || !rk0.armed) fail.push('rack double tap must only arm: ' + JSON.stringify(rk0));
  await page.waitForTimeout(300); await tap('#rackList [data-rack="reroll"]'); await page.waitForTimeout(200);
  const rk = await page.evaluate(() => ({ rack: NOVA.save.rack, next: NOVA.p3b.rackNextPrice(), want: NOVA.p3b.tables().RACK_PRICES[2] }));
  if (!rk.rack.reroll || rk.next !== rk.want) fail.push('rack buy: ' + JSON.stringify(rk));
  await page.evaluate(() => { const w = document.getElementById('weaponCodex'); if (w) w.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(200);
  await shot('6-specials'); await check('specials');
  await tap('#weaponCodex [data-varbuy="meteor"]'); await page.waitForTimeout(450);
  const va = await page.evaluate(() => ({ own: NOVA.p3b.isUnlocked('variant', 'meteor'), txt: document.querySelector('#weaponCodex [data-varbuy="meteor"]').textContent }));
  if (va.own || !/Tap again/.test(va.txt)) fail.push('variant arm: ' + JSON.stringify(va));
  await tap('#weaponCodex [data-varbuy="meteor"]'); await page.waitForTimeout(250);
  await tap('#weaponCodex [data-var="tempest"][data-v="0"]'); await page.waitForTimeout(150);
  const vs = await page.evaluate(() => ({ sel: NOVA.save.varSel, own: NOVA.p3b.isUnlocked('variant', 'meteor'), tog: document.querySelectorAll('#weaponCodex .var-tgl').length }));
  if (!vs.own || vs.sel.meteor !== 1 || vs.sel.tempest !== 0 || vs.tog !== 2) fail.push('variants: ' + JSON.stringify(vs));
  await page.evaluate(() => { const w = document.getElementById('weaponCodex'); if (w) w.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(150);
  await shot('7-specials-bought'); await check('specials-bought');
  await tap('#metashop [data-close]'); await page.waitForTimeout(200);
  // Hangar paints
  await tap('#hangarBtn'); await page.waitForTimeout(600); await shot('8-hangar-paints'); await check('hangar-paints');
  const hp = await page.evaluate(() => ({ rows: document.querySelectorAll('#shipList .paint-row').length, sw: document.querySelectorAll('#shipList .paint-row .sw').length }));
  if (hp.rows !== 4 || hp.sw !== 24) fail.push('paint rows: ' + JSON.stringify(hp) + ' (want 4 rows / 24 swatches: 6 with Phase 3.5\'s Starlight)');
  await tap('#shipList [data-paint="vanguard.board"]'); await page.waitForTimeout(300);
  const ps = await page.evaluate(() => ({ sel: NOVA.save.paintSel.vanguard, key: NOVA.p3b.shipSprite('vanguard') }));
  if (ps.sel !== 'vanguard.board' || ps.key !== 'player@vanguard.board') fail.push('paint equip: ' + JSON.stringify(ps));
  await page.close();
  return { shots, fail };
}
