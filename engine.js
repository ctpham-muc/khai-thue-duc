// Engine tính thuế thu nhập (Einkommensteuer) – CHỈ ĐỂ THAM KHẢO.
// Mọi thông số theo năm nằm trong PARAMS; nguồn luật ghi bên cạnh.
// Đã đơn giản hoá nhiều điểm (xem README). Không thay thế Steuerberater / Lohnsteuerhilfeverein.

export const PARAMS = {
  2025: {
    gfb: 12096, // Grundfreibetrag §32a Abs.1 EStG
    tariff(x) { // §32a EStG 2025 (Steuerfortentwicklungsgesetz)
      if (x <= 12096) return 0;
      if (x <= 17443) { const y = (x - 12096) / 1e4; return (932.30 * y + 1400) * y; }
      if (x <= 68480) { const z = (x - 17443) / 1e4; return (176.64 * z + 2397) * z + 1015.13; }
      if (x <= 277825) return 0.42 * x - 10911.92;
      return 0.45 * x - 19246.67;
    },
    kfb: 6672, bea: 2928, kindergeld: 255, // §32 Abs.6, §66 EStG
    soliFG: 19950, // §3 SolzG, đơn; gấp đôi khi khai chung
    unterhaltMax: 12096, unterhaltFree: 624, // §33a Abs.1 EStG
    pendler(km) { return Math.min(km, 20) * 0.30 + Math.max(km - 20, 0) * 0.38; }, // §9 Abs.1 Nr.4
    wkPausch: 1230, homeDay: 6, homeMax: 1260, sparer: 1000, saPausch: 36,
    avMax: 29344, sonstMax: 1900, sonstMaxSelf: 2800,
    betreuungRate: 0.8, betreuungMax: 4800,
    alleinerz: 4260, alleinerzPlus: 240,
  },
  2026: {
    gfb: 12348,
    tariff(x) { // §32a EStG 2026
      if (x <= 12348) return 0;
      if (x <= 17799) { const y = (x - 12348) / 1e4; return (914.51 * y + 1400) * y; }
      if (x <= 69878) { const z = (x - 17799) / 1e4; return (173.10 * z + 2397) * z + 1034.87; }
      if (x <= 277825) return 0.42 * x - 11135.63;
      return 0.45 * x - 19470.38;
    },
    kfb: 6828, bea: 2928, kindergeld: 259,
    soliFG: 20350,
    unterhaltMax: 12348, unterhaltFree: 624,
    pendler(km) { return km * 0.38; }, // từ 2026: 0,38 €/km từ km đầu tiên
    wkPausch: 1230, homeDay: 6, homeMax: 1260, sparer: 1000, saPausch: 36,
    avMax: 30826, sonstMax: 1900, sonstMaxSelf: 2800,
    betreuungRate: 0.8, betreuungMax: 4800,
    alleinerz: 4260, alleinerzPlus: 240,
  },
};

export const YEARS = Object.keys(PARAMS).map(Number);

// Bundesland -> Kirchensteuersatz
export const KIST_RATE = { BY: 0.08, BW: 0.08 };
export const kistRate = (land) => KIST_RATE[land] ?? 0.09;

const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const floor = (x) => Math.floor(x + 1e-9);
const cents = (x) => Math.floor(x * 100 + 1e-6) / 100;

/** Thuế theo biểu (Grundtarif hoặc Splitting) */
export function tarifESt(year, zvE, married) {
  const p = PARAMS[year];
  const x = Math.max(0, floor(zvE));
  if (married) return 2 * floor(p.tariff(floor(x / 2)));
  return floor(p.tariff(x));
}

/** Progressionsvorbehalt §32b: thuế suất đặc biệt khi có Lohnersatzleistungen */
export function estMitProgression(year, zvE, married, pv) {
  if (zvE <= 0) return 0;
  if (!pv) return tarifESt(year, zvE, married);
  const base = Math.max(0, zvE + pv);
  if (base <= 0) return 0;
  const rate = tarifESt(year, base, married) / base;
  return floor(Math.max(0, zvE) * rate);
}

/** Zumutbare Belastung §33 Abs.3 (tính theo bậc, BFH VI R 75/14) */
export function zumutbar(gde, married, kids) {
  const rates = kids >= 3 ? [1, 1, 2] : kids >= 1 ? [2, 3, 4] : married ? [4, 5, 6] : [5, 6, 7];
  const tiers = [15340, 51130, Infinity];
  let prev = 0, sum = 0;
  tiers.forEach((t, i) => { const part = Math.max(0, Math.min(gde, t) - prev); sum += part * rates[i] / 100; prev = t; });
  return floor(sum);
}

