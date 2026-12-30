// Release 4.0: the firing range (range.html).  node tools/bot/range.js [--only save,states,rail,use,looks] [--shots DIR]
// save    a player's save, on the same address, is neither read nor written, whatever is done in the range; no database, no cookie, nothing kept for the visit
// states  all 35 states (seven weapons at level 1, 14 forms, 14 evolutions) fly 20 s each: the right weapon, damage on the foes, no restart, no level-up, no pod
// rail    the Rail Dragons with each form of the Rail Beam they fire: a button and a link for each, the beams are of that form, the row is there for nobody else
// use     a link opens its state; the weapon, form and foe buttons; a boss comes and comes again; steering folds the panel away on a phone; hits cost nothing
// looks   five screen sizes in three looks: the panel is inside the screen, no button is cut off, too small or under another one
// It serves the repository from a small web server of its own, as GitHub Pages does. Exit code 1 on any failure.
'use strict';
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const KIND = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  const f = path.normalize(path.join(ROOT, decodeURIComponent(q.url.split(/[?#]/)[0])));
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(q.url === '/favicon.ico' ? 204 : 404); r.end(); return; }
  r.writeHead(200, { 'content-type': KIND[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
});
const bad = [], fail = (m) => bad.push(m), J = JSON.stringify, T = {}; let browser, base;
const UP = () => window.NOVA && NOVA.G && NOVA.G.player && window.RANGE && RANGE.hold && document.querySelector('#rgFoes button');
async function open(hash, o) {
  o = o || {}; const cx = o.cx || await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, hasTouch: true, isMobile: !!o.phone }), p = await cx.newPage();
  p.on('pageerror', e => fail('page error: ' + e.message)); p.on('console', m => { if (m.type() === 'error') fail('console: ' + m.text()); }); p.on('requestfailed', r => fail('not loaded: ' + r.url()));
  p.on('request', r => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob|about):/.test(u)) fail('asked the outside: ' + u); });
  await p.goto(base + 'range.html' + (hash || '')); await p.waitForFunction(UP, null, { timeout: 30000 }); p.done = () => cx.close(); return p;
}
const still = (p) => p.evaluate(() => { window.requestAnimationFrame = () => 0; });           // the test steps the game itself, as fast as it can
const fly = (p, s) => p.evaluate((s) => { for (let i = 0; i < s * 60; i++) { RANGE.hold(); NOVA.step(1 / 60, 1); } return NOVA.G.state; }, s);
const now = (p) => p.evaluate(() => { const G = NOVA.G, P = G.player; return { name: document.getElementById('rgName').textContent, say: document.getElementById('rgSay').textContent, state: G.state, wave: G.wave, foes: G.enemies.length, boss: G.bossesAlive, arms: P.weapons.map(w => [w.key, w.level, w.fork || '', !!w.evolved]), hash: location.hash, shut: document.getElementById('range').classList.contains('shut') }; });

