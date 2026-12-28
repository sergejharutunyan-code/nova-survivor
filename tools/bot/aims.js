#!/usr/bin/env node
// Planned flights (releases 4.0 and 4.0.1, docs/arsenal.md section 9): the pilot looks for one form of one weapon, its partner and its passive, on the ship that brings the weapon.
//   node tools/bot/aims.js fly <tag> <seeds a-b> [weapon,weapon.form…|all] [--profile early35] [--ship NAME] [--root DIR] [other options of bot.js]
//                                          CONC=3 flights at a time, one file each: runs/<tag>.<weapon>.<form>-<profile>-s<seed>.json
//   node tools/bot/aims.js report <tag>…   every form: flights won, minute of the form and of the evolution, share of the kills before and after it, share of the damage, where the lost flights ended
//   node tools/bot/aims.js with <regex>…   wins with and without each weapon on board, among all flights (planned or not) that came to wave 20
// Eight flights a form say whether it works; to tell two forms apart takes 24 (docs/arsenal.md section 9).
'use strict';
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), RUNS = path.join(__dirname, 'runs'), [what, ...rest] = process.argv.slice(2);
const HOME = { blaster: 'vanguard', spread: 'reaper', missile: 'specter', orbit: 'bastion', nova: 'vanguard', laser: 'sovereign', shield: 'vanguard' };       // the ship that brings the weapon: it is on board from the first second
const load = (f) => { try { return JSON.parse(fs.readFileSync(path.join(RUNS, f), 'utf8')); } catch (_) { return null; } }, files = (ok) => (fs.existsSync(RUNS) ? fs.readdirSync(RUNS) : []).filter(f => f.endsWith('.json') && ok(f));
const med = (a) => { a = a.filter(isFinite).sort((x, y) => x - y); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : NaN; }, F = (x, d) => isFinite(x) ? x.toFixed(d || 0) : '–', sum = (o) => Object.values(o || {}).reduce((x, y) => x + y, 0);

