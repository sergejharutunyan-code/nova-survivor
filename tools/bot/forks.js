// Release 4.0: the choice of a form, and the partner weapons some forms need.  node tools/bot/forks.js [--only rules,choice,deal,looks] [--look original|comic|tarot] [--file FILE.html] [--shots DIR]
// rules   the table: every weapon has a free form, the weapons of the first ship only free ones, a partner never comes with a dearer ship than the weapon itself
// choice  for each form with a partner: locked without it (a tap does nothing), "Not yet" exactly as long as the partner can still come (free slot, owned ship, not
//         banished, lent in a weekly run), the question returns with the partner, with a level and with the complete recipe, and with the partner the form can be taken
// deal    a partner that is waited for turns up more often; its card says what it opens, but only for a weapon that waits or a form flown before
// looks   the fork screen, the partner's card, Combos and the pause in three looks on five screens: nothing is cut off, covered or out of its box
// Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + (args.file ? path.resolve(args.file) : path.join(__dirname, '..', '..', 'index.html'));
const D = new Date(), TODAY = [D.getFullYear(), D.getMonth() + 1, D.getDate()].map(n => String(n).padStart(2, '0')).join('-');
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 400, muted: 1, ships: ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, p35: { k2: 1, n35: { shown: 1 } }, skipV: 3,
  unlocks: { look: ['comic', 'tarot'] }, fs: { boss: 1, death: 1, hint: 1, dot: 0 }, guide: { n40: 1 }, lifeStats: { runs: 9, kills: 900, bosses: 9, bestWave: 40 }, exp: { clears: 1 }, maps: { frontier: { w: 40, c: 1, t: 700, open: 1 } } };
const mk = (o) => Object.assign(JSON.parse(JSON.stringify(SAVE)), o), bad = [], fail = (m) => bad.push(m), J = JSON.stringify, KEY = 'nova_survivor_save_v2'; let browser;
async function open(save, o) {
  o = o || {}; const cx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: true, deviceScaleFactor: args.shots ? 2 : 1 }), p = await cx.newPage();
  p.on('pageerror', e => fail('page error: ' + e.message)); p.on('console', m => { if (m.type() === 'error') fail('console: ' + m.text()); });
  await p.addInitScript(([s, k]) => { try { if (!sessionStorage.kept) { localStorage.clear(); localStorage.setItem(k, s); sessionStorage.kept = 1; } } catch (_) {} }, [J(save), KEY]);
  await p.goto(url); await p.waitForFunction(() => window.NOVA && NOVA.guide && !document.getElementById('splash'), null, { timeout: 20000 }); p.done = () => cx.close();
  if (o.run !== 0) await p.evaluate(() => { NOVA.p5.force('frontier'); document.getElementById('playBtn').click(); const P = NOVA.G.player; P.maxHp = P.hp = 1e6; NOVA.G.waveT = 40; P.abil = []; });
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
  const order = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'], home = (k) => order.findIndex(s => (t.arms[s] || []).includes(k)); let n = 0;
  for (const k in t.o) { const mates = t.o[k].filter(f => f[1]); n += mates.length; if (t.o[k].length !== 2 || mates.length > 1) fail(k + ': ' + J(t.o[k])); if (home(k) === 0 && mates.length) fail(k + ' is a weapon of the first ship and asks for a partner'); if (home(k) < 0) fail(k + ' comes with no ship');
    for (const f of mates) { if (f[1] === k || !t.o[f[1]]) fail(k + '.' + f[0] + ': no such partner ' + f[1]); if (home(f[1]) >= home(k)) fail(k + '.' + f[0] + ': its partner ' + f[1] + ' comes with a ship as dear or dearer'); } }
  if (J(t.o.orbit) !== '[["bulwark","shield","Citadel"],["twin","","Halo of Ruin"]]') fail('Bulwark Ring: ' + J(t.o.orbit)); return n + ' of 14 forms have a partner: ' + Object.keys(t.o).map(k => t.o[k].filter(f => f[1]).map(f => f[0] + ' + ' + f[1]).join()).filter(Boolean).join(', ');
};

