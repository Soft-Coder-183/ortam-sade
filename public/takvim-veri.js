// Gelişmiş takvimin veri tarafı: kaynakları tek biçimde etkinliğe çevirir, süzer ve .ics (RFC 5545) dosyası üretir.
// Tarayıcıya bağlı değildir (test/takvim.test.mjs). Günler 'YYYY-AA-GG' dizgesidir; Türkiye 2016'dan beri hep UTC+3'tür.
// Etkinlik: { id, tur, ad, alt, yer, not, gun, son, bas, bit }. son: son gün (dahil); bas/bit: 'SS:DD' ya da null (tüm gün).
export const TURLER = [['ders', 'Dersler'], ['sinav', 'Sınavlar'], ['akademik', 'Akademik günler'], ['tatil', 'Resmî tatiller'], ['uzak', 'Uzak ödevleri'], ['kendi', 'Etkinliklerim']];
const SIRA = { tatil: 0, sinav: 1, akademik: 2, uzak: 3, kendi: 4, ders: 5 };

// ---------- günler ----------
const TR = 3 * 3600_000, GUN = 864e5;
export const istGun = ms => new Date(ms + TR).toISOString().slice(0, 10);
export const istSaat = ms => new Date(ms + TR).toISOString().slice(11, 16);
export const gunEkle = (g, n) => new Date(Date.parse(g + 'T00:00:00Z') + n * GUN).toISOString().slice(0, 10);
export const gunFark = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / GUN);
export const haftaGunu = g => (new Date(g + 'T00:00:00Z').getUTCDay() + 6) % 7;            // 0 = pazartesi
export const haftaBasi = g => gunEkle(g, -haftaGunu(g));
export const gunler = (bas, son) => Array.from({ length: Math.max(0, gunFark(bas, son) + 1) }, (_, i) => gunEkle(bas, i));
// Ayı içeren tam haftalar (pazartesiden pazara)
export function ayIzgarasi(gun) {
  const ilk = gun.slice(0, 8) + '01', sonraki = ayEkle(gun, 1);
  return gunler(haftaBasi(ilk), gunEkle(haftaBasi(gunEkle(sonraki, -1)), 6));
}
export function ayEkle(gun, n) {            // o ayın ilk günü
  const t = Number(gun.slice(0, 4)) * 12 + Number(gun.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}-01`;
}
const saat = s => { const m = /^\s*(\d{1,2})[:.](\d{2})/.exec(s ?? ''); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null; };
export const ertesiGun = o => !!(o.bas && o.bit && o.bit <= o.bas);        // saat aralığı gece yarısını geçiyor

// ---------- kaynaklar ----------
// Resmî tatil: uygulamanın tatil listesi (tatilOku) ve akademik takvimin "(Tatil)" satırları → gun => { ad, yarim } | null
const TATIL_SATIRI = /\([^)]*tatil[^)]*\)|yarım gün/i;
export function tatilBul(items = [], tatilOku = () => null) {
  const m = new Map();
  for (const i of items) {
    if (!i.start || !i.end || !TATIL_SATIRI.test(i.what)) continue;
    const ad = i.what.replace(/\([^)]*\)/g, '').replace(/^\s*\d{1,2} (Ocak|Nisan|Ekim)( \d{4})?(?= \S)/, '').trim(), g = gunler(istGun(i.start), istGun(i.end));
    g.forEach((x, n) => { if (!m.has(x)) m.set(x, { ad, yarim: /yarım gün/i.test(i.what) || (n === 0 && g.length > 1 && /\d,5\s*gün/i.test(i.what)) }); });
  }
  return g => { const [y, a, d] = g.split('-').map(Number), h = tatilOku(new Date(y, a - 1, d).getTime()); return h ? { ad: h.name, yarim: h.half } : m.get(g) ?? null; };
}
// Art arda gelen aynı tatil günleri tek etkinliktir
export function tatiller(tatil, bas, son) {
  const out = [];
  for (const g of gunler(bas, son)) {
    const h = tatil(g), o = out.at(-1);
    if (!h) continue;
    if (o && o.ad === h.ad && !h.yarim && !o.yarim && gunEkle(o.son, 1) === g) o.son = g;
    else out.push({ id: `tatil-${g}`, tur: 'tatil', ad: h.ad, alt: h.yarim ? '13.00\'ten sonra tatil' : 'Resmî tatil', yarim: h.yarim, gun: g, son: g, bas: null, bit: null });
  }
  return out;
}

// Ders o gün yapılır mı: dönem ([başlangıç, bitiş] ms; null = takvim alınamadı, sınır yok) içinde ve tatil değil
export const dersVar = (g, bas, donem, tatil) => {
  if (donem && (g < istGun(donem[0]) || g > istGun(donem[1]))) return false;
  const h = tatil(g);
  return !h || (h.yarim && bas < '13:00');
};
const dersId = (b, d, donem) => `ders-${donem ? istGun(donem[0]) : 'donem'}-${duz(b.code)}-${d + 1}-${saat(b.start)?.replace(':', '')}`;
const dersOlayi = (b, d, donem, gun) => ({ id: dersId(b, d, donem), tur: 'ders', ad: b.code, alt: [b.name, b.inPerson || /çevrimiçi/i.test(b.room ?? '') ? '' : 'Çevrimiçi'].filter(Boolean).join(' · '), yer: b.room || '', gun, son: gun, bas: saat(b.start), bit: saat(b.end) });
// bloklar: app.js blocks() çıktısı (güne göre ders blokları)
export const dersler = (bloklar, donem, tatil, bas, son) => gunler(bas, son).flatMap(g =>
  (bloklar?.[haftaGunu(g)] ?? []).filter(b => saat(b.start) && dersVar(g, saat(b.start), donem, tatil)).map(b => dersOlayi(b, haftaGunu(g), donem, g)));

// Dönem: sınavın kimliği tarihi değişse de aynı kalsın diye (güz 1 Eylül–10 Ocak, bahar 9 Mayıs'a, yaz ağustos sonuna kadar)
const sinavDonemi = g => { const y = +g.slice(0, 4), a = g.slice(5); return a < '01-11' ? `${y - 1}g` : a < '05-10' ? `${y - 1}b` : a < '09-01' ? `${y - 1}y` : `${y}g`; };
export function sinavlar(e) {
  const cevir = (x, tur) => { if (!x.ts || x.gecti) return []; const gun = istGun(x.ts);
    return [{ id: `sinav-${sinavDonemi(gun)}-${duz(tur)}-${duz(x.code)}`, tur: 'sinav', ad: x.code, alt: [tur, x.name, /çevrimiçi|online/i.test(x.type ?? '') && !/çevrimiçi/i.test(x.room ?? '') ? 'Çevrimiçi' : ''].filter(Boolean).join(' · '),
      yer: x.room || '', gun, son: gun, bas: saat(x.start), bit: saat(x.end) }]; };
  return tekil([...(e?.gecmis ?? []).flatMap(g => g.exams.flatMap(x => cevir(x, g.label))), ...(e?.active ? e.exams.flatMap(x => cevir(x, e.active.label)) : [])]);
}

// Akademik takvim satırları. akGun: [düzen, kısa ad] (app.js AK_GUN); hepsi değilse yalnızca bunlar gelir. Tatil satırları tatillerdedir.
export function akademik(terms = [], akGun = [], hepsi = false) {
  const out = [], gorulen = new Set();
  for (const t of terms) for (const i of t.items) {
    if (!i.start || !i.end || TATIL_SATIRI.test(i.what)) continue;
    const k = !/hazırlık/i.test(i.what) && akGun.find(x => x[0].test(i.what.trim()));
    if (!k && !hepsi) continue;
    const gun = istGun(i.start), son = istGun(i.end), ad = k ? k[1] : i.what.trim(), anahtar = `${ad}|${gun}|${son}`;
    if (gorulen.has(anahtar)) continue;
    gorulen.add(anahtar);
    out.push({ id: `akademik-${duz(t.title)}-${duz(ad).slice(0, 90)}`, tur: 'akademik', ad, alt: k && i.what.trim() !== k[1] ? i.what.trim() : '', gun, son, bas: null, bit: null });
  }
  return tekil(out);
}

// Uzak: /api/uzak'ın "yaklaşan etkinlikler"i (son teslim anı)
export const uzakOdevleri = u => tekil((u?.events ?? []).filter(x => x.time).map(x => {
  const gun = istGun(x.time), cm = /\/mod\//.test(x.url ?? '') && /[?&]id=(\d+)/.exec(x.url)?.[1];
  return { id: `uzak-${cm || `${x.courseId ?? 0}-${duz(x.name).slice(0, 60)}`}`, tur: 'uzak', ad: x.name, alt: x.course || '', gun, son: gun, bas: istSaat(x.time), bit: null,
    href: x.courseId ? `#/uzak/${x.courseId}${cm ? '/' + cm : ''}` : '#/uzak' };
}));

