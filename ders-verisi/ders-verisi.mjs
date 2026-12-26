// Ders veri seti: dönemde açılan dersler ve okuldaki bütün derslerin ad listesi. Kullanım: BENIOKU.md
//   node ders-verisi/ders-verisi.mjs                    hepsi (dönem + katalog)
//   node ders-verisi/ders-verisi.mjs donem [adres]      yalnızca dönem dersleri (görünür Chrome açılır)
//   node ders-verisi/ders-verisi.mjs katalog            yalnızca bütün derslerin listesi (tarayıcı gerekmez)
//   node ders-verisi/ders-verisi.mjs isle               istek göndermeden, inmiş sayfalardan yeniden üretir
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { guardedFetch, before, after } from '../server/istemci.mjs';

const KOK = path.dirname(fileURLToPath(import.meta.url));
const HAM = path.join(KOK, 'ham'), DONEMLER = path.join(KOK, 'donemler');
const HAM_DONEM = path.join(HAM, 'donemler'), HAM_KATALOG = path.join(HAM, 'katalog');
const DONEM_ADRESI = 'https://ortam.etu.edu.tr/Guz-Donemi-Ders-Programi';
const OKUL = 'https://www.etu.edu.tr';
const TAZE = 24 * 3600_000;         // bu süreden yeni inmiş sayfa yeniden istenmez: yarıda kalan çekme kaldığı yerden sürer

const bekle = ms => new Promise(r => setTimeout(r, ms));
const bosluk = s => String(s ?? '').replace(/[\s\u00a0\u200b]+/g, ' ').trim();
const taze = f => fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs < TAZE;
const oku = f => fs.readFileSync(f, 'utf8');
const klasorler = d => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name) : []);
const gun = ms => new Date(ms).toLocaleDateString('sv-SE');
const duz = s => s.toLocaleUpperCase('tr').replace(/[İŞĞÜÖÇÂÎÛ]/g, c => ({ İ: 'I', Ş: 'S', Ğ: 'G', Ü: 'U', Ö: 'O', Ç: 'C', Â: 'A', Î: 'I', Û: 'U' })[c]);
const anahtar = s => duz(s).replace(/[^A-Z0-9]/g, '');
const yaz = (f, veri) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, veri); console.log('yazıldı:', path.relative(process.cwd(), f)); };
// Kayıt başına bir satır: dosya okunur kalır, git farkı da yalnızca değişen dersleri gösterir
const jsonYaz = (f, ust, ad, liste) => yaz(f, `{\n${Object.entries(ust).map(([k, v]) => `"${k}": ${JSON.stringify(v)},\n`).join('')}"${ad}": [\n${liste.map(x => JSON.stringify(x)).join(',\n')}\n]\n}\n`);

// --- Dönem dersleri: çekme ---------------------------------------------------
// Sayfa reCAPTCHA kullanır; form görünür Chrome'da doldurulur. Doğrulama çözülmez ya da atlatılmaz: soru çıkarsa pencerede
// kullanıcı yanıtlar (bölüm başına 2 dakika beklenir).
async function donemCek(adres) {
  const { chromium } = await import('playwright-core');
  const host = new URL(adres).host;
  const chrome = await chromium.launch({ headless: false, channel: 'chrome' });
  const eksik = [];
  try {
    const sayfa = await chrome.newPage();
    const ac = async () => {
      before(host);
      try { const r = await sayfa.goto(adres); after(host, r.ok()); if (!r.ok()) throw new Error('durum ' + r.status()); }
      catch (e) { if (!/^durum/.test(e.message)) after(host, false); throw e; }
    };
    await ac();
    const baslik = bosluk(await sayfa.textContent('h1'));
    const donem = baslik.replace(/\s*Dönemi Ders Programı.*/i, '').replace(/\s*-\s*/, '-');
    if (!/^\d{4}-\d{4} \S+/.test(donem)) throw new Error(`Dönem adı okunamadı: "${baslik}"`);
    const bolumler = await sayfa.$$eval('select[name=department] option', o => o.filter(x => x.value).map(x => ({ id: x.value, name: x.textContent.trim() })));
    if (!bolumler.length) throw new Error('Bölüm listesi boş geldi');
    const dir = path.join(HAM_DONEM, duz(donem).toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'departments.json'), JSON.stringify(bolumler, null, 1));
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ label: donem, url: adres }, null, 1));
    console.log(`${donem}: ${bolumler.length} bölüm`);
    for (const [i, b] of bolumler.entries()) {
      const f = path.join(dir, `dept_${b.id}.html`);
      if (taze(f)) continue;
      for (let deneme = 1; ; deneme++) {
        try {
          await ac();
          await sayfa.selectOption('select[name=department]', b.id);
          const [yanit] = await Promise.all([
            sayfa.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).host === host, { timeout: 120_000 }),
            sayfa.click('#department_form button[type=submit]'),
          ]);
          const govde = await yanit.body();
          if (!yanit.ok() || !govde.includes('<tbody')) throw new Error('beklenen tablo gelmedi, durum ' + yanit.status());
          fs.writeFileSync(f, govde);
          console.log(`  ${i + 1}/${bolumler.length} ${b.name}`);
          await bekle(1500);
          break;
        } catch (e) {
          console.log(`  ${b.name}: ${e.message.split('\n')[0]}`);
          if (deneme === 3) { eksik.push(b.name); break; }
          await bekle(20_000);
        }
      }
    }
  } finally { await chrome.close(); }
  if (eksik.length) throw new Error(`${eksik.length} bölüm inmedi: ${eksik.join(', ')}. Komutu yeniden çalıştır; inenler atlanır.`);
}

