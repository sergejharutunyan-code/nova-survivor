#!/usr/bin/env node
// Screenshot smoke test for NOVA SURVIVOR (dev tool, not shipped to players).
//
//   node tools/shot.js [gameRoot] [outDir] [phone|phone360|landscape|desktop] [--only main,p3,p5v] [--conc 3]
// The parts (main p3 p3b p35a p35b p4a p4x p4w p4l p5v p5m p5l p4n) each use their own page and run --conc at a time.
//
// Loads <gameRoot>/index.html over file:// in headless Chromium (Playwright) and saves:
//   <mode>-1-menu.png  <mode>-2-hangar.png  <mode>-3-upgrades.png  <mode>-4-play-early.png
//   <mode>-5-play-late.png  <mode>-6-premium.png
// plus <outDir>/<mode>-summary.json = { mode, errors[], summary{ state, wave, enemies, level, weapons }, p3 }.
// Phase 3 · A screens (spec 9.7) on a fixture save with the ladder open: <mode>-p3-1-menu … p3-9-results, and the
// layout checks (no horizontal scroll, buttons >= 32 px, text >= 9 px, PLAY above the fold, the 5x10 grid in 328 px
// at 360 px, the 4-card hand and #luActions inside the viewport at 360x640). phone = 430x880, phone360 = 360x640.
// Phase 3 · B screens (<mode>-p3b-1-board … p3b-8-hangar-paints): Missions → Board, Upgrades (respec, Charge Rack, ability
// variants), the armed respec, and the Hangar paint rows (7 swatches: Phase 3.5's Starlight, Phase 4's Logbook), with the same layout checks.
// Phase 3.5 · A screens (spec 13.4, <mode>-p35a-01-login … p35a-16-death) on the fixture (no gems, a pool of 5, Hardpoints 1/1/1,
// two abilities): the login popup, Missions (every tab), Settings, Loadout → Abilities and the picker, Upgrades → Hardpoints (an
// armed row) and Abilities, the Hangar (brings lines, an armed ship), the Store, the 2.2 notice, the HUD ability tray, victory,
// results and a death, with the layout checks. The gem text check (no visible /\bgems?\b/i; #p35Notice exempt) runs on every
// checked screen, including the brand-new save's menu, Hangar, Upgrades, Store and HUD.
// Phase 3.5 · B screens (spec 13.4, <mode>-p35b-01-levelup … p35b-06-combos-more) on the fixture started at wave 1 (caps 5/5): the
// level-up slot line with NEW PASSIVE and LAST SLOT tags, a late hand (NOVA.p35b.forceLate: Overflow and Ability Tune only), the
// pause strip (fits at a height >= 600; at 640x360 the overlay scrolls and Resume is reachable), the Build view (two 440 px columns,
// no tabs on desktop), the Combos tab and the Escape order, with the layout and gem text checks. landscape = 640x360 (a phone on its
// side): the whole suite runs there too.
// Owner decision 2026-12-18 (no coins sold): the coin-offer check runs on every Store and end-of-run screen (the new save's Store,
// the fixture's Store, victory, results and a death): no offer (a button or a Store row) pays coins for an ad or for money, and
// no text there promises free, doubled or bonus coins. The Store lists exactly the Ad-Free Pass, the Supporter Pack and the Fast
// Forward Pack for money and no Free Coins row; a death offers only the ad revive.
// Phase 4 · A screens (spec 4.1.5 / 4.1.7, <mode>-p4a-1-store-pending … p4a-4-revive-ad) on the Phase 3 fixture: the Store with a
// pending Fast Forward Pack (PENDING, ··· disabled), the Restore row and the disclaimer; the pack granted 5 s later; a refunded
// Ad-Free Pass and its one-time notice; the revive ad over the results (game audio muted), with the layout, gem and coin-offer checks.
// Phase 4 · A2 screens (spec 4.1.8, <mode>-p4x-1-settings-row … p4x-4-error): the Settings row Data & privacy, the sheet (its exact
// texts; no Undo link before an import), the import summary for another device's code and an error (a code cut short: E2), with
// the layout and gem checks (360x640, 640x360 and 1280x800 are the phone360, landscape and desktop modes).
// Phase 4 · A3 screens (spec 4.2.1 / 4.2.5, <mode>-p4n-1-prompt … p4n-3-switch-off), on a new save: without a provider a run brings
// no consent prompt and Settings no switch; with NOVA.p4.setProvider('Test') never at boot, in a run or on the results, but on the menu
// after the first run, with its exact texts and two equal buttons. Escape and a tap outside are no answer: asked again after the next
// run, and the third one counts as no. An answer is stored and not asked again; the Settings switch changes it.
// Phase 4 · B3 screens (spec 4.5.3, <mode>-p4l-1-menu … p4l-7-log-full) on the fixture with 5 marks: the dot on the Hangar tile, the
// Flight Log panel over the ships, the log sheet (24 rows, nothing cut), equipped looks in a run (HUD frame, bolts, trail), the
// menu on another backdrop, a full volume and the 7 paint swatches of a ship in one row. The colours: tools/bot/flightlog.js.
// Release 3.1 screens (<mode>-p5l-1-maps … -5-victory): the bonus map on the Maps sheet, an early and a late wave, a boss, its first clear.
// Release 3.0 screens (<mode>-p5m-1-menu … -5-victory): the map row and the Maps sheet, a run and a boss on the Veil, its first clear.
// Release 2.5 screens (<mode>-p5v-1-normal, -2-wide): the same moment of a run in both views; the button is 40 px or more, on the screen,
// free of the other HUD controls and shows its state; the attack ring fits the screen in Wide. The numbers: tools/bot/view.js.
// Exit code 1 if any console or page error was captured or a layout, text or screen check failed.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const argv = process.argv.slice(2), opt = {};
for (let i = argv.length - 1; i >= 0; i--) if (argv[i].startsWith('--')) { opt[argv[i].slice(2)] = argv[i + 1]; argv.splice(i, 2); }
const root = path.resolve(argv[0] || path.join(__dirname, '..'));
const outDir = path.resolve(argv[1] || path.join(__dirname, 'shots'));
const mode = ['desktop', 'phone360', 'landscape'].includes(argv[2]) ? argv[2] : 'phone';
const VIEW = mode === 'desktop' ? { width: 1280, height: 800, deviceScaleFactor: 1 }
  : mode === 'phone360' ? { width: 360, height: 640, deviceScaleFactor: 1 }
  : mode === 'landscape' ? { width: 640, height: 360, deviceScaleFactor: 1 } : { width: 430, height: 880, deviceScaleFactor: 1 };   // landscape: Phase 3.5 · B

