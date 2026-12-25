#!/usr/bin/env node
// Billing harness (Phase 4 spec docs/phase4-breadth-and-cadence.md 4.1.11 / 4.1.12, Part A1). Fresh pages over file://, each
// on its own localStorage: every simulated outcome of 4.1.2 for each SKU (ok, cancelled, pending → granted 5 s later,
// unavailable, error), the flows (the upgrade path and its pause after an Ad-Free refund, a page killed between persist and
// finish, a purchase the game never saved, a pending purchase across a restart, Restore's other answers and the 2.3 gate, a
// provider loaded before game.js, a store that still lists a refunded purchase), Restore on a cleared save with the same simulated
// account, refunds of each SKU and of the grandfathered entries, and the revive ad (the only placement; also one that never answers). Asserts the ledger (NOVA.p4.ent), the 2.2 mirrors, the
// simulated store account and the exact toast and notice texts. Fails on any console / page error and on any network request.
//   node tools/bot/billing.js [--root DIR] [--file index.html] [--only outcomes,flows,restore,revoke,ads]
// --file nova-survivor.html runs the pages on the single-file build (the release check over file://).
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const args = {};
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) args[process.argv[i].slice(2)] = process.argv[++i];
const root = path.resolve(args.root || path.join(__dirname, '..', '..'));
const only = args.only ? String(args.only).split(',') : null;
const file = args.file || 'index.html';
const KEY = 'nova_survivor_save_v2', SIM = 'nova_simstore_v1';
const SHIPS = ['vanguard', 'reaper', 'bastion', 'specter', 'sovereign'];
const TXT = {   // 4.1.5 / 4.1.6 / 4.1.7, exact
  ok: (n) => n + ' unlocked (simulated)', okReal: (n) => n + ' unlocked — thank you!', granted: (n) => n + ' unlocked — thank you!',
  pending: (n) => 'Payment pending. ' + n + ' unlocks when the store confirms it.',
  unavailable: "The store isn't available right now. Try again later.", error: "The purchase didn't go through. Try again later.",
  restored: (a) => 'Restored: ' + a.join(', ') + '.', none: 'No purchases to restore on this account.', fail: "Couldn't reach the store. Try again later.",
  rvkTitle: 'A purchase was refunded', rvkBody: (n) => n + ': its benefit is off on this device. Everything you earned in play stays yours.',
  adClosed: 'Ad closed early — no reward.', adNone: 'No ad available right now. Try again in a minute.', revive: 'Free revive!',
  gate: 'Restart NOVA to finish the 2.3 update first',
};
const DISCLAIMER = 'Purchases and ads are simulated in this build. NOVA has no premium currency and sells no coins: coins are earned by playing. Money buys only the passes above and the speeds above real time.';
const ALL_TXT = (n) => [TXT.ok(n), TXT.granted(n), TXT.pending(n), TXT.unavailable, TXT.error];
// The four SKUs on sale (4.1.3): Store row index, the row's data-p35buy key, the name, the price, what owning it derives
const SKUS = [
  { sku: 'nova.adfree', idx: 0, key: 'adFree', name: 'Ad-Free Pass', price: '$3.99', own: { adFree: 1, supporter: 0, ff: 0, x2: 0 } },
  { sku: 'nova.supporter', idx: 1, key: 'supporter', name: 'Supporter Pack', price: '$4.99', own: { adFree: 1, supporter: 1, ff: 0, x2: 0 } },
  { sku: 'nova.supporter.upgrade', idx: 1, key: 'supporter', name: 'Supporter Pack', price: '$0.99', pre: 'nova.adfree', own: { adFree: 1, supporter: 1, ff: 0, x2: 0 } },
  { sku: 'nova.ffpack', idx: 2, key: 'ffPack', name: 'Fast Forward Pack', price: '$2.99', own: { adFree: 0, supporter: 0, ff: 1, x2: 0 } },
];
const OUTCOMES = ['ok', 'cancelled', 'pending', 'unavailable', 'error'];
// 2.1-shaped saves (no p35v / p4v): the 2.2 and 2.3 migrations run on the first boot
const X2 = { saveVer: 2, coins: 5000, gems: 0, p2w: { coinDoubler: 1, speedPlus: 0 }, ships: ['vanguard'], ship: 'vanguard', muted: 1,
  lifeStats: { kills: 300, coins: 2500, bosses: 0, runs: 3, bestTime: 200, bestLevel: 9, bestWeapons: 3, bestWave: 8 } };
const SUPX2 = Object.assign({}, X2, { coins: 1000, adFree: 1, supporter: 1 });   // grandfathered Supporter + Ad-Free + ×2 Coins
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const raw = (o) => { const r = {}; for (const k in o) r[k] = typeof o[k] === 'string' ? o[k] : JSON.stringify(o[k]); return r; };

