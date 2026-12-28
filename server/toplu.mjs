// Toplu indirme: Piazza kaynak bölümleri (Kaynaklar > bölüm başlığındaki düğmeler) ve Ders Arşivi klasörleri (arsiv.mjs).
//  - zip:    bölümün bütün dosyaları tek zip'te ("BİL 214 - Lecture Notes.zip")
//  - ayıkla: aynı, ama bölümdeki zip dosyaları açılmış hâlde (her zip kendi adında bir klasöre, içindeki klasörlerle)
//  - klasör: dosyalar İndirilenler'de (Ders Arşivi'nde kullanıcının pencereden seçtiği yerde) "BİL 214 - Lecture Notes"
//            klasörüne yazılır, Windows'ta klasör açılır; ayıkla seçilirse zipler orada açılır.
// Piazza dosyaları sırayla, tek tek indirilir (yormamak için); hata freni sınırına takılırsa beklenip yeniden denenir.
// Bağlantı türündeki kaynaklar dosya değildir: adresleri "Bağlantılar.txt"ye yazılır.
import fs from 'node:fs';
import path from 'node:path';
import * as cp from 'node:child_process';        // Android karşılığında yalnızca execFile var (kullanılmaz)
import { zipSync, unzipSync } from 'fflate';
import * as piazza from './piazza.mjs';

const MAX_TOTAL = 1024 ** 3;                       // 1 GB: daha büyüğü belleğe sığmayabilir
const bekle = ms => new Promise(r => setTimeout(r, ms));