// --theme comic|tarot (release 3.2): the same pages, saves and checks in a printed look. The look is written into every save a fixture
// stores, reduced motion keeps the pictures between the screens away, and what a look hides (the Back button at the end of a page:
// its bar has one) is pressed by script
function themed(browser, theme) {
  const make = browser.newPage.bind(browser);
  browser.newPage = async (o) => {
    const p = await make(Object.assign({}, o, { reducedMotion: 'reduce' })), go = p.goto.bind(p), click = p.click.bind(p);
    await p.addInitScript((t) => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) {
      if (k === 'nova_survivor_save_v2') { try { const s = JSON.parse(v); if (s && !s.theme) { s.theme = t; v = JSON.stringify(s); } } catch (_) {} } return set.call(this, k, v); }; }, theme);
    p.goto = async (...a) => { const r = await go(...a); await p.evaluate((t) => { if (window.NOVA && NOVA.theme && NOVA.theme.get() !== t) NOVA.theme.set(t); }, theme); return r; };
    p.click = async (sel, ...a) => { const hid = await p.evaluate((s) => { try { const e = document.querySelector(s); if (!e || e.getClientRects().length) return false; e.click(); return true; } catch (_) { return false; } }, sel); if (hid) return; const tile = /^#(hangar|goals|stats|meta|premium)Btn$/.test(sel); if (tile) await p.mouse.move(2, 2);
      return click(tile ? sel + ' .t-label, ' + sel + ' .sb-label' : sel, ...a); };   // a card of the Tarot hand lies partly under its neighbour: its name is in the open, once the mouse has left the card it raised
    return p;
  };
}
const alike = (t) => opt.theme ? String(t).toUpperCase() : String(t);   // the printed looks write HANGAR as Hangar
async function mainShots(browser, errors) {   // a brand-new save
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: VIEW.deviceScaleFactor, hasTouch: mode !== 'desktop' });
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
  const mainFail = [];   // the gem text check on a brand-new save's screens (Phase 3.5, 13.4)
  await gemCheck(page, mainFail, 'new-menu');

  for (const [btn, name, id] of [['#hangarBtn', '2-hangar', 'hangar'], ['#metaBtn', '3-upgrades', 'metashop'], ['#premiumBtn', '6-premium', 'premiumshop']]) {
    await page.click(btn, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(600);
    if (await page.evaluate((i) => document.getElementById(i).classList.contains('hidden'), id)) mainFail.push('new-' + name.slice(2) + ': a tap on ' + btn + ' did not open the screen');
    await shot(name);
    await gemCheck(page, mainFail, 'new-' + name.slice(2));
    if (btn === '#premiumBtn') { await coinOfferCheck(page, mainFail, 'new-store'); await storeLineup(page, mainFail, 'new-store'); }
    await closeOverlays(); await page.waitForTimeout(300);
  }

  await page.click('#playBtn', { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(800);
  if (await page.evaluate(() => NOVA.G.state === 'menu')) mainFail.push('new-play: a tap on PLAY did not start a run');
  await page.evaluate(() => { if (window.NOVA && NOVA.G.player) { NOVA.G.player.invuln = 1e9; NOVA.step(0.016, 120); } });
  await page.waitForTimeout(400);
  await shot('4-play-early');
  await gemCheck(page, mainFail, 'new-play');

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
  await gemCheck(page, mainFail, 'new-play-late');

  const summary = await page.evaluate(() => {
    const G = window.NOVA && NOVA.G;
    if (!G) return null;
    return { state: G.state, wave: G.wave, enemies: G.enemies.length, level: G.player ? G.player.level : null,
             weapons: G.player ? (G.player.weapons || []).map(w => (w.key || w.id) + ':' + w.level) : [] };
  });
  await page.close(); return { fail: mainFail, summary };
}
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch(), errors = [], R = {}; if (opt.theme) themed(browser, opt.theme);
  const PARTS = { p35a: phase35AShots, main: mainShots, p3: phase3Shots, p3b: phase3BShots, p35b: phase35BShots, p4a: phase4AShots, p4x: phase4XShots, p4w: phase4WShots, p4l: phase4LShots, p5v: phase5VShots, p5m: phase5MShots, p5l: phase5LShots, p4n: phase4NShots };
  const names = Object.keys(PARTS).filter(k => !opt.only || opt.only.split(',').includes(k)), todo = names.slice();
  if (!names.length) { console.error('--only: one of ' + Object.keys(PARTS).join(', ')); process.exit(2); }
  await Promise.all(Array.from({ length: Math.min(+opt.conc || 3, names.length) }, async () => {
    while (todo.length) { const k = todo.shift(), t = Date.now(); R[k] = (await PARTS[k](browser, errors).catch(e => ({ fail: [k + ': ' + (e && e.message || e)] }))) || {}; R[k].s = Math.round((Date.now() - t) / 1000); }
  }));
  const fail = [].concat(...names.map(k => R[k].fail || [])), summary = R.main && R.main.summary, parts = {};
  for (const k of names) { parts[k] = Object.assign({}, R[k]); delete parts[k].summary; }
  fs.writeFileSync(path.join(outDir, `${mode}-summary${opt.only ? '-' + opt.only.replace(/,/g, '+') : ''}.json`), JSON.stringify({ mode, errors, summary, fail, parts }, null, 2));
  console.log(JSON.stringify({ mode, errors: errors.length, summary, p3fail: fail, seconds: names.reduce((o, k) => { o[k] = R[k].s; return o; }, {}) }));
  await browser.close();
  process.exit(errors.length || fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

// ---- Phase 3 · A screens + layout checks (spec 9.7) on a fixture save: ladder open, three ships cleared
function p3Fixture() {
  const today = new Date(); const d = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  const z = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  return { saveVer: 2, coins: 12400, crateKeys: 4, muted: 1,
    meta: { might: 15, vitality: 15, swift: 15, greed: 15, magnet: 15, haste: 15 },
    // Phase 3.5 (13.4): no gems; three ships = a pool of 5 weapons; Hardpoints 1/1/1 (both ultimates carried)
    ships: ['vanguard', 'reaper', 'bastion'], ship: 'vanguard', maxWave: 40,
    unlockedWeapons: ['tempest', 'chrono'], p35v: 1,
    guide: { n40: 1 }, p35: { v: 1, k2: 1, s4: 1, n35: { shown: 1 }, ref: 1200, pool: [], hp: { w: 1, p: 1, a: 1 }, abil: { eq: ['tempest', 'chrono'], lv: { tempest: 3, chrono: 2 } },
           ad: { date: '', n: 0 }, gf: {}, late: [],
           notice: { gems: 85, ships: {}, credit: 10200, kept: [], earlier: 0, shown: 1, gf: {} } },   // shown: the A page opens it on purpose
    lifeStats: { kills: 52000, coins: 91000, bosses: 64, runs: 41, bestTime: 900, bestLevel: 52, bestWeapons: 6, bestWave: 40, totalXp: 0, wavesPlayed: 0 },
    login: { last: d, streak: 3 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 },
    exp: { clears: 9, cleanClears: 2, firstClear: 1, bestTime: 812, endlessBest: 0,
           ship: { vanguard: { clears: 5, best: 812 }, bastion: { clears: 3, best: 860 }, reaper: { clears: 1, best: 905 } } },
    ladder: { vanguard: { c: [5, 3, 2, 0, 0, 0, 0, 0, 0, 0, 0], p: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
              bastion: { c: [3, 2, 1, 1, 1, 0, 0, 0, 0, 0, 0], p: z() }, reaper: { c: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], p: z() } },
    rungSel: { vanguard: 3, bastion: 2 }, skipV: 3 };
}
// ---- Release 2.5: Normal and Wide view of the same moment
async function phase5VShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p5v): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p5v): ' + m.text()); });
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && window.name !== 'p5vfix') { localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); window.name = 'p5vfix'; } } catch (_) {} }, JSON.stringify(p3Fixture()));
  const fail = [], want = (name, ok, got) => { if (!ok) fail.push('p5v ' + name + ': ' + JSON.stringify(got)); };
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForTimeout(2200);
  await page.evaluate(() => { document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); });
    document.getElementById('playBtn').click(); const G = NOVA.G, p = G.player; p.invuln = 1e9; p.rangeMult = 1.3; p.xpNext = 1e15;       // no level-up in this part: its cards lie over the button
    for (let i = 0; G.wave < 17 && i < 40; i++) { for (const e of G.enemies) if (e.boss || e.ultra) e.hp = -1; NOVA.advanceWave(); G.state = 'play'; NOVA.step(1 / 60, 30); }
  });
  // time passes without a level-up or a cache screen: both hide the HUD
  const run = (n) => page.evaluate((k) => { const G = NOVA.G; for (let i = 0; i < k; i++) { G.player.xp = 0; G.pendingLevels = 0; G.gems = []; G.caches = []; G.state = 'play'; NOVA.step(1 / 60, 1); }
    document.querySelectorAll('#levelup, #cache').forEach(e => e.classList.add('hidden')); document.getElementById('hud').classList.remove('hidden'); G.state = 'play'; }, n);
  const look = () => page.evaluate(() => { document.querySelectorAll('#levelup, #cache').forEach(e => e.classList.add('hidden')); document.getElementById('hud').classList.remove('hidden');   // one may have come up since run()
    const G = NOVA.G, r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }; G.state = 'play';
    return { zoom: G.zoom, ring: NOVA.firingRange(G.player) * G.zoom, half: Math.min(innerWidth, innerHeight) / 2, on: document.getElementById('viewBtn').classList.contains('on'), v: r('viewBtn'), s: r('speedBtn'), p: r('pauseBtn'), W: innerWidth, H: innerHeight }; });
  await run(500); await page.waitForTimeout(120); const a = await look(); await page.screenshot({ path: path.join(outDir, `${mode}-p5v-1-normal.png`) }); await layoutCheck(page, fail, 'p5v normal'); await gemCheck(page, fail, 'p5v normal');
  for (let i = 0; ; i++) {                                                   // the game goes on while the picture is taken, and on a busy machine a cache may open before the finger comes down: then once more
    await run(1); try { if (mode === 'desktop') await page.click('#viewBtn', { timeout: 4000 }); else await page.tap('#viewBtn', { timeout: 4000 }); break; } catch (e) { if (i > 3) throw e; }
  }
  await run(150); await page.waitForTimeout(120); const b = await look(); await page.screenshot({ path: path.join(outDir, `${mode}-p5v-2-wide.png`) }); await layoutCheck(page, fail, 'p5v wide'); await gemCheck(page, fail, 'p5v wide');
  want('starts in Normal', !a.on, a); want('the button switches to Wide', b.on && b.zoom < a.zoom * 0.8, [a.zoom, b.zoom]); want('the ring fits in Wide', b.ring <= b.half, [b.ring, b.half]);
  for (const x of [a, b]) want('the button (at least 40 px, on the screen, below the speed button)', x.v[2] - x.v[0] >= 40 && x.v[3] - x.v[1] >= 40 && x.v[2] <= x.W && x.v[3] <= x.H && x.v[1] >= x.s[3] && x.s[1] >= x.p[3], x);
  await page.close(); return { fail };
}
// ---- Release 3.0: the maps
async function phase5MShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p5m): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p5m): ' + m.text()); });
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && window.name !== 'p5mfix') { localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); window.name = 'p5mfix'; } } catch (_) {} }, JSON.stringify(p3Fixture()));
  const fail = [], want = (name, ok, got) => { if (!ok) fail.push('p5m ' + name + ': ' + JSON.stringify(got)); }, tap = (s) => (mode === 'desktop' ? page.click(s) : page.tap(s));
  const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: path.join(outDir, `${mode}-p5m-${name}.png`) }); await layoutCheck(page, fail, 'p5m ' + name); await gemCheck(page, fail, 'p5m ' + name); };
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForTimeout(2600);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); })); await page.waitForTimeout(300); }
  await page.evaluate(() => { document.querySelectorAll('.screen.overlay').forEach(e => e.classList.add('hidden')); });
  const row = await page.evaluate(() => { const r = (id) => { const e = document.getElementById(id), b = e.getBoundingClientRect(), x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2; return [[0, 0], [19, 0], [-19, 0], [0, 19], [0, -19]].filter(q => { const t = document.elementFromPoint(x + q[0], y + q[1]); return t && (t === e || e.contains(t)); }).length; }; return { a: r('mapPrev'), o: r('mapOpen'), b: r('mapNext'), d: r('rungDown'), t: r('rungUp'), g: r('rungSetupBtn'), open: NOVA.p5.isOpen('veil') }; });
  want('each button of the row answers 40 × 40 px', row.open && (opt.theme === 'comic' ? ['o', 'd', 't', 'g'] : ['a', 'o', 'b', 'd', 't', 'g']).every(k => row[k] === 5 || opt.theme && row[k] >= 3), row);   // Comic: the arrows rest, the name opens the Maps sheet
  await shot('1-menu'); await tap('#mapOpen'); await page.waitForTimeout(900); await tap('.map-card[data-map="veil"]'); await shot('2-maps');
  want('a tap on the card chooses the Veil', await page.evaluate(() => NOVA.p5.sel()) === 'veil', 0);
  await page.evaluate(() => { document.querySelector('#mapsSheet [data-close]').click(); document.getElementById('playBtn').click(); const G = NOVA.G, p = G.player; p.invuln = 1e9; p.rangeMult = 1.3;
    for (let i = 0; G.wave < 17 && i < 40; i++) { for (const e of G.enemies) if (e.boss || e.ultra) e.hp = -1; NOVA.advanceWave(); G.state = 'play'; NOVA.step(1 / 60, 30); } });
  const run = (n) => page.evaluate((k) => { const G = NOVA.G; for (let i = 0; i < k; i++) { G.player.xp = 0; G.pendingLevels = 0; G.gems = []; G.caches = []; G.state = 'play'; G.player.invuln = 1; NOVA.step(1 / 60, 1); }
    document.querySelectorAll('#levelup, #cache').forEach(e => e.classList.add('hidden')); document.getElementById('hud').classList.remove('hidden'); G.state = 'play'; }, n);
  await run(500); await shot('3-veil'); want('the run is on the Veil', await page.evaluate(() => NOVA.p5.run()) === 'veil', 0);
  await page.evaluate(() => { const G = NOVA.G; while (G.wave < 29) { G.wave++; } G.enemies.length = 0; G.waveT = 0; NOVA.advanceWave(); G.player.damageMult = 1e-4; });
  await run(330); await shot('4-boss'); want('a boss of the Veil is up', await page.evaluate(() => NOVA.G.bossesAlive) >= 1, 0);
  await page.evaluate(() => { const G = NOVA.G; for (const e of G.enemies.slice()) if (e.boss) NOVA.killEnemy(e); G.enemies.length = 0; G.bossesAlive = 0; G.wave = 39; G.waveT = 0; G.state = 'play'; NOVA.advanceWave(); });
  for (let i = 0; i < 40 && await page.evaluate(() => NOVA.G.state) !== 'victory'; i++) await page.evaluate(() => { const G = NOVA.G; for (const e of G.enemies.slice()) if (e.boss && !e.host) { e.hp = 1; NOVA.dealDamage(e, 1e9, 0, 0, false); } G.pendingLevels = 0; G.caches = []; if (G.state !== 'victory') { G.state = 'play'; NOVA.step(1 / 60, 20); } });
  await page.evaluate(() => { document.querySelectorAll('#levelup, #cache').forEach(e => e.classList.add('hidden')); }); await page.waitForFunction(() => !document.getElementById('victory').classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {}); await shot('5-victory');
  want('the first clear of the Veil is on the victory screen', /FIRST CLEAR OF THE VEIL/i.test(await page.evaluate(() => document.getElementById('victory').textContent)), await page.evaluate(() => NOVA.G.state));
  await page.close(); return { fail };
}
// ---- Release 3.1: the bonus map
async function phase5LShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p5l): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p5l): ' + m.text()); });
  const fx = Object.assign(p3Fixture(), { maps: { veil: { w: 31, c: 1, t: 840, e: 0, open: 5, nu: 0 } } });
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && window.name !== 'p5lfix') { localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); window.name = 'p5lfix'; } } catch (_) {} }, JSON.stringify(fx));
  const fail = [], want = (name, ok, got) => { if (!ok) fail.push('p5l ' + name + ': ' + JSON.stringify(got)); }, tap = (s) => (mode === 'desktop' ? page.click(s) : page.tap(s));
  const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: path.join(outDir, `${mode}-p5l-${name}.png`) }); await layoutCheck(page, fail, 'p5l ' + name); await gemCheck(page, fail, 'p5l ' + name); };
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForTimeout(2600);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); })); await page.waitForTimeout(300); }
  await page.evaluate(() => { document.querySelectorAll('.screen.overlay').forEach(e => e.classList.add('hidden')); });
  await tap('#mapOpen'); await page.waitForTimeout(700); const card = page.locator('.map-card[data-map="line"] .mc-art'); await card.scrollIntoViewIfNeeded(); await (mode === 'desktop' ? card.click() : card.tap()); await page.waitForTimeout(500);
  await page.locator('.map-card[data-map="line"] .mc-note:not(.prize)').scrollIntoViewIfNeeded(); await shot('1-maps'); want('a tap on the card chooses the bonus map', await page.evaluate(() => NOVA.p5.sel()) === 'line', 0);
  await page.evaluate(() => { document.querySelector('#mapsSheet [data-close]').click(); document.getElementById('playBtn').click(); });
  const run = (n) => page.evaluate((k) => { const G = NOVA.G; for (let i = 0; i < k; i++) { G.player.xp = 0; G.pendingLevels = 0; G.gems = []; G.caches = []; G.state = 'play'; G.player.invuln = 1; G.player.hp = G.player.maxHp; G.waveT = Math.min(G.waveT, 12); NOVA.step(1 / 60, 1); }   // what gets home costs hull whatever invuln says
    document.querySelectorAll('#levelup, #cache').forEach(e => e.classList.add('hidden')); document.getElementById('hud').classList.remove('hidden'); G.state = 'play'; }, n);
  const to = (w) => page.evaluate((k) => { const G = NOVA.G; while (G.wave < k - 1) { G.wave++; } G.enemies.length = 0; G.waveT = 0; NOVA.advanceWave(); G.player.damageMult = 0.4; }, w);
  await run(60); await to(5); await run(460); await shot('2-early'); want('the run is on the bonus map', await page.evaluate(() => NOVA.p5.run()) === 'line', 0);
  const f = await page.evaluate(() => { const L = NOVA.p5.LN, P = NOVA.G.player, bar = document.querySelector('#hud .hud-top').getBoundingClientRect().bottom, y = (v) => (v + L.H / 2) * L.Z; return { ship: y(P.y), low: y(L.y1), H: innerHeight, top: y(L.low - (L.rows - 1) * NOVA.p5.LNQ.cell) - bar }; });
  want('the ship is on the screen and the last rank under the bar', f.low < f.H - 20 && f.top > -16, f);
  await page.evaluate(() => { document.getElementById('toast').classList.add('hidden'); });
  await to(26); await run(520); await shot('3-late');
  const m = await page.evaluate(() => { const e = document.getElementById('toast'), off = e.classList.contains('hidden'); e.classList.remove('hidden'); e.style.transition = e.style.animation = 'none'; const t = e.getBoundingClientRect(), L = NOVA.p5.LN; e.style.transition = e.style.animation = ''; if (off) e.classList.add('hidden'); return { shown: t.width > 0, top: t.top, bottom: innerHeight - t.bottom, ship: (NOVA.G.player.y + NOVA.G.player.r + L.H / 2) * L.Z }; });
  want('a call-out leaves the ship free', m.shown && m.bottom >= 0 && m.top > m.ship - 14, m); want('the ship is still flying', await page.evaluate(() => document.getElementById('gameover').classList.contains('hidden')), 0); await to(30); await page.evaluate(() => { NOVA.G.player.damageMult = 1e-4; }); await run(330); await shot('4-boss'); want('a boss is up', await page.evaluate(() => NOVA.G.bossesAlive) >= 1, 0);
  await page.evaluate(() => { const G = NOVA.G; G.enemies.length = 0; G.bossesAlive = 0; G.wave = 39; G.waveT = 0; G.state = 'play'; NOVA.advanceWave(); });
  for (let i = 0; i < 40 && await page.evaluate(() => NOVA.G.state) !== 'victory'; i++) await page.evaluate(() => { const G = NOVA.G; for (const e of G.enemies.slice()) if (e.boss && !e.host) { e.hp = 1; NOVA.dealDamage(e, 1e9, 0, 0, false); } G.pendingLevels = 0; G.caches = []; if (G.state !== 'victory') { G.state = 'play'; NOVA.step(1 / 60, 20); } });
  await page.evaluate(() => { document.querySelectorAll('#levelup, #cache').forEach(e => e.classList.add('hidden')); }); await page.waitForFunction(() => !document.getElementById('victory').classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {}); await shot('5-victory');
  want('the first clear of the bonus map is on the victory screen', /FIRST CLEAR OF LAST LINE/i.test(await page.evaluate(() => document.getElementById('victory').textContent)), await page.evaluate(() => NOVA.G.state));
  await page.close(); return { fail };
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
// Phase 3.5 (13.4) text check: no visible text (or title / aria-label / alt / placeholder) matches /\bgems?\b/i. XP orbs are
// "XP shards" on screen; the one-time 2.2 notice (#p35Notice) is exempt: it is the screen that explains the gem conversion.
async function gemCheck(page, fail, name) {
  const hits = await page.evaluate(() => {
    const re = /\bgems?\b/i, out = [];
    const shown = (el) => { if (el.closest('.hidden, #p35Notice')) return false; const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && el.getClientRects().length > 0; };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (re.test(n.nodeValue) && n.parentElement && shown(n.parentElement)) out.push('"' + n.nodeValue.trim().slice(0, 60) + '"');
    document.querySelectorAll('[title], [aria-label], [alt], [placeholder]').forEach(el => {
      for (const a of ['title', 'aria-label', 'alt', 'placeholder']) { const v = el.getAttribute(a); if (v && re.test(v) && shown(el)) out.push(a + '="' + v.slice(0, 60) + '"'); }
    });
    if (re.test(document.title)) out.push('document.title "' + document.title + '"');
    return out;
  });
  for (const x of hits.slice(0, 6)) fail.push(name + ': gem text ' + x);
}
// Owner decision 2026-12-18: no coins are ever sold. On the Store and the end-of-run screens (#premiumshop, #gameover, #victory and
// the ad overlay), no offer pays coins for an ad or for money. An offer is a visible button or Store row (.shop-item); it is an ad
// offer when it shows the ad icon, an "AD" price tag or the words ad / watch, a money offer when it shows a $ price, and it offers
// coins when it shows the coin icon, the word coin(s) or "×2". Any text there that promises free, doubled or bonus coins fails too.
async function coinOfferCheck(page, fail, name) {
  const hits = await page.evaluate(() => {
    const out = [], scopes = ['premiumshop', 'gameover', 'victory', 'adOverlay'].map(id => document.getElementById(id)).filter(el => el && !el.classList.contains('hidden'));
    const shown = (el) => { if (el.closest('.hidden')) return false; const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && el.getClientRects().length > 0; };
    const txt = (el) => el.textContent.replace(/\s+/g, ' ').trim();
    const promise = /\b(free|double|doubled|bonus|extra)\s+coins?\b|\bcoins?\s+(doubled|for (an? )?ads?)\b|\bwatch\b[^.]*\bcoins?\b/i;
    for (const sc of scopes) {
      const units = new Set([...sc.querySelectorAll('.shop-item')].filter(shown));
      sc.querySelectorAll('button').forEach(b => { if (shown(b) && !b.closest('.shop-item')) units.add(b); });
      for (const u of units) {
        const t = txt(u), ad = !!u.querySelector('.ic-ad, .icw-ad') || [...u.querySelectorAll('.cost')].some(c => /^\s*AD\s*$/.test(c.textContent)) || /\b(ads?|watch)\b/i.test(t);
        const money = /\$\s?\d/.test(t), coins = !!u.querySelector('.ic-coin, .icw-coin') || /\bcoins?\b|×\s?2\b/i.test(t);
        if ((ad || money) && coins) out.push('#' + sc.id + ' offers coins for ' + (money ? 'money' : 'an ad') + ': "' + t.slice(0, 80) + '"');
      }
      const walker = document.createTreeWalker(sc, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) if (promise.test(n.nodeValue) && n.parentElement && shown(n.parentElement)) out.push('#' + sc.id + ' promises coins: "' + n.nodeValue.trim().slice(0, 80) + '"');
    }
    return out;
  });
  for (const x of hits.slice(0, 6)) fail.push(name + ': ' + x);
}
// The Store's line-up since 2026-12-18: money buys only the Ad-Free Pass, the Supporter Pack and the Fast Forward Pack, no Free
// Coins row, and not a word on ×2 Coins, which is no longer sold (since 4.0 the Guide tells its owners that they keep it).
async function storeLineup(page, fail, name) {
  const r = await page.evaluate(() => {
    const items = [...document.querySelectorAll('#iapList .shop-item h4')].map(h => h.textContent.replace(/\s+/g, ' ').trim());
    return { items, x2: /×2 Coins/.test(document.getElementById('premiumshop').textContent), free: !!document.getElementById('p35Free'), sub: (document.querySelector('#premiumBtn .sb-sub') || {}).textContent || '',
      money: [...document.querySelectorAll('#premiumshop button')].filter(b => /\$\s?\d/.test(b.textContent)).length };
  });
  const want = (ok, what) => { if (!ok) fail.push(name + ': store line-up ' + what + ' ' + JSON.stringify(r)); };
  want(r.items.length === 3 && /^Ad-Free Pass/.test(r.items[0]) && /^Supporter Pack/.test(r.items[1]) && /^Fast Forward Pack/.test(r.items[2]), '(want Ad-Free, Supporter, Fast Forward Pack)');
  want(!r.free && !/free coins/i.test(r.sub), '(no Free Coins row or store-bar line)');
  want(!r.x2, '(×2 Coins named)');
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
  const check = async (name) => { await layoutCheck(page, fail, name); await gemCheck(page, fail, name); };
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
  if (VIEW.width <= 360 && gw > (opt.theme ? 340 : 328)) fail.push('grid ' + gw + ' px > 328');
  await page.click('#stats [data-close]'); await page.click('#hangarBtn'); await page.waitForTimeout(400); await shot('4-hangar'); await check('hangar');
  // a rung-5 run (forced) on the HUD
  await page.click('#hangar [data-close]'); await page.waitForTimeout(150);
  await page.evaluate(() => { NOVA.p3.setRung(5, true); document.getElementById('playBtn').click(); NOVA.G.player.invuln = 1e9; NOVA.step(1 / 60, 600); });
  await page.waitForTimeout(300); await shot('5-hud-r5'); await check('hud');
  // level-up hands: 4 cards (Sovereign, rung 0) and 2 cards (Vanguard, rung 7)
  for (const [ship, rung, n] of [['sovereign', 0, 4], ['vanguard', 7, 2]]) {
    await boot();
    await page.evaluate(({ ship, rung }) => { NOVA.save.ship = ship; NOVA.p3.setRung(rung, true); document.getElementById('playBtn').click();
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
  await page.evaluate(() => { NOVA.p3.setRung(null, true); NOVA.p3.setMeta(false); NOVA.save.ship = 'vanguard'; document.getElementById('playBtn').click();
    const G = NOVA.G; G.player.invuln = 1e9; G.wave = 39; G.waveT = 0; NOVA.advanceWave(); for (const e of G.enemies.slice()) if (e.boss && !e.dead) NOVA.killEnemy(e); NOVA.step(1 / 60, 2); NOVA.expShowVictory(); });
  await page.waitForTimeout(500); await shot('8-victory'); await check('victory');
  const va = await page.evaluate(() => { const b = (id) => document.getElementById(id).getBoundingClientRect();   // both actions on screen, no scrolling
    return { extract: [Math.round(b('vExtract').top), Math.round(b('vExtract').bottom)], endless: [Math.round(b('vEndless').top), Math.round(b('vEndless').bottom)], h: innerHeight }; });
  if (va.extract[0] < 0 || va.extract[1] > va.h || va.endless[0] < 0 || va.endless[1] > va.h) fail.push('victory: EXTRACT / CONTINUE off screen ' + JSON.stringify(va));
  const vt = await page.evaluate(() => document.getElementById('vRewards').textContent);
  for (const want of ['FIRST THREAT 3 CLEAR', 'Paint unlocked', 'Threat 4 unlocked', 'Pure clear']) if (!alike(vt).includes(alike(want))) fail.push('victory: missing "' + want + '"');
  await page.evaluate(() => NOVA.expeditionExtract()); await page.waitForTimeout(400); await shot('9-results'); await check('results');
  const gr = await page.evaluate(() => document.getElementById('goRung').textContent);
  if (!/THREAT 3/i.test(gr)) fail.push('results: #goRung "' + gr + '"');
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
  const check = async (name) => { await layoutCheck(page, fail, name); await gemCheck(page, fail, name); };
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
  const t0 = Date.now(); await tap('#respecBtn'); await page.waitForTimeout(450);
  const rs = await page.evaluate(() => ({ txt: document.getElementById('respecBtn').textContent, coins: NOVA.save.coins })); await shot('4-respec-armed'); await check('respec');
  if (!/Tap again: refund 16,226/.test(rs.txt)) fail.push('respec armed text: ' + rs.txt);
  if (Date.now() - t0 > 2000) { await page.waitForTimeout(Math.max(0, t0 + 2800 - Date.now())); await tap('#respecBtn'); await page.waitForTimeout(450); }   // beside other browsers the picture takes longer than the arm lasts: arm once more
  await tap('#respecBtn'); await page.waitForTimeout(250);
  const rs2 = await page.evaluate(() => ({ coins: NOVA.save.coins, respecs: NOVA.save.respecs, meta: NOVA.save.meta.might, txt: document.getElementById('respecBtn').textContent }));
  if (rs2.coins !== rs.coins + 16226 || rs2.respecs !== 1 || rs2.meta !== 0) fail.push('respec: ' + JSON.stringify([rs, rs2]));
  await page.evaluate(() => { const h = document.getElementById('rackHead'); if (h) h.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(200);
  await shot('5-rack'); await check('rack');
  // a double tap, made inside the page: on a busy machine two calls from here can lie further apart than the 0.35 s that count as one
  const rk0 = await page.evaluate(async () => { const b = () => document.querySelector('#rackList [data-rack="reroll"]'), t = performance.now(); b().click(); await new Promise(f => setTimeout(f, 60)); if (performance.now() - t < 300) b().click();
    await new Promise(f => setTimeout(f, 60)); return { rack: NOVA.save.rack.reroll, armed: !!b() && b().classList.contains('armed') }; });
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
  if (hp.rows !== 4 || hp.sw !== 28) fail.push('paint rows: ' + JSON.stringify(hp) + ' (want 4 rows / 28 swatches: 7 with Phase 3.5\'s Starlight and Phase 4\'s Logbook)');
  await tap('#shipList [data-paint="vanguard.board"]'); await page.waitForTimeout(300);
  const ps = await page.evaluate(() => ({ sel: NOVA.save.paintSel.vanguard, key: NOVA.p3b.shipSprite('vanguard') }));
  if (ps.sel !== 'vanguard.board' || ps.key !== 'player@vanguard.board') fail.push('paint equip: ' + JSON.stringify(ps));
  await page.close();
  return { shots, fail };
}

// ---- Phase 3.5 · A screens (spec 13.4) on the p3 fixture (pool of 5, Hardpoints 1/1/1, Tempest Lv 3 + Chrono Field Lv 2 equipped):
// the login popup, Missions (every tab), Settings, Loadout → Ultimates and the picker, Upgrades → Hardpoints (an armed row) and
// Ultimates, the Hangar (brings lines, an armed ship), the Store, the 2.2 notice, the HUD ability tray, victory, results and a
// death, each with the layout checks and the gem text check (<mode>-p35a-*.png).
function p35aFixture() {
  const f = p3Fixture(), y = new Date(Date.now() - 864e5);
  f.login = { last: y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0'), streak: 3 };   // login popup at boot
  f.coins = 36000;   // Hardpoints passive 5 → 6 (12,000) and the Specter (35,000) can arm
  return f;
}
async function phase35AShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p35a): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p35a): ' + m.text()); });
  // seed once per tab: window.name survives a reload (a sessionStorage marker is not always bound yet when an init script runs on file://)
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && window.name !== 'p35afix') {
    localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); window.name = 'p35afix'; } } catch (_) {} }, JSON.stringify(p35aFixture()));
  const fail = [], shots = [];
  const shot = async (n) => { await page.screenshot({ path: path.join(outDir, `${mode}-p35a-${n}.png`) }); shots.push(n); };
  const check = async (name) => { await layoutCheck(page, fail, name); await gemCheck(page, fail, name); };
  const tap = (sel) => page.evaluate((q) => { const el = document.querySelector(q); if (!el) throw new Error('no ' + q); el.click(); }, sel);   // armed buttons pulse
  const top = (sel) => page.evaluate((q) => { const el = document.querySelector(q); if (el) el.scrollIntoView({ block: 'start' }); }, sel);
  const open = (id) => page.evaluate((i) => !document.getElementById(i).classList.contains('hidden'), id);
  const want = (name, ok, got) => { if (!ok) fail.push(name + ': ' + JSON.stringify(got)); };
  await page.goto('file://' + path.join(root, 'index.html') + '#seed=5'); await page.waitForTimeout(2400);
  // the login popup (the day-1/3/5 floors and the ge clocks pay coins only)
  want('login popup at boot', await open('daily'), 'hidden');
  await shot('01-login'); await check('login');
  await tap('#daily [data-close]'); await page.waitForTimeout(250);
  want('no 2.2 notice at boot (shown: 1)', !(await open('p35Notice')), 'open');
  await check('menu');
  // Missions, every tab
  await tap('#goalsBtn'); await page.waitForTimeout(300);
  for (const t of ['chal', 'quest', 'mastery', 'board']) {
    await tap(`#goals .tab[data-tab="${t}"]`); await page.waitForTimeout(250);
    await shot('02-missions-' + t); await check('missions-' + t);
  }
  await tap('#goals [data-close]'); await page.waitForTimeout(200);
  await tap('#settingsBtn'); await page.waitForTimeout(300); await shot('03-settings'); await check('settings');
  await tap('#settings [data-close]'); await page.waitForTimeout(200);
  // Loadout → Ultimates (3.5): one tile for the weapon and one for the utility, then the picker of the utility
  await tap('#statsBtn'); await page.waitForTimeout(350); await top('#abilSection'); await page.waitForTimeout(150);
  await shot('04-loadout-abilities'); await check('loadout-abilities');
  const lt = await page.evaluate(() => ({ eq: [...document.querySelectorAll('#abilSlots .abil-tile.eq')].map(t => t.textContent.trim().replace(/\s+/g, ' ')),
    locked: [...document.querySelectorAll('#abilSlots .abil-tile.locked')].map(t => t.textContent.trim().replace(/\s+/g, ' ')) }));
  want('loadout tiles (want the weapon Tempest Lv 3 and the utility Chrono Field Lv 2, nothing locked)', lt.eq.length === 2 && /weapon.*Tempest.*Lv 3/i.test(lt.eq[0]) && /utility.*Chrono Field.*Lv 2/i.test(lt.eq[1])
    && !lt.locked.length, lt);
  await tap('#abilSlots [data-abt="1"]'); await page.waitForTimeout(300);
  await shot('05-ability-picker'); await check('ability-picker');
  const pk = await page.evaluate(() => ({ open: !document.getElementById('abilPick').classList.contains('hidden'), title: document.getElementById('abilPickTitle').textContent.trim(),
    rows: document.querySelectorAll('#abilPickList .abil-row').length, here: (document.querySelector('#abilPickList .abil-row.here h4') || {}).textContent,
    moves: document.querySelectorAll('#abilPickList [data-pk]').length, locked: document.querySelectorAll('#abilPickList .locked-item').length }));
  want('picker (the 3 utilities: Chrono Field here, the others locked)', pk.open && /utility/i.test(pk.title) && pk.rows === 3 && /Chrono/.test(pk.here || '')
    && pk.moves === 1 && pk.locked === 2, pk);
  await tap('#abilPick [data-close]'); await page.waitForTimeout(200);
  await tap('#stats [data-close]'); await page.waitForTimeout(200);
  // Upgrades → Hardpoints: P1 / W1 / A1 owned, P2 (12,000) armed by one tap, nothing bought
  await tap('#metaBtn'); await page.waitForTimeout(400); await top('#hpHead'); await page.waitForTimeout(150);
  await tap('#hpList [data-hp="p2"]'); await page.waitForTimeout(450);
  const hp = await page.evaluate(() => { const b = document.querySelector('#hpList [data-hp="p2"]');
    return { armed: !!b && b.classList.contains('armed'), txt: b ? b.textContent.replace(/\s+/g, ' ').trim() : '', owned: document.querySelectorAll('#hpList .hp-item.owned').length,
      rows: document.querySelectorAll('#hpList .hp-item').length, coins: NOVA.save.coins, hpP: NOVA.p35.hp().p }; });   // read before the picture: an armed button lasts 2.5 s
  await shot('06-hardpoints-armed'); await check('hardpoints');
  want('hardpoints arm (want P2 armed "Tap again · 12,000", 3 owned of 5, no purchase)', hp.armed && /Tap again/.test(hp.txt) && /12,000/.test(hp.txt)
    && hp.owned === 3 && hp.rows === 5 && hp.coins === 36000 && hp.hpP === 1, hp);
  // Upgrades → Abilities (levels with coins, slots, variants)
  await top('#abilHead'); await page.waitForTimeout(150);
  await shot('07-upgrades-abilities'); await check('upgrades-abilities');
  const ab = await page.evaluate(() => ({ tempest: ((document.querySelector('#ab-tempest .lvltag.ult') || {}).textContent || '').trim(),
    next: ((document.querySelector('#weaponCodex [data-ablv="tempest"]') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
    locked: document.querySelectorAll('#weaponCodex .ab-item.locked-item').length, rows: document.querySelectorAll('#weaponCodex .ab-item').length }));
  want('upgrades abilities (want Tempest Lv 3/10 with a Lv 4 button, the rest locked)', /Lv 3\/10/.test(ab.tempest) && /Lv 4/.test(ab.next) && ab.locked === ab.rows - 2, ab);
  await tap('#metashop [data-close]'); await page.waitForTimeout(200);
  // Hangar: what each ship brings, then the Specter (35,000) armed by one tap
  await tap('#hangarBtn'); await page.waitForTimeout(600);
  await shot('08-hangar'); await check('hangar');
  const br = await page.evaluate(() => [...document.querySelectorAll('#shipList .shop-item')].filter(r => r.querySelector('canvas[data-ship]'))
    .map(r => r.querySelector('canvas').dataset.ship + ': ' + r.querySelector('.ship-wpn').textContent.replace(/\s+/g, ' ').trim()));
  want('hangar brings lines ("Brings:" and the names of the weapons)', br.length === 5 && br.filter(l => /^(vanguard|reaper|bastion): Brings: \S/.test(l)).length === 3
    && /^vanguard: Brings: Plasma Blaster +Nova Pulse +Aegis Shield$/.test(br[0]) && br.filter(l => /^(specter|sovereign): Brings: \S/.test(l)).length === 2, br);
  await page.evaluate(() => document.querySelector('#shipList canvas[data-ship="specter"]').closest('.shop-item').querySelector('button').click());
  await page.waitForTimeout(450);
  await page.evaluate(() => document.querySelector('#shipList canvas[data-ship="specter"]').closest('.shop-item').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(150);
  const sp = await page.evaluate(() => { const b = document.querySelector('#shipList canvas[data-ship="specter"]').closest('.shop-item').querySelector('button');
    return { armed: b.classList.contains('armed'), txt: b.textContent.replace(/\s+/g, ' ').trim(), own: NOVA.save.ships.includes('specter'), coins: NOVA.save.coins }; });
  await shot('09-hangar-armed'); await check('hangar-armed');
  want('hangar arm (want the Specter armed "Tap again · 35,000", not bought)', sp.armed && /Tap again/.test(sp.txt) && /35,000/.test(sp.txt) && !sp.own && sp.coins === 36000, sp);
  await tap('#hangar [data-close]'); await page.waitForTimeout(200);
  // the Store (top, then the passes at the bottom): no coins for ads or money (2026-12-18), the line-up
  await tap('#premiumBtn'); await page.waitForTimeout(500);
  await shot('10-store'); await check('store'); await coinOfferCheck(page, fail, 'store'); await storeLineup(page, fail, 'store');
  await page.evaluate(() => { const s = document.getElementById('premiumshop'); s.scrollTop = s.scrollHeight; }); await page.waitForTimeout(200);
  await shot('11-store-passes'); await coinOfferCheck(page, fail, 'store-passes');
  await page.evaluate(() => { NOVA.save.p2w.coinDoubler = 1; NOVA.save.adFree = 1; NOVA.save.supporter = 1; NOVA.p35.renderStore(); });   // an owner of ×2 Coins, Ad-Free and Supporter
  await page.waitForTimeout(150);
  await coinOfferCheck(page, fail, 'store-owner'); await storeLineup(page, fail, 'store-owner');
  const own = await page.evaluate(() => [...document.querySelectorAll('#iapList .shop-item')].map(r => r.querySelector('h4').textContent.replace(/\s+/g, ' ').trim() + ' | ' + r.querySelector('button').textContent.trim()));
  want('store for an owner (Ad-Free and Supporter OWNED, the pack for sale)', own.length === 3 && /OWNED$/.test(alike(own[0])) && /OWNED$/.test(alike(own[1])) && /\$2\.99$/.test(own[2]), own);
  await page.evaluate(() => { NOVA.save.p2w.coinDoubler = 0; NOVA.save.adFree = 0; NOVA.save.supporter = 0; NOVA.p35.renderStore(); });
  await tap('#premiumshop [data-close]'); await page.waitForTimeout(200);
  // the one-time 2.2 notice (forced: the fixture marks it shown)
  await page.evaluate(() => NOVA.p35.showNotice(true)); await page.waitForTimeout(300);
  await shot('12-notice'); await check('notice');
  const nt = await page.evaluate(() => ({ open: !document.getElementById('p35Notice').classList.contains('hidden'), title: document.getElementById('p35NoticeTitle').textContent.trim(),
    body: document.getElementById('p35NoticeBody').textContent.replace(/\s+/g, ' ') }));
  want('notice (want "No more gems", 85 gems → +10,200, Also new in 2.2)', nt.open && /No more gems/.test(nt.title) && /85 gems/.test(nt.body) && /Total\s*\+10,200/.test(nt.body)
    && /Also new in 2\.2/.test(nt.body), nt);
  await tap('#p35NoticeOk'); await page.waitForTimeout(200);
  want('notice closes', !(await open('p35Notice')), 'open');
  // the HUD ability tray in a run (meta on: Tempest + Chrono Field)
  await tap('#playBtn'); await page.waitForTimeout(400);
  await page.evaluate(() => { const G = NOVA.G; G.player.invuln = 1e9;   // 10 s of play; level-ups take their first card
    for (let i = 0; i < 80; i++) { if (G.state === 'levelup') { const c = document.querySelector('#cards .card:not(.is-off)'); if (c) c.click(); } else if (i < 60) NOVA.step(1 / 60, 10); } });
  await page.waitForTimeout(300);
  await page.evaluate(() => { NOVA.G.player.xpMult = 0;   // the game runs on during the screenshot: no level-up may open over the HUD
    for (let i = 0; i < 40 && NOVA.G.state === 'levelup'; i++) { const c = document.querySelector('#cards .card:not(.is-off)'); if (c) c.click(); } });
  await shot('13-hud-tray'); await check('hud-tray');
  const tr = await page.evaluate(() => { const t = document.getElementById('abilTray'), b = t.getBoundingClientRect(), x = document.getElementById('xpbar') || document.querySelector('.xp-bar');
    return { open: !t.classList.contains('hidden'), n: t.children.length, top: Math.round(b.top), bottom: Math.round(b.bottom), w: Math.round(b.width), h: innerHeight, xp: !!x }; });
  tr.state = await page.evaluate(() => NOVA.G.state);
  want('HUD tray (want 2 abilities, on screen, in play)', tr.open && tr.n === 2 && tr.top >= 0 && tr.bottom <= tr.h && tr.state === 'play', tr);
  // victory at wave 40, then the results card
  await page.evaluate(() => { const G = NOVA.G; G.wave = 39; G.waveT = 0; NOVA.advanceWave(); for (const e of G.enemies.slice()) if (e.boss && !e.dead) NOVA.killEnemy(e); NOVA.step(1 / 60, 2); NOVA.expShowVictory(); });
  await page.waitForTimeout(500); await shot('14-victory'); await check('victory'); await coinOfferCheck(page, fail, 'victory');
  await page.evaluate(() => NOVA.expeditionExtract()); await page.waitForTimeout(400); await shot('15-results'); await check('results'); await coinOfferCheck(page, fail, 'results');
  // a death (the ad revive offer)
  await tap('#claimBtn'); await page.waitForTimeout(500);   // Collect & Continue → the menu
  await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); }));
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.getElementById('playBtn').click(); const p = NOVA.G.player; NOVA.step(1 / 60, 30); p.invuln = 0; p.shield = 0; NOVA.hurtPlayer(1e9); NOVA.step(1 / 60, 30); });
  await page.waitForTimeout(400);
  want('death screen', await open('gameover'), 'hidden');
  await shot('16-death'); await check('death'); await coinOfferCheck(page, fail, 'death');
  const go = await page.evaluate(() => ({ dbl: !!document.getElementById('adDoubleBtn'), ads: [...document.querySelectorAll('#gameover button')].filter(b => getComputedStyle(b).display !== 'none' && b.querySelector('.ic-ad, .icw-ad')).map(b => b.id) }));
  want('death offers only the ad revive (no double-coins button)', !go.dbl && go.ads.length === 1 && go.ads[0] === 'adReviveBtn', go);
  await page.close();
  return { shots, fail };
}

