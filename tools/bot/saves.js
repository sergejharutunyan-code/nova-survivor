// Save-fixture harness (Phase 3 spec 9.6): each fixture is written to localStorage before the game loads, the game is
// booted twice, and the save is checked after each boot. Fails on any console / page error or failed assertion.
//   node tools/bot/saves.js [--root DIR] [--only name,name]
// Builder A asserts its own fields (useMeta, ladder, rungSel, playSec, p3v) and that nothing earned changes.
// Builder B adds its assertions (starter pool, grandfathered modules, feats done-not-claimed, respec math, claim
// duplicate) in the marked B section: a checkB(fx, s, info) per fixture, run after A's checks.
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const only = args.only ? String(args.only).split(',') : null;
const SHIPS = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'];
const KEY = 'nova_survivor_save_v2', KEY_V1 = 'nova_survivor_save_v1';
const z11 = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const META15 = { might: 15, vitality: 15, swift: 15, greed: 15, magnet: 15, haste: 15 };

// ---- fixtures (plain objects, as older builds stored them)
const p2mid = {
  saveVer: 2, coins: 23456, gems: 140, crateKeys: 7, meta: META15, p2w: { coinDoubler: 1, megaDmg: 0, guardian: 0, vip: 0, arsenal: 0, gameSpeed: 0, speedPlus: 1 },
  relics: { dmg: 4, hp: 3, speed: 1, firerate: 2, magnet: 0, xp: 1, crit: 2 }, useRelics: true, useCoinDoubler: true,
  maxWave: 52, skipMax: 31, startWave: 21, skipOn: true, skipV: 2,
  lifeStats: { kills: 160000, coins: 410000, bosses: 210, runs: 120, bestTime: 1900, bestLevel: 61, bestWeapons: 6, bestWave: 52, totalXp: 900000, wavesPlayed: 3600 },
  quests: { slayer: 4, survivor: 3, tycoon: 4, ascend: 3, boss: 3, veteran: 2, purist: 2 }, questProg: { slayer: 1200, survivor: 0, tycoon: 5000, ascend: 0, boss: 4, veteran: 3, purist: 1 },
  unlockedWeapons: ['tempest', 'meteor'], ships: ['vanguard', 'bastion', 'reaper'], ship: 'bastion',
  mastery: { evolved: ['blaster', 'spread', 'orbit', 'missile'], shipKills: { vanguard: 90000, bastion: 50000, reaper: 20000 }, shipRuns: { vanguard: 70, bastion: 35, reaper: 15 }, shipBestTime: {}, shipBestLevel: {}, claimed: { evo1: 1 } },
  codex: { mods: ['salvage', 'plating', 'tractor', 'lens', 'dampers', 'capacitor', 'glass', 'feed', 'lattice', 'optics', 'adrenal', 'bounty', 'twincore', 'phoenix'],
           forks: ['nova.sunder', 'nova.x', 'orbit.bulwark', 'orbit.twin', 'laser.a', 'laser.b'], maxed: ['blaster', 'spread', 'orbit', 'missile', 'laser'] },
  exp: { clears: 8, cleanClears: 2, firstClear: 1790000000000, bestTime: 780, endlessBest: 47,
         ship: { vanguard: { clears: 4, best: 780 }, bastion: { clears: 3, best: 820 }, reaper: { clears: 1, best: 900 } } },
  fs: { boss: 1, death: 1, hint: 1, dot: 0 }, battleLog: [{ wave: 40, time: 800, kills: 3000, coins: 9000, premium: true, skipped: false, ship: 'vanguard', cy: 1, out: 'extracted', cleared: 1 }],
  pity: 3, muted: 1,
};
const p1a = {   // Phase 1a: no codex, no Phase 2 fields, an exp block with clears
  saveVer: 2, coins: 5400, gems: 60, crateKeys: 2, meta: { might: 9, vitality: 8, swift: 6, greed: 7, magnet: 5, haste: 6 },
  relics: { dmg: 1, hp: 0, speed: 0, firerate: 0, magnet: 0, xp: 0, crit: 0 }, maxWave: 41, skipMax: 21, startWave: 1, skipOn: true, skipV: 2,
  lifeStats: { kills: 40000, coins: 70000, bosses: 40, runs: 35, bestTime: 1000, bestLevel: 48, bestWeapons: 5, bestWave: 41, totalXp: 0, wavesPlayed: 0 },
  ships: ['vanguard', 'reaper'], ship: 'reaper', unlockedWeapons: ['tempest'],
  exp: { clears: 2, cleanClears: 0, firstClear: 1780000000000, bestTime: 860, endlessBest: 0, ship: { reaper: { clears: 2, best: 860 } } },
  fs: { boss: 1, death: 1, hint: 1, dot: 0 }, muted: 1,
};
const v1 = {    // a v1 save (no saveVer, old premium items) under the v1 key: the v2 migration refunds 160 + 240 + 120 + 60 + 180 gems
  coins: 900, gems: 50, meta: { might: 3, vitality: 2, swift: 1, greed: 2, magnet: 1, haste: 1 },
  p2w: { coinDoubler: 0, megaDmg: 2, guardian: 1, vip: 1, arsenal: 0, gameSpeed: 3 },
  relics: { dmg: 0, hp: 0, speed: 0, firerate: 0, magnet: 0, xp: 0, crit: 0 }, ships: ['vanguard'], ship: 'vanguard', muted: 1,
  lifeStats: { kills: 900, coins: 2000, bosses: 2, runs: 6, bestTime: 300, bestLevel: 14, bestWeapons: 3, bestWave: 12 },
};
const sov = {   // a Sovereign owner: gems unchanged, the ship stays owned, mods per the Decree rule (no refund)
  saveVer: 2, coins: 3000, gems: 333, crateKeys: 1, ships: ['vanguard', 'sovereign'], ship: 'sovereign', muted: 1, skipV: 2,
  lifeStats: { kills: 9000, coins: 20000, bosses: 12, runs: 20, bestTime: 700, bestLevel: 30, bestWeapons: 5, bestWave: 30 },
};
const FIXTURES = [
  { name: 'empty', store: {} },
  { name: 'p2mid', store: { [KEY]: p2mid } },
  { name: 'p1a', store: { [KEY]: p1a } },
  { name: 'v1', store: { [KEY_V1]: v1 } },
  { name: 'sovereign', store: { [KEY]: sov } },
];

