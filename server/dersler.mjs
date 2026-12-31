// Ders bilgisi: bütün bölümlerin dersleri, müfredatları, seçmeli listeleri ve derslerin açıldığı dönemler.
// Veri uygulamayla gelir (data/dersler.json; biçimi ve kaynakları scripts/dersler.mjs'in başında), istek yapılmaz.
// Bu dönemin açılan dersleri data/ders-programi.json'dadır ve veri setinin içine de işlenmiştir.
import { oku, degisince } from './veri.mjs';

let yer = null;
export const veri = () => oku('dersler.json');
degisince(() => { yer = null; kodlar = null; });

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

// Lisansüstü ders (ya da lisansüstüne hazırlık dersi): aramada çıkar, planda önerilmez. Bir bölüm onu lisans listesine koyduysa önerilir.
const yalnizLisansustu = k => !!veri().dersler[k]?.l && !yerler().has(k);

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

// Asıl ve tekrar dönemi: { A: ['B'], T: ['G'] }. Bölümün çizelgesi, yoksa müfredat, yoksa kullanıcıların bildirdiği (resmi: yalnızca ilk ikisi)
export function asilTekrar(k, resmi = false) {
  const d = veri(), c = d.cizelge[k], b = (!resmi && d.asil?.[k]) || {}, al = t => 'GBY'.split('').filter(m => c?.[m] === t);
  const A = al('A'), T = al('T'), z = [...new Set((yerler().get(k)?.zorunlu ?? []).filter(y => !y.eski && MEVSIM[y.mevsim]).map(y => y.mevsim))];
  return { A: A.length ? A : z.length ? z : b.A ? [b.A] : [], T: T.length ? T : b.T ? [b.T] : [] };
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
  const n = (yerler().get(k)?.zorunlu ?? []).find(y => y.mevsim === 'N');
  if (c?.[mevsim] === 'A') return { s: 'b', neden: `Bölümün çizelgesinde her ${MEVSIM[mevsim]}` };
  if (acik.length >= 3 && +acik[0].slice(0, 4) >= simdi - 2) return { s: 'b', neden: `${MEVSIM[mevsim]} döneminde en az ${acik.length} kez açılmış, ${son}` };
  if (c?.[mevsim]) return { s: 'o', neden: c[mevsim] === 'T' ? `${MEVSIM[mevsim]} döneminde tekrar dersi olarak açılıyor` : `${MEVSIM[mevsim]} döneminde gerek görülürse açılıyor` };
  const bildirilen = d.asil?.[k];
  if (bildirilen?.A === mevsim) return { s: 'b', neden: 'Asıl dönemi olarak bildirildi' };
  if (bildirilen?.T === mevsim) return { s: 'o', neden: 'Tekrar dönemi olarak bildirildi' };
  if (acik.length) return { s: 'o', neden: `Daha önce açılmış, ${son}` };
  if (c) return { s: 'x', neden: `Bölümün çizelgesinde ${MEVSIM[mevsim]} dönemi yok` };
  if (n && /^TIP /.test(k)) return { s: '?', neden: `${n.bolum} ${n.yil}. sınıf; dönemi okulun sayfasında yazmıyor` };
  return { s: '?', neden: 'Bu dönem için bilgi yok' };
}

// Bu dönem açılmayan dersin sıradaki beklenen dönemi: simdi 'G' ise önce Bahar'a, sonra Yaz'a, sonra gelecek Güz'e bakılır
export function beklenen(k, simdi) {
  const l = ['G', 'B', 'Y', 'G', 'B', 'Y'].slice('GBY'.indexOf(simdi) + 1).slice(0, 3).map(m => ({ mevsim: MEVSIM[m], s: durum(k, m).s }));
  return l.find(x => x.s === 'b') ?? l.find(x => x.s === 'o') ?? null;
}

