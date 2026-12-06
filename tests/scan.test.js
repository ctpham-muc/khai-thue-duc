// Đọc Lohnsteuerbescheinigung: phân tích chữ từ PDF / OCR.
// Prüft die Zuordnung der Zeilen des Ausdrucks der elektronischen Lohnsteuerbescheinigung.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseLStB, mergePages, lastAmount, itemsToText, voteRuns, implausible } from '../scan.js';

// Text, wie pdf.js ihn aus einem typischen Lohnabrechnungs-PDF liefert (links Stammdaten, rechts Zeilen)
const PDF_TEXT = `Ausdruck der elektronischen Lohnsteuerbescheinigung für 2025
Nach § 41b Einkommensteuergesetz
Max Mustermann 1. Dauer des Dienstverhältnisses 01.01. - 31.12.
Musterstraße 12 2. Zeiträume ohne Anspruch auf Arbeitslohn Anzahl „U“
80331 München 3. Bruttoarbeitslohn einschl. Sachbezüge ohne 9. und 10. 42.350,00
Geburtsdatum 01.01.1985 4. Einbehaltene Lohnsteuer von 3. 3.310,00
Identifikationsnummer 12 345 678 901 5. Einbehaltener Solidaritätszuschlag von 3. 0,00
Steuerklasse/Faktor 1 6. Einbehaltene Kirchensteuer des Arbeitnehmers von 3. 0,00
7. Einbehaltene Kirchensteuer des Ehegatten von 3. (nur bei Konfessionsverschiedenheit) 12,00
8. In 3. enthaltene Versorgungsbezüge 0,00
11. Einbehaltene Lohnsteuer von 9. und 10. 99,00
12. Einbehaltener Solidaritätszuschlag von 9. und 10. 98,00
13. Einbehaltene Kirchensteuer des Arbeitnehmers von 9. und 10. 97,00
15. Kurzarbeitergeld, Zuschuss zum Mutterschaftsgeld, Verdienstausfallentschädigung 1.200,00
17. Steuerfreie Arbeitgeberleistungen, die auf die Entfernungspauschale anzurechnen sind 588,00
18. Pauschal besteuerte Arbeitgeberleistungen für Fahrten zwischen Wohnung und erster Tätigkeitsstätte 300,00
22. Arbeitgeber- a) zur gesetzlichen Rentenversicherung 3.938,55
anteil b) an berufsständische Versorgungseinrichtungen 0,00
23. Arbeitnehmer- a) zur gesetzlichen Rentenversicherung 3.938,56
anteil b) an berufsständische Versorgungseinrichtungen 0,00
24. Steuerfreie Arbeitgeber- a) zur gesetzlichen Krankenversicherung 3.400,00
zuschüsse b) zur privaten Krankenversicherung 0,00
c) zur gesetzlichen Pflegeversicherung 700,00
25. Arbeitnehmerbeiträge zur gesetzlichen Krankenversicherung 3.473,00
26. Arbeitnehmerbeiträge zur sozialen Pflegeversicherung 762,00
27. Arbeitnehmerbeiträge zur Arbeitslosenversicherung 550,55
28. Beiträge zur privaten Kranken- und Pflege-Pflichtversicherung 0,00`;

