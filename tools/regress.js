#!/usr/bin/env node
// Every release check, side by side (dev tool, not shipped to players).
//   node tools/regress.js [--lanes 4] [--only net,shot-phone] [--fresh] [--list] [--minutes 9]
// The slow suites are split into parts that do not depend on each other; the longest parts start first. A part that passed for exactly
// this build (the game's files, its own script and the scripts it loads) is not run again: a rerun after a stop goes on where it was.
// Each part writes its output to tools/bot/runs/regress/<part>.log. --minutes N stops starting new parts after N minutes.
// Exit code 0 = every part passed, 1 = a part failed, 3 = nothing failed, but parts are still open.
// Not here, because they need a quiet machine or a long bot batch: flightlog.js --perf, perf.js, the balance batches (batch.js + analyze.js).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const root = path.join(__dirname, '..'), bot = path.join(__dirname, 'bot'), out = path.join(bot, 'runs', 'regress');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) { const n = process.argv[i + 1]; args[process.argv[i].slice(2)] = n === undefined || n.startsWith('--') ? true : (i++, n); }
const F = 'nova-survivor.html', J = [];
const add = (name, sec, script, ...a) => J.push({ name, sec, script, a: a.map(String) });
for (const m of ['phone', 'phone360', 'landscape', 'desktop']) { add('shot-' + m, 100, 'shot.js', root, path.join(out, 'shots'), m); for (const t of ['comic', 'tarot']) add('shot-' + t + '-' + m, 100, 'shot.js', root, path.join(out, 'shots-' + t), m, '--theme', t); }
for (const [s, w, ...o] of [['11', 100], ['12', 100], ['13', 100], ['14', 100, '--jumpy', 1]]) add('monkey-' + s, w, 'bot/monkey.js', '--seeds', s, '--actions', 2500, ...o);
for (const [s, t, ...o] of [[15, 'comic', '--real', 1, '--actions', 800, '--size', '360x640'], [16, 'tarot', '--real', 1, '--actions', 700, '--size', '1280x720'], [17, 'tarot', '--jumpy', 1, '--actions', 1500, '--size', '360x640'], [18, 'comic', '--jumpy', 1, '--actions', 1500, '--size', '640x360']]) add('monkey-' + t + '-' + s, 45, 'bot/monkey.js', '--theme', t, '--seeds', s, ...o);
add('net-static-self-tour', 60, 'bot/net.js', '--only', 'static,self,tour', '--kinds', path.join(out, 'kinds-1.json'));
for (const [i, s] of [[2, '1,2,3,4'], [3, '5,6,7,8'], [4, '9,10,11,12']]) add('net-runs-' + s.replace(/,/g, '-'), 90, 'bot/net.js', '--only', 'runs', '--seeds', s, '--kinds', path.join(out, `kinds-${i}.json`));
add('net-sink', 60, 'bot/net.js', '--only', 'sink', '--kinds', path.join(out, 'kinds-5.json'));
for (const [i, t] of [[6, 'comic'], [7, 'tarot']]) add('net-tour-' + t, 75, 'bot/net.js', '--only', 'tour', '--look', t, '--kinds', path.join(out, `kinds-${i}.json`));
for (const [g, w] of [['round', 40], ['mutate', 90], ['hostile,cross', 40], ['self,boot,undo', 60], ['keep,ent,consent', 60], ['ui', 60]]) { add('xfer-' + g.replace(/,/g, '-'), w, 'bot/xfer.js', '--only', g); if (/round|ui|self/.test(g)) add('xfer-file-' + g.replace(/,/g, '-'), w, 'bot/xfer.js', '--file', F, '--only', g); }
for (const [g, w] of [['outcomes', 50], ['flows', 60], ['restore,revoke,ads', 60]]) add('billing-' + g.replace(/,/g, '-'), w, 'bot/billing.js', '--only', g);
for (const [g, w] of [['fresh,p2mid,p1a,v1', 40], ['sovereign,veteran,sup', 40], ['actionsB,fail', 40], ['downgrade,rollback,shapes', 50], ['skip,fail4,consent,log', 50], ['kinds', 25], ['endings', 20], ['slots', 20]]) add('saves-' + g.split(',')[0], w, 'bot/saves.js', '--only', g);
for (const [g, w] of [['gen,week', 20], ['deals,fair', 25], ['iso,pay,boot', 25], ['codes,ui', 30]]) for (const f of [null, F]) add('weekly-' + (f ? 'file-' : '') + g.replace(/,/g, '-'), w, 'bot/weekly.js', '--only', g, ...(f ? ['--file', f] : []));
for (const [g, w] of [['marks,points', 25], ['looks,colours', 25], ['ui,draws', 45]]) for (const f of [null, F]) add('flightlog-' + (f ? 'file-' : '') + g.replace(/,/g, '-'), w, 'bot/flightlog.js', '--only', g, ...(f ? ['--file', f] : []));
add('soak-vanguard', 15, 'bot/soak.js', '--ship', 'vanguard', '--waves', 60, '--seed', 5, '--looks');
add('soak-sovereign', 15, 'bot/soak.js', '--ship', 'sovereign', '--waves', 45, '--rung', 6, '--seed', 3, '--looks');
add('soak-weekly', 15, 'bot/soak.js', '--weekly', '2027-W03', '--seed', 2, '--looks');
add('soak-veil', 20, 'bot/soak.js', '--map', 'veil', '--ship', 'bastion', '--waves', 60, '--rung', 5, '--seed', 4, '--looks');
add('soak-line', 20, 'bot/soak.js', '--map', 'line', '--ship', 'reaper', '--waves', 52, '--abil', 'all', '--wpool', 'all', '--hp', '2,2,1');
add('soak-line-r10', 20, 'bot/soak.js', '--map', 'line', '--ship', 'specter', '--waves', 41, '--rung', 10, '--mutator', 'horde', '--seed', 9);
for (const [g, w] of [['rules', 10], ['line', 15], ['linebosses', 30], ['foes', 40], ['bosses', 25], ['records', 50], ['menu', 20]]) for (const f of [null, F]) add('maps-' + (f ? 'file-' : '') + g, w, 'bot/maps.js', '--only', g, ...(f ? ['--file', f] : []));
for (const [g, w] of [['save', 20], ['flight', 10], ['earn', 25], ['switch', 15], ['taps', 40], ['hand', 10], ['sizes', 12], ['bars', 10], ['cards', 20], ['line', 25], ['words', 5], ['inks', 12], ['calm', 6], ['frames', 6], ['memory', 5], ['css', 3]]) for (const f of [null, F]) if (!f || /save|flight|earn|switch|words|frames/.test(g)) add('themes-' + (f ? 'file-' : '') + g, w, 'bot/themes.js', '--only', g, ...(f ? ['--file', f] : []));
for (const [g, w, f] of [['bodies,waves', 20, 1], ['poses', 20], ['flight', 50], ['slices,falls', 20], ['crowd,levels', 14, 1], ['memory', 15], ['run', 40], ['run', 40, 2], ['maps', 20], ['maps', 20, 2]]) for (const F1 of f === 1 ? [null, F] : [f === 2 ? F : null]) add('anim-' + (F1 ? 'file-' : '') + g.replace(/,/g, '-'), w, 'bot/anim.js', '--only', g, ...(F1 ? ['--file', F1] : []));
for (const [g, w, f] of [['kinds,shapes,levels', 14], ['odd', 16], ['memory', 27], ['ready,cut', 14], ['seen', 10], ['play', 25], ['kinds,ready', 14, 1], ['play', 25, 1]]) add('arms-' + (f ? 'file-' : '') + g.replace(/,/g, '-'), w, 'bot/arms.js', '--only', g, ...(f ? ['--file', F] : []));
for (const [n, k] of [['base', 'base,forkA,forkB'], ['evolved', 'evoA,evoB,evoC']]) add('arms-flight-' + n, 45, 'bot/arms.js', '--only', 'flight', '--kits', k);
for (const [g, w] of [['saves', 40], ['once', 25], ['run,book', 15], ['fits', 35]]) for (const f of [null, F]) add('guide-' + (f ? 'file-' : '') + g.replace(/,/g, '-'), w, 'bot/guide.js', '--only', g, ...(f ? ['--file', f] : []));
for (const f of [null, F]) { const n = 'forks-' + (f ? 'file-' : ''), a = f ? ['--file', f] : []; add(n + 'rules-choice-deal', 10, 'bot/forks.js', '--only', 'rules,truth,choice,deal', ...a); add(n + 'notes', 6, 'bot/forks.js', '--only', 'notes', ...a); for (const l of ['original', 'comic', 'tarot']) add(n + 'looks-' + l, 28, 'bot/forks.js', '--only', 'looks', '--look', l, ...a); add(n + 'cards', 30, 'bot/forks.js', '--only', 'cards', ...a); }
for (const [g, w] of [['save,use', 15], ['rail', 12], ['states', 45], ['looks', 30]]) add('range-' + g.replace(/,/g, '-'), w, 'bot/range.js', '--only', g);
add('dailies', 80, 'bot/dailies.js');
add('dpsbench', 30, 'bot/dpsbench.js');
for (const f of [null, F]) { const n = 'boss-' + (f ? 'file-' : ''), a = f ? ['--file', f] : []; add(n + 'arrive', 14, 'bot/boss.js', '--only', 'times,line', ...a); add(n + 'rest', 18, 'bot/boss.js', '--only', 'switch,rest,twins,wild', ...a); add(n + 'victory', 17, 'bot/boss.js', '--only', 'victory', ...a); }      // release 4.0.2: how a boss comes in and how it falls
for (const l of [1, 2, 3]) { add('boss-looks-' + l, 14, 'bot/boss.js', '--only', 'looks', '--lane', l + '/3'); add('boss-same-' + l, 14, 'bot/boss.js', '--only', 'same', '--lane', l + '/3'); }
for (const [g, w] of [['banish,lives', 10], ['slots', 15], ['clean,recipes', 10]]) for (const f of [null, F]) add('rules-' + (f ? 'file-' : '') + g.split(',')[0], w, 'bot/rules.js', '--only', g, ...(f ? ['--file', f] : []));      // release 4.0.2
for (const f of [null, F]) { add('shipstats' + (f ? '-file' : ''), 10, 'bot/shipstats.js', ...(f ? ['--file', f] : [])); add('view' + (f ? '-file' : ''), 15, 'bot/view.js', ...(f ? ['--file', f] : [])); }

