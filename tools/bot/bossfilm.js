// Release 4.0.2: looks at the arrival and the fall of a boss, in the real game and on a clock of its own, so that every picture is exactly the moment asked for.
//   node tools/bot/bossfilm.js <out folder> <key,key,…|all> [--at -1,0,0.3,1,3.3,4] [--from -2.2 --to 6 --fps 30] [--look comic|tarot] [--side top|right|bottom|left] [--map line]
//        [--wild 1: it loses control 2 s later] [--kill 3.2] [--size 390x844] [--scale 1] [--wide 1] [--calm 1] [--off 1] [--hud off] [--root DIR] [--sheet 1]
// Times count from the moment the boss comes into view; --kill is when it falls (3.2 s; -: never). --at gives single pictures, --from/--to a row of them for a film. --sheet joins
// the pictures of one boss to one (needs python3 with PIL). Keys: f_marauder f_ion f_ram f_maw f_forge f_eye, b_matron b_tyrant b_dread b_brood b_lantern b_serpent,
// u_overlord u_warden u_colossus u_leech, v_kraken v_queen v_leviathan. The pilot weaves like a real one and has real weapons.
'use strict';
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const A = process.argv.slice(2), opt = (n, d) => { const i = A.indexOf('--' + n); return i < 0 ? d : A[i + 1]; };
const ALL = ['f_marauder', 'f_ion', 'f_ram', 'f_maw', 'f_forge', 'f_eye', 'b_matron', 'b_tyrant', 'b_dread', 'b_brood', 'b_lantern', 'b_serpent', 'u_overlord', 'u_warden', 'u_colossus', 'u_leech', 'v_kraken', 'v_queen', 'v_leviathan'];
const OUT = A[0], KEYS = A[1] === 'all' ? ALL : String(A[1] || '').split(','), ROOT = path.resolve(opt('root', path.join(__dirname, '..', '..')));
if (!OUT || !KEYS.every((k) => ALL.includes(k))) { console.error('usage: node tools/bot/bossfilm.js <out folder> <key,…|all> [options]; keys: ' + ALL.join(' ')); process.exit(2); }
const [VW, VH] = opt('size', '390x844').split('x').map(Number), SCALE = +opt('scale', 1), FPS = +opt('fps', 30), KILL = opt('kill', '3.2') === '-' ? 1e9 : +opt('kill', 3.2), LOOK = opt('look', ''), SIDE = opt('side', ''), MAP = opt('map', '');
const times = opt('from', '') !== '' ? Array.from({ length: Math.round((+opt('to', 6) - +opt('from', -2.2)) * FPS) }, (_, i) => +opt('from', -2.2) + i / FPS) : opt('at', '-1.2,-0.4,0,0.25,0.5,0.8,1.2,1.8,3.3,3.7,4.1,4.6').split(',').map(Number);
const D = new Date(), day = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
const SAVE = { login: { last: day, streak: 2 }, saveVer: 2, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, guide: { n40: 1 }, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, skipV: 3, viewHint: 1, view: opt('wide', '') ? 1 : 0, fs: { boss: 1, death: 1, hint: 1, dot: 0 }, stats: { runs: 60 }, lifeStats: { runs: 60 },
  exp: { clears: 1 }, maps: { frontier: { w: 40, c: 4, open: 1 }, veil: { w: 40, c: 1, open: 1 }, line: { w: 40, open: 1 } }, unlocks: { look: ['comic', 'tarot'] }, theme: LOOK, settings: { gfx: 'high', reducedFx: opt('calm', '') ? 1 : 0, bossShow: opt('off', '') ? 0 : 1 } };