// ---- Builder A assertions
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function checkA(fx, s, info, fail) {
  const src = fx.store[KEY] || fx.store[KEY_V1] || null;
  if (s.useMeta !== true) fail('useMeta ' + s.useMeta);
  if (s.p3v !== 1) fail('p3v ' + s.p3v);
  if (!(s.playSec >= 0)) fail('playSec ' + s.playSec);
  for (const k of SHIPS) {
    const L = s.ladder && s.ladder[k];
    if (!L || !Array.isArray(L.c) || !Array.isArray(L.p) || L.c.length !== 11 || L.p.length !== 11) { fail('ladder.' + k + ' shape'); continue; }
    const want0 = src && src.exp && src.exp.ship && src.exp.ship[k] ? src.exp.ship[k].clears | 0 : 0;
    if (L.c[0] !== want0) fail(`ladder.${k}.c[0] ${L.c[0]} != exp.ship clears ${want0}`);
    if (!eq(L.c.slice(1), z11().slice(1)) || !eq(L.p, z11())) fail('ladder.' + k + ' not zero above rung 0');
    if (info.unl[k] !== (want0 > 0 ? 1 : 0)) fail(`Threat 1 open for ${k}: ${info.unl[k]}`);
    if ((s.rungSel || {})[k] !== 0) fail('rungSel.' + k + ' ' + (s.rungSel || {})[k]);
  }
  if (s.mutSel !== null) fail('mutSel ' + s.mutSel);
  if (src && fx.name !== 'v1') {   // nothing earned changes
    for (const k of ['coins', 'gems', 'crateKeys', 'ships', 'unlockedWeapons', 'maxWave', 'skipMax', 'pity'])
      if (src[k] !== undefined && !eq(s[k], src[k])) fail(k + ' changed: ' + JSON.stringify(src[k]) + ' -> ' + JSON.stringify(s[k]));
    for (const k of ['meta', 'relics', 'quests', 'questProg', 'lifeStats'])
      if (src[k]) for (const f in src[k]) if (!eq(s[k][f], src[k][f])) fail(k + '.' + f + ' changed');
    if (src.mastery && !eq(s.mastery.evolved, src.mastery.evolved)) fail('mastery.evolved changed');
    if (src.p2w && s.p2w.coinDoubler !== src.p2w.coinDoubler) fail('coinDoubler changed');
  }
  if (fx.name === 'v1') {
    if (s.saveVer !== 2) fail('v1 saveVer ' + s.saveVer);
    if (s.gems !== 50 + 760) fail('v1 refund gems ' + s.gems + ' (want 810)');
    if (s.p2w.speedPlus !== 1 || s.p2w.megaDmg !== 0 || s.p2w.vip !== 0) fail('v1 p2w ' + JSON.stringify(s.p2w));
    if (s.coins !== 900) fail('v1 coins ' + s.coins);
  }
  if (fx.name === 'sovereign') {
    if (s.gems !== 333) fail('sovereign gems ' + s.gems);
    if (!s.ships.includes('sovereign') || s.ship !== 'sovereign') fail('sovereign not owned / equipped');
    if (!eq(info.sovMods, { dmg: 0.10, speed: -0.10, magnet: -0.30 })) fail('sovereign mods ' + JSON.stringify(info.sovMods));
  }
  if (fx.name === 'p2mid' && info.base.maxHp <= 100) fail('p2mid meta not applied to baseStats');
}

