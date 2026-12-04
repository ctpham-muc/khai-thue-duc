// Kiểm tra công thức tính thuế so với luật (EStG, SolzG) và giá trị công bố.
// Prüft die Formeln gegen Gesetz und veröffentlichte Tabellenwerte.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PARAMS, tarifESt, estMitProgression, zumutbar, soli, compute } from '../engine.js';

// ---------------------------------------------------------------------------
// Hilfsfunktion: Fall eines ledigen Arbeitnehmers
const single = (x = {}, extra = {}) => ({
  year: 2025, married: false, land: 'NW', church: {}, kids: [], recips: [], misc: {},
  persons: { A: { z3: 45000, z4: 6800, z22: 4185, z23: 4185, z25: 3690, z26: 810, z27: 585, ...x } },
  ...extra,
});

describe('§32a EStG – Tarif gegen veröffentlichte Tabellenwerte', () => {
  // Grundtabelle/Splittingtabelle 2025 (lohn-info.de), 2026 (rechner-hub.de)
  test('2025 Grundtabelle: zvE 40.000 € → 7.320 €', () => assert.equal(tarifESt(2025, 40000, false), 7320));
  test('2025 Splittingtabelle: zvE 40.000 € → 3.278 €', () => assert.equal(tarifESt(2025, 40000, true), 3278));
  test('2026 Grundtabelle: zvE 40.000 € → 7.209 €', () => assert.equal(tarifESt(2026, 40000, false), 7209));

  test('Grundfreibetrag: 0 € bis 12.096 € (2025) / 12.348 € (2026)', () => {
    assert.equal(tarifESt(2025, 12096, false), 0);
    assert.equal(tarifESt(2026, 12348, false), 0);
    assert.ok(tarifESt(2025, 12200, false) > 0);
  });

  test('Spitzensteuersatz: Grenzsteuersatz 42 % bzw. 45 %', () => {
    for (const y of [2025, 2026]) {
      assert.equal(tarifESt(y, 100100, false) - tarifESt(y, 100000, false), 42);
      assert.equal(tarifESt(y, 300100, false) - tarifESt(y, 300000, false), 45);
    }
  });

  test('Tarif ist stetig und monoton steigend (0 – 400.000 €)', () => {
    for (const y of [2025, 2026]) {
      let prev = 0;
      for (let x = 0; x <= 400000; x += 50) {
        const t = tarifESt(y, x, false);
        assert.ok(t >= prev, `${y}: Steuer sinkt bei ${x}`);
        assert.ok(t - prev <= 50 * 0.45 + 1, `${y}: Sprung bei ${x}`);
        prev = t;
      }
    }
  });

  test('Abrundung: zvE und Steuer auf volle Euro abgerundet', () => {
    assert.equal(tarifESt(2025, 40000.99, false), tarifESt(2025, 40000, false));
    assert.ok(Number.isInteger(tarifESt(2026, 33333, false)));
  });

  test('Splitting = 2 × Steuer auf das halbe zvE (§32a Abs. 5)', () => {
    for (const x of [30000, 80001, 150000]) assert.equal(tarifESt(2026, x, true), 2 * tarifESt(2026, Math.floor(x / 2), false));
  });
});

describe('§32b EStG – Progressionsvorbehalt', () => {
  test('besonderer Steuersatz = Steuer(zvE + PV) / (zvE + PV), angewendet auf zvE', () => {
    const zvE = 30000, pv = 8000;
    const expected = Math.floor(zvE * (tarifESt(2025, zvE + pv, false) / (zvE + pv)));
    assert.equal(estMitProgression(2025, zvE, false, pv), expected);
    assert.ok(expected > tarifESt(2025, zvE, false));
  });
  test('ALG I erhöht die Steuer, ist aber selbst steuerfrei', () => {
    const a = compute(single());
    const b = compute(single({}, { misc: { alg: 6000 } }));
    assert.equal(a.zvE, b.zvE);
    assert.ok(b.tax.est > a.tax.est);
  });
});

