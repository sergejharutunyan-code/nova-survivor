// What a frame costs in Normal and in Wide view (release 2.5).  node tools/bot/perf.js [--root DIR] [--size 390x844] [--wave 36] [--look comic|tarot]
// Release 3.0: [--maps frontier,veil,line] compares the maps in Normal view instead (wave 36 of each, drawing and simulation, 24 crowds).
// Release 3.2: a map can name a look, as in veil@comic; [--looks comic,tarot] flies every map of --maps (default frontier) in the original and in these looks.
// Run it alone. One frozen crowd of a late wave at full detail, drawn 60 times in each view, in turn, every frame drawn to the end; the
// median of each view. FAILS when Wide costs more than 1.35 × Normal at the same range, or more than 1.6 × at full range.
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
if (args.looks) { (async () => { let bad = 0; for (const m of String(args.maps || 'frontier').split(',')) bad += await maps([m].concat(String(args.looks).split(',').map(l => m + '@' + l))); process.exit(bad ? 1 : 0); })().catch(e => { console.error(e); process.exit(2); }); return; }
if (args.maps) { maps(String(args.maps).split(',')).then(bad => process.exit(bad ? 1 : 0)); return; }
const root = path.resolve(args.root || path.join(__dirname, '..', '..')), [W, H] = String(args.size || '390x844').split('x').map(Number), wave = +(args.wave || 36);
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 }), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript((look) => { try { localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', JSON.stringify({ saveVer: 2, theme: look, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, skipV: 3, viewHint: 1, lifeStats: { runs: 9, kills: 900, bosses: 9, bestWave: 30 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 } })); } catch (_) {} }, args.look || '');
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForFunction(() => window.NOVA && NOVA.p4 && !document.getElementById('splash'), null, { timeout: 20000 }); await page.waitForTimeout(600);
  const R = await page.evaluate(async (wave) => {
    const N = NOVA, G = N.G, raf = window.requestAnimationFrame; let cb = null; window.requestAnimationFrame = (f) => { cb = f; return 0; };
    document.getElementById('playBtn').click(); await new Promise(r => setTimeout(r, 300));
    const p = G.player; p.invuln = 1e9; N.WEAPONS.blaster && (p.weapons = [{ key: 'blaster', level: 5 }, { key: 'orbit', level: 5 }, { key: 'spread', level: 5 }]);
    while (G.wave < wave) { for (const e of G.enemies) if (e.boss || e.ultra) e.hp = -1; N.advanceWave(); G.state = 'play'; N.step(1 / 60, 2); }
    G.enemies = G.enemies.filter(e => !e.boss && !e.ultra);
    for (let i = 0; i < 700; i++) { p.xp = 0; G.pendingLevels = 0; p.hp = p.maxHp; G.gems.length = Math.min(G.gems.length, 80); G.state = 'play'; N.step(1 / 60, 1); }
    if (Sprites.rigWork) { let n = 0; while (Sprites.stats().rigQueue && n++ < 20000) Sprites.rigWork(50); }                    // the moving parts bake in idle time, and a run stepped in one go has none
    const cv = document.querySelector('canvas'), sink = document.createElement('canvas').getContext('2d'); let t = performance.now();
    const frame = () => { const f = cb; cb = null; G.state = 'pause'; f(t += 16.7); G.state = 'play'; sink.drawImage(cv, 0, 0, 1, 1); sink.getImageData(0, 0, 1, 1); };
    const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], out = [];
    for (const rm of [1, 2.2]) {
      p.rangeMult = rm; const T = [[], []], seen = [0, 0], z = [0, 0];
      for (let round = 0; round < 6; round++) for (const v of [0, 1]) {
        N.save.view = v; for (let i = 0; i < 150; i++) { G.zoom += ((v ? N.zoomWide(p) : N.zoomNormal(p)) - G.zoom) * 0.2; }
        z[v] = +G.zoom.toFixed(3); seen[v] = G.enemies.filter(e => N.inView(e, 0)).length;
        frame(); frame(); for (let i = 0; i < 10; i++) { const t0 = performance.now(); frame(); T[v].push(performance.now() - t0); }
      }
      out.push({ range: rm, zoom: z, seen, alive: G.enemies.length, layers: window.Anim ? Anim._C.used + ' of level ' + Anim._C.level : 'none', ms: T.map(a => +med(a).toFixed(2)) });
    }
    return out;
  }, wave);
  let bad = errors.length;
  for (const r of R) { const k = r.ms[1] / r.ms[0], lim = r.range > 1 ? 1.6 : 1.35; if (k > lim) bad++; console.log(`${k > lim ? 'FAIL' : 'PASS'} range ×${r.range}: Normal ${r.ms[0]} ms (zoom ${r.zoom[0]}, ${r.seen[0]} of ${r.alive} in view), Wide ${r.ms[1]} ms (zoom ${r.zoom[1]}, ${r.seen[1]} in view) = ×${k.toFixed(2)} (limit ${lim}) · layers ${r.layers}`); }
  for (const e of errors) console.log('  ' + e); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

async function maps(ids) {                           // one tab per map, the same ship and guns; frames and steps in turn, medians. FAILS above 1.35 × the first map
  const root = path.resolve(args.root || path.join(__dirname, '..', '..')), [W, H] = String(args.size || '390x844').split('x').map(Number), wave = +(args.wave || 36), b = await chromium.launch(), errors = [], tabs = [];
  for (const id of ids) {
    const page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 }); page.on('pageerror', e => errors.push(id + ': ' + e.message));
    await page.addInitScript((look) => { try { localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', JSON.stringify({ saveVer: 2, theme: look, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, skipV: 3, viewHint: 1, lifeStats: { runs: 9, kills: 900, bosses: 9, bestWave: 30 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 } })); } catch (_) {} }, id.split('@')[1] || '');
    await page.goto('file://' + path.join(root, 'index.html')); await page.waitForFunction(() => window.NOVA && NOVA.p5 && !document.getElementById('splash'), null, { timeout: 20000 }); await page.waitForTimeout(600);
    await page.evaluate(async ([id, wave]) => {
      const N = NOVA, G = N.G; window.CB = null; window.requestAnimationFrame = (f) => { window.CB = f; return 0; }; N.p5.force(id); document.getElementById('playBtn').click(); await new Promise(r => setTimeout(r, 300));
      const p = G.player; p.invuln = 1e9; p.weapons = [{ key: 'blaster', level: 5 }, { key: 'orbit', level: 5 }, { key: 'spread', level: 5 }];
      while (G.wave < wave) { for (const e of G.enemies) if (e.boss || e.ultra) e.hp = -1; N.advanceWave(); G.state = 'play'; N.step(1 / 60, 2); } G.enemies = G.enemies.filter(e => !e.boss && !e.ultra);
      window.LIVE = (n) => { for (let i = 0; i < n; i++) { p.xp = 0; G.pendingLevels = 0; p.hp = p.maxHp = 1e6; p.damageMult = 0.5; G.gems.length = Math.min(G.gems.length, 80); if (G.caches) G.caches = []; G.waveT = Math.min(G.waveT, 12); G.state = 'play'; N.step(1 / 60, 1); } }; LIVE(900); if (Sprites.rigWork) { let n = 0; while (Sprites.stats().rigQueue && n++ < 20000) Sprites.rigWork(50); }
      let q = 0, rn = 0; window.FILL = () => { if (++rn % 2 === 0) { G.wave = wave - 1; N.advanceWave(); G.state = 'play'; } if (!N.p5.on || !N.p5.on()) return; const K = Object.keys(N.p5.SQUAD); for (let i = 0; i < 40 && G.enemies.length < 60; i++) { const k = K[q++ % K.length]; N.p5.squad(wave, k, N.p5.SQUAD[k][1]); } };      // every other crowd comes from a new wave: another mix; the bonus map: a formation as full as in a real flight (52 alive on average)
      window.CV = document.querySelector('canvas'); window.SINK = document.createElement('canvas').getContext('2d'); window.TT = performance.now();
      window.FRAME = () => { const f = window.CB; window.CB = null; G.state = 'pause'; f(window.TT += 16.7); G.state = 'play'; SINK.drawImage(CV, 0, 0, 1, 1); SINK.getImageData(0, 0, 1, 1); };
    }, [id.split('@')[0], wave]);
    tabs.push({ id, page, draw: [], sim: [], alive: [] });
  }
  for (let round = 0; round < 24; round++) for (const t of tabs) {            // 24 crowds, five seconds of flight apart: one crowd alone says little
    const r = await t.page.evaluate(() => { const d = [], s = []; FILL(); LIVE(300); FRAME(); for (let i = 0; i < 5; i++) { const t0 = performance.now(); FRAME(); d.push(performance.now() - t0); } for (let i = 0; i < 3; i++) { const t0 = performance.now(); LIVE(10); s.push((performance.now() - t0) / 10); } return { l: window.Anim ? Anim._C.used : 0, d, s, n: NOVA.G.enemies.length }; });
    t.draw.push(...r.d); t.sim.push(...r.s); t.alive.push(r.n); (t.layers = t.layers || []).push(r.l); const m = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], c = m(r.d) + m(r.s); if (t === tabs[0]) tabs.now = c; (t.k = t.k || []).push(c / tabs.now);      // against the first map's crowd of the same moment: a busy machine slows both
  }
  const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1]; let bad = errors.length;
  for (const t of tabs) { const d = med(t.draw), s = med(t.sim), k = med(t.k); if (k > 1.35) bad++; console.log(`${k > 1.35 ? 'FAIL' : 'PASS'} ${t.id}: draw ${d.toFixed(2)} ms, step ${s.toFixed(2)} ms, ${med(t.alive)} alive in ${med(t.layers)} layers = ×${k.toFixed(2)} (limit 1.35)`); }
  for (const e of errors) console.log('  ' + e); await b.close(); return bad;
}
