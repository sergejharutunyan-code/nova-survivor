// Parallel driver: node tools/bot/batch.js <tag> <profiles csv> <seeds csv> [maxWave] [extra bot args...]
// e.g. node tools/bot/batch.js base fresh,mid,strong 1,2,3,4 90      (CONC=4 parallel browsers by default)
// writes tools/bot/runs/<tag>-<profile>-s<seed>.json and .log. Pass --root DIR among the extra args to test
// another copy of the game (default: this repository). --ships a,b,c (among the extra args) runs every ship for
// every seed (files <tag>-<profile>-s<seed>-<ship>.json), e.g. the Phase 2 sweep: 5 ships x 8 seeds, --dt 0.0166667.
// Phase 3 · A: --rungs a,b,c sweeps Threat rungs the same way (files <tag>-<profile>-s<seed>[-<ship>]-r<R>.json, bot --rung R).
// Phase 4 · B: --weeks a,b,c flies those weekly challenges with every seed (profile weekly, files <tag>-weekly-s<seed>-<week>.json).
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const [tag, profilesCsv, seedsCsv, maxWave = '50', ...extra] = process.argv.slice(2);
const si = extra.indexOf('--ships'), ships = si >= 0 ? String(extra[si + 1] || '').split(',').filter(Boolean) : [null];
if (si >= 0) extra.splice(si, 2);
const ri = extra.indexOf('--rungs'), rungs = ri >= 0 ? String(extra[ri + 1] || '').split(',').filter(x => x !== '') : [null];
if (ri >= 0) extra.splice(ri, 2);
const wi = extra.indexOf('--weeks'), weeks = wi >= 0 ? String(extra[wi + 1] || '').split(',').filter(Boolean) : [null];
if (wi >= 0) extra.splice(wi, 2);
if (!tag || !profilesCsv || !seedsCsv) { console.error('usage: node batch.js <tag> <profiles csv> <seeds csv> [maxWave] [extra bot args...]'); process.exit(2); }
const jobs = [];
for (const p of profilesCsv.split(',')) for (const s of seedsCsv.split(',')) for (const sh of ships) for (const r of rungs) for (const wk of weeks)
  jobs.push({ p, s, sh, r, wk, id: `${tag}-${p}-s${s}` + (sh ? '-' + sh : '') + (r != null ? '-r' + r : '') + (wk ? '-' + wk : '') });
const CONC = +(process.env.CONC || 4);
let running = 0, idx = 0, done = 0;
const t0 = Date.now();
fs.mkdirSync(path.join(__dirname, 'runs'), { recursive: true });
function next() {
  while (running < CONC && idx < jobs.length) {
    const j = jobs[idx++]; running++;
    const out = path.join(__dirname, 'runs', `${j.id}.json`);
    const log = fs.createWriteStream(path.join(__dirname, 'runs', `${j.id}.log`));
    const ch = spawn(process.execPath, [path.join(__dirname, 'bot.js'), '--profile', j.p, '--seed', j.s, '--maxWave', maxWave, '--out', out, ...(j.sh ? ['--ship', j.sh] : []), ...(j.r != null ? ['--rung', j.r] : []), ...(j.wk ? ['--weekly', j.wk] : []), ...extra], { cwd: __dirname });
    ch.stdout.pipe(log); ch.stderr.pipe(log);
    ch.on('close', (code) => {
      running--; done++;
      let summary = '';
      try { const r = JSON.parse(fs.readFileSync(out)); summary = r.dead ? `died w${r.deathWave}` : r.stalled ? `stalled w${r.lastWave}` : `reached w${r.lastWave}`; if (r.expedition) summary = `${r.expedition.outcome} w${r.expedition.endWave} ${(r.expedition.time / 60).toFixed(1)}min / ` + summary; summary += ` (${r.wallSec.toFixed(0)}s, err=${r.errors.length})`; } catch (e) { summary = 'NO OUTPUT code=' + code; }
      console.log(`[${done}/${jobs.length}] ${j.id}: ${summary}  t=${Math.round((Date.now() - t0) / 1000)}s`);
      next();
    });
  }
}
next();
