#!/usr/bin/env node
// DPS bench (Phase 2 spec 3.3 / 8.3): real game code, stationary player facing +x, frozen immortal grunts.
// Weapon L7 unevolved, fireRateMult 1.5, crit 0. Reference: Blaster + Multishot 5 + Overcharge 5 at damageMult 2.0.
// Nova / Orbs / Rail get amplifier x5 + Amplify x5 (damageMult 2.9) plus each fork. Scenarios: crowd (uniform,
// 1 per 5,000 px^2 inside r 450, seeded) and single (one grunt 150 px ahead). Runs at dt 1/60 and 1/120 and
// reports (a) each fork against the design-stage +-25%-of-Blaster band in its specialty (informational: the
// frozen dense crowd overstates area weapons, and the binding balance test is the in-run kill share from
// analyze.js --p2), and FAILS on (b) any build whose 1/60 vs 1/120 gap exceeds 8% (pierce/tick-rate bugs) or a page error.
//   node tools/bot/dpsbench.js [--root DIR] [--secs 20]
// --ults (informational, README "Ultimates balance"): every ultimate at Lv 1 / 3 / 5 against the normal weapons at Lv 1 / 3 / 5 / 7,
//   bare stats (damage x1, fire rate x1, no Multishot, no amplifier; --dm / --fr / --ms set them). An ultimate is measured per
//   cast (one cast on fresh dummies, its hazards resolved, dummy positions held) over its cooldown; normal weapons fire for --secs.
//   Chrono Field (slow) and Midas Protocol (coins) deal no damage. Prints the table; no pass / fail.
const path = require('path');
const { chromium } = require('playwright');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const root = path.resolve(arg('--root', path.join(__dirname, '..', '..')));
const SECS = +arg('--secs', 20);

const BUILDS = [
  { name: 'Blaster L7 +MS5 +OC5', w: 'blaster', dm: 2.0, ms: 5, oc: 2.5, ref: true },
  { name: 'Scatter L7 +MS5 +OC5', w: 'spread', dm: 2.0, ms: 5, oc: 2.5 },
  { name: 'Swarm L7 +MS5 +OC5', w: 'missile', dm: 2.0, ms: 5, oc: 2.5 },
  { name: 'Nova +Array5 +Amplify5', w: 'nova', dm: 2.9, rm: 2 },
  { name: '  + Overpressure', w: 'nova', dm: 2.9, rm: 2, fork: 'overpressure', spec: 'crowd' },
  { name: '  + Sunder Pulse', w: 'nova', dm: 2.9, rm: 2, fork: 'sunder', spec: 'crowd', support: true },
  { name: 'Orbs +Thrusters5 +Amplify5', w: 'orbit', dm: 2.9, sp: 1.76 },
  { name: '  + Bulwark Ring', w: 'orbit', dm: 2.9, sp: 1.76, fork: 'bulwark', spec: 'crowd', support: true },
  { name: '  + Twin Orbit', w: 'orbit', dm: 2.9, sp: 1.76, fork: 'twin', spec: 'crowd' },
  { name: 'Rail +amp5 +Amplify5', w: 'laser', dm: 2.9, amp: 'ampLaser' },
  { name: '  + Piercing Lance', w: 'laser', dm: 2.9, amp: 'ampLaser', fork: 'lance', spec: 'crowd' },
  { name: '  + Prism Array', w: 'laser', dm: 2.9, amp: 'ampLaser', fork: 'prism', spec: 'single' },
];

