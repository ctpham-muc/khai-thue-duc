import { compute, YEARS, PARAMS } from './engine.js';
import { STEPS, LSTB, LAENDER } from './fields.js';
import { scanFile, scanSupported, SCAN_FIELDS } from './scan.js';

{
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const eur2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const fmt = (v) => eur.format(Math.round(v) || 0);
  const KEY = 'steuer-vn-v1';
  const ICON = {
    start: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M14 10h4M14 14h4M6 16.5c.6-1.3 1.7-2 3-2s2.4.7 3 2"/>',
    lohn: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>',
    wk: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 10h14M9 21l1.5-4M15 21l-1.5-4M8.5 13.5h.01M15.5 13.5h.01"/>',
    vorsorge: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    kinder: '<circle cx="12" cy="5.5" r="2.5"/><path d="M12 8v7M7.5 11h9M12 15l-3 6M12 15l3 6"/>',
    unterhalt: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M12 18s-3-1.8-3-3.7a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 1.9-3 3.7-3 3.7z"/>',
    haushalt: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    andere: '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7M15 11.6c3.3 0 6 1.3 6 3v3.4c0 1.7-2.7 3-6 3-2 0-3.8-.5-4.9-1.3"/>',
    ergebnis: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 13l2 2 4-4"/>',
  };
  const icon = (id) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[id] || ''}</svg>`;

  // "1.234,56" hoặc "1234.56" → số
  const parseNum = (str) => {
    let t = String(str).trim().replace(/\s|€/g, '');
    if (!t) return '';
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const x = Number(t);
    return Number.isFinite(x) ? x : '';
  };
  const show = (v) => (v === '' || v == null ? '' : eur2.format(v));
  // Kiểm tra giới hạn hợp lệ (năm sinh, số tháng…). Trả về thông báo lỗi hoặc ''.
  const invalidMsg = (f, v) => {
    if (typeof v !== 'number' || Number.isNaN(v)) return '';
    if (f.int && !Number.isInteger(v)) return 'Phải là số nguyên';
    if (f.max != null && v > f.max) return f.maxMsg || `Không được lớn hơn ${f.max}`;
    if (f.min != null && v < f.min) return f.minMsg || `Không được nhỏ hơn ${f.min}`;
    return '';
  };
  const rangeAttrs = (f) => ['int', 'min', 'max', 'minMsg', 'maxMsg'].filter((k) => f[k] != null)
    .map((k) => `data-v-${k.toLowerCase()}="${esc(String(f[k]))}"`).join(' ');
  const rangeOf = (el) => { const d = el.dataset; return { int: d.vInt != null, min: d.vMin != null ? Number(d.vMin) : null, max: d.vMax != null ? Number(d.vMax) : null, minMsg: d.vMinmsg, maxMsg: d.vMaxmsg }; };

  const blank = () => ({ year: 2025, married: false, land: 'NW', church: {}, alleinerziehend: false,
    persons: { A: { konto: true }, B: {} }, kids: [], recips: [], misc: {}, na: {}, agreed: false, sample: false });

  const example = () => ({ ...blank(), sample: true, married: true, land: 'NW', na: { andere: true },
    persons: {
      A: { name: 'Anh', z3: 42350, z4: 3310, z5: 0, z6: 0, z22: 3938.55, z23: 3938.55, z25: 3705, z26: 762, z27: 550.55, tage: 215, km: 18, arbeitsmittel: 450, konto: true, versicherungen: 95 },
      B: { name: 'Lan', z3: 18600, z4: 2455, z5: 0, z6: 0, z22: 1729.8, z23: 1729.8, z25: 1628, z26: 335, z27: 241.8, tage: 180, km: 6, homeTage: 0, konto: true },
    },
    kids: [{ name: 'Minh', geburtsjahr: 2019, monate: 12, betreuung: 1800 }],
    recips: [{ name: 'Mẹ (Hải Phòng)', betrag: 3600, monate: 12, faktor: 0.5, eigenEinkommen: 0 }],
    misc: { krankheit: 600, haushalt: 280, spenden: 150 },
  });

  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  S = S || window.claude?.hot?.data?.S || example();
  const ui = { step: 'start', person: 'A' };

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  window.claude?.hot?.snapshot?.(() => ({ S }));

  const get = (path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), S);
  const set = (path, val) => {
    const ks = path.split('.'); let o = S;
    ks.slice(0, -1).forEach((k) => { if (o[k] == null) o[k] = {}; o = o[k]; });
    o[ks[ks.length - 1]] = val;
  };

  // Dữ liệu thực sự được tính: phần đã tích „Không có khoản nào“ bị bỏ qua (số vẫn được giữ lại để dùng lại khi bỏ tích)
  const OPT_STEPS = STEPS.filter((st) => st.optional);
  const naOn = (id) => !!S.na?.[id];
  function eff(src = S) {
    const na = src.na || {};
    if (!OPT_STEPS.some((st) => na[st.id])) return src;
    const E = { ...src, persons: { A: { ...src.persons?.A }, B: { ...src.persons?.B } }, misc: { ...src.misc } };
    for (const st of OPT_STEPS) {
      if (!na[st.id]) continue;
      (st.fields || []).forEach((f) => { delete E.persons.A[f.id]; delete E.persons.B[f.id]; });
      (st.shared || []).forEach((f) => { delete E.misc[f.id]; });
      if (st.id === 'kinder') E.kids = [];
      if (st.id === 'unterhalt') E.recips = [];
    }
    return E;
  }
  const calc = () => compute(eff());

  const pname = (id) => (S.persons[id]?.name || (id === 'A' ? 'Người 1' : 'Người 2'));

  // Trích đoạn Lohnsteuerbescheinigung: dòng trước – dòng đang nhập – dòng sau
  function peek(line, path) {
    const i = LSTB.findIndex(([n]) => n === line);
    if (i < 0) return '';
    const base = path.slice(0, path.lastIndexOf('.') + 1);
    const rows = LSTB.slice(Math.max(0, i - 1), i + 2).map(([n, t]) => {
      const val = show(get(base + 'z' + n.replace('a', ''))) || '–';
      return `<div class="pk ${n === line ? 'cur' : ''}"><span>${n}.</span><span>${esc(t)}</span><span class="lv">${esc(val)}</span></div>`;
    }).join('');
    return `<div class="lpeek" aria-hidden="true"><p class="pkT">Lohnsteuerbescheinigung ${S.year} – số cần nhập nằm ở dòng <b>${line}</b>:</p>${rows}</div>`;
  }

  // ---------- Danh sách ô của con / người nhận chu cấp ----------
  function KID_FIELDS() {
    const p = PARAMS[S.year];
    const kidFields = [
      { t: 'text', id: 'name', l: 'Tên con', ex: 'Minh' },
      { id: 'geburtsjahr', req: 1, plain: 1, int: 1, min: S.year - 25, max: S.year, minMsg: `Con sinh trước ${S.year - 25} đã quá 25 tuổi – không còn được tính`, maxMsg: `Năm sinh không được sau năm khai thuế ${S.year}`, l: 'Năm sinh', de: 'Geburtsjahr', unit: '', ex: '2019', hint: `Con dưới 18 tuổi, hoặc 18–25 tuổi đang đi học/học nghề. Năm sinh từ ${S.year - 25} đến ${S.year}.` },
      { id: 'monate', req: 1, int: 1, min: 1, max: 12, maxMsg: 'Một năm chỉ có tối đa 12 tháng', minMsg: 'Ít nhất 1 tháng', l: 'Số tháng nhận Kindergeld trong năm', de: 'Monate', unit: 'tháng', ex: '12', hint: `Từ 1 đến 12. Con sinh trong năm: tính từ tháng sinh (sinh tháng 9 → 4 tháng). Kindergeld ${S.year}: ${p.kindergeld} €/tháng.` },
      { id: 'betreuung', l: 'Chi phí gửi trẻ', de: 'Kinderbetreuungskosten', ex: '1.800', hint: 'Kita, Tagesmutter, Hort – con dưới 14 tuổi. KHÔNG gồm tiền ăn trưa.', help: `Được trừ 80%, tối đa ${p.betreuungMax} €/con. Phải chuyển khoản. Phần chủ lao động trợ cấp miễn thuế phải trừ ra.`, elster: 'Anlage Kind – „Kinderbetreuungskosten“.' },
    ];
    if (!S.married) kidFields.push({ t: 'check', id: 'voll', l: 'Tôi nhận toàn bộ khoản miễn thuế', de: 'Übertragung des Kinderfreibetrags', hint: 'Khi bố/mẹ kia không đóng tiền nuôi con hoặc đã chuyển phần của họ cho bạn.' });
    return kidFields;
  }
  function RECIP_FIELDS() {
    const p = PARAMS[S.year];
    return [
      { t: 'text', req: 1, id: 'name', l: 'Người nhận & quan hệ', ex: 'Mẹ – Nguyễn Thị Hoa', hint: 'Chỉ người bạn có nghĩa vụ nuôi dưỡng theo luật Đức: cha mẹ, ông bà, con, cháu, vợ/chồng (khi không khai chung). Anh chị em, cô dì chú bác KHÔNG được.' },
      { id: 'betrag', req: 1, l: 'Tổng tiền đã gửi trong năm', de: 'Unterhaltsleistungen', ex: '3.600', hint: 'Cộng các lần chuyển có chứng từ. Nên chuyển đều (ví dụ mỗi quý), không dồn một lần cuối năm.', help: 'Gửi nhiều người trong cùng một nhà thì chia đều cho từng người.', elster: 'Anlage Unterhalt – „Unterhaltsleistungen“.' },
      { id: 'monate', req: 1, int: 1, min: 1, max: 12, maxMsg: 'Một năm chỉ có tối đa 12 tháng', minMsg: 'Ít nhất 1 tháng', l: 'Số tháng được tính', de: 'Unterstützungszeitraum', unit: 'tháng', ex: '12', hint: 'Tính từ tháng của lần chuyển ĐẦU TIÊN tới tháng 12. Chuyển lần đầu vào tháng 10 → chỉ 3 tháng.', help: 'Tiền gửi không được tính lùi cho các tháng trước khi chuyển. Đây là lỗi phổ biến nhất.' },
      { id: 'eigenEinkommen', l: 'Thu nhập riêng của người nhận', de: 'eigene Einkünfte und Bezüge', ex: '0', hint: 'Lương hưu, tiền cho thuê… tính ra €/năm. Phần trên 624 € (đã điều chỉnh theo nhóm nước) làm giảm mức được trừ.' },
      { t: 'select', num: 1, id: 'faktor', def: '0.5', l: 'Nhóm quốc gia', de: 'Ländergruppeneinteilung', opts: [['1', 'Nhóm 1 – 100%'], ['0.75', 'Nhóm 2 – 75%'], ['0.5', 'Nhóm 3 – 50% (mặc định – hãy tự kiểm tra nhóm của Việt Nam)'], ['0.25', 'Nhóm 4 – 25%']], hint: `Mức trần ${p.unterhaltMax} € được nhân với tỉ lệ của nước người nhận sống. Kiểm tra lại BMF-Schreiben „Ländergruppeneinteilung“.` },
    ];
  }

  // ---------- Trạng thái từng bước: done / partial / empty ----------
  const filled = (v) => v !== '' && v != null && !(typeof v === 'number' && Number.isNaN(v));
  function statusOf(st) {
    if (st.optional && naOn(st.id)) return { status: 'done', missing: [], has: false, off: true };
    const ids = S.married ? ['A', 'B'] : ['A'];
    const missing = [];
    let has = false;
    const chk = (f, path, who) => {
      if (f.t === 'check' || f.t === 'select') return;
      if (filled(get(path))) { has = true; const bad = invalidMsg(f, get(path)); if (bad) missing.push({ label: `${f.l}${who ? ` – ${who}` : ''}: ${bad}`, path }); }
      else if (f.req || (f.pair && filled(get(path.replace(/[^.]+$/, f.pair))))) missing.push({ label: f.l + (who ? ` – ${who}` : ''), path });
    };
    if (st.id === 'start') { has = true; if (!S.agreed) missing.push({ label: 'Xác nhận lưu ý pháp lý (ô cuối trang)', path: 'agreed' }); }
    if (st.person && st.fields) ids.forEach((id) => st.fields.forEach((f) => chk(f, `persons.${id}.${f.id}`, S.married ? pname(id) : '')));
    (st.shared || []).forEach((f) => chk(f, `misc.${f.id}`));
    if (st.id === 'kinder') S.kids.forEach((k, i) => { has = true; KID_FIELDS().forEach((f) => chk(f, `kids.${i}.${f.id}`, k.name || `con thứ ${i + 1}`)); });
    if (st.id === 'unterhalt') S.recips.forEach((r, i) => { has = true; RECIP_FIELDS().forEach((f) => chk(f, `recips.${i}.${f.id}`, r.name || `người nhận ${i + 1}`)); });
    let status;
    if (missing.length) status = has ? 'partial' : 'empty';
    else status = has || (st.optional && S.na?.[st.id]) ? 'done' : 'empty';
    return { status, missing, has };
  }
  const statusMap = () => Object.fromEntries(STEPS.filter((s) => s.id !== 'ergebnis').map((s) => [s.id, statusOf(s)]));
  let markMissing = false;

  // ---------- Field rendering ----------
  function field(f, path) {
    const id = 'f-' + path.replace(/\./g, '-');
    const v = get(path);
    const pairPath = f.pair ? path.replace(/[^.]+$/, f.pair) : '';
    const req = f.req || (f.pair && filled(get(pairPath)));
    const star = f.pair
      ? `<span class="req" data-req-for="${path}" title="Bắt buộc" aria-label="bắt buộc" ${req ? '' : 'hidden'}>*</span>`
      : req ? '<span class="req" title="Bắt buộc" aria-label="bắt buộc">*</span>' : '';
    const pairNote = f.pair ? `<span class="pairNote" data-req-for="${path}" ${req ? '' : 'hidden'}>bắt buộc vì bạn đã điền ${esc(f.pairL)}</span>` : '';
    const miss = req && markMissing && !filled(v);
    const bad = invalidMsg(f, v);
    const ranged = f.min != null || f.max != null || f.int;
    const more = f.help || f.ex || f.elster;
    const line = f.line ? `<span class="line">Dòng ${f.line}</span>` : '';
    let input;
    if (f.t === 'check') {
      input = `<label class="check"><input type="checkbox" id="${id}" data-path="${path}" ${v ? 'checked' : ''}><span>${esc(f.l)} <span class="de">${esc(f.de)}</span></span></label>`;
    } else if (f.t === 'text') {
      input = `<label class="lab" for="${id}"><span class="lt">${star}${esc(f.l)}</span> <span class="de">${esc(f.de || '')}</span>${miss ? '<span class="missTag">Chưa điền</span>' : ''}</label>
        <div class="in"><input id="${id}" type="text" data-path="${path}" value="${esc(v)}" placeholder="${esc(f.ex || '')}"></div>`;
    } else if (f.t === 'select') {
      input = `<label class="lab" for="${id}">${esc(f.l)} <span class="de">${esc(f.de || '')}</span></label>
        <div class="in"><select id="${id}" data-path="${path}" ${f.num ? 'data-num="1"' : ''}>${f.opts.map(([k, t]) => `<option value="${k}" ${String(v === true ? 1 : v === false ? 0 : v ?? f.def) === String(k) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
    } else {
      input = `<label class="lab" for="${id}"><span class="lt">${star}${esc(f.l)}</span> <span class="de">${esc(f.de || '')}</span>${line}${pairNote}${miss ? '<span class="missTag">Chưa điền</span>' : ''}</label>
        <div class="in"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" data-path="${path}" ${pairPath ? `data-pair="${pairPath}"` : ''} data-num="1" data-line="${f.line || ''}" ${f.plain ? 'data-plain="1"' : ''} ${rangeAttrs(f)} value="${esc(f.plain ? (v ?? '') : show(v))}" placeholder="VD: ${esc(f.ex || '0')}">${f.unit === '' ? '' : `<span class="u">${esc(f.unit || '€')}</span>`}</div>${f.line ? peek(f.line, path) : ''}`;
    }
    return `<div class="f${miss ? ' miss' : ''}${bad ? ' bad' : ''}">${input}
      ${ranged ? `<p class="errMsg" role="alert" ${bad ? '' : 'hidden'}>${bad ? '⚠ ' + esc(bad) : ''}</p>` : ''}
      ${f.hint ? `<p class="hint"><b>Tìm ở đâu:</b> ${esc(f.hint)}</p>` : ''}
      ${more ? `<details class="more"><summary>Giải thích thêm & nơi điền trong ELSTER</summary>
        ${f.help ? `<p>${esc(f.help)}</p>` : ''}
        ${f.ex ? `<p><b>Ví dụ:</b> ${esc(f.ex)} ${f.unit && f.unit !== '€' ? esc(f.unit) : f.t ? '' : '€'}</p>` : ''}
        ${f.elster ? `<p class="el"><b>Điền vào:</b> ${esc(f.elster)}</p>` : ''}</details>` : ''}
    </div>`;
  }

  const personTabs = () => !S.married ? '' : `<div class="tabs" role="tablist">${['A', 'B'].map((id) =>
    `<button role="tab" data-person="${id}" aria-selected="${ui.person === id}">${esc(pname(id))}</button>`).join('')}</div>`;

  const docsBox = (st) => st.docs ? `<div class="docs"><b>Chuẩn bị giấy tờ</b><ul>${st.docs.map((d) => `<li>${esc(d)}</li>`).join('')}</ul></div>` : '';

  function stepStart() {
    const yrs = YEARS.map((y) => [y, `${y} (khai trong ${y + 1})`]);
    return `
      <div class="restore"><span>Đã lưu dữ liệu thành file từ trước?</span><button class="btn" id="openJson2">Mở file dữ liệu (.json)…</button></div>
      ${field({ t: 'select', num: 1, l: 'Năm thuế', de: 'Veranlagungsjahr', opts: yrs, hint: 'Năm bạn có thu nhập. Hồ sơ năm 2025 nộp trong năm 2026. Khai tự nguyện có thể nộp muộn tới 4 năm (năm 2025 → hạn 31/12/2029).', help: 'Nếu bắt buộc khai (ví dụ vợ chồng dùng Steuerklasse III/V, có ALG I/Elterngeld > 410 €), hạn chót là 31/7 năm sau. Quá hạn có thể bị phạt (Verspätungszuschlag).' }, 'year')}
      ${field({ t: 'select', l: 'Tình trạng hôn nhân', de: 'Familienstand', opts: [['0', 'Độc thân / ly hôn / goá'], ['1', 'Đã kết hôn – khai chung (Zusammenveranlagung)']], hint: 'Vợ chồng sống chung ở Đức thường khai chung để hưởng Splitting có lợi hơn.', help: 'Khai chung cần cả hai vợ chồng sống ở Đức. Nếu vợ/chồng sống ở Việt Nam thì thường KHÔNG được khai chung (§1a EStG chỉ áp dụng cho công dân EU/EWR) → chọn „Độc thân“; tiền gửi nuôi vợ/chồng có thể khai ở phần „Gửi tiền về Việt Nam“. Trường hợp đặc biệt nên hỏi Lohnsteuerhilfeverein.', elster: 'Hauptvordruck ESt 1 A – „Veranlagungsart“.' }, 'married')}
      ${!S.married ? field({ t: 'check', l: 'Tôi nuôi con một mình', de: 'alleinerziehend', hint: 'Sống một mình với con (không có người lớn khác trong nhà) và nhận Kindergeld → được trừ thêm 4.260 €.', elster: 'Anlage Kind – „Entlastungsbetrag für Alleinerziehende“.' }, 'alleinerziehend') : ''}
      ${field({ t: 'select', l: 'Bang nơi bạn sống', de: 'Bundesland', opts: LAENDER, hint: 'Dùng để tính thuế nhà thờ (8% ở Bayern, Baden-Württemberg; 9% các bang khác).' }, 'land')}
      ${field({ t: 'check', l: `${S.married ? pname('A') + ' là' : 'Tôi là'} thành viên nhà thờ (Công giáo / Tin lành)`, de: 'Kirchensteuerpflicht', hint: 'Xem phiếu lương: mục „KiSt“ hoặc „Konfession“ có ghi rk/ev hay „--“.' }, 'church.A')}
      ${S.married ? field({ t: 'check', l: `${pname('B')} là thành viên nhà thờ`, de: 'Kirchensteuerpflicht' }, 'church.B') : ''}
      ${S.married ? `<div class="row2">${field({ t: 'text', l: 'Tên gọi người 1', ex: 'Anh' }, 'persons.A.name')}${field({ t: 'text', l: 'Tên gọi người 2', ex: 'Lan' }, 'persons.B.name')}</div>` : ''}
      <label class="agree"><input type="checkbox" data-path="agreed" ${S.agreed ? 'checked' : ''}>
        <span>Tôi hiểu đây chỉ là <b>công cụ tham khảo</b>. Kết quả không phải tư vấn thuế và không thay thế Steuerberater hoặc Lohnsteuerhilfeverein.</span></label>`;
  }

  // ---------- Đọc Lohnsteuerbescheinigung từ PDF / ảnh chụp ----------
  const ONLINE = 'https://ctpham-muc.github.io/khai-thue-duc/';
  const lstbLabel = (id) => LSTB.find(([n]) => 'z' + n.replace('a', '') === id) || [id.slice(1), ''];
  function scanBox() {
    const sc = ui.scan;
    if (!scanSupported()) {
      return `<div class="scan scanOff"><p><b>Đọc tự động từ PDF / ảnh chụp</b> chỉ có trong <a href="${ONLINE}" target="_blank" rel="noopener">bản online / ứng dụng cài trên điện thoại</a>. Ở file này, hãy nhập tay các số bên dưới.</p></div>`;
    }
    if (sc?.busy) {
      return `<div class="scan" aria-busy="true"><p class="scanT">Đang đọc „${esc(sc.name)}“…</p>
        <p id="scanMsg" class="scanMsg" role="status">${esc(sc.msg)}</p><div class="scanTrack"><i id="scanBar" style="width:${Math.round((sc.p || 0) * 100)}%"></i></div>
        <p class="scanH">Mọi thứ được xử lý ngay trên máy của bạn – không gửi đi đâu.</p></div>`;
    }
    if (sc?.error) {
      return `<div class="scan scanErr" role="alert"><p class="scanT">Không đọc được file</p><p>${esc(sc.error)}</p>
        <div class="scanBtns"><button type="button" class="btn primary" data-scan-open="file">Chọn file khác</button><button type="button" class="btn" data-scan-open="cam">Chụp lại</button><button type="button" class="btn" id="scanClose">Nhập tay</button></div></div>`;
    }
    if (sc?.values) {
      const who = sc.person;
      const cur = S.persons[who] || {};
      const hasCur = SCAN_FIELDS.some((id) => filled(cur[id]));
      const yearWarn = sc.year && sc.year !== S.year
        ? `<p class="scanWarn">⚠ Tờ giấy ghi năm <b>${sc.year}</b>, nhưng chương trình đang tính năm <b>${S.year}</b>.${PARAMS[sc.year] ? ` <button type="button" class="btn" id="scanYear" data-year="${sc.year}">Đổi sang năm ${sc.year}</button>` : ''}</p>` : '';
      const rows = SCAN_FIELDS.map((id) => {
        const [n, t] = lstbLabel(id);
        const v = sc.values[id];
        const on = sc.use[id];
        const uns = v != null && sc.unsure?.includes(id);
        return `<tr class="${v == null ? 'nf' : ''}${uns ? ' uns' : ''}"><td class="sl">${esc(n)}.</td><td class="st">${esc(t)}</td>
          <td class="sv"><input type="text" inputmode="decimal" autocomplete="off" data-scan="${id}" value="${esc(show(v))}" placeholder="–" aria-label="Dòng ${esc(n)} – số đọc được">${uns ? '<span class="unsTag">⚠ không chắc – hãy kiểm tra</span>' : v == null ? '<span class="nfTag">không đọc được</span>' : ''}</td>
          <td class="sc">${esc(show(cur[id]) || '–')}</td>
          <td class="su"><input type="checkbox" data-scan-use="${id}" ${on ? 'checked' : ''} aria-label="Điền dòng ${esc(n)}"></td></tr>`;
      }).join('');
      return `<div class="scan scanRes" id="scanRes"><p class="scanT">Kết quả đọc „${esc(sc.name)}“${S.married ? ` – cho <b>${esc(pname(who))}</b>` : ''}</p>
        ${sc.found ? `<p>Đọc được <b>${sc.found}</b>/${SCAN_FIELDS.length} dòng${sc.sheets > 1 ? ` từ <b>${sc.sheets} tờ</b> (đã cộng lại)` : ''}. <b>Hãy so từng số với tờ giấy</b> và sửa nếu sai – ${sc.mode === 'ocr' ? 'chữ trong ảnh chụp có thể bị đọc nhầm' : 'chương trình có thể xếp nhầm dòng'}. Chỉ những dòng được đánh dấu ✓ mới được điền.</p>`
          : `<p class="scanWarn">⚠ Không tìm thấy số liệu nào của Lohnsteuerbescheinigung. Mẹo: chụp <b>thẳng</b>, <b>đủ sáng</b>, cả tờ nằm trong khung, không bị bóng hay chói; hoặc dùng file PDF từ chủ lao động / ELSTER.</p>`}
        ${yearWarn}
        <div class="scanTbl"><table><thead><tr><th>Dòng</th><th>Nội dung</th><th>Số đọc được (€)</th><th>Hiện có</th><th>Điền</th></tr></thead><tbody>${rows}</tbody></table></div>
        ${hasCur && !S.sample ? `<fieldset class="scanMerge"><legend>Các ô đã có số:</legend>
          <label class="check"><input type="radio" name="scanMerge" value="replace" ${sc.merge !== 'add' ? 'checked' : ''}><span>Thay bằng số mới</span></label>
          <label class="check"><input type="radio" name="scanMerge" value="add" ${sc.merge === 'add' ? 'checked' : ''}><span>Cộng thêm vào số hiện có <small>(tờ của chủ lao động thứ hai trong năm)</small></span></label></fieldset>` : ''}
        ${S.sample ? '<p class="scanH">Hồ sơ mẫu sẽ được thay bằng hồ sơ của bạn.</p>' : ''}
        <div class="scanBtns"><button type="button" class="btn primary" id="scanApply">Điền vào các ô</button><button type="button" class="btn" data-scan-open="file">Đọc file khác</button><button type="button" class="btn" id="scanClose">Huỷ</button></div>
        ${sc.text ? `<details class="more"><summary>Xem chữ chương trình đọc được</summary><pre class="scanTxt">${esc(sc.text.slice(0, 6000))}</pre></details>` : ''}</div>`;
    }
    return `<div class="scan"><p class="scanT">Tự điền từ Lohnsteuerbescheinigung</p>
      <p>Chọn file <b>PDF</b> (từ chủ lao động, DATEV, ELSTER…) hoặc <b>chụp ảnh</b> tờ giấy – chương trình tự đọc các số ở dòng 3–27, bạn kiểm tra lại rồi điền.</p>
      <div class="scanBtns"><button type="button" class="btn primary" data-scan-open="file"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M12 17v-6M9 14l3 3 3-3"/></svg>Chọn file PDF / ảnh</button><button type="button" class="btn" data-scan-open="cam"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></svg>Chụp ảnh bằng camera</button></div>
      <p class="scanH">🔒 File được đọc ngay trên máy của bạn, không gửi đi đâu. Lần đầu đọc ảnh cần Internet để tải bộ nhận dạng chữ (khoảng 5 MB).</p></div>`;
  }

  const MAX_MB = 30;
  async function runScan(file) {
    if (!file) return;
    const person = ui.person;
    const name = file.name || 'ảnh chụp';
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (!isPdf && !/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif|gif|bmp|tiff?)$/i.test(name)) { ui.scan = { error: 'Chỉ đọc được file PDF hoặc ảnh (JPG, PNG…).', person }; return renderStep(); }
    if (file.size > MAX_MB * 1024 * 1024) { ui.scan = { error: `File quá lớn (trên ${MAX_MB} MB).`, person }; return renderStep(); }
    ui.scan = { busy: true, person, name, msg: 'Đang chuẩn bị…', p: 0 };
    renderStep();
    $('.scan')?.scrollIntoView({ block: 'nearest' });
    try {
      const r = await scanFile(file, (msg, p) => {
        Object.assign(ui.scan, { msg, p: p || 0 });
        const m = $('#scanMsg'), b = $('#scanBar');
        if (m) m.textContent = msg;
        if (b) b.style.width = Math.round((p || 0) * 100) + '%';
      });
      ui.scan = { ...r, person, name, merge: 'replace', use: Object.fromEntries(SCAN_FIELDS.map((id) => [id, r.values[id] != null])) };
    } catch (e) {
      console.warn(e);
      const offline = !navigator.onLine || /load|fetch|import|network|failed/i.test(String(e?.message || e));
      ui.scan = { person, error: /password/i.test(e?.name || '') ? 'File PDF này có mật khẩu. Hãy mở bằng ứng dụng PDF, lưu bản không mật khẩu rồi thử lại.'
        : /image/i.test(String(e?.message)) ? 'Không mở được ảnh này (có thể là định dạng HEIC). Hãy chụp lại bằng nút camera hoặc chọn ảnh JPG/PNG.'
        : offline ? 'Không tải được bộ đọc. Lần dùng đầu tiên cần kết nối Internet – sau đó chạy cả khi không có mạng.'
        : 'File bị lỗi hoặc không đọc được. Hãy thử file khác, hoặc nhập tay.' };
    }
    if (ui.step === 'lohn') { renderStep(); $('.scan')?.scrollIntoView({ block: 'nearest' }); }
  }
  function applyScan() {
    const sc = ui.scan;
    if (!sc?.values) return;
    if (S.sample) { const y = S.year; S = blank(); S.year = y; }
    const who = S.persons[sc.person] ? sc.person : 'A';
    let n = 0;
    for (const id of SCAN_FIELDS) {
      if (!sc.use[id]) continue;
      const v = sc.values[id];
      if (typeof v !== 'number' || Number.isNaN(v)) continue;
      const old = S.persons[who][id];
      S.persons[who][id] = sc.merge === 'add' && typeof old === 'number' ? Math.round((old + v) * 100) / 100 : v;
      n++;
    }
    S.sample = false;
    ui.scan = null; ui.person = who;
    save(); renderStep();
    toast(n ? `Đã điền ${n} ô. Hãy kiểm tra lại với tờ giấy.` : 'Không có ô nào được chọn để điền.', !n);
  }

  function stepFields(st) {
    let html = '';
    if (st.person && st.fields) {
      html += personTabs();
      const body = (st.id === 'lohn' ? scanBox() : '') + st.fields.map((f) => field(f, `persons.${ui.person}.${f.id}`)).join('');
      html += st.id === 'lohn'
        ? `<div class="lohn"><div>${body}</div><aside class="lstb" aria-label="Mẫu Lohnsteuerbescheinigung"><p class="lstbT">Ausdruck der elektronischen Lohnsteuerbescheinigung ${S.year}</p>${LSTB.map(([n, t]) => `<div class="lr" data-l="${n}"><span>${n}.</span><span>${esc(t)}</span><span class="lv">${esc(show(get(`persons.${ui.person}.z${n.replace('a', '')}`)) || '–')}</span></div>`).join('')}<p class="lstbN">Hình minh hoạ – ô đang nhập được tô sáng.</p></aside></div>`
        : body;
    }
    if (st.shared) html += `${st.person ? '<h3 class="sub">Chung cho cả hộ</h3>' : ''}${st.shared.map((f) => field(f, `misc.${f.id}`)).join('')}`;
    if (st.id === 'andere') html += `<div class="note"><b>Lãi tiết kiệm, cổ tức, ETF (Kapitalerträge):</b> ngân hàng Đức đã tự trừ 25% Abgeltungsteuer. Chỉ cần khai Anlage KAP nếu chưa nộp Freistellungsauftrag (miễn ${PARAMS[S.year].sparer} €/người) hoặc có lãi từ tài khoản ở Việt Nam / sàn nước ngoài.</div>`;
    return html;
  }

  function stepKinder() {
    const p = PARAMS[S.year];
    const kidFields = KID_FIELDS();
    return `<div class="list">${S.kids.map((k, i) => `<div class="card"><div class="cardH"><b>Con thứ ${i + 1}</b><button class="ghost" data-del="kids.${i}">Xoá</button></div>
      ${kidFields.map((f) => field(f, `kids.${i}.${f.id}`)).join('')}</div>`).join('') || '<p class="empty">Chưa có con nào. Bỏ qua bước này nếu không có con.</p>'}</div>
      <button class="add" data-add="kids">+ Thêm con</button>`;
  }

  function stepUnterhalt() {
    const p = PARAMS[S.year];
    const ff = RECIP_FIELDS();
    return `<div class="list">${S.recips.map((r, i) => `<div class="card"><div class="cardH"><b>Người nhận ${i + 1}</b><button class="ghost" data-del="recips.${i}">Xoá</button></div>
      ${ff.map((f) => field(f, `recips.${i}.${f.id}`)).join('')}</div>`).join('') || '<p class="empty">Chưa có người nhận. Bỏ qua nếu bạn không gửi tiền về.</p>'}</div>
      <button class="add" data-add="recips">+ Thêm người nhận</button>
      <div class="note"><b>Opfergrenze:</b> nếu thu nhập ròng thấp, Sở thuế chỉ chấp nhận một phần thu nhập dành cho chu cấp (1% cho mỗi 500 € thu nhập ròng, tối đa 50%, trừ 5% cho vợ/chồng và mỗi con, tổng mức trừ tối đa 25%). Kết quả sẽ hiện con số này.</div>`;
  }

  // Kiểm tra trước khi xem kết quả: liệt kê mục bắt buộc còn thiếu và hỏi lại phần không bắt buộc
  function checkView(req, opt) {
    const nReq = req.reduce((a, p) => a + p.missing.length, 0);
    return `<div class="ckHead ${req.length ? 'bad' : 'warnc'}"><b>${req.length ? `Còn thiếu ${nReq} thông tin bắt buộc` : 'Gần xong rồi!'}</b>
        <p>${req.length ? 'Kết quả sẽ không chính xác nếu thiếu các mục dưới đây. Hãy điền bổ sung trước khi xem kết quả.' : 'Các phần bắt buộc đã đủ. Hãy xác nhận những phần không bắt buộc còn để trống.'}</p></div>
      ${req.length ? `<h3 class="sub"><span class="req">*</span> Thông tin bắt buộc còn thiếu</h3>
        <div class="ckList">${req.map((p) => `<div class="ckItem req-i"><span class="ckIc">${icon(p.st.id)}</span><div class="ckTxt"><b>${esc(p.st.title)}</b>
          <ul>${p.missing.map((m) => `<li>${esc(m.label)}</li>`).join('')}</ul></div>
          <a class="btn primary" href="#${p.st.id}" data-fix="${p.st.id}">Điền ngay</a></div>`).join('')}</div>` : ''}
      ${opt.length ? `<h3 class="sub">Phần chưa điền (không bắt buộc)</h3>
        <p class="lead2">Bạn chắc chắn không có khoản nào ở các phần này chứ? Những khoản này thường giúp được hoàn thuế nhiều hơn.</p>
        <div class="ckList">${opt.map((p) => `<div class="ckItem opt-i"><span class="ckIc">${icon(p.st.id)}</span><div class="ckTxt"><b>${esc(p.st.title)}</b><p>${esc(p.st.ask)}</p></div>
          <div class="ckBtns"><button class="btn" data-na="${p.st.id}">Không có, bỏ qua</button><a class="btn primary" href="#${p.st.id}" data-fix="${p.st.id}">Có, điền ngay</a></div></div>`).join('')}</div>` : ''}
      <div class="actions"><button class="btn" id="showres">Vẫn xem kết quả tạm tính</button></div>`;
  }

  // ---------- Bản tóm tắt dạng văn bản (lưu file / chia sẻ / sao chép) ----------
  const plain = (h) => String(h).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const stamp = (d = new Date()) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const ymd = (d = new Date()) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  function summaryText(r = calc()) {
    const { pflicht, warn, map } = resultData(r);
    const W = 64;
    const row = (a, b) => { a = String(a); b = String(b); const dots = Math.max(2, W - a.length - b.length); return `${a} ${'.'.repeat(dots - 2)} ${b}`; };
    const head = (t) => `\n${t.toUpperCase()}\n${'─'.repeat(Math.min(W, t.length + 4))}`;
    const stat = STEPS.filter((s) => s.id !== 'ergebnis').map((st) => ({ st, ...statusOf(st) }));
    const miss = stat.filter((p) => p.missing.length).map((p) => p.st.title);
    const notConfirmed = stat.filter((p) => p.st.optional && p.status === 'empty').map((p) => p.st.title);
    const good = r.refund >= 0;
    const out = [
      'KHAI THUẾ ĐỨC – BẢN TÓM TẮT ƯỚC TÍNH',
      `Năm thuế: ${r.year} · Tạo lúc: ${stamp()}`,
      'Chỉ để tham khảo – không phải tư vấn thuế, không có giá trị pháp lý.',
      '═'.repeat(W),
      `KẾT QUẢ: ${good ? 'có thể được HOÀN' : 'có thể phải NỘP THÊM'} ${fmt(Math.abs(r.refund))}`,
      `Thuế thực tế ${fmt(r.tax.total)} · Đã nộp qua lương ${fmt(r.paid.total)}`,
    ];
    if (miss.length || notConfirmed.length) out.push(`⚠ Kết quả tạm tính.${miss.length ? ' Còn thiếu thông tin: ' + miss.join(', ') + '.' : ''}${notConfirmed.length ? ' Chưa xác nhận: ' + notConfirmed.join(', ') + '.' : ''}`);
    out.push(head('Thông tin chung'),
      `Tình trạng: ${S.married ? 'Đã kết hôn – khai chung (Zusammenveranlagung)' : 'Độc thân / khai riêng'}`,
      `Bang: ${(LAENDER.find(([k]) => k === S.land) || ['', S.land])[1]}`,
      `Thành viên nhà thờ: ${(S.married ? ['A', 'B'] : ['A']).map((id) => `${S.married ? pname(id) + ': ' : ''}${S.church?.[id] ? 'có' : 'không'}`).join(', ')}`);
    if (eff().kids.length) out.push(`Số con: ${eff().kids.length}`);
    out.push(head('Cách tính từng bước'));
    for (const st of r.steps) { out.push(row(st.label, fmt(st.value))); if (st.note) out.push(`   (${st.note})`); }
    out.push(row('Thuế thu nhập (Einkommensteuer)', fmt(r.tax.est)), row('Thuế đoàn kết (Soli)', eur2.format(r.tax.soli) + ' €'),
      row('Thuế nhà thờ (Kirchensteuer)', eur2.format(r.tax.kist) + ' €'), row('Tổng thuế phải chịu', fmt(r.tax.total)),
      row('Đã bị trừ qua lương' + (r.paid.voraus ? ' + tạm nộp' : ''), fmt(r.paid.total)),
      row(good ? 'ĐƯỢC HOÀN (Erstattung)' : 'PHẢI NỘP THÊM (Nachzahlung)', fmt(Math.abs(r.refund))));
    out.push(head('Điền vào ELSTER'));
    if (!map.size) out.push('Chưa có số liệu.');
    for (const [k, rows] of map) { out.push(`[${k}]`); for (const [a, b, c] of rows) out.push('  ' + row(a + (b ? ` (${b})` : ''), c).slice(0, W + 30)); }
    if (warn.length) { out.push(head('Cần kiểm tra')); warn.forEach((w) => out.push('• ' + plain(w))); }
    out.push(head('Hạn nộp'), pflicht ? `Có thể bạn BẮT BUỘC khai thuế. Hạn tự khai: 31.07.${r.year + 1}.` : `Nếu không bắt buộc, có thể khai tự nguyện đến 31.12.${r.year + 4}.`);
    out.push(head('Giấy tờ nên giữ lại'), ...STEPS.filter((st) => st.docs).flatMap((st) => st.docs.map((d) => '• ' + d)));
    out.push('', '─'.repeat(W), 'Tạo bởi „Khai thuế Đức“ – https://ctpham-muc.github.io/khai-thue-duc/',
      'Kết quả là ước tính, đã đơn giản hoá nhiều quy định. Trường hợp phức tạp hãy hỏi Steuerberater hoặc Lohnsteuerhilfeverein.');
    return out.join('\n').replace(/[\u00a0\u202f]/g, ' ');
  }

  // Lưu file: trên điện thoại mở bảng Chia sẻ (Lưu vào Tệp, Zalo, email…), trên máy tính tải về.
  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function saveFile(text, name, type, preferShare) {
    const blob = new Blob([text], { type });
    const file = typeof File === 'function' ? new File([blob], name, { type }) : null;
    if (preferShare && file && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'aborted'; }
    }
    downloadBlob(blob, name);
    return 'downloaded';
  }
  const isPhone = () => matchMedia('(pointer: coarse)').matches;
  async function copyText(txt) {
    try { await navigator.clipboard.writeText(txt); return true; } catch { /* file:// hoặc trình duyệt cũ */ }
    const ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove(); return ok;
  }
  let toastT;
  const toast = (msg, bad) => { const el = $('#toast'); if (!el) return; el.textContent = msg; el.className = 'show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => { el.className = ''; }, 5000); };
  const flash = (msg, bad) => { const m = $('#saveMsg'); if (m) { m.textContent = msg; m.classList.toggle('bad', !!bad); } else toast(msg, bad); };

  // Dữ liệu dùng chung cho trang kết quả và file tóm tắt
  function resultData(r) {
    const E = eff();
    const pflicht = (S.married && E.persons.B?.z3 > 0) || r.lohnersatz > 410 || (E.misc.gewerbe || 0) !== 0;
    const warn = [];
    for (const id of S.married ? ['A', 'B'] : ['A']) {
      const x = E.persons[id] || {};
      if ((+x.tage || 0) + (+x.homeTage || 0) > 250) warn.push(`${esc(pname(id))}: tổng ngày đi làm + homeoffice hơn 250 ngày – Sở thuế có thể yêu cầu giải thích.`);
      if (!x.z3) warn.push(`${esc(pname(id))}: chưa nhập lương (dòng 3).`);
    }
    if (E.recips.length && r.unterhalt.opferPct === 0) warn.push('Thu nhập ròng quá thấp so với Opfergrenze – tiền gửi về Việt Nam có thể không được trừ.');
    if (!S.agreed) warn.push('Bạn chưa xác nhận lưu ý pháp lý ở bước 1.');

    // ELSTER-Karte
    const map = new Map();
    const push = (f, v, who) => {
      if (!v || !f.elster) return;
      const k = f.elster.split(/[–.]/)[0].trim();
      if (!map.has(k)) map.set(k, []);
      map.get(k).push([f.l + (who ? ` (${who})` : ''), f.de, f.unit && f.unit !== '€' ? `${eur2.format(v)} ${f.unit}` : f.t === 'check' ? 'có' : eur2.format(v) + ' €']);
    };
    for (const st of STEPS) {
      for (const id of S.married ? ['A', 'B'] : ['A']) (st.fields || []).forEach((f) => push(f, E.persons[id]?.[f.id], S.married ? pname(id) : ''));
      (st.shared || []).forEach((f) => push(f, E.misc[f.id]));
    }
    E.kids.forEach((k, i) => map.set(`Anlage Kind – ${k.name || 'con ' + (i + 1)}`, [['Năm sinh', 'Geburtsdatum', k.geburtsjahr || '–'], ['Kindergeld (tháng)', 'Kindergeld', k.monate || 12], ['Chi phí gửi trẻ', 'Kinderbetreuungskosten', eur2.format(k.betreuung || 0) + ' €']]));
    E.recips.forEach((x, i) => map.set(`Anlage Unterhalt – ${x.name || 'người nhận ' + (i + 1)}`, [['Tiền đã gửi', 'Unterhaltsleistungen', eur2.format(x.betrag || 0) + ' €'], ['Số tháng', 'Zeitraum', x.monate || 12], ['Thu nhập riêng', 'eigene Einkünfte', eur2.format(x.eigenEinkommen || 0) + ' €'], ['Có thể được trừ', '', fmt(r.unterhalt.recipDetail[i]?.ded || 0)]]));

    return { pflicht, warn, map };
  }

  function stepErgebnis(r) {
    const stat = STEPS.filter((s) => s.id !== 'ergebnis').map((st) => ({ st, ...statusOf(st) }));
    const req = stat.filter((p) => p.missing.length);
    const opt = stat.filter((p) => p.st.optional && p.status === 'empty');
    if ((req.length || opt.length) && !ui.forceResult) return checkView(req, opt);
    const provisional = req.length || opt.length;
    const good = r.refund >= 0;
    const y = r.year;
    const { pflicht, warn, map } = resultData(r);
    return `${provisional ? `<div class="missBox"><b>Kết quả tạm tính</b> – còn ${req.length ? `thiếu thông tin ở: ${req.map((p) => esc(p.st.title)).join(', ')}` : ''}${req.length && opt.length ? '; ' : ''}${opt.length ? `chưa xác nhận: ${opt.map((p) => esc(p.st.title)).join(', ')}` : ''}. <a href="#ergebnis" id="recheck">Kiểm tra lại</a></div>` : ''}
      <div class="verdict ${good ? 'pos' : 'neg'}">
        <p>Ước tính năm ${y}: bạn ${good ? 'có thể được hoàn' : 'có thể phải nộp thêm'}</p>
        <strong>${fmt(Math.abs(r.refund))}</strong>
        <p class="small">Thuế thực tế ${fmt(r.tax.total)} · đã nộp qua lương ${fmt(r.paid.total)}</p></div>
      ${warn.length ? `<div class="warn"><b>Cần kiểm tra</b><ul>${warn.map((w) => `<li>${w}</li>`).join('')}</ul></div>` : ''}
      <div class="note"><b>Hạn nộp:</b> ${pflicht ? `có thể bạn <b>bắt buộc</b> khai thuế (vợ chồng đều đi làm – thường Steuerklasse III/V, có trợ cấp > 410 € hoặc kinh doanh). Hạn tự khai: <b>31.07.${y + 1}</b>.` : `nếu không bắt buộc, bạn có thể khai tự nguyện đến <b>31.12.${y + 4}</b>.`}</div>
      <h3 class="sub">Cách tính từng bước</h3>
      <div class="scroll"><table class="calc"><tbody>${r.steps.map((s) => `<tr class="${s.kind || ''}"><td>${esc(s.label)}${s.note ? `<small>${esc(s.note)}</small>` : ''}</td><td class="num">${fmt(s.value)}</td></tr>`).join('')}
        <tr class="sum"><td>Thuế thu nhập (Einkommensteuer)</td><td class="num">${fmt(r.tax.est)}</td></tr>
        <tr><td>Thuế đoàn kết (Solidaritätszuschlag)</td><td class="num">${eur2.format(r.tax.soli)} €</td></tr>
        <tr><td>Thuế nhà thờ (Kirchensteuer)</td><td class="num">${eur2.format(r.tax.kist)} €</td></tr>
        <tr class="sum"><td>Tổng thuế phải chịu</td><td class="num">${fmt(r.tax.total)}</td></tr>
        <tr><td>Đã bị trừ qua lương (dòng 4–6)${r.paid.voraus ? ' + tạm nộp' : ''}</td><td class="num">${fmt(r.paid.total)}</td></tr>
        <tr class="sum ${good ? 'pos' : 'neg'}"><td>${good ? 'Được hoàn (Erstattung)' : 'Phải nộp thêm (Nachzahlung)'}</td><td class="num">${fmt(Math.abs(r.refund))}</td></tr></tbody></table></div>
      <h3 class="sub">Bản đồ điền ELSTER</h3>
      <p class="lead2">Đăng nhập <a href="https://www.elster.de" target="_blank" rel="noopener">elster.de</a> → „Formulare & Leistungen“ → „Einkommensteuererklärung“ → chọn „Belegabruf“ để tự điền dữ liệu đã có. Sau đó mở từng Anlage dưới đây và đối chiếu.</p>
      <div class="map">${[...map].map(([k, rows]) => `<div class="mapC"><h4>${esc(k)}</h4><div class="scroll"><table><tbody>${rows.map(([a, b, c]) => `<tr><td>${esc(a)}${b ? `<small>${esc(b)}</small>` : ''}</td><td class="num">${esc(c)}</td></tr>`).join('')}</tbody></table></div></div>`).join('') || '<p class="empty">Chưa có số liệu.</p>'}</div>
      <h3 class="sub">Giấy tờ nên giữ lại</h3>
      <ul class="docsAll">${STEPS.filter((st) => st.docs).flatMap((st) => st.docs.map((d) => `<li>${esc(d)}</li>`)).join('')}</ul>
      <section class="saveBox" aria-labelledby="saveT">
        <h3 class="sub" id="saveT">Lưu & chia sẻ kết quả</h3>
        <div class="saveGrid">
          <button class="saveBtn primary" id="saveTxt"><b>${isPhone() ? 'Lưu / gửi file tóm tắt' : 'Tải file tóm tắt (.txt)'}</b><small>Kết quả, cách tính, số cần điền vào ELSTER, giấy tờ cần giữ</small></button>
          <button class="saveBtn" id="printPdf"><b>In / lưu PDF</b><small>Chọn „Lưu dưới dạng PDF“ trong hộp thoại in</small></button>
          <button class="saveBtn" id="copy"><b>Sao chép văn bản</b><small>Dán vào Zalo, email, ghi chú…</small></button>
        </div>
        <p id="saveMsg" class="saveMsg" role="status" aria-live="polite"></p>
        <div class="backup"><b>Sao lưu dữ liệu đã nhập</b>
          <p>Dữ liệu chỉ nằm trong trình duyệt này. Lưu thành file để mở lại trên máy khác, sau khi xoá trình duyệt, hoặc dùng làm mẫu cho năm sau.</p>
          <div class="actions"><button class="btn" id="saveJson">Lưu file dữ liệu (.json)</button><button class="btn" id="openJson">Mở file dữ liệu…</button></div>
        </div>
      </section>
      <p class="disc">Kết quả là ước tính, đã đơn giản hoá nhiều quy định (Opfergrenze, Gewerbesteuer-Anrechnung, Riester, thu nhập nước ngoài…). Số liệu luật năm ${y} cần được đối chiếu với nguồn của Bundesministerium der Finanzen. Trường hợp phức tạp hãy hỏi Steuerberater hoặc Lohnsteuerhilfeverein.</p>`;
  }

  // ---------- Layout ----------
  function renderProgress(stat) {
    const parts = STEPS.filter((s) => s.id !== 'ergebnis');
    const done = parts.filter((s) => stat[s.id].status === 'done').length;
    const pct = Math.round((done / parts.length) * 100);
    const cur = STEPS.findIndex((s) => s.id === ui.step) + 1;
    $('#prog').innerHTML = `<div class="progTop"><span>Bước ${cur}/${STEPS.length}: <b>${esc(STEPS[cur - 1].title)}</b></span><span class="pct">${pct}%</span></div>
      <div class="progTrack" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Tiến độ khai"><i style="width:${pct}%"></i></div>
      <div class="progDots">${parts.map((s) => `<a href="#${s.id}" class="${stat[s.id].status === 'done' ? 'ok' : stat[s.id].status === 'partial' ? 'part' : ''} ${s.id === ui.step ? 'cur' : ''}" title="${esc(s.title)}"></a>`).join('')}</div>
      <p class="progN">${done}/${parts.length} phần đã điền xong</p>`;
  }

  function renderNav(r) {
    const stat = statusMap();
    renderProgress(stat);
    const BADGE = { done: '<span class="ck">✓</span>', partial: '<span class="ck ckw">!</span>', empty: '' };
    const TIP = { done: 'đã điền xong', partial: 'còn thiếu thông tin', empty: 'chưa điền' };
    $('#nav').innerHTML = STEPS.map((st) => {
      const s = stat[st.id]?.status;
      return `<a href="#${st.id}" class="${ui.step === st.id ? 'on' : ''} ${s ? 'st-' + s : ''}" ${ui.step === st.id ? 'aria-current="step"' : ''} title="${s ? TIP[s] : ''}">
      <span class="n">${icon(st.id)}${s ? BADGE[s] : ''}</span><span class="t">${esc(st.title)}<small>${s === 'partial' ? `Còn thiếu ${stat[st.id].missing.length} mục` : esc(st.de)}</small></span></a>`;
    }).join('') + '<p class="navLegend"><span class="lgi"><span class="lg lgd">✓</span> đã xong</span><span class="lgi"><span class="lg lgp">!</span> còn thiếu</span><span class="lgi"><span class="lg lge"></span> chưa điền</span></p>';
  }

  // Câu hỏi „Không có khoản nào ở phần này“: khi đã tích → hiện ở đầu bước, các ô bên dưới bị làm mờ và không được tính
  function naBox(st, top) {
    const on = naOn(st.id);
    if (top !== on) return '';
    const hasData = (() => { const x = S.na; S.na = { ...x, [st.id]: false }; const h = statusOf(st).has; S.na = x; return h; })();
    const box = `<label class="check naL"><input type="checkbox" id="na-${st.id}" data-path="na.${st.id}" ${on ? 'checked' : ''}><span>Không, tôi không có khoản nào ở phần này</span></label>`;
    if (on) return `<div class="naBox naTop"><p class="naQ">${esc(st.ask)}</p>${box}<p class="naH">${hasData ? '<b>Các số đã điền bên dưới được giữ lại nhưng KHÔNG được tính.</b> ' : ''}Muốn khai phần này, hãy bỏ dấu tích.</p></div>`;
    return `<div class="naBox"><p class="naQ">${esc(st.ask)}</p>${box}<p class="naH">${hasData ? 'Nếu tích, các số đã điền ở trên sẽ được giữ lại nhưng không được tính.' : 'Nếu có, hãy điền vào các ô phía trên.'}</p></div>`;
  }

  function renderStep() {
    const st = STEPS.find((x) => x.id === ui.step) || STEPS[0];
    const i = STEPS.indexOf(st);
    const r = calc();
    const stInfo = st.id !== 'ergebnis' ? statusOf(st) : null;
    markMissing = !!stInfo && (stInfo.status === 'partial' || ui.fromCheck === st.id);
    let body;
    if (st.id === 'start') body = stepStart();
    else if (st.id === 'kinder') body = stepKinder();
    else if (st.id === 'unterhalt') body = stepUnterhalt();
    else if (st.id === 'ergebnis') body = stepErgebnis(r);
    else body = stepFields(st);
    $('#form').innerHTML = `
      ${S.sample ? `<div class="sample"><span>Đang hiển thị <b>hồ sơ mẫu</b> (gia đình 2 người đi làm, 1 con, gửi tiền cho mẹ ở Việt Nam).</span><button class="primary" id="fresh">Bắt đầu hồ sơ của tôi</button></div>` : ''}
      <header class="stepH"><span class="stepIc">${icon(st.id)}</span><p class="kicker">Bước ${i + 1}/${STEPS.length} · ${esc(st.de)}</p><h2>${esc(st.title)}</h2>${st.intro ? `<p class="lead2">${esc(st.intro)}</p>` : ''}${docsBox(st)}</header>
      ${stInfo && stInfo.missing.length && st.id !== 'start' ? '<p class="reqNote"><span class="req">*</span> = cần để chương trình tính đúng (nhập 0 nếu không có)</p>' : ''}
      ${stInfo?.status === 'partial' ? `<p class="missBox">Còn thiếu <b>${stInfo.missing.length}</b> mục bắt buộc: ${stInfo.missing.map((m) => esc(m.label)).join(', ')}.</p>` : ''}
      <form id="stepForm" novalidate>${st.optional ? naBox(st, true) : ''}${st.optional && naOn(st.id) ? `<fieldset class="naOff" disabled aria-label="Không được tính – đã chọn „Không có khoản nào“">${body}</fieldset>` : body}
      ${st.optional ? naBox(st, false) : ''}</form>
      <div class="pager">${i > 0 ? `<a class="btn" href="#${STEPS[i - 1].id}">← ${esc(STEPS[i - 1].title)}</a>` : '<span></span>'}
        ${i < STEPS.length - 1 ? `<a class="btn primary" href="#${STEPS[i + 1].id}">Tiếp: ${esc(STEPS[i + 1].title)} →</a>` : `<button class="btn" id="reset">Xoá toàn bộ dữ liệu</button>`}</div>`;
    renderNav(r); renderSum(r);
  }

  function renderSum(r = calc()) {
    const good = r.refund >= 0;
    const max = Math.max(r.tax.total, r.paid.total, 1);
    const w = (v) => `${Math.max(0, (v / max) * 100).toFixed(2)}%`;
    const gap = Math.abs(r.refund);
    if (!r.paid.total && !r.tax.total) {
      $('#sum').innerHTML = `<p class="sumT">Ước tính ${r.year}</p>
        <p class="big" style="color:var(--mute)">– €</p>
        <p class="bigL">Chưa đủ số liệu để ước tính</p>
        <p class="barNote">Hãy nhập <b>tổng lương</b> (dòng 3) và <b>thuế đã bị trừ</b> (dòng 4) từ Lohnsteuerbescheinigung ở bước <a href="#lohn">Lương &amp; thuế đã khấu trừ</a>. Kết quả sẽ hiện ở đây ngay khi bạn gõ.</p>
        <a class="btn primary wide" href="#lohn">Đi tới bước nhập lương</a>
        <p class="small">Chỉ để tham khảo, không phải tư vấn thuế.</p>`;
      $('#bar').innerHTML = `<span>Ước tính ${r.year}</span><b style="color:var(--mute)">– €</b><a href="#lohn">Nhập lương</a>`;
      return;
    }
    $('#sum').innerHTML = `<p class="sumT">Ước tính ${r.year}${S.sample ? ' · dữ liệu mẫu' : ''}</p>
      <p class="big ${good ? 'pos' : 'neg'}">${good ? '+' : '−'}${fmt(Math.abs(r.refund))}</p>
      <p class="bigL">${good ? 'có thể được hoàn lại' : 'có thể phải nộp thêm'}</p>
      <div class="bars">
        <div class="bar"><span>Đã nộp qua lương</span><div class="track"><i class="paid" style="width:${w(good ? r.tax.total : r.paid.total)}"></i>${good && gap ? `<i class="gain" style="width:${w(gap)}"></i>` : ''}</div><b>${fmt(r.paid.total)}</b></div>
        <div class="bar"><span>Thuế thực tế</span><div class="track"><i class="due" style="width:${w(good ? r.tax.total : r.paid.total)}"></i>${!good && gap ? `<i class="loss" style="width:${w(gap)}"></i>` : ''}</div><b>${fmt(r.tax.total)}</b></div>
      </div>
      <p class="barNote">${good
        ? `Bạn đã nộp qua lương <b>nhiều hơn</b> thuế thực tế. Phần <span class="pos">màu xanh</span> (${fmt(gap)}) là số tiền thừa, sẽ được <b>hoàn lại</b>.`
        : `Thuế thực tế <b>cao hơn</b> số đã nộp qua lương. Phần <span class="neg">màu đỏ</span> (${fmt(gap)}) là số tiền <b>phải nộp thêm</b>.`}</p>
      ${(S.married ? ['A', 'B'] : ['A']).some((id) => S.persons[id]?.z3 > 0 && !S.persons[id]?.z23 && !S.persons[id]?.z25)
        ? `<p class="barNote warnNote"><b>Chưa nhập bảo hiểm</b> (dòng 22a–27 của Lohnsteuerbescheinigung). Thiếu các số này, thuế thực tế bị tính cao hơn và kết quả <b>chưa chính xác</b>. <a href="#lohn">Bổ sung ngay</a></p>` : ''}
      <dl><div><dt>Tổng thu nhập</dt><dd>${fmt(r.gde)}</dd></div><div><dt>Thu nhập chịu thuế</dt><dd>${fmt(r.zvE)}</dd></div>
      ${r.kids.kgSum ? `<div><dt>Kindergeld đã nhận</dt><dd>${fmt(r.kids.kgSum)}</dd></div>` : ''}</dl>
      ${ui.step !== 'ergebnis' ? '<a class="btn primary wide" href="#ergebnis">Xem cách tính chi tiết</a>' : ''}
      <p class="small">Chỉ để tham khảo, không phải tư vấn thuế.</p>`;
    $('#bar').innerHTML = `<span>Ước tính ${r.year}</span><b class="${good ? 'pos' : 'neg'}">${good ? '+' : '−'}${fmt(Math.abs(r.refund))}</b><a href="#ergebnis">Chi tiết</a>`;
  }

  // ---------- Events ----------
  const STRUCTURAL = new Set(['married', 'year', 'alleinerziehend']);
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-path]');
    if (!el) return;
    const path = el.dataset.path;
    let v;
    if (el.type === 'checkbox') v = el.checked;
    else if (el.tagName === 'SELECT') v = path === 'married' ? el.value === '1' : el.dataset.num ? Number(el.value) : el.value;
    else if (el.dataset.num) v = parseNum(el.value);
    else v = el.value;
    set(path, v);
    if (S.sample && path !== 'agreed') S.sample = false;
    save();
    const fbox = el.closest('.f.miss');
    if (fbox && filled(v)) { fbox.classList.remove('miss'); fbox.querySelector('.missTag')?.remove(); }
    if (el.dataset.vMin != null || el.dataset.vMax != null || el.dataset.vInt != null) {
      const msg = invalidMsg(rangeOf(el), v);
      const box = el.closest('.f');
      box?.classList.toggle('bad', !!msg);
      const em = box?.querySelector('.errMsg');
      if (em) { em.hidden = !msg; em.textContent = msg ? '⚠ ' + msg : ''; }
    }
    if (el.dataset.pair) {
      // Ngày & km đi theo cặp: ô kia chỉ bắt buộc khi ô này có số
      document.querySelectorAll(`[data-req-for="${el.dataset.pair}"]`).forEach((x) => { x.hidden = !filled(v); });
      if (!filled(v)) { const ob = document.getElementById('f-' + el.dataset.pair.replace(/\./g, '-'))?.closest('.f.miss'); if (ob) { ob.classList.remove('miss'); ob.querySelector('.missTag')?.remove(); } }
    }
    const cur = STEPS.find((x) => x.id === ui.step);
    const mb = document.querySelector('#form > .missBox');
    if (mb && cur && cur.id !== 'ergebnis') {
      const si = statusOf(cur);
      if (si.status === 'partial') mb.innerHTML = `Còn thiếu <b>${si.missing.length}</b> mục bắt buộc: ${si.missing.map((m) => esc(m.label)).join(', ')}.`;
      else mb.remove();
    }
    if (STRUCTURAL.has(path) || path.startsWith('church') || path.startsWith('na.')) renderStep();
    else { const r = calc(); renderSum(r); renderNav(r); }
    if (el.dataset.line) {
      const txt = show(v) || '–';
      const lv = document.querySelector(`.lr[data-l="${el.dataset.line}"] .lv`); if (lv) lv.textContent = txt;
      const pv = el.closest('.f')?.querySelector('.pk.cur .lv'); if (pv) pv.textContent = txt;
    }
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset?.num && !el.dataset.plain && el.tagName === 'INPUT') el.value = show(get(el.dataset.path));
  });
  const highlight = (l) => {
    document.querySelectorAll('.lr.hl').forEach((x) => x.classList.remove('hl'));
    const row = l && document.querySelector(`.lr[data-l="${l}"], .lr[data-l="${l}a"]`);
    document.querySelector('.lstb')?.classList.toggle('focus', !!row);
    if (row) row.classList.add('hl');
  };
  document.addEventListener('focusin', (e) => highlight(e.target.dataset?.line));
  document.addEventListener('focusout', (e) => { if (!e.relatedTarget?.dataset?.line) highlight(null); });
  // Bấm vào một dòng trên tờ minh hoạ → nhảy tới ô nhập tương ứng
  document.addEventListener('click', (e) => {
    const row = e.target.closest('.lr');
    if (!row) return;
    const inp = document.querySelector(`input[data-line="${row.dataset.l}"]`);
    if (inp) { inp.focus(); inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  });
  document.addEventListener('submit', (e) => e.preventDefault());

  // ---------- Cài ứng dụng lên điện thoại: chỉ gợi ý khi CHƯA cài ----------
  const INST_KEY = 'steuer-vn-installed';
  const flag = { get: () => { try { return localStorage.getItem(INST_KEY); } catch { return null; } },
    set: (v) => { try { localStorage.setItem(INST_KEY, v); } catch { /* ignore */ } } };
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const isWeb = () => /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname);
  let installPrompt = null;
  let installedHere = false;
  function renderInstall() {
    const box = $('#install');
    if (!box) return;
    const hide = () => { box.hidden = true; box.innerHTML = ''; };
    // Đang chạy như ứng dụng đã cài → ghi nhớ, không bao giờ gợi ý cài nữa
    if (isStandalone()) { flag.set('1'); return hide(); }
    if (!isWeb() || !isPhone()) return hide();
    if (installedHere || flag.get() === '1') {
      if (flag.get() === 'hidden') return hide();
      box.className = 'ok'; box.hidden = false;
      box.innerHTML = '<p>✓ <b>Ứng dụng đã được cài trên máy này.</b> Hãy mở biểu tượng „Khai thuế Đức“ trên màn hình chính – không cần cài lại.</p><div class="btns"><button class="btn" id="instClose">Đóng</button></div>';
      return;
    }
    if (flag.get() === 'hidden') return hide();
    box.className = '';
    if (installPrompt) {
      box.hidden = false;
      box.innerHTML = '<p><b>Cài „Khai thuế Đức“ lên điện thoại</b> – mở nhanh từ màn hình chính, chạy cả khi không có mạng.</p><div class="btns"><button class="btn primary" id="instGo">Cài ứng dụng</button><button class="btn" id="instNo">Để sau</button></div>';
    } else if (isIOS()) {
      box.hidden = false;
      box.innerHTML = '<p><b>Cài lên iPhone:</b> bấm nút Chia sẻ <span aria-hidden="true">⬆︎</span> → „Thêm vào MH chính“. <b>Nếu đã cài rồi thì không cần cài lại</b> – mở biểu tượng trên màn hình chính.</p><div class="btns"><button class="btn" id="instDone">Tôi đã cài rồi</button><button class="btn" id="instNo">Để sau</button></div>';
    } else hide(); // Android: trình duyệt chỉ báo „có thể cài“ khi chưa cài → không báo thì không gợi ý
  }
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; renderInstall(); });
  addEventListener('appinstalled', () => { installPrompt = null; flag.set('1'); installedHere = true; renderInstall(); toast('Đã cài ứng dụng – mở từ biểu tượng trên màn hình chính.'); });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('#install button');
    if (!b) return;
    if (b.id === 'instGo' && installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice.catch(() => null);
      installPrompt = null;
      if (choice?.outcome === 'accepted') { flag.set('1'); installedHere = true; }
    } else if (b.id === 'instDone') { flag.set('1'); installedHere = true; }
    else if (b.id === 'instNo' || b.id === 'instClose') flag.set('hidden');
    renderInstall();
  });
  // Android/Chrome: hỏi trình duyệt xem ứng dụng này đã cài trên máy chưa
  if (navigator.getInstalledRelatedApps && isWeb()) {
    navigator.getInstalledRelatedApps().then((apps) => { if (apps.length) { installedHere = true; renderInstall(); } }).catch(() => {});
  }
  renderInstall();
  // Đọc Lohnsteuerbescheinigung: chọn file / chụp ảnh, sửa số trong bảng kiểm tra
  for (const sel of ['#lstbFile', '#lstbCam']) {
    $(sel)?.addEventListener('change', (e) => { const f = e.target.files?.[0]; e.target.value = ''; runScan(f); });
  }
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!ui.scan?.values) return;
    if (t.dataset?.scan) {
      const v = parseNum(t.value);
      ui.scan.values[t.dataset.scan] = v === '' ? undefined : v;
      ui.scan.use[t.dataset.scan] = v !== '';
      const cb = document.querySelector(`[data-scan-use="${t.dataset.scan}"]`); if (cb) cb.checked = v !== '';
    } else if (t.dataset?.scanUse) ui.scan.use[t.dataset.scanUse] = t.checked;
    else if (t.name === 'scanMerge') ui.scan.merge = t.value;
  });
  document.addEventListener('change', (e) => { const t = e.target; if (t.dataset?.scan && ui.scan?.values) t.value = show(ui.scan.values[t.dataset.scan]); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-scan-open], #scanApply, #scanClose, #scanYear');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.scanOpen === 'cam') openCamera();
    else if (b.dataset.scanOpen) $('#lstbFile')?.click();
    else if (b.id === 'scanApply') applyScan();
    else if (b.id === 'scanClose') { ui.scan = null; renderStep(); }
    else if (b.id === 'scanYear') { S.year = +b.dataset.year; save(); renderStep(); }
  });
  // Camera trực tiếp (getUserMedia): thuộc tính capture chỉ có tác dụng trên trình duyệt điện thoại –
  // trên máy tính và trong trình duyệt của Zalo/Facebook nó chỉ mở hộp chọn file.
  let cam = null;
  const nativeCam = () => { closeCamera(); $('#lstbCam')?.click(); };
  function closeCamera() {
    if (!cam) return;
    cam.stream?.getTracks().forEach((t) => t.stop());
    cam.box.remove(); document.removeEventListener('keydown', cam.onKey);
    cam.back?.focus?.(); cam = null;
  }
  async function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) return nativeCam();
    closeCamera();
    const box = document.createElement('div');
    box.className = 'cam'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Chụp Lohnsteuerbescheinigung');
    box.innerHTML = `<div class="camIn"><div class="camView"><video playsinline muted autoplay></video><div class="camFrame" aria-hidden="true"></div>
      <p class="camMsg" role="status">Đang mở camera… Nếu trình duyệt hỏi, hãy bấm „Cho phép“.</p></div>
      <p class="camTip">Đặt tờ giấy trên mặt bàn, chụp <b>thẳng từ trên xuống</b>, đủ sáng, cả tờ nằm trong khung.</p>
      <div class="camBtns"><button type="button" class="btn" id="camCancel">Huỷ</button><button type="button" class="btn primary camShot" id="camShot" disabled>Chụp</button><button type="button" class="btn" id="camSwitch" hidden>Đổi camera</button></div>
      <button type="button" class="camAlt" id="camNative">Dùng ứng dụng camera của máy / chọn ảnh có sẵn</button></div>`;
    document.body.appendChild(box);
    cam = { box, back: document.activeElement, facing: 'environment', onKey: (e) => { if (e.key === 'Escape') closeCamera(); } };
    document.addEventListener('keydown', cam.onKey);
    box.querySelector('#camCancel').focus();
    await startStream();
  }
  async function startStream() {
    const c = cam; if (!c) return;
    c.stream?.getTracks().forEach((t) => t.stop());
    const video = c.box.querySelector('video'), msg = c.box.querySelector('.camMsg'), shot = c.box.querySelector('#camShot');
    shot.disabled = true; msg.hidden = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: c.facing }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
      if (cam !== c) { stream.getTracks().forEach((t) => t.stop()); return; }
      c.stream = stream; video.srcObject = stream;
      await video.play().catch(() => {});
      msg.hidden = true; shot.disabled = false;
      const n = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'videoinput').length;
      c.box.querySelector('#camSwitch').hidden = n < 2;
    } catch (e) {
      if (cam !== c) return;
      const name = e?.name || '';
      if (name === 'NotFoundError' || name === 'OverconstrainedError') return nativeCam(); // máy không có camera → chọn ảnh
      msg.innerHTML = name === 'NotAllowedError'
        ? '<b>Camera bị chặn.</b> Hãy cho phép dùng camera (biểu tượng ổ khoá / camera cạnh địa chỉ trang), rồi thử lại – hoặc bấm nút dưới để dùng ứng dụng camera của máy.'
        : 'Không mở được camera (có thể ứng dụng khác đang dùng). Hãy bấm nút dưới để dùng ứng dụng camera của máy hoặc chọn ảnh.';
    }
  }
  async function takePhoto() {
    const c = cam; if (!c?.stream) return;
    const video = c.box.querySelector('video'), track = c.stream.getVideoTracks()[0];
    c.box.querySelector('#camShot').disabled = true;
    let blob = null;
    // ImageCapture cho ảnh độ phân giải đầy đủ (Chrome/Android); nếu không có thì lấy khung hình từ video
    try { if (window.ImageCapture && track) blob = await new ImageCapture(track).takePhoto(); } catch { blob = null; }
    if (!blob && video.videoWidth) {
      const cv = document.createElement('canvas'); cv.width = video.videoWidth; cv.height = video.videoHeight;
      cv.getContext('2d').drawImage(video, 0, 0);
      blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
    }
    closeCamera();
    if (blob) runScan(new File([blob], 'anh-chup.jpg', { type: blob.type || 'image/jpeg' }));
    else toast('Không chụp được ảnh – hãy thử lại.', true);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.cam button');
    if (!b) { if (cam && e.target === cam.box) closeCamera(); return; }
    if (b.id === 'camCancel') closeCamera();
    else if (b.id === 'camShot') takePhoto();
    else if (b.id === 'camNative') nativeCam();
    else if (b.id === 'camSwitch' && cam) { cam.facing = cam.facing === 'environment' ? 'user' : 'environment'; startStream(); }
  });

  // Mở lại file dữ liệu (.json) đã lưu
  $('#jsonFile')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const j = JSON.parse(await file.text());
      const d = j && j.app === 'khai-thue-duc' ? j.data : null;
      if (!d || typeof d !== 'object' || typeof d.persons !== 'object') throw new Error('format');
      const b = blank();
      const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
      const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
      S = { ...b, ...d, persons: { A: obj(d.persons.A), B: obj(d.persons.B) }, church: obj(d.church), misc: obj(d.misc), na: obj(d.na),
        kids: arr(d.kids), recips: arr(d.recips), married: !!d.married, agreed: !!d.agreed, sample: false };
      if (!PARAMS[S.year]) S.year = b.year;
      save(); ui.forceResult = false;
      location.hash = '#start'; renderStep(); window.scrollTo(0, 0);
      toast(`Đã mở dữ liệu từ „${file.name}“.`);
    } catch { toast('File này không phải file dữ liệu của „Khai thuế Đức“.', true); }
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-fix], #recheck');
    if (!a) return;
    if (a.id === 'recheck') { e.preventDefault(); ui.forceResult = false; renderStep(); window.scrollTo(0, 0); return; }
    ui.fromCheck = a.dataset.fix;
  });
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.person) { ui.person = t.dataset.person; renderStep(); return; }
    if (t.dataset.add) { e.preventDefault(); S[t.dataset.add].push(t.dataset.add === 'kids' ? { monate: 12 } : { monate: 12, faktor: 0.5 }); S.sample = false; save(); renderStep(); return; }
    if (t.dataset.del) { e.preventDefault(); const [k, i] = t.dataset.del.split('.'); S[k].splice(+i, 1); save(); renderStep(); return; }
    if (t.dataset.na) { S.na = { ...(S.na || {}), [t.dataset.na]: true }; save(); renderStep(); return; }
    if (t.id === 'showres') { ui.forceResult = true; renderStep(); return; }
    if (t.id === 'fresh') { S = blank(); save(); location.hash = '#start'; renderStep(); return; }
    if (t.id === 'reset') {
      if (t.dataset.armed) { S = blank(); save(); location.hash = '#start'; renderStep(); }
      else { t.dataset.armed = '1'; t.textContent = 'Bấm lần nữa để xác nhận xoá'; }
      return;
    }
    if (t.id === 'example') { S = example(); save(); renderStep(); return; }
    const btn = t.closest('button');
    if (btn?.id === 'copy') { flash(await copyText(summaryText()) ? 'Đã sao chép – dán vào nơi bạn muốn.' : 'Trình duyệt không cho phép sao chép. Hãy dùng „Tải file tóm tắt“.', false); return; }
    if (btn?.id === 'saveTxt') {
      const res = await saveFile('\ufeff' + summaryText(), `khai-thue-${S.year}-tom-tat-${ymd()}.txt`, 'text/plain;charset=utf-8', isPhone());
      if (res !== 'aborted') flash(res === 'shared' ? 'Đã mở bảng chia sẻ – chọn „Lưu vào Tệp“, Zalo hoặc email.' : 'Đã tải file về (thư mục Tải về / Downloads).');
      return;
    }
    if (btn?.id === 'printPdf') { window.print(); return; }
    if (btn?.id === 'saveJson' || btn?.id === 'saveJson2') {
      const data = JSON.stringify({ app: 'khai-thue-duc', version: 1, saved: new Date().toISOString(), data: S }, null, 2);
      const res = await saveFile(data, `khai-thue-${S.year}-du-lieu-${ymd()}.json`, 'application/json', isPhone());
      if (res !== 'aborted') flash('Đã lưu file dữ liệu. Giữ file này cẩn thận – trong đó có số liệu thuế của bạn.');
      return;
    }
    if (btn?.id === 'openJson' || btn?.id === 'openJson2') { $('#jsonFile').click(); return; }
  });

  const route = () => {
    const h = location.hash.slice(1);
    if (h && !STEPS.some((s) => s.id === h)) { document.getElementById(h)?.scrollIntoView({ block: 'start' }); return; }
    if (STEPS.some((s) => s.id === h)) ui.step = h;
    renderStep();
    if (h) $('#form').scrollIntoView({ block: 'start' });
  };
  window.addEventListener('hashchange', route);
  route();
}
