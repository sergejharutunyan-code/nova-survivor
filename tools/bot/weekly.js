// The weekly challenge harness (Phase 4 spec 4.3.9). Everything runs in the real game; the generator, the ISO weeks and the result
// code are also written here a second time, straight from the spec, so the game is checked against something that is not itself.
//   node tools/bot/weekly.js [--root DIR] [--file nova-survivor.html] [--only gen,week,deals,fair,iso,pay,boot,codes,ui] [--write-golden]
//   gen    generation 1 is frozen: the 261 setups of 2026-W01 … 2030-W52 equal weekly-gen1.json, in 3 time zones
//   week   every calendar day of 2026-2030 belongs to its ISO week, in 3 time zones, at 00:00 and at 23:59
//   deals  the same choices see the same offers: 10 weeks × 2 different random streams, 8 hands with a reroll and a banish, the first cache
//   fair   the run starts the same for a new player and for a veteran with everything, ★ PURE selected or not: 6 weeks × 3 saves
//   iso    12 weekly runs change no record, no skip tier, no Board feat, no ladder, no mastery, no reference income; totals do count
//   pay    medals pay once a week, in exact coins; replays pay nothing; the best result stays; a new week starts from zero
//   boot   a weekly clear whose Collect never came is paid once at the next boot
//   codes  10,000 results survive the trip through a code, 2,000 damaged codes are refused; pasted messages, old and newer codes
//   ui     the Weekly tab, the results, callsign, rivals and past weeks; no countdown and no "missed" anywhere
// weekly-gen1.json is written once (--write-golden, from the generator below) and never changes: a difference is a bug in the game.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]; if (!a.startsWith('--')) continue;
  const v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) args[a.slice(2)] = true; else { args[a.slice(2)] = v; i++; }
}
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const URL = 'file://' + path.join(root, args.file || 'index.html');
const only = args.only ? String(args.only).split(',') : null, want = (g) => !only || only.includes(g);
const GOLD = path.join(__dirname, 'weekly-gen1.json'), KEY = 'nova_survivor_save_v2';

