// Headless balance run of the REAL game: node tools/bot/bot.js [--root DIR] --profile fresh|mid|strong --seed N
//   [--dt 0.0166667] [--maxWave 50] [--maxGameTime 1500] [--start 1] [--out file.json] [--vp phone|desktop]
//   [--policy 4] [--ship vanguard] [--skipAvgXp N] [--shots 10,20 --shotDir DIR] [--tune JSON] [--onVictory extract|continue] [--maxWaveTime 360]
//   Phase 3 · A: [--rung R] (Threat rung 0-10, forced through NOVA.p3.setRung(R, true)) [--pure] (coin meta + relics off)
//   --profile lvN sets every coin meta track to N (fresh = lv0, mid = lv15, strong = lv40)
//   Phase 3 · B: [--pool starter|p2|all] (default p2 = the 16 Phase 2 modules, starter cards, no mutators: the Phase 2 baseline)
//   [--mutator ID] (forced through NOVA.p3b.setMutator(ID, true)) [--rack N] (racks the first N of reroll, banish, lock, skip)
//   [--variants on] (every ultimate variant selected) [--ults goldrush,cryo] (the pilot owns exactly these ultimates; default: the
//   save's own, i.e. none on a fresh bot save; --ults all = the 7) [--ultPolicy normal|eager|decline|fit|sixth] (the bot's ultimate picks, README
//   "Ultimates balance")
// Steps the actual update loop (NOVA.step) tick by tick with an in-page bot (bot-inpage.js).
// Defaults: --root = this repository, --out = tools/bot/runs/run-<profile>-s<seed>.json. See README.md.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) { const k = a.slice(2); const v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) args[k] = true; else { args[k] = v; i++; } }
}
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const profile = args.profile || 'fresh';
const seed = +(args.seed || 1);
const dt = +(args.dt || (1 / 60));   // 1/60 s = a 60 Hz phone (Phase 2 measurement standard; 1/180 overstated frame-dependent damage)
const maxWave = +(args.maxWave || 50);
const maxGameTime = +(args.maxGameTime || 1500);
const startWave = +(args.start || 1);
const rung = args.rung != null && args.rung !== true ? Math.max(0, Math.min(10, +args.rung | 0)) : null;   // Phase 3 · A
const pure = args.pure === true || args.pure === 'true' || args.pure === '1';
const pool = ['starter', 'p2', 'all'].includes(args.pool) ? args.pool : 'p2';                       // Phase 3 · B
const mutator = typeof args.mutator === 'string' ? args.mutator : null;
const rackN = Math.max(0, Math.min(4, +(args.rack || 0) | 0)), variants = args.variants === 'on' || args.variants === true;
const ULT_ALL = ['tempest', 'meteor', 'singularity', 'cryo', 'chrono', 'annihilate', 'goldrush'];
const ults = typeof args.ults === 'string' ? (args.ults === 'all' ? ULT_ALL.slice() : args.ults.split(',').filter(Boolean)) : null;   // owned ultimates (special weapons)
const ultPolicy = ['normal', 'eager', 'decline', 'fit', 'sixth'].includes(args.ultPolicy) ? args.ultPolicy : 'normal';   // bot policy for ultimates
const out = args.out || path.join(__dirname, 'runs', `run-${profile}-s${seed}${rung != null ? '-r' + rung : ''}${mutator ? '-' + mutator : ''}.json`);
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const vp = args.vp === 'desktop' ? { width: 1280, height: 800 } : { width: 430, height: 880 };
const LV = /^lv\d+$/.test(profile) ? +profile.slice(2) : { fresh: 0, mid: 15, strong: 40 }[profile];   // coin meta-upgrade level on every track
if (LV == null) { console.error('unknown --profile ' + profile + ' (fresh|mid|strong|lvN)'); process.exit(2); }
const maxWaveTime = +(args.maxWaveTime || (rung != null && rung >= 8 ? 480 : 360));   // Phase 3: twin finales (r10) are not cut short
const ship = args.ship || 'vanguard';
const skipAvgXp = args.skipAvgXp ? +args.skipAvgXp : null;   // lifetime avg XP/wave for applyWaveSkip
const onVictory = args.onVictory === 'continue' ? 'continue' : 'extract';   // what the bot picks on the wave-40 victory screen

