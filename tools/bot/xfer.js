#!/usr/bin/env node
// Transfer-code harness (Phase 4 spec docs/phase4-breadth-and-cadence.md 4.1.8, 4.1.11, 4.1.12; Part A2). Fresh pages over
// file://, each on its own localStorage. "A boot" is a fresh page on exactly the storage the step before left (as saves.js: a
// file:// page.reload can come back to an empty localStorage in headless Chromium), so imports here run with the test handle
// { reload:false } and the harness boots the storage itself; the ui group alone clicks through the sheet with real reloads.
//   round   every saves.js fixture as stored (2.1 saves) and as booted (the device's own export with run history), and a
//           synthetic 20-hour save: encode → decode → deep-equal. A codec written again here from the spec reads the game's
//           codes, and the game reads its codes.
//   mutate  1,000 single-character mutations and 200 truncations of the 20-hour code, each imported for real: E2 / E4 / E5
//           only, none imports, storage untouched; E1-E5 for crafted codes; E6 when a storage write throws (nothing written)
//   cross   7 × 7: each fixture's code imported into a device holding each fixture; the boot after it equals booting that
//           fixture in place (coins exact: the 2.2 credit once for the 2.1 fixtures), plus the device's own entitlements
//   self    E7 for a self-import, the "older" line
//   hostile codes that hold markup or prototype keys are refused (E5) and write nothing; texts a real save holds pass; and a save
//           with markup in every place the game prints stored text runs no script (the second line of defence)
//   boot    __failAt:'boot': the imported save never finishes a boot; the next boot puts the bundle back byte-for-byte, E8
//   undo    Undo puts the device back byte-for-byte; the bundle is used up, so the sheet offers no second Undo
//   keep    purchases, restores, refunds and settings changed between an import and its Undo stay; the progress goes back
//   ent     the entitlement union under the simulated store and under a stub provider (id 'stub'): transferred purchases count
//           there only after that store's Restore confirms them; grandfathered entries count everywhere
//   consent the consent record is device-local (4.2.1): no code holds it, an import keeps this device's answer whatever the code
//           says, and Undo puts the progress back without bringing back an older answer
//   ui      the sheet: the Settings row, Copy code, Save as file, Open a file, Paste → Check code → summary (in view at 640×360) →
//           Replace my progress → reload → "Transfer complete", then Undo through the sheet (real reloads; --file
//           nova-survivor.html checks the single-file build); from a paused run it says that the run ends; no Save as file in the app
// Fails on any console / page error and on any network request.
//   node tools/bot/xfer.js [--root DIR] [--file index.html] [--only round,mutate,hostile,cross,self,boot,undo,keep,ent,consent,ui]
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const zlib = require('zlib');
const SV = require('./saves.js');                  // the fixtures and their expected coins after the 2.2 migration (EXP35)
const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const file = args.file || 'index.html';
const only = args.only ? String(args.only).split(',') : null;
const KEY = SV.KEY, KEY_V1 = SV.KEY_V1, RL = 'nova_runlog_v1', BUNDLE = 'nova_xfer_backup_v1', STATE = 'nova_xfer_state';
const BK35 = 'nova_survivor_save_pre35_backup', BK23 = 'nova_survivor_save_pre23_backup', DEVICE = [KEY, RL, BK35, BK23];
const GV = /GAME_VERSION = '([\d.]+)'/.exec(fs.readFileSync(path.join(root, 'game.js'), 'utf8'))[1], NEWER = GV.replace(/\d+$/, (n) => +n + 1);   // the build under test, and the next one
const SHIPS = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'];
const ERR = {   // 4.1.8, exact
  E1: "That isn't a NOVA transfer code.", E2: 'The code is incomplete. Copy the whole code and try again.',
  E3: (gv) => 'This code is from a newer version of NOVA (v' + gv + '). Update the game, then import it.',
  E4: 'The code is damaged (checksum mismatch). Copy it again from the other device.', E5: "The code can't be read.",
  E6: "This device's storage is full. Free some space, then try again.", E7: 'This code holds the same progress as this device.',
  E8: "The imported progress couldn't start, so your previous progress was restored.",
};
const TXT = {
  done: 'Transfer complete. Welcome back, pilot.', undone: 'Previous progress restored.',
  confirm: "This replaces all progress on this device with the code's. A backup is kept, and Undo last import restores it.",
  older: "This code is older than this device's progress. Importing it rolls back to that point.",
  copied: (n) => 'Transfer code copied (' + n.toLocaleString('en-US') + ' characters).', select: 'Select the code below to copy it',
  filed: (name) => 'Transfer code saved as ' + name,
  undoAsk: (d) => 'Restore the progress this device had before the import on ' + d + '? Progress made since then is lost.',
  run: 'The run in progress ends and is not saved.',
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const canon = (v) => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
const raw = (o) => { const r = {}; for (const k in o) r[k] = typeof o[k] === 'string' ? o[k] : JSON.stringify(o[k]); return r; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateOf = (ms) => { const d = new Date(ms); return MON[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); };

// ---- the format, written again here from 4.1.8: LZW over the UTF-8 bytes (a code's width is that of the largest code the
// dictionary could hold at that point, at least 9 bits, at most 16; 65,536 entries at most), MSB-first bits, zero padding,
// base64url without padding, CRC-32 (IEEE, zlib) of 'NVT1|<rawLen>|<data>'
function lzw(bytes) {
  const dict = new Map(); for (let i = 0; i < 256; i++) dict.set(String.fromCharCode(i), i);
  let size = 256, w = '', bits = '';
  const emit = (c) => { bits += c.toString(2).padStart(Math.max(9, (size - 1).toString(2).length), '0'); };
  for (const b of bytes) {
    const wc = w + String.fromCharCode(b);
    if (dict.has(wc)) { w = wc; continue; }
    emit(dict.get(w)); if (size < 65536) dict.set(wc, size++); w = String.fromCharCode(b);
  }
  if (w) emit(dict.get(w));
  while (bits.length % 8) bits += '0';
  const out = Buffer.alloc(bits.length / 8); for (let i = 0; i < out.length; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return out;
}
function unlzw(bytes) {
  let bits = ''; for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  const dict = []; for (let i = 0; i < 256; i++) dict.push([i]);
  const out = []; let pos = 0, prev = null;
  for (;;) {
    const width = Math.max(9, Math.min(dict.length, 65535).toString(2).length);
    if (bits.length - pos < width) break;
    const code = parseInt(bits.slice(pos, pos + width), 2); pos += width;
    const entry = code < dict.length ? dict[code] : code === dict.length && prev ? prev.concat([prev[0]]) : null;
    if (!entry || (!prev && code > 255)) throw new Error('bad code ' + code);
    for (const x of entry) out.push(x);
    if (prev && dict.length < 65536) dict.push(prev.concat([entry[0]]));
    prev = entry;
  }
  return Buffer.from(out);
}
const crcOf = (text) => (zlib.crc32(Buffer.from(text, 'utf8')) >>> 0).toString(16).padStart(8, '0');
function encode(payload, o) {                      // o: { rawLen, crc } overrides craft broken codes
  o = o || {};
  const json = typeof payload === 'string' ? payload : JSON.stringify(payload), rawBuf = Buffer.from(json, 'utf8');
  const data = lzw(rawBuf).toString('base64url'), n = o.rawLen != null ? o.rawLen : rawBuf.length;
  return 'NVT1.' + n + '.' + data + '.' + (o.crc || crcOf('NVT1|' + n + '|' + data));
}
function decode(code) {                            // → the payload object (throws on anything malformed)
  const f = code.split('.');
  if (f.length !== 4 || f[0] !== 'NVT1' || !/^[0-9a-f]{8}$/.test(f[3])) throw new Error('fields');
  if (crcOf('NVT1|' + f[1] + '|' + f[2]) !== f[3]) throw new Error('crc');
  const bytes = unlzw(Buffer.from(f[2], 'base64url'));
  if (bytes.length !== +f[1]) throw new Error('rawLen ' + bytes.length + ' != ' + f[1]);
  return JSON.parse(bytes.toString('utf8'));
}
const strip = (s) => { const o = JSON.parse(JSON.stringify(s)); for (const k of ['settings', 'muted', 'consent']) delete o[k]; if (o.p4 && typeof o.p4 === 'object') delete o.p4.dev; return o; };
const payloadOf = (sv, runs, at) => ({ k: 'nova-xfer', v: 1, gv: GV, at: at || Date.UTC(2026, 11, 20, 12), sid: null, save: strip(sv), runs: runs || [] });

// ---- pages: a fresh context seeded once per tab (window.name), toasts recorded from the start (window.__T), an optional
// __failAt, an optional provider loaded before game.js (stub)
async function open(browser, store, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: o.w || 430, height: o.h || 880 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage(), P = { ctx, page, errors: [], net: [] };
  page.on('pageerror', e => P.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') P.errors.push('console: ' + m.text()); });
  page.on('request', r => { if (!/^(file|data|blob|about):/i.test(r.url())) P.net.push(r.url()); });
  await page.addInitScript(([st, stub, failAt]) => {
    try { if (window.name !== 'xf') { window.name = 'xf'; localStorage.clear(); for (const k in st) localStorage.setItem(k, st[k]); } } catch (_) {}
    window.__T = [];
    new MutationObserver(rs => { for (const r of rs) if (r.target && r.target.id === 'toast' && r.addedNodes.length) window.__T.push(r.target.textContent.replace(/\s+/g, ' ').trim()); })
      .observe(document, { childList: true, subtree: true });
    if (failAt) window.NOVA = { p4: { __failAt: failAt } };
    if (stub) new Function(stub)();
  }, [raw(store || {}), o.stub || null, o.failAt || null]);
  await page.goto('file://' + path.join(root, file));
  const up = await page.waitForFunction(() => !!(window.NOVA && NOVA.p4 && NOVA.save && NOVA.p35 && typeof NOVA.p4.xferImport === 'function'), null, { timeout: 20000 }).then(() => true, () => false);
  if (!up) { await ctx.close(); throw new Error('the game did not come up in 20 s' + (P.errors.length ? ': ' + P.errors.join(' | ') : '')); }
  await page.waitForTimeout(o.wait || 2700);       // the splash, the 2.2 notice (1.5 s) and the login popup (1.8 s) are up
  await dailyUp(page);
  await closeOverlays(page);
  return P;
}
// The login popup waits while another notice is up and tries again a second later: close what is in its way until it has come.
async function dailyUp(page) {
  for (let i = 0; i < 60; i++) {
    const done = await page.evaluate(() => { const d = document.getElementById('daily'); if (!d || !d.classList.contains('hidden') || NOVA.G.state !== 'menu' || NOVA.loginDayIndex() === null) return true;
      document.querySelectorAll('.screen.overlay:not(.hidden) [data-close]').forEach(b => { if (b.dataset.close !== 'premiumshop') b.click(); }); return false; });
    if (done) return; await page.waitForTimeout(100);
  }
}
async function closeOverlays(page) {
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close); if (el && !el.classList.contains('hidden')) b.click(); }));
    await page.waitForTimeout(120);
  }
}
const DUMP = () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; };
const dump = (page) => page.evaluate(DUMP);
const SNAP = () => ({ save: JSON.parse(JSON.stringify(NOVA.save)), check: NOVA.p4.check(), p35: NOVA.p35.check(), T: window.__T.slice(), state: NOVA.p4.xferState(),
  stored: (() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; })() });
