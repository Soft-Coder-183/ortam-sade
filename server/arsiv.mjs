// Ders Arşivi: tobbetu.org/arsiv (TOBB ETÜ Bilgisayar Topluluğu'nun herkese açık ders arşivi). Resmî okul sitesi değildir.
// Site bir Google Drive klasörünü listeler; burada da aynı klasör, Drive'ın herkese açık gömülü klasör görünümünden (anahtar ve
// giriş gerekmez) okunur, dosyalar Drive'ın indirme adresinden gelir. Ekranlar ve arama data/arsiv.json'dan (scripts/arsiv.mjs)
// anında gelir, açılan klasör arkadan Drive'dan tazelenir.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { guardedFetch } from './istemci.mjs';
import * as program from './program.mjs';
import { degisince } from './veri.mjs';
import * as toplu from './toplu.mjs';

export const KOK = '15NME6J7DsDarn5DWpTA8OKhwMlUJPdYP';
const DRIVE = 'https://drive.google.com', INDIR = 'https://drive.usercontent.google.com';
const KIMLIK = /^[\w-]{20,60}$/;
const MB = 2 ** 20;
const telefon = () => !!globalThis.Native;
const TEK_SINIR = () => (telefon() ? 60 : 500) * MB;         // daha büyüğü Drive'da açılır (bellek)
export const EN_COK = 400;                                   // tek seferde indirilecek en çok dosya
const EN_COK_KLASOR = 300;

// Gösterilmeyen/aranmayan adlar: ":" (sitenin kendi gizlediği), kaynak kod artıkları, öğrenci numarası içeren adlar (yalnızca dizinde)
const ARTIK = /^(\.git|\.idea|\.vscode|__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)$|\.(class|iml|sample)$/i;
export const gizliAd = ad => ad.startsWith(':') || ARTIK.test(ad) || /\d{8,}/.test(ad);
const gorunur = x => !x.ad.startsWith(':') && !ARTIK.test(x.ad);

// Klasörün içi: [{ id, ad, klasor, tarih }]. Kısayollar (başka klasöre) gösterilmez: sitede de yok.
export async function klasorOku(id, getir = guardedFetch) {
  if (!KIMLIK.test(id || '')) throw new Error('Geçersiz klasör');
  const r = await getir(`${DRIVE}/embeddedfolderview?id=${id}`, { headers: { 'Accept-Language': 'en-US' } });
  if (r.status === 404 || r.status === 403) throw new Error('Bu klasör arşivde artık yok.');
  if (!r.ok) throw new Error(`Google Drive yanıt vermedi (${r.status})`);
  const $ = load(await r.text());
  if (!$('.flip-entries, .flip-entry, #drive-embed, .folder-content').length && !/flip/.test($.html())) throw new Error('Google Drive beklenmedik bir sayfa gönderdi');
  return $('.flip-entry').map((_, e) => {
    const url = $(e).find('a').first().attr('href') || '', m = url.match(/\/(folders|d)\/([\w-]+)/);
    if (!m || $(e).find('.drive-shortcut-icon').length) return null;
    const t = $(e).find('.flip-entry-last-modified').text().trim().match(/^(\d+)\/(\d+)\/(\d+)$/);        // 10/26/25 (saat ise bugün)
    return { id: m[2], ad: $(e).find('.flip-entry-title').text().trim(), klasor: m[1] === 'folders',
      tarih: t ? `20${t[3]}-${t[1].padStart(2, '0')}-${t[2].padStart(2, '0')}` : null };
  }).get().filter(x => x && x.ad);
}