(async () => {
  const t0 = Date.now();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (args.tune) await page.addInitScript((t) => { window.NOVA_TUNE = JSON.parse(t); }, args.tune);
  await page.addInitScript({ path: path.join(__dirname, 'bot-inpage.js') });
  await page.goto('file://' + root + '/index.html#seed=' + seed);
  await page.waitForTimeout(2200);
  const daily = page.locator('#daily [data-close="daily"]').first();
  if (await daily.isVisible().catch(() => false)) await daily.click().catch(() => {});
  await page.evaluate(({ LV, ship, startWave, skipAvgXp, rung, pure, pool, mutator, rackN, variants, ults }) => {
    window.requestAnimationFrame = (cb) => { window.__frameCb = cb; return 0; };   // stop the real-time loop (keep the callback for debug renders)
    const s = NOVA.save;
    for (const k of ['might', 'vitality', 'swift', 'haste', 'magnet', 'greed']) s.meta[k] = LV;
    for (const k in s.p2w) s.p2w[k] = 0;
    for (const k in s.relics) s.relics[k] = 0;
    s.muted = 1; s.ship = ship; if (!s.ships.includes(ship)) s.ships.push(ship);
    if (ults) s.unlockedWeapons = ults.slice();
    if (startWave > 1) {
      s.skipMax = startWave; s.maxWave = startWave; s.startWave = startWave; s.skipOn = true;
      if (skipAvgXp != null) { s.lifeStats.totalXp = skipAvgXp * 100; s.lifeStats.wavesPlayed = 100; }
    }
    if (NOVA.p3) { if (rung != null) NOVA.p3.setRung(rung, true); if (pure) NOVA.p3.setMeta(false); }   // Phase 3 · A
    if (NOVA.p3b) {                                                                                       // Phase 3 · B
      NOVA.p3b.setPool(pool);
      if (mutator) NOVA.p3b.setMutator(mutator, true);
      ['reroll', 'banish', 'lock', 'skip'].forEach((k, i) => { s.rack[k] = i < rackN ? 1 : 0; });
      if (variants) NOVA.p3b.setVariants(true);
    }
  }, { LV, ship, startWave, skipAvgXp, rung, pure, pool, mutator, rackN, variants, ults });
  await page.click('#playBtn');
  await page.waitForTimeout(50);
  const waves = [];
  let dead = false, stalled = false;
  const p3state = await page.evaluate(() => NOVA.p3 ? NOVA.p3.state() : null);
  const start = await page.evaluate(() => ({ wave: NOVA.G.wave, level: NOVA.G.player.level, hp: NOVA.G.player.maxHp,
    dmg: NOVA.G.player.damageMult, fire: NOVA.G.player.fireRateMult, weapons: NOVA.G.player.weapons.map(w => w.key + w.level).join(' ') }));
  while (true) {
    const r = await page.evaluate((o) => window.__BOT.runWave(o), { dt, maxWaveTime, policy: +(args.policy || 4), onVictory, ultPolicy });
    waves.push(r);
    const line = `[${profile} s${seed}] w${r.wave}${r.boss ? 'B' : ''} dur=${r.dur.toFixed(1)} kills=${r.kills} k/s=${r.killsPerSec.toFixed(2)} spawn/s=${r.spawnsPerSec.toFixed(2)} inHP/s=${r.incomingHpPerSec.toFixed(0)} effDPS=${r.effDps.toFixed(0)} sheet=${r.sheetSt.toFixed(0)}/${r.sheetCrowd.toFixed(0)} alive=${r.aliveAvg.toFixed(0)}/${r.aliveMax} hp=${(r.endHpPct*100).toFixed(0)}% min=${(r.minHpPct*100).toFixed(0)}% lvl=${r.level} coins=${r.coins.toFixed(0)} gruntTTK=${r.gruntTtk == null ? '-' : r.gruntTtk.toFixed(2)} [${r.weapons}] dmgSrc=${Object.entries(r.src).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=>k+':'+Math.round(v)).join(',')} big=${r.bigHits} modes=${Object.entries(r.modes).map(([k,v])=>k+':'+Math.round(v/r.dur*dt*100)).join(',')} ${Math.round((Date.now() - t0) / 1000)}s`;
    console.log(line);
    if (args.shots && (','+args.shots+',').includes(','+r.wave+',')) {
      await page.evaluate(() => { const G = NOVA.G, st = G.state; G.state = 'pause'; window.__frameCb && window.__frameCb(performance.now()); G.state = st; });
      await page.screenshot({ path: (args.shotDir || path.join(__dirname, 'shots')) + `/${profile}-s${seed}-w${r.wave}.png` });
    }
    if (r.extracted) break;   // EXTRACT at the wave-40 victory screen (default) ends the run
    if (r.died) { dead = true; break; }
    if (r.stalled) { stalled = true; break; }
    if (r.wave >= maxWave || r.time >= maxGameTime) break;
  }
  // expedition summary (Phase 1a): outcome, duration INCLUDING boss fights (game seconds = real seconds at 1.0x)
  const vw = waves.find(w => w.victory), lastW = waves[waves.length - 1];
  const expWaves = vw ? waves.slice(0, waves.indexOf(vw) + 1) : waves.filter(w => w.wave <= 40);
  const expedition = {
    outcome: vw ? (vw.extracted ? 'extracted' : 'cleared') : dead && lastW.wave <= 40 ? 'died' : stalled ? 'stalled' : 'capped',
    reachedFinale: waves.some(w => w.wave >= 40), cleared: !!vw,
    time: vw ? vw.clearTime : expWaves.reduce((a, w) => a + w.dur, 0),
    endWave: vw ? 40 : Math.min(40, lastW.wave),
    coins: vw ? vw.expCoins : expWaves.reduce((a, w) => a + w.coins, 0), clearBonus: vw ? vw.clearBonus : 0,
    firstLvlT: lastW.firstLvlT,
    bossFights: waves.filter(w => w.bossFight).map(w => Object.assign({ wave: w.wave }, w.bossFight)),
  };
  const build = await page.evaluate(() => window.__BOT.build()).catch(e => ({ err: String(e.message) }));   // final build + every hand dealt
  // Phase 2 block: charges / mods at the end, the run-log record (finalizeRun writes it) and kill / damage by weapon
  const p2 = await page.evaluate(() => {
    const G = NOVA.G, out = { state: NOVA.p2 ? NOVA.p2.state() : null, killBy: G.killBy || null, dmgBy: G.dmgBy || null, rec: null };
    try { NOVA.finalizeRun(); const l = NOVA.runLog(); out.rec = l[l.length - 1] || null; } catch (e) { out.err = String(e && e.message || e); }
    if (out.state) out.state.cache = null;
    return out;
  }).catch(e => ({ err: String(e.message) }));
  // Phase 3 block (B adds pool / mutator options): rung, mutator, pure, meta level, module pool, the run's p3 state at start
  const p3 = { rung: p3state ? p3state.rung : rung, mut: p3state ? p3state.mut : mutator, pure: p3state ? p3state.pure : pure,
               lv: LV, pool, rack: rackN, variants, ults, ultPolicy, rule: p3state ? p3state.rule : null, hand: p3state ? p3state.hand : null };
  const result = { onVictory, expedition, p2, p3, build, tune: args.tune || null, policy: +(args.policy || 4), root, profile, LV, seed, dt, startWave, ship, start, dead, stalled, deathWave: dead ? waves[waves.length - 1].wave : null,
                   lastWave: waves[waves.length - 1].wave, cleared: waves.some(w => w.victory), clearTime: (waves.find(w => w.victory) || {}).clearTime || null, gameTime: waves[waves.length - 1].time, wallSec: (Date.now() - t0) / 1000, errors, waves };
  fs.writeFileSync(out, JSON.stringify(result, null, 1));
  console.log(`EXPEDITION ${profile} s${seed}${p3.rung ? ' r' + p3.rung : ''}${p3.mut ? ' ' + p3.mut : ''}${p3.pure ? ' pure' : ''} pool ${pool}: ${expedition.outcome} at wave ${expedition.endWave} after ${(expedition.time / 60).toFixed(2)} min, coins ${Math.round(expedition.coins)}, first level-up ${expedition.firstLvlT == null ? '-' : expedition.firstLvlT.toFixed(1) + 's'}, bosses ${expedition.bossFights.map(b => 'w' + b.wave + ':' + b.dur.toFixed(0) + 's' + (b.killed ? '' : '!')).join(' ')}`);
  if (p2 && p2.rec) { const r = p2.rec; console.log(`P2 ${profile} s${seed}: charges b${r.ch ? r.ch.b : '-'} l${r.ch ? r.ch.l : '-'} s${r.ch ? r.ch.s : '-'} rc${r.ch ? r.ch.rc : '-'} coin${r.ch ? r.ch.rcoin : '-'}, caches ${r.cache ? r.cache.length : 0}, forks ${(r.fork || []).map(f => f[0] + '.' + f[1]).join(' ') || '-'}, mods ${(r.mods || []).join(' ') || '-'}, decisions ${r.dec} gapMax ${r.gapMax}s gapMed ${r.gapMed}s`); }
  console.log(`DONE ${profile} s${seed}: ${dead ? 'DIED at wave ' + result.deathWave : stalled ? 'STALLED at wave ' + result.lastWave : 'reached wave ' + result.lastWave}${result.cleared ? ' (expedition cleared at ' + Math.round(result.clearTime) + 's)' : ''} in ${result.wallSec.toFixed(0)}s wall; errors=${errors.length}`);
  await browser.close();
})().catch(e => { console.error('BOT FAILURE:', e.stack || e.message); process.exit(1); });