// in the page: the game's own picture loop on our clock; timers and the animations of the style sheet follow it
const INIT = (s) => {
  try { localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', s); } catch (_) {}
  let clk = 1000; const due = [], seen = new Map(), real = window.setTimeout.bind(window); let id = 1e6, next = []; window.CLK = () => clk; performance.now = () => clk;
  window.requestAnimationFrame = (f) => { next.push(f); return 1; }; window.requestIdleCallback = () => 0;
  window.setTimeout = (f, ms) => { if (!window.FILM) return real(f, ms); due.push({ id: ++id, f, at: clk + (ms || 0) }); return id; }; const ct = window.clearTimeout.bind(window); window.clearTimeout = (i) => { const k = due.findIndex((d) => d.id === i); if (k >= 0) due.splice(k, 1); else ct(i); };
  window.ANIMS = () => { for (const a of document.getAnimations()) { if (!seen.has(a)) { a.pause(); seen.set(a, clk); } const T = a.effect.getComputedTiming(), t = clk - seen.get(a); a.currentTime = T.endTime === Infinity ? t : Math.min(t, T.endTime); } };
  window.FRAME = (ms) => { clk += ms; for (let i = 0; i < due.length; i++) if (due[i].at <= clk) { const d = due.splice(i--, 1)[0]; d.f(); } const l = next; next = []; for (const f of l) f(clk); };
  setInterval(() => { if (!window.FILM) FRAME(50); }, 50);
};
const PREP = ({ key, map, side, KILL, WILD }) => {
  const N = NOVA, G = N.G; window.FILM = 1; let q = 11; Math.random = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  let w = 0, seedRun = 0, M = null; for (const m of N.p5.MAPS) { if (map && m.id !== map) continue; for (const [L, u] of [[m.bosses, 0], [m.ultras, 1]]) if (!M && L.some((d) => d.sprite === key)) { M = m; N.p5.force(m.id); G.state = 'menu'; document.getElementById('playBtn').click(); for (let r = 0; r < 16 && !w; r++) { G.runSeed = r; for (let x = 10; x <= 130 && !w; x += 10) if (N.bossKeysFor(x)[0] === key) { w = x; seedRun = r; } } } }
  if (!w) return 'no wave has ' + key; G.runSeed = seedRun; const P = G.player; P.maxHp = P.hp = 400; P.weapons = [{ key: 'blaster', level: 5, _cd: 0 }, { key: 'missile', level: 3, _cd: 0 }]; P.damageMult = 60; G.wave = w - 1; G.sector = w / 10 - 1; G.waveT = 0;
  const bake = () => { let n = 0; while (Sprites.stats().rigQueue && n++ < 20000) Sprites.rigWork(50); }; bake(); Anim.boss(N.bossKeysFor(w)); bake(); G.enemies.length = 0;
  const held = {}, hold = (k, on) => { if (!!held[k] !== !!on) { held[k] = on; window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k })); } };
  let T = 0, boss = null, dead = -1, seen = -1, nr = 0;
  const steer = () => { let x = 0, y = 0; const X = boss ? P.x - boss.x : 0, Y = boss ? P.y - boss.y : 0, far = [Math.abs(X) > innerWidth / 2 - 100, Math.abs(Y) > innerHeight / 2 - 200];
    if (seen >= 0 && T - seen > KILL - 1.7 && T - seen < KILL + 1.4 && (far[0] || far[1])) { x = far[0] ? -Math.sign(X) : 0; y = far[1] ? -Math.sign(Y) : 0; }      // the fall belongs into the picture
    else if (boss && !boss.dead) { const dx = X, dy = Y, d = Math.hypot(dx, dy) || 1, wv = Math.sin(T * 1.7) * (seen >= 0 ? 0.62 : 0.9), near = seen >= 0 && d < (Math.abs(dx) > Math.abs(dy) ? 122 : 190) ? 1 : 0; x = dx / d * near - dy / d * wv * 0.9; y = dy / d * near + dx / d * wv * 0.9; } else y = Math.sin(T * 1.5); hold('ArrowRight', x > 0.38); hold('ArrowLeft', x < -0.38); hold('ArrowDown', y > 0.38); hold('ArrowUp', y < -0.38); };
  window.TICK = () => {                              // a sixtieth of a second: the game's own loop
    if (!G.paused) steer(); T += 1 / 60; if (T > 0.3 && !boss) { const A = N.arrive; A.side = side ? { right: 0, bottom: 1, left: 2, top: 3 }[side] * Math.PI / 2 : null; N.advanceWave(); A.side = null; boss = G.enemies.find((e) => e.boss && !e.host) || null; }
    FRAME(1000 / 60); if (!(++nr % 3)) ANIMS(); P.hp = P.maxHp; P.xp = 0; P.xpNext = 1e12; G.pendingLevels = 0; if (G.state !== 'play' && dead < 0) { G.state = 'play'; for (const id of ['levelup', 'cache']) document.getElementById(id).classList.add('hidden'); document.getElementById('hud').classList.remove('hidden'); }
    if (boss) { boss.dmg = 0; if (seen < 0 && boss.arr && boss.arr.k >= 0) { seen = T; if (WILD) boss.upT = 88; } }
    if (boss && seen >= 0 && dead < 0) { if (T - seen < KILL) boss.hp = Math.max(boss.hp, boss.maxHp * (1 - 0.9 * (T - seen) / KILL)); else { if (!boss.dead) N.killEnemy(boss); dead = T; } }
    return seen < 0 ? null : T - seen; };
  window.BOSS = () => boss; return ''; };
