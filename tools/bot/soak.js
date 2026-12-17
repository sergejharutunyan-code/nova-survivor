// Invulnerable soak: plays the real game to wave N with the pilot invulnerable and auto level-ups,
// then banks the run. Fails on any console/page error, NaN state, or a missing run-log record.
//   node tools/bot/soak.js [--root DIR] [--waves 60] [--seed 7] [--dt 0.0166667]
//   Phase 3 · A: [--ship vanguard] [--rung R] [--pure] [--purity]
//   Phase 3 · B: [--mutator ID] (forced) [--pool starter|p2|all] (default: the save's own pool, i.e. the new-player starter pool)
//   [--variants on] (every ability variant selected)
//   Phase 3.5 · A (spec 13.6): [--abil all|meteor:10,tempest:10] (equipped in this slot order at these levels; all = Meteor, Tempest
//   and Singularity at Lv 10; ability slots rise to fit) [--hp w,p,a] (Hardpoint tiers) [--fleet a,b,c] (owned ships) [--wpool own|all]
//   (the weapon pool, all = grandfathered). The summary lists the abilities and their share of kills. --ults (Phase 3) is obsolete:
//   abilities are never dealt as cards, so it only unlocks them (equip with --abil).
//   --purity: at w15 / w25 / w35 a fresh grunt and brute must match E_DEF × NOVA.p3.hpScale / dmgScale (±1e-9 relative),
//   so the director stays a pure function of the wave and the run's frozen rung / mutator. The record must be run log v3.
//   Soak assist (default on; --assist 0 restores the Phase 2 behaviour): the motionless card-0 pilot vacuums XP gems
//   (pickup range >= 600) and, once a boss wave has lasted 150 s of game time, the bosses take damage through
//   NOVA.dealDamage (the real kill path). Without it an orbit-only Bastion never reaches the w10 boss (also true at 07e158e).
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]; if (!a.startsWith('--')) continue;
  const v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) args[a.slice(2)] = true; else { args[a.slice(2)] = v; i++; }
}
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const waves = +(args.waves || 60), seed = +(args.seed || 7), dt = +(args.dt || 1 / 60);
const ship = typeof args.ship === 'string' ? args.ship : null, rung = args.rung != null && args.rung !== true ? +args.rung : null;
const purity = !!args.purity, pure = !!args.pure, assist = args.assist !== '0' && args.assist !== 'false';
const mutator = typeof args.mutator === 'string' ? args.mutator : null, pool = typeof args.pool === 'string' ? args.pool : null;   // Phase 3 · B
const ULT_ALL = ['tempest', 'meteor', 'singularity', 'cryo', 'chrono', 'annihilate', 'goldrush'];
const ults = typeof args.ults === 'string' ? (args.ults === 'all' ? ULT_ALL : args.ults.split(',').filter(Boolean)) : null;
const variants = args.variants === 'on' || args.variants === true;
const abil = typeof args.abil === 'string' ? (args.abil === 'all' ? [['meteor', 10], ['tempest', 10], ['singularity', 10]]
  : args.abil.split(',').filter(Boolean).map(x => { const [k, L] = x.split(':'); return [k, Math.max(1, Math.min(10, +L || 1))]; })) : [];