// ---- Phase 3.5 · B screens (spec 13.4, 14.2 step 5) on the p3 fixture started at wave 1: Hardpoints 1/1/1 = caps 5 weapons / 5
// passives, a pool of 5, Tempest + Meteor equipped. Toasts are hidden before each shot (setup toasts would cover the cards).
function p35bFixture() { return p3Fixture(); }
async function phase35BShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p35b): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p35b): ' + m.text()); });
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && window.name !== 'p35bfix') {
    localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); window.name = 'p35bfix'; } } catch (_) {} }, JSON.stringify(p35bFixture()));
  const fail = [], shots = [], wide = VIEW.width >= 900;
  const shot = async (n) => { await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.visibility = 'hidden'; });
    await page.screenshot({ path: path.join(outDir, `${mode}-p35b-${n}.png`) }); shots.push(n); };
  const check = async (name) => { await layoutCheck(page, fail, 'p35b ' + name); await gemCheck(page, fail, 'p35b ' + name); };
  const tap = (sel) => page.evaluate((q) => { const el = document.querySelector(q); if (!el) throw new Error('no ' + q); el.click(); }, sel);
  const open = (id) => page.evaluate((i) => !document.getElementById(i).classList.contains('hidden'), id);
  const want = (name, ok, got) => { if (!ok) fail.push('p35b ' + name + ': ' + JSON.stringify(got)); };
  const tags = () => page.evaluate(() => [...document.querySelectorAll('#cards .card')].map(c => ({ tag: c.querySelector('.lvl').textContent.replace(/\u00a0/g, ' '), title: c.querySelector('h3').textContent })));
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForTimeout(2400);
  await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); }));
  await page.waitForTimeout(250);
  // 1. a level-up with 4 of 5 weapons and 2 of 5 passives: the slot line, NEW PASSIVE (Rapid Fire) and LAST SLOT (Aegis Shield) tags
  const lu = await page.evaluate(() => {
    document.getElementById('playBtn').click();
    const G = NOVA.G, p = G.player; p.invuln = 1e9; NOVA.step(1 / 60, 30);
    p.weapons = [{ key: 'blaster', level: 4 }, { key: 'nova', level: 3 }, { key: 'spread', level: 3 }, { key: 'orbit', level: 2 }];
    G.state = 'levelup'; G.pendingLevels = 9;
    for (const [k, n] of [['dmg', 3], ['hp', 2]]) for (let i = 0; i < n; i++) NOVA.applyCard({ kind: 'stat', key: k, weight: 2 });
    G.pendingLevels = 0; G.pickMode = 'level'; G.state = 'play';
    G.gems.push({ x: p.x, y: p.y, vx: 0, vy: 0, xp: p.xpNext * 1.2, r: 5 });
    for (let i = 0; i < 60 && G.state !== 'levelup'; i++) NOVA.step(1 / 60, 1);
    const dealt = G.state === 'levelup';
    NOVA.p35b.hand([{ kind: 'stat', key: 'fire', weight: 2 }, { kind: 'wlvl', key: 'nova', weight: 3 }, { kind: 'wnew', key: 'shield', weight: 2 }]);
    return { dealt, state: G.state, pool: NOVA.p35.pool().length, caps: NOVA.p35b.caps(), sub: document.getElementById('luSub').textContent, full: !!document.querySelector('#luSub .p35b-full') };
  });
  await page.waitForTimeout(700);                   // the cards' entrance animation
  const t1 = await tags();
  want('level-up dealt (want state levelup, a pool of 5, caps 5/5 holding 4/2)', lu.dealt && lu.pool === 5 && lu.caps.w === 5 && lu.caps.p === 5 && lu.caps.wHeld === 4 && lu.caps.pHeld === 2, lu);
  want('slot line (want "Weapons 4/5 · Passives 2/5", no full cap)', lu.sub === 'Weapons 4/5 · Passives 2/5' && !lu.full, lu.sub);
  want('NEW PASSIVE / LAST SLOT tags', t1.length === 3 && alike(t1[0].tag) === 'NEW PASSIVE' && alike(t1[2].tag) === 'NEW WEAPON · LAST SLOT' && !/^NEW/.test(alike(t1[1].tag)), t1);
  await shot('01-levelup'); await check('levelup');
  // 2. a late hand: every slot full and maxed (forceLate), the hand the game deals is Overflow / Ability Tune only; then a fixed one
  const lt = await page.evaluate(() => {
    const ids = NOVA.p35b.forceLate(), dealt = NOVA.rollCards();
    const L = NOVA.p35b.late(), by = (k, key) => L.find(c => c.kind === k && c.key === key);
    NOVA.p35b.hand([by('overflow', 'dmg'), by('abtune', 'tempest'), by('overflow', 'hp')].filter(Boolean));
    return { ids, dealt: dealt.map(c => c.kind + '.' + c.key), allLate: dealt.length === 3 && dealt.every(c => c.kind === 'overflow' || c.kind === 'abtune'),
      sub: document.getElementById('luSub').textContent, caps: NOVA.p35b.caps() };
  });
  await page.waitForTimeout(700);
  const t2 = await tags();
  want('late hand dealt (want 3 cards, Overflow / Ability Tune only)', lt.allLate && lt.ids.some(x => /^ov\./.test(x)) && lt.ids.some(x => /^at\./.test(x)), lt);
  want('slot line at full caps', lt.sub === 'Weapons 5/5 · full · Passives 5/5 · full', lt.sub);
  want('late cards (want Overflow · Amplify 1/6, Tempest Tune 1/3, Overflow · Reinforce)', t2.length === 3 && t2[0].title === 'Overflow · Amplify' && alike(t2[0].tag) === 'OVERFLOW 1/6'
    && / Tune$/.test(t2[1].title) && alike(t2[1].tag) === 'ULTIMATE TUNE 1/3' && /^Overflow · /.test(t2[2].title) && /^OVERFLOW 1\/\d$/.test(alike(t2[2].tag)), t2);
  await shot('02-late-hand'); await check('late-hand');
  // 3. take Overflow · Amplify, back to play, then pause: the strip (chips + 5 weapon tiles)
  await page.evaluate(() => { const G = NOVA.G; document.querySelector('#cards .card').click();
    for (let g = 0; g < 12 && G.state !== 'play'; g++) { if (G.state === 'cache' && NOVA.p2) NOVA.p2.pickCache(0); else if (G.state === 'levelup') NOVA.applyCard(G.pendingCards.find(c => !c.off)); }
    NOVA.step(1 / 60, 5); document.getElementById('pauseBtn').click(); });
  await page.waitForTimeout(400);
  const pm = await page.evaluate(() => { const ov = document.getElementById('pause'), rs = document.getElementById('resumeBtn').getBoundingClientRect();
    return { open: !ov.classList.contains('hidden'), state: NOVA.G.state, of: NOVA.G.player.p35of, chips: document.querySelector('#pauseBuild .pb-chips').textContent,
      tiles: document.querySelectorAll('#pauseBuild .pb-w').length, scrollH: ov.scrollHeight, clientH: ov.clientHeight, resume: [Math.round(rs.top), Math.round(rs.bottom)], h: innerHeight }; });
  want('pause strip (want chips "Weapons 5/5·Passives 5/5·Ultimates 2/2", 5 tiles, Overflow taken)', pm.open && pm.state === 'pause' && pm.chips === 'Weapons 5/5·Passives 5/5·Ultimates 2/2'
    && pm.tiles === 5 && pm.of && pm.of.dmg === 1, pm);
  await shot('03-pause'); await check('pause');
  want('pause fits without scrolling (since 2.4 also in landscape, where the build sits beside the buttons)', pm.scrollH <= pm.clientH + 1 && pm.resume[0] >= 0 && pm.resume[1] <= pm.h, pm);
  // 4. the Build view over the pause card (z 31 > 20): eyebrow, rows; phone = Build | Combos tabs, desktop = two 440 px columns
  await tap('#pauseBuildBtn'); await page.waitForTimeout(400);
  const bv = await page.evaluate(() => { const v = document.getElementById('buildView'), B = document.getElementById('bvBuild'), C = document.getElementById('bvCombos');
    const vis = (e) => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0;
    return { open: !v.classList.contains('hidden'), state: NOVA.G.state, eyebrow: document.getElementById('bvEyebrow').textContent,
      z: [+getComputedStyle(v).zIndex, +getComputedStyle(document.getElementById('pause')).zIndex], rows: [...B.querySelectorAll('.bv-row .bv-t > b')].map(e => e.textContent),
      wnames: [].concat(...Object.values(NOVA.WEAPONS).map(d => [d.name].concat(d.evolve ? [d.evolve.name] : []))),
      tabs: vis(document.querySelector('.bv-tabs')), b: vis(B), c: vis(C), sel: [...document.querySelectorAll('#buildView [role=tab]')].map(t => t.getAttribute('aria-selected')).join(','),
      cols: [B, C].map(e => Math.round(e.getBoundingClientRect().width)), sheet: Math.round(document.querySelector('.bv-sheet').getBoundingClientRect().height) }; });
  want('build view open over the pause card, run paused', bv.open && bv.state === 'pause' && bv.z[0] > bv.z[1], bv);
  want('build eyebrow (want "Run build · Wave N · Lv L")', /^Run build · Wave \d+ · Lv \d+$/i.test(bv.eyebrow), bv.eyebrow);
  want('build rows (want the 5 weapons first, then the passives and abilities)', bv.rows.length >= 12 && bv.rows.slice(0, 5).every(n => bv.wnames.includes(n.split(' · ')[0])) && !bv.wnames.includes(bv.rows[5]), bv.rows);
  delete bv.wnames;
  if (wide) want('desktop: two 440 px columns, no tabs, sheet <= 720', bv.b && bv.c && !bv.tabs && bv.cols[0] === 440 && bv.cols[1] === 440 && bv.sheet <= 720, bv);
  else want('phone: the Build tab (aria-selected), Combos hidden', bv.tabs && bv.b && !bv.c && bv.sel === 'true,false', bv);
  await shot('04-build'); await check('build');
  // 5. the Combos tab (phone) / column (desktop), then the "Not in your pool" group opened
  if (!wide) { await tap('#bvTabCombos'); await page.waitForTimeout(250); }
  const cb = await page.evaluate(() => ({ sel: [...document.querySelectorAll('#buildView [role=tab]')].map(t => t.getAttribute('aria-selected')).join(','), tab: NOVA.G.p35bTab,
    combos: document.querySelectorAll('#bvCombos .bv-combo').length, vis: getComputedStyle(document.getElementById('bvCombos')).display !== 'none', out: !!document.querySelector('#bvCombos details') }));
  want('combos (want the tab selected on phones, rows shown)', cb.vis && cb.combos >= 3 && (wide || (cb.sel === 'false,true' && cb.tab === 'combos')), cb);
  await shot('05-combos'); await check('combos');
  await page.evaluate(() => { const d = document.querySelector('#bvCombos details'); if (d) d.open = true;
    const sc = innerWidth >= 900 ? document.getElementById('bvCombos') : document.getElementById('buildView'); sc.scrollTop = sc.scrollHeight; });
  await page.waitForTimeout(200);
  await shot('06-combos-more'); await check('combos-more');
  // 6. Escape / Android back: the first closes the view (the pause card stays), the second resumes
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const e1 = { bv: await open('buildView'), pause: await open('pause'), state: await page.evaluate(() => NOVA.G.state) };
  want('Escape 1 closes the Build view, the pause card stays', !e1.bv && e1.pause && e1.state === 'pause', e1);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const e2 = { pause: await open('pause'), state: await page.evaluate(() => NOVA.G.state) };
  want('Escape 2 resumes', !e2.pause && e2.state === 'play', e2);
  await page.close();
  return { shots, fail };
}

