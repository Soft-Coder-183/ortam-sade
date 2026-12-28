// Ders geçmişi: Ortam'daki ders sayfalarında görülen önceki dönemler (not dağılımı, geçme ortalaması) ve bu dönemin hocası.
// Dönem değişince Ortam bu sayfaları kaldırır; bir kez açılan dersin bilgisi Ders Bilgisi'nde kalsın diye burada tutulur.
// Kişisel not, ad ya da numara yazılmaz. Yine de hangi derslerin alındığını gösterdiği için diğer kayıtlar gibi şifrelidir
// ve başka öğrenci girince silinir (api.mjs claimOwner).
// Biçim: { "BİL 211": { ad, i: okunmuş ders sayfasının numarası, d: { "2025B": { h: [hocalar], ort, d: [AA…FF sayıları] } } } }
import fs from 'node:fs/promises';
import * as vault from './vault.mjs';
import * as dersler from './dersler.mjs';

const FILE = '.cache/ders-gecmisi.json';
export const HARFLER = ['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FF'];
let okuma = null;                 // kayıt bir kez okunur, sonra bellekte tutulur
export const oku = () => (okuma ??= vault.read(FILE).then(x => x ?? {}));
let yazma = Promise.resolve();       // aynı anda gelen sayfalar dosyaya sırayla yazılır: eskisi yenisinin üstüne geçmez
const sirala = fn => { const p = yazma.then(fn); yazma = p.catch(() => {}); return p; };
export async function sil() { okuma = Promise.resolve({}); await sirala(() => fs.rm(FILE, { force: true })); }
// Bu ders sayfası daha önce okundu mu: geçmiş dönemler değişmediği için form doldurulurken yeniden istenmez
export const okundu = (kayit, kod, id) => !!id && kayit[dersKodu(kod)]?.i === String(id);

