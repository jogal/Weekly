// Browser checks for the hero pixel effects (js/hero-fx.js): strike on habit done, LEVEL UP screen, settings toggle.
// NODE_PATH=<path containing playwright> BROWSER_PATH=<chromium> node tests/habit-ui.cjs
// QA_SCREENSHOTS=<dir> でスクリーンショットを保存
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/tracker.html' : url.pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream'); res.end(data);
  });
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Tokyo' });
  await ctx.route(/fonts\.googleapis\.com|accounts\.google\.com/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/tracker.html');
  await p.waitForSelector('#today-view .hb-card');
  await p.waitForTimeout(500);

  // 1) 習慣を達成すると主人公が飛び込んで一撃。+10G はドット数字で出て、トーストは出ない
  await p.locator('.hb-card', { hasText: '英語学習' }).locator('.hb-ring').click();
  await p.waitForSelector('.hfx-strike .hfx-hero');
  await p.waitForSelector('.hfx-strike .hfx-num canvas');
  assert.equal(await p.locator('#toast').isVisible(), false);
  await p.waitForSelector('.hfx-strike .hfx-hero[data-pose="flex"]');
  await p.waitForSelector('.hfx-strike', { state: 'detached', timeout: 4000 });

  // 2) レベルアップは新しい画面。タップで閉じる
  await p.evaluate(() => showLevelUp({ id: 'workout', label: '筋トレ', lvl: 2 }, { workout: { lvl: 1 }, english: { lvl: 1 } }, { workout: { lvl: 2 }, english: { lvl: 1 } }));
  await p.waitForSelector('.hfx-lvl .hfx-hero');
  assert.equal(await p.locator('#levelup-overlay').isVisible(), false);
  await p.waitForFunction(() => document.querySelector('.hfx-lvl .l3 .t')?.textContent === '総合レベル');
  assert.equal(await p.locator('.hfx-lvl .l1 .t').innerText(), 'ちから');
  await p.locator('.hfx-lvl').click();
  await p.waitForSelector('.hfx-lvl', { state: 'detached' });

  // 3) 設定でオフにすると、今までどおりトーストと従来のレベルアップ画面
  await p.locator('#menu-open').click();
  await p.locator('#herofx-toggle').click();
  assert.match(await p.locator('#herofx-toggle').innerText(), /オフ/);
  await p.waitForSelector('#toast:has-text("オフにしました")');
  await p.waitForSelector('#toast', { state: 'hidden' });
  await p.locator('.hb-card', { hasText: '楽器練習' }).locator('.hb-ring').click();
  await p.waitForSelector('#toast', { state: 'visible' });
  assert.match(await p.locator('#toast').innerText(), /\+10G/);
  assert.equal(await p.locator('.hfx-strike').count(), 0);
  await p.evaluate(() => showLevelUp({ id: 'workout', label: '筋トレ', lvl: 3 }, { workout: { lvl: 2 } }, { workout: { lvl: 3 } }));
  assert.equal(await p.locator('#levelup-overlay').isVisible(), true);
  await p.reload(); await p.waitForSelector('#today-view .hb-card');
  await p.locator('#menu-open').click();
  assert.match(await p.locator('#herofx-toggle').innerText(), /オフ/);

  assert.deepEqual(errors, []);
  console.log('hero-fx-ui: ok');
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
