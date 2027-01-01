// Release 2.5: a ship's bonuses and penalties are base stats, so every upgrade in a run scales with them.
//   node tools/bot/shipstats.js [--root DIR] [--file nova-survivor.html]
// For every ship: each stat card, module, trade-off card and Overflow card changes the run by the Vanguard's amount × the ship's
// factor, and the number on the card is the number that is applied. A weekly flight takes the factors of the week's ship (generation
// 1 kept the plain numbers, but its weeks cannot be flown any more since release 4.0).
'use strict';
const { chromium } = require('playwright'), path = require('path');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const url = 'file://' + path.join(path.resolve(args.root || path.join(__dirname, '..', '..')), args.file || 'index.html');
const FACTOR = {   // from the ship mods in the Hangar: damage, fire rate, hull (hull and regen cards), XP, crit
  vanguard: { dmg: 1, fire: 1, hp: 1, regen: 1, xp: 1, crit: 1 }, reaper: { dmg: 1.05, fire: 1, hp: 0.8, regen: 0.8, xp: 1, crit: 1 },
  bastion: { dmg: 0.85, fire: 1, hp: 1.4, regen: 1.4, xp: 1, crit: 1 }, specter: { dmg: 1, fire: 1, hp: 0.9, regen: 0.9, xp: 1, crit: 1.1 },
  sovereign: { dmg: 1.1, fire: 1, hp: 1.1, regen: 1.1, xp: 1, crit: 1 } };
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { try { if (window.name !== 's') { window.name = 's'; localStorage.clear(); localStorage.setItem('nova_survivor_save_v2', JSON.stringify({ saveVer: 2, coins: 0, muted: 1, ships: ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'],
    ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, guide: { n40: 1 }, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, skipV: 3, viewHint: 1, lifeStats: { runs: 9, kills: 900, bosses: 9, bestWave: 30 }, fs: { boss: 1, death: 1, hint: 1, dot: 0 } })); } } catch (_) {} });
  await page.goto(url); await page.waitForFunction(() => window.NOVA && NOVA.p35b && NOVA.p4, null, { timeout: 20000 }); await page.waitForTimeout(500);
  const got = await page.evaluate((ships) => {
    const N = NOVA, G = N.G, out = {}, rnd = Math.random;
    const F = ['damageMult', 'fireRateMult', 'maxHp', 'regen', 'xpMult', 'crit'], snap = (p) => F.map(f => p[f]);
    const start = (ship) => { G.state = 'menu'; N.save.ship = ship; N.save.useMeta = false; document.getElementById('playBtn').click(); N.save.useMeta = true; G.player.invuln = 1e9; return G.player; };
    const IDS = [['stat', 'dmg'], ['stat', 'fire'], ['stat', 'hp'], ['stat', 'regen'], ['stat', 'xp'], ['stat', 'crit'], ['stat', 'haste2'], ['stat', 'heavy'], ['stat', 'overdrive'],
      ['module', 'plating'], ['module', 'lens'], ['module', 'dampers'], ['module', 'capacitor'], ['overflow', 'dmg'], ['overflow', 'fire'], ['overflow', 'hp'], ['overflow', 'regen'], ['overflow', 'crit']];
    for (const ship of ships) {
      const p0 = start(ship), base = snap(p0), R = out[ship] = { k: p0.k, d: {}, text: {} };
      for (const [kind, key] of IDS) {
        const p = start(ship); G.state = 'levelup'; G.pendingLevels = 9; if (kind === 'overflow') p.statLvl[key] = 99;
        const card = { kind, key, weight: 2 }, a = snap(p); N.applyCard(card); const c = snap(p);
        R.d[kind + '.' + key] = F.map((f, i) => +(c[i] - a[i]).toFixed(6));
        G.state = 'play'; G.pendingLevels = 0; G.pickMode = 'level'; for (const id of ['levelup', 'cache']) document.getElementById(id).classList.add('hidden');
        if (kind === 'stat') { G.state = 'levelup'; N.p35b.hand([card]); const el = document.querySelector('#cards .card p'); R.text[key] = [el.childNodes[0].textContent, (el.querySelector('i') || {}).textContent || '']; G.state = 'play'; }
      }
    }
    // weekly flights: one week with each of the four ships that have factors
    out.wk = []; N.save.ship = 'vanguard';
    for (let i = 1; i <= 20 && out.wk.length < 4; i++) { const id = '2027-W' + String(i).padStart(2, '0'), s = N.p4.weekly.setup(id); if (!s || s.ship === 'vanguard' || out.wk.some(w => w[1] === s.ship)) continue;
      G.state = 'menu'; if (N.p4.weekly.start(id)) { out.wk.push([id, s.ship, Object.assign({}, G.player.k)]); document.getElementById('quitBtn').click(); document.getElementById('claimBtn').click(); } }
    return out;
  }, Object.keys(FACTOR));
  const bad = [], STAT = ['dmg', 'fire', 'hp', 'regen', 'xp', 'crit'], near = (a, b) => Math.abs(a - b) < 1e-4 * Math.max(1, Math.abs(b));
  let n = 0;
  for (const ship in FACTOR) {
    const g = got[ship], X = FACTOR[ship];
    for (const s of STAT) if (!near(g.k[s], X[s])) bad.push(ship + ' factor ' + s + ' ' + g.k[s] + ' want ' + X[s]);
    for (const id in g.d) { const step = ship === 'reaper' && /^stat\.(dmg|fire|xp|crit|haste2)$/.test(id) ? 2 : 1;   // One Gun Short: stat cards count double
      STAT.forEach((s, i) => { n++; const v = got.vanguard.d[id][i]; if (id === 'stat.overdrive' && s === 'hp') return;   // −10% of the hull it finds
        const want = v * X[s] * (id === 'stat.heavy' && ship === 'reaper' ? 2 : id === 'stat.overdrive' && ship === 'reaper' ? 2 : step);
        if (!near(g.d[id][i], want)) bad.push(`${ship} ${id} ${s}: ${g.d[id][i]} want ${want}`); }); }
    for (const [key, s, unit] of [['dmg', 'dmg', 100], ['fire', 'fire', 100], ['hp', 'hp', 1], ['regen', 'regen', 1], ['xp', 'xp', 100], ['crit', 'crit', 100]]) {
      const [txt, chip] = g.text[key], shown = parseFloat((/[+-]?[\d.]+/.exec(txt) || [])[0]), i = STAT.indexOf(s), one = g.d['stat.' + key][i] / (ship === 'reaper' && !/^(hp|regen)$/.test(key) ? 2 : 1); n++;
      if (Math.abs(shown - one * unit) > 0.051) bad.push(`${ship} card ${key} says "${txt}", the run gets ${one * unit}`);
      if ((X[s] === 1) !== (chip === '') || (X[s] > 1 && !/▲/.test(chip)) || (X[s] < 1 && !/▼/.test(chip))) bad.push(`${ship} card ${key}: tag "${chip}"`);
    }
  }
  if (got.wk.length < 4 || got.wk.some(w => STAT.some(s => !near(w[2][s], FACTOR[w[1]][s])))) bad.push('weekly: ' + JSON.stringify(got.wk));
  for (const e of errors) bad.push(e);
  console.log((bad.length ? 'FAIL' : 'PASS') + ` ship stats: ${n} numbers on 5 ships, weekly ${got.wk.map(w => w[0] + ' ' + w[1]).join(', ')} with the factors of the week's ship` + (bad.length ? '\n  ' + bad.slice(0, 30).join('\n  ') : ''));
  await b.close(); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
