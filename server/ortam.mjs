// Ortam (ortam.etu.edu.tr) ayrıştırıcıları. Her fonksiyon okulun TEK bir sayfasını çeker ve JSON'a çevirir;
// arayüz yalnızca kullanıcının açtığı ekranın sayfasını ister (maske mantığı).
import * as cheerio from 'cheerio';
import { getPage } from './session.mjs';

const txt = s => (s ?? '').replace(/\s+/g, ' ').trim();

const load = async path => {
  const $ = cheerio.load(await getPage('ortam', path));
  $('script,style,svg').remove();
  return $;
};

// ---------- yardımcılar ----------

function tableRows($, table) {
  const heads = $(table).find('thead th').map((_, h) => txt($(h).text())).get();
  return $(table).find('tbody tr').map((_, tr) => {
    const cells = $(tr).find('th,td').map((_, td) => txt($(td).text())).get();
    return [Object.fromEntries(heads.map((h, i) => [h, cells[i] ?? '']))];
  }).get();
}

const cardTitle = ($, el) => txt($(el).closest('.card').find('.card-title').first().text());
const accessLimited = $ => /Erişim Sınırı/.test($('#kt_content').text());
const limitMessage = $ => (txt($('#kt_content').text()).match(/Erişim Sınırı\s*(.*?)\s*Bir sorun/) || [])[1] || 'Bu bölüm şu an kapalı.';

// Profil sayfalarının hepsinde bulunan kimlik kartı.
function identity($) {
  const lines = $('#kt_content').text().split('\n').map(txt).filter(Boolean);
  const at = lines.indexOf('Öğrenci Numarası:');
  const val = label => lines[lines.indexOf(label) + 1] ?? '';
  return {
    name: lines[at - 2], program: lines[at - 1], number: val('Öğrenci Numarası:'),
    email: val('E-posta:'), advisor: val('Danışman:'), advisorEmail: val('Danışman E-posta:'),
  };
}

// Başlık + tek tablo olan sade sayfalar için genel biçim.
async function simpleTable(path, $) {
  $ ??= await load(path);
  const t = $('#kt_content table').first();
  const columns = t.find('thead th').map((_, h) => txt($(h).text())).get();
  const rows = tableRows($, t).map(r => columns.map(c => r[c]));
  const only = rows.length === 1 && rows[0].filter(Boolean).length === 1 ? rows[0].find(Boolean) : null;
  return { identity: identity($), title: cardTitle($, t), columns, rows: only ? [] : rows, note: only };
}

// ---------- Profil ----------

export async function bilgilerim() {
  const $ = await load('/bilgilerim');
  const info = [];
  $('#kt_content table tr').each((_, tr) => {
    const c = $(tr).find('td').map((_, td) => txt($(td).text())).get().filter(Boolean);
    if (c.length >= 2) info.push([c[0].replace(/\s*:$/, ''), c[1]]);
  });
  return { identity: identity($), title: cardTitle($, $('#kt_content table').first()), info };
}

export async function notlar() {
  const $ = await load('/bilgilerim/not-goruntuleme');
  const pane = sel => $(sel).find('table').map((_, t) => ({ term: cardTitle($, t), rows: tableRows($, t) })).get();
  const liste = pane('#home').map(t => ({ term: t.term, courses: t.rows.map(r => ({
    code: r['Ders Kodu'], name: r['Ders Adı'], type: r['Ders Türü'], branch: r['Dal Türü'], repeat: r['Tekrar Dersi'], grade: r['Harf Notu'] })) }));
  const donemlik = pane('#profile').map(t => ({ term: t.term, courses: t.rows.map(r => ({ code: r['Ders Kodu'], grade: r['Harf Notu'] })) }));
  // Dönem sonunda notlar ders değerlendirme anketi doldurulmadan gösterilmeyebilir: sayfa not yerine anket uyarısı/bağlantısı
  // verirse arayüz bunu gösterir ve anketi okulun sitesinde açar (anket uygulamada doldurulmaz).
  let survey = null;
  const body = txt($('#kt_content').text());
  if (/anket/i.test(body) && (!liste.length || $('#kt_content a[href*="nket"], #kt_content form[action*="nket"]').length)) {
    const a = $('#kt_content a[href*="nket"]').first();
    survey = { text: (body.match(/[^.]*anket[^.]*\./i) || [])[0]?.slice(0, 400) || 'Notları görmek için önce anketleri doldurman gerekiyor.',
      link: a.length ? new URL(a.attr('href'), 'https://ortam.etu.edu.tr').href : 'https://ortam.etu.edu.tr/bilgilerim/not-goruntuleme' };
  }
  return { identity: identity($), liste, donemlik, survey };
}

