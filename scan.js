// Đọc Lohnsteuerbescheinigung từ file PDF hoặc ảnh chụp (camera).
// Mọi bước chạy ngay trong trình duyệt: PDF có chữ → đọc chữ bằng pdf.js; ảnh/PDF scan → nhận dạng chữ (OCR) bằng tesseract.js.
// Không có dữ liệu nào được gửi đi. Phần phân tích (parseLStB) là hàm thuần, được test bằng node.

// Các ô trên tờ giấy mà chương trình dùng (id trong S.persons.X)
export const SCAN_FIELDS = ['z3', 'z4', 'z5', 'z6', 'z15', 'z17', 'z22', 'z23', 'z25', 'z26', 'z27'];

// Chuẩn hoá chữ: thường, bỏ dấu umlaut, gộp khoảng trắng; sửa vài lỗi OCR hay gặp
const norm = (s) => String(s).toLowerCase()
  .replace(/[äàáâ]/g, 'a').replace(/[öòóô]/g, 'o').replace(/[üùúû]/g, 'u').replace(/ß/g, 'ss')
  .replace(/[‐-―−]/g, '-').replace(/(\w)-\s+(\w)/g, '$1$2').replace(/\s+/g, ' ').trim();

// Số tiền kiểu Đức ở cuối dòng: 42.350,00 · 42 350,00 · 3938,55 · 42350 00 (cột EUR | Ct)
const AMOUNT = /(-?\d{1,3}(?:[.\s'’]\d{3})+|-?\d+)\s?[,.]\s?(\d{2})(?![\d.,])/g;
const EUR_CT = /(\d{1,3}(?:\.\d{3})+|\d+)\s+(\d{2})\s*(?:€|eur)?\s*$/i;
const toNum = (eur, ct) => Number(eur.replace(/[.\s'’]/g, '') + '.' + ct);

// OCR hay làm mất dấu phẩy: "357120" → 3.571,20 (trên tờ giấy mọi số tiền đều có 2 số lẻ)
const DIGITS = /(?:^|\s)(\d{1,3}(?:\.\d{3})+|\d{3,7})\s*$/;
export function lastAmount(line, ocr = false) {
  const t = String(line).replace(/\s*(€|eur)\s*$/i, '');
  let m, last = null;
  AMOUNT.lastIndex = 0;
  while ((m = AMOUNT.exec(t))) last = { value: toNum(m[1], m[2]), index: m.index, end: m.index + m[0].length };
  // Chỉ nhận số nằm ở cuối dòng (phần sau là chữ thì đó không phải giá trị của dòng này)
  if (last && /[a-z]{3,}/i.test(t.slice(last.end))) last = null;
  if (!last) {
    const e = EUR_CT.exec(t);
    if (e) last = { value: toNum(e[1], e[2]), index: e.index, end: t.length };
  }
  if (!last && ocr) {
    const d = DIGITS.exec(t);
    if (d) {
      const s = d[1].replace(/\./g, '');
      // "38.400" (có dấu chấm nghìn) = euro chẵn; "357120" (chỉ chữ số) = mất dấu phẩy trước 2 số lẻ
      last = { value: d[1].includes('.') ? Number(s) : toNum(s.slice(0, -2) || '0', s.slice(-2)), index: d.index, end: t.length, guess: true };
    }
  }
  return last;
}

// Số dòng in trên tờ giấy, ví dụ "3." "22." "23 a)"; OCR hay bỏ dấu chấm ("25 Arbeitnehmer…") –
// khi đó chỉ nhận số ở đầu dòng hoặc sau một khoảng trống lớn (ranh giới cột)
const lineNo = (raw) => {
  const t = String(raw).toLowerCase();
  const m = /(?:^|\s)(\d{1,2})\s?([a-c])?[.,)]\s*(?=[a-zäöü(])/.exec(t) || /(?:^|\s{2,}|\|\s*)(\d{1,2})()\s+(?=[a-zäöü]{3})/.exec(t);
  return m && +m[1] >= 1 && +m[1] <= 34 ? { n: +m[1], sub: m[2] || '' } : null;
};

const OF9 = /von\s*9|9\.?\s*und\s*10|zu\s*9/;
const BY_NO = { 3: 'z3', 4: 'z4', 5: 'z5', 6: 'z6', 15: 'z15', 17: 'z17', 22: 'z22', 23: 'z23', 25: 'z25', 26: 'z26', 27: 'z27' };

// Từ khoá của một dòng (chịu được lỗi OCR nhỏ: "Arbetnehmer", "Pfiege", "Soldaritat"…).
// Trả về id ô · 'rv' (hưu trí, chưa rõ phần ai) · null (chắc chắn KHÔNG phải ô cần) · undefined (không rõ → xem số dòng)
function classify(t, sect) {
  const nehmer = /nehmer/.test(t), geber = /geber/.test(t);
  if (/versorgungsbezu|in 3\.? enthalten|pflichtige entsch/.test(t)) return null;
  if (/brutto/.test(t)) return 'z3';
  if (/solid|soldar|solar.t|zuschlag/.test(t)) return OF9.test(t) ? null : 'z5';
  if (/kirch|k.rchenst/.test(t)) return /ehegatte|lebenspartner/.test(t) || OF9.test(t) ? null : 'z6';
  if (/lohnst/.test(t) && !/bescheinigung/.test(t)) return OF9.test(t) ? null : 'z4';
  if (/kurzarbeit|mutterschaft|entgeltersatz|lohnersatz|verdienstausfall|aufstockungsbetr/.test(t)) return 'z15';
  if (/pauschal\s*(be|ver)?steuert/.test(t)) return null;
  if (/steuer.?r/.test(t) && /fahrt|entfernung|wohnung/.test(t)) return 'z17';
  if (/arbeitslos|losenvers/.test(t)) return 'z27';
  if (/zusch|privat|berufs|versorgungs/.test(t)) return null;
  if (/pf.{0,2}ege/.test(t)) return nehmer || /sozial/.test(t) ? 'z26' : undefined;
  if (/kranken/.test(t)) return nehmer ? 'z25' : undefined;
  if (/rente|renten/.test(t)) return geber ? 'z22' : nehmer ? 'z23' : sect === 22 ? 'z22' : sect === 23 ? 'z23' : 'rv';
  return undefined;
}
const pick = (t, no, sect) => {
  const k = classify(t, sect);
  if (k !== undefined) return k;
  // Không có từ khoá → dựa vào số dòng in trên giấy (OCR hay đọc sai chữ nhưng đúng số)
  return no && (!no.sub || no.sub === 'a') ? BY_NO[no.n] || null : null;
};

// Phân tích chữ của MỘT tờ Lohnsteuerbescheinigung.
export function parseLStB(text, { ocr = false } = {}) {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const values = {};
  const rv = [], unsure = [];
  let sect = 0, prev = '', year = null;
  for (const raw of lines) {
    const t = norm(raw);
    const y = /lohnsteuerbescheinigung\s*(?:fur\s*(?:das\s*jahr\s*)?)?(20\d\d)\b/.exec(t) || /(?:kalenderjahr|jahr)\s*(20\d\d)\b/.exec(t);
    if (y && !year) year = +y[1];
    const no = lineNo(raw);
    if (no) sect = no.n;
    if (/geberanteil|geberant/.test(t)) sect = 22;
    else if (/nehmeranteil|nehmerant/.test(t)) sect = 23;
    else if (/geberzusch/.test(t)) sect = 24;
    const amt = lastAmount(raw, ocr);
    if (!amt) { prev = t; continue; }
    const label = norm(raw.slice(0, amt.index));
    const ctx = (prev ? prev + ' ' : '') + label;
    // Ngữ cảnh dòng trước chỉ dùng cho dòng nối tiếp (không có số dòng riêng) mà tự nó không đủ rõ
    let id = pick(label, no, sect);
    if (!id && prev && !no) id = pick(ctx, lineNo(prev), sect);
    prev = '';
    if (!id) continue;
    if (id === 'rv') { rv.push(amt); continue; }
    if (values[id] == null) { values[id] = amt.value; if (amt.guess) unsure.push(id); }
  }
  // Hưu trí không ghi rõ phần chủ / phần người lao động: theo thứ tự trên giấy 22a trước 23a
  for (const a of rv) {
    const id = values.z22 == null ? 'z22' : values.z23 == null ? 'z23' : null;
    if (id) { values[id] = a.value; if (a.guess) unsure.push(id); }
  }
  return { values, year, unsure, found: Object.keys(values).length };
}

// Nhiều trang (nhiều tờ): cộng các trang có số liệu
export function mergePages(pages) {
  const values = {};
  let year = null, sheets = 0;
  const unsure = new Set();
  for (const p of pages) {
    if (!p.found) continue;
    sheets++;
    (p.unsure || []).forEach((id) => unsure.add(id));
    year = year || p.year;
    for (const [k, v] of Object.entries(p.values)) values[k] = Math.round(((values[k] || 0) + v) * 100) / 100;
  }
  return { values, year, sheets, unsure: [...unsure], found: Object.keys(values).length };
}

// Kiểm tra hợp lý: các khoản bảo hiểm thường là một tỉ lệ khá cố định của lương (dưới mức trần).
// Số lệch nhiều → nhiều khả năng đọc nhầm (ví dụ "2.691,20" thay vì "691,20") → đánh dấu cần kiểm tra.
export function implausible(v) {
  const out = [];
  const b = v.z3;
  const ratio = (id, lo, hi) => { if (typeof v[id] === 'number' && v[id] > 0) { const r = v[id] / b; if (r < lo || r > hi) out.push(id); } };
  if (typeof b === 'number' && b >= 12000 && b <= 60000) {
    ratio('z22', 0.06, 0.11); ratio('z23', 0.06, 0.11); ratio('z25', 0.06, 0.105); ratio('z26', 0.01, 0.032); ratio('z27', 0.007, 0.016);
  }
  if (typeof b === 'number' && b > 0) {
    if (v.z4 > b * 0.45) out.push('z4');
    for (const id of ['z15', 'z17', 'z22', 'z23', 'z25', 'z26', 'z27']) if (v[id] > b && !out.includes(id)) out.push(id);
  }
  if (v.z5 > 0 && typeof v.z4 === 'number' && v.z5 > v.z4 * 0.06) out.push('z5');
  if (v.z6 > 0 && typeof v.z4 === 'number' && v.z6 > v.z4 * 0.1) out.push('z6');
  return out;
}

// Ghép các mẩu chữ của pdf.js thành dòng theo toạ độ (y), trái → phải
export function itemsToText(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 8;
    let row = rows.find((r) => Math.abs(r.y - y) <= Math.max(2, h * 0.45));
    if (!row) rows.push((row = { y, h, parts: [] }));
    row.parts.push({ x, s: it.str, w: it.width || 0 });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.s.trim()).join(' ')).join('\n');
}

// Ghép các từ OCR (có toạ độ) thành dòng: cột chữ và cột số tiền cùng hàng được nối lại
export function wordsToText(words) {
  const ws = words.filter((w) => w.text && w.text.trim()).map((w) => ({ s: w.text.trim(), x: w.bbox.x0, x1: w.bbox.x1, y: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0 }))
    .sort((a, b) => a.y - b.y);
  const hs = ws.map((w) => w.h).sort((a, b) => a - b);
  const hMed = hs[hs.length >> 1] || 10;
  const rows = [];
  for (const w of ws) {
    let row = null, best = Infinity;
    for (let i = rows.length - 1; i >= 0 && i >= rows.length - 4; i--) { const d = Math.abs(rows[i].y - w.y); if (d < best) { best = d; row = rows[i]; } }
    if (!row || best > hMed * 0.6) rows.push((row = { y: w.y, n: 0, parts: [] }));
    row.parts.push(w); row.y = (row.y * row.n + w.y) / (row.n + 1); row.n++;
  }
  return rows.map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.s).join(' ')).join('\n');
}

// ---------------- Phần chạy trong trình duyệt ----------------
const VENDOR = () => new URL('vendor/', location.href).href;
export const scanSupported = () => /^https?:$/.test(location.protocol);

let pdfjsP = null;
function loadPdfjs() {
  if (!pdfjsP) {
    pdfjsP = import(/* @vite-ignore */ VENDOR() + 'pdfjs/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = VENDOR() + 'pdfjs/pdf.worker.min.mjs';
      return m;
    }).catch((e) => { pdfjsP = null; throw e; });
  }
  return pdfjsP;
}

let tessP = null;
function loadScript(src) {
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => { s.remove(); fail(new Error('load ' + src)); };
    document.head.appendChild(s);
  });
}
// Máy có hỗ trợ WebAssembly SIMD không (chọn bản OCR nhanh hơn)
const simd = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } };
let progressCb = null;
function getOcr() {
  if (!tessP) {
    tessP = (async () => {
      if (!window.Tesseract) await loadScript(VENDOR() + 'tesseract/tesseract.min.js');
      const w = await window.Tesseract.createWorker('deu', 1, {
        workerPath: VENDOR() + 'tesseract/worker.min.js',
        corePath: VENDOR() + `tesseract/tesseract-core-${simd() ? 'simd-' : ''}lstm.wasm.js`,
        langPath: VENDOR() + 'tesseract/lang',
        workerBlobURL: false,
        cacheMethod: 'none',
        logger: (m) => progressCb?.(m),
      });
      await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
      return w;
    })().catch((e) => { tessP = null; throw e; });
  }
  return tessP;
}