// ---- Phase 4 · A screens (spec 4.1.5 / 4.1.7) on the Phase 3 fixture (a 2.2 save: the 2.3 migration runs, nothing to grandfather)
async function phase4AShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p4a): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p4a): ' + m.text()); });
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && window.name !== 'p4afix') {
    localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); window.name = 'p4afix'; } } catch (_) {} }, JSON.stringify(p3Fixture()));
  const fail = [], shots = [];
  const shot = async (n) => { await page.screenshot({ path: path.join(outDir, `${mode}-p4a-${n}.png`) }); shots.push(n); };
  const check = async (name) => { await layoutCheck(page, fail, name); await gemCheck(page, fail, name); await coinOfferCheck(page, fail, name); };
  const want = (name, ok, got) => { if (!ok) fail.push(name + ': ' + JSON.stringify(got)); };
  const toastNow = () => page.evaluate(() => document.getElementById('toast').textContent.replace(/\s+/g, ' ').trim());
  await page.goto('file://' + path.join(root, 'index.html') + '#seed=5'); await page.waitForTimeout(2400);
  await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); }));
  // 1. the Store: a pending Fast Forward Pack (PENDING, ··· disabled until the store confirms), the Restore row, the disclaimer
  await page.click('#premiumBtn'); await page.waitForTimeout(300);
  await page.evaluate(() => { NOVA.p4.simNext('pending'); document.querySelector('#iapList [data-p35buy="ffPack"]').click(); });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.getElementById('p35pack').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  const row = () => page.evaluate(() => { const r = document.getElementById('p35pack'), b = r.querySelector('button'), x = document.querySelector('#premiumshop [data-p4restore]');
    return { h: r.querySelector('h4').textContent.replace(/\s+/g, ' ').trim(), b: b.textContent.trim(), dis: b.disabled, restore: x && x.textContent.trim(),
      disc: document.querySelector('#premiumshop .disclaimer').textContent.replace(/\s+/g, ' ').trim() }; });
  const st = await row();
  want('pending row (want "Fast Forward Pack PENDING", ··· disabled)', alike(st.h) === alike('Fast Forward Pack PENDING') && st.b === '···' && st.dis, st);
  want('Restore row', st.restore === 'Restore purchases ›', st.restore);
  want('disclaimer (4.1.5)', st.disc === 'Purchases and ads are simulated in this build. Coins, ships, weapons and power are never sold.', st.disc);
  want('pending toast', (await toastNow()) === 'Payment pending. Fast Forward Pack unlocks when the store confirms it.', await toastNow());
  await shot('1-store-pending'); await check('store-pending');
  await page.waitForFunction(() => NOVA.p4.pending().length === 0, null, { timeout: 8000 }).catch(() => {});   // the store confirms after 5 s
  await page.waitForTimeout(200);
  const g = await row(), gt = await toastNow();
  want('granted later (want OWNED and the thank-you toast)', /OWNED$/.test(alike(g.b)) && !/PENDING/.test(alike(g.h)) && gt === 'Fast Forward Pack unlocked — thank you!', [g, gt]);
  await shot('2-store-granted'); await check('store-granted');
  // 2. a refund: the Ad-Free Pass is bought, then refunded by the store → the one-time notice
  await page.evaluate(() => NOVA.p4.buy('nova.adfree'));
  await page.evaluate(() => NOVA.p4.simRevoke('nova.adfree')); await page.waitForTimeout(1300);
  const nt = await page.evaluate(() => ({ vis: !document.getElementById('p35Notice').classList.contains('hidden'), t: document.getElementById('p35NoticeTitle').textContent.trim(),
    b: document.getElementById('p35NoticeBody').textContent.replace(/\s+/g, ' ').trim(), ok: document.getElementById('p35NoticeOk').textContent.trim() }));
  want('refund notice (4.1.7)', nt.vis && nt.t === 'A purchase was refunded' && nt.b === 'Ad-Free Pass: its benefit is off on this device. Everything you earned in play stays yours.' && nt.ok === 'OK', nt);
  await shot('3-refund-notice'); await check('refund-notice');
  await page.click('#p35NoticeOk'); await page.waitForTimeout(200);
  await page.click('[data-close="premiumshop"]'); await page.waitForTimeout(250);
  // 3. the revive ad over the results (the only ad; game audio muted), then the revive
  await page.click('#playBtn'); await page.waitForTimeout(800);
  await page.evaluate(() => { NOVA.G.player.invuln = 1e9; document.getElementById('quitBtn').click(); }); await page.waitForTimeout(400);
  await page.click('#adReviveBtn'); await page.waitForTimeout(700);
  const ad = await page.evaluate(() => ({ ov: !document.getElementById('adOverlay').classList.contains('hidden'), muted: NOVA.p4.adMuted(), state: NOVA.G.state }));
  want('revive ad on screen, game audio muted, still on the results', ad.ov && ad.muted && ad.state === 'gameover', ad);
  await shot('4-revive-ad'); await check('revive-ad');
  await page.waitForTimeout(2200);
  const rv = await page.evaluate(() => ({ state: NOVA.G.state, ad: NOVA.G.adRevived }));
  want('revived after the ad', rv.state === 'play' && rv.ad && (await toastNow()) === 'Free revive!', [rv, await toastNow()]);
  await page.close();
  return { shots, fail };
}