// ---------- kendi etkinlikleri ----------
const GUN_RE = /^\d{4}-\d{2}-\d{2}$/;
const gecerliGun = g => GUN_RE.test(g ?? '') && !isNaN(Date.parse(g + 'T00:00:00Z')) && istGun(Date.parse(g + 'T00:00:00Z')) === g;
// Formdaki değerler → saklanacak kayıt ya da { hata }
export function kendiKaydi({ id, ad, gun, bas, bit, not }, yeniId) {
  ad = String(ad ?? '').trim().slice(0, 120);
  if (!ad) return { hata: 'Başlık yaz.' };
  if (!gecerliGun(gun)) return { hata: 'Günü seç.' };
  bas = saat(bas); bit = saat(bit);
  if (bit && !bas) return { hata: 'Başlangıç saatini de yaz.' };
  if (bas && bit === bas) bit = null;
  return { id: id || yeniId, ad, gun, bas, bit, not: String(not ?? '').trim().slice(0, 1000) };
}
export const kendiOlaylari = l => (Array.isArray(l) ? l : []).filter(x => x?.id && x.ad && gecerliGun(x.gun))
  .map(x => ({ id: `kendi-${x.id}`, kayit: x.id, tur: 'kendi', ad: x.ad, alt: '', not: x.not || '', gun: x.gun, son: x.gun, bas: x.bas || null, bit: x.bit || null }));

