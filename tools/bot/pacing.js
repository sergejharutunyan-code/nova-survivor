// Unlock pacing (Phase 3 spec 8.3 / 9.4; Phase 3.5 spec 12.4 / 13.3): when does a NEW player unlock each item over the first 20 hours?
//   node tools/bot/pacing.js [--lib pace35,pace35r,pace35x] [--players 10] [--hours 20] [--seed0 1] [--tag pace35] [--root DIR]
//     [--weekly 90] (Phase 4 · B: ge of weekly medals per 7 model days, 90 = bronze + silver + gold; their Flight Log points come with them) [--shipFund 0.25] [--optShips 0.25] [--options 0.30] (shares of each loop's coins: the ship fund while a ship is unowned, and
//     the options fund while ships remain / after) · what-ifs (12.5 knobs): [--price variant=15000,paint=9000,rack=5200/10000/16000/26000,
//     hpp=4000,hpw=9000,hpa=6000,specter=35000,sovereign=80000,abil=300/1.45] [--tierNeed 4] (feats per Board tier)
// Step 1 (the run library) is real bot runs of the real game: run-log v3 / v4 records in p2.rec, any profile with a meta level
// (lvN or the 3.5 presets: fresh35 = lv0, early35 = lv6, mid35 = lv15, late35 = lv25, strong35 = lv40). The 3.5 library (160 runs,
// the Phase 3 library's meta cells lv0/3/6/10/15/20/25/30: the presets plus pace35x cells between them, Phase 3.5 tuning):
//   node tools/bot/batch.js pace35  fresh35,early35 1,2,3,4 40 --ships vanguard,reaper,bastion
//   node tools/bot/batch.js pace35  mid35,late35    1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign
//   node tools/bot/batch.js pace35r mid35,late35    1,2     40 --ships vanguard,bastion --rungs 1,2,3,4
//   node tools/bot/batch.js pace35x lv3  1,2,3,4 40 --ships vanguard,reaper,bastion
//   node tools/bot/batch.js pace35x lv10 1,2,3,4 40 --ships vanguard,reaper,bastion --fleet vanguard,reaper --hp 1,1,0 --abil tempest:3
//   node tools/bot/batch.js pace35x lv20 1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign --fleet vanguard,reaper,bastion,specter
//     --hp 2,2,1 --abil tempest:6,chrono:4
//   node tools/bot/batch.js pace35x lv30 1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign --fleet vanguard,reaper,bastion,specter,sovereign
//     --hp 2,2,1 --abil meteor:9,chrono:7
// Without pace35x the cells jump lv0 -> 6 -> 15 -> 25 and a player between two cells plays the lower one's runs (slower).
// (the Phase 3 library, tags pace / pacer, still loads with --lib pace,pacer: its runs had the 2.1 pool and no abilities).
// Step 2 simulates players from a new save, one library run per loop. The game's own rules decide every unlock: the Board feats
// through NOVA.p3b.lifeFold / featsMet in a live page of the real game; prices, quest steps and the clocks through
// NOVA.p3b.tables() and NOVA.p35.tables(). The 12.4 model: every clock pays ge through coins(ge) = max(min, round10(ge × max(8,
// 0.0125 × ref))) with ref moved per run as in the game (0.8 ref + 0.2 run coins, runs of 3+ waves, clamp 400-25,000); 25% of the
// coins go to a ship fund while a ship is unowned (bought in price order); 25% (30% once every ship is owned) go to options, spent
// Hardpoints first (cheapest first; a weapon tier waits until the pool can fill it), then Rack, variants and shop
// paints cheapest first; the rest buys meta and equipped-ability levels, cheapest level first. Abilities (the ultimates) unlock at the end of a
// quest trail; the first unlocked weapon and the first unlocked utility are equipped (release 3.5), one of them before the ultimate slot is bought.
// The slot waits until both kinds are unlocked. Release 3.5 also counts the looks: Comic with the first clear of the Frontier, Tarot of the Veil.
// --goals (release 3.5): also when each mission step, mastery entry and Board feat is reached, and how many runs a mission step took.
// --maps F,V,L (default 1,0,0 = the Frontier only, the 12.4 model): the weights of the three maps once they are open (the game's own rules
// open them). Needs library runs on them: batch.js … --map veil | line; a cell without runs falls back to the same map with another ship.
// Flight Log (Phase 4 · B, 4.5): every simulated run adds its points with the game's own rates and mark costs (NOVA.p4.log); the report
// gives the hours of marks 1, 6, 12, 18 and 24 and the 4.5 lines. The weekly run itself is not flown in the model, only its medals count.
// Writes tools/bot/runs/pacing-<tag>.json and prints the report plus the 12.4 and 4.5 PASS / FAIL lines.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]; if (!a.startsWith('--')) continue;
  const v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) args[a.slice(2)] = true; else { args[a.slice(2)] = v; i++; }
}
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const runsDir = path.join(__dirname, 'runs');
const libTags = String(args.lib || 'pace35,pace35r,pace35x').split(',').filter(Boolean);
const PLAYERS = +(args.players || 10), HOURS = +(args.hours || 20), SEED0 = +(args.seed0 || 1);
const SHIP_FUND = args.shipFund != null ? +args.shipFund : 0.25;   // the ship fund while any ship is unowned (12.4 said 40%; 12.5 knob 6, tuned: spec 18)
const OPT_SHIPS = args.optShips != null ? +args.optShips : 0.25;   // options while ships remain
const OPT_SHARE = args.options != null ? +args.options : 0.30;     // options once every ship is owned
const MAPW = String(args.maps || '1,0,0').split(',').map(Number);   // release 3.5: how often the Frontier, the Veil and the Last Line are flown
const tag = args.tag || libTags[0];
const DAY_S = 90 * 60, MENU_S = 30, CHOICE_S = 3, DAILY_GE = 22;   // 12.4: 22 ge of dailies per 90-min day (about 2 claims)
const WEEKLY_GE = args.weekly === true ? 90 : +(args.weekly || 0);      // Phase 4 · B (4.3.9): weekly medals, once per 7 model days from the second week on (90 = bronze + silver + gold)

