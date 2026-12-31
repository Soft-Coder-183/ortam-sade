// Paylaşılabilir Windows paketi: dist/OrtamSade-<sürüm>-win-x64.zip
// İçinde Node.js (runtime/node.exe, bu betiği çalıştıran Node'un kopyası), uygulama dosyaları, gerekli bağımlılıklar,
// tek pencereli masaüstü uygulaması OrtamSade.exe (masaustu/, .NET Framework 4.8 + WebView2; derlemek için .NET SDK gerekir) ve
// yedek başlatıcı "Ortam Sade.cmd" vardır. Kurulum gerekmez; kişisel veri (.cache, .profile) pakete girmez.
// Kullanım: npm run paketle   (önce npm install)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const NAME = 'OrtamSade';
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, NAME);
const ZIP = path.join(DIST, `${NAME}-${version}-win-x64.zip`);

if (process.platform !== 'win32') throw new Error('Paket Windows için; betiği Windows\'ta çalıştırın.');
fs.rmSync(OUT, { recursive: true, force: true });
fs.rmSync(ZIP, { force: true });
fs.mkdirSync(OUT, { recursive: true });

// fs.cpSync, Node 24'te Türkçe karakterli yollarda Windows'ta çöküyor; bu yüzden basit özyinelemeli kopya.
function copyTree(src, dst, filter) {
  if (filter && !filter(src)) return;
  if (fs.statSync(src).isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const name of fs.readdirSync(src)) copyTree(path.join(src, name), path.join(dst, name), filter);
  } else fs.copyFileSync(src, dst);
}
const copy = (from, to = from, filter) => copyTree(path.join(ROOT, from), path.join(OUT, to), filter);
// ders-katki.json ve ders-bekleyen.json veri setini üretirken kullanılır (gönderenlerin rastgele kodları da oradadır); uygulama okumaz, pakete girmez
for (const f of ['server', 'public', 'data', 'package.json', 'LICENSE', 'README.md', 'Ortam Sade.cmd']) copy(f, f, src => !['ders-katki.json', 'ders-bekleyen.json'].includes(path.basename(src)));

// Bağımlılıklar: tarayıcıda kullanılmayan pdf.js parçaları ve pdf.js'in Node'da çizim için istediği isteğe bağlı
// @napi-rs/canvas pakete alınmaz (sunucu pdf.js'i yalnızca tarayıcıya dosya olarak verir).
const PDFJS_KEEP = /^(legacy[\\/]build|cmaps|standard_fonts|wasm|iccs|package\.json|LICENSE)/;
// Yalnızca geliştirmede kullanılan paketler (Android derlemesi için esbuild vb.) Windows paketine girmez
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
const DEV = new Set(Object.entries(lock.packages).filter(([k, v]) => k && v.dev).map(([k]) => k.replace(/^node_modules\//, '')));
copy('node_modules', 'node_modules', src => {
  const rel = path.relative(path.join(ROOT, 'node_modules'), src);
  const top = rel.split(/[\\/]/), name = top[0].startsWith('@') ? top.slice(0, 2).join('/') : top[0];
  if (DEV.has(name)) return false;
  if (/^@napi-rs([\\/]|$)/.test(rel) || /^\.(bin|package-lock\.json)/.test(rel)) return false;
  const pdf = rel.match(/^pdfjs-dist[\\/](.+)$/);
  if (pdf && !PDFJS_KEEP.test(pdf[1]) && !/^legacy$/.test(pdf[1])) return false;
  if (pdf && /\.map$/.test(rel)) return false;
  return true;
});

fs.mkdirSync(path.join(OUT, 'runtime'));
fs.copyFileSync(process.execPath, path.join(OUT, 'runtime', 'node.exe'));
copy('kurulum/node-LICENSE.txt', 'runtime/node-LICENSE.txt');

// Masaüstü penceresi: yalnızca çalışması için gereken dosyalar, uygulama klasörünün köküne (güncelleme her dosyayı tek tek
// yeniden adlandırarak değiştirir; çalışan exe ve DLL'ler yeniden adlandırılabilir, alt klasördekiler taşınamaz).
const EXE_OUT = path.join(DIST, 'masaustu-derleme');
fs.rmSync(EXE_OUT, { recursive: true, force: true });
execFileSync('dotnet', ['publish', path.join(ROOT, 'masaustu', 'OrtamSade.csproj'), '-c', 'Release', '-o', EXE_OUT, '--nologo', '-v', 'q', `-p:Version=${version}`],
  { stdio: 'inherit' });
for (const f of ['OrtamSade.exe', 'OrtamSade.exe.config', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll'])
  fs.copyFileSync(path.join(EXE_OUT, f), path.join(OUT, f));
fs.rmSync(EXE_OUT, { recursive: true, force: true });
// WebView2 SDK DLL'leri BSD-3 lisanslı: ikili dağıtımda lisans metni de pakette olmalı (NuGet önbelleğinden).
{
  const ver = (/Microsoft\.Web\.WebView2" Version="([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'masaustu', 'OrtamSade.csproj'), 'utf8')) || [])[1];
  const nuget = process.env.NUGET_PACKAGES || path.join(process.env.USERPROFILE || process.env.HOME || '', '.nuget', 'packages');
  const lic = path.join(nuget, 'microsoft.web.webview2', ver || '', 'LICENSE.txt');
  if (!ver || !fs.existsSync(lic)) throw new Error('WebView2 lisans dosyası bulunamadı: ' + lic);
  fs.copyFileSync(lic, path.join(OUT, 'WebView2-LICENSE.txt'));
}

// Windows'un kendi tar'ı zip yazabilir (bsdtar).
execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-cf', ZIP, '-C', DIST, NAME], { stdio: 'inherit' });
const mb = n => (n / 1024 / 1024).toFixed(1) + ' MB';
console.log(`Hazır: ${ZIP} (${mb(fs.statSync(ZIP).size)}) · Node ${process.version}`);