// --- Dönem dersleri: işleme --------------------------------------------------
const YER_TUTUCU = /^\s*$|id\s*bekl|belirlen|bekleniyor/i;
const dk = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

function donemIsle(klasor) {
  const dir = path.join(HAM_DONEM, klasor);
  const donem = JSON.parse(oku(path.join(dir, 'meta.json'))).label;
  const bolumler = JSON.parse(oku(path.join(dir, 'departments.json')));
  const eksik = bolumler.filter(b => !fs.existsSync(path.join(dir, `dept_${b.id}.html`)));
  if (eksik.length) throw new Error(`${donem}: ham sayfası olmayan bölüm var (${eksik.map(b => b.name).join(', ')}); veri yazılmadı`);
  const dersler = new Map();
  let enEski = Infinity;
  for (const b of bolumler) {
    const f = path.join(dir, `dept_${b.id}.html`);
    enEski = Math.min(enEski, fs.statSync(f).mtimeMs);
    const $ = cheerio.load(oku(f));
    $('tbody').first().children('tr').each((_, tr) => {
      const td = $(tr).children('td');
      const [bas, bit] = bosluk(td.first().text()).split('-').map(x => x.trim().padStart(5, '0'));
      td.slice(1).each((g, hucre) => $(hucre).find('span[class^="c"]').each((_, s) => {
        const kod = bosluk($(s).contents().first().text()).replace(/[\s-]+$/, '');
        const [, ham, sube = ''] = kod.match(/^(.*?)(?:\.(\d+))?$/);
        const taban = ham.replace(/-+$/, '').trim();
        if (!taban) return;
        const [ad, hoca = ''] = ($(s).find('span[title]').first().attr('title') ?? '').split('|').map(bosluk);
        const d = dersler.get(taban) ?? { kod: taban, bolumler: new Set(), subeler: new Map() };
        dersler.set(taban, d);
        d.bolumler.add(b.name);
        const x = d.subeler.get(sube) ?? { adlar: new Set(), hoca: new Set(), saat: new Map() };
        d.subeler.set(sube, x);
        if (!YER_TUTUCU.test(ad)) x.adlar.add(ad.replace(/\s*-\s*Seçmeli$/i, ''));
        if (!YER_TUTUCU.test(hoca)) x.hoca.add(hoca);
        x.saat.set(`${g + 1}|${bas}`, [g + 1, bas, bit]);
      }));
    });
  }
  // Ardışık ders saatleri tek aralık olur
  const birlestir = saat => [...saat].sort((a, b) => a[0] - b[0] || dk(a[1]) - dk(b[1])).reduce((o, x) => {
    const l = o.at(-1);
    if (l && l[0] === x[0] && dk(x[1]) - dk(l[2]) <= 15) l[2] = x[2]; else o.push([...x]);
    return o;
  }, []);
  // Dersin adı ilk şubesininkidir; adı farklı olan şube kendi adını taşır. Okul bir şubeye iki ad verdiyse (ör. END 396.1) ikisi de yazılır
  const liste = [...dersler.values()].sort((a, b) => a.kod.localeCompare(b.kod, 'tr')).map(d => {
    const subeler = [...d.subeler].sort((a, b) => a[0] - b[0]).map(([sube, x]) => [sube, { ...x, ad: [...x.adlar].sort((a, b) => a.localeCompare(b, 'tr')).join(' / ') }]);
    const ad = subeler.find(([, x]) => x.ad)?.[1].ad ?? '';
    return {
      kod: d.kod, ad, bolumler: [...d.bolumler],
      subeler: subeler.map(([sube, x]) => ({ sube, ...(x.ad && x.ad !== ad ? { ad: x.ad } : {}), hoca: [...x.hoca], saatler: birlestir(x.saat.values()) })),
    };
  });
  if (!liste.length) throw new Error(`${donem}: sayfalardan hiç ders okunamadı; veri yazılmadı`);
  jsonYaz(path.join(DONEMLER, klasor + '.json'), { donem, guncelleme: gun(enEski) }, 'dersler', liste);
  console.log(`  ${donem}: ${liste.length} ders, ${liste.reduce((a, d) => a + d.subeler.length, 0)} şube, ${bolumler.length} bölüm`);
}