(async () => {
  const b = await chromium.launch();
  const one = async (key) => {
    const dir = path.join(OUT, key + (LOOK ? '-' + LOOK : '') + (opt('name', '') ? '-' + opt('name', '') : '')); fs.mkdirSync(dir, { recursive: true });
    const cx = await b.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: SCALE, hasTouch: true, isMobile: VW < 1000, reducedMotion: 'no-preference' }); await cx.addInitScript(INIT, JSON.stringify(SAVE));
    if (opt('hud', '') === 'off') await cx.addInitScript(() => addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#hud,#hud *,#toast{visibility:hidden!important}'; document.head.appendChild(st); }));
    const open = async () => { const p = await cx.newPage(); p.on('pageerror', (e) => console.log(key, 'page error', e.message, (e.stack || '').split('\n').slice(1, 3).join(' '))); p.on('console', (m) => { if (m.type() === 'error') console.log(key, 'console', m.text()); });
      await p.goto('file://' + ROOT + '/' + opt('file', 'index.html')); await p.waitForFunction(() => window.NOVA && NOVA.p5 && window.Anim && !document.getElementById('splash'), null, { timeout: 30000 }); const e = await p.evaluate(PREP, { key, map: MAP, side: SIDE, KILL, WILD: +opt('wild', 0) }); if (e) { console.log(key, e); process.exit(1); } return p; };
    let p = await open(); const n0 = await p.evaluate(() => { let n = 0; while (n < 60 * 40 && TICK() == null) n++; return n; }); await p.close(); p = await open();      // once to find the moment it is in view, once for the pictures
    let n = 0; const list = []; for (const [i, t] of times.entries()) { const to = Math.max(0, Math.round(n0 + t * 60)); await p.evaluate((k) => { for (let i = 0; i < k; i++) TICK(); ANIMS(); }, to - n); n = to;
      const f = path.join(dir, (opt('from', '') !== '' ? String(i).padStart(4, '0') : 'at' + String(t).replace('-', 'm')) + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 92 }); list.push(f); }
    if (opt('sheet', '')) execFileSync('python3', ['-I', '-c', "import sys\nfrom PIL import Image, ImageDraw\nF=sys.argv[3:]; c=int(sys.argv[2]); I=[Image.open(f) for f in F]; w,h=I[0].size; n=(len(I)+c-1)//c; S=Image.new('RGB',(w*c,h*n))\nfor i,m in enumerate(I):\n  S.paste(m,(i%c*w,i//c*h)); ImageDraw.Draw(S).text((i%c*w+6,i//c*h+h-16),F[i].split('/')[-1][2:-4],fill='#ffff00')\nS.save(sys.argv[1],quality=88)", dir + '.jpg', opt('cols', '6'), ...list]);
    console.log(key, 'in view', (n0 / 60 - 0.3).toFixed(2), 's after its announcement,', list.length, 'pictures'); await cx.close(); };
  const q = KEYS.slice(); await Promise.all(Array.from({ length: +opt('conc', 3) }, async () => { while (q.length) await one(q.shift()); })); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
