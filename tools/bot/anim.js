// Release 3.3: the hostiles move (anim.js, the rigs in sprites.js).  node tools/bot/anim.js [--root DIR] [--file nova-survivor.html] [--only bodies,waves,poses,flight,slices,run,crowd,levels,falls,memory,maps]
// bodies   every creature of every map has its layers and its pose; at rest the layers together give its still picture; no two bosses look alike, in any look
// waves    the real game, all boss waves up to 120 on every map: no two sector bosses of a map share a body, and exactly the parts of the bosses that come are baked before
// poses    every creature in every phase with odd values: all numbers finite, the canvas handed back as it was, Math.random never asked; and a wind-up can be seen
// flight   the same seeded flight with and without the animations gives the same numbers on every map: they change no rule
// slices   a still picture baked in slices equals the one baked at once, in every look
// run      a real run (Last Line without idle callbacks, as in Safari): the parts move, in the pause they stand still, a boss is ready when it comes, another look in the pause keeps them moving
// crowd    160 hostiles: the layers stay within the budget of the level, a few elites go first, a crowd of elites has its limit too, a boss always moves; at the lowest level all but the boss are painted exactly as before 3.3
// levels   a slow device gives up the moving parts first and only then effects, resolution and hostiles; a fast one gets them back last; a slow display is no slow device; at Low only the parts of bosses are baked
// falls    what is left of the fallen: a limit, an end, nothing with Reduced effects, nothing of the last run in the next one
// memory   the layers of a map's hostiles and of every boss stay small, and after two rounds of boss waves there is no more than after one
// maps     the pictures in the open card of the Maps sheet move and stop when it closes; what the pilot has not met, and all with Reduced effects, stands still
// Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + path.join(path.resolve(args.root || path.join(__dirname, '..', '..')), args.file || 'index.html'), LOOKS = ['', 'comic', 'tarot'], MAPS = ['frontier', 'veil', 'line'];
const D = new Date(), TODAY = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, guide: { n40: 1 }, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, skipV: 3, viewHint: 1, exp: { clears: 1, bestTime: 700, endless: 1 }, lifeStats: { runs: 5 }, fs: { boss: 1, death: 1, elite: 1, hint: 1, clear: 1, dot: 0 },
  maps: { frontier: { w: 40, c: 4, t: 700, open: 1 }, veil: { w: 40, c: 1, open: 1 }, line: { w: 40, open: 1 } } };