// ---- Phase 4 · A2 (4.1.8): Settings → Data & privacy, the import summary, an error
async function phase4XShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p4x): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p4x): ' + m.text()); });
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && window.name !== 'p4xfix') {
    localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); window.name = 'p4xfix'; } } catch (_) {} }, JSON.stringify(p3Fixture()));
  const fail = [], shots = [];
  const shot = async (n) => { await page.screenshot({ path: path.join(outDir, `${mode}-p4x-${n}.png`) }); shots.push(n); };
  const check = async (name) => { await layoutCheck(page, fail, name); await gemCheck(page, fail, name); };
  const want = (name, ok, got) => { if (!ok) fail.push(name + ': ' + JSON.stringify(got)); };
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForTimeout(2400);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); })); await page.waitForTimeout(150); }
  // 1. Settings: the Data & privacy row
  await page.click('#settingsBtn'); await page.waitForTimeout(300);
  const row = await page.evaluate(() => { const r = document.getElementById('setData'); r.scrollIntoView({ block: 'center' }); return r.innerText.replace(/\s+/g, ' ').trim(); });
  want('Settings row', row === 'Data & privacy Transfer code, purchases, analytics ›', row);
  await page.waitForTimeout(150); await shot('1-settings-row'); await check('settings-row');
  // 2. the sheet over Settings
  await page.click('#setData'); await page.waitForTimeout(400);
  const sh = await page.evaluate(() => { const el = document.getElementById('p4Data'), c = el.querySelector('.modal-card');
    return { vis: !el.classList.contains('hidden'), top: [...document.querySelectorAll('.screen.overlay:not(.hidden)')].sort((a, b) => (+getComputedStyle(b).zIndex || 0) - (+getComputedStyle(a).zIndex || 0))[0].id,
      text: c.innerText.replace(/\s+/g, ' ').trim(), undo: !document.getElementById('p4xUndo').classList.contains('hidden'), restore: c.querySelector('[data-p4restore]').textContent.trim() }; });
  want('the sheet is the top screen', sh.vis && sh.top === 'p4Data', sh.top);
  for (const t of ['DATA & PRIVACY', 'MOVE YOUR PROGRESS', 'A transfer code holds your whole save. Paste it on another device to continue there.', 'COPY CODE', 'SAVE AS FILE',
    'Include run history (longer code)', 'PASTE A CODE…', 'PURCHASES', 'Purchases follow your store account: on the new device, tap Restore purchases.', 'ANALYTICS',
    'Off. This build has no analytics: nothing leaves your device.'].concat(opt.theme ? [] : ['DONE'])) want('sheet text "' + t + '"', alike(sh.text).indexOf(alike(t)) >= 0, sh.text.slice(0, 80));
  want('no Undo link before an import', !sh.undo, sh.undo); want('Restore link', sh.restore === 'Restore purchases ›', sh.restore);
  await shot('2-sheet'); await check('sheet');
  // 3. the import summary for another device's code (more coins, ships, clears and time than this one)
  const code = await page.evaluate(() => NOVA.p4.xferEncode(false, { save: Object.assign(JSON.parse(JSON.stringify(NOVA.save)), { sid: 'S0000000000AB', coins: 1234567, playSec: 41 * 3600 + 300,
    ships: ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'], exp: Object.assign({}, NOVA.save.exp, { clears: 23 }) }) }));
  await page.click('#p4xPaste'); await page.fill('#p4xCode', code); await page.click('#p4xCheck'); await page.waitForTimeout(250);
  const sm = await page.evaluate(() => { document.getElementById('p4xSum').scrollIntoView({ block: 'center' }); const d = new Date(), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return { head: document.getElementById('p4xSumHead').textContent, line: document.getElementById('p4xSumLine').textContent, today: M[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(), gv: NOVA.version || document.querySelector('.version').textContent.slice(1),
      go: document.getElementById('p4xGo').textContent.trim(), err: !document.getElementById('p4xErr').classList.contains('hidden') }; });
  want('summary', sm.head === 'Code from ' + sm.today + ' · NOVA v' + sm.gv && sm.line === '1,234,567 coins · 5 ships · 23 clears · 41 h played' && sm.go === 'Replace my progress' && !sm.err, sm);
  await page.waitForTimeout(150); await shot('3-summary'); await check('summary');
  // 4. an error: the code cut short (E2)
  await page.fill('#p4xCode', code.slice(0, 400)); await page.click('#p4xCheck'); await page.waitForTimeout(200);
  const er = await page.evaluate(() => { document.getElementById('p4xErr').scrollIntoView({ block: 'center' });
    return { t: document.getElementById('p4xErr').textContent, vis: !document.getElementById('p4xErr').classList.contains('hidden'), sum: !document.getElementById('p4xSum').classList.contains('hidden') }; });
  want('error E2', er.vis && !er.sum && er.t === 'The code is incomplete. Copy the whole code and try again.', er);
  await page.waitForTimeout(150); await shot('4-error'); await check('error');
  await page.close();
  return { shots, fail };
}

// ---- Phase 4 · B (4.3.9): the Weekly tab with and without rivals, the first banner, the results and the victory screen of a weekly run.
// The clock stands in 2030-W44, one of the weeks with the longest rules (Elite Hunt + Ironclad); weekly.js measures all 261 weeks at 320 px.
async function phase4WShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p4w): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p4w): ' + m.text()); });
  await page.addInitScript(([sv, at]) => {
    const RD = Date, off = at - RD.now(); window.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + off); } static now() { return RD.now() + off; } };
    try { if (location.protocol === 'file:' && window.name !== 'p4wfix') { localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); window.name = 'p4wfix'; } } catch (_) {}
  }, [JSON.stringify(Object.assign(p3Fixture(), { login: { last: '2030-10-31', streak: 3 } })), new Date(2030, 9, 31, 12).getTime()]);
  const fail = [], shots = [];
  const shot = async (n) => { await page.screenshot({ path: path.join(outDir, `${mode}-p4w-${n}.png`) }); shots.push(n); };
  const want = (name, ok, got) => { if (!ok) fail.push(name + ': ' + JSON.stringify(got)); };
  const tabs = () => page.evaluate(() => { const t = [...document.querySelectorAll('#goals .tabs .tab:not(.hidden)')], r = t.map(x => x.getBoundingClientRect()), row = document.querySelector('#goals .tabs').getBoundingClientRect();
    return { n: t.length, one: r.every(x => Math.abs(x.top - r[0].top) < 1), cut: t.filter(x => { if (!document.documentElement.dataset.theme) return x.scrollWidth > x.clientWidth + 1; const g = document.createRange(), b = x.getBoundingClientRect(); g.selectNodeContents(x.firstChild); const q = g.getBoundingClientRect(); return q.left < b.left - 0.5 || q.right > b.right + 0.5; }).map(x => x.textContent.trim()), out: r.some(x => x.left < row.left - 0.5 || x.right > row.right + 0.5),
      lap: r.some((x, i) => i && x.left < r[i - 1].right - 0.5), lines: t.filter(x => x.getClientRects().length && x.offsetHeight > 60).length }; });
  const check = async (name) => { await layoutCheck(page, fail, name); await gemCheck(page, fail, name); await coinOfferCheck(page, fail, name); if (/tab/.test(name)) { const t = await tabs(); want(name + ': 5 tabs in one row, none cut', t.n === 5 && t.one && !t.cut.length && !t.out && !t.lap && !t.lines, t); } };
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForTimeout(2400);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); })); await page.waitForTimeout(150); }
  // 1. the menu tile and the tab, never flown, no rivals
  const m = await page.evaluate(() => { const s = document.getElementById('goalsSub'), b = document.getElementById('goalsBadge'); return { cut: s.scrollWidth > s.clientWidth + 1, dot: !b.classList.contains('hidden'), txt: s.textContent.replace(/\s/g, ' ') }; });
  want('menu tile: label whole, a badge while the weekly waits', !m.cut && m.dot && m.txt === 'Daily · Weekly · Board', m); await shot('0-menu');
  await page.click('#goalsBtn'); await page.waitForTimeout(350); const d = await page.evaluate(() => !document.getElementById('tabBadgeWeek').classList.contains('hidden')); want('dot on the Weekly tab', d, d); await check('daily-tab');
  await page.click('#weekTab'); await page.waitForTimeout(350);
  const t1 = await page.evaluate(() => { const f = document.querySelector('#weekPane [data-wk=fly]').getBoundingClientRect(); return { text: document.getElementById('weekPane').innerText.replace(/\s+/g, ' '), fly: Math.round(f.bottom), h: innerHeight, dot: !document.getElementById('tabBadgeWeek').classList.contains('hidden') }; });
  for (const x of ['WEEK 44 · OCT 28 – NOV 3', 'VANGUARD', 'LENT', 'Tempest', 'Elite Hunt:', 'Ironclad:', 'FLY THIS WEEK', 'Bronze', 'Clear it', 'RIVALS THIS WEEK', 'Callsign']) want('Weekly tab "' + x + '"', t1.text.toLowerCase().indexOf(x.toLowerCase()) >= 0, t1.text.slice(0, 160));
  want('FLY THIS WEEK is on the first screen', mode === 'landscape' || t1.fly <= t1.h, t1); want('the dot is gone', !t1.dot, t1.dot);
  await shot('1-tab'); await check('weekly-tab');
  // 2. a run: the first banner, a fall in wave 28, the results card
  await page.click('#weekPane [data-wk=fly]'); await page.waitForTimeout(500);
  const bn = await page.evaluate(() => { const b = document.querySelector('.wave-banner .wb-sub'); const r = b && b.getBoundingClientRect(); return { t: b && b.textContent, in: !!r && r.left >= 0 && r.right <= innerWidth }; });
  want('first banner', /^Week 44 · Elite Hunt · Ironclad$/i.test(bn.t || '') && bn.in, bn); await shot('2-banner');
  await page.evaluate(() => { const G = NOVA.G; G.enemies.length = 0; G.wave = 28; G.bestWave = 28; G.runWaves = 27; G.kills = 4180; G.time = 566; G.runCoins = 1240; G.player.phoenixUsed = true; for (let i = 0; i < 40 && G.state !== 'gameover'; i++) { G.player.invuln = 0; G.player.shield = 0; NOVA.hurtPlayer(1e9); } });
  await page.waitForTimeout(700); const r1 = await page.evaluate(() => { const e = document.getElementById('gameover'), s = document.querySelector('.wk-score b'); return { t: e.innerText.replace(/\s+/g, ' '), s: s && s.textContent, lit: document.querySelectorAll('#goWeek .wk-medal.got').length }; });
  want('results of a fall', r1.s === '27,418' && r1.lit === 2 && /WEEKLY · WEEK 44 · VANGUARD/i.test(r1.t) && /Next: Gold · reach wave 31/.test(r1.t) && !/revive/i.test(r1.t), r1); await shot('3-results'); await check('weekly results');
  // 3. back in the tab, with rivals and a past week
  await page.click('#claimBtn'); await page.waitForTimeout(500);
  await page.evaluate(() => { const W = NOVA.p4.weekly, mk = (id, cs, w, t, k, cleared) => { const s = W.setup(id); return W.encode({ id, gen: s.gen, setup: s.hash, ship: s.ship, cleared, w, t, k, cs, wpn: [{ key: 'missile', lv: 7, evo: true }, { key: 'nova', lv: 6, fork: 'sunder' }, { key: 'orbit', lv: 5, fork: 'twin' }, { key: 'laser', lv: 7, fork: 'prism' }, { key: 'shield', lv: 7 }] }); };
    W.add(mk('2030-W44', 'WWWWWWWWWW', 40, 812, 9120, true)); W.add(mk('2030-W44', 'MAX-10-AB', 22, 455, 3911, false)); W.add(mk('2030-W43', 'ORION_99', 33, 600, 5200, false)); W.tab(); document.querySelector('#weekPane [data-wk=riv]').click(); document.querySelector('.wk-past').open = true; });
  await page.waitForTimeout(250); await shot('4-tab-flown');
  const t2 = await page.evaluate(() => { const g = document.getElementById('goals'); document.querySelector('#weekPane .wk-list').scrollIntoView({ block: 'start' }); return { rows: document.querySelectorAll('#weekPane > .wk-list > .wk-riv').length, best: document.querySelector('.wk-best b').textContent, cut: [...document.querySelectorAll('.wk-riv .cs, .wk-riv b')].filter(x => x.scrollWidth > x.clientWidth + 1 && !/^W+$/.test(x.textContent)).map(x => x.textContent) }; });   // ten Ws may end in dots
  want('the tab after the run', t2.rows === 3 && t2.best === '27,418' && !t2.cut.length, t2); await page.waitForTimeout(150); await shot('5-rivals'); await check('weekly-tab with rivals');
  await page.evaluate(() => document.querySelector('#weekPane [data-wk=paste]').click()); await page.waitForTimeout(100); await page.fill('#p4wIn', 'NW1-WRONG'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  want('an error under Paste result', await page.evaluate(() => (document.querySelector('#weekPane .p4d-err') || {}).textContent) === 'The result code is damaged. Copy it again.' || await page.evaluate(() => (document.querySelector('#weekPane .p4d-err') || {}).textContent) === "That isn't a NOVA weekly result.", 'none'); await shot('6-paste'); await check('weekly-tab paste');
  // 4. the finale of a weekly run
  await page.evaluate(() => { document.querySelector('#weekPane [data-wk=no]').click(); document.querySelector('#weekPane [data-wk=fly]').click(); }); await page.waitForTimeout(250);
  await page.evaluate(() => { const G = NOVA.G; G.enemies.length = 0; G.wave = 39; G.bestWave = 39; G.runWaves = 38; G.time = 700; G.kills = 6100; G.runCoins = 1500; G.waveT = 1e9; G.player.damageMult = 1e6;
    for (let i = 0; i < 9000 && G.state !== 'victory'; i++) { G.player.invuln = 5; if (G.state === 'levelup') NOVA.applyCard(G.pendingCards.find(c => !c.off)); else if (G.state === 'cache') NOVA.p2.pickCache(-1); else { NOVA.step(1 / 60, 1); for (const e of G.enemies.slice()) if (!e.dead && e.boss) NOVA.dealDamage(e, 1e12); } } });
  await page.waitForTimeout(3000); const v = await page.evaluate(() => { const e = document.getElementById('victory'); return { on: !e.classList.contains('hidden'), t: e.innerText.replace(/\s+/g, ' '), end: getComputedStyle(document.getElementById('vEndless')).display }; });
  want('weekly victory', v.on && /WEEKLY · WEEK 44/i.test(v.t) && /Weekly score/i.test(v.t) && /Platinum medal/i.test(v.t) && v.end === 'none' && !/Expeditions cleared/i.test(v.t), v); await shot('7-victory'); await check('weekly victory');
  await page.evaluate(() => { const g = document.getElementById('victory'); document.getElementById('vExtract').click(); }); await page.waitForTimeout(450); await shot('8-extracted'); await check('weekly clear results');
  await page.close();
  return { shots, fail };
}

