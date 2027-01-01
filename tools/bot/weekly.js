// The weekly challenge harness (Phase 4 spec 4.3.9). Everything runs in the real game; the generator, the ISO weeks and the result
// code are also written here a second time, straight from the spec, so the game is checked against something that is not itself.
//   node tools/bot/weekly.js [--root DIR] [--file nova-survivor.html] [--only gen,week,deals,fair,iso,pay,boot,codes,ui] [--write-golden]
//   gen    frozen setups in 3 time zones: 2026-W01 to W51 (generation 1) equal weekly-gen1.json, 2026-W52 (generation 2, the weapons of
//          release 4.0) equals weekly-gen2.json, 2026-W53 (generation 3, the weapons after the owner's notes) equals weekly-gen3.json,
//          2027-W01 to 2030-W52 (generation 4, three slots and the passive Revive, release 4.0.2) equal weekly-gen4.json; a week of an
//          older generation cannot be flown any more
//   week   every calendar day of 2026-2030 belongs to its ISO week, in 3 time zones, at 00:00 and at 23:59
//   deals  the same choices see the same offers: 10 weeks × 2 different random streams, 8 hands with a reroll and a banish, the first cache
//   fair   the run starts the same for a new player and for a veteran with everything, ★ PURE selected or not: 6 weeks × 3 saves
//   iso    12 weekly runs change no record, no Board feat, no ladder, no mastery, no reference income; totals do count
//   pay    medals pay once a week, in exact coins; replays pay nothing; the best result stays; a new week starts from zero
//   boot   a weekly clear whose Collect never came is paid once at the next boot
//   codes  10,000 results survive the trip through a code, 2,000 damaged codes are refused; pasted messages, old and newer codes
//   ui     the Weekly tab, the results, callsign, rivals and past weeks; no countdown and no "missed" anywhere
// The weekly-gen*.json are written once (--write-golden, from the generator below) and never change: a difference is a bug in the game.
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
const FIRST = ['2026-W01', '2026-W52', '2026-W53', '2027-W01'], GEN = FIRST.length, CUT = FIRST[GEN - 1], goldOf = (g) => path.join(__dirname, `weekly-gen${g}.json`), KEY = 'nova_survivor_save_v2';      // the first week of every generation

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
const genOf = (id) => FIRST.filter(w => id >= w).length || 1;
function setupOf(id, idx) {
  const gen = genOf(id), seed = fnv('nova-weekly|' + gen + '|' + id), R = mulberry(seed), ship = SHIPS[(idx * 2 + 1) % 5], abil = ABIL[idx % 6];
  const mut = R() < 0.6 ? MUTS[Math.floor(R() * 5)] : null;
  let twist = TWISTS[Math.floor(R() * 8)];
  while (twist === 'wide' && (mut === 'wilddraft' || ship === 'sovereign')) twist = TWISTS[Math.floor(R() * 8)];
  return [id, ship, abil, mut, twist, fnv(JSON.stringify([gen, ship, abil, mut, twist])) % 65536, seed % 4];
}
const WEEKS = []; for (let ms = MON0; isoOf(ms).id <= '2030-W52'; ms += 7 * DAY) { const k = isoOf(ms); WEEKS.push([k.id, k.idx]); }
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', CS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -_.';
const WPN = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'], FORKS = { nova: ['overpressure', 'sunder'], orbit: ['bulwark', 'twin'], laser: ['lance', 'prism'],
  blaster: ['lancer', 'fan'], spread: ['breacher', 'ricochet'], missile: ['hunter', 'cluster'], shield: ['mirror', 'ram'] };       // the last four came with 4.0; prism took the place of chain in generation 3
const NAME = { vanguard: 'Vanguard', reaper: 'Reaper', bastion: 'Bastion', specter: 'Specter', sovereign: 'Sovereign', horde: 'Horde', glass: 'Glass Hull', elitehunt: 'Elite Hunt', biggame: 'Big Game', wilddraft: 'Wild Draft',
  blitz: 'Blitz', escort: 'Escorts', surge: 'Elite Surge', drought: 'Drought', overstock: 'Overstock', wide: 'Wide Draft', ironclad: 'Ironclad', hair: 'Hair Trigger' };
function encode(r) {                               // BigInt instead of the game's bit strings
  let v = 0n, n = 0; const put = (x, b) => { v = (v << BigInt(b)) | BigInt(x); n += b; };
  put(1, 4); put(+r.id.slice(0, 4) - 2026, 7); put(+r.id.slice(6), 6); put(r.gen, 3); put(r.setup, 16); put(SHIPS.indexOf(r.ship), 4); put(r.cleared ? 1 : 0, 2);
  put(r.w, 6); put(Math.min(4095, r.t), 12); put(Math.min(65535, r.k), 16); put(r.wpn.length, 3);
  for (const w of r.wpn) { put(WPN.indexOf(w.key), 5); put(w.lv - 1, 3); put(w.evo ? 1 : 0, 1); put(w.fork ? FORKS[w.key].indexOf(w.fork) + 1 : 0, 2); }
  put(r.cs.length, 4); for (const c of r.cs) put(CS.indexOf(c), 6); put(r.cc || 0, 2);   // the callsign's colour: 0 none, 1 gold, 2 cyan, 3 rose
  const pad = (4 - n % 4) % 4, hex = (v << BigInt(pad)).toString(16).padStart((n + pad) / 4, '0');
  put(fnv('nova-rc1|' + hex) % 1048576, 20);
  const z = (5 - n % 5) % 5; v <<= BigInt(z); n += z;
  let out = ''; for (let i = n - 5; i >= 0; i -= 5) out += B32[Number((v >> BigInt(i)) & 31n)];
  return 'NW1-' + out.match(/.{1,5}/g).join('-');
}
const score = (r) => r.cleared ? 50000 + Math.max(0, 1500 - r.t) * 10 : (r.w - 1) * 1000 + Math.min(999, Math.floor(r.k / 10));
function randResult(R) {
  const g = setupOf(...WEEKS[Math.floor(R() * WEEKS.length)]), n = 1 + Math.floor(R() * 7), keys = WPN.slice(), wpn = [];
  for (let i = 0; i < n; i++) { const key = keys.splice(Math.floor(R() * keys.length), 1)[0], lv = 1 + Math.floor(R() * 7); wpn.push({ key, lv, evo: lv === 7 && R() < 0.5, fork: FORKS[key] && lv >= 4 ? FORKS[key][R() < 0.5 ? 0 : 1] : null }); }
  let cs = ''; for (let i = 1 + Math.floor(R() * 10); i > 0; i--) cs += CS[Math.floor(R() * CS.length)];
  cs = cs.replace(/ +/g, ' ').trim() || 'A';
  const cleared = R() < 0.3;
  return { id: g[0], gen: genOf(g[0]), setup: g[5], ship: g[1], cleared, w: cleared ? 40 : 1 + Math.floor(R() * 40), t: Math.floor(R() * 4096), k: Math.floor(R() * 65536), wpn, cs, cc: Math.floor(R() * 4) };
}
if (args['write-golden']) {
  const GOLD = goldOf(GEN); if (fs.existsSync(GOLD)) { console.error(GOLD + ' exists. A generation is frozen: it is never written again.'); process.exit(1); }
  const R = mulberry(20270104), codes = []; while (codes.length < 24) { const r = randResult(R); if (r.gen === GEN) codes.push([encode(r), r, score(r)]); }
  const own = WEEKS.filter(w => genOf(w[0]) === GEN);
  fs.writeFileSync(GOLD, '{ "gen": ' + GEN + ',\n  "fields": ["week", "ship", "ability", "mutator", "twist", "setup hash", "finale seed"],\n  "weeks": [\n'
    + own.map(w => '    ' + JSON.stringify(setupOf(...w))).join(',\n') + '\n  ],\n  "codes": [\n' + codes.map(c => '    ' + JSON.stringify(c)).join(',\n') + '\n  ]\n}\n');
  console.log('wrote ' + own.length + ' weeks and ' + codes.length + ' codes to ' + GOLD); process.exit(0);
}

