// Ortalama ve ders planı için veri: UBS transkripti (tüm denemeler ve notlar) + Ortam müfredatı (yarıyıllara göre dersler)
// + Ortam'daki bu dönem notları (UBS'ye geç işlenir) + ders veri seti (açılma dönemleri, seçmeli listeleri; server/dersler.mjs).
// Hesaplamalar arayüzde yapılır (öğrencinin seçtiği hedef notlarla anında); burada yalnızca veri birleştirilir.
// Kurallar: TOBB ETÜ Lisans Eğitim-Öğretim ve Sınav Yönetmeliği — md. 16 (kredi yükü: program kredisinin en az %9'u,
// en çok %16'sı), md. 25 (tekrar: son alınan not geçerli; CC–BA notlu derslerden en fazla 5 ders tekrar), md. 27 (katsayılar),
// md. 30 (ortalamalar, iki basamağa yuvarlanır), md. 32 (sınamalı/başarısız öğrencilerin yeni ders sınırları).
import * as ubs from './ubs.mjs';
import * as ortam from './ortam.mjs';
import * as dersler from './dersler.mjs';
import { LoginRequired } from './session.mjs';

const GRADES = new Set(['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FF']);
const IMPROVE = new Set(['CC', 'CB', 'BB', 'BA']);       // md. 25/3: bu notlarla tekrar, 5 ders hakkından düşer
const num = s => parseFloat(String(s ?? '').replace(',', '.')) || 0;
const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim();

function nextTermName(name) {
  const m = /(\d{4})\s*-\s*(\d{4})\s+(Güz|Bahar|Yaz)/.exec(name || '');
  if (!m) return '';
  const [, a, b, t] = m;
  return t === 'Güz' ? `${a}-${b} Bahar` : t === 'Bahar' ? `${a}-${b} Yaz` : `${+a + 1}-${+b + 1} Güz`;
}

// Dönem ne zaman biter? Akademik takvimde (2026-2027) bütünleme notları 30 Aralık, 2 Mayıs ve 29 Ağustos'ta bildirilir, sonraki dönem
// 11 Ocak, 10 Mayıs ve 14 Eylül'de başlar. but: bu güne kadar FF bütünlemede değişebilir; bit: bu güne kadar dönem "bu dönem"dir.
export function donemSonu(name) {
  const m = /(\d{4})\s*-\s*(\d{4})\s+(Güz|Bahar|Yaz)/.exec(name || '');
  if (!m) return null;
  const y = +m[2], [but, bit] = { Güz: [[0, 5], [0, 11]], Bahar: [[4, 6], [4, 10]], Yaz: [[8, 3], [8, 14]] }[m[3]];
  return { but: Date.UTC(y, ...but), bit: Date.UTC(y, ...bit) };
}
const duz = s => norm(s).replace(/\s/g, '').toLocaleUpperCase('tr');
// Ortam'ın not listesinden o dönemin notları: { "BİL214": "E" }. Dönem başlığı "2026-2027 Güz" ya da "2026 Güz" biçiminde olabilir;
// başlık tanınmazsa derslerin en az yarısı tutan ilk dönem alınır.
export function ortamNotlari(notlar, donem, kodlar) {
  const l = notlar?.liste ?? [], a = /(\d{4}).*?(Güz|Bahar|Yaz)/.exec(donem);
  const ayni = t => { const m = /(\d{4}).*?(Güz|Bahar|Yaz)/i.exec(t.term ?? ''); return m && a && m[1] === a[1] && m[2] === a[2]; };
  const t = l.find(ayni) ?? l.find(x => !/(\d{4}).*?(Güz|Bahar|Yaz)/i.test(x.term ?? '') && kodlar.filter(k => x.courses.some(c => duz(c.code) === duz(k))).length * 2 >= kodlar.length);
  return Object.fromEntries((t?.courses ?? []).filter(c => norm(c.grade)).map(c => [duz(c.code), norm(c.grade).toLocaleUpperCase('tr')]));
}