// ---- one boot: a fresh context seeded once (window.name), toasts recorded from the start (window.__T), an optional
// provider file loaded before game.js (stub), an optional __failAt. The menu is cleared of the boot's popups.
async function open(browser, store, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 430, height: 880 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), P = { ctx, page, errors: [], net: [] };
  page.on('pageerror', e => P.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') P.errors.push('console: ' + m.text()); });
  page.on('request', r => { if (!/^(file|data|blob|about):/i.test(r.url())) P.net.push(r.url()); });
  await page.addInitScript(([st, stub, failAt]) => {
    try { if (window.name !== 'bl') { window.name = 'bl'; localStorage.clear(); for (const k in st) localStorage.setItem(k, st[k]); } } catch (_) {}
    window.__T = [];
    new MutationObserver(rs => { for (const r of rs) if (r.target && r.target.id === 'toast' && r.addedNodes.length) window.__T.push(r.target.textContent.replace(/\s+/g, ' ').trim()); })
      .observe(document, { childList: true, subtree: true });
    if (failAt) window.NOVA = { p4: { __failAt: failAt } };
    if (stub) new Function(stub)();              // a provider file loaded before game.js (README guide, 4.1.9)
  }, [raw(store || {}), o.stub || null, o.failAt || null]);
  await page.goto('file://' + path.join(root, file));
  const up = await page.waitForFunction(() => !!(window.NOVA && NOVA.p4 && NOVA.save && typeof NOVA.p4.ent === 'function'), null, { timeout: 20000 }).then(() => true, () => false);
  if (!up) throw new Error('the game did not come up in 20 s' + (P.errors.length ? ': ' + P.errors.join(' | ') : ''));
  await page.waitForTimeout(o.wait || 2700);       // the splash, the 2.2 notice (1.5 s) and the login popup (1.8 s) are up
  await dailyUp(page, !!o.refund);
  await closeOverlays(page, !!o.refund);
  if (!o.keepT) await page.evaluate(() => { window.__T.length = 0; });
  return P;
}
// The login popup waits while another notice is up and tries again a second later: close what is in its way until it has come.
// refund: a refund notice is due 2.5 s after the start. It is what the check wants to see: a sweep that comes late must not close it.
async function dailyUp(page, refund) {
  for (let i = 0; i < 60; i++) {
    const done = await page.evaluate((refund) => { const d = document.getElementById('daily'), n = document.getElementById('p35Notice'); if (refund && !n.classList.contains('hidden') || !d || !d.classList.contains('hidden') || NOVA.G.state !== 'menu' || NOVA.loginDayIndex() === null) return true;
      document.querySelectorAll('.screen.overlay:not(.hidden) [data-close]').forEach(b => { if (b.dataset.close !== 'premiumshop') b.click(); }); return false; }, refund);
    if (done) return; await page.waitForTimeout(100);
  }
}
async function closeOverlays(page, refund) {
  for (let i = 0; i < 2; i++) {
    await page.evaluate((refund) => document.querySelectorAll('[data-close]').forEach(b => { const el = document.getElementById(b.dataset.close);
      if (el && !el.classList.contains('hidden') && el.id !== 'premiumshop' && !(refund && el.id === 'p35Notice')) b.click(); }), !!refund);
    await page.waitForTimeout(120);
  }
}
const dump = (page) => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const store = async (P) => { await P.page.click('#premiumBtn'); await P.page.waitForTimeout(250); };
const clearT = (P) => P.page.evaluate(() => { window.__T.length = 0; });
// everything a check reads, in one evaluate
const ST = () => {
  const s = NOVA.save, p = s.p2w || {}, E = NOVA.p4.ent(), el = document.getElementById('p35Notice');
  const rows = [...document.querySelectorAll('#iapList .shop-item')].map(r => { const b = r.querySelector('button');
    return { h: r.querySelector('h4').textContent.replace(/\s+/g, ' ').trim(), b: b.textContent.trim(), dis: b.disabled, pend: !!r.querySelector('.p4-pend'), d: r.querySelector('p').textContent.trim() }; });
  let stored = null; try { stored = JSON.parse(localStorage.getItem('nova_survivor_save_v2')); } catch (_) {}
  return { E, own: E.own, m: { adFree: s.adFree, supporter: s.supporter, x2: p.coinDoubler, sp: p.speedPlus }, speedSel: s.speedSel, coins: s.coins,
    paints: ((s.unlocks || {}).paint || []).slice(), paintSel: Object.assign({}, s.paintSel), log: (s.unlockLog || []).slice(-20),
    acct: NOVA.p4.simAccount(), check: NOVA.p4.check(), T: window.__T.slice(), rvk: ((s.p4 && s.p4.dev && s.p4.dev.rvk) || []).slice(),
    storedRvk: stored && stored.p4 && stored.p4.dev ? stored.p4.dev.rvk : null, storedEnt: stored ? stored.ent : null,
    notice: { vis: !el.classList.contains('hidden'), title: document.getElementById('p35NoticeTitle').textContent.trim(),
      body: document.getElementById('p35NoticeBody').textContent.replace(/\s+/g, ' ').trim(), ok: document.getElementById('p35NoticeOk').textContent.trim() },
    rows, badge: !!document.getElementById('supporterBadge'), speed: (document.getElementById('speedBtn') || {}).textContent || '',
    restoreBtn: [...document.querySelectorAll('[data-p4restore]')].map(b => b.textContent.trim() + (b.disabled ? ' (disabled)' : '')),
    sim: (() => { const n = document.getElementById('p4SimNote'); return n ? !n.hidden : null; })(),
    disclaimer: (document.querySelector('#premiumshop .disclaimer') || {}).innerText, state: NOVA.G.state, adRevived: !!NOVA.G.adRevived,
    runCoins: NOVA.G.runCoins, adOverlay: !document.getElementById('adOverlay').classList.contains('hidden'), muted: NOVA.p4.adMuted(),
    reviveBtn: (() => { const b = document.getElementById('adReviveBtn'); return b ? getComputedStyle(b).display !== 'none' : false; })() };
};
const st = (P) => P.page.evaluate(ST);
async function until(P, fn) {                      // the state as soon as fn holds, after 8 s at the latest: a busy machine is slower, not wrong
  for (const t0 = Date.now(); ;) { const s = await st(P); if (fn(s) || Date.now() - t0 > 8000) return s; await P.page.waitForTimeout(100); }
}
const count = (T, t) => T.filter(x => x === t).length;
const txOf = (E, sku) => Object.keys(E.tx).filter(id => E.tx[id].sku === sku);
const mirrorsOk = (a) => a.m.adFree === a.own.adFree && a.m.supporter === a.own.supporter && a.m.x2 === (a.own.x2 ? 1 : 0)
  && a.m.sp === Math.max(a.E.ffBase | 0, a.own.ff ? 2 : 0);
function finish(P, fails, tag) {                   // errors and network requests of a page count as failures
  for (const e of P.errors) fails.push(tag + ': ' + e);
  for (const u of P.net) fails.push(tag + ': network request ' + u);
  return P.ctx.close();
}
async function pool(tasks, n) {                    // at most n contexts at once (one browser)
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < tasks.length) { const k = i++; out[k] = await tasks[k](); } }));
  return out;
}
function report(name, fails) { console.log(`${fails.length ? 'FAIL' : 'PASS'} ${name}${fails.length ? '\n  ' + fails.slice(0, 14).join('\n  ') : ''}`); return fails.length ? 1 : 0; }

