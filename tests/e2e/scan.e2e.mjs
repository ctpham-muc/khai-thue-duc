// Đọc Lohnsteuerbescheinigung từ PDF và ảnh chụp (OCR) – chạy trong trình duyệt thật, hoàn toàn offline.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = new URL('../../dist/web/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let server, browser, base, pdf, png, requests = [];

// Nachbildung eines Ausdrucks der elektronischen Lohnsteuerbescheinigung (Stammdaten links, Zeilen rechts)
const ROWS = [
  ['1.', 'Dauer des Dienstverhältnisses', '01.01. - 31.12.'],
  ['3.', 'Bruttoarbeitslohn einschl. Sachbezüge ohne 9. und 10.', '38.400,00'],
  ['4.', 'Einbehaltene Lohnsteuer von 3.', '4.512,33'],
  ['5.', 'Einbehaltener Solidaritätszuschlag von 3.', '0,00'],
  ['6.', 'Einbehaltene Kirchensteuer des Arbeitnehmers von 3.', '0,00'],
  ['7.', 'Einbehaltene Kirchensteuer des Ehegatten von 3.', ''],
  ['15.', 'Kurzarbeitergeld, Zuschuss zum Mutterschaftsgeld', ''],
  ['17.', 'Steuerfreie Arbeitgeberleistungen für Fahrten zwischen Wohnung und erster Tätigkeitsstätte', '696,00'],
  ['22.', 'Arbeitgeberanteil a) zur gesetzlichen Rentenversicherung', '3.571,20'],
  ['23.', 'Arbeitnehmeranteil a) zur gesetzlichen Rentenversicherung', '3.571,20'],
  ['24.', 'Steuerfreie Arbeitgeberzuschüsse a) zur gesetzlichen Krankenversicherung', '3.110,40'],
  ['25.', 'Arbeitnehmerbeiträge zur gesetzlichen Krankenversicherung', '3.302,40'],
  ['26.', 'Arbeitnehmerbeiträge zur sozialen Pflegeversicherung', '691,20'],
  ['27.', 'Arbeitnehmerbeiträge zur Arbeitslosenversicherung', '499,20'],
];
const EXPECT = { z3: 38400, z4: 4512.33, z5: 0, z6: 0, z17: 696, z22: 3571.2, z23: 3571.2, z25: 3302.4, z26: 691.2, z27: 499.2 };
const SHEET = `<!doctype html><meta charset="utf-8"><style>
  body{font:15px Arial,sans-serif;margin:30px;width:1000px;color:#000}
  h1{font-size:18px} .g{display:grid;grid-template-columns:300px 1fr;gap:20px}
  table{border-collapse:collapse;width:100%} td{border-bottom:1px solid #999;padding:6px 4px} td:last-child{text-align:right;white-space:nowrap;width:110px}
</style><h1>Ausdruck der elektronischen Lohnsteuerbescheinigung für 2025</h1>
<div class="g"><div>Max Mustermann<br>Musterstraße 12<br>80331 München<br><br>Steuerklasse/Faktor 1<br>Geburtsdatum 01.01.1985</div>
<table>${ROWS.map(([n, t, v]) => `<tr><td>${n} ${t}</td><td>${v}</td></tr>`).join('')}</table></div>`;

before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    requests.push(path);
    try {
      const body = await readFile(join(ROOT, path.endsWith('/') ? path + 'index.html' : path));
      res.writeHead(200, { 'content-type': TYPES[extname(path) || '.html'] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  await p.setContent(SHEET);
  pdf = await p.pdf({ format: 'A4', printBackground: true });
  png = await p.screenshot({ fullPage: true });
  await p.close();
});
after(async () => { await browser?.close(); server?.close(); });

async function open(ctx) {
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(base + '#lohn');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForSelector('[data-scan-open="file"]');
  return p;
}
const readTable = (p) => p.$$eval('[data-scan]', (els) => Object.fromEntries(els.map((e) => [e.dataset.scan, e.value])));
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('steuer-vn-v1')));
const de = (v) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(v);