// ---------- dizin ----------
const DOSYA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'arsiv.json');
let dizinMemo = null;
export function dizin() {
  if (dizinMemo) return dizinMemo;
  const d = JSON.parse(fs.readFileSync(DOSYA, 'utf8'));
  const sira = new Map(d.klasorler.map((k, i) => [k[0], i]));
  const dosya = new Array(d.klasorler.length).fill(0), klasor = new Array(d.klasorler.length).fill(0);
  for (const [, ust] of d.dosyalar) dosya[ust]++;
  for (let i = d.klasorler.length - 1; i > 0; i--) { const ust = d.klasorler[i][1]; dosya[ust] += dosya[i]; klasor[ust] += klasor[i] + 1; }   // üst klasör hep önce yazılır
  return dizinMemo = { ...d, sira, dosya, klasor };
}
const ustler = new Map();            // dizinde olmayan yeni klasör -> { ust, ad } (listelerken öğrenilir)
export function yol(id) {
  const d = dizin(), out = [];
  for (let k = id, n = 0; k && k !== KOK && n < 30; n++) {
    const i = d.sira.get(k);
    if (i !== undefined) { out.unshift({ id: k, ad: d.klasorler[i][2] }); k = d.klasorler[d.klasorler[i][1]]?.[0]; }
    else { const u = ustler.get(k); if (!u) return out.length ? out : [{ id, ad: 'Klasör' }]; out.unshift({ id: k, ad: u.ad }); k = u.ust; }
  }
  return out;
}

