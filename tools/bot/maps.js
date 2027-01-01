// Releases 3.0 and 3.1: the maps.  node tools/bot/maps.js [--root DIR] [--file nova-survivor.html] [--only rules,foes,bosses,records,menu,line,linebosses]
// rules    every name in the map table exists; the Frontier is the game as it was; the weekly always flies the Frontier
// foes     each hostile of the Veil does what its call-out says, and its trait can be answered
// bosses   every attack of the Veil's bosses and finales is marked in time, and the balance bot, which reads the marks, avoids it
// records  unlock, records per map, first-clear reward once, coins, old / rolled-back / hostile saves
// menu     the map row and the Maps sheet with real taps
// line     the bonus map: its field on five screens, every squad and dive, loot, a turned phone, the way back to the other maps
// linebosses  every boss and finale of the bonus map is marked in time and can be avoided from the strip
// Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + path.join(path.resolve(args.root || path.join(__dirname, '..', '..')), args.file || 'index.html');
const D = new Date(), TODAY = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, guide: { n40: 1 }, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, skipV: 3, fs: { boss: 1, death: 1, hint: 1, dot: 0 } };
const mk = (o) => Object.assign(JSON.parse(JSON.stringify(SAVE)), o), bad = [], fail = (m) => bad.push(m);
let browser;
async function open(save, o) {                       // a tab on this save; the real-time loop is stopped, NOVA.step drives
  o = o || {}; const cx = await browser.newContext({ viewport: { width: o.w || 412, height: o.h || 915 }, hasTouch: !o.desktop }), page = await cx.newPage();
  page.on('pageerror', e => fail('page error: ' + e.message)); page.on('console', m => { if (m.type() === 'error') fail('console: ' + m.text()); });
  await page.addInitScript((s) => { try { if (!sessionStorage.kept) { localStorage.clear(); if (s) localStorage.setItem('nova_survivor_save_v2', s); sessionStorage.kept = 1; } } catch (_) {} }, save ? JSON.stringify(save) : null);
  if (o.bot) await page.addInitScript({ path: path.join(__dirname, 'bot-inpage.js') });
  await page.goto(url + (o.bot ? '#seed=' + o.bot : '')); await page.waitForFunction(() => window.NOVA && NOVA.p5 && !document.getElementById('splash'), null, { timeout: 20000 });
  if (!o.live) await page.evaluate(() => { window.requestAnimationFrame = () => 0;
    window.RESEED = (a) => { Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }; });   // the menu before a flight takes a different number of chances each time
  page.done = () => cx.close(); return page;
}
const FLY = () => {                                  // in the page: a run on the Veil with a pilot that does not shoot
  const N = NOVA, G = N.G; N.p5.force('veil'); G.state = 'menu'; document.getElementById('playBtn').click(); const P = G.player; P.maxHp = P.hp = 1e9; P.damageMult = 1e-6; P.weapons.length = 0; P.regen = 0; P.shield = 0;
  window.CLR = () => { G.enemies.length = 0; G.ebullets.length = 0; G.hazards.length = 0; G.gems.length = 0; G.coins.length = 0; G.threat = -1e9; G.waveT = 0; G.state = 'play'; P.x = P.y = 0; P.hp = 1e9; P.invuln = 0; };
  window.RUN = (s, f) => { for (let i = 0; i < Math.round(s * 60); i++) { G.threat = -1e9; G.waveT = 0; P.hp = 1e9; const h = P.hp; N.step(1 / 60, 1); if (f && f(i / 60, h - P.hp) === false) break; } };
};

// The hits of a pilot who reads the marks. One flight has five or six attacks of a kind: one that hits in four of ten hits in four of six now and then.
// So a flight over the limit is only a reason to look closer: seven more with other seeds decide, all eight counted together, and the share may lie
// above a half by no more than chance does (one-sided 5 %).
const judge = async (r, fly) => {
  const over = r.seq.filter(k => (r.hit[k] || 0) / (r.n[k] || 1) > 0.5); if (!over.length) return '';
  for (let q = 1; q < 8; q++) { const x = await fly(q); r.bad.push(...x.bad); for (const k of r.seq) { r.n[k] = (r.n[k] || 0) + (x.n[k] || 0); r.hit[k] = (r.hit[k] || 0) + (x.hit[k] || 0); if (x.warn[k] < r.warn[k]) r.warn[k] = x.warn[k]; } }
  for (const k of r.seq) if (r.hit[k] / r.n[k] > 0.5 + 0.82 / Math.sqrt(r.n[k])) fail(`${r.name}: ${k} hits a pilot who reads its marks in ${r.hit[k]} of ${r.n[k]} attacks (eight flights)`);
  return ' (eight flights)';
};