// Laboratuvarı ayrı kodla açılan ders ("BİL 362" + "BİL 362L"): seçmeli olarak tek seçimle, toplam krediyle alınır
export const lab = k => (veri().dersler[k + 'L'] ? k + 'L' : null);
// Ders programında ders hocası olarak geçen ad mı (unvan, büyük/küçük harf ve Türkçe harf farkı önemsiz)
const adOz = s => String(s ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\b(prof|doc|dr|ogr|uyesi|gor|ars)\b\.?/g, ' ').replace(/[^a-z]+/g, ' ').trim();
let hocaOz = null, hocaKaynak = null;
export function hocaMi(ad) {
  const { acildi } = veri();
  if (hocaKaynak !== acildi) { hocaKaynak = acildi; hocaOz = new Set(Object.values(acildi).flatMap(d => Object.values(d).flat()).map(adOz)); }
  const a = adOz(ad);
  return !!a && hocaOz.has(a);
}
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
  return { ...(ozet(k) ?? { kod: k, ad: '', kredi: null, akts: null, onkosul: '', durum: Object.fromEntries('GBY'.split('').map(m => [m, durum(k, m)])), hocalar: [] }), ...(d.dersler[k]?.l ? { lisansustu: true } : {}), ...(d.dersler[k]?.b ? { bolumler: d.dersler[k].b } : {}), icerik: d.dersler[k]?.i ?? '', ...(d.asil?.[k]?.y && !asilTekrar(k, true).A.length + !asilTekrar(k, true).T.length ? { asilY: d.asil[k].y.filter(t => !asilTekrar(k, true)[t].length) } : {}), asil: Object.fromEntries(Object.entries(asilTekrar(k)).map(([t, l]) => [t, l.map(m => MEVSIM[m])])), ...y,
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
  return l.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1], 'tr')).slice(0, enCok).map(([, k]) => ({ kod: k, ad: veri().dersler[k].n, kredi: veri().dersler[k].k ?? null, ...(veri().dersler[k].l ? { lisansustu: true } : {}) }));
}

// Planlayıcıda bölümün listesinde olmayan dersler (laboratuvar kodları ayrı çıkmaz, dersiyle birlikte seçilir)
export const planAra = q => ara(q, 60).filter(x => !/\dL$/.test(x.kod) && !yalnizLisansustu(x.kod)).slice(0, 24).map(({ kod: k }) => { const o = ozet(k);
  return { kod: k, ad: o.ad, kredi: o.kredi, ...(o.lab ? { lab: o.lab, labKredi: o.labKredi } : {}), durum: o.durum, hocalar: o.hocalar.slice(0, 1) }; });

// Müfredattaki seçmeli ve ikinci yabancı dil yerleri: "ASD – 1", "BSD3", "Bilim SD", "FSD", "ÜSD-2", "İYD - 1", "TSD 1" → { tip, no }
export function secmeliYeri(s) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim().toLocaleUpperCase('tr').replace(/ᴱ|\*/g, '').replace(/[–—]/g, '-');
  const m = /^(BİLİM SD|BİLSD|[A-ZÇĞİÖŞÜ]{1,2}SD|SD|DEC|İYD)\s*-?\s*(\d*)$/.exec(t);
  return m ? { tip: m[1] === 'BİLSD' ? 'BİLİM SD' : m[1], no: +m[2] || 0 } : null;
}
export const TIP_ADI = { ASD: 'Alan seçmeli', BSD: 'Bölüm seçmeli', FSD: 'Fakülte seçmeli', ÜSD: 'Üniversite seçmeli', 'BİLİM SD': 'Bilim seçmeli', SSD: 'Serbest seçmeli', SD: 'Seçmeli', TSD: 'Teknik seçmeli', DEC: 'İngilizce bölüm seçmeli' };

// Bir seçmeli türü için aday dersler: bölümün yayımladığı liste; yoksa genel kurala göre öneri (tahmini: true, kesin liste değildir)
export function adaylar(b, tip) {
  const l = b.havuz.filter(h => h.tip === tip || tip === 'DEC' && h.tip === 'BSD' || tip === 'BSD' && h.tip === 'ASD');
  if (l.length) return l.map(h => ({ ad: h.ad ?? (h.no ? `${h.no}. liste` : ''), dersler: h.dersler }));
  const zorunlu = new Set(b.donemler.flatMap(d => d[2].map(c => c[0])));
  const fak = new Set(veri().bolumler.filter(x => x.fakulte === b.fakulte).map(x => x.on));
  const yeni = Object.entries(veri().acildi).filter(([k, d]) => veri().dersler[k] && !zorunlu.has(k) && Object.keys(d).some(x => +x.slice(0, 4) >= 2024)).map(([k]) => k);
  const on = k => k.split(' ')[0], no = k => +(/\d+/.exec(k)?.[0] ?? 0), dil = /^(ALM|ARP|CIN|FRA|İSP|ITA|JAP|RUS|İNG|TÜR|AİT|OEG|TOE)$/;
  const s = tip === 'BSD' || tip === 'ASD' || tip === 'TSD' ? Object.keys(veri().dersler).filter(k => on(k) === b.on && no(k) >= 300 && no(k) < 600 && !zorunlu.has(k) && !yalnizLisansustu(k) && !/\dL$/.test(k))
    : yeni.filter(k => no(k) < 600 && !yalnizLisansustu(k) && !dil.test(on(k)) && !/\dL$/.test(k) && (tip === 'FSD' ? fak.has(on(k)) && on(k) !== b.on && no(k) >= 200 : tip === 'ÜSD' ? !fak.has(on(k)) : on(k) !== b.on));
  return s.length ? [{ ad: '', dersler: s, tahmini: true }] : [];
}

