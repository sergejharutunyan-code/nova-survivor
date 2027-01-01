#!/usr/bin/env node
// Network harness (Phase 4 spec docs/phase4-breadth-and-cadence.md 4.2.1-4.2.3, 4.2.5; Part A3). NOVA sends nothing, so this fails on
// ANY request that is not one of the game's own files (file: inside --root; for the single-file build that one file) or a data: URI,
// images and fonts included, in every screen and in full runs. No single detector sees everything, so every page runs under three:
//   log     the context's requests as Playwright reports them (workers, popups and iframes too), its WebSockets, popups, a
//           navigation away from the game, and a file of the game that is missing (the published site would answer 404)
//   proxy   the browser's only way out is a proxy on 127.0.0.1 that refuses and remembers everything: it catches what the browser
//           sends by itself, and nothing leaves this machine, not even in the self-test
//   page    what neither of them reports: <link> targets (icon, preconnect, dns-prefetch), RTCPeerConnection (STUN), WebTransport
// A console or page error fails too, and so does (with all groups) an event of the table that no page made. The groups:
//   static  the game's files: no external URL, no network API, every src / href / url() and manifest icon is a file of the game, and
//           P4_AN_PROVIDER is null (the soft launch's provider fails here by design; README "Plugging in analytics")
//   self    the detectors work: every kind of request, made from the game's page to *.invalid hosts, must be caught
//   tour    real time, the veteran save: every .screen of the page must have been shown, its tabs, switches and buttons pressed once:
//           a run (pause, Build view, level-up, cache, victory, Endless, a death, the revive ad, the results), the boot popups, the
//           menu screens, crates, buy, restore, transfer export / import / Undo with real reloads, a weekly run with its results and a
//           pasted rival, every look of the Flight Log on and off
//   runs    12 runs (mid35, seeds 1-12, bot-inpage.js), each with the menus, buy + restore, an export, a death and the revive ad on
//           the way, Collect and the import: 0 requests, the consent prompt never shown, 0 events dropped, none queued, sent or
//           stored. Every tapped event is checked again here against the 4.2.2 table, the run's events against its run-log record
//   sink    the consent gate and the queue: without a provider a sink that is there gets nothing, not even with a stored "granted";
//           with one (P4_AN_PROVIDER patched in flight, no file is touched) it gets events only after the player's yes, at a run's
//           end and when the app is hidden, 200 at most wait in memory, a failed batch is kept, and switching it off ends it at once
//   node tools/bot/net.js [--root DIR] [--file index.html] [--only static,self,tour,runs,sink] [--seeds 1,2,3,4,5,6,7,8,9,10,11,12] [--kinds FILE] [--look comic|tarot]
// --file nova-survivor.html checks the single-file build.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');
const SV = require('./saves.js');                  // the veteran fixture and the save key
const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const root = fs.realpathSync(path.resolve(args.root || path.join(__dirname, '..', '..')));
const file = args.file || 'index.html', single = file !== 'index.html';
const only = args.only ? String(args.only).split(',') : null;
const seeds = String(args.seeds || '1,2,3,4,5,6,7,8,9,10,11,12').split(',').map(Number).filter(n => n > 0);
const ROOT_URL = pathToFileURL(root + path.sep).href, PAGE_URL = pathToFileURL(path.join(root, file)).href;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clip = (s, n) => (s.length > (n || 160) ? s.slice(0, n || 160) + '…' : s);
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const raw = (o) => { const r = {}; for (const k in o) r[k] = typeof o[k] === 'string' ? o[k] : JSON.stringify(o[k]); return r; };   // a fixture or a storage dump

// ---- the 4.2.2 table, written again here: event → its fields, each with what the game may put in it (whoever adds an event adds its row)
const one = (...a) => (v) => a.includes(v), int = (lo, hi) => (v) => Number.isInteger(v) && v >= lo && (hi == null || v <= hi);
const num = (v) => typeof v === 'number' && isFinite(v) && v >= 0, id = (v) => typeof v === 'string' && /^[a-z0-9_.:\-]{1,40}$/i.test(v);
const bit = one(0, 1), mapId = one('frontier', 'veil', 'line'), ship = one('vanguard', 'reaper', 'bastion', 'specter', 'sovereign');
const SCHEMA = {
  app_open: { gv: (v) => /^\d+\.\d+(\.\d+)?$/.test(v), ships: int(1, 6), clears: int(0), days: int(0) },
  run_start: { ship, rung: int(0, 10), mut: id, wk: bit, meta: bit, clean: bit, pure: bit, speed: num, map: mapId },
  run_end: { ship, wk: bit, out: one('fell', 'surrender', 'extracted', 'endless'), ew: int(1), dur: num, kills: int(0), coins: num, lvl: int(1), rung: int(0, 10), mut: id, map: mapId },
  card_pick: { lvl: int(1), kind: id, id, offer: (v) => Array.isArray(v) && v.length >= 1 && v.length <= 4 && v.every(id) },
  cache_pick: { src: one('S', 'P', 'U', 'E'), kind: id, id, wave: int(1) },
  charge_use: { kind: one('banish', 'lock', 'skip', 'reroll', 'coin_reroll'), n: int(1) },
  unlock: { kind: id, id, why: (v) => v === '' || id(v) },
  ability_equip: { id, slot: int(1, 2), lv: int(0, 10) },
  hardpoint_buy: { t: one('w', 'p', 'a'), n: int(1, 2) },
  store_view: { from: one('menu') },
  store_buy: { sku: one('nova.adfree', 'nova.supporter', 'nova.supporter.upgrade', 'nova.ffpack'), result: one('ok', 'cancelled', 'pending', 'unavailable', 'error') },
  store_restore: { result: one('ok', 'none', 'error'), n: int(0) },
  ad_show: { placement: one('revive'), result: one('rewarded', 'unavailable', 'closed', 'error') },
  weekly_start: { wk: (v) => /^20\d\d-W\d\d$/.test(v), gen: one(3), ship }, weekly_end: { wk: (v) => /^20\d\d-W\d\d$/.test(v), medal: int(0, 4), score: int(0, 65000) },
  log_mark: { vol: one(1), mark: int(1, 24) }, cos_equip: { kind: one('trail', 'tint', 'frame', 'kfx', 'bg', 'csc'), id },
  xfer: { op: one('export', 'import', 'undo'), result: id },
  perf: { fps10: int(0), fps50: int(0), alive: int(0), wave: int(1) },
};
function badEvents(list, sid) {                    // → what is wrong with these events (an empty list: nothing)
  const out = [];
  for (const e of list) {
    const S = SCHEMA[e.name], P = e.props || {};
    if (!S) { out.push('an event the table has no row for: ' + e.name); continue; }
    for (const k of Object.keys(P)) if (!S[k]) out.push(e.name + ': field ' + k);
    for (const k of Object.keys(S)) if (!(k in P)) out.push(e.name + ': no ' + k); else if (!S[k](P[k])) out.push(e.name + '.' + k + ' = ' + JSON.stringify(P[k]));
    if (sid && JSON.stringify(P).includes(sid)) out.push(e.name + ' carries the save id');
  }
  return out;
}
const RUN_EV = ['run_end', 'card_pick', 'cache_pick', 'charge_use'];
function eventsOf(rec) {                           // a run's events as 4.2.2 derives them from its run-log record
  const kind = (x) => String(x).split('.')[0], out = [];
  out.push({ name: 'run_end', props: { ship: rec.ship, wk: rec.wk ? 1 : 0, out: rec.out, ew: rec.ew, dur: rec.dur, kills: rec.kills, coins: rec.coins, lvl: rec.lvl, rung: rec.rung | 0, mut: rec.mut || 'none', map: rec.map || 'frontier' } });
  for (const L of rec.lu) { const offer = L[1].split('|'), x = typeof L[2] === 'number' ? offer[L[2]] : L[2]; out.push({ name: 'card_pick', props: { lvl: L[0], kind: kind(x), id: x, offer } }); }
  for (const c of rec.cache || []) { const x = typeof c[3] === 'number' ? c[2][c[3]] : c[3]; out.push({ name: 'cache_pick', props: { src: c[1], kind: kind(x), id: x, wave: c[0] } }); }
  for (const [k, n] of [['b', 'banish'], ['l', 'lock'], ['s', 'skip'], ['rc', 'reroll'], ['rcoin', 'coin_reroll']]) if ((rec.ch || {})[k] > 0) out.push({ name: 'charge_use', props: { kind: n, n: rec.ch[k] } });
  return out;
}

