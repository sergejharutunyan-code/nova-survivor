// Release 4.0: one introduction per screen, and Settings → Guide.  node tools/bot/guide.js [--root DIR] [--file nova-survivor.html] [--only saves,once,run,book,fits]
// saves   who gets which introductions and the note "New in 4.0": a new player, a player of 3.5, damaged and later saves (two boots each)
// once    every menu screen introduces itself on the first visit and only then, in all three looks, and the card is on top and closes; a tab in passing is not a visit
// run     the lines of the first level-up, the first fork and the first cache, and none the second time
// book    every chapter opens, its numbers are those of the game, no recipe and no hostile that was not met is given away, the pictures are drawn
// fits    the cards and the Guide on five screen sizes: nothing wider than the screen, every button big enough
// Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + path.join(path.resolve(args.root || path.join(__dirname, '..', '..')), args.file || 'index.html');
const D = new Date(), TODAY = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 400, crateKeys: 1, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, skipV: 3, unlocks: { look: ['comic', 'tarot'] }, fs: { boss: 1, death: 1, hint: 1, dot: 0 },
  lifeStats: { runs: 9, kills: 900, bosses: 9, bestWave: 40 }, exp: { clears: 1 }, maps: { frontier: { w: 40, c: 1, t: 700, open: 1 }, veil: { w: 14, c: 0, open: 1 } } };
const TITLE = Object.fromEntries(Array.from(require('fs').readFileSync(path.join(__dirname, '..', '..', 'game.js'), 'utf8').matchAll(/\{ key:'(\w+)',\s+icon:'\w+',\s+title:'([^']+)'/g)).map(m => [m[1], m[2]]));      // the passives' names, from the tables in the game
const mk = (o) => Object.assign(JSON.parse(JSON.stringify(SAVE)), o), bad = [], fail = (m) => bad.push(m), J = JSON.stringify, KEY = 'nova_survivor_save_v2';
let browser;
async function open(save, o) {
  o = o || {}; const cx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: true }), page = await cx.newPage();
  page.on('pageerror', e => fail('page error: ' + e.message)); page.on('console', m => { if (m.type() === 'error') fail('console: ' + m.text()); });
  await page.addInitScript(([s, k]) => { try { window.FRESH = !localStorage.getItem('t_kept'); if (window.FRESH) { localStorage.clear(); if (s) localStorage.setItem(k, s); localStorage.setItem('t_kept', '1'); } } catch (_) {} }, [save ? J(save) : '', KEY]);
  await page.goto(url); await ready(page); page.done = () => cx.close(); return page;
}
const ready = (p) => p.waitForFunction(() => window.NOVA && NOVA.guide && !document.getElementById('splash'), null, { timeout: 20000 });
const up = (p) => p.evaluate(() => Array.from(document.querySelectorAll('.screen.overlay:not(.hidden)')).map(e => e.id).join());
const T = {};

