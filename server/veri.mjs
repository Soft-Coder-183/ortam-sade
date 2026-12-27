// Ders verisi (dönem programı ve ders bilgisi): uygulamayla gelir, uygulama yenilenmeden de güncellenebilir.
// Depodaki data/veri-surum.json hangi verinin yeni olduğunu söyler (scripts/veri-surum.mjs yazar). İndirme yalnızca kullanıcı
// "Güncelle" deyince yapılır (POST /api/update/veri): iki dosya GitHub'dan alınır, özetleri denetlenir, .cache/ders-verisi'ne yazılır.
// Uygulamayla gelen veri daha yeniyse (yeni sürüm kurulunca) o kullanılır. Kişisel bilgi gönderilmez; telefonda da aynı kod çalışır.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PAKET = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data'), KLASOR = '.cache/ders-verisi';
const ADRES = 'https://raw.githubusercontent.com/Soft-Coder-183/ortam-sade/main/data/';
const PROGRAM = 'ders-programi.json', DERSLER = 'dersler.json', SURUM = 'veri-surum.json', BICIM = 1;      // BICIM: dosyaların yapısı değişirse artar, eski uygulama yenisini almaz
const HER = 2 * 3600_000;
const oku1 = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const inen = (ad, no) => `${KLASOR}/${no}-${ad}`;

let etkin = null;                       // { m: sürüm bilgisi, indi: indirilmiş mi, icerik: { dosya: veri } }
function kur() {
  if (etkin) return etkin;
  const m = oku1(path.join(PAKET, SURUM));
  try {
    const y = oku1(`${KLASOR}/${SURUM}`);
    if (y.bicim === BICIM && y.no > m.no) {
      const icerik = Object.fromEntries([PROGRAM, DERSLER].map(ad => [ad, oku1(inen(ad, y.no))]));
      return etkin = { m: y, indi: true, icerik };
    }
  } catch {}                            // indirilmiş veri yok ya da yarım kalmış: uygulamayla gelen kullanılır
  return etkin = { m, indi: false, icerik: {} };
}
export const oku = ad => (kur().icerik[ad] ??= oku1(path.join(PAKET, ad)));

const dinleyen = [];
export const degisince = fn => dinleyen.push(fn);      // veriyi bellekte tutan modüller burada boşaltılır

let uzak = null, bakildi = 0, bekleyen = null;
const gecerli = m => m?.bicim === BICIM && Number.isInteger(m.no) && typeof m.donem === 'string' && [PROGRAM, DERSLER].every(ad => /^[0-9a-f]{64}$/.test(m.ozet?.[ad]));
async function al(ad) {
  const r = await fetch(ADRES + ad, { headers: { 'User-Agent': 'ortam-sade-updater' }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`GitHub yanıtı: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
export function denetle(zorla = false) {
  if (!zorla && bakildi && Date.now() - bakildi < HER) return Promise.resolve(durum());
  bekleyen ??= (async () => {
    const m = JSON.parse((await al(SURUM)).toString('utf8'));
    uzak = gecerli(m) ? m : null;       // yapısı değişmiş veri: yeni sürümü bekler
    bakildi = Date.now();
    return durum();
  })().finally(() => { bekleyen = null; });
  return bekleyen;
}
// yeni: GitHub'da daha yeni ders verisi var · acil: dönemin açılan dersleri de değişmiş (öne çıkarılır, bildirim gider)
export function durum() {
  const { m } = kur(), yeni = !!uzak && uzak.no > m.no;
  return { yeni, acil: yeni && uzak.ozet[PROGRAM] !== m.ozet[PROGRAM], no: yeni ? uzak.no : m.no, donem: yeni ? uzak.donem : m.donem,
    tarih: yeni ? uzak.tarih : m.tarih, bakildi: bakildi || null };
}

const ozet = async b => Buffer.from(await crypto.subtle.digest('SHA-256', b)).toString('hex');
let isleniyor = null;
export function uygula() { return isleniyor ??= indir().finally(() => { isleniyor = null; }); }
async function indir() {
  const d = await denetle(true);
  if (!d.yeni) return { ok: true, ...d };
  const m = uzak, b = await Promise.all([PROGRAM, DERSLER].map(al)), icerik = {};
  for (const [i, ad] of [PROGRAM, DERSLER].entries()) {
    if (await ozet(b[i]) !== m.ozet[ad]) throw new Error('İndirilen veri doğrulanamadı, eskisi kullanılıyor. Birkaç dakika sonra yeniden dene.');
    icerik[ad] = JSON.parse(b[i].toString('utf8'));
  }
  if (!icerik[PROGRAM].courses?.length || !icerik[PROGRAM].term || !icerik[DERSLER].dersler || !icerik[DERSLER].acildi) throw new Error('İndirilen veri eksik, eskisi kullanılıyor.');
  const eski = kur();
  fs.mkdirSync(KLASOR, { recursive: true });
  [PROGRAM, DERSLER].forEach((ad, i) => fs.writeFileSync(inen(ad, m.no), b[i]));
  fs.writeFileSync(`${KLASOR}/${SURUM}`, JSON.stringify(m));      // en son: yarıda kalırsa eski veri kullanılır
  etkin = { m, indi: true, icerik };
  if (eski.indi) for (const ad of [PROGRAM, DERSLER]) try { fs.rmSync(inen(ad, eski.m.no), { force: true }); } catch {}
  for (const fn of dinleyen) fn();
  return { ok: true, ...durum() };
}
