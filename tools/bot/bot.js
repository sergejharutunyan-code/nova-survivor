// Headless balance run of the REAL game: node tools/bot/bot.js [--root DIR] --profile fresh|mid|strong --seed N
//   [--dt 0.0166667] [--maxWave 50] [--maxGameTime 1500] [--out file.json] [--vp phone|desktop]
//   [--map frontier|veil|line] (release 3.0; default: the Frontier) [--policy 4] [--ship vanguard] [--wide] [--shots 10,20 --shotDir DIR] [--tune JSON] [--onVictory extract|continue] [--maxWaveTime 360]
//   Phase 3 · A: [--rung R] (Threat rung 0-10, forced through NOVA.p3.setRung(R, true)) [--pure] (coin meta + relics off)
//   --profile lvN sets every coin meta track to N (fresh = lv0, mid = lv15, strong = lv40)
//   Phase 3 · B: [--pool starter|p2|all] (default p2 = the 16 Phase 2 modules, starter cards, no mutators: the Phase 2 baseline)
//   [--mutator ID] (forced through NOVA.p3b.setMutator(ID, true)) [--rack N] (racks the first N of reroll, banish, lock, skip)
//   [--variants on] (every ultimate variant selected) [--ults goldrush,cryo] (the pilot owns exactly these ultimates; default: the
//   save's own, i.e. none on a fresh bot save; --ults all = the 7) [--ultPolicy normal|eager|decline|fit|sixth] (the bot's ultimate picks, README
//   "Ultimates balance"). Phase 3.5: --ults only unlocks (abilities are equipped, never dealt); --ultPolicy has no cards left to judge.
//   Phase 3.5 · A (spec 12.1), applied through NOVA.p35.give / equip / level before #playBtn:
//   [--fleet a,b,c] (owned ships: they set the weapon pool; the flown --ship is always owned; the spec's --ships, renamed because
//   batch.js sweeps --ships) [--wpool own|all] (the weapon pool: the owned ships' weapons, or all 7 as a grandfathered 2.1 save;
//   the spec's --pool, renamed because --pool is B's module pool) [--hp w,p,a] (Hardpoints 0-1) [--abil meteor:6,chrono:3]
//   (release 3.5: one weapon and one utility at most, the later one of a kind wins; the slot is bought to fit unless --hp is given; --abil all = Meteor
//   Strike and Cryo Nova at Lv 10). --profile fresh35 | early35 | mid35 | late35 | strong35 | vet35 | solo:<k>:<L> (or solo-<k>-<L>) are
//   the 12.1 presets (meta lvN + fleet + pool + Hardpoints + abilities); the flags above override a preset's part. solo:none is
//   the solo base (mid35) with no ability equipped: the "no ability" arm of the 12.3 Chrono / Cryo Nova and Midas gates.
//   [--wpnFill five|cap] (Phase 3.5 tuning): five (default) = the Phase 2 rule, new weapons up to 5 even with a 6th slot; cap = new
//   weapons up to the run's weapon cap (fills Hardpoint W2's 6th slot). See README "Phase 3.5 tuning".
//   [--aim blaster|spread|missile|orbit|nova|laser|shield] (2026-12-26): the pilot plans this one evolution: the weapon, its levels and its
//   passive come before every other card; with a form (--aim orbit.bulwark, release 4.0) that form as well. Without it the pilot picks as always. See weapons.js.
//   [--know off] (release 4.0): a pilot who has not solved a recipe yet: no card is worth more because a recipe asks for it. Release 4.0.2: the save knows the recipes too
//                then, except that of a brand-new account (fresh…): the game helps the right passive along only until a recipe is solved (evoCall in game.js).
//   [--taste mixed|fixed] (release 4.0): mixed (default) = every flight levels its weapons in an order of its own, drawn from the seed, the ship's own weapon early;
//   fixed = the one order of the pilot until 3.5 (Blaster, Scatter, Swarm, Rail, Nova, Orbs).
//   [--life mixed|yes|no] (release 4.0.2): the passive Revive: mixed (default) = every other flight, by its seed, goes for it; yes = all do, no = none takes it.
//   [--overflow off] (2026-12-20, spec 18.4): no Overflow card is dealt (NOVA.p35b.ofOff), for the Threat 10 with / without test.
//   Phase 4 · B (spec 4.3.9): --profile weekly --weekly 2026-W52 flies that week's challenge (a new player's save; the week lends its ship,
//   coin tracks, weapons and ability; the loadout flags do nothing). batch.js --weeks a,b,c sweeps weeks; analyze.js --wk sums up the medals.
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
const wide = !!args.wide;                              // release 2.5: fly the run in the Wide view
const rung = args.rung != null && args.rung !== true ? Math.max(0, Math.min(10, +args.rung | 0)) : null;   // Phase 3 · A
const pure = args.pure === true || args.pure === 'true' || args.pure === '1';
const pool = ['starter', 'p2', 'all'].includes(args.pool) ? args.pool : 'p2';                       // Phase 3 · B
const mutator = typeof args.mutator === 'string' ? args.mutator : null;
const rackN = Math.max(0, Math.min(4, +(args.rack || 0) | 0)), variants = args.variants === 'on' || args.variants === true;
const ULT_ALL = ['tempest', 'meteor', 'singularity', 'cryo', 'chrono', 'annihilate', 'goldrush'];
const ults = typeof args.ults === 'string' ? (args.ults === 'all' ? ULT_ALL.slice() : args.ults.split(',').filter(Boolean)) : null;   // owned ultimates (special weapons)
const ultPolicy = ['normal', 'eager', 'decline', 'fit', 'sixth'].includes(args.ultPolicy) ? args.ultPolicy : 'normal';   // bot policy for ultimates
const overflowOff = args.overflow === 'off';   // 2026-12-20 (spec 18.4): --overflow off = no Overflow card is dealt (NOVA.p35b.ofOff)
const know = args.know === 'off' ? 'off' : 'on', taste = args.taste === 'fixed' ? 'fixed' : 'mixed', life = ['yes', 'no'].includes(args.life) ? args.life : 'mixed';
const wpnFill = args.wpnFill === 'cap' ? 'cap' : 'five';   // Phase 3.5 tuning: new weapons up to 5 (five, the Phase 2 rule) or up to the run's weapon cap (cap)
const out = args.out || path.join(__dirname, 'runs', `run-${profile}-s${seed}${rung != null ? '-r' + rung : ''}${mutator ? '-' + mutator : ''}.json`);
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const vp = args.vp === 'desktop' ? { width: 1280, height: 800 } : { width: 430, height: 880 };
// Phase 3.5 · A: the 12.1 profiles. fleet = owned ships (pool sizes 3 / 4 / 5 / 7), hp = [w, p, a], abil = [[key, level], ...] in slot order
const SHIPS5 = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'];
const P35_PROFILES = {
  fresh35:  { lv: 0,  fleet: ['vanguard'], wpool: 'own', hp: [0, 0, 0], abil: [] },
  early35:  { lv: 6,  fleet: ['vanguard', 'reaper'], wpool: 'own', hp: [0, 1, 0], abil: [['tempest', 2]] },
  mid35:    { lv: 15, fleet: ['vanguard', 'reaper', 'bastion'], wpool: 'own', hp: [1, 1, 1], abil: [['tempest', 4], ['chrono', 3]] },
  late35:   { lv: 25, fleet: SHIPS5, wpool: 'own', hp: [1, 1, 1], abil: [['meteor', 8], ['chrono', 6]] },        // until 3.4: Meteor 8, Tempest 8, Chrono 6 in three slots
  strong35: { lv: 40, fleet: SHIPS5, wpool: 'own', hp: [1, 1, 1], abil: [['meteor', 10], ['cryo', 10]] },         // until 3.4: Meteor, Tempest and Singularity at Lv 10
  vet35:    { lv: 15, fleet: ['vanguard'], wpool: 'all', hp: [1, 1, 0], abil: [['tempest', 1]] },
  weekly:   { lv: 0,  fleet: ['vanguard'], wpool: 'own', hp: [0, 0, 0], abil: [] },   // Phase 4 · B: with --weekly ID
};
const soloM = /^solo[:-]([a-z]+)(?:[:-](\d+))?$/.exec(profile);   // solo:none (no level) = the solo base with no ability (the 12.3 "no ability" arm)
const preset = P35_PROFILES[profile] || (soloM && (soloM[1] === 'none' || soloM[2]) ? Object.assign({}, P35_PROFILES.mid35, { abil: soloM[1] === 'none' ? [] : [[soloM[1], +soloM[2]]] }) : null);
const LV = preset ? preset.lv : /^lv\d+$/.test(profile) ? +profile.slice(2) : { fresh: 0, mid: 15, strong: 40 }[profile];   // coin meta-upgrade level on every track
if (LV == null) { console.error('unknown --profile ' + profile + ' (fresh|mid|strong|lvN|fresh35|early35|mid35|late35|strong35|vet35|solo:<k>:<L>|solo:none)'); process.exit(2); }
const ABIL_ALL = [['meteor', 10], ['cryo', 10]];   // --abil all (the soak loadout)
const parseAbil = (v) => v === 'all' ? ABIL_ALL.map(a => a.slice()) : String(v).split(',').filter(Boolean).map(x => { const [k, L] = x.split(':'); return [k, Math.max(1, Math.min(10, +L || 1))]; });
const hpFlag = typeof args.hp === 'string' ? args.hp.split(',').map((x, i) => Math.max(0, Math.min(1, +x | 0))) : null;
const p35 = {                                       // what the 2.2 save holds for this run (the run file's p35 block)
  fleet: typeof args.fleet === 'string' ? args.fleet.split(',').filter(Boolean) : preset ? preset.fleet.slice() : [],
  wpool: args.wpool === 'all' || args.wpool === 'own' ? args.wpool : preset ? preset.wpool : 'own',
  abil: typeof args.abil === 'string' ? parseAbil(args.abil) : preset ? preset.abil.map(a => a.slice()) : [],
};
p35.hp = hpFlag ? [hpFlag[0] | 0, hpFlag[1] | 0, hpFlag[2] | 0] : preset ? preset.hp.slice() : [0, 0, 0];
if (!hpFlag && p35.abil.length > 1) p35.hp[2] = 1;   // the slot is bought to fit --abil
if (ults) console.log('note: --ults only unlocks abilities in 2.2 (they are equipped, never dealt as cards); use --abil k:L to equip them');
const maxWaveTime = +(args.maxWaveTime || (rung != null && rung >= 8 ? 480 : 360));   // Phase 3: twin finales (r10) are not cut short
const ship = args.ship || 'vanguard', map = typeof args.map === 'string' ? args.map : null, lineNums = args.line ? JSON.parse(args.line) : null;
const weekly = typeof args.weekly === 'string' ? args.weekly : null;   // Phase 4 · B: a week id
if ((profile === 'weekly') !== !!weekly) { console.error('--profile weekly and --weekly <week id> go together'); process.exit(2); }
const onVictory = args.onVictory === 'continue' ? 'continue' : 'extract';   // what the bot picks on the wave-40 victory screen