// --- Katalog: okulun bölüm sayfaları -----------------------------------------
const KATALOG_YOLU = /^\/tr\/bolum\/[^/]+\/(ders-icerikleri|ders-mufredati[^/]*|lisans-ustu-programlar\/\d+|lisans-duzeyi-ingilizce)$/;
const hamYol = p => path.join(HAM_KATALOG, p.replace(/^\/tr\//, '').replace(/[^\w-]+/g, '_') + '.html');

// Akademik sayfası → bölüm ve enstitü sayfaları → menülerindeki ders içeriği, müfredat ve lisansüstü sayfaları
async function katalogSayfalari(istekVar) {
  fs.mkdirSync(HAM_KATALOG, { recursive: true });
  const al = async p => {
    const f = hamYol(p);
    if (istekVar && !taze(f)) {
      await bekle(700);
      const r = await guardedFetch(OKUL + p, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`${p}: durum ${r.status}`);
      fs.writeFileSync(f, await r.text());
    }
    if (!fs.existsSync(f)) throw new Error(`${p} inmemiş; önce "katalog" komutunu çalıştır`);
    return cheerio.load(oku(f));
  };
  const $ = await al('/tr/akademik');
  const bolumler = new Map($('a.fakulte-listesi__item__menu__list__item--link').map((_, a) => [[$(a).attr('href'), bosluk($(a).text())]]).get());
  if (!bolumler.size) throw new Error('Akademik sayfasında bölüm bulunamadı');
  const yollar = new Set();
  for (const p of bolumler.keys()) {
    const q = await al(p);
    q('[class*=sideMenu] a').each((_, a) => { const h = q(a).attr('href') ?? ''; if (KATALOG_YOLU.test(h)) yollar.add(h); });
  }
  const sayfalar = [];
  for (const yol of yollar) sayfalar.push({ yol, bolum: bolumler.get(yol.split('/').slice(0, 4).join('/')) ?? yol.split('/')[3], $: await al(yol) });
  return sayfalar;
}

const KOD = '([A-ZÇĞİÖŞÜ]{2,4})\\s?-?\\s?(\\d{3})\\s?(-İ|[A-Z](?![\\wçğıöşüÇĞİÖŞÜ]))?';
const YALNIZ_KOD = new RegExp(`^[*•\\-–\\s]*${KOD}[*\\s:.]*$`);
const KOD_VE_AD = new RegExp(`^[*•\\-–\\s]*(?:\\d{1,2}[.)]\\s*)?${KOD}(?![\\d\\wçğıöşüÇĞİÖŞÜ])\\s*[-–|:.]?\\s*(.+)$`);
const kodYap = m => `${m[1]} ${m[2]}${m[3] ?? ''}`;

// Ders adı adayını temizler; ad olmayan metinde (kredi, önkoşul, açıklama cümlesi) '' döner
const SON_AYRAC = /\s*\((?=[\d\s\-–+/.,]*\)|[^)]*(?:kredi|zorunlu|seçmeli|İNG\s*\)|\/\s*TR\s*\)|\b(?:of|and|the|in|to|for|on|with|theory|methods?|security|seminar|behavior|psychology|identity|studies|dissertation)\b))[^)]*\)?\s*[:,.;]?\s*$/i;
function adTemizle(s) {
  let t = bosluk(s).split('|')[0].replace(/[*†]+/g, '').replace(/\s*(önkoşul|ön koşul|kredi\s*:|akts\s*:).*$/i, '');
  t = t.replace(/\((\d{4}\s*-\s*[^)]+)\)/g, '⟨$1⟩').replace(SON_AYRAC, '').replace(SON_AYRAC, '').replace(/⟨/g, '(').replace(/⟩/g, ')');   // "(3-0-3)", "(English name)"; "(1900-1960)" kalır
  t = t.replace(/\s+\d( [\d+/-]+)+$/, '').replace(/\s*-\s*Seçmeli$/i, '').replace(/^[\s\-–:.,/]+|[\s\-–:,;.]+$/g, '');
  if (t.length < 3 || t.length > 110 || !/\p{L}{2}/u.test(t) || new RegExp('^' + KOD).test(t)) return '';
  if (/^\p{Ll}/u.test(t) || /\p{Ll}{3,}\. \p{Lu}/u.test(t) || (/\.$/.test(bosluk(s)) && t.length > 60)) return '';        // cümle
  if (/^(\d+ )?(kredi|akts|yok|zorunlu( ders)?|toplam( kredi| akts)?|dersin adı|ders kodu)( sayısı)?$/i.test(t) || /^\d+ (kredi|akts)/i.test(t)) return '';
  return t;
}