export function soli(year, base, married) {
  const fg = PARAMS[year].soliFG * (married ? 2 : 1);
  if (base <= fg) return 0;
  return cents(Math.min(base * 0.055, (base - fg) * 0.119));
}

function werbungskosten(p, x) {
  const fahrt = floor(n(x.tage) * p.pendler(n(x.km)));
  const fahrtNet = Math.max(0, fahrt - n(x.z17));
  const home = Math.min(p.homeMax, n(x.homeTage) * p.homeDay);
  const konto = x.konto && n(x.z3) > 0 ? 16 : 0; // chỉ khi có lương
  const items = [
    ['Đi làm (Entfernungspauschale)', fahrtNet],
    ['Homeoffice-Pauschale', home],
    ['Dụng cụ lao động (Arbeitsmittel)', n(x.arbeitsmittel)],
    ['Học thêm (Fortbildung)', n(x.fortbildung)],
    ['Phí công đoàn (Gewerkschaft)', n(x.gewerkschaft)],
    ['Phí tài khoản (Kontoführung)', konto],
    ['Chuyển nhà vì công việc (Umzug)', n(x.umzug)],
    ['Khác', n(x.sonstigeWk)],
  ].filter(([, v]) => v > 0);
  const actual = items.reduce((s, [, v]) => s + v, 0);
  const brutto = n(x.z3);
  const used = brutto > 0 ? Math.max(actual, Math.min(p.wkPausch, brutto)) : actual;
  return { items, actual, used, pausch: actual < p.wkPausch && brutto > 0 };
}

/**
 * Tính toàn bộ. `s` là state của ứng dụng.
 * Trả về các bước tính để giao diện hiển thị.
 */
