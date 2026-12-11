// Unlock pacing (Phase 3 spec 8.3 / exit test 9.4): when does a NEW player unlock each item over the first 20 hours?
//   node tools/bot/pacing.js [--lib pace,pacer] [--players 10] [--hours 20] [--seed0 1] [--options 0.30] [--tag pace] [--root DIR]
//     tuning what-ifs (9.4 allows Board data and option prices only): [--price variant=15000,paint=9000,rack=5200/10000/16000/26000]
//     [--tierNeed 4] (feats needed to open the next Board tier, patched into the live page)
// Step 1 (the run library) is real bot runs of the real game, run-log v3 records in p2.rec (about 160 runs, ~15 min at CONC=4):
//   node tools/bot/batch.js pace  lv0,lv3,lv6,lv10    1,2,3,4 40 --ships vanguard,reaper,bastion --pool starter
//   node tools/bot/batch.js pace  lv15,lv20,lv25,lv30 1,2,3,4 40 --ships vanguard,reaper,bastion,specter,sovereign --pool all
//   node tools/bot/batch.js pacer lv15,lv25           1,2     40 --ships vanguard,bastion --rungs 1,2,3,4 --pool all
// Step 2 simulates players from a new save, one library run per loop. The game's own rules decide every unlock: the Board feats
// through NOVA.p3b.lifeFold / featsMet in a live page of the real game, prices and quest steps through NOVA.p3b.tables().
// Writes tools/bot/runs/pacing-<tag>.json and prints the report plus the 9.4 PASS / FAIL lines.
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
const libTags = String(args.lib || 'pace,pacer').split(',').filter(Boolean);
const PLAYERS = +(args.players || 10), HOURS = +(args.hours || 20), SEED0 = +(args.seed0 || 1);
const OPT_SHARE = args.options != null ? +args.options : 0.30;     // share of each run's coins kept for options (Rack, variants, paints, skip)
const tag = args.tag || libTags[0];
const DAY_S = 90 * 60, MENU_S = 30, CHOICE_S = 3, DAILY_GEMS = 22;

// ---- step 1: the run library, keyed by (ship, rung) → [{ lv, rec }]
function loadLibrary() {
  const lib = {}, files = fs.readdirSync(runsDir).filter(f => f.endsWith('.json') && libTags.some(t => f.startsWith(t + '-')));
  let n = 0, skipped = 0;
  for (const f of files) {
    let r; try { r = JSON.parse(fs.readFileSync(path.join(runsDir, f))); } catch (_) { skipped++; continue; }
    const rec = r && r.p2 && r.p2.rec;
    if (!rec || (r.errors && r.errors.length) || !/^lv\d+$/.test(r.profile || '')) { skipped++; continue; }
    const lv = +r.profile.slice(2), ship = r.ship || rec.ship || 'vanguard', rung = (r.p3 && r.p3.rung) | 0;
    (lib[ship + '|' + rung] = lib[ship + '|' + rung] || []).push({ lv, rec, file: f });
    n++;
  }
  return { lib, n, skipped, files: files.length };
}
// the cell: (ship, rung) at the highest library lvN <= the player's mean meta level; fallbacks: Vanguard, then the next lower rung
function pickCell(L, ship, rung, meanLv) {
  for (let r = rung; r >= 0; r--) for (const sh of [ship, 'vanguard']) {
    const all = L[sh + '|' + r]; if (!all) continue;
    const lvs = [...new Set(all.map(x => x.lv))].filter(v => v <= meanLv + 1e-9).sort((a, b) => b - a);
    if (lvs.length) return { ship: sh, rung: r, lv: lvs[0], runs: all.filter(x => x.lv === lvs[0]) };
  }
  const v0 = L['vanguard|0'] || []; const lo = Math.min(...v0.map(x => x.lv));
  return { ship: 'vanguard', rung: 0, lv: lo, runs: v0.filter(x => x.lv === lo) };
}
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

