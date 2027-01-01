// The choice of a form, the partner weapons some forms need, and what the owner asked of each weapon.  node tools/bot/forks.js [--only rules,truth,choice,deal,notes,looks,cards] [--look original|comic|tarot] [--file FILE.html] [--shots DIR]
// rules   the table: who asks for which partner; the weapons of the first ship ask for nobody
// choice  for each form with a partner: locked without it (a tap does nothing), "Not yet" exactly as long as the partner can still come (free slot, owned ship, not
//         banished, lent in a weekly run), the question returns with the partner, with a level and with the complete recipe, and with the partner the form can be taken. A
//         weapon whose forms both ask for a partner keeps quiet until one is there, and opens its first form by itself when none can come any more
// deal    a partner that is waited for turns up more often; its card says what it opens, but only for a weapon that waits or a form flown before
// notes   what the owner asked of each weapon after flying them (docs/arsenal.md, 10), measured in the flight: whom the Kingslayer aims at and how its hits grow, what is
//         left of a pellet after each leap, the dragons' share of the pilot's own beam, three shots of four stopped, ground that burns until the next ring, cracks one
//         by one, the way and the time of the beam that turns, the half circle of the wave, five foes to a charge
// looks   the fork screen, the partner's card, Combos and the pause in three looks on five screens: nothing is cut off, covered or out of its box
// cards   every card of a weapon (new, each form, each level), every passive and every module in hands of three and four, three looks, five screens: no line of text
//         touches the edge of its card or is cut off, and no card is without a text
// truth   the card of every level of every form says something, and each number on it is what the weapon does: measured in the flight before the level and after it;
//         "a wider ring" and "a wider beam" stand on a passive only when the next stack brings it, on three screens
// Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + (args.file ? path.resolve(args.file) : path.join(__dirname, '..', '..', 'index.html'));
const D = new Date(), TODAY = [D.getFullYear(), D.getMonth() + 1, D.getDate()].map(n => String(n).padStart(2, '0')).join('-');
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 400, muted: 1, ships: ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, skipV: 3,
  unlocks: { look: ['comic', 'tarot'] }, fs: { boss: 1, death: 1, hint: 1, dot: 0 }, guide: { n40: 1 }, lifeStats: { runs: 9, kills: 900, bosses: 9, bestWave: 40 }, exp: { clears: 1 }, maps: { frontier: { w: 40, c: 1, t: 700, open: 1 } } };
const mk = (o) => Object.assign(JSON.parse(JSON.stringify(SAVE)), o), bad = [], fail = (m) => bad.push(m), J = JSON.stringify, KEY = 'nova_survivor_save_v2'; let browser;
async function open(save, o) {
  o = o || {}; const cx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: true, deviceScaleFactor: args.shots ? 2 : 1 }), p = await cx.newPage();
  p.on('pageerror', e => fail('page error: ' + e.message)); p.on('console', m => { if (m.type() === 'error') fail('console: ' + m.text()); });
  await p.addInitScript(([s, k]) => { try { if (!sessionStorage.kept) { localStorage.clear(); localStorage.setItem(k, s); sessionStorage.kept = 1; } } catch (_) {} }, [J(save), KEY]);
  await p.goto(url); await p.waitForFunction(() => window.NOVA && NOVA.guide && !document.getElementById('splash'), null, { timeout: 20000 }); p.done = () => cx.close();
  if (o.run !== 0) await p.evaluate((m) => { NOVA.p5.force(m); document.getElementById('playBtn').click(); const P = NOVA.G.player; P.maxHp = P.hp = 1e6; NOVA.G.waveT = 40; P.abil = []; }, o.map || 'frontier');
  return p;
}
// in the page: a weapon at level 3 with these others on board, and the level-up that takes it to 4
const HELP = () => { window.F = {
  arms(L) { const P = NOVA.G.player; P.weapons = L.map(([key, level, o]) => Object.assign({ key, level, _cd: 0 }, o)); NOVA.G.pendingLevels = 0; NOVA.G.banished.clear(); P.slotCap = 4; NOVA.G.state = 'play'; ['levelup', 'cache'].forEach(id => document.getElementById(id).classList.add('hidden')); },
  deal(cards) { NOVA.G.pendingLevels = 2; NOVA.applyCard({ kind: 'coins' }); return NOVA.p35b.hand(cards); },        // a level-up with exactly these cards
  up(k) { NOVA.G.pendingLevels = 1; NOVA.applyCard({ kind: 'wlvl', key: k }); }, hand: () => NOVA.G.state === 'levelup' && NOVA.p2.state().mode === 'fork' ? NOVA.G.pendingCards.map(c => (c.later ? 'later' : c.fork) + (c.off ? '-' : '')).join() : '',
  tap(id) { const i = NOVA.G.pendingCards.findIndex(c => (c.later ? 'later' : c.fork) === id); document.querySelectorAll('#cards .card')[i].click(); }, w: (k) => NOVA.G.player.weapons.find(x => x.key === k) }; };
const T = {};

T.rules = async () => {
  const p = await open(mk({}), { run: 0 }), t = await p.evaluate(() => { const o = {}; for (const k in NOVA.p2b.FORKS) o[k] = NOVA.p2b.FORKS[k].map(f => [f.id, f.needs || '', f.evolve.name]); return { o, arms: NOVA.p35.SHIP_WEAPONS, price: Object.keys(NOVA.SHIPS).map(s => [s, NOVA.p35.shipPrice ? NOVA.p35.shipPrice(s) : NOVA.SHIPS[s].cost]) }; }); await p.done();
  const got = {}, home = (k) => Object.keys(t.arms).find(x => t.arms[x].includes(k)); for (const k in t.o) { if (t.o[k].length !== 2) fail(k + ': ' + J(t.o[k])); if (!home(k)) fail(k + ' comes with no ship'); for (const f of t.o[k]) if (f[1]) { got[k + '.' + f[0]] = f[1]; if (f[1] === k || !t.o[f[1]]) fail(k + '.' + f[0] + ': no such partner ' + f[1]); if (home(k) === 'vanguard') fail(k + ' is a weapon of the first ship and asks for a partner'); } }
  if (J(got) !== J({ 'missile.hunter': 'spread', 'missile.cluster': 'laser', 'orbit.bulwark': 'shield' })) fail('the partners: ' + J(got));
  const ends = Object.keys(t.o).map(k => t.o[k].map(f => f[2])).flat(); if (J(ends) !== J(['Kingslayer', 'Corona', 'Supernova Burst', 'Shrapnel Storm', 'Wyvern Pair', 'Rail Dragons', 'Citadel', 'Halo of Ruin', 'Solar Flare', 'Faultline', 'Pulsar', 'Live Grid', 'Riposte Field', 'Comet Hull'])) fail('the evolutions: ' + ends.join());
  return Object.keys(got).length + ' of 14 forms have a partner: ' + Object.keys(got).map(k => k + ' + ' + got[k]).join(', ');
};

