// Checks for the Flight Log and its cosmetics (docs/phase4-breadth-and-cadence.md 4.5; the save block: saves.js --only log).
//   node tools/bot/flightlog.js [--root DIR] [--file nova-survivor.html] [--only marks,points,looks,colours,ui,draws] [--perf]
//   marks   24 marks cost 400 … 3,000 points, 42,520 a volume; every boundary; the rewards are the spec's, in its order
//   points  real runs: a defeat, a clear with Board feats, Endless, a give-up, weekly medals (each once), a clear recovered at boot
//   looks   only earned looks can be equipped, one per kind; each does what it says; none changes a ship's numbers; Reduced effects stops kill effects
//   colours bolts are never red or dark, frames 3:1 against the bar, callsigns and menu text readable on every backdrop, bursts at most 6 particles
//   ui      the dot, the toast after Collect, the Hangar panel, the log sheet (equip, take off, back), a full volume
//   draws   eight wave-36 fights with every look on against none, in turn within the same fight: what a frame draws grows by less than 5% (counted)
//   --perf  only this: the same in three fights, but the time: each frame, drawn to the end, takes less than 10% longer. Run it alone.
'use strict';
const { open, restart, done, line, runGroups, newbie, clone, eq } = require('./weekly.js');
const COST = Array.from({ length: 24 }, (_, i) => Math.min(3000, 400 + 120 * i)), SUM = COST.map((_, i) => COST.slice(0, i + 1).reduce((a, b) => a + b, 0));
const REWARDS = ['Ion Blue engine trail', 'Brass HUD frame', 'Lime blaster bolts', 'Sparks kill effect', 'Ion Belt menu backdrop', 'Solar White engine trail', 'Gold callsign', 'Violet blaster bolts',
  'Circuit HUD frame', 'Rings kill effect', 'Emerald engine trail', 'Crimson Expanse menu backdrop', 'Ice blaster bolts', 'Cyan callsign', 'Shards kill effect', 'Plasma Pink engine trail', 'Holo HUD frame',
  'Void Reach menu backdrop', 'Gold blaster bolts', 'Rose callsign', 'Aurora engine trail', 'Halo kill effect', 'Event Horizon menu backdrop', 'Logbook paint for every ship'];
const lum = (h) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const hue = (h) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); if (!d) return null; return 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4); };
const pilot = (lp, more) => { const s = clone(newbie); s.lifeStats = Object.assign({}, s.lifeStats, { runs: 9, bosses: 3 }); s.fs = { boss: 1, death: 1, hint: 1, dot: 0 }; s.p4 = { fl: { lp, seen: 0, ret: 0 } }; const d = new Date(); s.login = { last: d.getUTCFullYear() + '-' + (d.getUTCMonth() + 1) + '-' + d.getUTCDate(), streak: 1 };   // today's reward is claimed: no popup
  return Object.assign(s, more); };

