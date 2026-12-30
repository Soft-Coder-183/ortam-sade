// Uygulamayla dağıtılan açık kaynak kütüphanelerin lisans metinleri -> public/lisanslar.txt (Hakkında > Sorumluluk Reddi'nin altında açılır).
// Çalıştır: node scripts/lisanslar.mjs (bağımlılık değişince; test/lisanslar.test.mjs eksik kalanı yakalar)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
// Android çekirdeğine gömülen geliştirme paketleri de dağıtılır (scripts/mobil.mjs)
const GOMULU = ['buffer', 'base64-js', 'ieee754', 'path-browserify', 'scrypt-js'];
const yazar = d => { const a = JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')).author; return (a?.name ?? a ?? '').replace(/\s*<.*>/, ''); };
const ISC = `Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`;
export function paketler() {
  const { packages } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  return Object.entries(packages).map(([k, v]) => ({ ad: k.replace(/^.*node_modules\//, ''), yol: k, ...v }))
    .filter(p => p.yol && (!p.dev || GOMULU.includes(p.ad)) && !p.ad.startsWith('@napi-rs/'));      // canvas pakete girmez (scripts/paketle.mjs)
}
export function metin() {
  const apache = fs.readFileSync(path.join(ROOT, 'node_modules/playwright-core/LICENSE'), 'utf8').trim();
  const bol = [], ekle = (baslik, m) => bol.push(`${'='.repeat(78)}\n${baslik}\n${'='.repeat(78)}\n\n${m.replace(/\r\n/g, '\n').trim()}`);
  for (const p of paketler()) {
    const d = path.join(ROOT, p.yol), f = fs.readdirSync(d).find(x => /^(licen[sc]e|copying)/i.test(x));
    const oku = fs.readdirSync(d).find(x => /^readme/i.test(x));
    const m = f ? fs.readFileSync(path.join(d, f), 'utf8') : (oku && fs.readFileSync(path.join(d, oku), 'utf8').match(/#+\s*licen[sc]e[\s\S]*/i)?.[0]);
    // boolbase paketinde metin yok, yalnızca "ISC" yazıyor: standart ISC metni, yazarının adıyla
    const isc = !m && p.license === 'ISC' ? `Copyright (c) ${yazar(d)}\n\n${ISC}` : '';
    if (!m && !isc) throw new Error(`${p.ad}: lisans metni bulunamadı`);
    ekle(`${p.ad} (${p.license})`, m || isc);
    const n = fs.readdirSync(d).find(x => /^notice/i.test(x));
    if (n) ekle(`${p.ad}: NOTICE`, fs.readFileSync(path.join(d, n), 'utf8'));
  }
  for (const f of fs.readdirSync(path.join(ROOT, 'public/yazi')).filter(x => x.endsWith('-LICENSE.txt'))) ekle(`Yazı tipi: ${f.replace('-LICENSE.txt', '')} (OFL-1.1)`, fs.readFileSync(path.join(ROOT, 'public/yazi', f), 'utf8'));
  ekle('Android: AndroidX (core, work), Kotlin standard library, kotlinx.coroutines, Guava ListenableFuture (Apache-2.0)', 'Copyright The Android Open Source Project, JetBrains s.r.o. and contributors, The Guava Authors.\n\n' + apache);
  return `ETÜ Ortam ve ETÜ Cep’te MIT lisanslıdır (LICENSE). Birlikte dağıtılan açık kaynak yazılımların lisansları aşağıdadır.\nWindows paketindeki Node.js ve WebView2 lisansları uygulama klasöründedir (runtime/node-LICENSE.txt, WebView2-LICENSE.txt).\nPDF görüntüleyicinin yazı tipi ve çözücü lisansları kendi klasöründedir (pdfjs).\n\n${bol.join('\n\n')}\n`;
}
if (process.argv[1] === import.meta.filename) {
  const m = metin();
  fs.writeFileSync(path.join(ROOT, 'public/lisanslar.txt'), m);
  console.log(`public/lisanslar.txt: ${paketler().length} paket, ${(m.length / 1024).toFixed(0)} KB`);
}
