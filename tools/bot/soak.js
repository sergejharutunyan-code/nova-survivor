// Invulnerable soak: plays the real game to wave N with the pilot invulnerable and auto level-ups,
// then banks the run. Fails on any console/page error, NaN state, or a missing run-log record.
//   node tools/bot/soak.js [--root DIR] [--waves 60] [--seed 7] [--dt 0.0166667]
//   Phase 3 · A: [--ship vanguard] [--rung R] [--pure] [--purity]
//   Phase 3 · B: [--mutator ID] (forced) [--pool starter|p2|all] (default: the save's own pool, i.e. the new-player starter pool)
//   [--variants on] (every ability variant selected)
//   Phase 3.5 · A (spec 13.6): [--abil all|meteor:10,cryo:10] (release 3.5: one weapon and one utility at most, at these levels; all = Meteor Strike
//   and Cryo Nova at Lv 10; the slot is bought to fit) [--hp w,p,a] (Hardpoint tiers) [--fleet a,b,c] (owned ships) [--wpool own|all]
//   (the weapon pool, all = grandfathered). The summary lists the abilities and their share of kills. --ults (Phase 3) is obsolete:
//   abilities are never dealt as cards, so it only unlocks them (equip with --abil).
//   --purity: at w15 / w25 / w35 a fresh grunt and brute must match E_DEF × NOVA.p3.hpScale / dmgScale (±1e-9 relative),
//   so the director stays a pure function of the wave and the run's frozen rung / mutator. The record must be run log v3.
//   Soak assist (default on; --assist 0 restores the Phase 2 behaviour): the motionless card-0 pilot vacuums XP gems
//   (pickup range >= 600) and, once a boss wave has lasted 150 s of game time, the bosses take damage through
//   NOVA.dealDamage (the real kill path). Without it an orbit-only Bastion never reaches the w10 boss (also true at 07e158e).
//   Phase 3.5 · B (spec 7.4, 14.2): [--nofiller W] (default 35) classifies every level-up hand the card-0 pilot is dealt with
//   NOVA.p35b.handInfo (the cadence metric of 8.1): a real decision (2+ cards in 2+ categories), a hand with late cards (Overflow,
//   Ability Tune), a hand with a filler (Repair Kit, Supply Cache, Windfall), or a single-category regular hand. FAIL if any hand
//   dealt before wave W holds a filler. The Reaper check: node tools/bot/soak.js --ship reaper --waves 40 --nofiller 35
//   Phase 4 · B (spec 4.3.9): [--weekly 2026-W52] flies that week's challenge (its fixed ship, ability, mutator and twist; the other
//   loadout flags do nothing) through the finale to EXTRACT; the record must hold the week, a Platinum score and a readable result code.
//   Release 3.0: [--map veil|line] flies on the second map or the bonus map; the record must name it.
//   [--looks] flies with a full Flight Log and one look of every kind on (their cost per frame: flightlog.js --perf).
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]; if (!a.startsWith('--')) continue;
  const v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) args[a.slice(2)] = true; else { args[a.slice(2)] = v; i++; }
}
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const waves = +(args.waves || (args.weekly ? 40 : 60)), seed = +(args.seed || 7), dt = +(args.dt || 1 / 60);
const ship = typeof args.ship === 'string' ? args.ship : null, rung = args.rung != null && args.rung !== true ? +args.rung : null;
const purity = !!args.purity, pure = !!args.pure, assist = args.assist !== '0' && args.assist !== 'false';
const mutator = typeof args.mutator === 'string' ? args.mutator : null, pool = typeof args.pool === 'string' ? args.pool : null;   // Phase 3 · B
const ULT_ALL = ['tempest', 'meteor', 'singularity', 'cryo', 'chrono', 'annihilate', 'goldrush'];
const ults = typeof args.ults === 'string' ? (args.ults === 'all' ? ULT_ALL : args.ults.split(',').filter(Boolean)) : null;
const variants = args.variants === 'on' || args.variants === true;
const abil = typeof args.abil === 'string' ? (args.abil === 'all' ? [['meteor', 10], ['cryo', 10]]
  : args.abil.split(',').filter(Boolean).map(x => { const [k, L] = x.split(':'); return [k, Math.max(1, Math.min(10, +L || 1))]; })) : [];