// ---- 1. every simulated outcome × the four SKUs, each in a fresh page (4.1.12 row 1: 5 × 4)
async function outcome(browser, S, o) {
  const fails = [], f = (m) => fails.push(`${S.sku} ${o}: ${m}`);
  const P = await open(browser, {});
  await store(P);
  if (S.pre) { await P.page.evaluate((s) => NOVA.p4.buy(s), S.pre); await clearT(P); }
  const b = await st(P);
  const tap = await P.page.evaluate(([key, o, idx]) => {
    NOVA.p4.simNext(o);
    const btn = document.querySelector(`#iapList [data-p35buy="${key}"]`); if (!btn) return null;
    const price = btn.textContent.trim(); btn.click();
    const now = document.querySelectorAll('#iapList .shop-item')[idx].querySelector('button');
    return { price, txt: now.textContent.trim(), dis: now.disabled };
  }, [S.key, o, S.idx]);
  if (!tap) { f('no buy button'); await finish(P, fails, S.sku + ' ' + o); return fails; }
  if (tap.price !== S.price) f('price ' + tap.price + ' want ' + S.price);
  if (tap.txt !== '···' || !tap.dis) f('the button did not show ··· (disabled) until buy resolved: ' + JSON.stringify(tap));
  await P.page.waitForTimeout(700);
  let a = await st(P);
  const newIds = Object.keys(a.E.tx).filter(id => !b.E.tx[id]), row = a.rows[S.idx];
  if (a.coins !== b.coins) f('coins changed ' + b.coins + ' -> ' + a.coins);
  if (!a.check.ok) f('check: ' + a.check.problems.join('; '));
  const others = ALL_TXT(S.name).filter(t => t !== (o === 'ok' ? TXT.ok(S.name) : o === 'pending' ? TXT.pending(S.name) : TXT[o]));
  if (others.some(t => a.T.includes(t))) f('another outcome\'s text: ' + JSON.stringify(a.T));
  if (o === 'ok') {
    if (count(a.T, TXT.ok(S.name)) !== 1) f('toast ' + JSON.stringify(a.T) + ' want once "' + TXT.ok(S.name) + '"');
    const t = newIds.length === 1 && a.E.tx[newIds[0]];
    if (!t || t.sku !== S.sku || t.how !== 'b' || t.prov !== 'sim' || t.st !== 'ok' || !/^sim-[0-9a-z]+-[0-9a-z]{4}$/.test(newIds[0])) f('ledger ' + JSON.stringify(newIds.map(id => [id, a.E.tx[id]])));
    if (!eq(a.own, S.own)) f('own ' + JSON.stringify(a.own) + ' want ' + JSON.stringify(S.own));
    if (!mirrorsOk(a)) f('mirrors ' + JSON.stringify(a.m));
    if (a.acct.owned[S.sku] !== newIds[0] || a.acct.unack.length) f('simulated account ' + JSON.stringify(a.acct) + ' (want owned and acknowledged)');
    if (!/OWNED$/.test(row.b) || !/OWNED/.test(row.h)) f('row not OWNED: ' + JSON.stringify(row));
    if (S.own.supporter && (SHIPS.some(k => !a.paints.includes(k + '.sup')) || !a.badge)) f('Starlight paints / badge ' + JSON.stringify(a.paints));
    if (S.sku === 'nova.ffpack' && a.speed !== '1.67x') f('speed button ' + a.speed);
  } else if (o === 'pending') {
    if (!eq(a.T, [TXT.pending(S.name)])) f('toast ' + JSON.stringify(a.T));
    if (newIds.length) f('granted before the store confirmed');
    if (!row.pend || row.b !== '···' || !row.dis) f('row while pending ' + JSON.stringify(row) + ' (want PENDING and ··· disabled)');
    if (a.acct.pend.length !== 1 || a.acct.pend[0].sku !== S.sku) f('simulated pend ' + JSON.stringify(a.acct.pend));
    const again = await P.page.evaluate((s) => NOVA.p4.buy(s), S.sku);
    if (!again || again.ok || again.why !== 'busy') f('a second buy while pending ' + JSON.stringify(again));
    await P.page.waitForTimeout(5600);             // the simulated payment completes after 5 s → onUpdate('granted')
    a = await st(P);
    const ids = Object.keys(a.E.tx).filter(id => !b.E.tx[id]), r2 = a.rows[S.idx];
    if (count(a.T, TXT.granted(S.name)) !== 1) f('later grant toast ' + JSON.stringify(a.T) + ' want once "' + TXT.granted(S.name) + '"');
    if (ids.length !== 1 || a.E.tx[ids[0]].sku !== S.sku || a.E.tx[ids[0]].how !== 'b') f('ledger after the grant ' + JSON.stringify(ids));
    if (!eq(a.own, S.own) || !mirrorsOk(a)) f('own / mirrors after the grant ' + JSON.stringify([a.own, a.m]));
    if (r2.pend || !/OWNED$/.test(r2.b)) f('row after the grant ' + JSON.stringify(r2));
    if (a.acct.pend.length || a.acct.unack.length || a.acct.owned[S.sku] !== ids[0]) f('simulated account after the grant ' + JSON.stringify(a.acct));
    const d = await dump(P.page);                  // the next boot grants nothing again
    const Q = await open(browser, d, { keepT: true });
    await Q.page.waitForTimeout(400);
    const q = await st(Q);
    if (q.T.some(t => /unlocked/.test(t))) f('the next boot toasted ' + JSON.stringify(q.T));
    if (!eq(Object.keys(q.E.tx).sort(), Object.keys(a.E.tx).sort()) || !q.check.ok) f('the next boot changed the ledger ' + JSON.stringify(Object.keys(q.E.tx)));
    await finish(Q, fails, S.sku + ' pending boot 2');
  } else {
    const want = o === 'cancelled' ? [] : [TXT[o]];
    if (!eq(a.T, want)) f('toast ' + JSON.stringify(a.T) + ' want ' + JSON.stringify(want));
    if (newIds.length || !eq(a.own, b.own) || !eq(a.m, b.m)) f('granted: ' + JSON.stringify([newIds, a.own]));
    if (row.b !== S.price || row.dis || row.pend) f('the button did not return: ' + JSON.stringify(row));
    if (!eq(a.acct, b.acct)) f('simulated account changed ' + JSON.stringify(a.acct));
  }
  await finish(P, fails, S.sku + ' ' + o);
  return fails;
}

