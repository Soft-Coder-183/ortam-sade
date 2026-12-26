// Kullanıcının gönderdiği ders bilgileri (Ders Bilgisi > Bilgi gönder): satırlar denetlenir, e-postaya okunur özet ve
// data/ders-katki.json'a doğrudan eklenebilecek JSON olarak yazılır. Aynı metin önizlemede ve gönderimde kullanılır.
import * as dersler from './dersler.mjs';
import { HARFLER, hocaEkle } from './ders-gecmisi.mjs';

export const EN_COK_SATIR = 150, EN_COK_METIN = 60_000;
const temiz = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const hata = (i, m) => { throw new Error(`${i + 1}. satır: ${m}`); };
const bos = x => x === null || x === undefined || String(x).trim() === '';

function satir(x, i) {
  const yazilan = temiz(x?.kod, 20).toLocaleUpperCase('tr'), m = /^([A-ZÇĞİÖŞÜ]{2,4})\s*-?\s*([A-Z]?\d{2,3}[A-Z]{0,2})$/.exec(yazilan);
  const kod = dersler.kod(yazilan) ?? (m ? `${m[1]} ${m[2]}` : hata(i, 'ders kodunu yaz (ör. BİL 211)'));
  const donem = temiz(x.donem, 5), yil = +donem.slice(0, 4);
  if (donem && (!/^\d{4}[GBY]$/.test(donem) || yil < 2003 || yil > new Date().getFullYear() + 1)) hata(i, 'dönem geçersiz');
  const h = (Array.isArray(x.h) ? x.h : String(x.h ?? '').split(/[,;\n]/)).map(s => temiz(s, 80)).filter(Boolean);
  if (h.length > 12 || h.some(s => s.length < 3 || /[^\p{L} .'’-]/u.test(s))) hata(i, 'hoca adını kontrol et (birden çoksa virgülle ayır)');
  let ort = null;
  if (!bos(x.ort)) {
    const o = temiz(x.ort, 8).replace(',', '.').toUpperCase();
    ort = HARFLER.includes(o) ? o : /^\d(\.\d{1,3})?$/.test(o) && +o <= 4 ? +o : hata(i, 'geçme ortalaması 0 ile 4 arasında olmalı');
  }
  let d = null;
  if (Array.isArray(x.d) && x.d.some(n => !bos(n))) {
    if (x.d.length !== 8) hata(i, 'not dağılımı eksik');
    d = x.d.map(n => (bos(n) ? 0 : /^\d{1,4}$/.test(String(n).trim()) ? +n : hata(i, 'not dağılımında yalnızca öğrenci sayıları olmalı')));
    if (!d.some(Boolean)) d = null;
  }
  const not = temiz(x.not, 500);
  if (!donem && (h.length || ort !== null || d)) hata(i, 'dönemi seç');
  if (!donem && !not) hata(i, 'dönem seç ya da not yaz');
  return { kod, donem, h, ort, d, not };
}

// JSON kısa satırlara bölünür: e-posta programları uzun satırı bölünce JSON bozulmasın
function yaz(o) {
  const s = JSON.stringify, dersi = ([k, dl]) => `${s(k)}: {\n${Object.entries(dl).map(([don, b]) => !Object.keys(b).length ? ` ${s(don)}: {}` : ` ${s(don)}: {\n${[
    b.h && `  "h": [${b.h.map(x => s(x)).join(',\n   ')}]`, b.ort !== undefined && `  "ort": ${s(b.ort)}`, b.d && `  "d": ${s(b.d)}`].filter(Boolean).join(',\n')}\n }`).join(',\n')}\n}`;
  return `{\n${Object.entries(o).map(dersi).join(',\n')}\n}`;
}

// Dönen: { metin, konu, json }; geçersiz girdide hata (hangi satır olduğu yazılı)
export function hazirla(liste, info = '') {
  if (!Array.isArray(liste) || !liste.length) throw new Error('En az bir ders ekle.');
  if (liste.length > EN_COK_SATIR) throw new Error(`Bir kerede en çok ${EN_COK_SATIR} satır gönderilebilir.`);
  const l = liste.map(satir), json = {}, notlar = [];
  for (const x of l) {
    if (x.not) notlar.push(`- ${x.kod}${x.donem ? ` (${dersler.donemAdi(x.donem)})` : ''}: ${x.not}`);
    if (!x.donem) continue;
    const y = (json[x.kod] ??= {})[x.donem] ??= {};
    if (x.h.length) y.h = hocaEkle(y.h ?? [], x.h);
    if (x.ort !== null) y.ort = x.ort;
    if (x.d) y.d = x.d;
  }
  const ozet = Object.entries(json).flatMap(([k, dl]) => Object.entries(dl).map(([don, b]) => `- ${k}, ${dersler.donemAdi(don)}: ${[
    b.h?.join(', '), b.ort !== undefined && `ortalama ${String(b.ort).replace('.', ',')}`, b.d && b.d.map((n, i) => `${HARFLER[i]} ${n}`).join(', ')].filter(Boolean).join('; ') || 'açıldı'}`));
  const metin = ['Ders bilgisi', '', ...ozet, ...(notlar.length ? ['', 'Düzeltmeler ve notlar:', ...notlar] : []),
    ...(ozet.length ? ['', 'data/ders-katki.json için:', yaz(json)] : []), ...(info ? ['', '----', info] : [])].join('\n');
  if (metin.length > EN_COK_METIN) throw new Error('Bilgi çok uzun; ikiye bölüp gönder.');
  const kodlar = [...new Set(l.map(x => x.kod))];
  return { metin, json, konu: kodlar.slice(0, 5).join(', ') + (kodlar.length > 5 ? ` ve ${kodlar.length - 5} ders daha` : '') };
}
