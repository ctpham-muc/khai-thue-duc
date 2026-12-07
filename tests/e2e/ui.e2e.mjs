// Browser-Tests der Oberfläche (Playwright). Ausführen: npm run test:e2e
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { /* nicht installiert */ }

const URL = pathToFileURL(resolve('dist/khai-thue-duc.html')).href;
let browser;

async function open(hash = '', viewport = { width: 1400, height: 1000 }, fresh = true) {
  const page = await browser.newPage({ viewport });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.goto(URL + hash);
  if (fresh) { await page.evaluate(() => localStorage.clear()); await page.goto(URL + hash); await page.reload(); }
  await page.waitForSelector('#form h2');
  return page;
}
const sumText = (p) => p.textContent('#sum .big');

describe('Oberfläche (E2E)', { skip: !chromium && 'Playwright nicht installiert' }, () => {
  before(async () => { browser = await chromium.launch(); });
  after(async () => { await browser?.close(); });

  test('Startseite mit Beispieldaten: +2.289 € Erstattung, keine JS-Fehler', async () => {
    const p = await open('#start');
    assert.match(await sumText(p), /\+2\.289/);
    assert.match(await p.textContent('.sample'), /hồ sơ mẫu/);
    assert.deepEqual(p.errors, []);
    await p.close();
  });

  test('alle 9 Schritte lassen sich öffnen, ohne Fehler und ohne seitliches Scrollen', async () => {
    for (const vp of [{ width: 1400, height: 900 }, { width: 1232, height: 900 }, { width: 390, height: 844 }]) {
      const p = await open('#start', vp);
      for (const id of ['start', 'lohn', 'wk', 'vorsorge', 'kinder', 'unterhalt', 'haushalt', 'andere', 'ergebnis']) {
        await p.evaluate((h) => { location.hash = h; }, id);
        await p.waitForFunction((h) => document.querySelector(`#nav a[href="#${h}"]`)?.classList.contains('on'), id);
        const sw = await p.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(sw <= vp.width, `${id} @ ${vp.width}px: scrollWidth ${sw}`);
      }
      assert.deepEqual(p.errors, []);
      await p.close();
    }
  });

  test('leeres Profil: „– €“ statt +0 €, kein negatives Einkommen', async () => {
    const p = await open('#start');
    await p.click('#fresh');
    assert.match(await sumText(p), /–/);
    assert.match(await p.textContent('#sum'), /Chưa đủ số liệu/);
    await p.close();
  });

  test('Eingabe Lohn: Schätzung aktualisiert sich live, deutsches Zahlenformat', async () => {
    const p = await open('#start');
    await p.click('#fresh');
    await p.goto(URL + '#lohn');
    await p.fill('#f-persons-A-z3', '45.000');
    await p.fill('#f-persons-A-z4', '6.800,00');
    for (const [id, v] of [['z22', '4185'], ['z23', '4185'], ['z25', '3690'], ['z26', '810'], ['z27', '585']]) await p.fill(`#f-persons-A-${id}`, v);
    // Ohne Fahrtkosten: Pauschbetrag → Erstattung
    const t = await sumText(p);
    assert.match(t, /^\+/);
    // Fahrtkosten erhöhen die Erstattung auf 1.251 € (Handrechnung in formulas.test.js)
    await p.goto(URL + '#wk');
    await p.fill('#f-persons-A-tage', '220');
    await p.fill('#f-persons-A-km', '30');
    // mit Kontoführungspauschale (16 €, im leeren Profil vorausgewählt): 16 € × ~31 % ≈ 5 € mehr
    assert.match(await sumText(p), /\+1\.256/);
    // ohne Kontoführungspauschale exakt wie Handrechnung: 1.251 €
    await p.uncheck('#f-persons-A-konto');
    assert.match(await sumText(p), /\+1\.251/);
    await p.close();
  });

  test('Lohnsteuerbescheinigung: aktive Zeile wird hervorgehoben, Auszug unter dem Feld', async () => {
    const p = await open('#lohn');
    await p.click('#f-persons-A-z25');
    assert.equal(await p.getAttribute('.lstb .lr.hl', 'data-l'), '25');
    assert.ok(await p.isVisible('.f:focus-within .lpeek .pk.cur'));
    assert.match(await p.textContent('.f:focus-within .pk.cur'), /^25\./);
    await p.fill('#f-persons-A-z25', '1234');
    assert.match(await p.textContent('.f:focus-within .pk.cur .lv'), /1\.234/);
    // Klick auf Zeile in der Bescheinigung springt zum Feld
    await p.click('.lstb .lr[data-l="4"]');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'f-persons-A-z4');
    await p.close();
  });

  test('Verheiratet: zwei Personen-Tabs, Splitting', async () => {
    const p = await open('#start');
    await p.click('#fresh');
    await p.selectOption('#f-married', '1');
    await p.goto(URL + '#lohn');
    assert.equal(await p.locator('.tabs button').count(), 2);
    await p.click('.tabs button[data-person="B"]');
    await p.fill('#f-persons-B-z3', '20000');
    assert.equal(await p.inputValue('#f-persons-B-z3'), '20000');
    await p.close();
  });

  test('Kinder: Geburtsjahr nach Steuerjahr und Monate > 12 werden abgelehnt', async () => {
    const p = await open('#start');
    await p.click('#fresh');
    await p.goto(URL + '#kinder');
    await p.click('button[data-add="kids"]');
    const box = (id) => p.locator(`#f-kids-0-${id}`).locator('xpath=ancestor::div[contains(@class,"f")][1]');
    await p.fill('#f-kids-0-geburtsjahr', '2027');
    await p.fill('#f-kids-0-monate', '13');
    assert.match(await box('geburtsjahr').getAttribute('class'), /\bbad\b/);
    assert.match(await box('geburtsjahr').locator('.errMsg').textContent(), /không được sau năm khai thuế 2025/);
    assert.match(await box('monate').locator('.errMsg').textContent(), /tối đa 12 tháng/);
    await p.waitForFunction(() => /st-partial/.test(document.querySelector('#nav a[href="#kinder"]').className));
    // Kind mit ungültigem Jahr zählt nicht für das Kindergeld
    assert.doesNotMatch(await p.textContent('#sum'), /Kindergeld đã nhận/);
    await p.fill('#f-kids-0-geburtsjahr', '2019');
    await p.fill('#f-kids-0-monate', '12');
    assert.doesNotMatch(await box('geburtsjahr').getAttribute('class'), /\bbad\b/);
    assert.equal(await box('monate').locator('.errMsg').isHidden(), true);
    await p.waitForFunction(() => /st-done/.test(document.querySelector('#nav a[href="#kinder"]').className));
    // Prüfseite listet ungültige Werte
    await p.fill('#f-kids-0-monate', '20');
    await p.goto(URL + '#ergebnis');
    assert.match(await p.textContent('.ckList'), /Số tháng nhận Kindergeld.*tối đa 12 tháng/);
    await p.close();
  });

  test('Kinder hinzufügen und löschen; Geburtsjahr ohne Tausenderpunkt', async () => {
    const p = await open('#start');
    await p.click('#fresh');
    await p.goto(URL + '#kinder');
    await p.click('button[data-add="kids"]');
    await p.fill('#f-kids-0-geburtsjahr', '2019');
    await p.locator('#f-kids-0-geburtsjahr').blur();
    assert.equal(await p.inputValue('#f-kids-0-geburtsjahr'), '2019');
    assert.equal(await p.locator('.card').count(), 1);
    await p.click('button[data-del="kids.0"]');
    assert.equal(await p.locator('.card').count(), 0);
    await p.close();
  });

  test('Unterhalt nach Vietnam erhöht die Erstattung', async () => {
    const p = await open('#start');
    const before = await sumText(p);
    await p.goto(URL + '#unterhalt');
    await p.fill('#f-recips-0-betrag', '6000');
    const after = await sumText(p);
    const num = (s) => Number(s.replace(/[^\d,-]/g, '').replace(',', '.'));
    assert.ok(num(after) > num(before), `${before} → ${after}`);
    await p.close();
  });

  test('Balken: grüner Abschnitt bei Erstattung, roter bei Nachzahlung', async () => {
    const p = await open('#lohn');
    assert.ok(await p.isVisible('#sum .track .gain'));
    await p.fill('#f-persons-A-z4', '500');
    assert.ok(await p.isVisible('#sum .track .loss'));
    assert.match(await sumText(p), /^−/);
    await p.close();
  });

  test('Ergebnis: Rechenweg, ELSTER-Karte und Dokumentenliste', async () => {
    const p = await open('#start');
    await p.check('input[data-path="agreed"]');
    await p.goto(URL + '#ergebnis');
    assert.match(await p.textContent('.verdict'), /2\.289/);
    assert.ok(await p.locator('.calc tr').count() > 10);
    assert.match(await p.textContent('.map'), /Anlage N/);
    assert.match(await p.textContent('.map'), /Anlage Unterhalt/);
    assert.match(await p.textContent('.docsAll'), /Lohnsteuerbescheinigung/);
    await p.close();
  });

  test('Ergebnis: Zusammenfassung als Datei, Kopieren, Datensicherung und Wiederherstellung', async () => {
    const { readFile, writeFile } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const p = await open('#start');
    await p.check('input[data-path="agreed"]');
    await p.goto(URL + '#ergebnis');
    // Text-Datei
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#saveTxt')]);
    assert.match(dl.suggestedFilename(), /^khai-thue-2025-tom-tat-\d{8}\.txt$/);
    const txt = await readFile(await dl.path(), 'utf8');
    assert.match(txt, /KHAI THUẾ ĐỨC – BẢN TÓM TẮT/);
    assert.match(txt, /được HOÀN 2\.289 €/);
    assert.match(txt, /ĐIỀN VÀO ELSTER/);
    assert.match(txt, /\[Anlage Unterhalt/);
    assert.match(txt, /Lohnsteuerbescheinigung/);
    assert.doesNotMatch(txt, /<[a-z]/i); // kein HTML
    assert.match(await p.textContent('#saveMsg'), /Đã tải file/);
    // Kopieren (Fallback ohne Clipboard-API)
    await p.click('#copy');
    await p.waitForFunction(() => /sao chép/.test(document.querySelector('#saveMsg').textContent), null, { timeout: 5000 });
    // Datensicherung
    const [dj] = await Promise.all([p.waitForEvent('download'), p.click('#saveJson')]);
    assert.match(dj.suggestedFilename(), /\.json$/);
    const backup = JSON.parse(await readFile(await dj.path(), 'utf8'));
    assert.equal(backup.app, 'khai-thue-duc');
    assert.equal(backup.data.persons.A.z3, 42350);
    // Daten löschen, dann aus Datei wiederherstellen
    await p.click('#reset'); await p.click('#reset');
    await p.waitForFunction(() => location.hash === '#start');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('steuer-vn-v1')).persons.A.z3), undefined);
    await p.setInputFiles('#jsonFile', await dj.path());
    await p.waitForSelector('#toast.show');
    assert.match(await p.textContent('#toast'), /Đã mở dữ liệu/);
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('steuer-vn-v1')).persons.A.z3), 42350);
    // Falsche Datei wird abgelehnt, Daten bleiben
    const bad = join(tmpdir(), 'kein-backup.json');
    await writeFile(bad, '{"hello":1}');
    await p.setInputFiles('#jsonFile', bad);
    await p.waitForFunction(() => document.querySelector('#toast').classList.contains('bad'));
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('steuer-vn-v1')).persons.A.z3), 42350);
    assert.deepEqual(p.errors, []);
    await p.close();
  });

  test('Druckansicht: nur Ergebnis, ohne Menü und Buttons', async () => {
    const p = await open('#start');
    await p.check('input[data-path="agreed"]');
    await p.goto(URL + '#ergebnis');
    await p.emulateMedia({ media: 'print' });
    for (const sel of ['#nav', '#sum', '.top', '.saveBox', '.gloss']) assert.equal(await p.isVisible(sel), false, sel);
    assert.equal(await p.isVisible('.verdict'), true);
    await p.close();
  });

  test('Daten bleiben nach Neuladen erhalten (localStorage)', async () => {
    const p = await open('#lohn');
    await p.fill('#f-persons-A-z3', '50000');
    await p.reload();
    await p.waitForSelector('#f-persons-A-z3');
    assert.equal(await p.inputValue('#f-persons-A-z3'), '50.000');
    await p.close();
  });

  test('Abkürzungsverzeichnis vorhanden, Link springt dorthin', async () => {
    const p = await open('#lohn');
    for (const k of ['EÜR', 'BMF', 'ELSTER', 'zvE', 'KiSt', 'Anlage N']) assert.match(await p.textContent('#viet-tat'), new RegExp(k));
    await p.click('footer a[href="#viet-tat"]');
    await p.waitForTimeout(300);
    const top = await p.$eval('#viet-tat', (el) => el.getBoundingClientRect().top);
    assert.ok(top < 200, `top ${top}`);
    assert.equal(await p.textContent('#form h2'), 'Lương & thuế đã khấu trừ'); // Schritt bleibt
    await p.close();
  });

  test('Menü-Status: grün = fertig, orange = unvollständig, grau = leer', async () => {
    const p = await open('#start');
    // Beispiel: nur der rechtliche Hinweis fehlt
    assert.match(await p.getAttribute('#nav a[href="#start"]', 'class'), /st-partial/);
    for (const id of ['lohn', 'wk', 'vorsorge', 'kinder', 'unterhalt', 'haushalt', 'andere']) {
      assert.match(await p.getAttribute(`#nav a[href="#${id}"]`, 'class'), /st-done/, id);
    }
    await p.check('input[data-path="agreed"]');
    assert.match(await p.getAttribute('#nav a[href="#start"]', 'class'), /st-done/);
    // leeres Profil: alles grau
    await p.click('#fresh');
    for (const id of ['lohn', 'wk', 'kinder']) assert.match(await p.getAttribute(`#nav a[href="#${id}"]`, 'class'), /st-empty/, id);
    // nur Bruttolohn → orange, fehlende Pflichtfelder markiert
    await p.goto(URL + '#lohn');
    await p.fill('#f-persons-A-z3', '40000');
    assert.match(await p.getAttribute('#nav a[href="#lohn"]', 'class'), /st-partial/);
    assert.match(await p.textContent('#nav a[href="#lohn"] small'), /Còn thiếu 6 mục/);
    await p.reload();
    await p.waitForSelector('#form h2');
    assert.equal(await p.locator('.f.miss').count(), 6);
    assert.ok(await p.locator('.lab .req').count() >= 7); // Pflichtfelder mit *
    // Ausfüllen entfernt die Markierung sofort
    await p.fill('#f-persons-A-z4', '5000');
    assert.equal(await p.locator('.f.miss').count(), 5);
    assert.match(await p.textContent('#form > .missBox'), /Còn thiếu 5/);
    await p.close();
  });

  test('Optionaler Schritt: „Không, tôi không có khoản nào“ → grün', async () => {
    const p = await open('#start');
    await p.click('#fresh');
    await p.goto(URL + '#kinder');
    assert.match(await p.getAttribute('#nav a[href="#kinder"]', 'class'), /st-empty/);
    await p.check('#na-kinder');
    assert.match(await p.getAttribute('#nav a[href="#kinder"]', 'class'), /st-done/);
    // Kind hinzugefügt, aber Pflichtfelder leer → orange
    await p.uncheck('#na-kinder');
    await p.click('button[data-add="kids"]');
    assert.match(await p.getAttribute('#nav a[href="#kinder"]', 'class'), /st-partial/);
    await p.close();
  });

  test('„Không có khoản nào“ bei ausgefüllten Feldern: Felder gesperrt, nicht berechnet, Werte bleiben erhalten', async () => {
    const p = await open('#wk');
    const before = await sumText(p);
    assert.equal(await p.isDisabled('#f-persons-A-km'), false);
    await p.check('#na-wk');
    await p.waitForSelector('fieldset.naOff[disabled]');
    assert.equal(await p.isDisabled('#f-persons-A-km'), true, 'Feld gesperrt');
    assert.equal(await p.inputValue('#f-persons-A-km'), '18', 'Wert bleibt sichtbar');
    assert.match(await p.textContent('.naTop'), /KHÔNG được tính/);
    const off = await sumText(p);
    assert.notEqual(off, before, 'Erstattung ändert sich, Werbungskosten nicht mehr berechnet');
    assert.match(await p.getAttribute('#nav a[href="#wk"]', 'class'), /st-done/);
    // ELSTER-Karte ohne Fahrtkosten
    await p.goto(p.url().replace(/#.*/, '') + '#ergebnis');
    await p.waitForSelector('#form h2');
    const S = await p.evaluate(() => JSON.parse(localStorage.getItem('steuer-vn-v1')));
    assert.equal(S.persons.A.km, 18, 'Wert gespeichert');
    // Unterhalt ebenso: Liste gesperrt, Hinzufügen nicht möglich
    await p.goto(p.url().replace(/#.*/, '') + '#unterhalt');
    await p.check('#na-unterhalt');
    assert.equal(await p.isDisabled('button[data-add="recips"]'), true);
    await p.uncheck('#na-unterhalt');
    // Häkchen entfernen → Werte zählen wieder
    await p.goto(p.url().replace(/#.*/, '') + '#wk');
    await p.uncheck('#na-wk');
    assert.equal(await p.isDisabled('#f-persons-A-km'), false);
    assert.equal(await sumText(p), before);
    assert.deepEqual(p.errors, []);
    await p.close();
  });

  test('Ergebnis-Prüfung: listet Fehlendes, fragt optionale Schritte nach', async () => {
    const p = await open('#start');
    await p.click('#fresh');
    await p.goto(URL + '#ergebnis');
    assert.ok(await p.isVisible('.ckHead.bad'));
    const reqText = await p.textContent('.ckList');
    assert.match(reqText, /Tổng lương cả năm/);
    assert.match(reqText, /Xác nhận lưu ý pháp lý/);
    assert.equal(await p.locator('.verdict').count(), 0);
    // Optionale Schritte: 6 Nachfragen (inkl. Werbungskosten)
    assert.equal(await p.locator('.ckItem.opt-i').count(), 6);
    await p.click('button[data-na="kinder"]');
    assert.equal(await p.locator('.ckItem.opt-i').count(), 5);
    assert.match(await p.getAttribute('#nav a[href="#kinder"]', 'class'), /st-done/);
    // „Điền ngay“ führt zum Schritt und markiert fehlende Felder
    await p.click('.ckItem.req-i a[data-fix="lohn"]');
    await p.waitForFunction(() => location.hash === '#lohn' && document.querySelector('#form h2')?.textContent.startsWith('Lương'));
    await p.waitForSelector('.f.miss', { timeout: 3000 });
    assert.equal(await p.locator('.f.miss').count(), 7);
    // Vorläufiges Ergebnis trotzdem möglich
    await p.goto(URL + '#ergebnis');
    await p.click('#showres');
    assert.match(await p.textContent('#form > .missBox, .missBox'), /Kết quả tạm tính/);
    await p.close();
  });

  test('Werbungskosten: Tage und km nur paarweise Pflicht', async () => {
    const p = await open('#start');
    await p.click('#fresh');
    await p.goto(URL + '#wk');
    await p.waitForSelector('#f-persons-A-tage');
    assert.match(await p.getAttribute('#nav a[href="#wk"]', 'class'), /st-empty/);
    assert.equal(await p.locator('#form .f .req:not([hidden])').count(), 0);
    await p.fill('#f-persons-A-tage', '215');
    await p.waitForFunction(() => /st-partial/.test(document.querySelector('#nav a[href="#wk"]').className));
    await p.fill('#f-persons-A-km', '18');
    await p.waitForFunction(() => /st-done/.test(document.querySelector('#nav a[href="#wk"]').className));
    // Sternchen erscheint/verschwindet live
    await p.fill('#f-persons-A-tage', '');
    await p.waitForFunction(() => !document.querySelector('[data-req-for="persons.A.tage"]').hidden);
    assert.match(await p.textContent('.pairNote:not([hidden])'), /đã điền khoảng cách/);
    await p.fill('#f-persons-A-km', '');
    await p.waitForFunction(() => document.querySelector('[data-req-for="persons.A.tage"]').hidden);
    assert.equal(await p.locator('#form .f .req:not([hidden])').count(), 0);
    await p.close();
  });

  test('offline: keine externen Anfragen, eingebettete Schrift aktiv', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const ext = [];
    await ctx.route('**/*', (r) => { if (r.request().url().startsWith('file:')) return r.continue(); ext.push(r.request().url()); return r.abort(); });
    const p = await ctx.newPage();
    await p.goto(URL + '#start');
    await p.waitForSelector('#nav a');
    await p.evaluate(() => document.fonts.ready);
    assert.deepEqual(ext, []);
    for (const w of [400, 700, 800]) assert.ok(await p.evaluate((w) => document.fonts.check(`${w} 16px "Be Vietnam Pro"`, 'Thuế Đức ữ'), w), 'Schrift ' + w);
    const loaded = await p.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded' && f.family.includes('Be Vietnam')).length);
    assert.ok(loaded >= 3, 'geladene Schriftschnitte: ' + loaded);
    await ctx.close();
  });

  test('vollständig ausgefüllt → Ergebnis direkt ohne Nachfrage', async () => {
    const p = await open('#start');
    await p.check('input[data-path="agreed"]');
    await p.goto(URL + '#ergebnis');
    assert.equal(await p.locator('.ckHead').count(), 0);
    assert.equal(await p.locator('.missBox').count(), 0);
    assert.match(await p.textContent('.verdict'), /2\.289/);
    assert.match(await p.textContent('.progN'), /8\/8/);
    await p.close();
  });

  test('immer heller Hintergrund, auch im Dunkelmodus', async () => {
    const page = await browser.newPage({ colorScheme: 'dark' });
    await page.goto(URL);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)');
    await page.close();
  });
});
