// Arama motoru: hem arayüz (sayfalar, ayarlar, SSS) hem sunucu (server/ara.mjs: dersler, arşiv, posta…) bu dosyayı kullanır.
// Belgeler ters dizine konur (sözcük -> hangi belgede, hangi alanda). Eşleşme dört kademelidir: aynı sözcük, sözcüğün başı,
// Türkçe ekleri atılmış kök ("sınavlarım" ~ "sınav"), sözcüğün içi; hiçbiri tutmazsa yazım hatası (bir iki harf) hoş görülür.
// Ders kodları nasıl yazılırsa yazılsın aynıdır: "bil214", "BİL 214", "bil-214.2".

const HARF = { ı: 'i', İ: 'i', I: 'i', ş: 's', Ş: 's', ğ: 'g', Ğ: 'g', ü: 'u', Ü: 'u', ö: 'o', Ö: 'o', ç: 'c', Ç: 'c', â: 'a', Â: 'a', î: 'i', Î: 'i', û: 'u', Û: 'u' };
// Boyu değişmeyen sadeleştirme (vurgulamada harf yerleri kaymasın): küçük harf, aksansız, harf/rakam dışı her şey boşluk
export const duz = s => Array.from(String(s ?? ''), c => { const k = HARF[c] ?? c.toLowerCase(); return c.length === 1 && k.length === 1 && /[a-z0-9]/.test(k) ? k : ' '.repeat(c.length); }).join('');
const KOD = /(?<![a-z0-9])([a-z]{3}) {0,2}(\d{3})(?![0-9])/g;
// Metnin sözcükleri; ders kodu ayrıca bitişik hâliyle ("bil214") eklenir
export function sozcukler(s) {
  const d = duz(s), out = d.split(/ +/).filter(Boolean);
  for (const m of d.matchAll(KOD)) out.push(m[1] + m[2]);
  return out;
}

// Akademik kadro: birden çok bölümün sayfasında görünen kişi tek kayıt olur, bölümleri birlikte yazılır. Adı aynı olan iki kişi karışmasın
// diye e-posta ya da (ofis + unvan) da aynı olmalı; ikisi de karşılaştırılamıyorsa unvan yeter. Bağlantı ilk bölümünkidir.
export function kadroBirlestir(kisiler) {
  const ad = p => duz(p.name).trim().replace(/ +/g, ' '), ayni = (a, b) => !!a && a === b;
  const kisi = (a, b) => ad(a) === ad(b) && (ayni(a.email, b.email) || (a.title === b.title && (ayni(a.office, b.office) || (!(a.email && b.email) && !(a.office && b.office)))));
  const l = [];
  for (const p of kisiler) {
    const v = l.find(x => kisi(x, p));
    if (!v) { l.push({ ...p, units: [p.unit] }); continue; }
    if (!v.units.includes(p.unit)) v.units.push(p.unit);
    v.unit = v.units.filter(Boolean).join(', ');
    v.office ||= p.office; v.email ||= p.email;
  }
  return l;
}

// Eş anlamlılar: yazılan söz -> ayrıca aranan sözler (biri yetiyorsa eşleşmiş sayılır)
const ES = [['sinav', 'vize', 'final', 'butunleme', 'midterm', 'exam'], ['odev', 'homework', 'assignment', 'hw'], ['not', 'puan', 'harf'], ['ortalama', 'gano', 'gno', 'yano', 'gpa'],
  ['posta', 'mail', 'eposta', 'webmail', 'email'], ['sifre', 'parola', 'password'], ['ayar', 'ayarlar', 'secenek', 'tercih'], ['tema', 'karanlik', 'gorunum', 'koyu', 'dark'],
  ['staj', 'ortak'], ['hoca', 'ogretim', 'akademisyen', 'kadro'], ['derslik', 'sinif', 'oda'], ['cikis', 'oturum', 'logout'], ['kutuphane', 'rezervasyon'],
  ['yandal', 'yap', 'cap'], ['dondurma', 'izin'], ['slayt', 'sunum', 'slide'], ['laboratuvar', 'lab'], ['kitap', 'book', 'textbook'], ['bildirim', 'uyari', 'hatirlatma'],
  ['transkript', 'transcript'], ['birakma', 'vazgecme', 'cekilme'], ['ucret', 'odeme', 'harc'], ['burs', 'bursu', 'bursluluk'], ['cozum', 'cevap', 'solution']];