describe('SolzG – Solidaritätszuschlag', () => {
  test('bis zur Freigrenze 0 € (2025: 19.950 €, 2026: 20.350 €)', () => {
    assert.equal(soli(2025, 19950, false), 0);
    assert.equal(soli(2026, 20350, false), 0);
    assert.equal(soli(2026, 40700, true), 0);
  });
  test('Milderungszone: höchstens 11,9 % des Unterschiedsbetrags (§4 SolzG)', () => {
    assert.equal(soli(2025, 21000, false), 124.95); // (21.000 − 19.950) × 11,9 %
  });
  test('oberhalb der Milderungszone volle 5,5 %', () => {
    assert.equal(soli(2025, 50000, false), 2750);
  });
});

describe('§33 Abs. 3 EStG – zumutbare Belastung (stufenweise, BFH VI R 75/14)', () => {
  test('ledig, keine Kinder: 5/6/7 %', () => assert.equal(zumutbar(40000, false, 0), 2246)); // 767 + 1.479,6
  test('verheiratet, keine Kinder: 4/5/6 %', () => assert.equal(zumutbar(40000, true, 0), 1846)); // 613,6 + 1.233
  test('1–2 Kinder: 2/3/4 %', () => assert.equal(zumutbar(60000, true, 2), 1735)); // 306,8 + 1.073,7 + 354,8 = 1.735,3
  test('ab 3 Kinder: 1/1/2 %', () => assert.equal(zumutbar(10000, false, 3), 100));
});

describe('Vollständige Handrechnung (ledig, 2025)', () => {
  // Brutto 45.000 €, 220 Tage × 30 km, gesetzliche Versicherung, keine Kirche
  // Fahrtkosten: 220 × (20 × 0,30 + 10 × 0,38) = 2.156 € > 1.230 € Pauschbetrag
  // Einkünfte: 45.000 − 2.156 = 42.844 €
  // Altersvorsorge: (4.185 + 4.185) − 4.185 AG-Anteil = 4.185 €
  // Sonstige Vorsorge: KV 3.690 × 96 % + PV 810 = 4.352,40 € (> 1.900 € Höchstbetrag → Basis zählt)
  // Vorsorge gesamt: 8.537 €; Sonderausgaben-Pauschbetrag 36 €
  // zvE: 42.844 − 8.537 − 36 = 34.271 €
  // ESt 2025: z = 1,6828 → (176,64 z + 2.397) z + 1.015,13 = 5.549 €
  // Erstattung: 6.800 − 5.549 = 1.251 €
  const r = compute(single({ tage: 220, km: 30 }));
  test('Werbungskosten 2.156 €', () => assert.equal(r.wk.A.used, 2156));
  test('Gesamtbetrag der Einkünfte 42.844 €', () => assert.equal(r.gde, 42844));
  test('zu versteuerndes Einkommen 34.271 €', () => assert.equal(r.zvE, 34271));
  test('Einkommensteuer 5.549 €, kein Soli', () => { assert.equal(r.tax.est, 5549); assert.equal(r.tax.soli, 0); });
  test('Erstattung 1.251 €', () => assert.equal(r.refund, 1251));
});

describe('Werbungskosten (§9, §9a EStG)', () => {
  test('ohne Belege: Arbeitnehmer-Pauschbetrag 1.230 €', () => assert.equal(compute(single()).wk.A.used, 1230));
  test('Pauschbetrag höchstens bis zur Höhe des Lohns', () => assert.equal(compute(single({ z3: 500, z4: 0 })).wk.A.used, 500));
  test('Homeoffice: 6 €/Tag, höchstens 1.260 €', () => {
    const r = compute(single({ homeTage: 300, arbeitsmittel: 100 }));
    assert.equal(r.wk.A.actual, 1260 + 100);
  });
  test('steuerfreie Fahrtkostenzuschüsse (Zeile 17) mindern die Entfernungspauschale', () => {
    const r = compute(single({ tage: 200, km: 20, z17: 500 }));
    assert.equal(r.wk.A.items[0][1], 200 * 20 * 0.30 - 500);
  });
  test('2026: 0,38 € ab dem ersten Kilometer', () => {
    assert.equal(compute({ ...single({ tage: 100, km: 30 }), year: 2026 }).wk.A.items[0][1], Math.floor(100 * 30 * 0.38));
  });
  test('Kontoführungspauschale 16 € nur bei Arbeitslohn', () => {
    assert.equal(compute(single({ konto: true, arbeitsmittel: 1300 })).wk.A.actual, 1316);
    assert.equal(compute(single({ z3: 0, z4: 0, konto: true })).gde, 0);
  });
});

