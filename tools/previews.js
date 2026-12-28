#!/usr/bin/env node
// The art references of the README, drawn by the game itself (dev tool, not shipped to players).
//
//   node tools/previews.js [--root DIR] [--out DIR] [--only atlas,foes,bosses,motion,arms] [--look comic|tarot]
//
// atlas   sprite-preview.png   the ships, every hostile and the pickups, each as its one still picture
// foes    enemy-preview.png    the hostiles of both maps in the middle of a step (anim.js)
// bosses  boss-preview.png     the twelve sector bosses and the seven finales, by name
// motion  docs/hostiles.jpg    hostiles and bosses over time, two in each look: going, winding up, striking, hit, falling apart
// arms    docs/arms.jpg        every weapon, form, evolution, ultimate and variant in a fight (arms.js), one weapon a row; with --look the same sheet in that look, docs/arms-<look>.jpg
// Run it after a change to the art and look at the pictures before you commit them.
'use strict';
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const root = path.resolve(args.root || path.join(__dirname, '..')), out = path.resolve(args.out || root), only = args.only ? args.only.split(',') : null;
const SAVE = { muted: 1, saveVer: 2, p3v: 1, p3bv: 1, p35v: 1, p4v: 1 };
let browser, bad = 0;

async function open(theme, w, h, dpr) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr || 1 }); p.on('pageerror', e => { bad++; console.log('page error: ' + e.message); });
  await p.addInitScript((s) => { try { localStorage.setItem('nova_survivor_save_v2', s); } catch (_) {} }, JSON.stringify(Object.assign({ theme }, SAVE)));
  await p.goto('file://' + path.join(root, 'index.html')); await p.waitForFunction(() => window.NOVA && NOVA.p5 && window.Anim && !document.getElementById('splash'), null, { timeout: 20000 }); await p.evaluate(() => document.fonts.ready.then(() => 1));
  await p.evaluate(LIB, [w, h]); return p;
}
const LIB = ([W, H]) => {                            // in the page
  window.requestAnimationFrame = () => 0; window.requestIdleCallback = () => 0;
  window.READY = (keys) => { Sprites.rigWant(keys); let n = 0; while (Sprites.stats().rigQueue && n++ < 20000) Sprites.rigWork(60); };
  window.SHEET = (bg) => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.style.cssText = 'position:fixed;left:0;top:0;z-index:99999'; document.body.appendChild(c); const g = c.getContext('2d'); g.fillStyle = bg || '#0c1224'; g.fillRect(0, 0, W, H);
    if (!bg) { const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, '#0d1626'); l.addColorStop(0.5, '#0e1428'); l.addColorStop(1, '#090d18'); g.fillStyle = l; g.fillRect(0, 0, W, H); } return g; };
  window.TITLE = (g, s, y) => { g.fillStyle = '#8a99b8'; g.textAlign = 'left'; g.font = '700 26px Saira, sans-serif'; let x = 36; for (const c of s) { g.fillText(c, x, y); x += g.measureText(c).width + 6; } g.textAlign = 'center'; };
  window.NAME = (g, s, x, y) => { g.fillStyle = '#d5deef'; g.font = '500 23px Manrope, sans-serif'; g.fillText(s, x, y); };
  window.FOE = (key, r) => ({ type: key, r: r || 30, x: 0, y: 0, hp: 100, maxHp: 100, spd: 40, hitFlash: 0, frozen: 0, boss: /^[fbuv]_/.test(key), dash: key === 'dasher', dashState: 'approach', dvx: 0, dvy: -1, ai: { manta: 'manta', grasper: 'grasp', angler: 'lure' }[key], ms: 0, gs: 0, shootCD: 9, healCD: 9, aCD: 9, atkCD: 9, chargeT: 0, bp: null });
  window.BEGIN = (g, t, p) => Anim.begin(g, { t, p, view: [-1e5, 1e5, -1e5, 1e5], slow: 1, level: 0, lite: false, prn: document.documentElement.classList.contains('th'), state: 'play' });
  // one of them after a second and a half on its way, nose up
  window.CALM = (g, key, x, y, size, s) => { const e = FOE(key); for (let k = 0; k <= s * 60; k++) { BEGIN(g, 1 + k / 60, { x: 30, y: e.y - 300, r: 14 }); e.y -= 0.6; const rot = Anim.pose(e, key, x, y, size, 0, 1); if (k + 1 > s * 60) { Sprites.castShadow(g, key, x, y, size, rot, 0.6); Anim.draw(g, 1); } } };
};
const T = {};