// Ảnh → canvas xám, đủ lớn cho OCR (cạnh dài ~2400 px), tăng tương phản
async function imageToCanvas(blob, o = { ...TUNE, ...(typeof window !== 'undefined' && window.__scanTune) }) {
  let src;
  try { src = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch {
    src = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('image')); i.src = URL.createObjectURL(blob); });
  }
  const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
  const k = Math.min(3, o.side / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, 0, 0, c.width, c.height);
  return o.deskew ? deskew(c) : c;
}
// Làm ảnh dễ đọc hơn: xám → san phẳng ánh sáng (bóng, chói) → kéo giãn tương phản
// Thông số xử lý ảnh (có thể đổi khi thử nghiệm qua window.__scanTune)
const TUNE = { side: 2400, flatten: true, deskew: true, psm: 6 };
function enhance(g, w, h, o = TUNE) {
  const d = g.getImageData(0, 0, w, h), p = d.data;
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000;
  // Nền giấy: giá trị sáng nhất trong từng ô 32×32, làm mượt, rồi nội suy → chia từng điểm cho nền
  const B = 32, bw = Math.ceil(w / B), bh = Math.ceil(h / B);
  let bg = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let m = 0;
    for (let y = by * B, ye = Math.min(h, y + B); y < ye; y += 2) for (let x = bx * B, xe = Math.min(w, x + B), o = y * w; x < xe; x += 2) if (gray[o + x] > m) m = gray[o + x];
    bg[by * bw + bx] = Math.max(m, 40);
  }
  for (let pass = 0; pass < 2; pass++) {
    const nb = new Float32Array(bg.length);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      let s = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < bh && xx >= 0 && xx < bw) { s += bg[yy * bw + xx]; n++; } }
      nb[y * bw + x] = s / n;
    }
    bg = nb;
  }
  const hist = new Uint32Array(256);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(bh - 1.001, Math.max(0, y / B - 0.5)), y0 = fy | 0, ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(bw - 1.001, Math.max(0, x / B - 0.5)), x0 = fx | 0, tx = fx - x0;
      const i0 = y0 * bw + x0, i1 = Math.min(i0 + 1, y0 * bw + bw - 1), i2 = Math.min(i0 + bw, bg.length - 1), i3 = Math.min(i2 + 1, bg.length - 1);
      const back = (bg[i0] * (1 - tx) + bg[i1] * tx) * (1 - ty) + (bg[i2] * (1 - tx) + bg[i3] * tx) * ty;
      const v = o.flatten ? Math.min(255, (gray[y * w + x] * 255) / back) | 0 : gray[y * w + x];
      gray[y * w + x] = v; hist[v]++;
    }
  }
  // Kéo giãn tương phản: bỏ 0,5 % tối nhất / 1 % sáng nhất
  const n = w * h; let lo = 0, hi = 255, acc = 0;
  while (lo < 255 && (acc += hist[lo]) < n * 0.005) lo++;
  acc = 0; while (hi > 0 && (acc += hist[hi]) < n * 0.01) hi--;
  const span = Math.max(1, hi - lo);
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) { const v = Math.max(0, Math.min(255, ((gray[j] - lo) * 255) / span)); p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; }
  g.putImageData(d, 0, 0);
}

