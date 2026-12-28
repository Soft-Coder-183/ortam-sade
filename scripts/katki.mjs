// Gelen "Ders bilgisi" e-postalarını denetleyip data/ders-katki.json'a işler, sonra veri setini yeniden üretir (scripts/dersler.mjs).
//   node scripts/katki.mjs --pano            e-postayı kopyala, çalıştır (Windows)
//   node scripts/katki.mjs [dosya…]          metin dosyaları; verilmezse katki/ klasöründeki bütün .txt dosyaları
//   … --onayla BİL211[,MAT101]               bu derslerin bekleyen bilgilerini de al (kaynağına baktıktan sonra)
//   node scripts/katki.mjs --sil BİL211 [2025B]   yanlış girmiş bilgiyi çıkar
//   … --deneme                               yalnızca ne olacağını yaz
// Aynı bilgi ikinci kez eklenmez; çelişen, tutarsız ya da doğrulanamayan bilgi eklenmez, "BEKLEYEN" diye yazılır. Metin yalnızca veri olarak okunur.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as dersler from '../server/dersler.mjs';
import * as program from '../server/program.mjs';
import { coz, SISTEM, ZORLUK } from '../server/ders-katki.mjs';
import { HARFLER, hocaEkle } from '../server/ders-gecmisi.mjs';

const KATSAYI = [4, 3.5, 3, 2.5, 2, 1.5, 1], topla = l => l.reduce((a, b) => a + b, 0), ayni = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Geçenlerin ortalaması dağılımla uyuşuyor mu (harfse ya da sayıysa yarım not payla)
function ortTutar(ort, d) {
  const gecen = topla(d.slice(0, 7));
  if (!gecen) return true;
  const g = topla(d.slice(0, 7).map((n, i) => n * KATSAYI[i])) / gecen, o = typeof ort === 'number' ? ort : KATSAYI[HARFLER.indexOf(ort)] ?? 0;
  return Math.abs(g - o) <= 0.75;
}

// Harf başına en düşük ve en yüksek puan ({ BB: [72, 78] }) birbiriyle ve AA sınırıyla tutarlı mı? Dönen: neden ya da null
function harfCelisir(p, a) {
  const l = HARFLER.filter(h => p?.[h]);
  for (let i = 1; i < l.length; i++) if (p[l[i]][1] >= p[l[i - 1]][0]) return `${p[l[i]][1]} ile ${l[i]}, ${p[l[i - 1]][0]} ile ${l[i - 1]} alınmış`;
  if (a && p?.AA && p.AA[0] < a[0]) return `AA sınırı ${a.join('-')} denmiş, ${p.AA[0]} ile AA alınmış`;
  const alt = l.find(h => h !== 'AA');
  return a && alt && p[alt][1] >= a[1] ? `AA sınırı ${a.join('-')} denmiş, ${p[alt][1]} ile ${alt} alınmış` : null;
}