const snap = (P) => P.page.evaluate(SNAP);
function finish(P, fails, tag) {
  for (const e of P.errors) fails.push(tag + ': ' + e);
  for (const u of P.net) fails.push(tag + ': network request ' + u);
  return P.ctx.close();
}
async function pool(tasks, n) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < tasks.length) { const k = i++; out[k] = await tasks[k](); } }));
  return out;
}
function report(name, fails, note) { console.log(`${fails.length ? 'FAIL' : 'PASS'} ${name}${note ? ' (' + note + ')' : ''}${fails.length ? '\n  ' + fails.slice(0, 16).join('\n  ') : ''}`); return fails.length ? 1 : 0; }
const fxStore = (fx) => raw(fx.store);
const fxSave = (fx) => fx.store[KEY] || fx.store[KEY_V1] || null;
// the import, with the device's storage just before it, in one task (the test handle skips the reload)
const IMPORT = ([code, put]) => {
  if (put) { localStorage.clear(); for (const k in put) localStorage.setItem(k, put[k]); }
  const d = () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; };
  const pre = d(), r = NOVA.p4.xferImport(code, { reload: false });
  return { r, pre, post: d() };
};

// ---- a synthetic 20-hour save: the veteran fixture after 20 h of play (400 unlock-log entries, 20 battle-log rows, every
// ship's mastery history), and 30 run-log records
function longSave(base) {
  const s = JSON.parse(JSON.stringify(base));
  s.playSec = 72000; s.coins = 1234567;
  const kinds = ['module', 'card', 'mutator', 'paint', 'variant', 'ship', 'ability', 'look'];
  s.unlockLog = Array.from({ length: 400 }, (_, i) => [180 * i, kinds[i % kinds.length], kinds[i % kinds.length] + '_' + (i % 37), i % 3 ? 'feat' : 'shop']);
  s.battleLog = Array.from({ length: 20 }, (_, i) => ({ wave: 20 + i, time: 600 + 13 * i, kills: 2000 + 97 * i, coins: 7000 + 311 * i, premium: false, skipped: i % 4 === 0,
    ship: SHIPS[i % 5], cy: 1, out: i % 3 ? 'extracted' : 'died', cleared: i % 2, rung: i % 6, mut: i % 5 ? null : 'glass' }));
  s.mastery = { evolved: ['blaster', 'spread', 'orbit', 'missile', 'nova', 'laser'], claimed: { evo1: 1, evo2: 1 },
    shipKills: {}, shipRuns: {}, shipBestTime: {}, shipBestLevel: {} };
  SHIPS.forEach((k, i) => { s.mastery.shipKills[k] = 90000 + i; s.mastery.shipRuns[k] = 80 + i; s.mastery.shipBestTime[k] = 1500 + i; s.mastery.shipBestLevel[k] = 60 + i; });
  s.lifeStats = Object.assign({}, s.lifeStats, { totalXp: 9876543, wavesPlayed: 16000 });
  return s;
}
function longRuns() {
  return Array.from({ length: 30 }, (_, i) => ({ v: 4, sw: 1, ew: 20 + (i % 21), wp: 20 + (i % 21), dur: 700 + i, wall: 720 + i, ship: SHIPS[i % 5], out: i % 3 ? 'extracted' : 'died',
    ch: { b: i % 4, l: 1, s: 0, rc: 2, rcoin: 1, coinsSpent: 300 }, cache: [[10, 'S', ['lens', 'feed'], 0, 101], [15, 'P', ['glass'], 0, 202]],
    lu: Array.from({ length: 30 }, (_, j) => [j + 2, 4, j % 4, 0, 20 * j, 'S']), kill: { blaster: 1200 + i, spread: 900 }, dmg: { blaster: 340000, spread: 210000 }, play: 72000 - 600 * (30 - i) }));
}

// ---- round: encode → decode → deep-equal
async function round(browser) {
  const fails = [], f = (m) => fails.push(m); let note = '';
  const P = await open(browser, {});
  // (a) every fixture as stored: the game encodes it (the test handle src), the spec codec here decodes it; the game decodes it too
  for (const fx of SV.FIXTURES) {
    const sv = fxSave(fx); if (!sv) continue;
    const runs = fx.store[RL] || [];
    const r = await P.page.evaluate(([s, rs]) => { const c = NOVA.p4.xferEncode(true, { save: s, runs: rs }), d = NOVA.p4.xferDecode(c); return { c, d }; }, [sv, runs]);
    let mine = null; try { mine = decode(r.c); } catch (e) { f(fx.name + ' (stored): the spec codec cannot read the game\'s code: ' + e.message); }
    if (!/^NVT1\.\d+\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/.test(r.c)) f(fx.name + ': code shape ' + r.c.slice(0, 40));
    if (!r.d.ok || canon(r.d.payload.save) !== canon(strip(sv)) || canon(r.d.payload.runs) !== canon(runs)) f(fx.name + ' (stored): the game\'s decode differs');
    if (mine && (canon(mine.save) !== canon(strip(sv)) || mine.k !== 'nova-xfer' || mine.v !== 1 || mine.gv !== GV)) f(fx.name + ' (stored): payload ' + JSON.stringify(mine).slice(0, 120));
    // and the other way: a code from the spec codec, read by the game
    const c2 = encode(payloadOf(sv, runs)), d2 = await P.page.evaluate((c) => NOVA.p4.xferDecode(c), c2);
    if (!d2.ok || canon(d2.payload.save) !== canon(strip(sv)) || canon(d2.payload.runs) !== canon(runs)) f(fx.name + ': the game cannot read the spec codec\'s code: ' + JSON.stringify(d2).slice(0, 160));
  }
  await finish(P, fails, 'round');
  // (b) every fixture as booted: the device's own export with run history (2.3 saves)
  const booted = await pool(SV.FIXTURES.map(fx => async () => {
    const B = await open(browser, fxStore(fx)), r = await B.page.evaluate(() => {
      const c = NOVA.p4.xferEncode(true), d = NOVA.p4.xferDecode(c), s = JSON.parse(JSON.stringify(NOVA.save));
      return { c, d, s, runs: JSON.parse(localStorage.getItem('nova_runlog_v1') || '[]').slice(-30) };
    });
    await finish(B, fails, fx.name + ' (booted)');
    return Object.assign({ name: fx.name }, r);
  }), 3);
  for (const b of booted) {
    if (!b.d.ok || canon(b.d.payload.save) !== canon(strip(b.s)) || canon(b.d.payload.runs) !== canon(b.runs)) f(b.name + ' (booted): decode differs');
    if (b.d.ok && (('settings' in b.d.payload.save) || ('muted' in b.d.payload.save) || (b.d.payload.save.p4 && 'dev' in b.d.payload.save.p4))) f(b.name + ': a device-local key travels');
    if (b.d.ok && (b.d.payload.sid !== b.s.sid || b.d.payload.gv !== GV)) f(b.name + ': sid / gv ' + b.d.payload.sid + ' ' + b.d.payload.gv);
    try { const m = decode(b.c); if (canon(m.save) !== canon(strip(b.s))) f(b.name + ' (booted): the spec codec reads another save'); } catch (e) { f(b.name + ' (booted): spec codec: ' + e.message); }
  }
  // (c) the synthetic 20-hour save
  const vet = booted.find(b => b.name === 'veteran');
  if (vet) {
    const L = longSave(vet.s), R = longRuns(), Q = await open(browser, {});
    const r = await Q.page.evaluate(([s, rs]) => { const c = NOVA.p4.xferEncode(false, { save: s }), cr = NOVA.p4.xferEncode(true, { save: s, runs: rs });
      return { c, cr, d: NOVA.p4.xferDecode(c), dr: NOVA.p4.xferDecode(cr) }; }, [L, R]);
    if (!r.d.ok || canon(r.d.payload.save) !== canon(strip(L))) f('20-hour save: decode differs');
    if (!r.dr.ok || canon(r.dr.payload.runs) !== canon(R)) f('20-hour save with run history: decode differs');
    const rawLen = +r.c.split('.')[1];
    note = `20-hour save ${rawLen.toLocaleString('en-US')} B JSON → ${r.c.length.toLocaleString('en-US')} chars; with 30 runs ${r.cr.length.toLocaleString('en-US')} chars; ` +
      `new save ${(+booted.find(b => b.name === 'fresh').c.split('.')[1]).toLocaleString('en-US')} B → ${booted.find(b => b.name === 'fresh').c.length.toLocaleString('en-US')} chars`;
    await finish(Q, fails, '20-hour');
  }
  return report('round trips (7 fixtures stored + booted, 20-hour save)', fails, note);
}