T.truth = async () => {                              // a level card says something, and nothing the weapon does not do: each of its numbers is measured in the flight, before the level and after it
  const p = await open(mk({})); await p.evaluate(HELP);
  const r = await p.evaluate(() => {
    const N = NOVA, G = N.G, P = G.player, out = [], q = document.createElement('p'); let cards = 0, vals = 0; if (P.k) for (const x in P.k) P.k[x] = 1;
    const foe = (x, y) => { const e = N.spawnEnemy(5, 'grunt'); Object.assign(e, { x, y, x0: x, y0: y, hp: 1e9, maxHp: 1e9, dmg: 1, shoots: false, spd: 0, mass: 1e9, elite: false, affix: null }); return e; }, lost = (e) => 1e9 - e.hp;
    const tick = (D) => { G.waveT = 0; G.state = 'play'; P.x = P.y = P.face = 0; P.hp = P.maxHp; G.pendingLevels = P.xp = G.gems.length = 0; for (let j = G.enemies.length - 1; j >= 0; j--) if (!D.includes(G.enemies[j])) G.enemies.splice(j, 1); for (const e of D) { e.x = e.x0; e.y = e.y0; e.knock.x = e.knock.y = 0; } N.step(1 / 60, 1); };
    const bout = (D, done, max) => { for (let i = 0; i < (max || 700); i++) { tick(D); if (done()) return i + 1; } return 0; };
    const meas = (what, k, level, fork, rate, stat, E) => {      // one number of a card, seen from outside
      Object.assign(P, { abil: [], mods: [], damageMult: 3, fireRateMult: rate, crit: 0, critMult: 2, rangeMult: 1, projBonus: 0, projMult: 1, areaMult: 1, statLvl: stat || {}, maxHp: 1e9, invuln: k === 'shield' ? 0 : 1e9, shield: null, shieldCD: 0 });
      P.weapons = [{ key: k, level, fork: fork || undefined, evolved: !!E, _cd: 0 }]; G.enemies.length = G.bullets.length = G.beams.length = G.orbs.length = G.ebullets.length = G.hazards.length = 0; const B = G.bullets, gun = k === 'blaster' || k === 'spread' || k === 'missile';
      if (gun) { bout([], () => G.bullets.length); return what === 'Damage' ? G.bullets[0].dmg : what === 'Pierces' ? G.bullets[0].pierce : G.bullets.length; }
      if (what === 'Orbs') { tick([]); return G.orbs.length; } if (what === 'Charges') { tick([]); return P.shieldMax; }
      if (what === 'Recharge') { tick([]); P.shield = 0; P.shieldCD = 0; return bout([], () => P.shield > 0) / 60; }
      if (what === 'Width' && E && fork === 'prism') { const e = foe(150, 0); bout([e], () => lost(e) > 0); return G.beams[0].w; }          // Live Grid: its arcs reach whoever stands beside the beam
      if (what === 'Width') { const A = [100, 110, 120].map(x => foe(x, 0)); let w = 0; for (let y = 10; y < 140; y++) { const b = foe(220, y); P.weapons[0]._cd = 0; A[0].hp = b.hp = 1e9; bout(A.concat(b), () => lost(A[0]) > 0); if (!lost(b)) break; w = y - b.r; } return w; }      // three in a row, for the three beams of the Prism Array
      if (k === 'orbit') { tick([]); const e = foe(0, 0); return bout([e], () => { e.x0 = G.orbs[0].x; e.y0 = G.orbs[0].y; return lost(e) > 0; }) ? lost(e) : 0; }
      if (fork === 'prism') { const T3 = [0, 1, 2].map(i => foe(Math.cos(i * 2.094) * 150, Math.sin(i * 2.094) * 150)); return bout(T3, () => lost(T3[0]) > 0) ? lost(T3[0]) : 0; }          // a beam for each
      if (fork === 'ram') { const e = foe(30, 0); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); const t = bout([e], () => lost(e) > 0); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' })); return t ? lost(e) : 0; }      // the ship has to fly into it
      const e = foe(k === 'shield' ? 20 : k === 'nova' ? 60 : 150, 0); return bout([e], () => lost(e) > 0) ? lost(e) : 0;
    };
    for (const k in N.p2b.FORKS) for (let l = 1; l < 7; l++) for (const f of l >= N.p2b.FORK_LEVEL ? N.p2b.FORKS[k].map(x => x.id) : ['']) for (const rate of [1, 3.5]) {
      Object.assign(P, { damageMult: 3, fireRateMult: rate, rangeMult: 1, projBonus: 0, projMult: 1, areaMult: 1, statLvl: {} }); const me = k + (f ? '.' + f : '') + ' Lv ' + l + (rate > 1 ? ', fast' : ''); q.innerHTML = N.p2b.wNext({ key: k, level: l, fork: f || undefined }, P); cards++;
      if (q.textContent.trim().length < 8) out.push(me + ': the card says "' + q.textContent + '"');
      for (const e of q.querySelectorAll('.nr')) { const b = e.querySelector('b').textContent.split(' → '), what = e.textContent.split(' ')[0]; b.forEach((t, i) => { const say = parseFloat(t), is = meas(what, k, l + i, f, rate); vals++; if (!(Math.abs(is - say) <= (what === 'Width' ? 1.5 : what === 'Recharge' ? 0.08 : say < 10 ? 0.051 : 0.51))) out.push(me + ': ' + what + ' ' + t + ' on the card of level ' + (l + i) + ', ' + is.toFixed(2) + ' in the flight'); }); }
    }
    for (const f of ['', 'lance', 'prism']) for (const E of f ? [false, true] : [false]) for (let m = 0; m < 5; m++) {      // Rail Coil: "a wider beam"
      F.arms([['laser', 5, { fork: f || undefined, evolved: E }]]); P.statLvl = { ampLaser: m }; F.deal([{ kind: 'stat', key: 'ampLaser' }]); const says = document.querySelector('#cards .card p').textContent.includes('wider beam'), w = (n) => meas('Width', 'laser', 5, f, 1, { ampLaser: n }, E), is = w(m + 1) > w(m); vals++;
      if (says !== is) out.push('laser' + (f ? '.' + f : '') + (E ? ' evolved' : '') + ' with ' + m + ' Rail Coils: the card ' + (says ? 'promises' : 'keeps quiet about') + ' a wider beam, ' + w(m) + ' → ' + w(m + 1) + ' in the flight'); }
    return { out, cards, vals }; });
  r.out.forEach(fail); if (r.vals < 200) fail('only ' + r.vals + ' numbers'); await p.done(); let wide = 0;
  for (const [w, h] of [[360, 740], [430, 932], [1280, 800]]) { const p = await open(mk({}), { w, h }); await p.evaluate(HELP);       // Orb Lattice: "a wider ring" exactly when the next stack makes it so; on a phone the ring soon fills the screen
    const o = await p.evaluate(() => { const G = NOVA.G, P = G.player, L = [], key = 'ampOrbit'; let n = 0;
      const arm = (f, E, m) => { F.arms([['orbit', 5, { fork: f || undefined, evolved: E }]]); P.statLvl = { [key]: m }; }, span = (f, E, m) => { arm(f, E, m); G.enemies.length = G.orbs.length = 0; G.time = 100; NOVA.step(1 / 60, 1); const D = G.orbs.map(q => Math.hypot(q.x - P.x, q.y - P.y)); return Math.max(...D) + Math.min(...D); };
      for (const f of [''].concat(NOVA.p2b.FORKS.orbit.map(x => x.id))) for (const E of f ? [false, true] : [false]) for (let m = 0; m < 5; m++) {
        arm(f, E, m); F.deal([{ kind: 'stat', key }]); const says = document.querySelector('#cards .card p').textContent.includes('wider ring'), a = span(f, E, m), b = span(f, E, m + 1); n++;
        if (says !== b - a > 1) L.push('orbit' + (f ? '.' + f : '') + (E ? ' evolved' : '') + ' with ' + m + ' Orb Lattices: the card ' + (says ? 'promises' : 'keeps quiet about') + ' a wider ring, ' + a.toFixed(1) + ' → ' + b.toFixed(1) + ' in the flight'); } return { L, n }; });
    o.L.forEach(m => fail(w + ' wide: ' + m)); wide += o.n; await p.done(); }
  return r.cards + ' cards, ' + r.vals + ' numbers and promises measured, ' + wide + ' of a wider ring';
};