T.saves = async () => {
  const OLD = await (async () => { const p = await open(null), r = await p.evaluate(() => Object.keys(NOVA.guide.INTRO).filter(k => !NOVA.guide.INTRO[k][2])); await p.done(); return r; })(), X = '<img src=x onerror="window.__xss=1">';
  const CASES = [   // [name, the save, the introductions that count as seen, is there a note]
    ['a new player', null, [], 0], ['no run yet', mk({ lifeStats: { runs: 0 } }), [], 0], ['a player of 3.5', mk({}), OLD, 1], ['a player of 3.5 who never read its note', mk({ p35: { k2: 1, s4: 1, n35: { back: 0 } } }), OLD, 1],
    ['the note was read', mk({ guide: { n40: 1 } }), OLD, 0], ['two introductions seen', mk({ guide: { seen: { hangar: 1, fork: 1 }, n40: 1 } }), ['hangar', 'fork'], 0], ['all forgotten again', mk({ guide: { seen: {}, n40: 1 } }), [], 0],
    ['a list, not a table', mk({ guide: { seen: ['hangar'], n40: 1 } }), OLD, 0], ['text', mk({ guide: X }), OLD, 1], ['junk among the keys', mk({ guide: { seen: { [X]: 1, 'a b': 1, abcdefghijklmnopqrst: 1, hangar: 0, store: 1 }, n40: 1 } }), ['store'], 0],
    ['a later version', mk({ guide: { seen: { hangar: 1, zebra9: 1 }, n40: 1 } }), ['hangar', 'zebra9'], 0]];
  const one = async ([name, s, seen, note], turn) => { const p = await open(s), look = async (n) => { await p.waitForTimeout(1900); const r = await p.evaluate(() => ({ seen: Object.keys(JSON.parse(localStorage.getItem('nova_survivor_save_v2')).guide.seen), t: document.getElementById('p35NoticeTitle').textContent.trim(), xss: window.__xss | 0 })), o = await up(p);
      if (J(r.seen.sort()) !== J(seen.slice().sort())) fail(name + n + ': seen ' + r.seen.join()); if (r.xss) fail(name + ': a script ran'); return [o, r.t]; };
    const a = await look(''); if ((a[0] === 'p35Notice' && /New in 4\.0/.test(a[1])) !== !!note) fail(name + ': the note ' + J(a)); if (note) await p.click('#p35NoticeOk');
    await p.reload(); await ready(p); if (await p.evaluate(() => window.FRESH)) { await p.done(); if (turn > 6) return fail(name + ': the browser lost its storage seven times'); return one([name, s, seen, note], (turn || 1) + 1); }      // headless Chromium sometimes starts a file:// reload without the storage: once more
    const b = await look(', second start'); if (/p35Notice/.test(b[0])) fail(name + ': the note came twice'); await p.done(); };
  await Promise.all([0, 1, 2].map(async () => { while (CASES.length) await one(CASES.shift()); })); return 'eleven saves, two starts each';
};

const WAYS = { hangar: ['hangar', 'hangarBtn'], upgrades: ['metashop', 'metaBtn'], loadout: ['stats', 'statsBtn'], missions: ['goals', 'goalsBtn', 'chal'], board: ['goals', 'goalsBtn', 'board'], weekly: ['goals', 'goalsBtn', 'week'], store: ['premiumshop', 'premiumBtn'], threat: ['runSetup', 'rungSetupBtn'], maps: ['mapsSheet', 'mapOpen'], log: ['flightLog', 'p4LogBtn'] };
const GO = ([id, btn, tab]) => { const $ = (x) => document.getElementById(x); if (btn === 'p4LogBtn') $('hangarBtn').click(); $(btn).click(); if (tab) document.querySelector('#goals [data-tab="' + tab + '"]').click(); };
const CARD = (id) => { const el = document.getElementById(id), c = el.querySelectorAll('.intro'); if (!c.length) return null; const b = c[0].querySelector('.intro-ok'), r = b.getBoundingClientRect(), k = c[0].getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { n: c.length, key: c[0].dataset.intro, text: c[0].querySelector('p').textContent, top: t === b, h: Math.round(r.height), x: [Math.round(k.left), Math.round(k.right)], w: innerWidth, wide: document.documentElement.scrollWidth - innerWidth, y: Math.round(r.bottom), vh: innerHeight }; };
const SHUT = () => { for (const id of ['flightLog', 'hangar', 'metashop', 'stats', 'goals', 'premiumshop', 'runSetup', 'mapsSheet']) { const e = document.getElementById(id); if (!e.classList.contains('hidden')) { const c = e.querySelector('[data-close="' + id + '"]'); if (c) c.click(); else e.classList.add('hidden'); } } };
T.once = async () => {
  await Promise.all(['', 'comic', 'tarot'].map(async (th) => { const nm = th || 'original', p = await open(mk({ theme: th, guide: { seen: {}, n40: 1 } }), {}); await p.waitForTimeout(300);
    const text = await p.evaluate(() => { const o = {}; for (const k in NOVA.guide.INTRO) o[k] = NOVA.guide.INTRO[k][1]; return o; }), seen = () => p.evaluate(() => Object.keys(NOVA.save.guide.seen));
    // the weekly tab at once: nobody read what stood on the tab before it
    await p.evaluate(GO, WAYS.weekly); await p.waitForTimeout(500); if (J(await seen()) !== '["weekly"]') fail(nm + ': the weekly tab marked ' + await seen()); await p.evaluate(SHUT); await p.waitForTimeout(350);
    for (const k in WAYS) { await p.evaluate(GO, WAYS[k]); await p.waitForTimeout(550); const c = await p.evaluate(CARD, WAYS[k][0]);
      if (k === 'weekly') { if (c) fail(nm + ': weekly twice'); } else if (!c || c.key !== k || c.n !== 1 || c.text !== text[k] || !c.top || c.h < 38 || c.wide > 0) fail(nm + ', ' + k + ': ' + J(c));
      else { await p.evaluate((id) => document.querySelector('#' + id + ' .intro-ok').click(), WAYS[k][0]); if (await p.evaluate(CARD, WAYS[k][0])) fail(nm + ', ' + k + ': "Got it" left the card'); }
      await p.evaluate(SHUT); await p.waitForTimeout(350); await p.evaluate(GO, WAYS[k]); await p.waitForTimeout(350); if (await p.evaluate(CARD, WAYS[k][0])) fail(nm + ', ' + k + ': a second time'); await p.evaluate(SHUT); await p.waitForTimeout(350); }
    // left without "Got it": the card is gone all the same. And the button of the Guide brings all of them back
    await p.evaluate(() => { document.getElementById('settingsBtn').click(); document.getElementById('setGuide').click(); document.getElementById('guideAgain').click(); document.querySelector('[data-close="guide"]').click(); document.querySelector('[data-close="settings"]').click(); });
    await p.waitForTimeout(400); await p.evaluate(GO, WAYS.hangar); await p.waitForTimeout(500); if (!(await p.evaluate(CARD, 'hangar'))) fail(nm + ': "Show the introductions again" does not'); await p.evaluate(SHUT); await p.waitForTimeout(350); await p.evaluate(GO, WAYS.hangar); await p.waitForTimeout(400); if (await p.evaluate(CARD, 'hangar')) fail(nm + ': the card came back after leaving');
    await p.done(); }));
  return Object.keys(WAYS).length + ' screens, three looks';
};