// Not Görüntüleme'nin en yeni dönemindeki notlar, Müfredat ekranı için: { "BİL214": { not, kesin } }. Bütünleme bitene kadar FF, bir de E kesin değildir.
export function notDurumu(notlar, now = Date.now()) {
  const sira = t => { const k = dersler.donemAnahtari(t.term ?? ''); return k ? dersler.donemSirasi(k) : -1; };
  const t = (notlar?.liste ?? []).reduce((a, b) => (!a || sira(b) > sira(a) ? b : a), null), son = donemSonu(t?.term);
  const buDonem = Object.fromEntries((t?.courses ?? []).filter(c => norm(c.grade)).map(c => {
    const g = norm(c.grade).toLocaleUpperCase('tr');
    return [duz(c.code), { not: g, kesin: GRADES.has(g) && (g !== 'FF' || !son || now >= son.but) }];
  }));
  return { ...notlar, buDonem };
}

const TRANSCRIPT = '/Ogrenci/Ogr0204/Default.aspx?lang=tr-TR';
// mufredat: api.mjs kayıtlı müfredatı da verebilen kendi işlevini geçirir (Ortam oturumu telefonda çoğu zaman kapalıdır)
// notlar, dil: Ortam'dan kayıtlı ya da taze veri; alınamazsa plan yine gelir.
export async function plan(mufredat = ortam.mufredat, notlar = async () => null, dil = async () => null, now = Date.now()) {
  const [t, m, n, yd] = await Promise.allSettled([ubs.page(TRANSCRIPT), mufredat(), notlar(), dil()]);
  if (t.status === 'rejected') throw t.reason;
  let tr = t.value;
  // UBS bazen dönemleri olmayan bir transkript sayfası veriyor: bir kez yeniden istenir, yine boşsa hata verilir
  // (boş sonuç önbelleğe yazılırsa ekran 0 kredi ve boş GNO ile açılıyordu).
  if (tr.kind === 'transcript' && !tr.terms.length) tr = await ubs.page(TRANSCRIPT);
  if (tr.kind !== 'transcript') throw new Error('Transkript okunamadı');
  if (!tr.terms.length) throw new Error('Transkript UBS\'den boş geldi, birazdan yeniden dene');

  // Bu dönem: son dönem, sonraki dönem başlayana kadar (ya da notu girilmemiş ders kaldıkça) bütün dersleriyle "bu dönem"dir.
  // Notu girilenler de burada durur (posted); E ve bütünleme süresi bitmemiş FF "henüz girilmemiş" sayılır (bekleyen).
  const last = tr.terms.at(-1), son = donemSonu(last?.name);
  const vazgecti = c => /^V$/i.test(norm(c.grade));
  const currentTerm = last && last.courses.length && (last.courses.some(c => !GRADES.has(c.grade) && !vazgecti(c)) || son && now < son.bit) ? last : null;
  const ortamda = currentTerm && n.status === 'fulfilled' ? ortamNotlari(n.value, currentTerm.name, currentTerm.courses.map(c => c.code)) : {};
  // Notlu bütün denemeler, zaman sırasıyla (aynı dersin sonraki denemesi öncekinin yerine geçer); bu dönemin dersleri ayrı
  const attempts = tr.terms.flatMap((s, ti) => (s === currentTerm ? [] : s.courses).filter(c => GRADES.has(c.grade))
    .map(c => ({ code: norm(c.code), name: c.name, credit: num(c.credit), ects: num(c.ects), grade: c.grade, term: s.name, ti })));
  const current = (currentTerm?.courses ?? []).filter(c => !vazgecti(c)).map(c => {
    const code = norm(c.code);
    const prev = [...attempts].reverse().find(a => a.code === code);
    const o = ortamda[duz(code)] ?? '', u = norm(c.grade), g = GRADES.has(o) ? o : GRADES.has(u) ? u : o || u;
    const kesin = GRADES.has(g) && (g !== 'FF' || !son || now >= son.but);
    return { code, name: c.name, credit: num(c.credit), ects: num(c.ects), prev: prev ? { grade: prev.grade, term: prev.term } : null,
      posted: kesin ? g : '', bekleyen: !kesin && g ? g : '' };
  });

  // Not yükseltme hakkı (md. 25/3): CC–BA notundan sonra yeniden alınmış dersler
  const later = (code, ti) => attempts.some(a => a.code === code && a.ti > ti) || current.some(c => c.code === code);
  const improveUsed = new Set(attempts.filter(a => IMPROVE.has(a.grade) && later(a.code, a.ti)).map(a => a.code)).size;

  const curriculum = m.status === 'fulfilled' ? m.value.terms.map(s => ({
    sem: parseInt(s.term, 10) || null, title: s.term,
    courses: s.courses.map(c => ({ code: norm(c.code), name: c.name, credit: num(c.credit), ects: num(c.ects), grade: c.grade || '', status: c.status || '', elective: c.elective || '' })),
  })) : [];
  // Müfredattaki seçmeli yerleri ("ASD-1", "Bilim SD", "İYD 1"): türü; alınmışsa yerine sayılan dersin kodu
  for (const s of curriculum) for (const c of s.courses) {
    const y = dersler.secmeliYeri(c.code);
    if (y) c.tip = y.tip;
    const k = y && dersler.kod(c.elective);
    if (k) c.ders = k;
  }
  const programCredits = curriculum.reduce((a, s) => a + s.courses.reduce((b, c) => b + c.credit, 0), 0) || null;
  const currentSem = tr.terms.length;                     // hazırlık hariç kaçıncı dönem
  // Mevzuat ekranındaki "senin durumun" için: ders dönemleri (Ortak Eğitim dışı), vazgeçilen (V) dersler,
  // son denemesi FF/K olan (henüz geçilmemiş) dersler
  const isOE = c => /^OEG\b/i.test(norm(c.code));
  const courseTerms = tr.terms.filter(s => s.courses.some(c => !isOE(c))).map(s => s.name);
  const withdrawals = tr.terms.flatMap(s => s.courses.filter(c => /^V$/i.test(norm(c.grade))).map(c => ({ code: norm(c.code), term: s.name })));
  const lastOf = new Map();
  for (const a of attempts) lastOf.set(a.code, a);
  const failedOpen = [...lastOf.values()].filter(a => a.grade === 'FF').map(a => ({ code: a.code, term: a.term, retaking: current.some(c => c.code === a.code) }));
  const nextSem = curriculum.find(s => s.sem > currentSem && s.courses.some(c => c.credit > 0))?.sem ?? currentSem + 1;
  const firstTerm = tr.terms[0]?.name || '';
  const ek = dersler.planBilgisi({ bolumler: [(tr.info ?? []).find(x => x[0] === 'Bölüm')?.[1], m.status === 'fulfilled' ? m.value?.identity?.program : ''], curriculum, attempts, current, firstTerm, tercih: yd.status === 'fulfilled' ? yd.value?.tercih ?? '' : '' });
  // Kalan dönemler: sonraki dönemden müfredatın sonuna kadar; yalnızca Ortak Eğitim olan yarıyıl oe
  const sonSem = Math.max(currentSem + 1, ...curriculum.filter(s => s.courses.length).map(s => s.sem ?? 0));
  const kalan = [];
  for (let i = currentSem + 1, ad = nextTermName(currentTerm?.name || last?.name); i <= sonSem && ad; i++, ad = nextTermName(ad)) {
    const l = curriculum.find(s => s.sem === i)?.courses ?? [];
    kalan.push({ sem: i, ad, key: dersler.donemAnahtari(ad), oe: l.length > 0 && l.every(isOE) });
  }
  return {
    ...ek, kalan, notEksik: !!currentTerm && !(n.status === 'fulfilled' && n.value),
    gano: tr.gano, totals: tr.totals, attempts, current,
    currentTerm: currentTerm?.name || '', nextTerm: nextTermName(currentTerm?.name || last?.name), currentSem, nextSem,
    curriculum, curriculumError: m.status === 'rejected' ? m.reason.message : null, curriculumLogin: m.status === 'rejected' && m.reason instanceof LoginRequired,
    programCredits,
    limits: programCredits ? { min: Math.floor(programCredits * 0.09), max: Math.ceil(programCredits * 0.16) } : null,
    improveUsed, improveMax: 5,
    firstTerm, courseTerms, withdrawals, failedOpen,
  };
}