const T = {};
T.rules = async () => {
  const p = await open(mk({ map: 'veil', maps: { veil: { w: 30, c: 1, t: 900, e: 0, open: 5, nu: 0 } }, exp: { clears: 2 }, lifeStats: { runs: 9, bestWave: 41 } }));
  const r = await p.evaluate(() => {
    const N = NOVA, out = [], has = (k) => !!Sprites._DEFS[k], M = N.p5.MAPS, F = M[0], V = M[1], f = (m) => out.push(m), G = N.G;
    const E_INTRO = { tank: [4, 2.0, 0.40, 14], dasher: [6, 2.0, 0.45, 15], shooter: [8, 2.0, 0.38, 13], splitter: [12, 2.0, 0.36, 12], bomber: [15, 2.0, 0.40, 12], healer: [18, 1.5, 0.25, 8], brute: [22, 1.2, 0.20, 6] };
    if (JSON.stringify(F.intro) !== JSON.stringify(E_INTRO) || F.intro !== N.ENEMY_INTRO) f('the Frontier has other hostiles');
    if (F.basics.join() !== 'grunt,swarm' || F.basicK !== 1 || F.coinK !== 1 || F.introR5 || F.escort !== 'brute') f('the Frontier has other numbers');
    if (F.ultras !== N.ULTRA_BOSSES || F.combos !== N.ULTRA_COMBOS) f('the Frontier has other finales');
    for (const m of M) {
      const names = m.basics.concat(Object.keys(m.intro), [m.escort]);
      for (const t of names) { const d = N.E_DEF[t]; if (!d || !(d.hp > 0 && d.r > 0 && d.spd > 0 && d.dmg > 0) || !(N.THREAT[t] > 0) || !/^#[0-9a-f]{6}$/i.test(d.color)) f(m.id + ': ' + t + ' is not complete'); if (!has(t)) f(m.id + ': no sprite ' + t); }
      const at = Object.keys(m.intro).map(t => m.intro[t][0]); if (new Set(at).size !== at.length) f(m.id + ': two hostiles start in one wave');
      for (const L of [m.intro, m.introR5 || {}]) for (const t in L) { const w = Array.isArray(L[t]) ? L[t][0] : L[t]; if (N.isBossWave(w) || N.isBreather(w)) f(m.id + ': ' + t + ' starts in wave ' + w); }
      for (const b of m.bosses.concat(m.ultras)) for (const k of [b.sprite, b.seg, b.tail]) if (k && !has(k)) f(m.id + ': no sprite ' + k);
      if (m.sectors.length !== 6 || new Set(m.sectors).size !== 6) f(m.id + ': sectors'); if (m.ultras.length !== (m === F ? 4 : m === V ? 3 : 7) || m.bosses.length < 5) f(m.id + ': ' + m.bosses.length + ' bosses, ' + m.ultras.length + ' finales');
      if (!/^#[0-9a-f]{6}$/i.test(m.accent)) f(m.id + ': accent');
    }
    for (const b of V.bosses) if (!N.p5.ATK[b.key] || !(b.tele >= 0.9)) f('attack ' + b.key + ' has no warning'); for (const u of V.ultras) for (const k of u.seq) if (!N.p5.ATK[k]) f('no attack ' + k);
    { const X = M[2], all = new Set(F.basics.concat(Object.keys(F.intro), V.basics, Object.keys(V.intro))), own = new Set(X.basics.concat(Object.keys(X.intro))); for (const t of all) if (!own.has(t)) f('Last Line has no ' + t); if (M.length !== 3 || X.id !== 'line' || X.mode !== 'line') f('the bonus map is not the third');
      for (const b of X.bosses.concat(X.ultras)) for (const k of b.seq || [b.key]) if (!N.p5.LINE[k]) f('Last Line has no attack ' + k); for (const b of F.bosses.concat(V.bosses, F.ultras, V.ultras)) if (!X.bosses.concat(X.ultras).some(q => q.name === b.name)) f('Last Line has no ' + b.name); for (const t of own) if (!X.info[t] && t !== 'grunt') f('no call-out for ' + t + ' on Last Line'); }
    // the weekly flies the Frontier, whatever is chosen; the choice itself stays
    if (N.save.map !== 'veil') f('the chosen map was not kept: ' + N.save.map);
    N.p4.weekly.start(N.p4.weekly.week(new Date()).id); if (N.p5.run() !== 'frontier') f('the weekly flies ' + N.p5.run()); N.finalizeRun(); G.state = 'menu';
    document.getElementById('playBtn').click(); if (N.p5.run() !== 'veil') f('PLAY after a weekly flies ' + N.p5.run());
    const seen = {}; for (let w = 1; w <= 40; w++) for (let i = 0; i < 400; i++) seen[N.enemyTypeFor(w)] = 1; for (const t in seen) if (!V.basics.includes(t) && !V.intro[t]) f('the Veil spawns ' + t);
    if (Object.keys(seen).length !== 10) f('the Veil spawns ' + Object.keys(seen).length + ' kinds');
    return out; });
  r.forEach(fail); await p.done(); return 'the table is complete, the Frontier as it was, the weekly flies it';
};

T.foes = async () => {
  const p = await open(mk({})); await p.evaluate(FLY);
  const r = await p.evaluate(() => {
    const N = NOVA, G = N.G, P = G.player, V = N.p5.VL, o = {}, near = (a, b, k) => Math.abs(a - b) <= k, one = (t, x, y) => { CLR(); const e = N.spawnEnemy(20, t); e.x = x; e.y = y || 0; e.inb = 0; e.frozen = 0; e.affix = null; return e; }, sp = (e, q) => { const v = Math.hypot(e.x - q[0], e.y - q[1]) * 60; q[0] = e.x; q[1] = e.y; return v; };
    let e, q, mn, mx, bad = [];
    const f = (m) => bad.push(m);
    e = one('drifter', 400); q = [e.x, e.y]; mn = 1e9; mx = 0; RUN(5, (t) => { const v = sp(e, q); if (t > 0.1) { mn = Math.min(mn, v); mx = Math.max(mx, v); } }); o.drifter = [Math.round(mn), Math.round(mx)]; if (!(mx > mn * 3)) f('the drifter does not pulse');
    CLR(); N.p5.school(20, 'needle', 5, false); o.needle = G.enemies.length; if (G.enemies.length !== 5) f('a school of ' + G.enemies.length);
    { const S = G.enemies.slice(), c = () => [S.reduce((a, e) => a + e.x, 0) / 5, S.reduce((a, e) => a + e.y, 0) / 5]; let wide = 0; RUN(1.5, () => { const k = c(); for (const e of S) wide = Math.max(wide, Math.hypot(e.x - k[0], e.y - k[1])); }); if (wide > 150) f('the school breaks up (' + Math.round(wide) + ' px)'); }
    e = one('urchin', 200); N.killEnemy(e); RUN(0.05); o.urchin = G.ebullets.length; if (G.ebullets.length !== V.spines.n) f('an urchin leaves ' + G.ebullets.length + ' spines');
    { const x = 200; let far = 0; RUN(4, () => { for (const b of G.ebullets) far = Math.max(far, Math.hypot(b.x - x, b.y)); }); o.spines = Math.round(far); if (far > 200) f('spines fly ' + Math.round(far) + ' px: no safe distance to finish it'); if (G.ebullets.length) f('spines stay'); }
    e = one('manta', 300, 60); q = [e.x, e.y]; { let wind = 0, first = null, vm = 0, hits = 0; RUN(14, (t) => { const v = sp(e, q); if (e.ms === 2) wind += 1 / 60; if (e.ms === 3) { if (first == null) first = wind; vm = Math.max(vm, v); } }); o.manta = [+(first || 0).toFixed(2), Math.round(vm)]; if (!(first >= 0.5)) f('the manta sweeps after a warning of ' + first + ' s'); if (!near(vm, V.manta.sp, 40)) f('the manta sweeps at ' + Math.round(vm)); void hits; }
    e = one('spitter', 700); { let acid = 0, still = 0; RUN(16, () => { acid = Math.max(acid, G.hazards.length); }); q = [e.x, e.y]; still = Math.hypot(e.x, e.y); RUN(1); o.spitter = [Math.round(still), acid]; if (!e.anch || !near(still, V.spit.hold, 20)) f('the spitter anchors at ' + Math.round(still)); if (!acid) f('the spitter does not spit'); if (Math.hypot(e.x - q[0], e.y - q[1]) > 1) f('an anchored spitter moves'); }
    { let hit = 0, n = 0, on = false; for (const moving of [false, true]) { CLR(); e = one('spitter', 300); hit = 0; n = 0; RUN(20, (t, h) => { if (h > 1) hit++; if (G.hazards.length && !on) n++; on = G.hazards.length > 0; if (moving) { P.x += 3; if (Math.abs(P.x) > 260) P.x = -260; P.invuln = 0; } }); o['acid' + (moving ? 'Moving' : 'Still')] = [hit, n]; if (!moving && !hit) f('acid never hits a pilot who stands still'); } }
    e = one('eel', 260); { let hurt = 0; RUN(9, (t, h) => { hurt += h; }); o.eel = [e.tr ? e.tr.length / 3 : 0, Math.round(hurt)]; if (!e.tr || e.tr.length < 9) f('the eel leaves no wake'); }
    e = one('shellback', 200); RUN(1); { const a0 = Math.atan2(-e.y, -e.x); const hit = (from) => { const h = e.hp = e.maxHp = 1e6; P.x = e.x + Math.cos(from) * 150; P.y = e.y + Math.sin(from) * 150; N.dealDamage(e, 1000, 0, 0, false); return h - e.hp; }; e.hd = a0; const front = hit(a0), side = hit(a0 + 1.4), back = hit(a0 + Math.PI); o.shellback = [Math.round(front), Math.round(side), Math.round(back)]; if (!near(front / back, V.shell.k, 0.02) || !near(side, back, 1)) f('the shell lets through ' + [front, side, back].map(Math.round)); }
    e = one('nautilus', 320); { let most = 0; RUN(26, () => { let n = 0; for (const x of G.enemies) if (x.mum === e) n++; most = Math.max(most, n); }); o.nautilus = most; if (most < 4 || most > V.brood.max) f('a nautilus keeps ' + most + ' young'); const y = G.enemies.find(x => x.mum === e), g = G.gems.length, c = G.coins.length; if (y) { N.killEnemy(y); if (G.gems.length !== g || G.coins.length !== c) f('young drop loot'); } }
    e = one('grasper', 230); { let pulled = 0, far = 0; RUN(9, () => { const d = Math.hypot(P.x - e.x, P.y - e.y); if (e.gs === 2) { pulled = Math.hypot(P.x, P.y); far = Math.max(far, d); } }); o.grasper = [Math.round(pulled), Math.round(far)]; if (!(pulled > 20)) f('the grasper does not pull'); if (far > V.grasp.out + 5) f('it pulls from ' + Math.round(far) + ' px'); }
    { CLR(); for (let i = 0; i < 6; i++) { const g = N.spawnEnemy(20, 'grasper'); g.x = 220 * Math.cos(i); g.y = 220 * Math.sin(i); g.inb = 0; } let most = 0; RUN(8, () => { let n = 0; for (const x of G.enemies) if (x.gs) n++; most = Math.max(most, n); }); if (most > V.grasp.max) f(most + ' graspers hold at once'); }
    e = one('angler', 520); { let vis = 0, lit = false, wind = 0, dash = 0; q = [e.x, e.y]; RUN(22, () => { const d = Math.hypot(e.x - P.x, e.y - P.y), v = sp(e, q); if (d > 300 && !e.ms) vis = Math.max(vis, e.vis || 0); if (e.ms === 1 && !dash) wind += 1 / 60; if (e.ms === 2) dash = Math.max(dash, v); if (d < 200) lit = lit || e.vis > 0.9; }); o.angler = [+vis.toFixed(2), +wind.toFixed(2), Math.round(dash)]; if (vis > 0.05) f('the angler is seen from afar'); if (!lit) f('the angler is not seen up close'); if (!(wind >= 0.45)) f('the angler lunges after ' + wind); if (!near(dash, V.lure.sp, 40)) f('the angler lunges at ' + Math.round(dash)); }
    // a freeze stops every trait
    for (const t of N.p5.MAPS[1].basics.concat(Object.keys(N.p5.MAPS[1].intro))) { e = one(t, 150, 90); RUN(0.5); e.frozen = 5; const x = e.x, y = e.y, d = P.x; G.hazards.length = 0; RUN(1.5); if (Math.hypot(e.x - x, e.y - y) > 6) f(t + ' swims while frozen (' + Math.round(Math.hypot(e.x - x, e.y - y)) + ' px)'); void d; }
    if (!G.enemies.every(x => isFinite(x.x + x.y + x.hp))) f('NaN');
    return { o, bad }; });
  r.bad.forEach(fail); await p.done(); return JSON.stringify(r.o);
};

T.bosses = async () => {                             // 0-5 sector bosses, 6-8 finales; the bot reads the marks and steers, without weapons
  const say = [], ids = [0, 1, 2, 3, 4, 5, 6, 7, 8], fly = async (i, q) => {
    const seed = 11 + i + q * 1000, p = await open(mk({}), { bot: seed }); await p.evaluate(FLY);
    const r = await p.evaluate(([i, seed]) => { RESEED(seed);
      const N = NOVA, G = N.G, P = G.player, B = window.__BOT, bad = [], n = {}, hit = {}, warn = {}; P.maxHp = P.hp = 200; P.damageMult = 1e-6;
      const w = i < 6 ? [10, 20, 30, 50, 60, 70][i] : 40; G.wave = w - 1; G.bestWave = w - 1; G.runSeed = i >= 6 ? i - 6 : 0; G.enemies.length = 0; G.threat = -1e9; G.waveT = 0; N.advanceWave(); G.enemies = G.enemies.filter(x => x.boss); G.threat = -1e9;
      const e = G.enemies.find(x => x.boss && !x.host), name = e.bossName || e.name; B.S.policy = 4; let last = '', t0 = 0, contact = 0, most = 0, key = '';
      for (let k = 0; k < 60 * 75; k++) {
        G.threat = -1e9; G.waveT = Math.min(G.waveT, 5); P.hp = 200; P.invuln = Math.min(P.invuln, 0.4); for (let j = G.enemies.length; j--;) { const o = G.enemies[j]; if (!o.boss && (!o.mum || (o._age = (o._age || 0) + 1) > 90)) G.enemies.splice(j, 1); }   // hatchlings live 1.5 s: a pilot with weapons shoots them
        { const dx = P.x - e.x, dy = P.y - e.y, d = Math.hypot(dx, dy) || 1; if (d > 480 && e.bp.phase === 'idle' && !G.ebullets.length && !G.hazards.length) { P.x = e.x + dx / d * 330; P.y = e.y + dy / d * 330; } }   // back into the fight: a pilot without weapons only runs
        if (k % 6 === 0) B.decide2(); const b = e.bp, ph = b.phase + b.key + (b.phase === 'act' ? '' : b.i || 0), g = N.step(1 / 60, 1); void g;
        if (b.phase === 'act' && last !== 'act') { n[b.key] = (n[b.key] || 0) + 1; key = b.key; } if (b.phase === 'tele' && last !== 'tele') warn[b.key] = Math.min(warn[b.key] || 9, b.teleT); last = b.phase; void ph;
        if (P.hp < 200) { const H = N.p5.hit(), lost = 200 - P.hp; if (H.k === 'contact') { if (H.src && (H.src.host || H.src) === e) contact += lost; } else hit[key] = (hit[key] || 0) + 1; }
        most = Math.max(most, G.ebullets.length); if (!isFinite(e.x + e.y + P.x + P.y)) { bad.push(name + ': NaN'); break; } if (G.state !== 'play') { if (G.state === 'levelup') { G.state = 'play'; } else { bad.push(name + ': the run is ' + G.state); break; } }
      }
      return { name, bad, n, hit, warn, contact: Math.round(contact), most, segs: e.segs ? e.segs.length : 0, seq: b_seq(e) }; function b_seq(x) { return x.bp.seq || [x.bp.key]; } }, [i, seed]); await p.done(); return r; };
  await Promise.all([0, 1, 2].map(async () => { while (ids.length) { const i = ids.shift(), r = await fly(i, 0), more = await judge(r, (q) => fly(i, q));
    r.bad.forEach(fail); for (const k of r.seq) { if (!r.n[k]) fail(`${r.name}: never used ${k}`); if (!(r.warn[k] >= 0.9)) fail(`${r.name}: ${k} is marked for ${r.warn[k]} s only`); }
    say.push([i, `${r.name}: ` + r.seq.map(k => `${k} ${r.hit[k] || 0}/${r.n[k] || 0}`).join(', ') + `${more} · contact ${r.contact} hp · shots ${r.most}`]); } }));
  return 'hits / attacks — ' + say.sort((a, b) => a[0] - b[0]).map(x => x[1]).join(' | ');
};

T.records = async () => {
  const boss = (p, w) => p.evaluate((w) => { const N = NOVA, G = N.G; G.state = 'menu'; document.getElementById('playBtn').click(); const P = G.player; P.maxHp = P.hp = 1e9; G.wave = w - 1; G.bestWave = w - 1; G.enemies.length = 0; G.waveT = 0; G.time = 800; N.advanceWave(); for (let i = 0; i < 90; i++) N.step(1 / 60, 1);
    for (let k = 0; k < 40 && G.bossesAlive > 0; k++) { for (const e of G.enemies.slice()) if (e.boss && !e.host) { e.hp = 1; N.dealDamage(e, 1e9, 0, 0, false); } N.step(1 / 60, 3); } N.step(1 / 60, 30); return { st: G.state, map: N.p5.run(), open: N.p5.isOpen('veil') }; }, w);
  // a new pilot: the Veil is closed; the Frontier's wave-20 boss opens it
  let p = await open(mk({})), r = await p.evaluate(() => [NOVA.p5.isOpen('veil'), NOVA.p5.set('veil'), NOVA.p5.sel()]);
  if (r[0] || r[1] || r[2] !== 'frontier') fail('a new pilot has the Veil: ' + r);
  r = await boss(p, 10); if (r.open) fail('the wave-10 boss opened the Veil');
  await p.evaluate(() => { NOVA.finalizeRun(); }); r = await boss(p, 20); if (!r.open || r.map !== 'frontier') fail('after the wave-20 boss ' + JSON.stringify(r));
  r = await p.evaluate(() => { const N = NOVA; N.finalizeRun(); N.G.state = 'menu'; const a = [N.p5.set('veil'), N.p5.sel(), N.save.maps.veil.nu, N.save.maps.frontier.w]; document.getElementById('playBtn').click(); a.push(N.p5.run(), N.G.player.coinMult); return a; });
  if (r[0] !== true || r[1] !== 'veil' || r[2] !== 0 || !(r[3] >= 20) || r[4] !== 'veil') fail('choosing the Veil: ' + r); const cv = r[5];
  r = await p.evaluate(() => { const N = NOVA; N.G.state = 'menu'; N.p5.set('frontier'); document.getElementById('playBtn').click(); return N.G.player.coinMult; }); if (Math.abs(cv / r - 1.15) > 1e-9) fail('coins on the Veil ×' + cv / r);
  // a clear on the Veil: its record, the reward once, the totals
  const clear = async () => { await p.evaluate(() => { const N = NOVA; if (N.G.player && !N.G.finalized) N.finalizeRun(); document.querySelectorAll('.screen,.overlay').forEach(x => x.classList.add('hidden')); N.G.state = 'menu'; N.p5.set('veil'); }); const k0 = await p.evaluate(() => [NOVA.save.crateKeys, NOVA.save.exp.clears, NOVA.save.maps.veil.c, NOVA.save.maps.frontier.c]); const v = await boss(p, 40); if (v.st !== 'victory' || v.map !== 'veil') fail('the finale ended in ' + JSON.stringify(v));
    const k1 = await p.evaluate(() => { const N = NOVA, h = document.getElementById('waveBanner').textContent + (document.getElementById('victory') || {}).textContent; N.expeditionExtract(); N.finalizeRun(); const o = [N.save.crateKeys, N.save.exp.clears, N.save.maps.veil.c, N.save.maps.frontier.c, N.save.maps.veil.t > 0, /VEIL/i.test(h)]; const l = N.runLog(); o.push(l[l.length - 1].map); return o; }); return [k0, k1]; };
  let [a, b] = await clear(); if (b[1] !== a[1] + 1 || b[2] !== 1 || b[3] !== a[3] || !b[4] || !b[5] || b[6] !== 'veil') fail('first clear of the Veil ' + JSON.stringify([a, b])); const first = b[0] - a[0];
  [a, b] = await clear(); if (b[2] !== 2) fail('second clear ' + JSON.stringify([a, b])); if (first - (b[0] - a[0]) < 3) fail(`Crate Keys of the first clear ${first}, of the second ${b[0] - a[0]}`);
  const kept = await p.evaluate(() => { NOVA.persist(); return JSON.parse(localStorage.getItem('nova_survivor_save_v2')); }); await p.done();
  // the save comes back as it was; an older version that adds clears to it (a rollback) loses nothing
  p = await open(kept); r = await p.evaluate(() => [NOVA.save.map, JSON.stringify(NOVA.save.maps)]); if (r[0] !== 'veil' || r[1] !== JSON.stringify(kept.maps)) fail('after a restart ' + r); await p.done();
  const back = JSON.parse(JSON.stringify(kept)); back.exp.clears += 2; back.exp.bestTime = 700; back.lifeStats.bestWave = 47; back.exp.endlessBest = 47;
  p = await open(back); r = await p.evaluate(() => NOVA.save.maps); if (r.frontier.c !== kept.maps.frontier.c + 2 || r.veil.c !== 2 || r.frontier.w !== 47 || r.frontier.t !== 700 || r.frontier.e !== 47) fail('after a rollback ' + JSON.stringify(r)); await p.done();
  // saves from 2.5: a clear or a best wave above 20 opens the Veil; the old records are the Frontier's
  await Promise.all([['new', null, 0], ['wave 20', mk({ lifeStats: { runs: 5, bestWave: 20 } }), 0], ['wave 21', mk({ lifeStats: { runs: 5, bestWave: 21 } }), 1], ['cleared', mk({ exp: { clears: 3, bestTime: 812, endlessBest: 52, firstClear: 5 }, lifeStats: { runs: 50, bestWave: 52 } }), 1]].map(async ([n, s, want]) => {
    const p = await open(s), r = await p.evaluate(() => { const a = JSON.stringify([NOVA.save.map, NOVA.save.maps]); NOVA.p5.norm(); return { m: NOVA.save.maps, same: a === JSON.stringify([NOVA.save.map, NOVA.save.maps]), open: NOVA.p5.isOpen('veil'), sel: NOVA.p5.sel() }; });
    if (r.open !== !!want || !r.same || r.sel !== 'frontier' || (want && r.m.veil.nu !== 1)) fail(n + ': ' + JSON.stringify(r)); if (n === 'cleared' && (r.m.frontier.c !== 3 || r.m.frontier.t !== 812 || r.m.frontier.e !== 52 || r.m.frontier.w !== 52 || r.m.veil.c)) fail(n + ': ' + JSON.stringify(r.m)); await p.done(); }));
  // the bonus map: closed until the Veil's wave-10 boss is down, open for a save that has already beaten it
  p = await open(mk({ map: 'veil', maps: { veil: { w: 9, c: 0, t: 0, e: 0, open: 5, nu: 0 } }, exp: { clears: 1 }, lifeStats: { runs: 9, bestWave: 41 } })); r = await p.evaluate(() => [NOVA.p5.isOpen('line'), NOVA.p5.set('line'), NOVA.p5.sel()]); if (r[0] || r[1] || r[2] !== 'veil') fail('Last Line is open too early: ' + r);
  await boss(p, 10); r = await p.evaluate(() => { const o = [NOVA.p5.run(), NOVA.p5.isOpen('line'), NOVA.save.maps.line.nu]; NOVA.finalizeRun(); NOVA.G.state = 'menu'; o.push(NOVA.p5.set('line'), NOVA.p5.sel()); document.getElementById('playBtn').click(); o.push(NOVA.p5.run(), NOVA.G.player.coinMult); return o; }); if (r[0] !== 'veil' || !r[1] || r[2] !== 1 || r[3] !== true || r[4] !== 'line' || r[5] !== 'line') fail('after the wave-10 boss of the Veil ' + r); await p.done();
  await Promise.all([[{ w: 10, c: 0 }, 0], [{ w: 11, c: 0 }, 1], [{ w: 40, c: 1 }, 1]].map(async ([v, want]) => { const p = await open(mk({ maps: { veil: Object.assign({ t: 0, e: 0, open: 5, nu: 0 }, v) }, exp: { clears: 1 }, lifeStats: { runs: 9, bestWave: 41 } })), o = await p.evaluate(() => [NOVA.p5.isOpen('line'), NOVA.save.maps.line.nu]); if (!!o[0] !== !!want || (want && o[1] !== 1)) fail(`Veil wave ${v.w}, ${v.c} clears: Last Line ${o}`); await p.done(); }));
  // hostile values: nothing breaks, nothing opens, nothing is printed as markup
  await Promise.all([[], 'x', 7, null, { veil: 5 }, { veil: { w: '<img src=x>', c: -4, t: 1e999, e: {}, open: 'yes', nu: 'x' }, frontier: [] }, { veil: { c: 1e308 } }].map(async (v) => {
    const p = await open(Object.assign(mk({ map: '<b>x</b>' }), { maps: v })), r = await p.evaluate(() => { NOVA.p5.show(); return [NOVA.p5.isOpen('veil'), NOVA.p5.sel(), typeof NOVA.save.maps.veil.w, document.querySelectorAll('#mapsSheet img, #mapSelect img').length, /NaN|undefined|Infinity|\[object/.test(document.getElementById('mapsSheet').textContent + document.getElementById('mapSelect').textContent), NOVA.p5.isOpen('line')]; });
    if (r[0] || r[1] !== 'frontier' || r[2] !== 'number' || r[3] || r[4] || r[5] !== !!(v && v.veil && v.veil.c > 0)) fail('hostile maps ' + JSON.stringify(v) + ' → ' + r); await p.done(); }));
  return 'unlock, records, one reward per map, ×1.15 coins, restart, rollback, 4 older saves, 7 hostile values';
};

T.menu = async () => {
  await Promise.all([[390, 844], [360, 640], [640, 360], [1280, 800, 1]].map(async ([w, h, desktop]) => {
    const at = `${w}×${h} `, p = await open(mk({ exp: { clears: 1, bestTime: 812, firstClear: 5 }, lifeStats: { runs: 9, bestWave: 44 } }), { w, h, desktop, live: 1 }), tap = (s) => (desktop ? p.click(s) : p.tap(s)), st = () => p.evaluate(() => ({ sel: NOVA.p5.sel(), name: document.getElementById('mapName').textContent, sub: document.getElementById('mapSub').textContent, prev: document.getElementById('mapPrev').disabled, next: document.getElementById('mapNext').disabled, sheet: !document.getElementById('mapsSheet').classList.contains('hidden') }));
    await p.waitForTimeout(250); let s = await st(); if (s.sel !== 'frontier' || !/Frontier/i.test(s.name) || !/NEW MAP/.test(s.name) || !s.prev || s.next) fail(at + 'row ' + JSON.stringify(s));
    await tap('#mapNext'); s = await st(); if (s.sel !== 'veil' || /NEW MAP/.test(s.name) || !/15%/.test(s.sub) || s.next) fail(at + 'after → ' + JSON.stringify(s));
    await tap('#mapOpen'); await p.waitForTimeout(350); s = await st(); if (!s.sheet) fail(at + 'the sheet does not open');
    const box = await p.evaluate(() => { const L = document.getElementById('mapsList'), S = document.querySelector('#mapsSheet'), W = innerWidth, o = []; for (const e of S.querySelectorAll('button,b,small,i,span')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -0.5 || r.right > W + 0.5)) o.push(e.className || e.tagName); if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.clientWidth) o.push('cut: ' + e.textContent.slice(0, 30)); } void L; return o; }); if (box.length) fail(at + 'sheet: ' + box.slice(0, 4).join(', '));
    await tap('#mapsSheet [data-map="frontier"] .mc-art'); s = await st(); if (s.sel !== 'frontier') fail(at + 'a tap on the card chose ' + s.sel);
    await tap('#mapsSheet .btn.primary, #mapsSheet [data-close]'); await p.waitForTimeout(250); s = await st(); if (s.sheet) fail(at + 'the sheet stays open');
    await p.done();
  }));
  const p = await open(mk({ fs: { boss: 1, death: 1, hint: 1, dot: 0 }, lifeStats: { runs: 3, bestWave: 12 } }), { live: 1 }); await p.waitForTimeout(250);
  let s = await p.evaluate(() => [document.getElementById('mapSelect').classList.contains('hidden'), document.getElementById('mapSub').textContent]); if (s[0] || !/wave 20/.test(s[1])) fail('closed Veil: row ' + s);
  await p.tap('#mapNext'); await p.waitForTimeout(300); s = await p.evaluate(() => [NOVA.p5.sel(), !document.getElementById('mapsSheet').classList.contains('hidden')]); if (s[0] !== 'frontier' || !s[1]) fail('→ to a closed map ' + s);
  await p.tap('#mapsSheet [data-map="veil"] .mc-art'); s = await p.evaluate(() => [NOVA.p5.sel(), document.getElementById('toast').textContent]); if (s[0] !== 'frontier' || !/wave 20/.test(s[1])) fail('a tap on a closed map ' + s); await p.done();
  const q = await open(null, { live: 1 }); if (!await q.evaluate(() => document.getElementById('mapSelect').classList.contains('hidden'))) fail('a new pilot sees the map row'); await q.done();
  return 'row and sheet with real taps on 4 screens, a closed map, a new pilot';
};

const LSAVE = () => mk({ map: 'line', maps: { veil: { w: 30, c: 1, t: 900, e: 0, open: 5, nu: 0 }, line: { w: 0, c: 0, t: 0, e: 0, open: 5, nu: 0 } }, exp: { clears: 2 }, lifeStats: { runs: 9, bestWave: 41 } });
T.line = async () => {                               // the bonus map: the field on five screens, every squad and dive, loot, a turned phone, the way back
  await Promise.all([[390, 844], [360, 640], [640, 360], [1280, 800, 1], [1920, 1080, 1]].map(async ([w, h, desktop]) => {
    const p = await open(LSAVE(), { w, h, desktop }), at = `${w}×${h}: `;
    const r = await p.evaluate(() => {
      const N = NOVA, G = N.G, out = [], f = (m) => out.push(m), L = N.p5.LN, Q = N.p5.LNQ; document.getElementById('playBtn').click(); if (N.p5.run() !== 'line' || !N.p5.on()) f('PLAY flies ' + N.p5.run());
      const P = G.player, run = (s, g) => { for (let i = 0; i < s * 60; i++) { P.hp = P.maxHp = 1e9; G.waveT = 0; N.step(1 / 60, 1); if (G.state === 'levelup' || G.state === 'cache') G.state = 'play'; if (g) g(i / 60); } }; run(0.1);
      if (Math.abs(L.V * L.Z - innerWidth) > 2 || Math.abs(L.H * L.Z - innerHeight) > 2 || L.W > L.V + 1 || Math.abs(G.zoom - L.Z) > 1e-6) f('the field is not the screen ' + [L.V, L.H, L.W, L.Z, G.zoom]);
      const top = L.low - (L.rows - 1) * Q.cell, bar = document.querySelector('#hud .hud-top').getBoundingClientRect().bottom; if (L.cols < 7 || L.rows < 3 || (top + L.H / 2) * L.Z < bar - 2) f(`formation ${L.cols}×${L.rows}, its last rank at ${Math.round((top + L.H / 2) * L.Z)} px under a bar of ${Math.round(bar)} px`);
      if (!(L.y1 > L.y0 + 80 && L.y1 < L.H / 2 - 30 && L.y0 - L.low - L.dep > 90)) f('the strip ' + [L.low, L.y0, L.y1, L.H / 2].map(Math.round));
      if (!document.getElementById('viewBtn').classList.contains('hidden')) f('the view button shows'); N.toggleView(); run(0.1); if (N.save.view || Math.abs(G.zoom - L.Z) > 1e-6) f('Z changes the view');
      const key = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k })), ends = {};
      for (const k of ['a', 'd', 'w', 's']) { key(k, true); run(8, () => { if (P.y < L.y0 - 1 || P.y > L.y1 + 1 || Math.abs(P.x) > L.W / 2) f('the ship leaves its strip'); if (Math.abs(P.face + Math.PI / 2) > 1e-6) f('the ship turns'); }); key(k, false); ends[k] = [Math.round(P.x), Math.round(P.y)]; }
      if (!(ends.a[0] < -L.W / 2 + 40 && ends.d[0] > L.W / 2 - 40 && ends.w[1] - L.y0 < 2 && L.y1 - ends.s[1] < 2)) f('the ship does not reach the ends ' + JSON.stringify(ends)); if (G.camX !== -innerWidth / 2 || G.camY !== -innerHeight / 2) f('the camera moves');
      const n0 = G.enemies.length, k0 = G.kills; if (!n0 && !k0) f('nobody came in 32 s');
      // loot from anywhere reaches the ship
      P.pickupRange = 30; G.threat = -1e9; G.enemies.length = 0; L.slots.fill(null); G.gems.length = G.coins.length = 0; for (let i = 0; i < 12; i++) { G.gems.push({ x: (i / 11 - 0.5) * L.V, y: -L.H / 2 + 10 + i * 9, vx: 0, vy: 0, xp: 0.01, r: 5 }); G.coins.push({ x: (0.5 - i / 11) * L.W, y: -L.H / 2 + 40, vx: 0, vy: 0, v: 1, r: 6 }); }
      run(L.H / Q.fall + L.V / Q.drift + 1, () => { G.threat = -1e9; for (const g of G.gems.concat(G.coins)) if (Math.abs(g.x) > L.W / 2 + 1 || g.y > L.y1 + 1) f('loot leaves the field'); }); if (G.gems.length + G.coins.length) f((G.gems.length + G.coins.length) + ' of 24 pickups never arrive');
      return Array.from(new Set(out)).slice(0, 6); });
    r.forEach(m => fail(at + m)); await p.done(); }));
  // squads: each hostile takes a place of its own or flies through; its dive passes the ship's strip and it is home; a hit is never more than a fifth of the hull
  const p = await open(LSAVE()), r = await p.evaluate(() => {
    const N = NOVA, G = N.G, out = [], f = (m) => out.push(m), L = N.p5.LN, S = N.p5.SQUAD, say = {}; document.getElementById('playBtn').click(); const P = G.player; P.weapons.length = 0; P.damageMult = 1e-6; let worst = 0;
    const run = (s, g) => { for (let i = 0; i < s * 60; i++) { P.maxHp = P.hp = 200; P.shield = 0; P.regen = 0; G.threat = -1e9; G.waveT = 0; L.diveT = L.boltT = 9; N.step(1 / 60, 1); const h = 200 - P.hp; if (h > worst) worst = h; if (G.enemies.some(e => !isFinite(e.x + e.y))) { f('NaN'); return; } if (g && g(i / 60) === false) return; } };
    G.wave = 36; const names = Object.keys(S); if (names.length !== 19) f(names.length + ' hostiles have a squad');
    for (const t of names) {
      const [lo, hi, rank, dive] = S[t]; G.enemies.length = G.ebullets.length = G.hazards.length = 0; L.slots.fill(null); P.x = 0; P.y = L.y1; N.p5.squad(36, t, hi); const E = G.enemies.filter(e => e.type === t); E.forEach(e => { e.affix = null; }); if (E.length !== hi) f(`${t}: ${E.length} of ${hi}`); void lo;
      if (rank < 0) { let low = -1e9; const g0 = L.got; run(40, () => { for (const e of E) low = Math.max(low, e.y); return E.some(e => !e.dead); }); say[t] = Math.round(low); if (low < L.y0) f(`${t} turns round at ${Math.round(low)}`); if (L.got - g0 !== hi || E.some(e => !e.dead)) f(`${t}: ${L.got - g0} of ${hi} get home`); continue; }
      let ms = 0; run(16, (s) => { ms = s; return !E.every(e => e.ln.m === 'hold'); }); if (!E.every(e => e.ln.m === 'hold')) f(`${t}: ${E.filter(e => e.ln.m !== 'hold').length} of ${hi} never take their place (${E.map(e => e.ln.m)})`); if (new Set(E.map(e => e.ln.s)).size !== hi) f(t + ' share a place');
      say[t] = +ms.toFixed(1); if (!dive) continue; const e = E[0]; let low = -1e9, away = 0; for (const x of E.slice(1)) x.dead = true; run(0.05); N.p5.send(e, dive, 0); run(19, (s) => { low = Math.max(low, e.y); away = s; return !(s > 0.5 && (e.dead || e.ln.m === 'hold')); });
      if (low < L.y0 - 60) f(`${t} dives only to ${Math.round(low)} of ${Math.round(L.y0)}`); if (!e.dead && (dive === 'bomb' || e.ln.m !== 'hold')) f(`${t} neither ${dive === 'bomb' ? 'blows up' : 'gets home nor comes back'} (${e.ln.m} after ${away.toFixed(0)} s)`);
    }
    // what each does from its place in the formation
    const hold = (t, n, more) => { G.enemies.length = G.ebullets.length = G.hazards.length = 0; L.slots.fill(null); P.x = 0; P.y = L.y1; N.p5.squad(36, t, n); if (more) N.p5.squad(36, more, S[more][1]); run(9); G.enemies.forEach(e => { e.affix = null; }); return G.enemies.filter(e => e.type === t); };
    { hold('shooter', 3); let n = 0; run(7, () => { n = Math.max(n, G.ebullets.length); }); if (!n) f('the shooter does not shoot'); say.shots = n; }
    { const H = hold('healer', 2, 'grunt'), G0 = G.enemies.filter(e => e.type === 'grunt'); if (H.length !== 2) f('no healers'); for (const e of G.enemies) e.hp = e.maxHp * 0.3; run(3.2); const n = G.enemies.filter(e => e.hp > e.maxHp * 0.4).length; say.mended = n; if (n < 5) f('the healers mend ' + n + ' of ' + (G0.length + 2)); }
    { hold('spitter', 3); let n = 0, off = 0; run(12, () => { for (const h of G.hazards) if (h.type === 'acid') { n++; if (h.y < L.y0 - 12 || h.y > L.y1 + 12) off++; } }); if (!n || off) f('acid: ' + n + ' frames, ' + off + ' off the strip'); }
    { hold('nautilus', 1); let n = 0; run(16, () => { n = Math.max(n, G.enemies.filter(e => e.type === 'hatch').length); }); say.young = n; if (n < 2 || n > N.p5.VL.brood.max) f('a nautilus keeps ' + n + ' young'); }
    { const E = hold('grasper', 1)[0]; let far = 0, held = false; P.x = Math.max(-L.W / 2 + 30, Math.min(L.W / 2 - 30, E.x + 150)); const x0 = P.x; run(14, () => { if (E.gs === 2) { held = true; far = Math.max(far, Math.abs(P.x - x0)); } }); say.drag = Math.round(far); if (!held || far < 60) f('the grasper drags the ship ' + Math.round(far) + ' px'); }
    { const E = hold('shellback', 2)[0]; let lo = 9, hi = -9; run(9, () => { lo = Math.min(lo, E.hd); hi = Math.max(hi, E.hd); }); say.shell = +(hi - lo).toFixed(1); if (hi - lo < 1.5) f('the shell does not turn: ' + (hi - lo)); }
    { const E = hold('angler', 2); run(3); const dark = E.every(e => e.vis < 0.1); N.p5.send(E[0], 'lunge', 0); run(0.4); if (!dark || E[0].vis < 0.9) f('the angler: dark ' + dark + ', seen ' + E[0].vis + ' before it lunges'); }
    { const E = hold('urchin', 1)[0]; N.killEnemy(E); run(0.05); if (G.ebullets.length !== N.p5.VL.spines.n) f('an urchin leaves ' + G.ebullets.length + ' spines'); }
    say.worst = Math.round(worst / 2) + '%'; if (worst > 200 * 0.27) f(`one hit takes ${Math.round(worst / 2)} % of the hull at wave 36`);
    // split-offs hunt at once and get home; a full formation sends the rest through
    G.enemies.length = 0; L.slots.fill(null); N.p5.squad(36, 'splitter', 3); run(8); for (const e of G.enemies.slice()) N.killEnemy(e); run(0.1); { const E = G.enemies.filter(e => !e.dead), low = E.map(() => -1e9); say.split = E.length; if (E.length < 6) f(E.length + ' split-offs'); run(30, () => { E.forEach((e, i) => { low[i] = Math.max(low[i], e.y); }); return E.some(e => !e.dead); }); if (!low.every(y => y > L.y0) || E.some(e => !e.dead)) f('split-offs: lowest ' + low.map(Math.round) + ', still there ' + E.filter(e => !e.dead).length); }
    // one that reaches home costs hull, even through a shield or in the grace after a hit, never more than its cap, pays nothing, and is gone
    for (const [t, cap] of [['grunt', 0.081], ['needle', 0.041], ['tank', 0.081], ['brute', 0.161]]) for (const guard of [0, 1]) {
      G.enemies.length = G.gems.length = G.coins.length = 0; L.slots.fill(null); N.p5.squad(36, t, 1); if (guard) { if (!P.weapons.length) N.applyCard({ kind: 'wnew', key: 'shield' }); N.step(1 / 60, 1); P.shield = 1; } const e = G.enemies[0]; e.affix = null; e.elite = t === 'brute'; e.ln.m = 'dive'; e.ln.k = 'drop'; e.ln.wait = 0; e.x = P.x > 0 ? -L.W / 3 : L.W / 3; e.y = L.H / 2 + e.r + 23; const k0 = G.kills, g0 = L.got; P.maxHp = P.hp = 200; const sh = P.shield || 0; P.invuln = guard * 3; G.threat = -1e9; N.step(1 / 60, 2);
      const lost = (200 - P.hp) / 200; if (!(lost > 0.002 && lost <= cap) || !e.dead || L.got !== g0 + 1 || G.kills !== k0 || G.gems.length + G.coins.length || (guard && (sh < 1 || P.shield < sh || P.invuln < 2.5))) f(`a ${t} that gets home${guard ? ' past a shield' : ''}: hull ${(100 * lost).toFixed(1)} %, gone ${!!e.dead}, counted ${L.got - g0}, kills ${G.kills - k0}, shield ${sh} → ${P.shield}, grace ${P.invuln}`); if (!guard) say['home_' + t] = (100 * lost).toFixed(1) + '%'; } P.weapons.length = 0; P.shield = 0; P.invuln = 0;
    // the Phoenix module saves a ship that is lost to one; for a moment after it, or after a revive, nothing that gets home costs hull
    { const drop = (n) => { G.enemies.length = 0; L.slots.fill(null); N.p5.squad(36, 'tank', n); for (const e of G.enemies) { e.affix = null; e.elite = false; e.ln.m = 'dive'; e.ln.k = 'drop'; e.ln.wait = 0; e.x = P.x > 0 ? -L.W / 3 : L.W / 3; e.y = L.H / 2 + e.r + 23; } G.threat = -1e9; N.step(1 / 60, 2); };
      P.maxHp = 200; P.hp = 5; P.mods = ['phoenix']; P.phoenixUsed = false; drop(1); const h1 = P.hp; drop(3); const h2 = P.hp; N.step(1 / 60, 160); P.hp = h2; drop(1); const h3 = P.hp; if (G.state === 'levelup' || G.state === 'cache') G.state = 'play'; if (G.state !== 'play' || h1 !== 60 || h2 !== 60 || !(h3 < 60)) f(`Phoenix: hull ${h1}, ${h2} in its grace, ${h3} after it, the run is ${G.state}`); P.mods = []; L.safe = 0; P.invuln = 0; P.hp = 200; }
    G.enemies.length = 0; L.slots.fill(null); let past = 0; for (let i = 0; i < 14; i++) N.p5.squad(36, 'grunt', 8); run(9, () => { past = Math.max(past, G.enemies.filter(e => e.ln.s < 0 && e.ln.m === 'dive').length); }); { const H = G.enemies.filter(e => e.ln.s >= 0), u = new Set(H.map(e => e.ln.s)); say.full = H.length + '/' + L.slots.length; if (u.size !== H.length || H.length !== L.slots.length) f('a full formation holds ' + say.full); if (past < 14 * 8 - L.slots.length) f('of the rest only ' + past + ' dive'); }
    return { out, say }; });
  r.out.forEach(fail);
  // a phone that is turned in the middle of a wave
  await p.evaluate(() => { const L = NOVA.p5.LN; NOVA.G.enemies.length = 0; L.slots.fill(null); for (let i = 0; i < 3; i++) NOVA.p5.squad(20, 'tank', 4); NOVA.G.threat = -1e9; NOVA.step(1 / 60, 600); }); await p.setViewportSize({ width: 915, height: 412 }); await p.waitForTimeout(250);
  const t = await p.evaluate(() => { const N = NOVA, L = N.p5.LN, P = N.G.player; N.G.threat = -1e9; P.hp = P.maxHp = 1e9; N.step(1 / 60, 240); const E = N.G.enemies.filter(e => e.ln); return { fit: Math.abs(L.V * L.Z - innerWidth) < 2, held: E.filter(e => e.ln.s >= 0 && L.slots[e.ln.s] === e).length, n: E.length, ship: P.y >= L.y0 - 1 && P.y <= L.y1 + 1, out: E.filter(e => Math.abs(e.x) > L.V / 2 + 80).length }; });
  if (!t.fit || !t.ship || t.held !== t.n || t.out) fail('a turned phone: ' + JSON.stringify(t)); await p.setViewportSize({ width: 412, height: 915 }); await p.waitForTimeout(150);
  // the report says how many got through
  const rp = await p.evaluate(() => { const N = NOVA, G = N.G, P = G.player; N.p5.LN.got = 7; P.mods = []; P.shield = P.invuln = 0; P.maxHp = 200; P.hp = 1; N.hurtPlayer(500); N.step(1 / 60, 1); const s = G.state, a = document.getElementById('goRung').textContent; N.p5.LN.got = 0; return [s, a]; });
  if (rp[0] !== 'gameover' || rp[1] !== 'LAST LINE · 7 GOT THROUGH') fail('the report reads ' + JSON.stringify(rp));
  // the next run on another map has nothing of it
  const b = await p.evaluate(() => { const N = NOVA, G = N.G; N.finalizeRun(); G.state = 'menu'; N.p5.set('frontier'); document.getElementById('playBtn').click(); const P = G.player, key = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k })); P.hp = P.maxHp = 1e9; key('d', true); N.step(1 / 60, 120); key('d', false); return { on: N.p5.on(), zoom: G.zoom, cam: Math.round(G.camX + innerWidth / 2 - P.x), face: +P.face.toFixed(2), btn: document.getElementById('viewBtn').classList.contains('hidden'), ln: G.enemies.filter(e => e.ln).length, reach: Math.round(N.firingRange ? N.firingRange(P) : 0) }; });
  if (b.on || Math.abs(b.zoom - 1) > 0.31 || Math.abs(b.cam) > 40 || Math.abs(b.face) > 0.2 || b.btn || b.ln) fail('after the bonus map the Frontier is ' + JSON.stringify(b)); await p.done();
  return 'five screens, 19 squads and their dives, loot, a turned phone, the way back · ' + JSON.stringify(r.say);
};