// ---- 2. flows (4.1.12 row 1: + 6 flows)
async function flowUpgrade(browser) {              // Ad-Free, then the $0.99 upgrade = Supporter; an Ad-Free refund pauses it
  const fails = [], f = (m) => fails.push('upgrade path: ' + m);
  const P = await open(browser, {});
  await store(P);
  await P.page.evaluate(() => NOVA.p4.buy('nova.adfree'));
  let a = await st(P);
  if (a.rows[1].b !== '$0.99' || !/upgrade/i.test(a.rows[1].d)) f('the Supporter row for an Ad-Free owner ' + JSON.stringify(a.rows[1]));
  await clearT(P);
  await P.page.click('#iapList [data-p35buy="supporter"]'); await P.page.waitForTimeout(700);
  a = await st(P);
  const up = txOf(a.E, 'nova.supporter.upgrade');
  if (up.length !== 1 || !eq(a.own, { adFree: 1, supporter: 1, ff: 0, x2: 0 }) || !a.m.supporter) f('upgrade did not make a Supporter ' + JSON.stringify([up, a.own]));
  if (!eq(a.T, [TXT.ok('Supporter Pack')])) f('upgrade toast ' + JSON.stringify(a.T));
  if (SHIPS.some(k => !a.paints.includes(k + '.sup'))) f('Starlight paints after the upgrade');
  await P.page.evaluate(() => { NOVA.save.paintSel.reaper = 'reaper.sup'; });
  await P.page.evaluate(() => NOVA.p4.simRevoke('nova.adfree'));
  a = await until(P, (s) => s.notice.vis);
  const af = a.E.tx[txOf(a.E, 'nova.adfree')[0]];
  if (!af || af.st !== 'revoked' || !(af.rts > 0)) f('Ad-Free entry after the refund ' + JSON.stringify(af));
  if (a.E.tx[up[0]].st !== 'ok') f('the upgrade entry itself was revoked');
  if (!eq(a.own, { adFree: 0, supporter: 0, ff: 0, x2: 0 }) || !mirrorsOk(a)) f('Supporter not paused ' + JSON.stringify([a.own, a.m]));
  if (a.paints.some(p => /\.sup$/.test(p)) || a.paintSel.reaper !== 'reaper.base' || a.badge) f('paused Supporter kept paints / badge ' + JSON.stringify([a.paints, a.paintSel.reaper, a.badge]));
  if (!a.notice.vis || a.notice.title !== TXT.rvkTitle || a.notice.body !== TXT.rvkBody('Ad-Free Pass') || a.notice.ok !== 'OK') f('refund notice ' + JSON.stringify(a.notice));
  await P.page.click('#p35NoticeOk'); await P.page.waitForTimeout(200);
  a = await st(P);
  if (a.notice.vis || a.notice.ok !== 'Got it' || a.rvk.length || (a.storedRvk || []).length) f('notice not dismissed / queue not cleared ' + JSON.stringify([a.notice, a.rvk, a.storedRvk]));
  await clearT(P);
  await P.page.evaluate(() => NOVA.p4.buy('nova.adfree'));   // Ad-Free again: the upgrade's Supporter resumes
  a = await st(P);
  if (!eq(a.own, { adFree: 1, supporter: 1, ff: 0, x2: 0 }) || SHIPS.some(k => !a.paints.includes(k + '.sup')) || !a.badge) f('Supporter did not resume ' + JSON.stringify(a.own));
  if (!a.check.ok) f('check: ' + a.check.problems.join('; '));
  await finish(P, fails, 'upgrade path');
  return fails;
}
async function flowKillBeforeFinish(browser) {     // persisted, then the page dies before finish: the next boot grants once
  const fails = [], f = (m) => fails.push('kill between persist and finish: ' + m);
  const P = await open(browser, {});
  await P.page.evaluate(() => { window.__fin = 0; window.P4Billing.finish = () => { window.__fin++; return new Promise(() => {}); }; });
  const r = await P.page.evaluate(() => NOVA.p4.buy('nova.ffpack'));
  const a = await st(P), d = await dump(P.page), fin = await P.page.evaluate(() => window.__fin);
  await finish(P, fails, 'kill (boot 1)');
  if (!r.ok || fin !== 1 || txOf(a.E, 'nova.ffpack').length !== 1 || a.acct.unack.length !== 1) f('boot 1 ' + JSON.stringify([r, fin, a.acct]));
  if (!JSON.parse(d[KEY]).ent.tx[r.tx.id]) f('the grant was not persisted before finish');
  const Q = await open(browser, d, { keepT: true });
  await Q.page.waitForTimeout(500);
  const q = await st(Q);
  if (q.T.some(t => /unlocked/.test(t))) f('the redelivery toasted again ' + JSON.stringify(q.T));
  if (txOf(q.E, 'nova.ffpack').length !== 1 || q.own.ff !== 1 || q.m.sp !== 2) f('boot 2 ledger ' + JSON.stringify(q.E.tx));
  if (q.acct.unack.length) f('boot 2 did not acknowledge ' + JSON.stringify(q.acct));
  if (!q.check.ok) f('check: ' + q.check.problems.join('; '));
  await finish(Q, fails, 'kill (boot 2)');
  return fails;
}
async function flowKillBeforePersist(browser) {    // the store charged, the game never saved it: the next boot grants it once
  const fails = [], f = (m) => fails.push('kill before persist: ' + m);
  const P = await open(browser, {});
  const d0 = await dump(P.page);
  await P.page.evaluate(() => { window.P4Billing.finish = () => new Promise(() => {}); });
  const r = await P.page.evaluate(() => NOVA.p4.buy('nova.adfree'));
  const d1 = await dump(P.page);
  await finish(P, fails, 'kill before persist (boot 1)');
  const Q = await open(browser, Object.assign({}, d0, { [SIM]: d1[SIM] }), { keepT: true });
  await Q.page.waitForTimeout(500);
  const q = await st(Q);
  if (count(q.T, TXT.granted('Ad-Free Pass')) !== 1) f('toast ' + JSON.stringify(q.T) + ' want once "' + TXT.granted('Ad-Free Pass') + '"');
  if (!q.E.tx[r.tx.id] || q.E.tx[r.tx.id].how !== 'b' || Object.keys(q.E.tx).length !== 1 || q.own.adFree !== 1 || q.acct.unack.length) f('boot 2 ' + JSON.stringify([q.E.tx, q.acct]));
  const d2 = await dump(Q.page);
  await finish(Q, fails, 'kill before persist (boot 2)');
  const R = await open(browser, d2, { keepT: true });
  await R.page.waitForTimeout(500);
  const z = await st(R);
  if (z.T.some(t => /unlocked/.test(t)) || Object.keys(z.E.tx).length !== 1) f('boot 3 granted again ' + JSON.stringify([z.T, z.E.tx]));
  await finish(R, fails, 'kill before persist (boot 3)');
  return fails;
}
async function flowPendingRestart(browser) {      // pending, the app closes before the store confirms; the next boot grants once
  const fails = [], f = (m) => fails.push('pending across a restart: ' + m);
  const P = await open(browser, {});
  await P.page.evaluate(() => NOVA.p4.simNext('pending'));
  const r = await P.page.evaluate(() => NOVA.p4.buy('nova.ffpack'));
  const d = await dump(P.page), a = await st(P);
  await finish(P, fails, 'pending restart (boot 1)');
  if (r.ok || r.why !== 'pending' || !eq(a.T, [TXT.pending('Fast Forward Pack')]) || a.acct.pend.length !== 1) f('boot 1 ' + JSON.stringify([r, a.T, a.acct]));
  await new Promise(res => setTimeout(res, 5300));
  const Q = await open(browser, d, { keepT: true });
  await Q.page.waitForTimeout(500);
  const q = await st(Q);
  if (count(q.T, TXT.granted('Fast Forward Pack')) !== 1) f('toast ' + JSON.stringify(q.T));
  if (txOf(q.E, 'nova.ffpack').length !== 1 || q.own.ff !== 1 || q.acct.pend.length || q.acct.unack.length) f('boot 2 ' + JSON.stringify([q.E.tx, q.acct]));
  await finish(Q, fails, 'pending restart (boot 2)');
  return fails;
}
async function flowRestoreAnswers(browser) {      // Restore with nothing owned, a failing store; the 2.3 gate (migration unfinished)
  const fails = [], f = (m) => fails.push('restore answers / gate: ' + m);
  const P = await open(browser, {});
  await store(P);
  let a = await st(P);
  if (!eq(a.restoreBtn, ['Restore purchases ›', 'Restore purchases ›'])) f('restore links (the Store row, Data & privacy) ' + JSON.stringify(a.restoreBtn));
  if (a.disclaimer.replace(/\s+/g, ' ').trim() !== DISCLAIMER || a.sim !== true) f('disclaimer ' + JSON.stringify(a.disclaimer));
  const tap = await P.page.evaluate(() => { const b = document.querySelector('#premiumshop [data-p4restore]'); b.click(); return b.textContent.trim() + (b.disabled ? ' (disabled)' : ''); });
  if (tap !== '··· (disabled)') f('restore row while the store answers ' + tap);
  const both = await P.page.evaluate(() => [...document.querySelectorAll('[data-p4restore]')].map(b => b.textContent.trim() + (b.disabled ? ' (disabled)' : '')));
  if (!eq(both, ['··· (disabled)', '··· (disabled)'])) f('every restore link waits with the store ' + JSON.stringify(both));
  await P.page.waitForTimeout(600);
  a = await st(P);
  if (!eq(a.T, [TXT.none])) f('restore with nothing owned ' + JSON.stringify(a.T));
  await clearT(P);
  await P.page.evaluate(() => NOVA.p4.simNext('error'));
  const r = await P.page.evaluate(() => NOVA.p4.restore());
  a = await st(P);
  if (r.ok || !eq(a.T, [TXT.fail]) || Object.keys(a.E.tx).length) f('failing restore ' + JSON.stringify([r, a.T]));
  await finish(P, fails, 'restore answers');
  const Q = await open(browser, { [KEY]: X2 }, { failAt: 'swap' });   // the 2.3 migration fails this boot: no purchase, no restore
  const b0 = await st(Q);
  const g1 = await Q.page.evaluate(() => NOVA.p4.buy('nova.adfree')), g2 = await Q.page.evaluate(() => NOVA.p4.restore());
  const q = await st(Q);
  if (g1.why !== 'update' || g2.why !== 'update' || count(q.T, TXT.gate) !== 2) f('gate ' + JSON.stringify([g1, g2, q.T]));
  if (!eq(q.acct, b0.acct) || JSON.parse((await dump(Q.page))[KEY] || '{}').p4v !== undefined) f('the gate touched the store account or the save');
  await finish(Q, fails, 'gate');
  return fails;
}
async function flowRestoreRefunded(browser) {     // 2.3 release fix: a store that still lists a refunded purchase restores nothing, and Restore names nothing
  const fails = [], f = (m) => fails.push('refunded, still listed: ' + m);
  const P = await open(browser, {});
  await P.page.evaluate(() => NOVA.p4.buy('nova.adfree')); await P.page.evaluate(() => NOVA.p4.buy('nova.supporter.upgrade')); await P.page.evaluate(() => NOVA.p4.buy('nova.ffpack'));
  await P.page.waitForTimeout(300);
  const id = txOf((await st(P)).E, 'nova.adfree')[0];
  await P.page.evaluate(() => NOVA.p4.simRevoke('nova.adfree')); await P.page.waitForTimeout(200);
  await P.page.evaluate((id) => { const A = NOVA.p4.simAccount(); A.owned['nova.adfree'] = id; localStorage.setItem('nova_simstore_v1', JSON.stringify(A)); window.__T.length = 0; }, id);   // a stale store cache
  const r = await P.page.evaluate(() => NOVA.p4.restore()), a = await st(P);
  if (!r.ok || r.n !== 1 || !eq(a.T, [TXT.restored(['Fast Forward Pack'])])) f('with the pack ' + JSON.stringify([r, a.T]));   // the upgrade alone gives nothing: not named
  if (a.E.tx[id].st !== 'revoked' || !eq(a.own, { adFree: 0, supporter: 0, ff: 1, x2: 0 }) || !a.check.ok) f('ledger ' + JSON.stringify([a.E.tx[id], a.own, a.check]));
  await P.page.evaluate(() => NOVA.p4.simRevoke('nova.ffpack')); await P.page.waitForTimeout(200); await clearT(P);
  const r2 = await P.page.evaluate(() => NOVA.p4.restore()), b = await st(P);
  if (!r2.ok || r2.n !== 0 || !eq(b.T, [TXT.none])) f('nothing left ' + JSON.stringify([r2, b.T]));
  await finish(P, fails, 'refunded');
  return fails;
}
const STUB = `window.P4Billing = { id: 'stub',
  init() { return Promise.resolve({ ok: true }); },
  prices(s) { return Promise.resolve({ ok: true, list: { 'nova.adfree': { label: '€4,49', micros: 4490000, cur: 'EUR' } } }); },
  buy(sku) { if (sku === 'nova.ffpack') throw new Error('stub store crashed'); if (sku === 'nova.supporter') return Promise.reject(new Error('rejected'));
    return Promise.resolve({ ok: true, tx: { id: 'stub-' + sku, sku: sku, ts: Date.now() } }); },
  restore() { return Promise.resolve({ ok: true, items: [] }); },
  finish(tx) { window.__stubFin = (window.__stubFin || 0) + 1; return Promise.resolve({ ok: true }); },
  onUpdate(cb) { window.__stubCb = cb; } };`;