const mk = (o) => Object.assign(JSON.parse(JSON.stringify(SAVE)), o), bad = [], fail = (m) => bad.push(m), only = args.only ? String(args.only).split(',') : null;
let browser;
async function open(save, o) {                       // a tab on this save, all motion on; without o.live the picture loop stands still and the test drives
  o = o || {}; const cx = await browser.newContext({ viewport: { width: o.w || 412, height: o.h || 860 }, hasTouch: true, reducedMotion: o.calm ? 'reduce' : 'no-preference' }), page = await cx.newPage();
  page.on('pageerror', e => { const m = /([a-z]+\.js|nova-survivor\.html):(\d+)/.exec(String(e.stack || '')); fail('page error: ' + e.message + (m ? ' (' + m[1] + ':' + m[2] + ')' : '')); }); page.on('console', m => { if (m.type() === 'error') fail('console: ' + m.text()); });
  if (o.noidle) await page.addInitScript(() => { window.requestIdleCallback = window.cancelIdleCallback = undefined; });
  await page.addInitScript((s) => { try { if (!sessionStorage.kept) { localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', s); sessionStorage.kept = 1; } } catch (_) {} }, JSON.stringify(save));
  await page.goto(url); await page.waitForFunction(() => window.NOVA && NOVA.p5 && window.Anim && !document.getElementById('splash'), null, { timeout: 20000 });
  if (!o.live) await page.evaluate(() => { window.requestAnimationFrame = () => 0; window.requestIdleCallback = () => 0; });
  await page.evaluate(LIB); page.done = () => cx.close(); return page;
}
const LIB = () => {                                  // in the page
  window.RNG = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  window.BAKE = (keys) => { if (keys) Sprites.rigWant(keys); let n = 0; while (Sprites.stats().rigQueue && n++ < 20000) Sprites.rigWork(50); };
  window.CV = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c.getContext('2d', { willReadFrequently: true }); };
  window.FLY = (map, w) => {                         // a run on this map, at this wave, with a pilot nothing can hurt and that does not shoot
    const N = NOVA, G = N.G; N.p5.force(map); G.state = 'menu'; document.getElementById('playBtn').click(); const P = G.player; P.maxHp = P.hp = 1e9; P.weapons.length = 0; P.damageMult = 1e-6; if (w > 1) { G.wave = w - 1; N.advanceWave(); } return G; };
  window.STEP = (n, draw) => { const N = NOVA, G = N.G; for (let i = 0; i < n; i++) { G.player.hp = 1e9; N.step(1 / 60, 1); G.pendingLevels = 0; if (G.state === 'levelup' || G.state === 'victory') { G.state = 'play'; document.getElementById('levelup').classList.add('hidden'); } if (draw) N.render(); } };
  window.BOSSES = () => { const M = NOVA.p5.MAPS, o = {}; for (const m of M.slice(0, 2)) for (const d of m.bosses.concat(m.ultras)) o[d.sprite] = d.name; return o; };     // sprite → name, heads only
};
const three = (list, f) => Promise.all(list.map(f)), T = {};

T.bodies = async () => { const say = [];
  await three(LOOKS, async (th) => { const p = await open(mk({ theme: th })), r = await p.evaluate(() => {
    const out = [], f = (m) => out.push(m), S = Sprites, M = NOVA.p5.MAPS, need = new Set(['hatch']), B = BOSSES();
    for (const m of M) { m.basics.concat(Object.keys(m.intro)).forEach(k => need.add(k)); for (const d of m.bosses.concat(m.ultras)) for (const k of [d.sprite, d.seg, d.tail]) if (k) need.add(k); if (m.escort) need.add(m.escort);
      for (const [n, L] of [['sector bosses', m.bosses], ['finales', m.ultras]]) { const s = L.map(d => d.sprite); if (s.some(k => !k)) f(m.id + ': one of the ' + n + ' has no body of its own: ' + L.filter(d => !d.sprite).map(d => d.name).join(', ')); if (new Set(s).size !== s.length) f(m.id + ': two ' + n + ' share a body: ' + s.join(', ')); } }
    for (const k of need) for (const [w, o] of [['picture', S._DEFS], ['layers', Anim.RIG], ['pose', Anim.POSE]]) if (!o[k]) f(k + ' has no ' + w);
    for (const k in Anim.RIG) if (!need.has(k)) f(k + ' has layers, but no map uses it');
    const K = Object.keys(Anim.RIG), sz = 160, g = CV(sz), get = () => g.getImageData(0, 0, sz, sz).data, pic = {}; let low = [1, '']; BAKE(K);
    for (const k of K) { const R = S.rigReady(k); if (!R) { f(k + ': its layers never bake'); continue; }
      for (const L of R.L) { for (let i = 0; i < L.n; i++) if (!L.pic[i]) f(k + ': the layer ' + L.id + ' has no picture ' + i); const c = L.pic[0], d = c.c.getContext('2d').getImageData(0, 0, c.W, c.H).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; if (n < 12) f(k + ': the layer ' + L.id + ' is empty'); }
      g.clearRect(0, 0, sz, sz); S.draw(g, k, sz / 2, sz / 2, 120, 0); const a = pic[k] = get(); g.clearRect(0, 0, sz, sz); for (const q of R.Q) { q.r = q.x = q.y = q.f = 0; q.sx = q.sy = q.a = 1; }
      for (const L of R.L) if (L.lin && !L.st) for (let i = 0; i < L.x; i++) R.Q[L.at + i].f = 0.5; const s = R.k * 60; S.rigDraw(g, R, [s, 0, 0, s, sz / 2, sz / 2], 0, 1); g.setTransform(1, 0, 0, 1, 0, 0); const b = get();
      let i2 = 0, u = 0; for (let i = 3; i < a.length; i += 4) { const x = a[i] > 90, y = b[i] > 90; if (x && y) i2++; if (x || y) u++; } const q = i2 / u; if (q < low[0] && k !== 'f_ion') low = [q, k];                                                          // (the rings of f_ion are painted round, its pose tilts them)
      if (q < (k === 'f_ion' ? 0.4 : 0.7)) f(k + ': the layers at rest cover ' + Math.round(q * 100) + ' % of the still picture'); }
    const H = Object.keys(B), D = []; for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) { const a = pic[H[i]], b = pic[H[j]]; let i2 = 0, u = 0, d = 0; for (let n = 0; n < a.length; n += 4) { const x = a[n + 3] > 90, y = b[n + 3] > 90; if (x && y) { i2++; d += Math.abs(a[n] - b[n]) + Math.abs(a[n + 1] - b[n + 1]) + Math.abs(a[n + 2] - b[n + 2]); } if (x || y) u++; } D.push([i2 / u, d / i2 / 3, B[H[i]] + ' / ' + B[H[j]]]); }
    for (const [q, c, n] of D) if (q > 0.93 || (q > 0.86 && c < 24)) f('two bosses look alike: ' + n + ' (outline ' + Math.round(q * 100) + ' % the same, colours ' + c.toFixed(0) + ' apart)'); D.sort((a, b) => b[0] - a[0]);
    return { out, n: K.length, low, near: D[0] }; }); r.out.forEach(m => fail((th || 'original') + ': ' + m));
    say.push(`${th || 'original'}: ${r.n} creatures, layers at rest at least ${Math.round(r.low[0] * 100)} % (${r.low[1]}), nearest bosses ${r.near[2]} ${Math.round(r.near[0] * 100)} %`); await p.done(); }); return say.join(' | ');
};

T.waves = async () => { let n = 0;
  await three(MAPS, async (map) => { const p = await open(mk({ map })), r = await p.evaluate((map) => {
    const out = [], f = (m) => out.push(map + ' ' + m), N = NOVA; let n = 0;
    for (let seed = 0; seed < 8; seed++) { const seen = {}; for (let w = 10; w <= 120; w += 10) {
      const G = FLY(map, 1); G.runSeed = seed; G.wave = w - 2; N.advanceWave(); G.enemies.length = 0; const want = N.bossKeysFor(w), had = want.filter(k => Sprites._RIGS[k].want), other = Object.keys(BOSSES()).filter(k => want.indexOf(k) < 0 && Sprites._RIGS[k].want);
      if (had.length !== want.length) f(`seed ${seed}: during wave ${w - 1} the parts of ${want.filter(k => had.indexOf(k) < 0).join(', ')} are not asked for`); if (other.length) f(`seed ${seed}: before wave ${w} the parts of ${other.join(', ')} are kept too`);
      N.advanceWave(); const E = G.enemies.filter(e => e.boss), K = E.map(e => e.sk || e.pk || e.type), heads = E.filter(e => !e.host); n += heads.length; if (!heads.length) { f(`seed ${seed}: wave ${w} has no boss`); continue; }
      for (const k of K) { if (want.indexOf(k) < 0) f(`seed ${seed}: wave ${w} brings ${k}, prepared were ${want.join(', ')}`); if (!Anim.POSE[k]) f(k + ' does not move'); }
      if (!N.isUltraWave(w)) for (const e of heads) { const k = e.sk || e.pk || e.type, name = (e.bossName || e.name).replace(/ [IVX]+$/, ''), o = seen[k]; if (o && o !== name) f(`seed ${seed}: ${o} and ${name} have the same body, ${k}`); seen[k] = name; }      // "II": the same boss comes back stronger
    } if (Object.keys(seen).length < 3) f(`seed ${seed}: only ${Object.keys(seen).length} different bodies in 120 waves`); }
    return { out: Array.from(new Set(out)).slice(0, 12), n }; }, map); r.out.forEach(fail); n += r.n; await p.done(); }); return n + ' bosses looked at';
};

T.poses = async () => { const say = [];
  await three(LOOKS, async (th) => { const p = await open(mk({ theme: th })), r = await p.evaluate(() => {
    const out = new Set(), f = (m) => out.add(m), K = Object.keys(Anim.RIG), R0 = RNG(31), rnd = Math.random; let asked = 0, n = 0; const g = CV(300), m0 = [1.5, 0, 0, 1.5, 12, 7]; let nan = '';
    for (const w of ['setTransform', 'drawImage', 'translate', 'scale', 'rotate']) { const o = g[w]; g[w] = function () { for (let i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) nan = w; return o.apply(g, arguments); }; }
    const pick = (a) => a[Math.floor(R0() * a.length)], CDS = ['shootCD', 'healCD', 'aCD', 'atkCD'];
    const make = (k) => ({ type: k, r: 20, x: 50, y: 60, hp: 10, maxHp: 10, spd: 60, hitFlash: 0, frozen: 0, boss: /^[fbuv]_/.test(k), dash: k === 'dasher', dvx: 0, dvy: 0, dashState: 'approach', ai: { manta: 'manta', grasper: 'grasp', angler: 'lure' }[k], ms: 0, gs: 0, chargeT: 0, blk: 0, bp: /^[fbuv]_/.test(k) ? { key: 'beam', phase: 'idle', t: 0, teleT: 1, ang: 1, dir: 1, def: {} } : null });
    const start = (o) => { g.setTransform(m0[0], m0[1], m0[2], m0[3], m0[4], m0[5]); g.globalAlpha = 1; Anim.begin(g, Object.assign({ t: 0, p: { x: 200, y: 30, r: 14 }, view: [-400, 400, -400, 400], slow: 1, level: 0, lite: false, prn: false, state: 'play' }, o)); };
    let want = m0; const back = (k, w) => { const m = g.getTransform(), a = [m.a, m.b, m.c, m.d, m.e, m.f]; if (a.some((v, i) => Math.abs(v - want[i]) > 1e-3 * (1 + Math.abs(want[i])))) f(k + ': ' + w + ' leaves the canvas turned or moved'); if (g.globalAlpha !== 1) f(k + ': ' + w + ' leaves the canvas at ' + g.globalAlpha); if (nan) { f(k + ': ' + w + ' gives ' + nan + ' a number that is none'); nan = ''; } };
    const one = (k, e, t, o) => { start(Object.assign({ t }, o)); const rot = Anim.pose(e, k, e.x, e.y, 60, o && o.rot || 0, o && o.grow || 1), R = Sprites.rigReady(k); if (!isFinite(rot)) f(k + ': its angle is ' + rot);
      for (const q in Anim._B) if (!isFinite(Anim._B[q])) f(k + ': its body has ' + q + ' ' + Anim._B[q]); if (R && (e.boss || !o || !(o.level > 1))) for (const L of R.L) for (let i = 0; i < L.x; i++) { const s = R.Q[L.at + i]; for (const q in s) if (!isFinite(s[q])) f(k + ': ' + L.id + ' has ' + q + ' ' + s[q]); if (Math.abs(s.x) > 1 || Math.abs(s.y) > 1 || s.sx > (L.id === 'me' ? 3.4 : 2.2) || s.sy > 2.2) f(k + ': ' + L.id + ' flies off: ' + [s.x, s.y, s.sx, s.sy].map(v => v.toFixed(2)).join(' ')); }
      const u = o && o.grow || 1; if (u !== 1) { g.translate(e.x, e.y); g.scale(u, u); g.translate(-e.x, -e.y); const m = g.getTransform(); want = [m.a, m.b, m.c, m.d, m.e, m.f]; }      // the Wide view, as the game does it
      Anim.draw(g, o && o.al != null ? o.al : 1); back(k, 'draw'); Anim.mask(g, 0.5); back(k, 'mask'); want = m0; n++; };
    Math.random = () => { asked++; return 0.5; };
    for (const ready of [0, 1]) { if (ready) BAKE(K); else Sprites.rigDrop(K);
      for (const k of K) { const e = make(k); let t = 1; for (let i = 0; i < (ready ? 260 : 24); i++) {
        t += pick([0, 1e-7, 1 / 144, 1 / 60, 1 / 60, 1 / 30, 0.05, 0.2, 4, -3]); const b = e.bp; e.x += (R0() - 0.5) * pick([0, 2, 8, 400]); e.y += (R0() - 0.5) * pick([0, 2, 8, 400]); if (R0() < 0.05) { e.x = 200; e.y = 30; }        // on top of the pilot
        e.hp = pick([10, 10, 4, 0, -7]); e.hitFlash = pick([0, 0, 0.08, 0.2]); e.frozen = pick([0, 0, 0, 1]); e.r = pick([20, 20, 1, 120]); for (const c of CDS) e[c] = pick([undefined, 0, 0.3, 3, -1, 40]); e.dashState = pick(['approach', 'telegraph', 'dash']); e.dvx = pick([0, 1, -300]); e.dvy = pick([0, 1, 300]); e.hd = pick([undefined, undefined, 0, 9, -40]);
        e.ms = pick([0, 1, 2, 3]); e.gs = pick([0, 1, 2]); e.chargeT = pick([0, 0, 0.5]); e.blk = pick([0, 0, 0.16]); e.ln = pick([undefined, { fuse: 0.3 }, { fuse: 0 }]); if (b) { b.phase = pick(['idle', 'tele', 'act']); b.t = pick([0, 0.2, 1, 3]); b.teleT = pick([0, 0.9, undefined]); b.key = pick(['beam', 'charge', 'slam', 'pull', 'mines']); b.ang = pick([0, 2, -30]); b.sw = pick([undefined, 0.6]); b.def = pick([{}, { line: 1 }]); }
        one(k, e, t, { slow: pick([1, 0.4]), lite: R0() < 0.3, level: pick([0, 0, 1, 2]), prn: R0() < 0.5, rot: pick([0, 3, -50]), grow: pick([1, 1, 1.4]), al: pick([1, 0.4, 0]) }); if (i % 12 === 5) { Anim.down(e); start({ t }); Anim.wrecks(g, 3, -4); if (g.globalAlpha !== 1) f(k + ': its wreck leaves the canvas at ' + g.globalAlpha); back(k, 'its wreck'); if (e.an) e.an = undefined; } } Anim._F.length = 0; } }
    Math.random = rnd; if (asked) f('Math.random was asked ' + asked + ' times: a seeded flight would change');
    // a wind-up can be seen: two of the same creature, the same clock, one of them winds up, then strikes
    const CD = { shooter: 'shootCD', healer: 'healCD', spitter: 'aCD', nautilus: 'aCD', u_overlord: 'atkCD', u_warden: 'atkCD', u_colossus: 'atkCD', u_leech: 'atkCD' }, weak = []; Anim.clear();
    const snap = (k) => { const R = Sprites.rigReady(k), o = []; for (const q of R.Q) o.push(q.r, q.x * 2, q.y * 2, q.sx, q.sy, q.a, q.f); for (const q in Anim._B) o.push(Anim._B[q]); return o; };
    for (const k of K) { const c = CD[k], e = make(k), warns = c || e.boss || e.dash || e.ai; if (!warns || k === 'v_levseg' || k === 'v_levtail' || k === 'b_volt') continue; const mv = (e, i, on) => { if (c) e[c] = on ? Math.max(0.02, 0.6 - i / 60) : 3; else if (e.dash) e.dashState = on ? 'telegraph' : 'approach'; else if (e.ai) { e.ms = on ? (k === 'manta' ? 2 : 1) : 0; e.gs = on ? 1 : 0; } else { e.bp.phase = on ? 'tele' : 'idle'; e.bp.t = on ? i / 60 : 0; } };
      const a = make(k), b = make(k); let d = 0; start({ t: 1 }); mv(a, 0, 0); Anim.pose(a, k, 50, 60, 60, 0, 1); b.an = Object.assign({}, a.an); for (let i = 1; i <= 34; i++) { start({ t: 1 + i / 60 }); mv(a, i, 0); Anim.pose(a, k, 50, 60, 60, 0, 1); const x = snap(k); mv(b, i, 1); Anim.pose(b, k, 50, 60, 60, 0, 1); const y = snap(k); let s = 0; for (let j = 0; j < x.length; j++) s = Math.max(s, Math.abs(x[j] - y[j])); d = Math.max(d, s); } if (d < 0.08) weak.push(k + ' ' + d.toFixed(3)); }
    if (weak.length) f('a wind-up that cannot be seen: ' + weak.join(', ')); return { out: Array.from(out).slice(0, 14), n }; }); r.out.forEach(m => fail((th || 'original') + ': ' + m)); say.push(r.n); await p.done(); }); return say.reduce((a, b) => a + b, 0) + ' poses';
};

T.flight = async () => { const Q = [], say = []; for (const m of MAPS) for (const w of [1, 9, 28, 39]) Q.push([m, w]);
  await three([0, 1, 2], async () => { while (Q.length) { const [map, w] = Q.shift(), R = []; for (const off of [0, 1]) { const p = await open(mk({ map })); R.push(await p.evaluate(([map, w, off]) => {
    if (off) { for (const k of ['begin', 'draw', 'mask', 'down', 'wrecks', 'want', 'only', 'boss', 'clear']) Anim[k] = () => {}; Anim.pose = (e, key, x, y, s, rot) => rot; }
    Math.random = RNG(7 + w); window.setTimeout = () => 0; let clk = 1e6; const day = Date.now(); performance.now = () => clk; Date.now = () => day + clk; const G = FLY(map, w), N = NOVA, P = G.player, out = [], h = (v) => Math.round(v * 1e6) / 1e6; P.weapons = [{ key: 'blaster', level: 6 }, { key: 'missile', level: 5 }, { key: 'nova', level: 5 }, { key: 'orbit', level: 4 }]; P.damageMult = 1 + w * 0.5; if (!off) BAKE();
    for (let i = 0; i < 2700; i++) { P.x += Math.cos(i / 140) * 2.2; P.y += Math.sin(i / 140) * 2.2; clk += 1000 / 60; STEP(1, i % 2 === 0); if (i % 300 === 299) out.push([G.wave, h(G.time), G.enemies.length, G.kills, h(G.runCoins), h(Math.random()), G.enemies.reduce((s, e) => s + h(e.x) * 3 + h(e.y) * 7 + h(e.hp) * 11, 0).toFixed(3), G.ebullets.length].join(' ')); }
    return out; }, [map, w, off])); await p.done(); }
    const i = R[0].findIndex((l, k) => l !== R[1][k]); if (i >= 0) fail(`${map} from wave ${w}, after ${(i + 1) * 5} s: ${R[0][i]} with the animations, ${R[1][i]} without`); if (R[0].length !== 9) fail(`${map} from wave ${w} ended early`); say.push(+R[0][8].split(' ')[3]); } });
  return say.length + ' flights of 45 s, ' + say.reduce((a, b) => a + b, 0) + ' hostiles shot';
};

T.slices = async () => { const say = [];
  await three(LOOKS, async (th) => { const p = await open(mk({ theme: th })), r = await p.evaluate(() => { const K = Object.keys(Anim.RIG), px = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data, g = CV(8), A = {}, bad = []; let mx = 0, sum = 0, m = 0; Sprites.rigDrop(K); Sprites.reset();
    for (const k of K) { Sprites.draw(g, k, 0, 0, 10, 0); A[k] = [px(Sprites._cache[k]), px(Sprites._REC[k].mask)]; } Sprites.reset();
    for (const k of K) { if (Sprites._REC[k].base) continue; Sprites.rigWant([k], true); let n = 0; while (!Sprites._REC[k].base && n++ < 400) { const t = performance.now(); Sprites.rigWork(0.001); const d = performance.now() - t; mx = Math.max(mx, d); sum += d; m++; } if (!Sprites._REC[k].base) { bad.push(k + ' never came'); continue; } const B = [px(Sprites._cache[k]), px(Sprites._REC[k].mask)]; Sprites.rigDrop([k]);
      for (const i of [0, 1]) { let d = 0; if (A[k][i].length !== B[i].length) d = -1; else for (let j = 0; j < B[i].length; j++) if (A[k][i][j] !== B[i][j]) d++; if (d) bad.push(k + (i ? ' (its silhouette)' : '') + ': ' + d + ' values differ'); } }
    return { bad, m, avg: sum / m, mx, n: K.length }; }); if (r.m < 60) fail((th || 'original') + ': only ' + r.m + ' slices were cut'); r.bad.forEach(m => fail((th || 'original') + ': ' + m)); say.push(`${th || 'original'} ${r.m} slices, ${r.avg.toFixed(1)} ms on average`); await p.done(); }); return say.join(' | ');
};

T.run = async () => { const say = [];
  await three(MAPS, async (map) => { const th = { frontier: '', veil: 'comic', line: 'tarot' }[map], p = await open(mk({ map, theme: th, settings: { gfx: 'high' } }), { live: 1, noidle: map === 'line' }), ev = (f, a) => p.evaluate(f, a);      // (a fixed quality level: a busy machine must not lower the budget)
    await ev((map) => { const G = FLY(map, 1); G.wave = 7; NOVA.advanceWave(); G.player.x = 0; const P = G.player; setInterval(() => { P.hp = 1e9; G.pendingLevels = 0; if (G.state === 'play' && G.wave < 10) G.waveT = Math.min(G.waveT, 4); }, 60); }, map);
    const calm = () => p.waitForFunction(() => Sprites.stats().rigQueue === 0, null, { timeout: 30000 }).then(() => true, () => false);
    const see = () => ev(() => { const o = [], C = Anim._C; for (const e of NOVA.G.enemies) { const a = e.an; if (a && !e.dead && C.t - a.T < 0.2) o.push([a.key, a.on, a.t, a.w]); } return { o, t: C.t, G: NOVA.G.state, w: NOVA.G.wave }; });
    if (!(await calm())) fail(map + ': the parts are still baking after 30 s'); await p.waitForFunction(() => NOVA.G.enemies.filter(e => e.an && !e.dead && Anim._C.t - e.an.T < 0.2).length > 3, null, { timeout: 25000 }).catch(() => {}); const a = await see(); await p.waitForTimeout(400); const b = await see();
    if (a.o.length < 3) fail(map + ': only ' + a.o.length + ' hostiles in the picture'); if (!a.o.every(x => x[1])) fail(map + ': ' + a.o.filter(x => !x[1]).map(x => x[0]).join(', ') + ' without parts'); if (!(b.t > a.t)) fail(map + ': the clock of the poses stands still in a run'); const mv = b.o.filter(x => a.o.some(y => y[0] === x[0] && x[2] > y[2])).length; if (!mv) fail(map + ': nothing moves');
    await p.click('#pauseBtn'); await p.waitForFunction(() => NOVA.G.state === 'pause', null, { timeout: 4000 }); await p.waitForTimeout(250); const c = await see(); await p.waitForTimeout(500); const d = await see(); if (JSON.stringify(c) !== JSON.stringify(d)) fail(map + ': the hostiles go on moving in the pause');
    await ev((t) => { NOVA.theme.set(t); }, th ? '' : 'tarot'); await p.waitForTimeout(300); if (!(await calm())) fail(map + ': after another look in the pause the parts never bake'); await ev(() => { document.getElementById('resumeBtn').click(); }); await p.waitForFunction(() => NOVA.G.state === 'play', null, { timeout: 6000 }).catch(() => fail(map + ': the run does not go on')); await p.waitForTimeout(900);
    const e = await see(); if (!e.o.length || !e.o.some(x => x[1])) fail(map + ': after another look in the pause no hostile has its parts');
    // the wave before a boss lasts 20 s; its parts must be there after half of it, even on a busy machine
    const took = await ev(() => { const G = NOVA.G; G.enemies.length = 0; G.wave = 8; NOVA.advanceWave(); const t0 = performance.now(), K = NOVA.bossKeysFor(10); return new Promise(ok => { const look = () => { const miss = K.filter(k => !Sprites.rigReady(k)), t = (performance.now() - t0) / 1000; if (!miss.length || t > 10) ok({ t, miss, q: Sprites.stats().rigQueue }); else setTimeout(look, 50); }; look(); }); });
    if (took.miss.length) fail(`${map}: ten seconds into the wave before, ${took.miss.join(', ')} has no parts yet (${took.q} still to bake)`);
    await ev(() => { const G = NOVA.G; G.enemies.length = 0; NOVA.advanceWave(); }); const seen = await p.waitForFunction(() => { const e = NOVA.G.enemies.find(e => e.boss && !e.host && e.an); return e && e.an.on ? e.an.key : null; }, null, { timeout: 20000 }).then(h => h.jsonValue(), () => ''); if (!seen) fail(map + ': the boss of wave 10 is never drawn in parts'); say.push(`${map} ${a.o.length} moving, boss ${seen} ready after ${took.t.toFixed(1)} s`); await p.done(); }); return say.join(' | ');
};

T.crowd = async () => { const say = [];
  await three(MAPS, async (map) => { const p = await open(mk({ map })), r = await p.evaluate((map) => {
    const out = [], N = NOVA, G = FLY(map, 8), g = CV(412, 860), M = N.p5.MAPS.find(m => m.id === map), K = M.basics.concat(Object.keys(M.intro)), rg = Sprites.rigDraw, say = []; const BK = M.bosses[0].sprite, X15 = Anim._CAP.elite; Anim.only(K); BAKE([BK]); let used = 0, same = 0;
    const E = []; for (let i = 0; i < 160; i++) { const k = K[i % K.length], a = i * 2.39, d = 8 * Math.sqrt(i) + 30; E.push({ type: k, r: 16, x: Math.cos(a) * d, y: Math.sin(a) * d, hp: 5, maxHp: 5, spd: 50, hitFlash: 0, frozen: 0, elite: i % 40 === 0, dash: k === 'dasher', dashState: 'approach' }); }
    const boss = { type: BK, r: 50, x: 0, y: -200, hp: 5, maxHp: 5, spd: 30, hitFlash: 0, frozen: 0, boss: true, bp: { key: '', phase: 'idle', t: 0, teleT: 0.9 } }, NB = Sprites._RIGS[BK].Q.length;
    Sprites.rigDraw = function (c, R, m, th, al, mask) { if (!mask) used += R.Q.length; return rg.apply(Sprites, arguments); };
    for (const all of [false, true]) for (const lite of [false, true]) for (const level of [0, 1, 2]) {                       // (all: nothing but elites)
      const at = `${map}, level ${level}${lite ? ' with Reduced effects' : ''}${all ? ', elites only' : ''}`, cap = Anim._CAP.layers[level] * (lite ? 0.6 : 1); let most = 0, plain = 0, still = 0, moves = 0, flick = 0; const was = []; E.forEach((e, i) => { e.an = undefined; e.elite = all || i % 40 === 0; }); boss.an = undefined;
      for (let i = 0; i < 40; i++) { used = 0; Anim.begin(g, { t: 5 + i / 60, p: { x: 0, y: 0, r: 14 }, view: [-206, 206, -430, 430], slow: 1, level, lite, prn: false, state: 'play' });
        E.concat(boss).forEach((e, j) => { Anim.pose(e, e.type, e.x, e.y, e.boss ? 130 : 40, 0, 1); Anim.draw(g, 1); const on = e.an.on; if (e.boss) { if (!on) out.push(at + ': the boss stands still'); } else if (on) { if (e.elite) moves++; else plain = Math.max(plain, used); } else if (e.elite) still++; if (i > 3 && was[j] !== on) flick++; was[j] = on; }); most = Math.max(most, used - NB); }
      if (plain > cap * 1.12) out.push(`${at}: hostiles took ${plain} layers in a picture, the budget is ${Math.round(cap * 1.12)}`); if (most > cap * X15 * 1.12) out.push(`${at}: ${most} layers in a picture, with elites ${Math.round(cap * X15 * 1.12)} are allowed`);
      if (level > 1 ? moves : !all && still) out.push(at + (level > 1 ? ': an elite moves' : ': one of four elites stood still')); if (level < 2 && all && !moves) out.push(at + ': no elite moves'); if (flick) out.push(`${at}: ${flick} hostiles changed between moving and still`); if (!lite) say.push(most + (level === 2 && !all ? ' (elites only:' : level === 2 ? ')' : '')); }
    // the lowest level: all but bosses are painted exactly as before 3.3, white flash included, whatever the levels before it left behind
    const a = CV(120), b = CV(120), px = (g) => g.getImageData(0, 0, 120, 120).data; for (const k of K) for (const rot of [2.1, 0.7]) { const t = performance.now(); while (performance.now() - t < 16); Sprites.draw(b, k, 60, 60, 44, rot); }   // a turned picture is baked within 8 ms a picture, else the nearest one stands in: all of them now, each in its own time
    for (const e of E.slice(0, K.length * 2)) for (const [rot, u] of [[0, 1], [2.1, 1], [0.7, 1.4]]) {
      e.x += 9; e.y -= 4; for (const g of [a, b]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 120, 120); } Anim.begin(a, { t: 6 + rot, p: { x: 0, y: 0, r: 14 }, view: [-206, 206, -430, 430], slow: 1, level: 2, lite: false, prn: false, state: 'play' }); if (Anim.pose(e, e.type, 60, 60, 44, rot, u) !== rot) out.push(`${map}, the lowest level: ${e.type} is turned`);
      for (const g of [a, b]) if (u !== 1) { g.translate(60, 60); g.scale(u, u); g.translate(-60, -60); } Anim.draw(a, 0.8); Anim.mask(a, 0.4); b.globalAlpha = 0.8; Sprites.draw(b, e.type, 60, 60, 44, rot); b.globalAlpha = 1; Sprites.drawMask(b, e.type, 60, 60, 44, rot, 0.4); const p = px(a), q = px(b); let d = 0, n = 0; for (let i = 0; i < p.length; i++) { if (p[i] !== q[i]) d++; if (i % 4 === 3 && q[i]) n++; } if (d || !n) out.push(`${map}, the lowest level: ${e.type} differs from its one picture in ${d} values`); same++; }
    Sprites.rigDraw = rg; void G; return { out: Array.from(new Set(out)).slice(0, 12), say, same }; }, map); if (r.same < 30) fail(map + ': only ' + r.same + ' pictures compared'); r.out.forEach(fail); say.push(map + ' ' + r.say.join('/').replace(/\/ \(|:\/|\/\)/g, m => m[0] === ':' ? ': ' : m[1])); await p.done(); }); return 'most layers by level: ' + say.join(', ');
};

T.levels = async () => {
  const p = await open(mk({})), r = await p.evaluate(() => {
    const out = [], f = (m) => out.push(m), N = NOVA, G = FLY('frontier', 5), g = CV(8); let last = ''; const st = () => { const q = N.quality(); return q.anim + '/' + q.level; }, first = JSON.stringify([N.quality().particleCap, N.quality().renderScale, N.quality().touchCap, N.quality().fxDetail]);
    const feed = (ms, busy, sec) => { const way = []; let t = 0; for (let i = 0; i < sec * 1000 / ms; i++) { N.qualitySample(ms, busy); t += ms / 1000; const s = st(); if (s !== last) { way.push([s, Math.round(t)]); last = s; } const q = N.quality(); if (q.level === 0 && JSON.stringify([q.particleCap, q.renderScale, q.touchCap, q.fxDetail]) !== first) f('only the moving parts gave way, but something else changed too: ' + JSON.stringify(q)); } return way; };
    const is = (name, way, want) => { const s = way.map(w => w[0]).join(' '); if (s !== want) f(name + ': ' + (s || 'nothing') + ' instead of ' + (want || 'nothing') + ' (moving parts/quality)'); return s + (way.length ? ' in ' + way[way.length - 1][1] + ' s' : ''); };
    N.quality('auto'); last = st(); if (last !== '0/0') f('a device starts at ' + last); const say = [];
    is('60 pictures a second', feed(16.7, 6, 20), ''); say.push(is('a little too slow', feed(26, 22, 60), '1/0 2/0 2/1 2/2 2/3')); say.push(is('fast again', feed(16.7, 5, 400), '2/2 2/1 2/0 1/0 0/0'));
    N.quality('high'); N.quality('auto'); last = st(); is('far too slow', feed(60, 50, 60), '2/0 2/1 2/2 2/3');
    for (const [m, w] of [['high', '0/0'], ['medium', '1/1'], ['low', '2/3']]) { N.quality(m); last = st(); if (last !== w) f('the setting ' + m + ' gives ' + last + ' instead of ' + w); is('the setting ' + m + ' on a slow device', feed(60, 50, 20), ''); N.quality('auto'); if (st() !== '0/0') f('back from ' + m + ' to Auto: ' + st()); last = st(); }
    G.state = 'play'; for (const [m, w] of [['low', 2], ['medium', 1], ['high', 0]]) { N.quality(m); N.render(); if (Anim._C.level !== w) f('the setting ' + m + ' draws the hostiles at ' + Anim._C.level); } void g;
    N.quality('auto'); last = st(); for (let i = 0; i < 400 && N.quality().anim < 1; i++) N.qualitySample(26, 22); N.render(); if (st() !== '1/0' || Anim._C.level !== 1) f('Auto at ' + st() + ' draws the hostiles at ' + Anim._C.level); N.quality('high'); N.quality('auto');
    return { out: Array.from(new Set(out)).slice(0, 12), say }; }); r.out.forEach(fail); await p.done();
  const q = await open(mk({ settings: { gfx: 'low' } })), s = await q.evaluate(() => { const a = NOVA.quality(); return a.mode + ' ' + a.anim + '/' + a.level; }); if (s !== 'low 2/3') fail('a stored Low starts with ' + s);
  const w = await q.evaluate(() => {                 // at Low nothing is baked for hostiles that stay still; the parts of a boss are; in High all of them come, and stay for the way back
    const out = [], N = NOVA; FLY('frontier', 5); const K = N.p5.MAPS[0].basics.concat(Object.keys(N.p5.MAPS[0].intro)), n = () => K.filter(k => Sprites.rigReady(k)).length, B = N.bossKeysFor(10); N.render(); BAKE(); if (n()) out.push('at Low the parts of ' + n() + ' hostiles are baked');
    Anim.boss(B); BAKE(); if (!B.every(k => Sprites.rigReady(k))) out.push('at Low the boss has no parts'); N.quality('high'); N.render(); BAKE(); if (n() !== K.length) out.push('in High only ' + n() + ' of ' + K.length + ' hostiles have their parts'); N.quality('low'); N.render(); if (n() !== K.length || !B.every(k => Sprites.rigReady(k))) out.push('back at Low the parts are thrown away');
    N.quality('high'); FLY('veil', 5); N.quality('low'); N.render(); if (Sprites.stats().rigQueue > 40) out.push('at Low the hostiles go on baking: ' + Sprites.stats().rigQueue); return out; }); w.forEach(fail); await q.done();
  const l = await open(mk({})), c = await l.evaluate(() => { FLY('frontier', 5); for (let i = 0; i < 1200; i++) NOVA.qualitySample(33.3, 9); const a = NOVA.quality(); return a.anim + '/' + a.level; }); if (c !== '0/0') fail('a display of 30 pictures a second with time to spare gives up ' + c); await l.done(); return r.say.join(', ');
};

T.falls = async () => { const say = [];
  await three(MAPS, async (map) => { const p = await open(mk({ map })), r = await p.evaluate((map) => {
    const out = [], f = (m) => out.push(map + ': ' + m), N = NOVA, F = Anim._F, M = N.p5.MAPS.find(m => m.id === map), K = M.basics.concat(Object.keys(M.intro)); let G = FLY(map, 8), most = 0; Anim.only(K); BAKE(); STEP(2, true);
    const crowd = (n) => { G.enemies.length = 0; for (let i = 0; i < n; i++) { const o = N.spawnEnemy(8, K[i % K.length]) || G.enemies[G.enemies.length - 1], t = i * 2.39; o.x = G.player.x + Math.cos(t) * (40 + i * 2); o.y = G.player.y + Math.sin(t) * (40 + i * 2) * (map === 'line' ? 0.4 : 1); } return G.enemies.length; };
    const n = crowd(60); if (n < 40) f('only ' + n + ' hostiles could be placed'); N.render(); STEP(1, true); for (const e of G.enemies.slice()) N.killEnemy(e); most = F.length; if (!most) f('nothing is left of 60 fallen'); if (most > Anim._CAP.fallen[0]) f(most + ' wrecks at once'); const x = F.some(w => w.t0 > Anim._C.wt + 1e-6); if (x) f('a wreck from the future');
    STEP(75, true); if (F.length) f(F.length + ' wrecks are still there after 1.25 s'); crowd(20); N.render(); STEP(1, true); for (const e of G.enemies.slice()) N.killEnemy(e); if (!F.length) f('the second crowd leaves nothing'); G = FLY(map, 1); if (F.length) f('a new run begins with ' + F.length + ' wrecks of the last one');
    // a boss falls: it stays longer, and it goes
    G = FLY(map, 9); BAKE(); N.advanceWave(); const b = G.enemies.find(e => e.boss && !e.host); b.x = G.player.x; b.y = G.player.y - 150; if (b.segs) b.segs.forEach((s, i) => { s.x = b.x + i * 6; s.y = b.y + i * 9; }); BAKE(); N.render(); STEP(1, true); N.killEnemy(b); if (!F.some(w => w.big)) f('nothing is left of the boss'); let i = 0; while (F.length && i++ < 240) { G.state = 'play'; STEP(1, true); } if (F.length) f('the wreck of the boss never goes'); return { out, most, s: i / 60 }; }, map); r.out.forEach(fail); say.push(`${map} ${r.most} of 60, boss gone after ${r.s.toFixed(1)} s`); await p.done();
    const q = await open(mk({ map }), { calm: 1 }), c = await q.evaluate((map) => { const G = FLY(map, 8), N = NOVA; BAKE(); STEP(200, true); for (let i = 0; i < 40 && G.enemies.filter(e => e.an).length < 3; i++) STEP(30, true); let n = 0; for (const e of G.enemies.slice()) if (e.an) { N.killEnemy(e); n++; } return { lite: Anim._C.lite, n, f: Anim._F.length }; }, map); if (!c.lite) fail(map + ': Reduced effects is not on'); if (!c.n) fail(map + ': nobody fell with Reduced effects'); if (c.f) fail(map + ': ' + c.f + ' wrecks with Reduced effects'); await q.done(); }); return say.join(' | ');
};

T.memory = async () => { const say = [];
  await three(LOOKS, async (th) => { const p = await open(mk({ theme: th })), r = await p.evaluate((th) => {
    const out = [], M = NOVA.p5.MAPS, mb = () => Sprites.stats().rigMB, foes = {}, big = [0, '']; const parts = (d) => [d.sprite, d.seg, d.tail].filter(Boolean); Anim.boss([]);
    for (const m of M) { const K = m.basics.concat(Object.keys(m.intro)); if (m.id === 'veil') K.push('hatch'); Anim.only(K); BAKE(); foes[m.id] = mb(); if (foes[m.id] > (th ? 5 : 30)) out.push(`the hostiles of ${m.id} keep ${foes[m.id]} MB`); }
    Anim.only([]); const zero = mb(); if (zero > 0.1) out.push(zero + ' MB are left when no hostile is wanted');
    for (const m of M.slice(0, 2)) for (const d of m.bosses.concat(m.ultras)) { Anim.boss(parts(d)); BAKE(); const v = mb(); if (v > big[0]) { big[0] = v; big[1] = d.name; } if (v > (th ? 6 : 10)) out.push(`${d.name} keeps ${v} MB`); }
    const round = () => { for (const d of M[0].bosses.concat(M[1].bosses)) { Anim.boss(parts(d)); BAKE(); } return Sprites.stats().canvasMB; }; Anim.only(M[0].basics); const a = round(), b = round(); if (Math.abs(b - a) > 0.3) out.push(`a second round of bosses adds ${(b - a).toFixed(1)} MB`); Anim.boss([]); return { out, foes, big }; }, th);
    r.out.forEach(m => fail((th || 'original') + ': ' + m)); say.push(`${th || 'original'}: hostiles ${Object.values(r.foes).join(' / ')} MB, largest boss ${r.big[1]} ${r.big[0]} MB`); await p.done(); }); return say.join(' | ');
};

T.maps = async () => { const say = [];
  await three([['', 0], ['tarot', 0], ['comic', 1]], async ([th, calm]) => { const p = await open(mk({ theme: th, map: 'frontier', maps: { frontier: { w: 13, c: 0, open: 1 }, veil: { w: 0, c: 0, open: 1 } } }), { live: 1, calm }), name = (th || 'original') + (calm ? ' with Reduced effects' : '');
    await p.evaluate(() => document.getElementById('mapOpen').click()); if (!calm) await p.waitForFunction(() => Sprites.rigReady('grunt') && Sprites.stats().rigQueue === 0, null, { timeout: 30000 }).catch(() => fail(name + ': the parts never bake')); await p.waitForFunction(() => { const L = Array.from(document.querySelectorAll('#mapsList .mc-foe canvas')); return L.length && L.every(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) return true; return false; }); }, null, { timeout: 25000, polling: 300 }).catch(() => fail(name + ': not all pictures come')); await p.waitForTimeout(700);
    const snap = () => p.evaluate(() => Array.from(document.querySelectorAll('#mapsList .mc-foe canvas')).map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0, n = 0; for (let i = 0; i < d.length; i++) { h = (h * 31 + d[i]) | 0; if (i % 4 === 3 && d[i] > 20) n++; } return [c.dataset.k, c.dataset.met === '1', h, n]; }));
    const a = await snap(); await p.waitForTimeout(450); const b = await snap(); if (a.length < 9 || a.some(x => !x[3])) fail(name + ': ' + a.filter(x => !x[3]).map(x => x[0]).join(', ') + ' shows nothing'); const met = a.filter(x => x[1]).length; if (!met || met === a.length) fail(name + ': ' + met + ' of ' + a.length + ' are met, the test needs both');
    a.forEach((x, i) => { const moves = x[2] !== b[i][2]; if (moves && !x[1]) fail(name + ': ' + x[0] + ' moves, but the pilot never met it'); if (moves && calm) fail(name + ': ' + x[0] + ' moves'); if (!moves && x[1] && !calm) fail(name + ': ' + x[0] + ' stands still'); });
    const bosses = () => p.evaluate(() => Object.keys(BOSSES()).filter(k => Sprites._RIGS[k].want)); const on = await bosses(); if (calm && on.length) fail(name + ': the parts of ' + on.join(', ') + ' are baked for nothing'); if (!calm && !on.length) fail(name + ': no boss moves');
    await p.evaluate(() => { const s = document.getElementById('mapsSheet'); (s.querySelector('.close,[data-close],#mapsClose') || { click() { s.classList.add('hidden'); } }).click(); }); await p.waitForFunction(() => document.getElementById('mapsSheet').classList.contains('hidden'), null, { timeout: 5000 }).catch(() => fail(name + ': the sheet does not close')); await p.waitForTimeout(400); const off = await bosses(); if (off.length) fail(name + ': after the sheet is closed the parts of ' + off.join(', ') + ' are kept');
    const c = await snap(); await p.waitForTimeout(300); const d = await snap(); if (JSON.stringify(c) !== JSON.stringify(d)) fail(name + ': the pictures go on behind the closed sheet'); say.push(name + ' ' + met + ' of ' + a.length); await p.done(); }); return say.join(' | ');
};

(async () => {
  browser = await chromium.launch(); let red = 0;
  for (const k of only || Object.keys(T)) { if (!T[k]) { console.log('no part ' + k); red++; continue; } bad.length = 0; const t0 = Date.now(); let say = ''; try { say = await T[k]() || ''; } catch (e) { fail('stopped: ' + e.message.split('\n')[0]); } console.log((bad.length ? 'FAIL ' : 'PASS ') + k.padEnd(8) + ' ' + Math.round((Date.now() - t0) / 1000) + ' s' + (say ? ' · ' + say : '')); for (const m of Array.from(new Set(bad)).slice(0, 24)) console.log('     ' + m); if (bad.length) red++; }
  await browser.close(); console.log(red ? red + ' part(s) failed' : 'anim: all parts passed'); process.exit(red ? 1 : 0);
})();
