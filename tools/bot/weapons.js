#!/usr/bin/env node
// How the seven weapons grow: levels, forks and evolutions, from real flights and from a bench. Made for the rework of 4.0 (docs/weapons-rework.md).
//   node tools/bot/weapons.js report [regex]     what the run files say (default: the 276 flights of 3.5, tags g35…): had, level 7, evolved, when, what was missing, forks, clock
//   node tools/bot/weapons.js plan [regex]       planned flights (default: tags aim…), made with  batch.js aim-nova late35 1,2,3,4,5,6,7,8 40 --ships vanguard --aim nova
//   node tools/bot/weapons.js bench [regex]      damage per second of every level, form and evolution (regex: "nova", "Lv 7", "evolved" ...), bare numbers, 60 s each: 127 grunts
//                                                within 450 px that never fall, one at 150 px, and a horde: 120 with 200 health each walk in from the rim, the ship faces the nearest. The Shield: grunts touching the ship. NOVA_ROOT=folder: another build, STACKS=3: with as many levels of the passive its evolution asks for, CARDS=fire,fire,dmg: with these as well
const fs = require('fs'), path = require('path'), RUNS = path.join(__dirname, 'runs'), ROOT = process.env.NOVA_ROOT || path.join(__dirname, '..', '..');
const KEYS = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'], NAME = { blaster: 'Blaster', spread: 'Scatter', missile: 'Swarm', orbit: 'Orbs', nova: 'Nova', laser: 'Rail', shield: 'Shield' };
const OLD = /^[a-z]35|^aim/;                     // tags of flights with 3.5
const FIRST = { vanguard: 'blaster', reaper: 'spread', bastion: 'orbit', specter: 'missile', sovereign: 'laser' };
const REC35 = { blaster: ['proj', 3, 'laser'], spread: ['dmg', 4], missile: ['fire', 4], orbit: ['speed', 3, 'shield'], nova: ['hp', 4], laser: ['range', 3], shield: ['regen', 3] };   // the recipes of 3.5 (run files g35…, aim…)
const REC40 = { blaster: ['proj', 3], spread: ['dmg', 3], missile: ['fire', 3], orbit: ['ampOrbit', 3], nova: ['ampNova', 3], laser: ['ampLaser', 3], shield: ['regen', 3] };      // 4.0 and 4.0.1 (run files f…)
const REC42 = Object.assign({}, REC40, { orbit: ['speed', 3], nova: ['range', 3] });                 // from 4.0.2 on
const recOf = x => OLD.test(x.f) ? REC35 : /^4\.0(\.1)?$/.test(x.r.ver) || /^f\d/.test(x.f) ? REC40 : REC42;      // which recipes a flight was flown with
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
  const R = read(re), REC = recOf(R[0]), won = R.filter(x => x.won); console.log(R.length + ' flights, ' + won.length + ' won\n\nweapon    had  Lv 7  evolved      min  share   not evolved at Lv 7: passive partner both no cache');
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
  forms(R); clock(R);
  console.log('\nclock of the won flights (median minutes): first Lv 4 ' + f1(med(c4)) + ', first fork ' + f1(med(fk)) + ', first Lv 7 ' + f1(med(c7)) + ', first evolution ' + f1(med(ev)) + ', end ' + f1(med(won.map(x => x.r.dur / 60))));
  console.log('\npassives taken when offered (the pilot\'s taste): ' + Object.keys(pick).sort((a, b) => pick[b][1] / pick[b][0] - pick[a][1] / pick[a][0]).map(k => k + ' ' + pc(pick[k][1], pick[k][0])).join(', '));
}

