// Ders veri seti: data/dersler.json üretir (`node scripts/dersler.mjs`, ~1 dakika).
// Kaynaklar, hepsi herkese açık: etu.edu.tr bölüm sayfaları (ders müfredatı, ders içerikleri), bölümlerin ders açılma çizelgeleri
// (data/ders-cizelge.json, elle yazılmış, kaynağı içinde), dönem ders programı (data/ders-programi.json; bkz. scripts/program.mjs),
// ders-verisi/tum-dersler.json (yalnızca öbür kaynaklarda olmayan dersler; çoğu lisansüstü) ve Ders Arşivi dizinindeki dönem klasörleri (data/arsiv.json: "BIL334/Sınavlar/25Güz" → ders o dönem açılmış). Öğrenci verisi yoktur.
// Biçim:
//   dersler:   { "BİL 331": { n: ad, k: kredi, a: AKTS, o: önkoşul, i: içerik, l: 1 (lisansüstü), b: [bölümler] (yalnızca ders-verisi'nden gelen derste) } }
//   acildi:    { "BİL 331": { "2026G": [hocalar] } }          dönem anahtarı: öğretim yılının ilk yılı + G/B/Y (2025B = 2025-2026 Bahar)
//   cizelge:   { "BİL 331": { G: 'T', B: 'A', kaynak: 0 } }   A: her yıl, T: tekrar olarak, O: gerek görülürse
//   gecmis:    { "BİL 211": { "2025B": { ort, d: [AA…FF sayıları], n: [öğrenci en az, en çok], s: şube,
//               S: { hoca: { K: harf sistemi (K katalog, D düzenlenmiş katalog, C çan), a: [AA'nın tahmini alt sınırı en az, en çok], y } }, z: [zorluk oyu sayısı, ortalama 1-5], y: [doğrulanmamış alanlar: ort, d, n, s, h:Hoca] } } }   data/ders-katki.json'dan (scripts/katki.mjs)
//   asil:      { "BİL 211": { A: 'B', T: 'G', y: [doğrulanmamış olanlar] } }   kullanıcıların bildirdiği asıl ve tekrar dönemi
//   bolumler:  [{ id, ad, on: ders kodu öneki, fakulte, surumler: [{ ad, donemler: [[yıl, G/B/Y, [[kod, ad, kredi, AKTS]]]], havuz: [{ tip, ad, dersler }] }], kurallar: [] }]
import * as cheerio from 'cheerio';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { surumle } from './veri-surum.mjs';
import { zorlukOzet } from '../server/ders-katki.mjs';

const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const oku = f => JSON.parse(fs.readFileSync(path.join(KOK, 'data', f), 'utf8'));
const BASE = 'https://www.etu.edu.tr';
const YEREL = process.argv[2];                       // deneme: indirilmiş sayfaların klasörü (<bölüm>.m.html, <bölüm>.i.html)
const txt = s => (s ?? '').replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const buyuk = s => s.toLocaleUpperCase('tr');
const duz = s => txt(s).toLocaleLowerCase('tr').replace(/ı/g, 'i');          // "DERS ADI", "Ders Adı" → "ders adi"

