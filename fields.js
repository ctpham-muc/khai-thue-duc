// Định nghĩa các bước và từng ô nhập, kèm gợi ý chi tiết.
// l = nhãn tiếng Việt, de = thuật ngữ Đức, hint = tìm ở đâu, help = giải thích, ex = ví dụ, elster = điền vào đâu trong ELSTER
// line = số dòng trên Lohnsteuerbescheinigung (để minh hoạ)

export const LSTB = [
  ['3', 'Bruttoarbeitslohn einschl. Sachbezüge'],
  ['4', 'Einbehaltene Lohnsteuer von 3.'],
  ['5', 'Einbehaltener Solidaritätszuschlag von 3.'],
  ['6', 'Einbehaltene Kirchensteuer des Arbeitnehmers von 3.'],
  ['15', 'Kurzarbeitergeld, Zuschuss zum Mutterschaftsgeld …'],
  ['17', 'Steuerfreie Arbeitgeberleistungen für Fahrten zwischen Wohnung und erster Tätigkeitsstätte'],
  ['22a', 'Arbeitgeberanteil zur gesetzlichen Rentenversicherung'],
  ['23a', 'Arbeitnehmeranteil zur gesetzlichen Rentenversicherung'],
  ['25', 'Arbeitnehmerbeiträge zur gesetzlichen Krankenversicherung'],
  ['26', 'Arbeitnehmerbeiträge zur sozialen Pflegeversicherung'],
  ['27', 'Arbeitnehmerbeiträge zur Arbeitslosenversicherung'],
];

const LST = 'Anlage N – thường đã được chủ lao động truyền lên. Trong ELSTER chọn „Belegabruf“ để tự điền, rồi đối chiếu với tờ giấy.';