// Sayfadaki (kod, ad) çiftleri. Kod tek başına bir hücredeyse ad sağındaki hücrededir; satır hâlinde "KOD ad" da olur.
function ciftler($) {
  const kok = $('.wysi-icerik').length ? $('.wysi-icerik') : $('.page-content');
  kok.find('script,style').remove();
  kok.find('br').replaceWith('\n');
  kok.find('p,div,li,h1,h2,h3,h4,h5,h6').append('\n');
  const satirlar = el => $(el).text().split('\n').map(bosluk).filter(Boolean);
  const out = [];
  const metin = L => L.forEach((s, i) => {
    const tek = s.match(YALNIZ_KOD), m = tek ?? s.match(KOD_VE_AD);
    if (!m) return;
    const ad = adTemizle(tek ? L[i + 1] ?? '' : m[4]);
    if (ad || tek) out.push([kodYap(m), ad]);
  });
  kok.find('tr').each((_, tr) => {
    if ($(tr).find('table').length) return;
    const h = $(tr).children('td,th').get();
    h.forEach((td, i) => {
      // Yalnızca kod(lar) olan hücre: "BİL 442", "ELE 425 / BİL361", "YAP 442 (BİL 442)"
      const t = bosluk($(td).text()), m = [...t.matchAll(new RegExp(KOD, 'g'))];
      if (!m.length || /[^\s*/()\-–.:,•]/.test(t.replace(new RegExp(KOD, 'g'), ''))) { metin(satirlar(td)); return; }
      const ad = h[i + 1] ? adTemizle($(h[i + 1]).text()) : '';
      if (ad || i === 0) for (const x of m) out.push([kodYap(x), ad]);
    });
  });
  kok.find('table').remove();
  kok.each((_, el) => metin(satirlar(el)));
  return out;
}

