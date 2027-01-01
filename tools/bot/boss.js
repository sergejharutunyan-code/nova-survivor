// Release 4.0.2: how a boss comes in and how it falls.  node tools/bot/boss.js [--root DIR] [--file nova-survivor.html] [--only times,line,looks,same,switch,rest,victory,twins,wild] [--lane 1/3]
// times    all nineteen, from every side they can come from, in both views, on three screens, with a pilot who stands, flees or flies at it: in view exactly ARR.come after its announcement and never
//          before; no attack while it holds its fire, the first warning right after; all of it is in view by then; it never runs into a ship that stands still
// line     the same on the Last Line: from above, a serpent from the side of the field
// looks    all nineteen as pictures, in three looks, calm and switched off: no error, the canvas handed back as it was, no random number of the game drawn for a picture
// same     a seeded flight is the same to the last digit without pictures, with them, calm, switched off and in a printed look
// switch   Settings, "Full boss entrances": off gives one line of text and a plain fall, and at once
// rest     a fallen boss takes its mines, rings and shots with it; nothing of its show is left over; the pause stops all of it
// victory  the celebration waits for the last blow, calm it does not; whoever leaves meanwhile is not called back
// twins    rung 10: two bosses from two sides, one card, the slow motion only for the last of them
// wild     a boss that is still up after 90 seconds loses control: faster and faster, every hit hurts it more; the next boss starts afresh
// Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + path.join(path.resolve(args.root || path.join(__dirname, '..', '..')), args.file || 'index.html'), KEY = 'nova_survivor_save_v2', J = JSON.stringify;
const D = new Date(), TODAY = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
const FRONT = ['f_marauder', 'f_ion', 'f_ram', 'f_maw', 'f_forge', 'f_eye', 'u_overlord', 'u_warden', 'u_colossus', 'u_leech'], VEIL = ['b_matron', 'b_tyrant', 'b_dread', 'b_brood', 'b_lantern', 'b_serpent', 'v_kraken', 'v_queen', 'v_leviathan'], ALL = FRONT.concat(VEIL);
const SAVE = (o) => Object.assign({ login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, guide: { n40: 1 }, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, skipV: 3, viewHint: 1, view: 0,
  fs: { boss: 1, death: 1, hint: 1, dot: 0 }, stats: { runs: 60 }, lifeStats: { runs: 60 }, exp: { clears: 1 }, maps: { frontier: { w: 40, c: 4, open: 1 }, veil: { w: 40, c: 1, open: 1 }, line: { w: 40, open: 1 } }, unlocks: { look: ['comic', 'tarot'] }, theme: '', settings: { gfx: 'high', reducedFx: 0, bossShow: 1 } }, o);