// ---- mutate: 1,000 mutations + 200 truncations imported for real; crafted codes; E6
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
async function mutate(browser) {
  const fails = [], f = (m) => fails.push(m);
  const vet = SV.FIXTURES.find(x => x.name === 'veteran');
  const P = await open(browser, fxStore(vet));
  const base = await P.page.evaluate(() => JSON.parse(JSON.stringify(NOVA.save)));
  const code = encode(payloadOf(longSave(base), longRuns()));   // the 20-hour code (the spec codec; the round group checks both ways)
  const ok0 = await P.page.evaluate((c) => NOVA.p4.xferImport(c, { dry: true }), code);
  if (!ok0.ok) f('the 20-hour code itself does not check: ' + JSON.stringify(ok0));
  const R = rng(2312), ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.=+/é ', codes = [];
  for (let i = 0; i < 1000; i++) {                 // one character replaced, after the NVT1. prefix (a damaged prefix is E1)
    const p = 5 + Math.floor(R() * (code.length - 5)); let c;
    do c = ABC[Math.floor(R() * ABC.length)]; while (c === code[p]);
    codes.push(code.slice(0, p) + c + code.slice(p + 1));
  }
  const lens = new Set(); while (lens.size < 200) lens.add(5 + Math.floor(R() * (code.length - 5)));   // cut anywhere after "NVT1"
  for (const n of lens) codes.push(code.slice(0, n));
  const res = await P.page.evaluate((list) => {
    const d = () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; };
    const before = JSON.stringify(d()), out = { hist: {}, imported: 0, bad: [] };
    list.forEach((c, i) => { const r = NOVA.p4.xferImport(c, { reload: false }); out.hist[r.err || 'ok'] = (out.hist[r.err || 'ok'] || 0) + 1;
      if (r.ok) out.imported++; if (r.ok || ['E2', 'E4', 'E5'].indexOf(r.err) < 0) out.bad.push(i + ':' + (r.err || 'ok')); });
    out.same = JSON.stringify(d()) === before;
    return out;
  }, codes);
  if (res.imported) f(res.imported + ' corrupted codes imported');
  if (res.bad.length) f('answers outside E2 / E4 / E5: ' + res.bad.slice(0, 8).join(', '));
  if (!res.same) f('the storage changed during the 1,200 rejected imports');
  // crafted codes: each error and its exact text (an independent encoder makes them)
  const s0 = strip(base), good = { k: 'nova-xfer', v: 1, gv: GV, at: Date.now(), sid: null, save: s0 };
  const C = [
    ['E1', 'hello', ERR.E1], ['E1', 'nvt1.12.abc.00000000', ERR.E1], ['E1', '', ERR.E1],
    ['E2', code.split('.').slice(0, 3).join('.'), ERR.E2], ['E2', code + '.extra', ERR.E2], ['E2', code.slice(0, -3), ERR.E2],
    ['E2', encode(good, { rawLen: Buffer.byteLength(JSON.stringify(good)) + 7 }), ERR.E2],
    ['E4', code.slice(0, -8) + (code.slice(-8) === '00000000' ? '00000001' : '00000000'), ERR.E4],
    ['E5', 'NVT1.' + 'A'.repeat(200001), ERR.E5], ['E5', encode(good, { rawLen: 1000001 }), ERR.E5], ['E5', encode(good, { rawLen: 'x1' }), ERR.E5],
    ['E5', encode('{not json'), ERR.E5], ['E5', encode(Object.assign({}, good, { k: 'other' })), ERR.E5], ['E5', encode(Object.assign({}, good, { save: [1, 2] })), ERR.E5],
    ['E5', encode(Object.assign({}, good, { save: 'x' })), ERR.E5], ['E5', encode(Object.assign({}, good, { gv: 2.3 })), ERR.E5],
    ['E3', encode(Object.assign({}, good, { gv: NEWER })), ERR.E3(NEWER)], ['E3', encode(Object.assign({}, good, { v: 2 })), ERR.E3(GV)],
    ['E3', encode(Object.assign({}, good, { gv: '10.0' })), ERR.E3('10.0')],
  ];
  const cr = await P.page.evaluate((list) => list.map(([e, c]) => { const a = NOVA.p4.xferImport(c, { dry: true }), b = NOVA.p4.xferDecode(c); return { a, b }; }), C);
  cr.forEach((x, i) => { const [e, , t] = C[i];
    if (x.a.ok || x.a.err !== e || x.a.text !== t) f(`crafted ${e} #${i}: ${JSON.stringify(x.a).slice(0, 140)}`);
    if (x.b.ok !== x.a.ok || x.b.err !== x.a.err) f(`crafted ${e} #${i}: xferDecode ${JSON.stringify(x.b).slice(0, 100)}`); });
  // white space and line breaks (chat apps wrap long codes) do not matter; an older build's gv imports
  const wrapped = encode(Object.assign({}, good, { gv: '2.3', save: Object.assign({}, s0, { coins: s0.coins + 1 }) })).replace(/(.{60})/g, '$1\n  ');
  const w = await P.page.evaluate((c) => NOVA.p4.xferImport(c, { dry: true }), wrapped);
  if (!w.ok) f('a wrapped code from an older version does not check: ' + JSON.stringify(w));
  // E6: a storage write throws → nothing written (the bundle first; then the save after the bundle: everything goes back)
  const e6 = await P.page.evaluate(([c]) => {
    const d = () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; };
    const set = Storage.prototype.setItem, out = [];
    for (const k of ['nova_xfer_backup_v1', 'nova_survivor_save_v2', 'nova_runlog_v1', 'nova_xfer_state']) {
      const before = JSON.stringify(d());
      Storage.prototype.setItem = function (key, v) { if (key === k) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, key, v); };
      let r; try { r = NOVA.p4.xferImport(c, { reload: false }); } finally { Storage.prototype.setItem = set; }
      out.push({ k, r, same: JSON.stringify(d()) === before });
    }
    return out;
  }, [code]);
  for (const x of e6) if (x.r.ok || x.r.err !== 'E6' || x.r.text !== ERR.E6 || !x.same) f('E6 when writing ' + x.k + ': ' + JSON.stringify(x.r) + (x.same ? '' : ' (storage changed)'));
  await finish(P, fails, 'mutate');
  return report('corrupted codes never import (1,000 mutations + 200 truncations; crafted E1-E6)', fails, 'answers ' + JSON.stringify(res.hist) + `, code ${code.length.toLocaleString('en-US')} chars`);
}

