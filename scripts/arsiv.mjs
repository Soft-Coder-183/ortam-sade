// Ders arşivinin (tobbetu.org/arsiv) arama dizinini yeniler: node scripts/arsiv.mjs → data/arsiv.json (yaklaşık 1–2 dakika).
// Arşiv herkese açık bir Google Drive klasörüdür; klasörler anahtarsız "embeddedfolderview" sayfasından okunur. Uygulamada klasörler
// açılınca canlı gelir, bu dizin yalnızca arama ve dosya sayıları içindir. Yeni sürüm çıkarmadan önce çalıştır.
// Dizine girmeyenler: kısayollar, ":" ile başlayan klasörler, .git içi ve derleme artıkları, adında öğrenci/TC numarası olabilecek
// (8 ve daha çok basamaklı sayı) dosyalar. Dizin herkese açık depoda durur; bu dosyalar klasörü açınca yine görünür.
import fs from 'node:fs';
import { klasorOku, KOK, gizliAd } from '../server/arsiv.mjs';

const klasorler = [[KOK, -1, '']], dosyalar = [], kuyruk = [0], gorulen = new Set([KOK]);
let calisan = 0, hata = 0;
async function isci() {
  while (kuyruk.length || calisan) {
    const i = kuyruk.shift();
    if (i === undefined) { await new Promise(r => setTimeout(r, 50)); continue; }
    calisan++;
    try {
      let r;
      for (let d = 0; ; d++) {
        try { r = await klasorOku(klasorler[i][0], fetch); break; }
        catch (e) { if (d >= 3) throw e; await new Promise(ok => setTimeout(ok, 2000 * (d + 1))); }
      }
      for (const x of r) {
        if (x.klasor) {
          if (gorulen.has(x.id) || gizliAd(x.ad)) continue;
          gorulen.add(x.id);
          kuyruk.push(klasorler.push([x.id, i, x.ad]) - 1);
        } else if (!gizliAd(x.ad)) dosyalar.push([x.id, i, x.ad]);
      }
    } catch (e) { hata++; console.error(klasorler[i][2], e.message); }
    calisan--;
  }
}
await Promise.all(Array.from({ length: 8 }, isci));
if (hata) { console.error(`${hata} klasör alınamadı; dizin yazılmadı.`); process.exit(1); }
const gun = new Date().toISOString().slice(0, 10);
const satirlar = l => l.map(x => JSON.stringify(x)).join(',\n');
fs.writeFileSync('data/arsiv.json', `{"guncel":"${gun}","klasorler":[\n${satirlar(klasorler)}\n],"dosyalar":[\n${satirlar(dosyalar)}\n]}\n`);
console.log(`data/arsiv.json: ${klasorler.length} klasör, ${dosyalar.length} dosya, ${(fs.statSync('data/arsiv.json').size / 1024).toFixed(0)} KB`);
