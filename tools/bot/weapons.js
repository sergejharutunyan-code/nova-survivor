#!/usr/bin/env node
// How the seven weapons grow: levels, forks and evolutions, from real flights and from a bench. Made for the rework of 4.0 (docs/weapons-rework.md).
//   node tools/bot/weapons.js report [regex]     what the run files say (default: the 276 flights of 3.5, tags g35…): had, level 7, evolved, when, what was missing, forks, clock
//   node tools/bot/weapons.js plan [regex]       planned flights (default: tags aim…), made with  batch.js aim-nova late35 1,2,3,4,5,6,7,8 40 --ships vanguard --aim nova
//   node tools/bot/weapons.js bench              damage per second of every level, fork and evolution, bare numbers: 127 grunts within 450 px, and one at 150 px (10 s)
const fs = require('fs'), path = require('path'), RUNS = path.join(__dirname, 'runs'), ROOT = path.join(__dirname, '..', '..');
const KEYS = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'], NAME = { blaster: 'Blaster', spread: 'Scatter', missile: 'Swarm', orbit: 'Orbs', nova: 'Nova', laser: 'Rail', shield: 'Shield' };
const FIRST = { vanguard: 'blaster', reaper: 'spread', bastion: 'orbit', specter: 'missile', sovereign: 'laser' };
const REC = { blaster: ['proj', 3, 'laser'], spread: ['dmg', 4], missile: ['fire', 4], orbit: ['speed', 3, 'shield'], nova: ['hp', 4], laser: ['range', 3], shield: ['regen', 3] };   // EVO_RECIPES of 3.5
const med = a => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const f1 = v => isNaN(v) ? '-' : v.toFixed(1), pc = (a, b) => b ? Math.round(100 * a / b) + '%' : '-', L = (s, n) => String(s).padStart(n);

function read(re) {
  const out = []; for (const f of fs.existsSync(RUNS) ? fs.readdirSync(RUNS) : []) { if (!re.test(f) || !f.endsWith('.json')) continue; let j; try { j = JSON.parse(fs.readFileSync(path.join(RUNS, f), 'utf8')); } catch (e) { continue; } if (j.p2 && j.p2.rec) out.push({ f, ship: j.ship, prof: j.profile, won: !!j.cleared, aim: j.aim || (f.match(/^aim[^-]*-([a-z]+)-/) || [])[1], r: j.p2.rec, by: j.p2.dmgBy || {} }); }
  if (!out.length) { console.error('no run files for ' + re + ' in ' + RUNS); process.exit(1); } return out;
}
const evo = x => (x.r.cache || []).filter(c => c[3] >= 0 && /^ev\./.test(c[2][c[3]])).map(c => ({ k: c[2][c[3]].slice(3), wave: c[0], t: c[4] / 60 }));
const share = (x, k) => (x.by[k] || 0) / (Object.values(x.by).reduce((a, b) => a + b, 0) || 1);
const held = (x, k) => (x.r.wpn || []).map(w => w.split(':')).find(w => w[0] === k);

function report(re) {
  const R = read(re), won = R.filter(x => x.won); console.log(R.length + ' flights, ' + won.length + ' won\n\nweapon    had  Lv 7  evolved      min  share   not evolved at Lv 7: passive partner both no cache');
  for (const k of KEYS) {
    const had = R.filter(x => held(x, k)), top = had.filter(x => /^7/.test(held(x, k)[1])), ev = had.filter(x => /E$/.test(held(x, k)[1])), miss = [0, 0, 0, 0], [stat, n, partner] = REC[k];
    for (const x of top) { if (/E$/.test(held(x, k)[1])) continue; let st = 0; for (const l of x.r.lu || []) if (typeof l[2] === 'number' && l[1].split('|')[l[2]] === 'st.' + stat) st++; const a = st < n, b = partner && !held(x, partner); miss[a && b ? 2 : a ? 0 : b ? 1 : 3]++; }
    console.log(NAME[k].padEnd(8), L(had.length, 4), L(pc(top.length, had.length), 5), L(ev.length + ' = ' + pc(ev.length, had.length), 10), L(f1(med(R.flatMap(evo).filter(e => e.k === k).map(e => e.t))), 7), L(pc(med(had.map(x => share(x, k))), 1), 6), ' '.repeat(22) + miss.map(m => L(m, 7)).join(''));
  }
  console.log('\nan evolution in ' + pc(R.filter(x => evo(x).length).length, R.length) + ', a weapon at Lv 7 in ' + pc(R.filter(x => (x.r.wpn || []).some(w => /:7/.test(w))).length, R.length) + ', a fork in ' + pc(R.filter(x => (x.r.fork || []).length).length, R.length) + ' of the flights\n\nforks');
  const F = {}; for (const x of R) for (const g of x.r.fork || []) { const q = F[g[0] + ' ' + g[1]] = F[g[0] + ' ' + g[1]] || [0, 0]; q[0]++; q[1] += x.won; } for (const id of Object.keys(F).sort()) console.log('  ' + id.padEnd(20), L(F[id][0], 4), 'flights', L(pc(F[id][1], F[id][0]), 5), 'won');
  const c4 = [], c7 = [], fk = [], ev = [], pick = {};
  for (const x of R) { const lv = {}; let a, b; lv[FIRST[x.ship]] = 1; for (const l of x.r.lu || []) { const O = l[1].split('|'), id = typeof l[2] === 'number' ? O[l[2]] : ''; for (const o of O) if (o.slice(0, 3) === 'st.') { const q = pick[o.slice(3)] = pick[o.slice(3)] || [0, 0]; q[0]++; if (o === id) q[1]++; } const [t, k] = id.split('.'); if (t === 'wn') lv[k] = 1; else if (t === 'wl') { lv[k] = (lv[k] || 1) + 1; if (lv[k] === 4 && a == null) a = l[4] / 60; if (lv[k] === 7 && b == null) b = l[4] / 60; } }
    if (!x.won) continue; if (a != null) c4.push(a); if (b != null) c7.push(b); if ((x.r.fork || []).length) fk.push(Math.min(...x.r.fork.map(g => g[3])) / 60); if (evo(x).length) ev.push(evo(x)[0].t); }
  console.log('\nclock of the won flights (median minutes): first Lv 4 ' + f1(med(c4)) + ', first fork ' + f1(med(fk)) + ', first Lv 7 ' + f1(med(c7)) + ', first evolution ' + f1(med(ev)) + ', end ' + f1(med(won.map(x => x.r.dur / 60))));
  console.log('\npassives taken when offered (the pilot\'s taste): ' + Object.keys(pick).sort((a, b) => pick[b][1] / pick[b][0] - pick[a][1] / pick[a][0]).map(k => k + ' ' + pc(pick[k][1], pick[k][0])).join(', '));
}

