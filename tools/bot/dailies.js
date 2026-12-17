// Daily-challenge fairness check (roadmap 0.1 exit test: "a median save can claim every daily").
//   node tools/bot/dailies.js [--root DIR] [--tag dly] [--seeds 1,2,3,4] [--maxWave 90] [--days 30] [--reuse]
// 1. Plays real bot runs for the fresh / mid / strong save profiles (batch.js → tools/bot/runs/<tag>-*),
//    or reuses them with --reuse.
// 2. Builds each profile's save records from those runs (best wave/level/time/kills, most waves played,
//    battle log, local run log), plus a brand-new save with no records at all ("new", judged against the fresh runs).
// 3. In the real game, mocks the clock for days 1..N, lets the game generate each day's three challenges,
//    and checks every target against what each run of that profile actually achieved.
// PASS when, on every day and for every profile, at least half of the runs (the median run) clear all
// three challenges in that single run, and targets never grow from day to day for the same records.
// Phase 3.5 (spec 13.2): every challenge keeps its ge reward (10-14) and pays coins through NOVA.p35.coins(c.reward) > 0.
'use strict';
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]; if (!a.startsWith('--')) continue;
  const v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) args[a.slice(2)] = true; else { args[a.slice(2)] = v; i++; }
}
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const tag = args.tag || 'dly', seeds = String(args.seeds || '1,2,3,4').split(','), maxWave = String(args.maxWave || 90);
const days = +(args.days || 30), PROFILES = ['fresh', 'mid', 'strong'];
const runsDir = path.join(__dirname, 'runs');
const runFile = (p, s) => path.join(runsDir, `${tag}-${p}-s${s}.json`);

// ---- 1. bot runs
const missing = PROFILES.some(p => seeds.some(s => !fs.existsSync(runFile(p, s))));
if (!args.reuse || missing) {
  console.log(`playing ${PROFILES.length * seeds.length} bot runs (tag ${tag}, maxWave ${maxWave}) against ${root} …`);
  const r = spawnSync(process.execPath, [path.join(__dirname, 'batch.js'), tag, PROFILES.join(','), seeds.join(','), maxWave, '--root', root], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('batch failed'); process.exit(1); }
}
// ---- 2. what each run achieved (same stats the game's runValue() reads)
function achieved(r) {
  const W = r.waves, last = W[W.length - 1];
  const wl = Math.max(1, ...last.weapons.split(' ').map(s => +(s.match(/(\d+)$/) || [0, 0])[1]));
  return {
    kills: W.reduce((a, w) => a + w.kills, 0), time: Math.floor(last.time), level: last.level,
    waves: W.filter(w => !w.died && !w.stalled).length, coins: Math.floor(W.reduce((a, w) => a + w.coins, 0)),
    bosses: W.filter(w => w.boss && !w.died && !w.stalled).length, weaponLevel: wl,
    endWave: r.dead ? r.deathWave : r.lastWave, errors: r.errors.length,
  };
}
const runs = {};
for (const p of PROFILES) runs[p] = seeds.map(s => achieved(JSON.parse(fs.readFileSync(runFile(p, s)))));
function recordsFrom(list) {     // the save a pilot would have after playing these runs
  const mx = (k) => Math.max(...list.map(a => a[k]));
  return {
    best: { kills: mx('kills'), time: mx('time') },
    lifeStats: { bestWave: mx('endWave'), bestLevel: mx('level'), bestTime: mx('time'), bestRunWaves: mx('waves'),
                 bosses: list.reduce((a, b) => a + b.bosses, 0), runs: list.length },
    battleLog: list.slice().reverse().map(a => ({ wave: a.endWave, time: a.time, kills: a.kills, coins: a.coins })),
    // the game's local run log (nova_runlog_v1), oldest first: feeds the recent-median half of each target
    runLog: list.map(a => ({ v: 1, kills: a.kills, sim: a.time, lvl: a.level, wp: a.waves, coins: a.coins, bosses: a.bosses, ew: a.endWave, sw: 1 })),
  };
}
const SAVES = { new: { best: {}, lifeStats: {}, battleLog: [], runLog: [] } };
for (const p of PROFILES) SAVES[p] = recordsFrom(runs[p]);
const JUDGE = { new: 'fresh', fresh: 'fresh', mid: 'mid', strong: 'strong' };