// Dosya/klasör adında Windows'un kabul etmediği karakterler ve sondaki nokta/boşluk temizlenir.
const safe = s => String(s || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim().slice(0, 150) || 'dosya';
// Zip içindeki yol: "../", mutlak yol ve sürücü harfi atılır (zip-slip), her parça temizlenir.
const safePath = p => String(p).split(/[\\/]+/).filter(x => x && x !== '.' && x !== '..').map(safe).join('/');
const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/i;

// Aynı adlı ikinci dosya "ad (2).uzantı", ikinci klasör "ad (2)" olur (Windows büyük/küçük harf ayırmaz).
function unique(name, used, klasor = false) {
  const m = klasor ? [, name] : name.match(/^(.*?)(\.[^.\/]{1,8})?$/);
  for (let i = 1; ; i++) {
    const n = i === 1 ? name : `${m[1]} (${i})${m[2] || ''}`;
    if (!used.has(n.toLowerCase())) { used.add(n.toLowerCase()); return n; }
  }
}
// Zip'in içi [yol, veri]. İçinde tek kök klasör varsa ve adı zip'in adıysa atılır: "lab/lab/a.c" değil "lab/a.c".
function zipIci(inner, zipAdi) {
  const l = Object.entries(inner).map(([p, data]) => [safePath(p), data]).filter(x => x[0]);
  const kok = l[0]?.[0].split('/')[0], sade = s => s.replace(/ ?\(\d+\)$/, '').toLocaleLowerCase('tr');
  return kok && sade(kok) === sade(zipAdi) && l.every(x => x[0].startsWith(kok + '/')) ? l.map(([p, data]) => [p.slice(kok.length + 1), data]) : l;
}

async function section(nid, s) {
  const r = await piazza.resources(nid);
  const sec = r.sections[Number(s)];
  if (!sec) throw new Error('Kaynak bölümü bulunamadı');
  return { sec, base: safe(`${await piazza.codeOf(nid)} - ${sec.title}`) };
}

// Hata freni (istemci.mjs) araya girdiyse beklenip yeniden denenir.
export async function freni(fn) {
  for (let tries = 0; ; tries++) {
    try { return await fn(); }
    catch (e) { if (!e.braked || tries >= 6) throw e; await bekle(15_000); }
  }
}

// Ortak toplama: ogeler [{ ad, dizin: 'alt/klasör/', al: async () => ({ name, body }) }] indirilir, her dosya yaz(yol, veri) ile verilir.
// ayikla: .zip dosyaları açılıp içerikleri "<zip adı>/..." altına konur (duz: tek zip klasöre yazılırken; hedef klasör zaten zip'in adını taşır).
async function topla({ ogeler, baglantilar = [], ayikla, duz, paralel = 1, sinir = MAX_TOTAL, iptal = () => false, ilerle = () => {} }, yaz) {
  const used = new Set(), failed = [], sira = [...ogeler];
  let total = 0, count = 0;
  // Klasör adları da tutulur: zip'in klasörü aynı adlı başka klasöre karışmaz, dosya klasörle aynı adı almaz
  const klasorler = yol => { const p = yol.split('/'); for (let i = 1; i < p.length; i++) used.add(p.slice(0, i).join('/').toLowerCase()); };
  for (const o of ogeler) if (o.dizin) klasorler(safePath(o.dizin) + '/');
  const koy = (p, data) => { yaz(p, data); count++; };
  const ekle = boy => { total += boy; if (total > sinir) throw Object.assign(new Error(`İndirilecekler ${Math.round(sinir / 2 ** 20)} MB'tan büyük; dosyaları ya da alt klasörleri ayrı ayrı indir.`), { dur: true }); };
  const isci = async () => {
    while (sira.length) {
      if (iptal()) throw Object.assign(new Error('İndirme durduruldu.'), { dur: true });
      const it = sira.shift(), dizin = it.dizin ? safePath(it.dizin) + '/' : '';
      let f;
      try { f = await freni(it.al); }
      catch (e) { failed.push(`${dizin}${it.ad}: ${e.message}`); ilerle(0); continue; }
      ekle(f.body.length);
      ilerle(f.body.length);
      const name = safe(f.name);
      if (ayikla && /\.zip$/i.test(name)) {
        const zipAdi = name.replace(/\.zip$/i, '');
        let ic = null;
        try { ic = zipIci(unzipSync(new Uint8Array(f.body), { filter: x => { ekle(x.originalSize); return !x.name.endsWith('/') && !JUNK.test(x.name); } }), zipAdi); }
        catch (e) { if (e.dur) throw e; }                   // açılamayan zip olduğu gibi konur
        if (ic?.length) {
          const dir = duz ? '' : unique(dizin + safe(zipAdi), used, true) + '/';
          for (const [p] of ic) klasorler(dir + p);
          for (const [p, data] of ic) koy(unique(dir + p, used), data);
          continue;
        }
      }
      koy(unique(dizin + name, used), new Uint8Array(f.body));
    }
  };
  await Promise.all(Array.from({ length: paralel }, isci));
  const metin = l => new TextEncoder().encode(l.join('\r\n'));
  if (baglantilar.length) koy(unique('Bağlantılar.txt', used), metin(baglantilar));
  if (!count) throw new Error(failed.length ? `Hiçbir dosya indirilemedi. ${failed[0]}` : 'İndirilecek dosya yok.');
  if (failed.length) yaz(unique('İndirilemeyenler.txt', used), metin(failed));
  return { count, failed: failed.length };
}

// Tek zip (sıkıştırmasız: PDF ve zip zaten sıkıştırılmış).
export async function zipe(is) {
  const tree = {};
  await topla({ ...is, duz: false, sinir: globalThis.Native ? 80 * 2 ** 20 : MAX_TOTAL }, (p, data) => { tree[p] = [data, { level: 0 }]; });
  return { body: Buffer.from(zipSync(tree)), name: `${safe(is.ad)}${is.ayikla ? ' (açılmış)' : ''}.zip`, type: 'application/zip' };
}

// Piazza kaynak bölümü
async function piazzaIsi({ nid, s, ayikla }) {
  const { sec, base } = await section(nid, s);
  return { ad: base, ayikla, baglantilar: sec.items.filter(i => i.type === 'link' && i.url).map(i => `${i.name}\r\n${i.url}\r\n`),
    ogeler: sec.items.filter(i => i.type !== 'link').map(i => ({ ad: i.name, al: () => piazza.file({ nid, rid: i.id }) })) };
}
// /api/file/piazza-zip?nid=&s=&ayikla=1
export const zip = async q => zipe(await piazzaIsi(q));

// Windows'ta İndirilenler klasörü (kullanıcı taşımış olabilir: kayıt defterindeki yer, yoksa %USERPROFILE%\Downloads).
function downloadsDir() {
  try {
    const out = cp.execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders',
      '/v', '{374DE290-123F-4565-9164-39C4925E467B}'], { encoding: 'utf8', windowsHide: true });
    const v = (/REG_(?:EXPAND_)?SZ\s+(.+)/.exec(out) || [])[1]?.trim();
    if (v) { const p = v.replace(/%([^%]+)%/g, (_, k) => process.env[k] ?? ''); if (fs.existsSync(p)) return p; }
  } catch {}
  return path.join(process.env.USERPROFILE || process.env.HOME || '.', 'Downloads');
}

