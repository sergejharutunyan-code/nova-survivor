// Knockback distance vs frame rate and speed tier, measured in the REAL game update loop.
//   node tools/bot/knockback.js [--root DIR] [--old DIR]
// Applies one standard hit (Plasma Blaster kb 1 × KB_BASE 80 × base Knockback stat 0.1 ÷ mass 1) and,
// separately, a fully upgraded Scatter hit (kb 1.3, Knockback 2.5 = 8 upgrades) to a motionless grunt,
// then steps NOVA.step(simDt) until the impulse has decayed. simDt = speedMult / fps.
// --old DIR measures a second copy of the game (e.g. the previous commit) for an old-vs-new table.
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const roots = { new: path.resolve(args.root || path.join(__dirname, '..', '..')) };
if (args.old) roots.old = path.resolve(args.old);
const FPS = [30, 60, 120], SPEEDS = [1 / 3, 2 / 3, 1, 4 / 3, 5 / 3];

async function measure(browser, root) {
  const page = await browser.newPage({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + root + '/index.html#seed=3');
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const b = document.querySelector('#daily [data-close="daily"]'); if (b && b.offsetParent) b.click(); NOVA.save.muted = 1; });
  await page.evaluate(() => document.getElementById('playBtn').click());
  const res = await page.evaluate(({ FPS, SPEEDS }) => {
    window.requestAnimationFrame = () => 0;
    const G = NOVA.G, p = G.player, out = [];
    const KB = (NOVA.KNOCK && NOVA.KNOCK.KB_BASE) || 80;
    function one(simDt, kb, knockStat) {
      G.enemies.length = 0; G.bullets.length = 0; G.ebullets.length = 0; G.hazards.length = 0; G.orbs.length = 0; G.beams.length = 0;
      p.weapons = []; p.invuln = 1e9; p.x = 0; p.y = 0; G.camX = -200; G.camY = -400;
      const e = NOVA.spawnEnemy(G.wave, 'grunt');
      e.x = 250; e.y = 0; e.spd = 0; e.hp = e.maxHp = 1e12; e.affix = null; e.knock.x = 0; e.knock.y = 0;
      const x0 = e.x, saved = p.knockback; p.knockback = knockStat;
      if (NOVA.dealDamage) NOVA.dealDamage(e, 0, KB * kb, 0);
      else e.knock.x += KB * kb * knockStat / (e.mass || 1);          // same formula as dealDamage (old builds)
      p.knockback = saved;
      const v0 = e.knock.x; let t = 0;
      while (t < 3) { NOVA.step(simDt, 1); t += simDt; G.enemies = G.enemies.filter(x => x === e); p.invuln = 1e9; }
      return { v0, dx: e.x - x0, residual: e.knock.x };
    }
    for (const fps of FPS) for (const s of SPEEDS) {
      const dt = s / fps;
      out.push({ fps, speed: s, simDt: dt, std: one(dt, 1, 0.1), up: one(dt, 1.3, 2.5) });
    }
    return out;
  }, { FPS, SPEEDS });
  await page.close();
  return { res, errors };
}

(async () => {
  const browser = await chromium.launch();
  const data = {};
  for (const k of Object.keys(roots)) data[k] = await measure(browser, roots[k]);
  await browser.close();
  const f = (x) => x.toFixed(3);
  const ref = data.old ? data.old.res.find(r => r.fps === 60 && Math.abs(r.speed - 1 / 3) < 1e-6) : null;
  console.log('Knockback displacement (px) of one hit; simDt = speed/fps');
  if (ref) console.log(`reference = OLD build at its old default (speed 0.33, 60 fps): standard ${f(ref.std.dx)} px, upgraded ${f(ref.up.dx)} px`);
  const cols = data.old ? '| fps | speed | sim dt | OLD std | NEW std | OLD upgraded | NEW upgraded | NEW/ref |' : '| fps | speed | sim dt | NEW std | NEW upgraded |';
  console.log(cols); console.log(cols.replace(/[^|]+/g, '---'));
  data.new.res.forEach((n, i) => {
    const o = data.old && data.old.res[i];
    if (o) console.log(`| ${n.fps} | ${n.speed.toFixed(2)} | ${n.simDt.toFixed(4)} | ${f(o.std.dx)} | ${f(n.std.dx)} | ${f(o.up.dx)} | ${f(n.up.dx)} | ${(n.std.dx / ref.std.dx).toFixed(3)} |`);
    else console.log(`| ${n.fps} | ${n.speed.toFixed(2)} | ${n.simDt.toFixed(4)} | ${f(n.std.dx)} | ${f(n.up.dx)} |`);
  });
  const xs = data.new.res.map(r => r.std.dx), spread = (Math.max(...xs) - Math.min(...xs)) / Math.min(...xs);
  console.log(`NEW spread across all 15 cases: ${(spread * 100).toFixed(3)}%  · errors: new=${data.new.errors.length}` + (data.old ? ` old=${data.old.errors.length}` : ''));
  if (data.new.errors.length) { console.log(data.new.errors.join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
