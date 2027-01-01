#!/usr/bin/env node
// Films weapons in the running game, alone and without upgrades, as loops of 480 x 480 without a visible joint (made for the owner's weapon page, 2026-12-26):
//   node tools/clips.js <folder> [nova-1,nova-sunder]     every state or only these -> <name>.mp4 (H.264), .webm (VP9), .webp (the frame that shows most)
//   --keep leaves the single frames beside them. Needs ffmpeg. About 16 s per state; run two or three lists side by side for all 37.
// A new form or evolution is one more add(...) line: name, weapon, level, evolved, form, seconds (whole numbers of volleys, so that the loop joins).
'use strict';
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), run = require('child_process').execFileSync;
const KEEP = process.argv.includes('--keep'), ARG = process.argv.slice(2).filter(a => a !== '--keep'), OUT = ARG[0] && path.resolve(ARG[0]), ONLY = ARG[1] && ARG[1].split(',');
if (!OUT) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 5).join('\n')); process.exit(1); }
const L = [];                                         // name, weapon, seconds of a loop (whole numbers of volleys, so that the loop joins)
const FAR = { blaster: 0.9, spread: 0.9, missile: 1, orbit: 1.2, nova: 1.1, laser: 1, shield: 0.74 }, EXTRA = 8;   // EXTRA frames: the end of the loop fades into its beginning
const add = (n, k, level, evolved, fork, secs, o) => L.push(Object.assign({ n, w: { key: k, level, evolved: !!evolved, fork: fork || undefined }, secs, far: FAR[k] }, o));
// each weapon as it comes, then its two forms at level 7 and what each of them becomes: <weapon>-1, <weapon>-<form>, <weapon>-e-<form>
add('blaster-1', 'blaster', 1, 0, 0, 4.4); add('blaster-lancer', 'blaster', 7, 0, 'lancer', 4.4); add('blaster-fan', 'blaster', 7, 0, 'fan', 4.4);
add('blaster-e-lancer', 'blaster', 7, 1, 'lancer', 4.95, { far: 1.1, king: 1 }); add('blaster-e-fan', 'blaster', 7, 1, 'fan', 4.95, { far: 1.1 });      // three groups of three shots; king: a foe with endless health goes round the ship. Corona's circle turns by a third
add('spread-1', 'spread', 1, 0, 0, 3.8); add('spread-breacher', 'spread', 7, 0, 'breacher', 3.8); add('spread-ricochet', 'spread', 7, 0, 'ricochet', 3.8);
add('spread-e-breacher', 'spread', 7, 1, 'breacher', 3.8); add('spread-e-ricochet', 'spread', 7, 1, 'ricochet', 3.8, { far: 1 });
add('missile-1', 'missile', 1, 0, 0, 4.6); add('missile-hunter', 'missile', 7, 0, 'hunter', 4.6); add('missile-cluster', 'missile', 7, 0, 'cluster', 4.6);
add('missile-e-hunter', 'missile', 7, 1, 'hunter', 4.6); add('missile-e-cluster', 'missile', 7, 1, 'cluster', 5.2, { mate: ['laser', 1], far: 1.2 });      // mate: the partner weapon on board, whose beam the dragons fire
add('missile-e-cluster-pulsar', 'missile', 7, 1, 'cluster', 7.25, { mate: ['laser', 7, 'lance', 1], far: 1.35 }); add('missile-e-cluster-grid', 'missile', 7, 1, 'cluster', 5.2, { mate: ['laser', 7, 'prism', 1], far: 1.35 });
add('orbit-1', 'orbit', 1, 0, 0, 4); add('orbit-bulwark', 'orbit', 7, 0, 'bulwark', 4, { shots: 1 }); add('orbit-twin', 'orbit', 7, 0, 'twin', 4);
add('orbit-e-bulwark', 'orbit', 7, 1, 'bulwark', 5.236, { shots: 1, far: 1.5 }); add('orbit-e-twin', 'orbit', 7, 1, 'twin', 5.236, { far: 1.6 });                     // one breath of the rings
add('nova-1', 'nova', 1, 0, 0, 4.4); add('nova-overpressure', 'nova', 7, 0, 'overpressure', 6.16); add('nova-sunder', 'nova', 7, 0, 'sunder', 5.28);
add('nova-e-overpressure', 'nova', 7, 1, 'overpressure', 6.16, { far: 1.35 }); add('nova-e-sunder', 'nova', 7, 1, 'sunder', 5.28);
add('laser-1', 'laser', 1, 0, 0, 3.9); add('laser-lance', 'laser', 7, 0, 'lance', 4.875); add('laser-prism', 'laser', 7, 0, 'prism', 3.9);
add('laser-e-lance', 'laser', 7, 1, 'lance', 7.25, { far: 1.2 }); add('laser-e-prism', 'laser', 7, 1, 'prism', 3.9, { far: 1.1 });      // Pulsar: its beam stays for two seconds, then it reloads
add('shield-1', 'shield', 1, 0, 0, 6.5, { shots: 2 }); add('shield-mirror', 'shield', 7, 0, 'mirror', 6.5, { shots: 2 }); add('shield-ram', 'shield', 7, 0, 'ram', 6.5, { touch: 1 });
add('shield-e-mirror', 'shield', 7, 1, 'mirror', 6.5, { shots: 2, far: 1.45, crowd: 1 }); add('shield-e-ram', 'shield', 7, 1, 'ram', 6.5, { touch: 1, far: 1 });      // crowd: enough foes for the wave to throw
const D = new Date(), TODAY = D.getFullYear() + '-' + String(D.getMonth() + 1).padStart(2, '0') + '-' + String(D.getDate()).padStart(2, '0');
const SAVE = { login: { last: TODAY, streak: 2 }, saveVer: 2, coins: 0, muted: 1, ships: ['vanguard'], ship: 'vanguard', p3v: 1, p3bv: 1, p35v: 1, p4v: 1, guide: { n40: 1 }, p35: { k2: 1, s4: 1, n35: { shown: 1 } }, skipV: 3, viewHint: 1, exp: { clears: 1 }, maps: { frontier: { w: 40, c: 4, open: 1 } } };
const SHIP = { blaster: 'vanguard', spread: 'reaper', missile: 'specter', orbit: 'bastion', nova: 'vanguard', laser: 'sovereign', shield: 'vanguard' };
(async () => {
  const b = await chromium.launch();
  for (const s of L) { if (ONLY && !ONLY.includes(s.n)) continue;
    const far = s.far || 1, V = Math.round(500 * far), cx = await b.newContext({ viewport: { width: V, height: V }, deviceScaleFactor: 480 / V }), p = await cx.newPage(); p.on('pageerror', e => console.log(s.n, 'page error', e.message));
    const sv = JSON.parse(JSON.stringify(SAVE)); sv.ship = SHIP[s.w.key]; sv.ships = ['vanguard', sv.ship]; sv.maps = { frontier: { w: 40, c: 4, open: 1 } };
    await p.addInitScript((v) => { localStorage.setItem('nova_survivor_save_v2', v); }, JSON.stringify(sv));
    await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForFunction(() => window.NOVA && NOVA.p5 && !document.getElementById('splash'), null, { timeout: 20000 });
    await p.evaluate(() => { window.requestAnimationFrame = () => 0; window.requestIdleCallback = () => 0; });
    const dir = path.join(OUT, s.n + '-frames'); fs.mkdirSync(dir, { recursive: true });
    await p.evaluate((s) => { const N = NOVA, G = N.G; let q = 4711; Math.random = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      let clk = 1e6; performance.now = () => clk; N.p5.force('frontier'); G.state = 'menu'; document.getElementById('playBtn').click(); const P = G.player; P.maxHp = P.hp = 1e9; P.weapons = [Object.assign({ _cd: 0 }, s.w)]; if (s.mate) P.weapons.push({ _cd: 0, key: s.mate[0], level: s.mate[1], fork: s.mate[2], evolved: !!s.mate[3] }); P.abil = []; P.mods = [];
      if (s.touch) Object.defineProperty(P, 'moving', { get: () => true, set() {} });      // the Ram Plate strikes only while the ship flies; every loop starts with all charges, then only what comes back by itself
      P.damageMult = 1; P.fireRateMult = 1; P.crit = 0; P.rangeMult = 1; P.projBonus = 0; P.projMult = 1; P.areaMult = 1; P.statLvl = {}; if (P.k) for (const z in P.k) P.k[z] = 1;
      while (Sprites.stats().rigQueue) Sprites.rigWork(1e9); for (const k of Sprites.group('arms')) Sprites._cache[k];
      const far = s.far || 1, R = 265 * far, foes = []; let n = 0; const shield = s.w.key === 'shield' && !s.crowd;
      const TYPE = ['grunt', 'grunt', 'swarm', 'grunt', 'dasher', 'swarm', 'grunt', 'tank'];
      const put = (e, a, r) => { e.x = Math.cos(a) * r; e.y = Math.sin(a) * r; };
      const born = (first) => { const i = n++, t = TYPE[i % TYPE.length], e = N.spawnEnemy(4, t), a = (i * 2.39996) % 6.28318; const h = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1; e.r0 = shield ? 105 + 70 * h : 74 * Math.sqrt(far) + (R - 82) * Math.pow(h, 0.86); e.w0 = (t === 'swarm' ? 46 : t === 'tank' ? 16 : 28) * (i % 5 === 3 ? -1 : 1);
        put(e, a, first ? e.r0 : R * 1.12 + 26); if (s.touch) { e.mid = foes.filter(q => q.mid).length < 5; e.x = e.mid ? ((i * 7) % 5 - 2) * 9 : (((i * 0.618) % 1) * 2 - 1) * R * 0.95; e.y = first ? (((i * 0.382) % 1) * 2 - 1) * R * 1.2 : -R * 1.2; }      // touch: foes stream down the picture, five of the fifteen towards the ship
        e.hp = e.maxHp = t === 'tank' ? 260 : t === 'swarm' ? 34 : 70; e.shoots = false; e.dash = false; e.xp = e.coin = 0; e.dmg = 0; e.affix = null; e.elite = false; e.spd = 0; e.inb = 0; if (s.touch) e.dmg = 1; foes.push(e); return e; };
      const M = s.touch ? 15 : shield ? 7 : Math.round(27 * (far > 1 ? far * 1.25 : 1)); for (let i = 0; i < M; i++) born(true);
      const king = s.king ? N.spawnEnemy(4, 'brute') : null; if (king) { king.hp = king.maxHp = 1e9; king.dmg = king.spd = king.xp = king.coin = king.inb = 0; king.shoots = false; }
      const gun = []; if (s.shots) for (let i = 0; i < 3; i++) { const e = N.spawnEnemy(4, 'shooter'); put(e, [-0.9, 2.3, 0.5][i], (shield ? 142 + 8 * i : 178 + 10 * i) * (far > 1.3 ? 1.25 : 1)); e.hp = e.maxHp = 1e9; e.spd = 0; e.shoots = false; e.dmg = 0; e.xp = e.coin = 0; e.inb = 0; e.ax = e.x; e.ay = e.y; gun.push(e); }
      let T = 0; window.TICK = () => { clk += 1000 / 60; T++;
        const t = T / 60; P.face = shield ? -Math.PI / 2 : -Math.PI / 2 + 0.9 * Math.sin(t * Math.PI * 2 / s.secs);
        for (let i = foes.length - 1; i >= 0; i--) if (foes[i].dead) foes.splice(i, 1); if (foes.length < M && T % 5 === 0) born(false);
        if (s.touch) { if (T % Math.round(s.secs * 60) === 1) { P.shield = P.shieldMax; P.ram = P.comet = 0; } for (const e of foes) { e.y += (P.comet > 0 ? 430 : 100) / 60; if (e.y > R * 1.25) e.y = -R * 1.25; e.spd = 0; } }
        else for (const e of foes) { const d = Math.hypot(e.x, e.y) || 1, ux = e.x / d, uy = e.y / d, vr = Math.max(-120, Math.min(120, (e.r0 - d) * 1.6)); e.x += (ux * vr - uy * e.w0) / 60; e.y += (uy * vr + ux * e.w0) / 60; e.spd = 0; }
        for (const e of gun) { e.x = e.ax; e.y = e.ay; if (e.knock) e.knock.x = e.knock.y = 0; e.hp = e.maxHp; }
        if (gun.length) { const per = s.shots === 2 ? 78 : 40; if (T % per === 20) { const e = gun[(T / per | 0) % gun.length], g = Math.atan2(-e.y, -e.x); G.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(g) * 220, vy: Math.sin(g) * 220, r: 7, dmg: 1, life: 4, src: e }); } }
        if (king) { const a = 1.9 - t * Math.PI * 2 / s.secs, d = 150 * far; king.x = Math.cos(a) * d; king.y = Math.sin(a) * d; king.knock.x = king.knock.y = 0; king.hp = king.maxHp; }
        G.enemies = foes.concat(gun, king || []); G.gems.length = G.coins.length = 0; if (G.items) G.items.length = 0; G.texts.length = 0; G.waveT = 5; G.threat = -1e9; G.pendingLevels = 0; G.state = 'play'; P.hp = P.maxHp; P.x = 0; P.y = 0; if (s.crowd) P.shield = P.shieldMax; if (s.w.key !== 'shield') P.invuln = 9; else if (P.invuln > 0.5) P.invuln = 0;
        N.step(1 / 60, 1); G.shake = 0; G.flash = 0; G.texts.length = 0; };
      const small = document.createElement('canvas'), sg = small.getContext('2d', { willReadFrequently: true }); small.width = small.height = 60;
      window.SHOT = () => { N.render(); const c = document.getElementById('game'); sg.drawImage(c, 0, 0, 60, 60); const d = sg.getImageData(0, 0, 60, 60).data; let v = 0;      // v: bright pixels, the middle counts double
        for (let i = 0; i < 3600; i++) { const b = Math.max(0, Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) - 120), x = i % 60, y = i / 60 | 0; v += x > 11 && x < 48 && y > 11 && y < 48 ? b * 2 : b; } return [c.toDataURL('image/png'), v]; };
      const warm = Math.round((s.w.key === 'orbit' ? 2 : 1) * s.secs * 60); for (let i = 0; i < warm; i++) TICK();
    }, s);
    const frames = Math.round(s.secs * 30) + EXTRA; let best = EXTRA, top = -1; const png = i => path.join(dir, String(i).padStart(4, '0') + '.png');
    for (let i = 0; i < frames; i++) { const [u, v] = await p.evaluate(() => { TICK(); TICK(); return SHOT(); }); fs.writeFileSync(png(i), Buffer.from(u.split(',')[1], 'base64')); if (i >= EXTRA && v > top) { top = v; best = i; } }
    await cx.close();
    // the loop: frames EXTRA to the end, their last EXTRA fade into the first ones
    const all = path.join(dir, '%04d.png'), fade = EXTRA / 30, join = ['-framerate', '30', '-start_number', String(EXTRA), '-i', all, '-framerate', '30', '-start_number', '0', '-t', fade.toFixed(5), '-i', all, '-filter_complex',
      `[0:v]format=yuv444p[a];[1:v]format=yuv444p[b];[a][b]xfade=transition=fade:duration=${fade.toFixed(5)}:offset=${((frames - 2 * EXTRA) / 30).toFixed(5)},scale=480:480:flags=lanczos,format=yuv420p`, '-threads', '1', '-an'];
    const ff = (a, f) => run('ffmpeg', ['-v', 'error', '-y'].concat(a, path.join(OUT, s.n + f)), { stdio: ['ignore', 'inherit', 'inherit'] });
    ff(join.concat('-c:v', 'libx264', '-crf', '27', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'), '.mp4');
    ff(join.concat('-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '43', '-deadline', 'good', '-cpu-used', '3'), '.webm'); ff(['-i', png(best), '-vf', 'scale=480:480:flags=lanczos', '-c:v', 'libwebp', '-quality', '80'], '.webp');
    if (!KEEP) fs.rmSync(dir, { recursive: true }); console.log(s.n.padEnd(22), ((frames - EXTRA) / 30).toFixed(2) + ' s', ['.mp4', '.webm', '.webp'].map(f => Math.round(fs.statSync(path.join(OUT, s.n + f)).size / 1024) + ' kB ' + f.slice(1)).join(', ')); }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