// Ảnh chụp bị nghiêng: tìm góc làm các dòng chữ "thẳng hàng" nhất (projection profile), rồi xoay lại
export function skewAngle(gray, w, h) {
  let hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  // Ngưỡng Otsu
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue; const wF = gray.length - wB; if (!wF) break;
    sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > best) { best = v; th = t; }
  }
  const xs = [], ys = [];
  const step = Math.max(1, Math.round(Math.sqrt((w * h) / 400000)));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (gray[y * w + x] < th) { xs.push(x); ys.push(y); }
  if (xs.length < 500) return 0;
  const score = (deg) => {
    const a = (deg * Math.PI) / 180, sn = Math.sin(a), cs = Math.cos(a);
    const bins = new Uint32Array(Math.ceil(h + w) * 2 / step + 4);
    const off = w;
    for (let i = 0; i < xs.length; i++) bins[((ys[i] * cs - xs[i] * sn + off) / step) | 0]++;
    let s = 0; for (let i = 0; i < bins.length; i++) s += bins[i] * bins[i];
    return s;
  };
  let bestA = 0, bestS = -1;
  for (let a = -12; a <= 12; a += 0.5) { const s = score(a); if (s > bestS) { bestS = s; bestA = a; } }
  for (let a = bestA - 0.4; a <= bestA + 0.4; a += 0.1) { const s = score(a); if (s > bestS) { bestS = s; bestA = a; } }
  return Math.round(bestA * 10) / 10;
}
function deskew(c) {
  const g = c.getContext('2d', { willReadFrequently: true });
  // Ước lượng trên bản thu nhỏ cho nhanh
  const k = Math.min(1, 1000 / Math.max(c.width, c.height));
  const sw = Math.round(c.width * k), sh = Math.round(c.height * k);
  const t = document.createElement('canvas'); t.width = sw; t.height = sh;
  const tg = t.getContext('2d', { willReadFrequently: true }); tg.drawImage(c, 0, 0, sw, sh);
  enhance(tg, sw, sh, { flatten: true });
  const px = tg.getImageData(0, 0, sw, sh).data, gray = new Uint8Array(sw * sh);
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = px[i];
  const a = skewAngle(gray, sw, sh);
  if (Math.abs(a) < 0.3) return c;
  const r = (a * Math.PI) / 180, W = c.width, H = c.height;
  const nW = Math.ceil(Math.abs(W * Math.cos(r)) + Math.abs(H * Math.sin(r))), nH = Math.ceil(Math.abs(W * Math.sin(r)) + Math.abs(H * Math.cos(r)));
  const o = document.createElement('canvas'); o.width = nW; o.height = nH;
  const og = o.getContext('2d', { willReadFrequently: true });
  og.fillStyle = '#fff'; og.fillRect(0, 0, nW, nH);
  og.translate(nW / 2, nH / 2); og.rotate(-r); og.drawImage(c, -W / 2, -H / 2);
  return o;
}