// Klasöre yazma: Windows'ta İndirilenler'e doğrudan, telefonda MediaStore ile (Native.saveTo; eski sürümde yok).
export const canSaveFolder = () => (globalThis.Native ? typeof globalThis.Native.saveTo === 'function' : process.platform === 'win32');

// ---------- Windows'ta kayıt yeri ----------
// Yol yalnızca bu pencereden gelir, istemciden yol alınmaz. Girdi ve çıktı base64 taşınır (Türkçe adlar bozulmasın).
// Görünmez ama en üstte duran sahip pencere, seçim penceresini uygulamanın önüne getirir. windowsHide süreçte ilk açılan
// pencereyi gizleyebilir: sahip pencere bu yüzden bir kez kapatılıp yeniden gösterilir.
export const PENCERE = `
$ErrorActionPreference = 'Stop'
try {
  $d = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())) | ConvertFrom-Json
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  [System.Windows.Forms.Application]::EnableVisualStyles()
  $sahip = New-Object System.Windows.Forms.Form
  $sahip.Text = $d.baslik
  $sahip.FormBorderStyle = 'None'
  $sahip.StartPosition = 'CenterScreen'
  $sahip.Size = New-Object System.Drawing.Size(1, 1)
  $sahip.Opacity = 0
  $sahip.ShowInTaskbar = $false
  $sahip.TopMost = $true
  $sahip.Show()
  $sahip.Visible = $false
  $sahip.Visible = $true
  $sahip.Activate()
  $p = New-Object System.Windows.Forms.FolderBrowserDialog
  $p.Description = $d.baslik
  $p.ShowNewFolderButton = $true
  $p.SelectedPath = $d.baslangic
  if ($p.ShowDialog($sahip) -eq [System.Windows.Forms.DialogResult]::OK) {
    [Console]::Out.Write('SEC ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($p.SelectedPath)))
  } else { [Console]::Out.Write('IPTAL') }
  $sahip.Close()
} catch { [Console]::Error.Write($_.Exception.Message); exit 1 }
exit 0`;
// Pencere kapanınca çıktısı döner; indirme durdurulursa ya da 10 dakika yanıt gelmezse pencere kapatılır (vazgeçilmiş sayılır).
const pencereAc = (betik, girdi, iptal) => new Promise((ok, hata) => {
  let kapandi = false, t = null;
  const son = Date.now() + 10 * 60_000;
  const child = cp.execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', betik], { windowsHide: true, encoding: 'utf8' },
    (e, out) => { clearInterval(t); if (kapandi) ok('IPTAL'); else if (e) hata(e); else ok(out); });
  t = setInterval(() => { if (iptal() || Date.now() > son) { kapandi = true; child.kill(); } }, 300);
  child.stdin.on('error', () => {});
  child.stdin.end(girdi);
});