async function katalogYaz(istekVar) {
  const sayfalar = await katalogSayfalari(istekVar);
  const dersler = new Map();
  const ders = kod => { const k = anahtar(kod); if (!dersler.has(k)) dersler.set(k, { yazim: new Map(), adlar: new Map(), bolumler: new Set(), donemler: new Map(), resmi: '' }); return dersler.get(k); };
  const arttir = (m, k, n) => m.set(k, (m.get(k) ?? 0) + n);
  const bos = [];
  for (const { yol, bolum, $ } of sayfalar) {
    const liste = ciftler($);
    if (!liste.length) bos.push(yol);
    const gorulen = new Set();
    for (const [kod, ad] of liste) {
      const d = ders(kod);
      arttir(d.yazim, kod, 1);
      d.bolumler.add(bolum);
      // Aynı sayfadaki yineleme bir oy sayılır; ders içerikleri sayfası (dersi veren bölüm) daha güvenilir
      if (ad && !gorulen.has(kod + ad)) { gorulen.add(kod + ad); arttir(d.adlar, ad, /ders-icerikleri$/.test(yol) ? 3 : 2); }
    }
  }
  const katalogda = dersler.size;
  // İnmiş dönemler: resmî ad ve kod yazımı oradan gelir; bölüm sayfalarında olmayan dersler de eklenir (en yeni dönem son söz)
  for (const f of fs.existsSync(DONEMLER) ? fs.readdirSync(DONEMLER).filter(x => x.endsWith('.json')).sort() : []) {
    const v = JSON.parse(oku(path.join(DONEMLER, f)));
    for (const c of v.dersler) {
      const d = ders(c.kod);
      d.donemler.set(v.donem, 1);
      d.resmi = c.ad || d.resmi;
      d.kod = c.kod;
      if (!d.bolumler.size) for (const b of c.bolumler) d.bolumler.add(b);
    }
  }
  const enCok = m => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  // Adlar büyük/küçük harf ve noktalama farkı gözetilmeden oylanır
  const adSec = m => { const g = new Map(); for (const [ad, n] of m) arttir(g, anahtar(ad), n); const k = enCok(g); return enCok(new Map([...m].filter(([ad]) => anahtar(ad) === k))); };
  const hepsi = [...dersler.values()].map(d => ({
    kod: d.kod ?? enCok(d.yazim), ad: d.resmi || adSec(d.adlar), bolumler: [...d.bolumler].sort((a, b) => a.localeCompare(b, 'tr')), donemler: [...d.donemler.keys()],
  })).sort((a, b) => a.kod.localeCompare(b.kod, 'tr'));
  // Adı hiçbir sayfada yazmayan kodlar (yalnızca önkoşulda geçen, kaldırılmış dersler) listeye girmez
  const liste = hepsi.filter(d => d.ad), adsiz = hepsi.filter(d => !d.ad);
  const guncelleme = gun(Math.min(...sayfalar.map(s => fs.statSync(hamYol(s.yol)).mtimeMs)));
  jsonYaz(path.join(KOK, 'tum-dersler.json'), { guncelleme }, 'dersler', liste);
  const huc = s => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  yaz(path.join(KOK, 'tum-dersler.csv'), '\ufeff' + [['Kod', 'Ad', 'Bölümler', 'Açıldığı dönemler'], ...liste.map(d => [d.kod, d.ad, d.bolumler.join(', '), d.donemler.join(', ')])].map(r => r.map(huc).join(';')).join('\r\n') + '\r\n');
  console.log(`  ${sayfalar.length} sayfada ${katalogda} ders; dönem verisiyle birlikte ${liste.length}`);
  if (adsiz.length) console.log(`  adı bulunamadığı için yazılmayan ${adsiz.length}: ${adsiz.map(d => d.kod).join(', ')}`);
  if (bos.length) console.log(`  DİKKAT, ders okunamayan sayfa: ${bos.join(', ')}`);
  // Denetim: dönemde açılan derslerde sayfadan okunan ad resmî adla karşılaştırılır
  const ortak = [...dersler.values()].filter(d => d.resmi && d.adlar.size), farkli = ortak.filter(d => ![...d.adlar.keys()].some(a => anahtar(a) === anahtar(d.resmi)));
  console.log(`  denetim: ${ortak.length} ortak dersin ${ortak.length - farkli.length} tanesinde ad resmî adla aynı`);
  if (process.argv.includes('--fark')) for (const d of farkli) console.log(`    ${d.kod}: "${d.resmi}" ≠ "${adSec(d.adlar)}"`);
}

const [komut = 'hepsi', adres = DONEM_ADRESI] = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!['hepsi', 'donem', 'katalog', 'isle'].includes(komut)) { console.error('Komut: hepsi | donem [adres] | katalog | isle'); process.exit(2); }
try {
  if (komut === 'hepsi' || komut === 'donem') await donemCek(adres);
  if (komut !== 'katalog') for (const k of klasorler(HAM_DONEM)) donemIsle(k);
  if (komut !== 'donem') await katalogYaz(komut !== 'isle');
} catch (e) { console.error('HATA:', e.message); process.exitCode = 1; }