async function ocr(canvas, onStep, o = TUNE) {
  progressCb = (m) => {
    if (m.status === 'recognizing text') onStep?.('Đang nhận dạng chữ…', m.progress);
    else if (/load|initializ/.test(m.status)) onStep?.('Đang tải bộ nhận dạng chữ (chỉ lần đầu)…', m.progress);
  };
  if (typeof window !== 'undefined' && window.__scanDebug) window.__scanDebug.push(canvas.toDataURL('image/jpeg', 0.8));
  const w = await getOcr();
  await w.setParameters({ tessedit_pageseg_mode: String(o.psm || 3) });
  const { data } = await w.recognize(canvas, {}, { text: true, blocks: !!o.rows });
  if (o.rows && data.blocks) {
    const words = [];
    for (const b of data.blocks) for (const pa of b.paragraphs || []) for (const l of pa.lines || []) for (const wd of l.words || []) words.push(wd);
    return wordsToText(words);
  }
  return data.text || '';
}

// Nhận dạng với vài cách xử lý ảnh khác nhau; dừng sớm khi đã đọc đủ, rồi "bỏ phiếu" từng ô
const PASSES = [{ flatten: true, psm: 6 }, { flatten: false, psm: 6 }, { flatten: true, psm: 11, rows: true }];
async function ocrBest(src, onStep) {
  const tune = typeof window !== 'undefined' && window.__scanTune;
  const passes = tune ? [{ ...TUNE, ...tune }] : PASSES;
  const runs = [];
  for (let i = 0; i < passes.length; i++) {
    const o = passes[i];
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0);
    enhance(g, c.width, c.height, o);
    const label = i ? ` (lần ${i + 1})` : '';
    const text = await ocr(c, (m, p) => onStep?.(m + label, p), o);
    runs.push({ text, res: parseLStB(text, { ocr: true }) });
    if (runs[runs.length - 1].res.found >= SCAN_FIELDS.length - 1) break;
  }
  return { text: runs.map((r) => r.text).join('\n\f\n'), res: voteRuns(runs.map((r) => r.res)) };
}
export function voteRuns(rs) {
  if (rs.length === 1) return rs[0];
  const order = rs.map((r, i) => i).sort((a, b) => rs[b].found - rs[a].found);
  const values = {}, unsure = new Set();
  for (const id of SCAN_FIELDS) {
    const cand = order.map((i) => rs[i]).filter((r) => r.values[id] != null);
    if (!cand.length) continue;
    const count = (v) => cand.filter((r) => r.values[id] === v).length;
    const best = cand.reduce((a, r) => (count(r.values[id]) > count(a.values[id]) ? r : a), cand[0]);
    values[id] = best.values[id];
    // Các lần đọc cho số khác nhau, hoặc số đoán (mất dấu phẩy) → đánh dấu cần kiểm tra
    if (count(values[id]) < cand.length || best.unsure?.includes(id)) unsure.add(id);
  }
  return { values, year: rs.find((r) => r.year)?.year || null, unsure: [...unsure], found: Object.keys(values).length };
}

