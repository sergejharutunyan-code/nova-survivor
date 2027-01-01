// Release 4.0.2: the rules of the owner's request of 1 January 2027.  node tools/bot/rules.js [--root DIR] [--file nova-survivor.html] [--only banish,lives,slots,clean,recipes]
// banish   it throws the card out and ends that level-up: no pick, no new card, nothing for it; the next level-up follows, and the card never comes back in this run
// lives    the passive Revive: a lethal hit leaves half the hull and two safe seconds, twice at most; the hearts on the hull bar tell how many are left
// slots    three weapons and three passives, a fourth of each for coins, never more: with the switch, on ★ PURE, in the weekly run, for the Reaper, with the two modules
// clean    what makes a run clean, and that the Loadout says so for every way the switches can stand
// recipes  the Orbs evolve with Thrusters, the Nova with the Targeting Array; the two passives that helped one weapon alone are gone
// Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + path.join(path.resolve(args.root || path.join(__dirname, '..', '..')), args.file || 'index.html'), KEY = 'nova_survivor_save_v2', J = JSON.stringify;
const D = new Date(), TODAY = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0'), ALL = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'];
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 400, muted: 1, ships: ALL, ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, skipV: 3, viewHint: 1, fs: { boss: 1, death: 1, hint: 1, dot: 0 }, unlocks: { look: [] },
  guide: { n40: 1, seen: Object.fromEntries(['hangar', 'upgrades', 'loadout', 'missions', 'board', 'weekly', 'store', 'threat', 'maps', 'log', 'combos', 'levelup', 'fork', 'cache'].map(k => [k, 1])) }, lifeStats: { runs: 9, kills: 900, bosses: 9, bestWave: 30 }, maps: { frontier: { w: 30, c: 0, t: 0, open: 1 } } };
const mk = (o, hp) => Object.assign(JSON.parse(J(SAVE)), { p35: { v: 1, k2: 1, s4: 1, n35: { shown: 1 }, ref: 400, pool: [], hp: Object.assign({ w: 0, p: 0, a: 0 }, hp), abil: { lv: {}, eq: [] } } }, o), bad = [], fail = (m) => bad.push(m);
let browser;
async function open(save) {
  const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }), p = await cx.newPage(); p.on('pageerror', e => fail('page error: ' + e.message)); p.on('console', m => { if (m.type() === 'error') fail('console: ' + m.text()); });
  await p.addInitScript(([s, k]) => { try { localStorage.clear(); localStorage.setItem(k, s); window.requestAnimationFrame = () => 0; } catch (_) {} }, [J(save), KEY]);      // the game stands still unless a test steps it
  await p.goto(url); await p.waitForFunction(() => window.NOVA && NOVA.p35b && NOVA.p4, null, { timeout: 20000 }); await p.waitForTimeout(150); p.done = () => cx.close();
  await p.evaluate(() => { window.R = {
    fly() { document.getElementById('playBtn').click(); const G = NOVA.G; G.waveT = 30; return G.player; }, deal(n) { NOVA.G.pendingLevels = n + 1; NOVA.applyCard({ kind: 'coins' }); }, id: (c) => c.kind + '.' + (c.key || ''),
    build: () => { const P = NOVA.G.player; return JSON.stringify([P.weapons.map(w => w.key + w.level), P.statLvl, Math.round(P.hp), P.maxHp, Math.round(NOVA.G.runCoins), P.mods]); },
    hands(n) { const S = new Set(); for (let i = 0; i < n; i++) for (const c of NOVA.rollCards()) S.add(R.id(c)); return S; },      // the ids that turn up in n hands
    hearts: () => document.querySelectorAll('#hpLives svg').length, toast: () => document.getElementById('toast').textContent.trim() }; });
  return p;
}
const T = {};