T.linebosses = async () => {                         // 0-11 sector bosses, 12-18 finales, no weapons: the pilot reads the marks
  const say = [], ids = Array.from({ length: 19 }, (_, i) => i), fly = async (i, q) => {
    const seed = 31 + i + q * 1000, p = await open(LSAVE(), { bot: seed });
    const r = await p.evaluate(([i, seed]) => { RESEED(seed);
      const N = NOVA, G = N.G, B = window.__BOT, L = N.p5.LN, bad = [], n = {}, hit = {}, warn = {}; document.getElementById('playBtn').click(); const P = G.player; P.weapons.length = 0; P.maxHp = P.hp = 200; P.damageMult = 1e-6; P.regen = 0; P.shield = 0;
      const w = i < 12 ? [10, 20, 30][i % 3] : 40; G.wave = w - 1; G.bestWave = w - 1; G.runSeed = i < 12 ? Math.floor(i / 3) : i - 12; G.enemies.length = 0; G.threat = -1e9; G.waveT = 0; N.advanceWave(); G.enemies = G.enemies.filter(x => x.boss); G.threat = -1e9;
      const e = G.enemies.find(x => x.boss && !x.host), name = e.bossName || e.name; B.S.policy = 4; let last = '', contact = 0, key = '', stage = null, first = null, out = 0, home = 9;
      for (let k = 0; k < 60 * 70; k++) {
        G.threat = -1e9; G.waveT = Math.min(G.waveT, 5); P.hp = 200; P.invuln = Math.min(P.invuln, 0.4); for (let j = G.enemies.length; j--;) { const o = G.enemies[j]; if (!o.boss && (o._age = (o._age || 0) + 1) > 100) G.enemies.splice(j, 1); }   // its divers live 1.7 s: a pilot with weapons shoots them
        if (k % 6 === 0) B.decide2(); const b = e.bp; N.step(1 / 60, 1); if (stage == null && e.y > -L.H / 2) stage = k / 60;
        if (b.phase === 'act' && last !== 'act') { n[b.key] = (n[b.key] || 0) + 1; key = b.key; } if (b.phase === 'tele' && last !== 'tele') { warn[b.key] = Math.min(warn[b.key] || 9, b.teleT); if (first == null) first = k / 60; } last = b.phase;
        if (P.hp < 200) { const H = N.p5.hit(), lost = 200 - P.hp; if (H.k === 'contact') { if (H.src && (H.src.host || H.src) === e) contact += lost; } else if (H.k === 'breach') home = Math.min(home, H.src && H.src._age ? H.src._age / 60 : 9); else hit[key] = (hit[key] || 0) + 1; if (lost > 52) bad.push(`${name}: one hit of ${Math.round(lost / 2)} %`); }
        if (!isFinite(e.x + e.y + P.x + P.y)) { bad.push(name + ': NaN'); break; } if (e.y > L.H / 2 + 200 || Math.abs(e.x) > L.V / 2 + 300) out++; if (G.state !== 'play') { if (G.state === 'levelup' || G.state === 'cache') G.state = 'play'; else { bad.push(name + ': the run is ' + G.state); break; } }
      }
      if (!(stage < 2.5)) bad.push(`${name} is on the screen after ${stage} s`); if (!(first < 7)) bad.push(`${name} attacks after ${first} s`); if (home < 1.2) bad.push(`${name}: a diver it calls is home after ${home.toFixed(2)} s, too soon to shoot it`); if (out > 30) bad.push(`${name} is off the field for ${out} steps`);
      return { name, bad: Array.from(new Set(bad)), n, hit, warn, contact: Math.round(contact), seq: e.bp.seq || [e.bp.key] }; }, [i, seed]); await p.done(); return r; };
  await Promise.all([0, 1, 2].map(async () => { while (ids.length) { const i = ids.shift(), r = await fly(i, 0), more = await judge(r, (q) => fly(i, q));
    r.bad.forEach(fail); for (const k of r.seq) { const q = k === 'mines' ? 0.5 : 0.9; if (!r.n[k]) fail(`${r.name}: never used ${k}`); if (!(r.warn[k] >= q)) fail(`${r.name}: ${k} is marked for ${r.warn[k]} s only`); }
    say.push([i, `${r.name}: ` + r.seq.map(k => `${k} ${r.hit[k] || 0}/${r.n[k] || 0}`).join(', ') + more + (r.contact ? ` · contact ${r.contact} hp` : '')]); } }));
  return 'hits / attacks — ' + say.sort((a, b) => a[0] - b[0]).map(x => x[1]).join(' | ');
};

(async () => {
  browser = await chromium.launch(); const only = args.only ? args.only.split(',') : Object.keys(T), t0 = Date.now(); let failed = 0;
  await Promise.all(only.map(async (k) => { const n0 = bad.length; let say = ''; try { say = await T[k](); } catch (e) { fail(k + ': ' + String(e && e.stack || e).slice(0, 400)); } void n0; T[k].say = say; }));
  for (const k of only) console.log(`${k}: ${T[k].say || 'stopped'}`);
  for (const b of Array.from(new Set(bad)).slice(0, 40)) { console.log('FAIL ' + b); failed++; }
  console.log(`${failed ? 'FAIL' : 'PASS'} maps (${only.join(', ')}) ${Math.round((Date.now() - t0) / 1000)} s`); await browser.close(); process.exit(failed ? 1 : 0);
})();