// ---- 3. let the real game generate N days of challenges for each save
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('file://' + root + '/index.html');
  await page.waitForTimeout(1500);
  const gen = await page.evaluate(({ SAVES, days }) => {
    window.requestAnimationFrame = () => 0;
    const RD = Date, out = {};
    for (const [name, rec] of Object.entries(SAVES)) {
      const s = NOVA.save;
      s.best = { ...s.best, time: 0, kills: 0, ...rec.best };
      s.lifeStats = { ...s.lifeStats, bestWave: 0, bestLevel: 0, bestTime: 0, bestRunWaves: 0, bosses: 0, ...rec.lifeStats };
      s.battleLog = rec.battleLog.slice();
      localStorage.setItem('nova_runlog_v1', JSON.stringify(rec.runLog));
      out[name] = [];
      for (let d = 1; d <= days; d++) {
        const t = new RD(2027, 0, d, 12, 0, 0).getTime();                 // local noon, Jan d 2027
        window.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } };
        NOVA.ensureDaily();
        out[name].push({ date: NOVA.save.daily.date, chals: NOVA.save.daily.chals.map(c => ({ stat: c.stat, target: c.target, name: c.verb + ' ' + c.target + (c.unit ? ' ' + c.unit : ''),
          reward: c.reward, coins: NOVA.p35 ? NOVA.p35.coins(c.reward) : null })) });
      }
      window.Date = RD;
    }
    return out;
  }, { SAVES, days });
  await browser.close();

  let pass = true;
  const STATS = ['kills', 'time', 'level', 'waves', 'coins', 'bosses', 'weaponLevel'];
  const med = (a) => { const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  for (const name of Object.keys(SAVES)) {
    const judge = runs[JUDGE[name]], dayRows = gen[name];
    let minRate = 1, daysOk = 0; const tgt = {}, fails = {};
    for (const day of dayRows) {
      let claimAll = 0;
      for (const a of judge) if (day.chals.every(c => a[c.stat] >= c.target)) claimAll++;
      for (const c of day.chals) {
        (tgt[c.stat] = tgt[c.stat] || new Set()).add(c.target);
        const miss = judge.filter(a => a[c.stat] < c.target).length; if (miss) fails[c.name] = miss + '/' + judge.length;
      }
      const rate = claimAll / judge.length; minRate = Math.min(minRate, rate); if (rate >= 0.5) daysOk++;
    }
    const dates = new Set(dayRows.map(d => d.date)).size;
    const compounding = Object.values(tgt).some(s => s.size > 1);
    const ok = daysOk === dayRows.length && !compounding && dates === days;
    if (!ok) pass = false;
    console.log(`\n[${ok ? 'PASS' : 'FAIL'}] save "${name}" judged on ${JUDGE[name]} runs (end waves ${judge.map(a => a.endWave).join(', ')}): ` +
      `${daysOk}/${dayRows.length} days claimable by the median run · worst day ${Math.round(minRate * 100)}% of runs clear all 3 · ` +
      `distinct day keys ${dates} · targets ${compounding ? 'CHANGE between days (compounding!)' : 'stable across days'}`);
    console.log('  stat        | target | median run | runs clearing');
    for (const k of STATS) {
      if (!tgt[k]) { console.log(`  ${k.padEnd(11)} | (not offered to this save)`); continue; }
      const t = [...tgt[k]][0], vals = judge.map(a => a[k]);
      console.log(`  ${k.padEnd(11)} | ${String(t).padStart(6)} | ${String(med(vals)).padStart(10)} | ${vals.filter(v => v >= t).length}/${vals.length}`);
    }
    if (Object.keys(fails).length) console.log('  individual misses: ' + Object.entries(fails).map(([n, m]) => `${n} (${m} runs miss)`).join(' · '));
    console.log('  day 1-3: ' + dayRows.slice(0, 3).map(d => d.date + ' ' + d.chals.map(c => c.name).join(' / ')).join('  |  '));
  }
  // Phase 3.5 (13.2): the reward stays in ge (10-14) and is paid in coins (NOVA.p35.coins > 0)
  const all = Object.values(gen).reduce((a, rows) => a.concat(...rows.map(d => d.chals)), []);
  const badGe = all.filter(c => !(c.reward >= 10 && c.reward <= 14)), badCoins = all.filter(c => !(c.coins > 0));
  const ges = all.map(c => c.reward), cs = all.map(c => c.coins).filter(v => v != null);
  const geOk = all.length > 0 && !badGe.length && !badCoins.length;
  if (!geOk) pass = false;
  console.log(`\n[${geOk ? 'PASS' : 'FAIL'}] rewards: ${all.length} challenges, ge ${Math.min(...ges)}-${Math.max(...ges)} (band 10-14), coins ${cs.length ? Math.min(...cs) + '-' + Math.max(...cs) : 'none'} (> 0)` +
    (badGe.length ? ` · ${badGe.length} outside 10-14` : '') + (badCoins.length ? ` · ${badCoins.length} without coins` : ''));
  const botErr = PROFILES.reduce((a, p) => a + runs[p].reduce((x, r) => x + r.errors, 0), 0);
  if (errors.length || botErr) { pass = false; console.log('\nerrors: page ' + errors.length + ', bot runs ' + botErr + '\n' + errors.slice(0, 5).join('\n')); }
  console.log(`\nDAILIES ${pass ? 'PASS' : 'FAIL'}: ${days} days × ${Object.keys(SAVES).length} saves`);
  process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