const hpArg = typeof args.hp === 'string' ? args.hp.split(',').map(x => Math.max(0, Math.min(2, +x | 0))) : null;
const hp = hpArg ? [hpArg[0] | 0, hpArg[1] | 0, Math.min(1, hpArg[2] | 0)] : [0, 0, Math.min(1, Math.max(0, abil.length - 1))];
const fleet = typeof args.fleet === 'string' ? args.fleet.split(',').filter(Boolean) : [], wpool = args.wpool === 'all' ? 'all' : 'own';
const map = typeof args.map === 'string' ? args.map : null;            // 3.0: a map id
const weekly = typeof args.weekly === 'string' ? args.weekly : null;   // Phase 4 · B: a week id
const nofiller = args.nofiller == null ? null : args.nofiller === true ? 35 : +args.nofiller;   // Phase 3.5 · B: no filler before this wave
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
  if (args.looks) await page.evaluate(() => { const L = NOVA.p4.log; L.add(50000); for (const [k, id] of [['trail', 'aurora'], ['tint', 'gold'], ['frame', 'holo'], ['kfx', 'shards'], ['bg', 'horizon'], ['csc', 'rose'], ['kfx', 'sparks']]) if (!L.equip(k, id)) throw new Error('look ' + id); });
  if (map) await page.evaluate((m) => { NOVA.p5.force(m); }, map);
  await page.evaluate((wk) => { if (wk) { if (!NOVA.p4.weekly.start(wk)) throw new Error('no such week: ' + wk); } else document.getElementById('playBtn').click(); }, weekly);
  const before = await page.evaluate(() => NOVA.runLog().length);
  let res; const pur = [];
  for (;;) {   // chunks keep each evaluate short
    res = await page.evaluate(({ waves, dt, purity, assist, nofiller, weekly }) => {
      window.requestAnimationFrame = (cb) => { window.__frameCb = cb; return 0; };
      const G = NOVA.G; let n = 0, nan = 0, maxAlive = window.__mx || 0, cleared = window.__cleared || 0; const pur = [];
      window.__purW = window.__purW || {};
      const NF = nofiller != null && NOVA.p35b && NOVA.p35b.handInfo ? (window.__nf = window.__nf || { pre: { n: 0, real: 0, late: 0, other: 0, fill: 0 },
        post: { n: 0, real: 0, late: 0, other: 0, fill: 0 }, forks: 0, fills: [], others: [], firstLate: null, firstFill: null, last: null }) : null;
      const nfHand = () => {                                                         // Phase 3.5 · B: classify each dealt hand once
        if (NF.last === G.pendingCards) return; NF.last = G.pendingCards;
        if (G.pickMode === 'fork') { NF.forks++; return; }
        const h = NOVA.p35b.handInfo(G.pendingCards), B = G.wave < nofiller ? NF.pre : NF.post, at = [G.wave, G.player.level];
        const ids = G.pendingCards.map(c => c.kind + (c.key ? '.' + c.key : '')).join('|');
        B.n++;
        if (h.filler) { B.fill++; if (!NF.firstFill) NF.firstFill = at; if (B === NF.pre && NF.fills.length < 8) NF.fills.push('w' + at[0] + ' L' + at[1] + ' ' + ids); }
        if (h.late) { B.late++; if (!NF.firstLate) NF.firstLate = at; }
        if (h.real) B.real++;
        if (!h.real && !h.late && !h.filler) { B.other++; if (B === NF.pre && NF.others.length < 4) NF.others.push('w' + at[0] + ' L' + at[1] + ' ' + ids); }
      };
      while (n++ < 6000 && (weekly ? G.state !== 'victory' : G.wave < waves)) {
        if (G.state === 'levelup' && G.pendingCards.length) { if (NF) nfHand(); NOVA.applyCard(G.pendingCards.find(c => !c.off)); }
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
        if (G.enemies.length > maxAlive) maxAlive = window.__mx = G.enemies.length;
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
        weapons: G.player.weapons.map(w => w.key + ':' + w.level), nf: NF ? Object.assign({}, NF, { last: null }) : null,
        caps: NOVA.p35b ? NOVA.p35b.caps() : null, of: Object.assign({}, G.player.p35of || {}), tune: Object.assign({}, G.player.p35tune || {}),
        pass: Object.keys(G.player.statLvl || {}).filter(k => G.player.statLvl[k] > 0).map(k => k + ':' + G.player.statLvl[k]),
        abil: (G.player.abil || []).map(a => a.key + ':' + a.abil + ' ' + Math.round((kb[a.key] || 0) / kAll * 100) + '%') };
    }, { waves, dt, purity, assist, nofiller, weekly });
    pur.push(...res.pur);
    if (res.nan || (weekly ? res.state === 'victory' || res.time > 6000 : res.wave >= waves)) break;
  }
  const end = await page.evaluate((wk) => { if (wk) { NOVA.expeditionExtract(); document.getElementById('claimBtn').click(); } else NOVA.finalizeRun(); const l = NOVA.runLog(); return { n: l.length, last: l[l.length - 1], code: wk ? NOVA.p4.weekly.decode(((l[l.length - 1] || {}).wk || {}).code) : null }; }, weekly);
  const purOk = !purity || (pur.length >= 2 * [15, 25, 35].filter(w => w < waves).length && pur.every(x => x.ok));
  const v3 = !!(end.last && end.last.v >= 3 && end.last.rung != null);
  const abilOk = !abil.length || (Array.isArray(end.last && end.last.abil) && end.last.abil.length === Math.min(abil.length, 1 + hp[2]));   // run log v4 rec.abil
  const nf = res.nf, nfOk = nofiller == null || (!!nf && nf.pre.fill === 0);   // Phase 3.5 · B: no filler before wave W
  const w = (end.last && end.last.wk) || {}, wkOk = !weekly || (w.id === weekly && w.medal === 4 && w.score >= 50000 && end.code.ok && end.code.r.s === w.score && res.state === 'victory');
  const mapOk = !map || ((end.last && end.last.map) || 'frontier') === map;
  const ok = wkOk && mapOk && !errors.length && !res.nan && res.wave >= waves && end.n === before + 1 && purOk && v3 && abilOk && nfOk;
  console.log(`soak ${ok ? 'PASS' : 'FAIL'}: ${map ? 'map ' + map + (mapOk ? ' ' : ' (NOT IN THE RECORD) ') : ''}${weekly ? `weekly ${weekly} ${w.ship} ${w.mut || '-'} ${w.twist} score ${w.score} ${w.code} ` : ''}${res.p3 ? (res.p3.rule + ' r' + res.p3.rung + (res.p3.mut ? ' ' + res.p3.mut : '') + (res.p3.pure ? ' pure' : '') + ' ') : ''}${pool ? 'pool ' + pool + ' ' : ''}wave ${res.wave} (expedition cleared at ${res.cleared || '-'}) game ${Math.round(res.time)}s kills ${res.kills} level ${res.level} maxAlive ${res.maxAlive} nan ${res.nan} ` +
    `runlog +${end.n - before} (ew ${end.last && end.last.ew}, ${end.last && end.last.lu.length} level-ups, ${end.last && end.last.cache ? end.last.cache.length : 0} caches, v${end.last && end.last.v}, hand ${end.last && end.last.hand}, surge ${end.last && end.last.surge}) ` +
    (purity ? `purity ${purOk ? 'PASS' : 'FAIL'} (${pur.length} probes) ` : '') + (abil.length ? `abilities ${res.abil.join(', ')} (share of kills; rec v${end.last && end.last.v} abil ${abilOk ? 'ok' : 'MISSING'}) ` : '') + `assisted bosses ${res.assist} errors ${errors.length} wall ${Math.round((Date.now() - t0) / 1000)}s`);
  if (purity && !purOk) console.log(JSON.stringify(pur));
  if (nofiller != null) {
    if (!nf) console.log('nofiller FAIL: NOVA.p35b.handInfo is missing (a build before Phase 3.5 · B)');
    else {
      const b = (x) => `${x.n} hands: ${x.real} real decisions, ${x.late} with late cards, ${x.other} single-category, ${x.fill} with a filler`;
      const c = res.caps, ofN = Object.values(res.of).reduce((a, v) => a + v, 0), tuN = Object.values(res.tune).reduce((a, v) => a + v, 0);
      console.log(`nofiller w${nofiller} ${nfOk ? 'PASS' : 'FAIL'}: before w${nofiller} ${b(nf.pre)} · w${nofiller}+ ${b(nf.post)} · ${nf.forks} fork picks · first late hand ${nf.firstLate ? 'w' + nf.firstLate[0] + ' Lv ' + nf.firstLate[1] : '-'} · first filler ${nf.firstFill ? 'w' + nf.firstFill[0] + ' Lv ' + nf.firstFill[1] : '-'} · rec.ex ${end.last && end.last.ex} · caps ${c ? c.w + '/' + c.p + ' held ' + c.wHeld + '/' + c.pHeld : '-'} (${res.pass.join(' ')}) · Overflow ${ofN} ${JSON.stringify(res.of)} · Tune ${tuN} ${JSON.stringify(res.tune)}`);
      for (const x of nf.fills) console.log('  filler before w' + nofiller + ': ' + x);
      for (const x of nf.others) console.log('  single-category before w' + nofiller + ': ' + x);
    }
  }
  if (errors.length) console.log(errors.slice(0, 10).join('\n'));
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