T.choice = async () => {
  const p = await open(mk({})), is = (what, a, b) => { if (J(a) !== J(b)) fail(what + ': ' + J(a) + ', not ' + J(b)); }; await p.evaluate(HELP);
  const L = await p.evaluate(() => Object.keys(NOVA.p2b.FORKS).map(k => [k, NOVA.p2b.FORKS[k].map(x => [x.id, x.needs || '', x.needs ? NOVA.WEAPONS[x.needs].name : '']), NOVA.p2.EVO_RECIPES[k].stat])); let n = 0;
  for (const [k, forms, stat] of L) {
    const mates = forms.filter(f => f[1]), all = mates.length === forms.length, others = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'].filter(x => x !== k && !mates.some(f => f[1] === x));
    const at = (on, later) => forms.map(f => f[0] + (f[1] && !on.includes(f[0]) ? '-' : '')).concat(later ? 'later' : []).join();      // on: the forms that need a partner and are open all the same
    const go = (a, x) => p.evaluate(([a, x]) => { F.arms(a); if (x) (new Function(x))(); F.up(a[0][0]); return F.hand(); }, [a, x || '']);
    if (!mates.length) { is(k + ' alone', await go([[k, 3]]), at([])); continue; }
    for (const [f, mate, name] of mates) { n++; const rest = mates.filter(x => x[0] !== f), wait = rest.length > 0;      // rest: the other form waits for a partner as well
      is(k + ', no partner', await go([[k, 3]]), at([], 1));
      const c = await p.evaluate((f) => { const i = NOVA.G.pendingCards.findIndex(c => c.fork === f), e = document.querySelectorAll('#cards .card')[i]; F.tap(f); return [e.querySelector('p').textContent, e.querySelector('.lvl').textContent, !!e.querySelector('.mate svg'), e.classList.contains('is-off'), F.hand() !== '']; }, f);
      is(k + '.' + f + ', the locked card', c, ['Needs the ' + name + '.', 'LOCKED', true, true, true]); if (await p.evaluate((k) => F.w(k).fork, k)) fail(k + ': a tap on the locked card took a form');
      // "Not yet": quiet until something changes, then with every level, with the recipe (as long as there is a free form) and with the partner
      is(k + ', Not yet', await p.evaluate((k) => { F.tap('later'); const w = F.w(k); return [NOVA.G.state, !!w.later, w.fork || '']; }, k), ['play', true, '']);
      is(k + ', another card meanwhile', await p.evaluate(() => { NOVA.G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: 'speed' }); return F.hand(); }), '');
      is(k + ', next level', await p.evaluate((k) => { F.up(k); const h = F.hand(); if (h) F.tap('later'); return h; }, k), all ? '' : at([], 1));
      is(k + ', complete recipe', await p.evaluate(([k, s]) => { const P = NOVA.G.player; P.statLvl[s] = 2; NOVA.G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: s }); const h = F.hand(); if (h) F.tap('later'); P.statLvl[s] = 0; return h; }, [k, stat]), all ? '' : at([], 1));
      is(k + ', the partner of ' + f + ' comes', await p.evaluate((m) => { NOVA.G.pendingLevels = 1; NOVA.applyCard({ kind: 'wnew', key: m }); return F.hand(); }, mate), at([f], wait));
      is(k + '.' + f + ', taken', await p.evaluate(([k, f]) => { F.tap(f); const w = F.w(k); return [w.fork, !!w.later, NOVA.G.state, NOVA.save.codex.forks.includes(k + '.' + f)]; }, [k, f]), [f, false, 'play', true]);
      is(k + '.' + f + ', partner on board', await go([[k, 3], [mate, 1]]), at([f], wait)); if (wait) is(k + ', both partners', await go([[k, 3], [mate, 1], [rest[0][1], 1]]), at([f, rest[0][0]]));
      if (wait) is(k + ', only ' + mate + ' banished', await go([[k, 3]], "NOVA.G.banished.add('wn." + mate + "')"), at([], 1));
    }
    // no way for a partner to come: no "Not yet", and a form is there all the same
    const free = all ? mates[0][0] : forms.find(f => !f[1])[0], own = all ? [free] : [], ban = mates.map(f => "NOVA.G.banished.add('wn." + f[1] + "');").join('');
    is(k + ', no slot free', await go([[k, 3], [others[0], 1], [others[1], 1], [others[2], 1]]), at(own)); is(k + ', the free form', await p.evaluate(([k, f]) => { const c = NOVA.G.pendingCards.find(c => c.fork === f), m = !!c.mate; F.tap(f); return [F.w(k).fork, m]; }, [k, free]), [free, false]);
    is(k + ', partners banished', await go([[k, 3]], ban), at(own));
    if (all) is(k + ', the last slot taken while it waits', await p.evaluate(([k, o]) => { F.arms([[k, 3], [o[0], 1], [o[1], 1]]); F.up(k); const a = F.hand(); F.tap('later'); NOVA.G.pendingLevels = 1; NOVA.applyCard({ kind: 'wnew', key: o[2] }); return [a, F.hand()]; }, [k, others]), [at([], 1), at(own)]);
  }
  await p.done();
  // a pilot who owns neither partner's ship; one who owns one of them
  const q = await open(mk({ ships: ['vanguard', 'specter'], ship: 'specter' })); await q.evaluate(HELP); is('no Reaper, no Sovereign', await q.evaluate(() => { F.arms([['missile', 3]]); F.up('missile'); const c = NOVA.G.pendingCards.find(c => c.off); return [F.hand(), c.desc]; }), ['hunter,cluster-', 'Needs the Rail Beam. It comes with the Sovereign.']); await q.done();
  const r = await open(mk({ ships: ['vanguard', 'reaper', 'specter'], ship: 'specter' })); await r.evaluate(HELP); is('no Sovereign', await r.evaluate(() => { F.arms([['missile', 3]]); F.up('missile'); const a = F.hand(); F.arms([['missile', 3], ['spread', 1]]); F.up('missile'); return [a, F.hand()]; }), ['hunter-,cluster-,later', 'hunter,cluster-']); await r.done();
  return n + ' forms with a partner, up to fifteen situations each';
};

T.deal = async () => {
  const p = await open(mk({})); await p.evaluate(HELP);
  const r = await p.evaluate(() => { const N = 1500, share = (later) => { F.arms([['orbit', 5, later ? { later: { lv: 5, had: [], met: false } } : {}], ['blaster', 2]]); let n = 0; for (let i = 0; i < N; i++) if (NOVA.rollCards().some(c => c.kind === 'wnew' && c.key === 'shield')) n++; return n / N; };
    const tag = (o, forks) => { F.arms([['orbit', 5, o], ['blaster', 2]]); NOVA.save.codex.forks = forks; if (!F.deal([{ kind: 'wnew', key: 'shield' }, { kind: 'wnew', key: 'nova' }, { kind: 'stat', key: 'dmg' }])) return ['no level-up']; return Array.from(document.querySelectorAll('#cards .card')).map(e => { const c = e.querySelector('.k-mate'); return c ? c.textContent.trim() : ''; }); };
    return { a: share(0), b: share(1), t: [tag({}, []), tag({ later: { lv: 5, had: [] } }, []), tag({}, ['orbit.bulwark']), tag({ fork: 'twin' }, ['orbit.bulwark'])] }; });
  if (!(r.b > r.a * 1.7 && r.b > 0.3 && r.b < 0.75)) fail('the waited-for partner is in ' + (r.b * 100).toFixed(0) + '% of the hands, else in ' + (r.a * 100).toFixed(0) + '%');
  if (J(r.t) !== J([['', '', ''], ['Opens Bulwark Ring', '', ''], ['Opens Bulwark Ring', '', ''], ['', '', '']])) fail('the hint on the card: ' + J(r.t)); await p.done(); return 'the Shield in ' + (r.a * 100).toFixed(0) + '% of the hands, in ' + (r.b * 100).toFixed(0) + '% while a weapon waits for it';
};