describe('Vorsorgeaufwendungen (§10 EStG)', () => {
  test('Altersvorsorge: 100 % abzüglich steuerfreier AG-Anteil', () => {
    const r = compute(single());
    assert.ok(r.steps.some((s) => s.label.includes('Altersvorsorge') && s.value === -4185));
  });
  test('Altersvorsorge-Höchstbetrag 29.344 € (2025)', () => {
    const r = compute(single({}, { misc: { ruerup: 100000 } }));
    assert.ok(r.steps.some((s) => s.label.includes('Altersvorsorge') && s.value === -(29344 - 4185)));
  });
  test('Basis-KV mit 96 % (Krankengeldanteil 4 % abgezogen)', () => {
    const r = compute(single({ z25: 1000, z26: 0, z27: 0 }));
    assert.ok(r.steps.some((s) => s.label.includes('sonstige') && s.value === -960)); // nur Basis
    // weitere Beiträge (ALV) nur bis zum Höchstbetrag 1.900 €
    const r1 = compute(single({ z25: 1000, z26: 0, z27: 2000 }));
    assert.ok(r1.steps.some((s) => s.label.includes('sonstige') && s.value === -1900));
    const r2 = compute(single({ z25: 3000, z26: 0, z27: 0 }));
    assert.ok(r2.steps.some((s) => s.label.includes('sonstige') && s.value === -2880));
  });
});

describe('Sonderausgaben', () => {
  test('Pauschbetrag 36 € / 72 € (zusammen)', () => {
    assert.ok(compute(single()).steps.some((s) => s.label.includes('Sonderausgaben') && s.value === -36));
  });
  test('Spenden höchstens 20 % des Gesamtbetrags der Einkünfte', () => {
    const r = compute(single({}, { misc: { spenden: 1e6 } }));
    assert.ok(r.steps.some((s) => s.label.includes('Sonderausgaben') && s.value === -Math.floor(r.gde * 0.2)));
  });
  test('Kinderbetreuung: 80 %, höchstens 4.800 €, nur Kinder unter 14', () => {
    const mk = (cost, born) => compute(single({}, { kids: [{ geburtsjahr: born, monate: 12, betreuung: cost }] }));
    const sa = (r) => -r.steps.find((s) => s.label.includes('Sonderausgaben')).value;
    assert.equal(sa(mk(1000, 2020)), 800);
    assert.equal(sa(mk(10000, 2020)), 4800);
    assert.equal(sa(mk(1000, 2010)), 36); // 15 Jahre → nur Pauschbetrag
  });
});