test('PDF mit Text: Werte erkannt, geprüft und übernommen; nichts verlässt den Rechner', async () => {
  const ctx = await browser.newContext();
  await ctx.route((u) => !u.href.startsWith(base), (r) => { requests.push('EXTERN ' + r.request().url()); r.abort(); });
  const p = await open(ctx);
  assert.match(await p.textContent('.scan'), /không gửi đi đâu/);
  await p.setInputFiles('#lstbFile', { name: 'LStB_2025.pdf', mimeType: 'application/pdf', buffer: pdf });
  await p.waitForSelector('#scanRes', { timeout: 30000 });
  const t = await readTable(p);
  for (const [k, v] of Object.entries(EXPECT)) assert.equal(t[k], de(v), k);
  assert.equal(t.z15, '', 'leere Zeile 15 bleibt leer');
  assert.match(await p.textContent('#scanRes'), /Đọc được\s*10\/11/);
  // Korrektur durch den Nutzer vor dem Übernehmen
  await p.fill('[data-scan="z27"]', '500,00');
  await p.uncheck('[data-scan-use="z17"]');
  await p.click('#scanApply');
  await p.waitForSelector('[data-scan-open="file"]');
  const S = await stored(p);
  assert.equal(S.sample, false, 'Beispielprofil wird ersetzt');
  assert.equal(S.persons.A.z3, 38400);
  assert.equal(S.persons.A.z4, 4512.33);
  assert.equal(S.persons.A.z27, 500);
  assert.equal(S.persons.A.z17, undefined, 'abgewählte Zeile nicht übernommen');
  assert.equal(await p.inputValue('#f-persons-A-z3'), '38.400');
  assert.match(await p.textContent('#sum'), /€/);
  assert.ok(!requests.some((r) => r.startsWith('EXTERN')), requests.filter((r) => r.startsWith('EXTERN')).join());
  // Zweite Bescheinigung (zweiter Arbeitgeber): addieren
  await p.setInputFiles('#lstbFile', { name: 'LStB2.pdf', mimeType: 'application/pdf', buffer: pdf });
  await p.waitForSelector('#scanRes', { timeout: 30000 });
  await p.check('input[name="scanMerge"][value="add"]');
  await p.click('#scanApply');
  assert.equal((await stored(p)).persons.A.z3, 76800);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// Handyfoto-ähnlich: schief, unscharf, Schatten, JPEG – Erkennung muss trotzdem klappen
const PHOTOS = [
  ['sauber', 'none', 'none', false],
  ['schief −6° + unscharf', 'rotate(-6deg)', 'blur(1.2px)', false],
  ['schief 1,5° + Schatten', 'rotate(1.5deg)', 'none', true],
];
for (const [name, tf, filt, shadow] of PHOTOS) test(`Foto (OCR, offline): ${name}`, { timeout: 180000 }, async () => {
  const ctx = await browser.newContext();
  await ctx.route((u) => !u.href.startsWith(base), (r) => r.abort());
  const g = await ctx.newPage();
  await g.setViewportSize({ width: 1300, height: 1000 });
  await g.setContent(`<body style="margin:0;background:#8a8070"><img src="data:image/png;base64,${png.toString('base64')}" style="transform:${tf};filter:${filt};margin:60px;box-shadow:0 0 20px #000">${shadow ? '<div style="position:fixed;inset:0;background:linear-gradient(110deg,rgba(0,0,0,.45),rgba(0,0,0,0) 60%,rgba(255,255,200,.25))"></div>' : ''}</body>`);
  const jpg = await g.screenshot({ type: 'jpeg', quality: 70 });
  const p = await open(ctx);
  await p.setInputFiles('#lstbCam', { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: jpg });
  await p.waitForSelector('#scanRes', { timeout: 170000 });
  const t = await readTable(p);
  const ok = Object.entries(EXPECT).filter(([k, v]) => t[k] === de(v)).map(([k]) => k);
  assert.ok(ok.includes('z3') && ok.includes('z4'), 'Brutto und Lohnsteuer erkannt: ' + JSON.stringify(t));
  const uns = await p.$$eval('tr.uns [data-scan]', (els) => els.map((e) => e.dataset.scan));
  console.log(`# ${name}: ${ok.length}/10 richtig, unsicher markiert: ${uns.join(',') || '–'}`);
  const wrong = Object.keys(EXPECT).filter((k) => t[k] && !ok.includes(k));
  assert.deepEqual(wrong.filter((k) => !uns.includes(k)), [], 'jeder falsch gelesene Wert ist als unsicher markiert');
  assert.ok(ok.length >= 8, `mind. 8 von 10 Zeilen richtig, erkannt: ${ok.join(',')} – ${JSON.stringify(t)}`);
  assert.match(await p.textContent('#scanRes'), /ảnh chụp có thể bị đọc nhầm/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('falsche Datei / Jahr abweichend / Einzeldatei ohne Server', async () => {
  const ctx = await browser.newContext();
  const p = await open(ctx);
  await p.setInputFiles('#lstbFile', { name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from('hallo') });
  await p.waitForSelector('.scanErr');
  assert.match(await p.textContent('.scanErr'), /PDF hoặc ảnh/);
  // Bescheinigung 2025, Programm auf 2026 → Hinweis + Umschalten
  await p.evaluate(() => localStorage.setItem('steuer-vn-v1', JSON.stringify({ year: 2026, married: false, land: 'NW', church: {}, persons: { A: {}, B: {} }, kids: [], recips: [], misc: {}, na: {}, agreed: false, sample: false })));
  await p.reload();
  await p.setInputFiles('#lstbFile', { name: 'LStB.pdf', mimeType: 'application/pdf', buffer: pdf });
  await p.waitForSelector('#scanYear', { timeout: 30000 });
  await p.click('#scanYear');
  assert.equal((await stored(p)).year, 2025);
  await ctx.close();
  // Einzeldatei (file://): Hinweis auf die Online-Version statt Fehler
  const q = await browser.newPage();
  await q.goto(pathToFileURL(resolve('dist/khai-thue-duc.html')).href + '#lohn');
  await q.waitForSelector('.scanOff');
  assert.match(await q.textContent('.scanOff'), /bản online/);
  await q.close();
});

// Kamera im Browser (getUserMedia): simulierte Kamera zeigt die Bescheinigung
let ffmpeg = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }
test('Kamera: Live-Bild, Auslösen, Werte erkannt', { skip: !ffmpeg && 'ffmpeg fehlt', timeout: 180000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cam-'));
  writeFileSync(join(dir, 'sheet.png'), png);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-i', join(dir, 'sheet.png'), '-vf', 'scale=1920:-2,format=yuv420p', '-frames:v', '1', join(dir, 'sheet.y4m')]);
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${join(dir, 'sheet.y4m')}`] });
  try {
    const ctx = await b.newContext();
    await ctx.grantPermissions(['camera'], { origin: base });
    const p = await open(ctx);
    let chooser = false;
    p.on('filechooser', () => { chooser = true; });
    await p.click('[data-scan-open="cam"]');
    await p.waitForSelector('.cam video');
    await p.waitForSelector('#camShot:not([disabled])', { timeout: 15000 });
    assert.equal(chooser, false, 'keine Dateiauswahl, sondern Kamera');
    await p.click('#camShot');
    await p.waitForSelector('.cam', { state: 'detached', timeout: 10000 });
    await p.waitForSelector('#scanRes', { timeout: 170000 });
    const t = await readTable(p);
    assert.equal(t.z3, de(EXPECT.z3), JSON.stringify(t));
    assert.equal(t.z4, de(EXPECT.z4), JSON.stringify(t));
    assert.equal(await p.evaluate(() => !!document.querySelector('video')), false, 'Kamera wieder aus');
    assert.deepEqual(p.errors, []);
  } finally { await b.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('Kamera verweigert: Hinweis und Ausweg über die Kamera-App / Dateiauswahl', async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream'] });
  try {
    const ctx = await b.newContext();
    const p = await open(ctx);
    await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError')); });
    await p.click('[data-scan-open="cam"]');
    await p.waitForFunction(() => /Camera bị chặn/.test(document.querySelector('.camMsg')?.textContent || ''));
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#camNative')]);
    assert.ok(fc);
    assert.equal(await p.locator('.cam').count(), 0);
    // Escape schließt das Kamerafenster
    await p.click('[data-scan-open="cam"]');
    await p.waitForSelector('.cam');
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.cam').count(), 0);
  } finally { await b.close(); }
});