const bad = [], fail = (m) => bad.push(m), [LI, LN] = (args.lane || '1/1').split('/').map(Number), mine = (l) => l.filter((_, i) => i % LN === LI - 1);      // --lane 2/3: every third case, for running side by side
let browser;
// a page whose clock is ours: pictures, timers and the time of day move only with FRAME(ms)
async function open(o) {
  o = o || {}; const cx = await browser.newContext({ viewport: o.size || { width: 390, height: 844 } }), p = await cx.newPage(); p.on('pageerror', (e) => fail('page error: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') fail('console: ' + m.text()); });
  await p.addInitScript(([s, k]) => {
    try { localStorage.clear(); localStorage.setItem(k, s); } catch (_) {}
    let clk = 1000, id = 1e6, next = []; const due = [], real = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window); performance.now = () => clk;
    window.requestAnimationFrame = (f) => { next.push(f); return 1; }; window.requestIdleCallback = () => 0;
    window.setTimeout = (f, ms) => { if (!window.OURS) return real(f, ms); due.push({ id: ++id, f, at: clk + (ms || 0) }); return id; };
    window.clearTimeout = (i) => { const n = due.findIndex((d) => d.id === i); if (n >= 0) due.splice(n, 1); else ct(i); };
    window.FRAME = (ms) => { clk += ms; for (let i = 0; i < due.length; i++) if (due[i].at <= clk) { const d = due.splice(i--, 1)[0]; d.f(); } const l = next; next = []; for (const f of l) f(clk); };
    setInterval(() => { if (!window.OURS) FRAME(50); }, 50);
  }, [J(SAVE(o.save)), KEY]);
  await p.goto(url); await p.waitForFunction(() => window.NOVA && NOVA.arrive && window.Stage && !document.getElementById('splash'), null, { timeout: 20000 }); p.done = () => cx.close();
  await p.evaluate(() => {
    const N = NOVA, G = N.G, held = {}; window.OURS = 1; let q = 1; Math.random = () => { R.rolls++; if (R.show) R.stolen[R.show] = (R.stolen[R.show] || 0) + 1; q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    window.R = { rolls: 0, show: '', stolen: {}, map: '', where: {},
      seed(n) { q = n; R.rolls = 0; }, boss: () => G.enemies.find((e) => e.boss && !e.host) || null,
      key(k, on) { if (!!held[k] !== !!on) { held[k] = on; window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k })); } },
      steer(x, y) { R.key('ArrowRight', x > 0.38); R.key('ArrowLeft', x < -0.38); R.key('ArrowDown', y > 0.38); R.key('ArrowUp', y < -0.38); },
      fly(map) { N.p5.force(map); G.state = 'menu'; document.getElementById('playBtn').click(); R.map = map; },
      find(key, map) {                            // the run, the wave and the number of the run in which this boss comes (first of two)
        const id = key + map; if (R.where[id]) return R.where[id]; for (const m of N.p5.MAPS) { if (map ? m.id !== map : m.mode === 'line' || !m.bosses.concat(m.ultras).some((d) => d.sprite === key)) continue; if (R.map !== m.id) R.fly(m.id);
          for (let r = 0; r < 16; r++) { G.runSeed = r; for (let w = 10; w <= 130; w += 10) if (N.bossKeysFor(w)[0] === key) return (R.where[id] = { map: m.id, w, r }); } } return null; },
      calmDown() { G.enemies.length = G.ebullets.length = G.hazards.length = G.gems.length = G.coins.length = G.caches.length = 0; G.bossesAlive = 0; G.bossWave = false; G.pendingLevels = 0; G.state = 'play'; G.slowT = 0; for (const i of ['levelup', 'cache', 'victory']) { const e = document.getElementById(i); if (e) e.classList.add('hidden'); } Stage.clear(); },
      bake(key) { const at = R.find(key); if (R.map !== at.map) R.fly(at.map); G.runSeed = at.r; Anim.boss(N.bossKeysFor(at.w)); let i = 0; while (Sprites.stats().rigQueue && i++ < 20000) Sprites.rigWork(50); return at; },      // its moving parts, as they are on a phone by the time it comes
      call(key, o) {                              // a fresh sky, the pilot in the middle, and the boss is announced. o: map, side (radians), arms, wide
        o = o || {}; const at = R.find(key, o.map); if (!at) throw new Error('no wave has ' + key); if (R.map !== at.map) R.fly(at.map); const P = G.player; R.calmDown(); R.steer(0, 0); G.runSeed = at.r; P.x = P.y = 0; P.maxHp = P.hp = 400; P.weapons = o.arms || []; P.statLvl = {}; P.mods = []; P.shield = 0; P.invuln = 0;
        N.save.view = o.wide ? 1 : 0; G.zoom = 1; G.wave = at.w - 1; G.sector = at.w / 10 - 1; G.waveT = 0; for (let i = 0; i < 240; i++) { G.enemies.length = G.ebullets.length = 0; G.waveT = 0; N.step(1 / 60); } G.enemies.length = 0; P.x = P.x || 0; if (o.line && o.px != null) P.x = o.px;
        if (o.pre) o.pre(); N.arrive.side = o.side == null ? null : o.side; N.advanceWave(); N.arrive.side = null; const b = R.boss(); if (!b || (b.sk || b.pk || b.type) !== key) throw new Error(key + ' did not come: ' + (b && (b.sk || b.pk || b.type))); return b; },
      live(b) { const P = G.player; P.hp = P.maxHp; P.xp = 0; P.xpNext = 1e12; if (b) { b.hp = b.maxHp; b.dmg = 0; } G.pendingLevels = 0; if (G.state === 'levelup' || G.state === 'cache') { G.state = 'play'; for (const i of ['levelup', 'cache']) document.getElementById(i).classList.add('hidden'); } },
      rect(line) { const z = G.zoom, top = Math.min(N.arrive.ARR.top, innerHeight * 0.17); return [0, line === 'hud' ? 0 : top, innerWidth, innerHeight]; },
      spot(e) { const z = G.zoom; return [(e.x - G.camX - innerWidth / 2) * z + innerWidth / 2, (e.y - G.camY - innerHeight / 2) * z + innerHeight / 2, e.r * z]; },
      out(e) { const [x, y, r] = R.spot(e), [a, b, c, d] = R.rect(); return Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - d)) - r; },                                           // px from its edge to the view; below 0 it is in
      over(e) { const [x, y, r] = R.spot(e), [a, b, c, d] = R.rect('hud'); return Math.max(a - (x - r), b - (y - r), x + r - c, y + r - d); },                                                   // px of it that still stick out of the screen
      fires: (b) => (b.bp ? b.bp.phase !== 'idle' : false) || G.ebullets.some((s) => s.src === b && !s.dead) || G.hazards.some((h) => h.src === b && !h.done) };
    for (const f of ['enter', 'fall', 'begin', 'tick', 'sky', 'over', 'pose', 'cut', 'shift', 'fade', 'bar', 'left', 'show']) { const g = Stage[f]; Stage[f] = function () { const was = R.show; R.show = f; try { return g.apply(this, arguments); } finally { R.show = was; } }; }
  });
  return p;
}
const T = {};

