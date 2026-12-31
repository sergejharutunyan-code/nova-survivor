// node film.js <page folder> <out folder> <ram|eye|colossus> [--look comic|tarot] [--at -1,0,0.3,1 | --from -3 --to 6 --fps 30] [--scale 1.5] [--calm]
// times count from the moment the boss comes into view; kill at --kill (3.2 s). One boss, the true way in (the game itself starts the boss wave), only its side is set.
'use strict';
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const A = process.argv.slice(2), opt = (n, d) => { const i = A.indexOf('--' + n); return i < 0 ? d : A[i + 1]; }, has = (n) => A.includes('--' + n);
const [DIR, OUT, KEY] = A, B = { ram: { w: 30, a: 0.12 }, eye: { w: 60, a: -1.95 }, colossus: { w: 40, a: 2.95, seed: 2 } }[KEY];
const SCALE = +opt('scale', 1), FPS = +opt('fps', 30), KILL = +opt('kill', 3.2), LOOK = opt('look', ''), at = opt('at', ''), FROM = +(opt('from', -3) === 'start' ? -3 : opt('from', -3)), TO = +opt('to', 6);
const times = at ? at.split(',').map(Number) : Array.from({ length: Math.round((TO - FROM) * FPS) }, (_, i) => FROM + i / FPS);
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SCALE, hasTouch: true, isMobile: true }); const D = new Date(), day = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
  const sv = { login: { last: day, streak: 2 }, saveVer: 2, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, guide: { n40: 1 }, p35: { k2: 1, n35: { shown: 1 } }, skipV: 3, viewHint: 1, fs: { boss: 1, death: 1, hint: 1, dot: 0 }, stats: { runs: 60 }, exp: { clears: 1 }, maps: { frontier: { w: 40, c: 4, open: 1 }, veil: { w: 40, c: 1, open: 1 } }, settings: { gfx: 'high', reducedFx: has('calm') ? 1 : 0 } }; if (LOOK) sv.theme = LOOK;
  await cx.addInitScript((v) => { localStorage.setItem('nova_survivor_save_v2', v); }, JSON.stringify(sv));
  const open = async () => { const p = await cx.newPage(); p.on('pageerror', (e) => console.log('page error', e.message, (e.stack || '').split('\n')[1]));
  await p.goto('file://' + path.resolve(DIR) + '/index.html'); await p.waitForFunction(() => window.NOVA && NOVA.p5 && !document.getElementById('splash'), null, { timeout: 30000 });
  await p.evaluate(({ B, KILL }) => {
    const N = NOVA, G = N.G, S = window.Stage || null; window.requestAnimationFrame = () => 0; window.requestIdleCallback = () => 0; let q = 4711; Math.random = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    let clk = 1e6; performance.now = () => clk; N.p5.force('frontier'); G.state = 'menu'; document.getElementById('playBtn').click(); const P = G.player; P.maxHp = P.hp = 240; P.weapons = [{ key: 'blaster', level: 5, _cd: 0 }, { key: 'missile', level: 3, _cd: 0 }];
    P.damageMult = 60; G.wave = B.w - 1; G.sector = (B.w / 10) - 1; if (B.seed != null) G.runSeed = B.seed; while (Sprites.stats().rigQueue) Sprites.rigWork(1e9); if (N.bossKeysFor) Anim.boss(N.bossKeysFor(B.w)); while (Sprites.stats().rigQueue) Sprites.rigWork(1e9);
    let boss = null, seen = -1, T = 0, dead = -1; const due = [], seenAn = new Map(); let id = 1e6;                     // timers and CSS animations run on the clock of the film
    window.setTimeout = (f, ms) => { due.push({ id: ++id, f, at: clk + (ms || 0) }); return id; }; window.clearTimeout = (i) => { const k = due.findIndex((d) => d.id === i); if (k >= 0) due.splice(k, 1); };
    window.CLOCK = () => { for (const a of document.getAnimations()) { if (!seenAn.has(a)) { a.pause(); seenAn.set(a, clk); } const tm = a.effect.getComputedTiming(), t = clk - seenAn.get(a); a.currentTime = tm.endTime === Infinity ? t : Math.min(t, tm.endTime); } };
    const key = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k })), held = {}, hold = (k, on) => { if (!!held[k] !== !!on) { held[k] = on; key(k, on); } };
    const steer = () => {                                                // like a pilot: weaves across the way of the boss, gives way when it comes near
      let x = 0, y = 0; if (boss && !boss.dead) { const dx = P.x - boss.x, dy = P.y - boss.y, d = Math.hypot(dx, dy) || 1, w = Math.sin((T - 0.4) * 1.7) * (seen >= 0 ? 0.62 : 1), near = seen >= 0 && d < (Math.abs(dx) > Math.abs(dy) ? 122 : 190) ? 1 : 0; x = dx / d * near - dy / d * w * 0.9; y = dy / d * near + dx / d * w * 0.9; }
      else if (T < 0.9 || dead >= 0) y = Math.sin(T * 1.5); hold('ArrowRight', x > 0.38); hold('ArrowLeft', x < -0.38); hold('ArrowDown', y > 0.38); hold('ArrowUp', y < -0.38); };
    window.TICK = () => { clk += 1000 / 60; steer(); T += 1 / 60; for (let i = 0; i < due.length; i++) if (due[i].at <= clk) { const d = due.splice(i--, 1)[0]; try { d.f(); } catch (e) {} } CLOCK(); if (T < 0.5 && T > 0.45 && !boss) { G.waveT = 1e9; }
      if (S) { S.tick(1 / 60); S.show(); } N.step(1 / 60 * (S ? S.pace : 1), 1); if (S) S.begin({ w: innerWidth, h: innerHeight, z: G.zoom || 1, ox: -G.camX, oy: -G.camY + S.jolt }); P.hp = P.maxHp; P.xp = 0; P.xpNext = 1e12; G.pendingLevels = 0; if (G.state !== 'play') { G.state = 'play'; for (const id of ['levelup', 'cache']) document.getElementById(id).classList.add('hidden'); document.getElementById('hud').classList.remove('hidden'); }
      if (!boss) { boss = G.enemies.find((e) => e.boss) || null; if (boss) { const d = Math.hypot(boss.x - P.x, boss.y - P.y); boss.x = P.x + Math.cos(B.a) * d; boss.y = P.y + Math.sin(B.a) * d; boss.dmg = 0; window.SPAWN = T; } }
      if (boss && seen < 0) { const Z = G.zoom || 1, X = (boss.x - P.x) * Z, Y = (boss.y - P.y) * Z, R = boss.r * 1.35 * Z; const cx = innerWidth / 2, cy = innerHeight / 2, a = Math.atan2(Y, X), q = Math.min((cx - 2) / Math.max(1e-6, Math.abs(Math.cos(a))), (Y < 0 ? cy - 112 : cy - 2) / Math.max(1e-6, Math.abs(Math.sin(a)))); if (S ? S._L.some((s) => s.seen) : Math.hypot(X, Y) - q - R * 0.75 <= 0) seen = T; boss.hp = boss.maxHp; }
      if (boss && seen >= 0 && dead < 0) { if (T - seen < KILL) boss.hp = Math.max(boss.hp, boss.maxHp * (1 - 0.9 * (T - seen) / KILL)); else { boss.hp = Math.min(boss.hp, 1); if (boss.dead) dead = T; else if (T - seen > KILL + 0.4) { N.killEnemy(boss); dead = T; } } }
      if (dead >= 0) { G.bossesAlive = 1; G.enemies = G.enemies.filter((e) => !e.boss); } return seen < 0 ? null : T - seen; };
  }, { B, KILL }); return p; };
  // first find out when it comes into view (same steps, no pictures), then once more from the start with pictures: the run is the same both times
  if (has('nohud')) await cx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#hud,#toast,#waveBanner,.wave-banner,#bossCard{visibility:hidden!important}#hud *{visibility:hidden!important}'; document.head.appendChild(st); }));
  let p = await open(); const n0 = await p.evaluate(() => { let n = 0; while (n < 60 * 40 && TICK() == null) n++; return n; }), lead = (n0 / 60) - 0.45; if (opt('from', '') === 'start') times.splice(0, times.length, ...Array.from({ length: Math.round((TO + lead + 0.15) * FPS) }, (_, i) => i / FPS - lead - 0.15)); await p.close(); p = await open();
  let n = 0; const list = []; for (const [i, t] of times.entries()) {
    const to = Math.max(0, Math.round(n0 + t * 60)); await p.evaluate((k) => { for (let i = 0; i < k; i++) TICK(); NOVA.render(); CLOCK(); }, to - n); n = to;
    const f = path.join(OUT, (at ? 'at' + String(t).replace('-', 'm') : String(i).padStart(4, '0')) + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 93 }); list.push(f);
  }
  fs.writeFileSync(path.join(OUT, 'lead.txt'), lead.toFixed(2)); console.log(KEY, 'in view', lead.toFixed(2), 's after it was announced;', list.length, 'pictures'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