async function ultBench() {
  const DM = +arg('--dm', 1), FR = +arg('--fr', 1), MS = +arg('--ms', 0);
  const NORMAL = ['blaster', 'spread', 'missile', 'nova', 'orbit', 'laser'], ULTS = ['tempest', 'meteor', 'singularity', 'cryo', 'annihilate', 'chrono', 'goldrush'];
  const browser = await chromium.launch(), errs = [], rows = [];
  const page = await browser.newPage({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('file://' + root + '/index.html#seed=7');
  await page.waitForFunction(() => window.NOVA && window.NOVA.step, null, { timeout: 15000 });
  for (const k of NORMAL.concat(ULTS)) {
    const r = await page.evaluate(([k, SECS, DM, FR, MS]) => {
      const N = window.NOVA, def = N.WEAPONS[k], out = {};
      function run(scen, L) {
        document.getElementById('playBtn').click();
        const G = N.G, p = G.player; if (!p) return -1;
        const w = { key: k, level: L, evolved: false }; p.weapons = [w];
        p.damageMult = DM; p.fireRateMult = FR; p.crit = 0; p.critMult = 2.1; p.rangeMult = 1; p.projBonus = MS; p.projMult = 1; p.statLvl = {};
        p.invuln = 1e9; p.maxHp = p.hp = 1e9; p.x = 0; p.y = 0; p.face = 0;
        G.enemies.length = 0; G.bullets.length = 0; G.hazards.length = 0; if (G.orbs) G.orbs.length = 0;
        const dummies = [];
        const mk = (x, y) => { const e = N.spawnEnemy(25, 'grunt'); e.x = e.x0 = x; e.y = e.y0 = y; e.spd = 0; e.hp = e.maxHp = 1e12; e.mass = 1e9;
          e.dummy = true; e.dmg = 0; e.shoots = false; dummies.push(e); };
        if (scen === 'single') mk(150, 0);
        else { const R = 450, n = Math.round(Math.PI * R * R / 5000); let s = 12345; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
          for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * R; if (rr < 30) { i--; continue; } mk(Math.cos(a) * rr, Math.sin(a) * rr); } }
        const dt = 1 / 60, cdEff = def.unique ? def.cd * Math.max(0.5, 1 - (L - 1) * 0.08) : 0;
        let steps = Math.round(SECS / dt), cast = false, after = 0;
        if (def.unique) { w._cd = 0; steps = Math.round(6 / dt); }
        for (let i = 0; i < steps; i++) {
          G.waveT = 0; G.state = 'play'; p.x = 0; p.y = 0; p.face = 0; p.hp = p.maxHp; G.slowT = 0; G.threat = -1e9;   // no spawns
          for (let j = G.enemies.length - 1; j >= 0; j--) if (!G.enemies[j].dummy) G.enemies.splice(j, 1);
          for (const e of dummies) { e.x = e.x0; e.y = e.y0; if (e.knock) { e.knock.x = 0; e.knock.y = 0; } }
          N.step(dt, 1);
          for (const e of dummies) e.spd = 0;
          if (def.unique) { if (!cast && w._cd > 0.5) { cast = true; w._cd = 1e9; } if (cast && ++after > 4 / dt) break; }
        }
        let tot = 0; for (const e of dummies) tot += e.maxHp - e.hp;
        return def.unique ? Math.round(tot / cdEff) : Math.round(tot / SECS);
      }
      for (const L of def.unique ? [1, 3, 5] : [1, 3, 5, 7]) for (const scen of ['crowd', 'single']) out[scen + L] = run(scen, L);
      out.cd = def.unique ? [1, 3, 5].map(L => +(def.cd * Math.max(0.5, 1 - (L - 1) * 0.08)).toFixed(2)) : null;
      return out;
    }, [k, SECS, DM, FR, MS]);
    rows.push({ k, r });
  }
  await browser.close();
  const fmt = (n) => n == null ? '       -' : String(n).padStart(8);
  console.log(`DPS per level, damage x${DM}, fire rate x${FR}, Multishot +${MS}; crowd = ${Math.round(Math.PI * 450 * 450 / 5000)} grunts in r 450, single = 1 grunt at 150 px`);
  console.log('weapon         crowd L1  crowd L3  crowd L5  crowd L7 | single L1 single L3 single L5 single L7 | cooldown L1/L3/L5 s');
  for (const { k, r } of rows) console.log(k.padEnd(13) + fmt(r.crowd1) + '  ' + fmt(r.crowd3) + '  ' + fmt(r.crowd5) + '  ' + fmt(r.crowd7) + ' | ' + fmt(r.single1) + '  ' + fmt(r.single3) + '  ' + fmt(r.single5) + '  ' + fmt(r.single7) + ' | ' + (r.cd ? r.cd.join(' / ') : '-'));
  if (errs.length) console.log('page errors:', errs.slice(0, 3));
  process.exit(errs.length ? 1 : 0);
}

(async () => {
  if (process.argv.includes('--ults')) return ultBench();
  const browser = await chromium.launch();
  const rows = [], errs = [];
  for (const b of BUILDS) {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
    page.on('pageerror', e => errs.push(String(e)));
    await page.goto('file://' + root + '/index.html#seed=7');
    await page.waitForFunction(() => window.NOVA && window.NOVA.step, null, { timeout: 15000 });
    const r = await page.evaluate(([b, SECS]) => {
      const N = window.NOVA, out = {};
      function run(scen, dt) {
        document.getElementById('playBtn').click();
        const G = N.G, p = G.player; if (!p) return -1;
        p.weapons = [{ key: b.w, level: 7, evolved: false, fork: b.fork || undefined }];
        p.damageMult = b.dm; p.fireRateMult = 1.5; p.crit = 0; p.critMult = 2.1; p.rangeMult = b.rm || 1; p.moveSpeed = p.speed0 * (b.sp || 1);      // rm: Targeting Arrays, sp: Thrusters (what the Nova and the Orbs evolve with from 4.0.2 on)
        p.projBonus = b.ms || 0; p.projMult = b.oc || 1; p.statLvl = {}; if (b.amp) p.statLvl[b.amp] = 5;
        p.invuln = 1e9; p.maxHp = p.hp = 1e9; p.x = 0; p.y = 0; p.face = 0;
        G.enemies.length = 0; G.bullets.length = 0; if (G.orbs) G.orbs.length = 0;
        const dummies = [];
        const mk = (x, y) => { const e = N.spawnEnemy(25, 'grunt'); e.x = x; e.y = y; e.spd = 0; e.hp = e.maxHp = 1e12; e.mass = 1e9;
          e.dummy = true; e.dmg = 0; e.shoots = false; dummies.push(e); };
        if (scen === 'single') mk(150, 0);
        else { const R = 450, n = Math.round(Math.PI * R * R / 5000); let s = 12345; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
          for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * R; if (rr < 30) { i--; continue; } mk(Math.cos(a) * rr, Math.sin(a) * rr); } }
        const steps = Math.round(SECS / dt);
        for (let i = 0; i < steps; i++) {
          G.waveT = 0; G.state = 'play'; p.x = 0; p.y = 0; p.face = 0; p.hp = p.maxHp;
          for (let k = G.enemies.length - 1; k >= 0; k--) if (!G.enemies[k].dummy) G.enemies.splice(k, 1);
          for (const e of dummies) { if (e.knock) { e.knock.x = 0; e.knock.y = 0; } }
          N.step(dt, 1);
          for (const e of dummies) e.spd = 0;
        }
        let tot = 0; for (const e of dummies) tot += e.maxHp - e.hp;
        return Math.round(tot / SECS);
      }
      for (const scen of ['crowd', 'single']) for (const hz of [60, 120]) out[scen + hz] = run(scen, 1 / hz);
      return out;
    }, [b, SECS]);
    rows.push({ b, r });
    await page.close();
  }
  await browser.close();
  const ref = rows.find(x => x.b.ref).r, fmt = n => String(n).padStart(8);
  const bad = [];
  console.log('build                       crowd60 crowd120  xBlstr  single60 single120 xBlstr  verdict');
  for (const { b, r } of rows) {
    const xc = r.crowd120 / ref.crowd120, xs = r.single120 / ref.single120;
    let v = '';
    const gap = Math.max(Math.abs(r.crowd60 / r.crowd120 - 1), Math.abs(r.single60 / r.single120 - 1));
    if (gap > 0.08) { v += 'FRAME-RATE ' + Math.round(gap * 100) + '% '; bad.push(b.name.trim() + ' frame-rate'); }
    if (b.fork) {
      const x = b.spec === 'single' ? xs : xc, lo = b.support ? 0.65 : 0.75;
      const ok = x >= lo && x <= 1.25; v += (ok ? 'in band' : 'out of band') + ' (' + b.spec + (b.support ? ', support >= ' + lo : '') + ')';
    }
    console.log(b.name.padEnd(26) + fmt(r.crowd60) + fmt(r.crowd120) + xc.toFixed(2).padStart(8) + fmt(r.single60) + fmt(r.single120) + xs.toFixed(2).padStart(8) + '  ' + v);
  }
  if (errs.length) console.log('page errors:', errs.slice(0, 3));
  console.log(bad.length || errs.length ? 'FAIL: ' + bad.join(', ') : 'PASS: 1/60 vs 1/120 within 8% for every build, no page errors');
  process.exit(bad.length || errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