// katki yerinde değişir. Dönen: { eklenen: [], ayni: sayı, bekleyen: [] }
export function birlestir(katki, satirlar, { onayla = new Set() } = {}) {
  const r = { eklenen: [], ayni: 0, bekleyen: [] }, v = dersler.veri(), p = program.get(), buDonem = dersler.donemAnahtari(p.term);
  const bilinen = [...new Set([...Object.values(v.acildi), ...Object.values(katki)].flatMap(x => Object.values(x).flatMap(y => (Array.isArray(y) ? y : y.h ?? []))))];
  const taniyor = h => hocaEkle(bilinen, [h]).length === bilinen.length;
  for (const x of satirlar) {
    const { kod: k, donem: don } = x, zorla = onayla.has(k), nerede = k + (don ? `, ${dersler.donemAdi(don)}` : '');
    const bekle = neden => r.bekleyen.push(`${nerede}: ${neden}`), ekle = ne => r.eklenen.push(`${nerede}: ${ne}`);
    if (x.not) bekle(`not (elle bakılır): ${x.not}`);
    if (!dersler.kod(k) && !zorla) { bekle('bu kodda ders bilinmiyor'); continue; }
    if (don && dersler.donemSirasi(don) > dersler.donemSirasi(buDonem) && !zorla) { bekle('dönem henüz gelmedi'); continue; }
    if (x.A || x.T) {
      const res = dersler.asilTekrar(k, true), e = katki[k]?._ ?? {};
      for (const t of ['A', 'T']) if (x[t]) {
        const ad = t === 'A' ? 'asıl dönemi' : 'tekrar dönemi';
        if (res[t].includes(x[t]) || e[t] === x[t]) r.ayni++;
        else if (!zorla && (res[t].length || e[t])) bekle(`${ad} ${x[t]} denmiş, bizde ${(res[t].length ? res[t] : [e[t]]).join('/')}`);
        else { ((katki[k] ??= {})._ ??= {})[t] = x[t]; ekle(`${ad} ${x[t]}`); }
      }
    }
    if (!don) continue;
    const e = { ...katki[k]?.[don] }, once = JSON.stringify(e), resmi = v.acildi[k]?.[don] ?? [], sube = don === buDonem ? p.courses.find(c => dersler.kod(c.c) === k)?.s.length : null;
    let yeniDonem = !v.acildi[k]?.[don] && !katki[k]?.[don], takildi = false;
    const tut = neden => { bekle(neden); takildi = true; };
    for (const h of x.h) {
      const l = [...resmi, ...(e.h ?? [])];
      if (l.length && hocaEkle(l, [h]).length === l.length) { r.ayni++; continue; }
      if (!zorla && !x.o && !taniyor(h)) tut(`hoca tanınmıyor: ${h}`);
      else if (!zorla && !x.o && resmi.length && don === buDonem) tut(`hoca ${h} denmiş, okulun programında ${resmi.join(', ')}`);
      else { e.h = hocaEkle(e.h ?? [], [h]); ekle(`hoca ${h}`); }
    }
    if (x.d) {
      const t = topla(x.d);
      if (ayni(e.d, x.d)) r.ayni++;
      else if (!zorla && t > 800) tut(`not dağılımında ${t} öğrenci var`);
      else if (!zorla && x.ort !== null && !ortTutar(x.ort, x.d)) tut(`ortalama ${x.ort} not dağılımıyla uyuşmuyor`);
      else if (!zorla && e.d && !(x.o && (!e.o || t >= topla(e.d)))) tut(`not dağılımı çelişiyor: gelen ${x.d.join(' ')}, bizde ${e.d.join(' ')}`);
      else { ekle(e.d ? 'not dağılımı yenilendi' : 'not dağılımı'); e.d = x.d; if (x.o) e.o = 1; else delete e.o; if (e.ort !== undefined && x.ort !== null) e.ort = x.ort; }
    }
    if (x.ort !== null) {
      if (e.ort === x.ort) r.ayni++;
      else if (!zorla && e.d && !ortTutar(x.ort, e.d)) { if (!takildi) tut(`ortalama ${x.ort} not dağılımıyla uyuşmuyor`); }
      else if (!zorla && e.ort !== undefined && !x.o) tut(`ortalama çelişiyor: gelen ${x.ort}, bizde ${e.ort}`);
      else if (!takildi || zorla) { e.ort = x.ort; ekle(`ortalama ${x.ort}`); }
    }
    if (x.n) {
      const t = e.d && topla(e.d), son = e.n && [Math.max(e.n[0], x.n[0]), Math.min(e.n[1], x.n[1])];
      if (ayni(e.n, x.n) || (e.n && ayni(son, e.n))) r.ayni++;
      else if (!zorla && t && (t < x.n[0] * 0.8 || t > x.n[1] * 1.2)) tut(`öğrenci sayısı ${x.n.join('-')} denmiş, not dağılımında ${t} kişi var`);
      else if (!zorla && x.n[1] > 800) tut(`öğrenci sayısı ${x.n.join('-')}`);
      else if (!zorla && e.n && son[0] > son[1]) tut(`öğrenci sayısı çelişiyor: gelen ${x.n.join('-')}, bizde ${e.n.join('-')}`);
      else { e.n = e.n && !zorla ? son : x.n; ekle(`öğrenci ${e.n.join('-')}`); }                 // aralıklar kesişiyorsa daralır
    }
    if (x.s) {
      if (e.s === x.s || sube === x.s) r.ayni++;
      else if (!zorla && (e.s || sube)) tut(`şube sayısı ${x.s} denmiş, bizde ${e.s ?? sube}`);
      else { e.s = x.s; ekle(`${x.s} şube`); }
    }
    if (x.K || x.a !== null || x.hf) {                        // harf sınırları hocaya göre: e.S = { hoca: { K, a, p } }
      const h = [...resmi, ...(e.h ?? [])].find(y => hocaEkle([y], x.h).length === 1);
      if (!h) tut('harf sınırları, hocası onaylanınca eklenir');
      else {
        const q = { ...e.S?.[h] }, ilk = JSON.stringify(q);
        if (x.K) {
          if (q.K === x.K) r.ayni++;
          else if (!zorla && q.K) tut(`harf sistemi ${SISTEM[x.K]} denmiş, bizde ${SISTEM[q.K]}`);
          else { q.K = x.K; ekle(`${h}: harf sistemi ${SISTEM[x.K]}`); }
        }
        if (x.a !== null) {                                       // tahmin: yakın olanlar aralık olur
          const y = q.a && !zorla ? [Math.min(q.a[0], x.a), Math.max(q.a[1], x.a)] : [x.a, x.a], c = !zorla && harfCelisir(q.p, y);
          if (ayni(y, q.a)) r.ayni++;
          else if (!zorla && x.a < 40) tut(`AA sınırı ${x.a}`);
          else if (!zorla && y[1] - y[0] > 6) tut(`AA sınırı çelişiyor: gelen ${x.a}, bizde ${q.a.join('-')}`);
          else if (c) tut(c);
          else { q.a = y; ekle(`${h}: AA sınırı ${x.a}`); }
        }
        if (x.hf) {                                               // tek tek puan saklanmaz, harfin aralığı genişler
          const b = q.p?.[x.hf], y = { ...q.p, [x.hf]: b ? [Math.min(b[0], x.p), Math.max(b[1], x.p)] : [x.p, x.p] }, c = !zorla && harfCelisir(y, q.a);
          if (ayni(y, q.p)) r.ayni++;
          else if (c) tut(c);
          else { q.p = Object.fromEntries(HARFLER.filter(h => y[h]).map(h => [h, y[h]])); ekle(`${h}: ${x.hf} aralığı ${[...new Set(y[x.hf])].join('-')}`); }
        }
        if (JSON.stringify(q) !== ilk) e.S = { ...e.S, [h]: q };
      }
    }
    if (x.z !== null) {                                       // zorluk oyları: e.Z = { rastgele kod: 1-5 }; aynı kodun oyu ders başına bir kez sayılır
      const ad = ZORLUK[x.z - 1].toLocaleLowerCase('tr');
      if (!x.oy && !zorla) tut(`zorluk ${ad} denmiş ama oy kodu yok, aynı kişinin ikinci oyu olabilir`);
      else if (x.oy && e.Z?.[x.oy] === x.z) r.ayni++;
      else {
        const oy = x.oy || randomBytes(4).toString('hex');
        for (const [d2, y] of Object.entries(katki[k] ?? {})) if (d2 !== don && y.Z?.[oy]) { delete y.Z[oy]; if (!Object.keys(y.Z).length) delete y.Z; }      // oy başka döneme taşındı
        ekle(e.Z?.[oy] ? `zorluk oyu değişti: ${ad}` : `zorluk ${ad}`);
        e.Z = { ...e.Z, [oy]: x.z };
      }
    }
    const veriVar = x.h.length || x.d || x.ort !== null || x.n || x.s || x.K || x.a !== null || x.hf || x.z !== null;
    if (JSON.stringify(e) !== once) (katki[k] ??= {})[don] = e;
    else if (yeniDonem && !veriVar) { (katki[k] ??= {})[don] = {}; ekle('bu dönem açılmış'); }
    else if (!veriVar) r.ayni++;
  }
  return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), HEDEF = path.join(KOK, 'data', 'ders-katki.json'), KLASOR = path.join(KOK, 'katki');
  const a = process.argv.slice(2), deneme = a.includes('--deneme'), katki = JSON.parse(fs.readFileSync(HEDEF, 'utf8')), once = JSON.stringify(katki);
  const kodu = s => dersler.kod(s) ?? (console.error('Ders bulunamadı:', s), process.exit(1));
  if (a[0] === '--sil') {
    const k = kodu(a[1]), don = /^(\d{4}[GBY]|_)$/.test(a[2] ?? '') ? a[2] : null;
    if (!katki[k] || (don && !katki[k][don])) { console.error('Kayıtta böyle bir bilgi yok.'); process.exit(1); }
    console.log('Çıkarılan:', k, JSON.stringify(don ? katki[k][don] : katki[k]));
    if (don) delete katki[k][don];
    if (!don || !Object.keys(katki[k]).length) delete katki[k];
  } else {
    const oi = a.indexOf('--onayla'), onayla = new Set(oi < 0 ? [] : (a[oi + 1] ?? '').split(',').filter(Boolean).map(kodu));
    const dosyalar = a.filter((x, i) => !x.startsWith('--') && (oi < 0 || i !== oi + 1));
    const metinler = a.includes('--pano') ? [execFileSync('powershell.exe', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw'], { encoding: 'utf8' })]
      : (dosyalar.length ? dosyalar : fs.existsSync(KLASOR) ? fs.readdirSync(KLASOR).filter(f => f.endsWith('.txt')).sort().map(f => path.join(KLASOR, f)) : []).map(f => fs.readFileSync(f, 'utf8'));
    const g = metinler.map(coz), satirlar = g.flatMap(x => x.satirlar), bozuk = g.flatMap(x => x.bozuk);
    if (!satirlar.length && !bozuk.length) { console.error('Gelen bilgi bulunamadı. E-postanın metnini kopyalayıp --pano ile çalıştır ya da katki/ klasörüne .txt olarak koy.'); process.exit(1); }
    const r = birlestir(katki, satirlar, { onayla });
    console.log(`${satirlar.length} satır okundu: ${r.eklenen.length} yeni bilgi, ${r.ayni} bilgi zaten vardı, ${r.bekleyen.length} bekleyen, ${bozuk.length} okunamayan`);
    for (const x of r.eklenen) console.log('  + ' + x);
    for (const x of r.bekleyen) console.log('  BEKLEYEN  ' + x);
    for (const x of bozuk) console.log(`  OKUNAMADI  ${x.metin} (${x.neden})`);
  }
  if (JSON.stringify(katki) === once) console.log('Veri değişmedi.');
  else if (deneme) console.log('Deneme: dosyaya yazılmadı.');
  else {
    const s = Object.keys(katki).sort((x, y) => x.localeCompare(y, 'tr')).map(k => `${JSON.stringify(k)}: {\n${Object.entries(katki[k]).sort(([x], [y]) => x.localeCompare(y)).map(([d, b]) => `  ${JSON.stringify(d)}: ${JSON.stringify(b)}`).join(',\n')}\n}`);
    fs.writeFileSync(HEDEF, s.length ? `{\n${s.join(',\n')}\n}\n` : '{}\n');
    console.log('Yazıldı: data/ders-katki.json. Veri seti yeniden üretiliyor…');
    execFileSync(process.execPath, [path.join(KOK, 'scripts', 'dersler.mjs')], { stdio: ['ignore', 'ignore', 'inherit'] });
    console.log('Bitti. Değişiklikleri gözden geçir (git diff data/), commit\'le.');
  }
}