T.notes = async () => {
  const p = await open(mk({})); await p.evaluate(HELP);
  const r = await p.evaluate(() => {
    const N = NOVA, G = N.G, P = G.player, out = [], said = [], ok = (what, is, want, t) => { if (!(Math.abs(is - want) <= (t == null ? 1e-6 : t))) out.push(what + ': ' + (+is).toFixed(3) + ', not ' + (+want).toFixed(3)); }, yes = (what, v) => { if (!v) out.push(what); };
    const TAU = Math.PI * 2, key = (k, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k })), dt = 1 / 60;
    const foe = (x, y, o) => { const e = N.spawnEnemy(5, 'grunt'); return Object.assign(e, { x, y, x0: x, y0: y, hp: 1e9, maxHp: 1e9, dmg: 1, shoots: false, spd: 0, elite: false, affix: null, stay: 1 }, o || {}); }, lost = (e) => e.maxHp - e.hp;
    const shot = (x, y, vx, vy, src) => { const b = { x, y, vx, vy, r: 7, dmg: 5, life: 9, src }; G.ebullets.push(b); return b; };
    const set = (L, o) => { F.arms(L); Object.assign(P, { x: 0, y: 0, face: 0, abil: [], mods: [], damageMult: 1, fireRateMult: 1, crit: 0, critMult: 2, rangeMult: 1, projBonus: 0, projMult: 1, areaMult: 1, statLvl: {}, maxHp: 1e9, hp: 1e9, invuln: 1e9, knockback: 0.1, moveSpeed: 200, shield: null, shieldCD: 0, ram: 0, comet: 0, regen: 0 }, o || {}); if (P.k) for (const x in P.k) P.k[x] = 1;
      for (const k of ['enemies', 'bullets', 'ebullets', 'beams', 'orbs', 'hazards', 'drg', 'fronts', 'hurls', 'gems', 'coins', 'fq']) G[k].length = 0; G.fault = null; G.dmgBy = {}; };
    const tick = (hold) => { G.waveT = 0; G.threat = -1e9; G.pendingLevels = P.xp = 0; G.gems.length = 0; for (let j = G.enemies.length - 1; j >= 0; j--) if (!G.enemies[j].stay) G.enemies.splice(j, 1); if (hold) for (const e of G.enemies) { e.x = e.x0; e.y = e.y0; e.knock.x = e.knock.y = 0; } N.step(dt, 1); G.state = 'play'; };
    const run = (t, f, hold) => { for (let i = 0; i < t * 60; i++) { tick(hold); if (f && f(i) === 1) return i; } return -1; }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), W = (k, level, fork, evolved) => [k, level, { fork, evolved: !!evolved }];

    // Plasma Blaster: the lance goes on; every third shot a great bolt joins it, for the strongest foe, wherever it is; deeper with every hit
    const volleys = (t, n) => { const V = [], old = new Set(G.bullets); run(t, () => { const q = G.bullets.filter(b => !old.has(b)); if (q.length) { q.forEach(b => old.add(b)); V.push(q.map(b => ({ great: b.k === 'blasterE.lancer', own: b.k === 'blaster.lancer', a: Math.atan2(b.vy, b.vx), dmg: b.dmg, tgt: b.tgt }))); } return V.length >= n ? 1 : 0; }, 1); return V; };
    set([W('blaster', 4, 'lancer', 1)]); const weak = foe(90, 0, { hp: 6e4, maxHp: 6e4 }), strong = foe(0, 300, { hp: 5e6, maxHp: 5e6 }); foe(-400, 0, { hp: 9e8, maxHp: 9e8 }); const V1 = volleys(4, 6), plan = V1.map(v => v.filter(b => b.great).length + '+' + v.filter(b => b.own).length).join(' ');
    yes('Kingslayer fires ' + plan + ' (great + lance)', plan === '0+1 0+1 1+1 0+1 0+1 1+1'); const big = (V1[2] || []).find(b => b.great), small = (V1[2] || []).find(b => b.own);
    yes('Kingslayer does not aim at the strongest foe on the screen', !!big && big.tgt === strong && Math.abs(big.a - Math.PI / 2) < 0.02); yes('… and its lance not at the foe ahead', V1.every(v => v.filter(b => b.own).every(b => Math.abs(b.a) < 0.02 && !b.tgt))); if (big && small) ok('the great bolt against the lance', big.dmg / small.dmg, 2.4);
    set([W('blaster', 4, 'lancer', 1)]); foe(-400, 0, { hp: 9e8, maxHp: 9e8 }); const V2 = volleys(4, 3); yes('Kingslayer: nobody on the screen and no great bolt at the one beyond it', !!V2[2] && V2[2].some(b => b.great && Math.cos(b.a) < -0.99));
    set([W('blaster', 4, 'lancer', 1)]); const T1 = foe(0, 200), hits = []; let h0 = 0; run(18, () => { const l = lost(T1); if (l > h0) { hits.push(l - h0); h0 = l; } return hits.length > 7 ? 1 : 0; }, 1); hits.slice(0, 8).forEach((h, i) => ok('Kingslayer, hit ' + (i + 1), h / hits[0], 1 + 0.25 * Math.min(i, 5), 0.01)); yes('Kingslayer: only ' + hits.length + ' hits', hits.length > 7);
    // … a bolt that has fallen behind or missed still finds its foe
    set([W('blaster', 4, 'lancer', 1)]); const run1 = foe(0, 260, { hp: 1e9 }); let shots = 0, seen = new Set(); run(24, (i) => { run1.x0 = Math.sin(i * dt * 1.6) * 150; run1.y0 = 230 + Math.cos(i * dt * 1.1) * 60; for (const b of G.bullets) if (b.deep && !seen.has(b)) { seen.add(b); shots++; } }, 1); const landed = (run1.dp ? 1 : 0) && Math.round((lost(run1) / hits[0] - 7.5) / 2.25 + 5); yes('Kingslayer hits a foe that darts about with ' + landed + ' of ' + shots + ' great bolts', shots > 12 && landed >= shots - 2);
    said.push('Kingslayer 1 → ' + (hits[5] / hits[0]).toFixed(2));

    // Scatter Cannon: twice as hard up close, also before the leaps; each leap a half, a third, a quarter of the first blow, in force and in size
    for (const E of [0, 1]) { set([W('spread', 4, 'ricochet', E)]); const A = foe(70, 0), B = foe(220, 0), C = foe(360, 0), D = foe(490, 0); run(3, () => (G.bullets.length ? 1 : 0), 1); const b = G.bullets.sort((x, y) => Math.abs(Math.atan2(x.vy, x.vx)) - Math.abs(Math.atan2(y.vy, y.vx)))[0], d = b.dmg, r0 = b.blast, R = [r0]; b.vx = Math.hypot(b.vx, b.vy); b.vy = 0; G.bullets.length = 0; G.bullets.push(b); F.w('spread')._cd = 1e9; run(3, () => { if (b.blast !== R[R.length - 1]) R.push(b.blast); return b.dead ? 1 : 0; }, 1);
      [[A, 2], [B, E ? 1 / 2 : 1], [C, E ? 1 / 3 : 1], [D, E ? 1 / 4 : 0]].forEach(([e, k], i) => ok((E ? 'Shrapnel Storm' : 'Ricochet') + ', foe ' + (i + 1), lost(e) / d, k, 0.01)); if (E) { yes('Shrapnel Storm: bursts of ' + R.map(x => Math.round(x)).join(), R.length === 4 && [1, 2, 3, 4].every((n, i) => Math.abs(R[i] - 80 / n) < 0.01)); said.push('Shrapnel ' + R.map(x => Math.round(x)).join('/') + ' px'); } }
    set([W('spread', 4, 'ricochet', 0)]); const far = foe(230, 0); run(3, () => (G.bullets.length ? 1 : 0), 1); const fb = G.bullets.sort((x, y) => Math.abs(x.vy) - Math.abs(y.vy))[0], fd = fb.dmg; fb.vx = Math.hypot(fb.vx, fb.vy); fb.vy = 0; G.bullets.length = 0; G.bullets.push(fb); F.w('spread')._cd = 1e9; run(1, null, 1); ok('Ricochet from far', lost(far) / fd, 1, 0.01);

    // Homing Swarm: the dragons fire the pilot's own beam, in its form and evolution, each at half its force
    for (const [f, E] of [['', 0], ['lance', 0], ['lance', 1], ['prism', 0], ['prism', 1]]) { set([['missile', 6, { fork: 'cluster', evolved: true, _cd: 99 }], ['laser', 5, { fork: f || undefined, evolved: !!E }]]); const e = foe(260, 0), by = new Set(); run(f === 'lance' && E ? 45 : 16, () => { F.w('missile')._cd = 9; for (const b of G.beams) { const o = [{ x: P.x, y: P.y }].concat(G.drg); let k = -1, d = 40 * 40; o.forEach((q, i) => { const z = (q.x - b.x1) ** 2 + (q.y - b.y1) ** 2; if (!b.arc && z < d) { d = z; k = i; } }); if (k >= 0) by.add(k); } }, 1);
      const n = 'Rail Dragons with ' + (f || 'a plain Rail Beam') + (E ? ', evolved' : ''); yes(n + ': ' + G.drg.length + ' dragons', G.drg.length === 2); yes(n + ': beams from ' + by.size + ' places', by.size === 3); ok(n + ': their share of the pilot\u2019s own beam', G.dmgBy.missile / G.dmgBy.laser, 1, 0.12); if (E) said.push(f + ' ' + (G.dmgBy.missile / G.dmgBy.laser).toFixed(2)); yes(n + ': nothing hit', lost(e) > 0);
      if (f === 'prism' && E) { for (let i = 0; i < 9; i++) foe(-160 + i * 40, 230 + (i & 1) * 40); const net = [0, 0, 0]; run(5, () => { F.w('missile')._cd = 9; for (const b of G.beams) if (b.net) net[b.o] = b.net; }, 1); ok(n + ': the net of the first dragon', net[1] / net[0], 0.5); ok(n + ': the net of the second', net[2] / net[0], 0.5); } }
    set([W('missile', 6, 'cluster', 1), ['laser', 1]]); foe(0, 300); let near = 0, all = 0; const met = new Set(); run(3, () => { for (const b of G.bullets) if (b.homing && !b.sub && !met.has(b)) { met.add(b); all++; if (Math.min(...G.drg.map(q => Math.hypot(q.x - b.x, q.y - b.y))) < 20) near++; } }, 1); yes('Rail Dragons launch ' + near + ' of ' + all + ' warheads', all > 6 && near >= all * 0.8);

    // Aegis Orbs: three shots of four, one throw a shot, through the wall and out again; the Twin Orbit stops none
    for (const [f, E, want] of [['bulwark', 0, 0.75], ['bulwark', 1, 0.75], ['twin', 0, 0]]) { set([W('orbit', 5, f, E)]); let n = 0, back = 0; const L = []; for (let j = 0; j < 40; j++) { for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, o = (i & 1 ? 60 : 0), c = Math.cos(a), s = Math.sin(a); L.push(shot(c * 420 - s * o, s * 420 + c * o, -c * 260, -s * 260)); } run(0.1, null); } run(4, null);
      for (const b of L) { n++; if (Math.hypot(b.x, b.y) > 40 && b.life > 0.2 && b.dead) back++; } ok((f === 'twin' ? 'Twin Orbit' : E ? 'Citadel' : 'Bulwark Ring') + ': shots stopped', back / n, want, want ? 0.045 : 0); said.push(f + (E ? ' evolved ' : ' ') + Math.round(back / n * 100) + '%'); }
    set([W('orbit', 6, 'bulwark', 1)]); G.time = 100; const RR = new Set(); let lo = 1e9, hi = 0; run(6, () => { RR.add(Math.round(G.ring)); lo = Math.min(lo, G.ring2); hi = Math.max(hi, G.ring2); }); yes('Citadel: the wall moves: ' + [...RR].join(), RR.size === 1); yes('Citadel: the outer ring goes from ' + lo.toFixed() + ' to ' + hi.toFixed() + ' px, the wall stands at ' + [...RR][0], lo < [...RR][0] && hi > [...RR][0] * 1.4);

    // Nova Pulse: the ground burns until the next ring comes; cracks one by one, the third shatters the foe and cracks its neighbour
    set([W('nova', 5, 'overpressure', 1)]); const S1 = foe(120, 0), S2 = foe(600, 0); run(4, () => (lost(S1) > 0 ? 1 : 0), 1); let cold = 0, gap = 0; S2.x0 = 100; run(9, () => { if (!(S1.burnT > 0)) cold++; if (!G.hazards.some(h => h.type === 'blaze')) gap++; }, 1); yes('Solar Flare: the foe does not burn in ' + cold + ' steps, the ground in ' + gap, !cold && !gap); yes('Solar Flare: who walks into the fire does not burn', S2.burnT > 0);
    set([W('nova', 5, 'overpressure', 1)]); const S3 = foe(100, 0); run(4, () => (lost(S3) > 0 ? 1 : 0), 1); const rk = lost(S3); F.w('nova')._cd = 2; run(1.9, null, 1); said.push('burns ' + ((lost(S3) - rk) / 1.5 / rk).toFixed(2) + ' of a ring a second'); ok('Solar Flare: burn a second, in rings', (lost(S3) - rk) / 1.5 / rk, 0.35, 0.02); P.x = 900; const l3 = lost(S3); run(8, () => { F.w('nova')._cd = 9; }, 1); yes('Solar Flare: a foe burns for ever', !(S3.burnT > 0) && lost(S3) > l3);
    set([W('nova', 5, 'sunder', 1)]); const C1 = foe(100, 0), C2 = foe(280, 0), C3 = foe(190, 0), L1 = []; let last = 0, q3 = 0; F.w('nova')._cd = 0; run(12, () => { const l = lost(C1); if (l > last && G.fault && G.fault.n > L1.length) L1.push(C1.sunderN); last = l; return L1.length > 3 ? 1 : 0; }, 1); yes('Faultline: cracks ' + L1.join(), L1.slice(0, 3).join() === '1,2,1' || L1.slice(0, 3).join() === '1,2,3'); run(0.3, null, 1); yes('Faultline: the third crack does not reach a neighbour out of the ring', C2.sunderN > 0 || lost(C2) > 0 || C3.sunderN > 1);
    for (const n of [1, 2, 3]) { set([['nova', 1]]); F.w('nova')._cd = 99; const e = foe(80, 0, { sunderT: 9, sunderN: n }); G.beams.length = 0; const z = N.p2b; ok('Faultline: ' + n + ' cracks', z.crackAmp(e), 1 + 0.2 * n); }

    // Rail Beam: the beam stays, goes with the ship and turns against the clock; three beams for three foes, all three for one
    for (const [fr, rm] of [[1, 1], [2, 1], [1, 1.4], [2.6, 1.4]]) { set([W('laser', 5, 'lance', 1)], { fireRateMult: fr, rangeMult: rm }); foe(0, 150); run(3, () => (G.beams.length ? 1 : 0), 1); const b = G.beams[0]; let sum = 0, a = Math.atan2(b.y2 - b.y1, b.x2 - b.x1), n = 1, stuck = 0; ok('Pulsar starts at its foe', a, Math.PI / 2, 0.05); const go = run(9, () => { if (!G.beams.includes(b)) return 1; P.x += 1; const c = Math.atan2(b.y2 - b.y1, b.x2 - b.x1); sum += wrap(c - a); a = c; n++; if (Math.hypot(b.x1 - P.x, b.y1 - P.y) > 6) stuck++; }, 1);
      ok('Pulsar, fire ×' + fr + ' range ×' + rm + ': seconds', n / 60, 2 * (1 + (fr - 1 + rm - 1) / 2), 0.06); ok('… its way, in circles', -sum / Math.PI / 2, 0.27 * rm, 0.012); yes('Pulsar: the beam does not go with the ship', !stuck); said.push('Pulsar ' + (n / 60).toFixed(1) + ' s ' + Math.round(-sum * 57.3) + '°'); }
    set([W('laser', 5, 'prism', 0)]); const P1 = foe(150, 0); run(3, () => (lost(P1) > 0 ? 1 : 0), 1); const lone = lost(P1); set([W('laser', 5, 'prism', 0)]); const PP = [foe(150, 0), foe(-80, 130), foe(-80, -130)]; run(3, () => (lost(PP[0]) > 0 ? 1 : 0), 1); ok('Prism Array: a lone foe against one of three', lone / lost(PP[0]), 3, 0.01); yes('Prism Array: not every one of three foes is hit', PP.every(e => lost(e) > 0));
    set([W('laser', 5, 'prism', 1)]); const GR = [foe(150, 0), foe(-80, 130), foe(-80, -130), foe(200, 150), foe(-200, 190), foe(-200, -190)]; run(3, () => (lost(GR[0]) > 0 ? 1 : 0), 1); const g0 = GR.map(lost); yes('Live Grid: beams ' + G.beams.filter(b => !b.arc).length + ', arcs ' + G.beams.filter(b => b.arc).length, G.beams.filter(b => !b.arc).length === 3 && G.beams.filter(b => b.arc).length === 3); F.w('laser')._cd = 9; run(1.2, null, 1); yes('Live Grid: the net does not burn', GR.slice(3).every((e, i) => lost(e) > g0[i + 3]));

    // Aegis Shield: a half circle of a wave to where the hit came from, shot or touch
    for (const by of ['shot', 'touch']) { set([W('shield', 5, 'mirror', 1)], { invuln: 0 }); const ring = []; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.26; ring.push([a, foe(Math.cos(a) * 120, Math.sin(a) * 120)]); } const out1 = foe(300, 300), late = shot(200, 60, -10, 0, ring[0][1]); run(0.05, null); if (by === 'shot') shot(40, 0, -300, 0, ring[0][1]); else foe(30, 0, { stay: 1 }); let turned = 0; run(1.2, () => { if (G.bullets.length) turned = Math.max(turned, G.bullets.length); });
      const hit = ring.filter(q => lost(q[1]) > 0), front = ring.filter(q => Math.cos(q[0]) > 0); yes('Riposte Field, ' + by + ': ' + hit.length + ' of 12 foes hit, ' + front.length + ' stand in the half circle', hit.length === front.length && hit.every(q => Math.cos(q[0]) > 0)); const d = front.map(q => Math.hypot(q[1].x, q[1].y) - 120), rest = ring.filter(q => Math.cos(q[0]) <= 0).map(q => Math.hypot(q[1].x, q[1].y) - 120);
      yes('Riposte Field, ' + by + ': thrown ' + d.map(x => x.toFixed()).join(), Math.min(...d) > 150); yes('… and foes behind the ship moved', Math.max(...rest.map(Math.abs)) < 1); yes('… a foe beyond its reach is hit', lost(out1) === 0); yes('Riposte Field, ' + by + ': ' + turned + ' shots turned', turned >= (by === 'shot' ? 2 : 1) && late.dead); if (by === 'touch') said.push('thrown ' + Math.round(Math.min(...d)) + ' px'); }
    // … and the ram: five foes to a charge, no harm from them; whoever touches the flying ship from behind takes the rest of the charge in one blow; standing still it blocks like any shield; the comet with three charges up
    set([W('shield', 4, 'ram', 0)], { invuln: 0 }); tick(); const c0 = P.shield; key('ArrowRight', 1); const row = [0, 1, 2, 3, 4].map(i => foe(80 + i * 70, 6)); let hp = P.hp; run(2.2, null); key('ArrowRight', 0); yes('Ram Plate: ' + row.filter(e => lost(e) > 0).length + ' of 5 foes rammed', row.every(e => lost(e) > 0)); ok('Ram Plate: charges for five foes', c0 - P.shield, 1); ok('Ram Plate: hull lost', hp - P.hp, 0); yes('Ram Plate: thrown to ' + row.map(e => Math.round(Math.abs(e.y))).join(), row.every(e => Math.abs(e.y) > 60));
    set([W('shield', 4, 'ram', 0)], { invuln: 0 }); tick(); foe(-30, 0); run(0.1, null); ok('Ram Plate, touched from behind: charges', P.shieldMax - P.shield, 1); set([W('shield', 4, 'ram', 0)], { invuln: 0 }); tick(); const st = foe(30, 0); run(0.1, null); yes('Ram Plate rams while the ship stands', lost(st) === 0 && P.shieldMax - P.shield === 1);
    set([W('shield', 4, 'ram', 0)], { invuln: 0 }); tick(); key('ArrowRight', 1); const soft = foe(70, 0); run(0.6, () => (lost(soft) > 0 ? 1 : 0)); const blow = lost(soft); key('ArrowRight', 0);
    for (const used of [0, 2]) { set([W('shield', 4, 'ram', 0)], { invuln: 0 }); tick(); key('ArrowRight', 1); run(0.05, null); P.ram = used; const c2 = P.shield, back = foe(P.x - 24, P.y + 4); hp = P.hp; run(0.3, () => (lost(back) > 0 ? 1 : 0)); const gone = c2 - P.shield, x0 = back.x - P.x; run(0.3, null); key('ArrowRight', 0);
      ok('Ram Plate, touched from behind in flight, ' + used + ' blows used: charges', gone, 1); ok('… blows in one', lost(back) / blow, 5 - used); ok('… the next charge starts afresh', P.ram, 0); ok('… hull lost', hp - P.hp, 0); yes('… the foe is thrown ' + Math.round(x0 - (back.x - P.x)) + ' px back', back.x - P.x < x0 - 60); }
    set([W('shield', 4, 'ram', 0)], { invuln: 0 }); tick(); key('ArrowRight', 1); const chief = foe(90, 0, { boss: true, mass: 30, r: 50 }); run(0.4, null); key('ArrowRight', 0); ok('Ram Plate against a boss: charges', P.shieldMax - P.shield, 1); ok('Ram Plate against a boss: blows in one', lost(chief) / blow, 5); said.push('a boss takes ' + (lost(chief) / blow).toFixed(1) + ' blows for a charge');
    for (const n of [2, 3]) { set([W('shield', 6, 'ram', 1)], { invuln: 0 }); tick(); P.shield = n; P.shieldCD = 9; tick(); yes('Comet Hull, ' + n + ' charges up: the bow ' + (P.hot ? 'glows' : 'does not glow'), P.hot === n > 2); key('ArrowRight', 1); foe(70, 0); run(0.5, () => (P.comet > 0 ? 1 : 0)); key('ArrowRight', 0); yes('Comet Hull with ' + n + ' charges ' + (P.comet > 0 ? 'starts' : 'does not start'), P.comet > 0 === n > 2); }
    set([W('shield', 6, 'ram', 1)], { invuln: 0 }); tick(); const c1 = P.shield; key('ArrowRight', 1); foe(70, 0); run(0.5, () => (P.comet > 0 ? 1 : 0)); yes('Comet Hull does not start with full charges', P.comet > 1); ok('Comet Hull: charges', c1 - P.shield, 2); const crowd = [0, 1, 2, 3, 4, 5].map(i => foe(P.x + 80 + i * 40, (i & 1 ? 20 : -20))); hp = P.hp; run(1.5, null); key('ArrowRight', 0); yes('Comet Hull: ' + crowd.filter(e => lost(e) > 0).length + ' of 6 foes struck', crowd.every(e => lost(e) > 0)); ok('Comet Hull: hull lost', hp - P.hp, 0);
    return { out, said }; });
  // on the Last Line every foe is above the ship: from whichever side it starts, the beam goes across the field, and never below the horizon
  const q = await open(mk({}), { map: 'line' }); await q.evaluate(HELP);
  const l = await q.evaluate(() => { const N = NOVA, G = N.G, P = G.player, out = [], said = [];
    for (const rm of [1, 1.6]) for (const x of [-150, -30, 30, 150]) { F.arms([['laser', 5, { fork: 'lance', evolved: true }]]); Object.assign(P, { abil: [], mods: [], fireRateMult: 1, rangeMult: rm, maxHp: 1e9, hp: 1e9, invuln: 1e9 }); G.enemies.length = G.beams.length = 0; const e = Object.assign(N.spawnEnemy(5, 'grunt'), { hp: 1e9, maxHp: 1e9 }); let b = null, a = 0, sum = 0, low = -1;
      for (let i = 0; i < 400; i++) { G.waveT = 0; G.pendingLevels = P.xp = 0; for (let j = G.enemies.length - 1; j >= 0; j--) if (G.enemies[j] !== e) G.enemies.splice(j, 1); e.x = P.x + x; e.y = P.y - 120; N.step(1 / 60, 1); G.state = 'play'; if (!b) { b = G.beams[0]; if (!b) continue; a = Math.atan2(b.y2 - b.y1, b.x2 - b.x1); continue; } if (!G.beams.includes(b)) break; const c = Math.atan2(b.y2 - b.y1, b.x2 - b.x1); sum += Math.atan2(Math.sin(c - a), Math.cos(c - a)); a = c; low = Math.max(low, Math.sin(c)); }
      const u = Math.abs(Math.atan2(x, 120)), want = Math.min(0.27 * rm * Math.PI * 2, u + Math.PI / 2); if (!b || Math.abs(sum * (x < 0 ? 1 : -1) - want) > 0.08) out.push('Pulsar on the Last Line, foe at ' + x + ', range ×' + rm + ': turns ' + Math.round(sum * 57.3) + '°, not ' + (x < 0 ? '' : '-') + Math.round(want * 57.3) + '°'); if (low > 0.05) out.push('Pulsar on the Last Line, foe at ' + x + ', range ×' + rm + ': goes below the ship'); if (rm > 1) said.push(Math.round(sum * 57.3) + '°'); }
    return { out, said }; });
  l.out.forEach(fail); await q.done(); r.said.push('Last Line ' + l.said.join('/'));
  r.out.forEach(fail); await p.done(); return r.said.join(', ');
};

