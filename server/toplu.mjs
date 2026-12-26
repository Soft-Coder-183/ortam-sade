// Toplu indirme: Piazza kaynak bölümleri (Kaynaklar > bölüm başlığındaki düğmeler) ve Ders Arşivi klasörleri (arsiv.mjs).
//  - zip:    bölümün bütün dosyaları tek zip'te ("BİL 214 - Lecture Notes.zip")
//  - ayıkla: aynı, ama bölümdeki zip dosyaları açılmış hâlde (her zip kendi adında bir klasöre, içindeki klasörlerle)
//  - klasör: dosyalar İndirilenler'de "BİL 214 - Lecture Notes" klasörüne yazılır, Windows'ta klasör açılır;
//            ayıkla seçilirse zipler orada açılır.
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

// Aynı adlı ikinci dosya "ad (2).uzantı" olur.
function unique(name, used) {
  if (!used.has(name.toLowerCase())) { used.add(name.toLowerCase()); return name; }
  const m = name.match(/^(.*?)(\.[^.\/]{1,8})?$/);
  for (let i = 2; ; i++) {
    const n = `${m[1]} (${i})${m[2] || ''}`;
    if (!used.has(n.toLowerCase())) { used.add(n.toLowerCase()); return n; }
  }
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
// ayikla: .zip dosyaları açılıp içerikleri "<zip adı>/..." altına konur (duz: tek zip, kendi klasörü açılmaz).
async function topla({ ogeler, baglantilar = [], ayikla, duz, paralel = 1, sinir = MAX_TOTAL, iptal = () => false, ilerle = () => {} }, yaz) {
  const used = new Set(), failed = [], sira = [...ogeler];
  let total = 0, count = 0;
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
        try {
          const inner = unzipSync(new Uint8Array(f.body), { filter: x => { ekle(x.originalSize); return !x.name.endsWith('/') && !JUNK.test(x.name); } });
          const dir = duz ? '' : unique(dizin + name.replace(/\.zip$/i, ''), used) + '/';
          for (const [p, data] of Object.entries(inner)) { const sp = safePath(p); if (sp) koy(unique(dir + sp, used), data); }
          continue;
        } catch (e) { if (e.dur) throw e; }                 // açılamayan zip olduğu gibi konur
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
  await topla({ ...is, sinir: globalThis.Native ? 80 * 2 ** 20 : MAX_TOTAL }, (p, data) => { tree[p] = [data, { level: 0 }]; });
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

// Dosyalar İndirilenler'de yeni klasöre yazılır (bilgisayarda klasör Gezgin'de açılır). Dosyalar indikçe yazılır, bellekte birikmez.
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
  const root = downloadsDir();
  let dir = path.join(root, base);
  for (let i = 2; fs.existsSync(dir); i++) dir = path.join(root, `${base} (${i})`);
  const r = await topla({ ...is, sinir }, (p, data) => {
    const to = path.join(dir, ...p.split('/'));
    if (!to.startsWith(dir + path.sep)) return;              // safePath'ten sonra olmamalı; yine de klasör dışına yazılmaz
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, data);
  });
  if (process.platform === 'win32') cp.execFile('explorer.exe', [dir], { windowsHide: false }, () => {});
  return { ok: true, dir, ...r };
}
// POST /api/piazza-klasor { nid, s, ayikla }
export const folder = async b => klasore(await piazzaIsi(b));