// ---- cross: 7 × 7
const VOLATILE = ['settings', 'muted', 'consent', 'sid', 'daily', 'login', 'ent', 'adFree', 'supporter'];
function norm(s) {                                 // the save without device-local, random and boot-time fields, and without what the
  const o = JSON.parse(JSON.stringify(s));         // device's own entitlements add (they are checked on their own)
  for (const k of VOLATILE) delete o[k];
  if (o.p2w) delete o.p2w.coinDoubler;
  if (o.p4) { delete o.p4.dev; delete o.p4.bk; }
  if (o.p35) { delete o.p35.ad; delete o.p35.bk; if (o.p35.notice) delete o.p35.notice.shown; }
  if (o.guide) delete o.guide.n40;                 // snap() presses "Got it" on the note that is up: that of 2.2 on the first start, "New in 4.0" on the second, "New in 4.0.2" on the third
  if (o.p35 && o.p35.n42) delete o.p35.n42.shown;
  const sup = (id) => typeof id === 'string' && /\.sup$/.test(id);
  if (o.unlocks && Array.isArray(o.unlocks.paint)) o.unlocks.paint = o.unlocks.paint.filter(id => !sup(id));
  if (Array.isArray(o.unlockLog)) o.unlockLog = o.unlockLog.filter(e => !(Array.isArray(e) && sup(e[2])));
  if (o.paintSel) for (const k in o.paintSel) if (sup(o.paintSel[k])) o.paintSel[k] = k + '.base';
  return o;
}
async function cross(browser) {
  const fails = [], f = (m) => fails.push(m);
  // in place: boot 1 (the reference), boot 2 (the device's steady storage)
  const inPlace = await pool(SV.FIXTURES.map(fx => async () => {
    const A = await open(browser, fxStore(fx)), s1 = await snap(A);
    await finish(A, fails, fx.name + ' in place');
    let code = null;
    if (fx.name === 'fresh') {                     // a new save has no stored form: the code is another new device's export (a copy of
      const N = await open(browser, {});           // this device itself is E7, the self group)
      code = await N.page.evaluate(() => NOVA.p4.xferEncode(true)); await finish(N, fails, 'another new device');
    }
    const B = await open(browser, s1.stored), s2 = await snap(B);
    await finish(B, fails, fx.name + ' in place, boot 2');
    return { fx, ref: s1.save, dev: s2.stored, devSave: s2.save, code };
  }), 3);
  const by = {}; for (const x of inPlace) by[x.fx.name] = x;
  const codes = {};
  for (const x of inPlace) codes[x.fx.name] = x.code || encode(payloadOf(fxSave(x.fx), x.fx.store[RL] || []));
  // the imports: one page per device, the device's storage put back before each
  const imports = {};
  await pool(inPlace.map(D => async () => {
    const P = await open(browser, D.dev);
    for (const F of inPlace) {
      const r = await P.page.evaluate(IMPORT, [codes[F.fx.name], D.dev]);
      if (!r.r.ok) f(`${F.fx.name} → ${D.fx.name}: import refused ${JSON.stringify(r.r).slice(0, 120)}`);
      for (const k of DEVICE) if (r.pre[k] !== D.dev[k]) f(`${F.fx.name} → ${D.fx.name}: harness: ${k} not put back`);
      const B = r.post[BUNDLE] ? JSON.parse(r.post[BUNDLE]) : null;
      if (!B || B.save !== D.dev[KEY] || B.runlog !== (D.dev[RL] == null ? null : D.dev[RL]) || B.pre35 !== (D.dev[BK35] == null ? null : D.dev[BK35]) || B.pre23 !== (D.dev[BK23] == null ? null : D.dev[BK23]))
        f(`${F.fx.name} → ${D.fx.name}: the bundle is not the device as it was`);
      imports[D.fx.name + '|' + F.fx.name] = r.post;
    }
    await finish(P, fails, D.fx.name + ' imports');
  }), 3);
  // the boot after each import
  const pairs = [];
  for (const D of inPlace) for (const F of inPlace) pairs.push([D, F]);
  let n2 = 0;
  await pool(pairs.map(([D, F]) => async () => {
    const tag = `${F.fx.name} → ${D.fx.name}`, ff = (m) => f(tag + ': ' + m);
    const P = await open(browser, imports[D.fx.name + '|' + F.fx.name]), s = await snap(P);
    await finish(P, fails, tag);
    const exp = SV.EXP35[F.fx.name], ref = F.ref, dv = D.devSave;
    if (s.save.coins !== exp.coins || s.save.coins !== ref.coins) ff(`coins ${s.save.coins}, in place ${ref.coins}, want ${exp.coins}`);
    if (canon(norm(s.save)) !== canon(norm(ref))) {
      const a = norm(s.save), b = norm(ref), keys = Object.keys(Object.assign({}, a, b)).filter(k => canon(a[k]) !== canon(b[k]));
      ff('differs from booting it in place: ' + keys.join(', ') + ' ' + keys.slice(0, 2).map(k => canon(a[k]).slice(0, 80) + ' vs ' + canon(b[k]).slice(0, 80)).join(' | '));
    }
    // entitlements: the device's ledger stays; the code's grandfathered purchases join (the 2.3 migration of a 2.1 save); ffBase travels
    const E = s.save.ent, Ed = dv.ent, Er = ref.ent, ids = Object.keys(E.tx).sort(), want = [...new Set(Object.keys(Ed.tx).concat(Object.keys(Er.tx)))].sort();
    if (!eq(ids, want)) ff('ledger ' + JSON.stringify(ids) + ' want ' + JSON.stringify(want));
    for (const id in Ed.tx) if (E.tx[id] && (E.tx[id].how !== Ed.tx[id].how || E.tx[id].prov !== Ed.tx[id].prov)) ff('the device\'s entry ' + id + ' changed');
    const own = {}; for (const k of ['adFree', 'supporter', 'ff', 'x2']) own[k] = (Ed.own[k] || Er.own[k]) ? 1 : 0;
    if (!eq(E.own, own)) ff('own ' + JSON.stringify(E.own) + ' want ' + JSON.stringify(own));
    if (E.ffBase !== Er.ffBase) ff('ffBase ' + E.ffBase + ' want the code\'s ' + Er.ffBase);
    const supP = ((s.save.unlocks || {}).paint || []).filter(id => /\.sup$/.test(id)).length;
    if (supP !== (own.supporter ? SHIPS.length : 0)) ff('Starlight paints ' + supP);
    if (!s.check.ok) ff('NOVA.p4.check: ' + s.check.problems.join('; '));
    if (!s.p35.ok) ff('NOVA.p35.check: ' + s.p35.problems.join('; '));
    // device-local keys stay; the transfer record; the state and the toast
    if (canon(s.save.settings) !== canon(dv.settings) || s.save.muted !== dv.muted) ff('settings / muted are not the device\'s');
    const im = ((s.save.p4 || {}).dev || {}).imports || [];
    if (!im.length || im[im.length - 1].gv !== GV) ff('p4.dev.imports ' + JSON.stringify(im));
    if (!s.state || s.state.st !== 'ok') ff('state ' + JSON.stringify(s.state));
    if (s.T.filter(t => t === TXT.done).length !== 1) ff('toasts ' + JSON.stringify(s.T));
    if (canon(JSON.parse(s.stored[RL] || '[]')) !== canon(F.fx.store[RL] || [])) ff('run log');   // the code's run history replaces the device's
    if (F.fx.name !== 'fresh' && (s.stored[BK35] == null || s.stored[BK23] == null)) ff('the import boot wrote no 2.2 / 2.3 backup');
    // the boot after that changes nothing (the 2.2 credit is paid once): every fixture into the new device, and each into itself
    if (D.fx.name === 'fresh' || D === F) {
      n2++;
      const Q = await open(browser, s.stored), s2 = await snap(Q);
      await finish(Q, fails, tag + ' boot 2');
      if (s2.save.coins !== s.save.coins || canon(norm(s2.save)) !== canon(norm(s.save)) || !eq(s2.save.ent.own, s.save.ent.own)) { const a = norm(s.save), b = norm(s2.save); ff('boot 2 changed the save (coins ' + s2.save.coins + '): ' + Object.keys(Object.assign({}, a, b)).filter(k => canon(a[k]) !== canon(b[k])).map(k => k + ' ' + canon(a[k]).slice(0, 90) + ' → ' + canon(b[k]).slice(0, 90)).slice(0, 3).join(' | ')); }
      if (s2.T.indexOf(TXT.done) >= 0) ff('boot 2 toasts "Transfer complete" again');
    }
  }), 3);
  return report('cross-import equals in-place boot (7 × 7)', fails, `${pairs.length} imports, ${n2} second boots`);
}

// ---- self: E7 and the older line
async function self(browser) {
  const fails = [], f = (m) => fails.push(m);
  const P = await open(browser, fxStore(SV.FIXTURES.find(x => x.name === 'p2mid')));
  const r = await P.page.evaluate(() => {
    const d = () => JSON.stringify((() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; })());
    const c = NOVA.p4.xferEncode(false), b0 = d(), dry = NOVA.p4.xferImport(c, { dry: true }), real = NOVA.p4.xferImport(c, { reload: false }), same = d() === b0;
    NOVA.save.playSec = (+NOVA.save.playSec || 0) + 600;   // ten more minutes on this device: the code is older
    const older = NOVA.p4.xferImport(c, { dry: true });
    NOVA.save.playSec -= 600; NOVA.save.coins += 1;           // the same time, other coins: not the same progress, not older
    const other = NOVA.p4.xferImport(c, { dry: true });
    NOVA.save.coins -= 1;
    return { dry, real, same, older, other };
  });
  if (r.dry.ok || r.dry.err !== 'E7' || r.dry.text !== ERR.E7) f('dry self-import ' + JSON.stringify(r.dry));
  if (r.real.ok || r.real.err !== 'E7' || !r.same) f('self-import wrote or passed: ' + JSON.stringify(r.real));
  if (!r.older.ok || !r.older.summary.older) f('older code: ' + JSON.stringify(r.older).slice(0, 200));
  if (!r.other.ok || r.other.summary.older) f('same time, other coins: ' + JSON.stringify(r.other).slice(0, 200));
  // the sheet shows E7 and the older line
  await P.page.click('#settingsBtn'); await P.page.waitForTimeout(250); await P.page.click('#setData'); await P.page.waitForTimeout(250);
  const ui = await P.page.evaluate(async () => {
    const c = NOVA.p4.xferEncode(false), $ = (id) => document.getElementById(id), vis = (id) => !$(id).classList.contains('hidden');
    $('p4xPaste').click(); $('p4xCode').value = c; $('p4xCheck').click();
    const e7 = { err: $('p4xErr').textContent, errVis: vis('p4xErr'), sum: vis('p4xSum') };
    NOVA.save.playSec = (+NOVA.save.playSec || 0) + 600; $('p4xCheck').click(); NOVA.save.playSec -= 600;
    return { e7, older: { sum: vis('p4xSum'), err: vis('p4xErr'), line: vis('p4xOlder') ? $('p4xOlder').textContent : null, confirm: document.querySelector('#p4xSum .p4d-sum-c').textContent } };
  });
  if (!ui.e7.errVis || ui.e7.err !== ERR.E7 || ui.e7.sum) f('sheet E7 ' + JSON.stringify(ui.e7));
  if (!ui.older.sum || ui.older.err || ui.older.line !== TXT.older || ui.older.confirm !== TXT.confirm) f('sheet older ' + JSON.stringify(ui.older));
  await finish(P, fails, 'self');
  return report('E7 self-import, the older line', fails);
}