// İkinci yabancı dil: "İspanyolca" → İYD 1–4 sırasıyla dersler (İSP 001…); dil derslerinin adı "İspanyolca I" biçimindedir
const ROMEN = ['I', 'II', 'III', 'IV'];
export const dilDersleri = dil => {
  const a = duz(dil);
  return a.length < 3 ? [] : ROMEN.map(r => Object.keys(veri().dersler).find(k => /\s00[1-4]$/.test(k) && duz(veri().dersler[k].n) === a + r.toLowerCase()) ?? null);
};

// Önkoşul metnindeki dersler; "veya" geçiyorsa biri yeter
export const onkosullar = k => {
  const o = veri().dersler[k]?.o ?? '', l = [...o.matchAll(/([A-ZÇĞİÖŞÜ]{3})\s?(\d{3}[A-Z]?)/g)].map(m => kod(m[1] + m[2])).filter(Boolean);
  return l.length ? { dersler: [...new Set(l)], biri: /veya|ya da|\//i.test(o) } : null;
};

// Öğrencinin bölümü ve müfredat sürümü: bölüm adı Ortam'dan ("Yapay Zeka Mühendisliği"), sürüm ilk dönemden ("2025-2026 Güz") seçilir
export function bolum(ad, ilkDonem) {
  const b = veri().bolumler.find(x => duz(x.ad) === duz(ad)) ?? veri().bolumler.find(x => duz(ad).length > 5 && duz(x.ad).startsWith(duz(ad)));
  if (!b) return null;
  const yil = +(/\d{4}/.exec(ilkDonem ?? '')?.[0] ?? 0);
  const uygun = s => { const y = +(/\d{4}/.exec(s.ad)?.[0] ?? 0); return !y || !yil || (/önce/i.test(s.ad) ? yil < y : yil >= y); };
  const s = [...b.surumler].reverse().find(uygun) ?? b.surumler[0];           // en dar "öncesi" sürümü sonda durur
  return { id: b.id, ad: b.ad, on: b.on, fakulte: b.fakulte, kurallar: b.kurallar, surum: s?.ad ?? '', donemler: s?.donemler ?? [], havuz: s?.havuz ?? [] };
}

// Planlayıcının ders bilgisi: müfredat, transkript ve seçmeli listelerindeki derslerin açılma durumu, hocaları, önkoşulu (istek yok)
export function planBilgisi({ bolumler, curriculum, attempts, current, firstTerm, tercih }) {
  const b = bolumler.filter(Boolean).map(ad => bolum(ad, firstTerm)).find(Boolean) ?? null;
  const tipler = [...new Set(curriculum.flatMap(s => s.courses.map(c => c.tip)).filter(t => t && t !== 'İYD'))];
  const secmeli = {};
  for (const tip of tipler) secmeli[tip] = { ad: TIP_ADI[tip] ?? 'Seçmeli', listeler: b ? adaylar(b, tip) : [] };
  const dil = tercih ? dilDersleri(tercih) : [];
  const kodlar = new Set([...curriculum.flatMap(s => s.courses.flatMap(c => [c.code, c.ders])), ...attempts.map(a => a.code), ...current.map(c => c.code),
    ...Object.values(secmeli).flatMap(s => s.listeler.flatMap(l => l.dersler)), ...dil].filter(Boolean));
  const bilgi = {};
  for (const k of kodlar) {
    const o = ozet(kod(k));
    if (o) bilgi[k] = { ad: o.ad, kredi: o.kredi, ...(o.lab ? { lab: o.lab, labKredi: o.labKredi } : {}), durum: o.durum, hocalar: o.hocalar.slice(0, 2), on: onkosullar(o.kod) };
  }
  return { bolum: b ? { ad: b.ad, surum: b.surum, kurallar: b.kurallar } : null, secmeli, dil: { tercih, dersler: dil }, bilgi };
}
