#!/usr/bin/env node
// The art references of the README, drawn by the game itself (dev tool, not shipped to players).
//
//   node tools/previews.js [--root DIR] [--out DIR] [--only atlas,foes,bosses,motion]
//
// atlas   sprite-preview.png   the ships, every hostile and the pickups, each as its one still picture
// foes    enemy-preview.png    the hostiles of both maps in the middle of a step (anim.js)
// bosses  boss-preview.png     the twelve sector bosses and the seven finales, by name
// motion  docs/hostiles.jpg    hostiles and bosses over time, two in each look: going, winding up, striking, hit, falling apart
// Run it after a change to the art and look at the pictures before you commit them.
'use strict';
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const args = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const root = path.resolve(args.root || path.join(__dirname, '..')), out = path.resolve(args.out || root), only = args.only ? args.only.split(',') : null;
const SAVE = { muted: 1, saveVer: 2, p3v: 1, p3bv: 1, p35v: 1, p4v: 1 };
let browser, bad = 0;

async function open(theme, w, h) {
  const p = await browser.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => { bad++; console.log('page error: ' + e.message); });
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

(async () => {
  browser = await chromium.launch(); await Promise.all((only || Object.keys(T)).map(async (k) => { try { console.log('ok ' + await T[k]()); } catch (e) { bad++; console.log('FAIL ' + k + ': ' + e.message.split('\n')[0]); } }));
  await browser.close(); process.exit(bad ? 1 : 0);
})();