// ---- hostile (2.3 release fix): a code can come from anyone
const EVIL = '"><img src=x onerror="window.__X=(window.__X||0)+1">';
async function hostile(browser) {
  const fails = [], f = (m) => fails.push(m), vet = SV.FIXTURES.find(x => x.name === 'veteran');
  const V = await open(browser, fxStore(vet)), booted = await V.page.evaluate(() => JSON.parse(JSON.stringify(NOVA.save)));
  await finish(V, fails, 'veteran');
  const base = () => payloadOf(booted, longRuns().slice(0, 2)), bad = [], ok = [];
  const add = (to, name, change) => { const p = base(), text = change(p); to.push([name, encode(typeof text === 'string' ? text : p)]); };
  const inSave = (json) => JSON.stringify(base()).replace('"save":{', '"save":{' + json + ',');
  add(bad, 'markup in a number', p => { p.save.meta.might = EVIL; }); add(bad, 'markup in a text', p => { p.save.daily.chals[0].note = EVIL; });
  add(bad, 'markup in a key', p => { p.save.relics[EVIL] = 1; }); add(bad, 'markup in the run log', p => { p.runs[1].ship = EVIL; });
  add(bad, 'markup in a field the game does not know', p => { p.save.zz = { a: [{ b: EVIL }] }; });
  for (const c of ['<', '>', '"']) add(bad, 'the character ' + c, p => { p.save.storeNotice = { refund: 0, lines: [], kept: ['a' + c + 'b'] }; });
  add(bad, '__proto__', () => inSave('"__proto__":{"coins":5}')); add(bad, '__proto__, nested', () => inSave('"zz":{"a":[{"__proto__":{"x":1}}]}'));
  add(bad, 'constructor', () => inSave('"zz":{"constructor":{"prototype":{"x":1}}}'));
  add(bad, '60,000 levels deep', () => inSave('"zz":' + '['.repeat(60000) + ']'.repeat(60000)));
  add(ok, 'texts of real saves', p => { p.save.storeNotice = { refund: 0, lines: [], kept: ["don't · Game Speed ×2 (1x real time — now free) 50% & more", 'Größe 日本語 🚀'] }; });
  const P = await open(browser, fxStore(SV.FIXTURES.find(x => x.name === 'sup'))), before = await dump(P.page);
  const ask = (code) => P.page.evaluate((c) => { const a = NOVA.p4.xferImport(c, { dry: true }), b = a.ok ? null : NOVA.p4.xferImport(c, { reload: false }); return { a, b }; }, code);
  for (const [name, code] of bad) {
    const r = await ask(code).catch(e => ({ a: { ok: 'threw ' + e.message.split('\n')[0] } }));
    if (r.a.ok !== false || r.a.err !== 'E5' || r.a.text !== ERR.E5 || !r.b || r.b.err !== 'E5') f(name + ': ' + JSON.stringify(r).slice(0, 160));
  }
  for (const [name, code] of ok) { const r = await ask(code); if (!r.a.ok) f(name + ' refused: ' + JSON.stringify(r.a)); }
  if (!eq(await dump(P.page), before)) f('a refused code changed the storage');
  await finish(P, fails, 'device');
  // the second line: markup already in the save, in every place the sweep of all 396 fields of a save found (2026-12-22)
  const s = JSON.parse(JSON.stringify(booted)), L = s.lifeStats;
  for (const k in s.meta) s.meta[k] = EVIL;
  for (const k of ['bestLevel', 'bestWave', 'bestWeapons', 'kills', 'bosses', 'coins', 'runs', 'bestTime']) L[k] = EVIL;
  s.daily.chals.forEach(c => { c.icon = EVIL; c.verb = EVIL; c.unit = EVIL; c.note = EVIL; });
  s.battleLog = [{ wave: EVIL, time: EVIL, kills: EVIL, out: EVIL, m: EVIL, r: EVIL, ship: EVIL }]; s.relics[EVIL] = 1;
  s.storeNotice = { refund: EVIL, lines: [null, { label: EVIL, gems: 1 }], kept: [EVIL] };
  s.unlockLog = [[1, EVIL, EVIL, EVIL]]; s.p35.notice = { gems: 1, ships: { [EVIL]: 1 }, credit: 1, kept: [EVIL], earlier: 1, earlierLines: [EVIL], shown: 0 };
  const Q = await open(browser, { [KEY]: s }, { wait: 400 });
  const x = await Q.page.evaluate(async () => {
    const w = (ms) => new Promise(r => setTimeout(r, ms)), seen = [], shut = () => document.querySelectorAll('.screen.overlay:not(.hidden)').forEach(o => { const c = o.querySelector('#gachaClose, [data-close="' + o.id + '"]'); if (c) c.click(); });
    await w(1500); seen.push(document.getElementById('gachaItems').textContent.indexOf('onerror') >= 0); shut(); await w(700); shut();   // the store notice prints the text
    for (const b of ['metaBtn', 'goalsBtn', 'statsBtn', 'hangarBtn', 'premiumBtn', 'rungSetupBtn', 'settingsBtn']) { document.getElementById(b).click(); await w(150); seen.push(document.querySelectorAll('.screen.overlay:not(.hidden)').length > 0);
      document.querySelectorAll('.screen.overlay:not(.hidden) .tab').forEach(t => t.click()); await w(150); shut(); await w(60); shut(); }
    return { ran: window.__X || 0, seen, imgs: document.querySelectorAll('img[src="x"]').length };
  });
  if (x.ran || x.imgs) f('stored markup became an element: ' + JSON.stringify(x));
  if (!x.seen.every(Boolean)) f('a screen did not open: ' + JSON.stringify(x.seen));
  await finish(Q, fails, 'stored markup');
  return report('hostile codes are refused; stored markup never runs', fails, bad.length + ' codes');
}

// ---- keep (2.3 release fix): what belongs to the device and its store account survives an Undo
async function keep(browser) {
  const fails = [], f = (m) => fails.push(m), fx = (n) => SV.FIXTURES.find(x => x.name === n), code = encode(payloadOf(fxSave(fx('veteran')), []));
  const UNDO = () => { const r = NOVA.p4.xferUndo({ reload: false }), o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return { r, post: o }; };
  const D = await open(browser, fxStore(fx('p2mid')));   // this device: ×2 Coins, 1.33× (from 2.2) and an Ad-Free Pass
  await D.page.evaluate(() => NOVA.p4.buy('nova.adfree')); await D.page.waitForTimeout(300);
  const r = await D.page.evaluate(IMPORT, [code, null]); await finish(D, fails, 'device');
  if (!r.r.ok) { f('import refused ' + JSON.stringify(r.r)); return report('Undo keeps purchases, refunds and settings', fails); }
  const B = await open(browser, r.post);          // on the imported progress: the Fast Forward Pack is bought, the pass refunded, music turned down
  await B.page.evaluate(() => NOVA.p4.buy('nova.ffpack')); await B.page.waitForTimeout(300);
  await B.page.evaluate(() => { NOVA.save.settings.musicVol = 0.25; NOVA.save.coins += 777; NOVA.persist(); NOVA.p4.simRevoke('nova.adfree'); }); await B.page.waitForTimeout(80);
  const mid = await B.page.evaluate(() => NOVA.p4.ent()), u = await B.page.evaluate(UNDO); await finish(B, fails, 'import boot');
  const af = Object.keys(mid.tx).find(id => mid.tx[id].sku === 'nova.adfree'), ff = Object.keys(mid.tx).find(id => mid.tx[id].sku === 'nova.ffpack');
  if (!u.r.ok || mid.tx[af].st !== 'revoked' || !ff) f('before Undo ' + JSON.stringify([u.r, mid.tx]));
  if (!eq(JSON.parse(u.post[KEY]).p4.dev.rvk, ['nova.adfree'])) f('the unseen refund notice is lost');
  const C = await open(browser, u.post), c = await snap(C), E = c.save.ent, pre = JSON.parse(r.pre[KEY]); await finish(C, fails, 'undo boot');
  if (!E.tx[af] || E.tx[af].st !== 'revoked' || !E.tx[ff] || E.tx[ff].st !== 'ok' || !eq(E.own, { adFree: 0, supporter: 0, ff: 1, x2: 1 })) f('ledger after Undo ' + JSON.stringify(E));
  if (c.save.adFree !== 0 || c.save.p2w.speedPlus !== 2) f('mirrors after Undo ' + JSON.stringify([c.save.adFree, c.save.p2w.speedPlus]));
  if (c.save.coins !== pre.coins || c.save.sid !== pre.sid || c.stored[RL] !== r.pre[RL]) f('the progress is not the device\'s from before the import');
  if (c.save.settings.musicVol !== 0.25) f('settings after Undo ' + JSON.stringify(c.save.settings));
  if (!c.check.ok) f('check ' + c.check.problems.join('; '));
  // a stub store: of the two purchases in a code, its Restore confirms one; after Undo only that one stays
  const A = await open(browser, fxStore(fx('p2mid')));
  await A.page.evaluate(() => NOVA.p4.buy('nova.supporter')); await A.page.evaluate(() => NOVA.p4.buy('nova.ffpack')); await A.page.waitForTimeout(300);
  const a = await A.page.evaluate(() => ({ code: NOVA.p4.xferEncode(false), tx: NOVA.p4.ent().tx })); await finish(A, fails, 'code device');
  const id = (sku) => Object.keys(a.tx).find(k => a.tx[k].sku === sku), S = await open(browser, {}, { stub: STUB }), q = await S.page.evaluate(IMPORT, [a.code, null]); await finish(S, fails, 'stub device');
  const T = await open(browser, Object.assign({}, q.post, { stub_owned: JSON.stringify([{ sku: 'nova.ffpack', tx: { id: id('nova.ffpack'), ts: 1 } }]) }), { stub: STUB });
  await T.page.evaluate(() => NOVA.p4.restore()); await T.page.waitForTimeout(300);
  const v = await T.page.evaluate(UNDO); await finish(T, fails, 'stub import boot');
  const W = await open(browser, v.post, { stub: STUB }), w = await snap(W); await finish(W, fails, 'stub undo boot');
  if (!eq(Object.keys(w.save.ent.tx), [id('nova.ffpack')]) || w.save.ent.tx[id('nova.ffpack')].how !== 'r' || !eq(w.save.ent.own, { adFree: 0, supporter: 0, ff: 1, x2: 0 })) f('stub, after Undo ' + JSON.stringify(w.save.ent));
  if (!w.check.ok) f('stub check ' + w.check.problems.join('; '));
  return report('Undo keeps purchases, restores, refunds and settings', fails);
}

