// Gelen "Ders bilgisi" e-postalarını denetleyip data/ders-katki.json'a işler, sonra veri setini yeniden üretir (scripts/dersler.mjs).
//   node scripts/katki.mjs --pano            e-postayı kopyala, çalıştır (Windows)
//   node scripts/katki.mjs [dosya…]          metin dosyaları; verilmezse katki/ klasöründeki bütün .txt dosyaları
//   … --onayla BİL211[,MAT101]               bu derslerin bekleyen bilgilerini de al (kaynağına baktıktan sonra)
//   node scripts/katki.mjs --sil BİL211 [2025B]   yanlış girmiş bilgiyi çıkar
//   node scripts/katki.mjs --bekleyen        çelişen bilgiler ve kaçar kişinin gönderdiği
//   node scripts/katki.mjs --sec BİL211 2025B ort 2   listedeki 2. değeri seç (dönem yoksa _)
//   … --deneme                               yalnızca ne olacağını yaz
// Kimin ne dediği adsız kodlarla data/ders-bekleyen.json'da birikir: iki kişi aynısını gönderince bilgi kesinleşir, çelişkide çoğunluk kazanır,
// eşitlikte "BEKLEYEN" yazılır. Tutarsız ya da tanınmayan bilgi eklenmez. Metin yalnızca veri olarak okunur.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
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

// Kimin ne dediği: havuz = { ders: { dönem: { alan: [[değer, [kodlar]]] } } }. Kod kişiyi göstermez (ders başına rastgele); kodsuz gelenler (1.27 ve öncesi)
// 'eski' adıyla tek kişi, bu düzenden önce girmiş bilgi '*' sayılır. Bekleyen hoca adı açık yazılmaz, özeti tutulur.
const kisi = (l, v, uyar) => new Set(l.filter(g => uyar(g[0], v)).flatMap(g => g[1])).size;
const kesisir = (a, b) => Math.max(a[0], b[0]) <= Math.min(a[1], b[1]), yakin = (a, b) => Math.max(a[1], b[1]) - Math.min(a[0], b[0]) <= 6;
const ozet = (k, h) => 'h#' + createHash('sha256').update(k + h.toLocaleLowerCase('tr')).digest('hex').slice(0, 16);
function isaretle(o, alan, kesin) {
  const y = (o.y ?? []).filter(x => x !== alan);
  if (!kesin) y.push(alan);
  if (y.length) o.y = y.sort(); else delete o.y;
}
const yaziyla = v => (Array.isArray(v) ? [...new Set(v)].length === 1 || v.length === 2 ? [...new Set(v)].join('-') : v.join(' ') : SISTEM[v] ?? v);