// ---- step 1: the run library, keyed by (ship, rung) → [{ lv, rec }]
function loadLibrary() {
  const lib = {}, files = fs.readdirSync(runsDir).filter(f => f.endsWith('.json') && libTags.some(t => f.startsWith(t + '-')));
  let n = 0, skipped = 0;
  for (const f of files) {
    let r; try { r = JSON.parse(fs.readFileSync(path.join(runsDir, f))); } catch (_) { skipped++; continue; }
    const rec = r && r.p2 && r.p2.rec;
    const lv = r && typeof r.LV === 'number' ? r.LV : /^lv\d+$/.test((r && r.profile) || '') ? +r.profile.slice(2) : null;   // lvN or a 3.5 preset
    if (!rec || (r.errors && r.errors.length) || lv == null) { skipped++; continue; }
    const ship = r.ship || rec.ship || 'vanguard', rung = (r.p3 && r.p3.rung) | 0;
    const map = r.map && r.map !== 'frontier' ? '|' + r.map : '';                    // release 3.5: the Veil's and the Last Line's runs have cells of their own
    (lib[ship + '|' + rung + map] = lib[ship + '|' + rung + map] || []).push({ lv, rec, file: f });
    n++;
  }
  return { lib, n, skipped, files: files.length };
}
// the cell: (ship, rung) at the highest library lvN <= the player's mean meta level; fallbacks: Vanguard, then the next lower rung
function pickCell(L, ship, rung, meanLv, map) {
  const M = map && map !== 'frontier' ? '|' + map : '';
  for (let r = rung; r >= 0; r--) for (const sh of [ship, 'vanguard']) {
    const all = L[sh + '|' + r + M]; if (!all) continue;
    const lvs = [...new Set(all.map(x => x.lv))].filter(v => v <= meanLv + 1e-9).sort((a, b) => b - a);
    if (lvs.length) return { ship: sh, rung: r, lv: lvs[0], runs: all.filter(x => x.lv === lvs[0]) };
  }
  const v0 = L['vanguard|0' + M] || L['vanguard|0'] || []; const lo = Math.min(...v0.map(x => x.lv));
  return { ship: 'vanguard', rung: 0, lv: lo, runs: v0.filter(x => x.lv === lo) };
}
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