T.banish = async () => {
  const p = await open(mk({}, { w: 1, p: 1 })), r = await p.evaluate(() => { const out = [], G = NOVA.G, P = R.fly(), yes = (w, ok) => { if (!ok) out.push(w); }, $ = (x) => document.getElementById(x);
    NOVA.p2.grantCharges({ banish: 2 }); const had = G.charges.banish; R.deal(2); yes('two level-ups were not dealt: ' + G.state + G.pendingLevels, G.state === 'levelup' && G.pendingLevels === 2);
    const was = R.build(); $('banishBtn').click(); yes('the hint: ' + $('luHint').textContent, /throw out of this run\. You pick none this time\./.test($('luHint').textContent)); yes('pressing the button alone costs a charge', G.charges.banish === had);
    const a = R.id(G.pendingCards[0]); document.querySelectorAll('#cards .card')[0].click(); yes('the charge: ' + G.charges.banish, G.charges.banish === had - 1); yes('the first Banish: ' + G.state + ', ' + G.pendingLevels + ' left', G.state === 'levelup' && G.pendingLevels === 1); yes('it gave something: ' + was + ' → ' + R.build(), R.build() === was); yes('the message: ' + R.toast(), /out of this run|no more levels in this run/.test(R.toast()));
    yes('the same card again at once', !G.pendingCards.some(c => R.id(c) === a)); $('banishBtn').click(); const b = R.id(G.pendingCards[1]); document.querySelectorAll('#cards .card')[1].click();
    yes('the last Banish does not end the choice: ' + G.state + ', ' + G.pendingLevels, G.state === 'play' && G.pendingLevels === 0 && $('levelup').classList.contains('hidden')); yes('it gave something: ' + was + ' → ' + R.build(), R.build() === was);
    const S = R.hands(400); yes('a banished card came back: ' + [a, b].filter(k => S.has(k)), !S.has(a) && !S.has(b)); yes('only ' + S.size + ' other cards', S.size > 8);
    R.deal(1); const c0 = G.charges.banish; $('banishBtn').click(); if (G.state === 'levelup') { const q = R.build(); document.querySelector('#cards .card').click(); yes('with no charge left a tap takes the card', c0 === 0 && R.build() !== q || c0 > 0); }
    // a card that was locked: the lock comes back
    G.state = 'play'; G.pendingLevels = 0; $('levelup').classList.add('hidden'); NOVA.p2.grantCharges({ banish: 1, lock: 1 }); R.deal(1); const l0 = G.charges.lock; $('lockBtn').click(); document.querySelectorAll('#cards .card')[0].click(); yes('the lock was not set', G.charges.lock === l0 - 1); const ok = NOVA.p2.banish(0); yes('the lock of a banished card is lost: ' + [ok, l0, G.charges.lock], ok === true && G.charges.lock === l0);
    // the choice of a form is no level-up to skip
    G.state = 'play'; G.pendingLevels = 0; $('levelup').classList.add('hidden'); NOVA.p2.grantCharges({ banish: 1 }); P.weapons = [{ key: 'blaster', level: 3, _cd: 0 }]; G.pendingLevels = 1; NOVA.applyCard({ kind: 'wlvl', key: 'blaster' }); const f0 = G.charges.banish; yes('no choice of a form: ' + G.pickMode, G.pickMode === 'fork' || NOVA.p2.state().mode === 'fork'); yes('a form can be banished', NOVA.p2.banish(0) === false && G.charges.banish === f0);
    return { out, a, b, used: 4 }; });      // two, one with the last charge, and the one that was locked
  // and in the log of the run the choice counts as a Banish, not as a card
  const log = await p.evaluate(() => { const G = NOVA.G; document.querySelector('#cards .card').click(); G.state = 'play'; G.player.invuln = 0; for (let i = 0; i < 9 && G.state !== 'gameover'; i++) { G.player.invuln = 0; G.player.phoenixUsed = true; NOVA.hurtPlayer(1e9); } document.getElementById('claimBtn').click(); const L = NOVA.runLog().slice(-1)[0]; return { lu: L.lu.map(x => x[2]), b: L.ch.b, ban: L.ban }; });
  if (log.lu.filter(x => x === 'ban').length !== r.used || log.b !== r.used || (log.ban || []).length !== r.used) fail('the log of the run: ' + J(log)); r.out.forEach(fail); await p.done(); return r.a + ' and ' + r.b + ' out of 400 hands';
};