// Đọc một file (PDF hoặc ảnh). onStep(text, progress0..1)
export async function scanFile(file, onStep) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
  const pages = [];
  let mode = 'text';
  if (isPdf) {
    onStep?.('Đang mở file PDF…', 0);
    const pdfjs = await loadPdfjs();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const n = Math.min(doc.numPages, 12);
    for (let i = 1; i <= n; i++) {
      onStep?.(`Đang đọc trang ${i}/${n}…`, (i - 1) / n);
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      let text = itemsToText(tc.items);
      let res = parseLStB(text);
      // Trang không có chữ (bản scan) → vẽ thành ảnh rồi nhận dạng chữ
      if (!res.found && text.replace(/\s/g, '').length < 200) {
        mode = 'ocr';
        const vp = page.getViewport({ scale: 1 });
        const scale = Math.min(4, 2400 / Math.max(vp.width, vp.height));
        const v = page.getViewport({ scale });
        const c = document.createElement('canvas');
        c.width = Math.round(v.width); c.height = Math.round(v.height);
        const g = c.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: g, canvas: c, viewport: v }).promise;
        ({ text, res } = await ocrBest(deskew(c), (s, p) => onStep?.(`Trang ${i}/${n}: ${s}`, (i - 1 + (p || 0)) / n)));
      }
      pages.push({ ...res, text });
    }
    doc.destroy?.();
  } else {
    mode = 'ocr';
    onStep?.('Đang chuẩn bị ảnh…', 0);
    const { text, res } = await ocrBest(await imageToCanvas(file), onStep);
    pages.push({ ...res, text });
  }
  onStep?.('Xong', 1);
  const m = mergePages(pages);
  m.unsure = [...new Set([...m.unsure, ...implausible(m.values)])];
  return { ...m, mode, pages: pages.length, text: pages.map((p) => p.text).join('\n\f\n') };
}