// 4.0: every form with its own ending: how often taken, won, evolved, when, and its share of the damage without and with the ending
function forms(R) {
  const T = {}; for (const x of R) for (const g of x.r.fork || []) { const id = g[0] + ' ' + g[1], h = held(x, g[0]); if (!h) continue; const e = evo(x).find(v => v.k === g[0]), q = T[id] = T[id] || { n: 0, won: 0, t: [], w: [], s: [], f: [] };
    q.n++; q.won += x.won; q.f.push(g[3] / 60); (/E$/.test(h[1]) ? q.s : q.w).push(share(x, g[0])); if (e) q.t.push(e.t); }
  console.log('\nform                  flights   won  forked  evolved      min   share before / after'); for (const id of Object.keys(T).sort()) { const q = T[id]; console.log('  ' + id.padEnd(20), L(q.n, 6), L(pc(q.won, q.n), 6), L(f1(med(q.f)), 6), L(q.s.length + ' = ' + pc(q.s.length, q.n), 11), L(f1(med(q.t)), 7), L(pc(med(q.w), 1), 9) + ' / ' + pc(med(q.s), 1)); }
}
// the first evolution by account: when, and what it waited for (the last level or the last stack of the passive), and how many a flight holds
function clock(R) {
  const P = {}; for (const x of R) (P[x.prof] = P[x.prof] || []).push(x); console.log('\naccount       flights  won  evolved   first at (quarter, median, three quarters)   evolutions   it waited for');
  for (const pf of Object.keys(P)) { const Q = P[pf], T = [], W = { level: 0, passive: 0 }, N = []; for (const x of Q) { const e = evo(x); N.push(e.length); if (!e.length) continue; T.push(e[0].t); const k = e[0].k, [stat, n] = recOf(x)[k]; let lv = 0, st = 0; for (const l of x.r.lu || []) { if (l[4] / 60 > e[0].t || typeof l[2] !== 'number') continue; const id = l[1].split('|')[l[2]]; if (id === 'st.' + stat && ++st === n) st = n + l[4] / 1e6; if (id === 'wl.' + k) lv = l[4]; } W[lv / 1e6 + n > st ? 'level' : 'passive']++; }
    T.sort((a, b) => a - b); console.log('  ' + pf.padEnd(10), L(Q.length, 7), L(pc(Q.filter(x => x.won).length, Q.length), 6), L(pc(T.length, Q.length), 7), L(f1(T[T.length >> 2]), 12), L(f1(med(T)), 6), L(f1(T[T.length * 3 >> 2]), 6), L(f1(N.reduce((a, b) => a + b, 0) / Q.length), 24), '        level ' + W.level + ', passive ' + W.passive); }
}

function plan(re) {
  const by = {}; for (const x of read(re)) if (KEYS.includes(x.aim)) (by[x.prof + ' ' + x.aim] = by[x.prof + ' ' + x.aim] || []).push(x); let n = 0, all = 0; const T = [];
  for (const id of Object.keys(by).sort()) { const k = id.split(' ')[1], q = by[id], e = q.map(x => evo(x).find(v => v.k === k)).filter(Boolean); n += e.length; all += q.length; T.push(...e.map(v => v.t)); console.log(id.padEnd(16), L(e.length + ' of ' + q.length, 8), 'evolved at', L(f1(med(e.map(v => v.t))), 4), 'min, won', q.filter(x => x.won).length, ', share', pc(med(q.map(x => share(x, k))), 1)); }
  console.log('all: ' + n + ' of ' + all + ' evolved, median ' + f1(med(T)) + ' min');
}

