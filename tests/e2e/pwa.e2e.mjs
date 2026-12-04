// PWA: bản web cài lên điện thoại, chạy khi không có mạng.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const ROOT = new URL('../../dist/web/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let server, browser, base;

before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try {
      const body = await readFile(join(ROOT, path.endsWith('/') ? path + 'index.html' : path));
      res.writeHead(200, { 'content-type': TYPES[extname(path) || '.html'] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

test('PWA: Manifest, Icons, Service Worker und Offline-Start', async () => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base);
  const man = await p.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  assert.equal(man.display, 'standalone');
  assert.ok(man.icons.some((i) => i.sizes === '512x512'));
  for (const i of man.icons) assert.equal((await p.request.get(base + i.src)).status(), 200);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForSelector('#nav a');
  assert.equal(await p.$('#boot'), null);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), await p.evaluate(() => innerWidth));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Installation: als App geöffnet → kein Installationshinweis, wird gemerkt', async () => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => {
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q));
  });
  const p = await ctx.newPage();
  await p.goto(base);
  await p.waitForSelector('#nav a');
  assert.equal(await p.isVisible('#install'), false);
  assert.equal(await p.evaluate(() => localStorage.getItem('steuer-vn-installed')), '1');
  await ctx.close();
});

test('Installation iPhone (Safari): Hinweis nur bis „Tôi đã cài rồi“, danach kein erneutes Installieren', async () => {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  await p.goto(base);
  await p.waitForSelector('#install:not([hidden])');
  assert.match(await p.textContent('#install'), /Thêm vào MH chính/);
  await p.click('#instDone');
  assert.match(await p.textContent('#install'), /đã được cài.*không cần cài lại/);
  await p.reload();
  await p.waitForSelector('#nav a');
  assert.doesNotMatch(await p.textContent('#install'), /Thêm vào MH chính/);
  assert.match(await p.textContent('#install'), /không cần cài lại/);
  await p.click('#instClose');
  await p.reload();
  await p.waitForSelector('#nav a');
  assert.equal(await p.isVisible('#install'), false);
  await ctx.close();
});

test('Installation Android: Button nur mit Installationsangebot des Browsers, nach Installation weg', async () => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const p = await ctx.newPage();
  await p.goto(base);
  await p.waitForSelector('#nav a');
  // Ohne Angebot des Browsers (z. B. schon installiert) → kein Hinweis
  assert.equal(await p.isVisible('#install'), false);
  await p.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.__prompted = true; };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    dispatchEvent(e);
  });
  await p.waitForSelector('#instGo');
  await p.click('#instGo');
  assert.equal(await p.evaluate(() => window.__prompted), true);
  await p.waitForFunction(() => /không cần cài lại/.test(document.querySelector('#install').textContent));
  assert.equal(await p.locator('#instGo').count(), 0);
  await p.reload();
  await p.waitForSelector('#nav a');
  assert.equal(await p.locator('#instGo').count(), 0);
  await ctx.close();
});

test('Installation: kein Hinweis auf dem Computer', async () => {
  const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await p.goto(base);
  await p.waitForSelector('#nav a');
  assert.equal(await p.isVisible('#install'), false);
  await p.close();
});