const hpArg = typeof args.hp === 'string' ? args.hp.split(',').map(x => Math.max(0, Math.min(2, +x | 0))) : null;
const hp = hpArg ? [hpArg[0] | 0, hpArg[1] | 0, hpArg[2] | 0] : [0, 0, Math.min(2, Math.max(0, abil.length - 1))];
const fleet = typeof args.fleet === 'string' ? args.fleet.split(',').filter(Boolean) : [], wpool = args.wpool === 'all' ? 'all' : 'own';
if (ults) console.log('note: --ults only unlocks abilities in 2.2 (never dealt as cards); use --abil k:L to equip them');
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
  await page.evaluate(({ ship, rung, pure, mutator, pool, ults, variants, abil, hp, fleet, wpool }) => {
    const b = document.querySelector('#daily [data-close="daily"]'); if (b && b.offsetParent) b.click(); NOVA.save.muted = 1;
    if (ults) NOVA.save.unlockedWeapons = ults.slice();
    if (variants && NOVA.p3b) NOVA.p3b.setVariants(true);
    if (ship) { NOVA.save.ship = ship; if (!NOVA.save.ships.includes(ship)) NOVA.save.ships.push(ship); }
    if (NOVA.p3) { if (rung != null) NOVA.p3.setRung(rung, true); if (pure) NOVA.p3.setMeta(false); }
    if (NOVA.p3b) { if (pool) NOVA.p3b.setPool(pool); if (mutator) NOVA.p3b.setMutator(mutator, true); }   // Phase 3 · B
    if (NOVA.p35) {                                                                                        // Phase 3.5 · A
      for (const k of fleet) NOVA.p35.give('ship', k);
      if (wpool === 'all') NOVA.p35.give('pool', 'all');
      const h = NOVA.p35.hp(); ['w', 'p', 'a'].forEach((t, i) => { for (let n = h[t] | 0; n < hp[i]; n++) NOVA.p35.give('hp', t); });
      abil.forEach(([k, L], i) => { NOVA.p35.give('ability', k); NOVA.p35.level(k, L); NOVA.p35.equip(i, k); });
    }
  }, { ship, rung, pure, mutator, pool, ults, variants, abil, hp, fleet, wpool });
  await page.evaluate(() => document.getElementById('playBtn').click());
  const before = await page.evaluate(() => NOVA.runLog().length);
  let res; const pur = [];
  for (;;) {   // chunks keep each evaluate short
    res = await page.evaluate(({ waves, dt, purity, assist }) => {
      window.requestAnimationFrame = (cb) => { window.__frameCb = cb; return 0; };
      const G = NOVA.G; let n = 0, nan = 0, maxAlive = 0, cleared = window.__cleared || 0; const pur = [];
      window.__purW = window.__purW || {};
      while (n++ < 6000 && G.wave < waves) {
        if (G.state === 'levelup' && G.pendingCards.length) NOVA.applyCard(G.pendingCards[0]);
        if (G.state === 'cache' && NOVA.p2) NOVA.p2.pickCache(0);                  // Phase 2 caches (fork mode = card 0 above)
        if (G.state === 'victory' && NOVA.expeditionContinue) { cleared = cleared || G.wave; NOVA.expeditionContinue(); if (G.state === 'cache' && NOVA.p2) NOVA.p2.pickCache(0); }   // 1.1 finale → Endless (+ finale cache)
        G.player.invuln = 1; G.player.hp = G.player.maxHp;
        if (assist) {
          if (G.player.pickupRange < 600) G.player.pickupRange = 600;
          if (G.bossWave && G.state === 'play') { window.__bwT = (window.__bwT || 0) + dt;
            if (window.__bwT > 150) for (const e of G.enemies.slice()) if (e.boss && !e.dead) { NOVA.dealDamage(e, e.maxHp * 0.5 * dt); if (e.dead) window.__assist = (window.__assist || 0) + 1; } }
          else window.__bwT = 0;
        }
        NOVA.step(dt, 1);
        if (G.enemies.length > maxAlive) maxAlive = G.enemies.length;
        for (const e of G.enemies) if (!isFinite(e.x) || !isFinite(e.y) || !isFinite(e.knock.x) || !isFinite(e.hp)) { nan++; break; }
        if (purity && NOVA.p3 && (G.wave === 15 || G.wave === 25 || G.wave === 35) && !window.__purW[G.wave] && G.state === 'play') {
          window.__purW[G.wave] = 1;                                                  // Phase 3 · A purity probe
          const L = NOVA.p3.lp(), hs = NOVA.p3.hpScale(G.wave, L.rung, L.mut), ds = NOVA.p3.dmgScale(G.wave, L.rung, L.mut);
          for (const t of ['grunt', 'brute']) {
            const e = NOVA.spawnEnemy(G.wave, t), d = NOVA.E_DEF[t];
            const eh = Math.abs(e.maxHp / (d.hp * hs) - 1), ed = Math.abs(e.dmg / (d.dmg * ds) - 1);
            pur.push({ w: G.wave, t, rung: L.rung, ok: eh < 1e-9 && ed < 1e-9, eh, ed });
            e.dead = true;
          }
        }
      }
      window.__cleared = cleared;
      if (window.__frameCb) window.__frameCb(performance.now());   // one real render of the late state
      const kb = G.killBy || {}, kAll = Object.keys(kb).reduce((a, k) => a + kb[k], 0) || 1;
      return { cleared, wave: G.wave, time: G.time, kills: G.kills, level: G.player.level, nan, maxAlive, state: G.state, pur, p3: NOVA.p3 ? NOVA.p3.state() : null, assist: window.__assist || 0,
        weapons: G.player.weapons.map(w => w.key + ':' + w.level),
        abil: (G.player.abil || []).map(a => a.key + ':' + a.abil + ' ' + Math.round((kb[a.key] || 0) / kAll * 100) + '%') };
    }, { waves, dt, purity, assist });
    pur.push(...res.pur);
    if (res.nan || res.wave >= waves) break;
  }
  const end = await page.evaluate(() => { NOVA.finalizeRun(); const l = NOVA.runLog(); return { n: l.length, last: l[l.length - 1] }; });
  const purOk = !purity || (pur.length >= 2 * [15, 25, 35].filter(w => w < waves).length && pur.every(x => x.ok));
  const v3 = !!(end.last && end.last.v >= 3 && end.last.rung != null);
  const abilOk = !abil.length || (Array.isArray(end.last && end.last.abil) && end.last.abil.length === Math.min(abil.length, 1 + hp[2]));   // run log v4 rec.abil
  const ok = !errors.length && !res.nan && res.wave >= waves && end.n === before + 1 && purOk && v3 && abilOk;
  console.log(`soak ${ok ? 'PASS' : 'FAIL'}: ${res.p3 ? (res.p3.rule + ' r' + res.p3.rung + (res.p3.mut ? ' ' + res.p3.mut : '') + (res.p3.pure ? ' pure' : '') + ' ') : ''}${pool ? 'pool ' + pool + ' ' : ''}wave ${res.wave} (expedition cleared at ${res.cleared || '-'}) game ${Math.round(res.time)}s kills ${res.kills} level ${res.level} maxAlive ${res.maxAlive} nan ${res.nan} ` +
    `runlog +${end.n - before} (ew ${end.last && end.last.ew}, ${end.last && end.last.lu.length} level-ups, ${end.last && end.last.cache ? end.last.cache.length : 0} caches, v${end.last && end.last.v}, hand ${end.last && end.last.hand}, surge ${end.last && end.last.surge}) ` +
    (purity ? `purity ${purOk ? 'PASS' : 'FAIL'} (${pur.length} probes) ` : '') + (abil.length ? `abilities ${res.abil.join(', ')} (share of kills; rec v${end.last && end.last.v} abil ${abilOk ? 'ok' : 'MISSING'}) ` : '') + `assisted bosses ${res.assist} errors ${errors.length} wall ${Math.round((Date.now() - t0) / 1000)}s`);
  if (purity && !purOk) console.log(JSON.stringify(pur));
  if (errors.length) console.log(errors.slice(0, 10).join('\n'));
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