// ---- step 2: one simulated player
async function simulate(page, T, L, seed) {
  const R = rng(seed * 7919 + 13), coinK = (r) => 1 + T.LADDER.coinStep * r;
  const P = {
    t: 0, coins: 0, opt: 0, gems: 25, keys: 0, meta: Object.fromEntries(T.META.map(d => [d.key, 0])),
    ships: ['vanguard'], ult: [], q: Object.fromEntries(T.QUESTS.map(f => [f.id, { step: 0, prog: 0 }])), qTotal: 0,
    done: {}, claimed: {}, own: new Set(), rack: 0, variants: new Set(), shopPaints: new Set(), skipMax: 1, maxWave: 0,
    ladder: {}, rung: {}, streak: {}, flown: {}, pin: null, rot: 0, day: 0, login: 0, runs: 0, clears: 0, firstClear: false,
    life: { runs: 0, clears: 0, ships: [], shipsCleared: 0, bestWave: 0, evolved: [], ladder: {} }, log: [],
  };
  const H = () => P.t / 3600;
  const unlock = (kind, id) => { P.log.push([Math.round(H() * 1000) / 1000, kind, id]); };
  const meanLv = () => T.META.reduce((a, d) => a + P.meta[d.key], 0) / T.META.length;
  const metaCost = (d) => Math.floor(d.base * Math.pow(d.step, P.meta[d.key]));
  const snaps = {};
  const snap = (h) => { snaps[h] = { unlocks: P.log.length, feats: Object.keys(P.done).length, ships: P.ships.length, ult: P.ult.length, meta: Math.round(meanLv() * 10) / 10, runs: P.runs, clears: P.clears }; };
  const marks = [1, 2, 5, 10, 15, 20].filter(h => h <= HOURS); let mi = 0;
  while (P.t < HOURS * 3600) {
    // 1. ship and rung: a newly bought ship flies its next 3 runs, then owned ships rotate
    let ship;
    if (P.pin && P.pin.n > 0) { ship = P.pin.ship; P.pin.n--; } else { ship = P.ships[P.rot++ % P.ships.length]; }
    const lad = P.ladder[ship] || (P.ladder[ship] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    let rung = P.rung[ship] | 0;
    // 2. sample a run from the library cell and scale its coins to this player
    const cell = pickCell(L, ship, rung, meanLv()), pickRun = cell.runs[Math.floor(R() * cell.runs.length)];
    const rec = JSON.parse(JSON.stringify(pickRun.rec));
    rec.ship = ship; rec.rung = rung; rec.mut = null; rec.sw = 1;
    const coins = Math.round((rec.coins | 0) * (1 + T.GREED_K * P.meta.greed) / (1 + T.GREED_K * cell.lv) * coinK(rung) / coinK(cell.rung));
    rec.coins = coins;
    // 3. the clock: active real seconds + 3 s per choice screen + 30 s of menus; every 90 min of play is one day
    const choices = (rec.lu || []).length + (rec.luCut | 0) + (rec.cache || []).length + (rec.fork || []).length;
    P.t += (+rec.dur || 0) + CHOICE_S * choices + MENU_S;
    while (P.t >= (P.day + 1) * DAY_S) {
      P.day++;
      const lr = T.LOGIN_REWARDS[P.login++ % 7]; P.coins += lr.coins || 0; P.gems += lr.gems || 0; if (P.login % 7 === 0) P.keys++;
      P.gems += DAILY_GEMS;
    }
    P.runs++; P.flown[ship] = (P.flown[ship] | 0) + 1; P.maxWave = Math.max(P.maxWave, rec.ew | 0);
    // 4. commit through the game's real functions: lifetime fold and the Board feats
    const ev = await page.evaluate(({ life, rec, done }) => { const l = NOVA.p3b.lifeFold(life, rec); return { life: l, feats: NOVA.p3b.featsMet(rec, l, done) }; },
      { life: P.life, rec, done: P.done });
    P.life = ev.life;
    for (const id of ev.feats) P.done[id] = P.t;
    // quest chains: one step per track per run (sum tracks count since the step became active; max tracks need one run)
    const qv = { kills: rec.kills | 0, coins, bosses: rec.bosses | 0, runs: rec.q ? 1 : 0, bestTime: Math.floor(+rec.sim || 0), bestLevel: rec.lvl | 0, cleanWave: rec.clean ? rec.ew | 0 : 0 };
    for (const f of T.QUESTS) {
      if (P.qTotal < f.unlockAt) continue;
      const st = P.q[f.id], step = f.steps[st.step]; if (!step) continue;
      const v = qv[f.stat] | 0;
      st.prog = f.agg === 'max' ? Math.max(0, v) : st.prog + v;
      if (st.prog >= step.target) {
        P.gems += step.reward; st.step++; st.prog = 0; P.qTotal++;
        if (P.qTotal % T.KEY_SOURCES.questEvery === 0) P.keys++;
        if (st.step >= f.steps.length && f.weapon && !P.ult.includes(f.weapon)) { P.ult.push(f.weapon); unlock('ultimate', f.weapon); }
      }
    }
    // ladder: a clear (no mutator) records the rung; first clears pay a key, and Threat 3 / 10 pay the ship's paint
    if (rec.cleared) {
      P.clears++;
      if (!P.firstClear) { P.firstClear = true; P.keys += T.FIRST_CLEAR.keys; P.gems += T.FIRST_CLEAR.gems; }
      const first = !(lad[rung] > 0); lad[rung]++;
      if (first && rung >= 1) P.keys += T.LADDER.keyFirstClear;
      if (first && T.LADDER.paintRungs.includes(rung)) unlock('paint', ship + '.r' + rung);
      P.streak[ship] = Math.max(0, P.streak[ship] | 0) + 1;
      if (P.streak[ship] >= 2 && rung < T.LADDER.MAX && lad[rung] > 0) { P.rung[ship] = rung + 1; P.streak[ship] = 0; }
    } else {
      P.streak[ship] = Math.min(0, P.streak[ship] | 0) - 1;
      if (P.streak[ship] <= -3 && rung > 0) { P.rung[ship] = rung - 1; P.streak[ship] = 0; }
    }
    // 5. the menu: claim every done feat, buy ships, then options (30% wallet), then meta (cheapest level first)
    for (const id in P.done) {
      if (P.claimed[id]) continue; P.claimed[id] = 1;
      const f = T.FEATS.find(x => x.id === id), key = f.reward.kind + ':' + f.reward.id;
      if (P.own.has(key)) { P.keys++; continue; }   // a duplicate pays a key and is not an unlock
      P.own.add(key); unlock(f.reward.kind, f.reward.id);
    }
    P.opt += Math.round(coins * OPT_SHARE); P.coins += coins - Math.round(coins * OPT_SHARE);
    for (const k of ['reaper', 'bastion']) {
      const s = T.SHIPS.find(x => x.key === k);
      if (!P.ships.includes(k) && P.coins >= s.cost) { P.coins -= s.cost; P.ships.push(k); P.pin = { ship: k, n: 3 }; unlock('ship', k); }
      if (!P.ships.includes(k)) break;              // in order: Reaper, then Bastion
    }
    for (const k of ['specter', 'sovereign']) {
      const s = T.SHIPS.find(x => x.key === k);
      if (!P.ships.includes(k) && P.gems >= s.cost) { P.gems -= s.cost; P.ships.push(k); P.pin = { ship: k, n: 3 }; unlock('ship', k); }
      if (!P.ships.includes(k)) break;
    }
    for (;;) {                                       // options: the cheapest available among skip tier, Rack slot, variant, shop paint
      const offers = [];
      const nextSkip = T.SKIP.find(s => s.w > P.skipMax); if (nextSkip && P.maxWave >= nextSkip.w) offers.push({ kind: 'skip', id: 'w' + nextSkip.w, cost: nextSkip.cost });
      if (P.rack < T.RACK_PRICES.length) offers.push({ kind: 'rack', id: ['reroll', 'banish', 'lock', 'skip'][P.rack], cost: T.RACK_PRICES[P.rack] });
      const v = P.ult.find(k => !P.variants.has(k)); if (v) offers.push({ kind: 'variant', id: v, cost: T.VARIANT_PRICE });
      const most = Object.keys(P.flown).sort((a, b) => P.flown[b] - P.flown[a]).find(k => !P.shopPaints.has(k));
      if (most) offers.push({ kind: 'shop paint', id: most + '.shop', cost: T.PAINT_PRICE });
      offers.sort((a, b) => a.cost - b.cost);
      const o = offers[0]; if (!o || P.opt < o.cost) break;
      P.opt -= o.cost; unlock(o.kind, o.id);
      if (o.kind === 'skip') P.skipMax = +o.id.slice(1); else if (o.kind === 'rack') P.rack++; else if (o.kind === 'variant') P.variants.add(o.id); else P.shopPaints.add(o.id.split('.')[0]);
    }
    for (;;) { let best = null; for (const d of T.META) if (!best || metaCost(d) < metaCost(best)) best = d; if (P.coins < metaCost(best)) break; P.coins -= metaCost(best); P.meta[best.key]++; }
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
           gapMed: median(gaps), gapMax: Math.max(edge, ...gaps, 0), kinds, perHour, snaps, log: inH,
           feats: Object.keys(P.done).length, ships: P.ships.slice(), ult: P.ult.slice(), meta: Math.round(meanLv() * 10) / 10, runs: P.runs, clears: P.clears };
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
  for (const kv of String(args.price || '').split(',').filter(Boolean)) {   // what-if option prices
    const [k, v] = kv.split('=');
    if (k === 'variant') T.VARIANT_PRICE = +v; else if (k === 'paint') T.PAINT_PRICE = +v; else if (k === 'rack') T.RACK_PRICES = v.split('/').map(Number);
  }
  const what = (args.price ? ' · prices ' + args.price : '') + (tierNeed != null ? ' · tier opens at ' + tierNeed : '');
  const res = [];
  for (let i = 0; i < PLAYERS; i++) res.push(await simulate(page, T, lib, SEED0 + i));
  await browser.close();
  const med = (f) => median(res.map(f)), rangeOf = (f) => { const a = res.map(f); return Math.min(...a) + '-' + Math.max(...a); };
  const KINDS = ['module', 'card', 'mutator', 'paint', 'ship', 'ultimate', 'rack', 'variant', 'shop paint', 'skip'];
  const fm = (x) => Math.round(x * 10) / 10;
  console.log(`\nUNLOCK PACING · ${PLAYERS} simulated new players · ${HOURS} h · options share ${Math.round(OPT_SHARE * 100)}%${what} · ${Math.round((Date.now() - t0) / 1000)} s`);
  console.log('cumulative unlocks per hour (median [min-max]):');
  console.log('  ' + Array.from({ length: HOURS }, (_, h) => `${h + 1}h ${med(r => r.perHour[h])} [${rangeOf(r => r.perHour[h])}]`).join(' · '));
  console.log('by kind at ' + HOURS + ' h (median): ' + KINDS.map(k => k + ' ' + med(r => r.kinds[k] | 0)).join(' · '));
  for (const h of Object.keys(res[0].snaps)) {
    console.log(`at ${h} h: unlocks ${med(r => r.snaps[h].unlocks)} · Board feats ${med(r => r.snaps[h].feats)}/22 · ships ${med(r => r.snaps[h].ships)} · ultimates ${med(r => r.snaps[h].ult)} · meta lv ${med(r => r.snaps[h].meta)} · runs ${med(r => r.snaps[h].runs)} · clears ${med(r => r.snaps[h].clears)}`);
  }
  console.log(`time to the 40th unlock: ${fm(med(r => r.t40 == null ? 1e9 : r.t40))} h [${rangeOf(r => r.t40 == null ? '>' + HOURS : fm(r.t40))}] · last unlock within ${HOURS} h at ${fm(med(r => r.last || 0))} h · longest gap between two unlocks ${fm(med(r => r.gapIn))} min (the longest gap below also counts the stretch after the last unlock)`);
  console.log(`gaps: first unlock ${fm(med(r => r.first == null ? 1e9 : r.first))} min · median gap ${fm(med(r => r.gapMed))} min [${rangeOf(r => fm(r.gapMed))}] · longest gap ${fm(med(r => r.gapMax))} min [${rangeOf(r => fm(r.gapMax))}]`);
  const shopKinds = ['rack', 'variant', 'shop paint', 'skip'];
  const checks = [
    ['counted unlocks at ' + HOURS + ' h', med(r => r.unlocks), (v) => v >= 34 && v <= 46, '34-46'],
    ['first unlock (min)', fm(med(r => r.first == null ? 1e9 : r.first)), (v) => v <= 30, '<= 30'],
    ['unlocks in the first hour', med(r => r.firstHour), (v) => v >= 2, '>= 2'],
    ['median gap (min)', fm(med(r => r.gapMed)), (v) => v <= 40, '<= 40'],
    ['longest gap (min)', fm(med(r => r.gapMax)), (v) => v <= 150, '<= 150'],
    ['Board feats done at ' + HOURS + ' h', med(r => r.feats), (v) => v >= 12 && v <= 19, '12-19'],
    ['kinds reached (module, card, mutator, paint, ship, ultimate, shop option)', med(r => ['module', 'card', 'mutator', 'paint', 'ship', 'ultimate'].filter(k => r.kinds[k] > 0).length + (shopKinds.some(k => r.kinds[k] > 0) ? 1 : 0)), (v) => v >= 7, '7 of 7'],
  ];
  console.log('\n9.4 unlock pacing (median of ' + PLAYERS + ' players):');
  let pass = true;
  for (const [name, v, ok, band] of checks) { const p = ok(v); pass = pass && p; console.log(`  ${p ? 'PASS' : 'FAIL'}  ${name}: ${v}  (band ${band})`); }
  console.log('limits: the bot never skips and seldom rerolls; library runs stand in for ships / rungs they lack (Vanguard, then a lower rung);');
  console.log('        players shop by a fixed rule (30% of coins for options, the cheapest first; ships first; meta cheapest-level first);');
  console.log('        the clock adds 3 s per choice screen and 30 s of menus per run. Playtester unlockLog exports replace this model once 5+ exist.');
  if (errors.length) console.log('page errors: ' + errors.slice(0, 5).join(' | '));
  const out = path.join(runsDir, `pacing-${tag}.json`);
  fs.writeFileSync(out, JSON.stringify({ lib: libTags, players: PLAYERS, hours: HOURS, optShare: OPT_SHARE, price: args.price || null, tierNeed, pass, checks: checks.map(c => ({ name: c[0], value: c[1], band: c[3], pass: c[2](c[1]) })),
    results: res }, null, 1));
  console.log(`${pass ? 'PACING PASS' : 'PACING FAIL'} → ${path.relative(process.cwd(), out)}`);
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
