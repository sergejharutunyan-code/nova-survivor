// Aggregate bot runs: node tools/bot/analyze.js <tag> [profiles csv] [--json out.json] [--summary]   (reads tools/bot/runs/)
// Per profile & wave: medians over the seeds that were still alive at that wave.
'use strict';
const fs = require('fs'), path = require('path');
const tag = process.argv[2];
const profiles = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'fresh,mid,strong').split(',');
const ji = process.argv.indexOf('--json');
const dir = path.join(__dirname, 'runs');
const med = (a) => { const b = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const sum = (a) => a.reduce((x, y) => x + y, 0);
const out = {};
for (const prof of profiles) {
  const files = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-' + prof + '-s') && f.endsWith('.json'));
  const runs = files.map(f => JSON.parse(fs.readFileSync(path.join(dir, f))));
  if (!runs.length) continue;
  const endW = runs.map(r => r.dead ? r.deathWave : r.lastWave);
  const res = { profile: prof, n: runs.length, deathWaves: runs.map(r => r.dead ? r.deathWave : (r.stalled ? 'S' : '>') + r.lastWave), medianEnd: med(endW), waves: [] };
  const maxW = Math.max(...runs.map(r => r.lastWave));
  // cumulative economy over waves 1..30 (per run), with game time
  res.econ = runs.map(r => {
    let coins = 0, t = 0, xp = 0, lvl = 1; const marks = {};
    for (const w of r.waves) { coins += w.coins; t += w.dur; xp += w.xp; lvl = w.level; if ([10, 15, 20, 25, 30].includes(w.wave)) marks[w.wave] = { coins: Math.round(coins), t: Math.round(t), coinsPerMin: +(coins / t * 60).toFixed(1), lvl }; }
    return { seed: r.seed, end: r.dead ? r.deathWave : r.lastWave, totalCoins: Math.round(coins), gameMin: +(t / 60).toFixed(2), coinsPerGameMin: +(coins / t * 60).toFixed(1), marks };
  });
  for (let w = runs[0].startWave || 1; w <= maxW; w++) {
    const rows = runs.map(r => r.waves.find(x => x.wave === w)).filter(Boolean);
    if (!rows.length) continue;
    const full = rows.filter(x => !x.died && !x.stalled);
    const R = full.length ? full : rows;
    const srcTot = {}; for (const x of rows) for (const [k, v] of Object.entries(x.src || {})) srcTot[k] = (srcTot[k] || 0) + v / rows.length;
    res.waves.push({
      w, n: rows.length, boss: rows[0].boss,
      dur: med(R.map(x => x.dur)), killsPerSec: med(R.map(x => x.killsPerSec)), spawnsPerSec: med(R.map(x => x.spawnsPerSec)),
      incomingHpPerSec: med(R.map(x => x.incomingHpPerSec)), effDps: med(R.map(x => x.effDps)),
      sheetSt: med(R.map(x => x.sheetSt)), sheetCrowd: med(R.map(x => x.sheetCrowd)),
      aliveAvg: med(R.map(x => x.aliveAvg)), aliveMax: med(R.map(x => x.aliveMax)),
      endHpPct: med(rows.map(x => x.endHpPct)), minHpPct: med(rows.map(x => x.minHpPct)), takenPctMaxHp: med(rows.map(x => x.takenPctMaxHp)), maxHp: med(rows.map(x => x.maxHp)),
      coinsPerMin: med(R.map(x => x.coinsPerMin)), coins: med(R.map(x => x.coins)), xp: med(R.map(x => x.xp)), level: med(rows.map(x => x.level)),
      gruntHp: med(rows.map(x => x.gruntHp || null)), gruntTtk: med(R.map(x => x.gruntTtk)), avgLifetime: med(R.map(x => x.avgLifetime)),
      deaths: rows.filter(x => x.died).length, stalls: rows.filter(x => x.stalled).length, bigHits: med(rows.map(x => x.bigHits)),
      src: Object.fromEntries(Object.entries(srcTot).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => [k, Math.round(v)])),
    });
  }
  out[prof] = res;
}
const f = (x, d = 0) => x == null ? '-' : (Math.abs(x) >= 1e6 ? x.toExponential(2) : x.toFixed(d));
const quiet = process.argv.includes('--summary');
for (const prof of Object.keys(out)) {
  if (quiet) break;
  const r = out[prof];
  console.log(`\n### ${tag} / ${prof}: n=${r.n} end waves = ${r.deathWaves.join(', ')} (median ${r.medianEnd})`);
  console.log('econ:', r.econ.map(e => `s${e.seed}: end w${e.end}, ${e.totalCoins} coins in ${e.gameMin} game-min (${e.coinsPerGameMin}/game-min) ` + Object.entries(e.marks).map(([w, m]) => `w${w}:${m.coins}c/${m.t}s/L${m.lvl}`).join(' ')).join('\n      '));
  console.log('| wave | n | dur s | kills/s | spawns/s | incoming HP/s | eff DPS | sheet DPS (1-tgt/crowd) | alive avg/max | end HP% | taken %maxHP | lvl | coins/min | grunt HP | grunt TTK s | enemy lifetime s | deaths | top damage sources |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const w of r.waves) {
    console.log(`| ${w.w}${w.boss ? 'B' : ''} | ${w.n} | ${f(w.dur, 1)} | ${f(w.killsPerSec, 2)} | ${f(w.spawnsPerSec, 2)} | ${f(w.incomingHpPerSec)} | ${f(w.effDps)} | ${f(w.sheetSt)}/${f(w.sheetCrowd)} | ${f(w.aliveAvg)}/${f(w.aliveMax)} | ${f(w.endHpPct * 100)} | ${f(w.takenPctMaxHp * 100)} | ${f(w.level)} | ${f(w.coinsPerMin, 1)} | ${f(w.gruntHp)} | ${f(w.gruntTtk, 2)} | ${f(w.avgLifetime, 1)} | ${w.deaths}${w.stalls ? '+' + w.stalls + 'S' : ''} | ${Object.entries(w.src).map(([k, v]) => k + ':' + v).join(' ')} |`);
  }
}
// ---- expedition summary (Phase 1a tuning): one row per profile. Times are game seconds = real seconds at 1.0x
// (card picks excluded). Boss fight = first tick a boss is alive -> last boss dead.
const pct = (a, n) => n ? Math.round(100 * a / n) + '%' : '-';
const mm = (s) => s == null ? '-' : (s / 60).toFixed(1);
const rows = [];
for (const prof of Object.keys(out)) {
  const files = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-' + prof + '-s') && f.endsWith('.json'));
  const runs = files.map(f => JSON.parse(fs.readFileSync(path.join(dir, f)))).filter(r => r.expedition);
  if (!runs.length) continue;
  const X = runs.map(r => r.expedition), n = runs.length;
  const fights = (pred) => med([].concat(...X.map(x => x.bossFights.filter(pred).map(b => b.dur))));
  const c30 = runs.map(r => { const w = r.waves.filter(x => x.wave <= 30); if (!w.length || r.lastWave < 30) return null; return w.reduce((a, x) => a + x.coins, 0) / w.reduce((a, x) => a + x.dur, 0) * 60; });
  const cAll = X.map(x => x.coins / x.time * 60);
  rows.push({ prof, n, past10: pct(X.filter(x => x.endWave > 10 || x.cleared).length, n), reach: pct(X.filter(x => x.reachedFinale).length, n), clear: pct(X.filter(x => x.cleared).length, n),
    expMin: mm(med(X.map(x => x.time))), clrMin: mm(med(X.filter(x => x.cleared).map(x => x.time))), endW: med(X.map(x => x.endWave)),
    b10: fights(b => b.wave === 10), b20: fights(b => b.wave === 20), b30: fights(b => b.wave === 30), b40: fights(b => b.wave === 40 && b.killed !== undefined),
    c30: med(c30), cAll: med(cAll), coins: med(X.map(x => x.coins)), coinsClr: med(X.filter(x => x.cleared).map(x => x.coins)), lvl1: med(X.map(x => x.firstLvlT)) });
}
if (rows.length) {
  console.log(`\n### ${tag}: expedition summary (medians; times in real minutes at 1.0x, boss fights in s)`);
  console.log('| profile | n | past w10 | reach w40 | clear w40 | exp. length min (all / cleared) | end wave | boss w10 / w20 / w30 s | ultimate w40 s | coins/min w1-30 | coins/min exp. | coins/exp. (all / cleared) | 1st level-up s |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.prof} | ${r.n} | ${r.past10} | ${r.reach} | ${r.clear} | ${r.expMin} / ${r.clrMin} | ${r.endW} | ${f(r.b10)} / ${f(r.b20)} / ${f(r.b30)} | ${f(r.b40)} | ${f(r.c30)} | ${f(r.cAll)} | ${f(r.coins)} / ${f(r.coinsClr)} | ${f(r.lvl1, 1)} |`);
  out.expeditionSummary = rows;
}
if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(out, null, 1));