T.run = async () => { let n = 0;
  await Promise.all([['', 390, 844], ['comic', 390, 844], ['tarot', 640, 360]].map(async ([theme, w, h]) => { const nm = theme || 'original', p = await open(mk({ theme, guide: { seen: {}, n40: 1 } }), { w, h });
    const step = async (what, set, get, key) => { await p.evaluate(set); await p.waitForTimeout(500); const t = await p.evaluate(get), line = await p.evaluate((k) => NOVA.guide.INTRO[k][1], key); n++; return [t.indexOf(line) >= 0, t, what]; };
    await p.evaluate(() => { NOVA.p5.force('frontier'); document.getElementById('playBtn').click(); const P = NOVA.G.player; P.maxHp = P.hp = 1e6; NOVA.G.waveT = 40; });
    const lu = () => { const G = NOVA.G, P = G.player; document.getElementById('cache').classList.add('hidden'); P.weapons = [{ key: 'blaster', level: 1, _cd: 0 }]; G.state = 'play'; NOVA.p2.openCache('S'); G.pendingLevels = 1; NOVA.p2.pickCache(-1); }, fk = () => { const P = NOVA.G.player; P.weapons = [{ key: 'missile', level: 3, _cd: 0 }, { key: 'blaster', level: 2, _cd: 0 }]; NOVA.applyCard({ kind: 'wlvl', key: 'missile' }); },
      ch = () => { document.getElementById('levelup').classList.add('hidden'); NOVA.G.state = 'play'; NOVA.p2.openCache('S'); }, sub = () => document.getElementById('luSub').textContent, hint = () => { const e = document.getElementById('cacheHint'); return e.classList.contains('hidden') ? '' : e.textContent; };
    for (const [what, set, get, key] of [['cache', ch, hint, 'cache'], ['level-up', lu, sub, 'levelup'], ['fork', fk, sub, 'fork']]) { const a = await step(what, set, get, key), b = await step(what, set, get, key); if (!a[0] || b[0]) fail(nm + ', ' + what + ': ' + J([a, b])); if (what === 'level-up' && !/Weapons \d\/\d/.test(b[1])) fail(nm + ': the second level-up shows no slots: ' + b[1]); }
    await p.done(); }));
  return n + ' choices';
};

