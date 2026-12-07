# Khai thuế Đức – công cụ tham khảo cho người Việt

**▶ Dùng ngay trên điện thoại / máy tính:** https://ctpham-muc.github.io/khai-thue-duc/  
(Mở bằng Safari/Chrome → „Thêm vào màn hình chính“ để cài như ứng dụng; chạy cả khi không có mạng.)


Ứng dụng web tĩnh (HTML + JavaScript, không cần build) giúp ước tính Einkommensteuererklärung bằng tiếng Việt.
Dữ liệu chỉ lưu trong trình duyệt (localStorage), không gửi đi đâu.

> ⚠️ Chỉ để tham khảo. Không phải tư vấn thuế, không chịu trách nhiệm pháp lý (StBerG). Trường hợp phức tạp hãy hỏi Steuerberater / Lohnsteuerhilfeverein.

## Chạy / Ausführen
```bash
python3 -m http.server 8000   # mở http://localhost:8000
npm run build                 # tạo dist/khai-thue-duc.html (1 file, bấm đúp để mở)
npm test                      # 77 test công thức + đọc Lohnsteuerbescheinigung (Node ≥ 20, không cần cài gói)
npm run test:e2e              # 34 test giao diện trong trình duyệt, gồm đọc PDF và ảnh chụp (cần Playwright)
npm run test:all              # cả hai
```

## Đọc Lohnsteuerbescheinigung từ PDF hoặc ảnh chụp
Ở bước **Lương & thuế đã khấu trừ** có hai nút: **„Chọn file PDF / ảnh“** và **„Chụp ảnh bằng camera“**.
- **PDF có chữ** (từ chủ lao động, DATEV, ELSTER…): đọc trực tiếp bằng pdf.js – nhanh và chính xác.
- **Nút „Chụp ảnh bằng camera“** mở camera trực tiếp trong trang (có khung ngắm, chọn camera trước/sau) – trên cả máy tính lẫn điện thoại. Nếu trình duyệt chặn camera (ví dụ trong Zalo/Facebook), có nút chuyển sang ứng dụng camera của máy hoặc chọn ảnh có sẵn.
- **Ảnh chụp / PDF scan**: nhận dạng chữ (OCR) bằng tesseract.js với bộ chữ tiếng Đức. Ảnh được tự làm thẳng (chụp nghiêng), san phẳng bóng tối, rồi đọc tới 3 lần với cách xử lý khác nhau và „bỏ phiếu“ từng số.
- Chương trình nhận ra các dòng 3, 4, 5, 6, 15, 17, 22a, 23a, 25, 26, 27 (theo số dòng **và** từ khoá, chịu được lỗi OCR), bỏ qua các dòng dễ nhầm (7, 11–14, 18, 24…).
- Số không chắc chắn (mất dấu phẩy, các lần đọc khác nhau, tỉ lệ so với lương bất thường) được **đánh dấu ⚠**. Người dùng xem bảng kiểm tra, sửa, chọn dòng rồi mới bấm „Điền vào các ô“. Có thể **cộng thêm** tờ của chủ lao động thứ hai.
- **Không gửi dữ liệu đi đâu**: mọi xử lý chạy trong trình duyệt. Thư viện nằm trong `vendor/` (cập nhật bằng `vendor/update.sh`), chỉ tải khi dùng lần đầu (~9 MB) và được service worker lưu riêng để chạy offline.
- File đơn `dist/khai-thue-duc.html` (mở bằng bấm đúp) không có tính năng này – sẽ hiện đường link tới bản online.