// one arrival on the rules' own clock, no pictures
const ARRIVE = (L) => { const N = NOVA, G = N.G, A = N.arrive.ARR, bad = [], S = 1 / 60; let n = 0, worst = 0, first = 0;
  for (const c of L) { const b = R.call(c.key, c), P = G.player, a = b.arr, u = !!b.ultra, come = u ? A.comeU : A.come, hush = u ? A.hushU : A.hush, who = c.key + ' ' + J1(c); let t = 0, seen = -1, gap = 1e9, early = 0, soon = 0, warn = -1, esc = 0, wait = 0, stick = null, mid = null, atk = b.atkCD; n++;
    while (t < come + hush + 1.4) { const d = Math.hypot(b.x - P.x, b.y - P.y) || 1, v = c.how === 'flee' ? -1 : c.how === 'at' ? 1 : 0; R.steer((b.x - P.x) / d * v, (b.y - P.y) / d * v); R.live(b); atk = b.atkCD; N.step(S); t += S; if (!b.arr && !seen) break;
      const out = R.out(b), k = b.arr ? b.arr.k : 9; if (seen < 0) { if (k >= 0) { seen = t; worst = Math.max(worst, Math.abs(out)); if (!a.maw && Math.abs(out) > 16) bad.push(who + ': ' + out.toFixed(0) + ' px from the view when it should come in'); } else { if (out < early) early = out; for (const e of G.enemies) if (e !== b && !e.host && a.esc && a.esc.includes(e) && R.out(e) < -2) esc++; } }
      if (k < hush) { if (R.fires(b)) soon++; if (seen >= 0) gap = Math.min(gap, Math.hypot(b.x - P.x, b.y - P.y) - b.r - P.r); }
      else { if (stick == null) { wait = Math.hypot(b.x - P.x, b.y - P.y); stick = R.over(b); const s = R.spot(b), q = R.rect('hud'); mid = Math.max(q[0] - s[0], q[1] - s[1], s[0] - q[2], s[1] - q[3]); } if (warn < 0 && (b.bp ? b.bp.phase !== 'idle' : b.atkCD > atk + 0.2 || b.chargeT > 0)) warn = t - seen - hush; } }
    if (seen < 0) { bad.push(who + ': never in view'); continue; } if (Math.abs(seen - come) > S * 1.6) bad.push(who + ': in view after ' + seen.toFixed(2) + ' s, not ' + come); if (early < -3) bad.push(who + ': ' + (-early).toFixed(0) + ' px of it in view before its time'); if (esc) bad.push(who + ': its escort is in view before it');
    if (soon) bad.push(who + ': attacks while it holds its fire'); const far = wait > (c.key === 'f_ram' ? 440 : 600);      // on a big screen in the wide view it has to come closer first if (c.how === 'stand' && (warn < 0 || warn > (b.bp ? 0.06 : 1.1)) && !far) bad.push(who + ': first warning ' + (warn < 0 ? 'never' : warn.toFixed(2) + ' s late')); first = Math.max(first, warn);
    if (c.how === 'stand' && !c.line) { if (stick > (a.dir && b.segs ? 20 : 2)) bad.push(who + ': ' + stick.toFixed(0) + ' px of it still out of the screen when it may attack'); if (gap < 20) bad.push(who + ': ' + gap.toFixed(0) + ' units from a ship that stands still'); } if (c.how === 'flee' && !c.line && mid > 0) bad.push(who + ': lost behind a ship that flees, ' + mid.toFixed(0) + ' px'); }
  R.steer(0, 0); return { bad, n, worst, first }; function J1(c) { return [innerWidth + 'x' + innerHeight, c.wide ? 'wide' : 'normal', c.side == null ? '' : ['right', 'bottom', 'left', 'top'][Math.round(c.side / Math.PI * 2)], c.how].join(' '); } };