const FIT = (sel) => { const o = [], W = innerWidth, H = innerHeight, seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  for (const e of document.querySelectorAll(sel)) { if (!seen(e)) continue; const r = e.getBoundingClientRect(), n = (e.querySelector('h3, h4, b') || e).textContent.trim().slice(0, 18);
    if (r.left < -1 || r.right > W + 1) o.push(n + ' leaves the screen: ' + [r.left, r.right].map(Math.round)); if (e.matches('.card') && (r.bottom > H + 1 || r.top < -1)) o.push(n + ' below the edge: ' + [r.top, r.bottom].map(Math.round));
    for (const c of e.querySelectorAll('h3, p, .lvl, .tag-chip, .mate, .evo-way > b')) { if (!seen(c)) continue; const q = c.getBoundingClientRect(); if (q.left < r.left - 9 || q.right > r.right + 9 || q.bottom > r.bottom + 9 || q.top < r.top - 9) o.push(n + ': ' + (c.className || c.tagName) + ' out of its box ' + [q.left - r.left, r.right - q.right, q.top - r.top, r.bottom - q.bottom].map(Math.round)); if (c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).display !== 'inline' && !c.matches('.mate')) o.push(n + ': text cut in ' + (c.className || c.tagName)); }
    const k = e.querySelector('.mate'), h = e.querySelector('h3'), l = e.querySelector('.lvl'); if (k && h) for (const [x, w] of [[h, 'name'], [l, 'tag'], [e.querySelector('p'), 'text']]) { if (!x || !seen(x)) continue; const R = document.createRange(); R.selectNodeContents(x); const a = k.getBoundingClientRect(); for (const b of R.getClientRects()) if (b.width && a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2) { o.push(n + ': the partner covers the ' + w); break; } } }
  return o; };