async function sayfa(yol, ad) {
  if (YEREL) return cheerio.load(fs.readFileSync(path.join(YEREL, ad), 'utf8'));
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(BASE + yol, { signal: AbortSignal.timeout(40_000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OrtamSade; +https://github.com/Soft-Coder-183/ortam-sade)' } });
      if (!r.ok) throw new Error(`${r.status} ${yol}`);
      return cheerio.load(await r.text());
    } catch (e) { if (i >= 2) throw e; await new Promise(z => setTimeout(z, 2000 * (i + 1))); }
  }
}

// ---------- kodlar ----------
// "BİL113", "BMM305ᴱ", "MAK 302Lᴱ", "*BİL 142", "BİL461" → "BİL 113"…; ders kodu değilse null
const HARF = 'A-ZÇĞİÖŞÜ';
// Türkçe harfsiz yazılmış kodlar (arşiv klasörleri, sitedeki yazım farkları)
const ASCII = { AIT: 'AİT', BIL: 'BİL', FIZ: 'FİZ', IKT: 'İKT', ING: 'İNG', ISL: 'İŞL', TUR: 'TÜR', UGI: 'UGİ', IYD: 'İYD', PSI: 'PSİ', SUI: 'SUİ', MIM: 'MİM', ICT: 'İÇT', IDE: 'İDE', GIT: 'GİT', ISP: 'İSP', KIM: 'KİM' };
const kodRe = new RegExp(`^[*(\\s]*([${HARF}]{2,4})\\s*[-–]?\\s*([A-Z]?\\d{2,3})\\s*([A-Z]{0,2}\\d?)(?=$|[^${HARF}a-zçğıöşü0-9])`);
export function kod(s) {
  const m = kodRe.exec(buyuk(txt(s).replace(/ᴱ|\*+$/g, '')));
  return m ? `${ASCII[m[1]] ?? m[1]} ${m[2]}${m[3]}` : null;
}
// Müfredattaki seçmeli ve ikinci yabancı dil yerleri: "ASD – 1", "BSD3", "Bilim SD", "FSD", "ÜSD-2", "İYD - 1", "DEC 2"
export function yer(s) {
  const t = buyuk(txt(s).replace(/ᴱ|\*/g, '')).replace(/[–—]/g, '-');
  const m = /^(ASD|BSD|FSD|ÜSD|SSD|SD|DEC|İYD|BİLİM SD|BİLSD|MSD|GSD|KSD)\s*-?\s*(\d*)/.exec(t);
  const ad = /^\(?\s*(BÖLÜM|FAKÜLTE|ÜN[İI]VERS[İI]TE|B[İI]L[İI]M|SERBEST) SEÇMEL[İI] DERS[İI]?\)?\s*(\d*)$/.exec(t);     // kod sütunu boş, adı yazılı
  if (ad) return { tip: { B: ad[1][1] === 'Ö' ? 'BSD' : 'BİLİM SD', F: 'FSD', Ü: 'ÜSD', S: 'SSD' }[ad[1][0]], no: +ad[2] || 0 };
  return m ? { tip: m[1] === 'BİLSD' ? 'BİLİM SD' : m[1], no: +m[2] || 0 } : null;
}

const MEVSIM = [[/G[ÜU]Z/, 'G'], [/BAHAR/, 'B'], [/YAZ(?!IL)/, 'Y']];
const mevsimi = s => { const t = buyuk(txt(s)).replace(/^((?:GÜZ|BAHAR|YAZ) DÖNEM[İI]?)\b.*$/, '$1'); if (t.length > 40 || !/DÖNEM|^(GÜZ|BAHAR|YAZ)$/.test(t)) return null; return MEVSIM.find(([r]) => r.test(t))?.[1] ?? null; };
const yili = s => { const m = /^\s*(\d)\s*\.\s*(?:YIL|SINIF)/.exec(buyuk(txt(s))); return m ? +m[1] : null; };
const siraDonem = s => { const m = /^\s*(?:\d\s*\.\s*YIL\s*\/*\s*)?(\d{1,2})\s*\.\s*DÖNEM\s*$/.exec(buyuk(txt(s))); return m ? +m[1] : null; };
const sayi = s => { const m = /(\d+(?:[.,]\d+)?)/.exec(s ?? ''); return m ? parseFloat(m[1].replace(',', '.')) : null; };

// Sayfanın içeriğini sırayla düzleştirir: { t: metin } ve { r: [hücreler] }
function akis($) {
  const out = [];
  const git = el => $(el).contents().each((_, n) => {
    if (n.type === 'text') { const t = txt(n.data); if (t) out.push({ t }); }
    else if (n.name === 'table') {
      $(n).find('tr').each((_, tr) => {
        const h = $(tr).children('td,th').map((_, c) => [txt($(c).text())]).get();
        if (h.some(Boolean)) out.push({ r: h });
      });
      out.push({ son: true });
    } else if (/^(h\d|p|li|strong)$/.test(n.name || '') && !$(n).find('table').length) {
      const t = txt($(n).text());
      if (t) out.push({ t, b: /^h\d$/.test(n.name), html: n });
    } else if (n.type === 'tag' && !/^(script|style)$/.test(n.name)) git(n);
  });
  $('.wysi-icerik').each((_, el) => git(el));
  return out;
}

// ---------- müfredat ----------
const SURUM = /(\d{4})\s*[-–]\s*(\d{4}).*(sonras|önces|itibaren|önce)/i;
const HAVUZ = /SEÇMEL[İI]/;
function havuzTipi(s) {
  const t = buyuk(txt(s));
  if (!HAVUZ.test(t) || t.length > 90 || /KURAL|TANIM|KR[İI]TER|ESAS|BURADAN|[İI]Ç[İI]N |[İI]LG[İI]L[İI]|ALMALIDIR|ZORUNDADIR/.test(t)) return null;
  if (/YAPAY ZEKA ALANI|F[İI]NANS ALANI|ALAN SEÇ|ANAB[İI]L[İI]M DALI SEÇ/.test(t)) return 'ASD';
  if (/B[İI]L[İI]M SEÇ/.test(t)) return 'BİLİM SD';
  if (/FAKÜLTE|FAKÜLTES[İI]/.test(t) && !/BÖLÜM SEÇ/.test(t)) return 'FSD';
  if (/ÜN[İI]VERS[İI]TE SEÇ/.test(t)) return 'ÜSD';
  return 'BSD';
}
const havuzAdi = s => { const t = txt(s).replace(/\*+/g, '').replace(/\s*Seçmeli Ders Listesi.*$/i, '').trim(); return /alanı$/i.test(t) ? t : ''; };

function mufredat($, dersEkle) {
  const surumler = [], kurallar = [];
  let s = null, yil = 0, mev = null, tablo = null, havuz = null, sira = null;
  const yeni = ad => { surumler.push(s = { ad, donemler: [], havuz: [] }); yil = 0; mev = null; havuz = null; };
  for (const x of akis($)) {
    if (x.son) { tablo = null; continue; }
    const metin = x.t ?? (x.r.filter(Boolean).length === 1 ? x.r.find(Boolean) : null);
    if (metin) {
      if (SURUM.test(metin) && metin.length < 170 && /müfredat|başlayan/i.test(metin) && !/kararı|kurallarına göre/i.test(metin)) { yeni(metin); continue; }
      const nd = /^\s*(\d{1,2})\s*\.\s*DÖNEM\s*[-–]\s*(GÜZ|BAHAR|YAZ)/.exec(buyuk(metin));
      if (nd) { yil = Math.ceil(nd[1] / 3); mev = { GÜZ: 'G', BAHAR: 'B', YAZ: 'Y' }[nd[2]]; havuz = null; continue; }
      const y = yili(metin), m = mevsimi(metin), sd = siraDonem(metin), h = havuzTipi(metin);
      if (y) { if (y === 1 && yil > 1) yeni(''); yil = y; mev = null; havuz = null; if (!m && !sd) continue; }
      if (m) { mev = m; havuz = null; continue; }
      if (sd) { sira = sd; mev = `#${sd}`; continue; }                // "3. DÖNEM": mevsim sonra yerleştirilir (Görsel İletişim)
      if (h) { if (!s) yeni(''); mev = null; s.havuz.push(havuz = { tip: h, ad: havuzAdi(metin), dersler: [] }); continue; }
      if (/seçmeli/i.test(metin) && metin.length > 60 && !/^\[/.test(metin)) kurallar.push(metin);
      continue;
    }
    const r = x.r, bas = r.findIndex(c => /^(ders|dersin|kurul|staj)\s*kodu$/.test(duz(c)));
    if (bas >= 0 && /^(kurul|staj)/.test(duz(r[bas]))) {                       // Tıp: sınıf boyunca süren kurul ve stajlar; dönemi ve kredisi yazmaz (mevsim N)
      tablo = { kod: bas, ad: bas + 1, kr: -1, ak: r.findIndex(c => /akts/.test(duz(c))), te: -1 };
      mev = 'N';
      continue;
    }
    const ek = /^\d{1,2}$/.test(r[0]) && /^(\d)\..*yıl$/i.exec(r.at(-1) ?? '');       // Tıp: [sıra, "AİT 201 Atatürk…", AKTS, Z, "1. yıl"]
    if (ek && (kod(r[1]) || yer(r[1]))) {
      const c = kod(r[1]), v = yer(r[1]), ad = c ? txt(r[1]).replace(/^\S+?\s?\d{3}[A-Z]?\s+/, '') : txt(r[1]).replace(/^\S+\s*(-\s*\d\s+)?/, '');
      let d = s?.donemler.find(d => d[0] === +ek[1] && d[1] === 'N');
      if (d) d[2].push([c ?? `${v.tip}${v.no ? ' ' + v.no : ''}`, ad, 0, sayi(r[2]) ?? 0]);
      if (c) dersEkle(c, { n: ad, a: sayi(r[2]) });
      continue;
    }
    if (bas >= 0) {
      const ad = r.findIndex(c => /^(ders|dersin)\s*adi$/.test(duz(c))), kr = r.findIndex(c => /kredi/.test(duz(c)) && !/akts/.test(duz(c))), ak = r.findIndex(c => /akts|ects/.test(duz(c)));
      const te = r.findIndex(c => /^teori/i.test(c)), uy = r.findIndex(c => /^uygulama/i.test(c));
      tablo = { kod: bas, ad, kr: kr >= 0 ? kr : ak > 0 ? ak - 1 : -1, ak, te: kr < 0 && ak < 0 ? te : -1, uy };
      continue;
    }
    if (/önkoşul/i.test(r.join(' '))) { tablo = null; mev = null; havuz = null; continue; }      // önkoşul tablosu ders listesi değildir
    const c = kod(r[0]), v = yer(r[0]) ?? (r[0] ? null : yer(r[1]));
    if (!c && !v) { if (process.env.AYRINTI) console.log('atlandı:', r.join(' | ').slice(0, 120)); continue; }
    const t = tablo ?? { kod: 0, ad: 1, kr: 2, ak: 3, te: -1 };
    const ad = txt(r[t.ad]).replace(/ᴱ|\*+$/g, '').trim();
    let kr = t.te >= 0 ? null : sayi(r[t.kr]);
    const ak = t.ak >= 0 ? sayi(r[t.ak]) : null;
    if (!ad || /toplam/i.test(ad)) continue;
    if (havuz) { if (c) { havuz.dersler.push(c); dersEkle(c, { n: ad, k: kr, a: ak }); } continue; }
    if (!mev) continue;
    if (!s) { const mv = mev, yl = yil; yeni(''); mev = mv; yil = yl; }
    if (!yil) yil = 1;
    let d = s.donemler.find(d => d[0] === yil && d[1] === mev);
    if (!d) s.donemler.push(d = [yil, mev, []]);
    if (d[2].some(z => z[0] === (c ?? `${v.tip}${v.no ? ' ' + v.no : ''}`) && (c || v.no))) continue;       // alanlara ayrılan dönemde aynı ders bir kez
    d[2].push([c ?? `${v.tip}${v.no ? ' ' + v.no : ''}`, ad, kr ?? 0, ak ?? 0]);
    if (c) dersEkle(c, { n: ad, k: kr, a: ak }, true);
  }
  // Mevsimi yazılmamış dönemler (yalnızca Görsel İletişim: 1–8. dönem + ortak eğitim adları): üç dönemli okulda ders ve ortak eğitim dönemleri sıralanır
  for (const v of surumler) if (v.donemler.some(d => d[1][0] === '#')) {             // sayfada sıralı yazılır; numarasız olanlar ortak eğitim
    let i = 0;
    for (const d of v.donemler) { d[0] = Math.floor(i / 3) + 1; d[1] = 'GBY'[i++ % 3]; }
  }
  return { surumler: surumler.filter(v => v.donemler.length || v.havuz.length), kurallar };
}

// ---------- ders içerikleri ----------
function icerikler($, dersEkle) {
  const havuzlar = [], kurallar = [];
  let havuz = null, son = null;
  const metinDersi = new RegExp(`^([${HARF}]{2,4}\\s*\\d{3}[A-Z]?)\\s*[-–|:]\\s*(.+)$`, 's');
  const ekle = (c, b) => { dersEkle(c, b); son = c; if (havuz && !havuz.dersler.includes(c)) havuz.dersler.push(c); };
  for (const x of akis($)) {
    if (x.son) continue;
    const tek = x.t ?? (x.r.filter(Boolean).length === 1 ? x.r.find(Boolean) : null);
    if (tek) {
      const h = havuzTipi(tek);
      if (h) { havuz = { tip: h, ad: havuzAdi(tek), dersler: [] }; havuzlar.push(havuz); son = null; continue; }
      if (/servis dersleri/i.test(tek)) { havuz = null; son = null; continue; }
      if (/zorunlu ders/i.test(tek) && tek.length < 90) { havuz = null; son = null; continue; }
      const m = metinDersi.exec(tek);
      if (m && kod(m[1])) {                                         // "İKT 105 - Ekonomiye Giriş (3 / 6 / TR) içerik…", "GİT 101 | Temel Tasarım I | Önkoşul: - | 4 Kredi – içerik"
        const p = m[2], c = kod(m[1]);
        let b = {};
        const bor = p.split('|').map(txt);
        if (bor.length >= 3) {
          const kk = bor.findIndex(z => /kredi/i.test(z));
          b = { n: bor[0], k: sayi(bor[kk]), o: bor.find(z => /önkoşul/i.test(z)), i: txt((bor[kk] ?? '').replace(/^[\d.,\s]*kredi\s*[–-]?\s*/i, '')) };
        } else {
          const q = /^(.{3,90}?)\s*\(([^)]*\d[^)]*)\)\s*[:.–-]?\s*(.*)$/s.exec(p);
          if (q) { const n = q[2].split(/[-/]/).map(txt); b = /^\d+-\d+-\d+$/.test(q[2].replace(/\s/g, '')) ? { n: q[1], k: sayi(n[2]) } : { n: q[1], k: sayi(n[0]), a: sayi(n[1]) }; b.i = q[3]; }
          else if (p.length < 90) b = { n: p };
          else continue;
        }
        ekle(c, b);
        continue;
      }
      const lm = havuz && x.t && tek.length < 110 && kod(tek);          // "ELE 362 Mikrodenetleyiciler ve Uygulamaları"
      if (lm) { ekle(lm, { n: tek.replace(new RegExp(`^\\W*[${HARF}]{2,4}\\s*\\d{3}[A-Z]?\\s*[-–]?\\s*`), '') }); son = null; continue; }
      if (/seçmeli/i.test(tek) && tek.length > 60 && !son) { kurallar.push(tek); continue; }
      if (son && tek.length > 60) { dersEkle(son, { i: tek }); continue; }
      continue;
    }
    const r = x.r, c = kod(r[0]);
    if (!c) {
      if (/^(bölüm|bilim|fakülte|üniversite) seçmeli/i.test(r[0]) && r.length >= 4) kurallar.push(`${r[0]}: ${r[1]} ders, en az ${r[2]} kredi. ${r[3]}`);
      continue;
    }
    if (r.length >= 2 && r[1]) {
      const kalan = r.slice(2);
      const kh = kalan.find(z => /kredi/i.test(z) && /\d/.test(z)), ah = kalan.find(z => /(akts|ects)/i.test(z) && /\d/.test(z));
      const oh = kalan.find(z => /ön\s*koşul/i.test(z)) ?? kalan.find(z => kod(z));
      const sayilar = kalan.filter(z => /^\d+([.,]\d+)?$/.test(z)).map(sayi);
      const parantez = kalan.map(z => /^\(\d-\d\)\s*(\d)/.exec(z)?.[1]).find(Boolean);
      const k = kh ? sayi(kh) : parantez ? +parantez : sayilar.length >= 3 ? sayilar[2] : sayilar[0] ?? null;    // MAK: teori, uygulama, kredi
      ekle(c, { n: r[1], k, a: ah ? sayi(ah) : sayilar.length === 2 ? sayilar[1] : null, o: oh });
    }
  }
  return { havuzlar: havuzlar.filter(h => h.dersler.length), kurallar };
}