// ---- boot: the imported save never finishes its boot (__failAt:'boot'); the next boot restores the bundle (E8)
async function bootFail(browser) {
  const fails = [], f = (m) => fails.push(m);
  const D = await open(browser, fxStore(SV.FIXTURES.find(x => x.name === 'veteran'))), dev0 = await dump(D.page);
  await finish(D, fails, 'device');
  const P = await open(browser, dev0, { failAt: 'boot' });   // the device boots fine (no import is applying), then imports
  const code = encode(payloadOf(fxSave(SV.FIXTURES.find(x => x.name === 'p2mid')), []));
  const r = await P.page.evaluate(IMPORT, [code, null]);
  await finish(P, fails, 'import');
  if (!r.r.ok) { f('import refused ' + JSON.stringify(r.r)); return report('boot failure restores the device (E8)', fails); }
  const B1 = await open(browser, r.post, { failAt: 'boot' }), s1 = await snap(B1);   // boot 1 on the imported save: "crashes" at the end
  await finish(B1, fails, 'boot 1');
  if (!s1.state || s1.state.st !== 'applying' || s1.state.n !== 1 || s1.T.indexOf(TXT.done) >= 0) f('boot 1: ' + JSON.stringify([s1.state, s1.T]));
  const B2 = await open(browser, s1.stored, { failAt: 'boot' }), s2 = await snap(B2);   // boot 2: the guard puts the bundle back
  await finish(B2, fails, 'boot 2');
  for (const k of DEVICE) if (s2.stored[k] !== r.pre[k]) f(k + ' is not byte-equal to the device before the import' + (k === KEY ? ` (coins ${s2.save.coins})` : ''));
  if (s2.stored[BUNDLE]) f('the bundle is still there: a second Undo would lose newer progress');
  if (!s2.state || s2.state.st !== 'idle') f('state ' + JSON.stringify(s2.state));
  if (s2.T.filter(t => t === ERR.E8).length !== 1 || s2.T.indexOf(TXT.done) >= 0) f('toasts ' + JSON.stringify(s2.T));
  if (!s2.check.ok || !s2.p35.ok) f('checks ' + JSON.stringify([s2.check, s2.p35]));
  const B3 = await open(browser, s2.stored), s3 = await snap(B3);   // and the boot after that is an ordinary boot
  await finish(B3, fails, 'boot 3');
  if (s3.T.indexOf(ERR.E8) >= 0 || s3.stored[KEY] !== r.pre[KEY]) f('boot 3: ' + JSON.stringify(s3.T));
  return report('boot failure restores the device byte-for-byte (E8)', fails);
}

// ---- undo
async function undo(browser) {
  const fails = [], f = (m) => fails.push(m);
  const D = await open(browser, fxStore(SV.FIXTURES.find(x => x.name === 'sup'))), dev0 = await dump(D.page);
  await finish(D, fails, 'device');
  const P = await open(browser, dev0), code = encode(payloadOf(fxSave(SV.FIXTURES.find(x => x.name === 'veteran')), SV.FIXTURES.find(x => x.name === 'veteran').store[RL]));
  const r = await P.page.evaluate(IMPORT, [code, null]);
  await finish(P, fails, 'import');
  if (!r.r.ok) { f('import refused ' + JSON.stringify(r.r)); return report('Undo restores the device', fails); }
  const B1 = await open(browser, r.post), s1 = await snap(B1);
  if (s1.state.st !== 'ok' || s1.T.indexOf(TXT.done) < 0 || s1.save.coins !== SV.EXP35.veteran.coins) f('the import boot: ' + JSON.stringify([s1.state, s1.T, s1.save.coins]));
  await B1.page.evaluate(() => { NOVA.save.coins += 5000; NOVA.save.playSec = (+NOVA.save.playSec || 0) + 900; });   // progress made after the import
  await B1.page.click('#settingsBtn'); await B1.page.waitForTimeout(250); await B1.page.click('#setData'); await B1.page.waitForTimeout(250);
  const u = await B1.page.evaluate(() => { const $ = (id) => document.getElementById(id); const link = !$('p4xUndo').classList.contains('hidden');
    $('p4xUndo').click(); return { link, ask: $('p4xUndoAsk').textContent, box: !$('p4xUndoBox').classList.contains('hidden') }; });
  const at = JSON.parse(r.post[BUNDLE]).at;
  if (!u.link || !u.box || u.ask !== TXT.undoAsk(dateOf(at))) f('the Undo link / confirm ' + JSON.stringify(u));
  const ur = await B1.page.evaluate(() => { const r = NOVA.p4.xferUndo({ reload: false }); const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return { r, post: o }; });
  await finish(B1, fails, 'import boot');
  if (!ur.r.ok) f('undo ' + JSON.stringify(ur.r));
  const B2 = await open(browser, ur.post), s2 = await snap(B2);
  await finish(B2, fails, 'undo boot');
  for (const k of DEVICE) if (s2.stored[k] !== r.pre[k]) f(k + ' is not byte-equal to the device before the import');
  if (s2.stored[BUNDLE]) f('the used bundle is still there: a second Undo would lose newer progress');
  if (!s2.state || s2.state.st !== 'idle' || s2.T.filter(t => t === TXT.undone).length !== 1) f('state / toast ' + JSON.stringify([s2.state, s2.T]));
  if (!s2.check.ok || !s2.p35.ok) f('checks ' + JSON.stringify([s2.check, s2.p35]));
  return report('Undo restores the device byte-for-byte', fails);
}

// ---- ent: the entitlement union under the simulated store and a stub provider
const STUB = `window.P4Billing = { id: 'stub',
  init: () => Promise.resolve({ ok: true }), prices: () => Promise.resolve({ ok: true, list: {} }),
  buy: (sku) => Promise.resolve({ ok: true, tx: { id: 'stub-' + sku, sku: sku, ts: Date.now() } }),
  restore: () => { let it = []; try { it = JSON.parse(localStorage.getItem('stub_owned') || '[]'); } catch (_) {} return Promise.resolve({ ok: true, items: it }); },
  finish: () => Promise.resolve({ ok: true }), onUpdate: () => {} };`;