const game = ['index.html', 'range.html', 'style.css', 'themes.css', F].concat(fs.readdirSync(root).filter(f => f.endsWith('.js'))).sort(), cache = {};
const read = (f) => cache[f] || (cache[f] = fs.readFileSync(f));
function print(j) {                                // what the result depends on: the game, the script and everything it loads from tools/
  const h = crypto.createHash('sha1'), seen = new Set(), todo = [path.join(__dirname, j.script)];
  for (const f of game) h.update(f).update(read(path.join(root, f)));
  while (todo.length) { const f = todo.pop(); if (seen.has(f) || !fs.existsSync(f)) continue; seen.add(f); const src = read(f).toString(); h.update(src);
    for (const m of src.matchAll(/['"]([\w./-]+\.(?:js|json))['"]/g)) { const g = path.join(path.dirname(f), path.basename(m[1])); if (path.dirname(g).startsWith(__dirname)) todo.push(g); } }
  return h.update(JSON.stringify(j.a)).digest('hex').slice(0, 16);
}
const only = typeof args.only === 'string' ? args.only.split(',') : null, jobs = J.filter(j => !only || only.some(o => j.name === o || j.name.startsWith(o + '-')));
if (args.list) { for (const j of jobs) console.log(j.name.padEnd(30), j.script, j.a.join(' ')); process.exit(0); }
fs.mkdirSync(path.join(out, 'shots'), { recursive: true });
const file = path.join(out, 'results.json'); let done = {}; try { done = JSON.parse(fs.readFileSync(file)); } catch (_) {}
const save = () => fs.writeFileSync(file, JSON.stringify(done, null, 1));
const t0 = Date.now(), secs = (t) => Math.round((Date.now() - t) / 1000), limit = +args.minutes > 0 ? +args.minutes * 60e3 : Infinity;
for (const j of jobs) { j.print = print(j); if (args.fresh) delete done[j.name]; }
const todo = jobs.filter(j => !(done[j.name] && done[j.name].exit === 0 && done[j.name].print === j.print)).sort((a, b) => b.sec - a.sec), bad = [];
console.log(`${jobs.length} parts, ${jobs.length - todo.length} already passed for this build`);
const run = (j) => new Promise((ok) => { const t = Date.now(), log = fs.openSync(path.join(out, j.name + '.log'), 'w');
  const ch = spawn(process.execPath, [path.join(__dirname, j.script), ...j.a], { cwd: root, stdio: ['ignore', log, log] });
  ch.on('close', (code) => { fs.closeSync(log); const text = fs.readFileSync(path.join(out, j.name + '.log'), 'utf8').trim().split('\n'), last = text.filter(l => l.trim()).pop() || '';
    done[j.name] = { exit: code, s: secs(t), print: j.print, last: last.slice(0, 200) }; save(); if (code) bad.push(j.name);
    console.log(`${code ? 'FAIL' : 'PASS'} ${j.name} ${secs(t)}s · ${last.slice(0, 110)}`);
    if (code) for (const l of text.filter(l => /FAIL|rror/.test(l)).slice(0, 6)) console.log('     ' + l.slice(0, 260)); ok(); }); });
(async () => {
  await Promise.all(Array.from({ length: +args.lanes || 4 }, async () => { while (todo.length && Date.now() - t0 < limit) await run(todo.shift()); }));
  if (jobs.some(j => j.name.startsWith('net-')) && !todo.length) {   // the split network suite: every kind of event was made by one of its parts
    let seen = new Set(), all = null; for (let i = 1; i <= 5; i++) try { const k = JSON.parse(fs.readFileSync(path.join(out, `kinds-${i}.json`))); all = k.all; k.seen.forEach(x => seen.add(x)); } catch (_) { all = all || ['?']; seen.add('part ' + i + ' missing'); }
    const none = (all || ['?']).filter(k => !seen.has(k)); console.log(`${none.length ? 'FAIL' : 'PASS'} net: the game made every kind of event (${seen.size})${none.length ? ' · never: ' + none.join(', ') : ''}`); if (none.length) bad.push('net-kinds');
  }
  console.log(`regress: ${bad.length ? bad.length + ' FAILED: ' + bad.join(', ') : todo.length ? todo.length + ' parts still open' : 'all ' + jobs.length + ' parts PASS'} (${secs(t0)} s)`);
  process.exit(bad.length ? 1 : todo.length ? 3 : 0);
})();