// ---- harness
let bad = 0, browser = null; const errors = [];
const line = (ok, name, info) => { if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${info ? ' · ' + info : ''}`); };
async function open(opt) {                         // → a page with the game booted on a save (null: a new player)
  opt = opt || {};
  const ctx = await browser.newContext({ viewport: opt.vp || { width: 390, height: 844 }, timezoneId: opt.tz || 'UTC', locale: 'en-US' });
  const page = await ctx.newPage();
  page.on('pageerror', e => { const m = /([a-z]+\.js|nova-survivor\.html):(\d+)/.exec(String(e.stack || '')); errors.push('pageerror: ' + e.message + (m ? ' (' + m[1] + ':' + m[2] + ')' : '')); });
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (opt.store) await page.addInitScript((o) => { if (window.name !== 'seeded') { window.name = 'seeded'; localStorage.clear(); for (const k in o) localStorage.setItem(k, o[k]); } }, opt.store);
  if (opt.save) await page.addInitScript(([k, s]) => { if (window.name !== 'seeded') { window.name = 'seeded'; localStorage.clear(); localStorage.setItem(k, s); } }, [KEY, JSON.stringify(opt.save)]);
  if (opt.noRaf !== false) await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });   // the game stands still unless a test steps it
  if (opt.init) await page.addInitScript(opt.init, opt.arg);
  if (opt.now) await page.addInitScript((t) => { const RD = Date; window.__now = (x) => { t = x; };
    window.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(t); } static now() { return t; } }; }, opt.now);
  await page.goto(URL); await page.waitForFunction(() => window.NOVA && NOVA.p4 && NOVA.p4.weekly, null, { timeout: 20000 });
  await page.waitForTimeout(150);
  await page.evaluate(IN_PAGE);
  return page;
}
const done = (page) => page.context().close();
// a restart: what this page has stored, in a new page (a file:// reload in headless Chromium now and then comes back with an empty localStorage)
const restart = async (page, opt) => { const store = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; }); await done(page); return open(Object.assign({ store }, opt)); };
// helpers inside the page (window.T)
const IN_PAGE = `window.T = {
  rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  cid(c) { return c.kind + '.' + (c.key || '') + (c.fork ? '.' + c.fork : ''); },
  hand() { return NOVA.G.pendingCards.map(T.cid).join(' '); },
  collect() { document.getElementById('claimBtn').click(); },
  die() { const G = NOVA.G; G.player.invuln = 0; G.player.shield = 0; G.player.hp = 0.0001; for (let i = 0; i < 50 && G.state !== 'gameover'; i++) { G.player.phoenixUsed = true; G.player.invuln = 0; NOVA.hurtPlayer(1e9); } return G.state; },
  settle() { const G = NOVA.G; for (let i = 0; i < 400; i++) { if (G.state === 'levelup') NOVA.applyCard(G.pendingCards.find(c => !c.off)); else if (G.state === 'cache') NOVA.p2.pickCache(-1); else break; } return G.state; },
  // through waves at full strength: nothing hurts the ship, everything dies; stops when stop() holds or the state is not 'play'
  play(stop, max) { const G = NOVA.G; for (let i = 0; i < (max || 60000); i++) { if (stop()) return true; if (G.state !== 'play') return false; G.player.invuln = 5; NOVA.step(1 / 60, 1); } return false; },
  toWave(w) { const G = NOVA.G; T.settle(); G.enemies.forEach(e => { e.dead = true; }); G.enemies.length = 0; G.bossesAlive = 0; G.bossWave = false; while (G.wave < w - 1) { G.wave++; G.runWaves++; } G.bestWave = Math.max(G.bestWave, G.wave); G.waveT = 1e9; NOVA.step(1 / 60, 1); T.settle(); return G.wave; },
  clear() { const G = NOVA.G; T.toWave(40); G.player.damageMult = 1e6; T.play(() => { T.settle(); for (const e of G.enemies.slice()) if (!e.dead && e.boss) NOVA.dealDamage(e, 1e12); return G.state === 'victory'; }, 20000); return G.state; },
}`;
const clone = (o) => JSON.parse(JSON.stringify(o));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// a new player of today (the flags keep the one-time migrations from treating it as an old save and unlocking everything): 1 ship, 3 + 3 slots
const newbie = { saveVer: 2, coins: 40, ships: ['vanguard'], ship: 'vanguard', muted: 1, p3v: 1, p3bv: 1, p35v: 1, p4v: 1, guide: { n40: 1 }, p35: { v: 1, k2: 1, s4: 1, n35: { shown: 1 }, ref: 400, pool: [], hp: { w: 0, p: 0, a: 0 }, abil: { lv: {}, eq: [] } }, lifeStats: { kills: 900, coins: 900, bosses: 1, runs: 3, bestTime: 260, bestLevel: 12, bestWeapons: 3, bestWave: 11 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 } };
const rich = {                                     // everything a player can own, and every switch in the "wrong" place for a fair start
  saveVer: 2, coins: 500000, crateKeys: 40, ships: SHIPS, ship: 'bastion', muted: 1, skipV: 3, maxWave: 90, view: 1, speedSel: 4, adFree: 1, supporter: 1,
  meta: { might: 40, vitality: 40, swift: 30, greed: 40, magnet: 30, haste: 35 }, p2w: { coinDoubler: 1, megaDmg: 0, guardian: 0, vip: 0, arsenal: 0, gameSpeed: 0, speedPlus: 2 }, useCoinDoubler: true,
  relics: { dmg: 30, hp: 30, speed: 12, firerate: 20, magnet: 10, xp: 15, crit: 12 }, useRelics: true,
  lifeStats: { kills: 2e6, coins: 9e6, bosses: 2000, runs: 900, bestTime: 4000, bestLevel: 90, bestWeapons: 6, bestWave: 90, totalXp: 5e6, wavesPlayed: 30000 },
  unlockedWeapons: ABIL.concat('goldrush'), mastery: { evolved: ['blaster', 'spread', 'orbit', 'missile', 'nova', 'laser'], shipKills: {}, shipRuns: {}, shipBestTime: {}, shipBestLevel: {}, claimed: {} },
  exp: { clears: 90, cleanClears: 9, firstClear: 1770000000000, bestTime: 700, endlessBest: 90, ship: Object.fromEntries(SHIPS.map(s => [s, { clears: 18, best: 700 }])) },
  ladder: Object.fromEntries(SHIPS.map(s => [s, { c: [18, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1], p: [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0] }])), rungSel: Object.fromEntries(SHIPS.map(s => [s, 7])), p3v: 1, playSec: 300000,
  unlocks: { module: ['optics', 'adrenal', 'bounty', 'resonance', 'chain', 'scrapper', 'leech', 'hardpoint', 'gravwell'], card: ['overdrive', 'heavy', 'salvager'], mutator: MUTS, variant: ABIL.concat('goldrush'), paint: SHIPS.map(s => s + '.shop'), rack: [] },
  varSel: Object.fromEntries(ABIL.map(k => [k, 1])), paintSel: Object.fromEntries(SHIPS.map(s => [s, s + '.shop'])), rack: { banish: 1, lock: 1, skip: 1, reroll: 1 }, mutSel: 'horde',
  p35v: 1, guide: { n40: 1 }, p35: { v: 1, k2: 1, s4: 1, n35: { shown: 1 }, ref: 24000, pool: WPN, hp: { w: 1, p: 1, a: 1 }, abil: { lv: Object.fromEntries(ABIL.map(k => [k, 10])), eq: ['meteor', 'chrono'] } }, fs: { boss: 1, death: 1, hint: 1, dot: 0 },
};
const pure = Object.assign(clone(rich), { useMeta: false, useRelics: false, useCoinDoubler: false, mutSel: null });
const TZ = ['UTC', 'America/Los_Angeles', 'Pacific/Auckland'];

const GROUPS = {
  async gen(gold) {
    for (const tz of TZ) {
      const page = await open({ tz }), got = await page.evaluate((ids) => ids.map(id => { const s = NOVA.p4.weekly.setup(id); return s && [s.id, s.ship, s.abil, s.mut, s.twist, s.hash, s.seed % 4]; }), gold.weeks.map(w => w[0]));
      const diff = got.filter((g, i) => !eq(g, gold.weeks[i]));
      line(!diff.length && got.length === 261, `gen ${tz}: ${got.length} setups equal the golden files`, diff.length ? diff.length + ' differ, e.g. ' + JSON.stringify(diff[0]) : '');
      await done(page);
    }
    const own = WEEKS.map(w => setupOf(...w)); line(eq(own, gold.weeks), 'gen the spec written a second time gives the same 261 setups');
    const pg = await open({ now: NOW }), fly = await pg.evaluate((ids) => ids.map(id => { const ok = NOVA.p4.weekly.start(id); if (ok) { T.die(); T.collect(); } return ok; }), ['2026-W01', '2026-W51', '2026-W52', '2026-W53', CUT, '2027-W02']); line(eq(fly, [false, false, false, false, true, true]), 'gen a week of the old rules is not flown any more, the first week of the new ones is', JSON.stringify(fly)); await done(pg);
    const btn = []; for (const t of [Date.UTC(2027, 0, 2, 12), Date.UTC(2027, 0, 4, 12)]) { const q = await open({ now: t, save: Object.assign(clone(newbie), { coins: 41 }) }); btn.push(await q.evaluate(() => { document.getElementById('goalsBtn').click(); document.querySelector('#goals [data-tab="week"]').click(); const b = document.querySelector('[data-wk="fly"]'), n = b && b.nextElementSibling; return [!!b && !b.disabled, n ? n.textContent.trim() : '']; })); await done(q); }
    line(eq(btn.map(b => b[0]), [false, true]) && /^New rules: it flies again from Monday on\.$/.test(btn[0][1]) && !/New rules/.test(btn[1][1]), 'gen in the last week of the old rules the button waits for Monday and says so', JSON.stringify(btn));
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
    const weeks = Array.from({ length: 10 }, (_, i) => gold.weeks[60 + i][0]); let same = 0, tails = 0, alike = 0; const notes = [], rand = new Set();
    const run = async (id, seed) => { const page = await open({ save: newbie });
      const r = await page.evaluate(([id, seed]) => {
        Math.random = T.rng(seed); const G = NOVA.G, out = { hands: [], cache: null, spawn: [] };
        if (!NOVA.p4.weekly.start(id)) return null;
        G.player.damageMult = 60; let n = 0; G.charges.reroll = G.charges.banish = 1;      // in a Drought week the first Banish may still lie on the field for one pilot and not for the other
        for (let i = 0; i < 120000 && !(out.cache && n >= 8); i++) {
          if (G.state === 'levelup') {
            out.hands.push(T.hand());
            if (G.pickMode !== 'fork') { n++; if (n === 3 && G.charges.reroll > 0) { NOVA.p2.reroll(); out.hands.push('reroll ' + T.hand()); } if (n >= 8) G.player.xpMult = 0; if (n === 4 && G.charges.banish > 0 && NOVA.p2.banish(0)) { out.hands.push('banish ' + (G.state === 'levelup' ? T.hand() : G.state)); continue; } }      // since 4.0.2 a Banish ends the level-up
            const L = G.pendingCards.filter(c => !c.off); NOVA.applyCard(L[(n * 2 + 1) % L.length]);
          } else if (G.state === 'cache') { if (!out.cache) { out.cache = G.cacheCards.map(T.cid).join(' '); out.build = G.player.weapons.map(w => w.key + w.level).join(' ') + ' crit ' + (G.player.crit >= 0.15 - 1e-9); } NOVA.p2.pickCache(-1); }
          else if (G.state === 'play') { G.player.invuln = 5; if (n >= 8) { G.gems.length = 0; if (G.wave < 9) G.waveT += 1; } NOVA.step(1 / 60, 1); for (const e of G.enemies) if (!e.__seen) { e.__seen = 1; if (out.spawn.length < 20) out.spawn.push(Math.round(e.x) + '/' + Math.round(e.y)); } }
          else break;
        }
        return out;
      }, [id, seed]); await done(page); return r; };
    for (const id of weeks) {
      const a = await run(id, 11), b = await run(id, 987654);
      const m = a && b ? Math.min(a.hands.length, b.hands.length) : 0;   // more kills before the first cache can mean one more hand
      const ok = m >= 8 && a.cache && eq(a.hands.slice(0, m), b.hands.slice(0, m)) && (a.cache === b.cache || a.build !== b.build);      // a module only turns up when it fits: one hand more can put another weapon on board, and with it other modules
      if (a && b && a.build === b.build) alike++; if (ok) same++; else { const i = a && b ? a.hands.findIndex((h, j) => h !== b.hands[j]) : -1; notes.push(id + (a && b ? ` ${m} hands, first difference at ${i}: ${JSON.stringify([a.hands.slice(Math.max(0, i - 2), i + 1), b.hands.slice(Math.max(0, i - 2), i + 1)])}, caches ${a.cache} | ${b.cache}` : ' not flown')); }
      if (a && b && a.spawn.length === 20 && !eq(a.spawn, b.spawn)) tails++; if (a) rand.add(a.hands[0] + a.cache);
    }
    line(same === 10 && alike > 5, `deals ${same}/10 weeks: every hand, with a reroll and after a Banish, is the same under two random streams, and so is the first cache for the same build (${alike} weeks)`, notes[0] || '');
    line(tails === 10 && rand.size > 5, 'deals the rest of the run stays random, and weeks differ from each other', `${tails}/10 different spawns, ${rand.size} different openings`);
    const page = await open({ save: newbie }), free = await page.evaluate(() => { const R = Math.random, h = [];
      for (const s of [1, 2, 3]) { Math.random = T.rng(s); document.getElementById('playBtn').click(); NOVA.G.pendingLevels = 1; h.push(NOVA.rollCards().map(T.cid).join(' ')); T.die(); T.collect(); } return { h, back: Math.random !== R, wk: NOVA.G.wk }; });
    line(new Set(free.h).size > 1 && free.wk === null, 'deals a normal run is dealt from the ordinary random numbers', free.h.join(' | ').slice(0, 120)); await done(page);
  },
  async fair(gold) {
    const pg = await open({ save: newbie }), nb = await pg.evaluate(() => ({ caps: NOVA.p35b.caps(), mods: ['optics', 'chain', 'gravwell'].filter(k => NOVA.p3b.isUnlocked('module', k)), cards: ['heavy', 'overdrive'].filter(k => NOVA.p3b.isUnlocked('card', k)) }));
    line(nb.caps.w === 3 && nb.caps.p === 3 && nb.caps.pool < 7 && !nb.mods.length && !nb.cards.length, 'fair the new player of this test owns 1 ship, 3 + 3 slots and no Board unlock', JSON.stringify(nb)); await done(pg);
    const weeks = [60, 61, 62, 63, 64, 68].map(i => gold.weeks[i][0]), res = [];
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
      const w = a.rule === 'onegunshort' ? 3 : 4;
      if ([a, b, c].every(o => o.caps.w === w && o.caps.p === 4 && o.caps.pool === 7 && o.num.slotCap === w && o.num.pCap === 4)) caps++; else note.push(id + ' caps ' + JSON.stringify(a.caps));
      if (a.ship === g[1] && a.mut === g[3] && a.abil.length === 1 && a.abil[0].key === g[2] && a.abil[0].abil === 5 && a.rung === 0 && a.wave === 1 && a.clean && !a.pure && a.seed === g[6] && a.revives === 0
        && a.after[0] === 'menu' && a.after.slice(1, 4).every(x => x === null) && b.after[4] === 'bastion' && a.after[4] === 'vanguard') ships++; else note.push(id + ' setup ' + JSON.stringify([a.ship, a.mut, a.abil, a.after, b.after]));
    });
    line(ok === 6, `fair ${ok}/6 weeks: a new player, a veteran and a ★ PURE player start the same run (stats, weapon, ability, charges, rules, pool, first hands)`, note.join(' | ').slice(0, 900));
    line(caps === 6, `fair ${caps}/6 weeks: 4 + 4 slots (the Reaper's rule takes one weapon slot), 7 weapons in the pool`, caps === 6 ? '' : note.join(' | ').slice(0, 300));
    const pr = await open({ save: rich }), ramp = await pr.evaluate((ids) => { const G = NOVA.G, W = NOVA.p4.weekly, r = (w) => [NOVA.difficultyScale(w) / G.lp.hpK / NOVA.hpMult(w), NOVA.dmgScale(w) / G.lp.dmgK / NOVA.dmgMult(w)].map(x => Math.round(x * 1e6) / 1e6);
      const o = { late: W.LATE, meta: W.META }; W.start(ids[0]); o.wk = [1, 20, 21, 30, 40].map(r); T.die(); T.collect(); document.querySelectorAll('[data-close=goals]').forEach(b => b.click()); NOVA.startRun ? NOVA.startRun() : document.getElementById('playBtn').click(); o.normal = [1, 20, 21, 30, 40].map(r); o.state = G.state; o.own = G.wk; return o; }, weeks);
    const L = ramp.late; line(L === 0.02 && eq(ramp.wk, [0, 0, 1, 10, 20].map(n => [1 + L * n, 1 + L * n].map(x => Math.round(x * 1e6) / 1e6))) && eq(ramp.normal, [[1, 1], [1, 1], [1, 1], [1, 1], [1, 1]]) && ramp.state === 'play' && ramp.own === null, 'fair the late ramp (enemy HP and damage, 2% a wave after wave 20 since generation 3) is in weekly runs only', JSON.stringify(ramp)); await done(pr);
    line(ships === 6, `fair ${ships}/6 weeks: the week's ship, mutator, ability Lv 5 and finale, Threat 0, Wave 1, clean, no revive; the loan ends on Collect`, ships === 6 ? '' : note.join(' | ').slice(0, 300));
  },
  async iso(gold) {
    const page = await open({ save: newbie }), ids = Array.from({ length: 12 }, (_, i) => gold.weeks[60 + i][0]);
    const r = await page.evaluate((ids) => { const out = [], G = NOVA.G;
      const own = () => { const s = NOVA.save, L = s.lifeStats, P = s.p35; return JSON.parse(JSON.stringify({ exp: s.exp, ladder: s.ladder, rungSel: s.rungSel, board: s.board, mastery: s.mastery, unlocks: s.unlocks, unlockLog: s.unlockLog, unlockedWeapons: s.unlockedWeapons,
        ref: P.ref, hp: P.hp, abil: P.abil, pool: P.pool, best: s.best, L: [L.bestTime, L.bestLevel, L.bestWeapons, L.bestWave, L.bestRunWaves], maxWave: s.maxWave, meta: s.meta, relics: s.relics, ships: s.ships, ship: s.ship,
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
    const id = gold.weeks[61][0], id2 = gold.weeks[62][0];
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
    const page = await open({ save: newbie }), n = await page.evaluate((ids) => { for (const id of ids) { NOVA.p4.weekly.start(id); T.toWave(3); T.die(); T.collect(); } const S = NOVA.p4.weekly.state(); return [Object.keys(S.best), Object.keys(S.paid).length]; }, gold.weeks.slice(60, 76).map(w => w[0]));
    line(eq(n[0], gold.weeks.slice(64, 76).map(w => w[0])), 'pay the last 12 weeks flown are kept', JSON.stringify(n)); await done(page);
  },
  async boot(gold) {
    const id = gold.weeks[61][0]; let page = await open({ save: newbie });
    const a = await page.evaluate((id) => { const c0 = NOVA.save.coins; NOVA.p4.weekly.start(id); T.clear(); const pr = NOVA.save.pendingRun; return { c0, coins: pr.coins, wk: pr.rec.wk, state: NOVA.G.state, best: NOVA.p4.weekly.state().best }; }, id);
    const read = () => page.evaluate(() => ({ coins: NOVA.save.coins, st: NOVA.p4.weekly.state(), pr: NOVA.save.pendingRun, runs: NOVA.runLog().length, X: [NOVA.save.exp.clears, NOVA.save.exp.firstClear], maxWave: NOVA.save.maxWave, bt: NOVA.save.best.time, pays: NOVA.p4.weekly.pays() }));
    const again = async () => { page = await restart(page); return read(); };
    const b = await again(), c = await again(), pay = b.pays.reduce((x, y) => x + y, 0);
    line(a.state === 'victory' && a.wk.medal === 4 && !Object.keys(a.best).length && b.coins === a.c0 + a.coins + pay && b.st.paid[id] === 4 && b.st.best[id].s === a.wk.score && b.st.best[id].code === a.wk.code && b.pr === null && b.runs === 1,
      'boot a clear killed before Collect: coins, 4 medals and the result arrive at the next boot', `${a.c0} + ${a.coins} + ${pay} = ${b.coins}`);
    line(eq([b.coins, b.st, b.runs], [c.coins, c.st, c.runs]) && !b.X[0] && b.maxWave <= 11 && b.bt <= 260, 'boot the boot after that changes nothing; no expedition clear, skip tier or best time came from it', JSON.stringify([b.X, b.maxWave, b.bt])); await done(page);
    // the week of an update: whoever flew it before keeps the medals, the score of the old weapons goes; weeks that were over keep both
    const mk = (c) => ({ s: c[2], m: 2, w: 12, t: 300, k: 800, code: c[0] }), first = gold.weeks.find(w => w[0] === CUT);
    for (const old of gold.old) {
    const was = old.codes.find(c => genOf(c[1].id) > old.gen), at = randResult(mulberry(5)), week = old.weeks.find(w => genOf(w[0]) === old.gen), kept = Object.assign({}, at, { id: week[0], gen: old.gen, setup: week[5], ship: week[1] }), over = [encode(kept), kept, score(kept)];
    page = await open({ save: Object.assign({}, newbie, { p4: Object.assign({}, newbie.p4, { wk: { cs: 'ME', best: { [was[1].id]: mk(was), [over[1].id]: mk(over) }, paid: { [was[1].id]: 2, [over[1].id]: 2 }, riv: [], seen: '' } }) }) });
    const d = await page.evaluate(([w, o]) => { const S = NOVA.p4.weekly.state(); return [S.best[w] || null, S.paid[w], (S.best[o] || {}).code, S.paid[o]]; }, [was[1].id, over[1].id]);
    line(eq(d, [null, 2, over[0], 2]) && !!first, `boot generation ${old.gen}: a score flown with the old weapons in a week of the new ones is dropped, its medals stay; older weeks keep both`, JSON.stringify(d)); await done(page); }
  },
  async codes(gold) {
    const page = await open({ save: newbie }), R = mulberry(77), rs = Array.from({ length: 10000 }, () => randResult(R));
    const norm = (r) => [r.id, r.gen, r.setup, r.ship, r.cleared, r.w, r.t, r.k, r.wpn.map(w => [w.key, w.lv, !!w.evo, w.fork]), r.cs, r.cc | 0];
    const got = await page.evaluate((rs) => rs.map(r => { const c = NOVA.p4.weekly.encode(r), d = NOVA.p4.weekly.decode(c); return [c, d.ok ? d.r : d.err]; }), rs);
    let back = 0, same = 0, sc = 0; rs.forEach((r, i) => { const [c, d] = got[i]; if (typeof d === 'object' && eq(norm(d), norm(r))) back++; if (c === encode(r)) same++; if (d.s === score(r)) sc++; });
    line(back === 10000 && sc === 10000, `codes ${back}/10,000 results come back equal, with the same score`); line(same === 10000, `codes ${same}/10,000 equal the encoder written from the spec`, same === 10000 ? 'e.g. ' + got[0][0] : got[0][0] + ' vs ' + encode(rs[0]));
    const mut = []; for (let i = 0; i < 2000; i++) { const c = got[i][0], at = []; for (let j = 4; j < c.length; j++) if (c[j] !== '-') at.push(j); const j = at[Math.floor(R() * at.length)]; let x; do x = B32[Math.floor(R() * 32)]; while (x === c[j]); mut.push(c.slice(0, j) + x + c.slice(j + 1)); }
    const acc = await page.evaluate((m) => m.filter(c => NOVA.p4.weekly.decode(c).ok).length, mut); line(acc <= 1, `codes 2,000 codes with one wrong character: ${acc} accepted (at most 1 allowed)`);
    const g = await page.evaluate((codes) => codes.filter(([c, r, s]) => { const d = NOVA.p4.weekly.decode(c); return !d.ok || d.r.s !== s || NOVA.p4.weekly.encode(r) !== c; }).length, gold.codes); line(!g, `codes the ${gold.codes.length} codes in weekly-gen${GEN}.json still read and write the same`);
    for (const old of gold.old) {                  // a form that is gone (Chain Arc) reads as the one that took its place
      const own = WEEKS.filter(w => genOf(w[0]) === old.gen).map(w => setupOf(...w)), L = old.codes.slice(); for (let i = 0; i < 6; i++) { const r = Object.assign(randResult(R), { id: own[i % own.length][0], gen: old.gen, setup: own[i % own.length][5], ship: own[i % own.length][1] }); L.push([encode(r), r, score(r)]); }
      const h = await page.evaluate((codes) => codes.map(([c, r, s]) => { const d = NOVA.p4.weekly.decode(c); return d.ok ? d.r.s === s && NOVA.p4.weekly.encode(d.r) === c ? 'same' : 'other' : d.err; }), L), hx = L.map(c => (genOf(c[1].id) === old.gen ? 'same' : 'old'));
      line(eq(h, hx) && hx.includes('same') && hx.includes('old'), `codes of generation ${old.gen}, flown with the old weapons: those of their own weeks read as before, those of later weeks are told apart`, JSON.stringify([hx.filter(x => x === 'same').length, hx.filter(x => x === 'old').length])); }
    const c0 = got[3][0], L = 'NOVA SURVIVOR · Week 51 · Reaper · GOLD · 33,412 · ' + c0, newer = encode(Object.assign({}, rs[3], { gen: GEN + 1 })), wrong = encode(Object.assign({}, rs[3], { setup: (rs[3].setup + 1) % 65536 }));
    const cases = { line: L, lower: L.toLowerCase(), wrapped: L.replace(/-/g, '-\n '), after: L + ' beat that, 100% clean! NW1', dashes: c0.replace(/-/g, '–'), invisible: c0.split('').join('\u200b'), confused: c0.replace(/0/g, 'O').replace(/1(?!-)/g, 'I').replace('NWI', 'NW1'),
      none: 'hello', empty: '', nul: null, num: 12, xfer: 'NVT1.123.abc.def', newer, nw2: c0.replace('NW1', 'NW2'), wrong, cut: c0.slice(0, -6), short: 'NW1-', huge: 'NW1-' + 'Z'.repeat(100000) };
    const o = await page.evaluate((cs) => Object.fromEntries(Object.entries(cs).map(([k, v]) => { const d = NOVA.p4.weekly.decode(v); return [k, d.ok ? 'ok' : d.err]; })), cases);
    const exp = { line: 'ok', lower: 'ok', wrapped: 'ok', after: 'ok', dashes: 'ok', invisible: 'ok', confused: 'ok', none: 'none', empty: 'none', nul: 'none', num: 'none', xfer: 'none', newer: 'new', nw2: 'new', wrong: 'bad', cut: 'bad', short: 'none', huge: 'bad' };
    line(eq(o, exp), 'codes pasted messages, wrapped lines, swapped dashes and confused letters read; other text, damaged, forged and newer codes are told apart', JSON.stringify(Object.keys(exp).filter(k => o[k] !== exp[k]).map(k => k + ': ' + o[k])));
    await done(page);
  },
};
// ---- ui: everything the player sees of it (4.3.6, 4.3.7). now = Thursday of 2027-W02
const WK = '2027-W02', NOW = Date.UTC(2027, 0, 14, 12), HURRY = /\bmiss(ed|ing)?\b|count ?down|hurry|expire|last chance|ends? in\b|resets? in\b|time left|(hours?|days?) left|\b\d+ ?[hd] \d+ ?m|don['’]t lose|streak/i;
const vet = Object.assign(clone(newbie), { coins: 4200, ships: ['vanguard', 'reaper'], maxWave: 24, lifeStats: Object.assign({}, newbie.lifeStats, { bosses: 5, bestWave: 24 }) });
const mk = (id, o) => { const g = setupOf(...WEEKS.find(w => w[0] === id)); return encode(Object.assign({ id, gen: genOf(id), setup: g[5], ship: g[1], cleared: false, w: 20, t: 400, k: 3000, wpn: [{ key: 'blaster', lv: 5, evo: false, fork: null }], cs: 'ORION' }, o)); };
GROUPS.ui = async () => {
  const SU = setupOf(...WEEKS.find(w => w[0] === WK)), SHIP = NAME[SU[1]], RULES = 'Week 2 · ' + (SU[3] ? NAME[SU[3]] + ' · ' : '') + NAME[SU[4]];
  // who sees the tab, and the dot
  let page = await open({ now: NOW, save: Object.assign(clone(newbie), { lifeStats: Object.assign({}, newbie.lifeStats, { bosses: 0, bestWave: 8 }) }) });
  const seen = () => page.evaluate(() => { const on = (id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden'); };
    return { tab: on('weekTab'), dot: on('tabBadgeWeek'), tile: on('goalsBadge') && document.getElementById('goalsBadge').classList.contains('dot'), sub: document.getElementById('goalsSub').textContent.replace(/\s/g, ' ') }; });
  const a0 = await seen(); await page.evaluate(() => NOVA.p4.weekly.tab()); const a1 = await page.evaluate(() => document.getElementById('goals').classList.contains('hidden'));
  await done(page);
  page = await open({ now: NOW, save: vet }); const tap = (q) => page.evaluate((q) => document.querySelector(q).click(), q);   // the splash stays: these pages have no animation frames
  await tap('#goalsBtn'); const a2 = await seen();
  await tap('#weekTab'); const a3 = await seen(), head = await page.evaluate(() => document.querySelector('.wk-head').textContent);
  page = await restart(page, { now: NOW }); const a4 = await seen();
  const a5 = await page.evaluate((t) => { window.__now(t); document.getElementById('goalsBtn').click(); return NOVA.p4.weekly.due(); }, NOW + 7 * DAY);
  line(!a0.tab && !a0.dot && !a0.tile && a0.sub === 'Daily · Board' && a1, 'ui   before the first sector boss there is no Weekly tab, no dot and no word of it', JSON.stringify(a0));
  line(a2.tab && a2.dot && a2.tile && a2.sub === 'Daily · Weekly · Board' && a3.tab && !a3.dot && !a3.tile && !a4.dot && !a4.tile && a5 && head === 'Week 2 · JAN 11 – JAN 17',
    'ui   the dot waits until the tab was opened, stays away after a restart and comes back with the next week', JSON.stringify({ a2, a3, a4, a5, head }));
  await done(page);

  // every week's card at the narrowest phone
  page = await open({ now: NOW, save: vet, vp: { width: 320, height: 568 } }); await page.evaluate(() => NOVA.p4.weekly.tab()); await page.waitForTimeout(150);
  const cards = await page.evaluate(({ weeks, mon0, hurry }) => {
    const W = NOVA.p4.weekly, el = document.getElementById('weekPane'), sc = document.getElementById('goals'), re = new RegExp(hurry, 'i'), bad = [], tall = [];
    for (const [id, idx] of weeks) {
      window.__now(mon0 + (idx * 7 + 3) * 864e5 + 43200e3); W.tab(); const s = W.setup(id), t = el.innerText, need = [s.ship, NOVA.WEAPONS[s.abil].name, W.TWISTS[s.twist].name, W.TWISTS[s.twist].desc, 'Week ' + s.w];
      if (s.mut) need.push(NOVA.p3.MUTATORS ? NOVA.p3.MUTATORS[s.mut].name : ''); const flat = t.toLowerCase().replace(/\s+/g, ' ');
      const lost = need.filter(x => flat.indexOf(String(x).toLowerCase()) < 0); if (lost.length) bad.push(id + ' lacks ' + lost.join(', '));
      if (sc.scrollWidth > sc.clientWidth + 1) bad.push(id + ' is ' + sc.scrollWidth + ' px wide');
      el.querySelectorAll('*').forEach(x => { if (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX === 'hidden' && x.clientWidth) bad.push(id + ' cuts ' + (x.className || x.tagName) + ' "' + x.textContent.trim().slice(0, 24) + '"'); });
      if (re.test(t)) bad.push(id + ' hurries: ' + re.exec(t)[0]);
      const f = el.querySelector('[data-wk=fly]').getBoundingClientRect(); tall.push(Math.round(f.bottom + sc.scrollTop));
    }
    return { bad, max: Math.max(...tall) };
  }, { weeks: WEEKS, mon0: MON0, hurry: HURRY.source });
  line(!cards.bad.length, 'ui   261 week cards at 320 px: every rule named, nothing cut, nothing wider than the screen, no hurry', cards.bad.length ? cards.bad.length + ': ' + cards.bad.slice(0, 4).join(' | ') : 'FLY ends at most ' + cards.max + ' px down');
  await done(page);

  // callsign, a run, its results, Share, Collect
  page = await open({ now: NOW, save: vet });
  await page.evaluate(() => { window.__copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } }); });
  await page.evaluate(() => NOVA.p4.weekly.tab());
  const wk = (a) => page.evaluate((a) => document.querySelector('#weekPane [data-wk=' + a + ']').click(), a), name = async (t) => { await wk('cs'); await page.fill('#p4wIn', t); await wk('name'); return page.evaluate(() => [NOVA.p4.weekly.callsign(), NOVA.save.p4.wk.cs, document.getElementById('weekPane').innerText.indexOf(NOVA.p4.weekly.callsign()) >= 0]); };
  const n0 = await page.evaluate(() => NOVA.p4.weekly.callsign()), n1 = await name(''), n2 = await name('<b>"x"'), n3 = await name(' max  10_a.b '), n4 = await name('kestrel7');
  line(/^PILOT-[0-9A-Z]{3}$/.test(n0) && n1[0] === n0 && n2[0] === 'BXB'.slice(0, n2[0].length) && !/[<>"]/.test(n2[1]) && n3[0].length <= 10 && !/ {2}|^ | $/.test(n3[0]) && n4[0] === 'KESTREL7' && n4[2],
    'ui   callsign: a default, no markup, one space at most, 10 characters', JSON.stringify([n0, n1[0], n2[0], n3[0], n4[0]]));
  await wk('fly'); const st = await page.evaluate(() => { const r = NOVA.p4.weekly.run(); return { id: r && r.wk.id, s: NOVA.G.state, goals: document.getElementById('goals').classList.contains('hidden') }; });
  const inRun = await page.evaluate(() => { document.getElementById('pauseBtn').click(); document.getElementById('pauseGoalsBtn').click(); document.getElementById('weekTab').click(); const f = document.querySelector('#weekPane [data-wk=fly]'), r = [f.disabled, NOVA.p4.weekly.start(), document.getElementById('weekPane').innerText.indexOf('Finish this run first') >= 0,
    document.getElementById('p2PauseInfo') ? 1 : 0, (document.querySelector('.wk-pause') || {}).textContent]; document.querySelector('[data-close=goals]').click(); document.getElementById('resumeBtn').click(); return r; });
  line(st.id === WK && st.s === 'play' && st.goals && inRun[0] === true && !inRun[1] && inRun[2] && inRun[4] === RULES, 'ui   FLY THIS WEEK starts it; no second one from inside a run; Pause names the week', JSON.stringify([st, inRun]));
  const res = await page.evaluate(() => { const G = NOVA.G; T.toWave(33); G.kills = 4321; G.time = 611; T.die(); const go = document.getElementById('gameover'), t = go.innerText, before = NOVA.save.coins, pays = NOVA.p4.weekly.pays();
    const lit = [...document.querySelectorAll('#goWeek .wk-medal')].map(m => m.classList.contains('got')), won = (document.querySelector('.wk-won') || {}).textContent, sc = document.querySelector('.wk-score b').textContent, rev = getComputedStyle(document.getElementById('adReviveBtn')).display, run = G.runCoins;
    document.getElementById('goShare').click(); return { t, before, pays, lit, won, sc, rev, run, r: NOVA.p4.weekly.result() }; });
  await page.waitForTimeout(50); const copied = await page.evaluate(() => window.__copied[0]), back = await page.evaluate((c) => NOVA.p4.weekly.decode(c), copied);
  const three = res.pays[0] + res.pays[1] + res.pays[2];
  line(res.sc === '32,432' && eq(res.lit, [true, true, true, false]) && res.won.replace(/\D/g, '') === String(three) && !HURRY.test(res.t) && res.t.toUpperCase().indexOf('WEEKLY · WEEK 2 · ' + SHIP.toUpperCase()) >= 0,
    'ui   the results card: score, medals reached, their coins', JSON.stringify([res.sc, res.lit, res.won, three]));
  line(copied.indexOf('NOVA SURVIVOR · Week 2 · ' + SHIP + ' · GOLD · 32,432 · NW1-') === 0 && /NW1-[0-9A-Z-]+$/.test(copied) && back.ok && back.r.cs === 'KESTREL7' && back.r.s === 32432 && back.r.w === 33 && back.r.k === 4321, 'ui   Share copies one line whose code holds the result', copied);
  const col = await page.evaluate(() => { const c0 = NOVA.save.coins; T.collect(); const s = NOVA.p4.weekly.state(); return { d: NOVA.save.coins - c0, best: s.best['2027-W02'], paid: s.paid['2027-W02'], tab: !document.getElementById('goals').classList.contains('hidden') && document.getElementById('weekTab').classList.contains('active'),
    ticks: [...document.querySelectorAll('#weekPane .wk-medal span')].map(x => x.textContent.trim() === '✓'), txt: document.getElementById('weekPane').innerText }; });
  line(col.d >= three && col.best && col.best.s === 32432 && col.paid === 3 && col.tab && eq(col.ticks, [true, true, true, false]) && col.txt.indexOf('32,432') >= 0 && !HURRY.test(col.txt), 'ui   Collect pays them and comes back to the tab with the new best', JSON.stringify([col.d, three, col.paid, col.ticks]));
  // Share with no clipboard at all: the text itself
  const hand = await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); document.execCommand = () => false; document.querySelector('#weekPane [data-wk=share]').click(); const o = document.querySelector('#weekPane .wk-out'); return o && o.value; });
  line((hand || '').indexOf('NOVA SURVIVOR · Week 2 · ' + SHIP + ' · GOLD · 32,432 · NW1-') === 0, 'ui   without a clipboard the text is shown to select');

  // rivals: typed and pasted, all the answers, the order, one row per name, removing
  const add = async (t) => { if (!await page.$('#p4wIn')) await wk('paste'); await page.fill('#p4wIn', t); await page.keyboard.press('Enter'); return page.evaluate(() => { const e = document.querySelector('#weekPane .p4d-err'); return e ? e.textContent : (document.getElementById('toast') || {}).textContent; }); };
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#weekPane > .wk-list .wk-riv')].map(l => l.querySelector('.cs').textContent + ' ' + l.querySelector('b').textContent));
  const R1 = mk(WK, { cs: 'ORION', w: 30, k: 5000 }), R2 = mk(WK, { cs: 'ORION', w: 36, k: 6000 }), R3 = mk(WK, { cs: 'VEGA-1', cleared: true, w: 40, t: 800, k: 9000 }), R4 = mk('2026-W51', { cs: 'LYRA', w: 25 }), R5 = mk('2027-W04', { cs: 'ATLAS', w: 12 }), R6 = encode(Object.assign({}, { id: WK, gen: GEN - 1, setup: SU[5], ship: SU[1], cleared: false, w: 20, t: 400, k: 3000, wpn: [], cs: 'OLD' }));
  const an = []; for (const t of ['hello', R1.slice(0, -1) + (R1.slice(-1) === '7' ? '8' : '7'), copied, R1, R1, R2, R1, 'look: ' + R3.toLowerCase(), R4, R5, R6]) an.push(await add(t));
  const exp = ["That isn't a NOVA weekly result.", 'The result code is damaged. Copy it again.', "That's your own result.", 'ORION · 29,500 added.', 'ORION is already here with 29,500.', 'ORION · 35,600 added.', 'ORION is already here with 35,600.', 'VEGA-1 · 57,000 added.', 'Saved under Past weeks (Week 51).', 'Saved for Week 4.', 'This result was flown with the old weapons.'];
  const rw = await rows(); await wk('no'); await page.evaluate(() => { document.querySelector('#weekPane > .wk-list [data-wk=riv]').click(); }); const det = await page.evaluate(() => (document.querySelector('.wk-riv-d') || {}).innerText);
  line(eq(an.map(x => (x || '').trim()), exp), 'ui   Paste result answers in 11 cases', JSON.stringify(an.map((x, i) => (x || '').trim() === exp[i] ? '' : x).filter(Boolean)));
  line(eq(rw, ['VEGA-1 57,000', 'ORION 35,600', 'You 32,432']) && /cleared in 13:20 · 9,000 kills/i.test(det || ''), 'ui   rivals and the own best in one list, best first; a tap shows the run', JSON.stringify([rw, det]));
  const past = await page.evaluate(() => { const d = document.querySelector('.wk-past'); d.open = true; return d.innerText.replace(/\s+/g, ' '); }), del = await page.evaluate(() => { document.querySelector('#weekPane > .wk-list [data-wk=del]').click(); return NOVA.p4.weekly.rivals().length; });
  line(/Week 4 · 2027 · \w+ 1 ATLAS/i.test(past) && /Week 51 · 2026 · \w+ 1 LYRA/i.test(past) && del === 3 && eq(await rows(), ['ORION 35,600', 'You 32,432']), 'ui   other weeks are listed below, newest first; × removes one rival', past);
  const paste = await page.evaluate((c) => new Promise(res => { document.querySelector('#weekPane [data-wk=paste]').click(); const i = document.getElementById('p4wIn'); i.value = c; i.dispatchEvent(new Event('paste', { bubbles: true })); setTimeout(() => res(NOVA.p4.weekly.rivals().length), 80); }), mk(WK, { cs: 'PASTED', w: 14 }));
  const many = await page.evaluate((cs) => { cs.forEach(c => NOVA.p4.weekly.add(c)); const r = NOVA.p4.weekly.rivals(); return [r.length, r.filter(x => x.id !== '2027-W02').length]; }, Array.from({ length: 34 }, (_, i) => mk(WK, { cs: 'P' + i, w: 5 + i, k: 100 + i })));
  line(paste === 4 && many[0] === 30 && many[1] === 0, 'ui   a paste adds at once; 30 rivals are kept, this week\'s first', JSON.stringify([paste, many]));

  // the tab left open over Sunday midnight
  const mid = await page.evaluate((t) => { NOVA.p4.weekly.tab(); window.__now(t); document.querySelector('#weekPane [data-wk=fly]').click(); return [NOVA.G.state, document.querySelector('.wk-head').textContent, document.getElementById('toast').textContent.trim(), !!NOVA.p4.weekly.run()]; }, Date.UTC(2027, 0, 18, 0, 1));
  line(mid[0] === 'menu' && /^Week 3/.test(mid[1]) && mid[2] === 'A new weekly has started.' && !mid[3], 'ui   the tab open over Sunday midnight shows the new week before it flies', JSON.stringify(mid));
  await done(page);

  // a crafted save: markup in every text of the block, codes that are not codes, a name that fits nobody
  const X = '<img src=x onerror="window.__xss=1">', evil = Object.assign(clone(vet), { p4: { wk: { cs: X, best: { '2026-W51': { s: 9e9, m: 9, w: X, t: X, k: X, code: X }, [X]: { s: 5, code: R1 }, '2026-W50': { s: 31000, m: 3, w: 32, t: 500, k: 10, code: mk('2026-W50', { w: 32 }) } },
    paid: { [WK]: 99, [X]: 4, '2026-W51': X }, riv: [{ wk: X, code: R1, at: X }, { wk: WK, code: X, at: 1 }, { wk: '2026-W51', code: R2, at: 1 }, { wk: WK, code: R3, at: 'x' }, null, 7, X], seen: X } } });
  page = await open({ now: NOW, save: evil }); const ev = await page.evaluate(async () => { NOVA.p4.weekly.tab(); const d = document.querySelector('.wk-past'); if (d) d.open = true; await new Promise(r => setTimeout(r, 200)); const el = document.getElementById('weekPane');
    return { xss: window.__xss | 0, img: el.querySelectorAll('img').length, lt: /[<>"]/.test(JSON.stringify(NOVA.p4.weekly.state()).replace(/"/g, '')), st: NOVA.p4.weekly.state(), bad: /NaN|undefined|Infinity/.test(el.innerText) }; });
  line(!ev.xss && !ev.img && !ev.lt && !ev.bad && (ev.st.paid[WK] | 0) <= 4 && ev.st.riv.every(r => r.code === R3 || r.wk === WK), 'ui   a crafted save runs no script and shows no broken value', JSON.stringify(ev).slice(0, 400));
  await done(page);
  // the texts themselves
  const src = fs.readFileSync(path.join(root, 'game.js'), 'utf8'), reg = src.slice(src.indexOf('// ===== PHASE 4 · B ====='), src.indexOf('// ===== end PHASE 4 · B =====')).replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  const hits = (reg.match(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g) || []).filter(s => HURRY.test(s.replace(/never expires/g, '')));   // the Flight Log says the opposite of a deadline
  line(!hits.length && !/\bge\b/.test((reg.match(/'[^'\n]*'/g) || []).join(' ').replace(/\bge:/g, '')), 'ui   no text of the weekly counts down, hurries or says "missed"', hits.slice(0, 3).join(' | '));
};

async function runGroups(groups, title, arg) {      // every group (or --only), a crash fails its group, then the verdict
  const t0 = Date.now(); browser = await chromium.launch();
  for (const g of Object.keys(groups)) if (want(g)) { try { await groups[g](arg); } catch (e) { line(false, g + ' crashed', String(e && e.stack || e).slice(0, 700)); } }
  await browser.close();
  line(!errors.length, 'no console or page error', errors.slice(0, 3).join(' | '));
  console.log(`\n${title}: ${bad ? bad + ' FAILED' : 'all PASS'} (${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(bad ? 1 : 0);
}
module.exports = { open, restart, done, line, runGroups, newbie, rich, clone, eq, root };   // tools/bot/flightlog.js uses the same harness
if (require.main === module) { const all = FIRST.map((w, i) => JSON.parse(fs.readFileSync(goldOf(i + 1), 'utf8'))); runGroups(GROUPS, 'WEEKLY', { weeks: [].concat(...all.map(g => g.weeks.filter(w => genOf(w[0]) === g.gen))), codes: all[GEN - 1].codes, old: all.slice(0, -1) }); }