const ES_MAP = new Map();
for (const g of ES) for (const w of g) ES_MAP.set(w, [...(ES_MAP.get(w) ?? []), ...g.filter(x => x !== w)]);
const BOS = new Set(['ve', 'ile', 'icin', 'bir', 'bu', 'da', 'de', 'mi', 'mu', 'ne', 'nasil', 'nerede', 'nereden', 'hangi', 'the', 'of', 'veya']);
const EK = /(lar|ler)?(imiz|iniz|umuz|unuz|im|in|um|un|si|su|i|u|a|e|m|n)?(daki|deki|dan|den|tan|ten|nin|nun|yi|yu|ya|ye|da|de|ta|te|na|ne|ni|nu)?$/;
// Sondaki ek atılır; kök en az 4 harf kalır
const eksiz = w => (w.length < 5 || /\d/.test(w) ? w : w.replace(EK, ''));
export const kok = w => { const k = eksiz(w); return k.length >= 4 || w.length < 5 ? k : w.slice(0, 4); };

// Yazım farkı en çok n mi (ekleme, silme, değiştirme, komşu iki harfin yer değiştirmesi)
export function yakin(a, b, n) {
  if (Math.abs(a.length - b.length) > n) return false;
  let p2 = [], p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    let en = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      c.push(v);
      if (v < en) en = v;
    }
    if (en > n) return false;
    p2 = p; p = c;
  }
  return p[b.length] <= n;
}

// Aranan söz parçaları: ders kodu tek parça olur; anlamsız sözler ("nasıl", "için") başka söz varsa atılır
export function parcala(q) {
  let d = duz(q);
  const kodlar = [];
  d = d.replace(KOD, (_, a, b) => { kodlar.push(a + b); return ' '; });
  const s = [...kodlar, ...d.split(/ +/).filter(Boolean)];
  const dolu = s.filter(w => !BOS.has(w));
  return [...new Set(dolu.length ? dolu : s)].slice(0, 8);
}

const ALAN = [['t', 6], ['k', 3], ['a', 2]];                 // başlık, anahtar sözler, alt metin
export class Dizin {
  // belge: { t: başlık, a: alt metin, k: gizli anahtar sözler, oncelik: ek puan, … }
  constructor(belgeler = []) { this.b = []; this.s = new Map(); this.ekle(belgeler); }
  ekle(belgeler) {
    for (const x of belgeler) {
      const i = this.b.push(x) - 1;
      for (const [alan, p] of ALAN) {
        if (!x[alan]) continue;
        for (const w of new Set(sozcukler(x[alan]))) {
          let m = this.s.get(w);
          if (!m) this.s.set(w, m = new Map());
          if ((m.get(i) ?? 0) < p) m.set(i, p);
        }
      }
    }
    this.sozler = null;
  }
  // Bir aranan sözün dizindeki karşılıkları: [[sözcük, nitelik 0–1]]
  #karsilik(w) {
    this.sozler ??= [...this.s.keys()];
    const out = [], k = kok(w), e = eksiz(w), sayi = /\d/.test(w);
    for (const v of this.sozler) {
      if (v === w) out.push([v, 1]);
      else if (v.startsWith(w)) out.push([v, w.length >= 3 ? 0.8 : w.length === 2 ? 0.45 : 0.3]);
      else if (!sayi && k.length >= 4 && v.startsWith(k)) out.push([v, e.length >= 4 ? 0.6 : 0.4]);
      else if (e.length >= 3 && v === e) out.push([v, 0.6]);                 // "notlarım" ~ "not"
      else if (w.length >= 3 && v.includes(w)) out.push([v, 0.4]);
    }
    return out;
  }
  #hatali(w) {
    if (w.length < 4 || /\d/.test(w)) return [];
    const n = w.length >= 8 ? 2 : 1, k = w.length + n;
    // Yazılmakta olan söz de olabilir: uzun sözcüğün yalnızca başıyla karşılaştırılır
    return this.sozler.filter(v => !/\d/.test(v) && v.length >= 4 && v[0] === w[0] && (yakin(w, v, n) || (v.length > k && w.length >= 5 && yakin(w, v.slice(0, w.length), 1)))).map(v => [v, 0.35]);
  }
  ara(q, { enCok = 50 } = {}) {
    const p = parcala(q);
    if (!p.length || !this.b.length) return [];
    const N = this.b.length, toplam = new Map(), adet = new Map();
    for (const w of p) {
      let es = this.#karsilik(w);
      for (const e of [...new Set([...(ES_MAP.get(w) ?? []), ...(ES_MAP.get(kok(w)) ?? [])])]) for (const v of this.sozler) if (v === e || (e.length >= 4 && v.startsWith(e) && v.length - e.length <= 5)) es.push([v, v === e ? 0.45 : 0.4]);
      if (!es.length) es = this.#hatali(w);
      const en = new Map();
      for (const [v, nitelik] of es) {
        const m = this.s.get(v), idf = 1 + Math.log(1 + N / m.size) / 4;       // seyrek söz daha belirleyici
        for (const [i, alan] of m) { const x = nitelik * alan * idf; if ((en.get(i) ?? 0) < x) en.set(i, x); }
      }
      for (const [i, x] of en) { toplam.set(i, (toplam.get(i) ?? 0) + x); adet.set(i, (adet.get(i) ?? 0) + 1); }
    }
    // Sözlerin hepsi geçmeli; hepsi geçen yoksa biri eksik olanlar gelir (eksik: true)
    let gerek = p.length;
    if (gerek > 1 && ![...adet.values()].some(n => n === gerek)) gerek--;
    const tam = duz(q).trim().replace(/ +/g, ' '), out = [];
    for (const [i, x] of toplam) {
      if (adet.get(i) < gerek) continue;
      const b = this.b[i], t = duz(b.t).trim().replace(/ +/g, ' ');
      const ek = t === tam ? 12 : t.startsWith(tam) ? 6 : tam.length > 3 && t.includes(tam) ? 4 : 0;
      out.push({ ...b, ...(gerek < p.length ? { eksik: true } : {}), puan: x + ek + (b.oncelik ?? 0) - Math.min(2, t.length / 60) });
    }
    return out.sort((a, b) => b.puan - a.puan || a.t.length - b.t.length).slice(0, enCok);
  }
}

