#!/bin/sh
# Lädt die Bibliotheken für „Đọc Lohnsteuerbescheinigung“ (PDF + Kamera/OCR) neu aus npm.
# Alles läuft lokal im Browser – es werden keine Daten an Server geschickt.
#   pdf.js (Apache-2.0)        – Text aus PDF lesen / PDF-Seiten als Bild rendern
#   tesseract.js (Apache-2.0)  – Texterkennung (OCR) für Fotos und gescannte PDFs
#   deu.traineddata (Apache-2.0, tessdata_best int) – deutsches Sprachmodell
set -e
cd "$(dirname "$0")"
TMP=$(mktemp -d)
(cd "$TMP" && npm init -y >/dev/null && npm i --no-audit --no-fund pdfjs-dist@5 tesseract.js@7 @tesseract.js-data/deu >/dev/null)
M="$TMP/node_modules"
rm -rf pdfjs tesseract && mkdir -p pdfjs tesseract/lang
cp "$M/pdfjs-dist/legacy/build/pdf.min.mjs" "$M/pdfjs-dist/legacy/build/pdf.worker.min.mjs" "$M/pdfjs-dist/LICENSE" pdfjs/
cp "$M/tesseract.js/dist/tesseract.min.js" "$M/tesseract.js/dist/worker.min.js" "$M/tesseract.js/LICENSE.md" tesseract/
cp "$M/tesseract.js-core/tesseract-core-simd-lstm.wasm.js" "$M/tesseract.js-core/tesseract-core-lstm.wasm.js" tesseract/
cp "$M/@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz" tesseract/lang/
for p in pdfjs-dist tesseract.js tesseract.js-core @tesseract.js-data/deu; do
  printf '%s %s\n' "$p" "$(node -p "require('$M/$p/package.json').version")"
done > VERSIONS.txt
rm -rf "$TMP"
cat VERSIONS.txt
