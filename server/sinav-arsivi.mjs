// Sınav yerleri: Ortam sınav takvimini dönemi bitince kapatır. Görülen her takvim burada saklanır; sınavın yeri, saati ya da günü
// değişirse son hâli kalır. Bir dönemin sınavları sonraki dönem bitene kadar durur (hocalar kağıt gösteriminde sınav yerini sorar).
// Diğer kişisel kayıtlar gibi şifrelidir, başka öğrenci girince silinir (api.mjs claimOwner).
// Biçim: { liste: { "2026G|final": { label, exams: { "BİL 214": [sınavlar] } } }, bakildi: { "2026G|final": 1 } }
import fs from 'node:fs/promises';
import * as vault from './vault.mjs';
import * as dersler from './dersler.mjs';

const FILE = '.cache/sinavlar.json';
let okuma = null, sira = Promise.resolve();
const oku = () => (okuma ??= vault.read(FILE).then(x => x ?? { liste: {}, bakildi: {} }));
export async function sil() { okuma = Promise.resolve({ liste: {}, bakildi: {} }); await fs.rm(FILE, { force: true }); }

// Bir günün dönemi ("2026G"). Sınırlar akademik takvimdeki ders başlangıçları: 11 Ocak Bahar, 10 Mayıs Yaz, 14 Eylül Güz (plan.mjs donemSonu)
export function donemi(ts) {
  const [y, m, g] = new Date(ts).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' }).split('-').map(Number), x = m * 100 + g;
  return x >= 914 ? `${y}G` : x >= 510 ? `${y - 1}Y` : x >= 111 ? `${y - 1}B` : `${y - 1}G`;
}

// Takvimi kayda işler. Aynı türde yeniden gelen dersin eski kaydı bütünüyle değişir; yeni kayıtta yer boşsa bilinen yer korunur.
export function isle(kayit, takvim) {
  if (!takvim?.active) return kayit;
  const yeni = new Map();
  for (const x of takvim.exams ?? []) if (x.ts && x.code) {
    const k = `${donemi(x.ts)}|${takvim.active.kind}`;
    if (!yeni.has(k)) yeni.set(k, new Map());
    yeni.get(k).set(x.code, [...(yeni.get(k).get(x.code) ?? []), x]);
  }
  for (const [k, m] of yeni) {
    const g = (kayit.liste[k] ??= { exams: {} });
    g.label = takvim.active.label;
    for (const [kod, l] of m) g.exams[kod] = l.map(x => (x.room ? x : { ...x, room: g.exams[kod]?.find(y => y.ts === x.ts && y.start === x.start)?.room ?? '' }));
  }
  return kayit;
}

const TUR = ['butunleme', 'final', 'ara'];              // aynı dönemde yeniden eskiye
// Ekrandaki takvimin dışında kalan, saklanan sınavlar: [{ ad, label, exams }] yeniden eskiye. Süresi geçen dönemler kayıttan düşer.
export function gecmis(kayit, takvim, now = Date.now()) {
  const simdi = dersler.donemSirasi(donemi(now)), acik = new Set((takvim?.exams ?? []).filter(x => x.ts).map(x => `${donemi(x.ts)}|${takvim.active?.kind}`));
  for (const o of [kayit.liste, kayit.bakildi]) for (const k of Object.keys(o)) if (simdi - dersler.donemSirasi(k.split('|')[0]) > 1) delete o[k];
  return Object.entries(kayit.liste).filter(([k]) => !acik.has(k)).map(([k, g]) => ({ k: k.split('|'), g }))
    .sort((a, b) => dersler.donemSirasi(b.k[0]) - dersler.donemSirasi(a.k[0]) || TUR.indexOf(a.k[1]) - TUR.indexOf(b.k[1]))
    .map(({ k, g }) => ({ ad: dersler.donemAdi(k[0]), label: g.label, exams: Object.values(g.exams).flat().sort((a, b) => a.ts - b.ts || String(a.start).localeCompare(b.start)) }));
}

// Bütünleme takvimi notu girilmiş dersleri de gösterebiliyor: harfi AA–CC olan ders `gecti: 'BB'` ile işaretlenir; listede durur ama
// sıradaki sınav, hatırlatma ve takvim sayılmaz. Kimlerin girebileceği mevzuatta yazmadığı için DC, DD, FF ve notsuz ders işaretlenmez.
const GECTI = /^(AA|BA|BB|CB|CC)$/, kodu = s => String(s ?? '').replace(/\.\d+$/, '').replace(/\s/g, '').toLocaleUpperCase('tr');
export function gecenler(takvim, notlar) {
  if (takvim?.active?.kind !== 'butunleme') return takvim;
  const not = (x, d = donemi(x.ts)) => (notlar?.liste ?? []).filter(t => dersler.donemAnahtari(t.term) === d).flatMap(t => t.courses).find(c => kodu(c.code) === kodu(x.code))?.grade?.trim().toLocaleUpperCase('tr');
  return { ...takvim, exams: takvim.exams.map(x => { const n = x.ts ? not(x) : ''; return GECTI.test(n ?? '') ? { ...x, gecti: n } : x; }) };
}

// Ortam'dan gelen takvime saklananları ekler. onceki: önbellekteki takvim (bu kayıt yokken görülmüş olabilir). sor(tür): o türün sayfası;
// bu dönemde hiç görülmemiş önceki tür (ör. bütünleme açıkken final) dönemde bir kez sorulur, sayfa hâlâ açıksa yerler kurtulur.
export function ekle(takvim, { onceki = null, sor = null, now = Date.now() } = {}) {
  const is = async () => {
    const kayit = await oku(), once = JSON.stringify(kayit);
    isle(kayit, onceki);
    isle(kayit, takvim);
    const d = donemi(now), i = TUR.indexOf(takvim.active?.kind);
    if (sor) for (const t of TUR.slice(i + 1)) {
      const k = `${d}|${t}`;
      if (kayit.liste[k] || kayit.bakildi[k]) continue;
      try { isle(kayit, await sor(t)); kayit.bakildi[k] = 1; } catch { break; }      // Ortam'a ulaşılamadı: sonraki açılışta yeniden
    }
    const g = gecmis(kayit, takvim, now);
    if (JSON.stringify(kayit) !== once) { await fs.mkdir('.cache', { recursive: true }); await vault.write(FILE, kayit); }
    return { ...takvim, gecmis: g };
  };
  return (sira = sira.then(is, is));                    // ekran ve hatırlatma aynı anda isterse sırayla
}