async function flowStub(browser) {               // a provider loaded before game.js wins; its labels, toasts; throwing / rejecting calls
  const fails = [], f = (m) => fails.push('stub provider: ' + m);
  const P = await open(browser, {}, { stub: STUB });
  await store(P);
  let a = await st(P);
  if (a.rows[0].b !== '€4,49' || a.rows[2].b !== '$2.99') f('prices ' + JSON.stringify(a.rows.map(r => r.b)));
  if (a.sim !== false || a.disclaimer.replace(/\s+/g, ' ').trim() !== DISCLAIMER.replace('Purchases and ads are simulated in this build. ', '')) f('simulated note shown with a real provider');
  await P.page.click('#iapList [data-p35buy="adFree"]'); await P.page.waitForTimeout(400);
  a = await st(P);
  const t = a.E.tx['stub-nova.adfree'];
  if (!eq(a.T, [TXT.okReal('Ad-Free Pass')]) || !t || t.prov !== 'stub' || a.own.adFree !== 1) f('buy ' + JSON.stringify([a.T, t]));
  if ((await P.page.evaluate(() => window.__stubFin)) !== 1) f('finish not called once');
  await clearT(P);
  const r1 = await P.page.evaluate(() => NOVA.p4.buy('nova.ffpack')), r2 = await P.page.evaluate(() => NOVA.p4.buy('nova.supporter.upgrade'));
  a = await st(P);
  if (r1.why !== 'error' || !r2.ok || !eq(a.T, [TXT.error, TXT.ok('Supporter Pack').replace(' (simulated)', ' — thank you!')])) f('a throwing buy / the upgrade ' + JSON.stringify([r1, r2, a.T]));
  await P.page.evaluate(() => window.__stubCb({ type: 'revoked', sku: 'nova.adfree', tx: { id: 'stub-nova.adfree' } }));
  a = await until(P, (s) => s.notice.vis);
  if (a.E.tx['stub-nova.adfree'].st !== 'revoked' || !eq(a.own, { adFree: 0, supporter: 0, ff: 0, x2: 0 }) || a.notice.body !== TXT.rvkBody('Ad-Free Pass')) f('revoke ' + JSON.stringify([a.own, a.notice]));
  await finish(P, fails, 'stub');
  return fails;
}