// ---- the spec, a second time (4.3.2, 4.3.3, 4.3.7)
const fnv = (s) => { let h = 0x811c9dc5; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
const mulberry = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DAY = 864e5, MON0 = Date.UTC(2025, 11, 29);
function isoOf(ms) {                               // a UTC midnight → its ISO week, by walking to the week's Thursday
  const d = new Date(ms), wd = d.getUTCDay() || 7, th = new Date(ms + (4 - wd) * DAY), y = th.getUTCFullYear();
  const w = Math.ceil(((th - Date.UTC(y, 0, 1)) / DAY + 1) / 7);
  return { id: y + '-W' + String(w).padStart(2, '0'), idx: Math.round((ms - (wd - 1) * DAY - MON0) / (7 * DAY)) };
}
const SHIPS = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'], ABIL = ['tempest', 'meteor', 'singularity', 'cryo', 'chrono', 'annihilate'];
const MUTS = ['horde', 'glass', 'elitehunt', 'biggame', 'wilddraft'], TWISTS = ['blitz', 'escort', 'surge', 'drought', 'overstock', 'wide', 'ironclad', 'hair'];
function gen1(id, idx) {
  const seed = fnv('nova-weekly|1|' + id), R = mulberry(seed), ship = SHIPS[(idx * 2 + 1) % 5], abil = ABIL[idx % 6];
  const mut = R() < 0.6 ? MUTS[Math.floor(R() * 5)] : null;
  let twist = TWISTS[Math.floor(R() * 8)];
  while (twist === 'wide' && (mut === 'wilddraft' || ship === 'sovereign')) twist = TWISTS[Math.floor(R() * 8)];
  return [id, ship, abil, mut, twist, fnv(JSON.stringify([1, ship, abil, mut, twist])) % 65536, seed % 4];
}
const WEEKS = []; for (let ms = MON0; isoOf(ms).id <= '2030-W52'; ms += 7 * DAY) { const k = isoOf(ms); WEEKS.push([k.id, k.idx]); }
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', CS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -_.';
const WPN = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'], FORKS = { nova: ['overpressure', 'sunder'], orbit: ['bulwark', 'twin'], laser: ['lance', 'chain'] };
function encode(r) {                               // BigInt instead of the game's bit strings
  let v = 0n, n = 0; const put = (x, b) => { v = (v << BigInt(b)) | BigInt(x); n += b; };
  put(1, 4); put(+r.id.slice(0, 4) - 2026, 7); put(+r.id.slice(6), 6); put(r.gen, 3); put(r.setup, 16); put(SHIPS.indexOf(r.ship), 4); put(r.cleared ? 1 : 0, 2);
  put(r.w, 6); put(Math.min(4095, r.t), 12); put(Math.min(65535, r.k), 16); put(r.wpn.length, 3);
  for (const w of r.wpn) { put(WPN.indexOf(w.key), 5); put(w.lv - 1, 3); put(w.evo ? 1 : 0, 1); put(w.fork ? FORKS[w.key].indexOf(w.fork) + 1 : 0, 2); }
  put(r.cs.length, 4); for (const c of r.cs) put(CS.indexOf(c), 6);
  const pad = (4 - n % 4) % 4, hex = (v << BigInt(pad)).toString(16).padStart((n + pad) / 4, '0');
  put(fnv('nova-rc1|' + hex) % 1048576, 20);
  const z = (5 - n % 5) % 5; v <<= BigInt(z); n += z;
  let out = ''; for (let i = n - 5; i >= 0; i -= 5) out += B32[Number((v >> BigInt(i)) & 31n)];
  return 'NW1-' + out.match(/.{1,5}/g).join('-');
}
const score = (r) => r.cleared ? 50000 + Math.max(0, 1500 - r.t) * 10 : (r.w - 1) * 1000 + Math.min(999, Math.floor(r.k / 10));
function randResult(R) {
  const g = gen1(...WEEKS[Math.floor(R() * WEEKS.length)]), n = 1 + Math.floor(R() * 7), keys = WPN.slice(), wpn = [];
  for (let i = 0; i < n; i++) { const key = keys.splice(Math.floor(R() * keys.length), 1)[0], lv = 1 + Math.floor(R() * 7); wpn.push({ key, lv, evo: lv === 7 && R() < 0.5, fork: FORKS[key] && lv >= 4 ? FORKS[key][R() < 0.5 ? 0 : 1] : null }); }
  let cs = ''; for (let i = 1 + Math.floor(R() * 10); i > 0; i--) cs += CS[Math.floor(R() * CS.length)];
  cs = cs.replace(/ +/g, ' ').trim() || 'A';
  const cleared = R() < 0.3;
  return { id: g[0], gen: 1, setup: g[5], ship: g[1], cleared, w: cleared ? 40 : 1 + Math.floor(R() * 40), t: Math.floor(R() * 4096), k: Math.floor(R() * 65536), wpn, cs };
}
if (args['write-golden']) {
  if (fs.existsSync(GOLD)) { console.error(GOLD + ' exists. Generation 1 is frozen: it is never written again.'); process.exit(1); }
  const R = mulberry(20260101), codes = Array.from({ length: 24 }, () => { const r = randResult(R); return [encode(r), r, score(r)]; });
  fs.writeFileSync(GOLD, '{ "gen": 1,\n  "fields": ["week", "ship", "ability", "mutator", "twist", "setup hash", "finale seed"],\n  "weeks": [\n'
    + WEEKS.map(w => '    ' + JSON.stringify(gen1(...w))).join(',\n') + '\n  ],\n  "codes": [\n' + codes.map(c => '    ' + JSON.stringify(c)).join(',\n') + '\n  ]\n}\n');
  console.log('wrote ' + WEEKS.length + ' weeks and ' + codes.length + ' codes to ' + GOLD); process.exit(0);
}

// ---- harness
let bad = 0, browser = null; const errors = [];
const line = (ok, name, info) => { if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${info ? ' · ' + info : ''}`); };
async function open(opt) {                         // → a page with the game booted on a save (null: a new player)
  opt = opt || {};
  const ctx = await browser.newContext({ viewport: opt.vp || { width: 390, height: 844 }, timezoneId: opt.tz || 'UTC', locale: 'en-US' });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (opt.save) await page.addInitScript(([k, s]) => { if (window.name !== 'seeded') { window.name = 'seeded'; localStorage.clear(); localStorage.setItem(k, s); } }, [KEY, JSON.stringify(opt.save)]);
  if (opt.noRaf !== false) await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });   // the game stands still unless a test steps it
  if (opt.now) await page.addInitScript((t) => { const RD = Date; window.__now = (x) => { t = x; };
    window.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }; }, opt.now);
  await page.goto(URL); await page.waitForFunction(() => window.NOVA && NOVA.p4 && NOVA.p4.weekly, null, { timeout: 20000 });
  await page.waitForTimeout(150);
  await page.evaluate(IN_PAGE);
  return page;
}
const done = (page) => page.context().close();
// helpers inside the page (window.T)
const IN_PAGE = `window.T = {
  rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  cid(c) { return c.kind + '.' + (c.key || '') + (c.fork ? '.' + c.fork : ''); },
  hand() { return NOVA.G.pendingCards.map(T.cid).join(' '); },
  collect() { document.getElementById('claimBtn').click(); },
  die() { const G = NOVA.G; G.player.invuln = 0; G.player.shield = 0; G.player.hp = 0.0001; for (let i = 0; i < 50 && G.state !== 'gameover'; i++) { G.player.phoenixUsed = true; G.player.invuln = 0; NOVA.hurtPlayer(1e9); } return G.state; },
  settle() { const G = NOVA.G; for (let i = 0; i < 400; i++) { if (G.state === 'levelup') NOVA.applyCard(G.pendingCards[0]); else if (G.state === 'cache') NOVA.p2.pickCache(-1); else break; } return G.state; },
  // through waves at full strength: nothing hurts the ship, everything dies; stops when stop() holds or the state is not 'play'
  play(stop, max) { const G = NOVA.G; for (let i = 0; i < (max || 60000); i++) { if (stop()) return true; if (G.state !== 'play') return false; G.player.invuln = 5; NOVA.step(1 / 60, 1); } return false; },
  toWave(w) { const G = NOVA.G; T.settle(); G.enemies.forEach(e => { e.dead = true; }); G.enemies.length = 0; G.bossesAlive = 0; G.bossWave = false; while (G.wave < w - 1) { G.wave++; G.runWaves++; } G.bestWave = Math.max(G.bestWave, G.wave); G.waveT = 1e9; NOVA.step(1 / 60, 1); T.settle(); return G.wave; },
  clear() { const G = NOVA.G; T.toWave(40); G.player.damageMult = 1e6; T.play(() => { T.settle(); for (const e of G.enemies.slice()) if (!e.dead && e.boss) NOVA.dealDamage(e, 1e12); return G.state === 'victory'; }, 20000); return G.state; },
}`;
const clone = (o) => JSON.parse(JSON.stringify(o));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// a new player of today (the flags keep the one-time migrations from treating it as an old save and unlocking everything): 1 ship, 4 + 4 slots
const newbie = { saveVer: 2, coins: 40, ships: ['vanguard'], ship: 'vanguard', muted: 1, p3v: 1, p3bv: 1, p35v: 1, p4v: 1, p35: { v: 1, ref: 400, pool: [], hp: { w: 0, p: 0, a: 0 }, abil: { lv: {}, eq: [] } }, lifeStats: { kills: 900, coins: 900, bosses: 1, runs: 3, bestTime: 260, bestLevel: 12, bestWeapons: 3, bestWave: 11 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 } };
const rich = {                                     // everything a player can own, and every switch in the "wrong" place for a fair start
  saveVer: 2, coins: 500000, crateKeys: 40, ships: SHIPS, ship: 'bastion', muted: 1, skipV: 2, maxWave: 90, skipMax: 31, startWave: 31, skipOn: true, speedSel: 4, adFree: 1, supporter: 1,
  meta: { might: 40, vitality: 40, swift: 30, greed: 40, magnet: 30, haste: 35 }, p2w: { coinDoubler: 1, megaDmg: 0, guardian: 0, vip: 0, arsenal: 0, gameSpeed: 0, speedPlus: 2 }, useCoinDoubler: true,
  relics: { dmg: 30, hp: 30, speed: 12, firerate: 20, magnet: 10, xp: 15, crit: 12 }, useRelics: true,
  lifeStats: { kills: 2e6, coins: 9e6, bosses: 2000, runs: 900, bestTime: 4000, bestLevel: 90, bestWeapons: 6, bestWave: 90, totalXp: 5e6, wavesPlayed: 30000 },
  unlockedWeapons: ABIL.concat('goldrush'), mastery: { evolved: ['blaster', 'spread', 'orbit', 'missile', 'nova', 'laser'], shipKills: {}, shipRuns: {}, shipBestTime: {}, shipBestLevel: {}, claimed: {} },
  exp: { clears: 90, cleanClears: 9, firstClear: 1770000000000, bestTime: 700, endlessBest: 90, ship: Object.fromEntries(SHIPS.map(s => [s, { clears: 18, best: 700 }])) },
  ladder: Object.fromEntries(SHIPS.map(s => [s, { c: [18, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1], p: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0] }])), rungSel: Object.fromEntries(SHIPS.map(s => [s, 7])), p3v: 1, playSec: 300000,
  unlocks: { module: ['optics', 'adrenal', 'bounty', 'resonance', 'chain', 'scrapper', 'leech', 'hardpoint', 'gravwell'], card: ['overdrive', 'heavy', 'salvager'], mutator: MUTS, variant: ABIL.concat('goldrush'), paint: SHIPS.map(s => s + '.shop'), rack: [] },
  varSel: Object.fromEntries(ABIL.map(k => [k, 1])), paintSel: Object.fromEntries(SHIPS.map(s => [s, s + '.shop'])), rack: { banish: 1, lock: 1, skip: 1, reroll: 1 }, mutSel: 'horde',
  p35v: 1, p35: { v: 1, ref: 24000, pool: WPN, hp: { w: 2, p: 2, a: 2 }, abil: { lv: Object.fromEntries(ABIL.map(k => [k, 10])), eq: ['meteor', 'tempest', 'singularity'] } }, fs: { boss: 1, death: 1, hint: 1, dot: 0 },
};
const pure = Object.assign(clone(rich), { useMeta: false, useRelics: false, useCoinDoubler: false, mutSel: null, startWave: 1 });
const TZ = ['UTC', 'America/Los_Angeles', 'Pacific/Auckland'];

const GROUPS = {
  async gen(gold) {
    for (const tz of TZ) {
      const page = await open({ tz }), got = await page.evaluate((ids) => ids.map(id => { const s = NOVA.p4.weekly.setup(id); return s && [s.id, s.ship, s.abil, s.mut, s.twist, s.hash, s.seed % 4]; }), gold.weeks.map(w => w[0]));
      const diff = got.filter((g, i) => !eq(g, gold.weeks[i]));
      line(!diff.length && got.length === 261, `gen ${tz}: ${got.length} setups equal weekly-gen1.json`, diff.length ? diff.length + ' differ, e.g. ' + JSON.stringify(diff[0]) : '');
      await done(page);
    }
    const own = WEEKS.map(w => gen1(...w)); line(eq(own, gold.weeks), 'gen the spec written a second time gives the same 261 setups');
    const n = (i) => gold.weeks.reduce((m, w) => { m[w[i]] = (m[w[i]] || 0) + 1; return m; }, {});
    let rep = 0, dull = 0; gold.weeks.forEach((w, i) => { if (i && gold.weeks[i - 1][1] === w[1]) rep++; if (w[4] === 'wide' && (w[3] === 'wilddraft' || w[1] === 'sovereign')) dull++; });
    line(!rep && !dull, 'gen no ship twice in a row, no Wide Draft that does nothing', 'mutators ' + JSON.stringify(n(3)) + ' twists ' + JSON.stringify(n(4)));
  },
  async week() {
    const days = []; for (let ms = MON0; ms < Date.UTC(2031, 0, 6); ms += DAY) { const d = new Date(ms); days.push([d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), isoOf(ms).id, isoOf(ms).idx]); }
    for (const tz of TZ) {
      const page = await open({ tz });
      const miss = await page.evaluate((days) => days.filter(([y, m, d, id, idx]) => [new Date(y, m, d, 0, 0, 1), new Date(y, m, d, 12), new Date(y, m, d, 23, 59, 59)]
        .some(t => { const k = NOVA.p4.weekly.week(t), b = NOVA.p4.weekly.byId(id); return k.id !== id || k.idx !== idx || !b || b.idx !== idx || b.mon !== k.mon; })).slice(0, 3), days);
      line(!miss.length, `week ${tz}: ${days.length} days × 3 times of day`, miss.length ? JSON.stringify(miss) : '');
      if (tz === TZ[0]) {
        const o = await page.evaluate(() => { const W = NOVA.p4.weekly; return { bad: ['2026-W00', '2026-W54', '2027-W53', '2025-W52', '1999-W01', 'x', '', '2026-W1', '9999-W01'].filter(x => W.byId(x)), span: [W.span(W.byId('2026-W51')), W.span(W.byId('2026-W53'))], old: W.week(new Date(2001, 0, 1)).id, far: W.week(new Date(2300, 0, 1)).y } });
        line(!o.bad.length && eq(o.span, ['DEC 14 – DEC 20', 'DEC 28 – JAN 3']) && o.old === '2026-W01' && o.far < 2154, 'week ids that do not exist are refused; a wrong device clock still gets a week', JSON.stringify(o));
      }
      await done(page);
    }
  },
  async deals(gold) {
    const weeks = Array.from({ length: 10 }, (_, i) => gold.weeks[50 + i][0]); let same = 0, tails = 0; const notes = [], rand = new Set();
    const run = async (id, seed) => { const page = await open({ save: newbie });
      const r = await page.evaluate(([id, seed]) => {
        Math.random = T.rng(seed); const G = NOVA.G, out = { hands: [], cache: null, spawn: '' };
        if (!NOVA.p4.weekly.start(id)) return null;
        G.player.damageMult = 60; let n = 0;
        for (let i = 0; i < 120000 && !(out.cache && n >= 8); i++) {
          if (G.state === 'levelup') {
            out.hands.push(T.hand());
            if (G.pickMode !== 'fork') { n++; if (n === 3 && G.charges.reroll > 0) { NOVA.p2.reroll(); out.hands.push('reroll ' + T.hand()); } if (n === 4 && G.charges.banish > 0 && NOVA.p2.banish(0)) out.hands.push('banish ' + T.hand()); if (n >= 8) G.player.xpMult = 0; }
            NOVA.applyCard(G.pendingCards[(n * 2 + 1) % G.pendingCards.length]);
          } else if (G.state === 'cache') { if (!out.cache) out.cache = G.cacheCards.map(T.cid).join(' '); NOVA.p2.pickCache(-1); }
          else if (G.state === 'play') { G.player.invuln = 5; if (n >= 8) { G.gems.length = 0; if (G.wave < 9) G.waveT += 1; } NOVA.step(1 / 60, 1); if (i === 600) out.spawn = G.enemies.map(e => Math.round(e.x)).join(); }
          else break;
        }
        return out;
      }, [id, seed]); await done(page); return r; };
    for (const id of weeks) {
      const a = await run(id, 11), b = await run(id, 987654);
      const ok = a && b && a.hands.length >= 8 && a.cache && eq(a.hands, b.hands) && a.cache === b.cache; if (ok) same++; else notes.push(id + ' ' + JSON.stringify([a, b]).slice(0, 400));
      if (a && b && a.spawn !== b.spawn) tails++; if (a) rand.add(a.hands[0] + a.cache);
    }
    line(same === 10, `deals ${same}/10 weeks: every hand, reroll, banish refill and the first cache are the same under two random streams`, notes[0] || '');
    line(tails === 10 && rand.size > 5, 'deals the rest of the run stays random, and weeks differ from each other', `${tails}/10 different spawns, ${rand.size} different openings`);
    const page = await open({ save: newbie }), free = await page.evaluate(() => { const R = Math.random, h = [];
      for (const s of [1, 2, 3]) { Math.random = T.rng(s); document.getElementById('playBtn').click(); NOVA.G.pendingLevels = 1; h.push(NOVA.rollCards().map(T.cid).join(' ')); T.die(); T.collect(); } return { h, back: Math.random !== R, wk: NOVA.G.wk }; });
    line(new Set(free.h).size > 1 && free.wk === null, 'deals a normal run is dealt from the ordinary random numbers', free.h.join(' | ').slice(0, 120)); await done(page);
  },
  async fair(gold) {
    const pg = await open({ save: newbie }), nb = await pg.evaluate(() => ({ caps: NOVA.p35b.caps(), mods: ['optics', 'chain', 'gravwell'].filter(k => NOVA.p3b.isUnlocked('module', k)), cards: ['heavy', 'overdrive'].filter(k => NOVA.p3b.isUnlocked('card', k)) }));
    line(nb.caps.w === 4 && nb.caps.p === 4 && nb.caps.pool < 7 && !nb.mods.length && !nb.cards.length, 'fair the new player of this test owns 1 ship, 4 + 4 slots and no Board unlock', JSON.stringify(nb)); await done(pg);
    const weeks = [50, 51, 52, 53, 54, 58].map(i => gold.weeks[i][0]), res = [];
    for (const save of [newbie, rich, pure]) { const page = await open({ save });
      res.push(await page.evaluate((weeks) => weeks.map(id => { const G = NOVA.G, W = NOVA.p4.weekly; Math.random = T.rng(5); if (!W.start(id)) return null;
        const p = G.player, num = {}; for (const k in p) if (typeof p[k] === 'number' || typeof p[k] === 'boolean') num[k] = p[k];
        const o = { num, wpn: p.weapons, abil: p.abil, mods: p.mods, stat: p.statLvl, charges: G.charges, lp: G.lp, rung: G.rung, mut: G.mut, rule: G.rule.id, seed: G.runSeed, wave: G.wave, vari: G.var, caps: NOVA.p35b.caps(),
          rk: G.rerollK, clean: G.cleanRun, pure: G.pure, hand: NOVA.p3.handSize(), cap: NOVA.p3.chargeCap(), revives: NOVA.adRevivesLeft(), wt: [NOVA.waveDuration(3), NOVA.waveDuration(11)] };
        G.pendingLevels = 3; const h = []; for (let i = 0; i < 3; i++) { NOVA.applyCard({ kind: 'heal' }); if (G.state === 'levelup') { h.push(T.hand()); } } o.hands = h;
        o.pool = G.lp && NOVA.p35.pool ? NOVA.WEAPONS && Object.keys(NOVA.WEAPONS).filter(k => NOVA.p35.inPool(k)) : null; o.ship = W.run().ship; T.settle(); T.die(); T.collect(); o.after = [G.state, G.wk, G.p4Lend, G.p4Ship, NOVA.save.ship]; return o; }), weeks));
      await done(page); }
    let ok = 0, caps = 0, ships = 0; const note = [];
    weeks.forEach((id, i) => { const g = gold.weeks.find(w => w[0] === id), [a, b, c] = res.map(r => r[i]); if (!a || !b || !c) { note.push(id + ' did not start'); return; }
      const strip = (o) => { const x = clone(o); delete x.after; return x; };
      if (eq(strip(a), strip(b)) && eq(strip(a), strip(c))) ok++; else { const d = Object.keys(a).filter(k => k !== 'after' && (!eq(a[k], b[k]) || !eq(a[k], c[k]))); note.push(id + ' differs in ' + d.map(k => k + ' ' + JSON.stringify([a[k], b[k], c[k]]).slice(0, 200)).join('; ')); }
      const w = a.rule === 'onegunshort' ? 4 : 5;
      if ([a, b, c].every(o => o.caps.w === w && o.caps.p === 5 && o.caps.pool === 7 && o.num.slotCap === w && o.num.pCap === 5)) caps++; else note.push(id + ' caps ' + JSON.stringify(a.caps));
      if (a.ship === g[1] && a.mut === g[3] && a.abil.length === 1 && a.abil[0].key === g[2] && a.abil[0].abil === 5 && a.rung === 0 && a.wave === 1 && a.clean && !a.pure && a.seed === g[6] && a.revives === 0
        && a.after[0] === 'menu' && a.after.slice(1, 4).every(x => x === null) && b.after[4] === 'bastion' && a.after[4] === 'vanguard') ships++; else note.push(id + ' setup ' + JSON.stringify([a.ship, a.mut, a.abil, a.after, b.after]));
    });
    line(ok === 6, `fair ${ok}/6 weeks: a new player, a veteran and a ★ PURE player start the same run (stats, weapon, ability, charges, rules, pool, first hands)`, note.join(' | ').slice(0, 900));
    line(caps === 6, `fair ${caps}/6 weeks: 5 + 5 slots (the Reaper's rule takes one weapon slot), 7 weapons in the pool`, caps === 6 ? '' : note.join(' | ').slice(0, 300));
    line(ships === 6, `fair ${ships}/6 weeks: the week's ship, mutator, ability Lv 5 and finale, Threat 0, Wave 1, clean, no revive; the loan ends on Collect`, ships === 6 ? '' : note.join(' | ').slice(0, 300));
  },
  async iso(gold) {
    const page = await open({ save: newbie }), ids = Array.from({ length: 12 }, (_, i) => gold.weeks[40 + i][0]);
    const r = await page.evaluate((ids) => { const out = [], G = NOVA.G;
      const own = () => { const s = NOVA.save, L = s.lifeStats, P = s.p35; return JSON.parse(JSON.stringify({ exp: s.exp, ladder: s.ladder, rungSel: s.rungSel, board: s.board, mastery: s.mastery, unlocks: s.unlocks, unlockLog: s.unlockLog, unlockedWeapons: s.unlockedWeapons,
        ref: P.ref, hp: P.hp, abil: P.abil, pool: P.pool, best: s.best, L: [L.bestTime, L.bestLevel, L.bestWeapons, L.bestWave, L.bestRunWaves, L.xpWS, L.xpWN], skip: [s.maxWave, s.skipMax, s.startWave], meta: s.meta, relics: s.relics, ships: s.ships, ship: s.ship,
        sel: [s.varSel, s.paintSel, s.rack, s.mutSel, s.useMeta, s.useRelics, s.useCoinDoubler], daily: NOVA.dailyTargets() })); };
      const tot = () => { const L = NOVA.save.lifeStats; return [L.kills, L.bosses, L.runs, L.wavesPlayed, L.coins, NOVA.save.questProg.slayer, NOVA.save.playSec]; };
      ids.forEach((id, i) => { const a = own(), ta = tot(), how = ['fall', 'clear', 'quit'][i % 3]; NOVA.p4.weekly.start(id);
        const p = G.player; p.damageMult = 80; T.play(() => { T.settle(); return G.time > 25; }); T.settle();
        for (const w of p.weapons) { w.level = 7; } NOVA.applyCard({ kind: 'evolve', key: p.weapons[0].key }); T.settle();   // an evolution, a maxed weapon, every module
        for (const k of ['optics', 'chain', 'plating']) { G.state = 'cache'; G.cacheSrc = 'S'; G.cacheCards = [{ kind: 'module', key: k, rar: 'rare', title: k, tags: [] }]; NOVA.p2.pickCache(0); T.settle(); }
        if (how === 'clear') { T.clear(); const v = G.state; NOVA.expeditionContinue(); if (G.state !== v) out.push(id + ' Endless opened'); NOVA.expeditionExtract(); }
        else { T.toWave(12 + i); if (how === 'fall') T.die(); else { NOVA.G.state = 'play'; document.getElementById('quitBtn').click(); } }
        const shown = G.state; T.collect(); const b = own(), tb = tot();
        const d = Object.keys(a).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])); if (d.length) out.push(id + ' ' + how + ' changed ' + d.map(k => k + ' ' + JSON.stringify(a[k]).slice(0, 80) + ' → ' + JSON.stringify(b[k]).slice(0, 80)).join(', '));
        if (shown !== 'gameover' || G.state !== 'menu') out.push(id + ' states ' + shown + ' ' + G.state);
        if (!tb.every((v, j) => [0, 2, 3, 5, 6].includes(j) ? v > ta[j] : v >= ta[j]) || (how === 'clear' && !(tb[1] > ta[1] && tb[4] > ta[4]))) out.push(id + ' totals ' + JSON.stringify([ta, tb]));   // a boss or a picked-up coin is not certain in a short run
        const L = NOVA.runLog().slice(-1)[0]; if (!L.wk || L.wk.id !== id || L.v !== 5 || L.feats.length || (how === 'clear') !== (L.wk.medal === 4) || (how === 'clear') !== !!L.cleared) out.push(id + ' record ' + JSON.stringify(L.wk) + L.v + JSON.stringify(L.feats)); });
      return { out, seen: NOVA.save.codex, runs: NOVA.runLog().length, log: NOVA.save.battleLog.length }; }, ids);
    line(!r.out.length && r.runs === 12, 'iso 12 runs (4 falls, 4 clears, 4 surrenders): no record, tier, feat, ladder, mastery, unlock, income or daily target moved; totals did', r.out.slice(0, 3).join(' | ').slice(0, 900));
    line(!r.seen.mods.includes('optics') && r.seen.mods.includes('plating') && r.seen.maxed.length >= 0, 'iso a lent module that is locked on the Board is not a codex find', JSON.stringify(r.seen.mods));
    const n = await page.evaluate(() => { document.getElementById('playBtn').click(); const G = NOVA.G, ship = NOVA.save.ship; NOVA.G.player.damageMult = 50; T.play(() => { T.settle(); return G.time > 20; }); T.toWave(15); T.die(); T.collect(); const s = NOVA.save; return [G.wk, s.lifeStats.bestWave, s.mastery.shipRuns[ship], NOVA.runLog().slice(-1)[0].wk, s.maxWave]; });
    line(n[0] === null && n[1] === 15 && n[2] === 1 && n[3] === undefined && n[4] === 15, 'iso the next normal run counts as always', JSON.stringify(n)); await done(page);
  },
  async pay(gold) {
    const id = gold.weeks[51][0], id2 = gold.weeks[52][0];
    for (const [who, save, ref] of [['a new player', newbie, 400], ['a veteran', rich, 24000]]) {
      const page = await open({ save }), k = Math.max(8, 0.0125 * ref), c = (ge) => Math.max(ge * 10, Math.round(ge * k / 10) * 10), GE = [25, 25, 40, 60].map(c);
      const r = await page.evaluate(([id, id2]) => { const G = NOVA.G, out = [];
        const fly = (id, w, kills) => { const c0 = NOVA.save.coins; NOVA.p4.weekly.start(id); if (w === 40) T.clear(); else { T.toWave(w); G.kills = kills; } if (w === 40) NOVA.expeditionExtract(); else T.die(); const run = Math.round(G.runCoins); T.collect();
          const L = NOVA.runLog().slice(-1)[0], S = NOVA.p4.weekly.state(); out.push({ medal: NOVA.save.coins - c0 - run, m: L.wk.medal, s: L.wk.score, paid: S.paid[id], best: S.best[id].s }); };
        fly(id, 5, 100); fly(id, 12, 800); fly(id, 12, 700); fly(id, 33, 5000); fly(id, 21, 900); fly(id, 40, 0); fly(id, 40, 0); fly(id, 35, 9000); fly(id2, 22, 1234);
        return { out, ref: NOVA.p35.state().ref, pays: NOVA.p4.weekly.pays(), wk: Object.keys(NOVA.p4.weekly.state().best) }; }, [id, id2]);
      const exp = [0, GE[0], 0, GE[1] + GE[2], 0, GE[3], 0, 0, GE[0] + GE[1]], got = r.out.map(x => x.medal);
      line(eq(exp, got) && eq(r.pays, GE), `pay ${who} (income ${ref}): 9 runs in 2 weeks pay exactly ${exp.join(' / ')} coins of medals`, eq(exp, got) ? '' : 'got ' + got.join(' / ') + ' ' + JSON.stringify(r.out));
      const best = r.out.slice(0, 8).every((x, i) => x.best === Math.max(...r.out.slice(0, i + 1).map(y => y.s))), sc = [r.out[1].s, r.out[2].s, r.out[8].s];
      line(best && eq(sc, [11080, 11070, 21123]) && r.ref === ref && eq(r.wk, [id, id2]), `pay ${who}: the best result stays, the score is waves × 1,000 + kills / 10, medals leave the reference income alone`, JSON.stringify(sc)); await done(page);
    }
    const page = await open({ save: newbie }), n = await page.evaluate((ids) => { for (const id of ids) { NOVA.p4.weekly.start(id); T.toWave(3); T.die(); T.collect(); } const S = NOVA.p4.weekly.state(); return [Object.keys(S.best), Object.keys(S.paid).length]; }, gold.weeks.slice(30, 46).map(w => w[0]));
    line(eq(n[0], gold.weeks.slice(34, 46).map(w => w[0])), 'pay the last 12 weeks flown are kept', JSON.stringify(n)); await done(page);
  },
  async boot(gold) {
    const id = gold.weeks[51][0], page = await open({ save: newbie });
    const a = await page.evaluate((id) => { const c0 = NOVA.save.coins; NOVA.p4.weekly.start(id); T.clear(); const pr = NOVA.save.pendingRun; return { c0, coins: pr.coins, wk: pr.rec.wk, state: NOVA.G.state, best: NOVA.p4.weekly.state().best }; }, id);
    const read = () => page.evaluate(() => ({ coins: NOVA.save.coins, st: NOVA.p4.weekly.state(), pr: NOVA.save.pendingRun, runs: NOVA.runLog().length, X: [NOVA.save.exp.clears, NOVA.save.exp.firstClear], maxWave: NOVA.save.maxWave, bt: NOVA.save.best.time, pays: NOVA.p4.weekly.pays() }));
    const again = async () => { await page.reload(); await page.waitForFunction(() => window.NOVA && NOVA.p4 && NOVA.p4.weekly); await page.waitForTimeout(200); return read(); };
    const b = await again(), c = await again(), pay = b.pays.reduce((x, y) => x + y, 0);
    line(a.state === 'victory' && a.wk.medal === 4 && !Object.keys(a.best).length && b.coins === a.c0 + a.coins + pay && b.st.paid[id] === 4 && b.st.best[id].s === a.wk.score && b.st.best[id].code === a.wk.code && b.pr === null && b.runs === 1,
      'boot a clear killed before Collect: coins, 4 medals and the result arrive at the next boot', `${a.c0} + ${a.coins} + ${pay} = ${b.coins}`);
    line(eq([b.coins, b.st, b.runs], [c.coins, c.st, c.runs]) && !b.X[0] && b.maxWave <= 11 && b.bt <= 260, 'boot the boot after that changes nothing; no expedition clear, skip tier or best time came from it', JSON.stringify([b.X, b.maxWave, b.bt])); await done(page);
  },
  async codes(gold) {
    const page = await open({ save: newbie }), R = mulberry(77), rs = Array.from({ length: 10000 }, () => randResult(R));
    const norm = (r) => [r.id, r.gen, r.setup, r.ship, r.cleared, r.w, r.t, r.k, r.wpn.map(w => [w.key, w.lv, !!w.evo, w.fork]), r.cs];
    const got = await page.evaluate((rs) => rs.map(r => { const c = NOVA.p4.weekly.encode(r), d = NOVA.p4.weekly.decode(c); return [c, d.ok ? d.r : d.err]; }), rs);
    let back = 0, same = 0, sc = 0; rs.forEach((r, i) => { const [c, d] = got[i]; if (typeof d === 'object' && eq(norm(d), norm(r))) back++; if (c === encode(r)) same++; if (d.s === score(r)) sc++; });
    line(back === 10000 && sc === 10000, `codes ${back}/10,000 results come back equal, with the same score`); line(same === 10000, `codes ${same}/10,000 equal the encoder written from the spec`, same === 10000 ? 'e.g. ' + got[0][0] : got[0][0] + ' vs ' + encode(rs[0]));
    const mut = []; for (let i = 0; i < 2000; i++) { const c = got[i][0], at = []; for (let j = 4; j < c.length; j++) if (c[j] !== '-') at.push(j); const j = at[Math.floor(R() * at.length)]; let x; do x = B32[Math.floor(R() * 32)]; while (x === c[j]); mut.push(c.slice(0, j) + x + c.slice(j + 1)); }
    const acc = await page.evaluate((m) => m.filter(c => NOVA.p4.weekly.decode(c).ok).length, mut); line(acc <= 1, `codes 2,000 codes with one wrong character: ${acc} accepted (at most 1 allowed)`);
    const g = await page.evaluate((codes) => codes.filter(([c, r, s]) => { const d = NOVA.p4.weekly.decode(c); return !d.ok || d.r.s !== s || NOVA.p4.weekly.encode(r) !== c; }).length, gold.codes); line(!g, `codes the ${gold.codes.length} codes in weekly-gen1.json still read and write the same`);
    const c0 = got[3][0], L = 'NOVA SURVIVOR · Week 51 · Reaper · GOLD · 33,412 · ' + c0, newer = encode(Object.assign({}, rs[3], { gen: 2 })), wrong = encode(Object.assign({}, rs[3], { setup: (rs[3].setup + 1) % 65536 }));
    const cases = { line: L, lower: L.toLowerCase(), wrapped: L.replace(/-/g, '-\n '), after: L + ' beat that, 100% clean! NW1', dashes: c0.replace(/-/g, '–'), invisible: c0.split('').join('\u200b'), confused: c0.replace(/0/g, 'O').replace(/1(?!-)/g, 'I').replace('NWI', 'NW1'),
      none: 'hello', empty: '', nul: null, num: 12, xfer: 'NVT1.123.abc.def', newer, nw2: c0.replace('NW1', 'NW2'), wrong, cut: c0.slice(0, -6), short: 'NW1-', huge: 'NW1-' + 'Z'.repeat(100000) };
    const o = await page.evaluate((cs) => Object.fromEntries(Object.entries(cs).map(([k, v]) => { const d = NOVA.p4.weekly.decode(v); return [k, d.ok ? 'ok' : d.err]; })), cases);
    const exp = { line: 'ok', lower: 'ok', wrapped: 'ok', after: 'ok', dashes: 'ok', invisible: 'ok', confused: 'ok', none: 'none', empty: 'none', nul: 'none', num: 'none', xfer: 'none', newer: 'new', nw2: 'new', wrong: 'bad', cut: 'bad', short: 'none', huge: 'bad' };
    line(eq(o, exp), 'codes pasted messages, wrapped lines, swapped dashes and confused letters read; other text, damaged, forged and newer codes are told apart', JSON.stringify(Object.keys(exp).filter(k => o[k] !== exp[k]).map(k => k + ': ' + o[k])));
    await done(page);
  },
};
//@UI@

(async () => {
  const gold = JSON.parse(fs.readFileSync(GOLD, 'utf8')), t0 = Date.now();
  browser = await chromium.launch();
  for (const g of Object.keys(GROUPS)) if (want(g)) { try { await GROUPS[g](gold); } catch (e) { line(false, g + ' crashed', String(e && e.stack || e).slice(0, 700)); } }
  await browser.close();
  line(!errors.length, 'no console or page error', errors.slice(0, 3).join(' | '));
  console.log(`\nWEEKLY: ${bad ? bad + ' FAILED' : 'all PASS'} (${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(bad ? 1 : 0);
})();
