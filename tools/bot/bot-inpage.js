// In-page balance bot for NOVA SURVIVOR. Injected with page.addInitScript (runs before game.js).
// Drives the REAL update loop via NOVA.step(dt,1) one tick at a time, steering with synthetic
// keydown/keyup events (the game's own `keys` listener), auto-resolving level-ups with a
// human-like priority heuristic, and recording per-wave measurements.
(function () {
  'use strict';
  // a sector boss winding up or running its lane charge (game.js roadmap 1.2): give it a dash-sized berth
  const bpCharge = (e) => !!(e.charging || (e.bp && e.bp.key === 'charge' && e.bp.phase === 'tele'));
  // ---- seeded Math.random (mulberry32) so runs are reproducible; seed from location.hash (#seed=N)
  const m = /seed=(\d+)/.exec(location.hash || '');
  const SEED = m ? +m[1] : 0;                    // the form a weapon takes: by seed and weapon (formPick), so a sweep flies all of them
  if (m) {
    let a = (+m[1]) >>> 0;
    Math.random = function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.__reseed = () => { a = (+m[1]) >>> 0; };      // bot.js: right before the flight. The menu before it runs in real time and draws a number now and then
  }
  const TAU = Math.PI * 2;
  const DIRS = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; DIRS.push([Math.round(Math.cos(a)), Math.round(Math.sin(a))]); }
  // DIRS: (1,0) (1,1) (0,1) (-1,1) (-1,0) (-1,-1) (0,-1) (1,-1)
  const S = { down: {}, moveX: 0, moveY: 0, mode: 'idle', decideEvery: 6, tick: 0, hardBase: 20, hardK: 0.35, roomK: 1, aggrBase: 0.55, aggrK: 0.9,
              cards: [], lastHp: new Map(), seen: new WeakSet(), coinSeen: new WeakSet(), firstHit: new WeakMap(), born: new WeakMap(),
              ultPolicy: 'normal', wpnFill: 'five', know: 'on', taste: 'mixed', luLog: [], forcedUlt: 0 };   // luLog: [level, t, every card id dealt (rerolls, banishes), taken]
  function key(k, on) {
    if (!!S.down[k] === on) return;
    S.down[k] = on;
    window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k }));
  }
  function setMove(dx, dy) {
    S.moveX = dx; S.moveY = dy;
    key('d', dx > 0); key('a', dx < 0); key('s', dy > 0); key('w', dy < 0);
  }
  function dirToward(dx, dy) {          // best of the 8 key directions toward (dx,dy)
    const a = Math.atan2(dy, dx); const i = ((Math.round(a / (TAU / 8)) % 8) + 8) % 8; return DIRS[i];
  }
  // Release 3.0: the marked attacks of the Veil (lanes, circles, rings, curves, wakes) as the areas a pilot reads on the screen.
  // Each is { u: how soon it strikes (0.3-1), c(x, y): clearance in px, negative = inside }. The Frontier has none of them.
  const segD = (x, y, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1; let t = ((x - ax) * vx + (y - ay) * vy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - ax - vx * t, y - ay - vy * t); };
  const adiff = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  function veilMarks(G, p) {
    const M = [], P5 = NOVA.p5; if (!P5 || !P5.run || P5.run() === 'frontier') return M;
    const line = P5.on && P5.on(), V = P5.VL, soon = (t) => t <= 0.35 ? 1 : Math.max(0.3, 1.25 - t * 0.6);
    const circle = (x, y, r, u) => M.push({ u, c: (qx, qy) => Math.hypot(qx - x, qy - y) - r });
    const poly = (P, hw, u) => M.push({ u, c: (qx, qy) => { let m = 1e9; for (let i = 0; i + 3 < P.length; i += 2) { const d = segD(qx, qy, P[i], P[i + 1], P[i + 2], P[i + 3]); if (d < m) m = d; } return m - hw; } });
    for (const h of G.hazards) {
      if (h.type === 'acid') { if (Math.hypot(h.x - p.x, h.y - p.y) < h.radius + 140) circle(h.x, h.y, h.radius + p.r * 0.4 + 6, soon(h.life)); }
      else if (h.type === 'tide' && !h.hit) {
        const r = h.r || h.r0, t = (Math.hypot(p.x - h.x, p.y - h.y) - r) / h.sp;
        if (t > -0.12 && t < 1.9 && t < h.life) M.push({ u: soon(t), c: (qx, qy) => (h.gw - (line ? 0.05 : 0.14) - Math.abs(adiff(Math.atan2(qy - h.y, qx - h.x) - h.gap))) * Math.max(40, Math.hypot(qx - h.x, qy - h.y)) });
      }
    }
    const wake = [];
    for (const e of G.enemies) {
      if (e.dead || e.host) continue;
      if (e.tr) for (let i = 0; i < e.tr.length - 6; i += 3) if (Math.abs(e.tr[i] - p.x) < 130 && Math.abs(e.tr[i + 1] - p.y) < 130) wake.push(e.tr[i], e.tr[i + 1]);
      if (line && e.ln) {                                    // the bonus map: dives that run along a line or a curve
        const D = e.ln;
        if (D.m === 'dive' && (D.k === 'dash' || D.k === 'lunge') && e.y < p.y + 40) { const g = D.hd == null ? Math.atan2(p.y - e.y, p.x - e.x) : D.hd, go = e.dashState === 'dash'; poly([e.x, e.y, e.x + Math.cos(g) * 900, e.y + Math.sin(g) * 900], e.r + p.r + 9, go ? 1 : 0.35); }
        else if (D.m === 'dive' && D.k === 'sweep' && D.ph) { const P = [e.x, e.y]; let h = D.ph === 2 ? D.hd : Math.atan2(p.y - e.y, p.x - e.x) - D.sd * 0.5, x = e.x, y = e.y; for (let i = 0; i < 9; i++) { h += D.sd * 1.15 * 0.1; x += Math.cos(h) * V.manta.sp * 0.1; y += Math.sin(h) * V.manta.sp * 0.1; P.push(x, y); } poly(P, e.r + p.r + 9, D.ph === 2 ? 1 : 0.5); }
      } else if (e.ai === 'manta' && e.ms >= 2 && Math.hypot(e.x - p.x, e.y - p.y) < 560) {
        const q = V.manta, P = [e.x, e.y], left = e.ms === 3 ? e.mT : q.sweep; let h = e.hd, x = e.x, y = e.y;
        for (let i = 0; i < 6; i++) { const dt = left / 6; h -= e.dir * q.bend * dt; x += Math.cos(h) * q.sp * dt; y += Math.sin(h) * q.sp * dt; P.push(x, y); }
        poly(P, e.r + p.r + 10, e.ms === 3 ? 1 : soon(e.mT));
      } else if (e.ai === 'lure' && e.ms) { const L = V.lure.sp * (e.ms === 2 ? e.mT : V.lure.dash); poly([e.x, e.y, e.x + Math.cos(e.hd) * L, e.y + Math.sin(e.hd) * L], e.r + p.r + 8, 1); }
      const b = e.bp; if (!b || !b.def || !(b.def.veil || b.def.line) || (b.phase !== 'tele' && b.phase !== 'act')) { if (b && line) S.gap = null; continue; }
      const tele = b.phase === 'tele', left = tele ? b.teleT - b.t : 0, K = b.key;
      if (line && K === 'charge') { const g = tele ? b.ang : b.ang, D = P5.LN.H * 1.2; poly([e.x, e.y, e.x + Math.cos(g) * D, e.y + Math.sin(g) * D], e.r + p.r + 12, soon(left)); }
      else if (line && K === 'beam') { const a1 = b.ang + b.dir * b.sw, lo = Math.min(b.ang, a1), hi = Math.max(b.ang, a1); M.push({ u: soon(left), c: (qx, qy) => { const g = Math.atan2(qy - e.y, qx - e.x); return Math.max(lo - g, g - hi) * Math.hypot(qx - e.x, qy - e.y) - 14 - p.r - 8; } }); }
      else if (line && K === 'pull') M.push({ u: 1, c: (qx) => Math.abs(qx - e.x) - b.hw - p.r - 40 });
      else if (line && (K === 'radial' || K === 'rings')) {        // walls with a gap: the next one is announced, those on their way are remembered
        if (K === 'radial' && !tele) { if (S.gapI !== b.i && b.i > 0 && S.gap != null) (S.walls = S.walls || []).push({ x:e.x, y:e.y, t:G.time - (b.t - (b.i - 1) * 0.8), g:S.gap }); }
        if (tele || b.i < b.n) { const g0 = b.ang; M.push({ u: 0.4, c: (qx, qy) => (0.12 - Math.abs(adiff(Math.atan2(qy - e.y, qx - e.x) - g0))) * Math.hypot(qx - e.x, qy - e.y) }); }
        S.gapI = b.i; S.gap = b.ang;
      }
      else if (K === 'star' || K === 'slam') {
        const q = P5.LANE[K]; let i = 0, t = left;
        if (!tele) { i = Math.floor(b.t / q.P); const u = b.t - i * q.P; t = 0; if (u >= 0.25) { i++; t = q.P - u; } if (i >= b.n) continue; }
        for (const g of P5.lanes(b, i)) poly([e.x, e.y, e.x + Math.cos(g) * (b.L || q.L), e.y + Math.sin(g) * (b.L || q.L)], q.hw + p.r * 0.7 + 8, soon(t));
      } else if (K === 'coil') {                       // out through the open side: between the head (forward) and the tail
        const s = e.segs, tl = s[s.length - 1], rim = b.R1 + b.def.segR * 1.5 + p.r + 12, d = Math.hypot(p.x - b.cx, p.y - b.cy);
        if (tele || b.t < b.T1 * 0.6) circle(b.cx, b.cy, rim, 0.45);
        else if (d < rim) {
          const rot = (o) => Math.atan2(o.y - b.cy, o.x - b.cx), fwd = (f, g) => (((g - f) * b.dir) % TAU + TAU) % TAU, gap = fwd(rot(e), rot(tl)), room = fwd(rot(e), rot(p));
          const g = d > 25 && room > 0.5 && room < gap - 0.5 ? rot(p) : rot(e) + b.dir * gap / 2, x = b.cx + Math.cos(g) * (rim + 14), y = b.cy + Math.sin(g) * (rim + 14);
          M.push({ u: 1, c: (qx, qy) => -5 - Math.min(150, Math.hypot(qx - x, qy - y) * 0.5) });
        }
      }
      else if (K === 'ram') { const L = tele ? b.len + 60 : Math.max(40, b.len - 780 * b.t); poly([e.x, e.y, e.x + Math.cos(b.ang) * L, e.y + Math.sin(b.ang) * L], e.r + p.r + 12, soon(left)); }
      else if (K === 'sweep') { const P = [], k0 = tele ? 0 : Math.min(1, b.t / b.T); for (let i = 0; i <= 7; i++) { const k = k0 + (1 - k0) * i / 7, u = 1 - k, B = b.P; P.push(u * u * B[0] + 2 * u * k * B[2] + k * k * B[4], u * u * B[1] + 2 * u * k * B[3] + k * k * B[5]); } poly(P, e.r * 0.85 + p.r + 10, soon(left)); }
      else if (K === 'pull') circle(e.x, e.y, 190 + p.r * 0.5 + 12, 1);
      else if (K === 'spiral' && !line && !tele && b.i > 0) S.arms = { x:e.x, y:e.y, q:e.r * 0.8, n:b.n, dir:b.dir, a0:b.ang - b.dir * 0.22 * (b.i - 1), t0:G.time - b.t };
      else if (K === 'dark') b.spots.forEach((s, i) => { if (i >= b.i) circle(s.x, s.y, 92, soon(tele ? left + (i + 1) * 0.5 : (i + 1) * 0.5 - b.t)); });
    }
    if (line && S.walls) { S.walls = S.walls.filter(q => G.time >= q.t && 195 * (G.time - q.t) < Math.hypot(p.x - q.x, p.y - q.y) + 30);
      for (const q of S.walls) { const left = (Math.hypot(p.x - q.x, p.y - q.y) - 195 * (G.time - q.t)) / 195; if (left < 1.6) M.push({ u: soon(Math.max(0, left)), c: (qx, qy) => (0.12 - Math.abs(adiff(Math.atan2(qy - q.y, qx - q.x) - q.g))) * Math.hypot(qx - q.x, qy - q.y) }); } }
    if (line) for (const h of G.hazards) if ((h.type === 'bmine' || h.type === 'fuse') && Math.hypot(h.x - p.x, h.y - p.y) < h.radius + 150) circle(h.x, h.y, h.radius + p.r + 6, soon(h.life));
    if (S.arms && (G.time < S.arms.t0 || G.time - S.arms.t0 > 7.2)) S.arms = null;
    if (S.arms) { const A = S.arms, t = G.time - A.t0 + 0.3;                  // turning arms of shots: walls that go round, also after the last ring has left
      M.push({ u: 0.7, c: (qx, qy) => { const r = Math.hypot(qx - A.x, qy - A.y), j = (t - (r - A.q) / 145) / 0.42; if (j < -0.6 || j > 6.6) return 99;
        const w = TAU / A.n, g = Math.atan2(qy - A.y, qx - A.x) - A.a0 - A.dir * 0.22 * j, d = Math.abs(((g % w) + w * 1.5) % w - w / 2) * r; return d - 7 - p.r - 10; } }); }
    if (wake.length) { const rr = V.eel.r + p.r * 0.6 + 6; M.push({ u: 0.9, c: (qx, qy) => { let m = 1e9; for (let i = 0; i < wake.length; i += 2) { const d = Math.hypot(qx - wake[i], qy - wake[i + 1]); if (d < m) m = d; } return m - rr; } }); }
    return M;
  }
  function firingRange(p) { return 520 * 0.5 * p.rangeMult; }

  // Fight-first policy (what a decent player does in a facing-aimed shooter): hold position and
  // keep the ship pointed at the best target in range; evade only on IMMINENT contact (enemy within
  // ~0.35s of travel, a dasher lining up, a dying bomber, an incoming bullet); collect pickups when
  // the area is calm; otherwise close the distance to the nearest enemy.
  function decide() {
    const G = NOVA.G, p = G.player, R = firingRange(p);
    let danger = false, nearest = null, nd = Infinity;
    const near = [];
    // aggression scales with health: healthy pilots trade a little contact damage for shooting time
    const hpPct = p.hp / p.maxHp, k = S.aggrBase + S.aggrK * (1 - hpPct);
    for (const e of G.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      if (d < nd) { nd = d; nearest = e; }
      if (d > 600) continue;
      const clear = d - e.r - p.r;
      let margin = (S.hardBase + (e.spd || 50) * (e.spdMul || 1) * S.hardK) * k;
      let special = false;
      if (e.dash && e.dashState === 'telegraph' && d < 340) { margin = 150; special = true; }
      if (e.dash && e.dashState === 'dash') { margin = 120; special = true; }
      if (e.bomb && d < 150) { margin = Math.max(margin, 105 - e.r - p.r + 25); special = true; }   // stay out of the death blast
      if (e.boss) { margin = 70 + (e.spdMul > 1 || bpCharge(e) ? 160 : 0); special = true; }
      if (e.elite) special = true;
      // an ordinary enemy straight ahead (inside the aim-assist cone) is being shot: hold fire on it
      // unless it is practically touching us
      let inCone = false;
      if (!special) {
        let da = Math.atan2(dy, dx) - p.face; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
        inCone = Math.abs(da) < 0.5 && clear > 6;
      }
      near.push({ e, d, margin, clear });
      if (clear < margin && !inCone) danger = true;
    }
    for (const hz of G.hazards) if ((hz.type === 'fuse' || hz.type === 'bmine') && Math.hypot(hz.x - p.x, hz.y - p.y) < hz.radius + p.r + 25) danger = true;   // telegraphed volatile charge
    const bullets = [];
    for (const b of G.ebullets) {
      const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy);
      if (d > 260) continue;
      const vm = Math.hypot(b.vx, b.vy) || 1;
      const along = (b.vx * dx + b.vy * dy) / vm;            // distance along the bullet path to closest approach
      if (along <= 0) continue;
      const miss = Math.abs((b.vx * dy - b.vy * dx) / vm);   // perpendicular miss distance
      if (miss < b.r + p.r + 10) { bullets.push(b); if (along / vm < 0.45) danger = true; }
    }
    // RETREAT persists until there is room to turn around and shoot: every nearby enemy must be
    // farther than its hard margin + the distance it closes while we turn (~0.3s at both speeds).
    if (!danger && S.mode === 'evade') {
      for (const it of near) {
        const roomNeeded = it.margin + ((it.e.spd || 50) * (it.e.spdMul || 1) + p.moveSpeed * 0.5) * 0.3 * S.roomK * k;
        if (it.clear < roomNeeded) { danger = true; break; }
      }
    }
    if (danger) {
      // evaluate the 8 key directions: clearance after a short horizon, enemies advancing toward us
      const L = p.moveSpeed * 0.25;
      let best = null, bs = -Infinity;
      for (const [ux0, uy0] of DIRS) {
        const n = Math.hypot(ux0, uy0), ux = ux0 / n, uy = uy0 / n;
        const qx = p.x + ux * L, qy = p.y + uy * L;
        let minClear = Infinity, crowd = 0;
        for (const it of near) {
          const e = it.e;
          let ex = e.x, ey = e.y;
          if (e.dash && e.dashState === 'dash') { ex += e.dvx * 0.25; ey += e.dvy * 0.25; }
          else { const a = Math.atan2(qy - ey, qx - ex); const sp = (e.spd || 50) * (e.spdMul || 1) * 0.25; ex += Math.cos(a) * sp; ey += Math.sin(a) * sp; }
          const c = Math.hypot(qx - ex, qy - ey) - e.r - p.r - it.margin * 0.5;
          if (c < minClear) minClear = c;
          if (Math.hypot(qx - e.x, qy - e.y) < 220) crowd += e.boss ? 6 : e.elite ? 2 : 1;
        }
        let bulletPen = 0;
        for (const b of bullets) {
          // distance from the moved point to the bullet's path over the next 0.5s
          const bx2 = b.x + b.vx * 0.5, by2 = b.y + b.vy * 0.5;
          const vx = bx2 - b.x, vy = by2 - b.y, l2 = vx * vx + vy * vy || 1;
          let t = ((qx - b.x) * vx + (qy - b.y) * vy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dd = Math.hypot(qx - (b.x + vx * t), qy - (b.y + vy * t));
          if (dd < b.r + p.r + 14) bulletPen += 120;
        }
        // small inertia bonus: keep running the same way instead of jittering between directions
        const keep = (ux0 === S.moveX && uy0 === S.moveY) ? 12 : 0;
        const s = Math.min(minClear, 220) - crowd * 4 - bulletPen + keep;
        if (s > bs) { bs = s; best = [ux0, uy0]; }
      }
      S.mode = 'evade'; setMove(best[0], best[1]); return;
    }
    // ---- best target in range: close AND already near our heading (minimise turning)
    let tgt = null, ts = Infinity;
    for (const it of near) {
      if (it.d > R * 0.97) continue;
      let da = Math.atan2(it.e.y - p.y, it.e.x - p.x) - p.face; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      const s = it.d / R + Math.abs(da) / Math.PI * 0.9 - (it.e.heals ? 0.25 : 0);
      if (s < ts) { ts = s; tgt = it; }
    }
    // ---- calm moment: collect pickups that are not next to enemies
    let pk = null, pd = 380;
    if (G.gems.length + G.coins.length) {
      const consider = (o) => {
        const d = Math.hypot(o.x - p.x, o.y - p.y); if (d >= pd) return;
        for (const it of near) if (Math.hypot(o.x - it.e.x, o.y - it.e.y) < it.e.r + 70 + it.margin) return;
        pd = d; pk = o;
      };
      for (const g of G.gems) consider(g);
      for (const c of G.coins) consider(c);
    }
    if (pk && (!tgt || pd < 110 || nd > R * 0.8)) {
      S.mode = 'collect'; const dv = dirToward(pk.x - p.x, pk.y - p.y); setMove(dv[0], dv[1]); return;
    }
    if (tgt) {
      const tx = tgt.e.x - p.x, ty = tgt.e.y - p.y;
      let da = Math.atan2(ty, tx) - p.face; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
      if (Math.abs(da) > 0.45) { S.mode = 'turn'; const dv = dirToward(tx, ty); setMove(dv[0], dv[1]); return; }
      S.mode = 'aim'; setMove(0, 0); return;
    }
    if (!nearest) { S.mode = 'idle'; setMove(0, 0); return; }
    S.mode = 'approach'; const dv = dirToward(nearest.x - p.x, nearest.y - p.y); setMove(dv[0], dv[1]);
  }

  // Policy 2 ("weave"): one-step lookahead over {hold, 8 directions}. Each option is scored by
  // targets inside the aim cone of the resulting heading (the blaster/scatter only fire ahead),
  // predicted clearance from enemies after ~0.3s (enemies advance toward us), incoming-bullet
  // intercepts (relative motion), crowding, pickups outside the magnet radius, and a closing bonus
  // when nothing is in range. Produces the weave-and-shoot motion of a decent human pilot.
  // Release 3.1: the bonus map. The ship faces up; one-step lookahead over {hold, 8 directions} inside the pilot's strip.
  const seenAt = new WeakMap();
  function decideLine() {
    const G = NOVA.G, p = G.player, P5 = NOVA.p5, L = P5.LN, R = firingRange(p) * P5.LNQ.reach, H = 0.35, sp = p.moveSpeed, marks = veilMarks(G, p), hpPct = p.hp / p.maxHp;
    const foes = []; for (const e of G.enemies) { if (e.dead) continue; const o = seenAt.get(e), dt = o ? G.time - o[2] : 0; let vx = 0, vy = 0; if (dt > 0.01 && dt < 0.5) { vx = (e.x - o[0]) / dt; vy = (e.y - o[1]) / dt; if (vx * vx + vy * vy > 9e5) vx = vy = 0; } seenAt.set(e, [e.x, e.y, G.time]); foes.push({ e, vx, vy }); }
    const near = foes.filter(f => Math.abs(f.e.x - p.x) < 420 && f.e.y > p.y - 460), shots = G.ebullets.filter(b => Math.abs(b.x - p.x) < 300 && b.y > p.y - 330 && b.y < p.y + 60), loot = [];
    for (const g of G.gems) if (g.y > L.y0 - 160) loot.push([g.x, g.y, 1]); for (const c of G.coins) if (c.y > L.y0 - 160) loot.push([c.x, c.y, 1.2]); if (G.caches) for (const c of G.caches) if (c.y > L.y0 - 260) loot.push([c.x, c.y, 14]);
    let best = [0, 0], bs = -Infinity, bt = 0;
    for (let oi = 0; oi < 9; oi++) {
      const o = oi === 0 ? [0, 0] : DIRS[oi - 1], n = Math.hypot(o[0], o[1]) || 1, ux = o[0] / n * sp, uy = o[1] / n * sp, cx = (x) => Math.max(-L.W / 2 + 20, Math.min(L.W / 2 - 20, x)), cy = (y) => Math.max(L.y0, Math.min(L.y1, y)), qx = cx(p.x + ux * H), qy = cy(p.y + uy * H), rvx = (qx - p.x) / H, rvy = (qy - p.y) / H;
      let s = 0, clear = 200, tg = 0;
      for (const f of near) { const e = f.e, pad = e.boss && !e.host ? 26 : 8; for (const T of [0.12, 0.3, 0.5, 0.75]) { const k = Math.min(T, H), d = Math.hypot(e.x + f.vx * T - cx(p.x + ux * k), e.y + f.vy * T - cy(p.y + uy * k)) - e.r - p.r - pad, w = d < 0 ? 1.25 - T : 1; if (d < 0) s -= (40 + Math.min(-d, 40) * 4) * w; else if (d < clear) clear = d; } }
      s += Math.min(clear, 60) * (0.35 + 0.5 * (1 - hpPct));
      for (const b of shots) { const rx = b.x - p.x, ry = b.y - p.y, vx = b.vx - rvx, vy = b.vy - rvy, v2 = vx * vx + vy * vy || 1; let t = -(rx * vx + ry * vy) / v2; t = t < 0 ? 0 : t > 0.8 ? 0.8 : t; const dx = rx + vx * t, dy = ry + vy * t; if (dx * dx + dy * dy < (b.r + p.r + 7) ** 2) s -= 150 * (1.1 - t); }
      for (const f of foes) { const e = f.e, ex = e.x + f.vx * 0.35, ey = e.y + f.vy * 0.35, dy = qy - ey; if (dy < 25) continue; const d = Math.hypot(ex - qx, dy); if (d > R || ey < -L.H / 2) continue; const a = Math.abs(Math.atan2(ex - qx, dy)); if (a < 0.42) tg += (e.host ? 0.6 : e.boss ? 6 : e.elite ? 2 : 1) * (1.15 - a / 0.42) * (d < R * 0.6 ? 1.25 : 1) * (f.vy > 20 ? 1 + 1.6 * Math.max(0, Math.min(1, (ey - L.y0 + 300) / 240)) : 1); }   // what is about to get through first
      s += Math.min(tg, 7) * 13;
      let pick = 0; for (const g of loot) pick += g[2] / (1 + Math.hypot(g[0] - qx, Math.max(0, g[1] - qy - 40)) / 90); s += Math.min(pick, 24) * 3.2 * (0.4 + 0.6 * hpPct);
      if (marks.length) { let way = 0, least = Infinity; for (const f of [0.34, 0.67, 1]) { let at = 0; for (const m of marks) { const c = m.c(p.x + (qx - p.x) * f, p.y + (qy - p.y) * f); if (c < 0) at += m.u * (36 + Math.min(-c, 160) * 5); else if (c < 14) at += m.u * (14 - c) * 1.6; } least = Math.min(least, way + at * 0.95); way += at * 0.3; } s -= least; }   // it may stop on the way: a gap can be narrower than one step
      const wall = L.W / 2 - 20 - Math.abs(qx); if (wall < 60) s -= (60 - wall) * 0.25; s -= (L.y1 - qy) / (L.y1 - L.y0) * 7;
      if (o[0] === S.moveX && o[1] === S.moveY) s += 4; if (s > bs) { bs = s; best = o; bt = tg; }
    }
    S.mode = best[0] || best[1] ? (bt ? 'weave' : 'move') : (bt ? 'aim' : 'idle'); setMove(best[0], best[1]);
  }
  function decide2() {
    if (NOVA.p5 && NOVA.p5.on && NOVA.p5.on()) return decideLine();
    const G = NOVA.G, p = G.player, R = firingRange(p);
    const hpPct = p.hp / p.maxHp, k = S.aggrBase + S.aggrK * (1 - hpPct);
    const attract = Math.sqrt(2.4) * p.pickupRange;
    const near = []; let nearest = null, nd = Infinity, boss = null, bd = Infinity;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < nd) { nd = d; nearest = e; }
      if (e.boss && !e.host && d < bd) { bd = d; boss = e; }
      if (d < 720) near.push(e);
    }
    const H = 0.3;
    // anti "flee-loop": a pilot who has not killed anything for 4 s while a pack chases him turns and
    // shoots (the bot otherwise kites a capped blob forever at full HP and 0 kills)
    const starving = S.policy === 4 && (G.time - (S.lastKillT || 0)) > 4 && near.length >= 6;
    const tW = starving ? 45 : 20, cW = starving ? 0.45 : 1, marks = veilMarks(G, p);
    // Ram Plate (release 4.0.1): a pilot who has it flies into what is ahead while a charge is left, and through everything while the Comet Hull burns
    const rw = p.weapons.find(w => w.key === 'shield' && w.fork === 'ram'), bow = !rw || S.noRam ? 0 : p.comet > 0.3 ? Math.PI : p.shield > 1 && p.hp > p.maxHp * 0.35 ? 0.7 : 0;
    let best = [0, 0], bs = -Infinity, bestTargets = 0;
    for (let oi = 0; oi < 9; oi++) {
      const o = oi === 0 ? [0, 0] : DIRS[oi - 1];
      const moving = oi !== 0, n = Math.hypot(o[0], o[1]) || 1, ux = o[0] / n, uy = o[1] / n;
      const face = moving ? Math.atan2(uy, ux) : p.face;
      const qx = p.x + ux * p.moveSpeed * H, qy = p.y + uy * p.moveSpeed * H;
      let minClear = 400, targets = 0, crowd = 0, rams = 0;
      for (const e of near) {
        let ex = e.x, ey = e.y;
        if (e.dash && e.dashState === 'dash') { ex += e.dvx * H; ey += e.dvy * H; }
        else if (e.ai && e.dashState === 'dash') { const v = (e.ai === 'manta' ? NOVA.p5.VL.manta.sp : NOVA.p5.VL.lure.sp) * H; ex += Math.cos(e.hd) * v; ey += Math.sin(e.hd) * v; }   // the Veil's mantas and anglers
        else if (!(e.frozen > 0)) { const a = Math.atan2(qy - ey, qx - ex); const sp = (e.spd || 50) * (e.spdMul || 1) * H; ex += Math.cos(a) * sp; ey += Math.sin(a) * sp; }
        let extra = 0;
        if (e.dash && e.dashState === 'telegraph') extra = 70;
        if (e.bomb) extra = Math.max(extra, 70);
        if (e.host) extra = 10;                             // a serpent's body part: no boss of its own
        else if (e.boss) extra = S.policy === 4 ? 30 + (e.spdMul > 1 || bpCharge(e) ? 140 : 0) : 50 + (e.spdMul > 1 ? 120 : 0);
        const c = Math.hypot(qx - ex, qy - ey) - e.r - p.r - extra;
        let ram = false; if (bow && moving && !e.host) { let dr = Math.atan2(e.y - p.y, e.x - p.x) - face; while (dr > Math.PI) dr -= TAU; while (dr < -Math.PI) dr += TAU; ram = Math.abs(dr) < bow; }
        if (ram) { if (c + extra < 4) rams += e.boss ? 5 : e.elite || e.dash ? 2 : 1; } else if (c < minClear) minClear = c;
        const dq = Math.hypot(e.x - qx, e.y - qy);
        if (dq < R * 0.95) {
          let da = Math.atan2(e.y - qy, e.x - qx) - face; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          if (Math.abs(da) < 0.55) targets += e.host ? 1 : e.boss ? (S.policy === 4 ? 6 : 3) : e.elite ? 2 : 1;
        }
        if (dq < 190) crowd += e.host ? 0.4 : e.boss ? 4 : e.elite ? 2 : 1;
      }
      for (const hz of G.hazards) if (hz.type === 'fuse' || hz.type === 'bmine') { const c = Math.hypot(qx - hz.x, qy - hz.y) - hz.radius - p.r - 8; if (c < minClear) minClear = c; }
      // bullets: closest approach between bullet and our moved position over the horizon
      let bulletPen = 0;
      const pvx = ux * p.moveSpeed, pvy = uy * p.moveSpeed;
      for (const b of G.ebullets) {
        const rx = b.x - p.x, ry = b.y - p.y; if (rx * rx + ry * ry > 300 * 300) continue;
        const vx = b.vx - pvx, vy = b.vy - pvy, v2 = vx * vx + vy * vy || 1;
        let t = -(rx * vx + ry * vy) / v2; t = t < 0 ? 0 : t > 0.6 ? 0.6 : t;
        const cx = rx + vx * t, cy = ry + vy * t;
        if (cx * cx + cy * cy < (b.r + p.r + 8) ** 2) bulletPen += 160 * (1 - t);
      }
      // pickups beyond the magnet's reach, roughly ahead
      let pick = 0;
      const xpHungry = S.policy === 4 && p.level < 20;   // early levels are the whole game: hunt XP like a human
      if (moving && xpHungry && (G.gems.length || G.coins.length)) {
        const scan4 = (arr, wt) => { for (const g of arr) { const dx = g.x - p.x, dy = g.y - p.y, d = Math.hypot(dx, dy);
          if (d < attract * 0.5 || d > 560) continue;
          let da = Math.atan2(dy, dx) - face; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          if (Math.abs(da) < 0.5) pick += wt * (1.2 - d / 700); } };
        scan4(G.gems, 1); scan4(G.coins, 0.5);
      } else if (moving && (G.gems.length || G.coins.length)) {
        const scan = (arr) => { for (const g of arr) { const dx = g.x - p.x, dy = g.y - p.y, d = Math.hypot(dx, dy);
          if (d < attract * 0.85 || d > 420) continue;
          let da = Math.atan2(dy, dx) - face; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
          if (Math.abs(da) < 0.4) pick++; } };
        scan(G.gems); scan(G.coins);
      }
      let s;
      if (xpHungry) {
        const clearScore = minClear < 0 ? minClear * 8 : Math.min(minClear, 110) * 0.45 * cW;
        s = clearScore * (0.6 + k) + Math.min(targets, 4) * tW + Math.min(pick, 10) * 6 * (0.4 + 0.6 * hpPct) - crowd * 1.5 - bulletPen;
      } else if (S.policy === 3) {
        // policy 3 ("commit"): clearance is a SAFETY CONSTRAINT, not a goal — no reward for extra room
        // beyond a margin that widens as HP drops; firing solutions dominate (a human turns and shoots
        // into a chasing pack instead of fleeing forever).
        const safe = 26 + 70 * (1 - hpPct);
        const clearScore = minClear < 0 ? minClear * 8 : minClear < safe ? (minClear - safe) * 1.3 : 0;
        s = clearScore + Math.min(targets, 5) * 22 + Math.min(pick, 8) * 3.5 - crowd * 1.2 - bulletPen;
      } else {
        const clearScore = minClear < 0 ? minClear * 8 : Math.min(minClear, 110) * 0.45 * cW;
        s = clearScore * (0.6 + k) + Math.min(targets, 4) * tW + Math.min(pick, 8) * 3.5 - crowd * 1.5 - bulletPen;
      }
      if (!targets && nearest && moving) {               // nothing to shoot: close in on the nearest enemy
        let da = Math.atan2(nearest.y - p.y, nearest.x - p.x) - face; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
        if (Math.abs(da) < 0.5 && nd > R * 0.8) s += 14;
      }
      if (bow && boss && moving && p.shield > 2 && hpPct > 0.6) { let da = Math.atan2(boss.y - p.y, boss.x - p.x) - face; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; if (Math.abs(da) < 0.45) s += 30; }     // … and the ram goes for the boss
      if (S.policy === 4 && boss && moving && bd > R * 0.8) {   // a boss holds the wave: go and fight it
        let da = Math.atan2(boss.y - p.y, boss.x - p.x) - face; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
        if (Math.abs(da) < 0.5) s += 16;
      }
      for (const m of marks) { const c = m.c(qx, qy); if (c < 0) s -= m.u * (36 + Math.min(-c, 160) * 5); else if (c < 14) s -= m.u * (14 - c) * 1.6; }   // the Veil's marked attacks
      if (rams) s += 6 + Math.min(rams, 5) * 5 - Math.max(0, crowd - 5) * 3;
      if (o[0] === S.moveX && o[1] === S.moveY) s += 5;   // inertia
      if (!moving && targets) s += 6;                     // holding still keeps the aim steady
      if (s > bs) { bs = s; best = o; bestTargets = targets; }
    }
    S.mode = best[0] || best[1] ? (bestTargets ? 'weave' : 'move') : (bestTargets ? 'aim' : 'idle');
    if (S.policy === 4 && p.level < 20 && !bestTargets && nd > R * 1.1 && G.gems.length) {
      // calm: nothing in range — sweep up the nearest XP gem that is not next to an enemy
      let g0 = null, gd = 700;
      for (const g of G.gems) { const d = Math.hypot(g.x - p.x, g.y - p.y); if (d >= gd || d < attract * 0.4) continue;
        let ok = true; for (const e of near) if (Math.hypot(g.x - e.x, g.y - e.y) < e.r + 90) { ok = false; break; }
        if (ok) { gd = d; g0 = g; } }
      if (g0) { const dv = dirToward(g0.x - p.x, g0.y - p.y); S.mode = 'collect'; setMove(dv[0], dv[1]); return; }
    }
    setMove(best[0], best[1]);
  }

  // ---- level-up heuristic (human-like): weapon levels > new weapons (up to 5) > core stats; evolutions come from caches
  const STAT_PRI = { proj: 44, dmg: 42, fire: 40, haste2: 34, crit: 31, hp: 30, range: 27, regen: 24, speed: 18, xp: 16, magnet: 14, knock: 6 };
  // release 4.0.2, the passive Revive. --life mixed (the default): every other flight, by its seed, wants it above all but Multishot, the others only when nothing better is
  // in the hand; yes = every flight wants it, no = none ever takes it
  const lifePri = () => (S.life === 'yes' || (S.life !== 'no' && Math.floor(SEED / 3) % 2) ? 43 : S.life === 'no' ? 1 : 22);
  // … and three slots for passives, four at most. Whoever knows the recipes takes the passive of a weapon on board early, and keeps the last free slot for one
  function slotSense(c, p) {
    const R = (NOVA.p2 && NOVA.p2.EVO_RECIPES) || {}, C = NOVA.p35b && NOVA.p35b.caps ? NOVA.p35b.caps() : null; if (S.know === 'off' || !C || C.p > 4 || (p.statLvl[c.key] | 0) > 0) return 0;
    const N = p.weapons.filter(w => !w.evolved && R[w.key]).map(w => R[w.key].stat); if (N.includes(c.key)) return 8;
    return C.p - C.pHeld <= 1 && !N.some(k => (p.statLvl[k] | 0) > 0) ? -14 : 0;
  }
  const WPN_PRI = { blaster: 52, spread: 50, missile: 50, laser: 49, nova: 47, orbit: 47, shield: 36 };
  // release 4.0 (--taste mixed, the default): every flight has its own order of favourites, by its seed, and the ship's own weapon stands two steps higher. With one
  // order for all (--taste fixed, the pilot until 3.5) the Blaster was always first at level 7 and the Rail Beam and the Swarm looked weaker than they are
  let LIKES = null;
  function liking(k) {
    if (S.taste === 'fixed' || !(k in WPN_PRI)) return WPN_PRI[k] || 45; if (k === 'shield') return 38;
    if (!LIKES || LIKES.seed !== SEED) { const L = SEED & 1 ? ['blaster', 'nova', 'spread', 'laser', 'orbit', 'missile'] : ['missile', 'spread', 'blaster', 'orbit', 'nova', 'laser'], n = (SEED >> 1) % 6;
      LIKES = { seed: SEED, L: L.slice(n).concat(L.slice(0, n)) }; }                                    // in twelve seeds in a row every weapon has every place twice
    const home = (NOVA.SHIPS[(NOVA.G.wk && NOVA.G.wk.ship) || NOVA.save.ship] || {}).weapon; return 52 - LIKES.L.indexOf(k) + (k === home ? 2 : 0);
  }
  const AMP_W = { ampLaser: 'laser' }, FEEDS = { speed: 'orbit', range: 'nova' };      // release 4.0.2: Thrusters turn the ring faster, the Targeting Array widens the wave
  // follows the codex: a weapon from two levels below its last on pulls the passive of its recipe, until it has the three stacks (release 4.0: one
  // passive for every weapon). --know off: a pilot who has not solved a recipe yet picks as if there were none
  function recipeBonus(c, p) {
    const R = (NOVA.p2 && NOVA.p2.EVO_RECIPES) || {}; let b = 0; if (S.know === 'off') return 0;
    for (const w of p.weapons) {
      const r = R[w.key], def = NOVA.WEAPONS[w.key]; if (!r || w.evolved || !def || w.level < def.max - 2) continue;
      if (c.kind === 'stat' && c.key === r.stat && ((p.statLvl && p.statLvl[r.stat]) || 0) < r.n) b += 15;
    }
    return b;
  }
  // release 4.0: which form a weapon takes. window.NOVA_AIM = 'orbit.bulwark' plans one; otherwise seed and weapon decide, so that the forms of the weapons of one
  // flight are mixed. A form that is locked because its partner weapon is not on board: every other flight answers "Not yet" as long as the partner can still come (its
  // card is then worth more than any other), else it takes the free form. A planned form always waits
  const WK7 = ['blaster', 'spread', 'missile', 'orbit', 'nova', 'laser', 'shield'];
  const FORM_M = [[1, 0], [2, 0], [3, 0], [1, 1], [2, 2], [3, 1], [2, 1]], SHIP5 = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'];      // [mask of the seed, mask of the ship]: four seeds in a row fly both forms twice
  const odd = (n) => { let b = 0; for (; n; n >>= 1) b ^= n & 1; return b; };
  const formBit = (k) => { const m = FORM_M[WK7.indexOf(k)], s = SEED + 3, G = NOVA.G, ship = Math.max(0, SHIP5.indexOf((G && G.wk && G.wk.ship) || NOVA.save.ship)); return odd(s & m[0]) ^ odd((s >> 2) & (m[0] ^ m[1])) ^ odd(ship & m[1]); };
  function formPick(cards) {
    const F = cards.filter(c => c.fork), k = cards[0].key, A = (window.NOVA_AIM || '').split('.'), want = (A[0] === k && A[1] && F.find(c => c.fork === A[1])) || F[formBit(k) % F.length];
    if (!want.off) return want; const later = cards.find(c => c.later);
    const open = F.find(c => !c.off); return later && (A[1] || SEED % 2 || !open) ? later : open || cards[0];      // both forms may be locked
  }
  const formsOf = (k) => (NOVA.p2b && NOVA.p2b.FORKS[k]) || [], waits = (p, k) => p.weapons.some(w => w.later && !w.fork && formsOf(w.key).some(f => f.needs === k));      // is weapon k the partner that another one waits for?
  function ruleBonus(key) {
    const r = NOVA.G && NOVA.G.rule ? NOVA.G.rule.id : '';
    return r === 'keenedge' && key === 'crit' ? 12 : r === 'bulwarkcore' && key === 'hp' ? 8 : 0;
  }
  // Ultimates (tools/bot/README.md, "Ultimates balance"). --ultPolicy normal (the default) values each ultimate by what it
  // does, with this bot's own yardsticks: a damage ultimate (Cryo Nova included) is a weapon with the ultimate bonus (+6 new,
  // +4 per level); Midas Protocol only pays coins, so it scores like the coin cards (12, as Salvager); Chrono Field only
  // slows, so it takes Aegis Shield's -14 for a weapon without damage. eager = the scoring before the ultimates study (every
  // ultimate +6 over any new weapon, Midas and Chrono included); decline = never takes an ultimate and never banishes one
  // (only the hand dilution remains); fit = takes one only when slots and levels allow (3+ normal weapons, all at Lv 4+, a
  // free slot after it, at most 2 ultimates), otherwise it scores 16 (kept, rerolled past); sixth = normal, and with 5 weapons a
  // damage ultimate (not Midas or Chrono) takes the spare 6th slot (scores as a new weapon at 3-4 weapons, 54) instead of 12
  const isUlt = (k) => !!(NOVA.WEAPONS[k] && NOVA.WEAPONS[k].unique);
  function ultFits(p) {
    const norm = p.weapons.filter(w => !isUlt(w.key)), ults = p.weapons.length - norm.length;
    return norm.length >= 3 && norm.every(w => w.level >= 4) && p.weapons.length + 1 < (p.slotCap || 6) && ults < 2;
  }
  // Phase 3.5 tuning (--wpnFill): five (the default, the Phase 2 rule) = new weapons up to 5, a 6th scores 12 even when the run
  // has a 6th slot (Hardpoint W2); cap = a new weapon scores as one (48-53) while a weapon slot is free. Filling the 6th slot
  // spreads the run's level-ups over 6 weapons and clears less (vet35 -12.5 pp), so five stays the yardstick of the 12.2 bands.
  function newWpnMax(p) { return S.wpnFill === 'cap' ? Math.max(5, p.slotCap || 6) : 5; }
  function scoreCard(c, p) {
    const PLAN = (window.NOVA_AIM || '').split('.'), AIM = PLAN[0], RR = AIM && NOVA.p2 && NOVA.p2.EVO_RECIPES[AIM];      // the planner: this one evolution before everything else
    if (RR) { const aw = p.weapons.find(x => x.key === AIM);
      if (c.kind === 'wnew' && c.key === AIM) return 95;
      const mate = (formsOf(AIM).find(f => f.id === PLAN[1]) || {}).needs;
      if (c.kind === 'wnew' && !isUlt(c.key)) {                 // a slot stays free for the planned weapon, and for the partner its form asks for
        const sh = mate && c.key !== mate && !p.weapons.some(x => x.key === mate);
        if ((p.slotCap || 6) - p.weapons.length <= (aw ? 0 : 1) + (sh ? 1 : 0)) return 1;
      }
      if (aw && !aw.evolved) {
        if (c.kind === 'wlvl' && c.key === AIM) return 92;
        if (c.kind === 'wnew' && c.key === mate) return 91;
        if (c.kind === 'stat' && c.key === RR.stat && ((p.statLvl && p.statLvl[RR.stat]) || 0) < RR.n) return 90;
      } }
    const hpPct = p.hp / p.maxHp;
    const valued = S.ultPolicy === 'normal' || S.ultPolicy === 'sixth';
    if (c.kind === 'wnew' && isUlt(c.key)) {
      if (S.ultPolicy === 'decline') return -1;
      if (S.ultPolicy === 'fit' && !ultFits(p)) return 16;   // kept (no banish), rerolled past
      if (valued && c.key === 'goldrush') return 12;
      if (S.ultPolicy === 'sixth' && c.key !== 'chrono' && p.weapons.length >= 5 && p.weapons.length < (p.slotCap || 6)) return 54;
    }
    switch (c.kind) {
      case 'evolve': return 100;
      case 'fork': return 90;
      case 'overcharge': return 58;
      case 'wlvl': return liking(c.key) + (NOVA.WEAPONS[c.key].unique ? 4 : 0);
      case 'wnew': return (p.weapons.length < newWpnMax(p) ? (p.weapons.length < 3 ? 53 : 48) + (NOVA.WEAPONS[c.key].unique ? 6 : 0) + (waits(p, c.key) ? 8 : c.key === 'shield' || (c.key === 'chrono' && valued) ? -14 : 0) : 12);
      case 'stat': {
        if (AMP_W[c.key]) { const w = p.weapons.find(x => x.key === AMP_W[c.key]); return 46 + (w && w.level >= 4 ? 6 : 0); }
        if (c.key === 'critdmg') return p.crit >= 0.3 ? 38 : 8;
        if (c.key === 'overdrive') return hpPct < 0.5 ? 8 : 30;            // Phase 3 · B trade-off cards
        if (c.key === 'heavy') return 36;
        if (c.key === 'salvager') return 12;
        return (c.key === 'hp' && hpPct < 0.5 ? 56 : c.key === 'life' ? lifePri() : Math.max(STAT_PRI[c.key] || 10, FEEDS[c.key] && p.weapons.some(w => w.key === FEEDS[c.key]) ? 38 : 0)) + slotSense(c, p)
             + ruleBonus(c.key)     // Phase 3 ship rules: Keen Edge wants crit, Bulwark Core wants max HP
             + recipeBonus(c, p);   // evolve catalyst
      }
      case 'heal': return hpPct < 0.6 ? 80 : 1;
      case 'charge': return 4;
      case 'coins': return 2;
      case 'overflow': return 0.5 * scoreCard({ kind: 'stat', key: c.key }, p);   // Phase 3.5 · B (12.1): half its stat card
      // Ability Tune. Spec 12.1 scored it 8 (damage) / 4 (Chrono, Midas), only to beat the fillers of an exhausted hand. Since the
      // 2026-12-20 follow-up (spec 18.4) it also comes in regular hands from wave 31 (NOVA.p35b TUNE_W0), where 8 never wins (0
      // Tune stacks in 40 late35 runs). From that wave a damage ability's Tune scores 55: over any weapon level (45-52) and stat
      // card, under Overcharge (58), a fork, an evolution or an emergency repair, i.e. the tuner's what-if player who takes Tune
      // in the last sector (at 49, an ultimate's level card in Phase 3, the bot takes 1 offer in 5). Chrono keeps the -14 of a
      // weapon without damage (41); Midas scores as a coin card (12, as Salvager). Before that wave Tune keeps the 12.1 value: it
      // comes only in an exhausted or a one-category hand, and the bot keeps building its passives (at 55 there, early35 took
      // Tempest Lv 2 Tune over every stat card and lost 11 pp of clears). Late cards are still never banished or locked.
      case 'abtune': {
        const w0 = (NOVA.p35b && NOVA.p35b.tables && NOVA.p35b.tables().TUNE_W0) || 31;
        if ((NOVA.G.wave | 0) < w0) return c.key === 'chrono' || c.key === 'goldrush' ? 4 : 8;
        return c.key === 'goldrush' ? 12 : c.key === 'chrono' ? 41 : 55;
      }
    }
    return 0;
  }
  const banishable = (c) => c && (c.kind === 'wnew' || c.kind === 'wlvl' || c.kind === 'stat' || c.kind === 'overcharge')
    && !(S.ultPolicy === 'decline' && c.kind === 'wnew' && isUlt(c.key));   // decline: the ultimates stay in the pool
  const cid = (c) => c.kind + (c.key ? ':' + c.key : '') + (c.fork ? '.' + c.fork : '');
  function argmax(a) { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i; return b; }
  // Phase 2 policy (spec 8.3): reroll weak hands (charge, else coins <= 8% of run coins, max 2), skip hopeless hands, lock a strong runner-up. Release 4.0.2: a Banish
  // costs the pick, so it answers a weak hand only: the worst card of it never comes back. After wave 12 a Skip, which repairs and pays, goes first
  function resolveLevelup(log) {
    const G = NOVA.G, P2 = NOVA.p2, p = G.player;
    if (G.pickMode === 'fork') { const c = formPick(G.pendingCards); log.push('fork:' + c.key + '.' + (c.fork || 'later')); NOVA.applyCard(c); return; }
    if (!P2) { const sc = G.pendingCards.map(c => scoreCard(c, p)); const b = G.pendingCards[argmax(sc)]; log.push(cid(b)); NOVA.applyCard(b); return; }
    const seen = new Set(), see = () => { for (const c of G.pendingCards) seen.add(cid(c)); };   // every card dealt in this level-up
    const luRec = (taken) => S.luLog.push([p.level, Math.round(G.time), [...seen].join('|'), taken]);
    see();
    let st = P2.state(), rr = 0;
    for (let g = 0; g < 8; g++) {
      const sc = G.pendingCards.map(c => scoreCard(c, p));
      if (sc[argmax(sc)] < 20 && rr < 2 && (st.charges.reroll > 0 || st.rerollCost <= 0.08 * G.runCoins)) {
        if (P2.reroll()) { rr++; log.push(st.charges.reroll > 0 ? 'R' : 'C'); st = P2.state(); see(); continue; }
      }
      break;
    }
    let sc = G.pendingCards.map(c => scoreCard(c, p)), bi = argmax(sc), best = G.pendingCards[bi];
    const ban = () => { let lo = -1; for (let i = 0; i < sc.length; i++) if (banishable(G.pendingCards[i]) && (lo < 0 || sc[i] < sc[lo])) lo = i; if (lo < 0) return false; const id = cid(G.pendingCards[lo]); if (!P2.banish(lo)) return false; log.push('B:' + id); luRec('ban:' + id); return true; };
    if (sc[bi] < 16 && sc[bi] >= 0 && st.charges.banish > 0 && G.wave <= 12 && ban()) return;
    if (sc[bi] < 12 && st.charges.skip > 0 && P2.skip()) { log.push('S'); luRec('skip'); return; }
    if (sc[bi] < 12 && sc[bi] >= 0 && st.charges.banish > 0 && ban()) return;
    if (sc[bi] < 0) {             // decline: a hand of ultimates only and no Skip left: any reroll, then banish one, else forced
      for (let g = 0; g < 12 && sc[argmax(sc)] < 0; g++) {
        if (P2.reroll()) log.push('R!');
        else if (st.charges.banish > 0 && P2.banish(0)) { log.push('B!'); luRec('ban'); return; }
        else break;
        st = P2.state(); see(); sc = G.pendingCards.map(c => scoreCard(c, p));
      }
      bi = argmax(sc); best = G.pendingCards[bi];
      if (sc[bi] < 0) { S.forcedUlt = (S.forcedUlt || 0) + 1; log.push('forced'); }
    }
    if (st.charges.lock > 0 && !st.locked) {
      let si = -1; for (let i = 0; i < sc.length; i++) if (i !== bi && banishable(G.pendingCards[i]) && (si < 0 || sc[i] > sc[si])) si = i;
      const c2 = si >= 0 ? G.pendingCards[si] : null;
      if (c2 && sc[si] >= 50 && (c2.kind !== best.kind || c2.key !== best.key) && P2.lock(si)) log.push('L:' + cid(c2));
    }
    log.push(cid(best)); luRec(cid(best));
    NOVA.applyCard(best);
  }
  // caches (spec 8.3): evolution 100, then module priority (+10 for a tag that fits the build); salvage below 15
  const MOD_PRI = { twincore: 70, resonance: 66, phoenix: 64, chain: 62, glass: 60, lattice: 58, feed: 56, optics: 50, adrenal: 50,
                    capacitor: 48, bounty: 40, salvage: 38, lens: 36, plating: 34, dampers: 32, tractor: 20,
                    gravwell: 60, hardpoint: 54, leech: 52, scrapper: 36 };   // Phase 3 · B modules
  const FAMILY = { blaster: 'GUN', spread: 'GUN', missile: 'GUN', nova: 'AREA', orbit: 'AREA', laser: 'BEAM' };
  function scoreCache(c, p) {
    if (c.kind === 'evolve') return 100;
    if (c.kind === 'module') {
      let s = MOD_PRI[c.key] != null ? MOD_PRI[c.key] : 30;
      if (c.key === 'twincore' && p.weapons.length < (p.slotCap || 6) - 1) s = 10;   // Phase 3: reads the ship's slot cap
      if (c.key === 'glass' && p.maxHp <= 300) s = 10;
      const fam = new Set(p.weapons.map(w => FAMILY[w.key]).filter(Boolean)); if (p.crit >= 0.15) fam.add('CRIT');
      if ((c.tags || []).some(t => fam.has(t))) s += 10;
      return s;
    }
    if (c.kind === 'heal') return p.hp / p.maxHp < 0.6 ? 70 : 3;
    if (c.kind === 'charge') return 25;
    return 5;
  }
  function resolveCache(log) {
    const G = NOVA.G, p = G.player, cards = G.cacheCards || [];
    const sc = cards.map(c => scoreCache(c, p)), bi = cards.length ? argmax(sc) : -1;
    const i = bi < 0 || sc[bi] < 15 ? -1 : bi;
    log.push('cache' + G.cacheSrc + ':' + (i < 0 ? 'salvage' : cid(cards[i])));
    NOVA.p2.pickCache(i);
  }
  function resolveLevelups(log) {                // every choice screen: level-ups, fork mode, caches
    const G = NOVA.G; let guard = 0;
    while ((G.state === 'levelup' || G.state === 'cache') && guard++ < 60) {
      if (G.state === 'cache') { if (NOVA.p2) resolveCache(log); else break; }
      else resolveLevelup(log);
    }
  }

  function sheetDps(p) {                         // what the build should deal on paper; the numbers of a form and an evolution come from the game (wStats)
    const W = NOVA.WEAPONS, A = NOVA.p2b; let st = 0, crowd = 0;
    const critF = 1 + Math.min(1, p.crit) * (p.critMult - 1);
    for (const w of p.weapons) {
      if (!W[w.key] || W[w.key].unique || !A || !A.wStats) continue;
      const S1 = A.wStats(w, p), n = S1.n || 1, rate = 1 / A.wCd(w, p);
      switch (w.key) {
        case 'blaster': crowd += n * S1.dmg * rate; st += Math.min(n, 3) * S1.dmg * rate; break;
        case 'spread': crowd += n * S1.dmg * rate; st += Math.min(n, 4) * S1.dmg * rate; break;
        case 'missile': crowd += n * S1.dmg * rate; st += n * S1.dmg * rate; break;
        case 'orbit': crowd += n * S1.dmg * 1.2; st += S1.dmg * 1.2; break;
        case 'nova': crowd += S1.dmg * rate * 5; st += S1.dmg * rate; break;
        case 'laser': crowd += S1.dmg * rate * 4 * n; st += S1.dmg * rate; break;
      }
    }
    return { st: st * critF, crowd: crowd * critF };
  }

  // run until the wave number changes (or death / tick budget); returns the per-wave record
  function runWave(opts) {
    const G = NOVA.G, dt = opts.dt;
    const w0 = G.wave, t0 = G.time, kills0 = G.kills, coins0 = G.runCoins, xp0 = G.runXp || 0, lvl0 = G.player.level;
    const rec = { wave: w0, boss: !!G.bossWave, ticks: 0, spawned: 0, spawnedHp: 0, byType: {}, dmg: 0, heal: 0,
                  taken: 0, minHpPct: 1, aliveSum: 0, aliveMax: 0, samples: 0, coinDrops: 0, gruntTtk: [], gruntHp: 0, shotsMax: 0,
                  lifetimes: [], cards: [], modes: {}, died: false, bossHp: 0, src: {}, by: {}, bigHits: 0 };
    const tracked = S.lastHp;   // Map enemy -> last seen hp
    let hpPrev = G.player.hp;
    // boss fight clock (Phase 1a tuning): from the first tick a boss is alive until the last boss dies
    const bf = rec.boss ? { start: null, end: null, maxHp: 0, ultra: false, name: '' } : null;
    const maxTicks = Math.round((opts.maxWaveTime || 240) / dt);
    if (opts.ultPolicy) S.ultPolicy = opts.ultPolicy;
    if (opts.wpnFill) S.wpnFill = opts.wpnFill;
    if (opts.know) S.know = opts.know;
    if (opts.life) S.life = opts.life;
    if (opts.taste) S.taste = opts.taste;
    while (rec.ticks < maxTicks) {
      if (S.tick % S.decideEvery === 0) { S.policy = opts.policy; if (opts.policy >= 2) decide2(); else decide(); }
      S.modeCount = S.modeCount || {};
      rec.modes[S.mode] = (rec.modes[S.mode] || 0) + 1;
      // pre-tick snapshot for damage attribution
      const p0 = G.player, nearB = [], nearBomb = [];
      for (const b of G.ebullets) if (Math.abs(b.x - p0.x) < 70 && Math.abs(b.y - p0.y) < 70) nearB.push(b);
      for (const e of G.enemies) if ((e.bomb || e.affix === 'volatile') && Math.abs(e.x - p0.x) < 150 && Math.abs(e.y - p0.y) < 150) nearBomb.push(e);
      const nearFuse = G.hazards.some(h => (h.type === 'fuse' || h.type === 'bmine') && h.life <= dt * 1.5 && Math.hypot(h.x - p0.x, h.y - p0.y) < h.radius + 20);
      const kb = G.kills;
      NOVA.step(dt, 1); S.tick++; rec.ticks++;
      if (window.NOVA_TRACE && G.wave === window.NOVA_TRACE.wave && rec.ticks % window.NOVA_TRACE.every === 0) { const P = G.player, B = G.enemies.filter(e => e.boss && !e.dead && !e.host)[0], T = {}; for (const e of G.enemies) if (!e.dead) T[e.type] = (T[e.type] || 0) + 1;
        (rec.trace = rec.trace || []).push([Math.round(rec.ticks * dt), S.mode, 'hp ' + Math.round(P.hp / P.maxHp * 100) + '%', 'sh ' + (P.shield | 0) + '/' + P.shieldMax, 'foes ' + G.enemies.length, 'near ' + G.enemies.filter(e => Math.hypot(e.x - P.x, e.y - P.y) < 260).length, B ? 'boss ' + Math.round(B.hp / B.maxHp * 100) + '% at ' + Math.round(Math.hypot(B.x - P.x, B.y - P.y)) + ' ' + (B.act || B.state || B.dashState || '') : 'no boss', 'shots ' + G.ebullets.length, JSON.stringify(T)].join(' · ')); }
      if (G.kills > kb) S.lastKillT = G.time;
      const p = G.player;
      if (p.hp < hpPrev) {
        const loss = hpPrev - p.hp;
        rec.taken += loss;
        let src = null;
        if (nearFuse) src = 'fuse';
        else if (nearBomb.some(e => e.dead)) src = 'bomb';
        else if (nearB.some(b => b.dead && b.life > 0)) src = 'bullet';
        else {
          let worst = null;
          for (const e of G.enemies) {
            if (e.dead) continue;
            const rr = e.r + p.r; if (Math.abs(e.x - p.x) > rr || Math.abs(e.y - p.y) > rr) continue;
            if ((e.x - p.x) ** 2 + (e.y - p.y) ** 2 < rr * rr && (!worst || e.dmg > worst.dmg)) worst = e;
          }
          src = worst ? (worst.dashState === 'dash' ? 'dash' : worst.ultra ? 'ultra' : worst.boss ? 'boss' : 'c_' + worst.type) : 'other';
        }
        rec.src[src] = (rec.src[src] || 0) + loss;
        const ht = NOVA.p5 && NOVA.p5.hit ? NOVA.p5.hit() : null;      // the game's own record of the last hit: kind and who
        if (ht) { const o = ht.src, h = o && o.host ? o.host : o, k = ht.k + ':' + (!h ? '?' : typeof h === 'string' ? h : h.boss ? 'boss ' + (h.bossName || h.name || '') : h.type); rec.by[k] = (rec.by[k] || 0) + loss; }
        if (loss > 2) rec.bigHits++;
      }
      hpPrev = p.hp;
      if (p.hp / p.maxHp < rec.minHpPct) rec.minHpPct = p.hp / p.maxHp;
      if (G.state === 'gameover') { rec.died = true; break; }
      if (S.firstLvlT == null && p.level > 1) S.firstLvlT = G.time;   // first level-up (roadmap 1.5: <= ~15 s)
      if (G.state === 'levelup' || G.state === 'cache') { resolveLevelups(rec.cards); hpPrev = G.player.hp; }
      if (bf) {
        if (G.bossesAlive > 0) {
          if (bf.start == null) { bf.start = G.time; for (const e of G.enemies) if (e.boss && !e.dead && !e.host) { bf.maxHp += e.maxHp; bf.ultra = bf.ultra || !!e.ultra; bf.name = bf.name || e.bossName || e.name || ''; } }
        } else if (bf.start != null && bf.end == null) bf.end = G.time;
      }
      // wave-40 expedition finale (roadmap 1.1): EXTRACT (default) ends the run on the results screen;
      // opts.onVictory === 'continue' goes into Endless and keeps measuring
      if (G.state === 'victory') {
        rec.victory = true; rec.clearTime = G.clearTime; rec.clearBonus = G.clearBonus || 0; rec.expCoins = G.runCoins;
        if (bf && bf.end == null) bf.end = G.time;
        if (opts.onVictory === 'continue' && NOVA.expeditionContinue) { NOVA.expeditionContinue(); resolveLevelups(rec.cards); hpPrev = G.player.hp; }   // finale cache
        else { rec.extracted = true; if (NOVA.expeditionExtract) NOVA.expeditionExtract(); break; }
      }
      if (G.wave !== w0) break;   // the new wave's spawns (e.g. its boss) are booked to the new wave
      // sample enemies every 3 ticks (spawn/damage bookkeeping)
      if (S.tick % 3 === 0) {
        const cur = new Set();
        for (const e of G.enemies) {
          if (e.host) continue;                                        // a serpent's body has its head's HP
          cur.add(e);
          if (!S.seen.has(e)) {
            S.seen.add(e); S.born.set(e, G.time);
            rec.spawned++; rec.spawnedHp += e.maxHp; rec.byType[e.type] = (rec.byType[e.type] || 0) + 1; if (e.affix) rec.byType['@' + e.affix] = (rec.byType['@' + e.affix] || 0) + 1;
            if (e.type === 'grunt' && !rec.gruntHp) rec.gruntHp = e.maxHp;
            if (e.boss) rec.bossHp += e.maxHp;
            tracked.set(e, e.hp);
          } else {
            const last = tracked.get(e);
            if (e.hp < last) { rec.dmg += last - e.hp; if (!S.firstHit.has(e)) S.firstHit.set(e, G.time); }
            else if (e.hp > last) rec.heal += e.hp - last;
            tracked.set(e, e.hp);
          }
        }
        for (const [e, last] of tracked) {
          if (!cur.has(e)) {
            rec.dmg += Math.max(0, last); tracked.delete(e);
            const fh = S.firstHit.has(e) ? S.firstHit.get(e) : G.time;
            if (e.type === 'grunt') rec.gruntTtk.push(G.time - fh);
            rec.lifetimes.push(G.time - (S.born.get(e) || G.time));
          }
        }
        for (const c of G.coins) if (!S.coinSeen.has(c)) { S.coinSeen.add(c); rec.coinDrops += c.v; }
        rec.aliveSum += G.enemies.length; rec.samples++;
        if (G.enemies.length > rec.aliveMax) rec.aliveMax = G.enemies.length;
        if (G.ebullets.length > rec.shotsMax) rec.shotsMax = G.ebullets.length;
      }
      if (G.wave !== w0) break;
    }
    const p = G.player, dur = G.time - t0;
    const sd = sheetDps(p);
    const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
    return {
      trace: rec.trace, wave: w0, boss: rec.boss, dur, died: rec.died, victory: !!rec.victory, clearTime: rec.clearTime, stalled: rec.ticks >= maxTicks && G.wave === w0 && !rec.extracted,
      extracted: !!rec.extracted, clearBonus: rec.clearBonus || 0, expCoins: rec.expCoins == null ? null : rec.expCoins, runCoins: G.runCoins, firstLvlT: S.firstLvlT,
      bossFight: bf && bf.start != null ? { dur: (bf.end == null ? G.time : bf.end) - bf.start, killed: bf.end != null, maxHp: bf.maxHp, ultra: bf.ultra, name: bf.name } : null,
      kills: G.kills - kills0, killsPerSec: (G.kills - kills0) / dur,
      spawned: rec.spawned, spawnsPerSec: rec.spawned / dur, spawnedHp: rec.spawnedHp, incomingHpPerSec: rec.spawnedHp / dur,
      effDps: rec.dmg / dur, healPerSec: rec.heal / dur, bossHp: rec.bossHp,
      takenPerSec: rec.taken / dur, takenPctMaxHp: rec.taken / p.maxHp, minHpPct: rec.minHpPct, endHpPct: p.hp / p.maxHp, maxHp: p.maxHp,
      got: NOVA.p5 && NOVA.p5.LN ? NOVA.p5.LN.got | 0 : 0, aliveAvg: rec.aliveSum / Math.max(1, rec.samples), aliveMax: rec.aliveMax, shotsMax: rec.shotsMax,
      coins: G.runCoins - coins0, coinsPerMin: (G.runCoins - coins0) / dur * 60, coinDrops: rec.coinDrops,
      xp: (G.runXp || 0) - xp0, level: p.level, levelsGained: p.level - lvl0,
      gruntHp: rec.gruntHp, gruntTtk: avg(rec.gruntTtk), gruntKills: rec.gruntTtk.length, avgLifetime: avg(rec.lifetimes),
      sheetSt: sd.st, sheetCrowd: sd.crowd, damageMult: p.damageMult, fireRateMult: p.fireRateMult,
      weapons: p.weapons.map(w => w.key + (w.evolved ? '*' : '') + w.level).join(' '), cards: rec.cards.join(','),
      byType: rec.byType, modes: rec.modes, time: G.time, src: rec.src, by: rec.by, bigHits: rec.bigHits,
      kb: Object.assign({}, G.killBy || {}),   // Phase 3.5 · A: kills by source so far (cumulative; analyze.js --abil splits waves 1-30 / 31-40)
    };
  }
  // the build at the end of the run (ultimates study): weapons with level / evolution / fork, stat stacks, key multipliers
  function build() {
    const p = NOVA.G.player; if (!p) return null;
    return { weapons: p.weapons.map(w => ({ k: w.key, l: w.level, e: w.evolved ? 1 : 0, f: w.fork || null, u: isUlt(w.key) ? 1 : 0 })),
             statLvl: Object.assign({}, p.statLvl || {}), slotCap: p.slotCap || 6, dm: +p.damageMult.toFixed(3), fr: +p.fireRateMult.toFixed(3),
             maxHp: Math.round(p.maxHp), regen: +(p.regen || 0).toFixed(2), projBonus: p.projBonus || 0, projMult: p.projMult || 1, crit: +(p.crit || 0).toFixed(3),
             mods: (p.mods || []).slice(), ultPolicy: S.ultPolicy, forcedUlt: S.forcedUlt || 0, lu: S.luLog,
             abil: (p.abil || []).map(a => ({ k: a.key, l: a.abil })),     // Phase 3.5 · A: the equipped abilities
             pCap: p.pCap || 0, of: Object.assign({}, p.p35of || {}), tune: Object.assign({}, p.p35tune || {}) };   // Phase 3.5 · B: passive cap, late stacks
  }
  window.__BOT = { S, decide, decide2, runWave, sheetDps, scoreCard, scoreCache, resolveLevelups, setMove, build };
})();
