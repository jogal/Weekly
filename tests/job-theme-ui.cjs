// Browser checks for job-specific progress, backgrounds and statistics.
// NODE_PATH=<path containing playwright> BROWSER_PATH=<chromium> node tests/job-theme-ui.cjs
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
  await p.locator('.hb-card', { hasText: '英語学習' }).locator('.hb-ring').click();
  assert.match(await p.locator('#toast').innerText(), /\+10G/);
  assert.equal(await p.locator('#levelup-overlay,#status-view,#hero-zoom').count(), 0);
  const jobs = p.locator('#weekly-jobs');
  const stats = jobs.locator('#stats');
  const go = tab => p.locator(`[data-tab="${tab}"]`).click();
  const { WORLDS } = await import('../js/jobs-stats.mjs');
  for (const [index, job] of WORLDS.entries()) {
    await go('jobs');
    await jobs.locator(`[data-index="${index}"]`).click();
    await jobs.locator(`[data-index="${index}"][aria-current="page"]`).waitFor();
    await p.waitForFunction(i => {
      const sc = document.querySelector('#weekly-jobs').shadowRoot.querySelector('#scroller');
      return Math.abs(sc.scrollLeft - sc.clientWidth * i) < 1;
    }, index);
    await go('stats');
    await jobs.locator(`#stats[data-job="${job.id}"] .stat-card`).first().waitFor();
    const theme = await stats.evaluate(e => {
      const s = getComputedStyle(e);
      return ['base','p1','p2','tint'].map(k => s.getPropertyValue('--' + k).trim());
    });
    assert.deepEqual(theme, [job.base,job.p1,job.p2,job.a]);
    assert.equal(await jobs.locator(`.world[data-id="${job.id}"]`).evaluate(e => e.style.opacity), '1');
    assert.equal(await stats.evaluate(e=>e.scrollWidth<=e.clientWidth), true);
    if (job.id==='sc') assert.match(await stats.locator('.xp-line strong').innerText(), /32\s*XP/);
  }
  await stats.locator('[data-scope-picker]').click();
  await jobs.locator('[data-scope="item:habit-h_english"]').click();
  await jobs.locator('#stats[data-job="sc"] .stat-card').first().waitFor();
  await stats.locator('.stat-controls [data-period="year"]').click();
  assert.equal(await stats.getAttribute('data-job'), 'sc');
  await stats.locator('[data-scope="all"]').click();
  assert.equal(await stats.getAttribute('data-job'), 'all');
  assert.deepEqual(errors, []);
  console.log('job-theme-ui: ok');
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