T.save = async () => {
  const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }), a = await cx.newPage(), SAVE = '{"saveVer":2,"coins":123,"mine":"untouched"}';
  await a.goto(base + 'manifest.json'); await a.evaluate((s) => { localStorage.setItem('nova_survivor_save_v2', s); localStorage.setItem('other', 'x'); }, SAVE); const all = () => a.evaluate(async () => J3());
  await a.evaluate(() => { window.J3 = async () => JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort(), document.cookie, indexedDB.databases ? (await indexedDB.databases()).map(d => d.name) : [], 'caches' in window ? await caches.keys() : []]); });
  const before = await all(), p = await open('#nova.sunder.e', { cx }), inside = await p.evaluate(() => [NOVA.save.coins, NOVA.save.mine || null]); if (inside[0] !== 0 || inside[1]) fail('the range read the save: ' + J(inside));
  await still(p); await fly(p, 5); await p.evaluate(() => { NOVA.save.coins = 999999; NOVA.persist(); document.querySelectorAll('#rgForms button')[1].click(); }); await fly(p, 5);
  await p.evaluate(() => { dispatchEvent(new Event('pagehide')); document.dispatchEvent(new Event('visibilitychange')); }); await p.goto(base + 'manifest.json');
  const after = await all(); if (after !== before) fail('the store changed: ' + before + ' → ' + after); await cx.close(); return 'the store is what it was';
};
T.states = async () => {
  const p = await open(''); await still(p); let n = 0;
  for (let w = 0; w < 7; w++) for (let f = 0; f < 5; f++) {
    const r = await p.evaluate(([w, f]) => {
      const B = (s) => Array.from(document.querySelectorAll(s)), F = NOVA.p2b.FORKS, key = Object.keys(F)[w], x = F[key][(f - 1) >> 1], evo = f > 0 && f % 2 === 0; RANGE.again = 0;
      B('#rgArms button')[w].click(); B('#rgForms button')[f].click(); B('#rgFoes button')[1].click(); let state = '', pods = 0, lv = 0; const DIR = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'], key1 = (k, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k }));
      for (let i = 0; i < 1200; i++) { RANGE.hold(); if (x && x.rams && i % 45 === 0) { const q = (i / 45) % 4; key1(DIR[(q + 3) % 4]); key1(DIR[q], 1); }      // the Ram Plate does nothing to foes unless it flies: round in a square
        NOVA.step(1 / 60, 1); if (NOVA.G.state !== 'play') { state = state || NOVA.G.state; } pods += NOVA.G.caches.length; lv = NOVA.G.player.level; }
      DIR.forEach(k => key1(k)); const P = NOVA.G.player, a = P.weapons[P.weapons.length - 1]; return { key, want: [key, f ? 7 : 1, f ? x.id : '', evo].join(), is: [a.key, a.level, a.fork || '', !!a.evolved].join(), n: P.weapons.length, need: f && x.needs ? 2 : 1, d: Math.round((NOVA.G.dmgBy || {})[key] || 0), state, again: RANGE.again | 0, pods, lv, name: document.getElementById('rgName').textContent, title: f ? (evo ? x.evolve.name : x.title) : NOVA.WEAPONS[key].name };
    }, [w, f]); n++;
    const id = r.want + ': '; if (r.is !== r.want) fail(id + 'it flies ' + r.is); if (r.n !== r.need) fail(id + r.n + ' weapons aboard'); if (r.name !== r.title) fail(id + 'the panel says ' + r.name); if (r.state || r.again) fail(id + 'the flight stopped (' + r.state + ', ' + r.again + ')'); if (r.pods || r.lv !== 1) fail(id + 'pods ' + r.pods + ', level ' + r.lv);
    if (!(r.d > 0) && r.want !== 'shield,1,,false') fail(id + 'no damage'); if (args.v) console.log(r.want.padEnd(32), r.d);
  }
  await p.done(); return n + ' states, 20 s each';
};
T.rail = async () => {
  const p = await open('#missile.cluster.e'); await still(p); const M = [['', '1,,false', 'laser'], ['lance', '7,lance,false', 'laser.lance'], ['lance.e', '7,lance,true', 'laserE.lance'], ['prism', '7,prism,false', 'laser.prism'], ['prism.e', '7,prism,true', 'laserE.prism']];
  for (let i = 0; i < 5; i++) {
    const r = await p.evaluate((i) => { document.querySelectorAll('#rgMate button')[i].click(); const seen = {}; let n = 0; for (let j = 0; j < 480; j++) { RANGE.hold(); NOVA.step(1 / 60, 1); for (const b of NOVA.G.beams) if (/^laser/.test(b.k)) { seen[b.k] = 1; if (b.sw) n = Math.max(n, NOVA.G.beams.filter(x => x.sw).length); } } return { arms: NOVA.G.player.weapons.map(w => [w.level, w.fork || '', !!w.evolved].join()), hash: location.hash, seen: Object.keys(seen).join(), n, on: document.querySelectorAll('#rgMate button')[i].getAttribute('aria-pressed'), d: (NOVA.G.dmgBy || {}).missile || 0 }; }, i);
    if (r.arms[0] !== M[i][1] || r.arms[1] !== '7,cluster,true' || r.hash !== '#missile.cluster.e' + (M[i][0] ? '+' + M[i][0] : '') || r.seen !== M[i][2] || r.on !== 'true' || !(r.d > 0) || (M[i][0] === 'lance.e' && r.n < 2)) fail((M[i][0] || 'level 1') + ': ' + J(r));
  }
  await p.evaluate(() => { location.hash = '#missile.cluster.e+prism.e'; }); await p.waitForTimeout(120); let s = await now(p); if (s.arms.map(a => a.join()).join('/') !== 'laser,7,prism,true/missile,7,cluster,true') fail('a link with the Rail opened ' + J(s));
  await p.evaluate(() => { location.hash = '#missile.cluster.e+nothing'; }); await p.waitForTimeout(120); s = await now(p); if (s.arms[0].join() !== 'laser,1,,false') fail('a wrong Rail opened ' + J(s));
  for (const h of ['#missile.cluster', '#missile.hunter.e', '#laser.lance.e', '#blaster']) { await p.evaluate((h) => { location.hash = h + '+lance.e'; }, h); await p.waitForTimeout(120); const q = await p.evaluate(() => [document.getElementById('rgMate').offsetHeight, location.hash, NOVA.G.player.weapons.length]); if (q[0] || q[1] !== h) fail(h + ' has the row of the dragons: ' + J(q)); }
  await p.done(); return 'five beams, five links, nobody else';
};
T.use = async () => {
  const p = await open('#missile.cluster.e', { phone: 1 }); let s = await now(p); if (s.arms.map(a => a.join()).join('/') !== 'laser,1,,false/missile,7,cluster,true' || s.wave !== 15 || !/Rail Beam/.test(s.say)) fail('the link opened ' + J(s));   // with its partner, and the panel says so; a form and its evolution meet the same foes
  await p.evaluate(() => { location.hash = '#laser.lance'; }); await p.waitForTimeout(120); s = await now(p); if (s.arms[0].join() !== 'laser,7,lance,false' || s.wave !== 15) fail('a changed link opened ' + J(s));
  await p.evaluate(() => { location.hash = '#nothing.here.e'; }); await p.waitForTimeout(120); s = await now(p); if (s.arms[0].join() !== 'blaster,1,,false') fail('a wrong link opened ' + J(s));
  await p.tap('#rgArms button:nth-child(4)'); await p.tap('#rgForms button:nth-child(2)'); s = await now(p); if (s.arms.map(a => a.join()).join('/') !== 'shield,1,,false/orbit,7,bulwark,false' || s.hash !== '#orbit.bulwark') fail('the buttons gave ' + J(s));
  await p.tap('#rgFoes button:nth-child(4)'); s = await now(p); if (s.wave !== 35) fail('wave ' + s.wave + ' in place of 35'); if (!/ [\d.]+ kills and [\d,]+ damage a second$/.test(s.say)) fail('no kills beside the damage: ' + s.say); await p.tap('#rgForms button:nth-child(1)'); s = await now(p); if (s.wave !== 35) fail('a wave chosen by hand did not stay');
  await p.tap('#rgFoes button:nth-child(5)'); s = await now(p); if (s.boss !== 1) fail('no boss: ' + J(s)); if (/kills/.test(s.say) || !/ [\d,]+ damage a second$/.test(s.say)) fail('a boss alone: ' + s.say); if (args.shots) { await p.waitForTimeout(4000); await p.screenshot({ path: path.join(args.shots, 'range-boss.png') }); }
  if (s.shut) fail('the panel is folded before anyone steered'); await p.touchscreen.tap(200, 640); s = await now(p); if (!s.shut) fail('steering did not fold the panel'); await p.tap('#rgFold'); s = await now(p); if (s.shut) fail('the panel does not open again');
  await still(p); await p.evaluate(() => { const e = NOVA.G.enemies.filter(x => x.boss)[0]; if (e) NOVA.killEnemy(e); }); if ((await now(p)).boss !== 0) fail('the boss did not fall'); await fly(p, 4); s = await now(p); if (s.boss !== 1 || s.state !== 'play') fail('no second boss: ' + J(s));
  const h = await p.evaluate(() => { const P = NOVA.G.player, a = P.hp; for (let i = 0; i < 30; i++) { P.invuln = 0; NOVA.hurtPlayer(500); } return [a === P.maxHp, P.hp === P.maxHp, NOVA.G.state]; }); if (!h[0] || !h[1] || h[2] !== 'play') fail('a hit cost hull: ' + J(h));
  await p.done(); return 'links, buttons, bosses, the panel, no harm';
};
T.looks = async () => {
  let n = 0; for (const look of ['', '/comic', '/tarot']) for (const [w, h] of [[390, 844], [360, 640], [320, 568], [640, 360], [1280, 800]]) {
    const p = await open('#missile.cluster.e' + look, { w, h }); n++; if ((await p.evaluate(() => document.documentElement.getAttribute('data-theme') || '')) !== look.slice(1) && (await p.evaluate(() => (window.NOVA.save.theme || ''))) !== look.slice(1)) fail(look + ': another look');
    const r = await p.evaluate(() => { const out = [], R = document.getElementById('range').getBoundingClientRect(), L = Array.from(document.querySelectorAll('#range button, #range a')); if (R.left < -0.5 || R.right > innerWidth + 0.5) out.push('the panel is wider than the screen');
      L.forEach(b => { const q = b.getBoundingClientRect(), t = (b.textContent || b.getAttribute('aria-label')).trim(); if (q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight) out.push('“' + t + '” is outside'); if (q.width < 30 || q.height < 28) out.push('“' + t + '” is ' + Math.round(q.width) + '×' + Math.round(q.height)); if (b.scrollWidth > b.clientWidth + 1) out.push('“' + t + '” is cut off');
        const e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (!e || !(b === e || b.contains(e))) out.push('“' + t + '” lies under something'); }); return out; });
    r.forEach(m => fail(w + '×' + h + (look || ' original') + ': ' + m)); if (args.shots) { await p.waitForTimeout(3500); await p.screenshot({ path: path.join(args.shots, 'range-' + (look.slice(1) || 'original') + '-' + w + '.png') }); } await p.done();
  }
  return n + ' screens';
};

(async () => {
  const only = args.only ? args.only.split(',') : Object.keys(T); await new Promise(f => srv.listen(0, '127.0.0.1', f)); base = 'http://127.0.0.1:' + srv.address().port + '/'; browser = await chromium.launch(); if (args.shots) fs.mkdirSync(args.shots, { recursive: true });
  let sum = 0; for (const k of only) { if (!T[k]) { console.log('FAIL no part ' + k); sum++; continue; } const t = Date.now(); bad.length = 0; let say = ''; try { say = await T[k](); } catch (e) { fail(e.message.split('\n')[0]); }
    console.log(`${bad.length ? 'FAIL' : 'PASS'} range ${k}: ${bad.length ? bad.length + ' problems' : say} (${Math.round((Date.now() - t) / 1000)} s)`); bad.slice(0, 12).forEach(m => console.log('     FAIL ' + m)); sum += bad.length ? 1 : 0; }
  await browser.close(); srv.close(); process.exit(sum ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
