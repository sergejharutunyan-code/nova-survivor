// Random taps, keys and scrolls over the whole game, menus and runs: finds errors, broken values and dead screens that no script looks for.
//   node tools/bot/monkey.js [--seeds 1,2,3] [--actions 1500] [--size 360x640|640x360|1280x720] (default: a different size per seed) [--theme comic|tarot] [--real 1] [--jumpy 1] [--root DIR]
// --theme starts in a printed look (3.2; the monkey also finds the tiles in Settings). --real 1 clicks with the mouse, so the pictures between the
// screens run too, and keys, clicks and scrolls fall into them; slower: some 8 actions a second.
// --jumpy 1 gives every fifth frame a wrong time, too old or too late, as a busy phone does after a tap.
// Seeds: odd = a save that owns everything, even = a new player, every third with a part-filled Flight Log, every fourth on the Veil, every fourth on the bonus map. Every 400 actions the game restarts
// with what it stored. FAIL on a page or console error, a save that NOVA.p4.check() rejects, negative or broken coins or keys, "undefined",
// "NaN" or "[object" on a visible screen, or a screen without a button that works. The save reset and the file buttons are left alone.
'use strict';
const H = require('./weekly.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const SEEDS = String(arg('seeds', '1,2,3')).split(',').map(Number), N = +arg('actions', 1500), SIZES = ['360x640', '640x360', '1280x720'];

async function act([r, r2, r3, real]) {            // one action, in the page → { did, st, none, at: where the mouse shall click }
  const G = NOVA.G, on = (id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden'); };
  const spot = (e) => { const b = (e.classList.contains('mi') && e.querySelector('.t-label, .sb-label, .b-label') || e).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.width, b.height]; };   // a card of the Tarot hand lies partly under its neighbour: its name
  const vis = (e) => { const [x, y, w, h] = spot(e); if (w < 2 || h < 2) return false;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false; const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
  const press = (id, did) => { const e = document.getElementById(id); if (e && vis(e)) { if (!real) e.click(); return { did, st: G.state, at: real && spot(e) }; } return null; };
  const scroll = () => { for (const s of document.querySelectorAll('.screen:not(.hidden)')) if (s.scrollHeight > s.clientHeight + 4) s.scrollTop = r2 * s.scrollHeight; };
  if (r < 0.05) { const k = ['Escape', 'Enter', ' ', 'p', '1', '2', '3', 'ArrowUp'][Math.floor(r2 * 8)];
    (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: k })); return { did: 'key ' + k, st: G.state }; }
  if (r < 0.10) { scroll(); return { did: 'scroll', st: G.state }; }
  if (r < 0.25 && G.state === 'menu') { const x = r2 < 0.3 && NOVA.p4.weekly.open() && !document.querySelector('.screen.overlay:not(.hidden)') ? (NOVA.p4.weekly.tab(), { did: 'weekly tab', st: G.state }) : press('playBtn', 'PLAY'); if (x) return x; }
  if (r < 0.35 && G.state === 'pause') { const x = press('resumeBtn', 'resume'); if (x) return x; }
  if (r < 0.75 && G.state === 'play') {            // fly on; now and then jump to a late wave, or die
    for (let i = 0; i < 300 && G.state === 'play'; i++) NOVA.step(1 / 60, 1);
    if (r2 < 0.12 && G.state === 'play') { G.enemies.length = 0; G.bossesAlive = 0; G.bossWave = false; while (G.wave < 36 * r3 + 3) { G.wave++; G.runWaves++; } G.waveT = 1e9; return { did: 'jump', st: G.state }; }
    if (r2 > 0.9 && G.state === 'play') { G.player.phoenixUsed = true; for (let i = 0; i < 40 && G.state === 'play'; i++) { G.player.invuln = 0; G.player.shield = 0; G.player.hp = 0.01; NOVA.hurtPlayer(1e9); } return { did: 'die', st: G.state }; }
    return { did: 'fly', st: G.state };
  }
  const el = [...document.querySelectorAll('button:not(:disabled), .shop-item[data-k], summary, input[type=checkbox], input[type=range], .card')].filter(vis);
  if (!el.length) { scroll(); return { did: 'nothing', st: G.state, none: 1 }; }
  const e = el[Math.floor(r2 * el.length)], id = String(e.id || e.dataset.wk || e.dataset.cos || e.className || e.tagName).slice(0, 30);
  if (/runlog|p4xFile|p4xOpen|reset|wipe/i.test(id)) return { did: 'skip ' + id, st: G.state };
  if (e.type === 'range') { e.value = String(r3 * 100); e.dispatchEvent(new Event('input', { bubbles: true })); } else if (real) return { did: id, st: G.state, at: spot(e) }; else e.click();
  return { did: id, st: G.state };
}
const look = () => { const s = NOVA.save, k = NOVA.p4.check(); return { ok: k.ok, why: k.ok ? '' : JSON.stringify(k).slice(0, 200), coins: s.coins, keys: s.crateKeys,
  broken: [...document.querySelectorAll('.screen:not(.hidden), #hud:not(.hidden)')].filter(e => /undefined|NaN|\[object/.test(e.innerText)).map(e => e.id + ': ' + (e.innerText.match(/.{0,30}(undefined|NaN|\[object).{0,20}/) || [''])[0]) }; };

const JUMPY = (seed) => { let a = seed * 7919 + 5 | 0; const R = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf(f.name !== 'frame' ? f : (t) => { const r = R(); f(r < 0.1 ? t - 900 * R() * R() : r < 0.2 ? t + 500 * R() : t); }); };
const GROUPS = {};
SEEDS.forEach((seed, n) => { GROUPS['seed ' + seed] = async () => {
  const [w, h] = String(arg('size', SIZES[n % 3])).split('x').map(Number), vp = { width: w, height: h };
  let a = seed * 7919; const R = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const base = H.clone(seed % 2 ? H.rich : H.newbie); base.muted = 1; if (arg('theme')) base.theme = arg('theme'); if (seed % 3 === 0) base.p4 = { fl: { lp: 20000, seen: 2, ret: 0 } };
  if (seed % 4 === 1) { base.map = 'veil'; base.maps = { veil: { open: 1 } }; }   // 3.0: starts on the second map
  if (seed % 4 === 2) { base.map = 'line'; base.maps = { veil: { open: 1, w: 12 }, line: { open: 1 } }; }   // 3.1: on the bonus map
  const wire = async (p) => { p.on('dialog', d => d.dismiss().catch(() => {})); await p.waitForTimeout(2400); return p; };   // the splash is gone
  let page = await wire(await H.open({ save: base, vp, noRaf: false, init: arg('jumpy') ? JUMPY : 0, arg: seed })), stuck = 0; const seen = {}, states = {}, bad = [];
  for (let i = 0; i < N && bad.length < 6; i++) {
    const x = await page.evaluate(act, [R(), R(), R(), !!arg('real')]).catch(e => ({ did: 'ERR', st: '?', err: String(e.message).slice(0, 160) }));
    if (x.at) await page.mouse.click(x.at[0], x.at[1]);
    seen[x.did] = 1; states[x.st] = (states[x.st] | 0) + 1; if (x.err) bad.push(i + ' ' + x.err);
    stuck = x.none ? stuck + 1 : 0; if (x.none) await page.waitForTimeout(150);
    if (stuck > 15) { bad.push(`${i} no button works in state ${x.st}: ` + await page.evaluate(() => [...document.querySelectorAll('.screen:not(.hidden)')].map(e => e.id).join(' '))); break; }
    if (i % 7 === 0) await page.waitForTimeout(25);
    if (i % 60 === 59) { const c = await page.evaluate(look); if (!c.ok || !isFinite(c.coins) || c.coins < 0 || !isFinite(c.keys) || c.keys < 0 || c.broken.length) bad.push(i + ' ' + JSON.stringify(c)); }
    if (i % 400 === 399) page = await wire(await H.restart(page, { vp, noRaf: false, init: arg('jumpy') ? JUMPY : 0, arg: seed }));
  }
  H.line(!bad.length, `seed ${seed} ${w}×${h}: ${N} random actions, ${Object.keys(seen).length} different ones`, bad.length ? bad.join(' | ') : JSON.stringify(states)); await H.done(page);
}; });
H.runGroups(GROUPS, 'MONKEY');