export function compute(s) {
  const year = PARAMS[s.year] ? s.year : YEARS[YEARS.length - 1];
  const p = PARAMS[year];
  const married = !!s.married;
  const ids = married ? ['A', 'B'] : ['A'];
  const persons = ids.map((id) => ({ id, x: (s.persons && s.persons[id]) || {} }));
  // Chỉ tính con có năm sinh hợp lệ: không sau năm thuế, không quá 25 tuổi
  const kids = (s.kids || []).filter(Boolean).filter((k) => {
    const gj = n(k.geburtsjahr);
    return !gj || (gj <= year && gj >= year - 25);
  });
  const recips = (s.recips || []).filter(Boolean);
  const m = s.misc || {};
  const steps = [];
  const add = (label, value, note, kind) => steps.push({ label, value, note, kind });

  // 1. Einkünfte aus nichtselbständiger Arbeit
  let einkN = 0, brutto = 0, paidLSt = 0, paidSoli = 0, paidKiSt = 0, pvLohn = 0;
  const wk = {};
  for (const { id, x } of persons) {
    const w = werbungskosten(p, x);
    wk[id] = w;
    brutto += n(x.z3);
    einkN += n(x.z3) - w.used;
    paidLSt += n(x.z4); paidSoli += n(x.z5); paidKiSt += n(x.z6);
    pvLohn += n(x.z15);
  }
  add('Tổng lương (Bruttoarbeitslohn)', brutto, 'Dòng 3 Lohnsteuerbescheinigung');
  for (const { id } of persons) {
    const w = wk[id];
    add(`− Chi phí nghề nghiệp${married ? ' ' + (id === 'A' ? 'người 1' : 'người 2') : ''} (Werbungskosten)`, -w.used,
      w.pausch ? `Dùng mức cố định ${p.wkPausch} € vì chi phí thực tế (${w.actual} €) thấp hơn` : 'Chi phí thực tế cao hơn mức cố định – có lợi', 'minus');
  }

  const gewerbe = n(m.gewerbe), vermietung = n(m.vermietung);
  if (gewerbe) add('+ Lợi nhuận kinh doanh (Gewerbebetrieb)', gewerbe);
  if (vermietung) add('+ Cho thuê nhà (Vermietung)', vermietung);
  const sde = einkN + gewerbe + vermietung;

  // Entlastungsbetrag Alleinerziehende §24b
  let entl = 0;
  if (!married && s.alleinerziehend && kids.length) entl = p.alleinerz + p.alleinerzPlus * (kids.length - 1);
  if (entl) add('− Trợ cấp bố/mẹ đơn thân (Entlastungsbetrag §24b)', -entl, null, 'minus');
  const gde = sde - entl;
  add('= Tổng thu nhập (Gesamtbetrag der Einkünfte)', gde, null, 'sum');

  // 2. Vorsorgeaufwendungen §10 Abs.1 Nr.2, 3, 3a
  let rvAN = 0, rvAG = 0, basis = 0, other = 0;
  for (const { x } of persons) {
    rvAN += n(x.z23); rvAG += n(x.z22);
    basis += n(x.z25) * 0.96 + n(x.z26) + n(x.privKV);
    other += n(x.z27) + n(x.versicherungen);
  }
  const ruerup = n(m.ruerup);
  const avTotal = Math.min(rvAN + rvAG + ruerup, p.avMax * (married ? 2 : 1));
  const altersvorsorge = Math.max(0, avTotal - rvAG);
  const capSonst = persons.reduce((s2, { x }) => s2 + (n(x.z3) > 0 ? p.sonstMax : p.sonstMaxSelf), 0);
  const sonstige = Math.max(basis, Math.min(basis + other, capSonst));
  const vorsorge = floor(altersvorsorge + sonstige);
  add('− Bảo hiểm hưu trí (Altersvorsorge)', -floor(altersvorsorge), 'Phần người lao động đóng (dòng 23a) + Rürup', 'minus');
  add('− Bảo hiểm y tế, chăm sóc… (sonstige Vorsorge)', -floor(sonstige), 'KV dòng 25 (trừ 4%), PV dòng 26, các bảo hiểm khác trong giới hạn', 'minus');

  // 3. Übrige Sonderausgaben
  const spenden = Math.min(n(m.spenden), gde * 0.2);
  let betreuung = 0;
  for (const k of kids) {
    const age = year - n(k.geburtsjahr);
    if (age < 14 && n(k.betreuung) > 0) betreuung += Math.min(p.betreuungMax, n(k.betreuung) * p.betreuungRate);
  }
  const saReal = spenden + paidKiSt + betreuung;
  const saPausch = p.saPausch * (married ? 2 : 1);
  const sa = Math.max(saPausch, saReal);
  add('− Chi phí đặc biệt khác (Sonderausgaben)', -floor(sa),
    saReal > saPausch ? `Quyên góp ${floor(spenden)} € + Kirchensteuer đã nộp ${floor(paidKiSt)} € + chi phí gửi trẻ ${floor(betreuung)} €` : `Mức cố định ${saPausch} €`, 'minus');

  // 4. Außergewöhnliche Belastungen
  const krank = n(m.krankheit);
  const zb = zumutbar(gde, married, kids.length);
  const agb33 = Math.max(0, krank - zb);
  if (krank) add('− Chi phí bệnh tật (§33 EStG)', -agb33, `Đã chi ${krank} €, trừ phần tự chịu (zumutbare Belastung) ${zb} €`, 'minus');

  // Unterhalt §33a – Opfergrenze (đơn giản hoá)
  const sozial = persons.reduce((a, { x }) => a + n(x.z23) + n(x.z25) + n(x.z26) + n(x.z27), 0);
  const nettoPayer = Math.max(0, brutto + gewerbe + vermietung + pvLohn - paidLSt - paidSoli - paidKiSt - sozial
    - persons.reduce((a, { id }) => a + wk[id].used, 0));
  // BMF-Unterhaltsschreiben: 1 % je volle 500 € Nettoeinkommen, max. 50 %;
  // je 5 Prozentpunkte weniger für Ehegatte und jedes Kind, höchstens 25 Prozentpunkte
  const opferKuerzung = Math.min(25, (married ? 5 : 0) + 5 * kids.length);
  const opferPct = Math.max(0, Math.min(50, Math.floor(nettoPayer / 500)) - opferKuerzung);
  const opfergrenze = floor(nettoPayer * opferPct / 100);
  let paidTotal = recips.reduce((a, r) => a + n(r.betrag), 0);
  const opferFactor = paidTotal > opfergrenze && paidTotal > 0 ? opfergrenze / paidTotal : 1;
  const recipDetail = recips.map((r) => {
    const f = n(r.faktor) || 0.5;
    const months = Math.min(12, Math.max(0, n(r.monate) || 12));
    const max = p.unterhaltMax * f * months / 12;
    const free = p.unterhaltFree * f * months / 12;
    const reduce = Math.max(0, n(r.eigenEinkommen) - free);
    const cap = Math.max(0, max - reduce);
    const ded = floor(Math.min(n(r.betrag) * opferFactor, cap));
    return { name: r.name || 'Người nhận', max: floor(max), cap: floor(cap), ded };
  });
  const unterhalt = recipDetail.reduce((a, r) => a + r.ded, 0);
  if (recips.length) add('− Chu cấp người thân (Unterhalt §33a)', -unterhalt,
    `Mức trần sau khi điều chỉnh theo nhóm quốc gia: ${recipDetail.map((r) => r.cap).join(' + ')} €` + (opferFactor < 1 ? `; bị giới hạn bởi Opfergrenze ${opfergrenze} €` : ''), 'minus');

  const einkommen = gde - vorsorge - sa - agb33 - unterhalt;
  add('= Thu nhập sau khấu trừ (Einkommen)', floor(einkommen), null, 'sum');

  // 5. Kinder: Günstigerprüfung
  let kfbSum = 0, kgSum = 0;
  for (const k of kids) {
    const share = married || k.voll ? 1 : 0.5;
    const months = Math.min(12, Math.max(0, n(k.monate) || 12));
    kfbSum += (p.kfb + p.bea) * share * months / 12;
    kgSum += p.kindergeld * months * share;
  }
  kfbSum = floor(kfbSum); kgSum = floor(kgSum);

  const lohnersatz = pvLohn + n(m.alg) + n(m.elterngeld);
  const zvEohne = Math.max(0, floor(einkommen));
  const zvEmit = Math.max(0, floor(einkommen - kfbSum));
  const estOhne = estMitProgression(year, zvEohne, married, lohnersatz);
  const estMit = estMitProgression(year, zvEmit, married, lohnersatz);
  const kfbBetter = kids.length > 0 && (estOhne - estMit) > kgSum;
  const zvE = kfbBetter ? zvEmit : zvEohne;
  if (kids.length) add(kfbBetter ? '− Khoản miễn thuế cho con (Kinderfreibetrag)' : 'Khoản miễn thuế cho con: không áp dụng', kfbBetter ? -kfbSum : 0,
    kfbBetter ? `Có lợi hơn tiền con: tiết kiệm ${estOhne - estMit} € thuế > Kindergeld ${kgSum} €` : `Kindergeld ${kgSum} € có lợi hơn mức tiết kiệm thuế ${estOhne - estMit} € – Sở thuế tự kiểm tra (Günstigerprüfung)`, kfbBetter ? 'minus' : 'info');
  add('= Thu nhập chịu thuế (zu versteuerndes Einkommen)', zvE, null, 'sum');

  // 6. Steuer
  let est = kfbBetter ? estMit : estOhne;
  add(`Thuế theo biểu ${married ? 'Splitting (vợ chồng)' : 'Grundtarif'}`, est,
    lohnersatz ? `Đã áp dụng Progressionsvorbehalt cho ${floor(lohnersatz)} € trợ cấp (ALG, Elterngeld, Kurzarbeitergeld…)` : `§32a EStG ${year}`);

  // §35a
  const r35 = Math.min(4000, n(m.haushalt) * 0.2) + Math.min(1200, n(m.handwerker) * 0.2) + Math.min(510, n(m.minijob) * 0.2);
  const red35 = floor(Math.min(r35, est));
  if (red35) { est -= red35; add('− Giảm trực tiếp vào thuế (§35a: dịch vụ hộ gia đình, thợ)', -red35, '20% chi phí nhân công', 'minus'); }
  if (kfbBetter) { est += kgSum; add('+ Cộng lại tiền con đã nhận (Kindergeld)', kgSum, 'Vì đã dùng Kinderfreibetrag'); }

  // Soli & KiSt luôn tính với Kinderfreibetrag
  const baseZuschlag = Math.max(0, estMitProgression(year, zvEmit, married, lohnersatz) - red35);
  const soliDue = soli(year, baseZuschlag, married);
  const members = ids.filter((id) => s.church && s.church[id]);
  let kistShare = 0;
  if (members.length === ids.length) kistShare = 1;
  else if (members.length) {
    const incMember = n(s.persons?.[members[0]]?.z3);
    kistShare = brutto > 0 ? incMember / brutto : 0.5;
  }
  const kistDue = cents(baseZuschlag * kistRate(s.land) * kistShare);

  const estDue = floor(est);
  const due = estDue + soliDue + kistDue;
  const vorausz = n(m.vorauszahlung);
  const paid = paidLSt + paidSoli + paidKiSt + vorausz;
  const diff = cents(paid - due);

  return {
    year, married, steps, zvE, wk,
    tax: { est: estDue, soli: soliDue, kist: kistDue, total: cents(due) },
    paid: { lst: paidLSt, soli: paidSoli, kist: paidKiSt, voraus: vorausz, total: cents(paid) },
    refund: diff, // > 0 được hoàn, < 0 phải nộp thêm
    kids: { kfbSum, kgSum, kfbBetter },
    unterhalt: { recipDetail, opfergrenze, opferPct, nettoPayer: floor(nettoPayer) },
    zumutbar: zb, gde: floor(gde), lohnersatz,
  };
}