// ---- the detectors
function tripwire() {                              // the browser's only way out: a proxy that refuses and remembers everything
  const hits = [], srv = http.createServer((q, r) => { hits.push(q.method + ' ' + q.url); r.writeHead(403); r.end(); });
  srv.on('connect', (q, s) => { hits.push('CONNECT ' + q.url); s.on('error', () => {}); s.end('HTTP/1.1 403 Forbidden\r\n\r\n'); });
  srv.on('clientError', (e, s) => { s.destroy(); });
  return new Promise(res => srv.listen(0, '127.0.0.1', () => res({ hits, port: srv.address().port })));
}
function foreign(u) {                              // is this URL neither a file of the game nor a data: URI?
  if (/^data:/i.test(u)) return false;
  return single ? u.split(/[?#]/)[0] !== PAGE_URL : !u.startsWith(ROOT_URL);
}
const WATCH = () => {                              // in the page, before its first script: <link> targets, sockets without a request, the screens shown
  const seen = {}, tell = (k, v) => { const key = k + ' ' + v; if (!seen[key]) { seen[key] = 1; try { window.__nx(k, String(v)); } catch (_) {} } };
  const look = (n) => { if (n.tagName === 'LINK') tell('link', n.href); else if ((n.classList.contains('screen') || n.id === 'hud' || n.id === 'splash') && !n.classList.contains('hidden')) tell('screen', n.id); };
  new MutationObserver(rs => { for (const r of rs) {
    if (r.type === 'attributes') { look(r.target); continue; }
    r.addedNodes.forEach(n => { if (n.nodeType === 1) { look(n); n.querySelectorAll('link, .screen, #hud, #splash').forEach(look); } });
  } }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'href', 'rel'] });
  for (const k of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport']) {
    const C = window[k]; if (typeof C === 'function') window[k] = new Proxy(C, { construct(t, a) { tell('socket', k); return Reflect.construct(t, a); } });
  }
};

