// Aggregate bot runs: node tools/bot/analyze.js <tag> [profiles csv] [--json out.json]   (reads tools/bot/runs/)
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
for (const prof of Object.keys(out)) {
  const r = out[prof];
  console.log(`\n### ${tag} / ${prof}: n=${r.n} end waves = ${r.deathWaves.join(', ')} (median ${r.medianEnd})`);
  console.log('econ:', r.econ.map(e => `s${e.seed}: end w${e.end}, ${e.totalCoins} coins in ${e.gameMin} game-min (${e.coinsPerGameMin}/game-min) ` + Object.entries(e.marks).map(([w, m]) => `w${w}:${m.coins}c/${m.t}s/L${m.lvl}`).join(' ')).join('\n      '));
  console.log('| wave | n | dur s | kills/s | spawns/s | incoming HP/s | eff DPS | sheet DPS (1-tgt/crowd) | alive avg/max | end HP% | taken %maxHP | lvl | coins/min | grunt HP | grunt TTK s | enemy lifetime s | deaths | top damage sources |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const w of r.waves) {
    console.log(`| ${w.w}${w.boss ? 'B' : ''} | ${w.n} | ${f(w.dur, 1)} | ${f(w.killsPerSec, 2)} | ${f(w.spawnsPerSec, 2)} | ${f(w.incomingHpPerSec)} | ${f(w.effDps)} | ${f(w.sheetSt)}/${f(w.sheetCrowd)} | ${f(w.aliveAvg)}/${f(w.aliveMax)} | ${f(w.endHpPct * 100)} | ${f(w.takenPctMaxHp * 100)} | ${f(w.level)} | ${f(w.coinsPerMin, 1)} | ${f(w.gruntHp)} | ${f(w.gruntTtk, 2)} | ${f(w.avgLifetime, 1)} | ${w.deaths}${w.stalls ? '+' + w.stalls + 'S' : ''} | ${Object.entries(w.src).map(([k, v]) => k + ':' + v).join(' ')} |`);
  }
}
if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(out, null, 1));