T.choice = async () => {
  const p = await open(mk({})), is = (what, a, b) => { if (J(a) !== J(b)) fail(what + ': ' + J(a) + ', not ' + J(b)); }; await p.evaluate(HELP);
  const L = await p.evaluate(() => { const L = []; for (const k in NOVA.p2b.FORKS) { const F = NOVA.p2b.FORKS[k], f = F.find(x => x.needs); L.push([k, F.map(x => x.id), f ? f.id : '', f ? f.needs : '', f ? NOVA.WEAPONS[f.needs].name : '', NOVA.p2.EVO_RECIPES[k].stat]); } return L; });
  for (const [k, ids, f, mate, name, stat] of L) {
    const free = ids.find(x => x !== f), others = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'].filter(x => x !== k && x !== mate), at = (o) => ids.map(x => x + (x === f && !o ? '-' : '')).join();
    const go = (a, x) => p.evaluate(([a, x]) => { F.arms(a); if (x) (new Function(x))(); F.up(a[0][0]); return F.hand(); }, [a, x || '']);
    if (!f) { is(k + ' alone', await go([[k, 3]]), ids.join()); continue; }
    is(k + ', no partner', await go([[k, 3]]), at(0) + ',later');
    const c = await p.evaluate((f) => { const i = NOVA.G.pendingCards.findIndex(c => c.fork === f), e = document.querySelectorAll('#cards .card')[i]; F.tap(f); return [e.querySelector('p').textContent, e.querySelector('.lvl').textContent, !!e.querySelector('.mate svg'), e.classList.contains('is-off'), F.hand() !== '']; }, f);
    is(k + ', the locked card', c, ['Needs the ' + name + '.', 'LOCKED', true, true, true]); if (await p.evaluate((k) => F.w(k).fork, k)) fail(k + ': a tap on the locked card took a form');
    // "Not yet": quiet until something changes, then with every level, with the recipe and with the partner
    is(k + ', Not yet', await p.evaluate((k) => { F.tap('later'); const w = F.w(k); return [NOVA.G.state, !!w.later, w.fork || '']; }, k), ['play', true, '']);
    is(k + ', another card meanwhile', await p.evaluate(() => { NOVA.G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: 'speed' }); return F.hand(); }), '');
    is(k + ', next level', await p.evaluate((k) => { F.up(k); const h = F.hand(); F.tap('later'); return h; }, k), at(0) + ',later');
    is(k + ', complete recipe', await p.evaluate(([k, s]) => { const P = NOVA.G.player; P.statLvl[s] = 2; NOVA.G.pendingLevels = 1; NOVA.applyCard({ kind: 'stat', key: s }); const h = F.hand(); if (h) F.tap('later'); P.statLvl[s] = 0; return h; }, [k, stat]), at(0) + ',later');
    is(k + ', the partner comes', await p.evaluate((m) => { NOVA.G.pendingLevels = 1; NOVA.applyCard({ kind: 'wnew', key: m }); return F.hand(); }, mate), at(1));
    is(k + ', taken', await p.evaluate(([k, f]) => { F.tap(f); const w = F.w(k); return [w.fork, !!w.later, NOVA.G.state, NOVA.save.codex.forks.includes(k + '.' + f)]; }, [k, f]), [f, false, 'play', true]);
    is(k + ', partner on board', await go([[k, 3], [mate, 1]]), at(1));
    // no way for the partner to come: no "Not yet", and the free form is there
    is(k + ', no slot free', await go([[k, 3], [others[0], 1], [others[1], 1], [others[2], 1]]), at(0)); is(k + ', the free form', await p.evaluate(([k, f]) => { F.tap(f); return F.w(k).fork; }, [k, free]), free);
    is(k + ', partner banished', await go([[k, 3]], "NOVA.G.banished.add('wn." + mate + "')"), at(0));
  }
  await p.done();
  // a pilot who does not own the partner's ship; a weekly run that lends the partner or does not
  const q = await open(mk({ ships: ['vanguard', 'specter'], ship: 'specter' })); await q.evaluate(HELP); is('no Reaper', await q.evaluate(() => { F.arms([['missile', 3]]); F.up('missile'); const c = NOVA.G.pendingCards.find(c => c.off); return [F.hand(), c.desc]; }), ['hunter,cluster-', 'Needs the Scatter Cannon. It comes with the Reaper.']); await q.done();
  return L.filter(x => x[2]).length + ' forms with a partner, eleven situations each';
};