// ---------- toplama ----------
const dersler = {}, zorunlu = new Set();
const temizOn = s => { const t = txt(s).replace(/^ön\s*koşul\s*:?\s*/i, '').replace(/^-$/, ''); return t.length > 1 && t.length < 160 ? t : ''; };
const adDuzelt = s => {
  let t = txt(s).replace(/\s*\((İng|ing|eng)\.?\)\s*$/i, '').replace(/\s*kredi\s*:.*$/i, '').replace(/\s*-\s*Seçmeli$/, '').replace(/\*+$/, '').replace(/[|:]+$/, '').trim();
  if (t === buyuk(t) && t.length > 4) t = t.toLocaleLowerCase('tr').replace(/(^|[\s(/-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('tr')).replace(/\b(Ve|İle|İçin)\b/g, z => z.toLocaleLowerCase('tr'));
  t = t.replace(/\s[IV][ıiv]{0,3}$/u, z => z.toUpperCase());                       // "Iı", "Iv" → "II", "IV"
  return t;
};
function dersEkle(c, b, mufredatta) {
  const d = dersler[c] ??= {};
  if (mufredatta) zorunlu.add(c);
  const n = b.n ? adDuzelt(b.n) : '';
  if (n && !/^\d+$/.test(n) && (!d.n || mufredatta && !d.m)) { d.n = n; if (mufredatta) d.m = 1; }
  if (b.k > 0 && b.k <= 12 && (!d.k || mufredatta)) d.k = b.k;
  if (b.a > 0 && b.a <= 40 && !d.a) d.a = b.a;
  const o = b.o ? temizOn(b.o) : '';
  if (o && !d.o) d.o = o;
  const i = txt(b.i);
  if (i.length > 40 && !d.i) d.i = i.length > 700 ? i.slice(0, 700).replace(/\s\S*$/, '') + '…' : i;
}

const ak = await sayfa('/tr/akademik', '../akademik.html');
const bolumler = [], goruldu = new Set();
ak('li.fakulte-listesi__item').each((_, li) => {
  const fakulte = txt(ak(li).find('.fakulte-listesi__item__block__bilgi__header').first().text());
  ak(li).find('a[href^="/tr/bolum/"]').each((_, a) => {
    const id = /^\/tr\/bolum\/([\w-]+)$/.exec(ak(a).attr('href'))?.[1];
    if (id && !goruldu.has(id)) { goruldu.add(id); bolumler.push({ id, ad: txt(ak(a).text()), fakulte }); }
  });
});
const ON = { 'bilgisayar-muhendisligi': 'BİL', 'biyomedikal-muhendisligi': 'BMM', 'elektrik-elektronik-muhendisligi': 'ELE', 'endustri-muhendisligi': 'END', 'endustriyel-tasarim': 'EÜT',
  'gorsel-iletisim-tasarimi': 'GİT', hukuk: 'HUK', 'ic-mimarlik-ve-cevre-tasarimi': 'İÇT', iktisat: 'İKT', 'ingiliz-dili-ve-edebiyati': 'İDE', isletme: 'İŞL', 'makine-muhendisligi': 'MAK',
  'malzeme-bilimi-ve-nanoteknoloji-muh': 'MBN', matematik: 'MAT', mimarlik: 'MİM', psikoloji: 'PSİ', 'siyaset-bilimi-ve-uluslararasi-iliskiler': 'SUİ', tarih: 'TAR', 'tip-fakultesi': 'TIP',
  'turk-dili-ve-edebiyati': 'TDE', 'uluslararasi-girisimcilik': 'UGİ', 'yapay-zeka-muhendisligi': 'YAP', 'yonetim-bilisim-sistemleri': 'YBS' };

const cizelgeVeri = oku('ders-cizelge.json');
for (let i = 0; i < bolumler.length; i += 3) await Promise.all(bolumler.slice(i, i + 3).map(async b => {
  const [m, ic] = [await sayfa(`/tr/bolum/${b.id}/ders-mufredati`, `${b.id}.m.html`), await sayfa(`/tr/bolum/${b.id}/ders-icerikleri`, `${b.id}.i.html`)];
  b.ham = { m, ic };
}));
for (const b of bolumler) {                          // sıra sabit kalsın diye ayrıştırma indirmeden sonra
  b.on = ON[b.id] ?? '';
  const m = mufredat(b.ham.m, dersEkle), ic = icerikler(b.ham.ic, dersEkle);
  delete b.ham;
  for (const s of m.surumler) for (const h of ic.havuzlar) {
    // İçerik sayfasındaki listeler, müfredat sayfasında aynı türden liste yoksa eklenir; aynı türdekiler birleşir
    if (m.surumler.some(z => z.havuz.some(y => y.tip === h.tip && y !== h && !y.ic)) || h.tip === 'BSD' && s.havuz.some(y => y.tip === 'ASD')) continue;
    const var_ = s.havuz.find(y => y.tip === h.tip && y.ic);
    if (var_) var_.dersler = [...new Set([...var_.dersler, ...h.dersler])];
    else s.havuz.push({ tip: h.tip, ad: h.ad, dersler: [...h.dersler], ic: 1 });
  }
  for (const s of m.surumler) {
    for (const h of cizelgeVeri.havuz[b.id] ?? []) { s.havuz = s.havuz.filter(y => y.tip !== h.tip || y.no && y.no !== h.no); s.havuz.push({ ...h }); }
    const zor = new Set(s.donemler.flatMap(d => d[2].map(c => c[0])));
    for (const h of s.havuz) { delete h.ic; h.dersler = [...new Set(h.dersler)].filter(c => !zor.has(c)); if (!h.ad) delete h.ad; }
    s.havuz = s.havuz.filter(h => h.dersler.length);
  }
  b.surumler = m.surumler.filter(s => s.donemler.length);
  b.kurallar = [...new Set([...m.kurallar, ...ic.kurallar])].filter(k => k.length < 700).slice(0, 12);
}

// ---------- açılma ----------
const acildi = {};
const ac = (c, don, hocalar = []) => { const d = (acildi[c] ??= {}), l = (d[don] ??= []); for (const h of hocalar) if (h && !l.includes(h)) l.push(h); };
// Dönem ders programı: bu dönem kesin açılanlar ve hocaları
const prog = oku('ders-programi.json'), progEk = new Set();        // progEk: yalnızca dönem programından bilinen dersler
const pm = /(\d{4})-\d{4}\s+(Güz|Bahar|Yaz)/.exec(prog.term);
const MK = { Güz: 'G', Bahar: 'B', Yaz: 'Y' };
for (const c of prog.courses) {
  const k = kod(c.c);
  if (!k) { console.log('programda çözülemeyen kod:', c.c); continue; }
  if (!dersler[k]?.n) progEk.add(k);
  dersEkle(k, { n: c.n });
  ac(k, pm[1] + MK[pm[2]], [...new Set(c.s.map(s => txt(s.h)))]);
}
// Ders Arşivi: 25Güz → 2025G, 26Bahar → 2025B, 26Yaz → 2025Y (arşiv takvim yılını yazar). Tek klasörde iki ders (BIL212-013) olabilir: ilk kod sayılır.
const ars = oku('arsiv.json'), KL = ars.klasorler;
const yolu = i => { const y = []; while (i > 0) { y.unshift(KL[i][2]); i = KL[i][1]; } return y; };
for (let i = 1; i < KL.length; i++) {
  const y = yolu(i);
  if (y.length < 3) continue;
  const m = /^([A-Z]{3})(\d{3}[A-Z]?)/.exec(y[1]);
  if (!m) continue;
  const k = `${ASCII[m[1]] ?? m[1]} ${m[2]}`;
  for (const [, yy, d] of y.at(-1).matchAll(/(\d\d)(Güz|Bahar|Yaz)/g)) ac(k, `${2000 + +yy - (d === 'Güz' ? 0 : 1)}${MK[d]}`);
}
for (const [c, l] of Object.entries(cizelgeVeri.acildi)) for (const d of l) ac(c, d);

// İkinci yabancı dil dersleri bütün müfredatlarda 3 kredi, 5 AKTS (İYD 1–4)
for (const [c, d] of Object.entries(dersler)) if (/^(ALM|ARP|CIN|FRA|İSP|ITA|JAP|RUS) 00[1-4]$/.test(c)) { d.k ??= 3; d.a ??= 5; }

// Kullanıcıların gönderdiği bilgiler (scripts/katki.mjs denetleyip ekler):
// { "BİL 211": { "2025B": { h: [hocalar], ort: geçme ortalaması, d: [AA, BA, BB, CB, CC, DC, DD, FF sayıları] } } }
const gecmis = {}, asil = {}, GECMIS = ['ort', 'd', 'n', 's', 'S', 'z', 'y'];
// Puan ve harf aralıkları (S.p) ders-katki.json'da birikir ama dağıtılmaz (kullanıcı istedi, 1.28.0)
const puansiz = S => { const l = Object.entries(S ?? {}).map(([h, { p, ...q }]) => [h, q]).filter(([, q]) => q.K || q.a); return l.length ? Object.fromEntries(l) : undefined; };
for (const [c, dl] of Object.entries(oku('ders-katki.json'))) if (kod(c)) for (const [don, ham] of Object.entries(dl)) {
  if (don === '_') { asil[kod(c)] = ham; continue; }
  const b = { ...ham, z: zorlukOzet(ham.Z), S: puansiz(ham.S) };                   // oy kodları (Z) burada kalır
  ac(kod(c), don, b.h ?? []);
  if (GECMIS.some(k => b[k])) (gecmis[kod(c)] ??= {})[don] = Object.fromEntries(GECMIS.filter(k => b[k]).map(k => [k, b[k]]));
}

const cizelge = {};
cizelgeVeri.cizelgeler.forEach((z, i) => {
  for (const [c, m] of Object.entries(z.dersler)) cizelge[c] = { ...Object.fromEntries(m.split(' ').map(x => [x[0], x[1]])), kaynak: i };
  for (const [c, [n, k]] of Object.entries(z.adlar ?? {})) dersEkle(c, { n, k });
});

// Ayrı veri setindeki dersler: yalnızca burada olmayanlar eklenir, var olan dersin adı ve kredisi değişmez
const EK_AD = { 'ELE 263': 'Sayısal Sistem Tasarımı', 'ELE 263L': 'Sayısal Sistem Tasarımı Laboratuvarı' };        // sayfada iki dersin adı bitişik
for (const { kod: s, ad, bolumler: bl } of JSON.parse(fs.readFileSync(path.join(KOK, 'ders-verisi', 'tum-dersler.json'), 'utf8')).dersler) {
  const k = kod(s);
  if (!k) { console.log('tum-dersler: çözülemeyen kod:', s); continue; }
  if (dersler[k]?.n && !progEk.has(k)) continue;
  dersEkle(k, { n: EK_AD[k] ?? ad });
  if (bl?.length) dersler[k].b = bl;
}
// Lisansüstü: 5xx ve üstü; Fen Bilimleri Enstitüsü'nün hazırlık dersleri 0xx (dil dersleri de 0xx'tir ama lisanstır)
for (const [k, d] of Object.entries(dersler)) if (/ [5-9]\d\d/.test(k) && !/^TIP /.test(k) || /^(BİL|BMM|ELE|END|MAK|MBN|MNT|YAP) 0\d\d/.test(k)) d.l = 1;

// Yalnızca listede geçen, adı bilinmeyen kodlar (Endüstri'nin seçmeli listesi yalnızca kod yazar): adı başka sayfada yoksa kodla kalır
for (const c of Object.keys(dersler)) { delete dersler[c].m; if (!dersler[c].n) delete dersler[c]; }
const sirali = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'tr')));
const out = { guncel: new Date().toISOString().slice(0, 10), kaynaklar: cizelgeVeri.cizelgeler.map(({ ad, tarih, adres }) => ({ ad, tarih, adres })),
  bolumler: bolumler.filter(b => b.surumler.length || b.on), dersler: sirali(dersler), acildi: sirali(acildi), cizelge: sirali(cizelge), gecmis: sirali(gecmis), asil: sirali(asil) };