T.book = async () => {
  await Promise.all([[mk({ guide: { n40: 1 }, maps: {}, exp: {}, lifeStats: { runs: 1 } }), 'new'], [mk({ guide: { n40: 1 }, theme: 'tarot', maps: { frontier: { w: 81, c: 2, t: 700, open: 1 }, veil: { w: 41, c: 1, open: 1 }, line: { w: 12, open: 1 } }, p2w: { coinDoubler: 1 } }), 'old']].map(async ([s, who]) => {
    const p = await open(s); await p.evaluate(() => { document.getElementById('settingsBtn').click(); document.getElementById('setGuide').click(); }); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const L = Array.from(document.querySelectorAll('#guideList .gd')); L.forEach(d => { d.open = true; }); return L.map(d => [d.dataset.gd, d.querySelector('summary').textContent.trim(), d.querySelector('.gd-in').innerText.replace(/\s+/g, ' ').trim()]); }), all = r.map(c => c[2]).join('\n'), ch = (id) => (r.find(c => c[0] === id) || ['', '', ''])[2];
    if (r.length < 16 || r.some(c => !c[1] || c[2].length < 40)) fail(who + ': empty chapters ' + J(r.filter(c => c[2].length < 40))); if (/undefined|NaN|\[object|null/.test(all)) fail(who + ': ' + all.match(/.{40}(undefined|NaN|\[object|null).{0,20}/)[0]);
    // the numbers, against the game's own tables
    const G = await p.evaluate(() => { const N = NOVA, W = N.p4.weekly; return { keys: N.KEY_SOURCES, caps: [N.p35b.tables().CAP, N.p35b.tables().CAP_MAX], medals: (W.MEDALS || []).map(m => m.need), foes: N.p5.MAPS.map(M => [M.id, M.mode ? [] : N.guide.foes(M).map(f => [f[1], f[3], f[4]])]), pass: Object.keys(N.p2.EVO_RECIPES).length, recipes: Object.keys(N.p2.EVO_RECIPES).map(k => N.p2.EVO_RECIPES[k].stat) }; }); G.recipes = G.recipes.map(k => TITLE[k]);
    if (J(G.caps) !== J([{ w: 3, p: 3 }, 4]) || G.recipes.length !== 7 || G.recipes.some(t => !t)) fail(who + ': the slots ' + J(G.caps) + ', the passives of the recipes ' + J(G.recipes));
    for (const [id, want] of [['store', G.keys.boss + ' from a sector boss, ' + G.keys.ultra + ' from a finale boss'], ['cards', '3 weapons and 3 passives fit on board, 4 and 4 with the Hardpoints'], ['weekly', '10,000, 20,000 and 30,000 points'], ['ults', '6,000'], ['upgrades', '10%']]) if (ch(id).indexOf(want) < 0) fail(who + ', ' + id + ': wants "' + want + '": ' + ch(id));
    if (/×2 Coins is no longer sold/.test(all) !== (who === 'old')) fail(who + ': the sentence on ×2 Coins');
    // nothing is given away: no passive in the chapter on weapons, no name of a hostile before its wave
    for (const t of G.recipes.concat(['Multishot', 'Amplify', 'Rapid Fire', 'Thrusters', 'Targeting Array', 'Rail Coil', 'Nanobots', 'Orb Lattice', 'Pulse Capacitor'])) if (ch('weapons').indexOf(t) >= 0) fail(who + ': the chapter on weapons names ' + t);
    for (const [id, L] of G.foes) { const txt = ch('foes-' + id), w = ((s.maps[id] || {}).w) || 0, open = id === 'frontier' || !!(s.maps[id] || {}).open; if (!L.length || !open) { if (txt) fail(who + ': hostiles of ' + id); continue; }
      const at = L.map(f => f[1]); if (at.some(n => !(n >= 1 && n <= 400))) fail(id + ': first waves ' + at); for (const f of L) if ((txt.indexOf(f[0]) >= 0) !== (w >= f[1])) fail(who + ', ' + id + ': ' + f[0] + ' (wave ' + f[1] + ', best ' + w + ')'); }
    await p.waitForFunction(() => Array.from(document.querySelectorAll('#guideList canvas')).every(c => c.dataset.done), null, { timeout: 15000 }); const pics = await p.evaluate(() => Array.from(document.querySelectorAll('#guideList canvas')).map(c => { const x = c.getContext('2d'), d = c.width ? x.getImageData(0, 0, c.width, c.height).data : []; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 20) n++; return [c.dataset.k, n]; })); const blank = pics.filter(x => x[1] < 40); if (!pics.length || blank.length) fail(who + ': pictures not drawn ' + J(blank));
    // from a run: Pause → Settings → Guide, and back out without leaving the pause
    await p.evaluate(() => { document.querySelector('[data-close="guide"]').click(); document.querySelector('[data-close="settings"]').click(); document.getElementById('playBtn').click(); }); await p.waitForTimeout(400);
    await p.evaluate(() => { document.getElementById('pauseBtn').click(); document.getElementById('pauseSettingsBtn').click(); document.getElementById('setGuide').click(); }); await p.waitForTimeout(300); const o1 = await up(p), top = await p.evaluate(() => { const b = document.querySelector('[data-close="guide"]'), q = document.querySelector('#guide summary').getBoundingClientRect(); return document.elementFromPoint(q.left + 20, q.top + 10).closest('.screen').id; });
    if (!/guide/.test(o1) || top !== 'guide') fail(who + ': from the pause ' + o1 + ' / on top: ' + top); await p.keyboard.press('Escape'); await p.waitForTimeout(250); const o2 = await up(p); if (/guide/.test(o2) || !/settings/.test(o2)) fail(who + ': Escape from the Guide leaves ' + o2); await p.done(); }));
  return 'a new and an old player';
};

