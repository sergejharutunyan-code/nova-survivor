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
const vetLog = [   // run-log records that prove Curator (3 banishes), Treasure Hunter (4 caches) and Double Helix (2 evolutions)
  { v: 3, sw: 1, ew: 40, ch: { b: 3, l: 1, s: 0, rc: 0, rcoin: 0 }, cache: [[10, 'S', [], 0, 1], [15, 'P', [], 0, 2], [20, 'S', [], 0, 3], [30, 'S', [], 0, 4]], wpn: ['blaster:7E', 'spread:7E', 'orbit:5'] },
];
const FIXTURES = [
  { name: 'empty', store: {} },
  { name: 'p2mid', store: { [KEY]: p2mid } },
  { name: 'p1a', store: { [KEY]: p1a } },
  { name: 'v1', store: { [KEY_V1]: v1 } },
  { name: 'sovereign', store: { [KEY]: sov } },
  { name: 'veteran', store: { [KEY]: vet, nova_runlog_v1: vetLog }, bOnly: true },   // B: A's ladder checks assume rung 0 only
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

// ---- Builder B assertions: starter pool / 16 grandfathered modules (src 'grandfather'), history feats done-not-claimed,
// B's save fields, then (after the fixture loop) the respec math and the claim-duplicate rule. Signature: checkB(fx, s, info, fail).
const P2_MODS = ['salvage', 'plating', 'tractor', 'lens', 'dampers', 'capacitor', 'glass', 'feed', 'lattice', 'optics', 'adrenal', 'bounty', 'twincore', 'resonance', 'phoenix', 'chain'];
const STARTER = ['salvage', 'plating', 'tractor', 'lens', 'dampers', 'capacitor', 'glass', 'feed', 'lattice', 'twincore', 'phoenix'];
const NEW_MODS = ['scrapper', 'leech', 'hardpoint', 'gravwell'];
const HIST = {   // feats each fixture's history proves (done, not claimed); every other feat must not be done
  empty: [], p2mid: ['t1_boss', 't1_arsenal', 't1_fork', 't2_deep', 't2_evolve', 't2_reaper', 't3_clear', 't3_bastion', 't4_fleet'],
  veteran: ['t1_boss', 't1_arsenal', 't1_fork', 't1_banish', 't1_caches', 't2_deep', 't2_evolve', 't2_clean', 't2_reaper', 't3_clear', 't3_twin', 't3_bastion', 't4_fleet'],
  p1a: ['t1_boss', 't1_arsenal', 't2_deep', 't2_reaper', 't3_clear'], v1: ['t1_boss'], sovereign: ['t1_boss', 't1_arsenal', 't2_deep'],
};
const sortJ = (a) => JSON.stringify((a || []).slice().sort());
const canon = (v) => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
const B_CHECKS = [
  function checkB(fx, s, info, fail) {
    const B = info.p3b; if (!B) { fail('NOVA.p3b missing'); return; }
    if (s.p3bv !== 1) fail('p3bv ' + s.p3bv);
    const existing = fx.name !== 'empty';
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
    if (Object.values(s.varSel || {}).some(v => v)) fail('varSel ' + JSON.stringify(s.varSel));
    for (const k of ['module', 'card', 'mutator', 'paint', 'variant', 'rack']) if (!Array.isArray((s.unlocks || {})[k])) fail('unlocks.' + k + ' not an array');
    const paints = (s.unlocks || {}).paint || [], wantP = fx.name === 'veteran' ? ['vanguard.r3', 'vanguard.r10', 'bastion.r3'] : [];
    if (sortJ(paints) !== sortJ(wantP)) fail('ladder paints ' + JSON.stringify(paints) + ' want ' + JSON.stringify(wantP));
    if (fx.name === 'veteran') {   // nothing earned changes (A's equivalent check is skipped for this fixture)
      const src = fx.store[KEY];
      for (const k of ['coins', 'gems', 'crateKeys', 'ships', 'unlockedWeapons', 'meta', 'relics', 'quests', 'ladder', 'playSec', 'exp'])
        if (canon(s[k]) !== canon(src[k])) fail(k + ' changed');
    }
  },
];
// B actions on a booted Phase 2 mid save: claim duplicates, respec math (lv 0-30 on every track), Rack prices, ladder paints
async function actionsB(browser) {
  const ctx = await browser.newContext({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errors = [], fails = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const fx = JSON.parse(JSON.stringify(p2mid));
  fx.ladder = { vanguard: { c: [4, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0], p: z11() } };   // a Threat 3 clear made before B landed → Ember paint
  await page.addInitScript((sv) => { try { if (location.protocol === 'file:' && !sessionStorage.getItem('fx')) {
    localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', sv); sessionStorage.setItem('fx', '1'); } } catch (_) {} }, JSON.stringify(fx));
  await page.goto('file://' + root + '/index.html'); await page.waitForTimeout(2600);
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
        sovMods: NOVA.SHIPS.sovereign.mods, base: NOVA.baseStats(),
        p3b: NOVA.p3b ? { mods: Object.keys(NOVA.p2.MODULES).filter(k => NOVA.p3b.isUnlocked('module', k)), claimable: NOVA.p3b.claimable(),
          cards: NOVA.p3b.P3_CARDS.map(c => c.key).filter(k => NOVA.p3b.isUnlocked('card', k)), muts: Object.keys(NOVA.p3b.P3_MUTATORS).filter(k => NOVA.p3b.isUnlocked('mutator', k)) } : null })));
    }
    const fails = [];
    snaps.forEach((info, i) => {
      const fail = (m) => fails.push('boot ' + (i + 1) + ': ' + m);
      if (!fx.bOnly) checkA(fx, info.save, info, fail);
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
  if (!only || only.includes('actionsB')) bad += await actionsB(browser);
  await browser.close();
  console.log(bad ? `saves: ${bad} fixture(s) failed` : 'saves: all fixtures PASS');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