// ---- 3. Restore on a cleared save with the same simulated account (4.1.12 row 2): every owned SKU; never removes
async function restore(browser) {
  const fails = [], f = (m) => fails.push('restore: ' + m);
  const A = await open(browser, { [KEY]: X2 });     // ×2 Coins grandfathered (gf-x2 seeds the account), then three purchases
  await A.page.evaluate(() => NOVA.p4.buy('nova.adfree').then(() => NOVA.p4.buy('nova.supporter.upgrade')).then(() => NOVA.p4.buy('nova.ffpack')));
  const dA = await dump(A.page), aA = await st(A);
  await finish(A, fails, 'restore (account)');
  const owned = Object.keys(aA.acct.owned);
  if (!eq(owned, ['nova.x2coins', 'nova.adfree', 'nova.supporter.upgrade', 'nova.ffpack'])) f('account ' + JSON.stringify(aA.acct.owned));
  const B = await open(browser, { [SIM]: dA[SIM] });   // a cleared save on a "new device", same store account
  await store(B);
  await B.page.click('#premiumshop [data-p4restore]'); await B.page.waitForTimeout(700);
  let b = await st(B);
  const names = ['×2 Coins', 'Ad-Free Pass', 'Supporter Pack', 'Fast Forward Pack'];
  if (!eq(b.T, [TXT.restored(names)])) f('toast ' + JSON.stringify(b.T) + ' want "' + TXT.restored(names) + '"');
  for (const sku of owned) { const id = aA.acct.owned[sku], t = b.E.tx[id];
    if (!t || t.sku !== sku || t.how !== 'r' || t.st !== 'ok' || (id === 'gf-x2') !== (t.prov === 'gf')) f('restored entry ' + sku + ' ' + JSON.stringify(t)); }
  if (!eq(b.own, { adFree: 1, supporter: 1, ff: 1, x2: 1 }) || !mirrorsOk(b) || b.m.sp !== 2) f('own / mirrors ' + JSON.stringify([b.own, b.m]));
  if (SHIPS.some(k => !b.paints.includes(k + '.sup')) || !b.badge) f('Starlight paints not granted on restore');
  if (b.acct.unack.length || !b.check.ok) f('acknowledged / check ' + JSON.stringify([b.acct.unack, b.check]));
  if (!b.rows.every(r => /OWNED$/.test(r.b))) f('rows after restore ' + JSON.stringify(b.rows));
  await clearT(B);                                 // the store no longer lists anything: Restore takes nothing away
  await B.page.evaluate(() => { const A = JSON.parse(localStorage.getItem('nova_simstore_v1')); A.owned = {}; localStorage.setItem('nova_simstore_v1', JSON.stringify(A)); });
  await B.page.evaluate(() => NOVA.p4.restore());
  const c = await st(B);
  if (!eq(c.T, [TXT.none]) || !eq(c.E, b.E) || !eq(c.m, b.m)) f('restore removed something ' + JSON.stringify([c.T, c.own]));
  await finish(B, fails, 'restore (cleared save)');
  const C = await open(browser, {});               // the full Supporter Pack on another account
  await C.page.evaluate(() => NOVA.p4.buy('nova.supporter'));
  const dC = await dump(C.page);
  await finish(C, fails, 'restore (supporter account)');
  const D = await open(browser, { [SIM]: dC[SIM] });
  await D.page.evaluate(() => NOVA.p4.restore());
  const d = await st(D);
  if (!eq(d.T, [TXT.restored(['Supporter Pack'])]) || !eq(d.own, { adFree: 1, supporter: 1, ff: 0, x2: 0 }) || SHIPS.some(k => !d.paints.includes(k + '.sup'))) f('Supporter Pack restore ' + JSON.stringify([d.T, d.own]));
  await finish(D, fails, 'restore (supporter)');
  return fails;
}

// ---- 4. refunds (4.1.12 row 3): each SKU switches off only what it bought; grandfathered entries never revoke
async function revoke(browser, which) {
  const fails = [], f = (m) => fails.push('revoke ' + which + ': ' + m);
  const P = await open(browser, {});
  const buy = (s) => P.page.evaluate((s) => NOVA.p4.buy(s), s);
  if (which === 'nova.ffpack') { await P.page.evaluate(() => { NOVA.save.coins = 40000; NOVA.p35.buyFF(1); }); }   // 1.33× bought with coins: ffBase 1
  if (which === 'nova.supporter.upgrade') await buy('nova.adfree');
  await buy(which);
  await P.page.evaluate(() => { const s = NOVA.save; s.coins += 777; s.unlocks.paint.push('vanguard.r3'); s.paintSel.vanguard = s.unlocks.paint.includes('vanguard.sup') ? 'vanguard.sup' : s.paintSel.vanguard;
    s.speedSel = 2 + s.p2w.speedPlus; NOVA.persist(); });   // earned in play: coins and a ladder paint; the top speed selected
  const b = await st(P);
  await clearT(P);
  await P.page.evaluate((s) => NOVA.p4.simRevoke(s), which);
  const a = await until(P, (s) => s.notice.vis), id = txOf(a.E, which)[0], t = a.E.tx[id];
  if (!t || t.st !== 'revoked' || !(t.rts > 0) || a.storedEnt.tx[id].st !== 'revoked') f('entry ' + JSON.stringify(t));
  const want = Object.assign({}, b.own, which === 'nova.adfree' ? { adFree: 0 } : which === 'nova.supporter' ? { adFree: 0, supporter: 0 }
    : which === 'nova.supporter.upgrade' ? { supporter: 0 } : { ff: 0 });
  if (!eq(a.own, want) || !mirrorsOk(a)) f('own ' + JSON.stringify(a.own) + ' want ' + JSON.stringify(want) + ' mirrors ' + JSON.stringify(a.m));
  if (a.coins !== b.coins || !a.paints.includes('vanguard.r3')) f('earned items changed: coins ' + b.coins + ' -> ' + a.coins);
  if (which === 'nova.supporter' || which === 'nova.supporter.upgrade') {
    if (a.paints.some(p => /\.sup$/.test(p)) || a.paintSel.vanguard !== 'vanguard.base' || a.badge) f('Starlight paints / badge ' + JSON.stringify([a.paints, a.paintSel.vanguard, a.badge]));
    for (const k of SHIPS) if (!a.log.some(e => e[1] === 'paint' && e[2] === k + '.sup' && e[3] === 'revoked')) f('unlockLog has no revoke for ' + k);
  }
  if (which === 'nova.ffpack' && (a.m.sp !== 1 || a.speedSel !== 3 || a.speed !== '1.33x')) f('speed ' + JSON.stringify([a.m.sp, a.speedSel, a.speed]) + ' want speedPlus 1 (ffBase), 1.33×');
  const name = which === 'nova.adfree' ? 'Ad-Free Pass' : which === 'nova.ffpack' ? 'Fast Forward Pack' : 'Supporter Pack';
  if (!a.notice.vis || a.notice.title !== TXT.rvkTitle || a.notice.body !== TXT.rvkBody(name) || a.notice.ok !== 'OK') f('notice ' + JSON.stringify(a.notice));
  if (a.T.length) f('toasts ' + JSON.stringify(a.T));
  await P.page.keyboard.press('Escape'); await P.page.waitForTimeout(250);   // Escape closes it like OK
  const c = await st(P);
  if (c.notice.vis || c.notice.ok !== 'Got it' || c.rvk.length || (c.storedRvk || []).length) f('notice after Escape ' + JSON.stringify([c.notice, c.rvk]));
  if (!c.check.ok) f('check: ' + c.check.problems.join('; '));
  const again = await P.page.evaluate((s) => NOVA.p4.simRevoke(s), which);   // nothing left to refund
  if (again) f('the account still owned it');
  await finish(P, fails, 'revoke ' + which);
  return fails;
}
async function revokeQueue(browser) {             // two refunds: two notices, one after the other
  const fails = [], f = (m) => fails.push('two refunds: ' + m);
  const P = await open(browser, {});
  await P.page.evaluate(() => NOVA.p4.buy('nova.adfree').then(() => NOVA.p4.buy('nova.ffpack')));
  await P.page.evaluate(() => { NOVA.p4.simRevoke('nova.ffpack'); NOVA.p4.simRevoke('nova.adfree'); });
  const a = await until(P, (s) => s.notice.vis && s.rvk.length === 2);
  if (a.notice.body !== TXT.rvkBody('Fast Forward Pack') || !eq(a.rvk, ['nova.ffpack', 'nova.adfree'])) f('first ' + JSON.stringify([a.notice, a.rvk]));
  await P.page.click('#p35NoticeOk');
  const b = await until(P, (s) => s.notice.vis && s.notice.body === TXT.rvkBody('Ad-Free Pass'));
  if (!b.notice.vis || b.notice.body !== TXT.rvkBody('Ad-Free Pass') || b.notice.ok !== 'OK') f('second ' + JSON.stringify(b.notice));
  const d = await dump(P.page);                    // unseen notices survive a restart
  await finish(P, fails, 'two refunds');
  const Q = await open(browser, d, { wait: 2000, refund: 1 });
  const q = await until(Q, (s) => s.notice.vis);
  if (!q.notice.vis || q.notice.body !== TXT.rvkBody('Ad-Free Pass')) f('after a restart ' + JSON.stringify([q.notice, q.rvk]));
  await Q.page.click('#p35NoticeOk');
  const z = await until(Q, (s) => !s.notice.vis && !s.rvk.length);
  if (z.notice.vis || z.rvk.length) f('the queue did not empty ' + JSON.stringify(z.rvk));
  await finish(Q, fails, 'two refunds (boot 2)');
  return fails;
}
async function revokeGrandfathered(browser) {     // gf-supporter, gf-adfree, gf-x2: the store's refunds never take them
  const fails = [], f = (m) => fails.push('grandfathered: ' + m);
  const P = await open(browser, { [KEY]: SUPX2 });
  const b = await st(P);
  if (!eq(Object.keys(b.E.tx).sort(), ['gf-adfree', 'gf-supporter', 'gf-x2']) || !eq(b.own, { adFree: 1, supporter: 1, ff: 0, x2: 1 })) f('ledger ' + JSON.stringify(b.E.tx));
  if (b.acct.owned['nova.supporter'] !== 'gf-supporter' || b.acct.owned['nova.adfree'] !== 'gf-adfree' || b.acct.owned['nova.x2coins'] !== 'gf-x2') f('account not seeded ' + JSON.stringify(b.acct));
  const r = await P.page.evaluate(() => ['nova.supporter', 'nova.adfree', 'nova.x2coins'].map(s => NOVA.p4.simRevoke(s)));
  await P.page.waitForTimeout(1300);
  const a = await st(P);
  if (!eq(r, [true, true, true])) f('the store did not send the refunds ' + JSON.stringify(r));
  if (!eq(a.E, b.E) || !eq(a.m, b.m) || !eq(a.paints, b.paints) || a.notice.vis || a.rvk.length || !a.badge) f('a grandfathered entry changed ' + JSON.stringify([a.E.tx, a.m, a.notice.vis]));
  if (!a.check.ok) f('check: ' + a.check.problems.join('; '));
  await finish(P, fails, 'grandfathered');
  return fails;
}