async function ent(browser) {
  const fails = [], f = (m) => fails.push(m);
  // the code's device: p2mid (gf-x2, ffBase 1) buys the Supporter Pack and the Fast Forward Pack in the simulated store
  const A = await open(browser, fxStore(SV.FIXTURES.find(x => x.name === 'p2mid')));
  await A.page.evaluate(() => NOVA.p4.buy('nova.supporter')); await A.page.evaluate(() => NOVA.p4.buy('nova.ffpack')); await A.page.waitForTimeout(300);
  const a = await A.page.evaluate(() => ({ code: NOVA.p4.xferEncode(false), ent: NOVA.p4.ent(), coins: NOVA.save.coins }));
  await finish(A, fails, 'code device');
  if (!eq(a.ent.own, { adFree: 1, supporter: 1, ff: 1, x2: 1 })) f('the code device owns ' + JSON.stringify(a.ent.own));
  const idOf = (sku) => Object.keys(a.ent.tx).find(id => a.ent.tx[id].sku === sku);
  for (const mode of ['sim', 'stub']) {
    const o = mode === 'stub' ? { stub: STUB } : {};
    const D = await open(browser, {}, o);           // a new device that bought the Ad-Free Pass in its own store
    await D.page.evaluate(() => NOVA.p4.buy('nova.adfree')); await D.page.waitForTimeout(300);
    const r = await D.page.evaluate(IMPORT, [a.code, null]);
    await finish(D, fails, mode + ' device');
    if (!r.r.ok) { f(mode + ': import refused ' + JSON.stringify(r.r)); continue; }
    const B = await open(browser, r.post, o), s = await snap(B), E = s.save.ent;
    const mine = Object.keys(E.tx).filter(id => E.tx[id].sku === 'nova.adfree' && E.tx[id].how === 'b');
    if (mine.length !== 1 || E.tx[mine[0]].prov !== mode) f(mode + ': the device\'s own purchase ' + JSON.stringify(mine.map(id => E.tx[id])));
    for (const sku of ['nova.supporter', 'nova.ffpack', 'nova.x2coins']) { const t = E.tx[idOf(sku)]; if (!t || t.how !== 'x') f(mode + ': ' + sku + ' from the code: ' + JSON.stringify(t)); }
    if (E.tx['gf-x2'] && E.tx['gf-x2'].prov !== 'gf') f(mode + ': gf-x2 prov ' + E.tx['gf-x2'].prov);
    const want = mode === 'sim' ? { adFree: 1, supporter: 1, ff: 1, x2: 1 } : { adFree: 1, supporter: 0, ff: 0, x2: 1 };   // stub: x counts after Restore; gf always
    const sp = Math.max(1, want.ff ? 2 : 0), supP = ((s.save.unlocks || {}).paint || []).filter(id => /\.sup$/.test(id)).length;
    if (!eq(E.own, want) || E.ffBase !== 1 || s.save.p2w.speedPlus !== sp || s.save.adFree !== want.adFree || s.save.supporter !== want.supporter || s.save.p2w.coinDoubler !== want.x2)
      f(mode + ': own ' + JSON.stringify(E.own) + ' ffBase ' + E.ffBase + ' speedPlus ' + s.save.p2w.speedPlus + ' want ' + JSON.stringify(want));
    if (supP !== (want.supporter ? SHIPS.length : 0)) f(mode + ': Starlight paints ' + supP);
    if (s.save.coins !== a.coins) f(mode + ': coins ' + s.save.coins + ' want ' + a.coins);
    if (!s.check.ok) f(mode + ': check ' + s.check.problems.join('; '));
    if (mode === 'stub') {                         // the stub store's Restore confirms the transferred purchases (same transaction ids)
      await B.page.evaluate((items) => localStorage.setItem('stub_owned', JSON.stringify(items)),
        ['nova.supporter', 'nova.ffpack'].map(sku => ({ sku, tx: { id: idOf(sku), ts: a.ent.tx[idOf(sku)].ts } })));
      await B.page.evaluate(() => NOVA.p4.restore()); await B.page.waitForTimeout(500);
      const t = await snap(B), E2 = t.save.ent, sup2 = ((t.save.unlocks || {}).paint || []).filter(id => /\.sup$/.test(id)).length;
      if (!eq(E2.own, { adFree: 1, supporter: 1, ff: 1, x2: 1 }) || E2.tx[idOf('nova.ffpack')].how !== 'r' || E2.tx[idOf('nova.supporter')].how !== 'r' || t.save.p2w.speedPlus !== 2 || sup2 !== SHIPS.length)
        f('stub, after Restore: own ' + JSON.stringify(E2.own) + ' ' + JSON.stringify([E2.tx[idOf('nova.ffpack')], t.save.p2w.speedPlus, sup2]));
      if (!t.check.ok) f('stub, after Restore: check ' + t.check.problems.join('; '));
    }
    await finish(B, fails, mode + ' import boot');
  }
  return report('the entitlement union under sim and a stub provider', fails);
}

// ---- ui: through the sheet with real reloads (the single-file build with --file nova-survivor.html)
async function ui(browser, retried) {
  const fails = [], f = (m) => fails.push(m);
  const A = await open(browser, fxStore(SV.FIXTURES.find(x => x.name === 'p2mid')), { w: 360, h: 640 });
  await A.page.click('#settingsBtn'); await A.page.waitForTimeout(250);
  const row = await A.page.evaluate(() => { const r = document.getElementById('setData'); r.scrollIntoView({ block: 'center' }); return r.innerText.replace(/\s+/g, ' ').trim(); });
  if (row !== 'Data & privacy Transfer code, purchases, analytics ›') f('Settings row ' + JSON.stringify(row));
  await A.page.click('#setData'); await A.page.waitForTimeout(300);
  const sheet = await A.page.evaluate(() => { const el = document.getElementById('p4Data'); return { vis: !el.classList.contains('hidden'), z: getComputedStyle(el).zIndex,
    text: el.querySelector('.modal-card').innerText.replace(/\s+/g, ' ').trim() }; });
  if (!sheet.vis || +sheet.z <= 60) f('sheet ' + JSON.stringify(sheet).slice(0, 120));
  for (const t of ['MOVE YOUR PROGRESS', 'A transfer code holds your whole save. Paste it on another device to continue there.', 'COPY CODE', 'SAVE AS FILE', 'Include run history (longer code)', 'PASTE A CODE…', 'OPEN A FILE…',
    'PURCHASES', 'Purchases follow your store account: on the new device, tap Restore purchases.', 'Restore purchases ›', 'ANALYTICS', 'Off. This build has no analytics: nothing leaves your device.'])
    if (sheet.text.indexOf(t) < 0) f('sheet text missing: ' + t);
  // Copy code: the clipboard, or the textarea when it is refused
  await A.page.evaluate(() => { window.__T.length = 0; window.__clip = null;   // what reaches the clipboard (or the fallback textarea)
    if (navigator.clipboard && navigator.clipboard.writeText) { const w = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = (t) => { window.__clip = t; return w(t); }; } });
  await A.page.click('#p4xCopy'); await A.page.waitForTimeout(400);
  const cp = await A.page.evaluate(() => ({ T: window.__T.slice(), ta: document.getElementById('p4xOut').classList.contains('hidden') ? null : document.getElementById('p4xOut').value, clip: window.__clip }));
  const copied = cp.ta != null ? cp.ta : cp.clip;
  if (copied == null || cp.T.length !== 1 || (cp.T[0] !== TXT.copied(copied.length) && cp.T[0] !== TXT.select)) f('Copy code toasts ' + JSON.stringify(cp.T) + ' for ' + (copied ? copied.length + ' characters' : 'nothing'));
  if (copied != null) { const d = await A.page.evaluate((c) => NOVA.p4.xferDecode(c), copied); if (!d.ok || 'runs' in d.payload) f('the copied code does not decode (or holds runs: the box is not ticked)'); }
  // Save as file: a download named nova-transfer-<YYYY-MM-DD>.txt holding the code
  await A.page.click('#p4xRuns');
  const [dl] = await Promise.all([A.page.waitForEvent('download', { timeout: 5000 }).catch(() => null), A.page.click('#p4xFile')]);
  if (!dl) f('Save as file: no download');
  else {
    const name = dl.suggestedFilename(), p = await dl.path(), txt = p ? require('fs').readFileSync(p, 'utf8') : '';
    const today = await A.page.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
    if (name !== 'nova-transfer-' + today + '.txt') f('file name ' + name);
    const d = await A.page.evaluate((c) => NOVA.p4.xferDecode(c), txt);
    if (!d.ok || !Array.isArray(d.payload.runs)) f('the file does not hold a code with run history');
    await A.page.waitForTimeout(150);
    const T = await A.page.evaluate(() => window.__T.slice());
    if (T[T.length - 1] !== TXT.filed(name)) f('Save as file toast ' + JSON.stringify(T));
  }
  const le = await A.page.evaluate(() => NOVA.save.p4.dev.lastExport);
  if (!(le > 0)) f('p4.dev.lastExport ' + le);
  const code = await A.page.evaluate(() => NOVA.p4.xferEncode(true)), aSave = await A.page.evaluate(() => JSON.parse(JSON.stringify(NOVA.save)));
  await finish(A, fails, 'code device');
  // another device: paste (wrapped, as a chat app does) → Check code → summary → Replace my progress → the reload
  const B = await open(browser, fxStore(SV.FIXTURES.find(x => x.name === 'sup')), { w: 360, h: 640 });
  await B.page.click('#settingsBtn'); await B.page.waitForTimeout(250); await B.page.click('#setData'); await B.page.waitForTimeout(250);
  await B.page.click('#p4xPaste');
  for (const [bad, err] of [['hello', ERR.E1], [code.slice(0, 300), ERR.E2]]) {
    await B.page.fill('#p4xCode', bad); await B.page.click('#p4xCheck');
    const e = await B.page.evaluate(() => ({ t: document.getElementById('p4xErr').textContent, v: !document.getElementById('p4xErr').classList.contains('hidden') }));
    if (!e.v || e.t !== err) f('sheet error ' + JSON.stringify(e));
  }
  await B.page.fill('#p4xCode', code.replace(/(.{76})/g, '$1\n')); await B.page.click('#p4xCheck'); await B.page.waitForTimeout(150);
  const sum = await B.page.evaluate(() => ({ head: document.getElementById('p4xSumHead').textContent, line: document.getElementById('p4xSumLine').textContent,
    vis: !document.getElementById('p4xSum').classList.contains('hidden'), older: !document.getElementById('p4xOlder').classList.contains('hidden'), err: !document.getElementById('p4xErr').classList.contains('hidden') }));
  const at = decode(code).at, ps = +aSave.playSec || 0;
  const wantLine = `${aSave.coins.toLocaleString('en-US')} coins · ${aSave.ships.length} ships · ${aSave.exp.clears} clears · ` + (ps >= 3600 ? Math.floor(ps / 3600) + ' h played' : Math.floor(ps / 60) + ' min played');
  if (!sum.vis || sum.err || sum.older || sum.head !== `Code from ${dateOf(at)} · NOVA v${GV}` || sum.line !== wantLine) f('summary ' + JSON.stringify(sum) + ' want ' + wantLine);
  const pre = await dump(B.page);
  await Promise.all([B.page.waitForEvent('load', { timeout: 15000 }), B.page.click('#p4xGo')]);
  await B.page.waitForFunction(() => !!(window.NOVA && NOVA.p4 && NOVA.save), null, { timeout: 20000 }); await B.page.waitForTimeout(2700);
  const s = await snap(B);
  if (s.save.coins !== aSave.coins && !retried && !s.state) {   // the harness reload came back to an empty localStorage (headless file://)
    await B.ctx.close(); console.log('  (harness: the reload came back to an empty localStorage; running the ui check once more)'); return ui(browser, true);
  }
  if (s.save.coins !== aSave.coins || s.save.sid !== aSave.sid || !s.state || s.state.st !== 'ok' || s.T.indexOf(TXT.done) < 0) f('after the import: ' + JSON.stringify({ coins: s.save.coins, want: aSave.coins, state: s.state, T: s.T }));
  if (!s.check.ok) f('check ' + s.check.problems.join('; '));
  // Undo through the sheet (a real reload); then the bundle is used up and the link is gone
  await closeOverlays(B.page);
  await B.page.click('#settingsBtn'); await B.page.waitForTimeout(250); await B.page.click('#setData'); await B.page.waitForTimeout(250);
  await B.page.click('#p4xUndo'); await B.page.waitForTimeout(100);
  await Promise.all([B.page.waitForEvent('load', { timeout: 15000 }), B.page.click('#p4xUndoGo')]);
  await B.page.waitForFunction(() => !!(window.NOVA && NOVA.p4 && NOVA.save), null, { timeout: 20000 }); await B.page.waitForTimeout(2700);
  const u = await snap(B);
  for (const k of DEVICE) if (u.stored[k] !== pre[k]) f('after Undo: ' + k + ' is not byte-equal');
  if (u.T.indexOf(TXT.undone) < 0) f('after Undo: toasts ' + JSON.stringify(u.T));
  await closeOverlays(B.page); await B.page.click('#settingsBtn'); await B.page.waitForTimeout(250); await B.page.click('#setData'); await B.page.waitForTimeout(250);
  if (await B.page.isVisible('#p4xUndo')) f('Undo is offered a second time');
  await finish(B, fails, 'importing device');
  // Open a file (2.3 release fix), on a small landscape phone and from a paused run: the summary is in view and says that the run ends
  const C = await open(browser, fxStore(SV.FIXTURES.find(x => x.name === 'sup')), { w: 640, h: 360 });
  const seen = (sel) => C.page.evaluate((s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(), k = e.closest('.modal-card').getBoundingClientRect();
    return r.height > 0 && r.top >= Math.max(0, k.top) - 1 && r.bottom <= Math.min(innerHeight, k.bottom) + 1; }, sel);
  const pick = async (text) => { const [ch] = await Promise.all([C.page.waitForEvent('filechooser', { timeout: 5000 }), C.page.click('#p4xOpenFile')]);
    await ch.setFiles({ name: 'nova-transfer.txt', mimeType: 'text/plain', buffer: Buffer.from(text) }); await C.page.waitForTimeout(350);
    return C.page.evaluate(() => { const v = (id) => !document.getElementById(id).classList.contains('hidden'); return { sum: v('p4xSum'), run: v('p4xRunEnds') ? document.getElementById('p4xRunEnds').textContent : null, err: v('p4xErr') ? document.getElementById('p4xErr').textContent : null, head: document.getElementById('p4xSumHead').textContent }; }); };
  await C.page.click('#settingsBtn'); await C.page.waitForTimeout(250); await C.page.click('#setData'); await C.page.waitForTimeout(250);
  let o = await pick('\ufeff' + code.replace(/(.{60})/g, '$1\r\n') + '\u200b\n');   // as an editor or a chat app may store it
  if (!o.sum || o.err || o.run || o.head !== `Code from ${dateOf(at)} · NOVA v${GV}` || !(await seen('#p4xGo'))) f('Open a file ' + JSON.stringify([o, await seen('#p4xGo')]));
  o = await pick('a shopping list'); if (o.sum || o.err !== ERR.E1 || !(await seen('#p4xErr'))) f('a file without a code ' + JSON.stringify(o));
  o = await pick('NVT1.' + 'A'.repeat(500000)); if (o.sum || o.err !== ERR.E5) f('a huge file ' + JSON.stringify(o));
  await closeOverlays(C.page); await C.page.click('#playBtn'); await C.page.waitForTimeout(500);
  await C.page.evaluate(() => { document.getElementById('pauseBtn').click(); document.getElementById('pauseSettingsBtn').click(); }); await C.page.waitForTimeout(200);
  await C.page.click('#setData'); await C.page.waitForTimeout(200);
  o = await pick(code);
  if (await C.page.evaluate(() => NOVA.G.state) !== 'pause' || !o.sum || o.run !== TXT.run || !(await seen('#p4xGo'))) f('from a paused run ' + JSON.stringify([o, await seen('#p4xGo')]));
  await finish(C, fails, 'file device');
  // the Android app (a stub Capacitor): its WebView drops downloads, so there is no Save as file
  const N = await open(browser, {}, { stub: 'window.Capacitor = { isNativePlatform: () => true };' });
  await N.page.click('#settingsBtn'); await N.page.waitForTimeout(250); await N.page.click('#setData'); await N.page.waitForTimeout(250);
  if (await N.page.isVisible('#p4xFile') || !(await N.page.isVisible('#p4xCopy')) || !(await N.page.isVisible('#p4xOpenFile'))) f('the app\'s export buttons');
  await finish(N, fails, 'app');
  return report(`the sheet, export and import with real reloads (${file})`, fails);
}