function plan(re) {
  const by = {}; for (const x of read(re)) if (KEYS.includes(x.aim)) (by[x.prof + ' ' + x.aim] = by[x.prof + ' ' + x.aim] || []).push(x); let n = 0, all = 0; const T = [];
  for (const id of Object.keys(by).sort()) { const k = id.split(' ')[1], q = by[id], e = q.map(x => evo(x).find(v => v.k === k)).filter(Boolean); n += e.length; all += q.length; T.push(...e.map(v => v.t)); console.log(id.padEnd(16), L(e.length + ' of ' + q.length, 8), 'evolved at', L(f1(med(e.map(v => v.t))), 4), 'min, won', q.filter(x => x.won).length, ', share', pc(med(q.map(x => share(x, k))), 1)); }
  console.log('all: ' + n + ' of ' + all + ' evolved, median ' + f1(med(T)) + ' min');
}

async function bench() {
  const { chromium } = require('playwright'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 800, height: 600 } }), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + path.join(ROOT, 'index.html') + '#seed=7'); await p.waitForFunction(() => window.NOVA && NOVA.step); const forks = await p.evaluate(() => Object.fromEntries(Object.entries((NOVA.p2 && NOVA.p2.FORKS) || {}).map(([k, v]) => [k, Array.isArray(v) ? v.map(f => f.id) : Object.keys(v)])));
  const F = Object.keys(forks).length ? forks : { nova: ['overpressure', 'sunder'], orbit: ['bulwark', 'twin'], laser: ['lance', 'chain'] };
  for (const k of KEYS.slice(0, 6)) for (const [lv, e] of [1, 2, 3, 4, 5, 6, 7].map(l => [l, false]).concat([[7, true]])) for (const f of F[k] && lv >= 4 ? F[k] : [null]) {
    const r = await p.evaluate(s => { const N = NOVA, run = one => { document.getElementById('playBtn').click(); const G = N.G, P = G.player, D = [];
        Object.assign(P, { weapons: [{ key: s.k, level: s.lv, evolved: s.e, fork: s.f || undefined }], abil: [], mods: [], damageMult: 1, fireRateMult: 1, crit: 0, critMult: 2.1, rangeMult: 1, projBonus: 0, projMult: 1, areaMult: 1, statLvl: {}, invuln: 1e9, maxHp: 1e9, hp: 1e9, x: 0, y: 0, face: 0 }); if (P.k) for (const q in P.k) P.k[q] = 1;
        G.enemies.length = G.bullets.length = 0; if (G.orbs) G.orbs.length = 0;
        const mk = (x, y) => { const e = N.spawnEnemy(25, 'grunt'); Object.assign(e, { x, y, x0: x, y0: y, spd: 0, hp: 1e12, maxHp: 1e12, mass: 1e9, dummy: true, dmg: 0, shoots: false }); D.push(e); };
        if (one) mk(150, 0); else { const R = 450, n = Math.round(Math.PI * R * R / 5000); let q = 12345; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * R; if (rr < 30) { i--; continue; } mk(Math.cos(a) * rr, Math.sin(a) * rr); } }
        for (let i = 0; i < 3600; i++) { G.waveT = 0; G.state = 'play'; P.x = P.y = P.face = 0; P.hp = P.maxHp; for (let j = G.enemies.length - 1; j >= 0; j--) if (!G.enemies[j].dummy) G.enemies.splice(j, 1); for (const e of D) { e.x = e.x0; e.y = e.y0; if (e.knock) e.knock.x = e.knock.y = 0; } N.step(1 / 60, 1); for (const e of D) e.spd = 0; }
        return Math.round(D.reduce((a, e) => a + e.maxHp - e.hp, 0) / 60); }; return [run(false), run(true)]; }, { k, lv, e, f });
    console.log((NAME[k] + (e ? ' evolved' : ' Lv ' + lv) + (f ? ' ' + f : '')).padEnd(28), 'crowd', L(r[0], 6), '  one foe', L(r[1], 5)); }
  console.log(errs.length ? 'PAGE ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors'); await b.close(); if (errs.length) process.exit(1);
}

const [what, re] = process.argv.slice(2);
if (what === 'report') report(new RegExp(re || '^g35')); else if (what === 'plan') plan(new RegExp(re || '^aim')); else if (what === 'bench') bench().catch(e => { console.error(e); process.exit(1); }); else console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 5).map(s => s.slice(3)).join('\n'));
