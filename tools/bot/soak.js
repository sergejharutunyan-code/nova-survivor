// Invulnerable soak: plays the real game to wave N with the pilot invulnerable and auto level-ups,
// then banks the run. Fails on any console/page error, NaN state, or a missing run-log record.
//   node tools/bot/soak.js [--root DIR] [--waves 60] [--seed 7] [--dt 0.0166667]
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const waves = +(args.waves || 60), seed = +(args.seed || 7), dt = +(args.dt || 1 / 60);
(async () => {
  const t0 = Date.now();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript({ path: path.join(__dirname, 'bot-inpage.js') });   // seeded Math.random via #seed
  await page.goto('file://' + root + '/index.html#seed=' + seed);
  await page.waitForTimeout(1600);
  await page.evaluate(() => { const b = document.querySelector('#daily [data-close="daily"]'); if (b && b.offsetParent) b.click(); NOVA.save.muted = 1; });
  await page.evaluate(() => document.getElementById('playBtn').click());
  const before = await page.evaluate(() => NOVA.runLog().length);
  let res;
  for (;;) {   // chunks keep each evaluate short
    res = await page.evaluate(({ waves, dt }) => {
      window.requestAnimationFrame = (cb) => { window.__frameCb = cb; return 0; };
      const G = NOVA.G; let n = 0, nan = 0, maxAlive = 0, cleared = window.__cleared || 0;
      while (n++ < 6000 && G.wave < waves) {
        if (G.state === 'levelup' && G.pendingCards.length) NOVA.applyCard(G.pendingCards[0]);
        if (G.state === 'cache' && NOVA.p2) NOVA.p2.pickCache(0);                  // Phase 2 caches (fork mode = card 0 above)
        if (G.state === 'victory' && NOVA.expeditionContinue) { cleared = cleared || G.wave; NOVA.expeditionContinue(); if (G.state === 'cache' && NOVA.p2) NOVA.p2.pickCache(0); }   // 1.1 finale → Endless (+ finale cache)
        G.player.invuln = 1; G.player.hp = G.player.maxHp;
        NOVA.step(dt, 1);
        if (G.enemies.length > maxAlive) maxAlive = G.enemies.length;
        for (const e of G.enemies) if (!isFinite(e.x) || !isFinite(e.y) || !isFinite(e.knock.x)) { nan++; break; }
      }
      window.__cleared = cleared;
      if (window.__frameCb) window.__frameCb(performance.now());   // one real render of the late state
      return { cleared, wave: G.wave, time: G.time, kills: G.kills, level: G.player.level, nan, maxAlive, state: G.state };
    }, { waves, dt });
    if (res.nan || res.wave >= waves) break;
  }
  const end = await page.evaluate(() => { NOVA.finalizeRun(); const l = NOVA.runLog(); return { n: l.length, last: l[l.length - 1] }; });
  const ok = !errors.length && !res.nan && res.wave >= waves && end.n === before + 1;
  console.log(`soak ${ok ? 'PASS' : 'FAIL'}: wave ${res.wave} (expedition cleared at ${res.cleared || '-'}) game ${Math.round(res.time)}s kills ${res.kills} level ${res.level} maxAlive ${res.maxAlive} nan ${res.nan} ` +
    `runlog +${end.n - before} (ew ${end.last && end.last.ew}, ${end.last && end.last.lu.length} level-ups, ${end.last && end.last.cache ? end.last.cache.length : 0} caches, v${end.last && end.last.v}) errors ${errors.length} wall ${Math.round((Date.now() - t0) / 1000)}s`);
  if (errors.length) console.log(errors.slice(0, 10).join('\n'));
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