// ---- step 2: one simulated player
async function simulate(page, T, X, L, seed) {
  const R = rng(seed * 7919 + 13), coinK = (r) => 1 + T.LADDER.coinStep * r;
  const SHIP_ORDER = T.SHIPS.filter(s => s.key !== 'vanguard').sort((a, b) => a.cost - b.cost).map(s => s.key);   // Reaper, Bastion, Specter, Sovereign
  const P = {
    t: 0, coins: 0, fund: 0, opt: 0, keys: 0, ref: X.REF_MIN, geSum: 0, geCoins: 0, meta: Object.fromEntries(T.META.map(d => [d.key, 0])),
    ships: ['vanguard'], abil: [], abLv: {}, hp: { w: 0, p: 0, a: 0 }, q: Object.fromEntries(T.QUESTS.map(f => [f.id, { step: 0, prog: 0 }])), qTotal: 0,
    done: {}, claimed: {}, own: new Set(), rack: 0, variants: new Set(), shopPaints: new Set(), maxWave: 0,
    ladder: {}, rung: {}, streak: {}, flown: {}, pin: null, rot: 0, day: 0, login: 0, runs: 0, clears: 0, firstClear: false,
    life: { runs: 0, clears: 0, ships: [], shipsCleared: 0, bestWave: 0, evolved: [], ladder: {} }, log: [], at: {}, lp: 0, mk: [], lp5: 0,
    maps: { frontier: { w: 0, c: 0 }, veil: { w: 0, c: 0 }, line: { w: 0, c: 0 } }, mapRuns: { frontier: 0, veil: 0, line: 0 },
    mst: { evolved: [], claimed: {}, shipKills: {}, shipRuns: {}, shipBestTime: {}, shipBestLevel: {} }, goal: { q: {}, m: {}, f: {}, map: {} }, kills: 0, shipClears: {},
  };
  const FL = X.FL, addLp = (n) => {                  // Flight Log points → the hour each mark was reached
    if (!FL) return;
    P.lp += n; let c = 0; for (let m = 0; m < FL.cost.length; m++) { c += FL.cost[m]; if (P.lp >= c && P.mk[m] == null) P.mk[m] = P.t / 3600; }
  };
  const H = () => P.t / 3600;
  const unlock = (kind, id) => { P.log.push([Math.round(H() * 1000) / 1000, kind, id]); if (P.at[kind + ':' + id] == null) P.at[kind + ':' + id] = H(); };
  const meanLv = () => T.META.reduce((a, d) => a + P.meta[d.key], 0) / T.META.length;
  const metaCost = (d) => Math.floor(d.base * Math.pow(d.step, P.meta[d.key]));
  const geCoins = (ge, min) => Math.max(min | 0, Math.round(ge * Math.max(X.GE_FLOOR, X.GE_K * P.ref) / 10) * 10);   // the game's p35Coins
  const clock = (ge, min) => { const c = geCoins(ge, min); P.geSum += ge; P.geCoins += c; return c; };
  const pool = () => { const k = new Set(); for (const sh of P.ships) for (const w of X.SHIP_WEAPONS[sh] || []) k.add(w); return k.size; };
  const kindOf = (k) => (X.KIND || {})[k] || 'w', both = () => P.abil.some(k => kindOf(k) === 'w') && P.abil.some(k => kindOf(k) === 'u');
  const equipped = () => P.hp.a ? ['w', 'u'].map(q => P.abil.find(k => kindOf(k) === q)).filter(Boolean) : P.abil.slice(0, 1);
  const abLvMean = () => { const e = equipped(); return e.length ? e.reduce((a, k) => a + (P.abLv[k] || 1), 0) / e.length : 0; };
  const snaps = {};
  const snap = (h) => { snaps[h] = { unlocks: P.log.length, feats: Object.keys(P.done).length, ships: P.ships.length, abil: P.abil.length, abLv: Math.round(abLvMean() * 10) / 10,
    hp: P.hp.w + '/' + P.hp.p + '/' + P.hp.a, meta: Math.round(meanLv() * 10) / 10, ref: P.ref, runs: P.runs, clears: P.clears }; };
  const marks = [1, 2, 5, 10, 15, 20].filter(h => h <= HOURS); let mi = 0;
  while (P.t < HOURS * 3600) {
    let gain = 0;                                    // every coin of this loop (the run plus its clocks), split at the menu
    // 1. ship and rung: a newly bought ship flies its next 3 runs, then owned ships rotate
    let ship;
    if (P.pin && P.pin.n > 0) { ship = P.pin.ship; P.pin.n--; } else { ship = P.ships[P.rot++ % P.ships.length]; }
    const lad = P.ladder[ship] || (P.ladder[ship] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    let rung = P.rung[ship] | 0;
    // 2. sample a run from the library cell and scale its coins to this player
    const mapW = [MAPW[0], P.maps.frontier.w > T.MAP_OPEN.veil ? MAPW[1] : 0, P.maps.veil.w > T.MAP_OPEN.line ? MAPW[2] : 0], mapSum = mapW[0] + mapW[1] + mapW[2];
    let map = 'frontier'; if (mapSum > mapW[0]) { let x = R() * mapSum; map = (x -= mapW[0]) < 0 ? 'frontier' : (x -= mapW[1]) < 0 ? 'veil' : 'line'; }
    const cell = pickCell(L, ship, rung, meanLv(), map), pickRun = cell.runs[Math.floor(R() * cell.runs.length)];
    const rec = JSON.parse(JSON.stringify(pickRun.rec));
    rec.ship = ship; rec.rung = rung; rec.mut = null; rec.sw = 1;
    const coins = Math.round((rec.coins | 0) * (1 + T.GREED_K * P.meta.greed) / (1 + T.GREED_K * cell.lv) * coinK(rung) / coinK(cell.rung));
    rec.coins = coins; gain += coins;
    // 3. the clock: active real seconds + 3 s per choice screen + 30 s of menus; every 90 min of play is one day (login + dailies)
    const choices = (rec.lu || []).length + (rec.luCut | 0) + (rec.cache || []).length + (rec.fork || []).length;
    P.t += (+rec.dur || 0) + CHOICE_S * choices + MENU_S;
    while (P.t >= (P.day + 1) * DAY_S) {
      P.day++;
      const lr = X.LOGIN_GE[P.login++ % 7]; gain += clock(lr.ge || 0, lr.min); if (P.login % 7 === 0) P.keys++;
      gain += clock(DAILY_GE, 0);
      if (WEEKLY_GE && P.day >= 7 && P.day % 7 === 0) { gain += clock(WEEKLY_GE, 0); addLp(FL ? FL.weekly : 0); }
    }
    { const m = P.maps[map]; m.w = Math.max(m.w, rec.ew | 0); if (rec.cleared) { m.c++; if (P.goal.map[map] == null) P.goal.map[map] = P.t / 3600; const lk = Object.keys(T.LOOKS).find(k => T.LOOKS[k] === map); if (lk && P.at['look:' + lk] == null) unlock('look', lk); } P.mapRuns[map]++; rec.mp = map === 'frontier' ? undefined : map; }
    P.runs++; P.flown[ship] = (P.flown[ship] | 0) + 1; P.maxWave = Math.max(P.maxWave, rec.ew | 0);
    // the run is logged: ref moves before anything is claimed (rlCommit → p35OnRunLogged), runs of 3+ waves
    const wp = rec.wp != null ? +rec.wp : (rec.ew | 0) - (rec.sw | 1) + 1;
    if (wp >= 3) P.ref = Math.max(X.REF_MIN, Math.min(X.REF_MAX, Math.round(0.8 * P.ref + 0.2 * coins)));
    // 4. commit through the game's real functions: lifetime fold and the Board feats
    P.kills += rec.kills | 0; if (rec.cleared) P.shipClears[ship] = (P.shipClears[ship] | 0) + 1;
    const mk = P.mst, qual = rec.q ? 1 : 0;           // the pilot's records per ship, as commitSummary keeps them
    mk.shipKills[ship] = (mk.shipKills[ship] || 0) + (rec.kills | 0); mk.shipRuns[ship] = (mk.shipRuns[ship] || 0) + qual;
    mk.shipBestTime[ship] = Math.max(mk.shipBestTime[ship] || 0, Math.floor(+rec.sim || 0)); mk.shipBestLevel[ship] = Math.max(mk.shipBestLevel[ship] || 0, rec.lvl | 0);
    const ev = await page.evaluate(({ life, rec, done, st }) => {
      const l = NOVA.p3b.lifeFold(life, rec), S = NOVA.save; st.mastery.evolved = l.evolved.slice();
      for (const k in st) S[k] = st[k];              // the page's own save stands in for the player: the game's mastery rules read it
      return { life: l, feats: NOVA.p3b.featsMet(rec, l, done), mast: NOVA.MASTERY_DEFS.filter(d => { const v = d.prog(); return v[0] >= v[1]; }).map(d => d.id) };
    }, { life: P.life, rec, done: P.done, st: { mastery: mk, ships: P.ships.slice(), ladder: Object.keys(P.ladder).reduce((o, k) => { o[k] = { c: P.ladder[k].slice(), p: [] }; return o; }, {}),
      maps: { frontier: Object.assign({ t: 0, e: 0, open: 1, nu: 0 }, P.maps.frontier), veil: Object.assign({ t: 0, e: 0, open: 1, nu: 0 }, P.maps.veil), line: Object.assign({ t: 0, e: 0, open: 1, nu: 0 }, P.maps.line) },
      unlockedWeapons: P.abil.slice(), lifeStats: { kills: P.kills, runs: P.runs, bosses: 0, coins: 0 },
      exp: { clears: P.clears, endlessBest: 0, ship: Object.keys(P.shipClears).reduce((o, k) => { o[k] = { clears: P.shipClears[k], best: 0 }; return o; }, {}) } } });
    P.life = ev.life;
    for (const id of ev.feats) { P.done[id] = P.t; P.goal.f[id] = { h: P.t / 3600, run: P.runs }; }
    for (const id of ev.mast) if (P.goal.m[id] == null) P.goal.m[id] = P.t / 3600;
    if (FL) addLp(FL.rate.wave * Math.max(0, wp) + FL.rate.boss * (rec.bosses | 0) + (rec.cleared ? FL.rate.clear : 0) + FL.rate.feat * ev.feats.length);
    // quest chains: one step per track per run (sum tracks count since the step became active; max tracks need one run); ge → coins
    const qv = { kills: rec.kills | 0, coins, bosses: rec.bosses | 0, runs: rec.q ? 1 : 0, bestTime: Math.floor(+rec.sim || 0), bestLevel: rec.lvl | 0, cleanWave: rec.clean ? rec.ew | 0 : 0 };
    for (const f of T.QUESTS) {
      if (P.qTotal < f.unlockAt) continue;
      const st = P.q[f.id], step = f.steps[st.step]; if (!step) continue;
      const v = f.waves ? (wp >= f.waves ? 1 : 0) : qv[f.stat] | 0;
      st.prog = f.agg === 'max' ? Math.max(0, v) : st.prog + v; st.runs = (st.runs | 0) + 1;
      if (st.prog >= step.target) {
        P.goal.q[f.id + ':' + st.step] = { h: P.t / 3600, runs: st.runs, over: st.prog / step.target }; st.runs = 0;
        gain += clock(step.reward, 0); st.step++; st.prog = 0; P.qTotal++;
        if (P.qTotal % T.KEY_SOURCES.questEvery === 0) P.keys++;
        if (st.step >= f.steps.length && f.weapon && !P.abil.includes(f.weapon)) { P.abil.push(f.weapon); P.abLv[f.weapon] = 1; unlock('ability', f.weapon); }
      }
    }
    // ladder: a clear (no mutator) records the rung; first clears pay keys, the first ever clear 100 ge; Threat 3 / 10 pay the ship's paint
    if (rec.cleared) {
      P.clears++;
      if (!P.firstClear) { P.firstClear = true; P.keys += T.FIRST_CLEAR.keys; gain += clock(X.FIRST_CLEAR_GE, X.FIRST_CLEAR_MIN); }
      const first = !(lad[rung] > 0); lad[rung]++;
      if (first && rung >= 1) P.keys += T.LADDER.keyFirstClear;
      if (first && T.LADDER.paintRungs.includes(rung)) unlock('paint', ship + '.r' + rung);
      P.streak[ship] = Math.max(0, P.streak[ship] | 0) + 1;
      if (P.streak[ship] >= 2 && rung < T.LADDER.MAX && lad[rung] > 0) { P.rung[ship] = rung + 1; P.streak[ship] = 0; }
    } else {
      P.streak[ship] = Math.min(0, P.streak[ship] | 0) - 1;
      if (P.streak[ship] <= -3 && rung > 0) { P.rung[ship] = rung - 1; P.streak[ship] = 0; }
    }
    // 5. the menu: claim every done feat; split the coins (ship fund / options / the rest); ships, options, then levels
    for (const id in P.done) {
      if (P.claimed[id]) continue; P.claimed[id] = 1;
      const f = T.FEATS.find(x => x.id === id), key = f.reward.kind + ':' + f.reward.id;
      if (P.own.has(key)) { P.keys++; continue; }   // a duplicate pays a key and is not an unlock
      P.own.add(key); unlock(f.reward.kind, f.reward.id);
    }
    const shipsLeft = SHIP_ORDER.some(k => !P.ships.includes(k));
    const toFund = shipsLeft ? Math.round(gain * SHIP_FUND) : 0, toOpt = Math.round(gain * (shipsLeft ? OPT_SHIPS : OPT_SHARE));
    P.fund += toFund; P.opt += toOpt; P.coins += gain - toFund - toOpt;
    for (const k of SHIP_ORDER) {                    // in price order; leftovers stay in the fund
      if (P.ships.includes(k)) continue;
      const cost = X.SHIP_PRICE[k]; if (P.fund < cost) break;
      P.fund -= cost; P.ships.push(k); P.pin = { ship: k, n: 3 }; unlock('ship', k);
    }
    if (!SHIP_ORDER.some(k => !P.ships.includes(k)) && P.fund > 0) { P.coins += P.fund; P.fund = 0; }   // every ship owned: the fund joins the wallet
    for (;;) {                                       // options: Hardpoints first (cheapest; a weapon tier waits for the pool), then the rest cheapest first
      const hpOffers = [];
      for (const t of ['p', 'w', 'a']) {
        const n = P.hp[t] + 1; if (n > X.HP_PRICE[t].length || (t === 'a' && !both())) continue;
        if (t === 'w' && pool() < 3 + n) continue;      // 4.0.2: three slots at the start
        hpOffers.push({ kind: 'hardpoint', id: t + n, t, cost: X.HP_PRICE[t][n - 1] });
      }
      let o;
      if (hpOffers.length) o = hpOffers.sort((a, b) => a.cost - b.cost)[0];
      else {
        const offers = [];
        if (P.rack < T.RACK_PRICES.length) offers.push({ kind: 'rack', id: ['reroll', 'banish', 'lock', 'skip'][P.rack], cost: T.RACK_PRICES[P.rack] });
        const v = P.abil.find(k => !P.variants.has(k) && T.VARIANTS.includes(k)); if (v) offers.push({ kind: 'variant', id: v, cost: T.VARIANT_PRICE });
        const most = Object.keys(P.flown).sort((a, b) => P.flown[b] - P.flown[a]).find(k => !P.shopPaints.has(k));
        if (most) offers.push({ kind: 'shop paint', id: most + '.shop', cost: T.PAINT_PRICE });
        o = offers.sort((a, b) => a.cost - b.cost)[0];
      }
      if (!o || P.opt < o.cost) break;
      P.opt -= o.cost; unlock(o.kind, o.id);
      if (o.kind === 'hardpoint') P.hp[o.t]++;
      else if (o.kind === 'rack') P.rack++; else if (o.kind === 'variant') P.variants.add(o.id); else P.shopPaints.add(o.id.split('.')[0]);
    }
    for (;;) {                                       // the rest: meta and equipped-ability levels, cheapest level first
      let best = null;
      for (const d of T.META) { const c = metaCost(d); if (!best || c < best.c) best = { c, meta: d.key }; }
      for (const k of equipped()) { const L = P.abLv[k] || 1; if (L >= X.ABIL_MAX) continue; const c = X.ABIL_COST[L - 1]; if (c < best.c) best = { c, ab: k }; }
      if (P.coins < best.c) break;
      P.coins -= best.c; if (best.meta) P.meta[best.meta]++; else P.abLv[best.ab] = (P.abLv[best.ab] || 1) + 1;
    }
    while (mi < marks.length && P.t >= marks[mi] * 3600) snap(marks[mi++]);
  }
  while (mi < marks.length) snap(marks[mi++]);
  const inH = P.log.filter(e => e[0] <= HOURS), times = inH.map(e => e[0] * 60);
  const gaps = []; for (let i = 1; i < times.length; i++) gaps.push(times[i] - times[i - 1]);
  const edge = times.length ? Math.max(times[0], HOURS * 60 - times[times.length - 1]) : HOURS * 60;
  const kinds = {}; for (const e of inH) kinds[e[1]] = (kinds[e[1]] | 0) + 1;
  const perHour = []; for (let h = 1; h <= HOURS; h++) perHour.push(inH.filter(e => e[0] <= h).length);
  return { seed, unlocks: inH.length, first: times.length ? times[0] : null, firstHour: inH.filter(e => e[0] <= 1).length,
           t40: P.log.length >= 40 ? P.log[39][0] : null, last: times.length ? times[times.length - 1] / 60 : null, gapIn: Math.max(0, ...gaps),
           gapMed: median(gaps), gapMax: Math.max(edge, ...gaps, 0), kinds, perHour, snaps, log: inH, at: P.at,
           feats: Object.keys(P.done).length, ships: P.ships.slice(), abil: P.abil.slice(), abLv: Object.assign({}, P.abLv), hp: Object.assign({}, P.hp),
           meta: Math.round(meanLv() * 10) / 10, runs: P.runs, clears: P.clears, ref: P.ref, geSum: P.geSum, geCoins: P.geCoins, lp: P.lp, mk: P.mk, goal: P.goal, mapRuns: P.mapRuns, maps: P.maps, flown: P.flown };
}

(async () => {
  const t0 = Date.now(), { lib, n, skipped, files } = loadLibrary();
  if (!n) { console.error('pacing: no library runs for ' + libTags.join(',') + ' in ' + runsDir + ' (run the batch commands in the header first)'); process.exit(2); }
  const cells = Object.keys(lib).map(k => k + ':' + [...new Set(lib[k].map(x => x.lv))].sort((a, b) => a - b).join('/')).sort();
  console.log(`library: ${n} runs (${skipped} skipped of ${files}) in ${Object.keys(lib).length} (ship|rung) cells: ${cells.join(' ')}`);
  const browser = await chromium.launch(), page = await browser.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + root + '/index.html'); await page.waitForTimeout(1500);
  const tierNeed = args.tierNeed != null ? +args.tierNeed : null;
  if (tierNeed != null) await page.evaluate((n) => { for (const t of NOVA.p3b.BOARD_TIERS) if (t.t > 1) t.need = n; }, tierNeed);
  const T = await page.evaluate(() => NOVA.p3b.tables());
  T.MAP_OPEN = await page.evaluate(() => (NOVA.p5 && NOVA.p5.OPEN) || { veil: 20, line: 10 });
  T.LOOKS = await page.evaluate(() => (NOVA.theme && NOVA.theme.WAY) || {});
  T.MASTERY = await page.evaluate(() => NOVA.MASTERY_DEFS.map(d => ({ id: d.id, name: d.name, desc: d.desc, reward: d.reward })));
  const X = await page.evaluate(() => {             // Phase 3.5 tables: clocks, ship prices and weapons, Hardpoints, ability levels
    const t = NOVA.p35.tables();
    return { R: t.R, GE_K: t.GE_K, GE_FLOOR: t.GE_FLOOR, REF_MIN: t.REF_MIN, REF_MAX: t.REF_MAX, LOGIN_GE: t.LOGIN_GE, FIRST_CLEAR_GE: t.FIRST_CLEAR_GE,
      FIRST_CLEAR_MIN: t.FIRST_CLEAR_MIN, SHIP_PRICE: t.SHIP_PRICE, SHIP_WEAPONS: t.SHIP_WEAPONS, HP_PRICE: t.HP_PRICE, KIND: t.KIND, ABIL_MAX: t.ABIL_MAX,
      ABIL_COST: Array.from({ length: t.ABIL_MAX - 1 }, (_, i) => t.ABIL_COST(i + 1)) };
  });
  X.FL = await page.evaluate((ge) => {               // Flight Log rates and mark costs, and the points of the weekly medals that pay `ge`
    const L = window.NOVA.p4 && NOVA.p4.log; if (!L) return null;
    const W = NOVA.p4.weekly ? NOVA.p4.weekly.MEDALS.map(m => m.ge) : []; let left = ge, pts = 0; W.forEach((g, i) => { if (left >= g) { left -= g; pts += L.RATE.medal[i] || 0; } });
    return { rate: L.RATE, cost: L.marks().map(m => m.cost), weekly: pts };
  }, WEEKLY_GE);
  for (const kv of String(args.price || '').split(',').filter(Boolean)) {   // what-if prices (12.5)
    const [k, v] = kv.split('='), list = String(v).split('/').map(Number);
    if (k === 'variant') T.VARIANT_PRICE = +v; else if (k === 'paint') T.PAINT_PRICE = +v; else if (k === 'rack') T.RACK_PRICES = list;
    else if (/^hp[pwa]$/.test(k)) X.HP_PRICE[k.charAt(2)] = list.slice(0, 2);
    else if (X.SHIP_PRICE[k] != null) { X.SHIP_PRICE[k] = +v; const s = T.SHIPS.find(x => x.key === k); if (s) s.cost = +v; }
    else if (k === 'abil') { const [b, st] = list; X.ABIL_COST = Array.from({ length: X.ABIL_MAX - 1 }, (_, i) => Math.floor(b * Math.pow(st, i) + 1e-6)); }
  }
  const what = (args.price ? ' · prices ' + args.price : '') + (tierNeed != null ? ' · tier opens at ' + tierNeed : '');
  const res = [];
  for (let i = 0; i < PLAYERS; i++) res.push(await simulate(page, T, X, lib, SEED0 + i));
  await browser.close();
  const med = (f) => median(res.map(f)), rangeOf = (f) => { const a = res.map(f); return Math.min(...a) + '-' + Math.max(...a); };
  const KINDS = ['module', 'card', 'mutator', 'paint', 'ship', 'ability', 'hardpoint', 'rack', 'variant', 'shop paint', 'look'];
  const fm = (x) => Math.round(x * 10) / 10, never = HOURS + 1;
  const at = (r, key) => r.at[key] == null ? never : r.at[key];   // hours; not within HOURS = HOURS + 1
  const hm = (v) => v >= never ? '>' + HOURS + ' h' : fm(v) + ' h';
  console.log(`\nUNLOCK PACING · ${PLAYERS} simulated new players · ${HOURS} h · ship fund ${Math.round(SHIP_FUND * 100)}%, options ${Math.round(OPT_SHIPS * 100)}% / ${Math.round(OPT_SHARE * 100)}%${what} · ${Math.round((Date.now() - t0) / 1000)} s`);
  console.log('cumulative unlocks per hour (median [min-max]):');
  console.log('  ' + Array.from({ length: HOURS }, (_, h) => `${h + 1}h ${med(r => r.perHour[h])} [${rangeOf(r => r.perHour[h])}]`).join(' · '));
  console.log('by kind at ' + HOURS + ' h (median): ' + KINDS.map(k => k + ' ' + med(r => r.kinds[k] | 0)).join(' · '));
  for (const h of Object.keys(res[0].snaps)) {
    console.log(`at ${h} h: unlocks ${med(r => r.snaps[h].unlocks)} · Board feats ${med(r => r.snaps[h].feats)}/22 · ships ${med(r => r.snaps[h].ships)} · abilities ${med(r => r.snaps[h].abil)} (equipped Lv ${med(r => r.snaps[h].abLv)}) · meta lv ${med(r => r.snaps[h].meta)} · ref ${med(r => r.snaps[h].ref)} · runs ${med(r => r.snaps[h].runs)} · clears ${med(r => r.snaps[h].clears)}`);
  }
  const SH = ['reaper', 'bastion', 'specter', 'sovereign'], HP = ['p1', 'w1', 'a1'];      // since 4.0.2 one of each
  console.log('ships (median [min-max]): ' + SH.map(k => `${k} ${hm(med(r => at(r, 'ship:' + k)))} [${rangeOf(r => fm(at(r, 'ship:' + k)))}]`).join(' · '));
  console.log('Hardpoints (median): ' + HP.map(k => `${k.toUpperCase()} ${hm(med(r => at(r, 'hardpoint:' + k)))}`).join(' · '));
  console.log('abilities (median unlock): ' + ['first', 'second', 'third'].map((w, i) => `${w} ${hm(med(r => { const t = r.log.filter(e => e[1] === 'ability'); return t[i] ? t[i][0] : never; }))}`).join(' · '));
  console.log(`time to the 40th unlock: ${fm(med(r => r.t40 == null ? 1e9 : r.t40))} h [${rangeOf(r => r.t40 == null ? '>' + HOURS : fm(r.t40))}] · last unlock within ${HOURS} h at ${fm(med(r => r.last || 0))} h · longest gap between two unlocks ${fm(med(r => r.gapIn))} min (the longest gap below also counts the stretch after the last unlock)`);
  console.log(`gaps: first unlock ${fm(med(r => r.first == null ? 1e9 : r.first))} min · median gap ${fm(med(r => r.gapMed))} min [${rangeOf(r => fm(r.gapMed))}] · longest gap ${fm(med(r => r.gapMax))} min [${rangeOf(r => fm(r.gapMax))}]`);
  const perGe = med(r => r.geSum ? r.geCoins / r.geSum : 0);
  console.log(`R check: the clocks paid ${Math.round(med(r => r.geCoins))} coins for ${Math.round(med(r => r.geSum))} ge over ${HOURS} h (median) = ${fm(perGe)} coins per ge; R = ${X.R}`);
  const mkAt = (r, n) => r.mk && r.mk[n - 1] != null ? r.mk[n - 1] : never, marksBy = (r, h) => (r.mk || []).filter(t => t != null && t <= h).length;
  if (X.FL) console.log('Flight Log marks (median [min-max]): ' + [1, 6, 12, 18, 24].map(n => `mark ${n} ${hm(med(r => mkAt(r, n)))} [${rangeOf(r => fm(mkAt(r, n)))}]`).join(' · ')
    + ` · marks at 5 h ${med(r => marksBy(r, 5))} [${rangeOf(r => marksBy(r, 5))}] · points a hour ${Math.round(med(r => r.lp) / HOURS)}`);
  const shopKinds = ['rack', 'variant', 'shop paint'];
  const lvAt = (h) => res[0].snaps[h] ? med(r => r.snaps[h].abLv) : null;
  const HP_BAND = { p1: 4, w1: 6, a1: 5 };
  const all5 = res.filter(r => SH.every(k => at(r, 'ship:' + k) <= 13)).length;
  const checks = [
    ['counted unlocks at ' + HOURS + ' h', med(r => r.unlocks), (v) => v >= 45 && v <= 56, '45-56'],   // 2026-12-20 (spec 18.4): the content's band (was 40-52)
    ['first unlock (min)', fm(med(r => r.first == null ? 1e9 : r.first)), (v) => v <= 30, '<= 30'],
    ['unlocks in the first hour', med(r => r.firstHour), (v) => v >= 2, '>= 2'],
    ['median gap (min)', fm(med(r => r.gapMed)), (v) => v <= 40, '<= 40'],
    ['longest gap (min)', fm(med(r => r.gapMax)), (v) => v <= 150, '<= 150'],
    ['Board feats done at ' + HOURS + ' h', med(r => r.feats), (v) => v >= 15 && v <= 21, '15-21'],   // 2026-12-20 (spec 18.4): the content's band (was 12-19)
    ['kinds reached (module, card, mutator, paint, ship, ability, hardpoint, shop option)', med(r => ['module', 'card', 'mutator', 'paint', 'ship', 'ability', 'hardpoint'].filter(k => r.kinds[k] > 0).length + (shopKinds.some(k => r.kinds[k] > 0) ? 1 : 0)), (v) => v >= 8, '8 of 8'],
    ['Reaper (h)', fm(med(r => at(r, 'ship:reaper'))), (v) => v <= 2, '<= 2'],
    ['Bastion (h)', fm(med(r => at(r, 'ship:bastion'))), (v) => v <= 3.5, '<= 3.5'],
    ['Specter (h)', fm(med(r => at(r, 'ship:specter'))), (v) => v >= 3 && v <= 7, '3-7'],   // until 3.5: 4-7. Since 4.0 small accounts win more, earn more and get there after 3.4 to 3.6 h; the price stayed
    ['Sovereign (h)', fm(med(r => at(r, 'ship:sovereign'))), (v) => v >= 8 && v <= 13, '8-13'],
    ['players with all 5 ships by 13 h', all5 + '/' + PLAYERS, () => all5 >= Math.ceil(PLAYERS * 0.8), '>= 8 of 10'],
  ].concat(HP.map(k => ['Hardpoint ' + k.toUpperCase() + ' (h)', fm(med(r => at(r, 'hardpoint:' + k))), (v) => v <= HP_BAND[k], '<= ' + HP_BAND[k]]))
   .concat(lvAt(10) != null ? [['equipped ability level at 10 h (median)', lvAt(10), (v) => v >= 4, '>= 4']] : [])
   .concat(lvAt(20) != null ? [['equipped ability level at 20 h (median)', lvAt(20), (v) => v >= 7, '>= 7']] : [])
   .concat(X.FL ? [
      ['Flight Log mark 1 (min, 4.5)', fm(med(r => mkAt(r, 1)) * 60), (v) => v <= 30, '<= 30'],
      ['Flight Log marks at 5 h (4.5)', med(r => marksBy(r, 5)), (v) => v >= 8 && v <= 12, '8-12'],
      ['Flight Log mark 24 (h, 4.5)', fm(med(r => mkAt(r, 24))), (v) => v >= 16 && v <= 24, '16-24'] ] : [])
   .concat([['R check: coins per ge over ' + HOURS + ' h (R = ' + X.R + ')', fm(perGe), (v) => X.R >= v, '<= R']]);
  console.log('\n12.4 unlock pacing (median of ' + PLAYERS + ' players):');
  let pass = true;
  for (const [name, v, ok, band] of checks) { const p = ok(v); pass = pass && p; console.log(`  ${p ? 'PASS' : 'FAIL'}  ${name}: ${v}  (band ${band})`); }
  console.log('limits: the bot never skips and seldom rerolls; library runs stand in for ships / rungs they lack (Vanguard, then a lower rung);');
  console.log('        players shop by a fixed rule (ship fund, Hardpoints first among options, then the cheapest; meta and equipped');
  console.log('        abilities cheapest level first); the clock adds 3 s per choice screen and 30 s of menus per run; mastery is');
  console.log('        not counted, and no ad pays coins (2026-12-18). Playtester unlockLog exports replace this model once 5+ exist.');
  if (args.goals) {
    const nv = HOURS + 1, hr = (v) => v >= nv ? '>' + HOURS + ' h' : v < 1 ? Math.round(v * 60) + ' min' : fm(v) + ' h', n = (f) => res.filter(f).length;
    console.log('\nGOALS · when each is reached (median of ' + PLAYERS + ' players; "in one run" = share of players who needed a single run once the step was open)');
    if (MAPW[1] || MAPW[2]) console.log('  maps ' + MAPW.join('/') + ': runs ' + ['frontier', 'veil', 'line'].map(m => m + ' ' + med(r => r.mapRuns[m])).join(' · ') + ' · first clear '
      + ['frontier', 'veil', 'line'].map(m => m + ' ' + hr(med(r => r.goal.map[m] == null ? nv : r.goal.map[m])) + ' (' + n(r => r.goal.map[m] != null) + '/' + PLAYERS + ')').join(' · '));
    for (const f of T.QUESTS) {
      const steps = f.steps.map((s, i) => { const g = res.map(r => r.goal.q[f.id + ':' + i]).filter(Boolean); return { t: s.target, n: g.length, h: med(r => r.goal.q[f.id + ':' + i] ? r.goal.q[f.id + ':' + i].h : nv), runs: g.length ? median(g.map(x => x.runs)) : null, one: g.length ? g.filter(x => x.runs === 1).length / g.length : 0 }; });
      console.log(`  ${f.id.padEnd(9)} ${steps.length} steps · open after ${f.unlockAt} · last step (${f.weapon}) at ${hr(steps[steps.length - 1].h)} (${steps[steps.length - 1].n}/${PLAYERS}) · steps done in one run: ${Math.round(steps.filter(s => s.n).reduce((a, s) => a + s.one, 0) / Math.max(1, steps.filter(s => s.n).length) * 100)}%`);
      console.log('            ' + steps.map(s => `${s.t}: ${s.n ? hr(s.h) + ' ' + s.runs + 'r' : 'never'}`).join(' · '));
    }
    console.log('  mastery: ' + T.MASTERY.map(d => `${d.id} ${hr(med(r => r.goal.m[d.id] == null ? nv : r.goal.m[d.id]))} (${n(r => r.goal.m[d.id] != null)}/${PLAYERS})`).join(' · '));
    console.log('  Board:   ' + T.FEATS.map(f => `${f.id} ${hr(med(r => r.goal.f[f.id] ? r.goal.f[f.id].h : nv))} (${n(r => !!r.goal.f[f.id])}/${PLAYERS})`).join(' · '));
  }
  if (errors.length) console.log('page errors: ' + errors.slice(0, 5).join(' | '));
  const out = path.join(runsDir, `pacing-${tag}.json`);
  fs.writeFileSync(out, JSON.stringify({ lib: libTags, players: PLAYERS, hours: HOURS, shipFund: SHIP_FUND, optShips: OPT_SHIPS, optShare: OPT_SHARE, price: args.price || null, tierNeed, pass,
    checks: checks.map(c => ({ name: c[0], value: c[1], band: c[3], pass: c[2](c[1]) })), results: res }, null, 1));
  console.log(`${pass ? 'PACING PASS' : 'PACING FAIL'} → ${path.relative(process.cwd(), out)}`);
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