describe('Kinder: Günstigerprüfung (§31 EStG)', () => {
  test('ungültiges Geburtsjahr (nach dem Steuerjahr / über 25) wird nicht gezählt', () => {
    const mk = (born) => compute(single({}, { kids: [{ geburtsjahr: born, monate: 12, voll: true }] })).kids.kgSum;
    assert.equal(mk(2026), 0); // Steuerjahr 2025, Kind 2026 geboren
    assert.equal(mk(1999), 0); // 26 Jahre
    assert.equal(mk(2000), 255 * 12); // wird 2025 25 → zählt noch
    assert.equal(mk(2025), 255 * 12);
  });
  test('Monate werden auf 12 begrenzt', () => {
    const r = compute(single({}, { kids: [{ geburtsjahr: 2018, monate: 15, voll: true }] }));
    assert.equal(r.kids.kgSum, 255 * 12);
  });
  test('mittleres Einkommen: Kindergeld günstiger', () => {
    const r = compute(single({}, { kids: [{ geburtsjahr: 2018, monate: 12, voll: true }] }));
    assert.equal(r.kids.kfbBetter, false);
    assert.equal(r.kids.kgSum, 255 * 12);
  });
  test('hohes Einkommen: Kinderfreibetrag + Hinzurechnung des Kindergelds', () => {
    const s = single({ z3: 200000, z4: 60000 }, { married: true, kids: [{ geburtsjahr: 2018, monate: 12 }] });
    s.persons.B = { z3: 0 };
    const r = compute(s);
    assert.equal(r.kids.kfbBetter, true);
    assert.equal(r.kids.kfbSum, 6672 + 2928);
    const tarif = estMitProgression(2025, r.zvE, true, 0);
    assert.equal(r.tax.est, tarif + r.kids.kgSum);
  });
  test('Soli/KiSt immer mit Kinderfreibetrag berechnet (§3 Abs. 2 SolzG)', () => {
    const s = single({ z3: 120000, z4: 30000 }, { church: { A: true }, kids: [{ geburtsjahr: 2018, monate: 12, voll: true }] });
    const r = compute(s);
    const base = estMitProgression(2025, Math.max(0, r.zvE - (r.kids.kfbBetter ? 0 : r.kids.kfbSum)), false, 0);
    assert.ok(Math.abs(r.tax.kist - base * 0.09) < 0.01);
  });
  test('Monatsprinzip: Kind ab Oktober → 3/12', () => {
    const r = compute(single({}, { kids: [{ geburtsjahr: 2025, monate: 3, voll: true }] }));
    assert.equal(r.kids.kgSum, 255 * 3);
    assert.equal(r.kids.kfbSum, Math.floor((6672 + 2928) * 3 / 12));
  });
  test('Alleinerziehende: 4.260 € + 240 € je weiteres Kind (§24b)', () => {
    const kids = [{ geburtsjahr: 2018, monate: 12 }, { geburtsjahr: 2020, monate: 12 }];
    const a = compute(single({}, { kids }));
    const b = compute(single({}, { kids, alleinerziehend: true }));
    assert.equal(a.gde - b.gde, 4500);
  });
});

describe('Unterhalt an Angehörige in Vietnam (§33a EStG)', () => {
  const withRecip = (r, extra = {}) => compute(single({ z3: 60000, z4: 10000 }, { recips: [r], ...extra }));
  test('Höchstbetrag × Ländergruppe (Gruppe 3 = 1/2): 6.048 € (2025)', () => {
    assert.equal(withRecip({ betrag: 20000, monate: 12, faktor: 0.5 }).unterhalt.recipDetail[0].cap, 6048);
  });
  test('2026: 12.348 € × 1/2 = 6.174 €', () => {
    const r = compute({ ...single({ z3: 60000, z4: 10000 }, { recips: [{ betrag: 20000, monate: 12, faktor: 0.5 }] }), year: 2026 });
    assert.equal(r.unterhalt.recipDetail[0].cap, 6174);
  });
  test('nur Monate ab der ersten Zahlung (3 Monate → 3/12)', () => {
    assert.equal(withRecip({ betrag: 5000, monate: 3, faktor: 0.5 }).unterhalt.recipDetail[0].cap, 1512);
  });
  test('eigene Einkünfte über 624 € × Ländergruppe mindern den Höchstbetrag', () => {
    assert.equal(withRecip({ betrag: 20000, monate: 12, faktor: 0.5, eigenEinkommen: 2000 }).unterhalt.recipDetail[0].cap, 6048 - (2000 - 312));
  });
  test('abziehbar ist höchstens der tatsächlich gezahlte Betrag', () => {
    assert.equal(withRecip({ betrag: 3000, monate: 12, faktor: 0.5 }).unterhalt.recipDetail[0].ded, 3000);
  });
  test('Opfergrenze: Kürzung je 5 Punkte, höchstens 25 Punkte', () => {
    const kids = Array.from({ length: 6 }, () => ({ geburtsjahr: 2015, monate: 12 }));
    const s = single({ z3: 120000, z4: 30000 }, { married: true, kids, recips: [{ betrag: 5000, monate: 12, faktor: 0.5 }] });
    s.persons.B = { z3: 0 };
    const r = compute(s);
    assert.equal(r.unterhalt.opferPct, 50 - 25);
  });
  test('niedriges Einkommen: Opfergrenze begrenzt den Abzug', () => {
    const r = compute(single({ z3: 14000, z4: 200 }, { recips: [{ betrag: 6000, monate: 12, faktor: 0.5 }] }));
    assert.ok(r.unterhalt.recipDetail[0].ded <= r.unterhalt.opfergrenze);
    assert.ok(r.unterhalt.opfergrenze < 6000);
  });
});