T.deal = async () => {
  const p = await open(mk({})); await p.evaluate(HELP);
  const r = await p.evaluate(() => { const N = 1500, share = (later) => { F.arms([['spread', 5, later ? { later: { lv: 5, had: false, met: false } } : {}], ['blaster', 2]]); let n = 0; for (let i = 0; i < N; i++) if (NOVA.rollCards().some(c => c.kind === 'wnew' && c.key === 'shield')) n++; return n / N; };
    const tag = (o, forks) => { F.arms([['spread', 5, o], ['blaster', 2]]); NOVA.save.codex.forks = forks; if (!F.deal([{ kind: 'wnew', key: 'shield' }, { kind: 'wnew', key: 'nova' }, { kind: 'stat', key: 'dmg' }])) return ['no level-up']; return Array.from(document.querySelectorAll('#cards .card')).map(e => { const c = e.querySelector('.k-mate'); return c ? c.textContent.trim() : ''; }); };
    return { a: share(0), b: share(1), t: [tag({}, []), tag({ later: { lv: 5 } }, []), tag({}, ['spread.breacher']), tag({ fork: 'ricochet' }, ['spread.breacher'])] }; });
  if (!(r.b > r.a * 1.7 && r.b > 0.3 && r.b < 0.75)) fail('the waited-for partner is in ' + (r.b * 100).toFixed(0) + '% of the hands, else in ' + (r.a * 100).toFixed(0) + '%');
  if (J(r.t) !== J([['', '', ''], ['Opens Breacher', '', ''], ['Opens Breacher', '', ''], ['', '', '']])) fail('the hint on the card: ' + J(r.t)); await p.done(); return 'the Shield in ' + (r.a * 100).toFixed(0) + '% of the hands, in ' + (r.b * 100).toFixed(0) + '% while a weapon waits for it';
};

const FIT = (sel) => { const o = [], W = innerWidth, H = innerHeight, seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  for (const e of document.querySelectorAll(sel)) { if (!seen(e)) continue; const r = e.getBoundingClientRect(), n = (e.querySelector('h3, h4, b') || e).textContent.trim().slice(0, 18);
    if (r.left < -1 || r.right > W + 1) o.push(n + ' leaves the screen: ' + [r.left, r.right].map(Math.round)); if (e.matches('.card') && (r.bottom > H + 1 || r.top < -1)) o.push(n + ' below the edge: ' + [r.top, r.bottom].map(Math.round));
    for (const c of e.querySelectorAll('h3, p, .lvl, .tag-chip, .mate, .evo-way > b')) { if (!seen(c)) continue; const q = c.getBoundingClientRect(); if (q.left < r.left - 9 || q.right > r.right + 9 || q.bottom > r.bottom + 9 || q.top < r.top - 9) o.push(n + ': ' + (c.className || c.tagName) + ' out of its box ' + [q.left - r.left, r.right - q.right, q.top - r.top, r.bottom - q.bottom].map(Math.round)); if (c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).display !== 'inline' && !c.matches('.mate')) o.push(n + ': text cut in ' + (c.className || c.tagName)); }
    const k = e.querySelector('.mate'), h = e.querySelector('h3'), l = e.querySelector('.lvl'); if (k && h) for (const [x, w] of [[h, 'name'], [l, 'tag'], [e.querySelector('p'), 'text']]) { if (!x || !seen(x)) continue; const R = document.createRange(); R.selectNodeContents(x); const a = k.getBoundingClientRect(); for (const b of R.getClientRects()) if (b.width && a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2) { o.push(n + ': the partner covers the ' + w); break; } } }
  return o; };
