// Android uygulamasının web içeriğini hazırlar: public/ + çekirdek paketi (mobile/core.mjs) + PDF görüntüleyici + ders verisi.
// Çıktı mobile/android/app/src/main/assets altına yazılır (git'e girmez). Sonra: cd mobile/android && gradlew assembleGithubRelease (Play için bundlePlayRelease)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { TELEFON } from '../mobile/metinler.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'mobile/android/app/src/main/assets');
const WWW = path.join(ASSETS, 'www');
const SHIM = path.join(ROOT, 'mobile/shim');
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, fs.readFileSync(from)); };
const copyDir = (from, to) => { for (const f of fs.readdirSync(from, { withFileTypes: true })) (f.isDirectory() ? copyDir : copy)(path.join(from, f.name), path.join(to, f.name)); };

fs.rmSync(ASSETS, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });

// server/ içindeki platforma bağlı dosyalar Android karşılıklarıyla değişir
const swap = { name: 'android-karsiliklari', setup(b) {
  b.onResolve({ filter: /\.\/(browser|pdf|vault|credentials|update)\.mjs$/ }, a =>
    (a.importer.includes(`${path.sep}server${path.sep}`) ? { path: path.join(SHIM, path.basename(a.path)) } : undefined));
} };
await esbuild.build({
  entryPoints: [path.join(ROOT, 'mobile/core.mjs')], outfile: path.join(WWW, 'core.js'), bundle: true, format: 'iife', platform: 'browser',
  target: 'chrome100', minify: true, legalComments: 'none', inject: [path.join(SHIM, 'env.mjs')], plugins: [swap],
  define: { 'import.meta.url': '"file:///app/server/core.mjs"' },
  alias: { 'node:fs/promises': path.join(SHIM, 'fs.mjs'), 'node:fs': path.join(SHIM, 'fs.mjs'), 'node:crypto': path.join(SHIM, 'crypto.mjs'),
    'node:path': 'path-browserify', 'node:url': path.join(SHIM, 'misc.mjs'), 'node:zlib': path.join(SHIM, 'misc.mjs'), 'node:child_process': path.join(SHIM, 'misc.mjs') },
});

// Arayüz: aynı dosyalar; telefona özgü davranışı app.js window.Native'den anlar
copyDir(path.join(ROOT, 'public'), WWW);
// Telefondaki ad "ETÜ Cep'te" (1.12.0; önce "ETÜ Cep"). Ada ek gelmez ("ETÜ Cep'te'yi" olmaz): arayüzde ekli kullanım
// (ETÜ Ortam'ın, ETÜ Ortam'da …) varsa derleme durur, cümle eksiz yazılmalı.
// JS dosyalarında kesme işareti \u0027 kaçışıyla yazılır: ad tek tırnaklı bir dizgede de olabilir ('ETÜ Ortam'),
// düz "'" dizgeyi kapatır ve bütün app.js çalışmaz (1.12.0 ve 1.12.1'de telefonda beyaz ekran). HTML'de düz yazılır.
const rename = (s, js = true) => {
  const ekli = s.match(/ETÜ Ortam\\?'[a-zçğıöşü]+/);
  if (ekli) throw new Error(`Ekli ad telefonda çevrilemez: "${ekli[0]}" (cümleyi eksiz yaz)`);
  return s.replaceAll('ETÜ Ortam', js ? 'ETÜ Cep\\u0027te' : "ETÜ Cep'te");
};
// Satır sonları eşitlenir: Windows'ta (GitHub'ın Windows makinesi dahil) dosyalar CRLF gelebilir, metinler.mjs ise LF'li çok satırlı metin içerir
let app = fs.readFileSync(path.join(WWW, 'app.js'), 'utf8').replace(/\r\n/g, '\n');
for (const [from, to] of TELEFON.map(([f, t]) => [f.replace(/\r\n/g, '\n'), t.replace(/\r\n/g, '\n')])) {
  if (!app.includes(from)) throw new Error('Metin app.js\'te yok: ' + from.slice(0, 70));
  app = app.replaceAll(from, to);
}
// Metin ve ad değişimi sözdizimini bozduysa derleme burada durur (yazılacak son hâl denetlenir)
for (const [f, s] of [['app.js', rename(app)], ['pdfview.js', rename(fs.readFileSync(path.join(WWW, 'pdfview.js'), 'utf8'))]]) {
  await esbuild.transform(s, { loader: 'js', format: 'esm' }).catch(e => { throw new Error(`${f} telefonda bozuldu: ${e.message}`); });
  fs.writeFileSync(path.join(WWW, f), s);
}
fs.appendFileSync(path.join(WWW, 'style.css'), '\n[data-shutdown], .srv-state { display: none !important; }\n');
// Telefonda WebView'in köprüsü (Native) dosyalara erişebildiği için e-posta ve ders içeriğindeki HTML'e karşı sıkı içerik ilkesi uygulanır:
// yalnızca uygulamanın kendi dosyalarındaki betikler çalışır, satır içi betik ve olay öznitelikleri çalışmaz.
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src https: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-src https:; object-src 'none'; base-uri 'none'; form-action 'none'";
let index = rename(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8'), false);
const theme = index.match(/<script>\s*([\s\S]*?)<\/script>/);
if (!theme) throw new Error('index.html tema betiği bulunamadı');
fs.writeFileSync(path.join(WWW, 'tema.js'), theme[1]);
index = index.replace(theme[0], `<meta http-equiv="Content-Security-Policy" content="${CSP}">\n  <script src="tema.js"></script>`)
  .replace('<script src="app.js" type="module">', '<script src="core.js"></script>\n  <script src="app.js" type="module">');
fs.writeFileSync(path.join(WWW, 'index.html'), index);
fs.writeFileSync(path.join(WWW, 'arka-plan.html'), '<!doctype html><meta charset="utf-8"><script>window.__ARKA_PLAN = true; window.onerror = () => Native.backgroundDone();</script><script src="core.js"></script>\n');

// PDF görüntüleyici, ders verisi ve ders arşivi dizini
const PDFJS = path.join(ROOT, 'node_modules/pdfjs-dist');
for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) copy(path.join(PDFJS, 'legacy/build', f), path.join(WWW, 'vendor/pdfjs/legacy/build', f));
for (const d of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) if (fs.existsSync(path.join(PDFJS, d))) copyDir(path.join(PDFJS, d), path.join(WWW, 'vendor/pdfjs', d));
for (const f of ['ders-programi.json', 'arsiv.json', 'dersler.json', 'veri-surum.json']) copy(path.join(ROOT, 'data', f), path.join(ASSETS, 'app/data', f));

console.log('Android web içeriği hazır:', path.relative(ROOT, ASSETS), `(core.js ${(fs.statSync(path.join(WWW, 'core.js')).size / 1024).toFixed(0)} KB)`);
