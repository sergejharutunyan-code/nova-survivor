// Aggregate bot runs: node tools/bot/analyze.js <tag> [profiles csv] [--json out.json] [--summary] [--p2] [--p3]   (reads tools/bot/runs/)
// --p2: the Phase 2 exit tests (spec 8.1 decision gaps, 8.2 kill share, 8.4 charge usage), forks, caches, clear rate.
// --p3: Phase 3 tables per profile x ship x rung (n, reach w40, clears, median length, coins/min whole run / cleared runs,
//       finale length, stalls) and the verdicts of docs/phase3-options-over-numbers.md 9.1 (ship balance), 9.2 (rung curve), 9.3 (economy).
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
  // finale length per ultimate: a self-healing outlier (the Phase 2 Leech stall) shows up here
  for (const prof of Object.keys(out)) {
    const files = fs.readdirSync(dir).filter(f => f.startsWith(tag + '-' + prof + '-s') && f.endsWith('.json'));
    const by = {};
    for (const f of files) { const r = JSON.parse(fs.readFileSync(path.join(dir, f))); if (!r.expedition) continue;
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
    const runs = files.map(f => JSON.parse(fs.readFileSync(path.join(dir, f)))).filter(r => r.p2 && r.p2.rec && r.p2.rec.v >= 2);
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
    console.log(`| 8.4 runs with >= 1 Banish / Lock | ${P(used('b') / n)} / ${P(used('l') / n)} | >= 90% each | ${used('b') / n >= 0.9 && used('l') / n >= 0.9 ? 'PASS' : 'FAIL'} |`);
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
      const r = JSON.parse(fs.readFileSync(path.join(dir, fn))); if (!r.expedition) continue;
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
    for (const s of ['specter', 'sovereign'].filter(s => m0[s])) V.push([`9.1 gem ship ${s} <= best coin ship + 5 pp`, P(m0[s].clear) + ' vs ' + P(coinBest), '<= +5 pp', m0[s].clear <= coinBest + 0.05 ? 'PASS' : 'FAIL']);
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
if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(out, null, 1));