async function bench(re) {
  const { chromium } = require('playwright'), jobs = [], out = {}, errs = [], open = async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 800, height: 600 } }); p.on('pageerror', e => errs.push(String(e))); await p.goto('file://' + path.join(ROOT, 'index.html') + '#seed=7'); await p.waitForFunction(() => window.NOVA && NOVA.step); return [b, p]; };
  const first = await open(), F = await first[1].evaluate(() => Object.fromEntries(Object.entries(NOVA.p2b.FORKS).map(([k, v]) => [k, v.map(f => f.id)]))), MATE = await first[1].evaluate(() => Object.fromEntries(Object.entries(NOVA.p2b.FORKS).flatMap(([k, v]) => v.filter(f => f.evolve.dragons).map(f => [k + '.' + f.id, f.needs]))));      // MATE: an ending that fires its partner's weapon (Rail Dragons)
  for (const k of KEYS) for (const [lv, e] of [1, 2, 3, 4, 5, 6, 7].map(l => [l, false]).concat([[7, true]])) for (const f of lv >= 4 && F[k] ? F[k] : [null]) { const name = NAME[k] + (e ? ' evolved' : ' Lv ' + lv) + (f ? ' ' + f : ''); if (!re || re.test(name) || re.test(k)) jobs.push({ k, lv, e, f, name, st: +(process.env.STACKS || 0), cards: (process.env.CARDS || '').split(',').filter(Boolean), mate: e && MATE[k + '.' + f] || null }); }
  const order = jobs.map(j => j.name), lane = async ([b, p]) => { for (let s; (s = jobs.shift());) out[s.name] = await p.evaluate(s => {
      const N = NOVA, run = mode => { document.getElementById('playBtn').click(); const G = N.G, P = G.player, D = []; let sum = 0;
        Object.assign(P, { weapons: [{ key: s.k, level: s.lv, evolved: s.e, fork: s.f || undefined }].concat(s.mate ? [{ key: s.mate, level: 1 }] : []), abil: [], mods: [], damageMult: 1, fireRateMult: 1, crit: 0, critMult: 2.1, rangeMult: 1, projBonus: 0, projMult: 1, areaMult: 1, statLvl: {}, invuln: s.k === 'shield' ? 0 : 1e9, maxHp: 1e9, hp: 1e9, x: 0, y: 0, face: 0 }); if (P.k) for (const q in P.k) P.k[q] = 1;
        for (const c of Array(s.st).fill(N.p2.EVO_RECIPES[s.k].stat).concat(s.cards)) { G.pendingLevels = 1; N.applyCard({ kind: 'stat', key: c }); G.state = 'play'; }
        G.enemies.length = G.bullets.length = 0; G.orbs.length = 0; let q = 12345; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647, LIVE = mode === 'horde', HP = LIVE ? 200 : 1e12;
        const mk = (x, y) => { const e = N.spawnEnemy(25, 'grunt'); Object.assign(e, { x, y, x0: x, y0: y, hp: HP, maxHp: HP, dummy: true, dmg: s.k === 'shield' ? 1 : 0, shoots: false }, LIVE ? {} : { spd: 0, mass: 1e9 }); return e; }, rim = r => { const a = rnd() * Math.PI * 2; return mk(Math.cos(a) * r, Math.sin(a) * r); };
        if (LIVE) for (let i = 0; i < 120; i++) D.push(rim(120 + 360 * rnd())); else if (s.k === 'shield') for (let i = 0; i < 4; i++) D.push(mk(mode === 'one' && i ? 9000 : Math.cos(i * 1.57) * 26, Math.sin(i * 1.57) * 26)); else if (mode === 'one') D.push(mk(150, 0));
        else for (let i = 0; i < 127; i++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 450; if (r < 30) { i--; continue; } D.push(mk(Math.cos(a) * r, Math.sin(a) * r)); }
        for (let i = 0; i < 3600; i++) {
          G.waveT = 0; G.state = 'play'; P.x = P.y = P.face = 0; P.hp = P.maxHp; G.pendingLevels = 0; P.xp = 0; for (let j = G.enemies.length - 1; j >= 0; j--) if (!G.enemies[j].dummy) G.enemies.splice(j, 1);
          let m = 1e9; for (let j = 0; j < D.length; j++) { let e = D[j]; if (LIVE) { if (e.dead || e.hp <= 0) { sum += e.maxHp; e = D[j] = rim(480); } const d = e.x * e.x + e.y * e.y; if (d < m) { m = d; P.face = Math.atan2(e.y, e.x); } } else { e.x = e.x0; e.y = e.y0; e.spd = 0; if (e.knock) e.knock.x = e.knock.y = 0; } } G.gems.length = 0; N.step(1 / 60, 1); }
        return Math.round((s.mate ? G.dmgBy[s.k] || 0 : sum + D.reduce((a, e) => a + e.maxHp - Math.max(0, e.hp), 0)) / 60); };                           // with a partner on board (at level 1): what the weapon itself did, by the game's own account
      const fly = (on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: 'ArrowRight' })); if (s.f === 'ram') fly(1); const v = ['crowd', 'one', 'horde'].map(run); fly(0); return v; }, s); await b.close(); };      // the Ram Plate does nothing unless the ship flies
  await Promise.all([lane(first), open().then(lane), open().then(lane)]);
  for (const n of order) console.log(n.padEnd(28), 'crowd', L(out[n][0], 6), '  one foe', L(out[n][1], 5), '  horde', L(out[n][2], 6));
  console.log(errs.length ? 'PAGE ERRORS ' + errs.slice(0, 3).join(' | ') : 'no page errors'); if (errs.length) process.exit(1);
}

const [what, re] = process.argv.slice(2);
if (what === 'report') report(new RegExp(re || '^g35')); else if (what === 'plan') plan(new RegExp(re || '^aim')); else if (what === 'bench') bench(re && new RegExp(re)).catch(e => { console.error(e); process.exit(1); }); else console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 6).map(s => s.slice(3)).join('\n'));