// Ortam ana sayfasındaki dönemsel kartlar (anketler, duyurular). Ders programı, ortalama, Zoom istatistiği gibi
// sabit kartlar atlanır; geri kalan her kart (ör. "Servis Hizmeti Değerlendirme Anketi") uygulamanın Ana Sayfasında
// "Ortam'da seni bekleyen" olarak gösterilir. Anket formları uygulamada doldurulmaz, Ortam'da açılır.
const HOME_FIXED = /^(Ortalama Değişimi|Yaklaşan Dersler|Ders Programı|Profilim)$|Kayıt Onayı|Zoom|Toplam Süre/i;
export async function notices() {
  const $ = await load('/');
  const out = [];
  $('#kt_content .container .card').each((_, c) => {
    const $c = $(c);
    if ($c.parents('.card').length) return;
    const title = txt($c.find('.card-header .card-title, .card-title, .card-label').first().text());
    if (!title || HOME_FIXED.test(title)) return;
    const survey = $c.find('form').length > 0 || /anket/i.test(title);
    const text = txt($c.find('.card-body p').first().text() || $c.find('.card-body').first().text()).slice(0, 300);
    const href = $c.find('a[href]').filter((_, a) => !/^(#|javascript:)/i.test($(a).attr('href'))).first().attr('href');
    let link = '/';
    try { const u = new URL(href || '/', 'https://ortam.etu.edu.tr/'); if (u.origin === 'https://ortam.etu.edu.tr') link = u.pathname + u.search; } catch {}
    out.push({ id: $c.attr('id') || title, title, kind: survey ? 'anket' : 'duyuru', text, link });
  });
  // Anket doldurulduktan sonra da ana sayfadaki kart kalıyor: anketin kendi sayfası "yanıtınız kaydedilmiştir" diyorsa gösterilmez
  // ve bildirilmez. Sayfa yalnızca anket kartı için, kısa süreli önbellekle bir kez çekilir; açılamazsa kart kalır.
  const open = [];
  for (const x of out) {
    if (x.kind === 'anket' && x.link !== '/' && /yanıtınız kaydedilmiştir/i.test(txt(cheerio.load(await getPage('ortam', x.link).catch(() => '')).text()))) continue;
    open.push(x);
  }
  return { items: open, url: 'https://ortam.etu.edu.tr/' };
}

// Müfredat: her sekme bir program ("Ana Dal Müfredat Görüntüleme"; çift anadal ya da yandal öğrencisinde ikinci sekme o programın
// müfredatı). terms: ana dal (eski kullanım), programs: hepsi [{ name, terms }].
export async function mufredat() {
  const $ = await load('/bilgilerim/mufredat-goruntuleme');
  const termsIn = root => $(root).find('table').filter((_, t) => /^\d+\. Dönem/.test(cardTitle($, t))).map((_, t) => ({ term: cardTitle($, t), courses: tableRows($, t).map(r => {
    const [credit, ects] = (r['Kredi / ECTS'] || '').split('/').map(txt);
    return { code: r['Ders Kodu'], name: r['Ders Adı'], credit, ects, grade: r['Harf Notu'], status: r['Başarı Durumu'], elective: r['Secmeli Ders'] };
  }) })).get();
  const tabs = $('#kt_content .nav-tabs a.nav-link').map((_, a) => ({ name: txt($(a).text()).replace(/\s*Müfredat Görüntüleme$/i, ''), pane: ($(a).attr('href') || '').replace(/^#/, '') })).get();
  let programs = tabs.map(t => ({ name: t.name || 'Ana Dal', terms: t.pane ? termsIn($('#kt_content').find(`[id="${t.pane}"]`)) : [] })).filter(p => p.terms.length);
  if (!programs.length) programs = [{ name: 'Ana Dal', terms: termsIn($('#kt_content')) }];
  return { identity: identity($), terms: programs[0].terms, programs };
}

export const ortak = () => simpleTable('/bilgilerim/ortak-egitim-bilgilerim');
// Adres ve iletişim bilgileri: Ortam'daki iki tablo (Adres Bilgileri, İletişim Bilgileri) olduğu gibi
export async function adresIletisim() {
  const $ = await load('/bilgilerim/adres-iletisim-bilgilerim');
  const sections = $('#kt_content table').map((_, t) => {
    const columns = $(t).find('thead th').map((_, h) => txt($(h).text())).get().filter(Boolean);
    const rows = $(t).find('tbody tr').map((_, tr) => [$(tr).find('td').map((_, td) => txt($(td).text())).get().slice(0, columns.length)]).get();
    return [{ title: cardTitle($, t), columns, rows }];
  }).get();
  return { identity: identity($), sections };
}
// İkinci yabancı dil: tablo + sayfanın üstündeki renkli kart ("İspanyolca / İkinci Yabancı Dil Tercihiniz"; ders alınmadan da görünür)
export async function yabanciDil() {
  const yol = '/bilgilerim/ikinci-yabanci-dil-bilgilerim', $ = await load(yol);
  return { ...await simpleTable(yol, $), tercih: dilTercihi($('#kt_content').text()) };
}
export const dilTercihi = s => { const l = s.split('\n').map(txt).filter(Boolean), i = l.findIndex(x => /Yabancı Dil Tercihiniz/i.test(x));
  return i < 0 ? '' : txt(l[i].replace(/(İkinci )?Yabancı Dil Tercihiniz.*$/i, '')) || (/^\p{L}{3,20}$/u.test(l[i - 1] ?? '') ? l[i - 1] : ''); };
export const odeme = () => simpleTable('/bilgilerim/odeme-bilgilerim');

// ---------- Dönem ----------

// /derslerim: yalnızca ders listesi (tek sayfa). Ayrıntılar kullanıcı bir derse tıklayınca course() ile gelir.
export async function courses() {
  const $ = await load('/derslerim');
  const list = [];
  $('#kt_content a[href*="/derslerim/"]').each((_, a) => {
    const m = ($(a).attr('href') || '').match(/\/derslerim\/(\d+)$/);
    if (!m || list.some(c => c.id === m[1])) return;
    const code = txt($(a).text());
    list.push({ id: m[1], code, name: txt($(a).parent().text()).replace(code, '').trim() });
  });
  return { courses: list };
}

// Not dağılımı tablosunda dönemin hocası, "Öğretim Dönemi" hücresindeki bilgi simgesinin ipucundadır (birden çok olabilir)
const IPUCU = ['data-bs-original-title', 'data-original-title', 'data-bs-title', 'data-bs-content', 'data-content', 'data-title', 'title', 'aria-label'];
function donemHocalari($, table) {
  const i = $(table).find('thead th').map((_, h) => txt($(h).text())).get().indexOf('Öğretim Dönemi');
  return $(table).find('tbody tr').map((_, tr) => {
    const hucre = $(tr).find('th,td').eq(i), ham = hucre.find('*').addBack().map((_, el) => IPUCU.map(a => $(el).attr(a)).find(v => v?.trim()) ?? '').get().find(Boolean) ?? '';
    return [ham.replace(/<[^>]*>/g, ',').split(/[,;/\n]+/).map(txt).filter(h => /^[\p{L} .'’-]{5,80}$/u.test(h) && h.includes(' '))];
  }).get();
}

export async function course(id) {
  if (!/^\d+$/.test(id || '')) throw new Error('Geçersiz ders numarası');
  const $ = await load('/derslerim/' + id);
  const body = txt($('#kt_content').text());
  const num = re => (body.match(re) || [])[1];
  const mail = $('#kt_content a[href^="mailto:"]').first();
  const tablo = $('#kt_content table').first(), hocalar = donemHocalari($, tablo);
  return {
    id, section: num(/(\d+)\.\s*Şube/), credit: num(/Kredi\s*([\d.,]+)/), students: num(/Öğrenci Sayısı\s*(\d+)/),
    avgGno: num(/([\d.,]+)\s*Dersi Alan Öğrencilerin GNO/),
    instructor: txt(mail.parent().contents().first().text()), instructorEmail: txt(mail.text()),
    history: tableRows($, tablo).map((r, i) => ({ ...r, hocalar: hocalar[i] ?? [] })),
  };
}

export async function schedule() {
  const $ = await load('/ders-programim');
  const t = $('#kt_content table').first();
  const days = t.find('thead th').slice(1).map((_, h) => txt($(h).text())).get();
  const slots = t.find('tbody tr').map((_, tr) => {
    const cells = $(tr).find('td').map((_, td) => {
      const a = $(td).find('a').first();
      if (!a.length) return [null];
      const lines = a.html().split(/<br\s*\/?>/i).map(s => txt(cheerio.load(s).text()));
      const [name, ...rest] = (a.attr('title') || '').split(' - ');
      return [{ code: lines[0], room: (lines[1] || '').replace(/^Derslik\s*:\s*/, ''), name: txt(name),
        instructor: txt(rest.join(' - ')), inPerson: a.hasClass('btn-danger') }];
    }).get();
    return [{ time: txt($(tr).find('th').text()), cells }];
  }).get();
  return { days, slots };
}

// ---------- Sınav takvimi ----------

const EXAMS = [
  { kind: 'ara', label: 'Ara Sınav', path: '/ara-sinav-takvimim' },
  { kind: 'final', label: 'Final', path: '/final-takvimim' },
  { kind: 'butunleme', label: 'Bütünleme', path: '/butunleme-takvimim' },
];
// Sınav günü (İstanbul gece yarısı, ms). Ara sınav sayfasında tarih hücresinde data-sort (Unix saniye) var; final sayfasında
// yok: o zaman hücredeki "GG.AA.YYYY" metninden hesaplanır (yoksa 0 sayılıp "20779 gün önce" görünüyordu).
function rowDay($, tr) {
  const ds = Number($(tr).find('td[data-sort]').attr('data-sort'));
  if (ds > 1e9) return ds * 1000;
  for (const td of $(tr).find('td').get()) {
    const m = /(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec($(td).text());
    if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]) - 3 * 3600_000;
  }
  return 0;
}
async function tryExam(e) {
  const $ = await load(e.path);
  if (accessLimited($)) return null;
  const t = $('#kt_content table').first();
  if (!t.length) return null;
  const rows = t.find('tbody tr').filter((_, tr) => $(tr).find('td').length > 1);
  const gunler = rows.map((_, tr) => rowDay($, tr)).get().filter(Boolean);
  return { e, $, rows: rows.length, first: gunler.length ? Math.min(...gunler) : 0, last: Math.max(0, ...gunler) };
}

// Birden çok takvim aynı anda açık kalabiliyor (finaller başlayınca ara sınav takvimi de açık duruyor). Sondan başa denenir:
// Bütünleme → Final → Ara Sınav; son sınavı 14 günden eski olmayan ilk takvim gösterilir (yeni dönemde geçen dönemin
// bütünlemesi açık kalsa da öne geçmez). O takvimin sınavları henüz başlamadıysa bir önceki türe de bakılır: bütünleme takvimi
// finaller sürerken açılınca kalan finaller gizlenmez. Böylesi yoksa satırı olan ilk takvim, o da yoksa açık olan en son takvim (boş liste).
const LATEST_FIRST = [...EXAMS].reverse();
const RECENT = 14 * 86_400_000;
export async function exams() {
  let open = null, filled = null, empty = null;
  for (const e of LATEST_FIRST) {
    const x = await tryExam(e);
    const now = Date.now();
    if (open) { if (x?.rows && x.last && x.last + 86_400_000 > now && x.last < open.first) open = x; break; }
    if (x?.rows && (!x.last || x.last >= now - RECENT)) { open = x; if (x.first > now) continue; break; }
    if (x?.rows) filled ??= x; else empty ??= x;
  }
  open ??= filled ?? empty;
  if (!open) return { active: null, message: 'Şu an dönemi açık bir sınav takvimi yok.', exams: [] };
  return takvim(open);
}
// Tek bir takvim, "açık olan" seçimi yapılmadan (server/sinav-arsivi.mjs: kapanmadan önceki yerler); kapalıysa null
export const sinavTakvimi = async kind => { const x = await tryExam(EXAMS.find(e => e.kind === kind)); return x?.rows ? takvim(x) : null; };
function takvim({ e, $ }) {
  const t = $('#kt_content table').first();
  const stamps = t.find('tbody tr').map((_, tr) => rowDay($, tr)).get();
  const pick = (r, ...keys) => { const k = Object.keys(r).find(h => keys.some(x => h.includes(x))); return k ? r[k] : ''; };
  const list = tableRows($, t).map((r, i) => ({
    code: pick(r, 'Ders Kodu'), name: pick(r, 'Ders Adı'), dateText: pick(r, 'Tarih'), ts: stamps[i],
    room: pick(r, 'Derslik'), start: pick(r, 'Başlangıç'), end: pick(r, 'Bitiş'), type: pick(r, 'Türü'), proctor: pick(r, 'Gözetmen'),
  })).filter(x => x.name || x.dateText)          // "Kayıt bulunamadı" gibi tek hücreli satır sınav değildir
    .sort((a, b) => a.ts - b.ts);
  return { active: { kind: e.kind, label: e.label }, exams: list };
}

// ---------- ÇAP / YAP ----------

export async function cap() {
  const $ = await load('/CAP-YAP-Basvurusu');
  if (accessLimited($)) return { active: false, message: limitMessage($) };
  const box = $('#kt_content .container').first();
  return { active: true, text: txt(box.text()) };
}

// ---------- Açılan dersler (Güz/Bahar Dönemi Ders Programı) ----------
// Sayfanın kendisi (GET) doğrulama istemez: dönemde açılan derslerin kodları ve öğretim elemanları listesi buradan gelir.
// Bir dersin şube/saat/derslik ayrıntısı Ortam'da yalnızca görünmez reCAPTCHA korumalı aramayla verilir; uygulama bu doğrulamayı
// aşmaz ve ayrı tarayıcı açmaz — bu yüzden ayrıntı alınmaz. Bölüm bazlı arama ve "hızlı dersler" bölümü de alınmaz.
const PROGRAM_PAGES = ['/Guz-Donemi-Ders-Programi', '/Bahar-Donemi-Ders-Programi', '/Yaz-Donemi-Ders-Programi'];
let programPath = PROGRAM_PAGES[0];

export async function offered() {
  let $ = null;
  for (const p of [programPath, ...PROGRAM_PAGES.filter(x => x !== programPath)]) {
    const page = await load(p).catch(() => null);
    if (page && page('select[name="courses[]"]').length) { $ = page; programPath = p; break; }
  }
  if (!$) return { active: false, message: 'Yayımlanmış bir dönem ders programı bulunamadı.', courses: [], academics: [] };
  if (accessLimited($)) return { active: false, message: limitMessage($), courses: [], academics: [] };
  const term = txt($('title').text()).replace(/\s*\|\s*/g, ' ').replace(/\s*Ders Programı.*$/i, '').replace(/\s*Dönemi$/i, '');
  const courses = $('select[name="courses[]"] option').map((_, o) => {
    const code = txt($(o).text());
    return /SINIF$/i.test(code) || !code ? [] : [{ id: $(o).attr('value'), code }];
  }).get();
  const academics = $('select[name="academic"] option').map((_, o) => txt($(o).text())).get().filter(Boolean);
  // Ders adları müfredattan (aynı oturum; sayfa önbellekte)
  const names = {};
  try { for (const t of (await mufredat()).terms) for (const c of t.courses) names[c.code] = c.name; } catch {}
  return { active: true, term, path: programPath, courses: courses.map(c => ({ ...c, name: names[c.code] || '' })), academics };
}

// ---------- Başvurular (ÇAP/YAP ve Dış İlişkiler hareketlilik formları) ----------
// Her sayfa: kapalıysa okulun mesajı; açıksa formun denetimleri (gerçek alanlar) ve başvuru listesi tabloları.
// Gönderim: formun kendi alanları + CSRF ile okulun adresine; form reCAPTCHA istiyorsa gönderim okulun sitesinde yapılır.
export const APPLY = {
  staj: { title: 'Staj Hareketliliği', form: '/dis-iliskiler/staj-hareketliligi-formu', list: '/basvurularim/staj-hareketliligi-basvurularim' },
  ogrenim: { title: 'Öğrenim Hareketliliği', form: '/dis-iliskiler/ogrenim-hareketliligi-formu', list: '/basvurularim/ogrenim-hareketliligi-basvurularim' },
  mezun: { title: 'Mezuniyet Sonrası Staj Hareketliliği', form: '/dis-iliskiler/mezuniyet-sonrasi-staj-hareketliligi-formu', list: '/basvurularim/mezuniyet-sonrasi-staj-hareketliligi-basvurularim' },
};
const FORM_PATHS = new Set(Object.values(APPLY).flatMap(a => [a.form, a.list]));
const rawForms = new Map();                      // yol -> son HTML (CSRF ve form alanları için)
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Ortam'ın "Merhaba kullanıcı, …" / "Sayın …," hitabı: metnin başından atılır
const GREETING = /^(merhaba|sayın|selam)\b[^,.!:]{0,40}[,.!:]\s*/i;
const noGreeting = s => txt(s).replace(GREETING, '').replace(/^\p{Ll}/u, c => c.toLocaleUpperCase('tr'));

function maskPage($, path) {
  const box = $('#kt_content .card-body').length ? $('#kt_content .card-body') : $('#kt_content');
  box.find('*').filter((_, el) => !$(el).children().length && GREETING.test(txt($(el).text()))).each((_, el) => {
    const rest = noGreeting($(el).text());
    if (rest) $(el).text(rest); else $(el).remove();
  });
  box.find('script,style,svg,img,iframe,.subheader,.breadcrumb').remove();
  const captcha = box.find('.g-recaptcha,[data-sitekey]').length > 0;
  const hasFile = box.find('input[type=file]').length > 0;
  box.find('input[type=hidden]').remove();
  box.find('input[type=file]').each((_, el) => { $(el).replaceWith(`<span class="muted small">Dosya ekleme okulun sitesinde yapılır.</span>`); });
  box.find('button, input[type=submit]').each((_, el) => {
    const label = txt($(el).text() || $(el).attr('value')) || 'Gönder';
    $(el).replaceWith(`<button type="button" class="btn primary" data-o-submit="${escH(path)}">${escH(label)}</button>`);
  });
  box.find('input[name], select[name], textarea[name]').each((_, el) => {
    for (const a of Object.keys(el.attribs)) if (!/^(name|type|value|checked|selected|multiple|required|placeholder|rows)$/.test(a)) $(el).removeAttr(a);
  });
  box.find('option').each((_, el) => { for (const a of Object.keys(el.attribs)) if (!/^(value|selected)$/.test(a)) $(el).removeAttr(a); });
  box.find('*').not('input,select,textarea,option,button').each((_, el) => {
    for (const a of Object.keys(el.attribs || {})) if (!/^(colspan|rowspan|for|data-o-submit|class)$/.test(a) || (a === 'class' && !/^(btn|muted)/.test(el.attribs.class))) $(el).removeAttr(a);
  });
  box.find('a').each((_, a) => { $(a).replaceWith($(a).html() || ''); });
  return { html: (box.html() || '').replace(/>\s+</g, '> <').trim(), captcha, hasFile };
}

export async function applyPage(path) {
  if (!FORM_PATHS.has(path)) throw new Error('İzin verilmeyen sayfa');
  const html = await getPage('ortam', path);
  rawForms.set(path, html);
  const $ = cheerio.load(html);
  if (accessLimited($)) return { active: false, message: noGreeting(limitMessage($)), path };
  const title = txt($('title').text()).replace(/\s*\|.*$/, '');
  return { active: true, title, path, url: 'https://ortam.etu.edu.tr' + path, ...maskPage($, path) };
}

// Formu okula gönderir (iki tıklamalı onaydan sonra çağrılır). reCAPTCHA'lı formlar burada gönderilmez.
export async function applySubmit(path, fields = {}) {
  if (!FORM_PATHS.has(path)) throw new Error('İzin verilmeyen sayfa');
  const html = rawForms.get(path) ?? await getPage('ortam', path);
  const $ = cheerio.load(html);
  if (accessLimited($)) throw new Error(limitMessage($));
  const form = $('#kt_content form').first();
  if (!form.length) throw new Error('Bu sayfada form yok');
  if (form.find('.g-recaptcha,[data-sitekey]').length) throw new Error('Bu form doğrulama (reCAPTCHA) istiyor; okulun sitesinde gönderin');
  if (form.find('input[type=file]').length) throw new Error('Bu form dosya istiyor; okulun sitesinde gönderin');
  const data = new URLSearchParams();
  form.find('input[type=hidden][name]').each((_, el) => data.append(el.attribs.name, el.attribs.value ?? ''));
  const allowed = new Set(form.find('input[name],select[name],textarea[name]').map((_, el) => el.attribs.name).get());
  for (const [k, v] of Object.entries(fields)) if (allowed.has(k) && !data.has(k)) for (const x of [].concat(v)) if (x !== false && x != null) data.append(k, x === true ? 'on' : String(x));
  const action = new URL(form.attr('action') || path, 'https://ortam.etu.edu.tr' + path);
  if (action.origin !== 'https://ortam.etu.edu.tr') throw new Error('Beklenmeyen form adresi');
  const res = await getPage('ortam', action.pathname + action.search, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: data.toString() });
  rawForms.delete(path);
  const $r = cheerio.load(res);
  const msg = txt($r('#kt_content .alert').first().text()) || 'Gönderildi; sonucu Başvurularım bölümünden kontrol edin.';
  return { ok: true, message: msg };
}
