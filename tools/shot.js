#!/usr/bin/env node
// Screenshot smoke test for NOVA SURVIVOR (dev tool, not shipped to players).
//
//   node tools/shot.js [gameRoot] [outDir] [phone|desktop]
//
// Loads <gameRoot>/index.html over file:// in headless Chromium (Playwright) and saves:
//   <mode>-1-menu.png  <mode>-2-hangar.png  <mode>-3-upgrades.png  <mode>-4-play-early.png
//   <mode>-5-play-late.png  <mode>-6-premium.png
// plus <outDir>/<mode>-summary.json = { mode, errors[], summary{ state, wave, enemies, level, weapons } }.
// Exit code 1 if any console or page error was captured.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const outDir = path.resolve(process.argv[3] || path.join(__dirname, 'shots'));
const mode = process.argv[4] === 'desktop' ? 'desktop' : 'phone';
const VIEW = mode === 'desktop' ? { width: 1280, height: 800, deviceScaleFactor: 1 } : { width: 430, height: 880, deviceScaleFactor: 1 };

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: VIEW.width, height: VIEW.height }, deviceScaleFactor: VIEW.deviceScaleFactor, hasTouch: mode === 'phone' });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = n => page.screenshot({ path: path.join(outDir, `${mode}-${n}.png`) });
  const closeOverlays = () => page.evaluate(() => {
    document.querySelectorAll('[data-close]').forEach(b => {
      const el = document.getElementById(b.dataset.close);
      if (el && !el.classList.contains('hidden')) b.click();
    });
  });

  await page.goto('file://' + path.join(root, 'index.html'));
  await page.waitForTimeout(2500);
  await closeOverlays(); await page.waitForTimeout(300);
  await shot('1-menu');

  for (const [btn, name] of [['#hangarBtn', '2-hangar'], ['#metaBtn', '3-upgrades'], ['#premiumBtn', '6-premium']]) {
    await page.click(btn).catch(() => {});
    await page.waitForTimeout(600);
    await shot(name);
    await closeOverlays(); await page.waitForTimeout(300);
  }

  await page.click('#playBtn').catch(() => {});
  await page.waitForTimeout(800);
  await page.evaluate(() => { if (window.NOVA && NOVA.G.player) { NOVA.G.player.invuln = 1e9; NOVA.step(0.016, 120); } });
  await page.waitForTimeout(400);
  await shot('4-play-early');

  await page.evaluate(() => {
    if (!window.NOVA || !NOVA.G.player) return;
    let guard = 0;
    while (NOVA.G.wave < 14 && guard++ < 60) {
      for (const e of NOVA.G.enemies) if (e.boss || e.ultra) e.hp = -1;
      NOVA.advanceWave(); NOVA.step(0.016, 3);
    }
    NOVA.G.player.xp = 0;
    for (let i = 0; i < 12; i++) NOVA.step(0.016, 20);
  });
  await page.waitForTimeout(500);
  await shot('5-play-late');

  const summary = await page.evaluate(() => {
    const G = window.NOVA && NOVA.G;
    if (!G) return null;
    return { state: G.state, wave: G.wave, enemies: G.enemies.length, level: G.player ? G.player.level : null,
             weapons: G.player ? (G.player.weapons || []).map(w => (w.key || w.id) + ':' + w.level) : [] };
  });
  fs.writeFileSync(path.join(outDir, `${mode}-summary.json`), JSON.stringify({ mode, errors, summary }, null, 2));
  console.log(JSON.stringify({ mode, errors: errors.length, summary }));
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