// ---- Phase 4 · B3 (4.5.3): the Flight Log and its looks, on the fixture with 5 marks (3,300 points) of which 3 were seen
async function phase4LShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p4l): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p4l): ' + m.text()); });
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && window.name !== 'p4lfix') { localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); window.name = 'p4lfix'; } } catch (_) {} },
    JSON.stringify(Object.assign(p3Fixture(), { p4: { fl: { lp: 3300, seen: 3, ret: 0 } } })));
  const fail = [], shots = [];
  const shot = async (n) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(outDir, `${mode}-p4l-${n}.png`) }); shots.push(n); };
  const want = (name, ok, got) => { if (!ok) fail.push(name + ': ' + JSON.stringify(got)); };
  const check = async (name) => { await layoutCheck(page, fail, name); await gemCheck(page, fail, name); };
  const cut = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 30)), sel);
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForTimeout(2400);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); })); await page.waitForTimeout(150); }
  // 1. two marks nobody has seen: a dot on the Hangar tile
  const dot = () => page.evaluate(() => !document.getElementById('hangarBadge').classList.contains('hidden')), d1 = await dot(); want('dot on the Hangar tile', d1, d1); await shot('1-menu');
  // 2. the panel over the ships; the first ship is still on the first screen (not on a phone on its side)
  await page.click('#hangarBtn'); await page.waitForTimeout(300);
  const p = await page.evaluate(() => { const e = document.getElementById('p4LogPanel'), s = document.querySelector('#hangar .upgrade-item, #hangar .ship-card, #shipList > *'); return { t: e.innerText.replace(/\s+/g, ' '), bottom: Math.round(e.getBoundingClientRect().bottom), ship: s ? Math.round(s.getBoundingClientRect().top) : null, h: innerHeight }; });
  want('the panel', /FLIGHT LOG ?MARK 5 OF 24/i.test(p.t) && /2 new rewards/.test(p.t) && /Open the log/i.test(p.t) && (mode === 'landscape' || (p.ship != null && p.ship < p.h * 0.6)), p); await shot('2-hangar'); await check('Hangar with the log panel');
  // 3. the sheet: 24 rows, nothing cut, the dot is gone; equipping one of each kind that mark 5 has
  await page.click('#p4LogBtn'); await page.waitForTimeout(300); const c1 = await cut('#flightLog .fl-row *, #flHead *'), rows = await page.evaluate(() => [document.querySelectorAll('.fl-row').length, document.querySelectorAll('.fl-row.new').length, document.querySelectorAll('.fl-row.locked').length]);
  want('24 rows, 2 new, 19 locked, no text cut', JSON.stringify(rows) === '[24,2,19]' && !c1.length, [rows, c1]); await shot('3-log'); await check('Flight Log');
  for (const c of ['trail.ion', 'frame.brass', 'tint.lime', 'kfx.sparks', 'bg.ion']) await page.click('[data-cos="' + c + '"]');
  const on = await page.evaluate(() => [...document.querySelectorAll('.fl-row.selected-ship button')].map(b => b.textContent.trim())); want('five looks equipped', on.length === 5 && on.every(t => /^TAKE OFF$/i.test(t)), on); await shot('4-log-equipped'); await check('Flight Log, equipped');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(1600); const d2 = await dot(); want('no dot after the log was open', !d2, d2); await shot('5-menu-backdrop'); await check('menu, Ion Belt');
  // 4. a run with every look on
  await page.click('#playBtn'); await page.waitForTimeout(300); await page.evaluate(() => { const G = NOVA.G; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' })); for (let i = 0; i < 1500; i++) { if (G.state === 'levelup') NOVA.applyCard(G.pendingCards.find(c => !c.off)); G.player.invuln = 5; NOVA.step(1 / 60, 1); } window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowUp' })); });
  const hud = await page.evaluate(() => { const b = document.querySelector('.hud-bars'), r = b.getBoundingClientRect(); return { cls: b.className, in: r.left >= 0 && r.right <= innerWidth, tint: [...new Set(NOVA.G.bullets.map(x => x.color))], state: NOVA.G.state }; });
  want('the run wears them', /fr-brass/.test(hud.cls) && hud.in, hud); await shot('6-play'); await gemCheck(page, fail, 'play with looks');
  // 5. a full volume and the 7 swatches
  await page.evaluate(() => { NOVA.quitToMenu ? NOVA.quitToMenu() : 0; NOVA.G.state = 'menu'; document.getElementById('hud').classList.add('hidden'); document.getElementById('menu').classList.remove('hidden'); NOVA.p4.log.add(60000); document.getElementById('hangarBtn').click(); }); await page.waitForTimeout(300);
  const sw = await page.evaluate(() => [...document.querySelectorAll('#hangar .sw-set')].map(e => { const t = [...e.children].map(c => { const r = c.getBoundingClientRect(); return Math.round((r.top + r.bottom) / 2); }); return [t.length, new Set(t).size]; })); want('7 paint swatches in one row for every owned ship', sw.length >= 3 && sw.every(x => x[0] === 7 && x[1] === 1), sw);
  await page.click('#p4LogBtn'); await page.waitForTimeout(300); const f = await page.evaluate(() => { const e = document.getElementById('flightLog'); e.scrollTop = 0; return { t: document.getElementById('flHead').innerText.replace(/\s+/g, ' '), locked: document.querySelectorAll('.fl-row.locked').length }; });
  want('a full volume', /MARK 24 OF 24/i.test(f.t) && /Volume 1 complete/i.test(f.t) && f.locked === 0, f); await shot('7-log-full'); await check('Flight Log, full');
  await page.close();
  return { shots, fail };
}