T.fits = async () => { let n = 0; const todo = [[320, 568, ''], [360, 640, 'comic'], [360, 640, 'tarot'], [640, 360, ''], [740, 360, 'comic'], [740, 360, 'tarot'], [1366, 768, 'comic'], [1366, 768, 'tarot']];
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) { const [w, h, theme] = todo.shift(), nm = `${w}×${h} ${theme || 'original'}`, p = await open(mk({ theme, guide: { seen: {}, n40: 1 } }), { w, h });
    for (const k in WAYS) { await p.evaluate(GO, WAYS[k]); await p.waitForTimeout(420); const c = await p.evaluate(CARD, WAYS[k][0]); n++; if (!c || !c.top || c.h < 36 || c.x[0] < 0 || c.x[1] > c.w || c.wide > 0 || c.y > c.vh) fail(nm + ', ' + k + ': ' + J(c)); await p.evaluate(SHUT); await p.waitForTimeout(300); }
    await p.evaluate(() => { document.getElementById('settingsBtn').click(); document.getElementById('setGuide').click(); document.querySelectorAll('#guideList .gd').forEach(d => { d.open = true; }); }); await p.waitForTimeout(400);
    const g = await p.evaluate(() => { const L = Array.from(document.querySelectorAll('#guideList summary, #guideList li, #guideList p, #guideList .gd-foe, #guideAgain')), W = innerWidth; return { n: L.length, out: L.filter(e => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > W + 0.5 || (e.tagName !== 'SUMMARY' && e.scrollWidth > e.clientWidth + 2); }).slice(0, 3).map(e => e.textContent.slice(0, 60)), low: Array.from(document.querySelectorAll('#guideList summary')).filter(e => e.getBoundingClientRect().height < 40).length }; });
    if (g.out.length || g.low || g.n < 60) fail(nm + ', Guide: ' + J(g)); await p.done(); } }));
  return n + ' screens';
};

(async () => {
  browser = await chromium.launch(); const only = args.only ? args.only.split(',') : Object.keys(T); let code = 0;
  for (const k of only) { const t = Date.now(); bad.length = 0; let say = ''; try { say = await T[k](); } catch (e) { fail(e.message.split('\n')[0]); }
    console.log(`${bad.length ? 'FAIL' : 'PASS'} ${k}${say ? ' (' + say + ')' : ''} ${Math.round((Date.now() - t) / 1000)} s${bad.length ? '\n  ' + bad.slice(0, 14).join('\n  ') : ''}`); if (bad.length) code = 1; }
  await browser.close(); process.exit(code);
})();