T.times = async () => { let n = 0, worst = 0; const Q = [[390, 844], [640, 360], [1280, 800]];
  await Promise.all(Q.map(async ([w, h], i) => { const p = await open({ size: { width: w, height: h } }); for (const set of [FRONT, VEIL]) { const L = []; for (const key of set) for (let s = 0; s < 4; s++) if (!/^[uv]_/.test(key) || s % 2 === (h > w ? 1 : 0)) for (const wide of [0, 1]) for (const how of wide || i ? ['stand'] : ['stand', 'flee', 'at']) L.push({ key, side: s * Math.PI / 2, wide, how });
    const r = await p.evaluate(ARRIVE, mine(L)); r.bad.forEach(fail); n += r.n; worst = Math.max(worst, r.worst); } await p.done(); })); return n + ' arrivals, at most ' + worst.toFixed(1) + ' px off the edge';
};
T.line = async () => { let n = 0; const p = await open({}), keys = await p.evaluate(() => { const m = NOVA.p5.MAPS.find((x) => x.mode === 'line'); return m.bosses.concat(m.ultras).map((d) => d.sprite); });
  const r = await p.evaluate(ARRIVE, mine([...new Set(keys)].map((key) => ({ key, map: 'line', line: 1, how: 'stand' })))); r.bad.forEach(fail); n += r.n; await p.done(); return n + ' arrivals'; };

// pictures: the run, its show and the canvas as the game itself draws them
const PICS = ({ L, fps, kill, until }) => { const N = NOVA, G = N.G, bad = [], cv = document.getElementById('game') || document.querySelector('canvas'), c = cv.getContext('2d'); let n = 0, depth = 0; const sv = c.save, rs = c.restore; c.save = function () { depth++; return sv.call(c); }; c.restore = function () { depth--; return rs.call(c); };
  const state = () => { const m = c.getTransform(); return [m.a, m.b, m.c, m.d, m.e, m.f, c.globalAlpha, c.globalCompositeOperation, c.getLineDash().length, c.shadowBlur].join(); }; N.render(); const clean = state();
  for (const key of L) { R.bake(key); const b = R.call(key, { side: n % 4 * Math.PI / 2 }); let t = 0, dead = -1, cards = 0, falls = 0; const q = Math.round(60 / fps); depth = 0;
    while (t < until) { if (dead < 0) R.live(b); R.steer(Math.sin(t * 1.7), Math.cos(t * 1.3)); for (let i = 0; i < q; i++) { if (G.state === 'play') N.step(1 / 60); Stage.tick(1 / 60, 1 / 60); } t += q / 60; if (dead < 0 && t >= kill) { N.killEnemy(b); dead = t; }
      Stage.show(); N.render(); n++; if (depth) { bad.push(key + ' at ' + t.toFixed(2) + ' s: ' + depth + ' times more saved than restored'); depth = 0; } const s = state(); if (s !== clean) { bad.push(key + ' at ' + t.toFixed(2) + ' s: the canvas comes back as ' + s); c.setTransform(1, 0, 0, 1, 0, 0); break; }
      if (!document.getElementById('bossCard').classList.contains('hidden')) cards++; if (Stage._F.length) falls++; }
    R.seen = R.seen || {}; R.seen[key] = [cards, falls]; R.steer(0, 0); if (Stage._L.length || Stage._F.length) bad.push(key + ': its show is not over ' + (until - kill).toFixed(1) + ' s after its fall'); }
  for (const f in R.stolen) bad.push('Stage.' + f + ' draws ' + R.stolen[f] + ' random numbers of the game'); c.save = sv; c.restore = rs; return { bad, n, seen: R.seen }; };
const LOOKS = [['original', {}], ['comic', { theme: 'comic' }], ['tarot', { theme: 'tarot' }], ['calm', { settings: { gfx: 'high', reducedFx: 1, bossShow: 1 } }], ['off', { settings: { gfx: 'high', reducedFx: 0, bossShow: 0 } }], ['low', { settings: { gfx: 'low', reducedFx: 0, bossShow: 1 } }]];
T.looks = async () => { let n = 0; const Q = mine(LOOKS).slice(), one = async () => { for (let q; (q = Q.shift());) { const [name, save] = q, p = await open({ save }); await p.evaluate(() => NOVA.render());
      const r = await p.evaluate(PICS, { L: ALL, fps: 12, kill: 5.2, until: 9.4 }); r.bad.forEach((m) => fail(name + ': ' + m)); n += r.n; for (const k of ALL) { const [c, f] = r.seen[k]; if ((c > 0) !== (name !== 'off')) fail(name + ', ' + k + ': the name card is on ' + c + ' pictures'); if ((f > 0) !== (name !== 'off' && name !== 'calm')) fail(name + ', ' + k + ': its fall is on ' + f + ' pictures'); } await p.done(); } };
  await Promise.all([one(), one(), one()]); return n + ' pictures'; };

