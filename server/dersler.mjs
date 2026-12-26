// Ders bilgisi: bütün bölümlerin dersleri, müfredatları, seçmeli listeleri ve derslerin açıldığı dönemler.
// Veri uygulamayla gelir (data/dersler.json; biçimi ve kaynakları scripts/dersler.mjs'in başında), istek yapılmaz.
// Bu dönemin açılan dersleri data/ders-programi.json'dadır ve veri setinin içine de işlenmiştir.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'dersler.json');
let v = null, yer = null;
export const veri = () => (v ??= JSON.parse(fs.readFileSync(FILE, 'utf8')));

const MEVSIM = { G: 'Güz', B: 'Bahar', Y: 'Yaz' }, SIRA = { G: 0, B: 1, Y: 2 };
export const donemAdi = d => `${d.slice(0, 4)}-${+d.slice(0, 4) + 1} ${MEVSIM[d[4]]}`;
// "2026-2027 Bahar" → "2026B"
export const donemAnahtari = s => { const m = /(\d{4})\s*-\s*\d{4}\s+(Güz|Bahar|Yaz)/.exec(s ?? ''); return m ? m[1] + m[2][0] : null; };
export const donemSirasi = d => +d.slice(0, 4) * 3 + SIRA[d[4]];
// Kod yazımları tek biçime: "BIL331", "bil 331", "BİL 362 L" → "BİL 331"; bilinmiyorsa boşluklu büyük harf
const duz = s => String(s ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/[^a-z0-9]/g, '');
let kodlar = null;
export function kod(s) {
  if (!kodlar) { kodlar = new Map(); for (const k of [...Object.keys(veri().acildi), ...Object.keys(veri().dersler)]) kodlar.set(duz(k), k); }
  return kodlar.get(duz(s)) ?? null;
}

// Dersin müfredatlardaki yerleri: [{ bolum, yil, mevsim, eski }] (zorunlu) ve seçmeli olarak sayıldığı listeler
function yerler() {
  if (yer) return yer;
  yer = new Map();
  const al = k => { let x = yer.get(k); if (!x) yer.set(k, x = { zorunlu: [], secmeli: [] }); return x; };
  for (const b of veri().bolumler) b.surumler.forEach((s, i) => {
    for (const [yil, mevsim, dl] of s.donemler) for (const [k] of dl) {
      const z = al(k).zorunlu;
      if (!z.some(y => y.bolum === b.ad && y.yil === yil && y.mevsim === mevsim)) z.push({ bolum: b.ad, yil, mevsim, ...(i ? { eski: true } : {}) });
    }
    for (const h of s.havuz) for (const k of h.dersler) {
      const l = al(k).secmeli;
      if (!l.some(y => y.bolum === b.ad && y.tip === h.tip && y.ad === h.ad)) l.push({ bolum: b.ad, tip: h.tip, ad: h.ad });
    }
  });
  return yer;
}

// Bir dersin verilen mevsimde açılma beklentisi. Kesinlik iddiası yoktur; nedeni her zaman yanında yazılır.
//   b: açılması beklenir (müfredatta o dönemde, bölümün çizelgesinde her yıl ya da son yıllarda düzenli açılmış)
//   o: açılabilir (tekrar olarak ya da daha önce açılmış) · x: beklenmez (bölümün çizelgesinde yok) · ?: bilgi yok
export function durum(k, mevsim) {
  const d = veri(), c = d.cizelge[k], acik = Object.keys(d.acildi[k] ?? {}).filter(x => x[4] === mevsim).sort().reverse();
  const z = (yerler().get(k)?.zorunlu ?? []).filter(y => y.mevsim === mevsim);
  const son = acik.length ? `son açıldığı ${MEVSIM[mevsim]}: ${donemAdi(acik[0])}` : '';
  const simdi = Math.max(...Object.keys(d.acildi['MAT 101'] ?? { '2026G': 1 }).map(x => +x.slice(0, 4)));
  if (z.length) return { s: 'b', neden: `Müfredatta ${MEVSIM[mevsim]} döneminde (${[...new Set(z.map(y => y.bolum))].slice(0, 2).join(', ')})` };
  if (c?.[mevsim] === 'A') return { s: 'b', neden: `Bölümün çizelgesinde her ${MEVSIM[mevsim]}` };
  if (acik.length >= 3 && +acik[0].slice(0, 4) >= simdi - 2) return { s: 'b', neden: `${MEVSIM[mevsim]} döneminde en az ${acik.length} kez açılmış, ${son}` };
  if (c?.[mevsim]) return { s: 'o', neden: c[mevsim] === 'T' ? `${MEVSIM[mevsim]} döneminde tekrar dersi olarak açılıyor` : `${MEVSIM[mevsim]} döneminde gerek görülürse açılıyor` };
  if (acik.length) return { s: 'o', neden: `Daha önce açılmış, ${son}` };
  if (c) return { s: 'x', neden: `Bölümün çizelgesinde ${MEVSIM[mevsim]} dönemi yok` };
  return { s: '?', neden: 'Bu dönem için bilgi yok' };
}

