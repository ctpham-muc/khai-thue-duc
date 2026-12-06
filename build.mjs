// Tạo file HTML đơn lẻ (dist/khai-thue-duc.html) chạy được bằng cách bấm đúp,
// và bản web cài được trên điện thoại (dist/web/ – PWA, chạy cả khi không có mạng).
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, cpSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';

const strip = (s) => s.replace(/^import .*?;\n/gm, '').replace(/^export /gm, '');
const js = ['engine.js', 'fields.js', 'scan.js', 'app.js'].map((f) => strip(readFileSync(f, 'utf8'))).join('\n');
// Phông chữ Be Vietnam Pro (SIL OFL 1.1) được nhúng thẳng vào file → chạy offline vẫn đúng phông.
const fontCss = readFileSync('fonts/fontface.css', 'utf8')
  .replace(/, url\(\.\/[^)]+\.woff\) format\('woff'\)/g, '')
  .replace(/url\(\.\/([^)]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync('fonts/' + f).toString('base64')})`);
if (/url\(\.\//.test(fontCss)) throw new Error('Font nicht eingebettet');
const GF = /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\n<link href="https:\/\/fonts\.googleapis\.com[^>]+>/;
let html = readFileSync('index.html', 'utf8');
if (!GF.test(html)) throw new Error('Google-Fonts-Link nicht gefunden');
html = html.replace(GF, `<style>/* Be Vietnam Pro – SIL Open Font License 1.1 – github.com/bettergui/BeVietnamPro */\n${fontCss}</style>`)
  .replace('<script type="module" src="app.js"></script>', () => `<script>\n${js}\n</script>`);
if (html.includes('src="app.js"')) throw new Error('Script-Tag nicht ersetzt');
mkdirSync('dist/web', { recursive: true });
writeFileSync('dist/khai-thue-duc.html', html);
console.log('dist/khai-thue-duc.html', (html.length / 1024).toFixed(0), 'KB');

// PWA
writeFileSync('dist/web/index.html', html);
for (const f of ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) copyFileSync('pwa/' + f, 'dist/web/' + f);
// Thư viện đọc PDF / nhận dạng chữ (tải khi cần, lưu riêng để không phải tải lại mỗi lần cập nhật)
cpSync('vendor', 'dist/web/vendor', { recursive: true, filter: (f) => !/update\.sh$/.test(f) });
const vh = createHash('sha256');
const walk = (d) => readdirSync(d).sort().forEach((f) => { const p = d + '/' + f; if (statSync(p).isDirectory()) walk(p); else vh.update(p).update(readFileSync(p)); });
walk('dist/web/vendor');
const version = createHash('sha256').update(html).digest('hex').slice(0, 10);
writeFileSync('dist/web/sw.js', readFileSync('pwa/sw.js', 'utf8').replace('__VERSION__', version).replace('__VENDOR__', vh.digest('hex').slice(0, 10)));
console.log('dist/web/ (PWA, Version ' + version + ')');
