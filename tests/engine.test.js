import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARAMS, tarifESt, zumutbar, soli, compute } from '../engine.js';

test('Grundfreibetrag → 0 € thuế', () => {
  assert.equal(tarifESt(2025, 12096, false), 0);
  assert.equal(tarifESt(2026, 12348, false), 0);
  assert.ok(tarifESt(2026, 12349, false) === 0); // < 1 € → 0
});

test('Biểu thuế liên tục tại các ngưỡng (kiểm tra hệ số)', () => {
  for (const y of [2025, 2026]) {
    const f = PARAMS[y].tariff;
    for (const b of y === 2025 ? [17443, 68480, 277825] : [17799, 69878, 277825]) {
      assert.ok(Math.abs(f(b) - f(b + 1)) < 1, `${y} @ ${b}: ${f(b)} vs ${f(b + 1)}`);
    }
  }
});

test('Splitting = 2 × thuế của một nửa', () => {
  assert.equal(tarifESt(2025, 80000, true), 2 * tarifESt(2025, 40000, false));
});

test('Zumutbare Belastung theo bậc', () => {
  // độc thân, không con, GdE 40.000: 15.340×5% + 24.660×6% = 767 + 1.479,6
  assert.equal(zumutbar(40000, false, 0), 2246);
  assert.equal(zumutbar(10000, false, 3), 100);
});

test('Soli: dưới Freigrenze = 0, vùng chuyển tiếp ≤ 5,5%', () => {
  assert.equal(soli(2025, 19950, false), 0);
  const s = soli(2025, 21000, false);
  assert.ok(s > 0 && s < 21000 * 0.055);
});

const base = (o = {}) => ({ year: 2025, married: false, land: 'BE', church: {}, kids: [], recips: [], misc: {},
  persons: { A: { z3: 45000, z4: 6800, z5: 0, z6: 0, z22: 4185, z23: 4185, z25: 3690, z26: 810, z27: 585, tage: 0, km: 0, ...o } } });

test('Không có chi phí riêng → dùng mức cố định 1.230 €', () => {
  const r = compute(base());
  assert.equal(r.wk.A.used, 1230);
  assert.ok(r.tax.est > 0);
});

test('Đi làm xa làm tăng tiền hoàn', () => {
  const a = compute(base());
  const b = compute(base({ tage: 220, km: 30 }));
  assert.ok(b.refund > a.refund);
  assert.equal(b.wk.A.items[0][1], Math.floor(220 * (20 * 0.30 + 10 * 0.38)));
});

test('2026: 0,38 €/km từ km đầu tiên', () => {
  const r = compute({ ...base({ tage: 200, km: 10 }), year: 2026 });
  assert.equal(r.wk.A.items[0][1], 760);
});

test('Chu cấp cha mẹ ở Việt Nam được trừ, tối đa theo nhóm quốc gia', () => {
  const s = base();
  s.recips = [{ name: 'Mẹ', betrag: 10000, monate: 12, faktor: 0.5, eigenEinkommen: 0 }];
  const r = compute(s);
  assert.ok(r.unterhalt.recipDetail[0].ded <= 6048);
  assert.ok(r.refund > compute(base()).refund);
});

test('Hồ sơ trống: không có thu nhập âm, không hoàn/nộp', () => {
  const r = compute({ year: 2025, persons: { A: { konto: true } }, misc: {}, kids: [], recips: [] });
  assert.equal(r.gde, 0);
  assert.equal(r.refund, 0);
});

test('Vợ chồng có con: Günstigerprüfung chạy', () => {
  const s = base();
  s.married = true;
  s.persons.B = { z3: 20000, z4: 300, z23: 1860, z22: 1860, z25: 1640, z26: 360, z27: 260 };
  s.kids = [{ geburtsjahr: 2020, monate: 12 }];
  const r = compute(s);
  assert.equal(r.kids.kgSum, 255 * 12);
  assert.ok(Number.isFinite(r.refund));
});
