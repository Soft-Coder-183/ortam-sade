// Kullanıcının gönderdiği ders bilgileri (Ders Bilgisi > Bilgi gönder): satırlar denetlenir ve e-postaya okunur satırlar olarak yazılır:
//   BİL 211 | 2025-2026 Bahar | hoca: Ad Soyad | ortalama: 2,1 | notlar: AA 3, BA 0… | öğrenci: 40-60 | şube: 2 | zorluk: orta | oy: k3f9x2ab | Ortam'dan
// coz() aynı metni (ve 1.16'ya kadarki JSON'lu e-postaları) satırlara geri çevirir; gelenleri scripts/katki.mjs veri setine işler.
import * as dersler from './dersler.mjs';
import { HARFLER } from './ders-gecmisi.mjs';

export const EN_COK_SATIR = 150, EN_COK_METIN = 60_000;
const MEVSIM = { G: 'Güz', B: 'Bahar', Y: 'Yaz' };
export const ZORLUK = ['Kolay', 'Biraz kolay', 'Orta', 'Zor', 'Çok zor'];             // 1-5
// Herkese dağılan veriye oy kodları değil, yalnızca [oy sayısı, ortalama] gider (scripts/dersler.mjs)
export const zorlukOzet = Z => { const l = Object.values(Z ?? {}); return l.length ? [l.length, Math.round(l.reduce((a, b) => a + b, 0) / l.length * 10) / 10] : null; };
export const SISTEM = { K: 'katalog', D: 'düzenlenmiş katalog', C: 'çan' };
const temiz = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u00a0]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const hata = (i, m) => { throw new Error(`${i + 1}. satır: ${m}`); };
const bos = x => x === null || x === undefined || String(x).trim() === '';