// "BIL212-013", "BIL264-265L", "BIL420-520" -> ders kodları (BIL212, BIL013…). Ders adları dönem ders programından (data/ders-programi.json).
export const kodlar = ad => { const m = ad.match(/^([A-ZÇĞİÖŞÜ]{3})\s?(\d{3})(?:-(\d{3}))?/); return m ? [m[2], m[3]].filter(Boolean).map(n => m[1] + n) : []; };
const sade = s => s.replace(/\s/g, '').replace(/[ÇĞİÖŞÜ]/g, c => ({ Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U' }[c]));
let adlar = null;
degisince(() => { adlar = null; });
export const dersAdi = ad => { const k = kodlar(ad); if (!k.length) return ''; adlar ??= new Map(program.get().courses.map(c => [sade(c.c), c.n])); return k.map(k => adlar.get(sade(k))).find(Boolean) ?? ''; };

// Ders kodu -> arşiv klasörü (ders sayfasındaki "Ders arşivi" bağlantısı ve "Derslerin" listesi için)
export function dersler() {
  const d = dizin(), out = {};
  d.klasorler.forEach(([id, ust, ad], i) => { if (d.klasorler[ust]?.[1] === 0) for (const k of kodlar(ad)) out[sade(k)] ??= { id, ad, dosya: d.dosya[i] }; });
  return out;
}

// Ekranlar dizinden anında çizilir (her tıklamada Google Drive'ı beklemek arşivi ağırlaştırıyordu). Açılan klasör arkadan Drive'dan
// okunur (canli); okunmuş klasörde artık o liste geçerlidir: yeni dosyalar gelir, silinenler gider.
const okunan = new Map();                                    // klasör -> { t, ic: [{ id, ad, klasor }] }
const TAZE = 10 * 60_000;
const harf = new Intl.Collator('tr', { numeric: true });
const siraAd = (a, b) => harf.compare(a.ad, b.ad);
let cocuklar = null;                                         // dizindeki klasör sırası -> içi (ada göre sıralı)
function ici(id) {
  const c = okunan.get(id);
  if (c) return c.ic;
  const d = dizin(), i = d.sira.get(id);
  if (i === undefined) return null;
  if (!cocuklar) {
    cocuklar = d.klasorler.map(() => []);
    d.klasorler.forEach(([k, ust, ad]) => { if (ust >= 0) cocuklar[ust].push({ id: k, ad, klasor: true }); });
    for (const [f, ust, ad] of d.dosyalar) cocuklar[ust].push({ id: f, ad, klasor: false });
    for (const l of cocuklar) l.sort(siraAd);
  }
  return cocuklar[i];
}
// Klasörün bütün alt ağacı: { id, ad, n: dosya sayısı, m: alt klasör sayısı, k: [alt klasörler], f: [[kimlik, ad]] }; içi bilinmiyorsa k null
function dugum(id, ad, derin = 0) {
  const ic = derin < 20 ? ici(id) : null;
  if (!ic) return { id, ad, n: 0, m: 0, k: null, f: [] };
  const k = ic.filter(x => x.klasor).map(x => dugum(x.id, x.ad, derin + 1)), f = ic.filter(x => !x.klasor).map(x => [x.id, x.ad]);
  return { id, ad, n: k.reduce((t, x) => t + x.n, f.length), m: k.reduce((t, x) => t + x.m + 1, 0), k, f };
}
export async function canli(id) {
  id = id || KOK;
  if (Date.now() - (okunan.get(id)?.t ?? 0) < TAZE) return;
  const ic = (await klasorOku(id)).filter(gorunur).map(({ id, ad, klasor }) => ({ id, ad, klasor })).sort(siraAd);
  for (const x of ic) if (x.klasor && !dizin().sira.has(x.id)) ustler.set(x.id, { ust: id, ad: x.ad });
  okunan.set(id, { t: Date.now(), ic });
}
// Kök ve bölüm: klasör listesi. Ders ve altı: dersin bütün ağacı (agac) ve istenen klasöre giden yol (ac).
export function sayfa(id) {
  id = id || KOK;
  if (!KIMLIK.test(id)) throw new Error('Geçersiz klasör');
  const y = yol(id).map((x, n) => (n === 1 ? { ...x, ders: dersAdi(x.ad) } : x));
  const ortak = { id, kok: id === KOK, yol: y, guncel: dizin().guncel, enCok: EN_COK, enCokKlasor: EN_COK_KLASOR, klasoreYaz: toplu.canSaveFolder() };
  if (id === KOK || (y.length === 1 && dizin().sira.has(id))) {
    const d = dizin(), ic = ici(id), i = d.sira.get(id);
    return { ...ortak, toplam: d.dosya[i], dosyalar: ic.filter(x => !x.klasor).map(x => [x.id, x.ad]),
      klasorler: ic.filter(x => x.klasor).map(({ id, ad }) => ({ id, ad, ders: dersAdi(ad), dosya: d.dosya[d.sira.get(id)] ?? null })) };
  }
  const ders = y[1] ?? y[0];
  return { ...ortak, yol: y.slice(0, 2), agac: dugum(ders.id, ders.ad), ac: y.slice(2).map(x => x.id) };
}

// ---------- dosya ----------
const TURLER = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', zip: 'application/zip' };
const adres = id => `${INDIR}/download?id=${id}&export=download&confirm=t`;
const drive = id => `${DRIVE}/file/d/${id}/view`;
export class Buyuk extends Error { constructor(id, boy) { super(`Dosya büyük (${Math.round(boy / MB)} MB). Google Drive'da aç.`); this.drive = drive(id); } }

export async function dosya(id, { sinir = TEK_SINIR() } = {}) {
  if (!KIMLIK.test(id || '')) throw new Error('Geçersiz dosya');
  const denetle = r => {
    const eki = r.headers.get('content-disposition') || '';
    const boy = Number((r.headers.get('content-range') || '').split('/')[1]) || Number(r.headers.get('content-length')) || 0;
    const sorun = r.status === 404 ? new Error('Bu dosya arşivde artık yok.')
      : !r.ok || !eki ? Object.assign(new Error('Google Drive bu dosyayı şu an indirtmiyor (çok indirilen dosyalarda günlük sınır var). Drive\'da açmayı dene.'), { drive: drive(id) })
      : boy > sinir ? new Buyuk(id, boy) : null;
    if (sorun) { r.body?.cancel?.().catch(() => {}); throw sorun; }
    return eki;
  };
  // Telefonda gövde bütünüyle belleğe alınır, çok büyük dosya uygulamayı kapatır: önce yalnızca boyutu sorulur (1 bayt)
  if (telefon()) denetle(await guardedFetch(adres(id), { headers: { Range: 'bytes=0-0' } }));
  const r = await guardedFetch(adres(id)), eki = denetle(r);
  const kod = /filename\*=UTF-8''([^;]+)/i.exec(eki)?.[1], duz = /filename="((?:[^"\\]|\\.)*)"/i.exec(eki)?.[1] ?? 'dosya';
  let ad = duz;
  try { ad = kod ? decodeURIComponent(kod) : Buffer.from(duz, 'latin1').toString('utf8'); } catch {}
  if (ad.includes('\ufffd')) ad = duz;
  return { body: Buffer.from(await r.arrayBuffer()), name: ad, type: TURLER[ad.split('.').pop().toLowerCase()] ?? 'application/octet-stream' };
}