// Satır satır: fark (diff) okunabilsin
const satir = o => `{\n${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}`;
fs.writeFileSync(path.join(KOK, 'data', 'dersler.json'),
  `{"guncel":${JSON.stringify(out.guncel)},"kaynaklar":${JSON.stringify(out.kaynaklar)},\n"bolumler":[\n${out.bolumler.map(b => JSON.stringify(b)).join(',\n')}\n],\n"dersler":${satir(out.dersler)},\n"acildi":${satir(out.acildi)},\n"cizelge":${satir(out.cizelge)},\n"gecmis":${satir(out.gecmis)},\n"asil":${satir(out.asil)}}\n`);
surumle();
const D = Object.values(out.dersler);
console.log(`${D.length} ders (kredisi bilinmeyen ${D.filter(d => !d.k).length}, içeriği olan ${D.filter(d => d.i).length}), ${Object.keys(acildi).length} dersin açıldığı dönemler, ${bolumler.length} bölüm`);
for (const b of out.bolumler) console.log(`  ${b.ad}: ` + (b.surumler.map(s => `[${s.donemler.length} dönem, ${s.donemler.reduce((a, d) => a + d[2].reduce((x, c) => x + c[2], 0), 0)} kr; ${s.havuz.map(h => `${h.tip}${h.ad ? ' ' + h.ad : ''} ${h.dersler.length}`).join(', ')}]`).join(' ') || 'müfredat sayfası boş'));