T.lives = async () => {
  const p = await open(mk({}, { w: 1, p: 1 })), r = await p.evaluate(() => { const out = [], G = NOVA.G, P = R.fly(), yes = (w, ok) => { if (!ok) out.push(w); }, take = (k) => { G.state = 'play'; G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: k }); }, hud = () => { G.hudT = 0; NOVA.step(1 / 60, 1); return R.hearts(); };
    yes('hearts at the start: ' + hud(), hud() === 0); take('life'); yes('one level, hearts: ' + hud(), hud() === 1); take('life'); yes('two levels, hearts: ' + hud(), hud() === 2); yes('a third level is dealt', !R.hands(300).has('stat.life'));
    const said = []; for (const left of [1, 0]) { P.hp = P.maxHp; P.invuln = 0; P.shield = 0; G.ebullets.length = 0; NOVA.hurtPlayer(1e9); said.push(R.toast()); yes('the hull after life ' + (2 - left) + ': ' + P.hp + ' of ' + P.maxHp, G.state === 'play' && Math.abs(P.hp - P.maxHp / 2) < 1e-6); yes('safe for ' + P.invuln + ' s', P.invuln > 1.9 && P.invuln <= 2);
      const h = P.hp; NOVA.hurtPlayer(1e9); yes('hit while safe', P.hp === h && G.state === 'play'); yes('hearts left: ' + hud() + ', not ' + left, hud() === left); }
    yes('the messages: ' + said.join(' / '), /1 more life/.test(said[0]) && /last life/.test(said[1])); yes('the free revive is spent by a life', NOVA.adRevivesLeft() === 1); yes('a used life comes back as a card', !R.hands(300).has('stat.life'));
    P.invuln = 0; P.hp = P.maxHp; NOVA.hurtPlayer(1e9); yes('the third lethal hit: ' + G.state, G.state === 'gameover'); return { out }; }); r.out.forEach(fail);
  const q = await p.evaluate(() => { const L = NOVA.runLog(); document.getElementById('claimBtn').click(); const a = NOVA.runLog().slice(-1)[0], out = []; if (!a || a.rev.life !== 2) out.push('the log holds ' + JSON.stringify(a && a.rev));
    // the Phoenix Cell goes first, and the Reaper, who takes two levels at once, gets one life a card
    const G = NOVA.G; document.getElementById('hangarBtn'); NOVA.save.ship = 'vanguard'; let P = R.fly(); G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: 'life' }); P.mods = ['phoenix']; P.invuln = 0; P.shield = 0; P.hp = 1; NOVA.hurtPlayer(1e9); if (!P.phoenixUsed || (P.livesUsed | 0) !== 0 || Math.abs(P.hp - P.maxHp * 0.3) > 1e-6) out.push('the Phoenix Cell does not go first: ' + [P.phoenixUsed, P.livesUsed, P.hp, P.maxHp]);
    G.player.invuln = 0; for (let i = 0; i < 9 && G.state !== 'gameover'; i++) { G.player.invuln = 0; NOVA.hurtPlayer(1e9); } document.getElementById('claimBtn').click(); NOVA.save.ship = 'reaper'; P = R.fly(); G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: 'life' }); if (P.statLvl.life !== 1) out.push('the Reaper gets ' + P.statLvl.life + ' lives for a card'); G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: 'speed' }); if (P.statLvl.speed !== 2) out.push('the Reaper gets ' + P.statLvl.speed + ' levels of another card'); return { out }; });
  q.out.forEach(fail); await p.done(); return 'two lives, half a hull each';
};