const YER = '.cache/indirme-yeri.json';                    // son seçilen klasör
const klasorMu = p => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const sonYer = () => { try { const { yol } = JSON.parse(fs.readFileSync(YER, 'utf8')); return typeof yol === 'string' && klasorMu(yol) ? yol : null; } catch { return null; } };
// Kayıt yerini sorar: { yol } ya da { vazgecildi: true }; pencere açılamazsa { yol: İndirilenler, uyari }. Telefonda sorulmaz (null).
export async function yerSec({ iptal = () => false, calistir = pencereAc } = {}) {
  if (globalThis.Native) return null;
  const girdi = Buffer.from(JSON.stringify({ baslik: 'Dosyaların ineceği yeri seç. Burada yeni bir klasör açılır.', baslangic: sonYer() ?? downloadsDir() }), 'utf8').toString('base64');
  try {
    const out = String(await calistir(PENCERE, girdi, iptal)).trim();
    if (out === 'IPTAL') return { vazgecildi: true };
    const yol = Buffer.from(/^SEC ([A-Za-z0-9+/=]+)$/.exec(out)?.[1] ?? '', 'base64').toString('utf8');
    if (path.isAbsolute(yol) && klasorMu(yol)) return { yol, secildi: true };
    throw new Error('beklenmeyen yanıt');
  } catch (e) {
    console.error('klasör seçme penceresi', e.message.split('\n')[0]);
    return { yol: downloadsDir(), uyari: 'Klasör seçme penceresi açılamadı, İndirilenler\'e indirildi.' };
  }
}

// Dosyalar yeni bir klasöre yazılır: yer verildiyse (yerSec) orada, yoksa İndirilenler'de; bilgisayarda klasör Gezgin'de açılır.
// Dosyalar indikçe yazılır, bellekte birikmez.
export async function klasore(is) {
  if (!canSaveFolder()) throw new Error('Bu cihazda klasöre indirme yok; zip olarak indir.');
  const base = safe(is.ad), sinir = 3 * MAX_TOTAL;
  if (globalThis.Native) {
    const r = await topla({ ...is, sinir }, (p, data) => {
      const i = p.lastIndexOf('/');
      const hata = globalThis.Native.saveTo(i < 0 ? base : `${base}/${p.slice(0, i)}`, p.slice(i + 1), Buffer.from(data).toString('base64'));
      if (hata) throw Object.assign(new Error(hata), { dur: true });
    });
    return { ok: true, dir: `İndirilenler/${base}`, ...r };
  }
  const root = is.yer?.yol ?? downloadsDir();
  let dir = path.join(root, base);
  for (let i = 2; fs.existsSync(dir); i++) dir = path.join(root, `${base} (${i})`);
  try { fs.mkdirSync(dir, { recursive: true }); }
  catch { throw new Error(`Bu klasöre yazılamıyor: ${root}. Başka bir klasör seç.`); }
  if (is.yer?.secildi) try { fs.mkdirSync(path.dirname(YER), { recursive: true }); fs.writeFileSync(YER, JSON.stringify({ yol: root })); } catch {}
  const r = await topla({ ...is, sinir }, (p, data) => {
    const to = path.join(dir, ...p.split('/'));
    if (!to.startsWith(dir + path.sep)) return;              // safePath'ten sonra olmamalı; yine de klasör dışına yazılmaz
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, data);
  }).catch(e => { try { fs.rmdirSync(dir); } catch {} throw e; });   // hiçbir şey inmediyse boş klasör kalmasın (doluysa silinmez)
  if (process.platform === 'win32') cp.execFile('explorer.exe', [dir], { windowsHide: false }, () => {});
  return { ok: true, dir, ...(is.yer?.uyari ? { uyari: is.yer.uyari } : {}), ...r };
}
// POST /api/piazza-klasor { nid, s, ayikla }
export const folder = async b => klasore(await piazzaIsi(b));