// a flight by hand: the same steps every time, and at the end everything that counts as one line of text
const FLIGHT = ({ key, fps, secs }) => { const N = NOVA, G = N.G, arms = [{ key: 'blaster', level: 5, _cd: 0 }, { key: 'missile', level: 3, _cd: 0 }, { key: 'orbit', level: 3, _cd: 0 }]; R.find(key); R.seed(77); R.call(key, { arms, pre: () => { G.player.damageMult = 1; G.time = 100; R.seed(4711); } }); const P = G.player, b = R.boss(); b.hp = b.maxHp = 260; let t = 0;
  for (let i = 0; i < secs * 60; i++) { P.hp = P.maxHp; P.xp = 0; P.xpNext = 1e12; R.steer(Math.sin(i / 40), Math.cos(i / 55)); if (G.state !== 'play') { G.state = 'play'; for (const q of ['levelup', 'cache']) document.getElementById(q).classList.add('hidden'); } N.step(1 / 60); if (fps && i % Math.round(60 / fps) === 0) { Stage.tick(1 / fps, 1 / fps); Stage.show(); N.render(); } }
  R.steer(0, 0); const f = (v) => Math.round(v * 1e6); return JSON.stringify([R.rolls, b.dead, f(P.x), f(P.y), G.kills, G.wave, f(G.runCoins), G.enemies.length, G.ebullets.length, G.enemies.reduce((a, e) => a + f(e.x) % 9973 + f(e.y) % 9973 + f(e.hp) % 9973, 0), G.hazards.length]); };