describe('Lohnsteuerbescheinigung lesen', () => {
  test('PDF-Text: alle benötigten Zeilen richtig zugeordnet, ähnliche Zeilen (7, 11–13, 18, 24) ignoriert', () => {
    const r = parseLStB(PDF_TEXT);
    assert.equal(r.year, 2025);
    assert.deepEqual(r.values, { z3: 42350, z4: 3310, z5: 0, z6: 0, z15: 1200, z17: 588, z22: 3938.55, z23: 3938.56, z25: 3473, z26: 762, z27: 550.55 });
  });

  test('OCR-Text mit Fehlern: Zahlen ohne Punkt, Leerzeichen, Spalten EUR | Ct, umgebrochene Beschriftung', () => {
    const ocr = `Ausdruck der elektronischen Lohnsteuerbescheinigung fur 2026
3. Bruttoarbeitslohn einschl. Sachbezuge ohne 9. und 10.   42 350,00
4, Einbehaltene Lohnsteuer von 3.      5910 00
5. Einbehaltener Solidaritatszuschlag von 3.
6. Einbehaltene Kirchensteuer des Arbeitnehmers von 3. 0,00
22. Arbeitgeberanteil zur gesetzlichen
Rentenversicherung 3938,55
23. Arbeitnehmeranteil zur gesetzlichen
Rentenversicherung 3938,55 €
25. Arbeitnehmerbeitrage zur gesetzlichen Krankenversicherung 3.473,00
26. Arbeitnehmerbeitrage zur sozialen Pflege- versicherung 762,00
27. Arbeitnehmerbeitrage zur Arbeitslosen- versicherung 550,00`;
    const r = parseLStB(ocr);
    assert.equal(r.year, 2026);
    assert.deepEqual(r.values, { z3: 42350, z4: 5910, z6: 0, z22: 3938.55, z23: 3938.55, z25: 3473, z26: 762, z27: 550 });
    assert.equal(r.values.z5, undefined, 'leere Zeile 5 → nicht erkannt statt falscher Wert');
  });

  test('Rentenversicherung ohne Angabe AG/AN: Reihenfolge 22a vor 23a', () => {
    const r = parseLStB('zur gesetzlichen Rentenversicherung 1.000,00\nzur gesetzlichen Rentenversicherung 1.001,00');
    assert.equal(r.values.z22, 1000);
    assert.equal(r.values.z23, 1001);
  });

  test('nur Zeilennummer lesbar (Text unleserlich) → Zuordnung über die Nummer', () => {
    const r = parseLStB('3. Brxttoarbxitslxhn 30.000,00\n4. Eixbxhxltxnx 2.100,00\n26. xxx 400,00');
    assert.deepEqual(r.values, { z3: 30000, z4: 2100, z26: 400 });
  });

  test('kein Lohnsteuerbescheinigungs-Text → nichts erkannt', () => {
    assert.equal(parseLStB('Rechnung Nr. 123\nGesamtbetrag 99,90\nDatum 01.02.2025').found, 0);
    assert.equal(parseLStB('').found, 0);
  });

  test('Beträge: deutsches Format, Datum wird nicht als Betrag gelesen', () => {
    assert.equal(lastAmount('Bruttoarbeitslohn 42.350,00').value, 42350);
    assert.equal(lastAmount('x 1 234,56 €').value, 1234.56);
    assert.equal(lastAmount('x 762.00').value, 762);
    assert.equal(lastAmount('Dauer 01.01. - 31.12.'), null);
    assert.equal(lastAmount('Geburtsdatum 01.01.1985'), null);
    assert.equal(lastAmount('Faktor 0,000'), null);
    assert.equal(lastAmount('3.310,00 Einbehaltene Lohnsteuer'), null, 'Zahl vor dem Text gehört nicht zu dieser Zeile');
  });

  test('mehrere Bescheinigungen (Arbeitgeberwechsel) werden addiert, leere Seiten ignoriert', () => {
    const a = parseLStB('3. Bruttoarbeitslohn 20.000,10\n4. Einbehaltene Lohnsteuer von 3. 1.000,00');
    const b = parseLStB('3. Bruttoarbeitslohn 10.000,20\n4. Einbehaltene Lohnsteuer von 3. 500,00');
    const m = mergePages([a, parseLStB('Hinweise für den Arbeitnehmer'), b]);
    assert.equal(m.sheets, 2);
    assert.deepEqual(m.values, { z3: 30000.3, z4: 1500 });
  });

  test('pdf.js-Textstücke werden nach Zeilen (y) und von links nach rechts zusammengesetzt', () => {
    const it = (s, x, y) => ({ str: s, transform: [10, 0, 0, 10, x, y], width: s.length * 5 });
    const txt = itemsToText([it('42.350,00', 500, 700), it('3.', 300, 700.5), it('Bruttoarbeitslohn', 320, 699.6), it('4.', 300, 685), it('Einbehaltene Lohnsteuer von 3.', 320, 685), it('3.310,00', 500, 685)]);
    assert.equal(txt, '3. Bruttoarbeitslohn 42.350,00\n4. Einbehaltene Lohnsteuer von 3. 3.310,00');
    assert.deepEqual(parseLStB(txt).values, { z3: 42350, z4: 3310 });
  });

  test('OCR mit Tippfehlern, ohne Punkt nach Zeilennummer, Komma als Punkt gelesen', () => {
    const t = `80331 Munchen      3. Bruttoarbeitsichn einschl Sachbezuge ohne 9. und 10      38 400.00
Steuerklasse/Faktor ]      4 Einbehaltene Lohnsteuer von 3      4512.33
GE LOL      5 Embehaltener Soldartatszuschlag von 3      0.00
22 Arbergeberanted a) zur gesetzlichen Rentenversicherung      3571.20
23 Arbetnehmeranted a) zur gesetzichen Rentenversicherung      357120
24 Steuertreie Arbeitgeberzuschusse a) zur gesetzichen Krankenversicherung      3.110.40
25 Arbetnehmerbeträge zur gesetzlichen Krankenversicherung      3.302.40
26 Arbetnehmerbeträge zur sozialen Pfiegeversicherung      691.20`;
    const r = parseLStB(t, { ocr: true });
    assert.deepEqual(r.values, { z3: 38400, z4: 4512.33, z5: 0, z22: 3571.2, z23: 3571.2, z25: 3302.4, z26: 691.2 });
    assert.deepEqual(r.unsure, ['z23'], 'Betrag ohne Komma (357120) wird als unsicher markiert');
    assert.equal(parseLStB(t).values.z23, undefined, 'im PDF-Text wird nicht geraten');
  });

  test('mehrere OCR-Durchläufe: Mehrheit gewinnt, Abweichungen werden markiert', () => {
    const r = voteRuns([
      { values: { z3: 38400, z4: 4812.38 }, found: 2 },
      { values: { z3: 38400, z4: 4512.33, z27: 499.2 }, found: 3 },
      { values: { z4: 4512.33 }, found: 1, year: 2025 },
    ]);
    assert.deepEqual(r.values, { z3: 38400, z4: 4512.33, z27: 499.2 });
    assert.deepEqual(r.unsure, ['z4']);
    assert.equal(r.year, 2025);
  });

  test('Plausibilität: typische OCR-Fehler (Ziffer zu viel / zu wenig) werden markiert', () => {
    const ok = { z3: 38400, z4: 4512.33, z5: 0, z6: 0, z22: 3571.2, z23: 3571.2, z25: 3302.4, z26: 691.2, z27: 499.2, z17: 696 };
    assert.deepEqual(implausible(ok), []);
    assert.deepEqual(implausible({ ...ok, z26: 2691.2 }), ['z26']);
    assert.deepEqual(implausible({ ...ok, z25: 330.24, z4: 45123.3 }), ['z25', 'z4']);
    assert.deepEqual(implausible({ ...ok, z5: 400 }), ['z5']);
  });
});
