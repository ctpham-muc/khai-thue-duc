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
npm test                      # 64 test công thức (Node ≥ 20, không cần cài gói)
npm run test:e2e              # 13 test giao diện trong trình duyệt (cần Playwright)
npm run test:all              # cả hai
```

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
