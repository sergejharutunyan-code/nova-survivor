// Drafts for a sixth ship (2026-12-26, docs/new-ship.md). Not part of the game. Same toolkit, same light and same metal as the ships in sprites.js:
// the functions go into sprites.js as they are, next to drawVanguard. Pictures: node docs/drafts/render-ships.js [folder]
// 6a) Corsair - raider: lopsided on purpose. A harpoon on a long spar to starboard, a swept wing with a mine rack to port. Cobalt livery
function drawCorsair(P) {
  const ACC = accOr('#4f7dff');
  // port wing: broad and swept, the rack hangs under it
  const wing = [[-0.12, -0.20], [-0.46, 0.06], [-0.84, 0.44], [-0.95, 0.74], [-0.78, 0.66], [-0.50, 0.58], [-0.12, 0.56]];
  P.part(polyP(wing), { c: HULL.b, m: MAT.gun, h: { lin: [-0.12, 0, -0.95, 0, 0.32, 0.06] }, seam: 0.018 });
  P.part(polyP([[-0.14, -0.20], [-0.46, 0.06], [-0.84, 0.44], [-0.95, 0.74], [-0.88, 0.68], [-0.76, 0.46], [-0.42, 0.14], [-0.14, -0.06]]), { c: ACC, m: MAT.paint });
  P.seam(lineP([[-0.30, 0.10], [-0.30, 0.55]]), 0.014); P.seam(lineP([[-0.56, 0.30], [-0.56, 0.58]]), 0.014);
  for (const [x, y] of [[-0.33, 0.36], [-0.57, 0.47], [-0.77, 0.58]]) {          // three mines in their clamps
    P.part(circP(x, y, 0.115), { c: HULL.e, m: MAT.dark, h: 0.30, seam: 0.014 });
    P.part(circP(x, y, 0.082), { c: '#5b6474', m: MAT.gun, h: { rad: [x, y, 0.082, 0.56, 0.32] } });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; P.part(circP(x + Math.cos(a) * 0.088, y + Math.sin(a) * 0.088, 0.020), { c: '#c8d2e2', m: MAT.ti, h: 0.50 }); }
    P.hot(x, y, 0.050, '#ff5a3c', '#fff0e0', 0.95);
  }
  // starboard: a stub wing that carries the spar
  P.part(polyP([[0.12, -0.02], [0.44, 0.06], [0.46, 0.52], [0.12, 0.58]]), { c: HULL.c, m: MAT.gun, h: { lin: [0.12, 0, 0.46, 0, 0.34, 0.24] }, seam: 0.018 });
  P.part(rrectP(0.41, -0.50, 0.20, 1.16, 0.06), { c: HULL.b, m: MAT.gun, h: { tube: [0.41, 0, 0.61, 0, 0.22, 0.50] }, seam: 0.016 });
  for (const y of [-0.34, -0.10, 0.46]) P.part(rrectP(0.40, y, 0.22, 0.055, 0.015), { c: HULL.d, m: MAT.dark, h: 0.52 });
  P.part(rrectP(0.40, 0.12, 0.22, 0.05, 0.015), { c: ACC, m: MAT.paint, h: 0.54 });
  // the harpoon: shaft, barbed head
  P.part(rrectP(0.482, -0.84, 0.056, 0.44, 0.02), { c: '#cfd8e6', m: MAT.ti, h: { tube: [0.482, 0, 0.538, 0, 0.40, 0.62] }, seam: 0.010 });
  P.part(polyP([[0.51, -1.0], [0.60, -0.82], [0.66, -0.62], [0.55, -0.70], [0.51, -0.66], [0.47, -0.70], [0.36, -0.62], [0.42, -0.82]]), { c: '#e4ecf8', m: MAT.ti, h: { tube: [0.36, 0, 0.66, 0, 0.30, 0.66] }, seam: 0.014 });
  P.glowStroke(lineP([[0.40, -0.70], [0.51, -0.97], [0.62, -0.70]]), ACC, 0.020, 0.9);
  // cable drum behind it
  P.part(circP(0.51, 0.32, 0.135), { c: HULL.e, m: MAT.dark, h: 0.56, seam: 0.014 }); P.part(ringP(0.51, 0.32, 0.055, 0.115), { c: '#b98a4a', m: MAT.gold, h: 0.60 });
  for (const r of [0.070, 0.085, 0.100]) P.seam(circP(0.51, 0.32, r), 0.008, 0.8); P.part(circP(0.51, 0.32, 0.040), { c: '#d6dfec', m: MAT.ti, h: 0.68 });
  // hull: a cutter's bow, a little to port
  const hull = [[-0.02, -0.96], [0.06, -0.80], [0.12, -0.52], [0.16, -0.16], [0.17, 0.30], [0.14, 0.62], [0.08, 0.80], [-0.12, 0.80], [-0.18, 0.62], [-0.21, 0.30], [-0.20, -0.16], [-0.16, -0.52], [-0.10, -0.80]];
  P.part(smoothP(hull), { c: HULL.a, m: MAT.ti, h: { tube: [-0.21, 0, 0.17, 0, 0.26, 0.54] }, seam: 0.018 });
  P.part(polyP([[-0.02, -0.96], [0.055, -0.80], [-0.02, -0.70], [-0.095, -0.80]]), { c: ACC, m: MAT.paint });
  P.part(polyP([[-0.19, 0.00], [0.155, 0.14], [0.16, 0.24], [-0.20, 0.10]]), { c: ACC, m: MAT.paint });            // a slanted band across the back
  for (const y of [-0.62, 0.36, 0.58]) P.seam(lineP([[-0.18, y], [0.15, y]]), 0.014);
  canopy(P, -0.02, -0.34, 0.070, 0.17, 0.028);
  P.rivets([[-0.13, -0.10], [0.09, -0.10], [-0.14, 0.44], [0.10, 0.44]], 0.012, 0.012);
  runLight(P, -0.92, 0.70, ACC); runLight(P, 0.51, 0.62, '#ff5a3c');
  nozzle(P, -0.03, 0.86, 0.105, 2.0); nozzle(P, -0.32, 0.66, 0.060, 1.7);
}
// 6b) Weaver - spins a wake of light. A needle between two long tines, the spool turns in the fork. Rose livery
function drawWeaver(P) {
  const ACC = accOr('#ff5bb8'), PALE = '#ffd9ee';
  const tine = [[0.10, -0.30], [0.36, -0.12], [0.62, 0.22], [0.70, 0.58], [0.60, 0.98], [0.52, 0.94], [0.54, 0.60], [0.44, 0.32], [0.26, 0.14], [0.10, 0.12]];
  P.part(smoothP(tine), { c: HULL.b, m: MAT.gun, h: { lin: [0.10, -0.2, 0.66, 0.9, 0.40, 0.14] }, seam: 0.018 }); P.part(smoothP(mirX(tine)), { c: HULL.b, m: MAT.gun, h: { lin: [-0.10, -0.2, -0.66, 0.9, 0.40, 0.14] }, seam: 0.018 });
  const edge = [[0.12, -0.29], [0.36, -0.12], [0.62, 0.22], [0.70, 0.58], [0.66, 0.78], [0.64, 0.58], [0.56, 0.27], [0.32, -0.03], [0.12, -0.17]];
  P.part(smoothP(edge), { c: ACC, m: MAT.paint }); P.part(smoothP(mirX(edge)), { c: ACC, m: MAT.paint });
  P.seam(bothLine([[0.30, 0.04], [0.42, -0.04]]), 0.014); P.seam(bothLine([[0.50, 0.40], [0.67, 0.36]]), 0.014);
  // little blades ahead, like a shuttle
  P.part(bothP([[0.05, -0.58], [0.24, -0.40], [0.26, -0.28], [0.06, -0.34]]), { c: HULL.c, m: MAT.gun, h: { lin: [0.05, 0, 0.26, 0, 0.28, 0.08] }, seam: 0.012 });
  // the spool of light in the fork
  P.part(ringP(0, 0.50, 0.20, 0.33), { c: HULL.a, m: MAT.ti, h: { rad: [0, 0.50, 0.33, 0.46, 0.20] }, seam: 0.016 });
  P.part(circP(0, 0.50, 0.20), { c: '#1a0a16', m: MAT.dark, h: 0.18 }); P.recess(circP(0, 0.50, 0.19), 0.9);
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, c = Math.cos(a), n = Math.sin(a); P.seam(lineP([[c * 0.23, 0.50 + n * 0.23], [c * 0.31, 0.50 + n * 0.31]]), 0.016, 0.9); }
  P.glowStroke(circP(0, 0.50, 0.155), ACC, 0.050, 1); P.glowStroke(circP(0, 0.50, 0.095), PALE, 0.022, 0.9); P.hot(0, 0.50, 0.14, ACC, '#fff2fa', 0.9);
  // needle
  const fus = [[0, -1.0], [0.035, -0.84], [0.075, -0.56], [0.105, -0.22], [0.105, 0.06], [0.07, 0.24], [0, 0.30]];
  P.part(symP(fus), { c: HULL.a, m: MAT.ti, h: { tube: [-0.105, 0, 0.105, 0, 0.30, 0.58] }, seam: 0.018 });
  P.part(symP([[0, -1.0], [0.035, -0.84], [0.045, -0.78], [0, -0.78]]), { c: ACC, m: MAT.paint }); P.part(symP([[0, -0.06], [0.026, -0.02], [0.026, 0.22], [0, 0.26]]), { c: ACC, m: MAT.paint });
  for (const y of [-0.62, -0.08]) P.seam(lineP([[-0.10, y], [0.10, y]]), 0.014);
  canopy(P, 0, -0.36, 0.055, 0.16, 0.024);
  for (const sx of [-1, 1]) { P.glowStroke(lineP([[sx * 0.575, 0.78], [sx * 0.565, 0.95]]), ACC, 0.050, 1); P.hot(sx * 0.565, 0.93, 0.11, ACC, '#fff2fa', 1); }
}
// 6c) Shepherd - carrier: a flat deck with three open berths. Its drones do the fighting. Lime livery
function drawShepherd(P) {
  const ACC = accOr('#b8f04a');
  for (const sx of [-1, 1]) {                                                    // outriggers with the landing lights
    P.part(polyP([[sx * 0.46, -0.30], [sx * 0.78, -0.06], [sx * 0.88, 0.30], [sx * 0.80, 0.52], [sx * 0.46, 0.44]]), { c: HULL.c, m: MAT.gun, h: { lin: [sx * 0.46, 0, sx * 0.88, 0, 0.34, 0.12] }, seam: 0.018 });
    P.part(polyP([[sx * 0.78, -0.06], [sx * 0.88, 0.30], [sx * 0.80, 0.52], [sx * 0.75, 0.48], [sx * 0.81, 0.28], [sx * 0.72, -0.02]]), { c: ACC, m: MAT.paint });
    for (const [x, y] of [[0.70, 0.08], [0.72, 0.24], [0.69, 0.40]]) runLight(P, sx * x, y, ACC, 0.030);
  }
  const deck = [[0.16, -0.92], [0.34, -0.74], [0.50, -0.40], [0.56, 0.10], [0.52, 0.60], [0.36, 0.82]];
  P.part(symP(deck), { c: HULL.b, m: MAT.gun, h: { tube: [-0.56, 0, 0.56, 0, 0.30, 0.46] }, seam: 0.020 });
  P.part(symP([[0.10, -0.82], [0.26, -0.66], [0.40, -0.36], [0.45, 0.10], [0.42, 0.56], [0.28, 0.72]]), { c: HULL.a, m: MAT.ti, h: 0.50, seam: 0.016 });
  // berths: a dark well, a lit rim, a drone inside
  const berth = (x, y, r) => { P.part(circP(x, y, r), { c: '#141a20', m: MAT.dark, h: 0.24, seam: 0.018 }); P.recess(circP(x, y, r * 0.95), 0.9); P.glowStroke(circP(x, y, r * 0.90), ACC, 0.018, 0.85);
    P.part(polyP([[x, y - r * 0.68], [x + r * 0.58, y + r * 0.44], [x, y + r * 0.18], [x - r * 0.58, y + r * 0.44]]), { c: '#e6edd8', m: MAT.ivory, h: 0.52, seam: 0.012 }); P.hot(x, y + r * 0.02, r * 0.26, ACC, '#fbffe8', 1); };
  berth(0, -0.24, 0.185); berth(-0.225, 0.26, 0.185); berth(0.225, 0.26, 0.185);
  // chevrons that lead the drones out, a bridge with a long window
  for (const y of [-0.62, -0.54]) P.part(polyP([[0, y - 0.05], [0.11, y + 0.05], [0.11, y + 0.085], [0, y - 0.01], [-0.11, y + 0.085], [-0.11, y + 0.05]]), { c: ACC, m: MAT.paint });
  P.part(rrectP(-0.20, 0.54, 0.40, 0.11, 0.04), { c: HULL.e, m: MAT.dark, h: 0.60 }); P.part(rrectP(-0.165, 0.563, 0.33, 0.060, 0.025), { c: '#0a2430', m: MAT.lens, h: 0.64, e: lg(0, 0.56, 0, 0.63, [[0, '#0a3040'], [1, '#3ab8d8']]) });
  for (const x of [-0.36, 0.36]) P.seam(lineP([[x, -0.30], [x * 1.08, 0.02]]), 0.012);
  P.rivets([[-0.33, -0.20], [0.33, -0.20], [-0.40, 0.48], [0.40, 0.48], [-0.12, 0.02], [0.12, 0.02]], 0.014, 0.014);
  for (const [x, r] of [[-0.34, 0.060], [-0.12, 0.075], [0.12, 0.075], [0.34, 0.060]]) nozzle(P, x, 0.86, r, 1.8);
}
function drawDrone(P) {                                                          // the Shepherd's drone: an ivory dart
  const ACC = accOr('#b8f04a');
  P.part(symP([[0, -0.92], [0.30, -0.10], [0.86, 0.62], [0.52, 0.66], [0.20, 0.44], [0, 0.52]]), { c: '#e6edd8', m: MAT.ivory, h: { tube: [-0.86, 0, 0.86, 0, 0.10, 0.62] }, seam: 0.03 });
  P.part(bothP([[0.30, -0.10], [0.86, 0.62], [0.70, 0.64], [0.24, 0.10]]), { c: ACC, m: MAT.paint });
  P.part(circP(0, 0.02, 0.17), { c: '#12200a', m: MAT.lens, h: 0.62, e: ACC }); P.hot(0, 0.02, 0.24, ACC, '#fbffe8', 1); P.hot(0, 0.56, 0.18, NOVA.amber, NOVA.core, 1);
}