// ---------- toplu indirme ----------
// Seçilen klasörün (alt klasörleriyle) ya da tek zip'in içindekiler. Klasörler canlı okunur.
async function ogeler(id, iptal, ilerle) {
  const d = dizin(), i = d.sira.get(id);
  if (i !== undefined && d.dosya[i] > EN_COK * 1.2) throw new Error(`Bu klasörde ${d.dosya[i]} dosya var. Tek seferde en çok ${EN_COK} dosya iner; alt klasörlerden birini indir.`);
  if (i !== undefined && d.klasor[i] > EN_COK_KLASOR) throw new Error('Bu klasörde çok fazla alt klasör var; alt klasörlerden birini indir.');
  const bulunan = [];                      // [klasör yolu, öğeler]: klasörler aynı anda okunur, sıra ada göre kurulur
  let tur = [[id, '']], n = 0;
  while (tur.length) {
    const alt = [];
    if ((n += tur.length) > EN_COK_KLASOR * 1.2) throw new Error('Bu klasörde çok fazla alt klasör var; alt klasörlerden birini indir.');
    const sira = [...tur];
    await Promise.all(Array.from({ length: 10 }, async () => {
      while (sira.length) {
        if (iptal()) throw new Error('İndirme durduruldu.');
        const [k, yer] = sira.shift(), ic = (await toplu.freni(() => klasorOku(k))).filter(gorunur);
        for (const x of ic) if (x.klasor) alt.push([x.id, yer + x.ad.replace(/\//g, '_') + '/']);
        bulunan.push([yer, ic.filter(x => !x.klasor)]);
        ilerle(bulunan.length);
      }
    }));
    tur = alt;
  }
  const out = bulunan.sort((x, y) => x[0].localeCompare(y[0], 'tr', { numeric: true })).flatMap(([yer, l]) => l.map(x => ({ ad: x.ad, dizin: yer, al: () => dosya(x.id) })));
  if (out.length > EN_COK * 1.2) throw new Error(`Bu klasörde ${out.length} dosya var. Tek seferde en çok ${EN_COK} dosya iner; alt klasörlerden birini indir.`);
  if (!out.length) throw new Error('Bu klasörde dosya yok.');
  return out;
}
export const is = { calisiyor: false, ad: '', toplam: 0, inen: 0, bayt: 0, klasor: 0, secim: false, iptal: false };
export const durdur = () => { if (is.calisiyor) is.iptal = true; return is; };

// b: { id, dosya: true ise tek zip dosyası, ad, ayikla, klasor: klasöre yaz (Windows'ta yeri önce sorulur, vazgeçilirse
// hiçbir şey indirilmez); değilse zip döner }. yerSec yalnızca testte değişir.
export async function indir(b, { yerSec = toplu.yerSec } = {}) {
  if (!KIMLIK.test(b.id || '')) throw new Error('Geçersiz klasör');
  if (is.calisiyor) throw new Error('Başka bir arşiv indirmesi sürüyor. Bitince yeniden dene.');
  const tek = !!b.dosya;
  const ad = tek ? String(b.ad || 'arşiv').replace(/\.zip$/i, '') : yol(b.id).map(x => x.ad).join(' - ') || 'Ders Arşivi';
  Object.assign(is, { calisiyor: true, ad, toplam: tek ? 1 : 0, inen: 0, bayt: 0, klasor: 0, secim: false, iptal: false });
  try {
    let yer = null;
    if (b.klasor && toplu.canSaveFolder()) {
      is.secim = true;
      try { yer = await yerSec({ iptal: () => is.iptal }); } finally { is.secim = false; }
      if (yer?.vazgecildi) return { ok: false, vazgecildi: true };
    }
    const o = tek ? [{ ad: String(b.ad || 'arşiv.zip'), dizin: '', al: () => dosya(b.id) }] : await ogeler(b.id, () => is.iptal, n => { is.klasor = n; });
    is.toplam = o.length;
    const ayar = { ad, ogeler: o, ayikla: !!b.ayikla || tek, duz: tek, paralel: telefon() ? 4 : 6, iptal: () => is.iptal, ilerle: boy => { is.inen++; is.bayt += boy; } };
    return b.klasor ? await toplu.klasore({ ...ayar, yer }) : await toplu.zipe(ayar);
  } finally { is.calisiyor = false; }
}