// Bu dönem açılmayan dersin sıradaki beklenen dönemi: simdi 'G' ise önce Bahar'a, sonra Yaz'a, sonra gelecek Güz'e bakılır
export function beklenen(k, simdi) {
  const l = ['G', 'B', 'Y', 'G', 'B', 'Y'].slice('GBY'.indexOf(simdi) + 1).slice(0, 3).map(m => ({ mevsim: MEVSIM[m], s: durum(k, m).s }));
  return l.find(x => x.s === 'b') ?? l.find(x => x.s === 'o') ?? null;
}

// Laboratuvarı ayrı kodla açılan ders ("BİL 362" + "BİL 362L"): seçmeli olarak tek seçimle, toplam krediyle alınır
export const lab = k => (veri().dersler[k + 'L'] ? k + 'L' : null);
export const hocalari = k => { const l = new Map(); for (const [d, hl] of Object.entries(veri().acildi[k] ?? {}).sort(([a], [b]) => donemSirasi(b) - donemSirasi(a))) for (const h of hl) if (!l.has(h)) l.set(h, d); return [...l].map(([ad, son]) => ({ ad, son })); };

// Planlayıcı ve listeler için kısa bilgi
export function ozet(k) {
  const d = veri().dersler[k];
  if (!d) return null;
  const l = lab(k);
  return { kod: k, ad: d.n, kredi: d.k ?? null, akts: d.a ?? null, onkosul: d.o ?? '', ...(l ? { lab: l, labKredi: veri().dersler[l].k ?? 1 } : {}),
    durum: Object.fromEntries('GBY'.split('').map(m => [m, durum(k, m)])), hocalar: hocalari(k).slice(0, 3).map(h => h.ad) };
}

// Tek dersin bütün bilgisi (Ders Bilgisi ekranı)
export function ders(s) {
  const k = kod(s);
  if (!k) return null;
  const d = veri(), y = yerler().get(k) ?? { zorunlu: [], secmeli: [] }, c = d.cizelge[k];
  return { ...(ozet(k) ?? { kod: k, ad: '', kredi: null, akts: null, onkosul: '', durum: Object.fromEntries('GBY'.split('').map(m => [m, durum(k, m)])), hocalar: [] }), icerik: d.dersler[k]?.i ?? '', ...y,
    donemler: Object.entries(d.acildi[k] ?? {}).sort(([a], [b]) => donemSirasi(b) - donemSirasi(a))
      .map(([x, hocalar]) => ({ donem: x, ad: donemAdi(x), hocalar, ...(d.gecmis[k]?.[x] ?? {}) })),
    kaynak: c ? d.kaynaklar[c.kaynak] : null, guncel: d.guncel };
}

// Kod ve ada göre arama; kodu aramayla başlayanlar önce
export function ara(q, enCok = 40) {
  const s = duz(q), sozler = String(q ?? '').split(/\s+/).map(duz).filter(Boolean);
  if (s.length < 2) return [];
  const l = [];
  for (const [k, d] of Object.entries(veri().dersler)) {
    const kk = duz(k), n = duz(d.n), puan = kk === s ? 0 : kk.startsWith(s) ? 1 : n.startsWith(s) ? 2 : sozler.every(z => (/^\d+$/.test(z) ? kk.replace(/^\D+/, '').startsWith(z) : (kk + ' ' + n).includes(z))) ? 3 : -1;
    if (puan >= 0) l.push([puan, k]);
  }
  return l.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1], 'tr')).slice(0, enCok).map(([, k]) => ({ kod: k, ad: veri().dersler[k].n, kredi: veri().dersler[k].k ?? null }));
}

// Öğrencinin bölümü ve müfredat sürümü: bölüm adı Ortam'dan ("Yapay Zeka Mühendisliği"), sürüm ilk dönemden ("2025-2026 Güz") seçilir
export function bolum(ad, ilkDonem) {
  const b = veri().bolumler.find(x => duz(x.ad) === duz(ad)) ?? veri().bolumler.find(x => duz(ad).length > 5 && duz(x.ad).startsWith(duz(ad)));
  if (!b) return null;
  const yil = +(/\d{4}/.exec(ilkDonem ?? '')?.[0] ?? 0);
  const uygun = s => { const y = +(/\d{4}/.exec(s.ad)?.[0] ?? 0); return !y || !yil || (/önce/i.test(s.ad) ? yil < y : yil >= y); };
  const s = [...b.surumler].reverse().find(uygun) ?? b.surumler[0];           // en dar "öncesi" sürümü sonda durur
  return { id: b.id, ad: b.ad, on: b.on, fakulte: b.fakulte, kurallar: b.kurallar, surum: s?.ad ?? '', donemler: s?.donemler ?? [], havuz: s?.havuz ?? [] };
}