T.slots = async () => {
  const CASES = [   // [name, the save, the slots of the next run, is it clean]
    ['a new pilot', mk({}), [3, 3], true], ['both bought', mk({}, { w: 1, p: 1 }), [4, 4], false], ['both bought, switched off', mk({ useSlots: false }, { w: 1, p: 1 }), [3, 3], true], ['only the weapon slot', mk({}, { w: 1 }), [4, 3], false], ['only the passive slot', mk({}, { p: 1 }), [3, 4], false],
    ['both bought, ★ PURE', mk({ useMeta: false, useRelics: false, useCoinDoubler: false }, { w: 1, p: 1 }), [3, 3], true], ['the Reaper', mk({ ship: 'reaper' }), [3, 3], true], ['the Reaper, both bought', mk({ ship: 'reaper' }, { w: 1, p: 1 }), [3, 4], false],
    ['the Reaper, only the weapon slot', mk({ ship: 'reaper' }, { w: 1 }), [3, 3], true] ];
  const one = async ([name, save, cap, clean]) => { const p = await open(save), r = await p.evaluate((cap) => { const c0 = NOVA.p35b.caps(), out = [], G = NOVA.G, P = R.fly(), yes = (w, ok) => { if (!ok) out.push(w); }; const o = { menu: [c0.w, c0.p], run: [P.slotCap, P.pCap], clean: !!G.cleanRun };
      // fill both, then look at 300 hands: levels of what is there, nothing new; one below, and something new is dealt
      const K = ['blaster', 'spread', 'missile', 'orbit'].slice(0, cap[0]), S = ['dmg', 'hp', 'speed', 'xp'].slice(0, cap[1]); P.weapons = K.map(key => ({ key, level: 2, _cd: 0 })); P.statLvl = Object.fromEntries(S.map(k => [k, 1])); let H = R.hands(300);
      yes('a new weapon with every slot full: ' + [...H].filter(k => /^wnew/.test(k)), ![...H].some(k => /^wnew/.test(k))); yes('a new passive with every slot full: ' + [...H].filter(k => /^stat/.test(k) && !S.includes(k.slice(5))), ![...H].some(k => /^stat/.test(k) && !S.includes(k.slice(5)) && !/heavy|overdrive|salvager/.test(k))); yes('no levels for what is on board', K.every(k => H.has('wlvl.' + k)) && S.every(k => H.has('stat.' + k)));
      P.weapons.pop(); delete P.statLvl[S[S.length - 1]]; H = R.hands(300); yes('a free slot and no new weapon', [...H].some(k => /^wnew/.test(k))); yes('a free slot and no new passive', [...H].some(k => /^stat/.test(k) && !S.slice(0, -1).includes(k.slice(5))));
      // the two modules that move the weapon slots: never above four, never below two
      const M = NOVA.p2.MODULES, full = (n) => { P.slotCap = n; P.weapons = ['blaster', 'spread', 'missile', 'orbit'].slice(0, n).map(key => ({ key, level: 2, _cd: 0 })); }; full(4); yes('Spare Hardpoint above four', !M.hardpoint.req(P)); full(3); yes('Spare Hardpoint at three is not offered', !!M.hardpoint.req(P)); M.hardpoint.apply(P); yes('Spare Hardpoint gives ' + P.slotCap, P.slotCap === 4);
      full(3); yes('Twin Core without a free slot', !M.twincore.req(P)); P.weapons.pop(); yes('Twin Core at three with a free slot is not offered', !!M.twincore.req(P)); M.twincore.apply(P); yes('Twin Core leaves ' + P.slotCap, P.slotCap === 2); P.weapons.pop(); yes('Twin Core below two', !M.twincore.req(P)); return Object.assign(o, { out }); }, cap);
    if (J(r.menu) !== J(cap) || J(r.run) !== J(cap) || r.clean !== clean) fail(name + ': ' + J([r.menu, r.run, r.clean]) + ', not ' + J([cap, clean])); r.out.forEach(m => fail(name + ': ' + m)); await p.done(); };
  while (CASES.length) await Promise.all(CASES.splice(0, 3).map(one)); return 'eight pilots';
};