T.atlas = async () => { const W = 1840, H = 1200, p = await open('', W, H); await p.evaluate(() => {
  const g = SHEET(), M = NOVA.p5.MAPS, L = [['player', 'Vanguard'], ['ship_reaper', 'Reaper'], ['ship_bastion', 'Bastion'], ['ship_specter', 'Specter'], ['ship_sovereign', 'Sovereign']];
  for (const m of M.slice(0, 2)) for (const k of m.basics.concat(Object.keys(m.intro))) L.push([k, k]); L.push(['hatch', 'hatch'], ['coin', 'coin'], ['gem', 'gem'], ['missile', 'missile']); TITLE(g, 'NOVA SURVIVOR · SPRITE ATLAS', 48);
  L.forEach(([k, n], i) => { const c = 7, w = 1840 / c, x = w * (i % c + 0.5), y = 190 + Math.floor(i / c) * 283, s = k === 'coin' || k === 'gem' ? 130 : 150; if (!Sprites._DEFS[k]) throw new Error('no sprite ' + k); if (k !== 'coin' && k !== 'gem') Sprites.castShadow(g, k, x, y, s, 0, 0.6); Sprites.draw(g, k, x, y, s, 0); NAME(g, n, x, y + 132); });
}); await p.screenshot({ path: path.join(out, 'sprite-preview.png') }); await p.close(); return 'sprite-preview.png'; };

T.foes = async () => { const W = 1960, H = 760, p = await open('', W, H); await p.evaluate(() => {
  const g = SHEET(), M = NOVA.p5.MAPS; [['HOSTILES · THE FRONTIER', M[0]], ['HOSTILES · THE VEIL', M[1]]].forEach(([title, m], r) => { const K = m.basics.concat(Object.keys(m.intro)), w = 1920 / K.length, y = r * 380; READY(K); TITLE(g, title, y + 46);
    K.forEach((k, i) => { CALM(g, k, 20 + w * (i + 0.5), y + 195, Math.min(190, w * 0.9), 1.5 + i * 0.13); NAME(g, k, 20 + w * (i + 0.5), y + 340); }); });
}); await p.screenshot({ path: path.join(out, 'enemy-preview.png') }); await p.close(); return 'enemy-preview.png'; };

T.bosses = async () => { const W = 1800, H = 1210, p = await open('', W, H), n = await p.evaluate(() => {
  const g = SHEET(), M = NOVA.p5.MAPS, R = [['SECTOR BOSSES · THE FRONTIER', M[0].bosses], ['SECTOR BOSSES · THE VEIL', M[1].bosses], ['FINALES', M[0].ultras.concat(M[1].ultras)]]; READY([].concat(...R.map(r => r[1].map(d => d.sprite))));
  R.forEach(([title, L], r) => { const w = 1760 / L.length, y = r * 400; TITLE(g, title, y + 46); L.forEach((d, i) => { CALM(g, d.sprite, 20 + w * (i + 0.5), y + 205, Math.min(240, w * 0.92), 1.5); NAME(g, d.name, 20 + w * (i + 0.5), y + 368); }); }); return R.reduce((s, r) => s + r[1].length, 0);
}); await p.screenshot({ path: path.join(out, 'boss-preview.png') }); await p.close(); return 'boss-preview.png, ' + n + ' bosses'; };