T.same = async () => { const V = [['no pictures', {}, 0], ['pictures', {}, 10], ['calm', { settings: { gfx: 'high', reducedFx: 1, bossShow: 1 } }, 10], ['switched off', { settings: { gfx: 'high', reducedFx: 0, bossShow: 0 } }, 10], ['Comic', { theme: 'comic' }, 6]], keys = mine(ALL), got = {};
  await Promise.all([[0, 1], [2, 3], [4]].map(async (q) => { for (const i of q) { const [name, save, fps] = V[i], p = await open({ save }); got[name] = {}; for (const key of keys) got[name][key] = await p.evaluate(FLIGHT, { key, fps, secs: 10 }); await p.done(); } }));
  let dead = 0; for (const key of keys) { if (/^\[\d+,true/.test(got['no pictures'][key])) dead++; for (const [name] of V) if (got[name][key] !== got['no pictures'][key]) fail(key + ', ' + name + ': ' + got[name][key] + ', not ' + got['no pictures'][key]); } if (dead < keys.length * 0.6) fail('only ' + dead + ' of ' + keys.length + ' bosses fell in their flight'); return keys.length + ' bosses, ' + dead + ' of them fell'; };

T.switch = async () => {
  const p = await open({ save: { theme: '' } }); const r = await p.evaluate(() => { const N = NOVA, G = N.G, out = [], yes = (w, ok) => { if (!ok) out.push(w); }, $ = (i) => document.getElementById(i);
    const arrive = (key) => { let card = 0, say = ''; R.bake(key); $('toast').innerHTML = ''; const b = R.call(key); say = $('toast').textContent.trim(); for (let i = 0; i < 300; i++) { R.live(b); FRAME(1000 / 60); if (!$('bossCard').classList.contains('hidden')) card = Math.max(card, +getComputedStyle($('bossCard')).opacity || 0); } N.killEnemy(b); FRAME(1000 / 60); const fall = Stage._F.length; return { card, say, fall, name: $('bossCard').getAttribute('aria-label') || '' }; };
    yes('the switch is on by default: ' + N.save.settings.bossShow, $('setBoss').checked || N.save.settings.bossShow === 1); let a = arrive('f_ion'); yes('on: ' + JSON.stringify(a), a.card > 0.9 && a.fall === 1 && !/ION WARDEN/i.test(a.say) && /Ion Warden/i.test(a.name));
    G.state = 'menu'; $('menu').classList.remove('hidden'); $('settingsBtn').click(); const box = $('setBoss'); yes('Settings show it on', box.checked); yes('the row: ' + box.closest('label').textContent, /Full boss entrances.*Off: a sign at the edge and one line of text/.test(box.closest('label').textContent.replace(/\s+/g, ' '))); box.click(); yes('not kept', N.save.settings.bossShow === 0); document.querySelectorAll('#settings [data-close]').forEach((b) => b.click());
    R.map = ''; R.where = {}; a = arrive('f_ion'); yes('off: ' + JSON.stringify(a), a.card === 0 && a.fall === 0 && /ION WARDEN/i.test(a.say)); a = arrive('u_warden'); yes('off, a finale: ' + JSON.stringify(a), a.card === 0 && a.fall === 0 && /The Warden/i.test(a.say));
    box.click(); yes('not kept, on', N.save.settings.bossShow === 1); a = arrive('f_ion'); yes('on again: ' + JSON.stringify(a), a.card > 0.9 && a.fall === 1); return { out }; }); r.out.forEach(fail); await p.done(); return 'on, off, on';
};

T.rest = async () => {
  const p = await open({}), r = await p.evaluate((ALL) => { const N = NOVA, G = N.G, out = [], yes = (w, ok) => { if (!ok) out.push(w); }, $ = (i) => document.getElementById(i), had = {}; let n = 0;
    for (const key of ALL) { const b = R.call(key), P = G.player; let i = 0, mine = [];      // until something of its own is under way
      for (; i < 60 * 16; i++) { R.live(b); N.step(1 / 60); mine = G.hazards.filter((h) => h.src === b && !h.done).concat(G.ebullets.filter((s) => s.src === b && !s.dead)); if (mine.length >= 2 || (mine.length && i % 20 === 19 && b.bp && b.bp.phase === 'act')) break; }
      if (mine.length) { had[key] = mine.length; n++; } G.enemies = G.enemies.filter((e) => e === b || e.host === b); G.hazards = G.hazards.filter((h) => h.src === b); G.ebullets = G.ebullets.filter((h) => h.src === b); N.killEnemy(b); for (const h of mine) if (!h.dead && !h.done && !(h.type === 'tide' && h.hit && h.life <= 0.3001)) out.push(key + ': ' + (h.type || 'a shot') + ' goes on after its fall');
      P.invuln = 0; P.shield = 0; P.hp = P.maxHp; const hp = P.hp; for (i = 0; i < 90; i++) { G.enemies = G.enemies.filter((e) => e.dead); G.ebullets = G.ebullets.filter((s) => s.src === b); if (G.state === 'play') N.step(1 / 60); } if (G.state === 'play' && P.hp < hp) out.push(key + ': the pilot is still hurt by it (' + (hp - P.hp).toFixed(0) + ')'); }
    return { out, n, had }; }, ALL); r.out.forEach(fail); if (r.n < 7) fail('only ' + r.n + ' bosses had anything under way: ' + J(r.had));
  const q = await p.evaluate(() => { const N = NOVA, G = N.G, out = [], yes = (w, ok) => { if (!ok) out.push(w); }, $ = (i) => document.getElementById(i), look = () => JSON.stringify([Stage._L.map((s) => [s.k, s.t, s.X, s.Y]), Stage._F.map((f) => f.t), Stage._B.map((b) => b.t), Stage.jolt, $('bossCard').innerHTML, $('bossCard').style.opacity]);
    R.bake('f_ram'); const b = R.call('f_ram'); for (let j = 0; j < 150; j++) { R.live(b); FRAME(1000 / 60); } $('pauseBtn').click(); FRAME(16); const a = look(); for (let j = 0; j < 40; j++) FRAME(1000 / 60); yes('the pause does not stop the entrance', G.paused || G.state !== 'play' ? look() === a : false); yes('no card in the pause: ' + a.slice(0, 80), Stage._L.length === 1);
    $('resumeBtn').click(); for (let j = 0; j < 60; j++) { R.live(b); FRAME(1000 / 60); } N.killEnemy(b); for (let j = 0; j < 20; j++) FRAME(1000 / 60); yes('its fall is not on', Stage._F.length === 1); $('pauseBtn').click(); FRAME(16); const f = look(); for (let j = 0; j < 40; j++) FRAME(1000 / 60); yes('the pause does not stop the fall', look() === f); $('resumeBtn').click();
    for (let j = 0; j < 330; j++) { G.enemies.length = 0; R.live(); FRAME(1000 / 60); } yes('left over: ' + [Stage._L.length, Stage._F.length, Stage._B.length], !Stage._L.length && !Stage._F.length && !Stage._B.length); yes('the card stays', $('bossCard').classList.contains('hidden')); yes('the picture stays sunk: ' + Stage.jolt, Math.abs(Stage.jolt) < 0.1); yes('the run stays slow: ' + Stage.pace, Stage.pace === 1);
    R.call('f_eye'); for (let j = 0; j < 160; j++) { R.live(R.boss()); FRAME(1000 / 60); } yes('no card for the next boss', !$('bossCard').classList.contains('hidden')); R.fly('frontier'); FRAME(16); yes('a new run starts with the old card', $('bossCard').classList.contains('hidden') && !Stage._L.length); return { out }; }); q.out.forEach(fail); await p.done(); return r.n + ' bosses had something under way';
};

T.victory = async () => { const say = [];
  for (const [name, save, key, slow] of [['Frontier', {}, 'u_overlord', 1], ['Veil', {}, 'v_leviathan', 1], ['calm', { settings: { gfx: 'high', reducedFx: 1, bossShow: 1 } }, 'u_overlord', 0], ['switched off', { settings: { gfx: 'high', reducedFx: 0, bossShow: 0 } }, 'u_overlord', 0]]) {
    const p = await open({ save }), r = await p.evaluate(({ key, slow }) => { const N = NOVA, G = N.G, out = [], yes = (w, ok) => { if (!ok) out.push(w); }, $ = (i) => document.getElementById(i), $b = $('waveBanner'), at = R.bake(key); yes('its wave is ' + at.w, at.w === 40); for (let i = 0; i < 30; i++) FRAME(16);
      const go = () => { R.bake(key); const b = R.call(key); for (let j = 0; j < 290; j++) { R.live(b); FRAME(1000 / 60); } $b.innerHTML = ''; G.enemies = G.enemies.filter((e) => e === b || e.host === b); N.killEnemy(b); return b; }; go(); let t = 0, told = -1, pace = 1, fell = -1, panel = -1; for (let j = 0; j < 700; j++) { FRAME(1000 / 60); t += 1 / 60; pace = Math.min(pace, Stage.pace); if (fell < 0 && !Stage._F.some((f) => f.t < f.d.fall.T)) fell = t; if (told < 0 && /EXPEDITION COMPLETE/.test($b.textContent)) told = t; if (panel < 0 && !$('victory').classList.contains('hidden')) panel = t; }
      yes('state ' + G.state, G.state === 'victory'); yes('the celebration comes ' + told.toFixed(2) + ' s after the last hit, the last blow after ' + fell.toFixed(2), slow ? told >= fell && told < fell + 0.7 && told > 1.5 : told >= 0 && told < 0.1); yes('the run slows down to ' + pace, slow ? pace < 0.4 : pace === 1); yes('the victory screen comes ' + (panel - told).toFixed(2) + ' s after it', panel > told + 2 && panel < told + 3); yes('left over: ' + [Stage._L.length, Stage._F.length, Stage.pace], !Stage._F.length && Stage.pace === 1);
      // whoever is in another run by then hears nothing of it
      R.map = ''; R.where = {}; R.find(key); go(); for (let j = 0; j < 12; j++) FRAME(1000 / 60); R.fly('frontier'); $b.innerHTML = ''; let called = 0; for (let j = 0; j < 500; j++) { R.live(); G.player.invuln = 1; FRAME(1000 / 60); if (/EXPEDITION COMPLETE/.test($b.textContent) || !$('victory').classList.contains('hidden')) called = 1; } yes('the old victory calls in the new run', !called); return { out, told, fell }; }, { key, slow });
    r.out.forEach((m) => fail(name + ': ' + m)); say.push(name + ' ' + r.told.toFixed(1) + ' s'); await p.done(); } return 'celebration after ' + say.join(', ');
};

T.twins = async () => {
  const p = await open({}), r = await p.evaluate(() => { const N = NOVA, G = N.G, A = N.arrive.ARR, out = [], yes = (w, ok) => { if (!ok) out.push(w); }, $ = (i) => document.getElementById(i); N.p3.setRung(10, true); R.fly('frontier'); N.p3.setRung(null, true); const names = [];
    for (let run = 0; run < 4; run++) { R.calmDown(); G.runSeed = run; G.wave = 39; G.sector = 3; G.waveT = 0; Anim.boss(N.bossKeysFor(40)); let i = 0; while (Sprites.stats().rigQueue && i++ < 20000) Sprites.rigWork(50); for (i = 0; i < 20; i++) { G.enemies.length = 0; G.waveT = 0; FRAME(1000 / 60); } N.advanceWave(); const B = G.enemies.filter((e) => e.boss && !e.host); yes('run ' + run + ': ' + B.length + ' bosses', B.length === 2); if (B.length !== 2) break;
      const gap = Math.abs(Math.atan2(Math.sin(B[0].arr.a - B[1].arr.a), Math.cos(B[0].arr.a - B[1].arr.a))); yes('run ' + run + ': both from one side', gap > 1.5); let t = 0, seen = [0, 0], cards = new Set(); while (t < 4.4) { B.forEach((b) => R.live(b)); FRAME(1000 / 60); t += 1 / 60; B.forEach((b, j) => { if (!seen[j] && b.arr && b.arr.k >= 0) seen[j] = t; }); if (!$('bossCard').classList.contains('hidden')) cards.add(document.querySelector('#bossCard .bc-n').textContent); }
      yes('run ' + run + ': in view after ' + seen.map((v) => v.toFixed(2)), seen.every((v) => Math.abs(v - A.comeU) < 0.06)); yes('run ' + run + ': the card says ' + [...cards], cards.size === 1 && [...cards][0].includes(' + ')); names.push([...cards][0]);
      G.enemies = G.enemies.filter((e) => B.includes(e)); N.killEnemy(B[0]); let p1 = 1; for (i = 0; i < 90; i++) { R.live(B[1]); FRAME(1000 / 60); p1 = Math.min(p1, Stage.pace); } yes('run ' + run + ': slow motion at the first fall (' + p1 + ')', p1 === 1 && G.state === 'play'); N.killEnemy(B[1]); let p2 = 1; for (i = 0; i < 90; i++) { FRAME(1000 / 60); p2 = Math.min(p2, Stage.pace); } yes('run ' + run + ': no slow motion at the last fall (' + p2 + ', ' + G.state + ')', p2 < 0.4 && (run || G.state === 'victory'));      // (a run is won once)
      for (i = 0; i < 20; i++) FRAME(50); G.state = 'play'; }
    return { out, names }; }); r.out.forEach(fail); await p.done(); return r.names.join(', ');
};

T.wild = async () => {
  const p = await open({}), r = await p.evaluate(() => { const N = NOVA, G = N.G, W = N.arrive.WILD, out = [], say = [], yes = (w, ok) => { if (!ok) out.push(w); }, $ = (i) => document.getElementById(i);
    for (const key of ['f_ion', 'u_warden', 'b_matron', 'v_kraken']) { const b = R.call(key); let t = 0, seen = -1, told = -1, hits = [], was = b.bp ? b.bp.phase : b.atkCD, tele = [], ph = 0; $('toast').innerHTML = '';
      while (t < 260) { const P = G.player, d = Math.hypot(b.x - P.x, b.y - P.y) || 1; R.steer(-(b.y - P.y) / d + (b.x - P.x) / d * (d > 300 ? 0.8 : -0.5), (b.x - P.x) / d + (b.y - P.y) / d * (d > 300 ? 0.8 : -0.5)); R.live(b); G.enemies = G.enemies.filter((e) => e === b || e.host === b); N.step(1 / 60); t += 1 / 60; if (seen < 0 && b.arr && b.arr.k >= 0) seen = t; if (told < 0 && /LOSES CONTROL/.test($('toast').textContent)) told = t - seen;
        if (b.bp) { const q = b.bp.phase; if (q === 'tele' && was !== 'tele') { hits.push(t - seen); ph = t; } if (was === 'tele' && q !== 'tele') tele.push([ph - seen, t - ph]); was = q; } else { if (b.atkCD > was + 0.2) hits.push(t - seen); was = b.atkCD; } if (t - seen > 89.5 && t - seen < 89.9 && b.wild) out.push(key + ': it loses control too early'); }
      const gap = (a, z) => { const h = hits.filter((x) => x >= a && x < z); return h.length > 1 ? (h[h.length - 1] - h[0]) / (h.length - 1) : 99; }, g0 = gap(20, 90), g1 = gap(190, 258); yes(key + ': it says so after ' + told.toFixed(1) + ' s', Math.abs(told - W.after) < 0.3); yes(key + ': attacks every ' + g0.toFixed(1) + ' s before and every ' + g1.toFixed(1) + ' s after', g1 < g0 * 0.9); yes(key + ': wild is ' + b.wild, Math.abs(b.wild - Math.min(W.most, (t - seen - W.after) / W.per)) < 0.1);
      if (tele.length > 4) { const m = (l) => l.reduce((a, x) => a + x[1], 0) / l.length, e = m(tele.filter((x) => x[0] < 90)), l = m(tele.filter((x) => x[0] > 150)); yes(key + ': its warnings last ' + l.toFixed(2) + ' s, not ' + e.toFixed(2), Math.abs(l - e) < 0.12); } say.push(key + ' ' + g0.toFixed(1) + ' → ' + g1.toFixed(1) + ' s');
      const n = R.call(key); yes(key + ': the next one starts wild', !n.wild && !n.upT); }
    return { out, say }; }); r.out.forEach(fail); await p.done(); return r.say.join(', ');
};

(async () => {
  browser = await chromium.launch(); const only = args.only ? args.only.split(',') : Object.keys(T); let code = 0; for (const k of only) if (!T[k]) { console.log('no part ' + k + '; parts: ' + Object.keys(T)); process.exit(2); }
  for (const k of only) { const t = Date.now(); bad.length = 0; let say = ''; try { say = await T[k](); } catch (e) { fail(e.message.split('\n')[0]); }
    console.log(`${bad.length ? 'FAIL' : 'PASS'} ${k}${say ? ' (' + say + ')' : ''} ${Math.round((Date.now() - t) / 1000)} s${bad.length ? '\n  ' + bad.slice(0, 16).join('\n  ') + (bad.length > 16 ? '\n  … and ' + (bad.length - 16) + ' more' : '') : ''}`); if (bad.length) code = 1; }
  await browser.close(); process.exit(code);
})();