T.clean = async () => {
  // what a pilot owns: nothing; the slots; relics and slots; all three. Every switch on and off: the Loadout says what the run then is
  const own = { nothing: [mk({}), []], slots: [mk({}, { w: 1, p: 1 }), ['slots']], 'relics and slots': [mk({ relics: { dmg: 2, hp: 1, speed: 0, firerate: 0, magnet: 0, xp: 0, crit: 0 } }, { p: 1 }), ['relics', 'slots']], 'all three': [mk({ relics: { dmg: 2, hp: 1, speed: 0, firerate: 0, magnet: 0, xp: 0, crit: 0 }, p2w: { coinDoubler: 1 } }, { w: 1 }), ['relics', 'slots', 'x2']] }; let n = 0;
  await Promise.all(Object.keys(own).map(async (who) => { const [save, has] = own[who], p = await open(save); await p.evaluate(() => document.getElementById('statsBtn').click());
    for (let m = 0; m < 8; m++) { const on = { relics: !!(m & 1), slots: !!(m & 2), x2: !!(m & 4) }; if (['relics', 'slots', 'x2'].some(k => !has.includes(k) && on[k])) continue;
      const r = await p.evaluate((on) => { const S = NOVA.save, $ = (x) => document.getElementById(x), shown = (e) => { const q = e && e.closest('.toggle-row, label, .tg, li, div'); return !!e && e.getClientRects().length > 0 && !!q; }, set = (id, want, key) => { const e = $(id); if (!e || !shown(e)) return 0; if ((S[key] !== false) !== want) e.click(); return 1; };
        const seen = { relics: set('relicToggle', on.relics, 'useRelics'), slots: set('slotsToggle', on.slots, 'useSlots'), x2: set('coinDoublerToggle', on.x2, 'useCoinDoubler') }, note = $('cleanNote').textContent.trim(); return { seen, note, st: [S.useRelics, S.useSlots, S.useCoinDoubler], caps: NOVA.p35b.caps() }; }, on); n++;
      const clean = !has.some(k => on[k]), say = /The next run is CLEAN/.test(r.note); if (say !== clean) fail(who + ' ' + J(on) + ': the note says "' + r.note + '"'); if (!clean) for (const [k, w] of [['relics', /relics/], ['slots', /fourth slots/], ['x2', /×2 Coins/]]) if (w.test(r.note) !== (k === 'relics' || has.includes(k))) fail(who + ' ' + J(on) + ': the note names the wrong things: "' + r.note + '"');
      if (!!r.seen.slots !== has.includes('slots')) fail(who + ': the switch for the slots is ' + (r.seen.slots ? 'there' : 'missing')); }
    await p.done(); }));
  // the Reaper never carries a fourth weapon: with only that slot bought its flights are clean and there is nothing to switch off; another ship has both again at once
  const p = await open(mk({ ship: 'reaper' }, { w: 1 })); for (const [ship, name, on] of [['reaper', '', 0], ['vanguard', 'Vanguard', 1], ['reaper', 'Reaper', 0]]) { n++;
    const r = await p.evaluate((name) => { const $ = (x) => document.getElementById(x); if (name) { $('hangarBtn').click(); [...document.querySelectorAll('#shipList .shop-item')].find(e => e.querySelector('h4').textContent.startsWith(name)).querySelector('button').click(); }
      $('statsBtn').click(); const o = { ship: NOVA.save.ship, sw: $('slotsToggle').closest('label').hidden ? 0 : 1, clean: /The next run is CLEAN/.test($('cleanNote').textContent), w: NOVA.p35b.caps().w }; return o; }, name);
    if (r.ship !== ship || r.sw !== on || r.clean !== !on || r.w !== 3 + on) fail('only the weapon slot bought, ' + ship + ': ' + J(r)); } await p.done();
  return n + ' ways to set the switches';
};