// what slides in has to have arrived before it is measured, on a busy machine too: no animation with an end is still running
const rest = (p) => p.waitForFunction(() => !document.getAnimations().some(a => a.playState === 'running' && a.effect && isFinite(a.effect.getComputedTiming().endTime)), null, { timeout: 8000 }).catch(() => fail('the cards do not come to rest'));
T.looks = async () => {
  const SZ = [[390, 844], [360, 640], [320, 568], [640, 360], [1280, 800]], jobs = []; for (const th of args.look ? [args.look === 'original' ? '' : args.look] : ['', 'comic', 'tarot']) for (const s of SZ) jobs.push([th, s]); let n = 0;
  const one = async ([th, [w, h]]) => { const nm = (th || 'original') + ' ' + w, p = await open(mk({ theme: th, codex: { mods: [], forks: ['spread.breacher', 'spread.ricochet', 'orbit.bulwark', 'missile.cluster', 'laser.prism', 'laser.lance'], maxed: [], evos: ['missile.cluster', 'laser.prism', 'spread.breacher'] }, mastery: { evolved: ['missile', 'laser', 'spread'] } }), { w, h }); await p.evaluate(HELP);
    const look = async (what, sel) => { await p.waitForTimeout(650); await rest(p); const o = await p.evaluate(FIT, sel); if (o.length) fail(nm + ', ' + what + ': ' + o.slice(0, 4).join(' · ')); n++; if (args.shots) await p.screenshot({ path: path.join(args.shots, [th || 'original', w, what].join('-') + '.png') }); };
    await p.evaluate(() => { F.arms([['missile', 3]]); F.up('missile'); }); await look('locked', '#cards .card');
    await p.evaluate(() => { F.arms([['laser', 3], ['nova', 1]]); F.up('laser'); }); await look('open', '#cards .card');
    await p.evaluate(() => { F.arms([['missile', 5, { later: { lv: 5, had: [] } }], ['orbit', 4, { later: { lv: 4, had: [] } }]]); F.deal([{ kind: 'wnew', key: 'shield' }, { kind: 'wnew', key: 'spread' }, { kind: 'wlvl', key: 'missile' }]); }); await look('partner', '#cards .card');
    await p.evaluate(() => { F.arms([['missile', 5, { fork: 'cluster' }], ['laser', 2], ['orbit', 2]]); document.getElementById('pauseBtn').click(); NOVA.p35b.openBuild('combos'); }); await look('pause', '.bv-combo'); if (!(await p.evaluate(() => document.querySelectorAll('.bv-combo .mate').length))) fail(nm + ': no partner in the pause guide');
    await p.done();
    const q = await open(mk({ theme: th, codex: { mods: [], forks: ['spread.breacher', 'missile.cluster', 'laser.prism'], maxed: [], evos: ['missile.cluster'] }, mastery: { evolved: ['missile'] } }), { w, h, run: 0 }); await q.evaluate(() => { document.getElementById('metaBtn').click(); const e = document.getElementById('evoCodex'); e.scrollIntoView({ block: 'start' }); }); await q.waitForTimeout(650); await rest(q);
    const o = await q.evaluate(FIT, '#evoCodex .evo-row'); if (o.length) fail(nm + ', codex: ' + o.slice(0, 4).join(' · ')); n++; if (args.shots) await q.screenshot({ path: path.join(args.shots, [th || 'original', w, 'codex'].join('-') + '.png') });
    const tip = await q.evaluate(() => { const m = document.querySelectorAll('#evoCodex .codex-mod'), say = (i) => { m[i].click(); return document.getElementById('toast').textContent.trim(); }, at = Array.from(m).map((e, i) => e.querySelector('.mate') ? i : -1).filter(i => i >= 0); return [at.length].concat(at.map(say)); });
    if (J(tip) !== J([3, 'Needs the Scatter Cannon.', 'Cluster Warheads · Every missile breaks into three. Needs the Rail Beam.', 'Needs the Aegis Shield.'])) fail(nm + ', the partners in the codex: ' + J(tip)); await q.done(); };
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await one(jobs.shift()); })); return n + ' screens';
};

