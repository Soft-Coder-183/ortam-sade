// data/veri-surum.json: ders verisinin sürümü. Uygulamalar main dalındaki bu dosyaya bakar; yeni veri varsa kullanıcıya sorar.
// Ders verisi değişince scripts/program.mjs ve scripts/dersler.mjs kendisi çağırır; elle: node scripts/veri-surum.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data'), HEDEF = path.join(DATA, 'veri-surum.json');
const metin = ad => fs.readFileSync(path.join(DATA, ad), 'utf8').replace(/\r\n/g, '\n');       // git'teki hâli (Windows'ta CRLF gelebilir)
export const ozetler = () => Object.fromEntries(['ders-programi.json', 'dersler.json'].map(ad => [ad, crypto.createHash('sha256').update(metin(ad)).digest('hex')]));
export function surumle() {
  const eski = fs.existsSync(HEDEF) ? JSON.parse(fs.readFileSync(HEDEF, 'utf8')) : { no: 0 }, ozet = ozetler(), p = JSON.parse(metin('ders-programi.json'));
  if (JSON.stringify(eski.ozet) === JSON.stringify(ozet)) return eski;
  const m = { bicim: 1, no: Math.max(eski.no + 1, Math.floor(Date.now() / 1000)), donem: p.term, tarih: p.updated, ozet };
  fs.writeFileSync(HEDEF, JSON.stringify(m, null, 1) + '\n');
  return m;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) console.log(surumle());
