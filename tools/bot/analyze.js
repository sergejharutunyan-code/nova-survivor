// Aggregate bot runs: node tools/bot/analyze.js <tag> [profiles csv] [--json out.json] [--summary] [--p2] [--p3] [--ults] [--abil] [--late] [--wk]
//   [--seeds 1-4 | 1,2,5] (only these seeds)   (reads tools/bot/runs/)
// --summary: one row per profile, and under it where the flights are lost: of those that reach a sector, how many end in it (release 4.0;
//       a clear rate can look right over a wall, this row shows it).
// --p2: the Phase 2 exit tests (spec 8.1 decision gaps, 8.2 kill share, 8.4 charge usage), forks, caches, clear rate.
// --p3: Phase 3 tables per profile x ship x rung (n, reach w40, clears, median length, coins/min whole run / cleared runs,
//       finale length, stalls) and the verdicts of docs/phase3-options-over-numbers.md 9.1 (ship balance), 9.2 (rung curve), 9.3 (economy).
// --ults: the ultimates study (README "Ultimates balance"): clear rate, death waves, coins/min, level at w10/20/30, every ultimate
//       offered / picked (level-up level) / final level / kill and damage share per run, the build at the end (normal weapon levels,
//       evolutions, forks, Reinforce, Nanobots, amplifiers) and the hands (ultimate and survival cards dealt per level-up).
//       --runs also prints one row per run. (Phase 3.5: ultimates are abilities, never dealt; this reads Phase 3 run files.)
// --abil: Phase 3.5 abilities (spec 12.3 / 13.5): kill share per ability when equipped and of all equipped abilities together
//       (abilities count in the denominator), waves 1-30 against 31-40 (from the per-wave kill totals `kb`, bot.js since 3.5), and
//       Midas: coins/min and clear rate of the runs that equip it against those that don't, over the profiles given.
// --late: Phase 3.5 · B caps and late hands (spec 7.4, 12.3 "Late hands", 13.5), per profile and ship: the hands dealt before
//       wave 40 that hold a filler (gate <= 10% at mid35, Reaper included), rec.ex (gate: median >= 38 at mid35), late cards dealt /
//       taken per run, Overflow and Ability Tune stacks, the caps and when they filled, and the late hands that are real decisions.
// --wk: Phase 4 · B, the weekly challenge (spec 4.3.9; node tools/bot/analyze.js <tag> weekly --summary --wk): medals per week, ship,
//       mutator and twist, score quartiles, deaths by wave, and the medal bands (bronze >= 85%, silver 50-85%, gold 15-50%, platinum 2-20%).
// Run log v3 (Phase 3) and v4 (Phase 3.5: abil, caps, pool, pass, of, ex) records are both read.
// Per profile & wave: medians over the seeds that were still alive at that wave.
'use strict';
const fs = require('fs'), path = require('path');
const tag = process.argv[2];
const profiles = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : 'fresh,mid,strong').split(',');
const ji = process.argv.indexOf('--json');
const si = process.argv.indexOf('--seeds'), sv = si > 0 ? String(process.argv[si + 1] || '') : '', sm = /^(\d+)-(\d+)$/.exec(sv);
const seedOk = si < 0 ? () => true : sm ? (s) => s >= +sm[1] && s <= +sm[2] : (s) => sv.split(',').map(Number).includes(s);
const dir = path.join(__dirname, 'runs');
const med = (a) => { const b = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const sum = (a) => a.reduce((x, y) => x + y, 0);
const out = {};
for (const prof of profiles) {
  const files = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-' + prof + '-s') && f.endsWith('.json'));
  const runs = files.map(f => JSON.parse(fs.readFileSync(path.join(dir, f)))).filter(r => seedOk(r.seed));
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
  for (let w = 1; w <= maxW; w++) {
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
  const runs = files.map(f => JSON.parse(fs.readFileSync(path.join(dir, f)))).filter(r => r.expedition && seedOk(r.seed));
  if (!runs.length) continue;
  const X = runs.map(r => r.expedition), n = runs.length;
  const fights = (pred) => med([].concat(...X.map(x => x.bossFights.filter(pred).map(b => b.dur))));
  const c30 = runs.map(r => { const w = r.waves.filter(x => x.wave <= 30); if (!w.length || r.lastWave < 30) return null; return w.reduce((a, x) => a + x.coins, 0) / w.reduce((a, x) => a + x.dur, 0) * 60; });
  const cAll = X.map(x => x.coins / x.time * 60);
  rows.push({ prof, n, past10: pct(X.filter(x => x.endWave > 10 || x.cleared).length, n), reach: pct(X.filter(x => x.reachedFinale).length, n), clear: pct(X.filter(x => x.cleared).length, n),
    expMin: mm(med(X.map(x => x.time))), clrMin: mm(med(X.filter(x => x.cleared).map(x => x.time))), endW: med(X.map(x => x.endWave)),
    b10: fights(b => b.wave === 10), b20: fights(b => b.wave === 20), b30: fights(b => b.wave === 30), b40: fights(b => b.wave === 40 && b.killed !== undefined),
    c30: med(c30), cAll: med(cAll), coins: med(X.map(x => x.coins)), coinsClr: med(X.filter(x => x.cleared).map(x => x.coins)), lvl1: med(X.map(x => x.firstLvlT)), ends: X.map(x => x.cleared ? 99 : x.endWave) });
}
if (rows.length) {
  console.log(`\n### ${tag}: expedition summary (medians; times in real minutes at 1.0x, boss fights in s)`);
  console.log('| profile | n | past w10 | reach w40 | clear w40 | exp. length min (all / cleared) | end wave | boss w10 / w20 / w30 s | ultimate w40 s | coins/min w1-30 | coins/min exp. | coins/exp. (all / cleared) | 1st level-up s |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.prof} | ${r.n} | ${r.past10} | ${r.reach} | ${r.clear} | ${r.expMin} / ${r.clrMin} | ${r.endW} | ${f(r.b10)} / ${f(r.b20)} / ${f(r.b30)} | ${f(r.b40)} | ${f(r.c30)} | ${f(r.cAll)} | ${f(r.coins)} / ${f(r.coinsClr)} | ${f(r.lvl1, 1)} |`);
  out.expeditionSummary = rows;
  const SECT = [[1, 10], [11, 15], [16, 20], [21, 25], [26, 30], [31, 35], [36, 40]];
  console.log(`\n| lost in waves | ${SECT.map(a => a.join('-')).join(' | ')} |\n|---|${SECT.map(() => '---|').join('')}`);
  for (const r of rows) console.log(`| ${r.prof} | ` + SECT.map(([a, b]) => { const at = r.ends.filter(w => w >= a).length, lost = r.ends.filter(w => w >= a && w <= b).length; return at ? `${lost} of ${at} (${pct(lost, at)})` : '-'; }).join(' | ') + ' |');
  // finale length per ultimate: a self-healing outlier (the Phase 2 Leech stall) shows up here
  for (const prof of Object.keys(out)) {
    const files = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-' + prof + '-s') && f.endsWith('.json'));
    const by = {};
    for (const f of files) { const r = JSON.parse(fs.readFileSync(path.join(dir, f))); if (!r.expedition || !seedOk(r.seed)) continue;
      for (const b of r.expedition.bossFights) if (b.wave === 40 && b.name) (by[b.name] = by[b.name] || []).push(b); }
    const names = Object.keys(by); if (!names.length) continue;
    console.log(`${prof} finale by ultimate: ` + names.map(k => { const d = by[k].map(b => b.dur); return `${k} n${d.length} med ${f(med(d))}s max ${f(Math.max(...d))}s unkilled ${by[k].filter(b => !b.killed).length}`; }).join(' | '));
  }
}
// ---- Phase 2 exit tests (docs/phase2-weighted-picks.md section 8), from each run file's p2.rec (run log v2)
if (process.argv.includes('--p2')) {
  const WK = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'];
  for (const prof of profiles) {
    const files = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-' + prof + '-s') && f.endsWith('.json'));
    const runs = files.map(f => JSON.parse(fs.readFileSync(path.join(dir, f)))).filter(r => r.p2 && r.p2.rec && r.p2.rec.v >= 2 && seedOk(r.seed));
    if (!runs.length) { console.log(`\n### ${tag} / ${prof}: no Phase 2 run records (p2.rec)`); continue; }
    const recs = runs.map(r => r.p2.rec), n = recs.length;
    // 8.1 decision gaps: runs that reached w40
    const fin = runs.filter(r => r.expedition && r.expedition.reachedFinale).map(r => r.p2.rec);
    const gapOk = fin.filter(r => r.gapMax <= 90).length;
    const gapMed = med(recs.map(r => r.gapMed)), gapMedFin = med(fin.map(r => r.gapMed));
    // 8.2 kill share (weapons only: 'other' and 'module' excluded)
    const pooled = {}; let tot = 0;
    const owned = {}; for (const k of WK) owned[k] = [];
    for (const r of recs) {
      const kill = r.kill || {}; let rt = 0;
      for (const k of WK) { rt += kill[k] || 0; pooled[k] = (pooled[k] || 0) + (kill[k] || 0); }
      tot += rt;
      const lv = {}; for (const w of r.wpn || []) { const m = /^(\w+):(\d+)/.exec(w); if (m) lv[m[1]] = +m[2]; }
      if (rt > 0) for (const k of WK) if ((lv[k] || 0) >= 4) owned[k].push((kill[k] || 0) / rt);
    }
    const share = (k) => tot ? pooled[k] / tot : 0, mean = (a) => a.length ? sum(a) / a.length : null;
    const top = WK.slice().sort((a, b) => share(b) - share(a))[0];
    const ref = Math.max(mean(owned.blaster) || 0, mean(owned.missile) || 0);
    const bOk = ['nova', 'orbit', 'laser'].map(k => ({ k, v: mean(owned[k]), ok: mean(owned[k]) != null && ref > 0 && mean(owned[k]) >= 0.6 * ref }));
    // 8.4 charges, forks, caches, clears
    const used = (key) => recs.filter(r => r.ch && r.ch[key] >= 1).length;
    const forks = {}; for (const r of recs) for (const fk of r.fork || []) forks[fk[0] + '.' + fk[1]] = (forks[fk[0] + '.' + fk[1]] || 0) + 1;
    const caches = recs.map(r => (r.cache || []).length), salv = recs.reduce((a, r) => a + (r.cache || []).filter(c => c[3] === 'salvage').length, 0);
    const evo = recs.reduce((a, r) => a + (r.cache || []).filter(c => typeof c[3] === 'number' && String(c[2][c[3]]).startsWith('ev.')).length, 0);
    const clears = runs.filter(r => r.expedition && r.expedition.cleared).length;
    const P = (x) => x == null ? '-' : Math.round(x * 100) + '%';
    const gm = fin.length ? gapMedFin : gapMed;
    console.log(`\n### ${tag} / ${prof}: Phase 2 exit tests (n=${n}, reached w40 ${fin.length}, cleared ${clears} = ${P(clears / n)}; 8.2 rows read N/A when no run has kill data)`);
    console.log('| test | value | target | pass |');
    console.log('|---|---|---|---|');
    console.log(`| 8.1 max gap <= 90 s (runs reaching w40) | ${gapOk}/${fin.length} = ${P(fin.length ? gapOk / fin.length : null)} | >= 80% | ${fin.length && gapOk / fin.length >= 0.8 ? 'PASS' : 'FAIL'} |`);
    console.log(`| 8.1 median gap s (all / w40 runs) | ${f(gapMed, 1)} / ${f(gapMedFin, 1)} | <= 45 | ${gm != null && gm <= 45 ? 'PASS' : 'FAIL'} |`);
    console.log(`| 8.2a top pooled kill share | ${tot ? top + ' ' + P(share(top)) : 'no data'} | <= 40% | ${!tot ? 'N/A' : share(top) <= 0.4 ? 'PASS' : 'FAIL'} |`);
    for (const b of bOk) console.log(`| 8.2b ${b.k} share when owned (L>=4) | ${P(b.v)} (${owned[b.k].length} runs) | >= 0.6 x max(blaster, missile) = ${P(0.6 * ref)} | ${!tot ? 'N/A' : b.ok ? 'PASS' : 'FAIL'} |`);
    console.log(`| 8.4 runs with >= 1 Banish / Lock | ${P(used('b') / n)} / ${P(used('l') / n)} | Lock >= 90% (since 4.0.2 a Banish costs the pick: it is for hands without a good card) | ${used('l') / n >= 0.9 ? 'PASS' : 'FAIL'} |`);
    console.log(`| runs with >= 1 Skip / charge reroll / coin reroll | ${P(used('s') / n)} / ${P(used('rc') / n)} / ${P(used('rcoin') / n)} | info | |`);
    console.log('pooled kill share: ' + WK.map(k => k + ' ' + P(share(k))).join(', '));
    console.log('share when owned:  ' + WK.map(k => k + ' ' + P(mean(owned[k])) + ' (' + owned[k].length + ')').join(', '));
    console.log(`caches per run: median ${med(caches)} (min ${Math.min(...caches)}, max ${Math.max(...caches)}), evolutions taken ${evo}, salvaged ${salv}; decisions per run median ${med(recs.map(r => r.dec))}`);
    console.log('fork picks: ' + (Object.entries(forks).map(([k, v]) => k + ' ' + v).join(', ') || '-'));
    out['p2_' + prof] = { n, finale: fin.length, clears, gapOk, gapMed, gapMedFin, pooled, owned: Object.fromEntries(WK.map(k => [k, mean(owned[k])])), forks, caches };
  }
}
// ---- Phase 3 · A (spec section 9): per ship x rung, and the 9.1 / 9.2 / 9.3 verdicts with their bands
if (process.argv.includes('--p3')) {
  const P = (x) => x == null ? '-' : Math.round(x * 100) + '%';
  const band = (v, lo, hi) => v == null ? 'N/A' : (v >= lo && v <= hi ? 'PASS' : 'FAIL');
  const cells = {};                                  // prof -> ship -> rung -> runs
  for (const prof of profiles) {
    const files = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-' + prof + '-s') && f.endsWith('.json'));
    for (const fn of files) {
      const r = JSON.parse(fs.readFileSync(path.join(dir, fn))); if (!r.expedition || !seedOk(r.seed)) continue;
      const rung = r.p3 && r.p3.rung != null ? r.p3.rung : 0, ship = r.ship || 'vanguard';
      ((cells[prof] = cells[prof] || {})[ship] = cells[prof][ship] || {});
      (cells[prof][ship][rung] = cells[prof][ship][rung] || []).push(r);
    }
  }
  const stat = (runs) => {
    const X = runs.map(r => r.expedition), n = runs.length, cl = X.filter(x => x.cleared);
    const fin = [].concat(...X.map(x => x.bossFights.filter(b => b.wave === 40).map(b => b.dur)));
    return { n, reach: X.filter(x => x.reachedFinale).length / n, clear: cl.length / n, past10: X.filter(x => x.endWave > 10 || x.cleared).length / n,
      len: med(X.map(x => x.time)), lenClr: med(cl.map(x => x.time)), cpm: med(X.map(x => x.coins / x.time * 60)), cpmClr: med(cl.map(x => x.coins / x.time * 60)),
      coinsClr: med(cl.map(x => x.coins)), fin: med(fin), stalls: X.filter(x => x.outcome === 'stalled').length, reach40: X.filter(x => x.reachedFinale).length,
      stalls40: X.filter(x => x.outcome === 'stalled' && x.reachedFinale).length,   // twin-finale stalls (a w20 boss stall never reaches w40)
      errors: runs.reduce((a, r) => a + (r.errors ? r.errors.length : 0), 0) };
  };
  const res = {};
  for (const prof of Object.keys(cells)) {
    console.log(`\n### ${tag} / ${prof}: Phase 3 per ship x rung (lengths in min, coins/min whole expedition: all / cleared runs)`);
    console.log('| ship | rung | n | reach w40 | clear | past w10 | length (all / cleared) | coins/min (all / cleared) | coins per clear | finale s | stalls | errors |');
    console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
    const byRung = {};
    for (const ship of Object.keys(cells[prof]).sort()) for (const rung of Object.keys(cells[prof][ship]).map(Number).sort((a, b) => a - b)) {
      const runs = cells[prof][ship][rung], st = stat(runs); (byRung[rung] = byRung[rung] || []).push(...runs);
      console.log(`| ${ship} | ${rung} | ${st.n} | ${P(st.reach)} | ${P(st.clear)} | ${P(st.past10)} | ${mm(st.len)} / ${mm(st.lenClr)} | ${f(st.cpm)} / ${f(st.cpmClr)} | ${f(st.coinsClr)} | ${f(st.fin)} | ${st.stalls} | ${st.errors} |`);
      ((res[prof] = res[prof] || {})[ship] = res[prof][ship] || {})[rung] = st;
    }
    const pooled = {}; for (const r in byRung) pooled[r] = stat(byRung[r]);
    console.log(`pooled by rung: ` + Object.keys(pooled).map(r => `r${r} n${pooled[r].n} clear ${P(pooled[r].clear)} cpm ${f(pooled[r].cpm)}`).join(' | '));
    (res[prof] = res[prof] || {}).pooled = pooled;
  }
  const V = [];                                      // verdict rows: [test, value, band, pass]
  const r0 = (prof) => { const o = {}; for (const ship in (res[prof] || {})) if (ship !== 'pooled' && res[prof][ship][0]) o[ship] = res[prof][ship][0]; return o; };
  // 9.1 ship balance at rung 0
  const m0 = r0('mid'), ships0 = Object.keys(m0);
  if (ships0.length) {
    for (const s of ships0) V.push([`9.1 mid clear ${s} (n=${m0[s].n})`, P(m0[s].clear), '65-95%', band(m0[s].clear, 0.65, 0.95)]);
    const cr = ships0.map(s => m0[s].clear), spread = Math.max(...cr) - Math.min(...cr);
    V.push(['9.1 mid spread best - worst', Math.round(spread * 100) + ' pp', '<= 25 pp', spread <= 0.25 ? 'PASS' : 'FAIL']);
    const coinBest = Math.max(...['vanguard', 'reaper', 'bastion'].filter(s => m0[s]).map(s => m0[s].clear));
    for (const s of ['specter', 'sovereign'].filter(s => m0[s])) V.push([`9.1 late ships (Specter, Sovereign) <= best early ship + 5 pp: ${s}`, P(m0[s].clear) + ' vs ' + P(coinBest), '<= +5 pp', m0[s].clear <= coinBest + 0.05 ? 'PASS' : 'FAIL']);   // Phase 3.5 rename (6.2): price is not power
    const pm = res.mid.pooled[0];
    if (pm) { V.push([`9.1 mid overall (n=${pm.n})`, P(pm.clear), '75-90%', band(pm.clear, 0.75, 0.90)]); V.push(['9.1 mid expedition length, median', mm(pm.len) + ' min', '12-16 min', band(pm.len / 60, 12, 16)]); }
    // 9.3 economy at rung 0
    if (pm) { V.push(['9.3 mid coins/min whole expedition (median per run)', f(pm.cpm), '563-689', band(pm.cpm, 563, 689)]); V.push(['9.3 mid coins per cleared run (median)', f(pm.coinsClr), '8,100-10,350', band(pm.coinsClr, 8100, 10350)]); }
  }
  const s0 = r0('strong'); for (const s in s0) V.push([`9.1 strong clear ${s} (n=${s0[s].n})`, P(s0[s].clear), '>= 90%', s0[s].clear >= 0.9 ? 'PASS' : 'FAIL']);
  const fr0 = r0('fresh'); for (const s in fr0) V.push([`9.1 fresh past w10 ${s} (n=${fr0[s].n})`, P(fr0[s].past10), '>= 60%', fr0[s].past10 >= 0.6 ? 'PASS' : 'FAIL']);
  if (res.fresh && res.fresh.pooled[0]) { const p = res.fresh.pooled[0]; V.push(['9.1 fresh past w10 pooled', P(p.past10), '>= 75%', p.past10 >= 0.75 ? 'PASS' : 'FAIL']); V.push(['9.3 fresh coins/min (compare with 07e158e, same seeds)', f(p.cpm), '+-15% of Phase 2', 'info']); }
  // 9.2 rung curve (pooled over ships)
  const B92 = { mid: { 1: [0.60, 0.90], 2: [0.35, 0.75], 3: [0.15, 0.60], 4: [0.10, 0.40] }, strong: { 2: [0.85, 1], 4: [0.70, 1], 6: [0.50, 0.95], 8: [0.40, 0.90], 10: [0.05, 0.40] } };
  for (const prof of ['mid', 'strong']) {
    const pl = res[prof] && res[prof].pooled; if (!pl) continue;
    for (const r in B92[prof]) if (pl[r]) V.push([`9.2 ${prof} r${r} clear (n=${pl[r].n})`, P(pl[r].clear), Math.round(B92[prof][r][0] * 100) + '-' + Math.round(B92[prof][r][1] * 100) + '%', band(pl[r].clear, B92[prof][r][0], B92[prof][r][1])]);
    const rs = Object.keys(pl).map(Number).sort((a, b) => a - b);
    for (let i = 1; i < rs.length; i++) { const a = pl[rs[i - 1]], b = pl[rs[i]];
      const ok = b.clear <= a.clear + 0.10 && (rs[i] - rs[i - 1] < 2 || b.clear < a.clear || (a.clear >= 0.95 && b.clear >= 0.95));
      V.push([`9.2 ${prof} monotonic r${rs[i - 1]} -> r${rs[i]}`, P(a.clear) + ' -> ' + P(b.clear), 'step <= +10 pp; 2-rung steps drop', ok ? 'PASS' : 'FAIL']); }
    if (prof === 'strong' && pl[10]) { const t = pl[10];
      V.push([`9.2 strong r10 at least 1 clear`, Math.round(t.clear * t.n) + '/' + t.n, '>= 1', t.clear > 0 ? 'PASS' : 'FAIL']);
      V.push(['9.2 twin finale median s', f(t.fin), '<= 240', t.fin == null ? 'N/A' : t.fin <= 240 ? 'PASS' : 'FAIL']);
      V.push(['9.2 r10 finale stalls / runs reaching w40' + (t.stalls > t.stalls40 ? ` (+${t.stalls - t.stalls40} stalled before w40)` : ''), t.stalls40 + '/' + t.reach40, '<= 10%', !t.reach40 ? 'N/A' : t.stalls40 / t.reach40 <= 0.1 ? 'PASS' : 'FAIL']); }
    if (prof === 'mid' && pl[0] && pl[1]) { const k = pl[1].cpm / pl[0].cpm; V.push(['9.2 rung pays: mid coins/min r1 / r0', k.toFixed(2) + 'x', '1.00-1.35x', band(k, 1.0, 1.35)]); }
  }
  if (V.length) {
    console.log(`\n### ${tag}: Phase 3 verdicts (spec 9.1 / 9.2 / 9.3; bands assume the spec's sample sizes)`);
    console.log('| test | value | band | verdict |'); console.log('|---|---|---|---|');
    for (const v of V) console.log('| ' + v.join(' | ') + ' |');
  }
  out.p3 = { cells: res, verdicts: V };
}
// ---- ultimates study (README "Ultimates balance"): needs the run file's `build` block (bot.js since the ultimates study)
if (process.argv.includes('--ults')) {
  const ULT = ['tempest', 'meteor', 'singularity', 'cryo', 'chrono', 'annihilate', 'goldrush'];
  const SHORT = { tempest: 'tmp', meteor: 'met', singularity: 'sng', cryo: 'cry', chrono: 'chr', annihilate: 'ann', goldrush: 'gld' };
  const NORMAL = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'];
  const P = (x) => x == null ? '-' : Math.round(x * 100) + '%', mean = (a) => { const b = a.filter(x => x != null && isFinite(x)); return b.length ? sum(b) / b.length : null; };
  const f1 = (x) => x == null ? '-' : x.toFixed(1);
  const SURV = ['stat:hp', 'stat:regen', 'heal'];
  const res = {};
  for (const prof of profiles) {
    const files = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-' + prof + '-s') && f.endsWith('.json'));
    const runs = files.map(f => JSON.parse(fs.readFileSync(path.join(dir, f)))).filter(r => r.expedition && seedOk(r.seed));
    if (!runs.length) continue;
    const rows = runs.map(r => {
      const X = r.expedition, b = r.build || {}, rec = (r.p2 && r.p2.rec) || {}, lu = b.lu || [];
      const kill = rec.kill || (r.p2 && r.p2.killBy) || {}, dmg = rec.dmg || (r.p2 && r.p2.dmgBy) || {};
      const kT = sum(Object.values(kill)), dT = sum(Object.values(dmg));
      const offered = {}, picked = {};                       // ultimate -> first level-up level it was dealt / taken
      let luN = 0, luUlt = 0, ultCards = 0, survDealt = 0, survTaken = 0;
      for (const [lvl, , dealt, taken] of lu) {
        luN++; const ids = String(dealt).split('|'); let u = 0;
        for (const id of ids) { const m = /^wnew:(\w+)/.exec(id); if (m && ULT.includes(m[1])) { u++; if (offered[m[1]] == null) offered[m[1]] = lvl; } if (SURV.includes(id)) survDealt++; }
        if (u) luUlt++; ultCards += u;
        const mt = /^wnew:(\w+)/.exec(taken || ''); if (mt && ULT.includes(mt[1])) picked[mt[1]] = lvl;
        if (SURV.includes(taken)) survTaken++;
      }
      const W = b.weapons || [], st = b.statLvl || {};
      const norm = W.filter(w => !ULT.includes(w.k)), ul = W.filter(w => ULT.includes(w.k));
      const lvAt = (w) => { const x = r.waves.find(y => y.wave === w); return x ? x.level : null; };
      return { r, ship: r.ship, seed: r.seed, cleared: X.cleared, endWave: X.endWave, outcome: X.outcome, cpm: X.coins / X.time * 60,
        lv10: lvAt(10), lv20: lvAt(20), lv30: lvAt(30), offered, picked, final: Object.fromEntries(ul.map(w => [w.k, w.l])),
        ultKill: kT ? sum(ULT.map(k => kill[k] || 0)) / kT : null, ultDmg: dT ? sum(ULT.map(k => dmg[k] || 0)) / dT : null, kill, dmg, kT, dT,
        normN: norm.length, normLv: sum(norm.map(w => w.l)), evo: norm.filter(w => w.e).length, forks: norm.filter(w => w.f).length, ultN: ul.length,
        hp: st.hp || 0, regen: st.regen || 0, amps: (st.ampNova || 0) + (st.ampOrbit || 0) + (st.ampLaser || 0), dmgSt: st.dmg || 0, proj: st.proj || 0, fire: st.fire || 0,
        luN, luUlt, ultCards, survDealt, survTaken, forced: b.forcedUlt || 0, hasBuild: !!r.build };
    });
    const n = rows.length, cl = rows.filter(x => x.cleared).length, died = rows.filter(x => !x.cleared);
    const sect = [0, 0, 0, 0]; for (const x of died) sect[Math.min(3, Math.max(0, Math.ceil(x.endWave / 10) - 1))]++;
    console.log(`\n### ${tag} / ${prof}: ultimates study (n=${n}${rows.some(x => !x.hasBuild) ? ', some runs lack the build block' : ''})`);
    console.log(`clear ${cl}/${n} = ${P(cl / n)} · reach w40 ${P(rows.filter(x => x.r.expedition.reachedFinale).length / n)} · deaths by sector w1-10/11-20/21-30/31-40: ${sect.join(' / ')} · end waves of non-clears: ${died.map(x => x.endWave + (x.outcome === 'stalled' ? 'S' : '')).sort((a, b) => parseInt(a) - parseInt(b)).join(' ') || '-'}`);
    console.log(`coins/min (expedition, median per run) ${f(med(rows.map(x => x.cpm)))} · level at w10 / w20 / w30 (median, runs that reached it): ${f(med(rows.map(x => x.lv10)))} / ${f(med(rows.map(x => x.lv20)))} / ${f(med(rows.map(x => x.lv30)))} (n ${rows.filter(x => x.lv10 != null).length} / ${rows.filter(x => x.lv20 != null).length} / ${rows.filter(x => x.lv30 != null).length})`);
    console.log(`build at the end (mean per run): normal weapons ${f1(mean(rows.map(x => x.normN)))}, their levels ${f1(mean(rows.map(x => x.normLv)))}, evolutions ${f1(mean(rows.map(x => x.evo)))}, forks ${f1(mean(rows.map(x => x.forks)))}, ultimates ${f1(mean(rows.map(x => x.ultN)))} · Reinforce ${f1(mean(rows.map(x => x.hp)))}, Nanobots ${f1(mean(rows.map(x => x.regen)))}, amplifiers ${f1(mean(rows.map(x => x.amps)))}, Amplify ${f1(mean(rows.map(x => x.dmgSt)))}, Multishot ${f1(mean(rows.map(x => x.proj)))}, Rapid Fire ${f1(mean(rows.map(x => x.fire)))}`);
    const luT = sum(rows.map(x => x.luN));
    console.log(`hands: level-ups ${f1(mean(rows.map(x => x.luN)))}/run, with >= 1 ultimate dealt ${P(luT ? sum(rows.map(x => x.luUlt)) / luT : null)}, ultimate cards dealt per level-up ${luT ? (sum(rows.map(x => x.ultCards)) / luT).toFixed(2) : '-'} · survival cards (Reinforce, Nanobots, Repair Kit) dealt ${f1(mean(rows.map(x => x.survDealt)))}/run, taken ${f1(mean(rows.map(x => x.survTaken)))}/run${sum(rows.map(x => x.forced)) ? ' · forced ultimate picks ' + sum(rows.map(x => x.forced)) : ''}`);
    console.log(`ultimate share of all kills / damage (mean per run): ${P(mean(rows.map(x => x.ultKill)))} / ${P(mean(rows.map(x => x.ultDmg)))}`);
    // per ultimate, pooled over the runs
    const per = ULT.map(k => {
      const off = rows.filter(x => x.offered[k] != null), pk = rows.filter(x => x.picked[k] != null);
      return { k, off: off.length, offLv: med(off.map(x => x.offered[k])), pk: pk.length, pkLv: med(pk.map(x => x.picked[k])), fin: med(pk.map(x => x.final[k])),
        ks: mean(pk.map(x => x.kT ? (x.kill[k] || 0) / x.kT : null)), ds: mean(pk.map(x => x.dT ? (x.dmg[k] || 0) / x.dT : null)),
        clr: pk.length ? pk.filter(x => x.cleared).length / pk.length : null };
    }).filter(x => x.off || x.pk);
    if (per.length) {
      console.log('| ultimate | runs offered | first offered at level (median) | runs picked | picked at level (median) | final level (median) | kill / dmg share when picked | clear when picked |');
      console.log('|---|---|---|---|---|---|---|---|');
      for (const x of per) console.log(`| ${x.k} | ${x.off} | ${f(x.offLv)} | ${x.pk} | ${f(x.pkLv)} | ${f(x.fin)} | ${P(x.ks)} / ${P(x.ds)} | ${P(x.clr)} |`);
    }
    if (process.argv.includes('--runs')) {
      console.log('| ship | seed | outcome | lvl w10/20/30 | ultimates offered@level | picked@level -> final level | ult kill / dmg share | normal wpn (n, levels, evo, fork) | Reinforce / Nanobots / amps |');
      console.log('|---|---|---|---|---|---|---|---|---|');
      for (const x of rows.sort((a, b) => a.seed - b.seed || String(a.ship).localeCompare(String(b.ship)))) {
        const off = Object.entries(x.offered).sort((a, b) => a[1] - b[1]).map(([k, l]) => SHORT[k] + '@' + l).join(' ') || '-';
        const pk = Object.entries(x.picked).sort((a, b) => a[1] - b[1]).map(([k, l]) => SHORT[k] + '@' + l + '->L' + (x.final[k] || '?')).join(' ') || '-';
        console.log(`| ${x.ship} | ${x.seed} | ${x.cleared ? 'clear' : x.outcome + ' w' + x.endWave} | ${f(x.lv10)}/${f(x.lv20)}/${f(x.lv30)} | ${off} | ${pk} | ${P(x.ultKill)} / ${P(x.ultDmg)} | ${x.normN}, ${x.normLv}, ${x.evo}, ${x.forks} | ${x.hp} / ${x.regen} / ${x.amps} |`);
      }
    }
    // Phase 2 gates with ultimates in the weapon list: 8.2a top pooled kill share over every weapon (ultimates included)
    const pooled = {}; let tot = 0;
    for (const x of rows) for (const k of NORMAL.concat(ULT)) { pooled[k] = (pooled[k] || 0) + (x.kill[k] || 0); tot += x.kill[k] || 0; }
    const top = Object.keys(pooled).sort((a, b) => pooled[b] - pooled[a])[0];
    console.log(`8.2a top pooled kill share, ultimates included: ${top} ${P(tot ? pooled[top] / tot : null)} (<= 40%) · pooled: ` + Object.keys(pooled).filter(k => pooled[k]).sort((a, b) => pooled[b] - pooled[a]).map(k => k + ' ' + P(pooled[k] / tot)).join(', '));
    res[prof] = { n, clears: cl, sect, rows: rows.map(x => { const y = Object.assign({}, x); delete y.r; return y; }), per };
  }
  out.ults = res;
}
// ---- Phase 3.5 · A: abilities (spec 12.3 gates: each ability <= 15% of kills when equipped (solo:<k>:10), all equipped together
// <= 25% (late35, strong35) and >= 5% at late35, late scaling: waves 31-40 share >= 0.7x the waves 1-30 share; Midas <= +30% coins/min)
if (process.argv.includes('--abil')) {
  const ABIL = ['tempest', 'meteor', 'singularity', 'cryo', 'chrono', 'annihilate', 'goldrush'];
  const SRC = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'].concat(ABIL);
  const P = (x) => x == null ? '-' : Math.round(x * 100) + '%', mean = (a) => { const b = a.filter(x => x != null && isFinite(x)); return b.length ? sum(b) / b.length : null; };
  const den = (kb) => sum(SRC.map(k => (kb && kb[k]) || 0));
  const res = {}, all = [];
  for (const prof of profiles) {
    const files = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-' + prof + '-s') && f.endsWith('.json'));
    const runs = files.map(f => JSON.parse(fs.readFileSync(path.join(dir, f)))).filter(r => r.expedition && seedOk(r.seed));
    if (!runs.length) continue;
    const rows = runs.map(r => {
      const rec = (r.p2 && r.p2.rec) || {}, kill = rec.kill || (r.p2 && r.p2.killBy) || {};
      const eq = Array.isArray(rec.abil) ? rec.abil.map(a => a[0]) : ((r.build && r.build.abil) || []).map(a => a.k);   // v4 rec.abil = [[k, L, tune]]
      const kbAt = (w) => { const x = r.waves.find(y => y.wave === w); return x && x.kb ? x.kb : null; };
      const k30 = kbAt(30), k40 = kbAt(40), late = k30 && k40 ? {} : null;
      if (late) for (const k of SRC) late[k] = (k40[k] || 0) - (k30[k] || 0);
      const share = (kb, ks) => kb && den(kb) ? sum(ks.map(k => kb[k] || 0)) / den(kb) : null;
      return { r, eq, kill, cpm: r.expedition.coins / Math.max(1, r.expedition.time) * 60, cleared: r.expedition.cleared, v: rec.v || null,
        all: share(kill, eq), e30: share(k30, eq), l40: share(late, eq), per: Object.fromEntries(eq.map(k => [k, share(kill, [k])])) };
    });
    all.push(...rows);
    const n = rows.length, withA = rows.filter(x => x.eq.length), vs = [...new Set(rows.map(x => x.v))].join('/');
    console.log(`\n### ${tag} / ${prof}: abilities (n=${n}, ${withA.length} with abilities equipped, run log v${vs})`);
    console.log('| ability | runs equipped | kill share when equipped (pooled) | mean per run | clear when equipped | gate |');
    console.log('|---|---|---|---|---|---|');
    const per = {};
    for (const k of ABIL) {
      const rs = rows.filter(x => x.eq.includes(k)); if (!rs.length) continue;
      const pooled = sum(rs.map(x => x.kill[k] || 0)) / Math.max(1, sum(rs.map(x => den(x.kill))));
      per[k] = { n: rs.length, pooled, mean: mean(rs.map(x => x.per[k])), clear: rs.filter(x => x.cleared).length / rs.length };
      console.log(`| ${k} | ${rs.length} | ${P(pooled)} | ${P(per[k].mean)} | ${P(per[k].clear)} | ${/^solo[:-]/.test(prof) ? (pooled <= 0.15 ? 'PASS' : 'FAIL') + ' (<= 15%, solo)' : 'info'} |`);
    }
    const allShare = withA.length ? sum(withA.map(x => sum(x.eq.map(k => x.kill[k] || 0)))) / Math.max(1, sum(withA.map(x => den(x.kill)))) : null;
    const lateRows = withA.filter(x => x.e30 != null && x.l40 != null), e = mean(lateRows.map(x => x.e30)), l = mean(lateRows.map(x => x.l40));
    const gAll = /^(late35|strong35)$/.test(prof) ? (allShare <= 0.25 && (prof !== 'late35' || allShare >= 0.05) ? 'PASS' : 'FAIL') + (prof === 'late35' ? ' (5-25%)' : ' (<= 25%)') : 'info';
    console.log(`all equipped abilities together: ${P(allShare)} of kills (pooled over ${withA.length} runs) · gate ${gAll}`);
    console.log(`late scaling: waves 1-30 ${P(e)} · waves 31-40 ${P(l)} (mean per run, ${lateRows.length} runs that reached w40 with per-wave kills)` +
      (e != null && l != null ? ` · ratio ${(l / Math.max(1e-9, e)).toFixed(2)} (gate >= 0.7 at late35: ${prof === 'late35' ? (l >= 0.7 * e ? 'PASS' : 'FAIL') : 'info'})` : ''));
    // 8.2a / 8.2b as 12.3 reads them: abilities count in the denominator (--p2 prints the weapons-only shares)
    const pooledAll = {}; let totAll = 0;
    for (const x of rows) for (const k of SRC) { const v = x.kill[k] || 0; pooledAll[k] = (pooledAll[k] || 0) + v; totAll += v; }
    const top = SRC.slice().sort((a, b) => (pooledAll[b] || 0) - (pooledAll[a] || 0))[0], topShare = totAll ? (pooledAll[top] || 0) / totAll : null;
    const owned = (k) => mean(rows.map(x => { const lv = {}; for (const w of (x.r.p2 && x.r.p2.rec && x.r.p2.rec.wpn) || []) { const m = /^(\w+):(\d+)/.exec(w); if (m) lv[m[1]] = +m[2]; }
      return (lv[k] || 0) >= 4 && den(x.kill) ? (x.kill[k] || 0) / den(x.kill) : null; }));
    const bar = 0.6 * Math.max(owned('blaster') || 0, owned('missile') || 0);
    console.log(`8.2a top pooled source (abilities in the denominator): ${top} ${P(topShare)} (gate <= 40%: ${topShare != null && topShare <= 0.4 ? 'PASS' : 'FAIL'}) · ` +
      `8.2b share when owned (Lv >= 4): ` + ['nova', 'orbit', 'laser'].map(k => `${k} ${P(owned(k))}${owned(k) == null ? '' : owned(k) >= bar ? ' PASS' : ' FAIL'}`).join(', ') + ` vs bar 0.6 x max(blaster ${P(owned('blaster'))}, missile ${P(owned('missile'))}) = ${P(bar)}`);
    res[prof] = { n, per, allShare, early: e, late: l, top, topShare, owned: Object.fromEntries(['blaster', 'missile', 'nova', 'orbit', 'laser'].map(k => [k, owned(k)])), bar };
  }
  const mid = all.filter(x => x.eq.includes('goldrush')), non = all.filter(x => !x.eq.includes('goldrush'));
  if (mid.length && non.length) {
    const a = med(mid.map(x => x.cpm)), b = med(non.map(x => x.cpm)), ca = mid.filter(x => x.cleared).length / mid.length, cb = non.filter(x => x.cleared).length / non.length;
    console.log(`\nMidas (goldrush) over ${profiles.join(',')}: coins/min ${f(a)} with (n=${mid.length}) vs ${f(b)} without (n=${non.length}) = ${b ? (a >= b ? '+' : '') + Math.round((a / b - 1) * 100) + '%' : '-'} (gate <= +30%: ${b && a / b - 1 <= 0.30 ? 'PASS' : 'FAIL'}) · clear ${P(ca)} vs ${P(cb)} (gate >= without - 10 pp: ${ca >= cb - 0.10 ? 'PASS' : 'FAIL'})`);
    res.midas = { with: a, without: b, clearWith: ca, clearWithout: cb };
  }
  out.abil = res;
}
// ---- Phase 3.5 · B: caps and late hands (spec 7.4, 12.3 "Late hands", 13.5), from each run file's run-log record (v4: lu, caps,
// pass, of, ex, abil) and the per-wave end times (a level-up's t → its wave). A hand is the one shown at the pick (after rerolls).
// rec.ex = the first level whose hand needed late cards or fillers; a run that never ran out counts as above any level in the
// median. "Filled" = the level / wave at which the last free slot was taken (new weapons and distinct passives taken, read
// against the final caps: Twin Core and Spare Hardpoint move the cap mid-run). A late hand is a real decision by the 8.1 metric
// only with 2+ categories: a hand of Overflow cards only is one category (stat), so it is not; Overflow + Ability Tune is.
if (process.argv.includes('--late')) {
  const FILL = /^(hl|cn|ch)$/, LATE = /^(ov|at)\./, AMP = /^st\.(ampNova|ampOrbit|ampLaser|critdmg)$/;
  const CAT = { wn: 'wnew', wl: 'wlvl', oc: 'oc', ev: 'evolve', ov: 'stat', at: 'abil', md: 'module' };
  const realHand = (ids, acts) => {                  // p2RealLevelUp on the logged card ids
    if (acts) return true;
    const cats = new Set(); let n = 0;
    for (const id of ids) { const a = id.split('.')[0]; if (FILL.test(id) || a === 'fk') continue; n++; cats.add(a === 'st' ? (AMP.test(id) ? 'amp' : 'stat') : CAT[a] || a); }
    return n >= 2 && cats.size >= 2;
  };
  const P = (x) => x == null || !isFinite(x) ? '-' : Math.round(x * 100) + '%';
  const medInf = (a) => { const b = a.map(x => x == null ? Infinity : x).sort((x, y) => x - y); if (!b.length) return null; const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const fx = (x) => x == null ? '-' : x === Infinity ? 'never' : f(x, Number.isInteger(x) ? 0 : 1);
  const res = {};
  for (const prof of profiles) {
    const files = fs.readdirSync(dir).filter(fn => fn.startsWith(tag + '-' + prof + '-s') && fn.endsWith('.json'));
    const runs = files.map(fn => JSON.parse(fs.readFileSync(path.join(dir, fn)))).filter(r => r.p2 && r.p2.rec && Array.isArray(r.p2.rec.lu) && seedOk(r.seed));
    if (!runs.length) { console.log(`\n### ${tag} / ${prof}: no run-log records (p2.rec.lu)`); continue; }
    const rows = runs.map(r => {
      const rec = r.p2.rec, caps = Array.isArray(rec.caps) ? rec.caps : [0, 0], ends = (r.waves || []).map(w => [w.wave, w.time]);
      const waveAt = (t) => { for (const [w, e] of ends) if (t <= e + 0.5) return w; return ends.length ? ends[ends.length - 1][0] : null; };
      const o = { ship: r.ship || 'vanguard', cleared: !!(r.expedition && r.expedition.cleared), v: rec.v || null, caps, pass: rec.pass, ex: rec.ex == null ? null : rec.ex,
        of: rec.of | 0, tune: Array.isArray(rec.abil) ? rec.abil.reduce((a, x) => a + (x[2] | 0), 0) : 0, nAbil: Array.isArray(rec.abil) ? rec.abil.length : 0,
        hands: 0, pre: 0, preFill: 0, fill: 0, late: 0, lateReal: 0, lateOnlyOv: 0, dealt: 0, taken: 0, ov: 0, at: 0, wFull: null, pFull: null, firstLate: null,
        wEnd: (rec.wpn || []).length, gapMax: rec.gapMax };
      let wN = 1; const pSet = new Set();
      for (const e of rec.lu) {
        const lvl = e[0], ids = String(e[1] || '').split('|').filter(Boolean), taken = e[2], w = waveAt(e[4]), acts = e[5];
        const fill = ids.some(x => FILL.test(x)), late = ids.filter(x => LATE.test(x));
        o.hands++; if (fill) o.fill++;
        if (w != null && w < 40) { o.pre++; if (fill) o.preFill++; }
        if (late.length) {
          o.late++; o.dealt += late.length; if (!o.firstLate) o.firstLate = [lvl, w];
          if (realHand(ids, acts)) o.lateReal++; else if (ids.every(x => x.startsWith('ov.') || FILL.test(x))) o.lateOnlyOv++;
        }
        const tid = typeof taken === 'number' ? ids[taken] : taken;
        if (tid && LATE.test(tid)) { o.taken++; if (tid.startsWith('ov.')) o.ov++; else o.at++; }
        if (tid && tid.startsWith('wn.') && ++wN >= caps[0] && caps[0] && !o.wFull) o.wFull = [lvl, w];
        if (tid && tid.startsWith('st.')) { pSet.add(tid); if (caps[1] && pSet.size >= caps[1] && !o.pFull) o.pFull = [lvl, w]; }
      }
      return o;
    });
    const sum1 = (k) => sum(rows.map(x => x[k])), n = rows.length;
    const stat = (rs) => ({ n: rs.length, clear: rs.filter(x => x.cleared).length / rs.length, caps: rs.length ? med(rs.map(x => x.caps[0])) + '/' + med(rs.map(x => x.caps[1])) : '-',
      wFullEnd: rs.filter(x => x.caps[0] && x.wEnd >= x.caps[0]).length / rs.length, pFullEnd: rs.filter(x => x.caps[1] && x.pass >= x.caps[1]).length / rs.length,
      wFull: rs.filter(x => x.wFull), pFull: rs.filter(x => x.pFull),
      ex: medInf(rs.map(x => x.ex)), exN: rs.filter(x => x.ex != null).length, pre: sum(rs.map(x => x.pre)), preFill: sum(rs.map(x => x.preFill)),
      late: sum(rs.map(x => x.late)), lateReal: sum(rs.map(x => x.lateReal)), lateOnlyOv: sum(rs.map(x => x.lateOnlyOv)), hands: sum(rs.map(x => x.hands)),
      dealt: rs.length ? sum(rs.map(x => x.dealt)) / rs.length : null, taken: rs.length ? sum(rs.map(x => x.taken)) / rs.length : null, withLate: rs.filter(x => x.late).length,
      of: med(rs.map(x => x.of)), tune: med(rs.filter(x => x.nAbil).map(x => x.tune)), ofMax: Math.max(0, ...rs.map(x => x.of)), tuneMax: Math.max(0, ...rs.map(x => x.tune)) });
    const fl = (a, i) => a.length ? `L${fx(med(a.map(x => x[i][0])))} w${fx(med(a.map(x => x[i][1])))} (${a.length})` : '-';
    const ships = [...new Set(rows.map(x => x.ship))].sort(), byShip = ships.map(s => [s, rows.filter(x => x.ship === s)]);
    console.log(`\n### ${tag} / ${prof}: caps and late hands (n=${n}, run log v${[...new Set(rows.map(x => x.v))].join('/')}; filled = median level / wave the last free slot was taken (runs))`);
    console.log('| ship | n | clear | caps w/p | weapons full at end | passives full at end | weapons filled | passives filled | rec.ex median (runs that ran out) | runs with late hands | late cards dealt / taken per run | Overflow stacks med (max) | Tune stacks med (max) | filler hands before w40 |');
    console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    const line = (name, rs) => { const s = stat(rs);
      console.log(`| ${name} | ${s.n} | ${P(s.clear)} | ${s.caps} | ${P(s.wFullEnd)} | ${P(s.pFullEnd)} | ${fl(s.wFull, 'wFull')} | ${fl(s.pFull, 'pFull')} | ${fx(s.ex)} (${s.exN}) | ${s.withLate} | ${f(s.dealt, 1)} / ${f(s.taken, 1)} | ${fx(s.of)} (${s.ofMax}) | ${fx(s.tune)} (${s.tuneMax}) | ${s.preFill}/${s.pre} = ${P(s.pre ? s.preFill / s.pre : null)} |`);
      return s; };
    const per = {}; for (const [sh, rs] of byShip) per[sh] = line(sh, rs);
    const all = ships.length > 1 ? line('all', rows) : per[ships[0]];
    const gate = prof === 'mid35', g = (ok) => gate ? (ok ? 'PASS' : 'FAIL') : 'info';
    const rp = per.reaper;
    console.log(`late hands: ${all.late} of ${all.hands} hands hold a late card; ${all.lateReal} are real decisions by the 8.1 metric, ${all.lateOnlyOv} hold only Overflow cards (one category, so not real) · hands with a filler: ${sum1('fill')} of ${all.hands}`);
    console.log(`gate filler hands before w40 <= 10% (mid35, Reaper included): ${all.preFill}/${all.pre} = ${P(all.pre ? all.preFill / all.pre : null)} ${g(all.pre && all.preFill / all.pre <= 0.10)}` +
      (rp ? ` · Reaper alone ${rp.preFill}/${rp.pre} = ${P(rp.pre ? rp.preFill / rp.pre : null)} ${g(rp.pre && rp.preFill / rp.pre <= 0.10)}` : ''));
    console.log(`gate median rec.ex >= 38 (mid35): ${fx(all.ex)} (${all.exN} of ${n} runs ran out) ${g(all.ex != null && all.ex >= 38)}` + (rp ? ` · Reaper ${fx(rp.ex)} (${rp.exN} of ${rp.n})` : ''));
    res[prof] = { n, all, per };
  }
  out.late = res;
}
// Phase 4 · B (spec 4.3.9): the weekly challenge, `batch.js <tag> weekly <seeds> 40 --weeks …`
if (process.argv.includes('--wk')) {
  const rows = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-weekly-s') && f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f)))).filter(r => seedOk(r.seed) && r.weekly && r.weekly.id);
  const W = {}; for (const r of rows) (W[r.weekly.id] = W[r.weekly.id] || []).push(r);
  const need = [10000, 20000, 30000, 50000], name = ['bronze', 'silver', 'gold', 'platinum'], band = [[0.85, 1], [0.5, 0.85], [0.15, 0.5], [0.02, 0.2]];
  const share = (rs, k) => rs.filter(r => (r.weekly.medal | 0) >= k).length / rs.length, pc = (x) => Math.round(x * 100) + '%', q = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
  console.log(`\n### ${tag} / weekly: ${rows.length} runs, ${Object.keys(W).length} weeks, ${rows.reduce((n, r) => n + ((r.errors || []).length), 0)} page errors`);
  console.log('| week | ship | mutator | twist | ended at wave (C = clear) | median score | bronze | silver | gold | platinum |'); console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const id of Object.keys(W).sort()) { const rs = W[id].sort((a, b) => a.seed - b.seed), k = rs[0].weekly;
    console.log(`| ${id} | ${k.ship} | ${k.mut || '-'} | ${k.twist} | ${rs.map(r => r.cleared ? 'C' : r.lastWave).join(' ')} | ${med(rs.map(r => r.weekly.score))} | ${[1, 2, 3, 4].map(m => pc(share(rs, m))).join(' | ')} |`); }
  const by = (key) => { const g = {}; for (const r of rows) { const v = r.weekly[key] || 'none'; (g[v] = g[v] || []).push(r); } return Object.keys(g).sort().map(v => `${v} ${pc(share(g[v], 2))}/${pc(share(g[v], 3))}/${pc(share(g[v], 4))} (${g[v].length})`).join(' · '); };
  console.log(`silver / gold / platinum by ship: ${by('ship')}`); console.log(`by mutator: ${by('mut')}`); console.log(`by twist: ${by('twist')}`);
  const sc = rows.map(r => r.weekly.score), dw = {}; for (const r of rows) if (!r.cleared) dw[r.lastWave] = (dw[r.lastWave] || 0) + 1;
  console.log(`score quartiles: ${[0.25, 0.5, 0.75].map(p => q(sc, p)).join(' / ')} · deaths by wave: ${Object.keys(dw).map(Number).sort((a, b) => a - b).map(w => 'w' + w + ' ' + dw[w]).join(', ') || 'none'}`);
  console.log(`game minutes, median: ${med(rows.map(r => r.gameTime / 60)).toFixed(1)} (clears ${(med(rows.filter(r => r.cleared).map(r => r.gameTime / 60)) || 0).toFixed(1)})`);
  name.forEach((n, i) => { const x = share(rows, i + 1), ok = x >= band[i][0] && x <= band[i][1]; console.log(`gate ${n} (${need[i].toLocaleString('en-US')}): ${pc(x)} · band ${pc(band[i][0])}-${pc(band[i][1])} · ${ok ? 'PASS' : 'FAIL'}`); });
  out.wk = { runs: rows.length, share: [1, 2, 3, 4].map(m => share(rows, m)) };
}
if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(out, null, 1));