// every line of text of a card against the card's own edge: a line may not touch it (INK px), whatever its element says about its width. Four cards on a phone
// show two lines and "…"; what lies under that (box) is not seen
const LINES = (box0) => { const o = [], INK = 3, box = (c) => { const k = c.closest('p'); return k && getComputedStyle(k).overflow === 'hidden' ? k.getBoundingClientRect().bottom : 1e9; }; for (const e of document.querySelectorAll(box0 || '#cards .card')) { const r = e.getBoundingClientRect(); if (!r.width) continue; if (r.bottom > innerHeight + 1 || r.top < -1) o.push('below the edge'); const q0 = e.querySelector('p'), s0 = q0 && getComputedStyle(q0); if (q0 && s0.overflow === 'hidden' && s0.display === 'block' && q0.scrollHeight > q0.clientHeight + 1) o.push('text cut at its foot: ' + q0.textContent.trim().slice(0, 30)); if (!q0 || q0.textContent.trim().length < 8) o.push('no text: ' + e.textContent.trim().slice(0, 30));
  for (const c of e.querySelectorAll('h3, p, .lvl, .th-num, .tag-chip')) { const R = document.createRange(); R.selectNodeContents(c); for (const q of R.getClientRects()) if (q.width > 1 && q.top < box(c) - 2 && (q.left < r.left + INK || q.right > r.right - INK || q.bottom > r.bottom - 1)) { o.push((c.className || c.tagName).toLowerCase() + ' “' + c.textContent.trim().slice(0, 30) + '” ' + [q.left - r.left, r.right - q.right, r.bottom - q.bottom].map(Math.round).join('/')); break; } } } return o; };