T.recipes = async () => {
  const p = await open(mk({}, { w: 1, p: 1 })), r = await p.evaluate(() => { const out = [], G = NOVA.G, P = R.fly(), yes = (w, ok) => { if (!ok) out.push(w); }, want = { blaster: 'proj', spread: 'dmg', missile: 'fire', orbit: 'speed', nova: 'range', laser: 'ampLaser', shield: 'regen' };
    for (const k in want) { const q = NOVA.p2.EVO_RECIPES[k]; yes(k + ' asks for ' + JSON.stringify(q), q && q.stat === want[k] && q.n === 3); }
    const all = new Set(); for (const arms of [['blaster', 'orbit', 'nova', 'laser'], ['shield', 'missile', 'spread', 'orbit']]) { P.weapons = arms.map(key => ({ key, level: 3, _cd: 0 })); P.statLvl = {}; R.hands(400).forEach(k => all.add(k)); } yes('a passive of one weapon is still there: ' + [...all].filter(k => /ampNova|ampOrbit/.test(k)), ![...all].some(k => /ampNova|ampOrbit/.test(k))); yes('Revive never turned up', all.has('stat.life'));
    for (const [k, f] of [['orbit', 'twin'], ['nova', 'sunder']]) { G.caches.length = 0; G.p2Met && G.p2Met.clear(); P.weapons = [{ key: k, level: 7, fork: f, _cd: 0 }]; P.statLvl = { [want[k]]: 2 }; G.state = 'play'; G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: 'magnet' }); yes(k + ': an evolution with two stacks', !G.caches.some(c => c.src === 'E')); G.state = 'play'; G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: want[k] }); yes(k + ': no evolution with three stacks', G.caches.filter(c => c.src === 'E').length === 1); }
    // the passive of a form turns up more often only until its recipe is solved, in a weekly flight for everybody, and never after the first evolution pod
    const share = () => { let n = 0; for (let i = 0; i < 2000; i++) if (NOVA.rollCards().some(c => c.kind === 'stat' && c.key === 'fire')) n++; return n / 2000; }, ready = (solved, met) => { const Q = NOVA.G.player; Q.weapons = [{ key: 'missile', level: 5, fork: 'hunter', _cd: 0 }]; Q.statLvl = {}; NOVA.G.p2Met.clear(); if (met) NOVA.G.p2Met.add('blaster'); NOVA.save.mastery.evolved = solved ? ['missile'] : []; return share(); };
    const h = { open: ready(0), solved: ready(1), after: ready(0, 1) }; NOVA.G.state = 'menu'; if (!NOVA.p4.weekly.start('2027-W03')) out.push('week 3 did not start'); h.wkOpen = ready(0); h.wkSolved = ready(1);
    yes('the help for a recipe: ' + JSON.stringify(h), h.open > h.solved * 1.4 && Math.abs(h.after - h.solved) < 0.05 && Math.abs(h.wkOpen - h.wkSolved) < 0.06);
    return { out, h }; }); r.out.forEach(fail); await p.done(); return 'seven weapons, the help for an unsolved recipe ' + JSON.stringify(r.h);
};

(async () => {
  browser = await chromium.launch(); const only = args.only ? args.only.split(',') : Object.keys(T); let code = 0;
  for (const k of only) { const t = Date.now(); bad.length = 0; let say = ''; try { say = await T[k](); } catch (e) { fail(e.message.split('\n')[0]); }
    console.log(`${bad.length ? 'FAIL' : 'PASS'} ${k}${say ? ' (' + say + ')' : ''} ${Math.round((Date.now() - t) / 1000)} s${bad.length ? '\n  ' + bad.slice(0, 16).join('\n  ') : ''}`); if (bad.length) code = 1; }
  await browser.close(); process.exit(code);
})();