// Dönen: { kod, donem, h: [hocalar], ort, d: [8 sayı], n: [en az, en çok], s: şube sayısı, A: asıl dönem, T: tekrar dönemi,
//   K: harf sistemi (K/D/C), a: AA'nın tahmini alt sınırı, p: gönderenin puanı, hf: o puanla aldığı harf, z: zorluk (1-5), oy: gönderenin bu derse özel rastgele kodu, not, o: Ortam'dan }
export function satir(x, i = 0) {
  const yazilan = temiz(x?.kod, 20).toLocaleUpperCase('tr'), m = /^([A-ZÇĞİÖŞÜ]{2,4})\s*-?\s*([A-Z]?\d{2,3}[A-Z]{0,2})$/.exec(yazilan);
  const kod = dersler.kod(yazilan) ?? (m ? `${m[1]} ${m[2]}` : hata(i, 'ders kodunu yaz (ör. BİL 211)'));
  const donem = temiz(x.donem, 5), yil = +donem.slice(0, 4);
  if (donem && (!/^\d{4}[GBY]$/.test(donem) || yil < 2003 || yil > new Date().getFullYear() + 1)) hata(i, 'dönem geçersiz');
  const h = (Array.isArray(x.h) ? x.h : String(x.h ?? '').split(/[,;\n]/)).map(s => temiz(s, 80)).filter(Boolean);
  if (h.length > 12 || h.some(s => s.length < 3 || /[^\p{L} .'’-]/u.test(s))) hata(i, 'hoca adını kontrol et (birden çoksa virgülle ayır)');
  let ort = null, d = null, n = null, s = null;
  if (!bos(x.ort)) {
    const o = temiz(x.ort, 8).replace(',', '.').toUpperCase();
    ort = HARFLER.includes(o) ? o : /^\d(\.\d{1,3})?$/.test(o) && +o <= 4 ? +o : hata(i, 'geçme ortalaması 0 ile 4 arasında olmalı');
  }
  if (Array.isArray(x.d) && x.d.some(k => !bos(k))) {
    if (x.d.length !== 8) hata(i, 'not dağılımı eksik');
    d = x.d.map(k => (bos(k) ? 0 : /^\d{1,4}$/.test(String(k).trim()) ? +k : hata(i, 'not dağılımında yalnızca öğrenci sayıları olmalı')));
    if (!d.some(Boolean)) d = null;
  }
  if (!bos(x.n)) {
    const k = /^(\d{1,4})(?:\s*[-–—]\s*(\d{1,4}))?$/.exec(Array.isArray(x.n) ? x.n.join('-') : temiz(x.n, 14));
    if (!k || !+k[1] || (k[2] && +k[2] < +k[1])) hata(i, 'öğrenci sayısı 45 ya da 40-60 gibi olmalı');
    n = [+k[1], +(k[2] ?? k[1])];
  }
  if (!bos(x.s)) s = /^\d{1,2}$/.test(String(x.s).trim()) && +x.s ? +x.s : hata(i, 'şube sayısı 1 ile 99 arasında olmalı');
  const K = bos(x.K) ? '' : SISTEM[x.K] ? x.K : hata(i, 'harf sistemi geçersiz');
  const puan = (v, ad) => { if (bos(v)) return null; const t = temiz(v, 8).replace(',', '.'); return /^\d{1,3}(\.\d{1,2})?$/.test(t) && +t <= 100 ? +t : hata(i, `${ad} 0 ile 100 arasında olmalı`); };
  const a = puan(x.a, 'AA sınırı'), p = puan(x.p, 'puanın');
  let hf = temiz(x.hf, 2).toUpperCase();
  if (hf && !HARFLER.includes(hf)) hata(i, 'aldığın harf geçersiz');
  if (p === null) hf = '';                                                     // puansız harf bir şey söylemez, atılır
  else if (!hf) hata(i, 'puanınla aldığın harfi de seç');
  if ((K || a !== null || hf) && h.length !== 1) hata(i, `harf bilgisi için dersi aldığın ${h.length ? 'tek ' : ''}hocayı yaz`);
  const z = bos(x.z) ? null : /^[1-5]$/.test(String(x.z)) ? +x.z : hata(i, 'zorluk geçersiz');
  const oy = /^[a-z0-9]{8}$/.test(x.oy ?? '') ? x.oy : '';
  const [A, T] = [x.A, x.T].map(k => (bos(k) ? '' : MEVSIM[k] ? k : hata(i, 'asıl ya da tekrar dönemi geçersiz')));
  if (A && A === T) hata(i, 'asıl dönem ile tekrar dönemi aynı olamaz');
  const not = temiz(x.not, 500).replace(/\|/g, '/');
  if (!donem && (h.length || ort !== null || d || n || s || K || a !== null || hf || z !== null)) hata(i, 'dönemi seç');
  if (!donem && !not && !A && !T) hata(i, 'dönem seç ya da eklemek istediğini yaz');
  return { kod, donem, h, ort, d, n, s, A, T, K, a, p, hf, z, oy, not, o: !!x.o };
}

const yaz = x => [x.kod, x.donem && dersler.donemAdi(x.donem), x.h.length && `hoca: ${x.h.join(', ')}`, x.ort !== null && `ortalama: ${String(x.ort).replace('.', ',')}`,
  x.d && `notlar: ${x.d.map((n, i) => `${HARFLER[i]} ${n}`).join(', ')}`, x.n && `öğrenci: ${x.n[0] === x.n[1] ? x.n[0] : x.n.join('-')}`, x.s && `şube: ${x.s}`,
  x.K && `harf sistemi: ${SISTEM[x.K]}`, x.a !== null && `AA sınırı: ${String(x.a).replace('.', ',')}`, x.hf && `puan ve harf: ${String(x.p).replace('.', ',')} ${x.hf}`,
  x.z !== null && `zorluk: ${ZORLUK[x.z - 1].toLocaleLowerCase('tr')}`, x.oy && `oy: ${x.oy}`,
  x.A && `asıl dönemi: ${MEVSIM[x.A]}`, x.T && `tekrar dönemi: ${MEVSIM[x.T]}`, x.o && 'Ortam\'dan', x.not && `ek bilgi: ${x.not}`].filter(Boolean).join(' | ');

// Dönen: { metin, konu, satirlar }; geçersiz girdide hata (hangi satır olduğu yazılı)
export function hazirla(liste, info = '') {
  if (!Array.isArray(liste) || !liste.length) throw new Error('En az bir ders ekle.');
  if (liste.length > EN_COK_SATIR) throw new Error(`Bir kerede en çok ${EN_COK_SATIR} satır gönderilebilir.`);
  const l = liste.map(satir), metin = ['Ders bilgisi', '', ...l.map(yaz), ...(info ? ['', '----', info] : [])].join('\n');
  if (metin.length > EN_COK_METIN) throw new Error('Bilgi çok uzun; ikiye bölüp gönder.');
  const kodlar = [...new Set(l.map(x => x.kod))];
  return { metin, satirlar: l, konu: kodlar.slice(0, 5).join(', ') + (kodlar.length > 5 ? ` ve ${kodlar.length - 5} ders daha` : '') };
}

// ---------- gelen e-postayı okuma ----------
const BAS = /^[-•>\s]*([A-ZÇĞİÖŞÜ]{2,4} ?[A-Z]?\d{2,3}[A-Z]{0,2}) \| /;
const mevsim = s => Object.keys(MEVSIM).find(k => MEVSIM[k] === s) ?? s;
function satirCoz(t) {
  const x = {}, [kod, ...l] = t.replace(/^[-•>\s]+/, '').split(' | ');
  x.kod = kod;
  for (const p of l) {
    const [, ad, v] = /^([^:]+?)(?:: ?(.*))?$/.exec(p.trim()) ?? [];
    if (ad === 'hoca') x.h = v; else if (ad === 'ortalama') x.ort = v; else if (ad === 'öğrenci') x.n = v; else if (ad === 'şube') x.s = v;
    else if (ad === 'notlar') x.d = HARFLER.map(h => new RegExp(`(?:^|, ?)${h} (\\d+)`).exec(v)?.[1] ?? '');
    else if (ad === 'asıl dönemi') x.A = mevsim(v); else if (ad === 'tekrar dönemi') x.T = mevsim(v);
    else if (ad === 'harf sistemi') x.K = Object.keys(SISTEM).find(k => SISTEM[k] === v) ?? v; else if (ad === 'AA sınırı') x.a = v;
    else if (ad === 'puan ve harf') [x.p, x.hf] = v.split(' ');
    else if (ad === 'zorluk') x.z = ZORLUK.findIndex(z => z.toLocaleLowerCase('tr') === v) + 1 || v; else if (ad === 'oy') x.oy = v;
    else if (ad === 'ek bilgi' || ad === 'not') x.not = v;       // 1.24 ve öncesi "not" yazar
    else if (/^Ortam['’]dan$/.test(ad)) x.o = true;
    else x.donem = dersler.donemAnahtari(p) ?? p;
  }
  return x;
}
// Metindeki bütün gönderiler: { satirlar, bozuk: [{ metin, neden }] }. Bir metinde birden çok e-posta olabilir; posta programının böldüğü satır birleştirilir.
export function coz(metin) {
  const satirlar = [], bozuk = [], ham = [];
  let eski = null, son = null, notlar = false;
  for (const t of String(metin).replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n')) {
    if (eski !== null) {                                                                        // 1.15 ve 1.16: JSON parçası
      eski += t + '\n';
      try { for (const [kod, dl] of Object.entries(JSON.parse(eski))) for (const [donem, b] of Object.entries(dl)) ham.push([`${kod} ${donem}`, { kod, donem, ...b }]); eski = null; }
      catch { if (/^----/.test(t)) { bozuk.push({ metin: 'JSON parçası', neden: 'okunamadı' }); eski = null; } }
      continue;
    }
    if (/^data\/ders-katki\.json için:/.test(t.trim())) { eski = ''; son = null; notlar = false; continue; }
    if (/^Düzeltmeler ve notlar:/.test(t.trim())) { notlar = true; continue; }
    const n = notlar && /^- (\S+ \S+?)(?: \((.+?)\))?: (.*)$/.exec(t.trim());
    if (n) { ham.push([t.trim(), { kod: n[1], donem: dersler.donemAnahtari(n[2]) ?? '', not: n[3] }]); continue; }
    if (BAS.test(t)) { ham.push(son = [t.trim()]); continue; }
    if (!t.trim() || /^----/.test(t.trim())) { son = null; continue; }
    if (son) son[0] += ' ' + t.trim();
  }
  for (const [t, x] of ham) try { satirlar.push(satir(x ?? satirCoz(t))); } catch (e) { bozuk.push({ metin: t.slice(0, 200), neden: e.message.replace(/^\d+\. satır: /, '') }); }
  return { satirlar, bozuk };
}