T.motion = async () => { const C = 150, AT = [0.4, 0.9, 1.5, 1.9, 2.3, 2.5, 2.8, 3.3, 3.87, 4.28, 4.42, 4.56], W = C * AT.length, H = C * 2, S = [];
  for (const [th, keys, bg] of [['', ['f_marauder', 'manta'], '#0b1020'], ['comic', ['f_eye', 'angler'], '#F4EFDD'], ['tarot', ['f_ram', 'swarm'], '#FFF3DC']]) { const p = await open(th, W, H); await p.evaluate(([K, bg, C, AT]) => {
    const g = SHEET(bg), BK = { f_marauder: 'summon', f_ram: 'charge', f_eye: 'beam' }; READY(K); K.forEach((key, row) => {
      const S = C * 0.80, e = FOE(key, S / 2.7), face = !e.boss, h = 0.6, DT = 1 / 60; let i = 0, gone = 0; if (BK[key]) e.bp = { key: BK[key], phase: 'idle', t: 0, teleT: 0.8, ang: h, dir: 1, def: {} };
      for (let f = 0; i < AT.length; f++) { const t = f * DT, w = t >= 1.6 && t < 2.4, s = t >= 2.4 && t < 3.2;      // wind-up, strike
        if (!gone) { const v = w ? 0 : s && /manta|angler|f_ram/.test(key) ? 420 : 45; e.x += Math.cos(h) * v * DT; e.y += Math.sin(h) * v * DT; if (key === 'manta') e.ms = w ? 2 : s ? 3 : 1; if (key === 'angler') e.ms = w ? 1 : s && t < 2.82 ? 2 : 0;
          if (e.bp) { const ph = w ? 'tele' : s ? 'act' : 'idle'; if (ph !== e.bp.phase) { e.bp.phase = ph; e.bp.t = 0; } else e.bp.t += DT; } e.hitFlash = t > 3.85 && t < 3.93 ? 0.08 - (t - 3.85) : 0; if (t > 3.6) e.hp = 30; }
        BEGIN(g, row * 100 + 1 + t, { x: e.x + 160, y: e.y + 90, r: 14 }); if (t >= 4.2 && !gone) { gone = 1; Anim.down(e); }
        const shot = t + 1e-6 >= AT[i], x = (i + 0.5) * C, y = (row + 0.5) * C; if (shot) { g.save(); g.beginPath(); g.rect(i * C, row * C, C, C); g.clip(); }
        if (!gone) { Anim.pose(e, key, x, y, S, face ? h + Math.PI / 2 : 0, 1); if (shot) { Anim.draw(g, 1); if (e.hitFlash > 0) Anim.mask(g, 0.85 * e.hitFlash / 0.08); } } else if (shot) Anim.wrecks(g, x - e.x, y - e.y);
        if (shot) { g.restore(); i++; } } Anim._F.length = 0; });
  }, [keys, bg, C, AT]); S.push((await p.screenshot()).toString('base64')); await p.close(); }
  const p = await browser.newPage({ viewport: { width: W, height: H * S.length } }); await p.setContent('<style>body{margin:0}img{display:block}</style>' + S.map(s => '<img src="data:image/png;base64,' + s + '">').join('')); await p.waitForTimeout(200);
  fs.mkdirSync(path.join(out, 'docs'), { recursive: true }); await p.screenshot({ path: path.join(out, 'docs', 'hostiles.jpg'), type: 'jpeg', quality: 88 }); await p.close(); return 'docs/hostiles.jpg'; };