const STATS = (() => { const g = require('fs').readFileSync(path.join(__dirname, '..', '..', 'game.js'), 'utf8'), L = []; for (const [a, z] of [['const STAT_UPS = [', '\n];'], ['function phase2AmpCards()', '\n}'], ['const P3_CARDS = [', '\n];']]) { const i = g.indexOf(a), t = g.slice(i, g.indexOf(z, i)); for (const m of t.matchAll(/^\s*\{ key:'(\w+)'/gm)) L.push(m[1]); } return L; })();      // the passives, from the three tables in the game
T.cards = async () => {
  if (STATS.length < 18) fail('only ' + STATS.length + ' passives found: ' + STATS.join());
  const SZ = [[390, 844], [360, 640], [320, 568], [640, 360], [1280, 800]], jobs = []; for (const th of args.look ? [args.look === 'original' ? '' : args.look] : ['', 'comic', 'tarot']) for (const s of SZ) jobs.push([th, s]); let n = 0;
  const one = async ([th, [w, h]]) => { const nm = (th || 'original') + ' ' + w, p = await open(mk({ theme: th }), { w, h }); await p.evaluate(HELP); await p.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' }); const seen = new Set();
    // every weapon new, then with each form at levels 1 to 6; every passive new and at its second level
    const all = await p.evaluate((S) => { const K = Object.keys(NOVA.p2b.FORKS), L = K.map(k => ['wnew', k]); for (const k of K) for (const f of [null].concat(NOVA.p2b.FORKS[k].map(f => f.id))) for (let l = f ? 4 : 1; l < (f ? 7 : 4); l++) L.push(['wlvl', k, l, f]); for (const s of S) L.push(['stat', s, 0], ['stat', s, 1]); return L; }, STATS);
    for (const size of [3, 4]) for (let i = 0; i < all.length; i += size) { const hand = all.slice(i, i + size); while (hand.length < size) hand.push(all[hand.length]);
      await p.evaluate((H) => { const W = [], P = {}; for (const c of H) if (c[0] === 'wlvl' && !W.some(w => w[0] === c[1])) W.push([c[1], c[2], c[3] ? { fork: c[3] } : {}]); F.arms(W.length ? W : [['blaster', 1]]); for (const c of H) if (c[0] === 'stat' && c[2]) NOVA.applyCard({ kind: 'stat', key: c[1] }); F.deal(H.map(c => ({ kind: c[0], key: c[1] }))); }, hand);
      await p.waitForTimeout(30); const o = await p.evaluate(LINES); n++; let k = 0; for (const m of o) if (!seen.has(m)) { seen.add(m); k++; fail(nm + ', ' + size + ' cards: ' + m); } if (k && args.shots) await p.screenshot({ path: path.join(args.shots, ['cards', th || 'original', w, size, i].join('-') + '.png') }); }
    // and every module, three to a cache: whoever has all the others on board is offered exactly these
    const mods = await p.evaluate(() => { document.getElementById('levelup').classList.add('hidden'); NOVA.G.state = 'play'; NOVA.G.pendingLevels = 0; const M = NOVA.p2.MODULES, K = Object.keys(M); NOVA.save.unlocks = Object.assign({}, NOVA.save.unlocks, { mod: K, module: K }); F.arms([['blaster', 2], ['nova', 1], ['orbit', 1]]); const P = NOVA.G.player; P.crit = 0.5; return K; }), met = new Set();
    for (let i = 0; i < mods.length; i += 3) { const g = mods.slice(i, i + 3), got = await p.evaluate(([g, K]) => { NOVA.G.player.mods = K.filter(k => !g.includes(k)); NOVA.p2.openCache('S'); return NOVA.G.cacheCards.map(c => c.key || c.kind); }, [g, mods]); await p.waitForTimeout(30); got.forEach(k => met.add(k)); const o = await p.evaluate(LINES, '#cacheCards .card'); n++; let k = 0; for (const m of o) if (!seen.has(m)) { seen.add(m); k++; fail(nm + ', cache: ' + m); } if (k && args.shots) await p.screenshot({ path: path.join(args.shots, ['cache', th || 'original', w, i].join('-') + '.png') });
      await p.evaluate(() => { NOVA.p2.pickCache(-1); NOVA.G.player.mods = []; NOVA.G.state = 'play'; }); }
    const left = mods.filter(k => !met.has(k)); if (left.length) fail(nm + ': never seen in a cache: ' + left.join());
    await p.done(); };
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await one(jobs.shift()); })); return n + ' hands';
};

(async () => {
  browser = await chromium.launch(); const only = args.only ? args.only.split(',') : Object.keys(T);
  for (const k of only) { const t0 = Date.now(), n0 = bad.length; let s = ''; try { s = await T[k](); } catch (e) { fail(k + ': ' + (e && e.message || e)); } console.log((bad.length > n0 ? 'FAIL ' : 'PASS ') + k.padEnd(8) + (s || '') + '  ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
  await browser.close(); for (const m of bad.slice(0, 40)) console.log('  ' + m); if (bad.length > 40) console.log('  … and ' + (bad.length - 40) + ' more'); process.exit(bad.length ? 1 : 0);
})();
