// Parallel driver: node tools/bot/batch.js <tag> <profiles csv> <seeds csv> [maxWave] [extra bot args...]
// e.g. node tools/bot/batch.js base fresh,mid,strong 1,2,3,4 90      (CONC=4 parallel browsers by default)
// writes tools/bot/runs/<tag>-<profile>-s<seed>.json and .log. Pass --root DIR among the extra args to test
// another copy of the game (default: this repository).
'use strict';
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const [tag, profilesCsv, seedsCsv, maxWave = '50', ...extra] = process.argv.slice(2);
if (!tag || !profilesCsv || !seedsCsv) { console.error('usage: node batch.js <tag> <profiles csv> <seeds csv> [maxWave] [extra bot args...]'); process.exit(2); }
const jobs = [];
for (const p of profilesCsv.split(',')) for (const s of seedsCsv.split(',')) jobs.push({ p, s });
const CONC = +(process.env.CONC || 4);
let running = 0, idx = 0, done = 0;
const t0 = Date.now();
fs.mkdirSync(path.join(__dirname, 'runs'), { recursive: true });
function next() {
  while (running < CONC && idx < jobs.length) {
    const j = jobs[idx++]; running++;
    const out = path.join(__dirname, 'runs', `${tag}-${j.p}-s${j.s}.json`);
    const log = fs.createWriteStream(path.join(__dirname, 'runs', `${tag}-${j.p}-s${j.s}.log`));
    const ch = spawn(process.execPath, [path.join(__dirname, 'bot.js'), '--profile', j.p, '--seed', j.s, '--maxWave', maxWave, '--out', out, ...extra], { cwd: __dirname });
    ch.stdout.pipe(log); ch.stderr.pipe(log);
    ch.on('close', (code) => {
      running--; done++;
      let summary = '';
      try { const r = JSON.parse(fs.readFileSync(out)); summary = r.dead ? `died w${r.deathWave}` : r.stalled ? `stalled w${r.lastWave}` : `reached w${r.lastWave}`; if (r.expedition) summary = `${r.expedition.outcome} w${r.expedition.endWave} ${(r.expedition.time / 60).toFixed(1)}min / ` + summary; summary += ` (${r.wallSec.toFixed(0)}s, err=${r.errors.length})`; } catch (e) { summary = 'NO OUTPUT code=' + code; }
      console.log(`[${done}/${jobs.length}] ${tag} ${j.p} s${j.s}: ${summary}  t=${Math.round((Date.now() - t0) / 1000)}s`);
      next();
    });
  }
}
next();