// ---- one boot: a fresh context seeded once per tab (window.name), the event tap on from the first event (NOVA.p4.__anTap).
// o: hash, bot (bot-inpage.js), init (a script before the game's), provider (game.js with P4_AN_PROVIDER set to it, or to null), raw (no wait)
async function open(browser, store, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1, acceptDownloads: true });
  const P = { ctx, page: null, errors: [], net: new Set(), files: new Set(), screens: new Set() };
  ctx.on('request', r => { if (foreign(r.url())) P.net.add(r.resourceType() + ' ' + clip(r.url())); else if (/^file:/i.test(r.url())) P.files.add(r.url().split(/[?#]/)[0]); });
  ctx.on('requestfailed', r => { const e = (r.failure() || {}).errorText || ''; if (!foreign(r.url()) && e !== 'net::ERR_ABORTED') P.net.add('missing ' + clip(r.url()) + ' ' + e); });   // aborted: a reload
  ctx.on('page', p => {
    if (P.page) P.net.add('popup ' + clip(p.url()));
    p.on('websocket', w => P.net.add('websocket ' + w.url()));
    p.on('framenavigated', fr => { if (!/^(about:blank|chrome-error:)/.test(fr.url()) && foreign(fr.url())) P.net.add('navigation ' + clip(fr.url())); });
  });
  await ctx.exposeBinding('__nx', (_, k, v) => { if (k === 'screen') P.screens.add(v); else if (k !== 'link' || foreign(v)) P.net.add(k + ' ' + clip(v)); });
  await ctx.addInitScript(WATCH);
  await ctx.addInitScript(([st]) => {
    if (location.protocol === 'about:') return;    // a context's scripts also run on the first blank page, which has no storage
    if (window.name !== 'nx') { window.name = 'nx'; localStorage.clear(); for (const k in st) localStorage.setItem(k, st[k]); window.__seeded = true; }
    else window.__blank = localStorage.length === 0;   // a reload that starts without the storage (importCode)
    window.NOVA = { p4: { __anTap: true } };
  }, [raw(store || {})]);
  if (o.bot) await ctx.addInitScript({ path: path.join(__dirname, 'bot-inpage.js') });
  if (o.init) await ctx.addInitScript(o.init);
  if (o.provider !== undefined) {
    const src = single ? file : 'game.js', body = read(src).replace(PROVIDER, 'const P4_AN_PROVIDER = ' + (o.provider === null ? 'null' : "'" + o.provider + "'") + ';');
    if (!PROVIDER.test(read(src))) throw new Error('the provider constant is not in ' + src);
    await ctx.route(u => u.href.split(/[?#]/)[0] === ROOT_URL + src, r => r.fulfill({ status: 200, contentType: single ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8', body }));
  }
  const page = await ctx.newPage(); P.page = page;
  page.on('pageerror', e => P.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') P.errors.push('console: ' + m.text()); });
  await page.goto(PAGE_URL + (o.hash || ''));
  await ready(page, P);
  if (!await page.evaluate(() => window.__seeded === true)) throw new Error('harness: the storage was not seeded');
  if (!o.raw) { await page.waitForTimeout(2700); await closeOverlays(page); }   // the splash, the 2.2 notice (1.5 s) and the login popup (1.8 s) are up
  return P;
}
async function ready(page, P) {
  const up = await page.waitForFunction(() => !!(window.NOVA && NOVA.save && NOVA.p4 && typeof NOVA.p4.anStats === 'function'), null, { timeout: 20000 }).then(() => true, () => false);
  if (!up) throw new Error('the game did not come up in 20 s' + (P.errors.length ? ': ' + P.errors.join(' | ') : ''));
}
async function closeOverlays(page) {
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => document.querySelectorAll('.screen.overlay:not(.hidden)').forEach(o => { const b = o.querySelector('[data-close="' + o.id + '"], #gachaClose'); if (b) b.click(); }));
    await page.waitForTimeout(120);
  }
}
function finish(P, fails, tag) {                   // what the detectors caught, and every console / page error
  for (const u of P.net) fails.push((tag ? tag + ': ' : '') + 'NETWORK ' + u);
  for (const e of P.errors) fails.push((tag ? tag + ': ' : '') + e);
  return P.ctx.close();
}
async function pool(tasks, n) {                    // at most n contexts at once (one browser)
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < tasks.length) { const k = i++; out[k] = await tasks[k](); } }));
  return out;
}
function report(name, fails, note) { console.log(`${fails.length ? 'FAIL' : 'PASS'} ${name}${note ? ' (' + note + ')' : ''}${fails.length ? '\n  ' + fails.slice(0, 16).join('\n  ') : ''}`); return fails.length ? 1 : 0; }
const press = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }, sel);
const state = (page) => page.evaluate(() => NOVA.G.state);
const until = (page, want) => page.waitForFunction((w) => w.includes(NOVA.G.state), [].concat(want), { timeout: 12000 }).then(() => true, () => false);
const KILL = () => { for (let i = 0; i < 20 && NOVA.G.state === 'play'; i++) { const p = NOVA.G.player; p.invuln = 0; p.shield = 0; NOVA.hurtPlayer(1e9); NOVA.step(1 / 60, 6); } return NOVA.G.state; };
async function pickCards(page) {                    // a level-up or a cache is up: the first card
  for (let i = 0; i < 12 && ['levelup', 'cache'].includes(await state(page)); i++) { await page.evaluate(() => { const c = document.querySelector(NOVA.G.state === 'cache' ? '#cacheCards .card' : '#cards .card:not(.is-off)'); if (c) c.click(); }); await page.waitForTimeout(400); }
}
async function die(page) {                         // the run's death; in real time a level-up may open at any moment, and it goes first → true on the results
  for (let i = 0; i < 8 && await state(page) !== 'gameover'; i++) { await pickCards(page); await page.evaluate(KILL); await page.waitForTimeout(50); }
  return await state(page) === 'gameover';
}
async function pause(page) {                       // the same for the pause button
  for (let i = 0; i < 8; i++) { await pickCards(page); if (await page.evaluate(() => { if (NOVA.G.state !== 'play') return false; document.getElementById('pauseBtn').click(); return NOVA.G.state === 'pause'; })) return true; await page.waitForTimeout(50); }
  return false;
}
const RESEED = (seed) => {                         // bot-inpage.js's generator from its start: the menu's meteors have used up a number of values that depends on the load
  let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
const STORED = () => { const a = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/"?(app_open|run_start|run_end|card_pick|cache_pick|charge_use|store_view)\b/.test(k + localStorage.getItem(k))) a.push(k); } return a; };   // keys that hold events
// The prompt comes on a quiet menu after a run (it looks every 2 s and lets a toast go first). Who wants it and who forbids it wait equally long
const ASK_MS = 6000, asked = (page) => page.waitForFunction(() => !document.getElementById('p4Consent').classList.contains('hidden'), null, { timeout: ASK_MS }).then(() => true, () => false);
const shown = (page, id) => page.evaluate((x) => { const e = document.getElementById(x); return !!e && !e.classList.contains('hidden'); }, id);

// ---- 1. static: the files the page is made of, found by following it (script, link, url(), manifest)
const NO_PROVIDER = 'const P4_AN_PROVIDER = null;', PROVIDER = /const P4_AN_PROVIDER = (?:null|'[^'\n]*'|"[^"\n]*");/;   // none; or whatever name the build has
const API = [/\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bsendBeacon\b/, /\bWebSocket\b/, /\bEventSource\b/, /\bWebTransport\b/, /RTCPeerConnection/, /\bimportScripts\b/, /\bnew\s+(?:Shared)?Worker\b/, /\bserviceWorker\b/,
  /\bimport\s*\(/, /\bwindow\.open\b/, /@import\b/, /http-equiv\s*=\s*["']?refresh/i, /<(?:iframe|object|embed|form)\b/i, /<a\b[^>]*\sping\s*=/i, /\brel\s*=\s*["']?(?:preconnect|dns-prefetch|prefetch|preload|modulepreload)/i];
const EXT = [/\b(?:https?|wss?|ftp):\/\//i, /(?:\b(?:src|href|action)\s*=|\burl\()\s*["']?\/\//i];
function staticScan() {
  const fails = [], todo = [file], done = []; let refs = 0, all = '';
  while (todo.length) {
    const name = todo.shift(); if (done.includes(name)) continue; done.push(name);
    const src = read(name).replace(/data:[a-z]+\/[a-z0-9.+-]+(?:;[a-z0-9=-]+)*,[^"')\s<]*/gi, 'data:').replace(/(xmlns\s*=\s*\\?["'])http:\/\/www\.w3\.org\/2000\/svg/g, '$1svg'), at = (i) => name + ':' + src.slice(0, i).split('\n').length;   // inlined images and fonts out
    all += src;
    for (const re of EXT) { const m = re.exec(src); if (m) fails.push('an external URL at ' + at(m.index) + ': ' + clip(src.slice(m.index, m.index + 60).split('\n')[0])); }
    for (const re of API) { const m = re.exec(src); if (m) fails.push('a network call at ' + at(m.index) + ': ' + m[0]); }
    const out = [];
    if (/\.html$/.test(name)) for (const m of src.matchAll(/<[a-z][^>]*?\s(?:src|href)\s*=\s*"([^"]*)"/gi)) out.push(m[1]);
    if (/\.(html|css)$/.test(name)) for (const m of src.matchAll(/\burl\(\s*['"]?([^'")]*)/gi)) out.push(m[1]);
    if (/\.json$/.test(name)) for (const x of JSON.parse(read(name)).icons || []) out.push(x.src);
    for (const u of out) {
      if (/^(data:|#|$)/.test(u)) continue;
      refs++; const p = path.resolve(root, path.dirname(name), decodeURIComponent(u.split(/[?#]/)[0]));
      if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(u) || !p.startsWith(root + path.sep)) fails.push(name + ' names something outside the game: ' + clip(u));
      else if (!fs.existsSync(p)) fails.push(name + ' names a file that is not there: ' + u);
      else if (single) fails.push('the single-file build needs another file: ' + u);
      else if (/\.(js|css|json)$/.test(p)) todo.push(path.relative(root, p));
    }
  }
  if (!all.includes(NO_PROVIDER)) fails.push('"' + NO_PROVIDER + '" is not in the game: a build with an analytics provider is not this release');
  return report('static: no external URL, no network call, no analytics provider', fails, done.length + ' files, ' + refs + ' local references');
}

// ---- 2. self: every kind of request from the game's page (hosts under .invalid, which never resolve; the proxy refuses them anyway)
const KINDS = {                                    // kind → the code; what must be caught is its host, or the text after the arrow
  image: (h) => { new Image().src = 'https://' + h + '/x.png'; },
  'image http': (h) => { new Image().src = 'http://' + h + '/x.png'; },
  'image //host': (h) => { new Image().src = '//' + h + '/x.png'; },
  'css url()': (h) => { const d = document.createElement('div'); d.style.cssText = 'width:9px;height:9px;background:url(https://' + h + '/x.png)'; document.body.appendChild(d); },
  font: (h) => { const s = document.createElement('style'), d = document.createElement('div'); s.textContent = '@font-face{font-family:Nx;src:url(https://' + h + '/f.woff2)}'; d.style.fontFamily = 'Nx'; d.textContent = 'x'; document.head.appendChild(s); document.body.appendChild(d); },
  stylesheet: (h) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://' + h + '/x.css'; document.head.appendChild(l); },
  script: (h) => { const s = document.createElement('script'); s.src = 'https://' + h + '/x.js'; document.head.appendChild(s); },
  'import()': (h) => { import('https://' + h + '/x.mjs').catch(() => {}); },
  fetch: (h) => { fetch('https://' + h + '/').catch(() => {}); },
  XMLHttpRequest: (h) => { const x = new XMLHttpRequest(); x.open('GET', 'https://' + h + '/'); x.send(); },
  sendBeacon: (h) => { navigator.sendBeacon('https://' + h + '/', 'x'); },
  WebSocket: (h) => { new WebSocket('wss://' + h + '/'); },
  EventSource: (h) => { const e = new EventSource('https://' + h + '/'); setTimeout(() => e.close(), 200); },
  'WebRTC → RTCPeerConnection': (h) => { const p = new RTCPeerConnection({ iceServers: [{ urls: 'stun:' + h + ':3478' }] }); p.createDataChannel('x'); setTimeout(() => p.close(), 200); },
  Worker: (h) => { window.__nw = new Worker(URL.createObjectURL(new Blob(["fetch('https://" + h + "/').catch(() => {})"], { type: 'text/javascript' }))); },
  audio: (h) => { const a = new Audio('https://' + h + '/x.mp3'); a.preload = 'auto'; a.load(); },
  iframe: (h) => { const f = document.createElement('iframe'); f.src = 'https://' + h + '/'; document.body.appendChild(f); },
  prefetch: (h) => { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = 'https://' + h + '/x'; document.head.appendChild(l); },
  preconnect: (h) => { const l = document.createElement('link'); l.rel = 'preconnect'; l.href = 'https://' + h + '/'; document.head.appendChild(l); },
  'dns-prefetch': (h) => { const l = document.createElement('link'); l.rel = 'dns-prefetch'; l.href = 'https://' + h + '/'; document.head.appendChild(l); },
  icon: (h) => { document.querySelector('link[rel=icon]').href = 'https://' + h + '/f.ico'; },
  'a file outside the game → file:///nx-outside.png': () => { new Image().src = 'file:///nx-outside.png'; },
  'a missing file → nx-missing.png': () => { new Image().src = 'assets/nx-missing.png'; },
  popup: (h) => { window.open('https://' + h + '/'); },
  form: (h) => { const f = document.createElement('form'), i = document.createElement('iframe'); i.name = 'nxf'; f.target = 'nxf'; f.action = 'https://' + h + '/'; document.body.append(i, f); f.submit(); },
  navigation: (h) => { location.href = 'https://' + h + '/'; },
};
async function self(browser, wire) {
  const fails = [], P = await open(browser, {}, { raw: true }), names = Object.keys(KINDS); let first = 0;
  if (P.net.size || wire.hits.length) fails.push('something was caught before the test began: ' + [...P.net, ...wire.hits].join(' | '));
  for (let i = 0; i < names.length; i++) {
    const host = 'k' + i + '.nova-selftest.invalid', want = names[i].split(' → ')[1] || host, has = () => [...P.net, ...wire.hits].some(x => x.includes(want));
    await P.page.evaluate(([src, h]) => { (0, eval)('(' + src + ')')(h); }, [KINDS[names[i]].toString(), host]).catch(() => {});   // the navigation ends the page's context
    for (let t = 0; t < 20 && !has(); t++) await new Promise(r => setTimeout(r, 100));
    if (has()) first++; else fails.push('not caught: ' + names[i]);
  }
  await P.ctx.close(); await new Promise(r => setTimeout(r, 300)); wire.hits.length = 0;   // from here on the proxy must stay silent
  return report('self: every kind of request is caught', fails, first + ' of ' + names.length + ' kinds');
}

// ---- 3. tour: every screen, in real time
const SWEEP = async ([id, skip]) => {              // press each visible button, tab and switch of a screen once (not the way out, not the looks); close what opens over it
  const el = document.getElementById(id), done = {}, wait = (ms) => new Promise(r => setTimeout(r, ms)); let n = 0;
  const key = (b) => [b.id, b.className, b.textContent.replace(/[\d.,]+/g, '#').trim().slice(0, 40), Object.entries(b.dataset).join()].join('|');
  for (let i = 0; i < 300; i++) {
    const b = [...el.querySelectorAll('button, [role=tab], input[type=checkbox]')].find(x => !x.disabled && x.offsetParent && !x.matches('[data-close], .th-back, #setTheme button' + (skip ? ',' + skip : '')) && !done[key(x)]);
    if (!b) break;
    done[key(b)] = 1; b.click(); n++; await wait(20);
    document.querySelectorAll('.screen.overlay:not(.hidden)').forEach(o => { if (o === el || o.id === 'pause') return; const c = o.querySelector('[data-close="' + o.id + '"], #gachaClose'); if (c) c.click(); });
  }
  el.scrollTop = el.scrollHeight; await wait(80);
  return n;
};
async function dataSheet(page) { await press(page, '#settingsBtn'); await page.waitForTimeout(150); await press(page, '#setData'); await page.waitForTimeout(200); }
async function reloadBy(P, sel) {                  // a button that reloads the page (the import and Undo) → did the page start with its storage?
  await Promise.all([P.page.waitForEvent('load', { timeout: 15000 }), press(P.page, sel)]);
  await ready(P.page, P); await P.page.waitForTimeout(2700);
  const had = await P.page.evaluate(() => window.__blank === false); await closeOverlays(P.page); if (!had) blanks++;
  return had;
}
// Headless Chromium can start a file:// reload with an empty localStorage: 10-30 % of them, also on a page without any game code,
// but none in a headed browser or over http. The import is then repeated, so it is always tested; a page that had its storage must show it done
let blanks = 0;
const KINDS_SEEN = new Set(), saw = (list) => { for (const e of list) KINDS_SEEN.add(e.name); return list; };   // the kinds of event any page made
async function importCode(P, code) {               // paste, check, replace, the real reload → what went wrong, or null
  for (let i = 0; i < 8; i++) {
    await dataSheet(P.page); await press(P.page, '#p4xPaste'); await P.page.fill('#p4xCode', code); await press(P.page, '#p4xCheck'); await P.page.waitForTimeout(150);
    const err = await P.page.evaluate(() => (document.getElementById('p4xSum').classList.contains('hidden') ? document.getElementById('p4xErr').textContent : null));
    if (err !== null) return 'the code was refused: ' + err;
    if (!await reloadBy(P, '#p4xGo')) continue;
    const ev = await P.page.evaluate(() => NOVA.p4.anEvents());
    return ev.some(e => e.name === 'xfer' && e.props.op === 'import' && e.props.result === 'ok') ? null : 'no import after the reload: ' + JSON.stringify(ev);
  }
  return 'harness: 8 reloads in a row started without the storage';
}
async function tour(browser) {
  const fails = [], f = (m) => fails.push(m), vet = Object.assign({}, SV.FIXTURES.find(x => x.name === 'veteran').store), K2 = 'nova_survivor_save_v2';
  if (args.look) vet[K2] = Object.assign({}, typeof vet[K2] === 'string' ? JSON.parse(vet[K2]) : vet[K2], { theme: args.look });   // the whole tour in Comic or Tarot
  const P = await open(browser, vet, { raw: true }), page = P.page, wait = (ms) => page.waitForTimeout(ms);
  let n = 0; const ev = [];
  const drain = async (what) => {                  // the events and counters so far: a reload clears both
    ev.push(...saw(await page.evaluate(DRAIN))); const s = await page.evaluate(() => NOVA.p4.anStats());
    if (s.dropped || s.sent || s.queued) f(what + ': ' + JSON.stringify(s) + ' (want 0 dropped, queued and sent)');
  };
  const step = async (what, fn) => { try { await fn(); await drain(what); } catch (e) { f(what + ': ' + e.message.split('\n')[0]); } };
  const expect = async (what, want) => { if (!await until(page, want)) f(what + ': the game is in "' + await state(page) + '", not ' + want); };
  await wait(2700);
  await step('the boot popups', async () => {      // one after the other: the daily reward waits until the notice is closed
    if (!await shown(page, 'p35Notice')) f('no 2.2 notice'); if (await shown(page, 'daily')) f('the daily reward opened over the notice');
    await press(page, '#p35NoticeOk'); await wait(1500); if (!await shown(page, 'daily')) f('no daily reward after the notice'); await press(page, '#dailyClaim'); await wait(300); await closeOverlays(page);
  });
  // a run, in real time (sound on): pause and what opens from it, a level-up, a cache, the finale, Endless, a death, the ad, the results
  await page.evaluate(() => { NOVA.save.muted = 0; });
  await step('the run', async () => {
    await page.click('#playBtn'); await expect('PLAY', 'play');
    await page.evaluate(() => { NOVA.G.player.invuln = 1e9; }); await wait(2500);
    if (!await pause(page)) f('pause: the game is in "' + await state(page) + '"'); await wait(200);
    for (const [b, id] of [['pauseBuildBtn', 'buildView'], ['pauseStatsBtn', 'stats'], ['pauseGoalsBtn', 'goals'], ['pauseSettingsBtn', 'settings']]) {
      await press(page, '#' + b); await wait(200); n += await page.evaluate(SWEEP, [id, '#setData, #runLogExport']); await closeOverlays(page);
    }
    if (await state(page) === 'pause') await press(page, '#resumeBtn');
    await expect('Resume', 'play');
    await page.evaluate(() => { const p = NOVA.G.player; p.invuln = 1e9; NOVA.G.gems.push({ x: p.x, y: p.y, vx: 0, vy: 0, xp: p.xpNext * 1.2, r: 5 }); });
    await expect('level-up', 'levelup'); await wait(700);
    for (const b of ['#rerollBtn', '#lockBtn', '#cards .card', '#banishBtn', '#cards .card']) { await page.evaluate((s) => { const e = document.querySelector(s); if (e && !e.disabled) e.click(); }, b); await wait(350); }
    await expect('a Banish ends the level-up', 'play'); await page.evaluate(() => { const p = NOVA.G.player; NOVA.G.gems.push({ x: p.x, y: p.y, vx: 0, vy: 0, xp: p.xpNext * 1.2, r: 5 }); }); await expect('the next level-up', 'levelup'); await wait(500); await pickCards(page); await expect('a card', 'play');
    await page.evaluate(() => NOVA.p2.openCache('S')); await expect('a cache', 'cache'); await wait(1200); await pickCards(page); await expect('a cache card', 'play');
    await page.evaluate(() => { const G = NOVA.G; G.player.invuln = 1e9; G.wave = 39; G.waveT = 0; NOVA.advanceWave(); for (const e of G.enemies.slice()) if (e.boss && !e.dead) NOVA.killEnemy(e); NOVA.step(1 / 60, 2); NOVA.expShowVictory(); });
    await expect('wave 40 cleared', 'victory'); await wait(900);
    await press(page, '#vEndless'); await expect('Endless', ['cache', 'play']); await wait(1200); await pickCards(page); await expect('the finale cache', 'play');
    await wait(1200); if (!await die(page)) f('a death: the game is in "' + await state(page) + '"'); await wait(400);
    await press(page, '#adReviveBtn'); await wait(500); if (!await shown(page, 'adOverlay')) f('the revive shows no ad');
    await expect('the revive ad', ['play', 'levelup', 'cache']); await pickCards(page); await wait(800);
    if (!await pause(page)) f('pause after the revive: the game is in "' + await state(page) + '"'); await wait(300); await press(page, '#quitBtn'); await expect('End Run', 'gameover'); await wait(400);
    await press(page, '#claimBtn'); await expect('Collect', 'menu'); await wait(900); await closeOverlays(page); await wait(ASK_MS);
  });
  await step('a Hardpoint', async () => {           // spending coins takes a second tap, which the sweeps below do not make
    await page.evaluate(() => { const P = NOVA.save.p35; NOVA.save.coins += 1e6; P.hp.a = 0; P.abil.eq[1] = null; NOVA.persist(); }); await press(page, '#metaBtn');   // 3.5: this pilot owns all five slots: one is for sale again await wait(200);
    for (let i = 0; i < 2; i++) { await press(page, '#metashop [data-hp]:not([disabled])'); await wait(400); }
    await closeOverlays(page);
  });
  await step('the weekly', async () => {           // 4.3: a rival's code, a short run, its results and Share; Collect comes back to the tab
    await press(page, '#goalsBtn'); await press(page, '#weekTab'); await wait(200);
    const code = await page.evaluate(() => { const W = NOVA.p4.weekly, k = W.setup(); return W.encode({ id: k.id, gen: k.gen, setup: k.hash, ship: k.ship, cleared: false, w: 21, t: 700, k: 900, cs: 'RIVAL', cc: 0, wpn: [{ key: 'blaster', lv: 7, evo: false, fork: null }] }); });
    await press(page, '[data-wk="paste"]'); await page.fill('#p4wIn', code); await press(page, '[data-wk="add"]'); await wait(200);
    if (!await page.evaluate(() => NOVA.p4.weekly.rivals().some(r => r.cs === 'RIVAL'))) f('the pasted result is not in the rivals\' list');
    await press(page, '[data-wk="fly"]'); await expect('FLY THIS WEEK', 'play'); await wait(1500);
    if (!await die(page)) f('the weekly: the game is in "' + await state(page) + '"'); await wait(400);
    if (!await shown(page, 'goWeek')) f('no weekly result on the results card'); else { await press(page, '#goShare'); await wait(250); }
    await press(page, '#claimBtn'); await expect('Collect', 'menu'); await wait(700); if (!await shown(page, 'weekPane')) f('Collect did not come back to the Weekly tab');
    await closeOverlays(page);
  });
  await step('the Flight Log', async () => { await press(page, '#hangarBtn'); await wait(150); await press(page, '#p4LogBtn'); await wait(250); n += await page.evaluate(SWEEP, ['flightLog', '']); await closeOverlays(page); });
  // the menu's screens
  for (const [b, id] of [['hangarBtn', 'hangar'], ['metaBtn', 'metashop'], ['goalsBtn', 'goals'], ['statsBtn', 'stats'], ['rungSetupBtn', 'runSetup'], ['settingsBtn', 'settings'], ['premiumBtn', 'premiumshop']]) await step(id, async () => {
    await press(page, '#' + b); await wait(200); n += await page.evaluate(SWEEP, [id, '#setData, [data-wk="fly"]']); await wait(id === 'premiumshop' ? 900 : 60); await closeOverlays(page);
  });
  await step('the maps', async () => {             // 3.0: the row above PLAY, the sheet and both maps
    await press(page, '#mapOpen'); await wait(250); n += await page.evaluate(SWEEP, ['mapsSheet', '']); await closeOverlays(page);
    for (const b of ['#mapPrev', '#mapNext', '#mapPrev']) { await press(page, b); await wait(80); }
    if (await page.evaluate(() => NOVA.p5.sel()) !== 'frontier') f('the map row did not come back to the Frontier');
  });
  await step('the looks', async () => {            // 3.2: every page once in Comic and once in Tarot, with their pictures and fonts, and back
    await page.evaluate(() => { NOVA.p3b.grantUnlock('look', 'comic', 'clear'); NOVA.p3b.grantUnlock('look', 'tarot', 'clear'); });   // 3.5: this pilot has not earned them
    for (const th of ['comic', 'tarot', ''].concat(args.look || [])) {
      await page.evaluate(() => document.getElementById('settingsBtn').click()); await page.evaluate((t) => document.querySelector('#setTheme [data-thm="' + t + '"]').click(), th);
      await page.waitForFunction((t) => NOVA.theme.get() === t && !NOVA.theme.turning(), th, { timeout: 5000 }); await closeOverlays(page);
      if (th) for (const b of ['hangarBtn', 'metaBtn', 'goalsBtn', 'statsBtn', 'rungSetupBtn', 'premiumBtn', 'mapOpen']) { await page.evaluate((i) => document.getElementById(i).click(), b); await wait(250); await closeOverlays(page); }
    }
  });
  await step('the ability picker', async () => { await press(page, '#statsBtn'); await wait(150); await press(page, '#abilSlots button'); await wait(200); n += await page.evaluate(SWEEP, ['abilPick', '']); await closeOverlays(page); });
  // Data & privacy: copy, a file, a broken code, the import, Undo (both reload)
  await step('the transfer', async () => {
    const code = await page.evaluate(() => { const c = NOVA.p4.xferEncode(true); NOVA.save.coins += 1; NOVA.persist(); return c; });
    await dataSheet(page); await press(page, '#p4xCopy'); await wait(200);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), press(page, '#p4xFile')]); if (!dl) f('Save as file: no download');
    await press(page, '#p4xPaste'); await page.fill('#p4xCode', 'hello'); await press(page, '#p4xCheck');
    await closeOverlays(page); await drain('the code'); const err = await importCode(P, code); if (err) { f(err); return; }
    if (args.look && await page.evaluate(() => NOVA.theme.get()) !== args.look) f('the look was lost on the way');   // here: importCode() repeats a reload that started without the storage
    await drain('the import'); await dataSheet(page); await press(page, '#p4xUndo'); await wait(100);
    if (await reloadBy(P, '#p4xUndoGo') && !await page.evaluate(() => NOVA.p4.anEvents().some(e => e.name === 'xfer' && e.props.op === 'undo' && e.props.result === 'ok'))) f('Undo: no undo after the reload');
  });
  const all = await page.evaluate(() => [...document.querySelectorAll('.screen')].map(e => e.id)), miss = all.filter(x => x !== 'p4Consent' && !P.screens.has(x));
  if (miss.length) f('never shown: ' + miss.join(', ') + ' (a new screen needs its step in this tour)');
  if (P.screens.has('p4Consent')) f('the consent prompt was shown without a provider');
  const own = single ? 1 : 21;                     // index.html, style.css, themes.css, 11 scripts, 6 fonts (4 of them of the looks), the splash image: the log is not blind
  if (P.files.size < own) f('the request log saw only ' + P.files.size + ' of the game\'s own files (want ' + own + ')');
  const sinkId = await page.evaluate(() => window.P4AnSink && window.P4AnSink.id); if (sinkId !== null) f('the sink is "' + sinkId + '", not the no-op');
  for (const x of new Set(badEvents(ev))) f(x);
  await finish(P, fails);
  return report('tour' + (args.look ? ' in ' + args.look : '') + ': every screen, 0 requests', fails, (all.length - 1) + ' screens, ' + n + ' buttons, ' + ev.length + ' events, ' + P.files.size + ' own files');
}

// ---- 4. runs: 12 full runs (bot.js's mid35 profile), each with everything 4.2.5 names
const DRAIN = () => { const a = NOVA.p4.anEvents(); NOVA.p4.anTap(false); NOVA.p4.anTap(true); return a; };   // the tap keeps the last 100: emptied at every step
async function botRun(browser, seed, tot) {
  const fails = [], f = (m) => fails.push('seed ' + seed + ': ' + m), P = await open(browser, {}, { hash: '#seed=' + seed, bot: true }), page = P.page, wait = (ms) => page.waitForTimeout(ms), ev = [];
  const drain = async () => { const a = await page.evaluate(DRAIN); ev.push(...a); return a; };
  const quiet = async (when) => { const s = await page.evaluate(() => NOVA.p4.anStats()); if (s.dropped || s.queued || s.sent) f(when + ': ' + JSON.stringify(s) + ' (want 0 dropped, queued and sent)'); };
  const boot = await drain(); if (boot.filter(e => e.name === 'app_open').length !== 1) f('app_open at boot: ' + JSON.stringify(boot));
  await page.evaluate(() => {                      // mid35 (bot.js): meta 15, three ships, Hardpoints 1/1/1, Tempest 4 + Chrono 3
    window.requestAnimationFrame = (cb) => { window.__frameCb = cb; return 0; };
    const s = NOVA.save; for (const k of ['might', 'vitality', 'swift', 'haste', 'magnet', 'greed']) s.meta[k] = 15;
    s.muted = 1; s.ship = 'vanguard'; for (const k of ['reaper', 'bastion']) NOVA.p35.give('ship', k); for (const t of ['w', 'p', 'a']) NOVA.p35.give('hp', t);
    [['tempest', 4], ['chrono', 3]].forEach(([k, L], i) => { NOVA.p35.give('ability', k); NOVA.p35.level(k, L); NOVA.p35.equip(i, k); });
  });
  // the menus, the Store (buy + restore), an export
  for (const b of ['hangarBtn', 'metaBtn', 'goalsBtn', 'statsBtn', 'settingsBtn']) {
    await page.click('#' + b); await wait(120);
    await page.evaluate(() => document.querySelectorAll('.screen.overlay:not(.hidden)').forEach(o => { o.querySelectorAll('[data-tab]').forEach(t => t.click()); o.scrollTop = o.scrollHeight; })); await wait(60); await closeOverlays(page);
  }
  await page.click('#premiumBtn'); await wait(200); await press(page, '#iapList [data-p35buy="ffPack"]'); await wait(700); await press(page, '#premiumshop [data-p4restore]'); await wait(700); await closeOverlays(page);
  await dataSheet(page); await press(page, '#p4xCopy'); await wait(200); await press(page, '#p4xFile'); await wait(200); await closeOverlays(page);
  const code = await page.evaluate(() => NOVA.p4.xferEncode(false)), pre = await drain();
  for (const [name, k, want] of [['store_view', 'from', 'menu'], ['store_buy', 'result', 'ok'], ['store_restore', 'result', null], ['xfer', 'op', 'export']]) if (!pre.some(e => e.name === name && (want === null || e.props[k] === want))) f('no ' + name + ' ' + (want || '') + ' event');
  // the run: one real frame per wave, a death on wave 3 + seed % 5 → the revive ad, then on to its end
  const map = ['veil', 'frontier', 'line', 'frontier'][seed % 4]; await page.evaluate((m) => { NOVA.p5.force(m); }, map);   // 3.0, 3.1: every fourth run flies the Veil, every fourth the bonus map
  await page.evaluate(RESEED, seed); await page.click('#playBtn'); await wait(60);
  const dieAt = 3 + seed % 5; let revived = false, last = null, waves = 0;
  for (; waves < 60; waves++) {
    last = await page.evaluate((o) => window.__BOT.runWave(o), { dt: 1 / 60, maxWaveTime: 360, policy: 4, onVictory: 'extract', ultPolicy: 'normal', wpnFill: 'five' });
    await page.evaluate(() => { const G = NOVA.G, s = G.state; if (s !== 'play') return; G.state = 'pause'; if (window.__frameCb) window.__frameCb(performance.now()); G.state = s; });
    if (last.extracted || last.stalled) break;
    if (!revived && (last.died || last.wave >= dieAt)) {
      if (!last.died && !await die(page)) { f('the death at wave ' + last.wave + ' did not end the run'); break; }
      await press(page, '#adReviveBtn'); await wait(400); if (!await shown(page, 'adOverlay')) f('the revive shows no ad');
      if (!await until(page, ['play', 'levelup', 'cache'])) { f('the revive ad did not revive'); break; }
      revived = true; continue;
    }
    if (last.died) break;
  }
  if (await state(page) !== 'gameover') await die(page);
  if (!revived) f('no revive ad in this run');
  const mid = await drain(), rs = mid.find(e => e.name === 'run_start'); if (!rs) f('no run_start'); else if (rs.props.map !== map) f('run_start names the map ' + rs.props.map + ', not ' + map);
  if (!mid.some(e => e.name === 'ad_show' && e.props.result === 'rewarded')) f('no ad_show event');
  await press(page, '#claimBtn'); await until(page, 'menu'); await wait(900); await closeOverlays(page); await wait(ASK_MS);
  const end = await drain(), rec = await page.evaluate(() => { const l = NOVA.runLog(); return l[l.length - 1] || null; });
  if (!rec) f('no run-log record');
  else {                                           // the tap's tail against the record (a long run has more than 100 events)
    const got = end.filter(e => RUN_EV.includes(e.name)), want = eventsOf(rec), tail = want.slice(-got.length);
    if (!got.length || (got.length !== want.length && end.length < 100)) f(got.length + ' run events for ' + want.length + ' in the record');
    const i = got.findIndex((e, k) => !eq([e.name, e.props], [tail[k].name, tail[k].props])); if (i >= 0) f('event ' + i + ' ' + JSON.stringify(got[i]) + ' but the record says ' + JSON.stringify(tail[i]));
  }
  await quiet('after the run');
  if (ev.some(e => e.name === 'perf')) f('a perf event without a provider');
  const err = await importCode(P, code); if (err) f(err);   // the code from before the run, through the sheet
  await drain();
  await quiet('at the end');
  const end2 = await page.evaluate((fn) => ({ keys: (0, eval)('(' + fn + ')')(), sid: NOVA.save.sid, c: NOVA.save.consent, chk: NOVA.p4.check() }), STORED.toString());
  if (end2.keys.length) f('events in localStorage: ' + end2.keys.join(', '));
  if (!eq(end2.c, { an: 'unset', at: 0, prov: null })) f('the consent record changed: ' + JSON.stringify(end2.c));
  if (!end2.chk.ok) f('check: ' + end2.chk.problems.join('; '));
  if (P.screens.has('p4Consent')) f('the consent prompt was shown');
  for (const x of badEvents(ev, end2.sid)) f(x);
  for (const e of saw(ev)) tot.by[e.name] = (tot.by[e.name] || 0) + 1;
  tot.ev += ev.length; tot.out.push(seed + ':' + (rec ? rec.out + ' w' + rec.ew : '?'));
  const own = []; await finish(P, own); for (const x of own) f(x);
  return fails;
}
async function runs(browser) {
  const tot = { ev: 0, by: {}, out: [] }, fails = (await pool(seeds.map(s => () => botRun(browser, s, tot).catch(e => ['seed ' + s + ': ' + e.message.split('\n')[0]])), 3)).flat();
  console.log('  runs ' + tot.out.sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).join(', ') + '\n  events ' + Object.keys(tot.by).sort().map(k => k + ' ' + tot.by[k]).join(', '));
  return report('runs: 0 requests, the prompt never shown, 0 events dropped', fails, seeds.length + ' runs, ' + tot.ev + ' events checked');
}

// ---- 5. sink: who gets events, and when
const STUB = () => {                               // a provider's file, before game.js. It stays: a real one that index.html loads cannot replace it, so it never sends here
  window.__S = [];
  const stub = { id: 'stub', send(b) { window.__S.push(JSON.parse(JSON.stringify(b))); return window.__R ? window.__R() : Promise.resolve({ ok: true }); } };
  Object.defineProperty(window, 'P4AnSink', { get: () => stub, set() {} });
};
async function shortRun(page, ms) {                // a run of a few real seconds, a death, Collect
  await page.click('#playBtn'); await page.waitForTimeout(ms || 400); await die(page); await page.waitForTimeout(150);
  await press(page, '#claimBtn'); await until(page, 'menu');
}
const SINK = () => ({ st: NOVA.p4.anStats(), S: window.__S.map(b => b.length), flat: [].concat(...window.__S), c: NOVA.save.consent });
async function sinkNull(browser) {                 // no provider: a sink file, a stored "granted" and three runs change nothing
  const fails = [], f = (m) => fails.push('no provider: ' + m), P = await open(browser, { [SV.KEY]: { coins: 500, consent: { an: 'granted', at: 1, prov: 'Stub' } } }, { init: STUB, provider: null }), page = P.page;
  for (let i = 0; i < 3; i++) await shortRun(page, 1300);
  await page.waitForTimeout(ASK_MS);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(200);
  const a = await page.evaluate(SINK); if (a.S.length || a.st.sent || a.st.queued || a.st.dropped) f('the sink got ' + JSON.stringify([a.S, a.st]));
  if (a.c.an !== 'granted' || a.c.prov !== 'Stub') f('harness: the stored yes is not there ' + JSON.stringify(a.c));   // or this checks nothing
  if (P.screens.has('p4Consent')) f('the prompt was shown');
  await dataSheet(page); const t = await page.evaluate(() => document.getElementById('p4AnBox').innerText.trim());
  if (t !== 'Off. This build has no analytics: nothing leaves your device.' || await page.evaluate(() => !!document.getElementById('p4AnSwitch'))) f('Settings says ' + JSON.stringify(t));
  await finish(P, fails, 'no provider');
  return fails;
}
async function sinkOn(browser) {                   // the soft launch's build: P4_AN_PROVIDER = 'Stub'
  const fails = [], f = (m) => fails.push('provider: ' + m), P = await open(browser, {}, { init: STUB, provider: 'Stub' }), page = P.page, get = () => page.evaluate(SINK);
  const equip = (n) => page.evaluate((k) => { NOVA.p35.give('ability', 'tempest'); for (let i = 0; i < k; i++) NOVA.p35.equip(0, i % 2 ? null : 'tempest'); }, n);
  const hide = () => page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); return new Promise(r => setTimeout(r, 60)); });
  if (P.screens.has('p4Consent')) f('the prompt was shown at boot');
  await shortRun(page, 1300); let a = await get();
  if (a.S.length || a.st.queued) f('events before the answer ' + JSON.stringify([a.S, a.st]));
  if (!await asked(page)) f('no prompt after the first run');
  else { const b = await page.evaluate(() => document.getElementById('p4ConsentBody').textContent); if (!b.includes('(runs, choices, performance) with Stub.')) f('the prompt says ' + b); await page.waitForTimeout(900); await page.click('#p4ConsentYes'); }   // 900 ms: P4_AN_GUARD
  a = await get(); if (a.c.an !== 'granted' || a.c.prov !== 'Stub' || a.S.length) f('after the yes ' + JSON.stringify([a.c, a.S]));
  await shortRun(page, 2600); await page.waitForTimeout(100); a = await get();   // a run's events arrive at its end, whole
  const names = a.flat.map(e => e.name); for (const w of ['run_start', 'run_end', 'perf']) if (names.filter(x => x === w).length !== 1) f('after a run the sink got ' + names.join(', ') + ' (want one ' + w + ')');
  if (a.st.sent !== a.flat.length || a.st.queued || a.st.dropped) f('after a run ' + JSON.stringify([a.st, a.S]));
  for (const x of badEvents(saw(a.flat), await page.evaluate(() => NOVA.save.sid))) f(x);
  // the queue: 200 at most, in memory only, flushed when the app is hidden; a batch the sink refuses is kept, in order, once
  const n0 = a.flat.length; await equip(206); a = await get(); const q = a.st.queued, drop = a.st.dropped;
  if (q !== 200 || drop < 6 || a.flat.length !== n0) f('206 events more: ' + JSON.stringify(a.st) + ' (want 200 queued, the oldest dropped, nothing sent yet)');
  const keys = await page.evaluate(STORED); if (keys.length) f('events in localStorage: ' + keys.join(', '));
  for (const [why, r] of [['ok:false', "() => Promise.resolve({ ok: false })"], ['a rejection', "() => Promise.reject(new Error('x'))"], ['a throw', "() => { throw new Error('x'); }"], ['nonsense', '() => 7']]) {
    await page.evaluate((s) => { window.__R = (0, eval)('(' + s + ')'); window.__S.length = 0; }, r); await hide(); a = await get();
    if (a.st.queued !== q || a.st.sent !== n0) f('after ' + why + ' from the sink: ' + JSON.stringify(a.st) + ' (want the queue kept)');
  }
  await page.evaluate(() => new Promise(done => {   // refused late, so it comes back to a queue that holds 3 new events
    window.__R = () => new Promise(r => setTimeout(() => r({ ok: false }), 30)); document.dispatchEvent(new Event('visibilitychange'));
    for (let i = 0; i < 3; i++) NOVA.p35.equip(0, i % 2 ? null : 'tempest');
    setTimeout(done, 120);
  }));
  a = await get(); if (a.st.queued !== q || a.st.dropped !== drop + 3 || a.st.sent !== n0) f('a refused batch and 3 new events: ' + JSON.stringify(a.st) + ' (want 200 queued, the 3 oldest dropped and counted)');
  await page.evaluate(() => { window.__R = null; window.__S.length = 0; }); await hide(); a = await get();
  if (a.S.length !== 1 || a.S[0] !== q || a.st.queued || a.st.sent !== n0 + q) f('the kept batch ' + JSON.stringify([a.S, a.st]));
  for (const x of badEvents(saw(a.flat))) f(x);
  // the Settings switch: off ends it at once (what waited is dropped unsent), on starts it again
  await equip(3); await dataSheet(page); if (!await page.evaluate(() => document.getElementById('p4AnSwitch').checked)) f('the switch is off after a yes');
  await press(page, '#p4AnSwitch'); await equip(3); await hide(); a = await get();
  if (a.c.an !== 'denied' || a.st.queued || a.S.length !== 1) f('switched off ' + JSON.stringify([a.c, a.st, a.S]));
  await press(page, '#p4AnSwitch'); await equip(2); a = await get(); if (a.c.an !== 'granted' || a.st.queued < 2) f('switched on again ' + JSON.stringify([a.c, a.st]));
  const store = await page.evaluate(() => { NOVA.persist(); const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; }), sid = JSON.parse(store[SV.KEY]).sid;
  await finish(P, fails, 'provider');
  // the same device in a build with another provider: the yes was not for it, so the player is asked again
  const Q = await open(browser, store, { init: STUB, provider: 'Other' }); a = await Q.page.evaluate(SINK);
  if (!sid || await Q.page.evaluate(() => NOVA.save.sid) !== sid || JSON.parse(store[SV.KEY]).consent.an !== 'granted') f('harness: not the same device with its yes');   // or this checks nothing
  if (a.c.an !== 'unset' || a.c.prov !== null) f('a new provider keeps the old answer ' + JSON.stringify(a.c));
  await shortRun(Q.page, 1300); if (!await asked(Q.page)) f('a new provider does not ask'); else { await Q.page.waitForTimeout(900); await Q.page.click('#p4ConsentNo'); }
  await shortRun(Q.page, 1300); await Q.page.waitForTimeout(ASK_MS); a = await Q.page.evaluate(SINK);
  if (a.c.an !== 'denied' || a.c.prov !== 'Other' || a.S.length || a.st.queued || a.st.sent || await shown(Q.page, 'p4Consent')) f('after "No thanks" ' + JSON.stringify([a.c, a.S, a.st]));
  await finish(Q, fails, 'another provider');
  return fails;
}
async function sink(browser) {
  const fails = (await pool([() => sinkNull(browser), () => sinkOn(browser)], 2)).flat();
  return report('sink: nothing without a provider; with one only after a yes, from memory, kept on failure, ended by the switch', fails);
}

(async () => {
  const t0 = Date.now(), on = (g) => !only || only.includes(g); let bad = 0;
  if (on('static')) bad += staticScan();
  if (['self', 'tour', 'runs', 'sink'].some(on)) {
    const wire = await tripwire(), browser = await chromium.launch({ proxy: { server: 'http://127.0.0.1:' + wire.port } });
    if (on('self')) bad += await self(browser, wire);
    for (const [g, fn] of [['tour', tour], ['runs', runs], ['sink', sink]]) if (on(g)) bad += await fn(browser);
    await browser.close(); if (blanks) console.log('  (harness: headless Chromium started ' + blanks + ' file:// reloads without the storage; those imports were repeated)');
    bad += report('proxy: nothing reached it' + (on('self') ? ' after the self-test' : ''), [...new Set(wire.hits)]);
    if (args.kinds) fs.writeFileSync(args.kinds, JSON.stringify({ all: Object.keys(SCHEMA), seen: [...KINDS_SEEN] }));   // tools/regress.js: the groups run side by side, it adds the kinds up
    if (!only) { const none = Object.keys(SCHEMA).filter(k => !KINDS_SEEN.has(k)); bad += report('events: the game made every kind in the table', none.map(k => 'never made: ' + k), KINDS_SEEN.size + ' kinds'); }
  }
  console.log(`net: ${bad ? bad + ' FAILED' : 'all PASS'} (${file}, ${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