// the forms and their partners, read from the table in game.js: { 'orbit.bulwark': 'shield', 'orbit.twin': '' … }
function table(root) {
  const s = fs.readFileSync(path.join(root, 'game.js'), 'utf8'), a = s.indexOf('const PHASE2_FORKS = {'), T = {}; let key = '';
  for (const l of s.slice(a, s.indexOf('\n};', a)).split('\n')) { const w = l.match(/^ {2}(\w+): \[/), f = l.match(/^ {4}\{ id:'(\w+)', title:/); if (w) key = w[1]; if (f) T[key + '.' + f[1]] = (l.match(/ needs:'(\w+)'/) || [])[1] || ''; }
  return T;
}

function fly() {
  const [tag, seeds, forms, ...extra] = !rest[2] || rest[2].startsWith('--') ? [rest[0], rest[1], 'all', ...rest.slice(2)] : rest, opt = (k, d) => { const i = extra.indexOf('--' + k); return i < 0 ? d : extra.splice(i, 2)[1]; };
  if (!tag || !/^\d+(-\d+)?$/.test(seeds || '')) return help(); const root = path.resolve(opt('root', path.join(__dirname, '..', '..'))), profile = opt('profile', 'early35'), ship = opt('ship', ''), T = table(root), [a, b] = seeds.split('-').map(Number), jobs = [];
  const L = Object.keys(T).filter(id => forms === 'all' || forms.split(',').some(f => f === id || f === id.split('.')[0])); if (!L.length) { console.error('no such form: ' + forms + '. There are: ' + Object.keys(T).join(', ')); process.exit(2); }
  for (let s = a; s <= (b || a); s++) for (const f of L) jobs.push([f, s]);
  fs.mkdirSync(RUNS, { recursive: true }); let run = 0, i = 0, done = 0, bad = 0; const t0 = Date.now(), CONC = +(process.env.CONC || 3);
  (function next() {
    while (run < CONC && i < jobs.length) {
      const [f, s] = jobs[i++], id = `${tag}.${f}-${profile}-s${s}`, out = path.join(RUNS, id + '.json'), log = fs.openSync(path.join(RUNS, id + '.log'), 'w'), mate = HOME[T[f]]; run++;
      const fleet = mate && !/vanguard|reaper|bastion/.test(mate) ? ['--fleet', 'vanguard,reaper,' + mate] : [];        // a partner that a small account does not own yet
      const ch = spawn(process.execPath, [path.join(__dirname, 'bot.js'), '--profile', profile, '--seed', s, '--maxWave', 40, '--out', out, '--root', root, '--aim', f, '--ship', ship || HOME[f.split('.')[0]], ...fleet, ...extra], { stdio: ['ignore', log, log] });
      ch.on('close', c => { run--; done++; bad += !!c; fs.closeSync(log); if (done % 12 === 0 || done === jobs.length) console.log(`${done}/${jobs.length}  ${Math.round((Date.now() - t0) / 1000)} s${bad ? '  ' + bad + ' failed' : ''}`); if (done === jobs.length) report([tag]); else next(); });
    }
  })();
}

function report(tags) {
  for (const tag of tags) {
    const by = {}; for (const f of files(f => f.startsWith(tag + '.'))) { const j = load(f), k = f.slice(tag.length + 1).split('-')[0]; if (j && j.p2) (by[k] = by[k] || []).push(j); }
    console.log(tag + '  form              won   form  evolved   min   kills before → after   damage   mean end   lost in wave'); let W = 0, N = 0, S = 0;
    for (const k of Object.keys(by).sort()) {
      const L = by[k], won = L.filter(j => j.cleared).length, [key, id] = k.split('.'), ev = [], fk = [], bef = [], aft = [], dm = [], end = [];
      for (const j of L) {
        const r = j.p2.rec || {}, c = (r.cache || []).find(x => x[3] >= 0 && x[2][x[3]] === 'ev.' + key), fo = (r.fork || []).find(x => x[0] === key && x[1] === id), t = sum(j.p2.dmgBy); let a = 0, b = 0, a0 = 0, b0 = 0, T = 0;
        if (c) ev.push(c[4] / 60); if (fo) fk.push(fo[3] / 60); if (t) dm.push((j.p2.dmgBy[key] || 0) / t * 100); end.push(j.cleared ? 41 : j.deathWave || j.lastWave);
        for (const w of j.waves) { T += w.dur; const m = (w.kb || {})[key] || 0, s = sum(w.kb); if (c && T > c[4]) { a += m; b += s; } else if (fo && T > fo[3]) { a0 += m; b0 += s; } } if (b > 30) aft.push(a / b * 100); if (b0 > 30) bef.push(a0 / b0 * 100);
      }
      W += won; N += L.length; S += sum(end);
      console.log('  ' + k.padEnd(18), (won + '/' + L.length).padStart(6), F(med(fk), 1).padStart(6), String(ev.length).padStart(6), F(med(ev), 1).padStart(8), F(med(bef)).padStart(10), '→', F(med(aft)).padStart(3), F(med(dm)).padStart(12), '%  ', F(sum(end) / end.length, 1).padStart(6), '   ', end.filter(x => x < 41).sort((x, y) => x - y).join(' '));
    }
    console.log('  all', W + '/' + N + ', mean end', F(S / N, 1));
  }
}

function aboard(list) {
  for (const re of list) {
    const R = new RegExp(re), L = files(f => R.test(f)).map(load).filter(j => j && j.p2 && j.p2.rec), G = L.filter(j => j.cleared || (j.deathWave || j.lastWave || 0) >= 20).map(j => ({ won: !!j.cleared, w: (j.p2.rec.wpn || []).map(x => x.split(':')[0]) }));
    console.log(`${re}: ${L.length} flights, ${G.length} came to wave 20, ${G.filter(x => x.won).length} won`); const s = (q) => (q.filter(x => x.won).length + ' of ' + q.length).padStart(10) + (q.length ? ' ' + String(Math.round(100 * q.filter(x => x.won).length / q.length)).padStart(3) + '%' : '    –');
    for (const k of Object.keys(HOME)) console.log('  ' + k.padEnd(9), 'on board', s(G.filter(x => x.w.includes(k))), '   not', s(G.filter(x => !x.w.includes(k))));
  }
}
function help() { console.error(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 7).join('\n')); process.exit(2); }

if (what === 'fly') fly(); else if (what === 'report' && rest.length) report(rest); else if (what === 'with' && rest.length) aboard(rest); else help();