const duz = s => String(s ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
// "Dr. Öğr. Üyesi Ad SOYAD" ile "AD SOYAD" aynı kişidir: listede zaten varsa eklenmez
export const hocaEkle = (liste, yeni) => { const l = [...liste]; for (const h of yeni) if (h && !l.some(x => duz(h).endsWith(duz(x)) || duz(x).endsWith(duz(h)))) l.push(h); return l; };

// Şube numarası atılmış ders kodu, veri setindeki yazımıyla ("BİL 214.2", "BİL214" → "BİL 214"); orada yoksa boşluklu büyük harf
export const dersKodu = s => { const k = String(s ?? '').trim().replace(/\.\d+$/, ''); return dersler.kod(k) ?? k.toLocaleUpperCase('tr').replace(/^(\p{L}+)\s*(\d)/u, '$1 $2'); };
const sayi = s => { const m = /^\d+$/.exec(String(s ?? '').trim()); return m ? +m[0] : 0; };
// Ortam'daki satır: "Öğretim Yılı" 2025 ve "Öğretim Dönemi" Bahar → 2025B (2025-2026 Bahar)
export function satir(r) {
  const yil = /\d{4}/.exec(r['Öğretim Yılı'] ?? '')?.[0], mevsim = /güz|bahar|yaz/i.exec(String(r['Öğretim Dönemi'] ?? '').toLocaleLowerCase('tr'))?.[0];
  if (!yil || !mevsim) return null;
  const d = HARFLER.map(h => sayi(r[h])), o = String(r['Geçme Ortalaması'] ?? '').trim().replace(',', '.');
  const ort = /^[0-4](\.\d+)?$/.test(o) && +o > 0 && +o <= 4 ? +o : HARFLER.includes(o) ? o : null;
  return [yil + { güz: 'G', bahar: 'B', yaz: 'Y' }[mevsim], { ...(ort ? { ort } : {}), ...(d.some(Boolean) ? { d } : {}), ...(r.hocalar?.length ? { h: r.hocalar } : {}) }];
}

// Ders sayfaları kayda işlenir. dersList: [{ kod, ad, id, veri: ortam.course() çıktısı }]; donem: bu dersin alındığı dönem ("2026G") ya da null
export async function isle(dersList, donem) {
  const kayit = await oku(), once = JSON.stringify(kayit);
  for (const { kod, ad, id, veri } of dersList) {
    const k = dersKodu(kod), x = kayit[k] ?? { ad: ad ?? '', d: {} };
    for (const r of veri.history ?? []) { const s = satir(r); if (s) { const h = hocaEkle(x.d[s[0]]?.h ?? [], s[1].h ?? []); x.d[s[0]] = { ...x.d[s[0]], ...s[1], ...(h.length ? { h } : {}) }; } }
    if (donem && veri.instructor) x.d[donem] = { ...x.d[donem], h: hocaEkle(x.d[donem]?.h ?? [], [veri.instructor]) };
    // Dönemi bilinmediği için hocası yazılamayan sayfa okunmuş sayılmaz
    if (id && veri.history?.length && (donem || !veri.instructor)) x.i = String(id);
    if (Object.keys(x.d).length) kayit[k] = x;
  }
  if (JSON.stringify(kayit) !== once) await sirala(async () => { await fs.mkdir('.cache', { recursive: true }); await vault.write(FILE, kayit); });
}

const MEVSIM = { G: 'Güz', B: 'Bahar', Y: 'Yaz' };
// Dersin bilgisine (dersler.ders) kullanıcının kayıtlarındaki dönemler eklenir. Veri setinde olmayan ders de kayıttan gösterilir.
export function birlestir(d, k, tum) {
  const x = tum[k];
  if (!x) return d;
  const out = d ? { ...d, durum: { ...d.durum } } : { kod: k, ad: x.ad, kredi: null, akts: null, onkosul: '', icerik: '', zorunlu: [], secmeli: [], hocalar: [], kaynak: null, guncel: dersler.veri().guncel, durum: Object.fromEntries('GBY'.split('').map(m => [m, { s: '?', neden: 'Bu dönem için bilgi yok' }])) };
  const m = new Map((d?.donemler ?? []).map(y => [y.donem, y]));
  for (const [don, y] of Object.entries(x.d)) {
    const e = m.get(don) ?? { donem: don, ad: dersler.donemAdi(don), hocalar: [] };
    m.set(don, { ...e, hocalar: hocaEkle(e.hocalar, y.h ?? []), ...(y.ort ? { ort: y.ort } : {}), ...(y.d ? { d: y.d } : {}) });
  }
  out.donemler = [...m.values()].sort((a, b) => dersler.donemSirasi(b.donem) - dersler.donemSirasi(a.donem));
  for (const s of 'GBY') {
    const son = out.donemler.find(y => y.donem[4] === s);
    if (son && /[x?]/.test(out.durum[s].s)) out.durum[s] = { s: 'o', neden: `Daha önce açılmış, son açıldığı ${MEVSIM[s]}: ${son.ad}` };
  }
  return out;
}

// Not Görüntüleme'den öğrencinin harfleri: { "BİL 211 2025B": "BB" }. Bütünlemesi süren FF kesin değildir, alınmaz (plan.notDurumu).
export function harflerim(notlar) {
  const out = {}, l = (notlar?.liste ?? []).map(t => [dersler.donemAnahtari(t.term), t.courses]).filter(([d]) => d);
  const son = l.map(([d]) => d).sort((a, b) => dersler.donemSirasi(b) - dersler.donemSirasi(a))[0], bekleyen = Object.values(notlar?.buDonem ?? {}).some(x => x.not === 'FF' && !x.kesin);
  for (const [donem, dl] of l) for (const c of dl) {
    const h = String(c.grade ?? '').trim().toUpperCase();
    if (HARFLER.includes(h) && !(h === 'FF' && donem === son && bekleyen)) out[`${dersKodu(c.code)} ${donem}`] = h;
  }
  return out;
}

// Gönderme formunun satırları: veri setinde henüz olmayan bilgiler (yeniden eskiye) ve öğrencinin dersi aldığı, notu belli dönemler (hf)
export function satirlar(tum, harfler = {}) {
  const v = dersler.veri(), out = [];
  for (const [kod, x] of Object.entries(tum)) for (const [donem, y] of Object.entries({ ...Object.fromEntries(Object.keys(harfler).filter(k => k.startsWith(kod + ' ')).map(k => [k.slice(kod.length + 1), {}])), ...x.d })) {
    const hf = harfler[`${kod} ${donem}`], g = v.gecmis[kod]?.[donem], h = v.acildi[kod]?.[donem];
    if (!hf && h && hocaEkle(h, y.h ?? []).length === h.length && (!y.ort || g?.ort) && (!y.d || g?.d)) continue;
    out.push({ kod, donem, h: y.h ?? [], ort: y.ort ?? null, d: y.d ?? null, ...(hf ? { hf } : {}) });
  }
  return out.sort((a, b) => a.kod.localeCompare(b.kod, 'tr') || dersler.donemSirasi(b.donem) - dersler.donemSirasi(a.donem));
}