// ---------- süzme ----------
const UZUN = 14;             // bundan uzun aralık (ör. bir aylık ödeme süresi) ızgarayı doldurmasın: yalnızca ilk ve son günü gösterilir
export const suz = (l, acik) => l.filter(o => acik[o.tur] !== false);
export const gunOlaylari = (l, g) => l.filter(o => o.gun <= g && g <= o.son && (g === o.gun || g === o.son || gunFark(o.gun, o.son) < UZUN)).sort(sirala);
// Tüm gün süren ve önemli olanlar önce, sonra saat
export const sirala = (a, b) => (a.bas ? 1 : 0) - (b.bas ? 1 : 0) || (a.bas ?? '').localeCompare(b.bas ?? '') || SIRA[a.tur] - SIRA[b.tur] || a.ad.localeCompare(b.ad, 'tr');
// Ay hücresinde yer dar: dersler en sonda
export const hucreSirasi = (a, b) => SIRA[a.tur] - SIRA[b.tur] || sirala(a, b);

const HARF = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
const duz = s => String(s ?? '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => HARF[c]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Aynı kimlik ikinci kez gelirse sıra numarası alır (aynı dersin iki ara sınavı)
function tekil(l) {
  const say = new Map();
  return l.map(o => { const n = (say.get(o.id) ?? 0) + 1; say.set(o.id, n); return n > 1 ? { ...o, id: `${o.id}-${n}` } : o; });
}

// ---------- .ics ----------
const TZ = 'Europe/Istanbul';
const VTIMEZONE = ['BEGIN:VTIMEZONE', `TZID:${TZ}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0300', 'TZNAME:+03', 'END:STANDARD', 'END:VTIMEZONE'];
export const kacis = s => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[\\;,]/g, c => '\\' + c).replace(/\n/g, '\\n');
// Satır en çok 75 oktet; UTF-8 karakter bölünmez, devam satırı boşlukla başlar
export function katla(satir) {
  const enc = new TextEncoder(), out = [];
  let cur = '', n = 0;
  for (const c of satir) {
    const b = enc.encode(c).length;
    if (n + b > 75) { out.push(cur); cur = ' '; n = 1; }
    cur += c; n += b;
  }
  return [...out, cur].join('\r\n');
}
const tarih = g => g.replaceAll('-', ''), an = (g, s) => `${tarih(g)}T${s.replace(':', '')}00`;
const utc = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');

function vevent(o, { now, ek = [], alarm = false }) {
  const zaman = o.bas ? [`DTSTART;TZID=${TZ}:${an(o.gun, o.bas)}`, ...(o.bit ? [`DTEND;TZID=${TZ}:${an(ertesiGun(o) ? gunEkle(o.gun, 1) : o.gun, o.bit)}`] : [])]
    : [`DTSTART;VALUE=DATE:${tarih(o.gun)}`, `DTEND;VALUE=DATE:${tarih(gunEkle(o.son, 1))}`, 'TRANSP:TRANSPARENT'];
  const ad = o.tur === 'sinav' ? `Sınav: ${o.ad}` : o.ad, aciklama = [o.alt, o.not].filter(Boolean).join('\n');
  // SEQUENCE her aktarmada büyür: dosya yeniden eklenince takvim, aynı UID'li etkinliği günceller
  return ['BEGIN:VEVENT', `UID:${o.id}@ortam-sade`, `DTSTAMP:${utc(now)}`, `SEQUENCE:${Math.floor(now / 60_000)}`, ...zaman, ...ek, `SUMMARY:${kacis(ad)}`,
    ...(o.yer ? [`LOCATION:${kacis(o.yer)}`] : []), ...(aciklama ? [`DESCRIPTION:${kacis(aciklama)}`] : []), `CATEGORIES:${kacis(TURLER.find(t => t[0] === o.tur)[1])}`,
    ...(alarm ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${kacis(ad)}`, 'TRIGGER:-P1D', 'END:VALARM'] : []), 'END:VEVENT'];
}
// Dersler haftalık yinelenen etkinlik olur; tatile denk gelenler EXDATE. Dönem bilinmiyorsa ya da bittiyse ders aktarılmaz.
export function dersSerileri(bloklar, donem, tatil, bugun) {
  if (!donem || istGun(donem[1]) < bugun) return [];
  const [ilk, son] = [istGun(donem[0]), istGun(donem[1])];
  return (bloklar ?? []).flatMap((l, d) => l.flatMap(b => {
    const s = saat(b.start), hepsi = gunler(ilk, son).filter(g => haftaGunu(g) === d), olan = s ? hepsi.filter(g => dersVar(g, s, donem, tatil)) : [];
    if (!olan.length) return [];
    const haric = hepsi.filter(g => g > olan[0] && !olan.includes(g));
    return [{ o: dersOlayi(b, d, donem, olan[0]), ek: [`RRULE:FREQ=WEEKLY;UNTIL=${utc(Date.parse(son + 'T23:59:59Z') - TR)}`, ...haric.map(g => `EXDATE;TZID=${TZ}:${an(g, s)}`)] }];
  }));
}
// olaylar: tek etkinlikler; seriler: dersSerileri çıktısı; alarm: sınavlara bir gün önce hatırlatma
export function icsUret({ olaylar = [], seriler = [], alarm = false, now = Date.now(), ad = 'Okul takvimi' }) {
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ortam-sade//Takvim//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${kacis(ad)}`, `X-WR-TIMEZONE:${TZ}`, ...VTIMEZONE,
    ...olaylar.flatMap(o => vevent(o, { now, alarm: alarm && o.tur === 'sinav' })), ...seriler.flatMap(s => vevent(s.o, { now, ek: s.ek })), 'END:VCALENDAR'];
  return l.map(katla).join('\r\n') + '\r\n';
}
