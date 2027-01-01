// Save-fixture harness (Phase 3 spec 9.6): each fixture is written to localStorage before the game loads, the game is
// booted twice, and the save is checked after each boot. Fails on any console / page error or failed assertion.
//   node tools/bot/saves.js [--root DIR] [--only name,name]   (names: fixtures, actionsB, fail, downgrade, rollback, shapes, kinds, endings, skip, fail4, consent, log)
// Builder A asserts its own fields (useMeta, ladder, rungSel, playSec, p3v) and that nothing earned changes.
// Builder B adds its assertions (starter pool, grandfathered modules, feats done-not-claimed, respec math, claim
// duplicate) in the marked B section: a checkB(fx, s, info) per fixture, run after A's checks.
// Phase 3.5 · A (docs/phase35-build-identity.md 13.1): every fixture is converted once (gems → coins at R = 120, exact
// coins per 10.5), the pre-2.2 backup equals the pre-boot raw string, boot 2 changes nothing, a failure injected at the
// credits step leaves the save untouched and the next boot credits exactly once, and a 2.1 downgrade's gems: 25 is
// converted quietly. The fixtures keep their gems: they are old saves.
// Phase 3.5 · B (14.2): NOVA.p35b.caps() on each fixture's menu (weapon / passive caps, pool) after both boots (EXP35B).
// Phase 4 · A (docs/phase4-breadth-and-cadence.md 4.1.10-4.1.12): every fixture is migrated to 2.3 once (p4v 1): the right
// grandfathered gf-* entries and ffBase (EXP4), unchanged coins, the pre-2.3 backup equals the pre-boot raw string, the
// simulated store account is seeded, NOVA.p4.check() passes and boot 2 changes nothing; then 7 fixtures × 3 __failAt
// ('backup', 'grandfather', 'swap'): the failed boot writes nothing of 2.3, the next boot migrates once, the one after changes
// nothing (fail4). Part A3 (4.2.1): every fixture ends with an unanswered consent record, and a damaged or foreign one is shaped
// at boot (consent).
// Phase 4 · B (4.5): every fixture gets the Flight Log credit for its earlier flights once (exact, at most 15,000); damaged logs and
// cosmetics are shaped; and a 2.4 save survives a boot of the real 2.3 (git archive of its commit) and comes back unchanged (log).
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
// Init scripts seed a page once per tab: the marker is window.name, which survives reloads. (sessionStorage is not
// always bound yet when an init script runs on a file:// reload, so a sessionStorage marker could re-seed boot 2.)
const only = args.only ? String(args.only).split(',').map(n => n === 'empty' ? 'fresh' : n) : null;   // 'empty' is the old name of 'fresh'
const SHIPS = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'];
const KEY = 'nova_survivor_save_v2', KEY_V1 = 'nova_survivor_save_v1';
const z11 = () => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
// Release 2.5: the wave skip is gone; each start a save had bought is paid back once (11: 255, 21: 736, 31: 2,129 coins)
const BACK = { p2mid: 3120, p1a: 991, veteran: 3120 };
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
const vet = {   // Phase 3 · B: a veteran who played under Phase 3 A (ladder clears up to Threat 10), all ultimates, a deep run log
  saveVer: 2, coins: 250000, gems: 900, crateKeys: 20, meta: { might: 30, vitality: 30, swift: 25, greed: 30, magnet: 20, haste: 28 },
  relics: { dmg: 8, hp: 6, speed: 2, firerate: 4, magnet: 1, xp: 2, crit: 3 }, maxWave: 80, skipMax: 31, startWave: 1, skipOn: true, skipV: 2,
  lifeStats: { kills: 900000, coins: 3000000, bosses: 900, runs: 400, bestTime: 4000, bestLevel: 90, bestWeapons: 6, bestWave: 80, totalXp: 5000000, wavesPlayed: 15000 },
  quests: { slayer: 12, survivor: 10, tycoon: 12, ascend: 10, boss: 10, veteran: 10, purist: 5 },
  unlockedWeapons: ['tempest', 'chrono', 'meteor', 'singularity', 'annihilate', 'cryo', 'goldrush'], ships: ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'], ship: 'specter',
  mastery: { evolved: ['blaster', 'spread', 'orbit', 'missile', 'nova', 'laser'], shipKills: {}, shipRuns: {}, shipBestTime: {}, shipBestLevel: {}, claimed: {} },
  codex: { mods: ['salvage', 'plating', 'tractor', 'lens', 'dampers', 'capacitor', 'glass', 'feed', 'lattice', 'optics', 'adrenal', 'bounty', 'twincore', 'resonance', 'phoenix', 'chain'],
           forks: ['nova.sunder', 'orbit.twin'], maxed: ['blaster', 'spread', 'orbit', 'missile', 'nova', 'laser'] },
  exp: { clears: 60, cleanClears: 9, firstClear: 1770000000000, bestTime: 700, endlessBest: 80,
         ship: { vanguard: { clears: 20, best: 700 }, reaper: { clears: 10, best: 760 }, bastion: { clears: 15, best: 800 }, specter: { clears: 10, best: 720 }, sovereign: { clears: 5, best: 790 } } },
  ladder: { vanguard: { c: [20, 5, 4, 3, 2, 2, 1, 1, 1, 1, 1], p: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, bastion: { c: [15, 3, 2, 1, 0, 0, 0, 0, 0, 0, 0], p: z11() },
            reaper: { c: [10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], p: z11() }, specter: { c: [10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], p: z11() }, sovereign: { c: [5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], p: z11() } },
  rungSel: { vanguard: 2 }, useMeta: true, p3v: 1, playSec: 72000,
  battleLog: [{ wave: 40, time: 800, kills: 3000, coins: 9000, premium: false, skipped: false, ship: 'reaper', cy: 1, out: 'extracted', cleared: 1 }],
  fs: { boss: 1, death: 1, hint: 1, dot: 0 }, muted: 1,
};
vet.unlocks = { variant: ['tempest', 'meteor', 'singularity', 'cryo', 'chrono', 'annihilate', 'goldrush'] };   // Phase 3.5: all 7 variants owned,
vet.varSel = { tempest: 1, chrono: 1 };                                                                          // two switched on (both kept)
const sup = {   // Phase 3.5: an Ad-Free + Supporter owner (its 150 gems become coins, the Supporter bonus becomes the Starlight paints)
  saveVer: 2, coins: 1000, gems: 150, crateKeys: 0, adFree: 1, supporter: 1, ships: ['vanguard'], ship: 'vanguard', muted: 1,
  lifeStats: { kills: 300, coins: 2500, bosses: 0, runs: 3, bestTime: 200, bestLevel: 9, bestWeapons: 3, bestWave: 8 },
};
const vetLog = [   // run-log records that prove Curator (3 banishes), Treasure Hunter (4 caches) and Double Helix (2 evolutions)
  { v: 3, sw: 1, ew: 40, ch: { b: 3, l: 1, s: 0, rc: 0, rcoin: 0 }, cache: [[10, 'S', [], 0, 1], [15, 'P', [], 0, 2], [20, 'S', [], 0, 3], [30, 'S', [], 0, 4]], wpn: ['blaster:7E', 'spread:7E', 'orbit:5'] },
];
const FIXTURES = [
  { name: 'fresh', store: {} },                                                     // no stored save (was 'empty')
  { name: 'p2mid', store: { [KEY]: p2mid } },
  { name: 'p1a', store: { [KEY]: p1a } },
  { name: 'v1', store: { [KEY_V1]: v1 } },
  { name: 'sovereign', store: { [KEY]: sov } },
  { name: 'veteran', store: { [KEY]: vet, nova_runlog_v1: vetLog }, bOnly: true },   // B: A's ladder checks assume rung 0 only
  { name: 'sup', store: { [KEY]: sup } },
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
  if (s.skipV !== 3 || ['skipMax', 'startWave', 'skipOn'].some(k => k in s)) fail('the wave skip is still in the save: ' + JSON.stringify([s.skipV, s.skipMax, s.startWave, s.skipOn]));
  if (src && fx.name !== 'v1') {   // nothing earned changes
    for (const k of ['crateKeys', 'ships', 'unlockedWeapons', 'maxWave', 'pity'])   // coins: exact in checkP35 (gems are converted)
      if (src[k] !== undefined && !eq(s[k], src[k])) fail(k + ' changed: ' + JSON.stringify(src[k]) + ' -> ' + JSON.stringify(s[k]));
    for (const k of ['meta', 'relics', 'quests', 'questProg', 'lifeStats'])
      if (src[k]) for (const f in src[k]) if (!eq(s[k][f], src[k][f])) fail(k + '.' + f + ' changed');
    if (src.mastery && !eq(s.mastery.evolved, src.mastery.evolved)) fail('mastery.evolved changed');
    if (src.p2w && s.p2w.coinDoubler !== src.p2w.coinDoubler) fail('coinDoubler changed');
  }
  if (fx.name === 'v1') {
    if (s.saveVer !== 2) fail('v1 saveVer ' + s.saveVer);
    if (s.coins !== 900 + 810 * 120) fail('v1 coins ' + s.coins + ' (want 900 + 810 gems × 120: the 50 gems and the 760 v1 refunds)');
    if (s.p2w.speedPlus !== 1 || s.p2w.megaDmg !== 0 || s.p2w.vip !== 0) fail('v1 p2w ' + JSON.stringify(s.p2w));
  }
  if (fx.name === 'sovereign') {
    if (s.coins !== 222960) fail('sovereign coins ' + s.coins + ' (want 3,000 + 333 × 120 + 1,500 × 120)');
    if (!s.ships.includes('sovereign') || s.ship !== 'sovereign') fail('sovereign not owned / equipped');
    // Phase 3 sidegrade (no fire-rate / XP bonus); speed and pickup range from 2026-12-20 (spec 18.4): −10% / −30% → −5% / −15%
    if (!eq(info.sovMods, { dmg: 0.10, hp: 0.10, speed: -0.05, magnet: -0.15 })) fail('sovereign mods ' + JSON.stringify(info.sovMods));   // release fix B1: hull +10%
  }
  if (fx.name === 'p2mid' && info.base.maxHp <= 100) fail('p2mid meta not applied to baseStats');
}

// ---- Builder B assertions: starter pool / 16 grandfathered modules (src 'grandfather'), history feats done-not-claimed,
// B's save fields, then (after the fixture loop) the respec math and the claim-duplicate rule. Signature: checkB(fx, s, info, fail).
const P2_MODS = ['salvage', 'plating', 'tractor', 'lens', 'dampers', 'capacitor', 'glass', 'feed', 'lattice', 'optics', 'adrenal', 'bounty', 'twincore', 'resonance', 'phoenix', 'chain'];
const STARTER = ['salvage', 'plating', 'tractor', 'lens', 'dampers', 'capacitor', 'glass', 'feed', 'lattice', 'twincore', 'phoenix'];
const NEW_MODS = ['scrapper', 'leech', 'hardpoint', 'gravwell'];
const HIST = {   // feats each fixture's history proves (done, not claimed); every other feat must not be done. 4.0.2: Full Arsenal asks for three weapons, Curator for two Banishes
  fresh: [], sup: ['t1_arsenal'], p2mid: ['t1_boss', 't1_arsenal', 't1_fork', 't2_deep', 't2_evolve', 't2_reaper', 't3_clear', 't3_bastion', 't4_fleet'],
  veteran: ['t1_boss', 't1_arsenal', 't1_fork', 't1_banish', 't1_caches', 't2_deep', 't2_evolve', 't2_clean', 't2_reaper', 't3_clear', 't3_twin', 't3_bastion', 't4_fleet'],
  p1a: ['t1_boss', 't1_arsenal', 't2_deep', 't2_reaper', 't3_clear'], v1: ['t1_boss', 't1_arsenal'], sovereign: ['t1_boss', 't1_arsenal', 't2_deep'],
};
const sortJ = (a) => JSON.stringify((a || []).slice().sort());
const canon = (v) => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
const B_CHECKS = [
  function checkB(fx, s, info, fail) {
    const B = info.p3b; if (!B) { fail('NOVA.p3b missing'); return; }
    if (s.p3bv !== 1) fail('p3bv ' + s.p3bv);
    const existing = fx.name !== 'fresh';
    const wantMods = existing ? P2_MODS : STARTER;
    if (sortJ(B.mods) !== sortJ(wantMods)) fail('unlocked modules ' + JSON.stringify(B.mods) + ' want ' + (existing ? 'the 16 Phase 2' : 'the 11 starter'));
    if (B.mods.some(k => NEW_MODS.includes(k))) fail('a new module is unlocked without its feat');
    const gf = (s.unlockLog || []).filter(e => e[1] === 'module' && e[3] === 'grandfather').map(e => e[2]);
    const wantGf = existing ? P2_MODS.filter(k => !STARTER.includes(k)) : [];
    if (sortJ(gf) !== sortJ(wantGf)) fail('grandfather log ' + JSON.stringify(gf));
    if (existing && sortJ(s.unlocks.module.filter(k => P2_MODS.includes(k))) !== sortJ(P2_MODS)) fail('unlocks.module does not store all 16: ' + JSON.stringify(s.unlocks.module));
    const done = Object.keys((s.board || {}).done || {}).sort(), want = (HIST[fx.name] || []).slice().sort();
    if (JSON.stringify(done) !== JSON.stringify(want)) fail('feats done ' + JSON.stringify(done) + ' want ' + JSON.stringify(want));
    if (Object.keys((s.board || {}).claimed || {}).length) fail('feats claimed at boot ' + JSON.stringify(s.board.claimed));
    if (B.claimable !== want.length) fail('claimable ' + B.claimable + ' want ' + want.length);
    if (B.cards.length || B.muts.length) fail('gated cards / mutators unlocked: ' + JSON.stringify([B.cards, B.muts]));
    if (JSON.stringify(s.rack) !== JSON.stringify({ banish: 0, lock: 0, skip: 0, reroll: 0 })) fail('rack ' + JSON.stringify(s.rack));
    if (s.respecs !== 0) fail('respecs ' + s.respecs);
    for (const k of SHIPS) if ((s.paintSel || {})[k] !== k + '.base') fail('paintSel.' + k + ' ' + (s.paintSel || {})[k]);
    const vs0 = (fx.store[KEY] || {}).varSel || {};   // Phase 3.5: a fixture's own variant choices are kept, nothing else is switched on
    if (Object.keys(s.varSel || {}).some(k => !!s.varSel[k] !== !!vs0[k])) fail('varSel ' + JSON.stringify(s.varSel));
    for (const k of ['module', 'card', 'mutator', 'paint', 'variant', 'rack']) if (!Array.isArray((s.unlocks || {})[k])) fail('unlocks.' + k + ' not an array');
    const paints = ((s.unlocks || {}).paint || []).filter(id => !/\.sup$/.test(id)), wantP = fx.name === 'veteran' ? ['vanguard.r3', 'vanguard.r10', 'bastion.r3'] : [];
    if (sortJ(paints) !== sortJ(wantP)) fail('ladder paints ' + JSON.stringify(paints) + ' want ' + JSON.stringify(wantP));
    if (fx.name === 'veteran') {   // nothing earned changes (A's equivalent check is skipped for this fixture)
      const src = fx.store[KEY];
      for (const k of ['crateKeys', 'ships', 'unlockedWeapons', 'meta', 'relics', 'quests', 'ladder', 'playSec', 'exp'])   // coins / gems: checkP35
        if (canon(s[k]) !== canon(src[k])) fail(k + ' changed');
    }
  },
];
// ---- Phase 3.5 · A assertions (13.1): exact coins and the p35 block per fixture (10.5), the backup, the notice data,
// nothing owned lost (each a superset of the backup), NOVA.p35.check(). Run on both boots (boot 2 = no second credit).
const R = 120, BK_KEY = 'nova_survivor_save_pre35_backup', AB0 = [null, null];   // 3.5: [weapon ultimate, utility ultimate]
const S4 = 36500;      // release 4.0.2: a save of 2.1 that flew has the six and six slots of 2.2; four and four are left, and the price of the rest comes back (p35Fourth)
const EXP35 = {   // coins after boot 1; pool size; hp w/p/a; equipped abilities; ref seed (lifeStats.coins / runs, clamped 400-25,000)
  fresh:     { coins: 0, pool: 0, hp: [0, 0, 0], eq: AB0, ref: 400, notice: null },
  p2mid:     { coins: 23456 + 140 * R + BACK.p2mid + S4, pool: 7, hp: [1, 1, 1], eq: ['tempest', null], ref: 3417,
               notice: { gems: 140, ships: {}, credit: 16800, earlier: 0, earlierLines: [], kept: ['ff1', 'x2'] } },
  p1a:       { coins: 5400 + 60 * R + BACK.p1a + S4, pool: 7, hp: [1, 1, 0], eq: ['tempest', null], ref: 2000,
               notice: { gems: 60, ships: {}, credit: 7200, earlier: 0, earlierLines: [], kept: [] } },
  v1:        { coins: 900 + 810 * R + S4, pool: 7, hp: [1, 1, 0], eq: AB0, ref: 400,
               notice: { gems: 810, ships: {}, credit: 97200, earlier: 760, kept: ['ff1'],   // review F04: the refunded items by name
                         earlierLines: ['Mega Damage +50% ×2', 'VIP Pass', 'Guardian Angel', 'Game Speed ×2', 'Game Speed ×3'] } },
  sovereign: { coins: 3000 + 333 * R + 1500 * R + S4, pool: 7, hp: [1, 1, 0], eq: AB0, ref: 1000,
               notice: { gems: 333, ships: { sovereign: 1500 }, credit: 219960, earlier: 0, earlierLines: [], kept: [] } },
  veteran:   { coins: 250000 + 900 * R + 800 * R + 1500 * R + BACK.veteran + S4, pool: 7, hp: [1, 1, 1], eq: ['tempest', 'chrono'], ref: 7500,
               notice: { gems: 900, ships: { specter: 800, sovereign: 1500 }, credit: 384000, earlier: 0, earlierLines: [], kept: [] } },
  sup:       { coins: 1000 + 150 * R + S4, pool: 7, hp: [1, 1, 0], eq: AB0, ref: 833, starlight: 5,
               notice: { gems: 150, ships: {}, credit: 18000, earlier: 0, earlierLines: [], kept: ['adfree', 'sup'] } },
};
const fxRaw = (fx) => fx.store[KEY] ? JSON.stringify(fx.store[KEY]) : fx.store[KEY_V1] ? JSON.stringify(fx.store[KEY_V1]) : null;
// ---- Phase 3.5 · B (spec 14.2): NOVA.p35b.caps() on the menu = what the next run starts with. Since release 4.0.2: weapon cap 3 + hp.w (+ the ship
// rule: the Reaper three at most), passive cap 3 + hp.p; pool = weapons in the account's pool (fresh: Vanguard's 3, else grandfathered 7).
const EXP35B = {   // [w, p, pool] per fixture after migration (10.5): ship, hp w/p
  fresh:     [3, 3, 3],   // vanguard, hp 0/0
  p2mid:     [4, 4, 7],   // bastion, hp 1/1
  p1a:       [3, 4, 7],   // reaper (three at most), hp 1/1
  v1:        [4, 4, 7],   // vanguard, hp 1/1
  sovereign: [4, 4, 7],   // sovereign, hp 1/1
  veteran:   [4, 4, 7],   // specter, hp 1/1
  sup:       [4, 4, 7],   // vanguard, hp 1/1
};
function checkP35B(fx, info, fail) {
  const X = EXP35B[fx.name], c = info.p35b; if (!X) { fail('no Phase 3.5 · B expectations for ' + fx.name); return; }
  if (!c) { fail('NOVA.p35b missing'); return; }
  if (c.w !== X[0] || c.p !== X[1] || c.pool !== X[2] || c.poolLeft !== X[2] || c.wHeld !== 0 || c.pHeld !== 0) fail('p35b.caps ' + JSON.stringify(c) + ' want w/p/pool ' + X.join('/'));
}
function checkP35(fx, s, info, fail) {
  const X = EXP35[fx.name]; if (!X) { fail('no Phase 3.5 expectations for ' + fx.name); return; }
  const P = s.p35 || {}, raw = fxRaw(fx), b = raw ? JSON.parse(raw) : null, I = info.p35;
  if (!I) { fail('NOVA.p35 missing'); return; }
  if ('gems' in s || 'adGems' in s) fail('gems / adGems still in the save');
  if (s.coins !== X.coins) fail('coins ' + s.coins + ' want ' + X.coins);
  if (s.p35v !== 1) fail('p35v ' + s.p35v);
  if ((P.pool || []).length !== X.pool) fail('pool ' + JSON.stringify(P.pool));
  if (!eq([(P.hp || {}).w, (P.hp || {}).p, (P.hp || {}).a], X.hp)) fail('hp ' + JSON.stringify(P.hp) + ' want ' + X.hp);
  if (!eq((P.abil || {}).eq, X.eq)) fail('abil.eq ' + JSON.stringify((P.abil || {}).eq) + ' want ' + JSON.stringify(X.eq));
  for (const k of s.unlockedWeapons || []) if (((P.abil || {}).lv || {})[k] !== 1) fail('abil.lv.' + k + ' ' + ((P.abil || {}).lv || {})[k]);
  if (P.ref !== X.ref) fail('ref ' + P.ref + ' want ' + X.ref);
  if (raw == null ? I.bk !== null : I.bk !== raw) fail('backup ' + (I.bk == null ? 'missing' : raw == null ? 'written for a new save' : 'is not the pre-boot raw string'));
  if (b) {                                         // everything owned is kept: a superset of the backup
    const sup = (have, had, what) => { for (const x of had || []) if (!(have || []).includes(x)) fail(what + ' lost: ' + x); };
    sup(s.ships, b.ships, 'ship'); sup(s.unlockedWeapons, b.unlockedWeapons, 'ability');
    for (const k in b.unlocks || {}) sup((s.unlocks || {})[k], b.unlocks[k], 'unlocks.' + k);
    for (const k in b.varSel || {}) if (!!(s.varSel || {})[k] !== !!b.varSel[k]) fail('varSel.' + k + ' changed');
    const bp = b.p2w || {}, sp = s.p2w || {};
    if ((sp.speedPlus | 0) < (bp.speedPlus | 0) || (b.saveVer >= 2 && (sp.speedPlus | 0) !== (bp.speedPlus | 0))) fail('p2w.speedPlus ' + sp.speedPlus);
    if (!!sp.coinDoubler !== !!bp.coinDoubler) fail('p2w.coinDoubler ' + sp.coinDoubler);
    if (b.adFree && !s.adFree) fail('adFree lost'); if (b.supporter && !s.supporter) fail('supporter lost');
  }
  const N = P.notice;
  if (!X.notice) { if (N) fail('notice data on a new save'); }
  else if (!N) fail('notice data missing');
  else {
    for (const k of ['gems', 'ships', 'credit', 'earlier', 'earlierLines', 'kept']) if (!eq(N[k], X.notice[k])) fail('notice.' + k + ' ' + JSON.stringify(N[k]) + ' want ' + JSON.stringify(X.notice[k]));
    const got = s.coins - (b ? b.coins : 0) - (BACK[fx.name] || 0) - S4;
    if (N.credit !== got) fail('notice total ' + N.credit + ' != coins gained ' + got);
  }
  if (s.storeNotice) fail('the v1 store notice was not merged');
  const star = SHIPS.filter(k => ((s.unlocks || {}).paint || []).includes(k + '.sup'));
  if (star.length !== (X.starlight || 0)) fail('Starlight paints ' + star.length + ' want ' + (X.starlight || 0));
  if (X.starlight && SHIPS.some(k => !(s.unlockLog || []).some(e => e[1] === 'paint' && e[2] === k + '.sup' && e[3] === 'supporter'))) fail('Starlight grants not logged');
  if (!I.check || !I.check.ok) fail('NOVA.p35.check: ' + (I.check ? I.check.problems.join('; ') : 'missing'));
  if (I.dry) {                                     // NOVA.p35.migrate: a dry run on the plain fixture, storage untouched
    if (I.dry.coins !== X.coins - (BACK[fx.name] || 0) - S4 || I.dry.total !== (X.notice ? X.notice.credit : 0) || I.dry.p35v !== 1) fail('dry run ' + JSON.stringify(I.dry));
    if (!I.dry.untouched) fail('dry run wrote to storage');
  }
}
// The 2.2 notice as drawn (9.5): boot 1 shows it for every save with notice data (the exact title, the lead, the gem lines
// and the total), "Got it" stores shown = 1, and boot 2 does not show it again: since release 4.0 that start brings the note "New
// in 4.0" instead (guide.js checks its text and that it comes once). A new save never sees either. The lead follows the
// owner decision of 2026-12-18 (no coins sold): money buys only passes and speed above real time, never coins.
const NOTICE_LEAD = 'NOVA no longer has a premium currency. Everything in the game is earned by playing. Real money only buys passes and speed above real time: never coins, ships, weapons or power.';
function checkNoticeUI(fx, info, boot, fail) {
  const X = EXP35[fx.name], ui = info.ui; if (!X || !ui) return;
  const W = (t) => String(t).replace(/\s+/g, ''), has = (t) => ui.lines.includes(W(t)), num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (!X.notice) { if (ui.vis) fail('a note is showing on a new save: ' + JSON.stringify(ui.title)); return; }
  if (boot === 2) { if (!ui.vis || ui.title !== 'New in 4.0') fail('the second start should bring the note of 4.0, not ' + JSON.stringify([ui.vis, ui.title])); return; }
  if (!ui.vis) { fail('the 2.2 notice did not show'); return; }
  const N = X.notice, conv = N.gems > 0 || Object.keys(N.ships).length > 0;
  if (ui.title !== (conv ? 'No more gems' : 'Build identity update')) fail('notice title ' + JSON.stringify(ui.title));
  if (conv) {
    if (!has(NOTICE_LEAD)) fail('notice lead (want "' + NOTICE_LEAD + '")');
    if (ui.lines.some(l => /money.*×2Coins|×2Coins.*money/i.test(l))) fail('the notice still sells ×2 Coins');
    if (N.gems > 0 && !has('Gem balance · ' + num(N.gems) + ' gems+' + num(N.gems * R))) fail('notice gem line missing');
    for (const k in N.ships) { const nm = k.charAt(0).toUpperCase() + k.slice(1);
      if (!has('Spent on the ' + nm + ' · ' + num(N.ships[k]) + ' gems(the ' + nm + ' stays yours)+' + num(N.ships[k] * R))) fail('notice ship line missing: ' + k); }
    if (N.earlier > 0 && !has('incl. ' + num(N.earlier) + ' gems refunded earlier for ' + N.earlierLines.join(', '))) fail('notice earlier-refunds line missing (review F04: named, no + of its own)');
    if (ui.lines.some(l => l.indexOf('+' + num(N.earlier * R)) >= 0) && N.earlier > 0) fail('notice shows the earlier refunds as a credit of their own');
    if (!has('Total+' + num(N.credit))) fail('notice total line missing');
  }
  if (!has('Also new in 2.2')) fail('notice: no "Also new in 2.2"');
  if (!ui.after || ui.after.vis || ui.after.shown !== 1) fail('"Got it" did not dismiss and store shown = 1: ' + JSON.stringify(ui.after));
}
// ---- Phase 4 · A (4.1.10 / 4.1.11): the 2.3 migration per fixture. gf = the grandfathered ledger entries (4.1.4: Supporter →
// gf-supporter + gf-adfree, Ad-Free → gf-adfree, ×2 Coins → gf-x2), ffBase = the Fast Forward tiers owned without the pack.
const BK4_KEY = 'nova_survivor_save_pre23_backup';
const EXP4 = {
  fresh:     { gf: [], ffBase: 0, own: { adFree: 0, supporter: 0, ff: 0, x2: 0 } },
  p2mid:     { gf: ['gf-x2'], ffBase: 1, own: { adFree: 0, supporter: 0, ff: 0, x2: 1 } },
  p1a:       { gf: [], ffBase: 0, own: { adFree: 0, supporter: 0, ff: 0, x2: 0 } },
  v1:        { gf: [], ffBase: 1, own: { adFree: 0, supporter: 0, ff: 0, x2: 0 } },   // v1 gameSpeed 3 → speedPlus 1 (migrateSave)
  sovereign: { gf: [], ffBase: 0, own: { adFree: 0, supporter: 0, ff: 0, x2: 0 } },
  veteran:   { gf: [], ffBase: 0, own: { adFree: 0, supporter: 0, ff: 0, x2: 0 } },
  sup:       { gf: ['gf-adfree', 'gf-supporter'], ffBase: 0, own: { adFree: 1, supporter: 1, ff: 0, x2: 0 } },
};
const GF_SKU = { 'gf-adfree': 'nova.adfree', 'gf-supporter': 'nova.supporter', 'gf-x2': 'nova.x2coins' };
const UNSET = { an: 'unset', at: 0, prov: null };   // save.consent before anyone is asked (4.2.1)
// Release 3.0: whatever a save held before maps existed is the Frontier's; the Veil is open from a clear or a best wave above 20, the bonus map is closed.
function checkP5(fx, s, info, fail) {
  const m = s.maps || {}, F = m.frontier || {}, V = m.veil || {}, X = s.exp || {}, L = s.lifeStats || {}, open = (X.clears | 0) > 0 || (L.bestWave | 0) > 20;
  if (s.map !== 'frontier') fail('map ' + s.map);
  if (F.c !== (X.clears | 0) || F.w !== (L.bestWave | 0) || F.t !== (+X.bestTime || 0) || F.e !== (X.endlessBest | 0) || F.open !== 1) fail('the Frontier\'s records ' + JSON.stringify([F, X.clears, L.bestWave, X.bestTime, X.endlessBest]));
  const B = m.line || {}; if (B.open || B.nu || B.w || B.c || B.t || B.e) fail('the bonus map ' + JSON.stringify(B));
  if (!!V.open !== open || V.nu !== (open ? 1 : 0) || V.w || V.c || V.t || V.e) fail('the Veil ' + JSON.stringify(V) + ' (want ' + (open ? 'open' : 'closed') + ', no records)');
}
function checkP4(fx, s, info, fail) {
  const X = EXP4[fx.name], I = info.p4; if (!X) { fail('no Phase 4 · A expectations for ' + fx.name); return; }
  if (!I) { fail('NOVA.p4 missing'); return; }
  const E = s.ent || {}, tx = E.tx || {}, p = s.p2w || {}, raw = fxRaw(fx);
  if (s.p4v !== 1) fail('p4v ' + s.p4v);
  if (sortJ(Object.keys(tx)) !== sortJ(X.gf)) fail('ledger ' + JSON.stringify(tx) + ' want ' + JSON.stringify(X.gf));
  for (const id of X.gf) { const t = tx[id] || {};
    if (t.sku !== GF_SKU[id] || t.how !== 'g' || t.prov !== 'gf' || t.st !== 'ok' || !(t.ts > 0)) fail('grandfathered ' + id + ' ' + JSON.stringify(t));
    if ((I.acct.owned || {})[GF_SKU[id]] !== id) fail('simulated account not seeded with ' + id + ': ' + JSON.stringify(I.acct)); }
  if (E.ffBase !== X.ffBase) fail('ffBase ' + E.ffBase + ' want ' + X.ffBase);
  if (!eq(E.own, X.own)) fail('own ' + JSON.stringify(E.own) + ' want ' + JSON.stringify(X.own));
  if (s.adFree !== X.own.adFree || s.supporter !== X.own.supporter || p.coinDoubler !== X.own.x2 || p.speedPlus !== Math.max(X.ffBase, X.own.ff ? 2 : 0))
    fail('mirrors ' + JSON.stringify({ adFree: s.adFree, supporter: s.supporter, coinDoubler: p.coinDoubler, speedPlus: p.speedPlus }));
  if (s.coins !== EXP35[fx.name].coins) fail('coins ' + s.coins + ' changed by 2.3 (want ' + EXP35[fx.name].coins + ')');
  if (!/^S[0-9A-Z]{12}$/.test(s.sid || '')) fail('sid ' + s.sid);
  if (!eq(s.consent, UNSET)) fail('consent ' + JSON.stringify(s.consent) + ' (want ' + JSON.stringify(UNSET) + ')');   // Part A3 (4.2.1)
  const D = (s.p4 || {}).dev || {};
  if (D.lastExport !== 0 || !eq(D.imports, []) || !eq(D.rvk, [])) fail('p4.dev ' + JSON.stringify(D));
  if (raw == null ? I.bk !== null : I.bk !== raw) fail('pre-2.3 backup ' + (I.bk == null ? 'missing' : raw == null ? 'written for a new save' : 'is not the pre-boot raw string'));
  if (!!(s.p4 || {}).bk !== (raw != null)) fail('p4.bk ' + (s.p4 || {}).bk);
  if (!I.check || !I.check.ok) fail('NOVA.p4.check: ' + (I.check ? I.check.problems.join('; ') : 'missing'));
  const F = (s.p4 || {}).fl || {}, credit = flCredit(fx.store[KEY] || fx.store[KEY_V1] || {});   // Phase 4 · B (4.5.2)
  if (!eq(F, { lp: credit, seen: 0, ret: credit })) fail('flight log ' + JSON.stringify(F) + ' want a credit of ' + credit);
  if (!eq((s.p4 || {}).cos, NO_COS)) fail('cosmetics ' + JSON.stringify((s.p4 || {}).cos));
}
const NO_COS = { trail: null, tint: null, frame: null, kfx: null, bg: null, csc: null };
const flCredit = (o) => { const L = o.lifeStats || {}; return Math.min(15000, 10 * (L.wavesPlayed || 0) + 25 * (L.bosses || 0) + 150 * ((o.exp || {}).clears || 0)); };
// Phase 4 · B (4.5): the Flight Log's save block. Stored shapes → what a boot makes of them, twice; then 2.4 → 2.3 → 2.4.
async function flightLog(browser) {
  const fails = [], CR = flCredit(p2mid), C = (o) => Object.assign({}, NO_COS, o);
  const EV = () => { const s = JSON.parse(localStorage.getItem('nova_survivor_save_v2')); return { fl: s.p4.fl, cos: s.p4.cos, wk: s.p4.wk, live: NOVA.save.p4.fl, check: NOVA.p4.check(), coins: s.coins,
    paints: ((s.unlocks || {}).paint || []).filter(id => /\.log$/.test(id)).length, sel: s.paintSel, dot: !document.getElementById('hangarBadge').classList.contains('hidden') }; };
  const dev = (await bootStore(browser, { [KEY]: JSON.stringify(p2mid) }, { wait: 500 })).dump, base = JSON.parse(dev[KEY]);
  const FL = [   // stored fl, stored cos → fl, cos
    [undefined, undefined, { lp: CR, seen: 0, ret: CR }, C()], [null, 'x', { lp: CR, seen: 0, ret: CR }, C()], [[5], [1], { lp: CR, seen: 0, ret: CR }, C()],
    [{ lp: 500, seen: 1, ret: 0 }, { trail: 'ion' }, { lp: 500, seen: 1, ret: 0 }, C({ trail: 'ion' })],                // given (0): never again
    [{ lp: 'abc', ret: 5 }, { trail: 'ion' }, { lp: 0, ret: 5, seen: 0 }, C()], [{ lp: '920', ret: '12', seen: 9 }, C({ frame: 'brass', tint: 'lime' }), { lp: 920, ret: 12, seen: 2 }, C({ frame: 'brass' })],
    [{ lp: 1e99, ret: 1e9, seen: -4 }, { trail: 'aurora', kfx: 'nope', csc: ['gold'], bg: 'constructor', later: 'x' }, { lp: 1e7, ret: 15000, seen: 0 }, Object.assign(C({ trail: 'aurora' }), { later: 'x' })],
    [{ lp: -9, ret: null, seen: 'x', later: 1 }, {}, { lp: 0, ret: 0, seen: 0, later: 1 }, C()],
  ];
  const one = async ([fl, cos, wF, wC]) => {
    const f = (m) => fails.push(JSON.stringify([fl, cos]) + ': ' + m), s0 = JSON.parse(JSON.stringify(base)); delete s0.p4.fl; delete s0.p4.cos; if (fl !== undefined) s0.p4.fl = fl; if (cos !== undefined) s0.p4.cos = cos;
    const A = await bootStore(browser, Object.assign({}, dev, { [KEY]: JSON.stringify(s0) }), { wait: 500, evaluate: EV }), B = await bootStore(browser, A.dump, { wait: 500, evaluate: EV });
    const sorted = (o) => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
    for (const r of [A.result, B.result]) if (sorted(r.fl) !== sorted(wF) || sorted(r.cos) !== sorted(wC) || !eq(r.fl, r.live) || !r.check.ok || r.coins !== base.coins) f('became ' + JSON.stringify([r.fl, r.cos, r.check.problems]) + ', want ' + JSON.stringify([wF, wC]));
    for (const e of A.errors.concat(B.errors)) f(e);
  };
  for (let i = 0; i < FL.length; i += 3) await Promise.all(FL.slice(i, i + 3).map(one));
  // 2.4 → 2.3 → 2.4: a volume finished, looks and the Logbook paint equipped; 2.3 keeps the block and knows neither the looks nor the paint
  let old = null, note = ''; const REL23 = 'b961ba2';
  try { const cp = require('child_process'), dir = require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'nova23-')); cp.execSync(`git -C "${root}" archive ${REL23} index.html style.css assets '*.js' | tar -x -C "${dir}"`, { stdio: ['ignore', 'ignore', 'ignore'], shell: '/bin/sh' }); old = dir; }
  catch (_) { note = ' · 2.3 round trip SKIPPED: commit ' + REL23 + ' is not in this clone'; }
  if (old) {
    const f = (m) => fails.push('2.3 round trip: ' + m);
    const A = await bootStore(browser, dev, { wait: 500, evaluate: () => { const L = NOVA.p4.log; L.add(40000); L.equip('trail', 'aurora'); L.equip('csc', 'rose'); NOVA.p3b.setPaint('bastion.log'); return NOVA.save.paintSel.bastion; } });
    const a = await bootStore(browser, A.dump, { wait: 500, evaluate: EV }), O = await bootStore(browser, a.dump, { wait: 700, root: old, evaluate: () => ({ ver: NOVA.p4.log === undefined, check: NOVA.p4.check(), sel: NOVA.save.paintSel.bastion, fl: NOVA.save.p4.fl }) });
    const z = await bootStore(browser, O.dump, { wait: 500, evaluate: EV }), r = a.result, q = z.result;
    if (A.result !== 'bastion.log' || r.fl.lp !== CR + 40000 || r.paints !== 5 || r.cos.trail !== 'aurora') f('setup ' + JSON.stringify([A.result, r.fl, r.paints, r.cos]));
    if (!O.result.ver || !O.result.check.ok) f('2.3 on a 2.4 save: ' + JSON.stringify(O.result));
    if (!eq(q.fl, r.fl) || !eq(q.cos, r.cos) || !eq(q.wk, r.wk) || q.paints !== 5 || q.coins !== r.coins || !q.check.ok) f('came back as ' + JSON.stringify([q.fl, q.cos, q.paints, q.coins, q.check.problems]) + ', left as ' + JSON.stringify([r.fl, r.cos, r.paints, r.coins]));
    note = ' · 2.4 → 2.3 → 2.4 keeps points, looks and paints (the paint worn in 2.3: ' + O.result.sel + ')';
    for (const e of A.errors.concat(a.errors, O.errors, z.errors)) f(e);
    require('fs').rmSync(old, { recursive: true, force: true });
  }
  console.log(`${fails.length ? 'FAIL' : 'PASS'} flight log (${FL.length} stored shapes, two boots each${note})${fails.length ? '\n  ' + fails.slice(0, 14).join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}
// 2.3 failure injection (4.1.10 / 4.1.12): __failAt on window.NOVA.p4 before game.js runs. The failed boot writes nothing of
// 2.3 (no p4v / ent / sid / p4 / consent in the stored save; the backup only from 'grandfather' / 'swap' on, as the step order says) and
// runs on a volatile ledger; the next boot (no flag) migrates once; the one after changes nothing. 7 fixtures × 3 steps.
async function fail4(browser) {
  const fails = [], cases = [], R4 = ['backup', 'grandfather', 'swap'];
  const SN = () => { const st = JSON.parse(localStorage.getItem('nova_survivor_save_v2') || 'null');
    return { st, bk: localStorage.getItem('nova_survivor_save_pre23_backup'), live: { p4v: NOVA.save.p4v, own: NOVA.p4.ent().own, ffBase: NOVA.p4.ent().ffBase },
      ok: NOVA.p4.check().ok, acct: NOVA.p4.simAccount() }; };
  for (const fx of FIXTURES) for (const at of R4) cases.push({ fx, at });
  const one = async ({ fx, at }) => {
    const f = (m) => fails.push(fx.name + ' ' + at + ': ' + m), X = EXP4[fx.name], raw = fxRaw(fx);
    const A = await bootStore(browser, rawStore(fx.store), { failAt4: at, wait: 700, evaluate: SN });
    const B = await bootStore(browser, A.dump, { wait: 700, evaluate: SN });
    const C = await bootStore(browser, B.dump, { wait: 700, evaluate: SN });
    const a = A.result, b = B.result, c = C.result;
    if (a.st && ['p4v', 'ent', 'sid', 'p4', 'consent'].some(k => k in a.st)) f('the failed boot wrote 2.3 fields: ' + ['p4v', 'ent', 'sid', 'p4', 'consent'].filter(k => k in a.st).join(', '));
    if (a.live.p4v !== undefined || !eq(a.live.own, X.own) || a.ok) f('failed boot: live ' + JSON.stringify(a.live) + ' (want no p4v, the volatile ledger owning ' + JSON.stringify(X.own) + ')');
    if (Object.keys(a.acct.owned).length) f('the failed boot seeded the store account ' + JSON.stringify(a.acct));
    const bk1 = at === 'backup' ? null : raw;     // 'backup' fails before the backup is written
    if (a.bk !== bk1) f('failed boot backup ' + (a.bk == null ? 'missing' : bk1 == null ? 'written' : 'differs'));
    const bk2 = at === 'backup' ? (raw == null ? null : A.dump[KEY] || null) : raw;   // the next boot backs up what it found
    const s = b.st || {}, E = s.ent || {};
    if (s.p4v !== 1 || sortJ(Object.keys(E.tx || {})) !== sortJ(X.gf) || E.ffBase !== X.ffBase || !eq(E.own, X.own) || !b.ok) f('boot 2 did not migrate once: ' + JSON.stringify({ p4v: s.p4v, tx: Object.keys(E.tx || {}), ffBase: E.ffBase, own: E.own, ok: b.ok }));
    if (raw != null && b.bk !== bk2) f('boot 2 backup ' + (b.bk == null ? 'missing' : 'differs'));
    if (s.coins !== EXP35[fx.name].coins) f('coins ' + s.coins + ' want ' + EXP35[fx.name].coins);
    const z = c.st || {};
    if (!eq(s.consent, UNSET)) f('boot 2 consent ' + JSON.stringify(s.consent));
    if (!eq(z.ent, s.ent) || z.sid !== s.sid || z.coins !== s.coins || !eq(z.p4, s.p4) || !eq(z.consent, s.consent) || c.bk !== b.bk || !c.ok) f('boot 3 changed the 2.3 data');
    for (const e of A.errors.concat(B.errors, C.errors)) f(e);
  };
  for (let i = 0; i < cases.length; i += 3) await Promise.all(cases.slice(i, i + 3).map(one));   // three boots at a time (one browser)
  console.log(`${fails.length ? 'FAIL' : 'PASS'} 2.3 failure injection (${cases.length} cases: ${FIXTURES.length} fixtures × ${R4.join(' / ')}: nothing written, then migrated once)${fails.length ? '\n  ' + fails.slice(0, 14).join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}
// consent (Part A3, 4.2.1): p4Norm shapes save.consent on every boot. A missing, damaged or unnamed answer reads as unset; an
// answer stays with the provider it names (this build has none: nothing is asked or sent either way). Boot 2 changes nothing.
async function consentShapes(browser) {
  const fails = [], X = 'Provider X', CASES = [    // stored → after a boot
    [undefined, UNSET], [null, UNSET], ['granted', UNSET], [['granted'], UNSET], [{ an: 'granted' }, UNSET], [{ an: 'granted', at: 5, prov: null }, UNSET],
    [{ an: 'yes', at: 5, prov: X }, UNSET], [{ an: 'granted', at: 5, prov: { n: 1 } }, UNSET],
    [{ an: 'granted', at: '1700000000000', prov: X, junk: 1 }, { an: 'granted', at: 1700000000000, prov: X }],
    [{ an: 'denied', at: -3, prov: X, n: 2 }, { an: 'denied', at: 0, prov: X }],
    [{ an: 'unset', at: 9, prov: X, n: 2 }, { an: 'unset', at: 0, prov: X, n: 2 }], [{ prov: X, n: 99 }, { an: 'unset', at: 0, prov: X, n: 3 }],
  ];
  const EV = () => ({ s: JSON.parse(localStorage.getItem('nova_survivor_save_v2')), live: NOVA.save.consent, check: NOVA.p4.check(), on: !document.getElementById('p4Consent').classList.contains('hidden') });
  const dev = (await bootStore(browser, { [KEY]: JSON.stringify(p2mid) }, { wait: 700 })).dump, base = JSON.parse(dev[KEY]);   // a migrated device
  const one = async ([put, want]) => {
    const f = (m) => fails.push(JSON.stringify(put) + ': ' + m), s0 = Object.assign({}, base); delete s0.consent; if (put !== undefined) s0.consent = put;
    const A = await bootStore(browser, Object.assign({}, dev, { [KEY]: JSON.stringify(s0) }), { wait: 700, evaluate: EV }), B = await bootStore(browser, A.dump, { wait: 700, evaluate: EV });
    for (const r of [A.result, B.result]) {
      if (!eq(r.s.consent, want) || !eq(r.live, want)) f('became ' + JSON.stringify(r.s.consent) + ', want ' + JSON.stringify(want));
      if (!r.check.ok || r.on || r.s.coins !== base.coins) f(JSON.stringify([r.check.problems, r.on, r.s.coins]));
    }
    for (const e of A.errors.concat(B.errors)) f(e);
  };
  for (let i = 0; i < CASES.length; i += 3) await Promise.all(CASES.slice(i, i + 3).map(one));
  console.log(`${fails.length ? 'FAIL' : 'PASS'} consent record (${CASES.length} stored shapes, two boots each)${fails.length ? '\n  ' + fails.slice(0, 14).join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}
// One boot of the game on a given localStorage ({ key: raw string }). Each boot gets its own browser context, seeded by its
// init script, and hands back the storage it leaves, so "the next boot" is a fresh page on exactly that storage. (On a
// file:// page.reload(), headless Chromium sometimes comes back to an empty localStorage, which made boot 2 flaky; no
// boot here reloads, so that case cannot occur.) A busy machine can take longer than the fixed wait to boot: the boot first
// waits for the game (up to 20 s), and a page on which the game never came up without a page error is a harness miss,
// tried once more before it counts (review harness note).
const gameUp = () => !!(window.NOVA && window.NOVA.save && window.NOVA.p35 && typeof window.NOVA.p35.check === 'function');
async function bootStore(browser, store, opts, retried) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.addInitScript(([st, failAt, failAt4]) => { try { if (location.protocol === 'file:' && window.name !== 'fx') { window.name = 'fx';
    localStorage.clear(); for (const k in st) localStorage.setItem(k, st[k]);
    if (failAt) window.NOVA = { p35: { __failAt: failAt } };
    if (failAt4) window.NOVA = { p4: { __failAt: failAt4 } }; } } catch (_) {} }, [store, opts.failAt || null, opts.failAt4 || null]);
  await page.goto('file://' + (opts.root || root) + '/index.html');
  const up = await page.waitForFunction(gameUp, null, { timeout: 20000 }).then(() => true, () => false);
  if (!up) {
    await ctx.close();
    if (!errors.length && !retried) { console.log('  (harness: the game did not come up in 20 s; booting once more)'); return bootStore(browser, store, opts, true); }
    throw new Error('the game did not come up in 20 s' + (retried ? ' (twice, no page error: a harness or machine problem)' : '') + (errors.length ? ': ' + errors.join(' | ') : ''));
  }
  await page.waitForTimeout(opts.wait || 2600);
  const result = opts.evaluate ? await page.evaluate(opts.evaluate, opts.arg === undefined ? null : opts.arg) : null;
  const dump = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
  await ctx.close();
  return { result, dump, errors };
}
const rawStore = (store) => { const o = {}; for (const k in store) o[k] = JSON.stringify(store[k]); return o; };

// failure injection (13.1): __failAt = 'credits' before boot 1 leaves the stored save untouched (no p35v, gems and coins as
// they were) with only the backup written; boot 2 credits exactly once, boot 3 changes nothing
async function failInjection(browser) {
  const fails = [], raw = JSON.stringify(p2mid);
  const SN = (k) => ({ s: JSON.parse(localStorage.getItem('nova_survivor_save_v2')), bk: localStorage.getItem(k),
    live: { coins: NOVA.save.coins, gems: NOVA.save.gems, p35v: NOVA.save.p35v }, ok: NOVA.p35.check().ok });
  const A = await bootStore(browser, { [KEY]: raw }, { failAt: 'credits', evaluate: SN, arg: BK_KEY });
  const B = await bootStore(browser, A.dump, { evaluate: SN, arg: BK_KEY });   // the flag is gone on the next boot
  const C = await bootStore(browser, B.dump, { evaluate: SN, arg: BK_KEY });
  const a = A.result, b = B.result, c = C.result;
  const want = (ok, m) => { if (!ok) fails.push(m); };
  want(a.s.p35v === undefined && !('p35' in a.s) && a.s.gems === 140 && a.s.coins === 23456 + BACK.p2mid, 'boot 1 (failed) changed the save: ' + JSON.stringify({ p35v: a.s.p35v, p35: 'p35' in a.s, gems: a.s.gems, coins: a.s.coins }));
  want(a.live.p35v === undefined && a.live.gems === 140 && a.live.coins === 23456 + BACK.p2mid, 'boot 1 (failed) changed the live save ' + JSON.stringify(a.live));
  want(a.bk === raw, 'boot 1 backup ' + (a.bk == null ? 'missing' : 'differs'));
  want(b.s.p35v === 1 && !('gems' in b.s) && b.s.coins === 23456 + BACK.p2mid + 140 * R && b.ok, 'boot 2 did not credit exactly once: ' + JSON.stringify({ p35v: b.s.p35v, gems: b.s.gems, coins: b.s.coins, ok: b.ok }));
  want(b.bk === raw, 'boot 2 overwrote the backup');
  want(c.s.coins === b.s.coins && c.s.p35v === 1, 'boot 3 changed coins ' + c.s.coins);
  for (const e of A.errors.concat(B.errors, C.errors)) fails.push(e);
  console.log(`${fails.length ? 'FAIL' : 'PASS'} failure injection (credits: untouched, then +${(b.s.coins - 23456 - BACK.p2mid).toLocaleString('en-US')} once)${fails.length ? '\n  ' + fails.join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}
// downgrade (13.1): a migrated save that 2.1 wrote back (its DEFAULT_SAVE adds gems: 25 and adGems) gains 25 × R coins,
// loses the fields, gets no notice and logs one p35.late entry. Release fix (review F2): 2,025 gems (2.1's simulated
// 2,000-gem pack bought there) still convert only 25 (P35_LATE_CAP); p35.late logs the raw 2,025.
async function downgrade(browser) {
  // boot 1 migrates p2mid; boot 2 runs on that storage after a 2.1 boot wrote it back (gems, adGems, notice shown)
  const fails = [], lates = [];
  const one = await bootStore(browser, { [KEY]: JSON.stringify(p2mid) });
  for (const g of [25, 2025]) {
    const s = JSON.parse(one.dump[KEY]);
    s.gems = g; s.adGems = { date: '', n: 0 }; if (s.p35 && s.p35.notice) s.p35.notice.shown = 1;   // what a 2.1 boot writes back
    const before = { coins: s.coins, notice: s.p35 && s.p35.notice };
    const two = await bootStore(browser, Object.assign({}, one.dump, { [KEY]: JSON.stringify(s) }), { evaluate: () => {
      const s = JSON.parse(localStorage.getItem('nova_survivor_save_v2'));
      return { coins: s.coins, gems: 'gems' in s, adGems: 'adGems' in s, late: s.p35 && s.p35.late, notice: s.p35 && s.p35.notice, p35v: s.p35v, ok: NOVA.p35.check() }; } });
    const r = two.result;
    const want = (ok, m) => { if (!ok) fails.push('gems ' + g + ': ' + m); };
    want(r.coins === before.coins + 25 * R, 'coins ' + before.coins + ' -> ' + r.coins + ' (want +' + 25 * R + ')');
    want(!r.gems && !r.adGems, 'gems / adGems not deleted');
    want(Array.isArray(r.late) && r.late.length === 1 && r.late[0][1] === g, 'p35.late ' + JSON.stringify(r.late));
    want(JSON.stringify(r.notice) === JSON.stringify(before.notice), 'notice changed: ' + JSON.stringify(r.notice));
    want(r.p35v === 1 && r.ok.ok, 'p35v / check ' + JSON.stringify(r.ok));
    for (const e of two.errors) fails.push(e);
    lates.push(JSON.stringify(r.late));
  }
  for (const e of one.errors) fails.push(e);
  console.log(`${fails.length ? 'FAIL' : 'PASS'} downgrade (gems: 25 or 2,025 -> +${25 * R} coins, late ${lates.join(' / ')}, no notice)${fails.length ? '\n  ' + fails.join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}
// rollback (2.3 release fix): 2.2 ran on a 2.3 save (it keeps the ledger as an unknown key) and sold a pass, the Supporter Pack or
// a coin speed into its own fields. The next 2.3 boot takes them over as grandfathered entries / ffBase, seeds the simulated
// account, and the boot after it changes nothing. Nothing sold: the ledger stays as it was.
async function rollback(browser) {
  const fails = [], one = await bootStore(browser, { [KEY]: JSON.stringify(p2mid) }), base = JSON.parse(one.dump[KEY]);
  const SN = () => { const s = JSON.parse(localStorage.getItem('nova_survivor_save_v2')); return { ent: s.ent, m: [s.adFree, s.supporter, s.p2w.coinDoubler, s.p2w.speedPlus], coins: s.coins,
    sup: ((s.unlocks || {}).paint || []).filter(id => /\.sup$/.test(id)).length, acct: NOVA.p4.simAccount().owned, check: NOVA.p4.check() }; };
  const CASES = [   // p2mid owns ×2 Coins and 1.33× (ffBase 1)
    { name: 'nothing sold', set: () => {}, gf: ['gf-x2'], own: { adFree: 0, supporter: 0, ff: 0, x2: 1 }, ff: 1 },
    { name: 'the Ad-Free Pass', set: s => { s.adFree = 1; }, gf: ['gf-x2', 'gf-adfree'], own: { adFree: 1, supporter: 0, ff: 0, x2: 1 }, ff: 1 },
    { name: 'the Supporter Pack', set: s => { s.adFree = 1; s.supporter = 1; }, gf: ['gf-x2', 'gf-adfree', 'gf-supporter'], own: { adFree: 1, supporter: 1, ff: 0, x2: 1 }, ff: 1 },
    { name: '1.67× for coins', set: s => { s.p2w.speedPlus = 2; s.coins -= 1000; }, gf: ['gf-x2'], own: { adFree: 0, supporter: 0, ff: 0, x2: 1 }, ff: 2 },
  ];
  for (const c of CASES) {
    const s = JSON.parse(JSON.stringify(base)), want = (ok, m) => { if (!ok) fails.push(c.name + ': ' + m); }; c.set(s);
    const two = await bootStore(browser, Object.assign({}, one.dump, { [KEY]: JSON.stringify(s) }), { evaluate: SN }), three = await bootStore(browser, two.dump, { evaluate: SN });
    const r = two.result, E = r.ent;
    want(sortJ(Object.keys(E.tx)) === sortJ(c.gf) && Object.keys(E.tx).every(id => E.tx[id].prov === 'gf' && E.tx[id].st === 'ok'), 'ledger ' + JSON.stringify(E.tx));
    want(eq(E.own, c.own) && E.ffBase === c.ff && eq(r.m, [c.own.adFree, c.own.supporter, 1, c.ff]), 'owns ' + JSON.stringify([E.own, E.ffBase, r.m]));
    want(c.gf.every(id => r.acct[GF_SKU[id]] === id), 'the simulated account ' + JSON.stringify(r.acct));
    want(r.sup === (c.own.supporter ? 5 : 0) && r.coins === s.coins && r.check.ok, 'paints / coins / check ' + JSON.stringify([r.sup, r.coins, s.coins, r.check]));
    want(eq(three.result, r), 'the boot after it changed something');
    for (const e of two.errors.concat(three.errors)) fails.push(e);
  }
  for (const e of one.errors) fails.push(e);
  console.log(`${fails.length ? 'FAIL' : 'PASS'} rollback (what 2.2 sold on a 2.3 save is kept: ${CASES.length} cases)${fails.length ? '\n  ' + fails.join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}
// shapes (release fix, review F1): numbers a hand-edited 2.1 save holds as strings, and a huge gem count. 2.1 used "23456"
// coins and "140" gems as numbers; the migration counts them (it zeroed the coins and dropped the gems), grandfathers
// runs: "35", and clamps the credit to 1e12 (gems: 2e306 made the coins Infinity, stored as null). Boot 2 changes nothing.
async function shapes(browser) {
  const fails = [], want = (ok, m) => { if (!ok) fails.push(m); };
  const SH = [
    { name: 'string coins', fx: Object.assign({}, p2mid, { coins: '23456' }), coins: 23456 + 140 * R + BACK.p2mid + S4 },
    { name: 'string gems and runs', fx: Object.assign({}, p1a, { gems: '60', lifeStats: Object.assign({}, p1a.lifeStats, { runs: '35' }) }), coins: 5400 + 60 * R + BACK.p1a + S4, hp: [1, 1, 0], pool: 7 },
    { name: 'huge gems', fx: Object.assign({}, p1a, { gems: 2e306 }), coins: 5400 + Math.floor(1e12 / R) * R + BACK.p1a + S4 },   // whole gems up to 1e12 coins
  ];
  const EV = () => { const s = JSON.parse(localStorage.getItem('nova_survivor_save_v2'));
    return { coins: s.coins, live: NOVA.save.coins, gems: 'gems' in s, hp: s.p35 && s.p35.hp, pool: s.p35 && (s.p35.pool || []).length, ok: NOVA.p35.check().ok }; };
  for (const c of SH) {
    const one = await bootStore(browser, { [KEY]: JSON.stringify(c.fx) }, { evaluate: EV });
    const two = await bootStore(browser, one.dump, { evaluate: EV });
    const a = one.result, b = two.result;
    want(a.coins === c.coins && a.live === c.coins, c.name + ': coins ' + JSON.stringify(a.coins) + ' want ' + c.coins);
    if (c.hp) want(JSON.stringify([a.hp.w, a.hp.p, a.hp.a]) === JSON.stringify(c.hp) && a.pool === c.pool, c.name + ': not grandfathered ' + JSON.stringify([a.hp, a.pool]));
    want(!a.gems && a.ok, c.name + ': gems left or check() not ok');
    want(b.coins === a.coins && b.ok, c.name + ': boot 2 changed coins to ' + b.coins);
    for (const e of one.errors.concat(two.errors)) fails.push(c.name + ': ' + e);
  }
  console.log(`${fails.length ? 'FAIL' : 'PASS'} shapes (string coins / gems / runs counted and grandfathered, credit clamped to 1e12)${fails.length ? '\n  ' + fails.join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}

// release 3.5: ultimates of two kinds (weapon / utility), looks that are earned, missions and mastery, the one-time note.
// Two boots each: the first converts, the second (after "Got it") changes nothing and brings the next note, the one of 4.0.2.
async function kinds(browser) {
  const fails = [], ALL = ['tempest', 'meteor', 'singularity', 'annihilate', 'cryo', 'chrono', 'goldrush'], SIX = ['blaster', 'spread', 'orbit', 'missile', 'nova', 'laser'];
  const b0 = { saveVer: 2, coins: 1000, ships: ['vanguard'], ship: 'vanguard', muted: 1, p3v: 1, p3bv: 1, p35v: 1, p4v: 1, skipV: 3, lifeStats: { kills: 900, coins: 900, bosses: 1, runs: 3, bestWave: 33 }, login: { last: new Date().toISOString().slice(0, 10), streak: 1 }, fs: { boss: 1, death: 1, hint: 1 } };
  const ab = (own, eq, lv, a, more) => Object.assign({ unlockedWeapons: own, p35: { v: 1, ref: 900, pool: [], hp: { w: 1, p: 1, a }, abil: { eq, lv } } }, more), N = null;
  const mas = (ev, claimed) => ({ mastery: { evolved: ev, claimed: claimed || {}, shipKills: {}, shipRuns: {}, shipBestTime: {}, shipBestLevel: {} } });
  const CASES = [   // [name, what the 3.4 save holds, want: {eq, a, coins, look, theme, six, note}]
    ['nothing unlocked', ab([], [N, N, N], {}, 0), { eq: [N, N], a: 0 }],
    ['one utility, one slot', ab(['goldrush'], ['goldrush', N, N], { goldrush: 3 }, 0), { eq: [N, 'goldrush'], a: 0 }],
    ['two weapons, the higher level stays, a utility takes the free slot', ab(['tempest', 'meteor', 'chrono'], ['tempest', 'meteor', N], { tempest: 3, meteor: 6, chrono: 2 }, 1), { eq: ['meteor', 'chrono'], a: 1 }],
    ['two weapons, no utility owned', ab(['tempest', 'meteor'], ['tempest', 'meteor', N], { tempest: 3, meteor: 2 }, 1), { eq: ['tempest', N], a: 1 }],
    ['two utilities, the best weapon takes the free slot', ab(['cryo', 'chrono', 'tempest', 'meteor'], ['chrono', 'cryo', N], { cryo: 5, chrono: 2, tempest: 1, meteor: 4 }, 1), { eq: ['meteor', 'cryo'], a: 1 }],
    ['one of two slots used', ab(['tempest', 'chrono'], ['tempest', N, N], { tempest: 3, chrono: 2 }, 1), { eq: ['tempest', N], a: 1 }],
    ['the third slot is paid back', ab(ALL, ['meteor', 'tempest', 'singularity'], { tempest: 3, meteor: 8, singularity: 2, annihilate: 1, cryo: 4, chrono: 3, goldrush: 1 }, 2), { eq: ['meteor', 'cryo'], a: 1, coins: 41000 }],
    ['the third slot, nothing equipped', ab(ALL, [N, N, N], {}, 2), { eq: [N, N], a: 1, coins: 41000 }],
    ['junk in the slots', ab(['tempest', 'chrono'], ['constructor', 'tempest', 'tempest', 7], { tempest: 2, chrono: 1 }, 9), { eq: ['tempest', 'chrono'], a: 1, coins: 41000 }],
    ['all six old evolutions, prize not taken', mas(SIX), { eq: [N, N], a: 0, six: 1 }],
    ['all six old evolutions, prize taken', mas(SIX, { evo_all: 1 }), { eq: [N, N], a: 0, six: 0 }],
    ['five evolutions', mas(SIX.slice(1)), { eq: [N, N], a: 0, six: 0 }],
    ['wears Comic, no clear', { theme: 'comic' }, { eq: [N, N], a: 0, look: ['comic'], theme: 'comic' }],
    ['both maps cleared, wears neither', { exp: { clears: 3 }, maps: { frontier: { w: 40, c: 2 }, veil: { w: 40, c: 1, open: 1 } } }, { eq: [N, N], a: 0, look: ['comic', 'tarot'] }],
  ];
  const EV = () => { const s = JSON.parse(localStorage.getItem('nova_survivor_save_v2')), P = s.p35, o = document.getElementById('p35Notice'), vis = !o.classList.contains('hidden');
    const r = { eq: P.abil.eq, a: P.hp.a, coins: s.coins, look: s.unlocks.look, theme: s.theme || '', six: s.mastery.six | 0, evoAll: NOVA.MASTERY_DEFS.find(d => d.id === 'evo_all').prog(), vis, title: vis ? document.getElementById('p35NoticeTitle').textContent.trim() : '', body: vis ? document.getElementById('p35NoticeBody').textContent.replace(/\s+/g, ' ') : '', check: NOVA.p35.check() };
    if (vis) { document.getElementById('p35NoticeOk').click(); r.shown = JSON.parse(localStorage.getItem('nova_survivor_save_v2')).p35.n35.shown; } return r; };
  const one = async ([name, set, W]) => { const C = (W.coins || 1000) + (set.p35 ? 4500 : 0);      // a slot of each kind was bought: 1,500 + 3,000 come back with 4.0.2
    const a = await bootStore(browser, { [KEY]: JSON.stringify(Object.assign({}, b0, set)) }, { evaluate: EV }), z = await bootStore(browser, a.dump, { evaluate: EV }), r = a.result, q = z.result, bad = (m) => fails.push(name + ': ' + m);
    for (const [n, x] of [['boot 1', r], ['boot 2', q]]) {
      if (!eq(x.eq, W.eq) || x.a !== W.a || x.coins !== C) bad(n + ' ' + JSON.stringify([x.eq, x.a, x.coins]) + ' want ' + JSON.stringify([W.eq, W.a, C]));
      if (!eq(x.look, W.look || []) || x.theme !== (W.theme || '')) bad(n + ' looks ' + JSON.stringify([x.look, x.theme]));
      if ('six' in W && (x.six !== W.six || (W.six && x.evoAll[0] < x.evoAll[1]))) bad(n + ' mastery ' + JSON.stringify([x.six, x.evoAll])); if (!x.check.ok) bad(n + ' check ' + x.check.problems.join('; '));
    }
    if (!r.vis || !/New in 4\.0$/i.test(r.title) || r.shown !== 1 || /\+40,000/.test(r.body) !== (W.coins > 40000)) bad('the note: ' + JSON.stringify([r.vis, r.title, r.shown, r.body.slice(0, 160)]));
    if (!q.vis || !/New in 4\.0\.2$/.test(q.title)) bad('the second start should bring the note of 4.0.2, not ' + JSON.stringify([q.vis, q.title])); for (const e of a.errors.concat(z.errors)) bad(e);
  };
  for (let i = 0; i < CASES.length; i += 4) await Promise.all(CASES.slice(i, i + 4).map(one));
  const f = await bootStore(browser, {}, { evaluate: EV }); if (f.result.vis || !eq(f.result.eq, [N, N]) || f.result.look.length) fails.push('a new player: ' + JSON.stringify(f.result));
  console.log(`${fails.length ? 'FAIL' : 'PASS'} kinds (3.5: one weapon and one utility ultimate, the third slot paid back, earned looks, the note once: ${CASES.length + 1} saves)${fails.length ? '\n  ' + fails.join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}

// release 4.0.2: three and three slots, a fourth of each for coins. Whoever has flown keeps four and four, and every slot beyond the old four and four is paid back once
async function slots(browser) {
  const fails = [], b0 = { saveVer: 2, coins: 1000, ships: ['vanguard'], ship: 'vanguard', muted: 1, p3v: 1, p3bv: 1, p35v: 1, p4v: 1, skipV: 3, guide: { n40: 1 }, login: { last: new Date().toISOString().slice(0, 10), streak: 1 }, fs: { boss: 1, death: 1, hint: 1 } };
  const mk = (runs, hp, more) => ({ lifeStats: { kills: 900, coins: 900, bosses: 1, runs, bestWave: 33 }, p35: Object.assign({ v: 1, k2: 1, n35: { shown: 1 }, ref: 900, pool: [], hp, abil: { eq: [null, null], lv: {} } }, more) });
  const CASES = [   // [name, what the save holds, want: hp, coins back, the note, the caps with and without the fourth slots]
    ['four and four of 4.0.1', mk(3, { w: 0, p: 0, a: 0 }), [1, 1, 0], 0, 1, [4, 4, 3, 3]],
    ['one more weapon', mk(3, { w: 1, p: 0, a: 1 }), [1, 1, 1], 3000, 1, [4, 4, 3, 3]],
    ['six and six', mk(90, { w: 2, p: 2, a: 1 }), [1, 1, 1], 36500, 1, [4, 4, 3, 3]],
    ['five and six', mk(90, { w: 1, p: 2, a: 0 }), [1, 1, 0], 16500, 1, [4, 4, 3, 3]],
    ['six and six, the Reaper', Object.assign({ ships: ['vanguard', 'reaper'], ship: 'reaper' }, mk(90, { w: 2, p: 2, a: 1 })), [1, 1, 1], 36500, 1, [3, 4, 3, 3]],
    ['never flown', mk(0, { w: 0, p: 0, a: 0 }), [0, 0, 0], 0, 0, [3, 3, 3, 3]],
    ['junk in the slots', mk(5, { w: 'x', p: -3, a: 9 }), [1, 1, 1], 40000, 1, [4, 4, 3, 3]],
    ['a later start of 4.0.2, nothing bought', mk(9, { w: 0, p: 0, a: 0 }, { s4: 1 }), [0, 0, 0], 0, 0, [3, 3, 3, 3]],
    ['a later start of 4.0.2, the weapon slot bought', mk(9, { w: 1, p: 0, a: 0 }, { s4: 1, n42: { back: 0, shown: 1 } }), [1, 0, 0], 0, 0, [4, 3, 3, 3]],
    ['a hand-made save with six and six', mk(9, { w: 2, p: 2, a: 1 }, { s4: 1 }), [1, 1, 1], 0, 0, [4, 4, 3, 3]],
  ];
  const EV = () => { const s = JSON.parse(localStorage.getItem('nova_survivor_save_v2')), P = s.p35, o = document.getElementById('p35Notice'), vis = !o.classList.contains('hidden'), caps = () => { const c = NOVA.p35b.caps(); return [c.w, c.p]; };
    const r = { hp: [P.hp.w, P.hp.p, P.hp.a], coins: s.coins, vis, title: vis ? document.getElementById('p35NoticeTitle').textContent.trim() : '', body: vis ? document.getElementById('p35NoticeBody').textContent.replace(/\s+/g, ' ') : '', check: NOVA.p35.check(), clean: 0 };
    if (vis) document.getElementById('p35NoticeOk').click(); const was = NOVA.save.useSlots; NOVA.save.useSlots = true; const on = caps(); NOVA.save.useSlots = false; r.caps = on.concat(caps()); NOVA.save.useSlots = was; r.use = was; return r; };
  const one = async ([name, set, hp, back, note, caps]) => { const a = await bootStore(browser, { [KEY]: JSON.stringify(Object.assign({}, b0, set)) }, { evaluate: EV }), z = await bootStore(browser, a.dump, { evaluate: EV }), bad = (m) => fails.push(name + ': ' + m);
    for (const [n, x] of [['boot 1', a.result], ['boot 2', z.result]]) { if (!eq(x.hp, hp) || x.coins !== 1000 + back || !eq(x.caps, caps) || x.use !== true) bad(n + ' ' + JSON.stringify([x.hp, x.coins, x.caps, x.use]) + ' want ' + JSON.stringify([hp, 1000 + back, caps, true])); if (!x.check.ok) bad(n + ' check ' + x.check.problems.join('; ')); }
    const r = a.result; if (r.vis !== !!note || (note && !/New in 4\.0\.2$/.test(r.title))) bad('the note: ' + JSON.stringify([r.vis, r.title])); const paid = back % 40000;      // the 40,000 of the third ultimate slot stand on the note of 4.0
    if (note && (/comes back/.test(r.body) !== paid > 0 || (paid && r.body.indexOf('+' + paid.toLocaleString('en-US')) < 0))) bad('the refund on the note: ' + r.body); if (z.result.vis) bad('the note came twice'); for (const e of a.errors.concat(z.errors)) bad(e); };
  for (let i = 0; i < CASES.length; i += 4) await Promise.all(CASES.slice(i, i + 4).map(one));
  console.log(`${fails.length ? 'FAIL' : 'PASS'} slots (4.0.2: three and three, a fourth of each kept or bought, older slots paid back once: ${CASES.length} saves, two boots each)${fails.length ? '\n  ' + fails.join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}

// release 4.0: every weapon has two endings. A weapon evolved before that has found the ending there was; what is no ending leaves the list
async function endings(browser) {
  const fails = [], b0 = { saveVer: 2, coins: 1000, ships: ['vanguard'], ship: 'vanguard', muted: 1, p3v: 1, p3bv: 1, p35v: 1, p4v: 1, skipV: 3, lifeStats: { kills: 900, coins: 900, bosses: 1, runs: 3, bestWave: 33 } };
  const mas = (ev) => ({ evolved: ev, claimed: {}, shipKills: {}, shipRuns: {}, shipBestTime: {}, shipBestLevel: {} }), ALL = ['blaster', 'spread', 'orbit', 'missile', 'nova', 'laser', 'shield'];
  const OLD = ['blaster.lancer', 'spread.breacher', 'orbit.twin', 'missile.cluster', 'nova.overpressure', 'laser.lance', 'shield.mirror'], X = '<img src=x onerror="window.__xss=1">';
  const CASES = [   // [name, what the save holds, the endings found, the forms known]
    ['nothing evolved', {}, []],
    ['two weapons evolved under 3.5', { mastery: mas(['orbit', 'nova']), codex: { mods: [], forks: ['orbit.bulwark'], maxed: ['orbit'] } }, ['orbit.twin', 'nova.overpressure']],
    ['all seven evolved under 3.5', { mastery: mas(ALL) }, OLD],
    ['found under 4.0', { mastery: mas(['orbit', 'shield']), codex: { mods: [], forks: [], maxed: [], evos: ['shield.ram', 'orbit.bulwark', 'orbit.twin'] } }, ['shield.ram', 'orbit.bulwark', 'orbit.twin']],
    ['junk and doubles', { mastery: mas(['laser', 'constructor']), codex: { mods: [], forks: [], maxed: [], evos: ['laser.chain', X, 'laser.chain', 'laser.x', 7, null, 'nova', '__proto__.a'] } }, ['laser.prism']],
    ['both of the Rail under 4.0', { mastery: mas(['laser']), codex: { mods: [], forks: ['laser.lance', 'laser.chain', 'nova.sunder'], maxed: ['laser'], evos: ['laser.chain', 'laser.lance'] } }, ['laser.prism', 'laser.lance'], ['laser.lance', 'laser.prism', 'nova.sunder']],
    ['Prism Array as an ending of 4.0', { mastery: mas(['laser']), codex: { mods: [], forks: ['laser.lance'], maxed: ['laser'], evos: ['laser.lance'] } }, ['laser.lance'], ['laser.lance', 'laser.prism']],
    ['Pulsar, found after the change', { mastery: mas(['laser']), codex: { mods: [], forks: ['laser.lance'], maxed: ['laser'], evos: ['laser.lance'], r2: 1 } }, ['laser.lance'], ['laser.lance']],
    ['no list', { mastery: mas(['spread']), codex: { mods: [], forks: [], maxed: [], evos: X } }, ['spread.breacher']],
  ];
  const EV = () => { const s = JSON.parse(localStorage.getItem('nova_survivor_save_v2')), end = NOVA.MASTERY_DEFS.find(d => d.id === 'evo_ends').prog(); document.getElementById('codexBtn') && document.getElementById('codexBtn').click();
    return { evos: s.codex.evos, forks: s.codex.forks, live: NOVA.save.codex.evos, end, coins: s.coins, xss: window.__xss | 0 }; };
  const one = async ([name, set, W, F]) => { const a = await bootStore(browser, { [KEY]: JSON.stringify(Object.assign({}, b0, set)) }, { evaluate: EV }), z = await bootStore(browser, a.dump, { evaluate: EV });
    for (const [n, x] of [['boot 1', a.result], ['boot 2', z.result]]) if (!eq(x.evos.slice().sort(), W.slice().sort()) || !eq(x.live, x.evos) || (F && !eq(x.forks.slice().sort(), F.slice().sort())) || !eq(x.end, [W.length, 14]) || x.coins !== 1000 || x.xss) fails.push(name + ', ' + n + ': ' + JSON.stringify(x)); for (const e of a.errors.concat(z.errors)) fails.push(name + ': ' + e); };
  for (let i = 0; i < CASES.length; i += 3) await Promise.all(CASES.slice(i, i + 3).map(one));
  console.log(`${fails.length ? 'FAIL' : 'PASS'} endings (4.0: what was evolved before is found, junk leaves the list: ${CASES.length} saves, two boots each)${fails.length ? '\n  ' + fails.join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}

// the wave-skip refund (release 2.5): every start that was bought is paid back once, the fields leave the save, one toast says so
async function skipBack(browser) {
  const fails = [], b0 = { saveVer: 2, coins: 100, ships: ['vanguard'], ship: 'vanguard', muted: 1, p3v: 1, p3bv: 1, p35v: 1, p4v: 1, lifeStats: { kills: 900, coins: 900, bosses: 1, runs: 3, bestWave: 33, xpWS: [4, 5], xpWN: [1, 1] } };
  const CASES = [   // [what the save holds, coins paid back]
    [{ skipV: 2, skipMax: 31, startWave: 21, skipOn: true }, 3120], [{ skipV: 2, skipMax: 21, startWave: 1, skipOn: false }, 991], [{ skipV: 2, skipMax: 11 }, 255], [{ skipV: 2, skipMax: 1, startWave: 1, skipOn: true }, 0], [{}, 0],
    [{ skipMax: 26, startWave: 26 }, 2826], [{ skipMax: 6 }, 150], [{ skipMax: 11 }, 405], [{ skipMax: '21', skipV: 2 }, 991], [{ skipMax: 'x', startWave: null }, 0], [{ skipMax: -5, skipV: 2 }, 0], [{ skipMax: 1e9 }, 1e9], [{ skipV: 3, skipMax: 31 }, 0] ];
  const EV = () => { const s = JSON.parse(localStorage.getItem('nova_survivor_save_v2')), t = document.getElementById('toast');
    return { coins: s.coins, v: s.skipV, left: ['skipMax', 'startWave', 'skipOn', 'skipNotice'].filter(k => s[k] != null), xp: 'xpWS' in s.lifeStats || 'xpWN' in s.lifeStats, best: s.lifeStats.bestWave, toast: /Wave Skip was refunded/.test(t.textContent) && !t.classList.contains('hidden') ? t.textContent.trim() : '', wave: NOVA.G.wave }; };
  const one = async ([set, pay]) => {
    const a = await bootStore(browser, { [KEY]: JSON.stringify(Object.assign({}, b0, set)) }, { wait: 3200, evaluate: EV }), z = await bootStore(browser, a.dump, { wait: 3200, evaluate: EV }), r = a.result, q = z.result, n = JSON.stringify(set);
    if (r.coins !== 100 + pay || q.coins !== r.coins) fails.push(n + ': coins ' + r.coins + ', then ' + q.coins + ' (want ' + (100 + pay) + ')');
    if (r.v !== 3 || q.v !== 3 || (r.left.length && set.skipV !== 3) || r.best !== 33 || (r.xp && set.skipV !== 3)) fails.push(n + ': the save holds ' + JSON.stringify(r));
    if (!!r.toast !== pay > 0 || q.toast || (pay > 0 && r.toast.indexOf('+' + pay.toLocaleString('en-US')) < 0)) fails.push(n + ': toast ' + JSON.stringify([r.toast, q.toast]));
    for (const e of a.errors.concat(z.errors)) fails.push(n + ': ' + e);
  };
  for (let i = 0; i < CASES.length; i += 4) await Promise.all(CASES.slice(i, i + 4).map(one));
  console.log(`${fails.length ? 'FAIL' : 'PASS'} wave-skip refund (${CASES.length} saves, two boots each)${fails.length ? '\n  ' + fails.join('\n  ') : ''}`);
  return fails.length ? 1 : 0;
}

// B actions on a booted Phase 2 mid save: claim duplicates, respec math (lv 0-30 on every track), Rack prices, ladder paints
async function actionsB(browser) {
  const ctx = await browser.newContext({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errors = [], fails = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const fx = JSON.parse(JSON.stringify(p2mid));
  fx.ladder = { vanguard: { c: [4, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0], p: z11() } };   // a Threat 3 clear made before B landed → Ember paint
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && window.name !== 'fx') { window.name = 'fx';
    localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); } } catch (_) {} }, JSON.stringify(fx));
  await page.goto('file://' + root + '/index.html');
  await page.waitForFunction(gameUp, null, { timeout: 20000 }).catch(() => errors.push('harness: the game did not come up in 20 s'));
  await page.waitForTimeout(2600);
  const r = await page.evaluate(() => {
    const S = NOVA.save, B = NOVA.p3b, o = {};
    o.ember = B.isUnlocked('paint', 'vanguard.r3'); o.emberLog = S.unlockLog.some(e => e[2] === 'vanguard.r3' && e[3] === 'grandfather');
    const k0 = S.crateKeys, l0 = S.unlockLog.length;
    o.dup = B.claimFeat('t1_boss');                          // Bounty Uplink is grandfathered → +1 key, nothing logged
    o.dupKeys = S.crateKeys - k0; o.dupLog = S.unlockLog.length - l0;
    o.again = B.claimFeat('t1_boss');                        // a second claim does nothing
    o.fresh = B.claimFeat('t1_arsenal');                      // Overdrive is new → unlocked + logged, no key
    o.freshKeys = S.crateKeys - k0 - o.dupKeys; o.freshLog = S.unlockLog[S.unlockLog.length - 1];
    o.notDone = B.claimFeat('t1_steady');                     // not done → refused
    const T = B.tables().META; o.expect = 0;
    for (const d of T) { let t = 0; for (let i = 0; i < 30; i++) t += Math.floor(d.base * Math.pow(d.step, i)); o.expect += t; S.meta[d.key] = 30; }
    S.respecs = 0; const c0 = S.coins;
    o.q1 = B.respecQuote(); o.r1 = B.respecMeta(); o.gain1 = S.coins - c0; o.metaAfter = Object.values(S.meta).every(v => v === 0);
    for (const d of T) S.meta[d.key] = 30;
    const c1 = S.coins; o.q2 = B.respecQuote(); B.respecMeta(); o.gain2 = S.coins - c1;
    o.q0 = B.respecQuote(); o.r0 = B.respecMeta();            // nothing to refund → null
    S.coins = B.tables().RACK_PRICES.reduce((a, x) => a + x, 0) + 1400; const prices = [];   // the whole Rack plus change
    for (const k of ['skip', 'reroll', 'banish', 'lock']) { const p = B.rackNextPrice(), c = S.coins; B.buyRack(k); prices.push(c - S.coins); }
    o.rackPrices = prices; o.rackFull = B.rackNextPrice(); o.rackStart = B.rackStart();
    o.buyAgain = B.buyRack('skip');
    o.lifeStatsCoins = S.lifeStats.coins;
    return o;
  });
  const want = (c, m) => { if (!c) fails.push(m); };
  want(r.ember && r.emberLog, 'ladder paint vanguard.r3 not granted from the existing Threat 3 clear');
  want(r.dup && r.dup.fresh === false && r.dupKeys === 1 && r.dupLog === 0, 'claim duplicate: ' + JSON.stringify([r.dup, r.dupKeys, r.dupLog]));
  want(r.again === false, 'second claim of the same feat');
  want(r.fresh && r.fresh.fresh === true && r.freshKeys === 0 && r.freshLog && r.freshLog[1] === 'card' && r.freshLog[2] === 'overdrive' && r.freshLog[3] === 'feat:t1_arsenal', 'fresh claim ' + JSON.stringify([r.fresh, r.freshKeys, r.freshLog]));
  want(r.notDone === false, 'claimed a feat that is not done');
  want(r.q1.refund === r.expect && r.q1.fee === 0 && r.gain1 === r.expect && r.metaAfter, 'first respec ' + JSON.stringify([r.q1, r.expect, r.gain1]));
  want(r.q2.refund === r.expect && r.q2.fee === Math.ceil(r.expect * 0.1) && r.gain2 === r.expect - r.q2.fee, 'second respec ' + JSON.stringify([r.q2, r.gain2]));
  want(r.q0.refund === 0 && r.r0 === null, 'empty respec');
  want(JSON.stringify(r.rackPrices) === '[5200,10000,16000,26000]' && r.rackFull === null && r.buyAgain === false, 'rack prices ' + JSON.stringify(r.rackPrices));
  want(JSON.stringify(r.rackStart) === JSON.stringify({ banish: 1, lock: 1, skip: 1, reroll: 1 }), 'rackStart ' + JSON.stringify(r.rackStart));
  want(r.lifeStatsCoins === p2mid.lifeStats.coins, 'respec refunds counted as earned coins');
  for (const e of errors) fails.push(e);
  console.log(`${fails.length ? 'FAIL' : 'PASS'} B actions (respec refund ${r.expect} at lv 30, fee ${r.q2 && r.q2.fee}; claim duplicate +${r.dupKeys} key)${fails.length ? '\n  ' + fails.join('\n  ') : ''}`);
  await ctx.close();
  return fails.length ? 1 : 0;
}

// what each fixture boot reads back (checkA, B_CHECKS, checkP35 and the idempotency diff). Last, the 2.2 notice (9.5) as
// drawn: visible or not, its title and lines; a visible one is dismissed with "Got it", which must store notice.shown = 1.
const SNAP = ([bkKey, src, boot]) => Object.assign({ save: JSON.parse(JSON.stringify(NOVA.save)),
        p35: NOVA.p35 ? { check: NOVA.p35.check(), bk: localStorage.getItem(bkKey), dry: src && src.saveVer === 2 && boot === 1 ? (() => {
          const st = JSON.stringify(Object.assign({}, localStorage)), d = NOVA.p35.migrate(src, []);
          return { coins: d.save.coins, total: d.credits.total, p35v: d.save.p35v, untouched: JSON.stringify(Object.assign({}, localStorage)) === st };
        })() : null } : null,
        p35b: NOVA.p35b ? NOVA.p35b.caps() : null,      // Phase 3.5 · B
        p4: NOVA.p4 ? { check: NOVA.p4.check(), bk: localStorage.getItem('nova_survivor_save_pre23_backup'), acct: NOVA.p4.simAccount() } : null,   // Phase 4 · A
        unl: Object.fromEntries(Object.keys(NOVA.SHIPS).map(k => [k, NOVA.p3 ? NOVA.p3.unlockedRung(k) : null])),
        sovMods: NOVA.SHIPS.sovereign.mods, base: NOVA.baseStats(),
        p3b: NOVA.p3b ? { mods: Object.keys(NOVA.p2.MODULES).filter(k => NOVA.p3b.isUnlocked('module', k)), claimable: NOVA.p3b.claimable(),
          cards: NOVA.p3b.P3_CARDS.map(c => c.key).filter(k => NOVA.p3b.isUnlocked('card', k)), muts: Object.keys(NOVA.p3b.P3_MUTATORS).filter(k => NOVA.p3b.isUnlocked('mutator', k)) } : null },
  (() => { const el = document.getElementById('p35Notice'), ok = document.getElementById('p35NoticeOk');
    if (!el) return { ui: null };
    const ui = { vis: !el.classList.contains('hidden'), title: (document.getElementById('p35NoticeTitle') || {}).textContent.trim(),
      lines: [...el.querySelectorAll('#p35NoticeBody p, #p35NoticeBody li, #p35NoticeBody h3')].map(e => e.textContent.replace(/\s+/g, '')) };
    if (ui.vis && ok) { ok.click(); const st = JSON.parse(localStorage.getItem('nova_survivor_save_v2') || 'null');
      ui.after = { vis: !el.classList.contains('hidden'), shown: st && st.p35 && st.p35.notice ? st.p35.notice.shown : null }; }
    return { ui }; })());

// tools/bot/xfer.js (Phase 4 · A, 4.1.11) imports the fixtures and the expected coins; the checks run only when this file is run
module.exports = { FIXTURES, EXP35, EXP4, KEY, KEY_V1, R, rawStore, bootStore };
if (require.main === module) (async () => {
  const browser = await chromium.launch();
  let bad = 0;
  for (const fx of FIXTURES) {
    if (only && !only.includes(fx.name)) continue;
    const snaps = [], errors = [];
    let store = rawStore(fx.store);
    for (let boot = 1; boot <= 2; boot++) {        // boot 2 is a fresh page on the storage boot 1 left (bootStore)
      const b = await bootStore(browser, store, { wait: 3000, evaluate: SNAP, arg: [BK_KEY, fx.store[KEY] || null, boot] });   // 3 s: one-time notices have fired
      snaps.push(b.result); for (const e of b.errors) errors.push(e); store = b.dump;
    }
    const fails = [];
    snaps.forEach((info, i) => {
      const fail = (m) => fails.push('boot ' + (i + 1) + ': ' + m);
      if (!fx.bOnly) checkA(fx, info.save, info, fail);
      for (const c of B_CHECKS) c(fx, info.save, info, fail);
      checkP35(fx, info.save, info, fail);         // Phase 3.5 · A, every fixture (veteran included)
      checkP35B(fx, info, fail);                   // Phase 3.5 · B: NOVA.p35b.caps (14.2)
      checkNoticeUI(fx, info, i + 1, fail);
      checkP5(fx, info.save, info, fail);
      checkP4(fx, info.save, info, fail);          // Phase 4 · A: the 2.3 migration (4.1.11)
    });
    const VOL = ['daily', 'login', 'playSec'];      // volatile keys (13.1), plus p35.ad (the old free-ad counter, inert since 2026-12-18)
    const strip1 = (s) => { const o = Object.assign({}, s); for (const k of VOL) delete o[k];
      if (o.p35) { o.p35 = Object.assign({}, o.p35); delete o.p35.ad; if (o.p35.notice) { o.p35.notice = Object.assign({}, o.p35.notice); delete o.p35.notice.shown; } }   // boot 1's "Got it"
      return o; };
    const strip = (s) => JSON.stringify(strip1(s));
    if (strip(snaps[0].save) !== strip(snaps[1].save)) {
      const a = strip1(snaps[0].save), b = strip1(snaps[1].save), diff = Object.keys(Object.assign({}, a, b)).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      fails.push('not idempotent: ' + diff.join(', '));
    }
    for (const e of errors) fails.push(e);
    const cb = snaps[snaps.length - 1].p35b;      // Phase 3.5 · B: the caps the next run starts with (14.2 done-when table)
    console.log(`${fails.length ? 'FAIL' : 'PASS'} ${fx.name}${cb ? ` (caps: ${cb.w} weapons, ${cb.p} passives, pool ${cb.pool})` : ''}${fails.length ? '\n  ' + fails.slice(0, 12).join('\n  ') : ''}`);
    if (fails.length) bad++;
  }
  if (!only || only.includes('actionsB')) bad += await actionsB(browser);
  if (!only || only.includes('fail')) bad += await failInjection(browser);
  if (!only || only.includes('downgrade')) bad += await downgrade(browser);
  if (!only || only.includes('rollback')) bad += await rollback(browser);
  if (!only || only.includes('shapes')) bad += await shapes(browser);
  if (!only || only.includes('kinds')) bad += await kinds(browser);
  if (!only || only.includes('slots')) bad += await slots(browser);
  if (!only || only.includes('endings')) bad += await endings(browser);
  if (!only || only.includes('skip')) bad += await skipBack(browser);
  if (!only || only.includes('fail4')) bad += await fail4(browser);
  if (!only || only.includes('consent')) bad += await consentShapes(browser);
  if (!only || only.includes('log')) bad += await flightLog(browser);
  await browser.close();
  console.log(bad ? `saves: ${bad} fixture(s) failed` : 'saves: all fixtures PASS');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