## Kiểm tra công thức / Formelprüfung (Stand 12/2026)
| Thông số | Giá trị | Trạng thái |
|---|---|---|
| §32a Tarif 2025 / 2026 | Hệ số trong `engine.js` | ✅ khớp luật; 40.000 € → 7.320 € (2025), 7.209 € (2026); Splitting 40.000 € → 3.278 € (2025) |
| Entfernungspauschale | 2025: 0,30/0,38 €; 2026: 0,38 € từ km 1 | ✅ Steueränderungsgesetz 2025 (BT 04.12.2025, BR 19.12.2025) |
| Soli-Freigrenze 2026 | 20.350 € / 40.700 € | ✅ |
| Kinderfreibetrag / Kindergeld 2026 | 6.828 € + BEA 2.928 € / 259 € | ✅ |
| Höchstbetrag Altersvorsorge | 29.344 € (2025), 30.826 € (2026) | ✅ |
| Opfergrenze | 1 %/500 €, max. 50 %, −5 Punkte je Ehegatte/Kind, **max. −25 Punkte** | ✅ đã sửa (trước thiếu giới hạn 25) |
| Ländergruppe Vietnam | mặc định nhóm 3 (50 %), người dùng chọn được | ⚠️ chưa xác minh được – kiểm tra BMF-Schreiben „Ländergruppeneinteilung“ (18.12.2023, 02.12.2025) |

## Cấu trúc
| File | Nội dung |
|---|---|
| `engine.js` | Engine tính thuế thuần: §32a biểu thuế 2025/2026, Splitting, Werbungskosten, Vorsorge, Sonderausgaben, §33/§33a (Unterhalt + Opfergrenze), Kinderfreibetrag vs Kindergeld, §35a, Progressionsvorbehalt, Soli, KiSt |
| `scan.js` | Đọc Lohnsteuerbescheinigung: phân tích chữ (hàm thuần, có test), đọc PDF (pdf.js), xử lý ảnh + OCR (tesseract.js) |
| `vendor/` | pdf.js, tesseract.js, bộ chữ tiếng Đức (Apache-2.0) – xem `vendor/VERSIONS.txt` |
| `fields.js` | Các bước và từng ô nhập: nhãn Việt + thuật ngữ Đức, "Tìm ở đâu", giải thích, ví dụ, nơi điền trong ELSTER |
| `app.js` | Giao diện: điều hướng các bước, kết quả trực tiếp, bản đồ điền ELSTER |
| `tests/` | Test với `node:test` |

## Thêm năm thuế mới
Thêm một mục `PARAMS[2027]` trong `engine.js` (biểu thuế §32a, Grundfreibetrag, Kinderfreibetrag, Kindergeld, Soli-Freigrenze, Pendlerpauschale, Höchstbetrag Altersvorsorge) theo nguồn BMF, rồi thêm test.

## Các đơn giản hoá đã biết
- Opfergrenze ước lượng từ lương ròng; không tính Basis-KV của người nhận chu cấp.
- Günstigerprüfung Kindergeld tính gộp cho tất cả con, không tính riêng từng con.
- Chưa hỗ trợ: Riester (Anlage AV), Gewerbesteuer-Anrechnung §35, doppelte Haushaltsführung, Dienstreisen, Rente (Anlage R), thu nhập nước ngoài chi tiết (Anlage AUS), khai riêng vợ chồng.
- Thông số 2025/2026 cần đối chiếu lại với BMF trước khi dùng.

## Bản cho điện thoại (PWA)

`npm run build` tạo thêm thư mục `dist/web/`: một ứng dụng web cài được lên điện thoại, chạy cả khi không có mạng.

1. Đưa thư mục `dist/web/` lên một trang web có **https** (ví dụ GitHub Pages, Netlify Drop – kéo thả thư mục là xong).
2. Mở địa chỉ đó trên điện thoại:
   - **iPhone (Safari):** nút Chia sẻ → „Thêm vào MH chính“.
   - **Android (Chrome):** menu ⋮ → „Cài đặt ứng dụng“ / „Thêm vào màn hình chính“.
3. Biểu tượng „Khai thuế Đức“ xuất hiện trên màn hình chính, mở như một ứng dụng thường. Dữ liệu chỉ lưu trên máy.

Icon được tạo từ `pwa/icon.svg` bằng `node pwa/icons.mjs`.

## Phông chữ

Phông **Be Vietnam Pro** (SIL Open Font License 1.1, xem `fonts/OFL.txt`) được nhúng vào `dist/khai-thue-duc.html` và bản PWA khi chạy `npm run build`, nên chương trình hiển thị đúng phông cả khi không có Internet. File nguồn `index.html` vẫn tải phông từ Google Fonts.