// Birden çok değeri olan alanlar, okunur satırlar olarak
export function celisenler(havuz) {
  const l = [];
  for (const [k, dl] of Object.entries(havuz)) for (const [don, G] of Object.entries(dl)) for (const [alan, g] of Object.entries(G))
    if (g.length > 1) l.push(`${k} ${don} ${alan}: ${g.map((x, i) => `${i + 1}) ${yaziyla(x[0])} (${x[1].length} kişi)`).join('  ')}`);
  return l;
}
// Elle seçim: havuzdaki sıra'ncı değer kesinleşir, ötekiler atılır
export function sec(katki, havuz, k, don, alan, sira) {
  const g = havuz[k]?.[don]?.[alan]?.[sira - 1];
  if (!g || /^h[:#]/.test(alan)) throw new Error('Böyle bir bekleyen yok; --bekleyen ile listeye bak.');
  const e = ((katki[k] ??= {})[don] ??= {}), [, t, h] = /^([Ka]):(.+)$/.exec(alan) ?? [], o = t ? ((e.S ??= {})[h] ??= {}) : e;
  if (alan === 'd' && !g[1].includes('*')) delete e.o;
  o[t ?? alan] = g[0];
  isaretle(o, t ?? alan, true);
  havuz[k][don][alan] = [g];
}

// katki ve havuz yerinde değişir. Dönen: { eklenen: [], ayni: sayı, bekleyen: [] }
export function birlestir(katki, satirlar, { onayla = new Set(), havuz = {} } = {}) {
  const r = { eklenen: [], ayni: 0, bekleyen: [] }, v = dersler.veri(), p = program.get(), buDonem = dersler.donemAnahtari(p.term);
  const bilinen = [...new Set([...Object.values(v.acildi), ...Object.values(katki)].flatMap(x => Object.values(x).flatMap(y => (Array.isArray(y) ? y : y.h ?? []))))];
  const taniyor = h => hocaEkle(bilinen, [h]).length === bilinen.length;
  for (const x of satirlar) {
    const { kod: k, donem: don } = x, zorla = onayla.has(k), nerede = k + (don ? `, ${dersler.donemAdi(don)}` : ''), kim = x.oy || 'eski';
    const bekle = neden => r.bekleyen.push(`${nerede}: ${neden}`), ekle = ne => r.eklenen.push(`${nerede}: ${ne}`);
    // Bir alana gelen değer. o: bilginin durduğu nesne, t: alanı, ad: havuzdaki adı. Dönen: yazılacaksa true (değeri çağıran yazar)
    const oyla = (donemi, o, t, yeni, { ad = t, ne, uyar = ayni, ortam = x.o, tut = bekle, engel = null } = {}) => {
      const G = ((havuz[k] ??= {})[donemi] ??= {}), eski = o[t];
      if (zorla) { G[ad] = [[yeni, ['*']]]; isaretle(o, t, true); if (ayni(eski, yeni)) r.ayni++; return !ayni(eski, yeni); }
      const l = G[ad] ??= [];
      if (eski !== undefined && !l.some(g => uyar(g[0], eski))) l.push([eski, ['*']]);
      const korunan = e => eski !== undefined && o.o && !x.o && uyar(e, eski);                    // Ortam'dan geleni aynı kişinin elle yazdığı silmez
      if (x.oy) for (const g of l) if (!uyar(g[0], yeni) && !korunan(g[0])) g[1] = g[1].filter(c => c !== x.oy);        // fikir değiştirdi
      const g = l.find(g => ayni(g[0], yeni));
      if (!g) l.push([yeni, [kim]]); else if (!g[1].includes(kim)) g[1].push(kim);
      G[ad] = l.filter(g => g[1].length);
      const yn = kisi(G[ad], yeni, uyar), en = eski === undefined ? 0 : kisi(G[ad], eski, uyar), rakip = G[ad].some(g => !uyar(g[0], yeni));
      if (eski !== undefined && uyar(eski, yeni)) {
        if (yn >= 2 || (ortam && !rakip)) isaretle(o, t, true);
        r.ayni++;
        return false;
      }
      const neden = engel?.();                                   // başka bir bilgiyle uyuşmuyor: sayılır ama bizdekini kuşkulu yapmaz
      const ustun = yn > en || (ortam && !o.o && en <= 1 && eski !== undefined && t !== 'n');
      if (ustun && neden) { tut(neden); return false; }
      if (ustun) { isaretle(o, t, yn >= 2 || (ortam && !rakip)); return true; }
      if (!neden) isaretle(o, t, en >= 2);
      if (yn === en) tut(neden && t === 'ort' ? neden : `${ne} çelişiyor: gelen ${yaziyla(yeni)}, bizde ${yaziyla(eski)} (${yn}'er kişi)`);
      return false;
    };
    if (x.not) bekle(`not (elle bakılır): ${x.not}`);
    if (!dersler.kod(k) && !zorla) { bekle('bu kodda ders bilinmiyor'); continue; }
    if (don && dersler.donemSirasi(don) > dersler.donemSirasi(buDonem) && !zorla) { bekle('dönem henüz gelmedi'); continue; }
    if (x.A || x.T) {
      const res = dersler.asilTekrar(k, true), e = { ...katki[k]?._ };
      for (const t of ['A', 'T']) if (x[t]) {
        const ad = t === 'A' ? 'asıl dönemi' : 'tekrar dönemi';
        if (res[t].includes(x[t])) r.ayni++;
        else if (!zorla && res[t].length) bekle(`${ad} ${x[t]} denmiş, bizde ${res[t].join('/')}`);
        else if (oyla('_', e, t, x[t], { ne: ad })) { e[t] = x[t]; ekle(`${ad} ${x[t]}`); }
      }
      if (Object.keys(e).length) (katki[k] ??= {})._ = e;
    }
    if (!don) continue;
    const e = { ...katki[k]?.[don] }, once = JSON.stringify(e), resmi = v.acildi[k]?.[don] ?? [], sube = don === buDonem ? p.courses.find(c => dersler.kod(c.c) === k)?.s.length : null;
    let yeniDonem = !v.acildi[k]?.[don] && !katki[k]?.[don], takildi = false;
    const tut = neden => { bekle(neden); takildi = true; };
    for (const h of x.h) {
      const G = ((havuz[k] ??= {})[don] ??= {}), bizde = (e.h ?? []).find(y => hocaEkle([y], [h]).length === 1), say = ad => { const g = (G[ad] ??= [[1, []]])[0][1]; if (!g.includes(kim)) g.push(kim); return g.length; };
      if (bizde) {
        const alan = `h:${bizde}`;
        if (e.y?.includes(alan) && (say(alan) >= 2 || x.o || zorla)) isaretle(e, alan, true);
        r.ayni++; continue;
      }
      if (resmi.length && hocaEkle(resmi, [h]).length === resmi.length) { r.ayni++; continue; }
      if (!zorla && !x.o && resmi.length && don === buDonem) { tut(`hoca ${h} denmiş, okulun programında ${resmi.join(', ')}`); continue; }
      const oz = ozet(k, h), iki = !zorla && !x.o && !taniyor(h) ? say(oz) >= 2 : zorla || !!x.o;
      if (!iki && !taniyor(h)) { tut(`hoca tanınmıyor: ${h}`); continue; }
      delete G[oz];
      e.h = hocaEkle(e.h ?? [], [h]);
      if (!iki) say(`h:${h}`);
      isaretle(e, `h:${h}`, iki);
      ekle(`hoca ${h}`);
    }
    // Ortam'daki sayfanın daha yeni kopyası (notlar girildikçe öğrenci artar) eskisinin yerine geçer; daha eski kopya sayılmaz
    const t0 = e.d && topla(e.d), t1 = x.d && topla(x.d), ikisi = x.d && x.o && e.o && !ayni(e.d, x.d), tazele = ikisi && t1 >= t0 && (x.ort === null || ortTutar(x.ort, x.d)), bayat = ikisi && t1 < t0;
    if (tazele) for (const t of ['d', 'ort']) if (havuz[k]?.[don]) delete havuz[k][don][t];
    if (x.d) {
      const ort0 = e.ort;
      if (bayat) r.ayni++;
      else if (!zorla && t1 > 800) tut(`not dağılımında ${t1} öğrenci var`);
      else if (!zorla && x.ort !== null && !ortTutar(x.ort, x.d)) tut(`ortalama ${x.ort} not dağılımıyla uyuşmuyor`);
      else {
        if (tazele) { delete e.d; delete e.o; if (x.ort !== null) delete e.ort; }
        if (oyla(don, e, 'd', x.d, { ne: 'not dağılımı', tut, engel: () => (x.ort === null && e.ort !== undefined && !ortTutar(e.ort, x.d) ? `not dağılımı ${x.d.join(' ')} denmiş, ortalama ${e.ort} ile uyuşmuyor` : null) })) {
          ekle(t0 ? 'not dağılımı yenilendi' : 'not dağılımı');
          e.d = x.d; if (x.o) e.o = 1; else delete e.o;
          if (ort0 !== undefined && x.ort !== null && !ortTutar(ort0, x.d)) { delete e.ort; if (havuz[k][don].ort) havuz[k][don].ort = havuz[k][don].ort.filter(g => ortTutar(g[0], x.d)); }      // eski ortalama yeni dağılımla uyuşmuyor
        }
      }
    }
    if (x.ort !== null && !bayat && (!takildi || zorla)) {
      if (oyla(don, e, 'ort', x.ort, { ne: 'ortalama', tut, engel: () => (e.d && !ortTutar(x.ort, e.d) ? `ortalama ${x.ort} not dağılımıyla uyuşmuyor` : null) })) { e.ort = x.ort; ekle(`ortalama ${x.ort}`); }
    }
    if (x.n) {
      const t = e.d && topla(e.d), once = e.n;
      if (!zorla && x.n[1] > 800) tut(`öğrenci sayısı ${x.n.join('-')}`);
      else if (!zorla && t && (t < x.n[0] * 0.8 || t > x.n[1] * 1.2)) tut(`öğrenci sayısı ${x.n.join('-')} denmiş, not dağılımında ${t} kişi var`);
      else if (oyla(don, e, 'n', x.n, { ne: 'öğrenci sayısı', uyar: zorla ? ayni : kesisir, tut })) { e.n = x.n; ekle(`öğrenci ${e.n.join('-')}`); }
      else if (once && !zorla && kesisir(once, x.n)) {                                                   // aralıklar kesişiyorsa daralır
        const son = [Math.max(once[0], x.n[0]), Math.min(once[1], x.n[1])];
        if (!ayni(son, once)) { e.n = son; ekle(`öğrenci ${son.join('-')}`); }
      }
    }
    if (x.s) {
      if (sube === x.s) r.ayni++;
      else if (!zorla && sube) tut(`şube sayısı ${x.s} denmiş, bizde ${sube}`);
      else if (oyla(don, e, 's', x.s, { ne: 'şube sayısı', tut })) { e.s = x.s; ekle(`${x.s} şube`); }
    }
    if (x.K || x.a !== null || x.hf) {                        // harf sınırları hocaya göre: e.S = { hoca: { K, a, p } }; bunları Ortam yazmaz, hep elledir
      const h = [...resmi, ...(e.h ?? [])].find(y => hocaEkle([y], x.h).length === 1);
      if (!h) tut('harf sınırları, hocası onaylanınca eklenir');
      else {
        const q = { ...e.S?.[h] }, ilk = JSON.stringify(q);
        if (x.K && oyla(don, q, 'K', x.K, { ad: `K:${h}`, ne: 'harf sistemi', ortam: false, tut })) { q.K = x.K; ekle(`${h}: harf sistemi ${SISTEM[x.K]}`); }
        if (x.a !== null) {                                       // tahmin: yakın olanlar aralık olur
          const once = q.a, yeni = [x.a, x.a], y = once && yakin(once, yeni) ? [Math.min(once[0], x.a), Math.max(once[1], x.a)] : yeni, c = !zorla && harfCelisir(q.p, y);
          if (!zorla && x.a < 40) tut(`AA sınırı ${x.a}`);
          else if (oyla(don, q, 'a', yeni, { ad: `a:${h}`, ne: 'AA sınırı', uyar: zorla ? ayni : yakin, ortam: false, tut, engel: () => c })) { q.a = yeni; ekle(`${h}: AA sınırı ${x.a}`); }
          else if (once && !zorla && !c && yakin(once, yeni) && !ayni(y, once)) { q.a = y; ekle(`${h}: AA sınırı ${x.a}`); }
        }
        if (x.hf) {                                               // tek tek puan saklanmaz, harfin aralığı genişler; birikir ama gösterilmez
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
  for (const [k, dl] of Object.entries(havuz)) { for (const [d, G] of Object.entries(dl)) if (!Object.keys(G).length) delete dl[d]; if (!Object.keys(dl).length) delete havuz[k]; }
  return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const KOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), HEDEF = path.join(KOK, 'data', 'ders-katki.json'), HAVUZ = path.join(KOK, 'data', 'ders-bekleyen.json'), KLASOR = path.join(KOK, 'katki');
  const a = process.argv.slice(2), deneme = a.includes('--deneme'), katki = JSON.parse(fs.readFileSync(HEDEF, 'utf8')), once = JSON.stringify(katki);
  const havuz = fs.existsSync(HAVUZ) ? JSON.parse(fs.readFileSync(HAVUZ, 'utf8')) : {}, onceHavuz = JSON.stringify(havuz);
  const kodu = s => dersler.kod(s) ?? (console.error('Ders bulunamadı:', s), process.exit(1));
  if (a[0] === '--bekleyen') { for (const x of celisenler(havuz)) console.log(x); process.exit(0); }
  if (a[0] === '--sec') { sec(katki, havuz, kodu(a[1]), a[2], a[3], +a[4]); console.log('Seçildi:', a.slice(1).join(' ')); }
  else if (a[0] === '--sil') {
    const k = kodu(a[1]), don = /^(\d{4}[GBY]|_)$/.test(a[2] ?? '') ? a[2] : null;
    if (!katki[k] || (don && !katki[k][don])) { console.error('Kayıtta böyle bir bilgi yok.'); process.exit(1); }
    console.log('Çıkarılan:', k, JSON.stringify(don ? katki[k][don] : katki[k]));
    if (don) delete katki[k][don];
    if (!don || !Object.keys(katki[k]).length) delete katki[k];
    if (don) delete havuz[k]?.[don]; else delete havuz[k];
  } else {
    const oi = a.indexOf('--onayla'), onayla = new Set(oi < 0 ? [] : (a[oi + 1] ?? '').split(',').filter(Boolean).map(kodu));
    const dosyalar = a.filter((x, i) => !x.startsWith('--') && (oi < 0 || i !== oi + 1));
    const metinler = a.includes('--pano') ? [execFileSync('powershell.exe', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw'], { encoding: 'utf8' })]
      : (dosyalar.length ? dosyalar : fs.existsSync(KLASOR) ? fs.readdirSync(KLASOR).filter(f => f.endsWith('.txt')).sort().map(f => path.join(KLASOR, f)) : []).map(f => fs.readFileSync(f, 'utf8'));
    const g = metinler.map(coz), satirlar = g.flatMap(x => x.satirlar), bozuk = g.flatMap(x => x.bozuk);
    if (!satirlar.length && !bozuk.length) { console.error('Gelen bilgi bulunamadı. E-postanın metnini kopyalayıp --pano ile çalıştır ya da katki/ klasörüne .txt olarak koy.'); process.exit(1); }
    const r = birlestir(katki, satirlar, { onayla, havuz });
    console.log(`${satirlar.length} satır okundu: ${r.eklenen.length} yeni bilgi, ${r.ayni} bilgi zaten vardı, ${r.bekleyen.length} bekleyen, ${bozuk.length} okunamayan`);
    for (const x of r.eklenen) console.log('  + ' + x);
    for (const x of r.bekleyen) console.log('  BEKLEYEN  ' + x);
    for (const x of bozuk) console.log(`  OKUNAMADI  ${x.metin} (${x.neden})`);
  }
  // Satır satır: fark (diff) okunabilsin
  const metin = o => {
    const s = Object.keys(o).sort((x, y) => x.localeCompare(y, 'tr')).map(k => `${JSON.stringify(k)}: {\n${Object.entries(o[k]).sort(([x], [y]) => x.localeCompare(y)).map(([d, b]) => `  ${JSON.stringify(d)}: ${JSON.stringify(b)}`).join(',\n')}\n}`);
    return s.length ? `{\n${s.join(',\n')}\n}\n` : '{}\n';
  };
  if (JSON.stringify(havuz) !== onceHavuz && !deneme) { fs.writeFileSync(HAVUZ, metin(havuz)); console.log('Yazıldı: data/ders-bekleyen.json'); }
  if (JSON.stringify(katki) === once) console.log('Veri değişmedi.');
  else if (deneme) console.log('Deneme: dosyaya yazılmadı.');
  else {
    fs.writeFileSync(HEDEF, metin(katki));
    console.log('Yazıldı: data/ders-katki.json. Veri seti yeniden üretiliyor…');
    execFileSync(process.execPath, [path.join(KOK, 'scripts', 'dersler.mjs')], { stdio: ['ignore', 'ignore', 'inherit'] });
    console.log('Bitti. Değişiklikleri gözden geçir (git diff data/), commit\'le.');
  }
}