// ---- consent (Part A3, 4.2.1): device-local through an export, an import and an Undo
async function consent(browser) {
  const fails = [], f = (m) => fails.push(m), vet = SV.FIXTURES.find(x => x.name === 'veteran'), p2 = SV.FIXTURES.find(x => x.name === 'p2mid');
  const YES = { an: 'granted', at: 1700000000000, prov: 'Provider X' }, NO = { an: 'denied', at: 1700000005000, prov: 'Provider X' }, UNSET = { an: 'unset', at: 0, prov: null };
  const p = payloadOf(fxSave(vet), []); p.save.consent = YES;   // a crafted code that says yes for the player
  const code = encode(p), D = await open(browser, fxStore(p2)), dev0 = await dump(D.page);
  const ex = await D.page.evaluate((c) => { NOVA.save.consent = c; const P = NOVA.p4.xferDecode(NOVA.p4.xferEncode(true)).payload; return { has: 'consent' in P.save, json: JSON.stringify(P).indexOf('Provider X') >= 0 }; }, YES);
  await finish(D, fails, 'export');
  if (ex.has || ex.json) f('an exported code holds the consent record');
  for (const own of [UNSET, YES, NO]) {
    const s = JSON.parse(dev0[KEY]); s.consent = own;
    const P = await open(browser, Object.assign({}, dev0, { [KEY]: JSON.stringify(s) })), r = await P.page.evaluate(IMPORT, [code, null]);
    await finish(P, fails, own.an + ' import');
    if (!r.r.ok) { f(own.an + ': import refused ' + JSON.stringify(r.r)); continue; }
    const B = await open(browser, r.post), b = await snap(B);
    if (b.save.coins !== SV.EXP35.veteran.coins || !eq(b.save.consent, own)) f(`${own.an}: after the import coins ${b.save.coins}, consent ${JSON.stringify(b.save.consent)}, want this device's ${JSON.stringify(own)}`);
    const now = own.an === 'granted' ? NO : YES;   // the player changes the answer after the import, then undoes the import
    const u = await B.page.evaluate((c) => { NOVA.save.consent = c; NOVA.persist(); const r = NOVA.p4.xferUndo({ reload: false }), o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return { r, post: o }; }, now);
    await finish(B, fails, own.an + ' import boot');
    const C = await open(browser, u.post), c = await snap(C); await finish(C, fails, own.an + ' undo boot');
    const want = JSON.parse(r.pre[KEY]); want.consent = now;
    if (!u.r.ok || !eq(c.save.consent, now)) f(`${own.an}: after Undo consent ${JSON.stringify(c.save.consent)}, want the latest answer ${JSON.stringify(now)}`);
    if (canon(JSON.parse(c.stored[KEY])) !== canon(want) || c.stored[RL] !== r.pre[RL]) f(own.an + ': after Undo the progress is not the device\'s from before the import');
    if (!c.check.ok) f(own.an + ': check ' + c.check.problems.join('; '));
  }
  return report('consent stays with the device: never in a code, kept by an import, the latest answer kept by Undo', fails);
}

(async () => {
  const browser = await chromium.launch();
  let bad = 0; const t0 = Date.now();
  const run = (g) => !only || only.includes(g);
  const step = async (g, fn) => { if (!run(g)) return; try { bad += await fn(browser); } catch (e) { bad++; console.log('FAIL ' + g + ': ' + (e && e.stack || e)); } };
  await step('round', round);
  await step('mutate', mutate);
  await step('hostile', hostile);
  await step('cross', cross);
  await step('self', self);
  await step('boot', bootFail);
  await step('undo', undo);
  await step('keep', keep);
  await step('ent', ent);
  await step('consent', consent);
  await step('ui', (b) => ui(b, false));
  await browser.close();
  console.log(bad ? `xfer: ${bad} check(s) failed (${Math.round((Date.now() - t0) / 1000)} s)` : `xfer: all PASS (${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