// ---- 5. the revive ad (4.1.12 last row): the only placement; no ad pays coins; Ad-Free / Supporter skip it
function grepAds() {
  const fails = [], f = (m) => fails.push('grep: ' + m);
  const files = fs.readdirSync(root).filter(x => x.endsWith('.js')).concat('index.html');   // every script of the page
  const src = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
  if (!/const P4_AD_PLACEMENTS = \['revive'\];/.test(src)) f("P4_AD_PLACEMENTS is not ['revive']");
  const calls = src.match(/p4AdShow\([^)]*\)/g) || [];
  const bad = calls.filter(c => c !== "p4AdShow('revive')" && c !== 'p4AdShow(placement)' && c !== 'p4AdShow(p)');
  if (bad.length || !calls.includes("p4AdShow('revive')")) f('p4AdShow calls ' + JSON.stringify(calls));
  const shows = src.match(/p4AdsP\(\), 'show'/g) || [];
  if (shows.length !== 1 || /P4Ads\.show\(/.test(src)) f('the ads provider is shown outside p4AdShow');
  const adFn = (src.match(/function p4AdShow[\s\S]*?\n}\n/) || [''])[0] + (src.match(/function p4Revive[\s\S]*?\n}\n/) || [''])[0];
  if (/coins|runCoins|COIN/.test(adFn)) f('the ad code touches coins');
  for (const fl of files) {
    const s = fs.readFileSync(path.join(root, fl), 'utf8').replace(/(xmlns\s*=\s*["'])http:\/\/www\.w3\.org\/2000\/svg/g, '$1svg');   // the name of a drawing's format, no address
    for (const re of [/\bfetch\s*\(/, /XMLHttpRequest/, /sendBeacon/, /https?:\/\//]) if (re.test(s)) f(fl + ' matches ' + re);
  }
  return fails;
}
async function ads(browser, who) {
  const fails = [], f = (m) => fails.push('revive ad (' + who + '): ' + m);
  const P = await open(browser, who === 'supporter' ? { [KEY]: SUPX2 } : {});
  await P.page.evaluate(() => { window.__shows = []; const o = window.P4Ads.show; window.P4Ads.show = function (p) { window.__shows.push(p); return o.apply(this, arguments); };
    const M = window.Music; if (M && M.setLevels) { const s = M.setLevels; window.__lv = []; M.setLevels = function () { window.__lv.push([].slice.call(arguments)); return s.apply(this, arguments); }; } });
  if (who === 'adfree') await P.page.evaluate(() => NOVA.p4.buy('nova.adfree'));
  if (who === 'free') {                            // a placement other than the revive: refused, the provider is not asked
    const r = await P.page.evaluate(() => Promise.all(['coins', 'double', ''].map(p => NOVA.p4.adShow(p))));
    if (!r.every(x => x.rewarded === false && x.why === 'unavailable') || (await P.page.evaluate(() => window.__shows.length))) f('another placement ' + JSON.stringify(r));
  }
  const toGameOver = async () => {
    await P.page.click('#playBtn'); await P.page.waitForTimeout(700);
    await P.page.evaluate(() => { NOVA.G.player.invuln = 1e9; document.getElementById('quitBtn').click(); });
    await P.page.waitForTimeout(300); await clearT(P);
  };
  await toGameOver();
  let a = await st(P);
  if (a.state !== 'gameover' || !a.reviveBtn) f('no game-over screen with a revive ' + JSON.stringify([a.state, a.reviveBtn]));
  const coins0 = a.coins, run0 = a.runCoins;
  if (who === 'free') {
    for (const why of ['unavailable', 'error', 'closed']) {
      await P.page.evaluate((w) => { NOVA.p4.simNextAd(w); window.__lv.length = 0; }, why);
      await P.page.click('#adReviveBtn');
      if (why === 'closed') {
        await P.page.waitForTimeout(400);
        const m = await st(P);
        if (!m.adOverlay || !m.muted) f('closed: the ad was not on screen / audio not muted ' + JSON.stringify([m.adOverlay, m.muted]));
      }
      await P.page.waitForTimeout(why === 'closed' ? 900 : 300);
      a = await st(P);
      const want = why === 'closed' ? TXT.adClosed : TXT.adNone;
      if (!eq(a.T, [want]) || a.state !== 'gameover' || a.adRevived || !a.reviveBtn || a.adOverlay || a.muted) f(why + ': ' + JSON.stringify([a.T, a.state, a.adRevived, a.reviveBtn]));
      await clearT(P);
    }
    await P.page.evaluate(() => { window.__lv.length = 0; });
    await P.page.click('#adReviveBtn'); await P.page.waitForTimeout(600);
    const m = await st(P), lv = await P.page.evaluate(() => window.__lv.slice(-3));
    if (!m.adOverlay || !m.muted || m.state !== 'gameover') f('the ad is not on screen / muted ' + JSON.stringify([m.adOverlay, m.muted, m.state]));
    if (!lv.length || !lv.every(x => x[0] === 0 && x[1] === 0 && x[2] === true)) f('game audio not muted during the ad ' + JSON.stringify(lv));
    await P.page.waitForTimeout(2100);
  } else await P.page.click('#adReviveBtn');
  await P.page.waitForTimeout(300);
  a = await st(P);
  if (a.state !== 'play' || !a.adRevived || !eq(a.T, [TXT.revive])) f('revive ' + JSON.stringify([a.state, a.adRevived, a.T]));
  if (a.coins !== coins0 || a.runCoins !== run0) f('the ad paid coins ' + JSON.stringify([coins0, a.coins, run0, a.runCoins]));
  if (a.adOverlay || a.muted) f('ad overlay / mute left on');
  const shows = await P.page.evaluate(() => window.__shows.slice());
  if (who === 'free' ? !eq(shows, ['revive', 'revive', 'revive', 'revive']) : shows.length) f('provider shows ' + JSON.stringify(shows));
  await P.page.evaluate(() => document.getElementById('quitBtn').click()); await P.page.waitForTimeout(300); await clearT(P);
  a = await st(P);                                 // once per run: the cap is used
  if (a.state !== 'gameover' || a.reviveBtn) f('a second revive offered in the same run');
  await P.page.evaluate(() => document.getElementById('adReviveBtn').click()); await P.page.waitForTimeout(400);
  a = await st(P);
  if (a.state !== 'gameover' || a.T.length) f('a second revive happened ' + JSON.stringify([a.state, a.T]));
  await finish(P, fails, 'revive ' + who);
  return fails;
}

async function adHang(browser) {                   // 2.3 release fix: an ad that never answers costs that run's revive, nothing more
  const fails = [], f = (m) => fails.push('an ad that never answers: ' + m);
  const P = await open(browser, { [KEY]: X2 });    // not a first run: its Salvage toast would cover the revive's
  await P.page.evaluate(() => { window.__late = []; window.__show = window.P4Ads.show; window.P4Ads.show = () => new Promise(res => window.__late.push(res)); });
  const over = async () => { await P.page.click('#playBtn'); await P.page.waitForTimeout(500); const m = (await st(P)).muted;
    await P.page.evaluate(() => { NOVA.G.player.invuln = 1e9; document.getElementById('quitBtn').click(); }); await P.page.waitForTimeout(300); await clearT(P); return m; };
  const dis = () => P.page.evaluate(() => document.getElementById('adReviveBtn').disabled);
  await over(); await P.page.click('#adReviveBtn'); await P.page.waitForTimeout(300);
  let a = await st(P);
  if (!a.muted || !(await dis())) f('while it is on: muted / the button waits ' + JSON.stringify([a.muted, await dis()]));
  await P.page.click('#claimBtn'); await P.page.waitForTimeout(400);
  a = await st(P);
  if (a.state !== 'menu' || a.muted) f('the menu stays muted ' + JSON.stringify([a.state, a.muted]));
  await closeOverlays(P.page);
  if (await over()) f('the next run is muted');
  a = await st(P);
  if (a.state !== 'gameover' || !a.reviveBtn || (await dis()) || a.muted) f('the next run has no revive ' + JSON.stringify([a.state, a.reviveBtn, await dis(), a.muted]));
  await P.page.evaluate(() => window.__late[0]({ rewarded: true })); await P.page.waitForTimeout(300);   // the first ad answers now: it was for another run
  a = await st(P);
  if (a.state !== 'gameover' || a.adRevived || a.T.length) f('a late answer revived another run ' + JSON.stringify([a.state, a.adRevived, a.T]));
  await P.page.click('#adReviveBtn'); await P.page.waitForTimeout(200); await P.page.evaluate(() => window.__late[1]({ rewarded: true })); await P.page.waitForTimeout(400);
  a = await st(P);
  if (a.state !== 'play' || !a.adRevived || a.muted || !eq(a.T, [TXT.revive])) f('the next ad ' + JSON.stringify([a.state, a.adRevived, a.muted, a.T]));
  await finish(P, fails, 'hang');
  return fails;
}

(async () => {
  const browser = await chromium.launch();
  const t0 = Date.now(); let bad = 0;
  const run = (g) => !only || only.includes(g);
  if (run('outcomes')) {
    const tasks = [];
    for (const S of SKUS) for (const o of OUTCOMES) tasks.push(() => outcome(browser, S, o).catch(e => ['harness: ' + e.message]));
    const res = await pool(tasks, 3);
    let k = 0;
    for (const S of SKUS) for (const o of OUTCOMES) bad += report(`outcome ${S.sku} ${o}`, res[k++]);
  }
  if (run('flows')) {
    const F = [['flow: Ad-Free → upgrade = Supporter; an Ad-Free refund pauses it', flowUpgrade], ['flow: killed between persist and finish → granted once', flowKillBeforeFinish],
      ['flow: charged but never saved → the next boot grants once', flowKillBeforePersist], ['flow: pending across a restart → granted once', flowPendingRestart],
      ['flow: Restore with nothing owned / a failing store; the 2.3 gate', flowRestoreAnswers], ['flow: a provider loaded before game.js (stub)', flowStub],
      ['flow: a store that still lists a refunded purchase restores nothing', flowRestoreRefunded]];
    const res = await pool(F.map(([, fn]) => () => fn(browser).catch(e => ['harness: ' + e.message])), 3);
    F.forEach(([n], i) => { bad += report(n, res[i]); });
  }
  if (run('restore')) bad += report('restore on a cleared save: every owned SKU, never removes', await restore(browser).catch(e => ['harness: ' + e.message]));
  if (run('revoke')) {
    const R = SKUS.map(S => [`revoke ${S.sku}: only its benefit`, () => revoke(browser, S.sku)]).concat([['revoke: two refunds, two notices (and after a restart)', () => revokeQueue(browser)],
      ['revoke: grandfathered gf-supporter / gf-adfree / gf-x2 never revoke', () => revokeGrandfathered(browser)]]);
    const res = await pool(R.map(([, fn]) => () => fn().catch(e => ['harness: ' + e.message])), 3);
    R.forEach(([n], i) => { bad += report(n, res[i]); });
  }
  if (run('ads')) {
    bad += report('only the revive can show an ad; no ad pays coins; nothing leaves the device (grep)', grepAds());
    const A = [['revive ad: closed / unavailable / error / rewarded, muted, once per run', 'free'], ['revive: Ad-Free skips the ad', 'adfree'], ['revive: Supporter (grandfathered) skips the ad', 'supporter']];
    const res = await pool(A.map(([, w]) => () => ads(browser, w).catch(e => ['harness: ' + e.message])), 3);
    A.forEach(([n], i) => { bad += report(n, res[i]); });
    bad += report('revive ad: one that never answers, and one that answers late', await adHang(browser).catch(e => ['harness: ' + e.message]));
  }
  await browser.close();
  console.log(bad ? `billing: ${bad} check(s) failed (${Math.round((Date.now() - t0) / 1000)} s)` : `billing: all PASS (${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