// ---- Builder B assertions (B: add per-fixture checks here: starter pool / 16 grandfathered modules (src 'grandfather'),
// history feats done-not-claimed, respec math, claim duplicate). Signature: checkB(fx, s, info, fail).
const B_CHECKS = [];

(async () => {
  const browser = await chromium.launch();
  let bad = 0;
  for (const fx of FIXTURES) {
    if (only && !only.includes(fx.name)) continue;
    const ctx = await browser.newContext({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.addInitScript((store) => { try { if (location.protocol === 'file:' && !sessionStorage.getItem('fx')) {
      localStorage.clear(); for (const k in store) localStorage.setItem(k, JSON.stringify(store[k])); sessionStorage.setItem('fx', '1'); } } catch (_) {} }, fx.store);
    const snaps = [];
    for (let boot = 1; boot <= 2; boot++) {
      if (boot === 1) await page.goto('file://' + root + '/index.html'); else await page.reload();
      await page.waitForTimeout(3000);           // one-time notices (store refund 1.5 s, skip note 2.6 s) have fired
      snaps.push(await page.evaluate(() => ({ save: JSON.parse(JSON.stringify(NOVA.save)),
        unl: Object.fromEntries(Object.keys(NOVA.SHIPS).map(k => [k, NOVA.p3 ? NOVA.p3.unlockedRung(k) : null])),
        sovMods: NOVA.SHIPS.sovereign.mods, base: NOVA.baseStats() })));
    }
    const fails = [];
    snaps.forEach((info, i) => {
      const fail = (m) => fails.push('boot ' + (i + 1) + ': ' + m);
      checkA(fx, info.save, info, fail);
      for (const c of B_CHECKS) c(fx, info.save, info, fail);
    });
    const strip = (s) => { const o = Object.assign({}, s); delete o.daily; delete o.login; delete o.adGems; return JSON.stringify(o); };
    if (strip(snaps[0].save) !== strip(snaps[1].save)) {
      const a = snaps[0].save, b = snaps[1].save, diff = Object.keys(Object.assign({}, a, b)).filter(k => !['daily', 'login', 'adGems'].includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      fails.push('not idempotent: ' + diff.join(', '));
    }
    for (const e of errors) fails.push(e);
    console.log(`${fails.length ? 'FAIL' : 'PASS'} ${fx.name}${fails.length ? '\n  ' + fails.slice(0, 12).join('\n  ') : ''}`);
    if (fails.length) bad++;
    await ctx.close();
  }
  await browser.close();
  console.log(bad ? `saves: ${bad} fixture(s) failed` : 'saves: all fixtures PASS');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