export const STEPS = [
  {
    id: 'start', title: 'Thông tin chung', de: 'Hauptvordruck ESt 1 A',
    intro: 'Cho biết năm khai thuế và hoàn cảnh gia đình. Các bước sau sẽ tự điều chỉnh theo câu trả lời của bạn.',
    docs: ['Steuer-ID (mã số thuế 11 chữ số) – trên thư của Bundeszentralamt für Steuern hoặc trên phiếu lương', 'Steuernummer (nếu đã từng khai thuế) – trên Steuerbescheid năm trước'],
  },
  {
    id: 'lohn', title: 'Lương & thuế đã khấu trừ', de: 'Anlage N', person: true,
    intro: 'Mọi số liệu nằm trên Lohnsteuerbescheinigung – tờ giấy chủ lao động gửi vào khoảng tháng 1–2 năm sau (hoặc trên phiếu lương tháng 12). Nếu có nhiều chủ lao động trong năm, cộng các tờ lại.',
    docs: ['Lohnsteuerbescheinigung của mỗi chủ lao động', 'Giấy báo Kurzarbeitergeld/Krankengeld nếu có'],
    fields: [
      { id: 'z3', req: 1, l: 'Tổng lương cả năm', de: 'Bruttoarbeitslohn', line: '3', hint: 'Lohnsteuerbescheinigung, dòng 3.', help: 'Tổng lương trước thuế, gồm cả thưởng, tiền Giáng sinh, tiền nghỉ phép. Không gồm phần lương Minijob đã được chủ đóng thuế khoán (pauschal).', ex: '42.350,00', elster: LST },
      { id: 'z4', req: 1, l: 'Thuế thu nhập đã bị trừ', de: 'Lohnsteuer', line: '4', hint: 'Dòng 4.', help: 'Số thuế chủ đã trừ vào lương mỗi tháng. Đây là con số quyết định bạn được hoàn bao nhiêu: thuế thực tế thấp hơn số này → được hoàn.', ex: '5.910,00', elster: LST },
      { id: 'z5', l: 'Thuế đoàn kết đã bị trừ', de: 'Solidaritätszuschlag', line: '5', hint: 'Dòng 5 – thường là 0 với thu nhập dưới ~73.000 €/năm.', help: 'Từ 2021 phần lớn người lao động không còn phải đóng Soli.', ex: '0', elster: LST },
      { id: 'z6', l: 'Thuế nhà thờ đã bị trừ', de: 'Kirchensteuer', line: '6', hint: 'Dòng 6 – chỉ có nếu bạn đăng ký là thành viên nhà thờ.', help: 'Phật tử hoặc không theo đạo thường không đóng thuế này. Nếu bị trừ nhầm, hãy liên hệ Bürgeramt.', ex: '0', elster: LST },
      { id: 'z22', req: 1, l: 'Hưu trí – phần chủ đóng', de: 'Arbeitgeberanteil RV', line: '22a', hint: 'Dòng 22a.', help: 'Dùng để tính giới hạn trừ bảo hiểm hưu trí. Gần bằng số ở dòng 23a.', ex: '3.938,55', elster: 'Anlage Vorsorgeaufwand – thường tự điền qua Belegabruf.' },
      { id: 'z23', req: 1, l: 'Hưu trí – phần bạn đóng', de: 'Arbeitnehmeranteil RV', line: '23a', hint: 'Dòng 23a.', help: 'Khoản này được trừ toàn bộ khỏi thu nhập chịu thuế (từ 2023).', ex: '3.938,55', elster: 'Anlage Vorsorgeaufwand.' },
      { id: 'z25', req: 1, l: 'Bảo hiểm y tế bạn đóng', de: 'Krankenversicherung AN', line: '25', hint: 'Dòng 25.', help: 'Phần cơ bản được trừ hết. Chương trình tự trừ 4% (phần dành cho Krankengeld) theo luật.', ex: '3.473,00', elster: 'Anlage Vorsorgeaufwand.' },
      { id: 'z26', req: 1, l: 'Bảo hiểm chăm sóc bạn đóng', de: 'Pflegeversicherung AN', line: '26', hint: 'Dòng 26.', help: 'Được trừ toàn bộ.', ex: '762,00', elster: 'Anlage Vorsorgeaufwand.' },
      { id: 'z27', req: 1, l: 'Bảo hiểm thất nghiệp bạn đóng', de: 'Arbeitslosenversicherung AN', line: '27', hint: 'Dòng 27.', help: 'Chỉ được trừ nếu còn dư trong giới hạn 1.900 € – thường đã hết vì bảo hiểm y tế. Vẫn nên điền.', ex: '550,00', elster: 'Anlage Vorsorgeaufwand.' },
      { id: 'z15', l: 'Kurzarbeitergeld & trợ cấp tương tự', de: 'Lohnersatzleistungen', line: '15', hint: 'Dòng 15 – thường để trống.', help: 'Không bị đánh thuế nhưng làm tăng thuế suất cho phần thu nhập còn lại (Progressionsvorbehalt). Vì vậy đôi khi phải nộp thêm.', ex: '0', elster: 'Anlage N, mục Lohn-/Entgeltersatzleistungen.' },
      { id: 'z17', l: 'Tiền vé tàu/xe chủ trả, miễn thuế', de: 'steuerfreie Fahrtkostenzuschüsse', line: '17', hint: 'Dòng 17 – ví dụ Deutschlandticket do công ty trả.', help: 'Khoản này bị trừ ra khỏi tiền đi làm (Entfernungspauschale) bạn khai ở bước sau.', ex: '0', elster: 'Anlage N – Werbungskosten, cùng mục đi làm.' },
    ],
  },
  {
    id: 'wk', optional: 1, ask: 'Bạn có đi làm tới nơi làm việc cố định, làm việc ở nhà (Homeoffice) hoặc tự trả chi phí cho công việc (dụng cụ, khoá học, công đoàn…) không?', title: 'Chi phí đi làm & nghề nghiệp', de: 'Werbungskosten', person: true,
    intro: 'Mọi người tự động được trừ 1.230 €/năm. Chỉ khi tổng chi phí thật cao hơn thì phần khai này mới làm tăng tiền hoàn. Chương trình tự chọn mức có lợi hơn.',
    docs: ['Lịch làm việc / số ngày đi làm (ước lượng hợp lý là được)', 'Hoá đơn laptop, điện thoại, quần áo bảo hộ, sách chuyên môn', 'Hoá đơn khoá học tiếng Đức B1/B2 nếu phục vụ công việc'],
    fields: [
      { id: 'tage', pair: 'km', pairL: 'khoảng cách', l: 'Số ngày đi làm tại nơi làm việc', de: 'Arbeitstage an der ersten Tätigkeitsstätte', unit: 'ngày', hint: 'Thường 200–230 ngày nếu làm 5 ngày/tuần. Trừ nghỉ phép, ốm, ngày làm ở nhà. Để trống nếu bạn không khai tiền đi làm – khi đó vẫn được trừ mức chung 1.230 €.', help: 'Mỗi ngày chỉ tính khoảng cách một chiều. Với người làm toàn thời gian 5 ngày/tuần, Sở thuế thường chấp nhận khoảng 220–230 ngày mà không đòi chứng minh. Nếu điền số ngày thì phải điền cả khoảng cách.', ex: '215', elster: 'Anlage N – Werbungskosten – „Wege zwischen Wohnung und erster Tätigkeitsstätte“.' },
      { id: 'km', pair: 'tage', pairL: 'số ngày đi làm', l: 'Khoảng cách nhà → nơi làm (một chiều)', de: 'Entfernung', unit: 'km', hint: 'Đường bộ ngắn nhất, làm tròn xuống số km nguyên. Có thể xem trên Google Maps. Để trống nếu không khai tiền đi làm; nếu điền thì phải điền cả số ngày.', help: 'Không phụ thuộc phương tiện (xe đạp, tàu, ô tô đều được). 2025: 0,30 €/km cho 20 km đầu, 0,38 € từ km 21. Từ 2026: 0,38 € từ km đầu tiên. Không đi ô tô thì tối đa 4.500 €/năm.', ex: '18', elster: 'Anlage N – cùng mục trên.' },
      { id: 'homeTage', l: 'Số ngày làm ở nhà', de: 'Homeoffice-Tage', unit: 'ngày', hint: 'Ngày làm việc chủ yếu ở nhà. Không trùng với ngày đã tính đi làm.', help: '6 €/ngày, tối đa 210 ngày = 1.260 €/năm. Không cần phòng làm việc riêng.', ex: '40', elster: 'Anlage N – „Tagespauschale für Tätigkeit in der häuslichen Wohnung“.' },
      { id: 'arbeitsmittel', l: 'Dụng cụ lao động', de: 'Arbeitsmittel', unit: '€', hint: 'Laptop, điện thoại (phần dùng cho công việc), dao kéo làm nail, đồng phục, giày bảo hộ…', help: 'Đồ dưới 800 € (không VAT) trừ hết trong năm mua. Laptop/phần mềm có thể trừ hết ngay. Dùng cả việc riêng thì thường tính 50%.', ex: '450', elster: 'Anlage N – Werbungskosten – „Arbeitsmittel“.' },
      { id: 'fortbildung', l: 'Học thêm, khoá học, sách chuyên môn', de: 'Fortbildungskosten', unit: '€', hint: 'Học phí, thi chứng chỉ, khoá tiếng Đức liên quan công việc, tiền đi lại tới lớp.', help: 'Khoá tiếng Đức chỉ được trừ khi cần cho công việc hiện tại hoặc tương lai cụ thể. Integrationskurs thường không được.', ex: '300', elster: 'Anlage N – „Fortbildungskosten“.' },
      { id: 'gewerkschaft', l: 'Phí công đoàn / hiệp hội nghề', de: 'Gewerkschaftsbeiträge', unit: '€', hint: 'Ví dụ ver.di, IG Metall, NGG.', ex: '240', elster: 'Anlage N – „Beiträge zu Berufsverbänden“.' },
      { id: 'konto', t: 'check', l: 'Tính phí tài khoản ngân hàng 16 €', de: 'Kontoführungsgebühren', hint: 'Sở thuế thường chấp nhận 16 €/năm không cần chứng minh.', elster: 'Anlage N – „Weitere Werbungskosten“.' },
      { id: 'umzug', l: 'Chi phí chuyển nhà vì công việc', de: 'Umzugskosten', unit: '€', hint: 'Chỉ khi chuyển vì đổi việc hoặc rút ngắn đường đi làm ≥ 1 giờ/ngày.', ex: '0', elster: 'Anlage N – „Weitere Werbungskosten“.' },
      { id: 'sonstigeWk', l: 'Chi phí nghề nghiệp khác', de: 'Sonstige Werbungskosten', unit: '€', hint: 'Phí xin việc (ảnh, in ấn), phí luật sư lao động, tiền dịch thuật bằng cấp…', help: 'Dịch thuật và công nhận bằng (Anerkennung) để làm việc ở Đức là khoản người Việt hay bỏ sót.', ex: '120', elster: 'Anlage N – „Weitere Werbungskosten“.' },
    ],
  },
  {
    id: 'vorsorge', optional: 1, ask: 'Bạn có tự mua bảo hiểm (y tế tư nhân, trách nhiệm, tai nạn…), đóng hưu trí Rürup hoặc quyên góp từ thiện không?', title: 'Bảo hiểm & quyên góp', de: 'Vorsorgeaufwand / Sonderausgaben', person: true,
    intro: 'Bảo hiểm bắt buộc qua lương đã lấy từ bước trước. Ở đây bổ sung các bảo hiểm tự mua và khoản quyên góp.',
    docs: ['Giấy xác nhận đóng phí bảo hiểm (Beitragsbescheinigung) – gửi đầu năm', 'Biên nhận quyên góp (Zuwendungsbestätigung); dưới 300 € chỉ cần sao kê ngân hàng'],
    fields: [
      { id: 'privKV', l: 'Bảo hiểm y tế tư nhân (phần cơ bản)', de: 'Basis-Kranken-/Pflegeversicherung privat', unit: '€', hint: 'Chỉ khi bạn có PKV. Người có bảo hiểm công (AOK, TK…) để trống.', help: 'Lấy phần „Basisabsicherung“ trên giấy của hãng bảo hiểm, trừ phần chủ lao động hỗ trợ.', ex: '0', elster: 'Anlage Vorsorgeaufwand – mục private KV.' },
      { id: 'versicherungen', l: 'Bảo hiểm khác', de: 'Haftpflicht-, Unfall-, Risikolebensversicherung', unit: '€', hint: 'Bảo hiểm trách nhiệm (Haftpflicht), tai nạn, nhân thọ rủi ro, bảo hiểm xe (phần Haftpflicht).', help: 'Không gồm bảo hiểm nhà cửa (Hausrat) hay pháp lý cá nhân. Hiếm khi làm thay đổi kết quả vì giới hạn 1.900 €, nhưng vẫn nên khai.', ex: '95', elster: 'Anlage Vorsorgeaufwand – „Weitere sonstige Vorsorgeaufwendungen“.' },
    ],
    shared: [
      { id: 'ruerup', l: 'Hưu trí tự nguyện Rürup', de: 'Basisrente', unit: '€', hint: 'Chỉ khi có hợp đồng Rürup. Riester khai riêng ở Anlage AV (chưa hỗ trợ).', ex: '0', elster: 'Anlage Vorsorgeaufwand – „Beiträge zu Basisrentenverträgen“.' },
      { id: 'spenden', l: 'Quyên góp, từ thiện', de: 'Spenden', unit: '€', hint: 'Chỉ cho tổ chức được công nhận là công ích (gemeinnützig) ở Đức/EU, ví dụ Hội Chữ thập đỏ, hoặc chùa/hội người Việt có giấy công nhận gemeinnützig. Chỉ đăng ký e.V. thôi thì chưa đủ.', help: 'Tiền gửi trực tiếp cho người nghèo ở Việt Nam KHÔNG được trừ. Tối đa 20% tổng thu nhập.', ex: '150', elster: 'Anlage Sonderausgaben – „Zuwendungen“.' },
    ],
  },
  {
    id: 'kinder', optional: 1, ask: 'Bạn có con được nhận Kindergeld trong năm không?', title: 'Con cái', de: 'Anlage Kind',
    intro: 'Mỗi con một Anlage Kind. Sở thuế tự so sánh tiền con (Kindergeld) với khoản miễn thuế cho con (Kinderfreibetrag) và chọn cái có lợi hơn cho bạn.',
    docs: ['Steuer-ID của con', 'Giấy báo Kindergeld của Familienkasse', 'Hoá đơn Kita/Tagesmutter/Hort (chuyển khoản, không tiền mặt)'],
  },
  {
    id: 'unterhalt', optional: 1, ask: 'Bạn có gửi tiền chu cấp cho cha mẹ, ông bà hoặc con ở Việt Nam không?', title: 'Gửi tiền về Việt Nam', de: 'Anlage Unterhalt',
    intro: 'Tiền chu cấp cho cha mẹ, ông bà hoặc người thân có nghĩa vụ nuôi dưỡng ở Việt Nam có thể được trừ thuế (§33a EStG). Đây là khoản người Việt hay bỏ sót, nhưng Sở thuế yêu cầu chứng từ chặt chẽ.',
    docs: ['Unterhaltserklärung song ngữ Đức–Việt (tải trên trang BMF), do chính quyền xã/phường tại Việt Nam xác nhận', 'Chứng từ chuyển khoản (ngân hàng, Western Union…) – tiền mặt mang tay rất khó được chấp nhận', 'Bản dịch giấy tờ chứng minh quan hệ (giấy khai sinh)'],
  },
  {
    id: 'haushalt', optional: 1, ask: 'Bạn có chi phí bệnh tật tự trả, dịch vụ hộ gia đình (dọn dẹp, Hausmeister…), thuê thợ sửa chữa hoặc người giúp việc Minijob không?', title: 'Bệnh tật & dịch vụ gia đình', de: 'Außergewöhnliche Belastungen / §35a',
    intro: 'Chi phí bệnh tật chỉ có lợi khi vượt phần tự chịu. Dịch vụ hộ gia đình và tiền công thợ được giảm trực tiếp 20% vào tiền thuế. Nhiều khoản nằm sẵn trong bảng chi phí phụ nhà thuê (Nebenkostenabrechnung).',
    docs: ['Hoá đơn thuốc, kính, nha khoa (phần tự trả), đơn bác sĩ', 'Nebenkostenabrechnung của chủ nhà (mục Hausmeister, Treppenreinigung, Gartenpflege, Schornsteinfeger)', 'Hoá đơn thợ, chỉ phần tiền công (Arbeitskosten), thanh toán chuyển khoản'],
    shared: [
      { id: 'krankheit', l: 'Chi phí bệnh tật tự trả', de: 'Krankheitskosten', unit: '€', hint: 'Phần bảo hiểm KHÔNG trả: răng, kính, thuốc theo đơn, phí phụ thu (Zuzahlung), tiền đi lại khám bệnh.', help: 'Chỉ phần vượt „zumutbare Belastung“ (1–7% thu nhập tuỳ hoàn cảnh) mới được trừ. Phần kết quả sẽ hiện con số này.', ex: '1.200', elster: 'Anlage Außergewöhnliche Belastungen – „Krankheitskosten“.' },
      { id: 'haushalt', l: 'Dịch vụ hộ gia đình', de: 'Haushaltsnahe Dienstleistungen', unit: '€', hint: 'Lau dọn (Treppenreinigung), Hausmeister, làm vườn, dọn tuyết, chăm sóc người già tại nhà.', help: 'Giảm 20%, tối đa 4.000 €/năm tiền thuế. Phải chuyển khoản, không trả tiền mặt.', ex: '280', elster: 'Anlage Haushaltsnahe Aufwendungen.' },
      { id: 'handwerker', l: 'Tiền công thợ sửa chữa', de: 'Handwerkerleistungen', unit: '€', hint: 'Chỉ phần tiền công + đi lại của thợ, không tính vật liệu. Ví dụ: sơn tường, sửa ống nước, kiểm tra ống khói.', help: 'Giảm 20%, tối đa 1.200 €/năm.', ex: '350', elster: 'Anlage Haushaltsnahe Aufwendungen.' },
      { id: 'minijob', l: 'Thuê người giúp việc Minijob tại nhà', de: 'Minijob im Haushalt', unit: '€', hint: 'Người giúp việc đăng ký qua Haushaltsscheck của Minijob-Zentrale.', help: 'Giảm 20%, tối đa 510 €/năm tiền thuế.', ex: '0', elster: 'Anlage Haushaltsnahe Aufwendungen.' },
    ],
  },
  {
    id: 'andere', optional: 1, ask: 'Bạn có nhận ALG I, Elterngeld, có kinh doanh, cho thuê nhà hoặc đã tạm nộp thuế trước không?', title: 'Thu nhập khác', de: 'Anlage G, EÜR, V, KAP',
    intro: 'Phần này chỉ ước lượng thô. Người kinh doanh (tiệm nail, nhà hàng, Imbiss) nên làm EÜR với Steuerberater vì còn Gewerbesteuer và Umsatzsteuer.',
    docs: ['Bescheid về Arbeitslosengeld I / Elterngeld', 'Bảng thu – chi (EÜR) của cơ sở kinh doanh', 'Bảng thu – chi cho thuê nhà'],
    shared: [
      { id: 'alg', l: 'Trợ cấp thất nghiệp ALG I', de: 'Arbeitslosengeld', unit: '€', hint: 'Tổng năm trên giấy của Agentur für Arbeit. Bürgergeld KHÔNG khai.', help: 'Miễn thuế nhưng làm tăng thuế suất (Progressionsvorbehalt) → có thể phải nộp thêm. Nếu nhận > 410 € bắt buộc khai thuế.', ex: '0', elster: 'Anlage N – mục Lohn-/Entgeltersatzleistungen.' },
      { id: 'elterngeld', l: 'Tiền nuôi con nhỏ Elterngeld', de: 'Elterngeld', unit: '€', hint: 'Tổng tiền thực nhận trong năm (theo giấy của Elterngeldstelle).', help: 'Như ALG I: miễn thuế nhưng có Progressionsvorbehalt.', ex: '0', elster: 'Anlage N – mục Lohn-/Entgeltersatzleistungen.' },
      { id: 'gewerbe', l: 'Lợi nhuận kinh doanh', de: 'Gewinn aus Gewerbebetrieb', unit: '€', hint: 'Doanh thu trừ chi phí (theo EÜR). Có thể âm nếu lỗ.', help: 'Gewerbesteuer được trừ một phần vào thuế thu nhập (§35 EStG), chưa được tính ở đây.', ex: '0', elster: 'Anlage G + Anlage EÜR.' },
      { id: 'vermietung', l: 'Lãi/lỗ cho thuê nhà ở Đức', de: 'Einkünfte aus Vermietung', unit: '€', hint: 'Tiền thuê trừ lãi vay, khấu hao, chi phí. Nhà ở Việt Nam: xem ghi chú dưới.', help: 'Thu nhập cho thuê bất động sản tại Việt Nam bị đánh thuế ở Việt Nam theo Hiệp định tránh đánh thuế hai lần (DBA), nhưng vẫn phải khai ở Đức để tính thuế suất.', ex: '0', elster: 'Anlage V (Đức) / Anlage AUS (nước ngoài).' },
      { id: 'vorauszahlung', l: 'Thuế đã tạm nộp trước', de: 'Einkommensteuer-Vorauszahlungen', unit: '€', hint: 'Chỉ khi Sở thuế đã yêu cầu tạm nộp theo quý (thường với người kinh doanh).', ex: '0', elster: 'Không cần điền – Sở thuế tự tính.' },
    ],
  },
  { id: 'ergebnis', title: 'Kết quả & cách điền ELSTER', de: 'Ergebnis' },
];

export const LAENDER = [
  ['BW', 'Baden-Württemberg'], ['BY', 'Bayern'], ['BE', 'Berlin'], ['BB', 'Brandenburg'], ['HB', 'Bremen'], ['HH', 'Hamburg'],
  ['HE', 'Hessen'], ['MV', 'Mecklenburg-Vorpommern'], ['NI', 'Niedersachsen'], ['NW', 'Nordrhein-Westfalen'], ['RP', 'Rheinland-Pfalz'],
  ['SL', 'Saarland'], ['SN', 'Sachsen'], ['ST', 'Sachsen-Anhalt'], ['SH', 'Schleswig-Holstein'], ['TH', 'Thüringen'],
];
