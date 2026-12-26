// Bakes the ship drafts with the game's own light and saves them as PNG:  node docs/drafts/render-ships.js [folder]   (default: the system's temporary folder)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'); const G = path.join(__dirname, '..', '..') + '/', OUT = path.resolve(process.argv[2] || path.join(require('os').tmpdir(), 'nova-ships'));
fs.mkdirSync(OUT, { recursive: true });
(async () => { const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('page error', e.message)); await p.goto('about:blank');
  let s = fs.readFileSync(G + 'sprites.js', 'utf8'); const at = s.indexOf('const DEFS = {'); if (at < 0) throw Error('no DEFS');
  s = s.slice(0, at) + fs.readFileSync(path.join(__dirname, 'ship-hulls.js'), 'utf8') + "\nconst DEFS = {\n  x_corsair: Object.assign(ship(drawCorsair, []), { S: 512 }), x_weaver: Object.assign(ship(drawWeaver, []), { S: 512 }), x_shepherd: Object.assign(ship(drawShepherd, []), { S: 512 }), x_drone: Object.assign(ship(drawDrone, []), { S: 160 }),\n  x_v: Object.assign(ship(drawVanguard, []), { S: 512 })," + s.slice(at + 14);
  await p.addScriptTag({ content: s });
  for (const k of ['x_corsair', 'x_weaver', 'x_shepherd', 'x_drone', 'x_v']) { const u = await p.evaluate(k => { const c = Sprites._cache[k]; return c ? c.toDataURL('image/png') : ''; }, k); if (!u) throw Error('no picture of ' + k); fs.writeFileSync(path.join(OUT, k.slice(2) + '.png'), Buffer.from(u.split(',')[1], 'base64')); }
  console.log('5 pictures in ' + OUT);
  await b.close(); })().catch(e => { console.error(e); process.exit(1); });
