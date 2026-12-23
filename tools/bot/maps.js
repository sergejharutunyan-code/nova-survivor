// Release 3.0: the maps.  node tools/bot/maps.js [--root DIR] [--file nova-survivor.html] [--only rules,foes,bosses,records,menu]
// rules    every name in the map table exists; the Frontier is the game as it was; the weekly always flies the Frontier
// foes     each hostile of the Veil does what its call-out says, and its trait can be answered
// bosses   every attack of the Veil's bosses and finales is marked in time, and the balance bot, which reads the marks, avoids it
// records  unlock, records per map, first-clear reward once, coins, old / rolled-back / hostile saves
// menu     the map row and the Maps sheet with real taps
// Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + path.join(path.resolve(args.root || path.join(__dirname, '..', '..')), args.file || 'index.html');
const D = new Date(), TODAY = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, skipV: 3, fs: { boss: 1, death: 1, hint: 1, dot: 0 } };
const mk = (o) => Object.assign(JSON.parse(JSON.stringify(SAVE)), o), bad = [], fail = (m) => bad.push(m);
let browser;
async function open(save, o) {                       // a tab on this save; the real-time loop is stopped, NOVA.step drives
  o = o || {}; const cx = await browser.newContext({ viewport: { width: o.w || 412, height: o.h || 915 }, hasTouch: !o.desktop }), page = await cx.newPage();
  page.on('pageerror', e => fail('page error: ' + e.message)); page.on('console', m => { if (m.type() === 'error') fail('console: ' + m.text()); });
  await page.addInitScript((s) => { try { if (!sessionStorage.kept) { localStorage.clear(); if (s) localStorage.setItem('nova_survivor_save_v2', s); sessionStorage.kept = 1; } } catch (_) {} }, save ? JSON.stringify(save) : null);
  if (o.bot) await page.addInitScript({ path: path.join(__dirname, 'bot-inpage.js') });
  await page.goto(url + (o.bot ? '#seed=' + o.bot : '')); await page.waitForFunction(() => window.NOVA && NOVA.p5 && !document.getElementById('splash'), null, { timeout: 20000 });
  if (!o.live) await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  page.done = () => cx.close(); return page;
}
const FLY = () => {                                  // in the page: a run on the Veil with a pilot that does not shoot
  const N = NOVA, G = N.G; N.p5.force('veil'); G.state = 'menu'; document.getElementById('playBtn').click(); const P = G.player; P.maxHp = P.hp = 1e9; P.damageMult = 1e-6; P.weapons.length = 0; P.regen = 0; P.shield = 0;
  window.CLR = () => { G.enemies.length = 0; G.ebullets.length = 0; G.hazards.length = 0; G.gems.length = 0; G.coins.length = 0; G.threat = -1e9; G.waveT = 0; G.state = 'play'; P.x = P.y = 0; P.hp = 1e9; P.invuln = 0; };
  window.RUN = (s, f) => { for (let i = 0; i < Math.round(s * 60); i++) { G.threat = -1e9; G.waveT = 0; P.hp = 1e9; const h = P.hp; N.step(1 / 60, 1); if (f && f(i / 60, h - P.hp) === false) break; } };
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
      if (m.sectors.length !== 6 || new Set(m.sectors).size !== 6) f(m.id + ': sectors'); if (m.ultras.length !== (m === F ? 4 : 3) || m.bosses.length < 5) f(m.id + ': ' + m.bosses.length + ' bosses, ' + m.ultras.length + ' finales');
      if (!/^#[0-9a-f]{6}$/i.test(m.accent)) f(m.id + ': accent');
    }
    for (const b of V.bosses) if (!N.p5.ATK[b.key] || !(b.tele >= 0.9)) f('attack ' + b.key + ' has no warning'); for (const u of V.ultras) for (const k of u.seq) if (!N.p5.ATK[k]) f('no attack ' + k);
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
  const say = [], ids = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  await Promise.all([0, 1, 2].map(async () => { while (ids.length) {
    const i = ids.shift(), p = await open(mk({}), { bot: 11 + i }); await p.evaluate(FLY);
    const r = await p.evaluate((i) => {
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
      return { name, bad, n, hit, warn, contact: Math.round(contact), most, segs: e.segs ? e.segs.length : 0, seq: b_seq(e) }; function b_seq(x) { return x.bp.seq || [x.bp.key]; } }, i);
    r.bad.forEach(fail); for (const k of r.seq) { if (!r.n[k]) fail(`${r.name}: never used ${k}`); if (!(r.warn[k] >= 0.9)) fail(`${r.name}: ${k} is marked for ${r.warn[k]} s only`); const share = (r.hit[k] || 0) / (r.n[k] || 1); if (share > 0.5) fail(`${r.name}: ${k} hits a pilot who reads its marks in ${r.hit[k]} of ${r.n[k]} attacks`); }
    say.push([i, `${r.name}: ` + r.seq.map(k => `${k} ${r.hit[k] || 0}/${r.n[k] || 0}`).join(', ') + ` · contact ${r.contact} hp · shots ${r.most}`]); await p.done(); } }));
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
  // hostile values: nothing breaks, nothing opens, nothing is printed as markup
  await Promise.all([[], 'x', 7, null, { veil: 5 }, { veil: { w: '<img src=x>', c: -4, t: 1e999, e: {}, open: 'yes', nu: 'x' }, frontier: [] }, { veil: { c: 1e308 } }].map(async (v) => {
    const p = await open(Object.assign(mk({ map: '<b>x</b>' }), { maps: v })), r = await p.evaluate(() => { NOVA.p5.show(); return [NOVA.p5.isOpen('veil'), NOVA.p5.sel(), typeof NOVA.save.maps.veil.w, document.querySelectorAll('#mapsSheet img, #mapSelect img').length, /NaN|undefined|Infinity|\[object/.test(document.getElementById('mapsSheet').textContent + document.getElementById('mapSelect').textContent)]; });
    if (r[0] || r[1] !== 'frontier' || r[2] !== 'number' || r[3] || r[4]) fail('hostile maps ' + JSON.stringify(v) + ' → ' + r); await p.done(); }));
  return 'unlock, records, one reward per map, ×1.15 coins, restart, rollback, 4 older saves, 7 hostile values';
};

T.menu = async () => {
  await Promise.all([[390, 844], [360, 640], [640, 360], [1280, 800, 1]].map(async ([w, h, desktop]) => {
    const at = `${w}×${h} `, p = await open(mk({ exp: { clears: 1, bestTime: 812, firstClear: 5 }, lifeStats: { runs: 9, bestWave: 44 } }), { w, h, desktop, live: 1 }), tap = (s) => (desktop ? p.click(s) : p.tap(s)), st = () => p.evaluate(() => ({ sel: NOVA.p5.sel(), name: document.getElementById('mapName').textContent, sub: document.getElementById('mapSub').textContent, prev: document.getElementById('mapPrev').disabled, next: document.getElementById('mapNext').disabled, sheet: !document.getElementById('mapsSheet').classList.contains('hidden') }));
    await p.waitForTimeout(250); let s = await st(); if (s.sel !== 'frontier' || !/Frontier/i.test(s.name) || !/NEW MAP/.test(s.name) || !s.prev || s.next) fail(at + 'row ' + JSON.stringify(s));
    await tap('#mapNext'); s = await st(); if (s.sel !== 'veil' || /NEW MAP/.test(s.name) || !/15%/.test(s.sub) || !s.next) fail(at + 'after → ' + JSON.stringify(s));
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

(async () => {
  browser = await chromium.launch(); const only = args.only ? args.only.split(',') : Object.keys(T), t0 = Date.now(); let failed = 0;
  await Promise.all(only.map(async (k) => { const n0 = bad.length; let say = ''; try { say = await T[k](); } catch (e) { fail(k + ': ' + String(e && e.stack || e).slice(0, 400)); } void n0; T[k].say = say; }));
  for (const k of only) console.log(`${k}: ${T[k].say || 'stopped'}`);
  for (const b of Array.from(new Set(bad)).slice(0, 40)) { console.log('FAIL ' + b); failed++; }
  console.log(`${failed ? 'FAIL' : 'PASS'} maps (${only.join(', ')}) ${Math.round((Date.now() - t0) / 1000)} s`); await browser.close(); process.exit(failed ? 1 : 0);
})();