describe('§35a EStG – Steuerermäßigung', () => {
  test('20 %, höchstens 4.000 € / 1.200 € / 510 €', () => {
    const base = compute(single({ z3: 120000, z4: 30000 }));
    const r = compute(single({ z3: 120000, z4: 30000 }, { misc: { haushalt: 50000, handwerker: 50000, minijob: 50000 } }));
    assert.equal(base.tax.est - r.tax.est, 4000 + 1200 + 510);
  });
  test('nie mehr als die tarifliche Steuer', () => {
    const r = compute(single({ z3: 15000, z4: 300 }, { misc: { haushalt: 50000 } }));
    assert.equal(r.tax.est, 0);
  });
});

describe('Kirchensteuer', () => {
  test('8 % in Bayern, 9 % in NRW', () => {
    const by = compute(single({}, { land: 'BY', church: { A: true } }));
    const nw = compute(single({}, { land: 'NW', church: { A: true } }));
    assert.ok(Math.abs(by.tax.kist - by.tax.est * 0.08) < 0.01);
    assert.ok(Math.abs(nw.tax.kist - nw.tax.est * 0.09) < 0.01);
  });
  test('ohne Kirchenmitgliedschaft 0 €', () => assert.equal(compute(single()).tax.kist, 0));
});

describe('Robustheit', () => {
  test('Zufallsfälle: keine NaN, Erstattung = gezahlt − Steuer', () => {
    let seed = 42;
    const rnd = (m) => { seed = (seed * 16807) % 2147483647; return Math.floor((seed / 2147483647) * m); };
    for (let i = 0; i < 400; i++) {
      const s = single({ z3: rnd(150000), z4: rnd(30000), z22: rnd(9000), z23: rnd(9000), z25: rnd(6000), z26: rnd(1500),
        tage: rnd(260), km: rnd(80), homeTage: rnd(250), arbeitsmittel: rnd(3000) },
      { year: rnd(2) ? 2025 : 2026, married: !!rnd(2), alleinerziehend: !!rnd(2), church: { A: !!rnd(2), B: !!rnd(2) },
        kids: Array.from({ length: rnd(4) }, () => ({ geburtsjahr: 2008 + rnd(18), monate: 1 + rnd(12), betreuung: rnd(6000) })),
        recips: Array.from({ length: rnd(3) }, () => ({ betrag: rnd(9000), monate: 1 + rnd(12), faktor: 0.5, eigenEinkommen: rnd(2000) })),
        misc: { krankheit: rnd(5000), haushalt: rnd(3000), spenden: rnd(2000), alg: rnd(2) ? rnd(10000) : 0 } });
      s.persons.B = { z3: rnd(60000), z4: rnd(9000), z23: rnd(5000), z22: rnd(5000) };
      const r = compute(s);
      for (const v of [r.refund, r.zvE, r.tax.est, r.tax.soli, r.tax.kist]) assert.ok(Number.isFinite(v), `NaN in Fall ${i}`);
      assert.ok(r.zvE >= 0 && r.tax.est >= 0);
      assert.ok(Math.abs(r.refund - (r.paid.total - r.tax.total)) < 0.011);
    }
  });
  test('leere Eingaben', () => {
    const r = compute({});
    assert.equal(r.refund, 0);
    assert.equal(r.zvE, 0);
  });
  test('Parameter vorhanden für 2025 und 2026', () => {
    for (const y of [2025, 2026]) for (const k of ['gfb', 'kfb', 'bea', 'kindergeld', 'soliFG', 'unterhaltMax', 'avMax']) assert.ok(PARAMS[y][k] > 0);
    assert.equal(PARAMS[2026].avMax, 30826);
    assert.equal(PARAMS[2026].kfb, 6828);
    assert.equal(PARAMS[2026].kindergeld, 259);
  });
});