// ---- Phase 4 · A3 (4.2.1, 4.2.5): the consent prompt through NOVA.p4.setProvider (the build itself has no provider)
async function phase4NShots(browser, errors) {
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: 1, hasTouch: mode !== 'desktop' });
  page.on('pageerror', e => errors.push('pageerror (p4n): ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console (p4n): ' + m.text()); });
  const fail = [], shots = [];
  const shot = async (n) => { await page.screenshot({ path: path.join(outDir, `${mode}-p4n-${n}.png`) }); shots.push(n); };
  const check = async (name) => { await layoutCheck(page, fail, name); await gemCheck(page, fail, name); };
  const want = (name, ok, got) => { if (!ok) fail.push(name + ': ' + JSON.stringify(got)); };
  const up = () => page.evaluate(() => !document.getElementById('p4Consent').classList.contains('hidden'));
  // the prompt waits for a quiet menu (it looks every 2 s and lets a toast go first): where it must not come, the test waits as long as where it must
  const ASK_MS = 6000, never = async () => { await page.waitForTimeout(ASK_MS); return !await up(); };
  const asked = async () => {                      // the moment it is up, a tap lands on "Share statistics" (it was meant for PLAY, which lies under it on a small phone): no answer
    const r = await page.evaluate((ms) => new Promise(res => {
      const el = document.getElementById('p4Consent'), on = () => !el.classList.contains('hidden'), hit = () => { mo.disconnect(); clearTimeout(t); document.getElementById('p4ConsentYes').click(); res(true); };
      const mo = new MutationObserver(() => { if (on()) hit(); }), t = setTimeout(() => { mo.disconnect(); res(false); }, ms);
      mo.observe(el, { attributes: true, attributeFilter: ['class'] }); if (on()) hit();
    }), ASK_MS);
    await page.waitForTimeout(900); if (r && !await up()) fail.push('a tap as the prompt comes up counts as an answer: ' + JSON.stringify(await consent())); return r;   // 900 ms: the entry animation and P4_AN_GUARD
  };
  const consent = () => page.evaluate(() => { const c = NOVA.save.consent, d = JSON.parse(localStorage.getItem('nova_survivor_save_v2')).consent; return { an: c.an, prov: c.prov, n: c.n | 0, at: c.at, stored: JSON.stringify(c) === JSON.stringify(d) }; });
  const provider = (p) => page.evaluate((x) => NOVA.p4.setProvider(x), p);
  const run = async (name) => {                    // a short run: PLAY, a death, Collect; the prompt must not come before the menu
    await page.click('#playBtn'); await page.waitForTimeout(700); const a = await up();
    await page.evaluate(() => { for (let i = 0; i < 20 && NOVA.G.state === 'play'; i++) { const p = NOVA.G.player; p.invuln = 0; p.shield = 0; NOVA.hurtPlayer(1e9); NOVA.step(1 / 60, 6); } });
    await page.waitForTimeout(900); const b = await up(), st = await page.evaluate(() => NOVA.G.state);
    want(name + ': no prompt in the run or on the results', !a && !b && st === 'gameover', [a, b, st]);
    await page.click('#claimBtn');
  };
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForTimeout(2400);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); })); await page.waitForTimeout(150); }
  // without a provider: a run, and nothing asks
  await run('no provider');
  want('no provider: no prompt', await never() && (await consent()).an === 'unset', await consent());
  want('no provider: no switch in Settings', await page.evaluate(() => { document.getElementById('settingsBtn').click(); document.getElementById('setData').click(); const r = !document.getElementById('p4AnSwitch') && document.getElementById('p4AnBox').innerText.trim();
    for (const id of ['p4Data', 'settings']) document.querySelector('[data-close="' + id + '"]').click(); return r; }) === 'Off. This build has no analytics: nothing leaves your device.', 'the Off text');
  // with one: not on the menu by itself, but after the next run
  await provider('Test'); want('a provider alone asks nothing', await never(), 'shown');
  await run('run 1'); want('run 1: the prompt', await asked(), 'not shown');
  const pr = await page.evaluate(() => { const el = document.getElementById('p4Consent'), c = el.querySelector('.modal-card').getBoundingClientRect(), t = (id) => document.getElementById(id).textContent.trim();
    const b = ['p4ConsentNo', 'p4ConsentYes'].map(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(), s = getComputedStyle(e);
      return { t: e.textContent.trim(), size: [r.width, r.height, r.top].map(x => Math.round(x * 2) / 2).join('×'), look: [s.fontSize, s.fontWeight, s.color, s.backgroundImage, s.backgroundColor, s.borderColor, s.boxShadow, s.opacity].join(' | '), in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, cut: e.scrollWidth > e.clientWidth + 1 }; });
    return { title: t('p4ConsentTitle'), body: t('p4ConsentBody'), b, card: c.top >= 0 && c.bottom <= innerHeight && c.left >= 0 && c.right <= innerWidth, scroll: el.scrollHeight > el.clientHeight + 1,
      top: [...document.querySelectorAll('.screen.overlay:not(.hidden)')].sort((x, y) => (+getComputedStyle(y).zIndex || 0) - (+getComputedStyle(x).zIndex || 0)).map(x => x.id)[0], onBtn: document.activeElement && document.activeElement.tagName === 'BUTTON' }; });
  want('prompt title', pr.title === 'Help improve NOVA SURVIVOR?', pr.title);
  want('prompt body', pr.body === 'Share anonymous gameplay statistics (runs, choices, performance) with Test. No personal data, no ad profile. You can change this any time in Settings → Data & privacy.', pr.body);
  want('prompt buttons', pr.b[0].t === 'No thanks' && pr.b[1].t === 'Share statistics', pr.b.map(x => x.t));
  want('the two buttons are equal (size, row, weight, colours) and whole', pr.b[0].size === pr.b[1].size && pr.b[0].look === pr.b[1].look && pr.b.every(x => x.in && !x.cut) && !pr.onBtn, pr.b);
  want('the prompt is on top and fits the screen', pr.top === 'p4Consent' && pr.card && !pr.scroll, [pr.top, pr.card, pr.scroll]);
  await shot('1-prompt'); await check('prompt');
  // no answer, three times: Escape, a tap outside the card, Escape
  await page.keyboard.press('Escape'); await page.waitForTimeout(1800); let c = await consent();
  want('Escape is no answer (asked once)', !await up() && c.an === 'unset' && c.n === 1 && c.stored, c);
  await run('run 2'); want('run 2: asked again', await asked(), 'not shown');
  const y = await page.evaluate(() => Math.round(document.querySelector('#p4Consent .modal-card').getBoundingClientRect().top / 2));
  if (mode === 'desktop') await page.mouse.click(VIEW.width / 2, y); else await page.touchscreen.tap(VIEW.width / 2, y);
  await page.waitForTimeout(300); c = await consent(); want('a tap outside is no answer (asked twice)', !await up() && c.an === 'unset' && c.n === 2 && c.stored, c);
  await run('run 3'); want('run 3: asked a third time', await asked(), 'not shown');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300); c = await consent(); want('the third time without an answer is a no', !await up() && c.an === 'denied' && c.prov === 'Test' && c.stored, c);
  await run('run 4'); want('run 4: not asked again', await never(), 'shown');
  // answers: another provider asks again; the button's answer is stored and final
  for (const [p, id, an] of [['Test2', 'p4ConsentNo', 'denied'], ['Test3', 'p4ConsentYes', 'granted']]) {
    await provider(p); c = await consent(); want(p + ': a new provider starts unset', c.an === 'unset' && c.prov === null, c);
    await run(p); want(p + ': asked', await asked(), 'not shown');
    const t0 = Date.now(); await page.click('#' + id); await page.waitForTimeout(300); c = await consent();
    want(p + ': ' + an, !await up() && c.an === an && c.prov === p && c.n === 0 && Math.abs(c.at - t0) < 5000 && c.stored, c);
  }
  await run('after the yes'); want('after an answer: not asked again', await never(), 'shown');
  // the Settings switch
  await page.click('#settingsBtn'); await page.waitForTimeout(250);
  const ver = await page.evaluate(() => [document.querySelector('#menu .version').textContent.trim(), (/v\d+(\.\d+)+/.exec(document.getElementById('setAbout').textContent) || [])[0]]);
  want('the menu shows the version that Settings shows (GAME_VERSION)', ver[0] === ver[1], ver);
  await page.click('#setData'); await page.waitForTimeout(400);
  const sw = () => page.evaluate(() => { const b = document.getElementById('p4AnBox'), s = document.getElementById('p4AnSwitch'); b.scrollIntoView({ block: 'center' }); return { t: b.innerText.replace(/\s+/g, ' ').trim(), on: !!s && s.checked }; });
  let v = await sw(); want('Settings: the switch is on', v.on && v.t === 'Share gameplay statistics Anonymous, sent to Test3. Off unless you turn it on.', v);
  await page.waitForTimeout(200); await shot('2-switch-on'); await check('switch-on');
  await page.click('#p4AnSwitch'); await page.waitForTimeout(250); v = await sw(); c = await consent(); want('switched off = denied', !v.on && c.an === 'denied' && c.prov === 'Test3' && c.stored, [v, c]);
  await shot('3-switch-off'); await check('switch-off');
  await page.click('#p4AnSwitch'); await page.waitForTimeout(150); v = await sw(); c = await consent(); want('switched on = granted', v.on && c.an === 'granted' && c.stored, [v, c]);
  await provider(null); v = await sw(); want('no provider again: the Off text', v.t === 'Off. This build has no analytics: nothing leaves your device.' && !v.on, v);
  const st = await page.evaluate(() => ({ s: NOVA.p4.anStats(), k: NOVA.p4.check() })); want('no event dropped, the save is whole', st.s.dropped === 0 && st.k.ok, st);
  await page.close();
  return { shots, fail };
}