T.looks = async () => {
  const SZ = [[390, 844], [360, 640], [320, 568], [640, 360], [1280, 800]], jobs = []; for (const th of args.look ? [args.look === 'original' ? '' : args.look] : ['', 'comic', 'tarot']) for (const s of SZ) jobs.push([th, s]); let n = 0;
  const one = async ([th, [w, h]]) => { const nm = (th || 'original') + ' ' + w, p = await open(mk({ theme: th, codex: { mods: [], forks: ['spread.breacher', 'spread.ricochet', 'orbit.bulwark', 'missile.cluster', 'laser.chain', 'laser.lance'], maxed: [], evos: ['missile.cluster', 'laser.chain', 'spread.breacher'] }, mastery: { evolved: ['missile', 'laser', 'spread'] } }), { w, h }); await p.evaluate(HELP);
    const look = async (what, sel) => { await p.waitForTimeout(650); const o = await p.evaluate(FIT, sel); if (o.length) fail(nm + ', ' + what + ': ' + o.slice(0, 4).join(' · ')); n++; if (args.shots) await p.screenshot({ path: path.join(args.shots, [th || 'original', w, what].join('-') + '.png') }); };
    await p.evaluate(() => { F.arms([['missile', 3]]); F.up('missile'); }); await look('locked', '#cards .card');
    await p.evaluate(() => { F.arms([['laser', 3], ['nova', 1]]); F.up('laser'); }); await look('open', '#cards .card');
    await p.evaluate(() => { F.arms([['spread', 5, { later: { lv: 5 } }], ['orbit', 4, { later: { lv: 4 } }]]); F.deal([{ kind: 'wnew', key: 'shield' }, { kind: 'wlvl', key: 'spread' }, { kind: 'stat', key: 'dmg' }]); }); await look('partner', '#cards .card');
    await p.evaluate(() => { F.arms([['missile', 5, { fork: 'cluster' }], ['spread', 2], ['orbit', 2]]); document.getElementById('pauseBtn').click(); NOVA.p35b.openBuild('combos'); }); await look('pause', '.bv-combo'); if (!(await p.evaluate(() => document.querySelectorAll('.bv-combo .mate').length))) fail(nm + ': no partner in the pause guide');
    await p.done();
    const q = await open(mk({ theme: th, codex: { mods: [], forks: ['spread.breacher', 'missile.cluster', 'laser.chain'], maxed: [], evos: ['missile.cluster'] }, mastery: { evolved: ['missile'] } }), { w, h, run: 0 }); await q.evaluate(() => { document.getElementById('metaBtn').click(); const e = document.getElementById('evoCodex'); e.scrollIntoView({ block: 'start' }); }); await q.waitForTimeout(650);
    const o = await q.evaluate(FIT, '#evoCodex .evo-row'); if (o.length) fail(nm + ', codex: ' + o.slice(0, 4).join(' · ')); n++; if (args.shots) await q.screenshot({ path: path.join(args.shots, [th || 'original', w, 'codex'].join('-') + '.png') });
    const tip = await q.evaluate(() => { const m = document.querySelectorAll('#evoCodex .codex-mod'), say = (i) => { m[i].click(); return document.getElementById('toast').textContent.trim(); }, at = Array.from(m).map((e, i) => e.querySelector('.mate') ? i : -1).filter(i => i >= 0); return [at.length, say(at[0]), say(at[2])]; });
    if (J(tip) !== J([4, 'Breacher · A narrow cone, twice as hard up close. Needs the Aegis Shield.', 'Needs the Aegis Shield.'])) fail(nm + ', the partners in the codex: ' + J(tip)); await q.done(); };
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await one(jobs.shift()); })); return n + ' screens';
};

(async () => {
  browser = await chromium.launch(); const only = args.only ? args.only.split(',') : Object.keys(T);
  for (const k of only) { const t0 = Date.now(), n0 = bad.length; let s = ''; try { s = await T[k](); } catch (e) { fail(k + ': ' + (e && e.message || e)); } console.log((bad.length > n0 ? 'FAIL ' : 'PASS ') + k.padEnd(8) + (s || '') + '  ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s'); }
  await browser.close(); for (const m of bad.slice(0, 40)) console.log('  ' + m); if (bad.length > 40) console.log('  … and ' + (bad.length - 40) + ' more'); process.exit(bad.length ? 1 : 0);
})();