// Aranan sözlerin metindeki yerleri: [[baş, son]] (vurgulama). Kod "bil214" metindeki "BİL 214"ü de bulur.
export function yerler(metin, q) {
  const d = duz(metin), out = [];
  for (const w of parcala(q)) {
    const kod = w.match(/^([a-z]{3})(\d{3})$/);
    const k = kok(w);
    const re = kod ? new RegExp(`${kod[1]} {0,2}${kod[2]}`, 'g') : new RegExp(w.length >= 3 ? `${w}|(?<![a-z0-9])${k}` : `(?<![a-z0-9])${w}`, 'g');
    for (const m of d.matchAll(re)) out.push([m.index, m.index + m[0].length]);
  }
  out.sort((a, b) => a[0] - b[0]);
  const bir = [];
  for (const x of out) { const s = bir.at(-1); if (s && x[0] <= s[1]) s[1] = Math.max(s[1], x[1]); else bir.push([...x]); }
  return bir;
}
export function vurgula(metin, q, esc) {
  let out = '', son = 0;
  for (const [a, b] of yerler(metin, q)) { out += esc(metin.slice(son, a)) + `<mark>${esc(metin.slice(a, b))}</mark>`; son = b; }
  return out + esc(metin.slice(son));
}
// Uzun metnin aranan söz çevresindeki parçası
export function parca(metin, q, boy = 150) {
  const s = String(metin ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= boy) return s;
  const y = yerler(s, q)[0]?.[0] ?? 0;
  const a = y < boy * 0.6 ? 0 : s.indexOf(' ', y - boy / 3) + 1;
  return (a ? '…' : '') + s.slice(a, a + boy).trim() + (a + boy < s.length ? '…' : '');
}
// Birden çok dizinin sonuçları birleşince: bütün sözleri içeren varsa eksikler atılır
// ve en iyisinin çok altında kalan rastlantılar elenir
export function eksiksiz(l) {
  const tam = l.some(x => !x.eksik) ? l.filter(x => !x.eksik) : l, en = Math.max(0, ...tam.map(x => x.puan));
  return tam.filter(x => x.puan > en * 0.18);
}