const GROUPS = {
  async marks() {
    const page = await open(), r = await page.evaluate((sums) => { const L = NOVA.p4.log; return { m: L.marks().map(m => [m.cost, m.name + ' ' + m.noun]), at: sums.map(s => [L.at(s - 1), L.at(s)]), far: L.at(1e7), z: L.at(0), st: L.state() }; }, SUM);
    line(eq(r.m.map(m => m[0]), COST) && SUM[23] === 42520, 'marks 24 marks cost 400, 520 … 3,000: 42,520 a volume');
    line(eq(r.m.map(m => m[1]), REWARDS), 'marks the 24 rewards are the spec\'s, in its order', eq(r.m.map(m => m[1]), REWARDS) ? '' : JSON.stringify(r.m.map(m => m[1])));
    line(r.at.every(([a, b], i) => a.mark === i && a.into === COST[i] - 1 && a.need === COST[i] && b.mark === i + 1 && b.into === 0 && b.need === (COST[i + 1] || 0)) && r.far.mark === 24 && r.far.into === 1e7 - 42520 && eq(r.z, { mark: 0, into: 0, need: 400 }), 'marks every boundary, one point before and on it; points past mark 24 are kept');
    line(r.st.lp === 0 && r.st.ret === 0 && r.st.mark === 0 && Object.values(r.st.cos).every(v => v === null), 'marks a new player starts at zero, with the default looks', JSON.stringify(r.st)); await done(page);
  },
  async points() {
    let page = await open({ save: newbie });
    const r = await page.evaluate(() => {
      const L = NOVA.p4.log, G = NOVA.G, out = {}, last = () => JSON.parse(localStorage.getItem('nova_runlog_v1')).slice(-1)[0], btn = (id) => document.getElementById(id).click();
      const run = (name, how, start) => { const a = L.state().lp; (start || (() => btn('playBtn')))(); how(); T.collect(); const c = last(), s = JSON.parse(localStorage.getItem('nova_survivor_save_v2')).p4.fl.lp;
        out[name] = { got: L.state().lp - a, stored: s - a, last: L.state().last, wp: c.wp, b: c.bosses, c: c.cleared, f: (c.feats || []).length, how: c.out, md: c.wk ? c.wk.medal : null }; };
      run('fell', () => { T.toWave(13); T.die(); });
      run('gave up', () => { T.toWave(4); NOVA.pauseGame ? NOVA.pauseGame() : 0; G.state = 'pause'; btn('quitBtn'); btn('quitBtn'); for (let i = 0; i < 5 && G.state !== 'gameover'; i++) NOVA.step(1 / 60, 1); });
      run('cleared', () => { T.clear(); NOVA.expeditionExtract(); });
      run('endless', () => { T.clear(); NOVA.expeditionContinue(); T.settle(); T.toWave(47); T.die(); });
      const id = NOVA.p4.weekly.week().id, wk = () => NOVA.p4.weekly.start(id);
      run('weekly bronze', () => { T.toWave(12); T.die(); }, wk); run('weekly bronze again', () => { T.toWave(14); T.die(); }, wk); run('weekly gold', () => { T.toWave(32); T.die(); }, wk);
      return out; });
    const M = [50, 50, 75, 100]; let paid = 0;
    for (const k in r) { const x = r[k]; let w = 10 * x.wp + 25 * x.b + (x.c ? 150 : 0) + 40 * x.f; if (x.md != null) { for (let i = paid; i < x.md; i++) w += M[i]; paid = Math.max(paid, x.md); }
      line(x.got === w && x.stored === w && x.last === w && x.wp > 0, `points ${k}: +${x.got}`, `${x.wp} waves, ${x.b} bosses, ${x.f} feats${x.c ? ', clear' : ''}${x.md != null ? ', medals up to ' + x.md : ''}${x.got === w ? '' : ' · want ' + w + ' ' + JSON.stringify(x)}`); }
    line(r.cleared.f > 0 && r.cleared.c && r.endless.wp > r.cleared.wp && r['weekly gold'].md === 3 && r['weekly bronze again'].md === 1, 'points the runs covered feats, a clear, Endless and new and repeated medals');
    const a = await page.evaluate(() => { document.getElementById('playBtn').click(); T.clear(); return { lp: NOVA.p4.log.state().lp, st: NOVA.G.state, rec: NOVA.save.pendingRun.rec }; });   // the app is killed on the victory screen
    page = await restart(page, {}); const b = await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('nova_runlog_v1')).slice(-1)[0]; return { lp: NOVA.p4.log.state().lp, f: (c.feats || []).length, ts: c.ts, check: NOVA.p4.check() }; });
    page = await restart(page, {}); const c = await page.evaluate(() => NOVA.p4.log.state().lp), w = 10 * a.rec.wp + 25 * a.rec.bosses + 150 + 40 * b.f;
    line(a.st === 'victory' && b.lp - a.lp === w && c === b.lp && b.ts === a.rec.ts && b.check.ok, `points a clear whose Collect never came: +${b.lp - a.lp} at the next start, once`, JSON.stringify([a.lp, b.lp, c, w])); await done(page);
  },
  async looks() {
    const page = await open({ save: pilot(SUM[8] + 5) });   // mark 9
    const r = await page.evaluate(() => {
      const L = NOVA.p4.log, G = NOVA.G, o = {}, base = JSON.stringify(NOVA.baseStats());
      o.bad = [['trail', 'emerald'], ['tint', 'ice'], ['paint', 'log'], ['nope', 'ion'], ['constructor', 'name'], ['trail', 'constructor'], ['trail', '__proto__']].filter(a => L.equip(a[0], a[1]) !== false);
      o.def = [NOVA.G.state, L.look(), document.querySelector('.hud-bars').className, NOVA.p3b.shipSprite ? NOVA.p3b.shipSprite('vanguard') : null];
      o.ok = [['trail', 'ion'], ['tint', 'lime'], ['frame', 'brass'], ['kfx', 'sparks'], ['bg', 'ion'], ['csc', 'gold'], ['trail', 'solar']].map(a => L.equip(a[0], a[1])); o.cos = L.state().cos; o.stored = JSON.parse(localStorage.getItem('nova_survivor_save_v2')).p4.cos;
      o.same = JSON.stringify(NOVA.baseStats()) === base;
      let kfx = [], bolts = {}, drawn = {}; const kf = FX.killFx, th = FX.thruster, tc = {}; FX.killFx = function (k) { kfx.push(k); return kf.apply(this, arguments); }; FX.thruster = function (x, y, a, c) { tc[c] = 1; return th.apply(this, arguments); };
      const key = (t) => window.dispatchEvent(new KeyboardEvent(t, { key: 'ArrowUp' }));
      const run = () => { document.getElementById('playBtn').click(); key('keydown'); const sp = G.player.sprite; for (let i = 0; i < 900; i++) { T.settle(); G.player.invuln = 5; NOVA.step(1 / 60, 1); for (const b of G.bullets) bolts[b.color] = 1; if (i % 60 === 30) { NOVA.render(); for (const b of G.bullets) if (b.k && b.k.slice(0, 7) === 'blaster' && b.q && !b.crit) { const c = b.q.c, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, t = parseInt((b.tint || b.color).slice(1), 16); let n = 0; for (let j = 0; j < d.length; j += 4) if (d[j + 3] > 200 && Math.abs(d[j] - (t >> 16)) + Math.abs(d[j + 1] - (t >> 8 & 255)) + Math.abs(d[j + 2] - (t & 255)) < 60) n++; drawn[b.tint || '-'] = Math.max(drawn[b.tint || '-'] || 0, n); } } }
        const e = G.enemies.find(e => !e.dead); if (e) NOVA.dealDamage(e, 1e9); const k = G.kills; const out = { sp, kills: k, kfx: kfx.length, kinds: [...new Set(kfx)], bolts: Object.keys(bolts), drawn, tc: Object.keys(tc), hud: document.querySelector('.hud-bars').className, clean: G.cleanRun }; kfx = []; bolts = {}; drawn = {}; for (const c in tc) delete tc[c]; key('keyup'); T.die(); T.collect(); return out; };
      o.on = run(); const rf = document.getElementById('setReduced'); o.rf = !!rf; if (rf) { rf.checked = true; rf.dispatchEvent(new Event('change')); }
      o.reduced = run(); if (rf) { rf.checked = false; rf.dispatchEvent(new Event('change')); }
      for (const k of ['trail', 'tint', 'frame', 'kfx', 'bg', 'csc']) L.equip(k, null); o.off = run(); o.cos0 = L.state().cos; return o; });
    line(!r.bad.length, 'looks nothing can be equipped before its mark, and nothing that is no reward', JSON.stringify(r.bad));
    line(r.ok.every(Boolean) && eq(r.cos, { trail: 'solar', tint: 'lime', frame: 'brass', kfx: 'sparks', bg: 'ion', csc: 'gold' }) && eq(r.cos, r.stored), 'looks one per kind, stored at once', JSON.stringify(r.cos));
    line(eq(r.on.bolts, ['#b8ff4a']) && eq(Object.keys(r.on.drawn), ['#b8ff4a']) && r.on.drawn['#b8ff4a'] > 60 && eq(r.on.tc, ['#fff0c8']) && r.on.sp === 'player@base#fff0c8' && /fr-brass/.test(r.on.hud) && r.on.kfx > 0 && r.on.kfx === r.on.kills && eq(r.on.kinds, ['sparks']), 'looks a run shows them: bolts, flame and nozzles, frame, one kill effect a kill', JSON.stringify(r.on));
    line(r.rf && r.reduced.kfx === 0 && r.reduced.kills > 0, 'looks Reduced effects: no kill effects', JSON.stringify([r.rf, r.reduced.kfx, r.reduced.kills]));
    line(eq(r.off.bolts, ['#3df0ff']) && eq(Object.keys(r.off.drawn), ['-']) && r.off.drawn['-'] > 60 && eq(r.off.tc, ['#ff9a3c']) && r.off.sp === 'player' && r.off.hud === 'hud-bars' && r.off.kfx === 0 && Object.values(r.cos0).every(v => v === null), 'looks taken off: the game as before', JSON.stringify(r.off));
    line(r.same && r.on.clean === r.off.clean, 'looks no ship number and no clean-run rule changes'); await done(page);
  },
  async colours() {
    const page = await open({ save: pilot(50000), vp: { width: 360, height: 640 } });
    const r = await page.evaluate(() => { const C = NOVA.p4.log.COS, o = { tint: C.tint.items, csc: C.csc.items, n: {}, max: FX.KILL_KINDS }; FX.clear(); const al = () => FX.stats().alive;
      for (const k of FX.KILL_KINDS) { let m = 0; for (let i = 0; i < 40; i++) { FX.clear(); FX.killFx(k, 0, 0, 1); m = Math.max(m, al()); } o.n[k] = m; } FX.clear(); for (let i = 0; i < 30; i++) FX.killFx('sparks', 0, 0, 1); o.frame = al(); FX.clear(); FX.killFx('constructor', 0, 0, 1); FX.killFx('', 0, 0, 1); o.none = al();
      o.kinds = Object.keys(C.kfx.items); o.bg = Object.keys(C.bg.items); o.themes = Space.MENU_THEMES;
      o.fr = Object.keys(C.frame.items).map(id => { const s = document.createElement('i'); s.className = 'fr-' + id; document.body.appendChild(s); const v = getComputedStyle(s).getPropertyValue('--fr'); s.remove(); return [id, v.match(/#[0-9a-f]{6}/gi)]; });
      const w = document.createElement('div'); w.innerHTML = '<div class="pfill"></div><div class="fl-panel"><div class="pfill"></div></div>'; document.body.appendChild(w); o.bars = [...w.querySelectorAll('.pfill')].map(e => getComputedStyle(e).backgroundImage.match(/rgb\([^)]*\)/g)); w.remove(); return o; });
    const T = Object.entries(r.tint).map(([k, v]) => { const h = hue(v[1]), d = h == null ? 180 : Math.min(h, 360 - h); return [k, Math.round(d), +lum(v[1]).toFixed(2)]; });
    line(T.length === 4 && T.every(t => t[1] > 25 && t[2] >= 0.45), 'colours bolts stay 25° and more from red, luminance 0.45 and more', JSON.stringify(T));
    const dark = lum('#0c111b'), F = r.fr.map(([id, c]) => [id, +Math.min(...c.map(x => ratio(lum(x), dark))).toFixed(1)]); line(F.length === 3 && F.every(f => f[1] >= 3), 'colours HUD frames: 3:1 and more against the bar', JSON.stringify(F));
    const S = Object.entries(r.csc).map(([k, v]) => [k, +ratio(lum(v[1]), lum('#141a28')).toFixed(1)]); line(S.length === 3 && S.every(s => s[1] >= 4.5), 'colours callsigns: 4.5:1 and more on the list', JSON.stringify(S));
    const hex = (c) => '#' + c.match(/\d+/g).slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join(''), B = r.bars.map(b => +Math.min(...b.map(c => ratio(1, lum(hex(c))))).toFixed(1)); line(B.length === 2 && B.every(b => b >= 4.5), 'colours the white count on a filled bar, missions and log: 4.5:1 and more', JSON.stringify(B));
    line(eq(r.kinds, r.max) && Object.values(r.n).every(n => n > 0 && n <= 6) && r.frame <= 30 && r.none === 0, 'colours kill effects: at most 6 particles, at most 5 effects a frame', JSON.stringify([r.n, r.frame]));
    line(eq(r.bg, r.themes), 'colours every backdrop reward has a backdrop', JSON.stringify(r.themes)); await done(page);
    // text on the menu, on every backdrop: the brightest pixels behind each text against its colour
    for (const vp of [{ width: 360, height: 640 }, { width: 640, height: 360 }, { width: 1280, height: 720 }]) {
      const p = await open({ save: pilot(50000), vp, noRaf: false }), res = {}; await p.waitForTimeout(1500);
      for (const bg of [null].concat(r.bg)) {
        await p.evaluate((bg) => NOVA.p4.log.equip('bg', bg), bg); await p.waitForTimeout(1900);
        const spots = await p.evaluate(() => { const out = [], menu = document.getElementById('menu'); const w = document.createTreeWalker(menu, NodeFilter.SHOW_TEXT);
          while (w.nextNode()) { const n = w.currentNode, el = n.parentElement; if (!n.textContent.trim()) continue; const cs = getComputedStyle(el), g = document.createRange(); g.selectNodeContents(n); const b = g.getBoundingClientRect();
            if (b.width < 3 || b.height < 3 || cs.visibility === 'hidden' || +cs.opacity === 0 || el.closest('.hidden') || el.closest('#playBtn') || b.top < 0 || b.bottom > innerHeight) continue; const c = cs.color.match(/[\d.]+/g).map(Number); if (/text/.test(cs.webkitBackgroundClip)) continue;
            let a = c.length > 3 ? c[3] : 1; for (let q = el; q && q !== menu; q = q.parentElement) a *= +getComputedStyle(q).opacity; out.push({ t: n.textContent.trim().slice(0, 18), b: [b.left, b.top, b.width, b.height], c: c.slice(0, 3), a }); }
          const st = document.createElement('style'); st.id = 'noText'; st.textContent = '#menu *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;} #menu .sic{opacity:0!important}'; document.head.appendChild(st); return out; });
        const png = (await p.screenshot()).toString('base64');
        const q = await p.evaluate(async ([png, spots]) => { document.getElementById('noText').remove(); const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
          const L = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
          return spots.map(s => { const d = g.getImageData(Math.floor(s.b[0]), Math.floor(s.b[1]), Math.ceil(s.b[2]), Math.ceil(s.b[3])).data, l = []; for (let i = 0; i < d.length; i += 4) l.push([L(d[i], d[i + 1], d[i + 2]), d[i], d[i + 1], d[i + 2]]); l.sort((a, b) => a[0] - b[0]);
            const w = l[Math.floor(l.length * 0.95)], fg = s.c.map((v, i) => v * s.a + w[i + 1] * (1 - s.a)); return [s.t, +((L(...fg) + 0.05) / (w[0] + 0.05)).toFixed(2)]; }); }, [png, spots]);
        res[bg || 'home'] = q; }
      const low = []; for (const bg of ['home'].concat(r.bg)) res[bg].forEach(([t, x]) => { const home = (res.home.find(h => h[0] === t) || [])[1]; if (x < 4.5) low.push([bg, t, x, home]); });
      const min = (bg) => res[bg].reduce((a, b) => (b[1] < a[1] ? b : a));
      line(!low.length && res.home.length > 6, `colours menu text on the backdrops, ${vp.width}×${vp.height}: 4.5:1 and more (${res.home.length} texts)`, low.length ? JSON.stringify(low.slice(0, 8)) : 'lowest ' + ['home'].concat(r.bg).map(b => b + ' ' + min(b)[1] + ' "' + min(b)[0] + '"').join(', '));
      await done(p); }
  },
  async ui() {
    let page = await open({ save: pilot(0), vp: { width: 360, height: 640 } });
    const see = (id) => page.evaluate((id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden'); }, id), text = (sel) => page.evaluate((sel) => (document.querySelector(sel) || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(), sel);
    const click = (sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel), toastNow = () => page.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('hidden') ? '' : t.textContent.replace(/\s+/g, ' ').trim(); });
    const d0 = await see('hangarBadge');
    await page.evaluate(() => { document.getElementById('playBtn').click(); T.clear(); NOVA.expeditionExtract(); T.collect(); }); const seq = []; for (let i = 0; i < 40; i++) { const t = await toastNow(); if (t && t !== seq[seq.length - 1]) seq.push(t); await page.waitForTimeout(200); }
    line(!d0 && await see('hangarBadge') && /^Flight Log: mark 1 — Ion Blue engine trail$/.test(seq[seq.length - 1] || '') && seq.length === 2 && /ready to claim|Board:/.test(seq[0]), 'ui   a new mark: a toast after the rewards toast, and a dot on the Hangar', JSON.stringify(seq));
    await click('#hangarBtn'); const p1 = await text('#p4LogPanel'); await click('#p4LogBtn'); const one = await page.evaluate(() => ({ rows: document.querySelectorAll('.fl-row').length, nw: document.querySelectorAll('.fl-row.new').length, next: document.querySelectorAll('.fl-row.next').length, lock: document.querySelectorAll('.fl-row.locked').length, eq: document.querySelectorAll('.fl-row button').length }));
    line(/Flight Log · Volume 1 ?Mark 1 of 24/.test(p1) && /New: Ion Blue engine trail/.test(p1) && /Last flight: \+\d/.test(p1) && !(await see('hangarBadge')) && eq(one, { rows: 24, nw: 1, next: 1, lock: 23, eq: 1 }), 'ui   the panel names the new reward; the log opens on 24 rows and clears the dot', p1 + ' ' + JSON.stringify(one));
    await page.evaluate(() => { NOVA.p4.log.add(6000); NOVA.p4.log.open(); }); await page.focus('[data-cos="trail.ion"]'); await page.keyboard.press('Enter'); const f1 = await page.evaluate(() => [document.activeElement.dataset.cos, document.activeElement.textContent, NOVA.p4.log.state().cos.trail]);
    await click('[data-cos="trail.solar"]'); const f2 = await page.evaluate(() => [NOVA.p4.log.state().cos.trail, document.querySelector('[data-cos="trail.ion"]').textContent, document.querySelectorAll('.fl-row.selected-ship').length]); await click('[data-cos="trail.solar"]'); const f3 = await page.evaluate(() => [NOVA.p4.log.state().cos.trail, document.querySelectorAll('.fl-row.selected-ship').length]);
    line(eq(f1, ['trail.ion', 'TAKE OFF', 'ion']) && eq(f2, ['solar', 'EQUIP', 1]) && eq(f3, [null, 0]), 'ui   Equip, another of its kind, Take off; the keyboard stays on the button', JSON.stringify([f1, f2, f3]));
    await page.keyboard.press('Escape'); const e1 = [await see('flightLog'), await see('hangar')]; await page.keyboard.press('Escape'); const e2 = [await see('hangar'), await see('menu')]; line(eq(e1, [false, true]) && eq(e2, [false, true]), 'ui   Escape closes the log, then the Hangar', JSON.stringify([e1, e2]));
    await page.evaluate(() => { NOVA.p4.log.add(60000); document.getElementById('hangarBtn').click(); }); const p2 = await text('#p4LogPanel'); await click('#p4LogBtn');
    const full = await page.evaluate(() => ({ head: document.getElementById('flHead').textContent.replace(/\s+/g, ' ').trim(), locked: document.querySelectorAll('.fl-row.locked').length, last: document.querySelector('.fl-row:last-child').textContent.replace(/\s+/g, ' ').trim(), paints: ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'].every(k => NOVA.p3b.isUnlocked('paint', k + '.log')), html: document.getElementById('flightLog').innerHTML }));
    line(/Mark 24 of 24/.test(p2) && /Volume 1 complete/.test(p2) && /Volume 2 arrives with a coming update\. Your points keep counting\./.test(full.head) && /never expires/.test(full.head) && full.locked === 0 && /Logbook/.test(full.last) && /In the Hangar/.test(full.last) && full.paints, 'ui   a full volume: every reward, the Logbook paint on every ship, points keep counting', full.head.slice(0, 160));
    line(!/undefined|NaN|null|\[object/.test(full.html), 'ui   no broken value in the log'); page = await restart(page, { vp: { width: 640, height: 360 } });
    const w = await page.evaluate(() => { document.getElementById('hangarBtn').click(); document.getElementById('p4LogBtn').click(); const s = document.getElementById('flightLog'); return [s.scrollWidth <= s.clientWidth + 1, NOVA.p4.log.state().mark, document.querySelectorAll('.fl-row.new').length]; }); line(eq(w, [true, 24, 0]), 'ui   landscape: nothing wider than the screen; nothing is new twice', JSON.stringify(w)); await done(page);
  },
};
// ---- a wave-36 fight with 150 hostiles for the two measurements: every look on (wear 1) and off (wear 0), one step and one picture a frame
const FIGHT = (seed) => {
  Math.random = T.rng(seed); document.getElementById('playBtn').click(); const G = NOVA.G, L = NOVA.p4.log, M = window.__m = { kf: 0 }; let now = performance.now() + 1e4, fr = 0;
  const looks = { trail: 'aurora', tint: 'gold', frame: 'holo', kfx: 'shards', bg: 'horizon', csc: 'rose' }, kx = FX.killFx; FX.killFx = function () { M.kf++; return kx.apply(this, arguments); };
  T.toWave(36); for (let i = 0; i < 50; i++) { G.player.xp = 1e9; NOVA.step(1 / 60, 1); T.settle(); G.player.xp = 0; }
  const kill = () => { const p = G.player; let e = null, m = 1e9; for (const q of G.enemies) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (!q.dead && !q.boss && d < m && d > 60) { m = d; e = q; } } if (e) NOVA.dealDamage(e, 1e12); };   // the nearest one, in view
  M.frame = () => { if (G.state !== 'play') T.settle(); if (++fr % 4 === 0) kill(); while (G.enemies.length < 150) NOVA.spawnEnemy(G.wave, ['grunt', 'swarm', 'brute'][G.enemies.length % 3]);
    G.player.invuln = 5; G.player.hp = G.player.maxHp; G.waveT = 0; window.__f(now += 1000 / 60); };
  M.wear = (v) => { for (const k in looks) L.equip(k, v ? looks[k] : null); for (let i = 0; i < 6; i++) M.frame(); };
};
const fight = async (seed) => {
  const page = await open({ save: pilot(50000, { settings: { gfx: 'high', reducedFx: 0 } }), vp: { width: 412, height: 915 }, noRaf: false });
  await page.evaluate(() => { window.requestAnimationFrame = (cb) => { window.__f = cb; return 0; }; }); await page.waitForTimeout(400); await page.evaluate(FIGHT, seed); return page;
};
const middle = (R, u) => R[Math.floor(R.length * u)], pct = (x) => (100 * (x - 1)).toFixed(1) + '%';
GROUPS.draws = async () => {                       // counted, not timed: a busy machine changes nothing. Off, on, on, off: a fight that grows favours neither
  const Q = [], n = [0, 0], seeds = [1, 2, 3, 4, 5, 6, 7, 8]; let KF = 0;
  await Promise.all([0, 1, 2].map(async () => { while (seeds.length) {
    const page = await fight(seeds.shift()), r = await page.evaluate(() => {
      const M = window.__m, P = CanvasRenderingContext2D.prototype; let n = 0; for (const m of ['drawImage', 'fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText']) { const o = P[m]; P[m] = function () { n++; return o.apply(this, arguments); }; }
      for (let i = 0; i < 60; i++) M.frame(); const out = []; for (let q = 0; q < 14; q++) out.push([0, 1, 1, 0].map((v) => { M.wear(v); n = 0; for (let i = 0; i < 24; i++) M.frame(); return n / 24; })); return { out, kf: M.kf }; });
    for (const [a, b, c, d] of r.out) { Q.push((b + c) / (a + d)); n[0] += a + d; n[1] += b + c; } KF += r.kf; await done(page); } }));
  const more = Q.reduce((x, y) => x + y, 0) / Q.length, s = Q.slice().sort((x, y) => x - y);
  line(more < 1.05 && KF > 1000, `draws every look on adds ${pct(more)} to what a frame draws`, `${(n[0] / Q.length / 2).toFixed(0)} → ${(n[1] / Q.length / 2).toFixed(0)} draw calls, wave 36, 150 enemies, 8 fights, ${Q.length} comparisons (middle half ${pct(middle(s, 0.25))} to ${pct(middle(s, 0.75))}), ${KF} kill effects`);
};
const PERF = {
  async perf() {
    const R = []; for (const seed of [1, 2, 3]) {
      const page = await fight(seed), r = await page.evaluate(() => {
        const M = window.__m, cx = document.querySelector('canvas').getContext('2d'), frame = () => { const t = performance.now(); M.frame(); cx.getImageData(0, 0, 1, 1); return performance.now() - t; };
        const block = (v) => { M.wear(v); const a = []; for (let i = 0; i < 20; i++) a.push(frame()); a.sort((x, y) => x - y); return a.slice(2, 18).reduce((x, y) => x + y, 0); };
        for (let i = 0; i < 150; i++) frame(); const out = []; for (let q = 0; q < 10; q++) { const a = block(0), b = block(1), c = block(1), d = block(0); out.push((b + c) / (a + d)); } return out; });
      R.push(...r); await done(page);
    }
    const s = R.slice().sort((x, y) => x - y);
    line(middle(s, 0.5) < 1.10, `perf frame time with every look on: ${pct(middle(s, 0.5))} (middle half ${pct(middle(s, 0.25))} to ${pct(middle(s, 0.75))}; none against none swings by about 5% on a shared machine)`);
  },
};
runGroups(process.argv.includes('--perf') ? PERF : GROUPS, 'FLIGHT LOG');