T.arms = async () => { const look = args.look || '', p = await open(look, 900, 900, 2), r = await p.evaluate((look) => {
    const N = NOVA, G = N.G, W = N.WEAPONS, F = N.p2b.FORKS, V = N.p3b.P3_VARIANTS, C = 250, H = C + 44, K = Object.keys(W), wp = K.filter(k => !W[k].unique), ul = K.filter(k => W[k].unique), rows = wp.map(() => []).concat([[]]); let sd = 11, clk = 1e6; performance.now = () => clk;
    Math.random = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    // a row for each weapon: as it comes, one form and its evolution, the other form and its evolution, then an ultimate and its variant; the last row has the two modules that strike
    wp.forEach((k, r) => { rows[r].push([k, W[k].name, { key: k, level: 5 }]); for (const f of F[k]) rows[r].push([k + '.' + f.id, f.title, { key: k, level: 5, fork: f.id }], [k + 'E.' + f.id, f.evolve.name, { key: k, level: 7, evolved: true, fork: f.id }]); });
    ul.forEach((k, r) => rows[r].push([k, W[k].name], [k + 'V', V[k].name])); rows[wp.length].push(null, null, null, null, null, ['gravwell', 'Gravity Well'], ['chain', 'Chain Reactor']);
    // the best moment (steps after the first shot), and how much of the field a cell shows
    const AT = { blaster: 15, blasterE: 14, spread: 14, spreadE: 21, missile: 22, 'missile.hunter': 30, 'missile.cluster': 40, missileE: 34, orbit: 30, orbitE: 30, nova: 10, 'nova.overpressure': 8, 'nova.sunder': 14, novaE: 11, 'novaE.overpressure': 10, 'novaE.sunder': 13, laser: 4, 'laser.lance': 3, 'laser.prism': 3, laserE: 3, 'laserE.lance': 4, 'laserE.prism': 3, shield: 9, shieldE: 9, tempest: 10, tempestV: 8, meteor: 38, meteorV: 42, singularity: 70, singularityV: 60, cryo: 18, cryoV: 30, chrono: 50, chronoV: 24, annihilate: 14, annihilateV: 7, goldrush: 40, goldrushV: 40, gravwell: 50, chain: 9 }, FL = { tempest: 3.5, meteor: 4.5, singularity: 5, cryo: 4, chrono: 3, annihilate: 5, goldrush: 1 };
    const VIEW = { orbitE: 460, 'orbitE.bulwark': 460, 'orbitE.twin': 560, shield: 210, shieldE: 230, blaster: 340, blasterE: 380, meteor: 620, singularity: 520, singularityV: 520, cryo: 560, cryoV: 420, annihilate: 900, meteorV: 520, orbit: 420, 'orbit.bulwark': 420, 'orbit.twin': 420, gravwell: 420, chain: 260, chrono: 360, chronoV: 260, goldrush: 300, goldrushV: 300 };
    const POS = [[150, -50], [95, -75], [185, 25], [235, -95], [120, 70], [-150, -110], [-120, 60], [30, -165], [-60, -140], [-190, 10], [20, 150], [160, 150]], TYPE = ['grunt', 'swarm', 'dasher', 'tank', 'shooter', 'brute', 'grunt', 'grunt', 'swarm', 'healer', 'grunt', 'splitter'], cv = document.getElementById('game'), out = document.createElement('canvas'); out.width = 7 * C + 8 * 8; out.height = rows.length * H + 60; const g = out.getContext('2d'), ink = { '': ['#0b101f', '#d5deef', '#8a99b8'], comic: ['#0C0810', '#ffffff', '#FFE21F'], tarot: ['#0C3B3F', '#FFF3DC', '#E2B03A'] }[look]; g.fillStyle = ink[0]; g.fillRect(0, 0, out.width, out.height);
    g.fillStyle = ink[2]; g.font = '700 26px Saira, sans-serif'; let x = 12; for (const c of 'WEAPONS AND ULTIMATES') { g.fillText(c, x, 38); x += g.measureText(c).width + 6; } g.textAlign = 'center'; const font = { '': '600 19px Manrope, sans-serif', comic: "400 19px 'Protest Strike', sans-serif", tarot: '600 22px Grenze, serif' }[look]; for (const k of Sprites.group('arms')) Sprites._cache[k]; let n = 0;
    rows.forEach((L, r) => L.forEach((cell, i) => { if (!cell) return; const [kind, name, w] = cell, a = !w && kind.replace(/V$/, ''), abil = a && W[a], base = kind.replace(/\..*/, ''), at = AT[kind] || AT[base]; G.state = 'menu'; document.getElementById('playBtn').click(); const P = G.player; P.maxHp = P.hp = 1e9; P.crit = 0; P.weapons = []; P.abil = []; P.mods = []; P.face = -0.35; G.enemies.length = 0; G.var = {};
      const D = TYPE.map((t, j) => { const e = N.spawnEnemy(12, t); e.x = P.x + POS[j][0]; e.y = P.y + POS[j][1]; e.hp = e.maxHp = 1e9; e.spd = 0; e.inb = 0; e.shoots = e.heals = e.dash = e.xp = e.coin = 0; e._x = e.x; e._y = e.y; return e; });
      const step = () => { clk += 1000 / 60; G.enemies = D.filter(e => !e.dead); if (!abil && kind !== 'gravwell') for (const e of D) { e.x = e._x; e.y = e._y; e.knock.x = e.knock.y = 0; } G.gems.length = G.coins.length = G.texts.length = 0; G.pendingLevels = 0; G.waveT = 5; G.state = 'play'; N.step(1 / 60, 1); G.shake = G.flash = 0; G.zoom = 1; };
      for (let j = 0; j < 60; j++) { step(); if (Sprites.rigWork) Sprites.rigWork(1e9); } N.render(); FX.clear(); Arms.clear(); if (w) P.weapons = [Object.assign({ _cd: 0, _v: kind === 'blasterE.lancer' ? 2 : 0 }, w)]; if (/^shield/.test(kind)) { for (let j = 0; j < 3; j++) step(); P.shield = P.shieldMax; }
      if (abil) { if (kind !== a) G.var[a] = 1; P.abil = [{ key: a, abil: 10, level: FL[a], _cd: 0 }]; } if (kind === 'gravwell' || kind === 'chain') { P.mods = [kind]; G.p3GwT = 6.99; }
      const halo = /^orbitE/.test(kind);              // Halo of Ruin breathes between one and three times its radius: held where all of it is in the picture
      for (let f = 1; f <= at; f++) { if (halo) G.time = (10 * Math.PI * 2 - (/twin/.test(kind) ? 1.3 : 0.72)) / 1.2;  if (f === 2 && /^shield/.test(kind)) { P.invuln = 0; N.hurtPlayer(50, -0.35); } if (f === 2 && kind === 'chain') { D[0].hp = 1; N.dealDamage(D[0], 5); } step(); if (w && w.key !== 'orbit') P.weapons[0]._cd = 9; if (P.abil[0]) P.abil[0]._cd = 9; G.texts.length = 0; N.render(); }
      const v = VIEW[kind] || VIEW[base] || 400, q = cv.width / 900, up = /^(goldrush|tempest)/.test(kind) ? -40 : 0, cx = kind === 'chain' ? D[0]._x : kind === 'gravwell' || /^(meteor|singularity)/.test(kind) ? (G.hazards[0] || P).x : P.x, cy = kind === 'chain' ? D[0]._y : kind === 'gravwell' || /^(meteor|singularity)/.test(kind) ? (G.hazards[0] || P).y : P.y, sx = Math.max(0, Math.min(900 - v, cx - G.camX - v / 2)), sy = Math.max(0, Math.min(900 - v, cy - G.camY - v / 2 + up)), X = 8 + i * (C + 8), Y = 60 + r * H;
      g.imageSmoothingQuality = 'high'; g.drawImage(cv, sx * q, sy * q, v * q, v * q, X, Y, C, C); g.fillStyle = ink[1]; g.font = font; g.fillText(name, X + C / 2, Y + C + 27, C - 4); n++; })); 
    g.textAlign = 'left'; g.fillStyle = ink[2]; g.font = font; ['One row for each weapon, from left to right:', 'the weapon as it comes, its first form and what that form becomes,', 'its second form and what that one becomes.', 'Then an ultimate and its variant; below them the two modules that strike.'].forEach((t, j) => g.fillText(t, 12, 60 + wp.length * H + 60 + j * 34));
    return [out.toDataURL('image/jpeg', 0.86), n]; }, look);
  const f = path.join(out, 'docs', 'arms' + (look ? '-' + look : '') + '.jpg'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(r[0].split(',')[1], 'base64')); await p.close(); return f + ', ' + r[1] + ' kinds'; };

(async () => {
  browser = await chromium.launch(); await Promise.all((only || Object.keys(T)).map(async (k) => { try { console.log('ok ' + await T[k]()); } catch (e) { bad++; console.log('FAIL ' + k + ': ' + e.message.split('\n')[0]); } }));
  await browser.close(); process.exit(bad ? 1 : 0);
})();