(async () => {
  const t0 = Date.now();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (args.trace) await page.addInitScript((t) => { window.NOVA_TRACE = JSON.parse(t); }, args.trace);
  if (args.tune) await page.addInitScript((t) => { window.NOVA_TUNE = JSON.parse(t); }, args.tune);
  if (args.aim) await page.addInitScript((a) => { window.NOVA_AIM = a; }, args.aim);
  await page.addInitScript({ path: path.join(__dirname, 'bot-inpage.js') });
  await page.goto('file://' + root + '/index.html#seed=' + seed);
  await page.waitForTimeout(2200);
  const daily = page.locator('#daily [data-close="daily"]').first();
  if (await daily.isVisible().catch(() => false)) await daily.click().catch(() => {});
  const solved = know === 'on' && !/^fresh/.test(profile);
  const p35got = await page.evaluate(({ LV, ship, map, lineNums, wide, rung, pure, pool, mutator, rackN, variants, ults, p35, overflowOff, solved }) => {
    window.__raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => { window.__frameCb = cb; return 0; };   // stop the real-time loop (keep the callback for debug renders)
    const s = NOVA.save;
    for (const k of ['might', 'vitality', 'swift', 'haste', 'magnet', 'greed']) s.meta[k] = LV;
    for (const k in s.p2w) s.p2w[k] = 0;
    for (const k in s.relics) s.relics[k] = 0;
    s.muted = 1; s.ship = ship; if (!s.ships.includes(ship)) s.ships.push(ship);
    if (ults) s.unlockedWeapons = ults.slice();
    s.view = wide ? 1 : 0;
    if (s.mastery && NOVA.p2 && NOVA.p2.EVO_RECIPES) s.mastery.evolved = solved ? Object.keys(NOVA.p2.EVO_RECIPES) : [];
    if (map) NOVA.p5.force(map);
    if (lineNums) for (const k in lineNums) { const v = lineNums[k], Q = NOVA.p5.LNQ; if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(Q[k], v); else Q[k] = v; }
    if (NOVA.p3) { if (rung != null) NOVA.p3.setRung(rung, true); if (pure) NOVA.p3.setMeta(false); }   // Phase 3 · A
    if (NOVA.p3b) {                                                                                       // Phase 3 · B
      NOVA.p3b.setPool(pool);
      if (mutator) NOVA.p3b.setMutator(mutator, true);
      ['reroll', 'banish', 'lock', 'skip'].forEach((k, i) => { s.rack[k] = i < rackN ? 1 : 0; });
      if (variants) NOVA.p3b.setVariants(true);
    }
    if (overflowOff && NOVA.p35b) NOVA.p35b.ofOff = true;                                                // --overflow off
    if (!NOVA.p35) return null;                                                                           // Phase 3.5 · A (12.1)
    for (const k of p35.fleet) NOVA.p35.give('ship', k);
    if (p35.wpool === 'all') NOVA.p35.give('pool', 'all');
    const h = NOVA.p35.hp(); ['w', 'p', 'a'].forEach((t, i) => { for (let n = h[t] | 0; n < p35.hp[i]; n++) NOVA.p35.give('hp', t); });
    p35.abil.forEach(([k, L], i) => { NOVA.p35.give('ability', k); NOVA.p35.level(k, L); NOVA.p35.equip(i, k); });
    return { pool: NOVA.p35.pool(), hp: NOVA.p35.hp(), abil: NOVA.p35.abil().map(a => a.key + ':' + a.abil) };
  }, { LV, ship, map, lineNums, wide, rung, pure, pool, mutator, rackN, variants, ults, p35, overflowOff, solved });
  await page.evaluate(() => new Promise(r => window.__raf(() => r(0))));      // the one real frame that was already on its way falls into the menu, not into the flight: a weekly starts at once and took it along now and then
  await page.evaluate(() => window.__reseed && window.__reseed());      // the same numbers for every flight of this seed, however long the menu took
  if (weekly) { if (!await page.evaluate((id) => NOVA.p4.weekly.start(id), weekly)) throw new Error('no such week: ' + weekly); } else await page.click('#playBtn');
  await page.waitForTimeout(50);
  const waves = [];
  let dead = false, stalled = false;
  const p3state = await page.evaluate(() => NOVA.p3 ? NOVA.p3.state() : null);
  const p35run = await page.evaluate(() => NOVA.p35 ? { abil: NOVA.p35.abil().map(a => a.key + ':' + a.abil), pool: NOVA.p35.pool() } : null);   // the run's loadout
  const start = await page.evaluate(() => ({ wave: NOVA.G.wave, level: NOVA.G.player.level, hp: NOVA.G.player.maxHp,
    dmg: NOVA.G.player.damageMult, fire: NOVA.G.player.fireRateMult, weapons: NOVA.G.player.weapons.map(w => w.key + w.level).join(' ') }));
  while (true) {
    const r = await page.evaluate((o) => window.__BOT.runWave(o), { dt, maxWaveTime, policy: +(args.policy || 4), onVictory, ultPolicy, wpnFill, know, taste, life });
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
               lv: LV, pool, rack: rackN, variants, ults, ultPolicy, wpnFill, know, solved, taste, life, rule: p3state ? p3state.rule : null, hand: p3state ? p3state.hand : null };
  const p35out = Object.assign({}, p35, { got: p35got, run: p35run });   // asked (fleet, wpool, hp, abil), set, and live at the start
  const result = { map: map || 'frontier', weekly: weekly ? ((p2.rec || {}).wk || { id: weekly }) : null, onVictory, expedition, p2, p3, p35: p35out, build, tune: args.tune || null, aim: args.aim || undefined, overflow: overflowOff ? 'off' : 'on', policy: +(args.policy || 4), root, profile, LV, seed, dt, view: wide ? 1 : 0, ship, start, dead, stalled, deathWave: dead ? waves[waves.length - 1].wave : null,
                   lastWave: waves[waves.length - 1].wave, cleared: waves.some(w => w.victory), clearTime: (waves.find(w => w.victory) || {}).clearTime || null, gameTime: waves[waves.length - 1].time, wallSec: (Date.now() - t0) / 1000, errors, waves };
  fs.writeFileSync(out, JSON.stringify(result, null, 1));
  console.log(`EXPEDITION ${profile} s${seed}${p3.rung ? ' r' + p3.rung : ''}${p3.mut ? ' ' + p3.mut : ''}${p3.pure ? ' pure' : ''} pool ${pool}${p35run ? ' · weapons ' + p35run.pool.length + ' · hp ' + p35.hp.join('/') + ' · abil ' + (p35run.abil.join(',') || '-') : ''}: ${expedition.outcome} at wave ${expedition.endWave} after ${(expedition.time / 60).toFixed(2)} min, coins ${Math.round(expedition.coins)}, first level-up ${expedition.firstLvlT == null ? '-' : expedition.firstLvlT.toFixed(1) + 's'}, bosses ${expedition.bossFights.map(b => 'w' + b.wave + ':' + b.dur.toFixed(0) + 's' + (b.killed ? '' : '!')).join(' ')}`);
  if (p2 && p2.rec) { const r = p2.rec; console.log(`P2 ${profile} s${seed}: charges b${r.ch ? r.ch.b : '-'} l${r.ch ? r.ch.l : '-'} s${r.ch ? r.ch.s : '-'} rc${r.ch ? r.ch.rc : '-'} coin${r.ch ? r.ch.rcoin : '-'}, caches ${r.cache ? r.cache.length : 0}, forks ${(r.fork || []).map(f => f[0] + '.' + f[1]).join(' ') || '-'}, mods ${(r.mods || []).join(' ') || '-'}, decisions ${r.dec} gapMax ${r.gapMax}s gapMed ${r.gapMed}s`); }
  console.log(`DONE ${profile} s${seed}: ${dead ? 'DIED at wave ' + result.deathWave : stalled ? 'STALLED at wave ' + result.lastWave : 'reached wave ' + result.lastWave}${result.cleared ? ' (expedition cleared at ' + Math.round(result.clearTime) + 's)' : ''} in ${result.wallSec.toFixed(0)}s wall; errors=${errors.length}`);
  await browser.close();
})().catch(e => { console.error('BOT FAILURE:', e.stack || e.message); process.exit(1); });
