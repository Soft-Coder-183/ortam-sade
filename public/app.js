import { Dizin, vurgula, eksiksiz, kadroBirlestir } from './arama.js';

// Arayüz (maske): her ekran yalnızca kendi /api/* ucunu, o da okulun tek sayfasını çağırır.
// bottom: masaüstünde menünün en altında. rare: Ana Sayfa kısayollarında da var.
// side: telefonda alt çubukta yok, yalnızca sol üstteki üç çizginin açtığı menüde (menüde bütün bölümler vardır). gizli: menüde görünmez (arama üstteki çubuktan açılır).
const NAV = [
  { id: 'anasayfa', label: 'Ana Sayfa', short: 'Anasayfa', icon: 'home' },
  { id: 'ara', label: 'Ara', short: 'Ara', icon: 'search', gizli: true },
  { id: 'profil', label: 'Profilim', short: 'Profilim', icon: 'user', side: true, items: [
    ['notlar', 'Not Görüntüleme'], ['program', 'Ders Programım'], ['ortalama', 'Ortalama ve Ders Planı'], ['mufredat', 'Müfredat Görüntüleme'],
    ['ortak', 'Ortak Eğitim Bilgilerim'], ['yabanci-dil', 'İkinci Yabancı Dil Bilgilerim'], ['odeme', 'Ödeme Bilgilerim'], ['bilgilerim', 'Bilgilerim']] },
  { id: 'donem', label: 'Dersler', short: 'Dersler', icon: 'calendar', items: [['derslerim', 'Derslerim'], ['program', 'Ders Programım'], ['takvim', 'Takvim']] },
  { id: 'sinav', label: 'Sınav Takvimi', short: 'Sınavlar', icon: 'clipboard' },
  { id: 'webmail', label: 'Webmail', short: 'Webmail', icon: 'mail' },
  { id: 'piazza', label: 'Piazza', short: 'Piazza', icon: 'message' },
  { id: 'uzak', label: 'Uzak', short: 'Uzak', icon: 'cap', side: true },
  // Ekstralar: telefonda alt çubukta yok (Menü'de); göze çarpsın diye renkli, dönen çerçeveyle (glow)
  { id: 'ekstra', label: 'Ekstralar', short: 'Ekstralar', icon: 'star', rare: true, side: true, glow: true, items: [
    ['acilan', 'Açılan Dersler', 'book'], ['rezervasyon', 'Rezervasyon', 'door'], ['takvim', 'Akademik Takvim', 'calendar'], ['kadro', 'Akademik Kadro', 'users'],
    ['yabanci-diller', 'Yabancı Diller', 'languages'], ['mevzuat', 'Mevzuat', 'scale'], ['duyurular', 'Öğrenci İşleri Duyuruları', 'megaphone', 'Duyurular'], ['cap', 'ÇAP/YAP - Başvurular', 'clipboard', 'ÇAP/YAP']] },
  { id: 'ubs', label: 'UBS', short: 'UBS', icon: 'landmark', side: true },
  { id: 'uzakydb', label: 'UZAKYDB', short: 'YDB', icon: 'globe', side: true },
  { id: 'arsiv', label: 'Ders Arşivi', short: 'Arşiv', icon: 'archive', side: true, items: [['ders', 'Ders Bilgisi', 'info'], ['topluluk', 'Topluluk Arşivi', 'archive']] },
  { id: 'geri-bildirim', label: 'Geri Bildirim', short: 'Geri Bildirim', icon: 'megaphone', bottom: true, side: true },
  { id: 'hakkinda', label: 'Hakkında ve SSS', short: 'Hakkında', icon: 'help', bottom: true, rare: true, side: true, items: [
    ['hakkimizda', 'Hakkımızda'], ['siteler', 'Okulun Siteleri'], ['sss', 'Sık Sorulan Sorular'], ['sorumluluk', 'Sorumluluk Reddi']] },
  { id: 'hesap', label: 'Hesap ve Ayarlar', short: 'Hesap', icon: 'settings', bottom: true, side: true },
];

const $nav = document.getElementById('nav');
const $view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Simgeler ----------
// Tek tip çizgi simgeler (24×24, renk yazı renginden). Emoji yerine her yerde bunlar kullanılır: icon('mail').
const ICONS = {
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2.5" width="6" height="3" rx="1"/><path d="m9 13 2 2 4-4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  landmark: '<path d="M2.5 10 12 4l9.5 6zM3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
  message: '<path d="M20 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"/><path d="M8 8.5h8M8 12h5"/>',
  arrows: '<path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  'file-text': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  paperclip: '<path d="m20 11.5-8.1 8.1a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3"/>',
  reply: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v4"/>',
  'reply-all': '<path d="M7 14 2 9l5-5"/><path d="m12 14-5-5 5-5"/><path d="M7 9h8a6 6 0 0 1 6 6v4"/>',
  forward: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0-6 6v4"/>',
  pencil: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h3l9 5V5L7 10H4a1 1 0 0 0-1 1z"/><path d="M19.5 9a4 4 0 0 1 0 6"/>',
  folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
  book: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20"/>',
  calculator: '<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M8.5 7h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
  pin: '<path d="M12 16v5M8 3h8l-1 6 3 3v2H6v-2l3-3z"/>',
  scale: '<path d="M12 3v18M7 21h10M4 7h16M6 7l-3 7a3.5 3.5 0 0 0 6 0zM18 7l-3 7a3.5 3.5 0 0 0 6 0z"/>',
  'chevron-right': '<path d="m9 6 6 6-6 6"/>',
  'chevron-left': '<path d="m15 6-6 6 6 6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-9 9"/>',
  video: '<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="m15.5 10 6-3.5v11l-6-3.5z"/>',
  archive: '<rect x="3" y="4" width="18" height="4.5" rx="1"/><path d="M5 8.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8.5M10 12.5h4"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  presentation: '<path d="M3 4h18M4.5 4v10a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V4M12 15v4M8.5 21l3.5-2 3.5 2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  login: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="m10 8 4 4-4 4M14 12H4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  'eye-off': '<path d="m4 4 16 16"/><path d="M9.9 5.8a9 9 0 0 1 2.1-.3c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.3 7.4A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  loader: '<path d="M12 3a9 9 0 1 0 9 9"/>',
  dot: '<circle cx="12" cy="12" r="2.5" fill="currentColor"/>',
  begen: '<path d="M7 10.5V20H4.5a1 1 0 0 1-1-1v-7.5a1 1 0 0 1 1-1z"/><path d="M7 10.5 11 3a2.4 2.4 0 0 1 2.4 2.9L12.8 9h5.6a2 2 0 0 1 2 2.4l-1.4 7a2 2 0 0 1-2 1.6H7"/>',
  send: '<path d="M21 3 10 14"/><path d="m21 3-6.5 18-4-7.5L3 9.5z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  cap: '<path d="M2 9.5 12 5l10 4.5L12 14z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9.5V15"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>',
  door: '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18"/><path d="M15 12h.01"/>',
  languages: '<path d="M4 5h8M8 3v2M5.5 5c.8 3.5 3 6 5.5 7M10.5 5c-.8 3.5-3 6-6 7.5"/><path d="m12 21 4.5-10 4.5 10M13.6 17.5h5.8"/>',
};
const icon = (name, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] ?? ''}</svg>`;

// Taze veri hazır mı diye yeniden sorma aralığı: istek yalnızca uygulamanın kendisine gider, okulun sitesine gitmez
const TAZE_BEKLE = n => [350, 600, 1000, 2000][n] ?? 3000;
let needsRefresh = false;
let loginStale = null;         // önbellekten eski veri gösteriliyor ve bu sitenin oturumu kapalı
async function api(name) {
  const r = await fetch('/api/' + name);
  const j = await r.json().catch(() => ({}));
  if (r.status === 423) showLock();                       // PIN kilidi: kilit ekranı açılır, kilit açılınca ekran yeniden çizilir
  if (!r.ok) throw Object.assign(new Error(j.error || 'Hata'), r.status === 401 ? { login: j.site, siteName: j.siteName } : {});
  if (r.headers.get('X-Refreshing')) needsRefresh = true;
  if (r.headers.get('X-Login-Required')) loginStale = r.headers.get('X-Login-Required');
  return j;
}

const state = { notTab: 'liste', day: null, mbox: 'INBOX' };

// Dersler renk renk boyanmaz: kart nötr, sol kenar yüz yüze derste TOBB ETÜ kırmızısı, çevrimiçi derste gri kesik çizgi.
const mode = b => (b.inPerson ? 'f2f' : 'online');
const gradeCls = g => /^(AA|BA|BB)$/.test(g) ? 'g-a' : /^(FF|FD|DZ|U)$/.test(g) ? 'g-f' : '';
const gradeChip = g => g ? `<span class="grade ${gradeCls(g)}">${esc(g)}</span>` : '<span class="muted">—</span>';
const todayIdx = () => (new Date().getDay() + 6) % 7;
const todayTR = () => new Date().toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' });

// ---------- ortak parçalar ----------
const header = (title, sub = '') => `<h1>${esc(title)}</h1><p class="sub">${esc(sub)}</p>`;

function tabs(items, current, key) {
  return `<div class="tabs">${items.map(([id, label]) =>
    `<button type="button" data-tab="${key}:${id}" aria-pressed="${id === current}" class="${id === current ? 'on' : ''}">${esc(label)}</button>`).join('')}</div>`;
}

function table(cols, rows) {
  return `<div class="scroll" tabindex="0"><table class="t"><thead><tr>${cols.map(c => (c[0] ? `<th>${esc(c[0])}</th>` : '<td></td>')).join('')}</tr></thead><tbody>${
    rows.map(r => `<tr>${cols.map(c => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function identityCard(p) {
  return `<div class="card idc"><b>${esc(p.name)}</b><span class="muted">${esc(p.program)} · ${esc(p.number)}</span>
    <span class="muted">${esc(p.email)} · Danışman: ${esc(p.advisor)} (${esc(p.advisorEmail)})</span></div>`;
}

// ---------- Dönem: Ders Programım ----------
function blocks(schedule) {
  // Aynı dersin art arda saatlerini tek blokta birleştirir; günlere göre blok listesi döner.
  return schedule.days.map((_, d) => {
    const out = [];
    let cur = null;
    schedule.slots.forEach((s, i) => {
      const c = s.cells[d];
      const [start, end] = s.time.split(' - ');
      if (c && cur && cur.code === c.code && cur.room === c.room && cur.last === i - 1) { cur.last = i; cur.end = end; return; }
      cur = c ? { ...c, first: i, last: i, start, end } : null;
      if (cur) out.push(cur);
    });
    return out;
  });
}

// Ders dönemleri (akademik takvim, lisans): "Derslerin … başlaması" ile "Derslerin son günü" arası. Final ve bütünleme
// haftalarında ve tatilde ders yapılmaz: bu aralıkların dışındaki günlerde programda ders gösterilmez. Takvim alınamazsa null
// (dersler her hafta gösterilir). Hazırlık programının satırları sayılmaz.
// Öğrencinin düzeyi (lisans, lisansustu, tip): sunucu Ortam sayfalarındaki program adından bilir; takvimin sekmesini seçer.
let studentLevel = 'lisans';
const levelReady = fetch('/api/duzey').then(r => (r.ok ? r.json() : null)).then(j => { if (j?.level) studentLevel = j.level; }).catch(() => {});
const LEVEL_TAB = { lisans: t => /lisans/.test(t) && !/lisansüstü/.test(t), lisansustu: t => /lisansüstü/.test(t), tip: t => /tıp/.test(t) };
const levelTabIdx = cal => {
  const tabs = cal?.tabs ?? [], low = t => t.title.toLocaleLowerCase('tr');
  const i = tabs.findIndex(t => (LEVEL_TAB[studentLevel] ?? LEVEL_TAB.lisans)(low(t)));
  return i >= 0 ? i : Math.max(0, tabs.findIndex(t => LEVEL_TAB.lisans(low(t))));
};
function classPeriods(cal) {
  const tab = cal?.tabs?.[levelTabIdx(cal)];
  const out = [];
  for (const t of tab?.terms ?? []) {
    const ok = i => !/hazırlık/i.test(i.what);
    const st = t.items.find(i => ok(i) && /derslerin.*başla/i.test(i.what) && i.start);
    const en = t.items.find(i => ok(i) && /derslerin son günü/i.test(i.what) && i.end);
    if (st && en) out.push([st.start, en.end]);
  }
  return out.length ? out : null;
}
// O günün tarihinde (gece yarısı) ders var mı
const hasClasses = (periods, date) => !periods || periods.some(([a, b]) => date >= new Date(a).setHours(0, 0, 0, 0) && date <= b);
// Haftanın günlerinden ders dönemi dışında kalanların dersleri boşaltılır
// Program şimdiki dönemin derslerini taşır: yalnızca şimdiki dönemin ders aralığında gösterilir (sonraki dönemin haftalarında
// eski dönemin dersleri görünmesin). Resmî tam tatilde ders yok; yarım günde 13.00'ten sonrası yok.
const termNow = periods => {
  if (!periods) return null;
  const sorted = [...periods].sort((a, b) => a[0] - b[0]), now = Date.now();
  return [sorted.reduce((c, p) => (p[0] <= now ? p : c), sorted[0])];
};
// Tarih, şimdiki dönemden sonraki bir dönemin ders aralığında mı (program henüz yok)
const classWeek = (per, periods, offset) => {
  const cur = termNow(periods);
  return per.map((b, d) => {
    const t = dayDate(offset, d).getTime(), h = holidayOf(t);
    if ((h && !h.half) || !hasClasses(cur, t)) return [];
    return h ? b.filter(x => minOf(x.start) < 13 * 60) : b;
  });
};

// ---------- Resmî tatiller (tek seferlik veri; internetten sorulmaz) ----------
// Kaynak: Diyanet İşleri Başkanlığı dini günler takvimi ve 2429 sayılı Kanun'a göre haber sitelerinde yayımlanan 2027 resmî tatil
// listeleri (CNN Türk, Milli Gazete, Yeniçağ ve diğerleri). [tarih, ad, yarım gün (13.00'ten sonra tatil)]. 3 Aralık 2027'ye kadar;
// yılda bir güncelle (HANDOVER > Resmî tatiller).
const TATIL = [['2027-01-01', 'Yılbaşı'], ['2027-03-08', 'Ramazan Bayramı arifesi', 1], ['2027-03-09', 'Ramazan Bayramı'], ['2027-03-10', 'Ramazan Bayramı'],
  ['2027-03-11', 'Ramazan Bayramı'], ['2027-04-23', 'Ulusal Egemenlik ve Çocuk Bayramı'], ['2027-05-01', 'Emek ve Dayanışma Günü'],
  ['2027-05-15', 'Kurban Bayramı arifesi', 1], ['2027-05-16', 'Kurban Bayramı'], ['2027-05-17', 'Kurban Bayramı'], ['2027-05-18', 'Kurban Bayramı'],
  ['2027-05-19', 'Kurban Bayramı ve Atatürk\'ü Anma, Gençlik ve Spor Bayramı'], ['2027-07-15', 'Demokrasi ve Millî Birlik Günü'],
  ['2027-08-30', 'Zafer Bayramı'], ['2027-10-28', 'Cumhuriyet Bayramı arifesi', 1], ['2027-10-29', 'Cumhuriyet Bayramı']];
const TATIL_MAP = new Map(TATIL.map(([k, name, half]) => [k, { name, half: !!half }]));
const holidayOf = t => { const d = new Date(t); return TATIL_MAP.get(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`) ?? null; };


// ---------- Ders Programı ----------
// Yalnızca haftalık dersler: tarih, sınav, tatil ve akademik gün Takvim'dedir (public/takvim.js). "Şimdi" çizgisi ders haftasında görünür.
const DAY_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const DAY_LONG = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
function weekStart(offset = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - todayIdx() + offset * 7);
  return d;
}
const dayDate = (offset, d) => new Date(weekStart(offset).getTime() + d * 864e5);

const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
// Akademik takvimin Takvim'de kısa adla gösterilen günleri: [düzen, kısa ad, tür]. Hazırlık, yatay geçiş ve ödeme satırları gösterilmez.
const AK_GUN = [[/derslerin.*başla/i, 'Derslerin ilk günü', 'ilk'], [/dönemi ders kayıtları/i, 'Ders kayıtları', 'kayit'], [/ekleme\s*\/\s*silme|ekle-sil/i, 'Ders ekle-sil', 'kayit'],
  [/dersten vazgeçme/i, 'Dersten vazgeçme', 'kayit'], [/derslerin son günü/i, 'Derslerin son günü', 'ilk'], [/^dönem sonu sınavları$/i, 'Final sınavları', 'sinav'], [/^bütünleme sınavları$/i, 'Bütünleme', 'sinav']];
function weekGrid(schedule, perDay, simdi) {
  const ranges = schedule.slots.map(s => s.time.replace(/\s/g, '').split('-').map(minOf));
  const cols = progGunler(perDay), isToday = d => simdi && d === todayIdx();
  const head = cols.map((d, i) => `<div class="h ${isToday(d) ? 'today' : ''}" style="grid-column:${i + 2};grid-row:1"><span class="dn-l">${esc(schedule.days[d] ?? DAY_LONG[d])}</span><span class="dn-s">${DAY_SHORT[d]}</span></div>`).join('');
  const times = ranges.map(([s], i) => `<div class="tm" style="grid-column:1;grid-row:${i + 2}">${hm(s)}</div>`).join('');
  const lines = ranges.map((_, i) => `<div class="gl-r" style="grid-column:2/-1;grid-row:${i + 2}"></div>`).join('') +
    cols.map((_, i) => `<div class="gl-c" style="grid-column:${i + 2};grid-row:2/span ${ranges.length}"></div>`).join('');
  const bl = cols.map((d, i) => perDay[d].map(b => `<div class="bl ${mode(b)}" title="${esc(b.name)} · ${esc(b.instructor)}${b.inPerson ? '' : ' · çevrimiçi'}" style="grid-column:${i + 2};grid-row:${b.first + 2}/span ${b.last - b.first + 1}">
      <b>${esc(b.code)}</b>${esc(b.room)}<br><small>${esc(b.name)}</small></div>`).join('')).join('');
  // Şu anki saat çizgisi: yerini updateNow() dakikada bir ayarlar (yalnızca ders haftasında ve bugün tabloda varsa).
  const tcol = simdi ? cols.indexOf(todayIdx()) : -1;
  const now = `<div class="nowline" hidden></div><div class="nowline today" hidden></div><div class="nowlabel" hidden></div>`;
  return `<div class="week card" data-satir="2" data-slots="${ranges.map(([s, e]) => `${hm(s)}-${hm(e)}`).join(',')}" data-tcol="${tcol >= 0 ? tcol + 2 : ''}"
    style="--cols:${cols.length};grid-template-columns:44px repeat(${cols.length},minmax(0,1fr));grid-template-rows:auto repeat(${ranges.length},30px)">${head}${times}${lines}${bl}${now}</div>`;
}
// Tablodaki günler: hafta içi, bir de dersi olan hafta sonu günü
const progGunler = perDay => [0, 1, 2, 3, 4, 5, 6].filter(d => d < 5 || perDay[d]?.length);

function agenda(perDay, simdi) {
  const t = todayIdx(), has = d => !!perDay[d]?.length;
  if (state.day === null || !has(state.day)) state.day = has(t) ? t : [0, 1, 2, 3, 4, 5, 6].find(has) ?? 0;
  const chips = progGunler(perDay).map(d => `<button class="chip ${d === state.day ? 'on' : ''} ${simdi && d === t ? 'today' : ''}" data-day="${d}">${DAY_SHORT[d]}</button>`).join('');
  return `<div class="agenda" data-today="${simdi && state.day === t ? 1 : ''}"><div class="day-chips">${chips}</div>${
    (perDay[state.day] ?? []).map(b => `<div class="slot ${mode(b)}" data-s="${b.start}" data-e="${b.end}"><div class="time">${b.start}<br><span class="muted">${b.end}</span></div>
      <div><b>${esc(b.code)}</b> · ${esc(b.name)}<br><span class="muted">${esc(b.room)} · ${esc(b.instructor)}${b.inPerson ? '' : ' · çevrimiçi'}</span></div></div>`).join('') || '<div class="msg">Bu gün ders yok.</div>'}</div>`;
}

// Telefonda görünüm: günlük liste (varsayılan) ya da haftalık tablo; seçim bu cihazda saklanır. Masaüstünde hep tablo.
let progView = (() => { try { return localStorage.getItem('program-gorunum') || 'gun'; } catch { return 'gun'; } })();
let progSon = null;              // indirilecek program: { gunler, saatler }
async function viewProgram(r, ctx) {
  const [s, cal] = await Promise.all([api('schedule'), api('etu-takvim').catch(() => null)]);
  const per = blocks(s), var_ = per.some(d => d.length);
  const simdi = var_ && classWeek(per, classPeriods(cal), 0).some(d => d.length);      // bu hafta ders var mı (dönem dışı, tatil haftası)
  progSon = var_ ? { gunler: progGunler(per).map(d => ({ ad: s.days[d] ?? DAY_LONG[d], dersler: per[d] })), saatler: s.slots.map(x => hm(minOf(x.time.replace(/\s/g, '').split('-')[0]))) } : null;
  ctx.after = startNowTicker;
  const toggle = `<div class="prog-mode wk-btns" role="group" aria-label="Görünüm">${[['gun', 'Günlük'], ['hafta', 'Haftalık']].map(([k, l]) =>
    `<button type="button" data-prog-view="${k}" class="${progView === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  return header('Ders Programım', 'Kırmızı kenar yüz yüze, kesikli kenar çevrimiçi') +
    `<div class="prog-is">${var_ ? `<button type="button" class="btn" data-prog-indir>${icon('download')}Programı indir</button>` : ''}<a class="btn" href="#/donem/takvim">${icon('calendar')}Takvim</a></div>` +
    (var_ ? toggle + (simdi ? '' : '<div class="card msg prog-off">Bu hafta ders yok. Aşağıdaki, Ortam\'daki son ders programın.</div>') +
      `<div class="prog prog-${progView}"><div class="week-wrap">${weekGrid(s, per, simdi)}</div>${agenda(per, simdi)}</div>` +
      `<p class="muted small">Sınavlar, tatiller ve önemli günler Takvim'de. Program değişmiş olabilir; emin olmak için okulun programına bak.</p>`
      : '<div class="card msg">Ortam\'da ders programın henüz yok.</div>');
}
document.addEventListener('click', async e => {
  if (e.target.closest('#view [data-prog-indir]') && progSon) {
    try { await (await import('./program-resim.js')).indir(progSon.gunler, progSon.saatler); toast('Program indirildi: ders-programim.png'); } catch { toast('Program indirilemedi'); }
    return;
  }
  const b = e.target.closest('#view [data-prog-view]');
  if (!b) return;
  progView = b.dataset.progView;
  try { localStorage.setItem('program-gorunum', progView); } catch {}
  render();
});
// ---------- Ders Programı sonu ----------

// Şu anki saat: haftalık tabloda yatay çizgi (bugünün sütununda kalın, noktalı), telefondaki gün listesinde "şimdi" işareti.
// Ders saatleri arasında (teneffüs) çizgi iki satırın arasına konur. Sayfa açıkken dakika başında güncellenir.
const ROW_PX = 30, GAP_PX = 4;                 // .week satır yüksekliği ve satır aralığı (style.css ile aynı)
const minOf = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
function nowPos(slots, mins) {
  if (!slots.length || mins < slots[0][0] || mins > slots.at(-1)[1]) return null;
  for (let i = 0; i < slots.length; i++) {
    const [s, e] = slots[i];
    if (mins >= s && mins <= e) return { row: i, offset: Math.round(((mins - s) / (e - s)) * ROW_PX) };
    if (slots[i + 1] && mins > e && mins < slots[i + 1][0]) return { row: i, offset: ROW_PX + GAP_PX / 2 };
  }
  return null;
}

function updateNow() {
  const d = new Date();
  const mins = d.getHours() * 60 + d.getMinutes();
  const label = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  const wk = $view.querySelector('.week[data-slots]');
  if (wk) {
    const pos = nowPos(wk.dataset.slots.split(',').filter(Boolean).map(x => x.split('-').map(minOf)), mins);
    const show = !!(pos && wk.dataset.tcol);
    wk.querySelectorAll('.nowline, .nowlabel').forEach(el => {
      el.hidden = !show;
      if (!show) return;
      el.style.gridRow = String(pos.row + Number(wk.dataset.satir));
      el.style.marginTop = `${pos.offset}px`;
      if (el.classList.contains('today')) el.style.gridColumn = wk.dataset.tcol;
      if (el.classList.contains('nowlabel')) el.textContent = label;
    });
  }
  const ag = $view.querySelector('.agenda');
  if (!ag) return;
  ag.querySelectorAll('.now-mark').forEach(x => x.remove());
  ag.querySelectorAll('.slot.now').forEach(x => x.classList.remove('now'));
  if (ag.dataset.today !== '1') return;
  const slots = [...ag.querySelectorAll('.slot[data-s]')];
  const ranges = slots.map(el => [minOf(el.dataset.s), minOf(el.dataset.e)]);
  if (!slots.length || mins < ranges[0][0] || mins > ranges.at(-1)[1]) return;
  const i = ranges.findIndex(([s, e]) => mins >= s && mins <= e);
  if (i >= 0) {                                  // derstesiniz: kartın içinde, geçen süre oranında
    const [s, e] = ranges[i];
    slots[i].classList.add('now');
    slots[i].insertAdjacentHTML('beforeend', `<div class="now-mark in" style="top:${Math.round(((mins - s) / (e - s)) * 100)}%" title="Şu an ${label}"></div>`);
  } else {                                       // teneffüs/boş saat: iki kartın arasında
    slots[ranges.findIndex(([s]) => s > mins)].insertAdjacentHTML('beforebegin', `<div class="now-mark"><span>şimdi · ${label}</span></div>`);
  }
}

let nowTimer = null;
function startNowTicker() {
  clearTimeout(nowTimer);
  updateNow();
  const tick = () => {
    if (!$view.querySelector('.week[data-slots], .agenda')) { nowTimer = null; return; }   // sayfadan çıkıldı
    updateNow();
    nowTimer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
  };
  nowTimer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
}

// ---------- Dönem: Derslerim (Ortam + Uzak + Piazza) ----------
// #/donem/derslerim → birleşik ders listesi; #/donem/derslerim/<ders>/<genel|uzak|piazza> → dersin sayfası.
// Her sekme yalnızca kendi kaynağını çeker; haftalardaki etkinlikler, gönderiler ve kaynaklar tıklanınca yüklenir.
const SOURCE_NAMES = { ortam: 'Ortam', uzak: 'Uzak', piazza: 'Piazza' };
function sourcesBanner(d) {
  return Object.entries(d.sources).filter(([, s]) => s !== 'ok').map(([site, s]) => `<div class="banner">${s === 'login'
    ? `${SOURCE_NAMES[site]} oturumu kapalı; ${SOURCE_NAMES[site]} içerikleri listede yok. ${loginButton('Giriş yap', site)}`
    : `${SOURCE_NAMES[site]} verisi alınamadı: ${esc(d.errors[site] || '')}`}</div>`).join('');
}

async function viewDerslerim(r, ctx) {
  if (r.param) return viewCourse(r, ctx);
  const d = await api('derslerim');
  return header('Derslerim', `${d.courses.length} ders · Ortam, Uzak ve Piazza bir arada`) + sourcesBanner(d) + `<div class="list">${d.courses.map(c =>
    `<a class="card course-row" href="#/donem/derslerim/${encodeURIComponent(c.key)}">
      <span class="cr-name"><span class="code">${esc(c.code)}</span><span>${esc(c.name)}</span></span>
      <span class="badges">${srcDots(notif.byCourseSrc?.[c.key], false, c.key)}${c.uzak ? `<span class="pill src-uzak pill-go" data-ngo="${esc(c.key)}" data-src="uzak" role="link" title="Uzak sekmesini aç">Uzak</span>` : ''}${c.piazza ? `<span class="pill src-piazza pill-go" data-ngo="${esc(c.key)}" data-src="piazza" role="link" title="${c.piazza.fresh ? 'Yeni gönderilere git' : 'Piazza sekmesini aç'}">Piazza${c.piazza.fresh ? ` · ${c.piazza.fresh} yeni` : ''}</span>` : ''}
        ${icon('chevron-right', 'go')}</span>
    </a>`).join('')}</div>`;
}

// Sekmeler: Tümü (Piazza'nın son gönderileri ve kaynakları, Uzak içeriği, en altta Derse Bakış — tek sayfada), Piazza, Uzak,
// Derse Bakış (Ortam'daki ders bilgisi). Ders açılınca Tümü gelir. Her bölüm kendi kaynağından gelir; biri açılamazsa diğerleri görünür.
let courseNews = { key: null, items: [] };
const COURSE_TABS = [['tumu', 'Tümü'], ['uzak', 'Uzak'], ['piazza', 'Piazza'], ['bakis', 'Derse Bakış']];
async function viewCourse(r, ctx) {
  const [key, tabId, item] = r.param.split('/');
  const back = '<p><a href="#/donem/derslerim">← Derslerim</a></p>';
  const d = await api('derslerim');
  const c = d.courses.find(x => x.key === key);
  if (!c) return back + '<div class="card msg">Ders bulunamadı.</div>';
  const avail = COURSE_TABS.filter(([id]) => (id === 'tumu' ? true : id === 'bakis' ? c.ortamId : c[id]));
  const tab = (avail.find(t => t[0] === (tabId === 'genel' ? 'bakis' : tabId)) ?? avail[0])[0];
  const base = `#/donem/derslerim/${encodeURIComponent(key)}`;
  const bar = `<div class="tabs">${avail.map(([id, label]) => `<a href="${base}/${id}" class="${id === tab ? 'on' : ''}">${label}${
    id === 'piazza' && c.piazza.fresh ? ` · ${c.piazza.fresh} yeni` : ''}</a>`).join('')}</div>`;
  const ars = await api('arsiv-ders?kod=' + encodeURIComponent(key)).catch(() => null);
  const arsLink = ars?.dosya ? `<a class="btn ghost ar-ders" href="#/arsiv/topluluk/${esc(ars.id)}">${icon('archive')}Ders arşivi · ${ars.dosya} dosya</a>` : '';
  const overview = async () => `<div class="card">${courseBody(await api('course?id=' + c.ortamId))}</div>`;
  let body;
  if (tab === 'tumu') {
    // Bölümler paralel yüklenir; hata veren bölüm yerinde kısa bir mesaj gösterir
    const part = (title, link, fn) => fn().then(html => ({ title, link, html }),
      e => ({ title, link, html: e.login ? `<div class="card">${loginGate(e.login, e.siteName)}</div>` : `<div class="card msg err">${esc(e.message)}</div>` }));
    const parts = await Promise.all([
      c.uzak && part('Uzak', `${base}/uzak`, () => courseUzak(c, { sub: true })),
      c.piazza && part('Piazza', `${base}/piazza`, () => coursePiazza(c, { recent: 4, resources: 'inline' })),
      c.ortamId && part('Derse Bakış', `${base}/bakis`, overview),
    ].filter(Boolean));
    body = parts.map(p => `<section class="course-part"><div class="course-part-h"><h2>${p.title}</h2><a class="muted" href="${p.link}">Yalnızca ${p.title} →</a></div>${p.html}</section>`).join('')
      || '<div class="card msg">Bu ders için gösterilecek içerik yok.</div>';
  } else body = tab === 'bakis' ? await overview() : tab === 'uzak' ? await courseUzak(c) : await coursePiazza(c);
  if (item && ctx) ctx.after = () => setTimeout(() => focusCourseItem(tab, c, decodeURIComponent(item)), 0);
  // Açılınca okundu yapılır; sayfa sessizce yenilenince kutu kaybolmasın diye bu dersin yenileri ders değişene kadar tutulur
  const unread = notif.items.filter(n => !n.read && n.course === c.key);
  if (courseNews.key !== c.key || unread.length) courseNews = { key: c.key, items: unread };
  const news = courseNews.items;
  if (unread.length) post('/api/notifications/read', { course: c.key }).then(r => r.json()).then(j => { notif = j; renderNav(route()); }).catch(() => {});
  const newsBox = news.length ? `<div class="card news"><b>Yeni</b><ul>${news.map(n => `<li><span class="sdot src-${esc(n.source)}"></span><span><a href="${esc(n.link)}">${esc(n.source === 'piazza' ? 'Piazza' : 'Uzak')}</a> · ${esc(n.text)} <span class="muted small">${whenTR(n.t)}</span></span></li>`).join('')}</ul></div>` : '';
  const bilgi = c.ortamId ? `<a class="btn ghost ar-ders" href="${dersHref(c.code)}">${icon('info')}Ders bilgisi</a>` : '';
  return back + header(`${c.code} · ${c.name}`) + newsBox + bar + arsLink + bilgi + body;
}

// #/donem/derslerim/<ders>/piazza/<gönderi> ve .../uzak/<etkinlik>: bildirimden gelinince o gönderi açılır (yanıtlarıyla) ya da
// etkinlik vurgulanır. Gönderi Tümü'nün son gönderileri arasında değilse Piazza sekmesinde bulunur.
async function focusCourseItem(tab, c, item) {
  if (tab === 'piazza' && /^\d+$/.test(item)) item = (await api('piazza-feed?nid=' + c.piazza?.id).catch(() => null))?.posts?.find(p => String(p.nr) === item)?.id ?? item;
  const el = tab === 'piazza'
    ? [...$view.querySelectorAll('details[data-lazy]')].find(d => d.dataset.lazy === (item === 'kaynaklar' ? `pres:${c.piazza?.id}` : `ppost:${c.piazza?.id}:${item}`))
    : [...$view.querySelectorAll('.mi')].find(x => x.dataset.lazy?.endsWith('view.php?id=' + item)
      || x.querySelector(`[data-ulink="${CSS.escape(item)}"]`) || x.querySelector('[data-file]')?.dataset.file.endsWith('cm=' + item));
  if (!el) return;
  if (el.tagName === 'DETAILS') el.open = true;
  el.scrollIntoView({ block: 'start' });
  // Bildirim bağlantısı bir kez kullanılır: adresten gönderi/etkinlik kısmı atılır, uygulama yeniden açılınca ya da sayfa
  // sessizce yenilenince aynı öğe tekrar vurgulanmaz (açık gönderi sessiz yenilemede açık kalır). Adres yeniden açılırsa yine vurgulanır.
  const seg = location.hash.split('/');
  if (seg.length === 4 && seg[1] === 'uzak') history.replaceState(history.state, '', seg.slice(0, 3).join('/'));
  if (seg.length === 6 && seg[1] === 'donem' && seg[2] === 'derslerim') history.replaceState(history.state, '', seg.slice(0, 5).join('/'));
  // Turuncu vurgu, kullanıcı sayfada bir yere basana kadar kalır (kendiliğinden sönüp kafa karıştırmasın)
  el.classList.add('nt-hl');
  setTimeout(() => document.addEventListener('pointerdown', () => el.classList.remove('nt-hl'), { once: true, capture: true }), 300);
}

// Uzak: haftalar/konular. Dosyalar görüntüleyicide açılır ya da iner; diğer etkinliklerin sayfası açılınca yüklenir.
const KIND_ICON = { pdf: 'file-text', document: 'file-text', powerpoint: 'presentation', spreadsheet: 'table', archive: 'archive', image: 'image', text: 'file', mpeg: 'video', video: 'video' };
const MOD_ICON = { forum: 'megaphone', assign: 'pencil', quiz: 'help', folder: 'folder', page: 'file', url: 'link', resource: 'paperclip' };
const VIDEO = /^(mpeg|video|quicktime|avi|wmv|flash)$/;

// sub: Tümü sekmesinde başlıklar bir kademe küçük (h3), içeriği olmayan haftalar atlanır.
// site: 'uzak' ya da 'uzakydb' (ikisi de Moodle; aynı görünüm).
async function courseUzak(c, { sub = false, site = 'uzak' } = {}) {
  const u = await api(`${site}-course?id=` + c.uzak.id);
  const sections = sub ? u.sections.filter(s => s.items.length || s.summary) : u.sections;
  // Notlar: Moodle not raporu (öğrencinin kendi notları), açınca yüklenir. UZAKYDB'de bu satırı ydbCourse ekler.
  const notes = site === 'uzak' ? `<div class="card mitems">${lazy(`mpage:uzak:/grade/report/user/index.php?id=${c.uzak.id}`, `${icon('clipboard')}<span>Notlar</span>`, 'mi')}</div>` : '';
  if (!sections.length) return notes + '<div class="card msg">Bu derste Uzak\'ta içerik yok.</div>';
  const h = sub ? 'h3' : 'h2';
  return notes + sections.map(s => `<${h}>${esc(s.name)}</${h}>${s.summary ? `<div class="card rich mdesc" data-mbox>${s.summary}</div>` : ''}
    ${s.items.length || !s.summary ? `<div class="card mitems">${s.items.map(i => uzakItem(i, site)).join('') || '<span class="muted">Bu bölüm boş.</span>'}</div>` : ''}`).join('');
}

function uzakItem(i, site = 'uzak') {
  // html ve desc sunucuda temizlenmiş HTML'dir (server/moodle.mjs clean)
  if (i.type === 'label') return `<div class="mi label rich mdesc" data-mbox>${i.html ?? esc(i.text)}</div>`;
  const desc = i.desc ? `<div class="rich mdesc" data-mbox>${i.desc}</div>` : '';
  if (i.type === 'resource' && VIDEO.test(i.kind || ''))      // büyük video dosyaları okulun sitesinde oynatılır
    return `<div class="mi"><a class="mi-main" href="${esc(/^https?:\/\//.test(i.url) ? i.url : '#')}" target="_blank" rel="noopener">${icon(KIND_ICON[i.kind])}<span>${esc(i.name)} <span class="muted small">(Uzak'ta açılır)</span></span></a>${desc}</div>`;
  if (i.type === 'resource') return `<div class="mi"><button class="mi-main" data-file="/api/file/moodle?site=${site}&amp;cm=${i.cmid}"
    data-kind="${esc(i.kind || '')}" data-title="${esc(i.name)}">${icon(KIND_ICON[i.kind] || 'paperclip')}<span>${esc(i.name)}</span></button>${desc}</div>`;
  if (i.type === 'url') return `<div class="mi"><button class="mi-main" data-ulink="${i.cmid}" data-site="${site}">${icon('link')}<span>${esc(i.name)}</span></button>${desc}</div>`;
  // Açıklama satır kapalıyken de görünür (Uzak'taki gibi)
  const row = lazy(`mpage:${site}:/mod/${i.type}/view.php?id=${i.cmid}`,
    `${icon(MOD_ICON[i.type] || 'dot')}<span>${esc(i.name)}</span> <span class="pill gray">${esc(MOD[i.type] || i.type)}</span>`, 'mi');
  return desc ? `<div class="mi-desc">${row}${desc}</div>` : row;
}

// Piazza: gönderiler (açılınca içerik ve yanıtlar) ve kaynaklar.
// Varsayılan (Piazza sekmesi): kaynaklar açılınca yüklenir, bütün gönderiler. Tümü sekmesi: en yeni `recent` gönderi ve
// kaynaklar doğrudan (resources: 'inline').
async function coursePiazza(c, { recent = 0, resources = 'lazy' } = {}) {
  const nid = c.piazza.id;
  const [f, res] = await Promise.all([api('piazza-feed?nid=' + nid), resources === 'inline' ? api('piazza-resources?nid=' + nid).catch(() => null) : null]);
  const list = recent ? [...f.posts].sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0)).slice(0, recent) : f.posts;
  const posts = list.map(p => pzSatir(nid, p)).join('');
  const h = recent ? 'h3' : 'h2';
  const yeni = f.yazma?.gonderi ? `<button type="button" class="btn" data-pz-yaz="gonderi" data-nid="${esc(nid)}">${icon('pencil')}Yeni gönderi</button>` : '';
  pzModul();
  const postsHtml = `<div class="pz-ust"><${h}>${recent ? 'Son gönderiler' : 'Gönderiler'}</${h}>${yeni}</div><div class="pz-yuva" data-pz-yuva="${esc(nid)}:gonderi"></div>
    <div class="list" data-pz-liste="${esc(nid)}" data-adet="${recent}">${posts || '<div class="card msg">Gönderi yok.</div>'}</div>`;
  if (resources === 'inline') return postsHtml + `<h3>Kaynaklar</h3><div class="card res rich">${res ? resView(res) : '<p class="muted">Kaynaklar alınamadı.</p>'}</div>`;
  return lazy(`pres:${nid}`, `${icon('book')}<b>Kaynaklar</b> <span class="muted small">ders notları, dosyalar</span>`, 'card res') + postsHtml;
}
const pzSatir = (nid, p) => lazy(`ppost:${nid}:${p.id}`, `<span class="pz-bas"><b>${p.pinned ? icon('pin', 'pinned') : ''}${esc(p.subject)}</b>
      <span class="muted small">@${p.nr}${p.updated ? ' · ' + whenTR(p.updated) : ''}${p.role ? ` · ${pzAd(p)}` : ''}${p.isNew ? ' · <b class="pz-yeni">yeni</b>' : ''}</span></span>`,
'card post' + (p.isNew ? ' unread' : ''), p.snippet ? `<p class="muted snip">${esc(p.snippet)}</p>` : '');

// Yazan: hocada ve öğrencide yalnızca adı (hoca renkli), asistanda "Ad Soyad - Asistan", anonimde "Anonim"; adı bilinmiyorsa rolü.
const pzAdDuz = y => (y.role === 'Ders asistanı' ? (y.who ? `${y.who} - Asistan` : 'Asistan') : y.who || y.role);
const pzAd = y => (y.role && y.role !== 'Öğrenci' ? `<span class="pz-hoca">${esc(pzAdDuz(y))}</span>` : esc(pzAdDuz(y)));
// Gönderinin içi. Her yanıt ve tartışma ayrı blok: üstte yazan ve tarih, altında metin; tartışmanın yanıtları tek çizgiyle bağlı.
// Yazma düğmeleri, beğeni ve kendiliğinden tazeleme piazza-yaz.js'tedir; formlar .pz-yuva içine açılır.
const pzHam = {};                             // "sınıf:gönderi" -> son çizilen içerik (değişti mi diye)
function postView(p) {
  const y = p.yazma ?? {}, yuva = id => `<div class="pz-yuva" data-pz-yuva="${esc(`${p.nid}:${id}`)}"></div>`;
  const begen = x => (y.begeni ? `<button type="button" class="pz-is${x.liked ? ' on' : ''}" data-pz-begen="${esc(x.id)}" data-tur="${esc(x.type)}" aria-pressed="${!!x.liked}" aria-label="Beğen">${icon('begen')}<span data-sayi>${x.likes || ''}</span></button>`
    : x.likes ? `<span class="pz-is">${icon('begen')}${x.likes}</span>` : '');
  const is = (tur, x, ad) => `<button type="button" class="pz-is" data-pz-yaz="${tur}" data-cid="${esc(x.id)}">${ad}</button>`;
  const ust = x => `<div class="pz-kim"><b>${(x.yazar ?? []).map(pzAd).join(', ') || 'Yazan bilinmiyor'}</b> <span class="muted small">${[x.kind, x.created ? whenTR(x.created) : ''].filter(Boolean).join(' · ')}</span></div>`;
  const yanit = x => `<div class="prep">${ust(x)}<div class="rich">${x.html}</div><div class="pz-isler">${begen(x)}</div>${x.replies?.length ? x.replies.map(yanit).join('') : ''}</div>`;
  const blok = a => `<div class="pans">${ust(a)}<div class="rich">${a.html}</div><div class="pz-isler">${begen(a)}${a.type === 'followup' && y.tartisma ? is('yanit', a, 'Yanıtla') : ''}</div>${
    a.replies?.length ? `<div class="pz-yanitlar">${a.replies.map(yanit).join('')}</div>` : ''}${a.type === 'followup' ? yuva(`yanit:${a.id}`) : ''}</div>`;
  const isler = begen(p) + (p.type === 'question' && y.cevap && !p.answers.some(a => a.type === 's_answer') ? is('cevap', p, 'Soruyu yanıtla') : '') + (y.tartisma ? is('tartisma', p, 'Yorum yaz') : '');
  return pzHam[`${p.nid}:${p.id}`] = `<div class="pz-govde" data-pz-g="${esc(`${p.nid}:${p.id}`)}" data-kod="${esc(y.kod || '')}"${y.anonim ? ' data-anonim' : ''}><div class="rich">${p.html || ''}</div>
    <div class="pz-isler">${isler}</div>${yuva(`cevap:${p.id}`)}${yuva(`tartisma:${p.id}`)}${p.answers.map(blok).join('')}</div>`;
}
let pzM = null;
const pzModul = () => (pzM ??= import('./piazza-yaz.js').then(m => { m.kur({ $view, post, store, stored, toast, esc, icon, loginButton, pzSatir, postView, pzHam, panels, linkResources }); return m; })
  .catch(e => { pzM = null; console.error('piazza-yaz', e.message); return null; }));
$view.addEventListener('click', async e => {
  const b = e.target.closest('[data-pz-yaz], [data-pz-begen]');
  if (!b) return;
  e.preventDefault();
  const m = await pzModul();
  if (!m) return toast('Açılamadı, yeniden dene');
  if (b.dataset.pzBegen) m.begen(b); else m.ac(b);
});

// Piazza kaynakları: her bölüm bir başlık ve dosya blokları. Ad okunur hale getirilir (alt çizgi boşluk olur, uzantı ayrı etiket),
// uzun adlar satıra sığar; ad seçilip kopyalanabilir (seçim yapılırken dosya açılmaz). Asıl ad bloğun ipucunda durur.
const RES_KIND = { pdf: 'pdf', ppt: 'slayt', pptx: 'slayt', key: 'slayt', doc: 'belge', docx: 'belge', odt: 'belge', txt: 'belge', md: 'belge',
  xls: 'tablo', xlsx: 'tablo', csv: 'tablo', zip: 'arsiv', rar: 'arsiv', '7z': 'arsiv', tar: 'arsiv', gz: 'arsiv',
  png: 'resim', jpg: 'resim', jpeg: 'resim', gif: 'resim', mp4: 'video', mov: 'video', py: 'kod', c: 'kod', h: 'kod', java: 'kod', ipynb: 'kod', sh: 'kod', s: 'kod' };
function resItem(r, i, src = `/api/file/piazza?nid=${r.nid}&rid=${i.id}`) {
  const m = i.name.match(/^(.*?)\.([a-z0-9]{1,5})$/i);
  const ext = i.type === 'link' ? 'bağlantı' : (m?.[2] || 'dosya').toLowerCase();
  const kind = i.type === 'link' ? 'link' : RES_KIND[ext] || 'dosya';
  const label = (m ? m[1] : i.name).replace(/_+/g, ' ').replace(/\s+/g, ' ').trim() || i.name;
  const t = Date.parse(i.date || '');
  const meta = `<span class="res-ext k-${kind}">${esc(ext)}</span>${Number.isFinite(t) ? `<span class="res-date">${new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>` : ''}`;
  const body = `<span class="res-name">${esc(label)}</span><span class="res-meta">${meta}</span>`;
  if (i.type === 'link') return /^https?:\/\//i.test(i.url || '') ? `<a class="res-item k-${kind}" href="${esc(i.url)}" target="_blank" rel="noopener" title="${esc(i.name)} · ${esc(i.url)}">${icon('link', 'res-ic')}${body}</a>` : '';
  return `<div class="res-item k-${kind}" role="button" tabindex="0" title="${esc(i.name)}" data-file="${esc(src)}" data-title="${esc(i.name)}">${icon(kind === 'pdf' || kind === 'belge' ? 'file-text' : kind === 'slayt' ? 'presentation' : kind === 'arsiv' ? 'archive' : kind === 'tablo' ? 'table' : kind === 'resim' ? 'image' : kind === 'video' ? 'video' : 'paperclip', 'res-ic')}${body}</div>`;
}
// Bölümün toplu indirme düğmeleri (iki ve daha çok dosyada): Windows'ta klasöre, her yerde zip olarak; bölümde zip varsa
// "Zipleri açarak" (Windows'ta klasöre, telefonda açılmış içerikli tek zip). İş sunucuda yapılır (server/toplu.mjs).
function resBulk(r, s, i) {
  const files = s.items.filter(x => x.type !== 'link');
  if (files.length < 2) return '';
  const b = (mode, label, title) => `<button type="button" class="btn ghost" data-res-dl="${mode}" data-nid="${esc(r.nid)}" data-s="${i}" title="${esc(title)}">${icon('download')}${label}</button>`;
  const zips = files.some(x => /\.zip$/i.test(x.name));
  return `<span class="res-dl">${window.Native ? '' : b('klasor', 'Klasöre indir', `${files.length} dosya İndirilenler'de yeni bir klasöre iner`)}${
    b('zip', 'Zip olarak', `${files.length} dosya tek zip dosyasında`)}${
    zips ? b('ayikla', 'Zipleri açarak', window.Native ? 'Bölümdeki zipler açılmış hâlde, tek zip dosyasında' : 'Bölümdeki zipler açılmış hâlde, klasörleriyle İndirilenler\'de yeni bir klasöre') : ''}</span>`;
}
const resView = r => (r.sections.length ? r.sections.map((s, i) => `<section class="res-sec"><h3>${esc(s.title)} <span class="res-count">${s.items.length}</span>${resBulk(r, s, i)}</h3>
  <div class="res-grid">${s.items.map(i => resItem(r, i)).join('')}</div></section>`).join('')
  : '<p class="muted">Bu sınıfta kaynak yok.</p>');

// ---------- Açılınca yüklenen bölümler ----------
// key: "tür:argüman". İçerik bu oturumda bir kez çekilir (yeniden çizimde açık kalan bölüm boş görünmesin).
const panels = {};
const lazy = (key, summary, cls = 'card', extra = '') => `<details class="${cls} lazy" data-lazy="${esc(key)}"><summary>${summary}</summary>${extra}
  <div class="lz rich">${panels[key] ?? '<p class="muted">Yükleniyor…</p>'}</div></details>`;
$view.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.res-item[data-file]')) { e.preventDefault(); e.target.click(); }
});
// Kaynak bölümünü toplu indirme: klasöre (Windows: sunucu İndirilenler'e yazar, Gezgin açılır) ya da zip (tarayıcıya iner;
// telefonda core.mjs İndirilenler'e kaydeder). Dosyalar sırayla indirildiği için birkaç saniye ile birkaç dakika sürebilir.
$view.addEventListener('click', async e => {
  const b = e.target.closest('[data-res-dl]');
  if (!b || b.disabled) return;
  e.preventDefault();
  const { resDl: mode, nid, s } = b.dataset;
  const label = b.innerHTML;
  b.disabled = true;
  b.innerHTML = icon('loader', 'spin') + 'İndiriliyor…';
  try {
    if (mode === 'klasor' || (mode === 'ayikla' && !window.Native)) {
      const r = await post('/api/piazza-klasor', { nid, s: Number(s), ayikla: mode === 'ayikla' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'İndirilemedi');
      toast(`${j.count} dosya indirildi: ${j.dir}${j.failed ? ` (${j.failed} dosya indirilemedi, klasördeki listeye bak)` : ''}`);
    } else {
      const r = await fetch(`/api/file/piazza-zip?nid=${encodeURIComponent(nid)}&s=${encodeURIComponent(s)}${mode === 'ayikla' ? '&ayikla=1' : ''}`);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'İndirilemedi');
      const name = decodeURIComponent(r.headers.get('X-File-Name') || '') || 'piazza.zip';
      const url = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement('a'), { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 120_000);
    }
  } catch (err) {
    toast(err.message);
  }
  b.disabled = false;
  b.innerHTML = label;
});
// Piazza gönderisinde ilk geçen "resources…" ya da "kaynaklar…" sözcüğü dersin Piazza kaynaklarına bağlanır (gönderide bağlantı
// olmasa bile). Sözcük zaten Piazza'nın kaynak sayfasına bağlantıysa o bağlantı uygulamadaki kaynaklara çevrilir.
const RES_WORD = /(?<![\p{L}])(res[ou]*r[cs]e?s?|kaynaklar)\p{L}*/iu;   // "Resourses" gibi yazım hataları da
async function linkResources(box, nid) {
  const key = (await api('derslerim').catch(() => null))?.courses?.find(c => c.piazza?.id === nid)?.key;
  if (!key) return;
  const href = `#/donem/derslerim/${encodeURIComponent(key)}/piazza/kaynaklar`;
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const m = n.data.match(RES_WORD);
    if (!m) continue;
    const a0 = n.parentElement.closest('a');
    if (a0) {
      if (!/piazza\.com/i.test(a0.getAttribute('href') || '')) continue;   // başka bir yere giden bağlantıya dokunulmaz
      a0.setAttribute('href', href); a0.removeAttribute('target'); a0.classList.add('res-link'); return;
    }
    const word = n.splitText(m.index);
    word.splitText(m[0].length);
    const a = document.createElement('a');
    a.href = href; a.className = 'res-link'; a.title = 'Dersin Piazza kaynakları';
    word.replaceWith(a); a.append(word);
    return;
  }
}
const LOADERS = {
  mpage: async arg => { const i = arg.indexOf(':'); return mpageView(await api(`${arg.slice(0, i)}-page?path=${encodeURIComponent(arg.slice(i + 1))}`)); },
  ppost: async arg => { const [nid, cid] = arg.split(':'); return postView(await api(`piazza-post?nid=${nid}&cid=${cid}`)); },
  pres: async nid => resView(await api('piazza-resources?nid=' + nid)),
};
// Sayfada okulun sitesinde yapılacak bir işlem (sınava başla, ödev yükle, gönder…) varsa üstte o siteye bağlantı çıkar.
// Safe Exam Browser isteyen sınavlarda: SEB indirme bağlantısı, yapılandırma dosyası (.seb) ve "SEB'i başlat" bağlantısı içerikte kalır.
const mpageView = p => (p.actions?.length && p.source ? `<div class="banner mp-act">${icon('external')}<span><b>${p.actions.map(esc).join(' · ')}</b>
    okulun sitesinde yapılır.</span><a class="btn" href="${esc(p.source)}" target="_blank" rel="noopener">Sitede aç</a></div>` : '') +
  (p.html || '<p class="muted">Bu sayfada gösterilecek içerik yok.</p>');

async function openLazy(el) {
  const key = el.dataset.lazy;
  if (panels[key]) { if (key.startsWith('ppost:')) pzModul().then(m => m?.gonderiTazele(el.querySelector('.pz-govde'))); return; }
  const i = key.indexOf(':');
  const box = el.querySelector('.lz');
  try {
    panels[key] = await LOADERS[key.slice(0, i)](key.slice(i + 1));
    box.innerHTML = panels[key];
    if (key.startsWith('ppost:')) { await linkResources(box, key.split(':')[1]); panels[key] = box.innerHTML; }
  } catch (e) {
    box.innerHTML = e.login ? loginGate(e.login, e.siteName, true) : `<p class="msg err">${esc(e.message)}</p>`;
  }
}

// Etkinlik sayfasının içindeki başka bir etkinlik bağlantısı (ör. duyuru konusu) aynı kutuda açılır; "← Geri" ile dönülür.
const mpageHistory = new WeakMap();
async function openMpage(link) {
  const box = link.closest('.lz, [data-mbox]');       // etkinlik sayfası ya da açıklama kutusu
  const stack = mpageHistory.get(box) ?? [];
  stack.push(box.innerHTML);
  mpageHistory.set(box, stack);
  box.innerHTML = '<p class="muted">Yükleniyor…</p>';
  try {
    box.innerHTML = '<button class="btn" data-mback>← Geri</button>' + mpageView(await api(`${link.dataset.site}-page?path=${encodeURIComponent(link.dataset.mpage)}`));
  } catch (e) {
    box.innerHTML = '<button class="btn" data-mback>← Geri</button>' + `<p class="msg err">${esc(e.message)}</p>`;
  }
}

// Dosya: PDF, Excel ve CSV uygulamada açılır (pdfview.js, tablo.js), diğerleri indirilir.
async function showFile(src, title, kind) {
  if (kind === 'pdf' || /\.pdf$/i.test(title || '')) return showPdf(src, title);
  try {
    const r = await fetch(src);
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error(j.error || 'Dosya alınamadı'), { drive: j.drive }); }
    const name = decodeURIComponent(r.headers.get('X-File-Name') || '') || title || 'dosya';
    if (/pdf/i.test(r.headers.get('Content-Type') || '')) return showPdf(src, name);
    const blob = await r.blob();
    if (/\.(xlsx|xlsm|csv)$/i.test(name)) try { return await (await import('./tablo.js')).tabloAc(blob, name); } catch (e) { toast(`${e.message}. Dosya indiriliyor.`); }
    if (/\.xls$/i.test(name)) toast('Eski Excel dosyası (.xls) uygulamada açılamıyor, indiriliyor.');
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    toast(e.message, e.drive);
  }
}

// drive: arşiv dosyası uygulamada açılamadıysa Google Drive'daki adresi
function toast(msg, drive) {
  const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg });
  if (drive) t.append(' ', Object.assign(document.createElement('a'), { href: drive, target: '_blank', rel: 'noopener', textContent: 'Drive\'da aç' }));
  t.setAttribute('role', 'status');
  document.body.append(t);
  setTimeout(() => t.remove(), Math.max(drive ? 12_000 : 4000, msg.length * 70));          // uzun metin okunacak kadar kalır
}

// URL etkinliği: dış adres sunucuda çözülür. Pencere tıklama anında açılır (açılır pencere engelleyicisine takılmasın).
async function openUzakLink(cm, site = 'uzak') {
  const w = window.open('', '_blank');
  try {
    const { url } = await api(`${site === 'uzakydb' ? 'uzakydb' : 'uzak'}-link?cm=` + cm);
    if (w) { w.opener = null; w.location = url; } else location.href = url;
  } catch (e) {
    w?.close();
    toast(e.message);
  }
}

// Dönem adında yıl hep açık yazılır: Ortam'ın "2025 Yaz"ı (öğretim yılı 2025) "2025-2026 Yaz" olur
const donemYaz = s => String(s ?? '').replace(/^\s*(\d{4})\s+(Güz|Bahar|Yaz)/, (_, y, m) => `${y}-${+y + 1} ${m}`);
// Arşivin klasör adı takvim yılını yazar: "25Güz" → 2025-2026 Güz, "26Yaz" → 2025-2026 Yaz
const arsivDonem = ad => { const m = /^(\d\d)\s*(Güz|Bahar|Yaz)$/.exec(String(ad).normalize('NFC')); if (!m) return ''; const y = 2000 + +m[1] - (m[2] === 'Güz' ? 0 : 1); return `${y}-${y + 1} ${m[2]}`; };
function courseBody(c) {
  const dist = ['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FF'];
  return `<p class="muted" style="margin:10px 0 4px">${esc(c.instructor)} · <a href="mailto:${esc(c.instructorEmail)}">${esc(c.instructorEmail)}</a></p>
    <p style="margin:4px 0"><span class="pill">${esc(c.credit)} kredi</span> <span class="pill">${esc(c.section)}. şube</span>
      <span class="pill">${esc(c.students)} öğrenci</span> <span class="pill">Sınıf GNO ${esc(c.avgGno)}</span></p>
    ${c.history.length ? `<h2 style="font-size:.9rem">Önceki dönemlerin not dağılımı</h2>` + table([
      ['Dönem', r => esc(donemYaz(r['Öğretim Yılı'] + ' ' + r['Öğretim Dönemi']))], ...(c.history.some(r => r.hocalar?.length) ? [['Hoca', r => esc((r.hocalar ?? []).join(', ')) || '<span class="muted">—</span>']] : []), ...dist.map(g => [g, r => esc(r[g])]),
      ['Kalma', r => esc(r['Başarısızlık'])], ['Ort.', r => esc(r['Geçme Ortalaması'])]], c.history) : ''}`;
}

// ---------- Sınav Takvimi ----------
// Sınav Takvimi ve Ana Sayfa ortak: sınavın başlangıç/bitiş anı ve "Yarın", "3 gün sonra" gibi etiketi
const examAt = (x, hm) => x.ts + (([h, m]) => (h * 60 + m) * 60000)(hm.split(':').map(Number));
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
function examRel(x, now = Date.now()) {
  if (x.dateText === todayTR()) return examAt(x, x.end) < now ? 'Bitti' : examAt(x, x.start) <= now ? 'Şu an' : 'Bugün';
  const midnight = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' }) + 'T00:00:00+03:00');
  const d = Math.round((x.ts - midnight) / 864e5);
  return d < 0 ? `${-d} gün önce` : d === 1 ? 'Yarın' : `${d} gün sonra`;
}
const examDate = x => { const [dd, mm] = x.dateText.split('.'); return `<div class="date"><b>${dd}</b><span class="muted">${MONTHS[mm - 1] ?? ''}</span></div>`; };
// Kalan sürenin aciliyeti (renk için): bugün/yarın, 3 gün içinde, daha sonra, bitti
function examUrgency(x, now = Date.now()) {
  if (examAt(x, x.end) < now) return 'due-past';
  const midnight = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' }) + 'T00:00:00+03:00');
  const d = Math.round((x.ts - midnight) / 864e5);
  return d <= 1 ? 'due-now' : d <= 3 ? 'due-soon' : 'due-later';
}

// Başlık hangi sınav döneminde olunduğunu söyler: "Sınav Takvimi (Ara Sınav)"
async function viewSinav() {
  const e = await api('exams');
  const now = Date.now(), eski = e.gecmis ?? [];
  // Takvimi kapanan sınavlar: yerleri sonraki dönem bitene kadar durur (server/sinav-arsivi.mjs)
  const onceki = !eski.length ? '' : `<details class="pz-old" data-keep="sinav-old"${e.active ? '' : ' open'}><summary><span class="chev">›</span>Önceki sınavlar <span class="muted">(${eski.reduce((a, g) => a + g.exams.length, 0)})</span></summary>
    ${eski.map(g => `<h2>${esc(g.ad)} · ${esc(g.label)}</h2><div class="list xlist">${g.exams.map(x => sinavSatiri(x, now)).join('')}</div>`).join('')}</details>`;
  if (!e.active) return header('Sınav Takvimi') + `<div class="card msg">${esc(e.message)}</div>` + onceki;
  const next = e.exams.find(x => !x.gecti && examAt(x, x.end) > now);
  const left = e.exams.filter(x => !x.gecti && examAt(x, x.end) > now).length;
  // Her sınav tek satır: tarih (gün adıyla), ders kodu, adı, saat, yer, kalan süre. Yüz yüze dışındaki sınav türü küçük etiketle.
  return header(`Sınav Takvimi (${e.active.label})`, `${e.exams.length} sınav · ${left ? `${left} sınav kaldı` : 'hepsi bitti'}`) + (e.active.kind === 'butunleme' ? BUT_NOT : '') + `<div class="list xlist">${e.exams.map(x => sinavSatiri(x, now, x === next)).join('')}</div>` + onceki;
}
// Ortam'ın bütünleme takvimi, büte kalınmayan dersleri de gösterebiliyor (server/sinav-arsivi.mjs gecenler)
const BUT_NOT = `<p class="pl-note">${icon('info')}<span>Takvim bütün derslerini gösterebilir; yalnızca bütünlemeye kaldığın dersler seni ilgilendirir.</span></p>`;
function sinavSatiri(x, now, next = false) {
  const [dd, mm] = x.dateText.split('.');
  const wd = x.ts ? new Date(x.ts).toLocaleDateString('tr-TR', { weekday: 'short', timeZone: 'Europe/Istanbul' }) : '';
  const other = x.type && !/yüz\s*yüze/i.test(x.type);
  return `<div class="card exam xrow ${next ? 'next' : ''} ${x.gecti || examAt(x, x.end) < now ? 'past' : ''}">
      <div class="date"><b>${dd}</b><span>${MONTHS[mm - 1] ?? ''}${wd ? `<i class="wd">${esc(wd)}</i>` : ''}</span></div>
      <div class="x-code">${esc(x.code)}</div>
      <div class="x-name">${esc(x.name)}${other ? ` <span class="x-type">${esc(x.type)}</span>` : ''}</div>
      <div class="x-time">${icon('clock')}<span>${esc(x.start)}–${esc(x.end)}</span></div>
      <div class="x-room">${icon('pin')}<span>${esc(x.room || 'Yer belli değil')}</span></div>
      ${x.gecti ? `<span class="pill gray">Notun: ${esc(x.gecti)}</span>` : `<span class="pill ${examUrgency(x, now)}">${examRel(x, now)}</span>`}</div>`;
}

// ---------- Profil ----------
async function viewBilgilerim() {
  const [b, a] = await Promise.all([api('bilgilerim'), api('adres').catch(() => null)]);
  return header('Bilgilerim') + identityCard(b.identity) +
    `<h2>${esc(b.title || 'Ana Dal Bilgileri')}</h2><div class="card">${table([['', r => `<span class="muted">${esc(r[0])}</span>`], ['', r => `<b>${esc(r[1])}</b>`]], b.info)}</div>` + adresBolumu(a);
}
// Adres ve iletişim bilgileri (Ortam): iki tablo olduğu gibi
const adresBolumu = a => (a?.sections?.length ? a.sections.map(s => `<h2>${esc(s.title)}</h2><div class="card">${
  s.rows.length ? table(s.columns.map((c, i) => [c, r => esc(r[i] ?? '')]), s.rows) : '<span class="muted">Kayıt bulunmamaktadır.</span>'}</div>`).join('')
  : `<h2>Adres ve İletişim</h2><div class="card msg">${a ? "Ortam'da adres ve iletişim bilgisi bulunamadı." : 'Adres ve iletişim bilgileri şu an alınamadı.'}</div>`);

async function viewNotlar() {
  const n = await api('notlar');
  const body = state.notTab === 'liste'
    ? n.liste.map(t => `<h2>${esc(donemYaz(t.term))}</h2><div class="card">${table([['Kod', r => dersKod(r.code)], ['Ders', r => esc(r.name)],
        ['Tür', r => esc(r.type)], ['Dal', r => esc(r.branch)], ['Tekrar', r => esc(r.repeat)], ['Not', r => gradeChip(r.grade)]], t.courses)}</div>`).join('')
    : `<div class="grid">${n.donemlik.map(t => `<div class="card"><h2 style="margin-top:0">${esc(donemYaz(t.term))}</h2>${
        table([['Kod', r => dersKod(r.code)], ['Not', r => gradeChip(r.grade)]], t.courses)}</div>`).join('')}</div>`;
  const survey = n.survey ? `<div class="banner mv-banner"><span><b>Anket gerekiyor.</b> ${esc(n.survey.text)}</span>
    <button type="button" class="btn" data-open-page="${esc(new URL(n.survey.link).pathname)}">${icon('external')}Ankete git</button></div>` : '';
  return header('Not Görüntüleme') + survey + identityCard(n.identity) + tabs([['liste', 'Liste'], ['donemlik', 'Dönemlik']], state.notTab, 'notTab') + body;
}

let mufProgram = 0;
async function viewMufredat() {
  const [m0, nt] = await Promise.all([api('mufredat'), api('notlar').catch(() => null)]);
  const progs = m0.programs?.length ? m0.programs : [{ name: 'Ana Dal', terms: m0.terms }];
  mufProgram = Math.min(mufProgram, progs.length - 1);
  const m = { ...m0, terms: progs[mufProgram].terms };
  const progTabs = progs.length > 1 ? `<div class="tabs">${progs.map((p, i) => `<button type="button" data-muf-prog="${i}" class="${i === mufProgram ? 'on' : ''}">${esc(p.name)}</button>`).join('')}</div>` : '';
  const status = s => /alıyor/i.test(s) ? '<span class="pill warn">Bu dönem alıyor</span>' : /^Başarılı/.test(s) ? '<span class="pill ok">Başarılı</span>'
    : /Alınmadı/.test(s) ? '<span class="muted">Alınmadı</span>' : esc(s);
  // Ortam'ın müfredatı notu geç işler: bu dönem kesinleşen not Not Görüntüleme'den yazılır (bütünlemeye kalan FF hariç; server/plan.mjs notDurumu)
  const yeni = r => { const x = /alıyor/i.test(r.status) && nt?.buDonem?.[String(r.code).replace(/\s/g, '').toLocaleUpperCase('tr')]; return x?.kesin ? x.not : ''; };
  const durum = g => (g === 'FF' ? '<span class="pill bad">Başarısız</span>' : /^D/.test(g) ? '<span class="pill gray">Notu girildi</span>' : '<span class="pill ok">Başarılı</span>');
  return header('Müfredat Görüntüleme', progs.length > 1 ? `${progs.length} program` : '') + identityCard(m.identity) + progTabs + m.terms.map(t => `<h2>${esc(t.term)}</h2><div class="card">${table([
    ['Kod', r => dersKod(r.code)], ['Ders', r => esc(r.name)], ['Kredi / AKTS', r => `${esc(r.credit)} / ${esc(r.ects)}`],
    ['Not', r => gradeChip(yeni(r) || r.grade)], ['Durum', r => (yeni(r) ? durum(yeni(r)) : status(r.status))], ['Seçmeli', r => esc(r.elective)]], t.courses)}</div>`).join('');
}

const simpleView = (endpoint, title) => async () => {
  const d = await api(endpoint);
  const cols = d.columns.map((c, i) => [c, r => /Harf Not/.test(c) ? gradeChip(r[i]) : esc(r[i])]);
  return header(title) + identityCard(d.identity) + `<h2>${esc(d.title || title)}</h2><div class="card">${
    d.rows.length ? table(cols, d.rows) : `<span class="muted">${esc(d.note || 'Kayıt bulunmamaktadır.')}</span>`}</div>`;
};

// ---------- Piazza (ana menü) ----------
// #/piazza → sınıflar (yeni gönderi sayılarıyla, tek istek: user.status); #/piazza/<sınıf> → gönderiler ve kaynaklar
// (Derslerim'deki Piazza sekmesiyle aynı görünüm).
// #/piazza/<sınıf>/<gönderi> → tek gönderi (gönderi kimliği ya da @numarası; e-postadaki Piazza bağlantıları buraya gelir)
// Piazza'ya basınca son açılan ders açılır (bu cihazda 'piazza-son'); bütün sınıflar #/piazza/tum'da.
async function viewPiazza(r) {
  const list = await api('piazza');
  const last = stored('piazza-son', null);
  if (!r.param && last && list.some(x => x.id === last)) { location.replace('#/piazza/' + encodeURIComponent(last)); return ''; }
  if (r.param === 'tum') r = { ...r, param: null };
  if (r.param) {
    const [nid, postId] = r.param.split('/');
    const n = list.find(x => x.id === nid);
    if (postId) {
      pzModul();
      const p = await api(`piazza-post?nid=${encodeURIComponent(nid)}&cid=${encodeURIComponent(postId)}`);
      return `<p><a href="#/piazza/${encodeURIComponent(nid)}">← ${n ? esc(n.code) : 'Piazza'}</a></p>` +
        header(p.subject || 'Gönderi', `${n ? `${n.code} · ` : ''}@${p.nr}${p.created ? ' · ' + whenTR(p.created) : ''}${p.yazar?.length ? ' · ' + p.yazar.map(pzAdDuz).join(', ') : ''}`) +
        `<div class="card post-single">${postView(p)}</div>`;
    }
    if (n) store('piazza-son', nid);
    const head = n ? header(`${n.code} · ${n.name}`, `${n.term}${n.fresh ? ` · ${n.fresh} yeni gönderi` : ''}`) : header('Piazza');
    return '<p><a href="#/piazza/tum">← Bütün sınıflar</a></p>' + head + await coursePiazza({ piazza: { id: nid } });
  }
  const row = n => `<a class="card course-row" href="#/piazza/${encodeURIComponent(n.id)}">
    <span><b>${esc(n.code)}</b> · ${esc(n.name)} <span class="muted small">${esc(n.term)}</span></span>
    <span class="badges">${n.fresh ? `<span class="pill due-soon">${n.fresh} yeni</span>` : ''}</span></a>`;
  const act = list.filter(n => n.active), old = list.filter(n => !n.active);
  return header('Piazza', `${act.length} etkin sınıf`) + `<div class="list">${act.map(row).join('') || '<div class="card msg">Etkin Piazza sınıfı yok.</div>'}</div>` +
    (old.length ? `<details class="pz-old" data-keep="pz-old"><summary><span class="chev">›</span>Geçmiş dönemler <span class="muted">(${old.length})</span></summary><div class="list">${old.map(row).join('')}</div></details>` : '');
}
// E-postadaki Piazza bağlantısı (konudan ders anlaşılamadıysa): sınıfın dersinin Piazza sekmesine gider.
$view.addEventListener('click', async e => {
  const a = e.target.closest('a[data-pz-nid]');
  if (!a) return;
  e.preventDefault();
  const n = (await api('piazza').catch(() => [])).find(x => x.id === a.dataset.pzNid);
  const key = n && courseKey(n.code);
  // Gönderi bağlantısıysa (gönderide yapıştırılmış Piazza adresi) o gönderi yanıtlarıyla açık gelir
  const post = a.dataset.pzPost ? '/' + encodeURIComponent(a.dataset.pzPost) : '';
  location.hash = key && key !== n.code ? `#/donem/derslerim/${encodeURIComponent(key)}/piazza${post}` : a.getAttribute('href');
});
// ---------- Piazza (ana menü) sonu ----------

// ---------- Ortalama ve Ders Planı ----------
// Veri /api/plan'dan (UBS transkripti + Ortam müfredatı); hesaplar burada, TOBB ETÜ Lisans Eğitim-Öğretim ve Sınav Yönetmeliği'ne göre:
//  - ağırlıklı puan = kredi × katsayı (md. 27, 30); dönem ortalaması o dönemde alınan bütün derslerden,
//  - GNO'da tekrar edilen dersin yalnızca SON notu sayılır, son not daha düşük olsa bile (md. 25/4); iki basamağa yuvarlanır (md. 30/3),
//  - kredi yükü: program kredisinin en az %9'u (aşağı), en çok %16'sı (yukarı yuvarlanır) (md. 16); tekrarlar da yüke dahil,
//  - CC–BA notlu dersin tekrarı lisans boyunca en fazla 5 ders (md. 25/3); FF tekrarı zorunlu (md. 25/1); DD/DC tekrarı serbest (md. 25/2).
// Seçilen dersler ve hedef notlar yalnızca bu cihazda saklanır.
const GP = { AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FF: 0 };
const GRADE_LIST = Object.keys(GP);
const round2 = x => Math.round(x * 100 + 1e-9) / 100;
const fmt2 = x => (Number.isFinite(x) ? round2(x).toFixed(2).replace('.', ',') : '—');
const signed = x => (Math.abs(x) < 0.005 ? '±0,00' : (x > 0 ? '+' : '−') + fmt2(Math.abs(x)));
const PLAN_KEY = 'ders-plani';
// Kayıtlı plan (yalnızca bu cihazda), v2: d: { '2026B': [{ k: kod, g: hedef not, t: seçmeli türü, b: listede olmayan dersin bilgisi }] },
// cur/curP: bu dönem hedefleri ve seçildikleri anda açıklanmış not, hedef: ders eklenen dönem, acik: açık kalan bölümler,
// oe: elle ortak eğitim/ders dönemi yapılanlar, ek: müfredatın sonuna eklenen dönem sayısı
let planState = (() => { try { return JSON.parse(localStorage.getItem(PLAN_KEY)) || {}; } catch { return {}; } })();
const savePlan = () => { try { localStorage.setItem(PLAN_KEY, JSON.stringify(planState)); } catch {} };
let planData = null;

// Ders kodu -> geçerli (son) not. Sonraki listeler öncekilerin yerine geçer: transkript, bu dönem hedefleri, planlanan dönemlerin hedefleri.
function gradeMap(attempts, ...layers) {
  const m = new Map();
  for (const a of attempts) m.set(a.code, { credit: a.credit, grade: a.grade });
  for (const list of layers) for (const o of list) if (o.grade in GP) m.set(o.code, { credit: o.credit, grade: o.grade });
  return m;
}
function average(list) {
  let c = 0, p = 0;
  for (const e of list) if (e.grade in GP && e.credit > 0) { c += e.credit; p += e.credit * GP[e.grade]; }
  return c ? p / c : NaN;
}
const gnoOf = (...layers) => average(gradeMap(planData.attempts, ...layers).values());

// ---------- dönemler ----------
const PLAN_MEVSIM = { G: 'Güz', B: 'Bahar', Y: 'Yaz' };
const planDonemAdi = k => `${k.slice(0, 4)}-${+k.slice(0, 4) + 1} ${PLAN_MEVSIM[k[4]]}`;
const planSonraki = k => (k[4] === 'G' ? k.slice(0, 4) + 'B' : k[4] === 'B' ? k.slice(0, 4) + 'Y' : +k.slice(0, 4) + 1 + 'G');
// Kalan dönemler (sunucudan) + kullanıcının eklediği dönemler; oe: Ortak Eğitim dönemi
function planDonemler() {
  const l = (planData.kalan ?? []).map(x => ({ ...x }));
  for (let i = 0; i < (planState.ek ?? 0) && l.length; i++) { const key = planSonraki(l.at(-1).key); l.push({ sem: l.at(-1).sem + 1, ad: planDonemAdi(key), key, oe: false, ek: true }); }
  for (const x of l) { x.muf = x.oe; x.oe = planState.oe?.[x.key] ?? x.oe; }
  return l;
}

// ---------- dersler ----------
// Ders bilgisi: müfredat + transkript + bu dönem. last: geçerli son not; current: bu dönem alınıyor ve notu belli değil
function courseIndex(d) {
  const idx = new Map();
  for (const s of d.curriculum) for (const c of s.courses) idx.set(c.code, { ...c, sem: s.sem });
  for (const a of d.attempts) idx.set(a.code, { ...idx.get(a.code), code: a.code, name: a.name, credit: a.credit, last: a.grade });
  for (const c of d.current) { const o = idx.get(c.code); idx.set(c.code, { ...o, code: c.code, name: c.name, credit: c.credit, current: !c.posted, last: c.posted || o?.last }); }
  return idx;
}
// İYD 1–4 seçilen dilin dersleridir ("İspanyolca I"); açılma bilgisi o dersten gelir
const planEsas = kod => { const m = /^İYD\s*-?\s*(\d)/.exec(kod); return m ? planData.dil?.dersler?.[m[1] - 1] ?? kod : kod; };
const planBilgi = (kod, ek) => planData.bilgi?.[planEsas(kod)] ?? ek ?? null;
// Plandaki dersin adı ve kredisi. Laboratuvarı ayrı kodla açılan seçmeli tek seçimdir: kredileri toplanır (BİL 362 + BİL 362L = 4)
function planDers(x, idx) {
  const c = idx.get(x.k), b = planBilgi(x.k, x.b), esas = planEsas(x.k);
  const lab = x.t && b?.lab ? b.labKredi || 1 : 0;
  return { code: x.k, name: esas !== x.k && b ? b.ad : c?.name || b?.ad || '', credit: (c?.credit || b?.kredi || 3) + lab, lab: lab ? b.lab : '', tahmin: !c?.credit && !b?.kredi, last: c?.last, bos: !!c?.tip && c.tip !== 'İYD', tip: x.t };
}
const planGecti = (kod, idx) => { const c = idx.get(kod); return !!c && (c.last ? c.last !== 'FF' : !!c.grade && c.grade !== 'FF' && !c.current); };
const AC_AD = { b: 'beklenir', o: 'olabilir', x: 'beklenmez', '?': 'bilgi yok' };
const planAcilma = (kod, key, ek) => planBilgi(kod, ek)?.durum?.[key[4]] ?? { s: '?', neden: 'Bu dönem için bilgi yok' };
const planAcEtiket = a => `<span class="ac-d ac-${a.s === '?' ? 'y' : a.s}" title="${esc(a.neden)}">${AC_AD[a.s]}</span>`;
// Önkoşulu bu döneme kadar karşılanmıyor: eksik dersler ("veya" varsa biri yeter). Bu dönem alınan ders geçilecek sayılır.
// Öğrencinin müfredatında ve transkriptinde olmayan önkoşul (eski kod, eşdeğer ders) sorulmaz.
function planOnkosul(kod, key, idx) {
  const dil = /^(İYD\s*-?\s*)([2-9])$/.exec(kod);                       // İkinci yabancı dil sırayla alınır: İYD 2'den önce İYD 1
  const on = dil ? { dersler: [dil[1] + (dil[2] - 1)] } : planBilgi(kod)?.on;
  if (!on) return [];
  const once = new Set();
  for (const t of planDonemler()) { if (t.key === key) break; for (const x of planState.d[t.key] ?? []) once.add(x.k); }
  const eksik = on.dersler.filter(k => idx.get(k)?.credit > 0 && !planGecti(k, idx) && !idx.get(k)?.current && !once.has(k));
  return on.biri && eksik.length < on.dersler.length ? [] : eksik;
}

// Eski kayıt (tek dönemlik plan) yeni düzene taşınır; dönem değişince geçmiş dönemlerin planı ve hedefleri düşer
function planHazirla(d) {
  const donemler = (d.kalan ??= d.nextTerm ? [{ sem: d.nextSem, ad: d.nextTerm, key: d.nextTerm.slice(0, 4) + d.nextTerm.split(' ')[1][0], oe: false }] : []);
  if (planState.v !== 2) {
    const next = (planState.next ?? []).map(x => ({ k: x.code, g: x.grade || '' }));
    const ilk = donemler.find(x => !x.oe)?.key;
    planState = { v: 2, cur: planState.cur ?? {}, goal: planState.goal, d: ilk && next.length ? { [ilk]: next } : {} };
  }
  for (const k of ['cur', 'curP', 'd', 'oe', 'acik']) planState[k] ??= {};
  if (planState.curTerm && planState.curTerm !== d.currentTerm) { planState.cur = {}; planState.curP = {}; }
  planState.curTerm = d.currentTerm;
  const idx = courseIndex(d), gecerli = new Set(planDonemler().map(x => x.key)), gordu = new Set();
  for (const key of Object.keys(planState.d)) {
    if (!gecerli.has(key)) { delete planState.d[key]; continue; }
    planState.d[key] = planState.d[key].filter(x => (idx.has(x.k) || x.t || x.b) && !idx.get(x.k)?.current && !gordu.has(x.k) && gordu.add(x.k));
  }
  if (planState.hedef === undefined) planState.hedef = donemler.find(x => !x.oe)?.key ?? null;
}
// Bu dönemin notu: açıklanmış not kendiliğinden seçilidir; kullanıcı ondan sonra başka hedef seçtiyse o geçerlidir
const planCurNot = c => (planState.cur[c.code] !== undefined && (planState.curP[c.code] ?? '') === (c.posted ?? '') ? planState.cur[c.code] : c.posted || '');

// ---------- seçmeliler ----------
// Tür başına müfredattaki yer sayısı ve durumu: { ASD: { toplam: 7, gecti, simdi, plan } }
function planSecmeli(d, idx) {
  const out = {}, zorunlu = new Set(d.curriculum.flatMap(s => s.courses.filter(c => !c.tip).map(c => c.code)));
  for (const s of d.curriculum) for (const c of s.courses) if (c.tip && c.tip !== 'İYD') {
    const o = (out[c.tip] ??= { toplam: 0, gecti: 0, simdi: 0, plan: 0, yerler: [] });
    o.toplam++;
    if (c.grade && c.grade !== 'FF' || c.ders && planGecti(c.ders, idx)) o.gecti++;
    else if (c.ders && idx.get(c.ders)?.current) o.simdi++;
    else o.yerler.push({ ...c, sem: s.sem });
  }
  const sayilan = new Set(d.curriculum.flatMap(s => s.courses.map(c => c.ders).filter(Boolean)));
  for (const c of d.current) if (!zorunlu.has(c.code) && !sayilan.has(c.code) && !/^İYD|^(ALM|ARP|CIN|FRA|İSP|ITA|JAP|RUS) 0/.test(c.code)) {
    const tip = Object.keys(out).find(t => d.secmeli?.[t]?.listeler.some(l => l.dersler.includes(c.code)));
    if (tip && !c.prev && out[tip].yerler.length) { out[tip].simdi++; out[tip].yerler.shift(); }
  }
  for (const l of Object.values(planState.d)) for (const x of l) if (x.t && out[x.t]) out[x.t].plan++;
  return out;
}
const planTipAdi = t => planData.secmeli?.[t]?.ad ?? 'Seçmeli';

async function viewPlan() {
  const d = planData = await api('plan');
  planHazirla(d);
  return header('Ortalama ve Ders Planı', 'Hedef notlarını seç, kalan dönemlerini planla') +
    (!d.curriculumError ? '' : `<div class="banner">${d.curriculumLogin ? `Müfredat Ortam'dan gelir, Ortam oturumu ise kapalı. Program kredisi ve önerilen dersler giriş yapınca görünür. ${loginButton('Giriş yap', 'ortam')}`
      : `Ortam müfredatı alınamadı (${esc(d.curriculumError)}). Program kredisi ve önerilen dersler şimdilik yok.`}</div>`) +
    `<div id="plan">${planBody()}</div>`;
}

const gradeSelect = (attr, value) => `<select ${attr} aria-label="Hedef not"><option value="">—</option>${GRADE_LIST.map(g =>
  `<option value="${g}"${g === value ? ' selected' : ''}>${g}</option>`).join('')}</select>`;
const planYon = x => (x > 0.004 ? 'up' : x < -0.004 ? 'down' : '');

function planBody() {
  const d = planData, idx = courseIndex(d), donemler = planDonemler();
  const curOps = d.current.map(c => ({ code: c.code, credit: c.credit, grade: planCurNot(c) }));
  const ops = new Map(donemler.map(t => [t.key, t.oe ? [] : (planState.d[t.key] ?? []).map(x => ({ code: x.k, credit: planDers(x, idx).credit, grade: x.g || '' }))]));
  const planli = [...ops.values()];
  const gnoNow = gnoOf(), gnoCur = gnoOf(curOps), gnoSon = gnoOf(curOps, ...planli);
  const curSet = curOps.filter(o => o.grade);

  // Krediler
  const done = Number(d.totals?.doneCredit) || 0;
  const program = d.programCredits || 0;
  const eskiden = new Set([...gradeMap(d.attempts).entries()].filter(([, v]) => v.grade !== 'FF').map(([k]) => k));
  const curNew = d.current.filter(c => !eskiden.has(c.code)).reduce((a, c) => a + c.credit, 0);
  const curLoad = d.current.reduce((a, c) => a + c.credit, 0);
  const planYeni = planli.flat().filter(o => !eskiden.has(o.code) && !d.current.some(c => c.code === o.code)).reduce((a, o) => a + o.credit, 0);
  const ubs = Number(String(d.gano).replace(',', '.')), posted = d.current.filter(c => c.posted).map(c => ({ code: c.code, credit: c.credit, grade: c.posted }));
  const ayni = [gnoNow, gnoOf(posted)].some(x => Math.abs(round2(x) - ubs) < 0.006);

  const stat = (label, value, note = '') => `<div class="card plan-stat"><span class="muted">${label}</span><b>${value}</b>${note ? `<small class="muted">${note}</small>` : ''}</div>`;
  const pct = program ? Math.min(100, Math.round(done / program * 100)) : 0;
  const summary = `<div class="plan-stats">
    ${stat('GNO', fmt2(gnoNow), `${d.current.length ? 'bu dönem hariç · ' : ''}${ayni ? 'UBS ile aynı' : `UBS: ${esc(d.gano)}`}`)}
    ${stat('Tamamlanan kredi', `${done}${program ? ` / ${program}` : ''}`, program ? `<span class="plan-bar"><i style="width:${pct}%"></i></span>%${pct}` : '')}
    ${stat('Bu dönem', `${curLoad} kredi`, `${d.current.length} ders${d.currentTerm ? ` · ${esc(d.currentTerm)}` : ''}`)}
    ${stat('Kalan kredi', program ? Math.max(0, program - done) : '—', program ? `bu dönem geçilirse ${Math.max(0, program - done - curNew)}` : '')}
    ${stat('Planlanan', `${planli.flat().reduce((a, o) => a + o.credit, 0)} kredi`, program ? `${Math.max(0, program - done - curNew - planYeni) ? `${Math.max(0, program - done - curNew - planYeni)} kredi daha yerleşmeli` : 'program tamamlanıyor'}` : '')}
  </div>`;

  // Bu dönem: açıklanan notlar seçili gelir; FF bütünlemede, E eksik notu değişeceği için girilmemiş sayılır
  const curRows = d.current.map(c => {
    const g = planCurNot(c);
    const without = curOps.map(o => (o.code === c.code ? { ...o, grade: '' } : o));
    const delta = g ? gnoCur - gnoOf(without) : NaN;
    const prev = c.prev ? `<span class="plan-prev" title="Tekrar: GNO'da son not geçerli">önceki ${gradeChip(c.prev.grade)}</span>` : '';
    const not = c.posted ? `<span class="pill ${c.posted === 'FF' ? 'bad' : 'ok'}">Notun açıklandı: ${esc(c.posted)}</span>`
      : /^F|^B[UÜ]T/.test(c.bekleyen) ? `<span class="pill warn">${esc(c.bekleyen)}, bütünleme bekleniyor</span>` : c.bekleyen ? `<span class="pill warn">${esc(c.bekleyen)}${c.bekleyen === 'E' ? ' (eksik)' : ''}, not bekleniyor</span>` : '';
    return `<tr><td><b>${esc(c.code)}</b> ${prev} ${not}<div class="muted small">${esc(c.name)}</div></td><td class="n">${c.credit}</td>
      <td>${gradeSelect(`data-plan-cur="${esc(c.code)}"`, g)}</td><td class="n plan-delta ${planYon(delta)}">${g ? signed(delta) : ''}</td></tr>`;
  }).join('');
  const curFoot = curSet.length ? `<div class="plan-result">Bu notlarla: dönem ortalaması <b>${fmt2(average(curSet))}</b> · GNO <b>${fmt2(gnoCur)}</b>
    <span class="plan-delta ${planYon(gnoCur - gnoNow)}">(${signed(gnoCur - gnoNow)})</span>
    ${curSet.length < d.current.length ? `<span class="muted small">· notu seçilmeyen ${d.current.length - curSet.length} ders hesaba katılmadı</span>` : ''}</div>`
    : '<p class="muted small">Her dersin hedef notunu seç; GNO etkisi satırda, sonuç altta görünür.</p>';
  const curSection = d.current.length ? `<h2>Bu dönem${d.currentTerm ? ` · ${esc(d.currentTerm)}` : ''}</h2><div class="card">
    <div class="u-scroll"><table class="t plan-table"><thead><tr><th>Ders</th><th class="n">Kredi</th><th>Not</th><th class="n">GNO etkisi</th></tr></thead><tbody>${curRows}</tbody></table></div>${curFoot}</div>` : '';

  // Kalan dönemler
  const sec = planSecmeli(d, idx);
  let katman = [curOps];
  const kartlar = donemler.map((t, i) => {
    const once = gnoOf(...katman), html = planDonemKarti(t, i, donemler, idx, ops.get(t.key), katman, once, sec);
    katman = [...katman, ops.get(t.key)];
    return html;
  }).join('');
  const eksik = planEksik(d, idx, sec);
  const hepsi = donemler.some(t => (planState.d[t.key] ?? []).length);
  const son = !donemler.length ? '' : `<div class="card plan-son">${hepsi ? `<p>Plan gerçekleşirse: <b>${done + curNew + planYeni}${program ? ` / ${program}` : ''} kredi</b>${Number.isFinite(gnoSon) ? ` · GNO <b>${fmt2(gnoSon)}</b>` : ''}</p>` : ''}
    ${eksik.length ? `<p class="muted small">Plana yerleşmemiş: ${eksik.map(esc).join(', ')}</p>` : d.curriculum.length ? '<p class="muted small">Müfredattaki bütün dersler yerleşti.</p>' : ''}
    <div class="row plan-dug">${eksik.length ? `<button type="button" class="btn primary" data-plan-doldur>Kalan dersleri yerleştir</button>` : ''}
      <button type="button" class="btn" data-plan-ek="1">Dönem ekle</button>${planState.ek ? '<button type="button" class="btn" data-plan-ek="-1">Son dönemi kaldır</button>' : ''}
      ${hepsi ? '<button type="button" class="btn ghost" data-plan-temizle>Planı temizle</button>' : ''}</div></div>`;
  const nextSection = donemler.length ? `<h2>Kalan dönemler</h2>
    <p class="plan-lej">Bu dönemde açılması: ${Object.keys(AC_AD).map(s => planAcEtiket({ s, neden: '' })).join(' ')} <span class="muted small">Müfredat, bölüm çizelgeleri ve geçmiş dönemlerden tahmindir.</span></p>${kartlar}${son}` : '';

  return summary + curSection + nextSection + goalSection(d, curOps, planli.flat()) + planNotes(d);
}

function planDonemKarti(t, i, donemler, idx, ops, katman, once, sec) {
  const d = planData, lim = d.limits, bas = `<h3>${esc(t.ad)} <span class="muted">${t.sem}. yarıyıl</span></h3>`;
  if (t.oe) return `<div class="card pd pd-oe">${bas}<span class="muted">Ortak Eğitim</span><button type="button" class="btn ghost" data-plan-oe="${t.key}" data-deger="0">Ders dönemi yap</button></div>`;
  const liste = planState.d[t.key] ?? [], load = ops.reduce((a, c) => a + c.credit, 0), acik = planState.hedef === t.key;
  const sonraki = donemler.slice(i + 1).find(x => !x.oe);
  const rows = liste.map((x, n) => {
    const c = planDers(x, idx), delta = x.g ? gnoOf(...katman, ops) - gnoOf(...katman, ops.map((o, m) => (m === n ? { ...o, grade: '' } : o))) : NaN;
    const a = planAcilma(x.k, t.key, x.b), b = planBilgi(x.k, x.b), on = c.bos ? [] : planOnkosul(x.k, t.key, idx);
    const alt = c.bos ? `<button type="button" class="btn pd-sec" data-plan-sec="${esc(c.tip || idx.get(x.k)?.tip)}" data-donem="${t.key}">Ders seç</button>`
      : `${planAcEtiket(a)}${b?.hocalar?.length ? ` <span>${b.hocalar.map(h => esc(planAd(h))).join(', ')}</span>` : ''}${c.lab ? ` <span>${esc(c.lab)} ile birlikte</span>` : ''}${c.tahmin ? ' <span>kredisi bilinmiyor, 3 sayıldı</span>' : ''}`;
    return `<tr><td>${c.bos ? `<b>${esc(planTipAdi(idx.get(x.k)?.tip))}</b>` : `<a class="pd-kod" href="#/arsiv/ders/${encodeURIComponent(planEsas(x.k))}"><b>${esc(x.k)}</b></a>`}
        ${x.t && !c.bos ? `<span class="pill gray">${esc(x.t)}</span>` : ''}${c.last ? ` <span class="plan-prev">şu an ${gradeChip(c.last)}</span>` : ''}
        <div class="muted small">${c.bos ? 'Henüz seçilmedi' : esc(c.name)}</div><div class="pd-alt small">${alt}</div>
        ${on.length ? `<div class="pd-uyari small">Önkoşul: ${on.map(esc).join(', ')} daha önce alınmalı</div>` : ''}${a.s === 'x' && !c.bos ? `<div class="pd-uyari small">${esc(a.neden)}</div>` : ''}</td>
      <td class="n">${c.credit}</td><td>${gradeSelect(`data-plan-next="${esc(x.k)}" data-donem="${t.key}"`, x.g || '')}</td>
      <td class="n plan-delta ${planYon(delta)}">${x.g ? signed(delta) : ''}</td>
      <td class="pd-is">${sonraki ? `<button type="button" class="plan-x" data-plan-tasi="${esc(x.k)}" data-donem="${t.key}" data-hedef="${sonraki.key}" title="Sonraki döneme taşı" aria-label="${esc(x.k)}: sonraki döneme taşı">›</button>` : ''}<button type="button" class="plan-x" data-plan-remove="${esc(x.k)}" data-donem="${t.key}" title="Plandan çıkar" aria-label="${esc(x.k)}: plandan çıkar">×</button></td></tr>`;
  }).join('');
  const max = lim ? Math.max(lim.max, load) : Math.max(load, 1), durum = !lim ? '' : load > lim.max ? 'over' : load && load < lim.min ? 'under' : 'ok';
  const meter = `<div class="plan-meter ${durum}"><div class="plan-meter-bar"><i style="width:${Math.round(load / max * 100)}%"></i>${lim ? `<b style="left:${Math.round(lim.min / max * 100)}%" title="En az ${lim.min}"></b>` : ''}</div>
    <span><b>${load}</b>${lim ? ` / ${lim.max} kredi` : ' kredi'}${durum === 'over' ? ' · sınırı aşıyor' : durum === 'under' ? ` · en az ${lim.min}` : ''}</span></div>`;
  const secili = ops.filter(o => o.grade), gno = gnoOf(...katman, ops);
  const foot = secili.length ? `<div class="plan-result">Dönem ortalaması <b>${fmt2(average(secili))}</b> · GNO <b>${fmt2(gno)}</b> <span class="plan-delta ${planYon(gno - once)}">(${signed(gno - once)})</span></div>` : '';
  return `<div class="card pd" data-pd="${t.key}">${bas}${meter}
    ${liste.length ? `<div class="u-scroll"><table class="t plan-table"><thead><tr><th>Ders</th><th class="n">Kredi</th><th>Hedef</th><th class="n">GNO etkisi</th><td></td></tr></thead><tbody>${rows}</tbody></table></div>${foot}` : ''}
    <div class="row plan-dug"><button type="button" class="btn" data-plan-hedef="${t.key}" aria-expanded="${acik}">${acik ? 'Ders eklemeyi kapat' : 'Ders ekle'}</button>
      ${t.muf || t.ek || liste.length ? '' : `<button type="button" class="btn ghost" data-plan-oe="${t.key}" data-deger="1">Ortak Eğitim yap</button>`}</div>
    ${acik ? candidates(d, idx, t, sec) : ''}</div>`;
}
const planAd = h => h.split(' ').map(z => (z.length > 1 && z === z.toLocaleUpperCase('tr') ? z[0] + z.slice(1).toLocaleLowerCase('tr') : z)).join(' ');

// Müfredatta olup geçilmemiş, bu dönem alınmayan ve plana konmamış dersler (seçmeliler tür ve sayıyla)
function planEksikler(d, idx) {
  const planda = new Set(Object.values(planState.d).flat().map(x => x.k));
  return d.curriculum.flatMap(s => s.courses.map(c => ({ ...c, sem: s.sem }))).filter(c => c.credit > 0 && (!c.tip || c.tip === 'İYD') && !planGecti(c.code, idx) && !idx.get(c.code)?.current && !planda.has(c.code));
}
function planEksik(d, idx, sec) {
  return [...planEksikler(d, idx).map(c => c.code), ...Object.entries(sec).map(([t, o]) => [t, o.toplam - o.gecti - o.simdi - o.plan]).filter(x => x[1] > 0).map(([t, n]) => `${n} ${planTipAdi(t).toLocaleLowerCase('tr')}`)];
}

// Kalan dersleri yerleştir: her ders müfredattaki yarıyılına, geride kalanlar açılması beklenen ilk uygun döneme; kredi sınırı aşılmaz,
// önkoşullar önceki dönemde olur. Seçmeli yerleri "henüz seçilmedi" olarak konur. Var olan seçimlere dokunulmaz.
function planDoldur() {
  const d = planData, idx = courseIndex(d), t = planDonemler().filter(x => !x.oe), max = d.limits?.max ?? 23;
  const yuk = key => (planState.d[key] ?? []).reduce((a, x) => a + planDers(x, idx).credit, 0);
  const koy = (kod, credit, sem, tip, zorla) => {
    const bas = Math.max(0, t.findIndex(x => x.sem >= sem)), aday = t.slice(sem > (t.at(-1)?.sem ?? 0) ? t.length - 1 : bas);
    const uygun = f => aday.find(x => yuk(x.key) + credit <= max && f(planAcilma(kod, x.key).s) && (zorla || !planOnkosul(kod, x.key, idx).length));
    const x = (tip || /^İYD/.test(kod) ? uygun(s => s !== 'x') ?? uygun(() => true) : uygun(s => s === 'b' || s === 'o') ?? uygun(s => s === '?') ?? uygun(() => true));
    if (x) (planState.d[x.key] ??= []).push({ k: kod, g: '', ...(tip ? { t: tip } : {}) });
    return !!x;
  };
  // Önkoşulu sonradan yerleşen dersler için yeniden denenir; yine olmuyorsa uyarısıyla konur
  const dil = c => (c.tip === 'İYD' ? 0 : 1);                              // dil dersleri birbirini izler, önce onların yeri ayrılır
  let bekleyen = planEksikler(d, idx).sort((a, b) => a.sem - b.sem || dil(a) - dil(b)), once;
  do { once = bekleyen.length; bekleyen = bekleyen.filter(c => !koy(c.code, c.credit, c.sem)); } while (bekleyen.length && bekleyen.length < once);
  for (const c of bekleyen) koy(c.code, c.credit, c.sem, null, true);
  for (const [tip, o] of Object.entries(planSecmeli(d, idx))) {
    const planda = new Set(Object.values(planState.d).flat().map(x => x.k));
    for (const y of o.yerler.filter(y => !planda.has(y.code)).slice(-Math.max(0, o.toplam - o.gecti - o.simdi - o.plan) || o.yerler.length)) koy(y.code, y.credit, y.sem, tip);
  }
}

// Eklenebilecek dersler (seçili dönem için): müfredatın o yarıyılı, geride kalanlar, seçmeliler, AA altı notlar, ileri yarıyıllar.
const planAra = {}, planBulunan = {};       // seçmeli türü -> arama metni; listede olmayan dersler için sunucudan gelen sonuç
function candidates(d, idx, t, sec) {
  const chosen = new Set(Object.values(planState.d).flat().map(x => x.k));
  const free = c => !chosen.has(c.code) && !idx.get(c.code)?.current;
  // Kalan yükseltme hakkı: kullanılanlar + planda CC–BA notlu dersi yeniden almak (md. 25/3)
  const YUK = ['CC', 'CB', 'BB', 'BA'];
  const planned = [...chosen].filter(k => YUK.includes(idx.get(k)?.last)).length;
  const left = Math.max(0, d.improveMax - d.improveUsed - planned);
  const chip = (c, note = '', disabled = false) => {
    const b = planBilgi(c.code), ad = planEsas(c.code) !== c.code && b ? b.ad : c.name, on = planOnkosul(c.code, t.key, idx);
    return `<button type="button" class="plan-chip" data-plan-add="${esc(c.code)}" data-donem="${t.key}"${disabled ? ' disabled' : ''}>
      <b>${esc(c.code)}</b> <span>${esc(ad)}</span> <small>${c.credit} kr${note ? ` · ${note}` : ''}${on.length ? ` · önkoşul ${on.map(esc).join(', ')}` : ''}</small>${planAcEtiket(planAcilma(c.code, t.key))}</button>`;
  };
  const zor = c => !c.tip || c.tip === 'İYD', kalan = c => c.credit > 0 && zor(c) && !planGecti(c.code, idx) && free(c);
  const bu = (d.curriculum.find(s => s.sem === t.sem)?.courses ?? []).filter(kalan);
  const behind = d.curriculum.filter(s => s.sem < t.sem).flatMap(s => s.courses.map(c => ({ ...c, sem: s.sem }))).filter(c => kalan(c) && idx.get(c.code)?.last !== 'FF');
  // AA altı: FF zorunlu tekrar, DD/DC serbest, CC–BA yükseltme hakkıyla; olası GNO kazancına göre sıralı
  const posted = d.current.filter(c => c.posted).map(c => ({ code: c.code, credit: c.credit, grade: c.posted }));
  const latest = [...gradeMap(d.attempts, posted).entries()].map(([code, v]) => ({ code, ...v, name: idx.get(code)?.name || '' }))
    .filter(c => c.grade !== 'AA' && free(c)).sort((a, b) => b.credit * (4 - GP[b.grade]) - a.credit * (4 - GP[a.grade]));
  const why = g => (g === 'FF' ? ' · tekrar zorunlu' : g === 'DD' || g === 'DC' ? ' · hak gerektirmez' : '');
  const improve = latest.map(c => chip(c, `${c.grade}${why(c.grade)}`, YUK.includes(c.grade) && left <= 0)).join('');
  const later = d.curriculum.filter(s => s.sem > t.sem).flatMap(s => s.courses.map(c => ({ ...c, sem: s.sem }))).filter(kalan);
  const group = (id, title, html, open = true) => html ? `<details class="plan-group" data-plan-grp="${id}" ${planState.acik[id] ?? open ? 'open' : ''}><summary>${title}</summary><div class="plan-chips">${html}</div></details>` : '';
  const tipler = Object.entries(sec).map(([tip, o]) => planTipKutusu(tip, o, t, idx, chosen)).join('');
  return `<div class="plan-add">
    ${group('bu', `Müfredatta ${t.sem}. yarıyıl`, bu.map(c => chip(c)).join(''))}
    ${group('geride', 'Geride kalan dersler', behind.map(c => chip(c, `${c.sem}. yarıyıl`)).join(''))}
    ${tipler ? `<details class="plan-group" data-plan-grp="secmeli" ${planState.acik.secmeli ?? true ? 'open' : ''}><summary>Seçmeli dersler</summary>${tipler}
      ${d.bolum?.kurallar?.length ? `<details class="plan-group ps-kural" data-plan-grp="kural" ${planState.acik.kural ? 'open' : ''}><summary>Bölümün seçmeli ders kuralları</summary><ul>${d.bolum.kurallar.map(k => `<li>${esc(k.replace(/^\*+\s*/, ''))}</li>`).join('')}</ul></details>` : ''}</details>` : ''}
    ${group('aaalti', `AA altı notlu dersler: tekrar ve not yükseltme <span class="plan-left">CC–BA yükseltme hakkı: ${left}/${d.improveMax} kaldı</span>`, improve, false)}
    ${group('ileri', 'İleri yarıyıl dersleri (danışman onayıyla)', later.map(c => chip(c, `${c.sem}. yarıyıl`)).join(''), false)}</div>`;
}

// Bir seçmeli türü: kaç hakkın kaçı kullanıldı, aday dersler (açılması beklenenler önce) ve "henüz seçmedim"
function planTipKutusu(tip, o, t, idx, chosen) {
  const s = planData.secmeli?.[tip], dolu = o.gecti + o.simdi + o.plan, kalan = o.toplam - dolu, id = 'tip-' + tip;
  const ayrili = Object.values(planState.d).flat().some(x => x.t === tip && planDers(x, idx).bos), bos = kalan > 0 && o.yerler.find(y => !chosen.has(y.code)), buYariyil = o.yerler.filter(y => y.sem === t.sem).length;
  return `<details class="ps" data-plan-grp="${esc(id)}" ${planState.acik[id] ? 'open' : ''}><summary><b>${esc(planTipAdi(tip))}</b> <span class="muted">${esc(tip)}</span>
      <span class="plan-left${kalan <= 0 ? ' dolu' : ''}">${dolu}/${o.toplam} ders</span>${buYariyil ? `<span class="muted small">bu yarıyılda ${buYariyil}</span>` : ''}</summary>
    ${kalan <= 0 && !ayrili ? '<p class="muted small">Bu türde müfredattaki bütün yerler doldu.</p>' : `
    <div class="ps-ust"><input type="search" data-plan-ara="${esc(tip)}" placeholder="Ders kodu ya da adı" value="${esc(planAra[tip] ?? '')}" aria-label="${esc(planTipAdi(tip))} ders ara" autocomplete="off">
      ${bos ? `<button type="button" class="btn" data-plan-add="${esc(bos.code)}" data-tip="${esc(tip)}" data-donem="${t.key}">Henüz seçmedim, yer ayır</button>` : ''}</div>
    <div class="plan-chips" data-plan-liste="${esc(tip)}">${planTipListesi(tip, t, idx, chosen)}</div>
    ${s?.listeler.some(l => l.tahmini) ? '<p class="muted small">Bölüm bu tür için liste yayımlamamış; genel kurala göre önerildi. Sayılıp sayılmadığını danışmanına sor.</p>' : ''}`}</details>`;
}
function planTipListesi(tip, t, idx, chosen) {
  const l = planData.secmeli?.[tip]?.listeler ?? [], q = trFold((planAra[tip] ?? '').trim()), qc = q.replace(/\s/g, '');
  const alanlar = l.filter(x => x.ad), alan = alanlar.length > 1 ? alanlar.find(x => x.ad === planState.alan) ?? alanlar[0] : null;
  const secenek = alan ? `<div class="tabs ps-alan">${alanlar.map(x => `<button type="button" data-plan-alan="${esc(x.ad)}" class="${x === alan ? 'on' : ''}">${esc(x.ad)}</button>`).join('')}</div>` : '';
  const sira = { b: 0, o: 1, '?': 2, x: 3 };
  const uygun = k => !chosen.has(k) && !planGecti(k, idx) && !idx.get(k)?.current;
  const hepsi = [...new Set((alan ? [alan] : l).flatMap(x => x.dersler))].filter(k => uygun(k) && (!q || trFold(k).replace(/\s/g, '').includes(qc) || trFold(planBilgi(k)?.ad ?? '').includes(q)))
    .sort((a, b) => sira[planAcilma(a, t.key).s] - sira[planAcilma(b, t.key).s] || a.localeCompare(b, 'tr'));
  const chip = (k, ek) => {
    const b = planBilgi(k, ek), on = planOnkosul(k, t.key, idx), kr = (b?.kredi || 3) + (b?.lab ? b.labKredi || 1 : 0);
    return `<button type="button" class="plan-chip" data-plan-add="${esc(k)}" data-tip="${esc(tip)}" data-donem="${t.key}"><b>${esc(k)}</b> <span>${esc(b?.ad ?? '')}</span>
      <small>${b?.lab ? `${b.kredi || 3}+${b.labKredi || 1}` : kr} kr${b?.hocalar?.length ? ` · ${esc(planAd(b.hocalar[0]))}` : ''}${on.length ? ` · önkoşul ${on.map(esc).join(', ')}` : ''}</small>${planAcEtiket(planAcilma(k, t.key, ek))}</button>`;
  };
  const cok = planState.acik['tum-' + tip] || q ? hepsi.length : 18, disi = q ? (planBulunan[tip] ?? []).filter(x => uygun(x.kod) && !hepsi.includes(x.kod)).slice(0, 12) : [];
  return secenek + (hepsi.slice(0, cok).map(k => chip(k)).join('') || (disi.length ? '' : `<p class="muted small">${q ? 'Listede bulunamadı.' : 'Bu tür için ders listesi yok, yukarıdan ara.'}</p>`)) +
    (hepsi.length > cok ? `<button type="button" class="plan-chip" data-plan-tum="${esc(tip)}">${hepsi.length - cok} ders daha</button>` : '') +
    (disi.length ? `<p class="muted small ps-disi">Bölümün listesinde olmayan dersler</p>${disi.map(x => chip(x.kod, x)).join('')}` : '');
}

// Hedef GNO: planlanan bütün derslerde (bu dönem + kalan dönemler) ortalama en az kaç olmalı? Açıklanan notlar sabittir.
function goalSection(d, curOps, planli) {
  const goal = parseFloat(String(planState.goal ?? '').replace(',', '.'));
  const sabit = d.current.filter(c => c.posted && planCurNot(c) === c.posted).map(c => ({ code: c.code, credit: c.credit, grade: c.posted }));
  const planned = [...new Map([...curOps.filter(o => !sabit.some(s => s.code === o.code)), ...planli].map(o => [o.code, o])).values()];
  let out = '<span class="muted">Hedef bir GNO yaz; planlanan derslerde gereken ortalamayı hesaplayalım.</span>';
  if (Number.isFinite(goal) && planned.length) {
    const codes = new Set(planned.map(o => o.code));
    const base = [...gradeMap(d.attempts, sabit).entries()].filter(([code]) => !codes.has(code)).map(([, v]) => v);  // tekrar edilenlerin eski notu çıkar
    const c0 = base.reduce((a, e) => a + e.credit, 0), p0 = base.reduce((a, e) => a + e.credit * GP[e.grade], 0);
    const cs = planned.reduce((a, o) => a + o.credit, 0);
    const need = (goal * (c0 + cs) - p0) / cs;
    const letter = GRADE_LIST.slice().reverse().find(g => GP[g] >= need - 1e-9);
    out = need > 4 ? `<b class="bad">Bu planla ulaşılamıyor.</b> Hepsinden AA alsan GNO ${fmt2((p0 + 4 * cs) / (c0 + cs))} olur.`
      : need <= 0 ? '<b>Zaten sağlanıyor.</b> Planlanan derslerden FF alsan bile hedefin altına düşmüyorsun.'
      : `Planlanan ${planned.length} derste (${cs} kredi) ortalama en az <b>${fmt2(need)}</b> gerekiyor${letter ? `, yaklaşık her dersten <b>${letter}</b>` : ''}.`;
  } else if (Number.isFinite(goal)) out = '<span class="muted">Önce bu dönem ya da kalan dönemler için ders seç.</span>';
  return `<h2>Hedef GNO</h2><div class="card plan-goal"><label>Hedef GNO <input type="text" inputmode="decimal" placeholder="3,00" value="${esc(planState.goal ?? '')}" data-plan-goal></label>
    <p>${out}</p></div>`;
}

function planNotes(d) {
  return `<details class="plan-notes"><summary>Hesap nasıl yapılıyor?</summary><ul>
    <li>Ağırlıklı puan = kredi × not katsayısı (AA 4 · BA 3,5 · BB 3 · CB 2,5 · CC 2 · DC 1,5 · DD 1 · FF 0). Ortalama = puanlar toplamı / krediler toplamı, iki basamağa yuvarlanır.</li>
    <li>Bu dönemin notları Ortam ve UBS'den birlikte alınır. Bütünleme bitene kadar FF, tamamlanana kadar E notu girilmemiş sayılır.</li>
    <li>Tekrar edilen derste GNO'ya yalnızca <b>son alınan not</b> girer; eski not çıkar. Son not daha düşükse GNO düşer (yönetmelik md. 25/4).</li>
    <li>CC, CB, BB, BA notlu derslerden lisans boyunca en fazla 5 ders tekrar edilebilir (md. 25/3); kullanılan: ${d.improveUsed}. FF alınan ders tekrar edilmek zorundadır, DD/DC ortalamayı yükseltmek için tekrar edilebilir.</li>
    <li>Dönem kredi yükü program kredisinin en az %9'u, en çok %16'sıdır${d.limits ? ` (${d.programCredits} kredilik program için ${d.limits.min}–${d.limits.max})` : ''}; tekrar edilen dersler de yüke dahildir (md. 16). İlk iki dönemden sonra GNO 2,00'ın altına düşerse (sınamalı ya da başarısız) alabileceğin yeni ders kredisi sınırlanır (md. 32).</li>
    <li>Seçmeli sayıları müfredatındaki yerlerden sayılır; laboratuvarı ayrı kodla açılan ders tek seçimdir, kredileri toplanır.</li>
    <li>Açılma bilgisi tahmindir; o dönem gerçekten açılan dersler ders kayıtlarında kesinleşir.</li>
  </ul><p class="muted small">Kaynak: <a href="#/ekstra/mevzuat/belge/mg-8-15287">TOBB ETÜ Lisans Eğitim-Öğretim ve Sınav Yönetmeliği</a></p></details>`;
}

// Yeniden çizim: tıklanan bölüm ekranda aynı yerde kalır (üstte satır eklenince liste kaymasın), odak bölümde kalır
function drawPlan(e) {
  const el = document.getElementById('plan');
  if (!el || !planData) return;
  const grp = e?.target?.closest?.('[data-plan-grp]'), sec = grp ? `[data-plan-grp="${CSS.escape(grp.dataset.planGrp)}"]` : e?.target?.closest?.('[data-pd]') ? `[data-pd="${e.target.closest('[data-pd]').dataset.pd}"]` : null;
  const once = sec && el.querySelector(sec)?.getBoundingClientRect().top;
  el.innerHTML = planBody();
  const yeni = sec && el.querySelector(sec);
  if (yeni) { const fark = yeni.getBoundingClientRect().top - once; if (Math.abs(fark) > 1) window.scrollBy({ top: fark, behavior: 'instant' }); if (grp) yeni.querySelector('summary')?.focus({ preventScroll: true }); }
}
const planTipYenile = tip => {
  const el = $view.querySelector(`[data-plan-liste="${CSS.escape(tip)}"]`), t = planDonemler().find(x => x.key === planState.hedef);
  if (el && t) el.innerHTML = planTipListesi(tip, t, courseIndex(planData), new Set(Object.values(planState.d).flat().map(x => x.k)));
};
let planAraZaman = 0;
$view.addEventListener('input', e => {
  const tip = e.target.dataset?.planAra;
  if (!tip) return;
  const q = planAra[tip] = e.target.value;
  planTipYenile(tip);
  clearTimeout(planAraZaman);
  if (q.trim().length >= 3) planAraZaman = setTimeout(async () => {
    const r = await fetch('/api/plan-ara?q=' + encodeURIComponent(q.trim())).then(x => (x.ok ? x.json() : [])).catch(() => []);
    if (planAra[tip] === q) { planBulunan[tip] = r; planTipYenile(tip); }
  }, 250);
});
$view.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('[data-plan-cur]')) { const k = t.dataset.planCur; planState.cur[k] = t.value; planState.curP[k] = planData.current.find(c => c.code === k)?.posted ?? ''; savePlan(); drawPlan(e); $view.querySelector(`[data-plan-cur="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
  if (t.matches('[data-plan-next]')) { const k = t.dataset.planNext, x = planState.d[t.dataset.donem]?.find(n => n.k === k); if (x) x.g = t.value; savePlan(); drawPlan(e); $view.querySelector(`[data-plan-next="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
  if (t.matches('[data-plan-goal]')) { planState.goal = t.value.trim(); savePlan(); drawPlan(); }
});
// Açılıp kapanan bölümler: ders ekleyince de sayfaya dönünce de aynı kalır
$view.addEventListener('toggle', e => { const id = e.target.dataset?.planGrp; if (id && (planState.acik[id] ?? null) !== e.target.open) { planState.acik[id] = e.target.open; savePlan(); } }, true);
$view.addEventListener('click', e => {
  const b = e.target.closest('[data-plan-add],[data-plan-remove],[data-plan-tasi],[data-plan-hedef],[data-plan-oe],[data-plan-ek],[data-plan-doldur],[data-plan-temizle],[data-plan-sec],[data-plan-alan],[data-plan-tum]');
  if (!b || !planData) return;
  const v = b.dataset, l = v.donem ? (planState.d[v.donem] ??= []) : null;
  const cik = k => { const x = l.find(y => y.k === k); planState.d[v.donem] = l.filter(y => y !== x); return x; };
  if (v.planAdd) {
    const idx = courseIndex(planData), bosMu = x => x.t === v.tip && planDers(x, idx).bos, bos = v.tip ? l.findIndex(bosMu) : -1;
    const disi = v.tip && !planData.bilgi?.[v.planAdd] && planBulunan[v.tip]?.find(x => x.kod === v.planAdd);
    const x = { k: v.planAdd, g: '', ...(v.tip ? { t: v.tip } : {}), ...(disi ? { b: disi } : {}) };
    // Ders seçilince o dönemde ayrılmış boş yerin yerine geçer; o dönemde yoksa ve tür dolduysa başka dönemdeki boş yer kalkar
    if (bos >= 0 && !idx.get(x.k)?.tip) l[bos] = { ...x, g: l[bos].g };
    else {
      const o = v.tip && planSecmeli(planData, idx)[v.tip];
      if (o && o.gecti + o.simdi + o.plan >= o.toplam) for (const y of Object.values(planState.d)) { const i = y.findIndex(bosMu); if (i >= 0) { y.splice(i, 1); break; } }
      l.push(x);
    }
  } else if (v.planRemove) cik(v.planRemove);
  else if (v.planTasi) { const x = cik(v.planTasi); if (x) (planState.d[v.hedef] ??= []).push(x); }
  else if (v.planHedef) planState.hedef = planState.hedef === v.planHedef ? null : v.planHedef;
  else if (v.planOe) { planState.oe[v.planOe] = v.deger === '1'; if (planState.hedef === v.planOe) planState.hedef = null; }
  else if (v.planEk) { planState.ek = Math.max(0, (planState.ek ?? 0) + Number(v.planEk)); const g = new Set(planDonemler().map(x => x.key)); for (const k of Object.keys(planState.d)) if (!g.has(k)) delete planState.d[k]; }
  else if ('planDoldur' in v) { planDoldur(); planState.hedef = null; }
  else if ('planTemizle' in v) { if (!confirm('Bütün dönemlerin planı silinsin mi?')) return; planState.d = {}; }
  else if (v.planSec) { planState.hedef = v.donem; planState.acik.secmeli = true; planState.acik['tip-' + v.planSec] = true; }
  else if (v.planAlan) planState.alan = v.planAlan;
  else if (v.planTum) planState.acik['tum-' + v.planTum] = true;
  savePlan();
  drawPlan(e);
  if (v.planSec) { const k = $view.querySelector(`[data-plan-grp="tip-${CSS.escape(v.planSec)}"]`); k?.scrollIntoView({ block: 'center' }); k?.querySelector('input')?.focus({ preventScroll: true }); }
});
// ---------- Ortalama ve Ders Planı sonu ----------

// ---------- Başvurular ----------
// ÇAP/YAP - Başvurular: ÇAP/YAP ile Dış İlişkiler hareketlilik formları (Staj, Öğrenim, Mezuniyet Sonrası Staj).
// Her hareketlilik sayfası iki bölüm: başvuru formu (gerçek alanlar) ve Başvurularım. Kapalıyken okulun mesajı görünür.
// Gönderim iki tıklama ister; form doğrulama (reCAPTCHA) ya da dosya istiyorsa gönderim okulun sitesinde yapılır.
// Ne zaman başvurulur: yönergelere göre başvuru, başlanacak dönem başlamadan Akademik Takvimdeki günlerde yapılır; sıradaki tarihler
// Mevzuat'ın Hızlı Yanıtlarındaki takvim satırlarından gelir.
async function capRules() {
  const y = await api('mevzuat-yanitlar').catch(() => null);
  const list = y?.items ?? y?.answers ?? (Array.isArray(y) ? y : []);
  const cal = (list.find(a => a.id === 'cap-basvuru')?.calendar ?? []).filter(x => !x.end || x.end > Date.now());
  return `<div class="card cap-when"><h3>Ne zaman başvurulur?</h3>
    <p>Başvuru, programa <b>başlayacağın dönem başlamadan önce</b>, Akademik Takvimdeki başvuru günlerinde yapılır; dönem başladıktan sonra o dönem için başvurulmaz.
      Başlayacağın dönem anadalının en erken <b>3.</b> ders dönemi olmalı; son sınır <b>ÇAP'ta 5.</b>, <b>yandalda 6.</b> ders dönemi.
      Yani en erken 2. dönemini bitirince başvurabilirsin; son fırsat ÇAP için 5., yandal için 6. dönem başlamadan önceki başvuru günleri.</p>
    ${cal.length ? `<p><b>Sıradaki başvuru günleri:</b></p><ul>${cal.map(x => `<li><b>${esc(x.when)}</b> · ${esc(x.term)} için · ${esc(x.what)}</li>`).join('')}</ul>` : ''}
    <p class="muted small" style="margin:0">Şartlar (GNO, sıralama) ve kaynak maddeler: <a href="#/ekstra/mevzuat">Mevzuat → Hızlı Yanıtlar</a></p></div>`;
}
const CAP_RULES = '';
async function viewCap() {
  const c = await api('cap');
  if (!c.active) return header('ÇAP / YAP Başvuru') + `<div class="card msg">${esc(c.message)}</div>` + await capRules();
  return header('ÇAP / YAP Başvuru', 'Başvuru dönemi açık') +
    `<div class="card"><p>Başvuru formu bu arayüze henüz taşınmadı. Okulun sitesinde doldurabilirsiniz:</p>
     <p><a href="https://ortam.etu.edu.tr/CAP-YAP-Basvurusu" target="_blank" rel="noopener">ortam.etu.edu.tr/CAP-YAP-Basvurusu</a></p>
     <p class="muted">${esc(c.text.slice(0, 600))}</p></div>` + await capRules();
}

const APPLY_PAGES = {
  staj: ['Staj Hareketliliği', '/dis-iliskiler/staj-hareketliligi-formu', '/basvurularim/staj-hareketliligi-basvurularim'],
  ogrenim: ['Öğrenim Hareketliliği', '/dis-iliskiler/ogrenim-hareketliligi-formu', '/basvurularim/ogrenim-hareketliligi-basvurularim'],
  mezun: ['Mezuniyet Sonrası Staj Hareketliliği', '/dis-iliskiler/mezuniyet-sonrasi-staj-hareketliligi-formu', '/basvurularim/mezuniyet-sonrasi-staj-hareketliligi-basvurularim'],
};
const viewApply = kind => async () => {
  const [title, formPath, listPath] = APPLY_PAGES[kind];
  const get = p => api('ortam-basvuru?path=' + encodeURIComponent(p)).catch(e => ({ error: e }));
  const [form, list] = await Promise.all([get(formPath), get(listPath)]);
  const part = (p, empty) => {
    if (p.error) return p.error.login ? `<div class="card">${loginGate(p.error.login, p.error.siteName)}</div>` : `<div class="card msg err">${esc(p.error.message)}</div>`;
    if (!p.active) return `<div class="card msg">${esc(p.message)}</div>`;
    const offsite = p.captcha || p.hasFile;
    const html = offsite ? p.html.replace(/data-o-submit=/g, 'disabled data-o-off=') : p.html;
    return `<div class="card o-form" data-o-path="${esc(p.path)}">${offsite ? `<p class="banner">Bu form okulun sitesinde gönderilir (${p.captcha ? 'doğrulama' : 'dosya'} gerekiyor).
      <a href="${esc(p.url)}" target="_blank" rel="noopener">Ortam'da aç</a></p>` : ''}${html || `<p class="muted">${empty}</p>`}</div>`;
  };
  return header(title, 'Dış İlişkiler başvurusu') + `<h2>Başvuru formu</h2>${part(form, 'Form bulunamadı.')}<h2>Başvurularım</h2>${part(list, 'Başvuru yok.')}`;
};

// Ekstra > ÇAP/YAP - Başvurular: dört sayfa tek bölümde sekmeli
const BASVURU_TABS = [['', 'ÇAP / YAP'], ['staj', 'Staj Hareketliliği'], ['ogrenim', 'Öğrenim Hareketliliği'], ['mezun', 'Mezuniyet Sonrası Staj']];
async function viewBasvuru(r) {
  const k = APPLY_PAGES[r.param] ? r.param : '';
  return `<div class="tabs">${BASVURU_TABS.map(([id, label]) => `<a href="#/ekstra/cap${id ? '/' + id : ''}" class="${id === k ? 'on' : ''}">${esc(label)}</a>`).join('')}</div>` +
    await (k ? viewApply(k)() : viewCap());
}

function oFields(box) {
  const f = {};
  box.querySelectorAll('[name]').forEach(el => {
    if (el.type === 'checkbox') f[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) f[el.name] = el.value; }
    else if (el.multiple) f[el.name] = [...el.selectedOptions].map(o => o.value);
    else f[el.name] = el.value;
  });
  return f;
}

async function oSubmit(btn) {
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.dataset.label = btn.textContent;
    btn.textContent = `Okula gönderilecek. Onaylıyor musunuz? → ${btn.dataset.label}`;
    btn.classList.add('armed');
    setTimeout(() => { if (btn.isConnected && btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = btn.dataset.label; btn.classList.remove('armed'); } }, 10_000);
    return;
  }
  const box = btn.closest('[data-o-path]');
  btn.disabled = true;
  const r = await post('/api/ortam/basvuru', { path: box.dataset.oPath, fields: oFields(box) });
  const j = await r.json().catch(() => ({}));
  btn.disabled = false;
  toast(r.ok ? j.message : j.error || 'Gönderilemedi');
  if (r.ok) render();
}
// ---------- Başvurular sonu ----------

// ---------- Açılan Dersler ve haftalık ders planı ----------
// Ekstra > Açılan Dersler: dönemin açılan dersleri uygulamayla gelen veri dosyasından okunur (/api/program), okula istek gitmez.
// Ders ya da ders hocası aranır, dersler plana eklenir; haftalık takvimde şube seçilir (seçili şube yeşil), seçili şubelerin
// çakışan saatleri takvimde ve yan panelde gösterilir, istenen dersler için çakışmayan şube kombinasyonları üretilir.
// Plan bu cihazda 'program-taslak' anahtarında: { v: 2, term, courses: [kod], picks: { kod: şube }, off: { kod: [gizli şube] }, active: kod, last: son temizlenen set }.
let acilanQ = '';
let acilanNext = null;                 // Enter'ın plana ekleyeceği ders
let acilanCursor = 0;                  // eklenebilir dersler arasında ok tuşlarıyla seçilen sıra
let acilanMode = 'ders';               // 'ders' | 'hoca' (ders hocası araması)
let acilanData = null;                 // { term, updated, courses, byCode, hocas }
let plCombos = null;                   // son üretilen kombinasyonlar: { list, total, none }
let kadroIndex = null;                 // okulun sitesindeki akademik kadro dizini (ilk ders hocası aramasında yüklenir)
let taslak = (() => { try { return JSON.parse(localStorage.getItem('program-taslak')) || {}; } catch { return {}; } })();
const saveTaslak = () => { try { localStorage.setItem('program-taslak', JSON.stringify(taslak)); } catch {} };
const trLower = s => String(s ?? '').toLocaleLowerCase('tr');
const trFold = s => trLower(s).replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '');

// Planlayıcı için: yayımlanmış dönemde açılan derslerin normalleştirilmiş kodları (courseKey: "BİL 214" -> "BIL214").
let offeredCache = null;
function offeredCodes() {
  offeredCache ??= fetch('/api/ortam-acilan').then(r => (r.ok ? r.json() : Promise.reject(new Error('Açılan dersler alınamadı'))))
    .then(d => new Set(d.active ? d.courses.map(c => courseKey(c.code)) : []))
    .catch(e => { offeredCache = null; throw e; });
  return offeredCache;
}

// Eski adres (#/donem/acilan) yeni yere yönlenir
const acilanRedirect = () => { if (/^#\/donem\/acilan/.test(location.hash)) location.replace('#/ekstra/acilan'); };
acilanRedirect();
window.addEventListener('hashchange', acilanRedirect);

const PL_DAYS = ['', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const PL_SHORT = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const tmin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const dropZero = t => String(t).replace(/^0/, '');

function prepProgram(p) {
  const courses = p.courses.map(c => {
    const s = c.s.map(x => ({ id: x.s || 'tek', sec: x.s, hoca: x.h, code: c.c,
      meets: x.m.map(([d, from, to]) => ({ d, from, to, a: tmin(from), b: tmin(to) })) }));
    return { c: c.c, n: c.n, s, fold: trFold(`${c.c} ${c.n}`), compact: trFold(c.c).replace(/\s/g, '') };
  });
  const hocas = new Map();
  for (const c of courses) for (const x of c.s) for (const h of x.hoca.split(', ').filter(Boolean)) {
    if (!hocas.has(h)) hocas.set(h, new Set());
    hocas.get(h).add(c);
  }
  return { term: p.term, updated: p.updated, courses, byCode: new Map(courses.map(c => [c.c, c])), hocas };
}
const secLabel = x => (x.sec ? `Şube ${x.sec}` : 'Tek şube');
const secShort = x => (x.sec ? `Ş.${x.sec}` : '');
const meetText = m => `${PL_SHORT[m.d]} ${dropZero(m.from)}–${dropZero(m.to)}`;
const plList = () => (taslak.courses || []).map(c => acilanData.byCode.get(c)).filter(Boolean);
const plPicked = c => c.s.find(x => x.id === taslak.picks?.[c.c]) ?? null;
const plHidden = x => !!taslak.off?.[x.code]?.includes(x.id);
const plEmpty = term => ({ v: 2, term, courses: [], picks: {}, off: {}, groups: {}, active: null });
const plSet = () => (taslak.courses?.length || Object.keys(taslak.groups || {}).length ? { courses: taslak.courses, picks: taslak.picks, off: taslak.off, groups: taslak.groups } : null);

async function viewAcilan(r) {
  const [, tur, soz] = r?.param?.match(/^(ara|hoca)\/(.+)$/s) ?? [];        // aramadan gelindi: kutu dolu açılır (bir kez)
  if (soz) { acilanMode = tur === 'hoca' ? 'hoca' : 'ders'; acilanQ = soz; acilanCursor = 0; history.replaceState(history.state, '', '#/ekstra/acilan'); }
  acilanData ??= prepProgram(await api('program'));
  const d = acilanData;
  if (taslak.v !== 2 || taslak.term !== d.term) { taslak = plEmpty(d.term); saveTaslak(); }
  taslak.off ??= {};
  taslak.groups ??= {};
  const modes = [['ders', 'Ders'], ['hoca', 'Ders hocası']];
  return header('Açılan Dersler', `${d.term} · ${d.courses.length} ders, ${d.hocas.size} ders hocası`) +
    `<p class="pl-note">${icon('clock')}<span>Son güncelleme: <b>${fmtDay(d.updated)}</b>. Bilgiler güncel olmayabilir; ders, şube ve saat değişebilir. Çakışmasız görünen plan, sonradan yapılan değişikliklerde geçerli olmayabilir. Kayıttan önce okulun kendi programına bak: <a href="https://ubs.etu.edu.tr" target="_blank" rel="noopener">UBS</a>.</span></p>
    <div class="card ac-search"><div class="ac-top"><div class="tabs ac-modes">${modes.map(([id, label]) => `<button type="button" data-ac-mode="${id}" class="${id === acilanMode ? 'on' : ''}">${label}</button>`).join('')}</div>
        ${isGuest() ? '' : `<button type="button" class="btn ghost" data-muf-open>${icon('book')}Müfredattan getir</button>`}</div>
      <div id="ac-muf">${mufBox()}</div>
      <label class="ac-field"><span id="ac-chips">${acChips()}</span><input type="search" data-ac-q placeholder="${acilanMode === 'hoca' ? 'Ders hocası adı ara (ör. Yılmaz)' : 'Ders kodu ya da adı ara (ör. BİL 214, Olasılık)'}" value="${esc(acilanQ)}" autocomplete="off"></label>
      <div id="ac-list">${acilanList()}</div></div>
    <div id="pl-area">${plArea()}</div>`;
}

function acilanList() {
  const q = trFold(acilanQ.trim());
  if (!q) return `<p class="muted small">${acilanMode === 'hoca' ? 'Ders hocasını adıyla ara.' : 'Ders ara ve plana ekle.'}</p>`;
  acilanNext = acTarget(q);
  return acilanMode === 'hoca' ? hocaList(q) : acilanResults(q);
}
const acToggle = c => {
  const on = (taslak.courses || []).includes(c.c);
  return `<button class="btn ${on ? '' : 'primary'}" data-ac-toggle="${esc(c.c)}">${on ? 'Plandan çıkar' : `Plana ekle${c === acilanNext ? ' ↵' : ''}`}</button>`;
};
const acRowCls = c => `ac-row pl-row${c === acilanNext ? ' next' : ''}`;
const acHits = q => {
  const qc = q.replace(/\s/g, '');
  const hits = acilanData.courses.filter(c => c.fold.includes(q) || c.compact.includes(qc));
  // Kodu aramayla başlayanlar önce: "FİZ" yazınca Enter adında "fiz" geçen başka bölümün dersini değil, FİZ dersini ekler
  return hits.sort((x, y) => y.compact.startsWith(qc) - x.compact.startsWith(qc));
};
const hocaHits = q => [...acilanData.hocas.keys()].filter(n => trFold(n).includes(q)).sort((a, b) => a.localeCompare(b, 'tr'));
const hocaCourses = n => [...acilanData.hocas.get(n)].sort((a, b) => a.c.localeCompare(b.c, 'tr'));
// Listede görünen, plana henüz eklenmemiş dersler; Enter'ın hedefi ok tuşlarıyla bunlar arasında değişir
const acAddable = q => [...new Set(acilanMode === 'hoca' ? hocaHits(q).slice(0, 30).flatMap(hocaCourses) : acHits(q).slice(0, 50))]
  .filter(c => !(taslak.courses || []).includes(c.c));
const acTarget = q => {
  const l = acAddable(q);
  acilanCursor = Math.min(acilanCursor, Math.max(0, l.length - 1));
  return l[acilanCursor] ?? null;
};
function acilanResults(q) {
  const hits = acHits(q);
  if (!hits.length) return acYok(false);
  return `<div class="ac-rows">${hits.slice(0, 50).map(c => `<div class="${acRowCls(c)}"><span><b>${esc(c.c)}</b> <span class="muted">${esc(c.n)}</span></span>
    <span class="muted small">${c.s.length > 1 ? `${c.s.length} şube` : 'Tek şube'} · ${acBilgi(c)}</span>${acToggle(c)}</div>`).join('')}</div>
    ${hits.length > 50 ? `<p class="muted small">${hits.length - 50} sonuç daha; aramayı daralt.</p>` : ''}${acYok(true)}`;
}
const acBilgi = c => `<a href="${dersHref(c.c ?? c.kod)}">Ders bilgisi</a>`;
// Aranan ama bu dönem açılmayan dersler (ders veri setinden, /api/ders-ara?acilmayan=1): gizlenmez, açılmadığı yazılır
const acYoklar = new Map();              // aranan söz -> { toplam, sonuc }
let acYokTimer = null;
function acYok(acikVar) {
  const q = acilanQ.trim(), j = acYoklar.get(q);
  if (q.length < 2) return acikVar ? '' : '<p class="muted">Bu aramayla açılan ders yok.</p>';
  if (!j) {
    clearTimeout(acYokTimer);
    acYokTimer = setTimeout(async () => {
      acYoklar.set(q, await api('ders-ara?acilmayan=1&q=' + encodeURIComponent(q)).catch(() => ({ toplam: 0, sonuc: [] })));
      if (acilanQ.trim() === q) acRefresh();
    }, 150);
    return acikVar ? '' : '<p class="muted">Aranıyor…</p>';
  }
  if (!j.toplam) return acikVar ? '' : '<p class="muted">Bu aramayla ders yok.</p>';
  return `<div class="ac-rows${acikVar ? ' ac-yok' : ''}">${j.sonuc.map(x => `<div class="ac-row db-yok"><span><b>${esc(x.kod)}</b> <span class="muted">${esc(x.ad)}</span><br>
      <span class="small">Bu dönem açılmadı.${x.beklenen ? ` <span class="muted">${esc(x.beklenen.mevsim)} döneminde ${x.beklenen.s === 'b' ? 'açılması beklenir' : 'açılabilir'}.</span>` : ''}</span></span><span class="small">${acBilgi(x)}</span></div>`).join('')}</div>
    ${j.toplam > j.sonuc.length ? `<p class="small"><a href="#/arsiv/ders/ara/${encodeURIComponent(q)}">Bütün derslerde ara</a> <span class="muted">(${j.toplam - j.sonuc.length} ders daha)</span></p>` : ''}`;
}

// Ders hocası: ders verisinden; okulun sitesindeki kadroyla ad–soyadına göre eşleştirilir (bölüm, unvan, profil).
function hocaList(q) {
  const hits = hocaHits(q);
  if (!hits.length) return '<p class="muted">Bu adla bu dönem ders veren ders hocası yok.</p>';
  if (!kadroIndex) {
    kadroIndex = 'yükleniyor';
    api('etu-kadro').then(k => { kadroIndex = k; }, () => { kadroIndex = { people: [] }; })
      .finally(() => { const l = document.getElementById('ac-list'); if (l) l.innerHTML = acilanList(); });
  }
  const people = kadroIndex?.people ?? [];
  const tokens = n => trFold(n).split(/\s+/).filter(Boolean);
  const match = name => {
    const t = tokens(name);
    return people.filter(p => { const pt = tokens(p.name); return pt[0] === t[0] && pt.at(-1) === t.at(-1); });
  };
  return `<div class="ac-rows">${hits.slice(0, 30).map(n => {
    const m = kadroBirlestir(match(n));
    const info = m.length ? [...new Set(m.map(p => `${p.title ? p.title + ' · ' : ''}${p.unit}`))].join(' / ') : '';
    const link = m[0] ? `<a class="btn" href="${esc(kadroHref(m[0]))}">${icon('user')}Akademik kadro</a>` : '';
    return `<div class="pl-hoca"><div class="pl-hoca-h"><span><b>${esc(n)}</b>${info ? ` <span class="muted">${esc(info)}</span>` : ''}</span>${link}</div>
      ${hocaCourses(n).map(c => `<div class="${acRowCls(c)}"><span><b>${esc(c.c)}</b> <span class="muted">${esc(c.n)}</span></span><span class="small">${acBilgi(c)}</span>${acToggle(c)}</div>`).join('')}</div>`;
  }).join('')}</div>
  ${kadroIndex === 'yükleniyor' ? '<p class="muted small">Bölüm ve unvan bilgileri yükleniyor…</p>' : ''}
  ${hits.length > 30 ? `<p class="muted small">${hits.length - 30} sonuç daha; aramayı daralt.</p>` : ''}`;
}

// ---------- Müfredattan getir ----------
// Ortam'daki Müfredat sayfası planlayıcının her dönemi için bir kez okunur ve bu cihazda saklanır ('mufredat-plan'). Çift anadal ya
// da yandal öğrencisinde iki program vardır, kutudan seçilir. Bulunduğun dönem, bu dönem kayıtlı olduğun derslerle en çok örtüşen
// müfredat dönemidir (bulunamazsa henüz notu olmayan ilk dönem); kutudaki seçimle değiştirilebilir. Bütün dönemler görünür,
// tamamlanan derslerin yanında harf notu yazar. Eklenenler: o dönemin alınmamış zorunlu dersleri (açılan derslerde olanlar) ve
// İkinci Yabancı Dil yerleri ("İYD 1"): bunlar plana dil seçimi bekleyen bir grup olarak girer, dil yan panelde seçilir.
// Diğer seçmeli yer tutucuları ("ASD-1") eklenmez.
let muf = null;                          // { term, program, donem, auto, programs: [{ name, terms: [{ term, courses }] }], iyd: { 'İYD 1': kod } }
let mufOpen = false;
const MUF_REAL = /^[A-ZÇĞİÖŞÜ]{2,5}\s?\d{3}[A-ZÇĞİÖŞÜ]?$/u;
const isIydSlot = code => /^İYD\s*\d+$/iu.test(String(code).trim());
const mufPassed = c => !!c.grade && !/^(F[FD]|U|NA|DZ)$/i.test(c.grade.trim());
async function mufLoad() {
  const saved = stored('mufredat-plan', null);
  if (saved?.term === acilanData.term && saved.v === 2 && saved.programs?.length) return saved;
  const [m, d, y] = await Promise.all([api('mufredat'), api('derslerim').catch(() => ({ courses: [] })), api('yabanci-dil').catch(() => null)]);
  const enrolled = new Set(d.courses.map(c => courseKey(String(c.code).replace(/\.\d+$/, ''))));
  const progs = (m.programs?.length ? m.programs : [{ name: 'Ana Dal', terms: m.terms }]).map(p => ({ name: p.name,
    terms: p.terms.map(t => ({ term: t.term, hits: t.courses.filter(c => enrolled.has(courseKey(c.code))).length,
      courses: t.courses.map(c => ({ code: c.code.trim(), name: c.name, grade: (c.grade || '').trim(), passed: mufPassed(c) })) })) }));
  const p0 = progs[0];
  const best = [...p0.terms].sort((a, b) => b.hits - a.hits)[0];
  const donem = (best?.hits ? best : p0.terms.find(t => t.courses.some(c => !c.passed)))?.term ?? p0.terms[0]?.term;
  // Ortam'da İkinci Yabancı Dil için seçilmiş ders varsa ("Seçmeli Ders Kodu") dil grubu onunla gelir
  const iyd = {};
  for (const r of y?.rows ?? []) { const slot = r[y.columns.indexOf('Ders Kodu')], pick = r[y.columns.indexOf('Seçmeli Ders Kodu')]; if (slot && pick) iyd[slot.trim()] = pick.trim(); }
  const out = { v: 2, term: acilanData.term, program: 0, donem, auto: donem, programs: progs.map(p => ({ name: p.name, terms: p.terms.map(({ term, courses }) => ({ term, courses })) })), iyd };
  store('mufredat-plan', out);
  return out;
}
const mufOffered = () => new Map(acilanData.courses.map(c => [courseKey(c.c), c]));
const mufTerm = () => { const p = muf.programs[muf.program] ?? muf.programs[0]; return p.terms.find(x => x.term === muf.donem) ?? p.terms[0]; };
// Eklenecekler: alınmamış zorunlu dersler (açılan derslerde olanlar) ve plana henüz girmemiş İYD grupları
function mufAddable(t) {
  const off = mufOffered(), inPlan = new Set((taslak.courses || []).map(courseKey));
  return { courses: t.courses.filter(c => !c.passed && MUF_REAL.test(c.code)).map(c => off.get(courseKey(c.code))).filter(o => o && !inPlan.has(courseKey(o.c))),
    groups: t.courses.filter(c => !c.passed && isIydSlot(c.code) && !taslak.groups?.[c.code] && iydOptions(c.code).length).map(c => c.code) };
}
function mufBox() {
  if (!mufOpen) return '';
  if (muf === 'yükleniyor') return '<div class="muf-box"><p class="muted small">Müfredat Ortam\'dan okunuyor…</p></div>';
  if (!muf || muf.error) return `<div class="muf-box"><p class="small bad">${esc(muf?.error || 'Müfredat alınamadı')}</p></div>`;
  const p = muf.programs[muf.program] ?? muf.programs[0], t = mufTerm();
  if (!t) return '<div class="muf-box"><p class="muted small">Müfredatta dönem bulunamadı.</p></div>';
  const off = mufOffered(), inPlan = new Set((taslak.courses || []).map(courseKey));
  const rows = t.courses.map(c => {
    if (c.passed) return `<li class="done"><b>${esc(c.code)}</b> <span class="muted">${esc(c.name || '')}</span> ${gradeChip(c.grade)}</li>`;
    if (isIydSlot(c.code)) {
      const g = taslak.groups?.[c.code], n = iydOptions(c.code).length;
      return `<li><b>${esc(c.code)}</b> <span class="muted">İkinci yabancı dil · ${n ? `${n} dil dersi açılıyor, dili planda seçersin` : 'bu dönem açılmıyor'}</span>${g ? ` <span class="pill ok">planda${g.choice ? ` · ${esc(g.choice)}` : ''}</span>` : ''}</li>`;
    }
    if (!MUF_REAL.test(c.code)) return `<li class="none"><b>${esc(c.code)}</b> <span class="muted">${esc(c.name || 'seçmeli')}</span> <span class="pill gray">seçmeli, sen seçersin</span></li>`;
    const o = off.get(courseKey(c.code)), on = o && inPlan.has(courseKey(o.c));
    return `<li class="${o ? '' : 'none'}"><b>${esc(c.code)}</b> <span class="muted">${esc(c.name || o?.n || '')}</span>${c.grade ? ` ${gradeChip(c.grade)}` : ''}${o ? (on ? ' <span class="pill ok">planda</span>' : '') : ' <span class="pill gray">bu dönem açılmıyor</span>'}</li>`;
  });
  const add = mufAddable(t), n = add.courses.length + add.groups.length;
  return `<div class="muf-box"><div class="muf-h">${muf.programs.length > 1 ? `<label>Program <select data-muf-prog-sel>${muf.programs.map((x, i) => `<option value="${i}"${i === muf.program ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
      <label>Dönem <select data-muf-term>${p.terms.map(x => `<option${x.term === t.term ? ' selected' : ''}>${esc(x.term)}${x.courses.length && x.courses.every(c => c.passed) ? ' ✓' : ''}</option>`).join('')}</select></label>
      <span class="muted small">${t.term === muf.auto && muf.program === 0 ? 'bu dönem kayıtlı olduğun derslere göre' : 'elle seçildi'}</span>
      <button type="button" class="x" data-muf-close aria-label="Kapat">×</button></div>
    <ul class="muf-list">${rows.join('')}</ul>
    <button type="button" class="btn primary" data-muf-add${n ? '' : ' disabled'}>${n ? `${n} dersi plana ekle` : t.courses.every(c => c.passed) ? 'Bu dönem tamamlandı' : 'Eklenecek ders yok'}</button></div>`;
}
const mufRefresh = () => { const el = document.getElementById('ac-muf'); if (el) el.innerHTML = mufBox(); };
$view.addEventListener('click', async e => {
  const mp = e.target.closest('[data-muf-prog]');
  if (mp) { mufProgram = Number(mp.dataset.mufProg); return render(); }
  if (e.target.closest('[data-muf-open]')) {
    mufOpen = !mufOpen;
    if (mufOpen && (!muf || muf.error)) { muf = 'yükleniyor'; mufRefresh(); muf = await mufLoad().catch(err => ({ error: err.message })); }
    return mufRefresh();
  }
  if (e.target.closest('[data-muf-close]')) { mufOpen = false; return mufRefresh(); }
  if (e.target.closest('[data-muf-add]')) {
    const t = mufTerm(), add = mufAddable(t);
    for (const o of add.courses) {
      taslak.courses = [...(taslak.courses || []), o.c];
      if (o.s.length === 1) taslak.picks[o.c] = o.s[0].id;
    }
    for (const g of add.groups) {
      taslak.groups[g] = { choice: null };
      const pick = muf.iyd?.[g] && iydOptions(g).find(c => courseKey(c.c) === courseKey(muf.iyd[g]));
      if (pick) iydChoose(g, pick.c);
    }
    plCombos = null;
    toast(`${t.term}: ${add.courses.length} zorunlu ders${add.groups.length ? ` ve ${add.groups.join(', ')} (dili yan panelde seç)` : ''} plana eklendi`);
    acRefresh();
    plRender();
    return mufRefresh();
  }
});
$view.addEventListener('change', e => {
  if (!muf?.programs) return;
  if (e.target.matches('[data-muf-term]')) muf.donem = e.target.value;
  else if (e.target.matches('[data-muf-prog-sel]')) { muf.program = Number(e.target.value); muf.donem = muf.programs[muf.program]?.terms.find(t => t.courses.some(c => !c.passed))?.term; }
  else return;
  store('mufredat-plan', muf);
  mufRefresh();
});

// ---------- İkinci Yabancı Dil (İYD) grupları ----------
// "İYD 1" plana dil seçimi bekleyen bir grup olarak girer (taslak.groups[İYD 1] = { choice: ders kodu | null }). Seçilebilecekler o
// düzeydeki açılan dil dersleri ("Almanca I", "İspanyolca I" … İYD 2 için "… II"). Dil seçilince o ders plana normal ders gibi
// girer (şubesi takvimde seçilir); dil değiştirilince eski dersin yerini alır.
const IYD_LANG = /^(Almanca|Arapça|Çince|Fransızca|İspanyolca|İtalyanca|Japonca|Korece|Rusça|Portekizce|Yunanca|Farsça|Latince)\s+(I|II|III|IV|V|VI)$/iu;
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };
const iydOptions = g => {
  const lvl = Number((String(g).match(/(\d+)\s*$/) || [])[1]);
  return acilanData.courses.filter(c => { const m = String(c.n).trim().match(IYD_LANG); return m && ROMAN[m[2].toUpperCase()] === lvl; })
    .sort((a, b) => a.n.localeCompare(b.n, 'tr'));
};
const groupOf = code => Object.entries(taslak.groups || {}).find(([, v]) => v.choice === code)?.[0] ?? null;
function iydChoose(g, code) {
  const prev = taslak.groups[g]?.choice;
  if (prev && prev !== code) {
    taslak.courses = (taslak.courses || []).filter(x => x !== prev);
    delete taslak.picks[prev];
    delete taslak.off[prev];
  }
  taslak.groups[g] = { choice: code || null };
  if (code && !(taslak.courses || []).includes(code)) {
    taslak.courses = [...(taslak.courses || []), code];
    const c = acilanData.byCode.get(code);
    if (c?.s.length === 1) taslak.picks[code] = c.s[0].id;
  }
  taslak.active = code || null;
}
const iydSelect = (g, choice) => `<select data-iyd="${esc(g)}" aria-label="${esc(g)} için dil dersi"><option value="">Dil seç…</option>${iydOptions(g).map(c =>
  `<option value="${esc(c.c)}"${c.c === choice ? ' selected' : ''}>${esc(c.n)} · ${esc(c.c)} (${c.s.length > 1 ? `${c.s.length} şube` : 'tek şube'})</option>`).join('')}</select>`;
// Dili henüz seçilmemiş gruplar (yan panelde kart, arama kutusunda blok)
const iydPending = () => Object.entries(taslak.groups || {}).filter(([, v]) => !v.choice).map(([g]) => g);
$view.addEventListener('change', e => {
  if (!e.target.matches('[data-iyd]')) return;
  iydChoose(e.target.dataset.iyd, e.target.value);
  plCombos = null;
  acRefresh();
  plRender();
});
$view.addEventListener('click', e => {
  const del = e.target.closest('[data-iyd-del]');
  if (!del) return;
  const g = del.dataset.iydDel, prev = taslak.groups?.[g]?.choice;
  if (prev) { taslak.courses = taslak.courses.filter(x => x !== prev); delete taslak.picks[prev]; delete taslak.off[prev]; }
  delete taslak.groups[g];
  plCombos = null;
  acRefresh();
  plRender();
});

// ---------- Çakışma ve kombinasyon ----------
const meetsOverlap = (x, y) => x.meets.some(m => y.meets.some(n => m.d === n.d && m.a < n.b && n.a < m.b));
function plClashes() {
  const picked = plList().map(plPicked).filter(Boolean);
  const out = [];
  for (let i = 0; i < picked.length; i++) for (let j = i + 1; j < picked.length; j++)
    for (const m of picked[i].meets) for (const n of picked[j].meets)
      if (m.d === n.d && m.a < n.b && n.a < m.b) out.push({ x: picked[i], y: picked[j], d: m.d, a: Math.max(m.a, n.a), b: Math.min(m.b, n.b) });
  return out;
}
// Aynı saatlerdeki şubeler tek seçenek sayılır; arama en az seçenekli dersten başlar. Az gün, az boşluk ve erken başlamayan programlar öne çıkar.
function plScore(pick) {
  const byDay = new Map();
  for (const x of pick) for (const m of x.meets) { if (!byDay.has(m.d)) byDay.set(m.d, []); byDay.get(m.d).push(m); }
  let gap = 0, early = 0;
  for (const l of byDay.values()) {
    l.sort((p, q) => p.a - q.a);
    if (l[0].a < 570) early++;
    for (let i = 1; i < l.length; i++) gap += Math.max(0, l[i].a - l[i - 1].b);
  }
  return { days: byDay.size, gap, score: byDay.size * 120 + gap + early * 20 };
}
function plFindCombos() {
  const groups = plList().map(c => {
    const seen = new Map();
    for (const x of c.s) {
      const key = x.meets.map(m => `${m.d}|${m.from}|${m.to}`).sort().join(';');
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push(x);
    }
    return { c, options: [...seen.values()] };
  }).sort((a, b) => a.options.length - b.options.length);
  const found = [];
  let steps = 0;
  const walk = (i, acc) => {
    if (found.length >= 20000 || steps++ > 400000) return;
    if (i === groups.length) { found.push([...acc]); return; }
    for (const opt of groups[i].options) {
      if (acc.some(x => meetsOverlap(x, opt[0]))) continue;
      // Seçili şube aynı saatlerdeyse o korunur
      acc.push(opt.find(x => x.id === taslak.picks?.[x.code]) ?? opt[0]);
      walk(i + 1, acc);
      acc.pop();
    }
  };
  walk(0, []);
  const scored = found.map(pick => ({ pick, ...plScore(pick) })).sort((a, b) => a.score - b.score);
  const blocked = [];
  if (!scored.length) for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++)
    if (groups[i].c.s.every(x => groups[j].c.s.every(y => meetsOverlap(x, y)))) blocked.push([groups[i].c.c, groups[j].c.c]);
  return { list: scored.slice(0, 5), total: found.length, blocked };
}

// ---------- Takvim ----------
// Hoca adı blokta: "Çınla ERÇOKLU" → "Çınla Erçoklu"; blok daralınca "Ç. Erçoklu", çok darsa "ÇE" (kapsayıcı sorgusuyla)
const tcase = w => w.toLocaleLowerCase('tr').replace(/^\p{L}/u, ch => ch.toLocaleUpperCase('tr'));
function hocaForms(h) {
  const one = n => {
    const w = n.trim().split(/\s+/), up = x => x === x.toLocaleUpperCase('tr') && /\p{Lu}/u.test(x);
    let k = w.length;
    while (k > 1 && up(w[k - 1])) k--;
    if (k === w.length) k = w.length - 1;
    const given = w.slice(0, k), sur = w.slice(k);
    return { full: w.map(tcase).join(' '), short: [...given.map(x => tcase(x)[0] + '.'), ...sur.map(tcase)].join(' '), tiny: w.map(x => tcase(x)[0]).join('') };
  };
  const list = String(h || '').split(', ').map(x => x.trim()).filter(Boolean).map(one);
  return list.length ? { full: list.map(x => x.full).join(', '), short: list.map(x => x.short).join(', '), tiny: list.map(x => x.tiny).join(', ') } : null;
}
const hocaLines = h => { const f = hocaForms(h); return f ? `<small class="pl-hc hf">${esc(f.full)}</small><small class="pl-hc hs">${esc(f.short)}</small><small class="pl-hc ht">${esc(f.tiny)}</small>` : ''; };
const PL_HOUR = 54;                     // bir saatin yüksekliği (piksel)
const PL_LANE = 34;                     // yan yana duran bir kutunun en az genişliği (piksel)
// Aynı günde üst üste binenler yan yana şeritlere dizilir
function plLanes(items) {
  items.sort((p, q) => p.a - q.a || q.b - p.b);
  let cluster = [], end = -1;
  const flush = () => {
    const lanes = [];
    for (const it of cluster) {
      let l = lanes.findIndex(e => e <= it.a);
      if (l < 0) { l = lanes.length; lanes.push(0); }
      lanes[l] = it.b;
      it.lane = l;
    }
    for (const it of cluster) it.lanes = lanes.length;
    cluster = [];
  };
  for (const it of items) {
    if (cluster.length && it.a >= end) { flush(); end = -1; }
    cluster.push(it);
    end = Math.max(end, it.b);
  }
  flush();
}
function plBlocks() {
  const list = plList(), items = [];
  for (const c of list) {
    const p = plPicked(c);
    if (p) for (const m of p.meets) items.push({ kind: 'sel', c, x: p, m, d: m.d, a: m.a, b: m.b });
    // Seçilmemiş şubeler hep görünür (gizlenenler hariç); şubesi seçili dersinkiler daha soluk. Aynı saattekiler tek kutuda.
    const groups = new Map();
    for (const x of c.s) if (x !== p && !plHidden(x)) for (const m of x.meets) {
      const k = `${m.d}|${m.a}|${m.b}`;
      if (!groups.has(k)) groups.set(k, { kind: 'alt', c, quiet: !!p && taslak.active !== c.c, secs: [], m, d: m.d, a: m.a, b: m.b });
      groups.get(k).secs.push(x);
    }
    items.push(...groups.values());
  }
  return items;
}
function plCalendar(clashes) {
  const items = plBlocks();
  const hits = (x, m) => clashes.filter(k => k.d === m.d && m.a < k.b && k.a < m.b && (k.x === x || k.y === x));
  const days = items.some(i => i.d === 6) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
  const from = Math.min(510, ...items.map(i => i.a)), to = Math.max(1160, ...items.map(i => i.b));   // 18.30 dersi hep görünür
  const top = Math.floor((from - 30) / 60) * 60 + 30;
  const hours = Math.ceil((to - top) / 60);
  const y = m => (m - top) / 60 * PL_HOUR;
  const perDay = days.map(d => {
    const list = items.filter(i => i.d === d);
    plLanes(list);
    return { d, list, lanes: Math.max(1, ...list.map(i => i.lanes)) };
  });
  const col = ({ list: dayItems }) => {
    return `<div class="pl-day" style="height:${hours * PL_HOUR}px">${dayItems.map(i => {
      const pos = `top:${y(i.a)}px;height:${Math.max(30, y(i.b) - y(i.a) - 2)}px;left:calc(${i.lane * 100 / i.lanes}% + 2px);width:calc(${100 / i.lanes}% - 4px)`;
      if (i.kind === 'sel') {
        const bad = hits(i.x, i.m);
        return `<button type="button" class="pl-b sel${i.c.s.length === 1 ? ' tek' : ''}${bad.length ? ' clash' : ''}" style="${pos}" data-pl-pick="${esc(i.c.c)}|${esc(i.x.id)}" data-sec="${esc(i.c.c)}|${esc(i.x.id)}" aria-pressed="true"
          title="${esc(`${i.c.c} ${i.c.n} · ${secLabel(i.x)}${i.x.hoca ? ` · ${i.x.hoca}` : ''}${bad.map(k => ` · Çakışma: ${dropZero(hhmm(k.a))}–${dropZero(hhmm(k.b))}`).join('')}${i.c.s.length === 1 ? ' · Tek şube: başka saat seçeneği yok' : ' · Seçimi kaldırmak için tıkla'}`)}">${
          // Yalnızca gerçekten çakışan saat dilimi çizgili
          bad.map(k => `<i class="pl-ov" style="top:${y(k.a) - y(i.a)}px;height:${y(k.b) - y(k.a)}px"></i>`).join('')}<b>${esc(i.c.c)}${i.x.sec ? ` <em>·</em> ${esc(secShort(i.x))}` : ''}</b><span>${esc(i.c.n)}</span>${hocaLines(i.x.hoca)}</button>`;
      }
      return `<div class="pl-b alt${i.quiet ? ' quiet' : ''}" style="${pos}" title="${esc(`${i.c.c} ${i.c.n}`)}"><b>${esc(i.c.c)}</b><span class="pl-mini">${esc(i.c.n)}</span>${new Set(i.secs.map(x => x.hoca)).size === 1 ? hocaLines(i.secs[0].hoca) : ''}<span class="pl-pills">${i.secs.map(x =>
        `<button type="button" data-pl-pick="${esc(i.c.c)}|${esc(x.id)}" data-sec="${esc(i.c.c)}|${esc(x.id)}" title="${esc(`${secLabel(x)}${x.hoca ? ` · ${x.hoca}` : ''}`)}">${esc(x.sec || '✓')}</button>`).join('')}</span></div>`;
    }).join('')}</div>`;
  };
  // Şubesi çok olan güne daha çok yer düşer; yine sığmazsa takvim yana kayar
  const cols = perDay.map(x => `minmax(${Math.max(70, x.lanes * PL_LANE)}px, ${Math.max(2, x.lanes)}fr)`).join(' ');
  return `<div class="pl-scroll" tabindex="0"><div class="pl-grid" style="grid-template-columns:42px ${cols};--pl-hour:${PL_HOUR}px">
    <div class="pl-corner"></div>${days.map(d => `<div class="pl-h">${PL_DAYS[d]}</div>`).join('')}
    <div class="pl-times" style="height:${hours * PL_HOUR}px">${Array.from({ length: hours }, (_, i) => `<span style="top:${i * PL_HOUR}px">${dropZero(hhmm(top + i * 60))}</span>`).join('')}</div>
    ${perDay.map(col).join('')}</div></div>`;
}

// ---------- Yan panel ----------
function plPanel(clashes) {
  const list = plList();
  const restore = taslak.last?.courses?.length
    ? `<button type="button" class="btn ghost" data-pl-restore title="Şu anki dersler varsa onların yerine geçer; şu anki set de bu düğmeyle geri getirilebilir">Son ders setini geri yükle (${taslak.last.courses.length} ders)</button>` : '';
  const pending = iydPending().map(g => `<div class="pl-c wait pl-grp"><div class="pl-c-h"><span class="pl-c-t"><b>${esc(g)}</b> <span class="muted">İkinci yabancı dil</span>
      <span class="small pl-need">Dil seç</span></span><button type="button" class="x" data-iyd-del="${esc(g)}" title="Plandan çıkar" aria-label="${esc(g)} grubunu plandan çıkar">×</button></div>
    <div class="pl-iyd">${iydSelect(g, null)}</div></div>`).join('');
  if (!list.length && !pending) return `<div class="card msg">Henüz ders yok. Yukarıdan ders ara ve plana ekle.${restore ? `<div class="pl-tools">${restore}</div>` : ''}</div>`;
  const courses = list.map(c => {
    const p = plPicked(c), open = taslak.active === c.c, grp = groupOf(c.c);
    const others = list.filter(o => o !== c).map(plPicked).filter(Boolean);
    const clashWith = x => others.filter(o => meetsOverlap(x, o)).map(o => `${o.code}${o.sec ? ` ${secShort(o)}` : ''}`);
    return `<div class="pl-c${open ? ' open' : ''}${p ? '' : ' wait'}">
      <div class="pl-c-h"><button type="button" class="pl-c-t" data-pl-active="${esc(c.c)}" aria-expanded="${open}"><b>${esc(c.c)}</b> <span class="muted">${esc(c.n)}</span>
        ${c.s.length === 1 ? '<span class="small pl-tek">Tek şube</span>' : `<span class="small ${p ? 'me-ok' : 'pl-need'}">${p ? esc(secLabel(p)) : 'Şube seç'}</span>`}</button>
        <button type="button" class="x" data-ac-toggle="${esc(c.c)}" title="Plandan çıkar" aria-label="${esc(c.c)} dersini plandan çıkar">×</button></div>
      ${grp ? `<div class="pl-iyd"><span class="small muted">${esc(grp)} dili</span>${iydSelect(grp, c.c)}</div>` : ''}
      ${c.s.length > 1 ? `<div class="pl-cpick">${c.s.filter(x => x === p || !plHidden(x)).map(x => `<button type="button" class="${x === p ? 'on' : ''}" data-pl-pick="${esc(c.c)}|${esc(x.id)}" data-sec="${esc(c.c)}|${esc(x.id)}" aria-pressed="${x === p}" title="${esc(`${secLabel(x)}: ${x.meets.map(meetText).join(', ')}`)}">${esc(x.sec || '✓')}</button>`).join('')}</div>` : ''}
      ${open ? `<div class="pl-secs">${c.s.map(x => {
        const off = plHidden(x), key = `${esc(c.c)}|${esc(x.id)}`;
        return `<div class="pl-sec-row${off ? ' off' : ''}"><button type="button" class="pl-sec${x === p ? ' on' : ''}" data-pl-pick="${key}" data-sec="${key}" aria-pressed="${x === p}"${off && x !== p ? ' disabled' : ''}>
        <b>${esc(secLabel(x))}</b><span>${x.meets.map(m => `<i>${esc(meetText(m))}</i>`).join('')}</span>${x.hoca ? `<small class="muted">${esc(hocaForms(x.hoca)?.full ?? x.hoca)}</small>` : ''}${
        clashWith(x).length ? `<small class="pl-warn">${esc(clashWith(x).join(', '))} ile çakışıyor</small>` : ''}</button>${
        c.s.length > 1 ? `<button type="button" class="pl-off" data-pl-off="${key}" title="${off ? 'Takvimde yeniden göster' : 'Takvimde gösterme (otomatik programları etkilemez)'}">${off ? 'göster' : 'gizle'}</button>` : ''}</div>`;
      }).join('')}</div>` : ''}</div>`;
  }).join('');
  const seen = new Set();
  const clashList = clashes.length ? `<div class="card pl-clashes"><b>Çakışan saatler</b><ul>${clashes.filter(k => {
    const key = `${k.x.code}|${k.y.code}|${k.d}|${k.a}`;
    return !seen.has(key) && seen.add(key);
  }).map(k => `<li><b>${esc(k.x.code)}${k.x.sec ? ` ${esc(secShort(k.x))}` : ''}</b> ve <b>${esc(k.y.code)}${k.y.sec ? ` ${esc(secShort(k.y))}` : ''}</b>: ${PL_DAYS[k.d]} ${dropZero(hhmm(k.a))}–${dropZero(hhmm(k.b))}</li>`).join('')}</ul></div>`
    : list.every(plPicked) && list.length > 1 ? '<p class="pl-ok small">Seçili şubeler çakışmıyor.</p>' : '';
  return `${clashList}<div class="card pl-cs">${pending}${courses}<div class="pl-tools"><button type="button" class="btn primary" data-pl-combos>Çakışmayan programları bul</button>
    <button type="button" class="btn ghost" data-pl-unpick${list.some(c => c.s.length > 1 && plPicked(c)) ? '' : ' disabled'}>Şube seçimlerini sıfırla</button>
    <button type="button" class="btn ghost" data-pl-reset>Planı temizle</button>${restore}</div></div>${plComboBox()}`;
}
function plComboBox() {
  if (!plCombos) return '';
  const r = plCombos;
  if (!r.list.length) return `<div class="card pl-clashes"><b>Çakışmayan program yok</b><p class="small">${r.blocked.length
    ? `Bu derslerin bütün şubeleri birbiriyle çakışıyor: ${r.blocked.map(([a, b]) => `${esc(a)} ve ${esc(b)}`).join('; ')}.`
    : 'Bu derslerin hepsini çakışmadan alan bir şube kombinasyonu bulunamadı. Bir dersi çıkarıp yeniden dene.'}</p></div>`;
  const sameAs = o => o.pick.every(x => taslak.picks?.[x.code] === x.id);
  return `<div class="card pl-combos"><b>Çakışmayan programlar</b><span class="muted small"> ${r.total > 5 ? `${r.total >= 20000 ? '20.000+' : r.total} seçenekten en iyi 5'i` : `${r.list.length} seçenek`}: az gün ve az boşluk önce</span>
    ${r.list.map((o, i) => `<div class="pl-combo${sameAs(o) ? ' on' : ''}"><div><b>Program ${i + 1}</b> <span class="muted small">${o.gap ? `${dur(o.gap * 60_000)} boşluk` : 'boşluk yok'} · ${o.days} gün</span>
      <div class="pl-chips">${o.pick.map(x => `<span>${esc(x.code)}${x.sec ? ` ${esc(secShort(x))}` : ''}</span>`).join('')}</div></div>
      <button type="button" class="btn${sameAs(o) ? '' : ' primary'}" data-pl-apply="${i}"${sameAs(o) ? ' disabled' : ''}>${sameAs(o) ? 'Takvimde' : 'Takvime uygula'}</button></div>`).join('')}</div>`;
}
function plArea() {
  const clashes = plClashes();
  return `<div class="pl-wrap"><section class="card pl-cal"><div class="pl-cal-h"><h2>Haftalık takvim</h2>
      <span class="pl-legend"><span><i class="sel"></i>Seçili şube</span><span><i class="tek"></i>Tek şube</span><span><i class="alt"></i>Seçilebilir şube</span><span><i class="clash"></i>Çakışma</span></span></div>${plCalendar(clashes)}</section>
    <aside class="pl-side">${plPanel(clashes)}</aside></div>`;
}
function plRender() {
  saveTaslak();
  chipsRefresh();
  const a = document.getElementById('pl-area');
  if (a) a.innerHTML = plArea();
}
const acRefresh = () => { const l = document.getElementById('ac-list'); if (l) l.innerHTML = acilanList(); };
// Plandaki dersler arama kutusunun içinde blok olarak: koda basınca ders yan panelde açılır, × plandan çıkarır
const acChips = () => plList().map(c => { const g = groupOf(c.c); return `<span class="ac-chip${taslak.active === c.c ? ' on' : ''}${c.s.length === 1 ? ' tek' : ''}"><button type="button" class="x" data-ac-toggle="${esc(c.c)}" aria-label="${esc(c.c)} dersini plandan çıkar" title="Plandan çıkar">×</button><button type="button" class="t" data-pl-active="${esc(c.c)}" title="${esc(c.n)}">${g ? `<small>${esc(g)}</small> ` : ''}${esc(c.c)}</button></span>`; }).join('') +
  iydPending().map(g => `<span class="ac-chip grp"><button type="button" class="x" data-iyd-del="${esc(g)}" aria-label="${esc(g)} grubunu plandan çıkar" title="Plandan çıkar">×</button><span class="t">${esc(g)} <small>dil seç</small></span></span>`).join('');
const chipsRefresh = () => { const el = document.getElementById('ac-chips'); if (el) el.innerHTML = acChips(); };
// Ders eklenince arama sıfırlanır
function plAdd(code) {
  taslak.courses = [...(taslak.courses || []), code];
  const c = acilanData.byCode.get(code);
  if (c?.s.length === 1) taslak.picks[code] = c.s[0].id;      // tek şubeli ders kendiliğinden seçili
  taslak.active = code;
  plCombos = null;
  acilanQ = '';
  acilanCursor = 0;
  const q = $view.querySelector('[data-ac-q]');
  if (q) q.value = '';
  acRefresh();
  plRender();
}

$view.addEventListener('input', e => {
  if (e.target.matches('[data-ac-q]')) { acilanQ = e.target.value; acilanCursor = 0; acRefresh(); }
});
// Enter: listede işaretli dersi plana ekler; yukarı ve aşağı oklar işareti taşır
$view.addEventListener('keydown', e => {
  if (e.key === 'Backspace' && e.target.matches?.('[data-ac-q]') && !e.target.value && $view.querySelector('#ac-chips .ac-chip')) {
    e.preventDefault();
    return $view.querySelector('#ac-chips .ac-chip:last-child .x')?.click();
  }
  if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key) || e.isComposing || !e.target.matches('[data-ac-q]')) return;
  e.preventDefault();
  const q = trFold(acilanQ.trim());
  if (e.key === 'Enter') { const c = acTarget(q); if (c) plAdd(c.c); return; }
  const n = acAddable(q).length;
  if (!n) return;
  acilanCursor = (acilanCursor + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
  acRefresh();
  document.querySelector('#ac-list .ac-row.next')?.scrollIntoView({ block: 'nearest' });
});
// Bir şubenin üzerine gelince aynı şubenin bütün saatleri belirginleşir
$view.addEventListener('mouseover', e => {
  const s = e.target.closest?.('[data-sec]')?.dataset.sec;
  if (s === plHover) return;
  plHover = s;
  $view.querySelectorAll('.pl-hover').forEach(x => x.classList.remove('pl-hover'));
  if (s) $view.querySelectorAll(`[data-sec="${CSS.escape(s)}"]`).forEach(x => x.classList.add('pl-hover'));
});
let plHover = null;
$view.addEventListener('click', e => {
  const mode = e.target.closest('[data-ac-mode]');
  if (mode) { acilanMode = mode.dataset.acMode; acilanQ = ''; acilanCursor = 0; return render(); }
  const tog = e.target.closest('[data-ac-toggle]');
  if (tog) {
    const code = tog.dataset.acToggle;
    if (!(taslak.courses || []).includes(code)) return plAdd(code);
    const g = groupOf(code);
    if (g) delete taslak.groups[g];
    taslak.courses = taslak.courses.filter(x => x !== code);
    delete taslak.picks[code];
    delete taslak.off[code];
    if (taslak.active === code) taslak.active = null;
    plCombos = null;
    acRefresh();
    return plRender();
  }
  const off = e.target.closest('[data-pl-off]');
  if (off) {
    const [code, id] = off.dataset.plOff.split('|');
    const l = taslak.off[code] ?? [];
    taslak.off[code] = l.includes(id) ? l.filter(x => x !== id) : [...l, id];
    return plRender();
  }
  const pick = e.target.closest('[data-pl-pick]');
  if (pick) {
    const [code, id] = pick.dataset.plPick.split('|');
    if (taslak.picks[code] === id) delete taslak.picks[code]; else taslak.picks[code] = id;
    taslak.active = code;
    return plRender();
  }
  const act = e.target.closest('[data-pl-active]');
  if (act) { const c = act.dataset.plActive; taslak.active = taslak.active === c ? null : c; return plRender(); }
  if (e.target.closest('[data-pl-combos]')) { plCombos = plFindCombos(); return plRender(); }
  const ap = e.target.closest('[data-pl-apply]');
  if (ap) {
    for (const x of plCombos.list[+ap.dataset.plApply].pick) taslak.picks[x.code] = x.id;
    taslak.active = null;
    return plRender();
  }
  if (e.target.closest('[data-pl-unpick]')) {
    taslak.picks = Object.fromEntries(plList().filter(c => c.s.length === 1).map(c => [c.c, c.s[0].id]));
    return plRender();
  }
  // Temizlenen set saklanır; geri yüklerken o anki setle yer değiştirir, ikisi de kaybolmaz
  const reset = e.target.closest('[data-pl-reset]'), restore = e.target.closest('[data-pl-restore]');
  if (reset || restore) {
    taslak = { ...plEmpty(acilanData.term), ...(restore ? taslak.last : null), active: null, last: plSet() };
    plCombos = null;
    acRefresh();
    return plRender();
  }
  const o = e.target.closest('button[data-o-submit]');
  if (o) return oSubmit(o);
});

// ---------- Ekstra: Akademik Takvim, Akademik Kadro, Yabancı Diller ----------
// Okulun herkese açık sitesinden (www.etu.edu.tr); giriş gerekmez, sunucuda bir gün önbellekte tutulur.
let takvimTab = null;           // null: öğrencinin düzeyinin sekmesi
async function viewTakvim(r, ctx) {
  // Deneysel gelişmiş takvim (takvim.js): yalnızca açılınca yüklenir
  if (/^gelismis(\/|$)/.test(r.param ?? '')) {
    const [{ ekran }] = await Promise.all([import('./takvim.js'), levelReady]);
    return ekran(r, ctx, { api, esc, icon, store, stored, toast, loginButton, blocks, classPeriods, termNow, holidayOf, levelTabIdx, akGun: AK_GUN, misafir: hasAccount === false });
  }
  const [c] = await Promise.all([api('etu-takvim'), levelReady]);
  const now = Date.now();
  const tab = c.tabs[takvimTab ?? levelTabIdx(c)] ?? c.tabs[0];
  const all = tab.terms.flatMap(t => t.items);
  const upcoming = all.filter(i => i.end && i.end >= now).sort((a, b) => a.start - b.start).slice(0, 4);
  const cls = i => (!i.end ? '' : i.end < now ? 'past' : i.start <= now ? 'now' : '');
  // "Bugün" çizgisi: geçmiş satırlardan sonra, süren ya da ilk gelecek satırın önünde (sayfada bir kez); sayfa oraya kayar
  const firstOpen = all.find(i => i.end && i.end >= now);
  const today = `<li class="tk-today" id="tk-today"><span>Bugün · ${esc(new Date(now).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }))}</span></li>`;
  if (ctx && firstOpen) ctx.after = () => document.getElementById('tk-today')?.scrollIntoView({ block: 'center' });
  return header('Akademik Takvim', tab.title) +
    `<div class="gt-gir card"><span><b>Ay, hafta ve yaklaşanlar</b> <small class="muted">Derslerin, sınavların, ödevlerin ve kendi eklediklerinle</small></span><a class="btn primary" href="#/ekstra/takvim/gelismis">${icon('calendar')}Deneysel gelişmiş takvim</a><a class="btn" href="#/ekstra/takvim/gelismis/ekle">${icon('download')}Takvimime ekle</a></div>` +
    `<p class="pl-note">${icon('clock')}<span>Takvim güncel olmayabilir. Özellikle son günlerde ve önemli işlerde okulun kendi takvimine bak: <a href="${esc(c.source)}" target="_blank" rel="noopener">etu.edu.tr akademik takvim</a>.</span></p>` +
    `<div class="tabs">${c.tabs.map((t, i) => `<button type="button" data-takvim="${i}" class="${t === tab ? 'on' : ''}">${esc(t.title.replace(/^\d{4}\s*[–-]\s*\d{4}\s*/, ''))}</button>`).join('')}</div>` +
    (upcoming.length ? `<div class="card tk-next"><b>Sıradaki</b><ul>${upcoming.map(i => `<li class="${cls(i)}"><span class="tk-when">${esc(i.when)}</span> ${esc(i.what)}</li>`).join('')}</ul></div>` : '') +
    tab.terms.map(t => `<h2>${esc(t.title)}</h2><div class="card"><ul class="tk-list">${t.items.map(i =>
      `${i === firstOpen ? today : ''}<li class="${cls(i)}"><span class="tk-when">${esc(i.when)}</span><span>${esc(i.what)}</span></li>`).join('')}</ul></div>`).join('') +
    `<p class="muted small">Kaynak: <a href="${esc(c.source)}" target="_blank" rel="noopener">etu.edu.tr akademik takvim</a></p>`;
}

let kadroQ = '';
// Kişi bağlantısı uygulamanın içindeki bölüm sayfasına gider: #/ekstra/kadro/<bölüm>/<kişi>
const kadroHref = p => {
  const [, slug, id] = String(p.url).match(/\/bolum\/([\w-]+)\/akademik-kadro#?(.*)$/) || [];
  return slug ? `#/ekstra/kadro/${slug}${id ? '/' + encodeURIComponent(id) : ''}` : '#/ekstra/kadro';
};
const kadroSearch = () => `<div class="card ac-search"><input type="search" data-kadro-q placeholder="İsimle ara (ör. Akay)" value="${esc(kadroQ)}" autocomplete="off"><div id="kadro-hits">${kadroHits()}</div></div>`;
async function viewKadro(r, ctx) {
  if (r.param?.startsWith('ara/')) { kadroQ = r.param.slice(4); r = { ...r, param: null }; history.replaceState(history.state, '', '#/ekstra/kadro'); }
  const f = await api('etu-fakulteler');
  if (r.param) return viewKadroBolum(r, ctx, f);
  return header('Akademik Kadro', 'Bölümü seç ya da isimle ara') + kadroSearch() +
    f.faculties.map(fa => `<h2>${esc(fa.title)}</h2><div class="card mitems">${fa.units.map(u =>
      `<div class="mi"><a class="mi-main" href="#/ekstra/kadro/${esc(u.slug)}">${icon('user')}<span>${esc(u.name)}</span></a></div>`).join('')}</div>`).join('');
}
async function viewKadroBolum(r, ctx, f) {
  const [slug, ...rest] = r.param.split('/');
  const pick = rest.join('/');
  const unit = f.faculties.flatMap(x => x.units).find(u => u.slug === slug);
  const d = await api('etu-kadro-bolum?slug=' + encodeURIComponent(slug));
  ctx.after = () => { if (pick) document.getElementById('k-' + pick)?.scrollIntoView({ block: 'start' }); };
  const block = (title, html) => (html ? `<div class="k-block"><h3>${title}</h3>${html}</div>` : '');
  const person = p => `<details class="card k-person" id="k-${esc(p.id)}" data-keep="k-${esc(p.id)}"${p.id === pick ? ' open' : ''}>
    <summary>${p.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy">` : `<span class="k-nophoto">${icon('user')}</span>`}
      <span class="k-id"><b>${esc(p.name)}</b><span class="muted">${esc(p.title)}</span>${p.role ? `<small class="muted">${esc(p.role)}</small>` : ''}${p.office ? `<small class="k-office">Ofis: ${esc(p.office)}</small>` : ''}</span></summary>
    <div class="k-body">${
      block('Eğitim', p.education.length ? `<ul>${p.education.map(e => `<li><b>${esc(e.degree)}</b>${e.year ? ` <span class="muted">${esc(e.year)}</span>` : ''}<br>${esc([e.school, e.field].filter(Boolean).join(' · '))}</li>`).join('')}</ul>` : '')}${
      block('Araştırma alanları', p.research.length ? `<ul>${p.research.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '')}${
      block('İş deneyimi', p.experience.length ? `<ul>${p.experience.map(e => `<li><b>${esc(e.place)}</b>${e.role ? `<br>${esc(e.role)}` : ''}</li>`).join('')}</ul>` : '')}${
      block('İletişim', p.email || p.office || p.phone ? `<ul>${p.office ? `<li>Ofis: ${esc(p.office)}</li>` : ''}${p.phone ? `<li>Telefon (dahili): ${esc(p.phone)}</li>` : ''}${p.email ? `<li><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></li>` : ''}</ul>` : '')}${
      block('Bağlantı', p.links.length ? `<ul>${p.links.map(l => `<li>${l.href ? `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.text)}</a>` : esc(l.text)}</li>`).join('')}</ul>` : '')}
    </div></details>`;
  return `<p class="k-back"><a href="#/ekstra/kadro">← Bütün bölümler</a></p>` + header(unit?.name || 'Akademik Kadro', `${d.people.length} kişi`) + kadroSearch() +
    (d.people.map(person).join('') || '<div class="card msg">Bu bölümün kadro listesi boş.</div>');
}
function kadroHits() {
  const q = trFold(kadroQ.trim());
  if (!q) return '';
  if (!kadroIndex || kadroIndex === 'yükleniyor') {
    if (!kadroIndex) {
      kadroIndex = 'yükleniyor';
      api('etu-kadro').then(k => { kadroIndex = k; }, () => { kadroIndex = { people: [] }; })
        .finally(() => { const h = document.getElementById('kadro-hits'); if (h) h.innerHTML = kadroHits(); });
    }
    return '<p class="muted small">Kadro listesi yükleniyor…</p>';
  }
  const hits = kadroBirlestir(kadroIndex.people.filter(p => trFold(p.name).includes(q)));
  if (!hits.length) return '<p class="muted">Bu adla kimse bulunamadı.</p>';
  return `<div class="ac-rows">${hits.slice(0, 30).map(p => `<div class="ac-row"><span><b>${esc(p.name)}</b> <span class="muted">${esc([p.title, p.unit, p.office && `Ofis ${p.office}`].filter(Boolean).join(' · '))}</span></span>
    <a class="btn" href="${esc(kadroHref(p))}">${icon('user')}Profil</a></div>`).join('')}</div>`;
}

// ---------- Ekstra: Rezervasyon (kütüphane grup çalışma odaları, müzik stüdyosu) ----------
// Boş ve dolu saatler okulun rezervasyon sisteminden alınır. Rezervasyonda öğrenci numarası, şifre (kayıtlı Ortam şifresi varsa alan
// dolu görünür; şifrenin kendisi arayüze gelmez, sunucuda kullanılır) ve katılımcıların numaraları gönderilir. Okulun sistemi güvenlik kodu isterse kod
// görseli gösterilir, kodu kullanıcı yazar. Önizlemeden sonra kesinleştirme iki tıklama ister.
const rez = { kind: 'kutuphane', date: null, slot: null, people: null, no: null, step: '', armed: false };
const isoDay = t => new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const stored = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
async function studentNo() {
  if (rez.no != null) return rez.no;
  rez.no = stored('rez-no', '');
  if (!rez.no) try { rez.no = (await api('bilgilerim')).info.find(([k]) => /numara|öğrenci no/i.test(k))?.[1]?.replace(/\D/g, '') || ''; } catch {}
  return rez.no;
}
async function viewRezervasyon() {
  const today = isoDay(Date.now());
  if (!rez.date || rez.date < today) rez.date = today;
  const d = await api(`rezervasyon?kind=${encodeURIComponent(rez.kind)}&date=${rez.date}`);
  rez.people ??= stored('rez-katilimci', ['']);
  const no = await studentNo();
  if (!d.rows.some(x => x.cells.some(c => c?.slot === rez.slot && c.free))) rez.slot = null;
  const days = [];
  for (let t = Date.parse(today + 'T12:00'); isoDay(t) <= d.maxDate && days.length < 31; t += 86_400_000) days.push(isoDay(t));
  const dayLabel = x => new Date(x + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' });
  const cell = c => (!c ? '<td></td>' : c.free
    ? `<td><button type="button" class="rz-slot${c.slot === rez.slot ? ' on' : ''}" data-rez-slot="${esc(c.slot)}" aria-pressed="${c.slot === rez.slot}">Boş</button></td>`
    : '<td><span class="rz-busy">Dolu</span></td>');
  const max = d.maxPeople || 8;
  return header('Rezervasyon', 'Kütüphane çalışma odaları ve müzik stüdyosu') +
    `<div class="tabs">${Object.entries(d.kinds).map(([k, label]) => `<button type="button" data-rez-kind="${k}" class="${k === rez.kind ? 'on' : ''}">${esc(label)}</button>`).join('')}</div>
    <div class="rz-days">${days.map(x => `<button type="button" data-rez-date="${x}" class="${x === rez.date ? 'on' : ''}">${esc(dayLabel(x))}</button>`).join('')}</div>
    <div class="rz-wrap"><div class="card rz-grid"><table><thead><tr><th>Saat</th>${d.rooms.map(r => `<th>${esc(r)}</th>`).join('')}</tr></thead>
      <tbody>${d.rows.map(row => `<tr><th>${esc(row.time)}</th>${row.cells.map(cell).join('')}</tr>`).join('')}</tbody></table>
      ${d.notes.map(n => `<p class="muted small">${esc(n)}</p>`).join('')}</div>
    <form class="card rz-form" id="rez-form" autocomplete="off">
      <b>Rezervasyon bilgileri</b>
      <label>Öğrenci numaran<input name="no" inputmode="numeric" value="${esc(no)}" placeholder="ör. 211101001"></label>
      <label>Şifre (Ortam şifren)<input name="pw" type="password" autocomplete="off"${d.savedPassword ? ` value="${REZ_KAYITLI}" data-rez-saved` : ' placeholder="Ortam şifren"'}></label>
      <div class="rz-people"><span>Katılımcıların öğrenci numaraları <span class="muted small">(en çok ${max})</span></span>
        ${rez.people.map((p, i) => `<div class="rz-person"><input data-rez-person="${i}" inputmode="numeric" value="${esc(p)}" placeholder="Öğrenci no">
          ${rez.people.length > 1 ? `<button type="button" class="x" data-rez-del="${i}" aria-label="Katılımcıyı kaldır">×</button>` : ''}</div>`).join('')}
        ${rez.people.length < max ? '<button type="button" class="btn ghost" data-rez-add>+ Katılımcı ekle</button>' : ''}</div>
      <div id="rez-step">${rez.step}</div>
      <button type="button" class="btn primary" data-rez-go${rez.slot ? '' : ' disabled'}>${rez.slot ? 'Rezerve et' : 'Önce boş bir saat seç'}</button>
      <p class="muted small" style="margin:0"><a href="https://www.etu.edu.tr/tr/rezervasyon/takip" target="_blank" rel="noopener">Rezervasyon takibi</a> ·
        <a href="${esc(d.url)}" target="_blank" rel="noopener">Okulun sayfası</a></p></form></div>` +
    (d.rules.length ? `<details class="card rz-rules" data-keep="rz-rules"><summary>${esc(d.rulesTitle || 'Kurallar')}</summary><ul>${d.rules.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '');
}
const REZ_KAYITLI = '\u2022'.repeat(10);   // kayıtlı şifre varsa alandaki yer tutucu değer (şifrenin kendisi değil)
const rezStep = html => { rez.step = html; const el = document.getElementById('rez-step'); if (el) el.innerHTML = html; };
const rezLines = list => `<div class="rz-lines">${list.map(x => (typeof x === 'string' ? { t: x } : x)).map(x => (x.h ? `<b class="rz-h">${esc(x.h)}</b>`
  : x.k != null ? `<div class="rz-kv"><span>${esc(x.k)}</span><b>${esc(x.v)}</b></div>` : `<p>${esc(x.t)}</p>`)).join('')}</div>`;
async function rezCaptcha(message) {
  rezStep(`<div class="rz-step"><p class="small">${esc(message || 'Okulun sistemi güvenlik kodu istiyor.')}</p>
    <div class="rz-code"><img id="rez-kod" alt="Güvenlik kodu" title="Yenilemek için dokun" data-rez-kod><input name="code" placeholder="Görseldeki kod" autocomplete="off"></div></div>`);
  const r = await fetch('/api/file/rez-kod?r=' + Date.now()).catch(() => null);
  const img = document.getElementById('rez-kod');
  if (r?.ok && img) img.src = URL.createObjectURL(await r.blob());
}
async function rezGo(btn) {
  const f = document.getElementById('rez-form');
  const people = [...f.querySelectorAll('[data-rez-person]')].map(i => i.value.trim());
  rez.no = f.no.value.trim();
  store('rez-no', rez.no);
  store('rez-katilimci', people);
  rez.people = people.length ? people : [''];
  btn.disabled = true;
  btn.classList.add('busy');
  btn.textContent = 'Okulun sistemi denetliyor…';
  const r = await post('/api/rezervasyon/check', { kind: rez.kind, date: rez.date, slot: rez.slot, studentNo: rez.no, password: f.pw.value === REZ_KAYITLI ? '' : f.pw.value,
    people: people.filter(Boolean), code: f.code?.value || '' }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : { error: 'Uygulamaya ulaşılamadı' };
  btn.disabled = false;
  btn.classList.remove('busy');
  btn.textContent = 'Rezerve et';
  if (!r?.ok) return rezStep(`<p class="rz-step bad">${esc(j.error || 'Rezervasyon yapılamadı')}</p>`);
  if (j.stage === 'captcha') { btn.textContent = 'Kodla gönder'; return rezCaptcha(j.message); }
  if (j.stage === 'error') return rezStep(`<p class="rz-step bad">${esc(j.message)}</p>`);
  rezStep(`<div class="rz-step"><b>Önizleme</b>${rezLines(j.lines)}${j.canConfirm
    ? '<button type="button" class="btn primary" data-rez-confirm>Onayla ve rezerve et</button>'
    : '<p class="small">Okulun sayfasında onay adımı bulunamadı; rezervasyonun durumunu takip sayfasından kontrol et.</p>'}</div>`);
}
async function rezConfirm(btn) {
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.textContent = 'Okula gönderilecek. Onaylıyor musun?';
    btn.classList.add('armed');
    return;
  }
  btn.disabled = true;
  const r = await post('/api/rezervasyon/confirm', {}).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  rezStep(`<div class="rz-step"><b>${r?.ok && j.ok ? 'Okulun yanıtı' : 'Rezervasyon tamamlanamadı'}</b>${rezLines(j.lines || [j.error || 'Bilinmeyen hata'])}</div>`);
  rez.slot = null;
  setTimeout(() => render(true), 1500);
}
// Kayıtlı şifrenin yer tutucusu: alana girilince tamamı seçilir, yazılan yeni şifre onun yerine geçer
$view.addEventListener('focusin', e => { if (e.target.matches('[data-rez-saved]') && e.target.value === REZ_KAYITLI) e.target.select(); });
$view.addEventListener('click', e => {
  const k = e.target.closest('[data-rez-kind]');
  if (k) { rez.kind = k.dataset.rezKind; rez.slot = null; rez.step = ''; return render(); }
  const d = e.target.closest('[data-rez-date]');
  if (d) { rez.date = d.dataset.rezDate; rez.slot = null; rez.step = ''; return render(); }
  const s = e.target.closest('[data-rez-slot]');
  if (s) {
    rez.slot = rez.slot === s.dataset.rezSlot ? null : s.dataset.rezSlot;
    rez.step = '';
    document.querySelectorAll('[data-rez-slot]').forEach(b => { b.classList.toggle('on', b.dataset.rezSlot === rez.slot); b.setAttribute('aria-pressed', String(b.dataset.rezSlot === rez.slot)); });
    const go = document.querySelector('[data-rez-go]');
    if (go) { go.disabled = !rez.slot; go.textContent = rez.slot ? 'Rezerve et' : 'Önce boş bir saat seç'; }
    return rezStep('');
  }
  const f = document.getElementById('rez-form');
  if (f && e.target.closest('[data-rez-add], [data-rez-del]')) {
    rez.people = [...f.querySelectorAll('[data-rez-person]')].map(i => i.value);
    const del = e.target.closest('[data-rez-del]');
    if (del) rez.people.splice(+del.dataset.rezDel, 1); else rez.people.push('');
    return render(true);
  }
  if (e.target.closest('[data-rez-kod]')) return rezCaptcha();
  const go = e.target.closest('[data-rez-go]');
  if (go) return rezGo(go);
  const c = e.target.closest('[data-rez-confirm]');
  if (c) return rezConfirm(c);
});

const YABANCI_DILLER = 'https://www.etu.edu.tr/tr/bolum/yabanci-diller-bolumu';
async function viewYabanciDiller() {
  return header('Yabancı Diller', 'TOBB ETÜ Yabancı Diller Bölümü') +
    `<div class="card"><p style="margin-top:0">Hazırlık programı, ikinci yabancı dil dersleri ve duyurular okulun Yabancı Diller sitesinde.</p>
      <a class="btn primary" href="${YABANCI_DILLER}" target="_blank" rel="noopener">${icon('external')}Yabancı Diller sitesini aç</a></div>`;
}

$view.addEventListener('click', e => {
  const t = e.target.closest('[data-takvim]');
  if (t) { takvimTab = Number(t.dataset.takvim); render(); }
});
$view.addEventListener('input', e => {
  if (e.target.matches('[data-kadro-q]')) { kadroQ = e.target.value; const h = document.getElementById('kadro-hits'); if (h) h.innerHTML = kadroHits(); }
});
// ---------- Açılan Dersler sonu ----------

// ---------- Uzak (ana menü) ----------
// #/uzak → dersler ve yaklaşan etkinlikler (tek istek); #/uzak/<ders>[/<etkinlik>] → dersin içeriği (Derslerim'deki Uzak sekmesiyle aynı).
// Ders geçmiş dönemden mi? Moodle'daki bitiş tarihi derslerin son günüdür; dönem finaller ve bütünlemeler de bitince, yani sonraki
// dönemin dersleri başlayınca biter (Güz 11 Ocak, Bahar 10 Mayıs, Yaz 14 Eylül). Kategoriden mevsim, bitişten yıl alınır.
const UZAK_SON = { Güz: [0, 11], Bahar: [4, 10], Yaz: [8, 14] };
function uzakBitti(c, now = Date.now()) {
  if (!c.end || c.end >= now) return false;
  const m = UZAK_SON[/Güz|Bahar|Yaz/.exec(c.category)?.[0]];
  if (!m) return true;
  const y = new Date(c.end).getUTCFullYear(), son = [y - 1, y, y + 1].map(z => Date.UTC(z, ...m)).sort((a, b) => Math.abs(a - c.end) - Math.abs(b - c.end))[0];
  return now >= son;
}
// Uzak'ın ders adı "[BİL 214.1] Sistem Programlama" biçimindedir: köşeli ayraçsız gösterilir
const uzakAd = s => String(s ?? '').replace(/^\s*\[([^\]]+)\]\s*/, '$1 ');
async function viewUzak(r, ctx) {
  const u = await api('uzak');
  if (r.param) {
    const [id, item] = r.param.split('/');
    const c = u.courses.find(x => String(x.id) === id) ?? { id, name: 'Ders' };
    if (item) ctx.after = () => setTimeout(() => focusCourseItem('uzak', {}, item), 0);
    return '<p><a href="#/uzak">← Bütün dersler</a></p>' + header(uzakAd(c.name), c.category || '') + await courseUzak({ uzak: { id: c.id } });
  }
  const now = Date.now(), old = u.courses.filter(c => uzakBitti(c, now)), act = u.courses.filter(c => !old.includes(c));
  const row = c => `<a class="card course-row" href="#/uzak/${esc(c.id)}"><span><b>${esc(uzakAd(c.name))}</b> <span class="muted small">${esc(c.category)}</span></span>
    <span class="badges">${icon('chevron-right', 'go')}</span></a>`;
  const ev = (u.events ?? []).slice(0, 8).map(x => {
    const cm = /\/mod\//.test(x.url || '') && x.url.match(/[?&]id=(\d+)/)?.[1];
    return `<div class="mi"><a class="mi-main uz-ev" href="#/uzak/${esc(x.courseId)}${cm ? '/' + cm : ''}">${icon(MOD_ICON[x.module] || 'clock')}<span><b>${esc(x.name)}</b> <span class="muted small">${esc(uzakAd(x.course))}</span></span>
      <span class="pill ${x.overdue ? 'due-now' : 'due-soon'}">${x.overdue ? 'gecikti · ' : ''}${whenTR(x.time)}</span></a></div>`;
  }).join('');
  return header('Uzak', `${act.length} ders`) + (ev ? `<h2>Yaklaşanlar</h2><div class="card mitems">${ev}</div><h2>Dersler</h2>` : '') +
    `<div class="list">${act.map(row).join('') || '<div class="card msg">Bu dönem Uzak\'ta ders yok.</div>'}</div>` +
    (old.length ? `<details class="pz-old" data-keep="uz-old"><summary><span class="chev">›</span>Geçmiş dönemler <span class="muted">(${old.length})</span></summary><div class="list">${old.map(row).join('')}</div></details>` : '');
}
// ---------- Uzak (ana menü) sonu ----------

// ---------- Ders Bilgisi ----------
// Ekstra > Ders Bilgisi: #/arsiv/ders → arama, #/arsiv/ders/ara/<söz>, #/arsiv/ders/<KOD> → dersin sayfası, #/arsiv/ders/gonder[/<KOD>] →
// ders verisi gönderme. Veri uygulamayla gelir (/api/ders, /api/ders-ara); okula istek gitmez.
const dersHref = k => '#/arsiv/ders/' + encodeURIComponent(String(k).replace(/\.\d+$/, '').replace(/\s/g, ''));
// Tablolardaki ders kodu, ders bilgisine bağlantı olarak (seçmeli yer tutucuları düz yazılır)
const dersKod = k => (MUF_REAL.test(String(k ?? '').trim()) ? `<a class="db-kod" href="${dersHref(k.trim())}" title="Ders bilgisi"><b>${esc(k)}</b></a>` : `<b>${esc(k)}</b>`);
const dbKredi = x => [x.kredi != null && `${x.kredi} kredi`, x.akts != null && `${x.akts} AKTS`].filter(Boolean);
const DB_DURUM = { b: ['Beklenir', 'ok'], o: ['Olabilir', 'info'], x: ['Beklenmez', 'gray'], '?': ['Bilgi yok', 'gray'] };
const DB_MEVSIM = { G: 'Güz', B: 'Bahar', Y: 'Yaz' };
const DB_TIP = { ASD: 'Alan seçmelisi', BSD: 'Bölüm seçmelisi', FSD: 'Fakülte seçmelisi', ÜSD: 'Üniversite seçmelisi', 'BİLİM SD': 'Bilim seçmelisi', SSD: 'Serbest seçmeli' };
const DB_HARF = ['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FF'];
const dbOrt = o => (typeof o === 'number' ? o.toFixed(2).replace('.', ',') : o);

let dbQ = '', dbSeq = 0, dbTimer = null;
function viewDers(r, ctx) {
  const p = r.param ?? '';
  if (/^gonder(\/|$)/.test(p)) return viewDersGonder(p.slice(7));
  if (p && !p.startsWith('ara/')) return viewDersSayfa(p);
  dbQ = p.slice(4);
  ctx.after = () => dbAra(dbQ);
  return header('Ders Bilgisi', 'Bütün bölümlerin dersleri: içerik, önkoşul, açıldığı dönemler, hocalar') +
    `<label class="ara-kutu buyuk">${icon('search')}<input id="db-q" type="search" placeholder="Ders kodu ya da adı (ör. BİL 211)" aria-label="Ders ara" value="${esc(dbQ)}" autocomplete="off" enterkeyhint="search"></label>
    <div id="db-out" aria-live="polite"></div>
    <div class="card db-katki"><div><b>Okulumuzun ders bilgisini birlikte geliştirelim</b><p class="muted small">Bildiğin hocayı, not ortalamasını ya da zorluğu gönder; denetlenip herkese açılır, adın yazılmaz.</p></div>
      <a class="btn" href="#/arsiv/ders/gonder">${icon('send')}Bilgi gönder</a></div>`;
}
const dbSatir = x => `<a class="db-r" href="${dersHref(x.kod)}"><span><b>${esc(x.kod)}</b> ${esc(x.ad)}</span><span class="muted small">${[x.lisansustu && 'lisansüstü', x.kredi != null && `${esc(x.kredi)} kredi`, x.acik && 'bu dönem açık'].filter(Boolean).join(' · ')}</span></a>`;
function dbAra(q) {
  const my = ++dbSeq, s = q.trim();
  clearTimeout(dbTimer);
  dbTimer = setTimeout(async () => {
    const j = await api('ders-ara?q=' + encodeURIComponent(s)).catch(e => ({ hata: e.message })), box = document.getElementById('db-out');
    if (my !== dbSeq || !box) return;
    const l = j.sonuc ?? [];
    box.innerHTML = j.hata ? `<div class="card msg err">${esc(j.hata)}</div>`
      : l.length ? `<div class="card db-l">${l.map(dbSatir).join('')}</div>${l.length >= 40 ? '<p class="muted small">İlk 40 ders gösteriliyor; aramayı daralt.</p>' : ''}`
      : s.length >= 2 ? `<div class="card msg">“${esc(s)}” için ders bulunamadı.</div>`
      : j.benim?.length ? `<h2>Derslerin</h2><div class="card db-l">${j.benim.map(dbSatir).join('')}</div>` : '';
  }, s ? 120 : 0);
}
$view.addEventListener('input', e => {
  if (e.target.id !== 'db-q') return;
  dbQ = e.target.value;
  history.replaceState(history.state, '', '#/arsiv/ders' + (dbQ.trim() ? '/ara/' + encodeURIComponent(dbQ.trim()) : ''));     // geri dönünce aynı sonuçlar
  lastPage = prevHash = location.hash;
  dbAra(dbQ);
});
// Yukarı ve aşağı oklar sonuçlar arasında, Enter ilk sonuca (kutudayken); gönderme formunun önerilerinde de aynı
$view.addEventListener('keydown', e => {
  const kutu = e.target.matches?.('#db-q, [data-dg-kod]') ? e.target : null, liste = kutu ? (kutu.id === 'db-q' ? document.getElementById('db-out') : kutu.closest('.dg-f').querySelector('.dg-on')) : e.target.closest?.('#db-out, .dg-on');
  if (!liste || !['Enter', 'ArrowDown', 'ArrowUp', 'Escape'].includes(e.key)) return;
  const l = [...liste.querySelectorAll('.db-r')], i = l.indexOf(document.activeElement);
  if (e.key === 'Escape') { if (liste.matches('.dg-on')) liste.innerHTML = ''; return; }
  if (e.key === 'Enter') { if (kutu?.id === 'db-q' && l.length) { e.preventDefault(); l[0].click(); } return; }
  if (!l.length) return;
  e.preventDefault();
  if (e.key === 'ArrowDown') l[Math.min(i + 1, l.length - 1)].focus();
  else if (i > 0) l[i - 1].focus();
  else (liste.matches('.dg-on') ? liste.closest('.dg-f').querySelector('[data-dg-kod]') : document.getElementById('db-q'))?.focus();
});

// Not dağılımı: sekiz ince çubuk, üstünde öğrenci sayısı
function dbDagilim(d) {
  const en = Math.max(...d, 1);
  return `<div class="db-h" role="img" aria-label="Not dağılımı: ${d.map((n, i) => `${DB_HARF[i]} ${n}`).join(', ')}">${d.map((n, i) =>
    `<span title="${DB_HARF[i]}: ${n} öğrenci"><small>${n}</small><i style="height:${n ? Math.max(3, Math.round(n / en * 34)) : 1}px"></i><small class="muted">${DB_HARF[i]}</small></span>`).join('')}</div>`;
}
const DB_SISTEM = { K: 'Katalog', D: 'Düzenlenmiş katalog', C: 'Çan' }, dbSayi = n => String(n).replace('.', ','), dbAralik = l => [...new Set(l)].map(dbSayi).join('–');
// Tek kişinin elle yazdığı bilgi: ikinci kişi aynısını gönderince işareti kalkar (scripts/katki.mjs)
const DB_ALAN = { ort: 'ortalama', d: 'not dağılımı', n: 'öğrenci sayısı', s: 'şube sayısı', K: 'harf sistemi', a: 'AA sınırı' };
const dbKesin = y => (y?.length ? `<span class="muted small" title="Henüz ikinci bir kişi aynısını bildirmedi">Doğrulanmadı: ${y.map(k => (k.startsWith('h:') ? esc(k.slice(2)) : DB_ALAN[k] ?? '')).filter(Boolean).join(', ')}</span>` : '');
// Harf sınırları hocaya göre değişir, onlar için ayrı tutulur; öğrencilerin bildirdiğidir, kesin değildir
const dbHarf = t => (!t.K && !t.a ? '' : `<p class="db-s small">${[t.K && `<b>${DB_SISTEM[t.K]}</b>`, t.a && `AA sınırı yaklaşık ${dbAralik(t.a)}`, dbKesin(t.y)].filter(Boolean).map(x => `<span>${x}</span>`).join('')}</p>`);
function dbSinirlar(donemler) {
  const m = new Map();
  for (const t of donemler) for (const [h, s] of Object.entries(t.S ?? {})) if (s.K || s.a) m.set(h, [...(m.get(h) ?? []), [t.ad, s]]);
  return !m.size ? '' : `<h2>Hocaya göre harf sınırları</h2><div class="card db-sinir">${[...m].map(([h, l]) => `<h3>${esc(h)}</h3><ul class="db-t">${l.map(([ad, s]) => `<li><b>${esc(ad)}</b>${dbHarf(s)}</li>`).join('')}</ul>`).join('')}</div>
    <p class="muted small">Öğrencilerin bildirdiği puanlardır, kesin değildir; hoca her dönem değiştirebilir.</p>`;
}
// Öğrencilerin zorluk oyları: z = [oy sayısı, ortalama 1-5]
const dbZorluk = z => `${DG_ZORLUK[Math.round(z[1]) - 1]} (${z[0]} oy)`;
const dbZorlukTum = l => { const z = l.map(t => t.z).filter(Boolean), n = z.reduce((a, x) => a + x[0], 0); return n ? [n, z.reduce((a, x) => a + x[0] * x[1], 0) / n] : null; };
const dbAsilY = (d, t) => (d.asilY?.includes(t) ? ' <span class="muted small">(doğrulanmadı)</span>' : '');
const dbDonem = t => `<li><div class="db-d"><b>${esc(t.ad)}</b>${t.hocalar.length ? `<span class="db-hoca">${esc(t.hocalar.join(', '))}</span>` : ''}${t.ort ? `<span class="pill gray" title="Geçme ortalaması">Ort. ${esc(dbOrt(t.ort))}</span>` : ''}${t.n ? `<span class="muted small">${t.n[0] === t.n[1] ? t.n[0] : t.n.join('–')} öğrenci</span>` : ''}${t.s ? `<span class="muted small">${t.s} şube</span>` : ''}${t.z ? `<span class="muted small">Zorluk: ${dbZorluk(t.z)}</span>` : ''}${dbKesin(t.y)}</div>${t.d ? dbDagilim(t.d) : ''}</li>`;
// Dönem aynı olan bölümler bir satırda; dönemi farklı olan bölüm ayrı satırda ve üstünde uyarı durur
function dbMufredat(d) {
  const z = new Map(), s = new Map(), ekle = (m, k, v) => m.set(k, [...new Set([...(m.get(k) ?? []), v])]);
  const sira = x => (x.eski ? 100 : 0) + x.yil * 4 + 'GBYN'.indexOf(x.mevsim), ad = x => `${x.yil}. ${x.mevsim === 'N' ? 'sınıf' : `yıl ${DB_MEVSIM[x.mevsim]}`}${x.eski ? ' (eski müfredat)' : ''}`;
  for (const x of [...d.zorunlu].sort((a, b) => sira(a) - sira(b))) ekle(z, ad(x), x.bolum);
  for (const x of d.secmeli) ekle(s, (DB_TIP[x.tip] ?? 'Seçmeli') + (x.ad ? ` · ${x.ad}` : ''), x.bolum);
  if (!z.size && !s.size) return '';
  const satir = ([k, l]) => `<div><dt>${esc(k)}</dt><dd>${l.map(b => `<span class="db-b">${esc(b)}</span>`).join('')}</dd></div>`;
  const farkli = new Set(d.zorunlu.filter(x => !x.eski).map(ad)).size > 1;
  return `<h2>Müfredattaki yeri</h2><div class="card">${z.size ? `<p class="db-g">Zorunlu${farkli ? ' <span class="pill warn">Bölüme göre dönemi değişir</span>' : ''}</p><dl class="db-kv">${[...z].map(satir).join('')}</dl>` : ''}${s.size ? `<p class="db-g">Seçmeli</p><dl class="db-kv">${[...s].map(satir).join('')}</dl>` : ''}</div>`;
}
async function viewDersSayfa(kod) {
  const geri = '<p><a href="#/arsiv/ders">← Ders Bilgisi</a></p>';
  const r = await fetch('/api/ders?kod=' + encodeURIComponent(kod));
  const d = await r.json().catch(() => ({}));
  if (r.status === 423) showLock();
  const gonder = `#/arsiv/ders/gonder/${encodeURIComponent(d.kod ?? kod)}`;
  if (r.status === 404) return geri + header(kod) + `<div class="card msg">Bu kodla ders bulunamadı. Kodu kontrol et ya da dersi biliyorsan bilgisini gönder.<br><a class="btn" href="${gonder}">${icon('send')}Bilgi gönder</a></div>`;
  if (!r.ok) throw new Error(d.error || 'Hata');
  const kodlar = s => esc(s).replace(/[A-ZÇĞİÖŞÜ]{2,4} ?\d{3}[A-Z]?/gu, k => `<a href="${dersHref(k)}">${k}</a>`);
  const donemler = d.donemler ?? [], ilk = donemler.slice(0, 8), kalan = donemler.slice(8);
  const say = new Map();
  for (const t of donemler) for (const h of t.hocalar) say.set(h, (say.get(h) ?? 0) + 1);
  const sik = [...say].filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const zor = dbZorlukTum(donemler);
  const satir = [d.bolumler?.length && ['Bölüm', esc(d.bolumler.join(', '))], d.onkosul && ['Önkoşul', kodlar(d.onkosul)], d.lab && ['Laboratuvar', `<a href="${dersHref(d.lab)}">${esc(d.lab)}</a> <span class="muted">(${esc(d.labKredi)} kredi, birlikte alınır)</span>`],
    d.ana && ['Ders', `<a href="${dersHref(d.ana)}">${esc(d.ana)}</a> <span class="muted">(bu, laboratuvarı)</span>`], d.asil?.A.length && ['Asıl dönemi', d.asil.A.join(', ') + dbAsilY(d, 'A')], d.asil?.T.length && ['Tekrar dönemi', d.asil.T.join(', ') + dbAsilY(d, 'T')], zor && ['Zorluk', dbZorluk(zor)], sik.length && ['Sık veren', sik.map(([h, n]) => `${esc(h)} <span class="muted">(${n} dönem)</span>`).join(', ')]].filter(Boolean);
  return geri + header(`${d.kod}${d.ad ? ' · ' + d.ad : ''}`) +
    `<div class="db-ust">${d.lisansustu ? '<span class="pill info">Lisansüstü</span>' : ''}${dbKredi(d).map(x => `<span class="pill">${esc(x)}</span>`).join('')}${d.program.acik ? `<a class="pill ok" href="#/ekstra/acilan/ara/${encodeURIComponent(d.kod)}">Bu dönem açık ›</a>` : ''}
      ${d.arsiv ? `<a class="btn" href="#/arsiv/topluluk/${esc(d.arsiv.id)}">${icon('archive')}Topluluk Arşivi'nde aç</a>` : ''}<a class="btn" href="${gonder}">${icon('send')}Bilgi gönder</a></div>` +
    (satir.length || d.icerik ? `<div class="card">${satir.length ? `<dl class="db-kv">${satir.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}${d.icerik ? `<p class="db-i">${esc(d.icerik)}</p>` : ''}</div>` : '') +
    `<h2>Açıldığı dönemler</h2><div class="card db-bek"><p class="db-g">Açılma beklentisi</p><dl class="db-kv">${Object.entries(DB_MEVSIM).map(([m, ad]) => { const x = d.durum[m], [l, c] = DB_DURUM[x.s]; return `<div><dt>${ad}</dt><dd><span class="pill ${c}">${l}</span>${x.s === '?' ? '' : ` <span class="muted small">${esc(x.neden)}</span>`}</dd></div>`; }).join('')}</dl></div>
    ${donemler.length ? `<div class="card"><ul class="db-t">${ilk.map(dbDonem).join('')}</ul>${kalan.length ? `<details data-keep="db-eski"><summary>Daha eski ${kalan.length} dönem</summary><ul class="db-t">${kalan.map(dbDonem).join('')}</ul></details>` : ''}</div>
      <p class="muted small">Listede olmayan dönem, ders o dönem açılmadı demek değildir. Hocası yazmıyorsa bilinmiyordur.</p>` : `<div class="card msg">Bu dersin açıldığı dönemler henüz bilinmiyor.</div>`}` +
    dbSinirlar(donemler) + dbMufredat(d) +
    `<p class="muted small db-not">Bilgiler okulun sitesindeki müfredat ve bölüm çizelgelerinden, dönem ders programından, Ders Arşivi'nden${hasAccount ? ' ve Ortam\'da açtığın ders sayfalarından' : ''} derlendi; kesin değildir, bölüm değiştirebilir. Veri tarihi: ${fmtDay(d.guncel)}.${d.kaynak ? ` Çizelge: ${/^https:/.test(d.kaynak.adres) ? `<a href="${esc(d.kaynak.adres)}" target="_blank" rel="noopener">${esc(d.kaynak.ad)}</a>` : esc(d.kaynak.ad)} (${esc(d.kaynak.tarih)}).` : ''}</p>`;
}

// ---------- Ders Bilgisi > Bilgi gönder ----------
// Satırlar: { kod, yil, m: G/B/Y, h: hocalar (virgüllü), ort, d: [8 sayı], n: öğrenci ("40-60"), s: şube, A/T: asıl/tekrar dönemi, K: harf sistemi, a: AA sınırı,
// p/hf: puanı ve harfi, z: zorluk (1-5), not, o: Ortam'dan }. Seçim kutularında '' boş, '?' "Bilmiyorum"dur; ikisi de gönderilmez.
// Gönder düğmeleri metni sunucuya hazırlatıp okul postasından geliştiriciye yollar (POST /api/ders-katki). Yazılanlar uygulama kapanana kadar kalır.
let dgNo = 0;                                                                // no: alan kimlikleri için, sıra değişse de aynı kalır
const dgBos = (kod = '') => ({ no: ++dgNo, kod, yil: '', m: '', h: '', ort: '', d: Array(8).fill(''), n: '', s: '', A: '', T: '', K: '', a: '', p: '', hf: '', z: '', not: '' });
let dg = { satirlar: [], acik: 0, giden: [], geri: '', doluyor: false, grupAcik: new Set() };     // geri: hangi dersin sayfasından gelindi
const DG_ZORLUK = ['Kolay', 'Biraz kolay', 'Orta', 'Zor', 'Çok zor'];
const dgV = v => (v === '?' ? '' : String(v ?? '').trim());
const dgDolu = s => ['yil', 'm', 'h', 'ort', 'not', 'n', 's', 'A', 'T', 'K', 'a', 'p', 'hf', 'z'].some(k => dgV(s[k])) || s.d.some(Boolean);
const dgEkstra = s => dgV(s.K) || dgV(s.a) || dgV(s.p);                       // hocasız gönderilemeyenler (puansız harf gönderilmez)
const dgHocaEksik = s => { const n = s.h.split(/[,;]/).filter(h => h.trim()).length; return dgEkstra(s) && n !== 1 ? `Harf sistemi, AA sınırı ya da puan için dersi aldığın ${n ? 'tek ' : ''}hocayı yaz.` : ''; };
const dgVeri = s => ({ kod: s.kod.trim(), donem: s.yil && s.m ? s.yil + s.m : '', h: s.h, ort: s.ort, d: s.d, n: s.n, s: s.s, A: dgV(s.A), T: dgV(s.T), K: dgV(s.K), a: s.a, p: s.p, hf: dgV(s.p) ? s.hf : '', z: dgV(s.z), not: s.not });
// Gönderenin kodu: ders başına rastgele, bu cihazda kalır. Aynı kişinin bildirdiği bir kez sayılır ama kod kişiye ya da öteki derslerine bağlanamaz.
function dgOy(kod) {
  const l = stored('dg-oy', {}), k = courseKey(kod) ?? kod;
  if (!l[k]) { l[k] = [...crypto.getRandomValues(new Uint8Array(8))].map(b => 'abcdefghijklmnopqrstuvwxyz012345'[b % 32]).join(''); store('dg-oy', l); }
  return l[k];
}
const dgGovde = (l, onizle) => ({ onizle, satirlar: l.map(s => ({ ...dgVeri(s), o: !!s.o, oy: dgOy(s.kod) })) });
// Gönderilenlerin izi (ders ve dönem, içerik): aynı içerik ikinci kez gönderilmez, forma yeniden doldurulmaz
const dgHash = t => { let h = 5381; for (const c of t) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
const dgAd = s => dgHash((courseKey(s.kod) ?? s.kod) + s.yil + s.m), dgIz = s => dgAd(s) + '.' + dgHash(JSON.stringify({ ...dgVeri(s), kod: courseKey(s.kod) }));
const dgGonderildi = s => stored('dg-giden', []).includes(dgIz(s));
const dgGidecek = () => { const l = dg.satirlar.filter(dgDolu); return l.length ? l : dg.satirlar.filter(s => s.kod.trim()); };
const dgHepsiAd = () => { const n = dg.satirlar.filter(dgDolu).length; return `${icon('send')}Hepsini gönder${n ? ` (${n})` : ''}`; };
function viewDersGonder(kod) {
  dg.geri = kod;
  if (kod && !(history.state?.dg && dg.satirlar.length)) {               // sayfa yenilenince ya da geri gelinince ikinci blok açılmaz
    const i = dg.satirlar.findIndex(s => !dgDolu(s));                    // ders sayfasından gelindi: boş satır o dersle açılır
    if (i >= 0) dg.satirlar[i].kod = kod; else dg.satirlar.push(dgBos(kod));
    dg.acik = i >= 0 ? i : dg.satirlar.length - 1;
    history.replaceState({ ...history.state, dg: 1 }, '');
  } else if (!dg.satirlar.length) Object.assign(dg, { satirlar: [dgBos()], acik: 0 });
  return `<p><a href="${kod ? dersHref(kod) : '#/arsiv/ders'}">← ${kod ? esc(kod) : 'Ders Bilgisi'}</a></p>` + header('Bilgi gönder') +
    `<div class="card dg-ust"><p><b>Okulumuzun ders bilgisini birlikte geliştirelim.</b> Bildiğin hoca, not ortalaması ya da zorluk, senden sonra o dersi alacaklara yol gösterir; birkaç alan bile yeter.</p>
      <p>Gönderdiğin bilgi denetlenip herkese açık ders verisine eklenir. Elle yazılan bilgi, ikinci bir kişi aynısını gönderene kadar “doğrulanmadı” diye görünür. Adın hiçbir yere yazılmaz.</p></div>` +
    (hasAccount ? `<div class="card db-katki"><div><b>Hızlı doldur</b><p class="muted small">Ortam'daki derslerinin geçmiş dönemleri ve aldığın harf aşağıdaki forma yazılır. Hiçbir şey gönderilmez, önce görüp düzenlersin.</p></div>
      <button type="button" class="btn" data-dg-ortam${dg.doluyor ? ' disabled' : ''}>${icon('download')}Ortam'daki derslerimi forma doldur</button></div><div id="dg-ortam" aria-live="polite"></div>` : '') +
    `<div id="dg-form"><div id="dg-list">${dgListe()}</div>
      <button type="button" class="btn dg-ekle" data-dg-ekle>+ Ders ekle</button>
      <div class="card dg-son"><div class="row">${hasAccount ? `<button type="button" class="btn primary" data-dg-hepsi>${dgHepsiAd()}</button>` : ''}<button type="button" class="btn" data-dg-kopya>${icon('clipboard')}Metni kopyala</button></div>
      <div id="dg-out" aria-live="polite">${dgGidenler()}</div>
      <p class="muted small">${hasAccount ? 'Okul e-posta adresinden kolektif veriye eklenmek üzere gider. Geliştirici yalnızca e-posta adresini görür, adını görmez; metnin sonuna uygulama sürümü eklenir. İleti en geç 6 ayda silinir. İstersen metni kopyalayıp' : 'Giriş yapmadan gönderilemez; metni kopyalayıp'} uygulamanın geliştirildiği ${DG_GITHUB} herkese açık olarak da paylaşabilirsin.</p></div></div>`;
}
const DG_GITHUB = `<a href="https://github.com/Soft-Coder-183/ortam-sade/issues/new" target="_blank" rel="noopener">GitHub'da</a>`;
const dgGidenler = () => (dg.giden.length ? `<p class="fb-ok">Teşekkürler! Gönderildi: ${esc([...new Set(dg.giden)].join(', '))}. Kopyası Webmail'de Gönderilmiş kutusunda.${dg.geri ? ` <a href="${dersHref(dg.geri)}">${esc(dg.geri)} sayfasına dön</a>` : ''}</p>` : '');
const dgDonem = s => (s.yil && s.m ? `${s.yil}-${+s.yil + 1} ${DB_MEVSIM[s.m]}` : '');
const dgOzet = s => [dgDonem(s) || (!dgV(s.A) && !dgV(s.T) && 'dönem seçilmedi'), s.h, s.ort && `ort. ${String(s.ort).replace('.', ',')}`, s.d.some(Boolean) && 'not dağılımı', s.n && `${s.n} öğrenci`, s.s && `${s.s} şube`, dgV(s.A) && `asıl ${DB_MEVSIM[s.A]}`, dgV(s.T) && `tekrar ${DB_MEVSIM[s.T]}`,
  s.z && `zorluk: ${DG_ZORLUK[s.z - 1].toLocaleLowerCase('tr')}`, dgV(s.K) && DB_SISTEM[s.K].toLocaleLowerCase('tr'), s.a && `AA sınırı ${s.a}`, s.p && s.hf && `${s.p} ile ${s.hf}`, s.not && 'ek bilgi'].filter(Boolean).join(' · ');
// Ekstra hiçbir zaman kendiliğinden açılmaz; içinde ne olduğu özet satırında yazar
const dgEkOzet = s => { const l = [dgV(s.K) && 'harf sistemi', dgV(s.a) && 'AA sınırı', dgV(s.p) && 'puanın', dgV(s.hf) && 'harfin', dgV(s.n) && 'öğrenci sayısı', dgV(s.s) && 'şube sayısı'].filter(Boolean);
  return `· ${l.length ? l.join(', ') + ' dolduruldu' : 'harf sistemi, AA sınırı, puanın, öğrenci ve şube sayısı'}`; };
function dgBlok(s, i, acik) {
  const yil = new Date().getFullYear(), sec = (v, l) => l.map(([k, t]) => `<option value="${k}"${String(v) === String(k) ? ' selected' : ''}>${t}</option>`).join('');
  const BILMEM = [['', ''], ['?', 'Bilmiyorum']];
  return `<div class="card dg-row" data-dg="${i}"><details${acik ? ' open' : ''}><summary><b>${esc(s.kod || 'Yeni ders')}</b> <span class="muted small">${esc(dgOzet(s))}</span></summary>
    <div class="dg-g">
      <div class="dg-f"><label for="dg-k${s.no}">Ders kodu</label><input id="dg-k${s.no}" data-dg-kod data-dg-a="kod" value="${esc(s.kod)}" placeholder="BİL 211" autocomplete="off" maxlength="20"><div class="dg-on"></div></div>
      <div class="dg-f"><label for="dg-y${s.no}">Dönem</label><div class="dg-2"><select id="dg-y${s.no}" data-dg-a="yil">${sec(s.yil, [['', 'Yıl'], ...Array.from({ length: yil - 2005 }, (_, k) => [yil - k, `${yil - k}-${yil - k + 1}`])])}</select>
        <select data-dg-a="m" aria-label="Güz, Bahar ya da Yaz">${sec(s.m, [['', 'Dönem'], ...Object.entries(DB_MEVSIM)])}</select></div></div>
      <div class="dg-f"><label for="dg-h${s.no}">Ders hocası <span class="muted">(birden çoksa virgülle)</span></label><input id="dg-h${s.no}" data-dg-a="h" value="${esc(s.h)}" autocomplete="off" maxlength="400" aria-describedby="dg-he${s.no}"><p class="dg-hata small" id="dg-he${s.no}" role="alert"></p></div>
      <div class="dg-f"><label for="dg-o${s.no}">Geçme ortalaması</label><input id="dg-o${s.no}" data-dg-a="ort" value="${esc(s.ort)}" inputmode="decimal" placeholder="2,45" autocomplete="off" maxlength="6"></div>
      <div class="dg-f"><label for="dg-a${s.no}">Asıl dönemi</label><select id="dg-a${s.no}" data-dg-a="A">${sec(s.A, [...BILMEM, ...Object.entries(DB_MEVSIM)])}</select></div>
      <div class="dg-f"><label for="dg-t${s.no}">Tekrar dönemi</label><select id="dg-t${s.no}" data-dg-a="T">${sec(s.T, [...BILMEM, ...Object.entries(DB_MEVSIM)])}</select></div>
      <fieldset class="dg-f dg-tam"><legend>Not dağılımı <span class="muted">(öğrenci sayısı)</span></legend><div class="dg-n">${DB_HARF.map((h, k) => `<label>${h}<input data-dg-d="${k}" value="${esc(s.d[k])}" inputmode="numeric" maxlength="4" autocomplete="off"></label>`).join('')}</div></fieldset>
      <div class="dg-f"><label for="dg-z${s.no}">Zorluk</label><select id="dg-z${s.no}" data-dg-a="z">${sec(s.z, [['', ''], ...DG_ZORLUK.map((z, k) => [k + 1, z])])}</select></div>
      <details class="dg-tam dg-ek"><summary><span class="chev">›</span>Ekstra <span class="muted small dg-eko">${dgEkOzet(s)}</span></summary><div class="dg-g">
        <div class="dg-f"><label for="dg-c${s.no}">Harf sistemi</label><select id="dg-c${s.no}" data-dg-a="K">${sec(s.K, [...BILMEM, ...Object.entries(DB_SISTEM)])}</select></div>
        <div class="dg-f"><label for="dg-b${s.no}">AA sınırı <span class="muted">(tahmini, 100 üzerinden)</span></label><input id="dg-b${s.no}" data-dg-a="a" value="${esc(s.a)}" inputmode="decimal" placeholder="85" autocomplete="off" maxlength="6"></div>
        <div class="dg-f"><label for="dg-p${s.no}">Puanın <span class="muted">(100 üzerinden)</span></label><input id="dg-p${s.no}" data-dg-a="p" value="${esc(s.p)}" inputmode="decimal" placeholder="72,5" autocomplete="off" maxlength="6"></div>
        <div class="dg-f"><label for="dg-f${s.no}">Aldığın harf</label><select id="dg-f${s.no}" data-dg-a="hf">${sec(s.hf, [['', ''], ...DB_HARF.map(h => [h, h])])}</select></div>
        <p class="muted small dg-tam">Puan yazmazsan harfin gönderilmez. Puan ve harf şimdilik uygulamada gösterilmez, yeterince birikince kullanılacak; herkese açık veride yalnızca harflerin puan aralığı durur.</p>
        <div class="dg-f"><label for="dg-s${s.no}">Dersi alan öğrenci sayısı <span class="muted">(aralık da olur)</span></label><input id="dg-s${s.no}" data-dg-a="n" value="${esc(s.n)}" placeholder="45 ya da 40-60" autocomplete="off" maxlength="11"></div>
        <div class="dg-f"><label for="dg-u${s.no}">Şube sayısı</label><input id="dg-u${s.no}" data-dg-a="s" value="${esc(s.s)}" inputmode="numeric" placeholder="2" autocomplete="off" maxlength="2"></div></div></details>
      <div class="dg-f dg-tam"><label for="dg-n${s.no}">Eklemek istediğin bir şey</label><textarea id="dg-n${s.no}" data-dg-a="not" rows="2" maxlength="500">${esc(s.not)}</textarea></div>
      <div class="row dg-tam dg-is"><button type="button" class="btn" data-dg-onizle>${icon('eye')}Önizle</button>${hasAccount ? `<button type="button" class="btn" data-dg-tek>${icon('send')}Yalnızca bunu gönder</button>` : ''}</div>
      <div class="dg-tam dg-cik" aria-live="polite"></div>
    </div></details><button type="button" class="dg-x" data-dg-sil aria-label="${esc(s.kod || 'Bu')} dersini listeden sil" title="Listeden sil">×</button></div>`;
}
// Ortam'dan birden çok dönemi gelen ders tek başlıkta toplanır (s.grup: o dersin kodu); elle eklenen satır ayrı durur
const dgGrupOzet = (ad, l) => `<b>${esc(ad)}</b> <span class="muted small">${l.length} dönem${dgDonem(l[0]) ? ` · en yenisi ${dgDonem(l.reduce((a, b) => (b.yil + 'GBY'.indexOf(b.m) > a.yil + 'GBY'.indexOf(a.m) ? b : a)))}` : ''}</span>`;
const dgGrup = (ad, l, ic, acik) => `<div class="card dg-grup" data-dg-grup="${esc(ad)}"><details${acik ? ' open' : ''}><summary>${dgGrupOzet(ad, l)}</summary><div class="dg-ic">${ic}</div></details><button type="button" class="dg-x" data-dg-grupsil aria-label="${esc(ad)} dersinin bütün dönemlerini listeden sil" title="Bütün dönemlerini listeden sil">×</button></div>`;
const dgListe = () => {
  const blok = s => { const i = dg.satirlar.indexOf(s); return dgBlok(s, i, i === dg.acik); }, cizilen = new Set();
  return dg.satirlar.map(s => {
    const l = s.grup ? dg.satirlar.filter(x => x.grup === s.grup) : [];
    if (l.length < 2) return blok(s);
    if (cizilen.has(s.grup)) return '';
    cizilen.add(s.grup);
    return dgGrup(s.grup, l, l.map(blok).join(''), dg.grupAcik.has(s.grup) || l.includes(dg.satirlar[dg.acik]));
  }).join('');
};
const dgSayac = () => { const b = $view.querySelector('[data-dg-hepsi]'), o = document.getElementById('dg-out'); if (b) b.innerHTML = dgHepsiAd(); if (o) o.innerHTML = dgGidenler(); };       // eski hata da silinir
const dgCiz = () => { const l = document.getElementById('dg-list'); if (l) l.innerHTML = dgListe(); dgSayac(); };
const dgKutu = s => $view.querySelector(`[data-dg="${dg.satirlar.indexOf(s)}"]`);
const dgIste = async (l, onizle) => { const r = await post('/api/ders-katki', dgGovde(l, onizle)).catch(() => null); return { ok: !!r?.ok, durum: r?.status, j: r ? await r.json().catch(() => ({})) : { error: 'Uygulamaya ulaşılamadı' } }; };
// Hata o dersin bloğunda gösterilir; eksik olan hocaysa alan işaretlenir. Ekstra'yla ilgiliyse orası açılır ve özet satırında da yazar.
function dgHata(s, metin, hoca = false, ek = hoca) {
  const k = dgKutu(s);
  if (!k) return;
  k.querySelector('details').open = true;
  const g = k.closest('.dg-grup');
  if (g) g.firstElementChild.open = true;
  if (ek) { const o = k.querySelector('.dg-eko'); o.textContent = '· ' + metin; o.classList.replace('muted', 'dg-kotu'); k.querySelector('.dg-ek').open = true; }
  const h = k.querySelector('[data-dg-a=h]');
  if (hoca) { h.setAttribute('aria-invalid', 'true'); k.querySelector('.dg-hata').textContent = metin; h.focus({ preventScroll: true }); h.closest('.dg-f').scrollIntoView({ block: 'center' }); return; }
  const c = k.querySelector('.dg-cik');
  c.innerHTML = `<p class="fb-err">${esc(metin)}</p>`;
  c.scrollIntoView({ block: 'nearest' });
}
const dgDenetle = l => { const s = l.find(dgHocaEksik); if (s) dgHata(s, dgHocaEksik(s), true); return !s; };
// Sunucunun "3. satır: …" hatası ilgili bloğa yazılır; satırı belli olmayan hata çıkış yerine
function dgSunucuHata(l, error, out) {
  const [, no, metin] = /^(\d+)\. satır: (.*)$/s.exec(error ?? '') ?? [], s = l[no - 1];
  if (s) { dgHata(s, metin[0].toLocaleUpperCase('tr') + metin.slice(1) + '.', false, /öğrenci sayısı|şube|harf|puan|AA sınırı/.test(metin)); if (out.id === 'dg-out') out.innerHTML = `<p class="fb-err">Gönderilmedi. ${esc(s.kod || 'Yeni ders')}: ${esc(metin)}.</p>`; return true; }
  return false;
}
async function dgGonder(l, out) {
  if (!l.length) { out.innerHTML = '<p class="fb-err">Önce en az bir dersi doldur.</p>'; return; }
  if (!dgDenetle(l)) return;
  const yeni = l.filter(s => !dgGonderildi(s)), form = document.getElementById('dg-form');
  if (!yeni.length) { out.innerHTML = '<p class="fb-err">Bu bilgi daha önce gönderildi, aynısı yeniden gönderilmez.</p>'; return; }
  const izler = yeni.map(dgIz);
  form.inert = true;
  out.innerHTML = `<p class="muted small">${icon('loader', 'spin')} Gönderiliyor…</p>`;
  const { ok, durum, j } = await dgIste(yeni, false);
  form.inert = false;
  if (ok) {
    store('dg-giden', [...new Set([...stored('dg-giden', []), ...izler])].slice(-500));
    dg.giden.push(...yeni.map(s => s.kod + (dgDonem(s) ? ` (${dgDonem(s)})` : '')));
    dg.satirlar = dg.satirlar.filter(s => !l.includes(s));
    if (!dg.satirlar.length) dg.satirlar.push(dgBos());
    dg.acik = -1;
    dgCiz();
    return toast(yeni.length > 1 ? `${yeni.length} dönem gönderildi` : `${yeni[0].kod} gönderildi`);
  }
  if (!out.isConnected) return toast(j.error || 'Gönderilemedi');
  if (durum === 401) { out.innerHTML = loginGate(j.site, j.siteName, true); return; }
  out.innerHTML = '';
  if (!dgSunucuHata(yeni, j.error, out)) out.innerHTML = `<p class="fb-err">${esc(j.error || 'Gönderilemedi.')}${/^Az önce/.test(j.error) ? '' : `<br>"Metni kopyala" ile alıp ${DG_GITHUB} paylaşabilirsin.`}</p>`;
}
const dgEkCiz = (kutu, s) => { const o = kutu.querySelector('.dg-eko'); o.textContent = dgEkOzet(s); o.classList.replace('dg-kotu', 'muted'); };
// Ortam'dan gelen dönemler forma eklenir. Liste yeniden çizilmez: açık blok ve yazılan alan olduğu gibi kalır.
// gelen: bu doldurmada bir kez eklenenler (kullanıcı sildiyse sonraki parçada geri gelmesin)
function dgEkle(l, gelen) {
  const mevcut = new Map(dg.satirlar.map(x => [dgAd(x), x])), giden = new Set(stored('dg-giden', []).map(x => x.split('.')[0])), yeni = [], liste = document.getElementById('dg-list');
  for (const x of l) {
    const y = { ...dgBos(x.kod), yil: x.donem.slice(0, 4), m: x.donem[4], h: x.h.join(', '), ort: x.ort == null ? '' : String(x.ort).replace('.', ','), d: x.d ? x.d.map(String) : Array(8).fill(''), hf: x.hf ?? '', o: true }, ad = dgAd(y), var_ = mevcut.get(ad);
    if (var_ && !var_.hf && y.hf) { var_.hf = y.hf; const k = dgKutu(var_); if (k) { k.querySelector('[data-dg-a=hf]').value = y.hf; dgEkCiz(k, var_); } }
    if (!var_ && !giden.has(ad) && !gelen.has(ad)) yeni.push(y);
    gelen.add(ad);
  }
  if (!yeni.length) return 0;
  const grupKutu = ad => [...(liste?.children ?? [])].find(k => k.dataset.dgGrup === ad), ders = Map.groupBy ? Map.groupBy(yeni, y => y.kod) : yeni.reduce((m, y) => m.set(y.kod, [...(m.get(y.kod) ?? []), y]), new Map());
  for (const [ad, l] of ders) if (l.length > 1 || dg.satirlar.some(s => s.grup === ad)) for (const y of l) y.grup = ad;
  const kutular = new Map(dg.satirlar.map(s => [s, dgKutu(s)]));
  dg.satirlar = dg.satirlar.filter(s => { const k = kutular.get(s), kal = dgDolu(s) || k?.contains(document.activeElement); if (!kal) k?.remove(); return kal; });
  dg.satirlar.push(...yeni);
  dg.acik = -1;
  if (liste) {
    for (const [s, k] of kutular) if (k?.isConnected) { k.dataset.dg = dg.satirlar.indexOf(s); if (k.firstElementChild.open) dg.acik = +k.dataset.dg; }
    for (const [ad, l] of ders) {
      const ic = l.map(s => dgBlok(s, dg.satirlar.indexOf(s), false)).join(''), g = l[0].grup && grupKutu(ad);
      if (g) { g.querySelector('.dg-ic').insertAdjacentHTML('beforeend', ic); g.querySelector('summary').innerHTML = dgGrupOzet(ad, dg.satirlar.filter(s => s.grup === ad)); }
      else liste.insertAdjacentHTML('beforeend', l.length > 1 ? dgGrup(ad, l, ic, false) : ic);
    }
  }
  dgSayac();
  return yeni.length;
}
// "Ortam'daki derslerimi forma doldur": iş sürerken gelen dersler yarım saniyede bir forma eklenir. Bu arada sayfadan çıkılabilir.
async function dgDoldur() {
  if (dg.doluyor) return;
  const yaz = h => { const o = document.getElementById('dg-ortam'); if (o) o.innerHTML = h; }, dugme = () => { const b = $view.querySelector('[data-dg-ortam]'); if (b) b.disabled = dg.doluyor; };
  const gelen = new Set();
  let n = 0, bitti = false;
  dg.doluyor = true;
  dugme();
  yaz(`<p class="muted small">${icon('loader', 'spin')} <span data-dg-ilerle>Ders sayfaların okunuyor…</span></p>`);
  const is = post('/api/ders-gecmisim').catch(() => null).finally(() => { bitti = true; });
  while (!bitti) {
    await Promise.race([is, new Promise(r => setTimeout(r, 500))]);
    const j = bitti ? null : await fetch('/api/ders-gecmisim').then(r => (r.ok ? r.json() : null)).catch(() => null);
    if (bitti || !j) continue;
    n += dgEkle(j.satirlar, gelen);
    const o = $view.querySelector('[data-dg-ilerle]');
    if (o && j.toplam) o.textContent = `Ders sayfaların okunuyor: ${j.biten}/${j.toplam} ders`;
  }
  const r = await is, j = r ? await r.json().catch(() => ({})) : { error: 'Uygulamaya ulaşılamadı' };
  dg.doluyor = false;
  dugme();
  if (!r?.ok) return yaz(r?.status === 401 ? loginGate(j.site, j.siteName, true) : `<p class="fb-err">${esc(j.error || 'Alınamadı')}</p>`);
  n += dgEkle(j.satirlar, gelen);
  if (n && dg.satirlar.length === 1) { dg.acik = 0; const k = dgKutu(dg.satirlar[0]); if (k) k.firstElementChild.open = true; }
  yaz(`<p class="fb-ok">${n ? `${n} dönem forma yazıldı, hiçbir şey gönderilmedi. Aşağıda görüp düzenle, istemediğini sil, sonra gönder.` : 'Forma yazılacak yeni bilgi yok.'}${j.eksik ? ` Bazı dersler alınamadı: ${esc(j.eksik)}` : ''}</p>`);
}
let dgTimer = null;
$view.addEventListener('toggle', e => { const g = e.target.parentElement?.dataset?.dgGrup; if (g) dg.grupAcik[e.target.open ? 'add' : 'delete'](g); }, true);
const dgOdak = i => { const k = document.querySelector(`[data-dg="${Math.min(i, dg.satirlar.length - 1)}"]`), g = k?.closest('.dg-grup'); (g && !g.firstElementChild.open ? g.querySelector('summary') : k?.querySelector('[data-dg-sil]'))?.focus(); };
$view.addEventListener('input', e => {
  const satir = e.target.closest('[data-dg]'), s = satir && dg.satirlar[satir.dataset.dg], alan = e.target.dataset.dgA;
  if (!s) return;
  if (e.target.dataset.dgD) s.d[e.target.dataset.dgD] = e.target.value.trim(); else if (alan) s[alan] = e.target.value;
  if (!['z', 'A', 'T', 'K', 'a', 'p', 'hf', 'not'].includes(alan)) delete s.o;       // ders, dönem, hoca ya da sayılar elle değişti: artık Ortam'daki hâli değil
  satir.querySelector('summary').innerHTML = `<b>${esc(s.kod || 'Yeni ders')}</b> <span class="muted small">${esc(dgOzet(s))}</span>`;
  satir.querySelector('.dg-cik').innerHTML = '';                             // gösterilen metin ya da hata eskidi
  if (!dgHocaEksik(s) || !satir.querySelector('.dg-hata').textContent) dgEkCiz(satir, s);
  if (!dgHocaEksik(s)) { satir.querySelector('.dg-hata').textContent = ''; satir.querySelector('[data-dg-a=h]').removeAttribute('aria-invalid'); }
  dgSayac();
  if (!e.target.matches('[data-dg-kod]')) return;
  clearTimeout(dgTimer);
  const kutu = e.target, on = satir.querySelector('.dg-on');
  dgTimer = setTimeout(async () => {
    const j = await api('ders-ara?q=' + encodeURIComponent(kutu.value.trim())).catch(() => null);
    if (on.isConnected && document.activeElement === kutu) on.innerHTML = kutu.value.trim().length < 2 ? '' : (j?.sonuc ?? []).slice(0, 5).map(x => `<button type="button" class="db-r" data-dg-sec="${esc(x.kod)}"><span><b>${esc(x.kod)}</b> ${esc(x.ad)}</span></button>`).join('');
  }, 150);
});
$view.addEventListener('click', async e => {
  const satir = e.target.closest('[data-dg]'), s = satir && dg.satirlar[satir.dataset.dg], sec = e.target.closest('[data-dg-sec]');
  if (sec) {
    const k = satir.querySelector('[data-dg-kod]');
    k.value = sec.dataset.dgSec;
    k.dispatchEvent(new Event('input', { bubbles: true }));
    clearTimeout(dgTimer);
    satir.querySelector('.dg-on').innerHTML = '';
    return satir.querySelector('select').focus();
  }
  if (e.target.closest('[data-dg-sil]')) {
    const i = +satir.dataset.dg;
    dg.satirlar.splice(i, 1);
    if (!dg.satirlar.length) dg.satirlar.push(dgBos());
    dg.acik = dg.satirlar.length === 1 ? 0 : -1;
    dgCiz();
    return dgOdak(i);
  }
  const grupSil = e.target.closest('[data-dg-grupsil]')?.parentElement.dataset.dgGrup;
  if (grupSil) {
    const i = dg.satirlar.findIndex(x => x.grup === grupSil);
    dg.satirlar = dg.satirlar.filter(x => x.grup !== grupSil);
    if (!dg.satirlar.length) dg.satirlar.push(dgBos());
    dg.acik = dg.satirlar.length === 1 ? 0 : -1;
    dgCiz();
    return dgOdak(i);
  }
  if (e.target.closest('[data-dg-ekle]')) {
    dg.satirlar.push(dgBos());
    dg.acik = dg.satirlar.length - 1;                                        // yalnızca yeni ders açık kalır
    dgCiz();
    document.querySelector(`[data-dg="${dg.acik}"]`).scrollIntoView({ block: 'start' });
    return document.querySelector(`[data-dg="${dg.acik}"] [data-dg-kod]`).focus({ preventScroll: true });
  }
  if (e.target.closest('[data-dg-onizle]')) {
    if (!dgDenetle([s])) return;
    const { ok, j } = await dgIste([s], true), out = satir.querySelector('.dg-cik');
    if (!out.isConnected) return;
    if (ok) out.innerHTML = `<pre class="dg-pre" tabindex="0">${esc(j.metin.split('\n----')[0].replace(/^Ders bilgisi\s*/, '').trim())}</pre>`;
    else if (!dgSunucuHata([s], j.error, out)) out.innerHTML = `<p class="fb-err">${esc(j.error || 'Metin hazırlanamadı')}</p>`;
    return out.scrollIntoView({ block: 'nearest' });
  }
  if (e.target.closest('[data-dg-tek]')) return dgGonder([s], satir.querySelector('.dg-cik'));
  if (e.target.closest('[data-dg-hepsi]')) return dgGonder(dgGidecek(), document.getElementById('dg-out'));
  if (e.target.closest('[data-dg-ortam]')) return dgDoldur();
  if (e.target.closest('[data-dg-kopya]')) {
    const l = dgGidecek(), out = document.getElementById('dg-out');
    if (!l.length) { out.innerHTML = '<p class="fb-err">Önce en az bir dersi doldur.</p>'; return; }
    if (!dgDenetle(l)) return;
    const { ok, j } = await dgIste(l, true);
    if (!ok) { if (!dgSunucuHata(l, j.error, out)) out.innerHTML = `<p class="fb-err">${esc(j.error || 'Metin hazırlanamadı')}</p>`; return; }
    if (await navigator.clipboard?.writeText(j.metin).then(() => true, () => false)) return toast('Metin kopyalandı');
    out.innerHTML = `<pre class="dg-pre" tabindex="0">${esc(j.metin)}</pre>`;
    getSelection().selectAllChildren(out.firstChild);
    return toast(document.execCommand('copy') ? 'Metin kopyalandı' : 'Kopyalanamadı; metni seçip kopyala');
  }
});
// ---------- Ders Bilgisi sonu ----------

// ---------- Ders Arşivi ----------
// #/arsiv/topluluk[/<klasör>]: tobbetu.org/arsiv'in klasörleri (server/arsiv.mjs). Klasör canlı okunur; arama uygulamayla gelen dizinden.
const ARSIV_URL = 'https://tobbetu.org/arsiv/';
const BOLUM = { AIT: 'Atatürk İlkeleri ve İnkılap Tarihi', ALM: 'Almanca', BIL: 'Bilgisayar Mühendisliği', BMM: 'Biyomedikal Mühendisliği', ELE: 'Elektrik ve Elektronik Mühendisliği', END: 'Endüstri Mühendisliği', FIZ: 'Fizik', FRA: 'Fransızca',
  IKT: 'İktisat', ING: 'İngilizce', ISL: 'İşletme', ISP: 'İspanyolca', JAP: 'Japonca', KIM: 'Kimya', MAK: 'Makine Mühendisliği', MAT: 'Matematik', MBN: 'Malzeme Bilimi ve Nanoteknoloji Mühendisliği', OEG: 'Ortak Eğitim',
  PSI: 'Psikoloji', TAR: 'Tarih', TUR: 'Türk Dili', UGI: 'Uluslararası Girişimcilik', YAP: 'Yapay Zekâ Mühendisliği' };
const sayi = n => Number(n).toLocaleString('tr-TR');
const ARSIV_KUNYE = `<div class="card about ar-kunye"><h2>Arşiv hakkında</h2>
  <p><b>Resmî arşiv değildir. TOBB ETÜ ile bağlantısı yoktur.</b></p>
  <p>Dosyaların kaynağı <a href="${ARSIV_URL}" target="_blank" rel="noopener">tobbetu.org/arsiv</a>. Uygulama bu arşivi hazırlamaz ve denetlemez; dosyalar arşivin herkese açık Google Drive klasöründen gelir.</p>
  <ul><li>Yapımcı: <a href="https://www.linkedin.com/in/mtbbk" target="_blank" rel="noopener">Barbaros Köş (MTBBK)</a></li><li>Düzenleyen: Emre Karaduman</li><li>TOBB ETÜ Bilgisayar Topluluğu, <a href="mailto:bilgisayartoplulugu.etu@gmail.com">bilgisayartoplulugu.etu@gmail.com</a></li>
  <li><a href="https://cezeri.xyz" target="_blank" rel="noopener">Cezeri Software</a> © 2026</li><li>Arşiv otomatik olarak güncellenmektedir.</li></ul>
  <p class="ar-son"><a class="btn" href="https://drive.google.com/drive/folders/1S0LNASx37WMhRqa2uNxyMuqwzwncafBQ" target="_blank" rel="noopener">${icon('external')}Arşive dosya yükle</a>
  <a class="btn" href="${ARSIV_URL}" target="_blank" rel="noopener">${icon('external')}Arşivin sitesi</a></p></div>`;
let arsivQ = '';
let arsivGeri = null;                        // dersin sayfasından gelindiyse adresi: arşivde gezerken üstte dönüş bağlantısı durur
let arsivD = null, arsivAdres = '';          // açık sayfanın verisi; arama sonucundan gelinen adres (yolu bir kez açılır)
const arsivAcik = new Set();                 // açık klasörler: başka sayfaya gidip dönünce de açık kalır
let arsivYer = null;                         // ders ağacında son açılan klasör: üstteki yol ona kadar yazılır
// Bölümlerde öne çıkan yazı bölümün adıdır (altında kodu), liste de o ada göre dizilir
const bolumAdi = ad => BOLUM[ad] ?? ad;
const arsivSirali = l => [...l].sort((a, b) => bolumAdi(a.ad).localeCompare(bolumAdi(b.ad), 'tr'));
const arsivKlasor = (k, kok) => { const ust = kok ? bolumAdi(k.ad) : k.ad, alt = kok ? (ust === k.ad ? '' : k.ad) : k.ders;
  return `<a class="card ar-k" href="#/arsiv/topluluk/${esc(k.id)}">${icon('folder')}<span class="ar-ad"><b>${esc(ust)}</b>${alt ? `<span class="muted small">${esc(alt)}</span>` : ''}</span>${
  k.dosya === null ? '' : `<span class="muted small ar-n">${k.dosya ? `${sayi(k.dosya)} dosya` : 'boş'}</span>`}</a>`; };
const DOSYA_IC = { pdf: 'file-text', belge: 'file-text', slayt: 'presentation', arsiv: 'archive', tablo: 'table', resim: 'image', video: 'video' };
const arsivDosya = ([id, ad]) => `<li><div class="at-r${/\.zip$/i.test(ad) ? ' at-rz' : ''}"><button type="button" class="at-b at-d" data-file="/api/file/arsiv?id=${esc(id)}" data-title="${esc(ad)}">${icon(DOSYA_IC[RES_KIND[ad.split('.').pop().toLowerCase()]] || 'file')}<span>${esc(ad)}</span></button>${
  /\.zip$/i.test(ad) ? `<button type="button" class="btn ghost at-z" data-ar-zip="${esc(id)}" data-ad="${esc(ad)}">Açarak indir</button>` : ''}<button type="button" class="at-i" data-ar-dosya="${esc(id)}" title="İndir" aria-label="${esc(ad)}: indir">${icon('download')}</button><a class="at-i" href="https://drive.google.com/file/d/${esc(id)}/view" target="_blank" rel="noopener" title="Google Drive'da aç" aria-label="${esc(ad)}: Google Drive'da aç">${icon('external')}</a></div></li>`;
const arsivIci = n => (n.k === null ? '<li class="muted small at-bos">Yükleniyor…</li>' : n.k.map(arsivDal).join('') + n.f.map(arsivDosya).join('') || '<li class="muted small at-bos">Bu klasör boş.</li>');
const arsivDal = n => { const acik = arsivAcik.has(n.id);
  return `<li data-at="${esc(n.id)}"><div class="at-r"><button type="button" class="at-b at-k" data-at-ac aria-expanded="${acik}">${icon('chevron-right', 'at-ok')}${icon('folder')}<span>${esc(n.ad)}${arsivDonem(n.ad) ? ` <small class="muted">${arsivDonem(n.ad)}</small>` : ''}</span>${n.n ? `<span class="muted small at-n">${sayi(n.n)}</span>` : ''}</button>${
    n.n ? `<button type="button" class="at-i" data-at-indir aria-expanded="false" title="Bu klasörü indir" aria-label="${esc(n.ad)} klasörünü indir">${icon('download')}</button>` : ''}</div>${acik ? `<ul>${arsivIci(n)}</ul>` : ''}</li>`; };
// Ağacın kökünden (dahil) klasöre giden düğümler; klasör ağaçta yoksa boş
const arsivIz = (n, id) => { if (n.id === id) return [n]; for (const x of n.k ?? []) { const y = arsivIz(x, id); if (y.length) return [n, ...y]; } return []; };
// Üstteki yol: her basamağa basılır. Ağaçtaki klasörler ve ders data-ar-git ile sayfadan ayrılmadan açılır.
const arsivYol = d => { const iz = d.agac ? arsivIz(d.agac, arsivYer).slice(1) : [];
  const l = [{ id: '', ad: 'Topluluk Arşivi' }, ...d.yol, ...iz];
  return l.map((y, i) => `<a href="#/arsiv/topluluk${y.id ? '/' + esc(y.id) : ''}"${d.agac && i >= l.length - 1 - iz.length ? ` data-ar-git="${esc(y.id)}"` : ''}${i === l.length - 1 ? ' aria-current="page"' : ''}>${esc(y.ad)}</a>`).join(' <span aria-hidden="true">›</span> '); };
const arsivYolCiz = () => { const y = $view.querySelector('.ar-yol'); if (y && arsivD) y.innerHTML = arsivYol(arsivD); };
const arsivVurgula = id => {
  const s = $view.querySelector(`[data-at="${CSS.escape(id)}"]`)?.firstElementChild;
  if (!s) return;
  s.classList.add('nt-hl'); s.scrollIntoView({ block: 'center' });
  document.addEventListener('pointerdown', () => s.classList.remove('nt-hl'), { once: true, capture: true });
};
const arsivBul = (n, id) => { if (n.id === id) return n; for (const x of n.k ?? []) { const y = arsivBul(x, id); if (y) return y; } return null; };
// Klasöre indirmenin yeri: Windows'ta pencereden seçilir (server/toplu.mjs yerSec), telefonda İndirilenler
const arsivYeri = () => (window.Native ? 'Klasöre indirince dosyalar İndirilenler\'de yeni bir klasöre yazılır.' : 'Klasöre indirirken yeri sen seçersin; orada yeni bir klasör açılır.');
// Toplu indirme kutusu: dersin tamamı (sayfanın üstünde) ya da bir klasör (satırındaki indirme simgesi)
const arsivKutu = (n, d, ad) => (n.n > d.enCok || n.m > d.enCokKlasor ? `<p class="muted small ar-cok">${ad} ${sayi(n.n)} dosya var; tek seferde en çok ${d.enCok} dosya iner. Klasörlerin yanındaki indirme simgesini kullan.</p>`
  : `<div class="ar-indir" data-id="${esc(n.id)}"><span class="ar-dl">${d.klasoreYaz ? `<button type="button" class="btn primary" data-ar-dl="klasor">${icon('folder')}Klasöre indir</button>` : ''}<button type="button" class="btn${d.klasoreYaz ? '' : ' primary'}" data-ar-dl="zip">${icon('download')}Tek zip olarak indir</button></span>
    <label class="check"><input type="checkbox" data-ar-ayikla${stored('arsiv-ayikla', false) ? ' checked' : ''}><span>Zip dosyalarını açarak indir<small class="muted">Her zip kendi adında bir klasöre açılır, içindeki klasörler korunur.</small></span></label>${d.klasoreYaz ? `<p class="muted small ar-yeri">${arsivYeri()}</p>` : ''}</div>`);
const arsivAgac = d => { const a = d.agac, acik = a.k?.some(x => arsivAcik.has(x.id));
  return (a.n ? `<div class="card ar-hepsi"><b>Hepsini indir <span class="muted">· ${sayi(a.n)} dosya</span></b>${arsivKutu(a, d, 'Bu derste')}</div>` : '') +
    (a.k?.length ? `<p class="at-ust"><button type="button" class="btn ghost" data-at-hepsi="${acik ? 0 : 1}">${acik ? 'Klasörleri kapat' : 'Klasörleri aç'}</button></p>` : '') + `<ul class="at card">${arsivIci(a)}</ul>`; };
function arsivCiz() { const ic = document.getElementById('ar-ic'); if (ic && arsivD?.agac) ic.innerHTML = arsivAgac(arsivD); arsivYolCiz(); }
// Ekran hazır listeden çizildi; klasör arkadan Drive'dan okunur, değişen bir şey varsa yerinde güncellenir
async function arsivTazele(id) {
  const adres = location.hash, taze = await api(`arsiv?canli=1&id=${encodeURIComponent(id)}`).catch(e => ({ hata: e.message }));
  if (location.hash !== adres || !arsivD) return;
  const bilinmeyen = arsivD.agac && arsivBul(arsivD.agac, id)?.k === null;
  if (taze.hata) {
    if (bilinmeyen) for (const x of document.querySelectorAll('.at .at-bos')) x.textContent = 'Bu klasör açılamadı. Google Drive\'a ulaşılamıyor olabilir.';
    return;
  }
  const oz = d => JSON.stringify(d.agac ?? [d.klasorler, d.dosyalar]);
  if (oz(taze) === oz(arsivD)) return;
  if (!arsivD.agac) return render(true);
  arsivD = { ...arsivD, agac: taze.agac };
  arsivCiz();
}
async function viewArsiv(r, ctx) {
  const id = r.param || '';
  const d = arsivD = await api('arsiv' + (id ? '?id=' + encodeURIComponent(id) : ''));
  const git = d.ac?.length && arsivAdres !== location.hash ? d.ac.at(-1) : null;
  if (git) { d.ac.forEach(x => arsivAcik.add(x)); arsivYer = git; }
  arsivAdres = location.hash;
  if (ctx) ctx.after = () => {
    if (arsivQ) arsivAra();
    if (git) arsivVurgula(git);
    arsivTazele(id);
  };
  const son = d.yol.at(-1);
  const kirinti = d.kok ? '' : `<nav class="ar-yol" aria-label="Klasör yolu">${arsivYol(d)}</nav>`;
  const geri = arsivGeri ? `<p><a href="${esc(arsivGeri)}">← Ders Bilgisi: ${esc(decodeURIComponent(arsivGeri.split('/').pop()).replace(/^(\D+)(\d)/, '$1 $2'))}</a></p>` : '';
  return geri + kirinti + header(d.kok ? 'Topluluk Arşivi' : son.ad, d.kok ? `Çıkmış sınavlar, notlar, ödevler · ${sayi(d.toplam)} dosya` : (d.agac ? son.ders : BOLUM[son.ad]) || '') +
    (d.bilgi?.length ? `<div class="db-ust">${d.bilgi.map(k => `<a class="btn" href="${dersHref(k)}">${icon('info')}Ders bilgisi${d.bilgi.length > 1 ? `: ${esc(k)}` : ''}</a>`).join('')}</div>` : '') +
    (d.kok ? '<div class="banner ar-uyari"><span><b>Resmî arşiv değildir.</b> TOBB ETÜ ile bağlantısı yoktur. Arşivi hazırlayan: Barbaros Köş (MTBBK), TOBB ETÜ Bilgisayar Topluluğu.</span></div>' : '') +
    `<label class="ara-kutu">${icon('search')}<input type="search" data-ar-q="${esc(d.agac?.id ?? id)}" placeholder="${d.kok ? 'Arşivde ara (ör. BİL 212 final)' : d.agac ? 'Bu derste ara' : 'Bu bölümde ara'}" aria-label="Arşivde ara" value="${esc(arsivQ)}" autocomplete="off" enterkeyhint="search"></label>
    <div id="ar-sonuc" aria-live="polite" hidden></div><div id="ar-ic"${arsivQ ? ' hidden' : ''}>` +
    (d.agac ? arsivAgac(d) : (d.benim?.length ? `<h2>Derslerin</h2><div class="ar-kl">${d.benim.map(b => arsivKlasor({ id: b.id, ad: b.kod, ders: b.ad, dosya: b.dosya })).join('')}</div><h2>Bölümler</h2>` : '') +
      `<div class="ar-kl">${(d.kok ? arsivSirali(d.klasorler) : d.klasorler).map(k => arsivKlasor(k, d.kok)).join('')}</div>` + (d.dosyalar.length ? `<ul class="at card">${d.dosyalar.map(arsivDosya).join('')}</ul>` : '')) + '</div>' +
    (d.kok ? ARSIV_KUNYE : `<p class="muted small ar-alt">Kaynak: <a href="${ARSIV_URL}" target="_blank" rel="noopener">tobbetu.org/arsiv</a> (Barbaros Köş, TOBB ETÜ Bilgisayar Topluluğu). Resmî arşiv değildir.</p>`);
}
function arsivKapat(n) { arsivAcik.delete(n.id); n.k?.forEach(arsivKapat); }
// Yoldaki bir basamak: altındaki klasörler kapanır, o klasör görünür. Derse basınca hepsi kapanır, sayfanın başına dönülür.
$view.addEventListener('click', e => {
  const a = e.target.closest('.ar-yol a');
  if (!a || !arsivD || e.ctrlKey || e.metaKey || e.shiftKey || (!a.dataset.arGit && a.getAttribute('href') !== location.hash)) return;
  e.preventDefault();
  const q = $view.querySelector('[data-ar-q]');
  if (q?.value) { q.value = ''; arsivAra(); }
  const iz = arsivD.agac ? arsivIz(arsivD.agac, a.dataset.arGit) : [], n = iz.at(-1), kok = iz.length < 2;
  if (n) {
    arsivKapat(n);
    if (!kok) for (const x of iz.slice(1)) arsivAcik.add(x.id);
    arsivYer = kok ? null : n.id;
    arsivCiz();
  }
  if (kok) window.scrollTo(0, 0); else arsivVurgula(n.id);
  $view.querySelector('.ar-yol [aria-current]')?.focus({ preventScroll: true });
});
$view.addEventListener('click', e => {
  const b = e.target.closest('[data-at-ac], [data-at-indir], [data-at-hepsi]');
  if (!b || !arsivD?.agac) return;
  if (b.dataset.atHepsi) {
    if (b.dataset.atHepsi === '1') for (const x of arsivD.agac.k) arsivAcik.add(x.id);
    else { arsivKapat(arsivD.agac); arsivYer = null; }
    arsivCiz();
    return $view.querySelector('[data-at-hepsi]')?.focus({ preventScroll: true });
  }
  const li = b.closest('li[data-at]'), n = arsivBul(arsivD.agac, li.dataset.at);
  if (!n) return;
  if (b.matches('[data-at-indir]')) {
    const kutu = li.querySelector(':scope > .at-kutu');
    if (kutu) kutu.remove(); else b.parentElement.insertAdjacentHTML('afterend', `<div class="at-kutu">${arsivKutu(n, arsivD, 'Bu klasörde')}</div>`);
    return b.setAttribute('aria-expanded', String(!kutu));
  }
  const ac = !arsivAcik.has(n.id);
  b.setAttribute('aria-expanded', String(ac));
  const iz = arsivIz(arsivD.agac, n.id);
  if (ac) arsivYer = n.id; else if (arsivIz(n, arsivYer).length) arsivYer = iz.length > 2 ? iz.at(-2).id : null;
  arsivYolCiz();
  if (ac) { arsivAcik.add(n.id); li.insertAdjacentHTML('beforeend', `<ul>${arsivIci(n)}</ul>`); arsivTazele(n.id); }
  else { arsivAcik.delete(n.id); li.querySelector(':scope > ul')?.remove(); }
  const h = $view.querySelector('[data-at-hepsi]'), acik = arsivD.agac.k.some(x => arsivAcik.has(x.id));
  if (h) { h.dataset.atHepsi = acik ? 0 : 1; h.textContent = acik ? 'Klasörleri kapat' : 'Klasörleri aç'; }
});
let arsivTimer = null, arsivSeq = 0;
async function arsivAra() {
  const q = arsivQ.trim(), my = ++arsivSeq, id = $view.querySelector('[data-ar-q]')?.dataset.arQ;
  const s = document.getElementById('ar-sonuc'), ic = document.getElementById('ar-ic');
  if (!s || !ic) return;
  s.hidden = q.length < 2; ic.hidden = q.length >= 2;
  if (q.length < 2) return;
  const j = await api(`arsiv-ara?q=${encodeURIComponent(q)}${id ? '&id=' + encodeURIComponent(id) : ''}`).catch(e => ({ hata: e.message }));
  if (my !== arsivSeq || !s.isConnected) return;
  const l = j.sonuc ?? [];
  s.innerHTML = l.length ? `<p class="muted small">${l[0].eksik ? 'Bütün sözler bir arada bulunamadı; en yakın sonuçlar' : l.length >= 100 ? 'En ilgili 100 sonuç' : `${l.length} sonuç`}</p><div class="card ara-l">${l.map(x => araSatir(x, q)).join('')}</div>`
    : `<div class="card msg">${esc(j.hata || `“${q}” arşivde${id ? ' burada' : ''} bulunamadı.`)}${id ? ' <a href="#/arsiv/topluluk">Bütün arşivde ara</a>' : ''}</div>`;
}
// Kutuya basınca arama dizini hazırlanır (ilk aramada beklenmesin)
$view.addEventListener('focusin', e => { if (e.target.matches('[data-ar-q]') && !arsivQ) setTimeout(() => fetch('/api/arsiv-ara?q=').catch(() => {}), 0); });
$view.addEventListener('input', e => {
  if (!e.target.matches('[data-ar-q]')) return;
  arsivQ = e.target.value;
  clearTimeout(arsivTimer);
  arsivTimer = setTimeout(arsivAra, 130);
});
// Klasör değişince arama kutusu boş başlar ("Bütün arşivde ara" sözü korur)
$view.addEventListener('click', e => { if (e.target.closest('.ar-k, .ar-yol a, #ar-sonuc .ara-l a')) arsivQ = ''; }, true);
$view.addEventListener('change', e => { if (e.target.matches('[data-ar-ayikla]')) store('arsiv-ayikla', e.target.checked); });

const blobIndir = async (r, yedek) => {
  const name = decodeURIComponent(r.headers.get('X-File-Name') || '') || yedek;
  const url = URL.createObjectURL(await r.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
};
// Tek dosya (satırdaki indirme simgesi): uygulamada açılabilen türler de doğrudan iner
async function arsivTek(b) {
  if (b.disabled) return;
  const ic = b.innerHTML;
  b.disabled = true; b.innerHTML = icon('loader', 'spin');
  try {
    const r = await fetch(`/api/file/arsiv?id=${encodeURIComponent(b.dataset.arDosya)}&download=1`);
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error(j.error || 'İndirilemedi'), { drive: j.drive }); }
    await blobIndir(r, 'dosya');
  } catch (e) { toast(e.message, e.drive); }
  b.disabled = false; b.innerHTML = ic;
}
// İndirme çubuğu sayfa değişse de altta durur: kaç dosya indi, durdur
async function arsivIndir(b, klasore) {
  const eski = document.getElementById('ar-is');
  if (eski?.dataset.bitti) eski.remove(); else if (eski) return toast('Bir indirme sürüyor. Bitmesini bekle ya da durdur.');
  const bar = Object.assign(document.createElement('div'), { id: 'ar-is', className: 'sendbar ar-is' });
  bar.setAttribute('role', 'status');
  bar.innerHTML = `<span>${icon('loader', 'spin')} <span data-ar-yazi>${klasore && !window.Native ? 'Kayıt yeri soruluyor…' : 'Dosyalar listeleniyor…'}</span></span><button type="button" class="btn" data-ar-dur>Durdur</button>`;
  document.body.append(bar);
  const say = setInterval(async () => {
    const s = await fetch('/api/arsiv-durum').then(r => (r.ok ? r.json() : null)).catch(() => null), y = bar.querySelector('[data-ar-yazi]');
    if (s?.calisiyor && y) y.textContent = s.iptal ? 'Durduruluyor…' : s.secim ? 'Açılan pencerede kayıt yerini seç…' : s.toplam ? `${s.inen} / ${s.toplam} dosya · ${(s.bayt / 1048576).toFixed(1).replace('.', ',')} MB` : `Dosyalar listeleniyor…${s.klasor > 5 ? ` (${s.klasor} klasör)` : ''}`;
  }, 700);
  try {
    const r = klasore ? await post('/api/arsiv-klasor', b)
      : await fetch(`/api/file/arsiv-zip?id=${encodeURIComponent(b.id)}${b.dosya ? '&dosya=1&ad=' + encodeURIComponent(b.ad) : ''}${b.ayikla ? '&ayikla=1' : ''}`);
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error(j.error || 'İndirilemedi'), { drive: j.drive }); }
    if (klasore) {
      const j = await r.json();
      if (j.vazgecildi) toast('Kayıt yeri seçilmedi, indirme başlamadı.');
      else {                                                              // nereye yazıldığı kapatılana kadar durur
        clearInterval(say);
        bar.dataset.bitti = 1;
        bar.innerHTML = `<span>${j.uyari ? esc(j.uyari) + ' ' : ''}${j.count} dosya indirildi: <b>${esc(j.dir)}</b>${j.failed ? ` (${j.failed} dosya indirilemedi, klasördeki listeye bak)` : ''}</span><button type="button" class="btn" data-ar-tamam>Tamam</button>`;
        return;
      }
    }
    else await blobIndir(r, 'arsiv.zip');
  } catch (e) { toast(e.message, e.drive); }
  clearInterval(say);
  bar.remove();
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-ar-dur]')) { e.target.closest('button').disabled = true; post('/api/arsiv-durdur').catch(() => {}); return; }
  if (e.target.closest('[data-ar-tamam]')) return e.target.closest('.sendbar').remove();
  const tek = e.target.closest('[data-ar-dosya]');
  if (tek) return arsivTek(tek);
  const dl = e.target.closest('[data-ar-dl]');
  if (dl) { const k = dl.closest('.ar-indir'); return arsivIndir({ id: k.dataset.id, ayikla: k.querySelector('[data-ar-ayikla]').checked }, dl.dataset.arDl === 'klasor'); }
  const z = e.target.closest('[data-ar-zip]');
  if (z) { e.preventDefault(); arsivIndir({ id: z.dataset.arZip, dosya: true, ad: z.dataset.ad, ayikla: true }, window.Native ? typeof window.Native.saveTo === 'function' : !IN_BROWSER); }
});
// ---------- Ders Arşivi sonu ----------

// ---------- Arama ----------
// #/ara/<söz>: uygulamadaki her şey tek kutudan. Sayfalar, ayarlar ve SSS burada (anında); dersler, içerikler, posta, arşiv vb.
// sunucuda (server/ara.mjs, okula istek atmaz); mevzuat maddeleri mevzuat aramasından, yazma durunca gelir. Motor: arama.js.
// Ayarlar: [ad, açıklama, başka adları, #/hesap/ayar-<kimlik>, sayfadaki yeri, koşul]
const TEL = !!window.Native;
const AYARLAR = [
  ['E-posta ve şifre', 'Giriş bilgilerini değiştir', 'hesap giriş parola kullanıcı adı', 'giris', '#acct'],
  ['Siteye özel şifreler', 'Şifresi farklı olan siteler', 'ubs uzak webmail piazza farklı parola', 'site-sifre', '#acct details.site-pw'],
  ['Kayıtlı bilgileri sil', 'E-posta ve şifreyi bu cihazdan sil', 'çıkış yap hesabı kaldır unut beni hatırla logout', 'bilgi-sil', '[data-forget]'],
  ['Oturumlar', 'Hangi siteye girildiği, yeniden giriş', 'site durumu bağlantı açık kapalı', 'oturumlar', '#acct-sessions'],
  ['Oturumları açık tut', 'Arka planda düzenli sorgu', 'keep alive bildirim', 'acik-tut', '[data-sec=keepAlive]'],
  ['Tüm oturumları sil', 'Çerezleri ve oturum verilerini sil', 'çıkış yap logout temizle', 'oturum-sil', '[data-logout=all]'],
  ['Giriş PIN\'i', 'Uygulama açılırken PIN istensin', 'kilit güvenlik parola ekran kilidi', 'pin', '[data-pin-form]'],
  ['Hareketsizlikte kilitle', 'PIN açıkken kendiliğinden kilitlenme', 'kilit süre güvenlik', 'kilit-sure', '[data-lock-idle], [data-pin-form]'],
  ['Uygulamayı kapat', 'Tamamen kapat', 'çıkış tepsi durdur', 'kapat', '[data-shutdown]', () => !TEL],
  ['Arka planda yapılanlar', 'Hangi iş ne sıklıkta çalışıyor', 'görev zamanlayıcı kontrol', 'arka-plan', '.sec-jobs'],
  [TEL ? 'Telefon bildirimi' : 'Masaüstü bildirimi', 'Piazza ve Uzak\'taki yeni içerikler', 'bildirim aç kapat uyarı', 'bildirim', '[data-notif=toast]'],
  ['Bildirim e-postası', 'Yenilikler okul adresine de gelsin', 'mail özet', 'bildirim-posta', '[data-notif=mail]'],
  ['Sınav hatırlatmaları', 'Sınavından bir gün önce', 'final ara sınav bütünleme uyarı bildirim', 'sinav-hatirlat', '[data-notif=sinav]'],
  ['Akademik takvim hatırlatmaları', 'Kayıt, ekle-sil ve başvuru tarihleri', 'son gün uyarı bildirim', 'takvim-hatirlat', '[data-notif=takvim]'],
  ['Bildirim rozetleri', 'Uzak ve Piazza işaretlerinin biçimi ve rengi', 'zil sayı simge renk tasarım turuncu mavi', 'rozet', '.bd-ayar'],
  ['Deneme bildirimi', 'Bildirimler çalışıyor mu?', 'test', 'bildirim-dene', '[data-notif-test]'],
  ['Pil kısıtlaması', 'Bildirimler gecikmesin', 'batarya optimizasyon izin', 'pil', '.phone-set', () => TEL],
  ['Gönderimi geciktir', 'Gönderilen postayı geri alabilme süresi', 'geri al webmail e-posta', 'wm-gecikme', '[data-wm-delay]'],
  ['Okunan e-postaları sil', 'Belirli süre sonra Çöp\'e taşı', 'otomatik silme webmail temizle', 'wm-sil', '[data-wm-auto]'],
  ['Bildirim e-postalarını sil', 'Uygulamanın gönderdiği özetler', 'otomatik silme webmail', 'wm-bildirim', '[data-wm-notif]'],
  ['Gereksiz e-postaları anında sil', 'Yabancı Diller giriş uyarıları', 'new sign in otomatik silme webmail', 'wm-anlik', '[data-wm-instant]'],
  ['Piazza e-postalarını anında sil', 'Yeni gönderi e-postaları', 'otomatik silme webmail', 'wm-piazza', '[data-wm-instant-pz]'],
  ['Çöp kutusunu boşalt', 'Süresi dolanlar kalıcı silinsin', 'otomatik silme webmail', 'wm-cop', '[data-wm-purge]'],
  ['Görünüm', 'Temalar: Normal, Kampüs, Sabah, Sahne, Komuta', 'tema karanlık aydınlık mod koyu gece renk arayüz yazı tipi düzen', 'gorunum', '.arayuz-sec'],
  ['Ana Sayfa\'da son kullanılanlar', 'Son açtığın sayfaların kısayolları', 'göster gizle kaldır kısayol geçmiş', 'son-kullanilan', '[data-son-goster]'],
];
// Sayfaların başka adları (aranınca bulunsun)
const SAYFA_K = { anasayfa: 'başlangıç özet home', sinav: 'vize final bütünleme sınav yeri derslik ara sınav', webmail: 'e-posta mail gelen kutusu yıldızlılar gönderilmiş taslak çöp', piazza: 'soru cevap gönderi kaynak forum',
  uzak: 'moodle ders içeriği ödev duyuru uzaktan', ubs: 'üniversite bilgi sistemi transkript ders kaydı belge', uzakydb: 'yabancı diller moodle ingilizce hazırlık', hesap: 'ayarlar seçenekler tercihler profil şifre',
  'profil/bilgilerim': 'öğrenci numarası danışman bölüm sınıf kimlik adres telefon ev iletişim', 'profil/notlar': 'harf notu puan başarı', 'profil/program': 'haftalık saat derslik', 'profil/ortalama': 'gno gano yano hesaplama simülasyon transkript plan hedef', 'profil/mufredat': 'zorunlu seçmeli kredi akts mezuniyet',
  'profil/ortak': 'staj oeg işyeri', 'profil/yabanci-dil': 'iyd almanca fransızca ispanyolca', 'profil/odeme': 'harç ücret burs taksit borç', 'donem/derslerim': 'aldığım dersler', 'donem/program': 'haftalık ders programı saat derslik bugün',
  'arsiv/ders': 'ders içeriği önkoşul kredi akts açıldığı dönemler hoca ortalama katalog', 'ekstra/acilan': 'şube ders programı oluştur kombinasyon çakışma plan kayıt hoca', 'ekstra/rezervasyon': 'kütüphane grup çalışma odası müzik stüdyosu', 'ekstra/takvim': 'kayıt haftası ekle sil son gün tatil dönem başlangıcı', 'ekstra/kadro': 'öğretim üyesi profesör ofis e-posta hoca',
  'ekstra/yabanci-diller': 'hazırlık muafiyet almanca', 'ekstra/mevzuat': 'yönetmelik yönerge kural madde kanun', 'ekstra/duyurular': 'öğrenci işleri haber', 'ekstra/cap': 'çift anadal yandal staj öğrenim hareketliliği erasmus başvuru mezun', 'arsiv/topluluk': 'ders arşivi çıkmış sorular sınavlar notlar ödev lab kitap tobbetu bilgisayar topluluğu drive',
  'hakkinda/hakkimizda': 'sürüm güncelleme denetle açık kaynak github', 'hakkinda/sss': 'yardım soru', 'geri-bildirim': 'öneri hata bildir iletişim şikayet', 'hakkinda/siteler': 'bağlantılar adres', 'hakkinda/sorumluluk': 'lisans kütüphane koşullar gizlilik' };
let araYerel = null;                       // { misafir, dizin }
function araDizin() {
  const g = isGuest();
  if (araYerel?.misafir === g) return araYerel.dizin;
  const nav = navNow().filter(n => n.id !== 'ara'), l = [];
  for (const n of nav) {
    if (!n.items) { l.push({ g: 'sayfa', t: n.label, a: '', k: SAYFA_K[n.id], h: '#/' + n.id, ic: n.icon, oncelik: 6 }); continue; }
    for (const [id, label, ic] of n.items) l.push({ g: 'sayfa', t: label, a: n.label, k: SAYFA_K[`${n.id}/${id}`], h: `#/${n.id}/${id}`, ic: ic || n.icon, oncelik: 6 });
  }
  l.push({ g: 'sayfa', t: 'Gelişmiş takvim', a: 'Akademik Takvim', k: 'deneysel ay hafta etkinlik ekle ajanda ics google takvim calendar apple outlook dışa aktar', h: '#/ekstra/takvim/gelismis', ic: 'calendar', oncelik: 4 });
  l.push({ g: 'sayfa', t: 'Bilgi gönder', a: 'Ders Bilgisi', k: 'katkı veri ekle düzelt', h: '#/arsiv/ders/gonder', ic: 'send', oncelik: 2 });
  if (!g) for (const [t, a, k, id, , kosul] of AYARLAR) if (!kosul || kosul()) l.push({ g: 'ayar', t, a, k: k + ' ayar', h: '#/hesap/ayar-' + id, ic: 'settings', oncelik: 4 });
  if (!IS_PLAY) l.push({ g: 'ayar', t: 'Güncellemeleri denetle', a: 'Hakkımızda', k: 'yeni sürüm güncelle ayar', h: '#/hakkinda/hakkimizda', ic: 'download', oncelik: 2 });
  SSS.forEach(([q, a], i) => l.push({ g: 'sss', t: q, a, h: '#/hakkinda/sss/' + i, ic: 'help' }));
  for (const [grup, list] of SITE_LINKS) for (const [ad, url, not] of list) l.push({ g: 'site', t: ad, a: [not, grup].filter(Boolean).join(' · '), k: url.replace(/^https:\/\/|\W+/g, ' '), h: url, ic: 'external' });
  araYerel = { misafir: g, dizin: new Dizin(l) };
  return araYerel.dizin;
}
const ARA_GRUP = { sayfa: ['Sayfalar', 'star'], ayar: ['Ayarlar', 'settings'], ders: ['Derslerin', 'calendar'], sinav: ['Sınavların', 'clipboard'], icerik: ['Ders içerikleri', 'file-text'], posta: ['E-postalar', 'mail'], yanit: ['Mevzuat: hızlı yanıtlar', 'scale'],
  mevzuat: ['Mevzuat maddeleri', 'scale'], takvim: ['Akademik takvim', 'calendar'], arsiv: ['Ders arşivi', 'archive'], acilan: ['Açılan dersler', 'book'], dersbilgi: ['Ders bilgisi', 'info'], hoca: ['Ders hocaları', 'user'], kadro: ['Akademik kadro', 'users'], ubs: ['UBS sayfaları', 'landmark'], sss: ['Sık sorulanlar', 'help'], site: ['Okulun siteleri', 'external'] };
function araSatir(x, q) {
  const ic = x.ic || (x.g === 'arsiv' ? (x.klasor ? 'folder' : /\.pdf$/i.test(x.t) ? 'file-text' : /\.zip$/i.test(x.t) ? 'archive' : 'file') : ARA_GRUP[x.g]?.[1] || 'dot');
  const alt = [x.ust, x.a].filter(Boolean).join(' · ');
  const ic2 = `${icon(ic)}<span class="ara-t"><b>${vurgula(x.t, q, esc)}</b>${alt ? `<span class="muted small">${vurgula(alt, q, esc)}</span>` : ''}</span>`;
  const dosya = x.dosya ? '/api/file/arsiv?id=' + encodeURIComponent(x.dosya) : x.ac;
  if (dosya) return `<div class="ara-s"><button type="button" class="ara-m" data-file="${esc(dosya)}" data-title="${esc(x.t)}">${ic2}</button><a class="btn ghost" href="${esc(x.h)}" aria-label="Bulunduğu yeri aç: ${esc(x.t)}">${icon('folder')}<span class="ara-yer">Bulunduğu yer</span></a></div>`;
  return `<div class="ara-s"><a class="ara-m" href="${esc(x.h)}"${/^https/.test(x.h) ? ' target="_blank" rel="noopener"' : ''}>${ic2}</a></div>`;
}
const ARA_ONCE = { ders: 9, sinav: 7, sayfa: 6, ayar: 4, yanit: 4 };
let ara = { q: '', sonuc: [], bekleyen: 0, grup: '' }, araSeq = 0, araTimer = null, araMv = null;
const araSonlar = () => { const l = stored('son-aramalar', []); return Array.isArray(l) ? l : []; };
const araHatirla = q => { q = q.trim(); if (q.length > 1) store('son-aramalar', [q, ...araSonlar().filter(x => x !== q)].slice(0, 6)); };
const ARA_ORNEK = () => (isGuest() ? ['BİL 212 final', 'dönem izni', 'ekle-sil'] : ['BİL 212 final', 'karanlık mod', 'dönem izni', 'ekle-sil', 'PIN']);
function araCiz() {
  const box = document.getElementById('ara-out');
  if (!box) return;
  const q = ara.q.trim();
  if (q.length < 2) {
    const son = araSonlar(), cip = l => `<div class="chips">${l.map(s => `<button type="button" class="chip" data-ara-soz="${esc(s)}">${esc(s)}</button>`).join('')}</div>`;
    box.innerHTML = (son.length ? `<h2>Son aramalar <button type="button" class="btn ghost ara-tem" data-ara-temizle>Temizle</button></h2>${cip(son)}` : '') + `<h2>Örnek</h2>${cip(ARA_ORNEK())}`;
    return;
  }
  const l = eksiksiz(ara.sonuc), m = new Map();
  const sira = x => x.puan + (ARA_ONCE[x.g] ?? 0);                      // kendi derslerin, sınavların ve sayfalar üstte
  for (const x of [...l].sort((a, b) => sira(b) - sira(a))) { if (!m.has(x.g)) m.set(x.g, []); m.get(x.g).push(x); }
  if (ara.grup && !m.has(ara.grup) && !ara.bekleyen) ara.grup = '';
  const bekle = ara.bekleyen ? `<p class="muted small" role="status">${icon('loader', 'spin')} ${ara.mv ? 'Mevzuat maddelerinde aranıyor… (ilk aramada 20 saniye kadar sürebilir)' : 'Aranıyor…'}</p>` : '';
  const cips = m.size > 1 ? `<div class="tabs ara-g">${[['', 'Tümü', l.length], ...[...m].map(([g, x]) => [g, ARA_GRUP[g][0], x.length])].map(([g, ad, n]) =>
    `<button type="button" data-ara-grup="${g}" aria-pressed="${g === ara.grup}" class="${g === ara.grup ? 'on' : ''}">${ad} <small>${n}</small></button>`).join('')}</div>` : '';
  const goster = ara.grup && m.has(ara.grup) ? [[ara.grup, m.get(ara.grup)]] : [...m];
  const e = encodeURIComponent(q), baska = [['#/ekstra/mevzuat/ara/' + e, 'Mevzuatta', 'scale'], ['#/ekstra/kadro/ara/' + e, 'Akademik kadroda', 'users'], ['#/ekstra/acilan/ara/' + e, 'Açılan derslerde', 'book'], ['#/arsiv/ders/ara/' + e, 'Ders bilgisinde', 'info']];
  // Geç gelen sonuçlar eklenirken klavyeyle seçilmiş sonuç seçili kalsın
  const odak = box.contains(document.activeElement) ? document.activeElement.getAttribute('href') ?? document.activeElement.dataset.file : null;
  if (odak) setTimeout(() => [...box.querySelectorAll('.ara-m')].find(x => (x.getAttribute('href') ?? x.dataset.file) === odak)?.focus({ preventScroll: true }), 0);
  box.innerHTML = cips + (l[0]?.eksik ? '<p class="muted small">Bütün sözler bir arada bulunamadı; en yakın sonuçlar:</p>' : '') +
    (goster.length ? goster.map(([g, x]) => { const n = ara.grup ? 100 : 4;
      return `<section><h2>${ARA_GRUP[g][0]}</h2><div class="card ara-l">${x.slice(0, n).map(s => araSatir(s, q)).join('')}${x.length > n ? `<button type="button" class="ara-hepsi" data-ara-grup="${g}">Tümünü göster (${x.length})</button>` : ''}</div></section>`; }).join('')
      : ara.bekleyen ? '' : `<div class="card msg">“${esc(q)}” için sonuç yok. Daha kısa ya da farklı bir söz dene.</div>`) + bekle +
    `<h2>Şurada da ara</h2><div class="chips">${baska.map(([h, t, ic]) => `<a class="chip" href="${h}">${icon(ic, 'sm')}${t}</a>`).join('')}</div>` +
    (isGuest() ? '' : '<p class="muted small">Uzak, Piazza ve Webmail\'de daha önce açtığın ders ve klasörler aranır.</p>');
}
function araYap(q) {
  const my = ++araSeq;
  clearTimeout(araTimer); clearTimeout(araMv);
  const s = q.trim();
  if (s !== ara.q.trim()) ara.grup = '';
  ara = { ...ara, q, mv: false, bekleyen: s.length < 2 ? 0 : 1, sonuc: s.length < 2 ? [] : araDizin().ara(s, { enCok: 40 }) };
  araCiz();
  if (s.length < 2) return;
  const bitti = (ekle, kalan) => { if (my !== araSeq) return false; ara.sonuc = ara.sonuc.concat(ekle); ara.bekleyen = kalan; araCiz(); return true; };
  araTimer = setTimeout(async () => {
    const j = await api('ara?q=' + encodeURIComponent(s)).catch(() => null);
    const mv = s.length >= 3;
    ara.mv = mv;
    if (!bitti(j?.sonuc ?? [], mv ? 1 : 0) || !mv) return;
    // Mevzuat metinleri: yazma durunca. Puanı ayrı ölçekte olduğundan başlık eşleşmelerinin altına oturtulur.
    araMv = setTimeout(async () => {
      const m = await api('mevzuat-ara?q=' + encodeURIComponent(s)).catch(() => null);
      bitti((m?.results ?? []).slice(0, 40).map((h, i) => ({ g: 'mevzuat', t: h.doc + (h.a ? ` · ${artLabel(h.a)}${h.t ? ' ' + h.t : ''}` : ''), a: h.snippet, h: mvHref(h.id, h.a ?? (h.b != null ? 'p' + h.b : '')), puan: 9 - i / 20 })), 0);
    }, 450);
  }, 120);
}
let araIsindi = false;
function viewAra(r, ctx) {
  const q = r.param ?? '';
  ctx.after = () => {
    const i = document.getElementById('ara-q'), yaziyor = document.activeElement === i && !!i.value;
    if (!yaziyor) i.value = q;                                   // çubukta yazan kişinin sözü ezilmez
    if (!yaziyor && (!q || !TEL)) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); }
    araYap(yaziyor ? i.value : q);
    if (!araIsindi) { araIsindi = true; fetch('/api/mevzuat-ara?q=').catch(() => {}); }        // mevzuat metinleri arka planda hazırlansın (ilk aramada beklenmesin)
  };
  return '<h1 class="ara-h">Ara</h1><div id="ara-out" aria-live="polite"></div>';
}
// Üstteki arama çubuğu her sayfada durur (#ust, sayfa değişince yeniden çizilmez). Dokununca ya da yazınca sonuç sayfası açılır, geri tuşu önceki sayfaya döner.
const $ust = document.getElementById('ust');
$ust.innerHTML = `<button type="button" class="ust-menu" data-drawer aria-label="Menü" aria-expanded="false" aria-controls="drawer">${icon('menu')}</button>
  <label class="ara-kutu">${icon('search')}<input id="ara-q" type="search" aria-label="Bütün uygulamada ara" autocomplete="off" enterkeyhint="search"><kbd aria-hidden="true">Ctrl K</kbd></label>`;
let araOnce = false;                       // arama bu oturumda başka bir sayfadan açıldı mı (Escape oraya döner)
let sonAra = false;
const aramada = () => /^#\/ara(\/|$)/.test(location.hash);
function ustGuncelle(ara) {
  const i = document.getElementById('ara-q');
  i.placeholder = isGuest() ? 'Ders, hoca, mevzuat, dosya ara…' : 'Ders, not, ayar, mevzuat, dosya ara…';
  if (!ara) { if (sonAra) i.blur(); i.value = ''; araOnce = false; }
  sonAra = ara;
}
function araAc(q = '') {
  araOnce = true;
  location.hash = '#/ara' + (q.trim() ? '/' + encodeURIComponent(q.trim()) : '');
}
$ust.addEventListener('click', e => {
  // Yazılmakta olan bir metin varsa çubuğa dokunmak sayfadan çıkarmaz; arama yazınca açılır
  if (e.target.id === 'ara-q' && !aramada() && ![...$view.querySelectorAll('textarea')].some(t => t.value !== t.defaultValue)) araAc(e.target.value);
});
$ust.addEventListener('input', e => {
  if (e.target.id !== 'ara-q') return;
  const q = e.target.value;
  if (!aramada()) return q.trim() ? araAc(q) : undefined;
  history.replaceState(history.state, '', '#/ara' + (q.trim() ? '/' + encodeURIComponent(q.trim()) : ''));     // geri dönünce aynı sonuçlar
  lastPage = prevHash = location.hash;
  araYap(q);
});
document.addEventListener('keydown', e => {
  const s = [...$view.querySelectorAll('#ara-out .ara-m')], i = s.indexOf(document.activeElement), kutu = e.target.id === 'ara-q';
  if (!kutu && i < 0) return;
  if (e.key === 'Escape' && aramada()) { document.activeElement.blur(); if (araOnce) history.back(); return; }
  if (e.key === 'Enter' && kutu) { e.preventDefault(); araHatirla(e.target.value); if (TEL) e.target.blur(); else s[0]?.focus(); }
  if (e.key === 'ArrowDown' && s.length) { e.preventDefault(); s[Math.min(i + 1, s.length - 1)].focus(); }
  if (e.key === 'ArrowUp' && !kutu) { e.preventDefault(); (i ? s[i - 1] : document.getElementById('ara-q')).focus(); }
});
$view.addEventListener('click', e => {
  if (e.target.closest('#ara-out .ara-m')) araHatirla(ara.q);
  const g = e.target.closest('[data-ara-grup]');
  if (g) { ara.grup = g.dataset.araGrup; araCiz(); return window.scrollTo(0, 0); }
  const s = e.target.closest('[data-ara-soz]');
  if (s) { const i = document.getElementById('ara-q'); i.value = s.dataset.araSoz; i.dispatchEvent(new Event('input', { bubbles: true })); return; }
  if (e.target.closest('[data-ara-temizle]')) { store('son-aramalar', []); araCiz(); }
}, true);
// Her yerden: Ctrl+K ya da "/"
document.addEventListener('keydown', e => {
  const k = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k', bol = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input, textarea, select, [contenteditable]');
  if ((!k && !bol) || document.body.matches('.welcome, .locked') || document.querySelector('dialog[open], [role=dialog][aria-modal=true]')) return;
  e.preventDefault();
  const i = document.getElementById('ara-q');
  i.focus(); i.select();
  if (!aramada()) araAc();
});
// Aramadan gelinen ayar (#/hesap/ayar-<kimlik>): yerine kaydırılır ve basılana kadar vurgulanır. Webmail ayarları sonradan geldiği için beklenir.
function ayaraGit(id, tries = 0) {
  const a = AYARLAR.find(x => x[3] === id), el = a && $view.querySelector(a[4]);
  if (!el) {
    if (a && tries < 40 && document.getElementById('wm-settings')) return setTimeout(() => ayaraGit(id, tries + 1), 150);
    if (a) (document.getElementById('wm-settings-h') && id.startsWith('wm-') ? document.getElementById('wm-settings-h') : $view.querySelector('h1'))?.scrollIntoView({ block: 'start' });
    return;
  }
  if (el.matches('details')) el.open = true;
  const kutu = el.closest('label.check, .wm-opt') ?? el;
  kutu.scrollIntoView({ block: 'center' });
  kutu.classList.add('nt-hl');
  setTimeout(() => document.addEventListener('pointerdown', () => kutu.classList.remove('nt-hl'), { once: true, capture: true }), 300);
}
// ---------- Arama sonu ----------

// ---------- UBS ----------
// #/ubs → ana sayfa; #/ubs/<kodlanmış yol> → menüdeki sayfanın okunur hali (sunucu "Etiket : değer" satırlarını bilgi
// listesine, ızgaraları tablolara, sekmeli sayfaları sekmelere çevirir). Sekme değiştirmek yeni istek atmaz.
// Formlardaki düğmeler sayfanın kendi geri gönderimini yapar; okula bir şey gönderen düğmeler iki tıklamayla onaylanır.
// Her sayfanın "PDF olarak aç" düğmesi sunucuda kendi şablonumuzla üretilen PDF'i açar.
const ubsNames = {};             // menü yolu -> adı (dış siteye yönlenen sayfaların başlığı için)
const ubsLive = {};              // yol -> son geri gönderimin döndürdüğü sayfa (başka sayfaya geçince silinir)
const ubsTab = {};               // yol -> seçili sekme
let ubsMsg = null;               // { path, list } geri gönderimden sonra okulun gösterdiği uyarılar

async function viewUbs(r, ctx) {
  if (r.param) return viewUbsPage(r.param, ctx);
  const u = await api('ubs');
  u.menu.forEach(g => g.items.forEach(i => { ubsNames[i.path] = i.name; }));
  // Tek sütunlu liste: "Öğrenci" grubu en üstte ve belirgin; diğer gruplar altta, katlanabilir. Duyuru/mesaj tek satırda.
  const ubsIcon = n => (/transkript|başarı/i.test(n) ? 'file-text' : /program/i.test(n) ? 'calendar' : /kayıt|seçme/i.test(n) ? 'pencil'
    : /müfredat/i.test(n) ? 'book' : /duyuru|ödev/i.test(n) ? 'megaphone' : /bilgi/i.test(n) ? 'user' : /belge|başvuru/i.test(n) ? 'clipboard'
    : /konuk|yurt/i.test(n) ? 'home' : /ortak eğitim/i.test(n) ? 'landmark' : 'file');
  const item = i => `<a class="ubs-item" href="#/ubs/${encodeURIComponent(i.path)}">${icon(ubsIcon(i.name))}<span>${esc(i.name)}</span>${icon('chevron-right', 'go')}</a>`;
  const [main, ...rest] = u.menu;
  const status = `<div class="ubs-status"><span class="pill ${u.unread ? 'info' : 'gray'}">${icon('mail')}${u.unread} okunmamış mesaj</span>
    <span class="pill ${u.announcements.length ? 'info' : 'gray'}">${icon('megaphone')}${u.announcements.length ? `${u.announcements.length} duyuru` : 'Duyuru yok'}</span></div>` +
    (u.announcements.length ? `<div class="card ubs-ann">${u.announcements.map(a => `<p>${esc(a)}</p>`).join('')}</div>` : '');
  return header('UBS', u.name) + status +
    (main ? `<section class="ubs-group main"><h2>${esc(main.group)} <span class="muted small">en çok kullanılanlar</span></h2><div class="ubs-list card">${main.items.map(item).join('')}</div></section>` : '') +
    rest.map(g => `<details class="ubs-group"><summary><h2>${esc(g.group)}</h2><span class="muted small">${g.items.length} işlem</span></summary>
      <div class="ubs-list card">${g.items.map(item).join('')}</div></details>`).join('');
}

async function viewUbsPage(path, ctx) {
  for (const k of Object.keys(ubsLive)) if (k !== path) delete ubsLive[k];
  if (ubsMsg && ubsMsg.path !== path) ubsMsg = null;
  const p = ubsLive[path] ?? await api('ubs-page?path=' + encodeURIComponent(path));
  const back = '<p><a href="#/ubs">← UBS</a></p>';
  const title = p.title || ubsNames[path] || 'UBS';
  if (p.kind === 'external') return back + header(ubsNames[path] || 'UBS') + `<div class="card msg">Bu sayfa okulun başka bir sitesinde (${esc(p.host)}) açılıyor.<br>
    <a class="btn" href="${esc(p.external)}" target="_blank" rel="noopener">Yeni sekmede aç</a></div>`;
  if (p.kind === 'notice') return back + header(ubsNames[path] || title) + `<div class="card notice ${p.open ? 'open' : ''}">
    <b>${p.open ? 'Ders kayıtlanma açık' : 'Ders kayıtlanma kapalı'}</b><p>${esc(p.message)}</p>
    ${p.url ? `<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">Ders kayıtlanmayı UBS'de aç</a>` : ''}</div>`;
  const tools = `<div class="u-tools"><button class="pdfb" data-ubs-doc="${esc(path)}" data-title="${esc(title)}">PDF olarak aç</button></div>`;
  // Okulun doğrudan PDF verdiği sayfalar (ör. Müfredat): görüntüleyici sayfa açılınca kendiliğinden açılır
  if (p.kind === 'pdf') {
    ctx.after = () => showPdf('/api/file/ubs-doc?path=' + encodeURIComponent(path), ubsNames[path] || p.title);
    return back + header(ubsNames[path] || p.title) + `<div class="card msg">Bu bölüm okulun sisteminden PDF olarak geliyor.<br>
      <button class="pdfb" data-ubs-doc="${esc(path)}" data-title="${esc(ubsNames[path] || p.title)}">PDF'i aç</button></div>`;
  }
  if (p.kind === 'transcript') return back + header('Transkript', p.date ? `Başarı Durum Belgesi · ${p.date}` : 'Başarı Durum Belgesi') + tools + transcriptView(p);
  const msgs = ubsMsg?.list.length ? `<div class="banner">${ubsMsg.list.map(esc).join('<br>')}</div>` : '';
  const tab = p.tabs.length ? (p.tabs.find(t => t.title === ubsTab[path]) ?? p.tabs[0]) : null;
  const bar = tab ? `<div class="tabs">${p.tabs.map(t => `<button data-utab="${esc(t.title)}" class="${t === tab ? 'on' : ''}">${esc(t.title)}</button>`).join('')}</div>` : '';
  return back + header(title) + tools + msgs + `<div class="u-page" data-u-path="${esc(path)}">${p.html ? `<div class="card">${p.html}</div>` : ''}${bar}${
    tab ? `<div class="card">${tab.html}</div>` : ''}</div>`;
}

// Transkript: özet, öğrenci bilgileri, en yeni dönem üstte olacak şekilde dönemler.
function transcriptView(t) {
  const stat = (label, value) => `<div class="card"><span class="muted">${label}</span><b>${esc(value)}</b></div>`;
  const sum = `<div class="t-sum">${stat('GANO', t.gano || '—')}${t.totals ? stat('Alınan kredi / AKTS', `${t.totals.credit} / ${t.totals.ects}`) +
    stat('Tamamlanan kredi / AKTS', `${t.totals.doneCredit} / ${t.totals.doneEcts}`) : ''}</div>`;
  const info = `<div class="card"><dl class="u-kv">${t.info.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v || '—')}</dd></div>`).join('')}</dl></div>`;
  const terms = [...t.terms].reverse().map(s => {
    const graded = s.courses.some(c => c.grade);
    const foot = s.term ? `<div class="t-foot"><span>Dönem: <b>${graded ? `YANO ${esc(s.term.yano)}` : 'notlar henüz girilmedi'}</b> · ${esc(s.term.credit)} kredi / ${esc(s.term.ects)} AKTS</span>
      ${s.total ? `<span>Birikimli: <b>GANO ${esc(s.total.gano)}</b> · tamamlanan ${esc(s.total.doneCredit)} kredi / ${esc(s.total.doneEcts)} AKTS</span>` : ''}</div>` : '';
    return `<h2>${esc(s.name)}</h2><div class="card">${table([['Kod', c => `<b>${esc(c.code)}</b>`], ['Ders', c => esc(c.name)],
      ['Kredi', c => esc(c.credit)], ['AKTS', c => esc(c.ects)], ['Not', c => gradeChip(c.grade)], ['', c => `<span class="muted small">${esc(c.note)}</span>`]], s.courses)}${foot}</div>`;
  }).join('');
  const prep = t.prep.length ? `<h2>Hazırlık</h2><div class="card">${table([['Kod', c => `<b>${esc(c.code)}</b>`], ['Ders', c => esc(c.name)],
    ['Puan', c => esc(c.score)], ['Not', c => gradeChip(c.grade)], ['Durum', c => esc(c.status)]], t.prep)}</div>` : '';
  return sum + info + terms + prep;
}

// Formdaki denetimlerin değerleri (görünen sekme dahil); onay kutusu true/false, seçenek düğmesi seçili değer.
function ubsFields(box) {
  const f = {};
  box.querySelectorAll('[name]').forEach(el => {
    if (el.type === 'checkbox') f[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) f[el.name] = el.value; }
    else f[el.name] = el.value;
  });
  return f;
}

// Düğme (auto=false): ilk tıklama onay sorar, ikincisi gönderir. Otomatik gönderilen seçim/onay kutusu (auto=true): hemen.
async function ubsAction(el, auto = false) {
  const box = el.closest('[data-u-path]');
  if (!box) return;
  if (!auto && !el.dataset.armed) {
    el.dataset.armed = '1';
    el.dataset.label = el.textContent;
    el.textContent = `${el.dataset.uConfirm || 'Okula gönderilecek. Onaylıyor musunuz?'} → ${el.dataset.label}`;
    el.classList.add('armed');
    setTimeout(() => { if (el.isConnected && el.dataset.armed) { delete el.dataset.armed; el.textContent = el.dataset.label; el.classList.remove('armed'); } }, 10_000);
    return;
  }
  const path = box.dataset.uPath;
  el.disabled = true;
  const how = el.dataset.uSubmit ? { submit: el.dataset.uSubmit } : { target: el.dataset.uTarget || el.dataset.uAuto, argument: el.dataset.uArg || '' };
  const r = await post('/api/ubs/postback', { path, fields: ubsFields(box), ...how });
  const j = await r.json().catch(() => ({}));
  el.disabled = false;
  if (!r.ok) return toast(j.error || 'İşlem yapılamadı');
  if (j.kind === 'file') return showFile(`/api/file/ubs-temp?id=${encodeURIComponent(j.file.id)}`, j.file.name, /pdf/i.test(j.file.type) ? 'pdf' : '');
  ubsLive[path] = j;
  ubsMsg = { path, list: j.messages || [] };
  render();
}

// ---------- UZAKYDB ----------
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${m} dk önce` : m < 1440 ? `${Math.round(m / 60)} sa önce` : `${Math.round(m / 1440)} gün önce`; };
const ext = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
const MOD = { assign: 'Ödev', resource: 'Dosya', quiz: 'Sınav', forum: 'Forum', url: 'Bağlantı', page: 'Sayfa', folder: 'Klasör', attendance: 'Yoklama' };

// #/uzakydb → dersler (tek ders varsa doğrudan o dersin içeriği); #/uzakydb/<ders> → dersin notları ve içeriği (Uzak'taki gibi).
// Hiçbir öğe okulun sitesine götürmez: dosyalar görüntüleyicide, etkinlik sayfaları (ödev, forum…) ve notlar yerinde açılır.

// Dersin içeriği: en üstte Notlar (Moodle not raporu, açınca yüklenir), sonra haftalar/konular.
const ydbCourse = async c => `<div class="card mitems">${lazy(`mpage:uzakydb:/grade/report/user/index.php?id=${c.id}`,
  `${icon('clipboard')}<span>Notlar</span>`, 'mi')}</div>` + await courseUzak({ uzak: { id: c.id } }, { site: 'uzakydb' });
async function viewUzakydb(r, ctx) {
  const y = await api('uzakydb');
  if (r?.param) {
    const c = y.courses.find(x => String(x.id) === r.param) ?? { id: r.param, name: 'Ders' };
    const back = y.courses.length > 1 ? '<p><a href="#/uzakydb">← UZAKYDB</a></p>' : '';
    return back + header(c.name, c.category || '') + await ydbCourse(c);
  }
  if (ctx) ctx.after = loadYdbExtra;
  // Tek ders varsa liste yerine doğrudan dersin içeriği açılır
  if (y.courses.length === 1) {
    const c = y.courses[0];
    return header(c.name, `UZAKYDB · ${c.category || 'Yabancı Diller'}`) + `<div id="ydb-extra"></div>` + await ydbCourse(c);
  }
  return header('UZAKYDB', 'Yabancı Diller') + `<div id="ydb-extra"></div>` +
    `<h2>Derslerim</h2><div class="list">${y.courses.map(c => `<a class="card course-row" href="#/uzakydb/${c.id}"><span><b>${esc(c.name)}</b>
      <span class="muted small">${esc(c.category)}</span></span></a>`).join('')
      || '<div class="card msg">Ders yok.</div>'}</div>`;
}

// ---------- Webmail ----------
// Okundu/okunmadı durumu okulun sunucusuyla eşzamanlıdır: açılan e-posta orada da okundu olur, işaretler oraya yazılır,
// başka yerden (okulun Webmail'i, telefon) yapılan değişiklikler liste her açıldığında gelir.
// #/webmail → klasör; #/webmail/yeni, #/webmail/<yanit|tumu|ilet>/<uid>/<klasör> → posta yazma.
const mailBody = {};             // "kutu:uid" -> e-posta (bu oturumda bir kez çekilir)
const TRASH = 'Trash';

// ---------- Webmail: yıldızlar, Yıldızlılar görünümü, otomatik silme düğmeleri (fork D) ----------
// state.mbox '__starred' iken Yıldızlılar (bütün klasörlerdeki yıldızlı e-postalar) gösterilir; her e-posta kendi klasörüyle
// işlenir (mboxOf). Otomatik silme açıksa Gelen kutusundaki okunmuş e-postaların altında "Otomatik silinmesin" düğmesi çıkar (basılı = korunur).
const STARRED = '__starred';
const mailMbox = {};             // uid -> e-postanın klasörü (son listeden)
const mboxOf = uid => mailMbox[uid] || (state.mbox === STARRED ? 'INBOX' : state.mbox);
let mailAuto = null;             // otomatik silme açıksa uid -> { exempt, starred, dueAt } (son listeden)
const hoursLeft = t => { const h = Math.max(0, Math.ceil((t - Date.now()) / 3600e3)); return h ? `${h} sa sonra` : 'bir sonraki turda'; };

// İstenmeyen (Junk/Spam) klasörü gösterilmez
const isJunk = f => /^(INBOX[./])?(Junk|Spam)$/i.test(f.id) || /^(İstenmeyen|Junk|Spam)/i.test(f.name);
// Gönderilecekler: gönderilmeyi bekleyen (geri alınabilir) e-postalar, sunucudaki kuyruktan
const QUEUE = '__queue';
async function mailQueue() {
  const r = await post('/api/webmail/queue').catch(() => null);
  if (!r?.ok) return [];
  const j = await r.json(), skew = (j.now ?? Date.now()) - Date.now();      // sunucu ile arayüzün saati farklıysa
  return j.items.map(x => ({ ...x, at: x.at - skew }));
}
async function viewWebmail(r, ctx) {
  // #/webmail/ileti/<uid>/<klasör>: aramadan gelindi, e-posta listede açılır
  const ileti = r.param?.match(/^ileti\/([^/]+)\/(.+)$/);
  if (ileti) {
    state.mbox = ileti[2];
    history.replaceState(history.state, '', '#/webmail');
    r = { ...r, param: null };
    ctx.after = () => {
      const el = [...$view.querySelectorAll('details[data-mail]')].find(x => x.dataset.mail === ileti[1]);
      if (!el) return toast('E-posta bu klasörün ilk sayfasında yok; taşınmış ya da silinmiş olabilir.');
      el.open = true;
      el.scrollIntoView({ block: 'start' });
    };
  }
  if (r.param) return viewCompose(r);
  const starredView = state.mbox === STARRED, queueView = state.mbox === QUEUE;
  const [m, q] = await Promise.all([api(starredView || queueView ? 'webmail?mbox=INBOX' : 'webmail?mbox=' + encodeURIComponent(state.mbox)).then(x => (starredView ? api('webmail-starred').then(s => ({ ...x, ...s })) : x)), mailQueue()]);
  if (queueView) { m.messages = []; }
  for (const x of m.messages) mailMbox[x.uid] = x.mbox || state.mbox;
  const tab = (id, label, ic = '') => `<button data-tab="mbox:${esc(id)}" class="${id === state.mbox ? 'on' : ''}">${ic}${esc(label)}</button>`;
  const folders = `<div class="tabs">${m.folders.filter(f => !isJunk(f)).map((f, i) => tab(f.id, f.name) + (i === 0 ? tab(STARRED, 'Yıldızlılar', icon('star', 'sm')) + tab(QUEUE, `Gönderilecekler${q.length ? ` (${q.length})` : ''}`, icon('send', 'sm')) : '')).join('')}</div>`;
  if (queueView) {
    if (q.some(x => !x.error)) setTimeout(() => { if (state.mbox === QUEUE && /^#\/webmail\/?$/.test(location.hash)) render(true); }, 1000);
    return `<div class="row"><div>${header('Webmail', 'Gönderilecek e-postalar')}</div><span class="wm-head-actions"><a class="btn primary newmail" href="#/webmail/yeni">${icon('pencil')}Yeni posta</a></span></div>` + folders +
      `<div class="list">${q.map(x => `<div class="card mq"><div class="mq-t"><b>${esc(x.to)}</b><span>${esc(x.subject || '(konu yok)')}</span>
        <span class="small ${x.error ? 'bad' : 'muted'}">${x.error ? `Gönderilemedi: ${esc(x.error)}` : `${leftText(x.at - Date.now())} sonra gönderilecek`}</span></div>
        <div class="mq-a"><button type="button" class="btn" data-mq-undo="${esc(x.qid)}">${icon('reply')}Geri al</button>
        <button type="button" class="btn primary" data-mq-now="${esc(x.qid)}">${icon('send')}${x.error ? 'Yeniden dene' : 'Şimdi gönder'}</button></div></div>`).join('')
        || '<div class="card msg">Bekleyen e-posta yok.</div>'}</div>`;
  }
  const total = (m.rowcount.match(/Toplam:\s*(\d+)/) || [])[1];
  const fname = id => m.folders.find(f => f.id === id)?.name || id;
  mailAuto = m.auto?.enabled ? m.auto.items : null;
  const auto = mailAuto;
  // Satırın en sağındaki Sil: e-postayı açmadan Çöp'e taşır. Çöp'te: Geri getir ve Kalıcı sil (iki tıklama).
  const delBtn = x => `<span class="mrow">${mboxOf(x.uid) === TRASH
    ? `<button class="mdel back" data-mact="restore" data-uid="${esc(x.uid)}" title="Gelen kutusuna geri getir">${icon('reply')}<span>Geri getir</span></button>
       <button class="mdel" data-mact="purge" data-uid="${esc(x.uid)}" title="Kalıcı olarak sil">${icon('trash')}<span>Kalıcı sil</span></button>`
    : `<button class="mdel" data-mact="delete" data-uid="${esc(x.uid)}" title="Çöp kutusuna taşı">${icon('trash')}<span>Sil</span></button>`}</span>`;
  const sub = starredView ? `${m.messages.length} yıldızlı e-posta` : `${m.unread} okunmamış${total ? ` · ${total} ileti` : ''}`;
  return `<div class="row"><div>${header('Webmail', sub)}</div><span class="wm-head-actions"><a class="btn ghost" href="#/hesap" title="Webmail ayarları" data-goto-wmset>${icon('settings')}<span class="full">Ayarlar</span></a>
    <a class="btn primary newmail" href="#/webmail/yeni">${icon('pencil')}Yeni posta</a></span></div>` +
    folders + (m.auto?.enabled ? `<p class="muted small ad-info">Otomatik silme açık: okunan e-postalar ${hoursText(m.auto.afterHours)} sonra Çöp'e taşınır.</p>` : '') +
    `<div class="list">${m.messages.map(x =>
    `<details class="card mail ${x.seen ? '' : 'unread'} ${x.flagged ? 'starred' : ''}" data-mail="${esc(x.uid)}">
      <summary><button class="dot" data-mact="${x.seen ? 'unread' : 'read'}" data-uid="${esc(x.uid)}" title="${x.seen ? 'Okunmadı yap' : 'Okundu yap'}"></button>
        <span class="from">${esc(x.from)}</span><span class="subj">${x.attachment ? icon('paperclip', 'sm') : ''}${esc(x.subject)}${starredView && x.mbox !== 'INBOX' ? ` <span class="pill gray">${esc(fname(x.mbox))}</span>` : ''}</span>
        <span class="muted when">${esc(x.date)}</span>
        <button class="star ${x.flagged ? 'on' : ''}" data-mact="${x.flagged ? 'unflag' : 'flag'}" data-uid="${esc(x.uid)}" title="${x.flagged ? 'Yıldızı kaldır' : 'Yıldızla'}" aria-label="${x.flagged ? 'Yıldızı kaldır' : 'Yıldızla'}">${icon('star')}</button>
        ${delBtn(x)}</summary>
      <div class="mb">${mailBody[mboxOf(x.uid) + ':' + x.uid] ? mailView(mailBody[mboxOf(x.uid) + ':' + x.uid]) : '<p class="muted">Yükleniyor…</p>'}</div></details>`).join('') ||
    `<div class="card msg">${starredView ? 'Yıldızlı e-posta yok. Bir e-postayı yıldızlamak için satırdaki yıldıza dokun.' : 'Bu klasör boş.'}</div>`}</div>`;
}
// ---------- Webmail: yıldızlar … sonu ----------

// Açık e-postanın sağ üstü: yanıt düğmeleri. Sağ altı: otomatik silme korumasını açıp kapatan düğme (Çöp'te geri alma).
const mailTools = e => {
  const at = `${encodeURIComponent(e.uid)}/${encodeURIComponent(mboxOf(e.uid))}`;
  if (/^(INBOX[./])?Drafts$/i.test(mboxOf(e.uid))) return `<div class="mtools"><a class="btn primary" href="#/webmail/taslak/${at}">${icon('pencil')}<span>Taslağı düzenle</span></a></div>`;
  return `<div class="mtools">
    <a class="btn" href="#/webmail/yanit/${at}">${icon('reply')}<span>Yanıtla</span></a><a class="btn" href="#/webmail/tumu/${at}">${icon('reply-all')}<span>Tümünü yanıtla</span></a>
    <a class="btn" href="#/webmail/ilet/${at}">${icon('forward')}<span>İlet</span></a></div>`;
};
const mailFoot = e => {
  const a = mailAuto?.[e.uid];
  const parts = [];
  if (mboxOf(e.uid) === TRASH) parts.push(`<button class="btn" data-mact="restore" data-uid="${esc(e.uid)}">${icon('reply')}Geri getir</button>`);
  if (a?.starred) parts.push('<span class="ad-tog on fixed" title="Yıldızlı e-postalar otomatik silinmez">Otomatik silinmesin</span>');
  else if (a) parts.push(`<button type="button" class="ad-tog${a.exempt ? ' on' : ''}" data-autodel="${esc(e.uid)}" aria-pressed="${a.exempt}"
    title="${a.exempt ? 'Korunuyor: otomatik silinmez. Kaldırmak için bas.' : `Çöp'e taşınacak${a.dueAt ? ` (${hoursLeft(a.dueAt)})` : ''}. Korumak için bas.`}">Otomatik silinmesin</button>`);
  return parts.length ? `<div class="mfoot">${parts.join('')}</div>` : '';
};

// Satırdaki ve açık e-postadaki işlemler. Kalıcı silme iki tıklama ister.
const MAIL_ACTIONS = {
  read: m => ['mark', { flag: 'read' }, 'Okundu olarak işaretlendi'],
  unread: m => ['mark', { flag: 'unread' }, 'Okunmadı olarak işaretlendi'],
  delete: m => ['delete', {}, 'Çöp kutusuna taşındı'],
  purge: m => ['delete', {}, 'Kalıcı olarak silindi'],
  restore: m => ['move', { target: 'INBOX' }, 'Gelen kutusuna taşındı'],
  flag: m => ['mark', { flag: 'flagged' }, 'Yıldızlandı'],
  unflag: m => ['mark', { flag: 'unflagged' }, 'Yıldız kaldırıldı'],
};
async function mailAction(btn) {
  const { mact, uid } = btn.dataset;
  if (mact === 'purge' && !btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = 'Emin misin?'; return; }
  const [endpoint, extra, msg] = MAIL_ACTIONS[mact]();
  btn.disabled = true;
  const r = await post('/api/webmail/' + endpoint, { uids: [uid], mbox: mboxOf(uid), ...extra });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { btn.disabled = false; return toast(j.error || 'İşlem yapılamadı'); }
  toast(msg);
  if (mact === 'flag' || mact === 'unflag') return render(true);   // yıldız: e-posta açık kalır
  if (mact !== 'read') {                                   // kapanan e-posta yeniden açılınca güncel hali gelsin
    delete mailBody[mboxOf(uid) + ':' + uid];
    const d = btn.closest('details');
    if (d) d.open = false;
  }
  render(true);
}

// ---------- Posta yazma ----------
let draft = null;                // { key, data, values } — yazılanlar yeniden çizimde kaybolmasın
const COMPOSE = { yeni: ['new', 'Yeni posta'], yanit: ['reply', 'Yanıtla'], tumu: ['replyall', 'Tümünü yanıtla'], ilet: ['forward', 'İlet'], taslak: ['draft', 'Taslak'] };

async function viewCompose(r) {
  const [kind, uid, ...rest] = r.param.split('/');
  const [mode, title] = COMPOSE[kind] ?? COMPOSE.yeni;
  const back = '<p><a href="#/webmail">← Webmail</a></p>';
  if (draft?.key !== r.param) {
    // Yeni posta: Taslaklar'daki en son kaydedilen taslak açılır ("Boş posta" bağlantısı #/webmail/yeni/bos boş sayfa verir)
    let open = { mode, uid, mbox: rest.join('/') || 'INBOX' };
    if (kind === 'yeni' && uid !== 'bos') {
      const last = await post('/api/webmail/latest-draft').then(x => (x.ok ? x.json() : null)).catch(() => null);
      if (last?.uid) open = { mode: 'draft', uid: last.uid, mbox: last.mbox };
    }
    const res = await post('/api/webmail/compose', open);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(j.error || 'Yazma sayfası açılamadı'), res.status === 401 ? { login: j.site, siteName: j.siteName } : {});
    const values = { to: j.to, cc: j.cc, bcc: j.bcc, subject: j.subject, text: j.text || '' };
    draft = { key: r.param, data: j, values, files: j.attachments, draftUid: j.draftUid ?? null, savedSig: JSON.stringify(values) };
  }
  const d = draft.data, v = draft.values;
  const from = d.from.length > 1 ? `<label>Gönderen<select name="from">${d.from.map(f => `<option value="${esc(f.id)}" ${f.selected ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}</select></label>`
    : `<input type="hidden" name="from" value="${esc(d.from[0]?.id ?? '')}">`;
  const quote = d.quote ? `<label class="check"><input type="checkbox" name="includeQuote" checked> ${mode === 'forward' ? 'İletilen e-postayı ekle' : 'Önceki e-postayı alıntıla'}</label>
    <details class="quote"><summary class="muted">Alıntıyı göster</summary><div class="rich">${d.quoteIsHtml ? d.quote : `<pre>${esc(d.quote)}</pre>`}</div></details>` : '';
  return back + header(title) + `<form id="compose" class="card acct compose" data-key="${esc(draft.key)}">${from}
    <label>Kime<input name="to" value="${esc(v.to)}" placeholder="isim@etu.edu.tr, …" autocomplete="off"></label>
    <details class="ccbcc" ${v.cc || v.bcc ? 'open' : ''}><summary class="muted">Bilgi / Gizli alıcı</summary>
      <label>Bilgi (Cc)<input name="cc" value="${esc(v.cc)}" autocomplete="off"></label><label>Gizli (Bcc)<input name="bcc" value="${esc(v.bcc)}" autocomplete="off"></label></details>
    <label>Konu<input name="subject" value="${esc(v.subject)}"></label>
    <label>Mesaj<textarea name="text" rows="10">${esc(v.text)}</textarea></label>
    <div class="atts" id="catts">${draft.files.map(attChip).join('')}</div>
    <label class="btn filebtn">${icon('paperclip')}Dosya ekle<input type="file" name="files" multiple hidden></label>
    ${quote}
    <div class="row"><button type="submit">Gönder</button><button type="button" class="btn" data-save-draft>Taslak kaydet</button><a class="muted" href="#/webmail">Kapat</a>
      ${draft.draftUid ? '<button type="button" class="btn ghost" data-del-draft>Taslağı sil</button><a class="muted" href="#/webmail/yeni/bos">Boş posta</a>' : ''}</div>
    <p class="muted small" id="draft-st">${draft.draftUid ? 'Taslak kayıtlı.' : 'Yazdıkların kendiliğinden Taslaklar klasörüne kaydedilir.'}</p></form>`;
}
// Taslak kaydı: Roundcube'un Taslaklar klasörüne. Elle (düğme), 20 saniyede bir, sayfadan ayrılırken ve uygulama arka plana giderken
// kendiliğinden. Boş ya da son kayıttan beri değişmemiş yazı kaydedilmez; kayıtlar sırayla gider (aynı taslağın yerine geçer).
let draftChain = Promise.resolve();
function saveDraft(manual = false) {
  const dr = draft;
  if (!dr || dr.sending) return Promise.resolve();
  const f = document.getElementById('compose');
  if (f && f.dataset.key === dr.key) {
    for (const k of ['to', 'cc', 'bcc', 'subject', 'text']) if (f.elements[k]) dr.values[k] = f.elements[k].value;
    dr.from = f.elements.from?.value ?? dr.from;
    dr.includeQuote = f.elements.includeQuote ? f.elements.includeQuote.checked : dr.includeQuote;
  }
  const v = dr.values, sig = JSON.stringify(v);
  const st = t => { const el = document.getElementById('draft-st'); if (el && draft === dr) el.textContent = t; };
  if (![v.to, v.cc, v.bcc, v.subject, v.text].some(x => String(x ?? '').trim())) { if (manual) toast('Kaydedilecek bir şey yok'); return Promise.resolve(); }
  if (sig === dr.savedSig) { if (manual) toast('Taslak zaten kayıtlı'); return Promise.resolve(); }
  draftChain = draftChain.then(async () => {
    st('Taslak kaydediliyor…');
    const from = dr.from ?? dr.data.from.find(x => x.selected)?.id ?? dr.data.from[0]?.id ?? '';
    const r = await post('/api/webmail/save-draft', { id: dr.data.id, from, to: v.to || '', cc: v.cc || '', bcc: v.bcc || '', subject: v.subject || '',
      text: v.text || '', includeQuote: dr.includeQuote !== false, draftUid: dr.draftUid }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { st('Taslak kaydedilemedi: ' + (j.error || 'bağlantı yok')); if (manual) toast(j.error || 'Taslak kaydedilemedi'); return; }
    dr.draftUid = j.uid ?? dr.draftUid;
    dr.savedSig = sig;
    st('Taslak kaydedildi ' + new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
    if (manual) toast('Taslak kaydedildi');
  }).catch(() => {});
  return draftChain;
}
const onCompose = h => /^#\/webmail\/(yeni|yanit|tumu|ilet|taslak)/.test(h || '');
window.addEventListener('hashchange', e => { if (onCompose(new URL(e.oldURL).hash)) saveDraft(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && onCompose(location.hash)) saveDraft(); });
window.addEventListener('pagehide', () => { if (onCompose(location.hash)) saveDraft(); });
setInterval(() => { if (onCompose(location.hash) && document.getElementById('compose')) saveDraft(); }, 20_000);
document.addEventListener('click', async e => {
  if (e.target.closest('[data-save-draft]')) return saveDraft(true);
  const del = e.target.closest('[data-del-draft]');
  if (del && draft?.draftUid) {
    if (!del.classList.contains('armed')) { del.classList.add('armed'); del.textContent = 'Emin misin? Tekrar bas'; return; }
    const r = await post('/api/webmail/delete', { uids: [draft.draftUid], mbox: draft.data.draftMbox }).catch(() => null);
    if (!r?.ok) return toast('Taslak silinemedi');
    draft = null;
    toast('Taslak silindi (Çöp kutusunda)');
    location.hash = '#/webmail';
  }
});
const attChip = f => `<span class="att" data-ratt="${esc(f.id)}">${icon('paperclip')}${esc(f.name)} <button type="button" class="x" title="Kaldır" aria-label="Kaldır">×</button></span>`;

async function uploadFiles(input) {
  const box = document.getElementById('catts');
  for (const file of input.files) {
    const chip = Object.assign(document.createElement('span'), { className: 'att muted', textContent: `Yükleniyor… ${file.name}` });
    box.append(chip);
    const r = await fetch(`/api/webmail/upload?id=${encodeURIComponent(draft.data.id)}&name=${encodeURIComponent(file.name)}`,
      { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { chip.remove(); toast(`${file.name}: ${j.error || 'yüklenemedi'}`); continue; }
    draft.files.push(j);
    chip.outerHTML = attChip(j);
  }
  input.value = '';
}

async function removeDraftFile(chip) {
  const r = await post('/api/webmail/remove-attachment', { id: draft.data.id, file: chip.dataset.ratt });
  if (!r.ok) return toast((await r.json().catch(() => ({}))).error || 'Ek kaldırılamadı');
  draft.files = draft.files.filter(f => f.id !== chip.dataset.ratt);
  chip.remove();
}

async function sendMail(f) {
  const btn = f.querySelector('button[type=submit]');
  const d = new FormData(f);
  if (!String(d.get('to') || '').trim()) return toast('Alıcı (Kime) gerekli');
  btn.disabled = true;
  btn.textContent = 'Gönderiliyor…';
  draft.sending = true;
  const r = await post('/api/webmail/send', { id: draft.data.id, draftUid: draft.draftUid, from: d.get('from'), to: d.get('to'), cc: d.get('cc') || '', bcc: d.get('bcc') || '',
    subject: d.get('subject') || '', text: d.get('text') || '', includeQuote: d.get('includeQuote') === 'on', view: draft.data, files: draft.files });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { draft.sending = false; btn.disabled = false; btn.textContent = 'Gönder'; return toast(j.error || 'Posta gönderilemedi'); }
  draft = null;
  if (j.queued) sendBar({ qid: j.qid, at: j.at - ((j.now ?? Date.now()) - Date.now()) }); else toast('Posta gönderildi');
  location.hash = '#/webmail';
}

// Gönderilen e-posta Gönderilecekler'de bekler: altta geri sayım ve "Geri al". Süre dolunca kuyruğa bakılır, sonuç yazılır.
let sendBarTimer = null;
function sendBar({ qid, at }) {
  clearTimeout(sendBarTimer);
  document.getElementById('sendbar')?.remove();
  const bar = document.createElement('div');
  bar.id = 'sendbar';
  bar.className = 'sendbar';
  bar.innerHTML = `<span class="sb-t"></span><button type="button" class="btn sm" data-mq-undo="${esc(qid)}">Geri al</button>`;
  document.body.append(bar);
  const tick = async () => {
    if (!document.body.contains(bar)) return;
    const left = at - Date.now();
    if (left > 0) { bar.querySelector('.sb-t').textContent = `${leftText(left)} sonra gönderilecek`; sendBarTimer = setTimeout(tick, 1000); return; }
    bar.querySelector('.sb-t').textContent = 'Gönderiliyor…';
    bar.querySelector('button')?.remove();
    await new Promise(res => setTimeout(res, 2500));
    const item = (await mailQueue()).find(x => x.qid === qid);
    bar.remove();
    toast(item?.error ? `Gönderilemedi: ${item.error}` : item ? 'Gönderim sürüyor' : 'Posta gönderildi');
    if (/^#\/webmail\/?$/.test(location.hash)) render(true);
  };
  tick();
}
// Gönderilecekler ve alt çubuk: Geri al (yazma ekranına içerikle döner), Şimdi gönder / Yeniden dene
document.addEventListener('click', async e => {
  const undo = e.target.closest('[data-mq-undo]'), now = e.target.closest('[data-mq-now]');
  if (!undo && !now) return;
  const b = undo || now;
  b.disabled = true;
  const r = await post('/api/webmail/' + (undo ? 'unsend' : 'send-now'), { qid: b.dataset.mqUndo || b.dataset.mqNow }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  if (!r?.ok) { b.disabled = false; toast(j.error || 'İşlem yapılamadı'); return render(true); }
  if (undo) {
    clearTimeout(sendBarTimer);
    document.getElementById('sendbar')?.remove();
    if (j.view) { draft = { key: 'yeni', data: j.view, values: j.values, files: j.files || [], draftUid: j.draftUid ?? null, savedSig: JSON.stringify(j.values) }; location.hash = '#/webmail/yeni'; }
    toast('Gönderim geri alındı');
    return render(true);
  }
  toast('Posta gönderildi');
  render(true);
});

// Ekler: PDF'ler uygulamanın içinde açılır, diğerleri indirilir.
const attachUrl = (uid, a) => `/api/file/webmail?uid=${encodeURIComponent(uid)}&mbox=${encodeURIComponent(mboxOf(uid))}&part=${encodeURIComponent(a.part)}`;
const isPdf = a => a.mime === 'application/pdf' || /\.pdf$/i.test(a.name);
const mailView = e => `<div class="mhead"><p class="muted">${esc(e.from)}<br>Alıcı: ${esc(e.to)}${e.cc ? '<br>Bilgi: ' + esc(e.cc) : ''}<br>${esc(e.date)}</p>${mailTools(e)}</div>
  ${e.attachments.length ? `<div class="atts">${e.attachments.map(a => isPdf(a)
    ? `<button class="att" data-pdf="${esc(attachUrl(e.uid, a))}" data-title="${esc(a.name)}">${icon('file-text')}${esc(a.name)} <span class="muted">${esc(a.size)}</span></button>`
    : `<a class="att" href="${esc(attachUrl(e.uid, a))}&download=1" download="${esc(a.name)}">${icon('paperclip')}${esc(a.name)} <span class="muted">${esc(a.size)}</span></a>`).join('')}</div>` : ''}
  <div class="mailbody">${e.html}</div>${mailFoot(e)}`;

// Açılan e-posta okulun sunucusunda da okundu olur (önizleme bunu yapar; önbellekten açılsa bile ayrıca işaretlenir).
async function openMail(el) {
  const uid = el.dataset.mail;
  const key = mboxOf(uid) + ':' + uid;
  const wasUnread = el.classList.contains('unread');
  if (wasUnread) {
    el.classList.remove('unread');
    post('/api/webmail/mark', { uids: [uid], flag: 'read', mbox: mboxOf(uid) }).then(r => r.ok && render(true));
  }
  if (mailBody[key]) return;
  try {
    mailBody[key] = await api(`webmail-message?uid=${uid}&mbox=${encodeURIComponent(mboxOf(uid))}`);
    el.querySelector('.mb').innerHTML = mailView(mailBody[key]);
  } catch (e) {
    el.querySelector('.mb').innerHTML = `<p class="msg err">${esc(e.message)}</p>`;
  }
}

// ---------- Ana Sayfa ----------
// Sayfa hemen çizilir; kartlar birbirini beklemeden kendi uçlarından (sunucuda önbellekli) dolar.
// Oturumu kapalı sitenin kartında giriş düğmesi çıkar.
const homeData = {};             // kart -> son veri (Ana Sayfa'ya dönünce kartlar boş görünmesin)
const minutes = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const whenTR = t => new Date(t).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

// Kart iki uçtan beslenir (ders programı + sınav takvimi); bugün sınav varsa derslerle birlikte, kırmızı etiketle görünür.
function homeToday(res) {
  const s = Array.isArray(res) ? res.find(x => x.site === 'schedule')?.data : res;
  const e = Array.isArray(res) ? res.find(x => x.site === 'exams')?.data : null;
  if (!s) {
    const lg = Array.isArray(res) && res.find(x => x.site === 'schedule' && x.login);
    return lg ? loginGate(lg.login, lg.siteName, true) : '<p class="muted">Ders programı alınamadı.</p>';
  }
  // Ders dönemi dışındaki günlerde (final, bütünleme, tatil) ders gösterilmez; takvim gelmezse hepsi gösterilir
  const periods = classPeriods(Array.isArray(res) ? res.find(x => x.site === 'etu-takvim')?.data : null);
  const per = classWeek(blocks(s), periods, 0);
  const t = todayIdx();
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  // Satırlar nötr; yalnızca şu anki ders öne çıkar (mavi kenar + "Şimdi"), biten dersler soluk, sıradaki ders etiketli.
  const row = (b, cls = '', tag = '') => `<div class="hl ${cls}"><span class="hl-t">${b.start}<span class="muted">–${b.end}</span></span>
    <span class="hl-c"><b>${esc(b.code)}</b><span class="muted ad">${esc(b.name)}</span><span class="muted yer">${esc(b.room)}${b.inPerson ? '' : ' · çevrimiçi'}</span></span>${tag}</div>`;
  const exams = (e?.active ? e.exams : []).filter(x => !x.gecti && x.dateText === todayTR() && minutes(x.end || x.start) > now);
  const examRow = x => `<a class="hl exam-today" href="#/sinav"><span class="hl-t">${esc(x.start)}<span class="muted">–${esc(x.end)}</span></span>
    <span class="hl-c"><b>${esc(x.code)}</b><span>${icon('pin')}${esc(x.room || 'derslik belli değil')}</span></span><span class="tag exam">Sınav</span></a>`;
  const list = per[t] || [];
  if (list.some(b => minutes(b.end) > now) || exams.length) {
    const cur = list.find(b => minutes(b.start) <= now && minutes(b.end) > now);
    const next = list.find(b => minutes(b.start) > now);
    return [...list.map(b => ({ m: minutes(b.start), html: row(b, minutes(b.end) <= now ? 'past' : b === cur ? 'now' : b === next ? 'next' : '',
      b === cur ? '<span class="tag now">Şimdi</span>' : b === next ? '<span class="tag">Sıradaki</span>' : '') })),
      ...exams.map(x => ({ m: minutes(x.start), html: examRow(x) }))].sort((a, b) => a.m - b.m).map(x => x.html).join('');
  }
  const next = classWeek(blocks(s), periods, 1);          // gelecek haftanın günleri (onun tarihlerine göre)
  for (let i = 1; i < 7; i++) {               // bugün ders yok ya da bitti: sonraki ders günü (bu hafta ya da gelecek hafta)
    const d = (t + i) % 7, day = t + i < 7 ? per[d] : next[d];
    if (day?.length) return `<p class="muted">${list.length ? 'Bugünkü dersler bitti.' : 'Bugün ders yok.'} ${i === 1 ? 'Yarın' : esc(s.days[d])}:</p>` + day.map(b => row(b)).join('');
  }
  return blocks(s).some(d => d.length) ? '<p class="muted">Yakında ders yok: akademik takvime göre ders dönemi dışındasın (sınav dönemi ya da tatil).</p>'
    : '<p class="muted">Programda ders yok.</p>';
}

function homeExams(e) {
  if (!e.active) return `<p class="muted">${esc(e.message)}</p>`;
  const now = Date.now();
  const up = e.exams.filter(x => !x.gecti && examAt(x, x.end) > now).slice(0, 3);
  if (!up.length) return `<p class="muted">${e.exams.some(x => x.gecti && examAt(x, x.end) > now) ? 'Bekleyen bütünleme sınavın yok.' : `${esc(e.active.label)} sınavların bitti.`}</p>`;
  return `<p class="muted">${e.active.kind === 'butunleme' ? 'Bütünleme (kaldığın dersler için)' : `${esc(e.active.label)} dönemi`}</p>` + up.map(x => `<div class="exam mini">${examDate(x)}
    <div class="ex-c"><b>${esc(x.code)}</b> <span class="saat">${esc(x.start)}</span><br><span class="muted">${esc(x.room || '—')}</span></div><span class="pill ${examUrgency(x, now)}">${examRel(x, now).replace(/^\d+/, '<b>$&</b>')}</span></div>`).join('');
}

function homeMail(m) {
  const unread = m.messages.filter(x => !x.seen).slice(0, 4);
  return `<p><span class="pill ${m.unread ? '' : 'ok'}">${m.unread} okunmamış</span></p>` + (unread.length
    ? unread.map(x => `<a class="hm" href="#/webmail"><b>${esc(x.from)}</b><span>${esc(x.subject)}</span></a>`).join('')
    : '<p class="muted">Okunmamış e-posta yok.</p>');
}

// Piazza: sınıflar ve yeni gönderi sayıları; ders sayfasının Piazza sekmesine gider.
const courseKey = s => (String(s ?? '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U')
  .replace(/Ö/g, 'O').replace(/Ç/g, 'C').match(/\b([A-Z]{2,4})\s*(\d{3})\b/) || []).slice(1).join('') || s;
function homePiazza(list) {
  const act = list.filter(n => n.active);
  return act.length ? act.map(n => `<a class="hm" href="#/donem/derslerim/${encodeURIComponent(courseKey(n.code))}/piazza"><b>${esc(n.code)} · ${esc(n.name)}</b>
    <span>${n.fresh ? `<span class="pill info">${n.fresh} yeni gönderi</span>` : 'Yeni gönderi yok'}</span></a>`).join('') : '<p class="muted">Etkin Piazza sınıfı yok.</p>';
}

const HOME_CARDS = [
  { id: 'today', ic: 'calendar', title: 'Bugünkü dersler', link: '#/donem/program', api: ['schedule', 'exams', 'etu-takvim'], body: homeToday },
  { id: 'exams', ic: 'clipboard', title: 'Sınav Takvimi', link: '#/sinav', api: 'exams', body: homeExams },
  { id: 'mail', ic: 'mail', title: 'Posta', link: '#/webmail', api: 'webmail?mbox=INBOX', body: homeMail },
  { id: 'piazza', ic: 'message', title: 'Piazza', link: '#/donem/derslerim', api: 'piazza', body: homePiazza },
];
const SHORTCUTS = [['#/profil/notlar', 'Not Görüntüleme'], ['#/donem/derslerim', 'Derslerim'],
  ['#/ubs/' + encodeURIComponent('/Ogrenci/Ogr0204/Default.aspx?lang=tr-TR'), 'Transkript'], ['#/ekstra/cap', 'ÇAP/YAP - Başvurular'],
  ['#/ekstra/acilan', 'Açılan Dersler'], ['#/ekstra/takvim', 'Akademik Takvim']];

// Kısayollar = en son kullanılan 6 sayfa (bu cihazda saklanır). Her çizimde adres ve sayfa başlığı kaydedilir;
// az sayfa kullanılmışsa boşluk yukarıdaki varsayılanlarla dolar.
const RECENT_KEY = 'sonYollar';
function recentGet() {
  try { const l = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(l) ? l.filter(x => x && x.h && x.l) : []; } catch { return []; }
}
function recentAdd(hash, label) {
  if (!hash || !label || /^#?\/?(anasayfa|ara.*)?$/.test(hash)) return;
  hash = hash.replace(/^(#\/hakkinda\/sss)\/.*/, '$1');          // her soru ayrı kısayol olmasın
  const list = [{ h: hash, l: label.slice(0, 48) }, ...recentGet().filter(x => x.h !== hash)].slice(0, 12);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch {}
}
function shortcuts() {
  const out = recentGet().slice(0, 6).map(x => [x.h, x.l]);
  for (const s of SHORTCUTS) if (out.length < 6 && !out.some(x => x[0] === s[0] || x[1] === s[1])) out.push(s);
  return out;
}
// Bölüm başlığına basınca açılıp kapanır, çarpıyla (ya da Hesap ve Ayarlar'dan) kaldırılır; ikisi de bu cihazda saklanır.
const sonKullanilanlar = () => stored('son-gizli', false) ? '' : `<div class="son-k"><details id="son-k"${stored('son-kapali', false) ? '' : ' open'}><summary><span class="chev" aria-hidden="true">›</span><h2>Son kullanılanlar</h2></summary>
  <div class="chips">${shortcuts().map(([href, label]) => { const n = NAV.find(x => x.id === href.split('/')[1]);
    return `<a class="chip" href="${esc(href)}"${n ? ` data-b="${n.id}"` : ''}>${icon(n?.items?.find(i => i[0] === href.split('/')[2])?.[2] || n?.icon || 'star', 'sm')}<span>${esc(label)}</span></a>`; }).join('')}</div></details>
  <button type="button" class="son-x" data-son-kaldir title="Kaldır" aria-label="Son kullanılanları kaldır">×</button></div>`;
$view.addEventListener('toggle', e => { if (e.target.id === 'son-k') store('son-kapali', !e.target.open); }, true);
$view.addEventListener('click', e => {
  if (!e.target.closest('[data-son-kaldir]')) return;
  store('son-gizli', true);
  $view.querySelector('.son-k').remove();
  $view.focus({ preventScroll: true });
  toast('Son kullanılanlar kaldırıldı. Hesap ve Ayarlar > Görünüm bölümünden geri açabilirsin.');
});
$view.addEventListener('change', e => {
  if (e.target.matches('[data-son-goster]')) { store('son-gizli', !e.target.checked); toast('Kaydedildi'); }
});

// Ana Sayfanın üstü: Ortam ana sayfasındaki anket/duyurular, UZAKYDB'deki ek içerik ve Akademik Takvimde yaklaşan
// son tarihler. Hepsi arka planda gelir; bir şey yoksa alan boş kalır.
async function loadHomeNotices() {
  const get = name => fetch('/api/' + name).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const [o, y, d] = await Promise.all([get('ortam-duyuru'), get('uzakydb-ek'), get('hatirlatmalar')]);
  const box = document.getElementById('home-notices');
  if (!box) return;
  const parts = [];
  for (const x of o?.items ?? []) parts.push(`<div class="banner hn"><span>${icon(x.kind === 'anket' ? 'clipboard' : 'megaphone')}<span><b>Ortam'da seni bekleyen ${x.kind === 'anket' ? 'anket' : 'duyuru'}:</b>
    ${esc(x.title)}</span></span><button type="button" class="btn" data-open-page="${esc(x.link || '/')}">${icon('external')}${x.kind === 'anket' ? 'Ankete git' : "Ortam'da aç"}</button></div>`);
  if (y?.items?.length) parts.push(`<div class="banner hn"><span>${icon('globe')}<span><b>UZAKYDB'de ek içerik:</b> ${y.items.map(b => esc(b.title)).join(', ')}</span></span>
    <a class="btn" href="#/uzakydb">Göster</a></div>`);
  if (d?.items?.length) parts.push(`<section class="card hn-dates"><div class="hc-h"><a href="#/ekstra/takvim">Yaklaşan son tarihler</a><a class="muted" href="#/ekstra/takvim">Takvim →</a></div>
    <ul>${d.items.map(i => `<li class="${i.live ? 'live' : ''}">${icon('calendar')}<span><b>${esc(i.when)}</b> · ${esc(i.what)}${
      i.last ? ' <span class="pill due-now">bugün son gün</span>' : i.live ? ' <span class="pill due-soon">sürüyor</span>' : ''}</span></li>`).join('')}</ul></section>`);
  box.innerHTML = parts.join('');
}
// Ortam'daki anket/duyuru: uygulamanın oturumuyla açık bir pencerede açılır (giriş gerekirse bilgiler dolu gelir).
// Pencere kapatılınca uyarılar Ortam'dan yeniden alınır; anket doldurulduysa uyarı kalkar.
$view.addEventListener('click', async e => {
  const b = e.target.closest('[data-open-page]');
  if (!b) return;
  b.disabled = true;
  const label = b.innerHTML;
  b.textContent = 'Pencere açıldı · bitince pencereyi kapat';
  const r = await post('/api/open-page?site=ortam&path=' + encodeURIComponent(b.dataset.openPage)).catch(() => null);
  if (!r?.ok) {
    const j = r ? await r.json().catch(() => ({})) : {};
    b.disabled = false; b.innerHTML = label;
    return toast(j.error || 'Pencere açılamadı');
  }
  if (document.getElementById('home-notices')) loadHomeNotices(); else render(true);
});
async function loadYdbExtra() {
  const box = document.getElementById('ydb-extra');
  if (!box) return;
  const y = await fetch('/api/uzakydb-ek').then(r => (r.ok ? r.json() : null)).catch(() => null);
  if (!y?.items?.length || !document.getElementById('ydb-extra')) return;
  box.innerHTML = `<h2>Sitede ek içerik</h2>${y.items.map(b => `<div class="card ydb-x"><b>${esc(b.title)}</b><p>${esc(b.text)}</p>${
    b.links.length ? `<p>${b.links.map(l => `<a class="btn" href="${esc(l.url)}" target="_blank" rel="noopener">${icon('external')}${esc(l.text)}</a>`).join(' ')}</p>` : ''}</div>`).join('')}`;
}

async function viewHome(r, ctx) {
  if (isGuest()) return viewGuestHome();
  const now = new Date();
  const h = now.getHours();
  const greet = h < 5 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar';
  ctx.after = () => { simdiCiz(); HOME_CARDS.forEach(c => loadCard(c)); loadHomeNotices(); };
  const bas = header(greet, now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })), ar = getArayuz();
  // Sahne: son kullanılanlar selamlamayla aynı panelde, üstte. Komuta: sağda şu anki dersin ayrıntısı.
  return (ar === 'sahne' ? `<div class="ana-ust">${bas}${sonKullanilanlar()}</div>` : bas) + (ar === 'komuta' ? '<aside id="ayrinti" hidden></aside>' : '') + '<div id="home-notices"></div>' +
    `<div class="home">${HOME_CARDS.map(c => `<section class="card hc" data-card="${c.id}">
      <div class="hc-h"><a href="${c.link}">${icon(c.ic)}<span>${esc(c.title)}</span></a><a class="muted" href="${c.link}">Tümü →</a></div>
      <div class="hc-b">${homeData[c.id] ? c.body(homeData[c.id]) : '<p class="muted">Yükleniyor…</p>'}</div></section>`).join('')}</div>` +
    (ar === 'sahne' ? '' : sonKullanilanlar());
}

// ---------- Şu anki ders (Sahne'de alttaki çubuk, Komuta'da Ana Sayfa'nın sağı) ----------
// Yalnızca Ana Sayfa kartlarının getirdiği veriyi kullanır, kendisi istek atmaz.
function simdiDers() {
  const al = ad => (Array.isArray(homeData.today) ? homeData.today : []).find(x => x.site === ad)?.data, s = al('schedule');
  if (!s) return null;
  const list = classWeek(blocks(s), classPeriods(al('etu-takvim')), 0)[todayIdx()] || [], d = new Date(), now = d.getHours() * 60 + d.getMinutes();
  const cur = list.find(b => minutes(b.start) <= now && minutes(b.end) > now), sonraki = list.find(b => minutes(b.start) > now), b = cur || sonraki;
  return b ? { b, cur: !!cur, sonraki: cur ? sonraki : null, oran: cur ? Math.round((now - minutes(b.start)) / (minutes(b.end) - minutes(b.start)) * 100) : 0, sinavlar: al('exams') } : null;
}
function simdiCiz() {
  const ar = getArayuz(), d = hasAccount && (ar === 'sahne' || ar === 'komuta') ? simdiDers() : null;
  let bar = document.getElementById('simdi');
  document.body.classList.toggle('simdi-var', !!d && ar === 'sahne');
  if (!d || ar !== 'sahne') bar?.remove();
  else {
    if (!bar) { bar = document.createElement('a'); bar.id = 'simdi'; bar.href = '#/donem/program'; document.body.append(bar); }
    const html = `<span class="sm-k">${icon('calendar')}</span><span class="sm-a"><b>${esc(d.b.code)} · ${esc(d.b.name)}</b><span>${d.cur ? 'Şimdi' : 'Sıradaki'} · ${esc(d.b.room)}</span></span>
      <span class="sm-c" style="--o:${d.oran}%"><span>${esc(d.b.start)}</span><i></i><span>${esc(d.b.end)}</span></span>${d.sonraki ? `<span class="sm-s"><span>Sıradaki</span><b>${esc(d.sonraki.start)} ${esc(d.sonraki.code)}</b></span>` : ''}`;
    if (bar.dataset.h !== html) { bar.innerHTML = html; bar.dataset.h = html; }
  }
  const yan = document.getElementById('ayrinti');
  if (!yan) return;
  yan.hidden = !d;
  document.body.classList.toggle('ayrinti-var', !!d);
  if (!d) return;
  const key = courseKey(d.b.code), simdi = Date.now(), x = d.sinavlar?.active && d.sinavlar.exams.find(e => courseKey(e.code) === key && !e.gecti && examAt(e, e.end) > simdi);
  const pz = (Array.isArray(homeData.piazza) ? homeData.piazza : []).find(n => n.active && courseKey(n.code) === key), yol = '#/donem/derslerim/' + encodeURIComponent(key);
  yan.innerHTML = `<div class="ay-u"><span class="tag${d.cur ? ' now' : ''}">${d.cur ? 'Şimdi' : 'Sıradaki'}</span><span>${esc(d.b.start)}–${esc(d.b.end)}</span></div><h2>${esc(d.b.code)}</h2><p>${esc(d.b.name)}</p>
    <i class="ay-c" style="--o:${d.oran}%"></i><dl><dt>Yer</dt><dd>${esc(d.b.room || '—')}</dd>${x ? `<dt>Sınav</dt><dd>${esc(x.dateText)} ${esc(x.start)}</dd><dt>Sınav yeri</dt><dd>${esc(x.room || '—')}</dd>` : ''}${pz ? `<dt>Piazza</dt><dd>${pz.fresh ? pz.fresh + ' yeni gönderi' : 'Yeni gönderi yok'}</dd>` : ''}</dl>
    <div class="ay-l"><a href="${yol}" data-b="donem">${icon('calendar')}Ders sayfası<span class="chev">›</span></a>${pz ? `<a href="${yol}/piazza" data-b="piazza">${icon('message')}Piazza<span class="chev">›</span></a>` : ''}<a href="${dersHref(d.b.code)}" data-b="arsiv">${icon('info')}Ders Bilgisi<span class="chev">›</span></a></div>`;
}
setInterval(simdiCiz, 30_000);

function viewGuestHome() {
  const links = [['#/ekstra/acilan', 'Açılan Dersler', 'book'], ['#/arsiv/ders', 'Ders Bilgisi', 'info'], ['#/arsiv/topluluk', 'Topluluk Arşivi', 'archive'], ['#/ekstra/takvim', 'Akademik Takvim', 'calendar'], ['#/ekstra/kadro', 'Akademik Kadro', 'users'],
    ['#/ekstra/mevzuat', 'Mevzuat', 'scale'], ['#/ekstra/duyurular', 'Duyurular', 'megaphone'], ['#/ekstra/yabanci-diller', 'Yabancı Diller', 'languages']];
  return header('Hoş geldin', 'Misafir olarak bakıyorsun') +
    `<div class="card guest-card"><p style="margin-top:0">Giriş yapmadan okulun herkese açık bilgilerine bakabilirsin. Giriş yapınca notların, derslerin, sınavların, e-postaların ve bildirimlerin de burada olur.</p>
      <button type="button" class="btn primary" data-guest-login>${icon('login')}Giriş yap</button></div>
    <h2>Kullanabileceklerin</h2><div class="chips guest-links">${links.map(([h, l, ic]) => `<a class="chip" href="${h}">${icon(ic, 'sm')}${esc(l)}</a>`).join('')}</div>`;
}

// Kart birden çok uçtan besleniyorsa (api dizi) gövde her ucun sonucunu alır: { site, data | login, siteName }.
async function loadCard(c, tries = 0) {
  const box = () => $view.querySelector(`[data-card="${c.id}"] .hc-b`);
  const multi = Array.isArray(c.api);
  try {
    const res = await Promise.all([].concat(c.api).map(async name => {
      const r = await fetch('/api/' + name);
      return { name, r, j: await r.json().catch(() => ({})) };
    }));
    if (!box()) return;
    if (!multi && !res[0].r.ok) {
      const { r, j } = res[0];
      box().innerHTML = r.status === 401 ? loginGate(j.site, j.siteName, true)
        : `<p class="muted">${esc(j.error || 'Veri alınamadı')}</p>`;
      return;
    }
    const data = multi ? res.map(({ name, r, j }) => (r.ok ? { site: name, data: j } : { site: name, login: j.site, siteName: j.siteName, error: j.error })) : res[0].j;
    homeData[c.id] = data;
    simdiCiz();
    const stale = res.map(x => x.r.headers.get('X-Login-Required')).find(Boolean);
    box().innerHTML = c.body(data) + (stale ? `<p class="muted small stale-note">Oturum kapalı, son kaydedilen veri. ${loginButton('Giriş yap', stale, true)}</p>` : '');
    if (res.some(x => x.r.headers.get('X-Refreshing')) && tries < 7) setTimeout(() => box() && loadCard(c, tries + 1), TAZE_BEKLE(tries));
  } catch {
    if (box() && !homeData[c.id]) box().innerHTML = '<p class="muted">Uygulama sunucusuna ulaşılamadı.</p>';
  }
}

// ---------- Hesap (tek giriş) ----------
const post = (url, body = {}) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const SITE_NAMES = { ortam: 'Ortam', ubs: 'UBS', uzakydb: 'UZAKYDB', webmail: 'Webmail', uzak: 'Uzak', piazza: 'Piazza' };
const SITE_ORDER = ['ortam', 'ubs', 'uzak', 'uzakydb', 'webmail', 'piazza'];
let lastLogin = null;            // son giriş denemesinin site sonuçları (ekranda göstermek için)

// ---------- Bildirimler ----------
// Sunucu Piazza'yı 30, Uzak'ı 60 dakikada bir kontrol eder; yeni içerik Windows bildirimi ve (açıksa) e-postayla gelir.
// Burada: menüdeki ve derslerin üzerindeki işaretler için okunmamış sayıları, Hesap'taki ayarlar.
let notif = { items: [], unread: 0, byCourse: {}, bySource: {}, byCourseSrc: {}, settings: { toast: true, mail: true, takvim: false, sinav: true }, last: {} };
// Kaynağa göre renkli bildirim noktaları (başlangıçta Uzak turuncu, Piazza mavi); ikisi de varsa iki nokta
const SRC_LABEL = { uzak: 'Uzak', piazza: 'Piazza' };

// Rozetin görünümü (Hesap > Bildirimler > "Bildirim rozetleri"): dört biçim, Uzak ve Piazza için ayrı renk. Tema gibi bu cihazda saklanır.
const BD_BICIM = [['Zil ve sayı', 1], ['Halkalı sayı', 2], ['Zil, sayı ve site adı', 3], ['Zil düğmesi', 4]];
const BD_RENK = {
  uzak: [['Turuncu', '#ea580c'], ['Kırmızı', '#dc2626'], ['Amber', '#d97706'], ['Mor', '#7c3aed'], ['Zümrüt', '#059669']],
  piazza: [['Mavi', '#2563eb'], ['İndigo', '#4f46e5'], ['Turkuaz', '#0891b2'], ['Yeşil', '#16a34a'], ['Gül', '#e11d48']],
};
const bdOku = () => {
  const x = stored('bildirim-rozet', null) ?? {}, renk = s => (/^#[0-9a-f]{6}$/i.test(x[s]) ? x[s].toLowerCase() : BD_RENK[s][0][1]);
  return { bicim: BD_BICIM.some(b => b[1] === x.bicim) ? x.bicim : 1, uzak: renk('uzak'), piazza: renk('piazza') };
};
const bdRozet = (s, n, bicim = bdOku().bicim, ek = '') => `<span class="nbadge b${bicim} src-${s}"${ek}>${bicim === 2 ? n
  : bicim === 4 ? `${icon('bell')}<b>${n}</b>` : `${icon('bell')}${n}${bicim === 3 ? ` ${SRC_LABEL[s]}` : ''}`}</span>`;
// Dolu alanlar (halka, köşe balonu, menü noktası) seçilen rengin tam kendisidir; yalnızca yazının tonu temaya göre ayarlanır (karşıtlık en az 4,5)
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const karisim = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const parlaklik = c => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const karsitlik = (a, b) => { const [x, y] = [parlaklik(a), parlaklik(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
function bdUygula() {
  const kok = document.documentElement, kart = getComputedStyle(kok).getPropertyValue('--card').trim(), k = /^#[0-9a-f]{6}$/i.test(kart) ? rgb(kart) : [255, 255, 255];
  const koyu = parlaklik(k) < .2, uc = koyu ? [255, 255, 255] : [0, 0, 0], a = bdOku(), css = c => `rgb(${c.map(Math.round).join(' ')})`;
  const kay = (c, zemin) => { let t = 0; while (t < 1 && karsitlik(karisim(c, uc, t), zemin) < 4.6) t += .04; return karisim(c, uc, Math.min(t, 1)); };
  for (const s of ['uzak', 'piazza']) {
    const c = rgb(a[s]), zemin = karisim(k, c, .18);
    for (const [ad, v] of [['renk', c], ['ustu', karsitlik(c, [255, 255, 255]) >= 4.5 ? [255, 255, 255] : [0, 0, 0]], ['yazi', kay(c, zemin)]]) kok.style.setProperty(`--bd-${s}-${ad}`, css(v));
  }
}
const bdDers = () => `<span class="cr-name"><span class="code">BİL 214.1</span><span>Sistem Programlama</span></span>
  <span class="badges"><span class="ndots">${bdRozet('uzak', 1)}${bdRozet('piazza', 2)}</span><span class="pill src-uzak">Uzak</span><span class="pill src-piazza">Piazza</span></span>`;
const bdAyar = () => { const a = bdOku(); return `<details class="bd-ayar" data-keep="bd-ayar"><summary>Bildirim rozetleri <span class="ndots" data-bd-ozet>${bdRozet('uzak', 1)}${bdRozet('piazza', 2)}</span></summary>
  <div class="card course-row bd-ornek" data-bd-ornek aria-hidden="true">${bdDers()}</div>
  <div class="bd-bicim" role="radiogroup" aria-label="Rozet biçimi">${BD_BICIM.map(([ad, id]) =>
    `<button type="button" role="radio" aria-checked="${id === a.bicim}" data-bd-bicim="${id}"><span>${ad}</span><span class="ndots" aria-hidden="true">${bdRozet('uzak', 2, id)}${bdRozet('piazza', 1, id)}</span></button>`).join('')}</div>
  ${['uzak', 'piazza'].map(s => `<div class="bd-renk" role="group" aria-label="${SRC_LABEL[s]} rengi"><b>${SRC_LABEL[s]} rengi</b>${BD_RENK[s].map(([ad, h]) =>
    `<button type="button" data-bd-renk="${s}" data-hex="${h}" aria-pressed="${h === a[s]}" aria-label="${ad}" title="${ad}" style="background:${h}"></button>`).join('')}
    <input type="color" data-bd-ozel="${s}" value="${a[s]}" aria-label="${SRC_LABEL[s]} için başka renk" title="Başka renk"></div>`).join('')}
  <button type="button" class="btn ghost" data-bd-sifirla>Varsayılana dön</button></details>`; };
function bdSec(yeni) {
  store('bildirim-rozet', yeni);
  bdUygula();
  const a = bdOku(), kutu = $view.querySelector('.bd-ayar');
  if (!kutu) return;
  kutu.querySelector('[data-bd-ozet]').innerHTML = bdRozet('uzak', 1) + bdRozet('piazza', 2);
  kutu.querySelector('[data-bd-ornek]').innerHTML = bdDers();
  kutu.querySelectorAll('[data-bd-bicim]').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.bdBicim === a.bicim)));
  kutu.querySelectorAll('[data-bd-renk]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hex === a[b.dataset.bdRenk])));
  kutu.querySelectorAll('[data-bd-ozel]').forEach(i => { if (i.value !== a[i.dataset.bdOzel]) i.value = a[i.dataset.bdOzel]; });
}
$view.addEventListener('click', e => {
  const b = e.target.closest('[data-bd-bicim], [data-bd-renk], [data-bd-sifirla]');
  if (!b) return;
  if (b.dataset.bdBicim) bdSec({ ...bdOku(), bicim: +b.dataset.bdBicim });
  else if (b.dataset.bdRenk) bdSec({ ...bdOku(), [b.dataset.bdRenk]: b.dataset.hex });
  else bdSec(null);
});
$view.addEventListener('input', e => { const s = e.target.dataset?.bdOzel; if (s) bdSec({ ...bdOku(), [s]: e.target.value }); });

// plain: menüde sayısız renkli nokta; derslerin üzerinde sayılı rozet (course verilirse tıklanınca o dersin en yeni bildirimine gider)
const srcDots = (counts, plain = false, course = null) => {
  const html = ['uzak', 'piazza'].filter(s => counts?.[s]).map(s => plain
    ? `<span class="ndot src-${s}" title="${counts[s]} yeni ${SRC_LABEL[s]} bildirimi"></span>`
    : bdRozet(s, counts[s], undefined, `${course ? ` data-ngo="${esc(course)}" data-src="${s}" role="link"` : ''} title="${counts[s]} yeni ${SRC_LABEL[s]} bildirimi${course ? ': açmak için dokun' : ''}"`)).join('');
  return html ? `<span class="ndots${plain ? ' plain' : ''}">${html}</span>` : '';
};
// Derslerim'deki rozet: satırın kendisi dersi açar, rozet ise doğrudan en yeni bildirimin gönderisine/etkinliğine gider
$view.addEventListener('click', e => {
  const b = e.target.closest('[data-ngo]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  const { ngo: course, src } = b.dataset;
  const n = notif.items.filter(x => !x.read && x.course === course && x.source === src).sort((a, b2) => (b2.t ?? 0) - (a.t ?? 0))[0];
  location.hash = n?.link || `#/donem/derslerim/${encodeURIComponent(course)}/${src}`;
}, true);
async function loadNotif() {
  try {
    const r = await fetch('/api/notifications');
    if (!r.ok) return;
    const j = await r.json();
    const changed = j.unread !== notif.unread || JSON.stringify(j.byCourse) !== JSON.stringify(notif.byCourse);
    notif = j;
    if (changed) { renderNav(route()); if (route().key === 'donem/derslerim' && !route().param) render(true); }
  } catch {}
}
loadNotif();
setInterval(loadNotif, 60_000);

function notifSection() {
  return `<h2>Bildirimler</h2><div class="card notif-set">
    <p class="muted small" style="margin-top:0">Piazza ve Uzak'taki yeni içerikler için bildirimler</p>
    <label class="check"><input type="checkbox" data-notif="toast"${notif.settings.toast ? ' checked' : ''}><span>Windows bildirimi</span></label>
    <label class="check"><input type="checkbox" data-notif="mail"${notif.settings.mail ? ' checked' : ''}><span>E-posta bildirimi <span class="muted small set-d">Kendi okul adresine gönderilir.</span></span></label>
    <label class="check"><input type="checkbox" data-notif="sinav"${notif.settings.sinav ? ' checked' : ''}><span>Sınav hatırlatmaları <span class="muted small set-d">Sınavından bir gün önce.</span></span></label>
    <label class="check"><input type="checkbox" data-notif="takvim"${notif.settings.takvim ? ' checked' : ''}><span>Akademik takvim hatırlatmaları
      <span class="muted small set-d">Kayıt, ekle-sil ve başvuru tarihleri yaklaşınca.</span></span></label>
    ${bdAyar()}
    ${phoneNotif()}
    <div class="set-act"><button type="button" class="btn" data-notif-test>Deneme bildirimi</button></div></div>`;
}

$view.addEventListener('change', e => {
  const t = e.target.closest('[data-notif]');
  if (t) post('/api/notifications/settings', { [t.dataset.notif]: t.checked }).then(r => r.json()).then(s => { notif.settings = s; }).catch(() => toast('Ayar kaydedilemedi'));
});
$view.addEventListener('click', async e => {
  if (e.target.closest('[data-notif-test]')) { await post('/api/notifications/test'); return toast('Deneme bildirimi gönderildi'); }
});

// ---------- Webmail ayarları (fork D) ----------
// Hesap'ta "Webmail" bölümü: okunan e-postaları seçilen süre sonra Çöp'e taşıma (varsayılan kapalı), bildirim e-postaları
// (varsayılan açık, 24 saat), son/sonraki tur, deneme.
const HOURS_TEXT = { 6: '6 saat', 12: '12 saat', 24: '24 saat', 72: '3 gün', 168: '1 hafta' };
const hoursText = h => HOURS_TEXT[h] || `${h} saat`;
// Gönderim gecikmesi (saniye): 0 = hemen
const delayText = v => (!v ? 'Hemen gönder' : v < 60 ? `${v} saniye` : `${v / 60} dakika`);
const leftText = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s < 60 ? `${s} sn` : `${Math.floor(s / 60)} dk ${s % 60 ? `${s % 60} sn` : ''}`.trim(); };
const hoursSelect = (attr, value, choices) => `<select ${attr} aria-label="Süre">${choices.map(h =>
  `<option value="${h}"${h === value ? ' selected' : ''}>${hoursText(h)}</option>`).join('')}</select>`;
// Durum çizimden sonra sunucudan doldurulur. Webmail başlığındaki "Ayarlar" bu bölüme getirir.
let wmScroll = false;
function webmailSettingsSection() {
  setTimeout(fillWmSettings, 0);
  return '<h2 id="wm-settings-h">Webmail</h2><div class="card wm-set" id="wm-settings"><p class="muted">Yükleniyor…</p></div>';
}
async function fillWmSettings() {
  const box = document.getElementById('wm-settings');
  if (!box) return;
  const r = await post('/api/webmail/auto-status').catch(() => null);
  const s = r?.ok ? await r.json() : null;
  if (!s) { box.innerHTML = '<p class="muted">Webmail ayarları alınamadı (Webmail oturumu kapalı olabilir).</p>'; return; }
  s.choices ??= [6, 12, 24, 72];                       // eski sürüm sunucusu bu alanları göndermez
  s.notif ??= { enabled: false, afterHours: 12 };
  const opt = (inner, desc) => `<div class="wm-opt">${inner}</div>${desc ? `<p class="muted small wm-d">${desc}</p>` : ''}`;
  const chk = (attr, on, label) => `<label class="check"><input type="checkbox" ${attr}${on ? ' checked' : ''}><span>${label}</span></label>`;
  const unit = t => `<span class="muted small">${t}</span>`;
  const vurgu = $view.querySelector('.nt-hl'), once = vurgu?.getBoundingClientRect().top;      // aramadan gelinen ayar aşağıdaysa kutu dolunca kaymasın
  box.innerHTML = (s.delayChoices ? opt(`<label class="wm-lbl">Gönderimi geciktir</label><select data-wm-delay aria-label="Gecikme">${s.delayChoices.map(v =>
      `<option value="${v}"${v === s.sendDelay ? ' selected' : ''}>${delayText(v)}</option>`).join('')}</select>`, 'Bu süre içinde gönderimi geri alabilirsin.') : '') +
    opt(chk('data-wm-auto', s.enabled, 'Okunan e-postaları sil') + hoursSelect('data-wm-hours', s.afterHours, s.choices) + unit('sonra'),
      'Çöp kutusuna taşınır. Yıldızlılar kalır.') +
    opt(chk('data-wm-notif', s.notif.enabled, 'Bildirim e-postalarını sil') + unit('okununca') + hoursSelect('data-wm-notif-read', s.notif.readHours ?? 6, s.choices)
      + unit('ya da gelişinden') + hoursSelect('data-wm-notif-hours', s.notif.afterHours, s.choices) + unit('sonra'), 'Uygulamanın gönderdiği bildirim e-postaları.') +
    (s.instant ? opt(chk('data-wm-instant', s.instant.enabled, 'Gereksiz e-postaları anında sil'), 'Yabancı Diller giriş uyarıları ve yinelenen rezervasyon e-postaları.') +
      opt(chk('data-wm-instant-pz', s.instant.piazza, 'Piazza e-postalarını anında sil'), 'Yeni gönderiler uygulamanın bildirimiyle gelir.') : '') +
    (s.purge ? opt(chk('data-wm-purge', s.purge.enabled, 'Çöp kutusunu boşalt'), `${s.purge.days} gün sonra kalıcı silinir (bildirimler ${s.purge.fastDays} gün).`) : '') +
    (s.lastError ? `<p class="small muted">Son kontrol yapılamadı: ${esc(s.lastError)}. Kendiliğinden yeniden denenecek.</p>` : '');
  if (vurgu?.isConnected) window.scrollBy(0, vurgu.getBoundingClientRect().top - once);
  if (wmScroll) { wmScroll = false; document.getElementById('wm-settings-h')?.scrollIntoView({ block: 'start' }); }
}
$view.addEventListener('change', async e => {
  const t = e.target;
  const wm = { 'data-wm-auto': [v => ({ enabled: v.checked }), v => (v.checked ? 'Otomatik silme açıldı' : 'Otomatik silme kapatıldı')],
    'data-wm-hours': [v => ({ afterHours: +v.value }), () => 'Süre kaydedildi'],
    'data-wm-notif': [v => ({ notifEnabled: v.checked }), v => (v.checked ? 'Bildirim e-postaları silinecek' : 'Bildirim e-postaları silinmeyecek')],
    'data-wm-notif-hours': [v => ({ notifHours: +v.value }), () => 'Süre kaydedildi'],
    'data-wm-notif-read': [v => ({ notifReadHours: +v.value }), () => 'Süre kaydedildi'],
    'data-wm-purge': [v => ({ purge: v.checked }), v => (v.checked ? 'Çöp kutusu süresi dolunca boşaltılacak' : 'Çöp kutusu boşaltma kapatıldı')],
    'data-wm-instant': [v => ({ instant: v.checked }), v => (v.checked ? 'Bu e-postalar gelir gelmez silinecek' : 'Anında silme kapatıldı')],
    'data-wm-instant-pz': [v => ({ instantPiazza: v.checked }), v => (v.checked ? 'Piazza e-postaları gelir gelmez silinecek' : 'Piazza e-postaları silinmeyecek')],
    'data-wm-delay': [v => ({ sendDelay: +v.value }), () => 'Kaydedildi'] };
  const k = Object.keys(wm).find(x => t.hasAttribute?.(x));
  if (k) {
    const r = await post('/api/webmail/auto-settings', wm[k][0](t));
    toast(r.ok ? wm[k][1](t) : 'Ayar kaydedilemedi');
    return fillWmSettings();
  }

});
$view.addEventListener('click', async e => {
  // Açık e-postanın altındaki "Otomatik silinmesin" düğmesi: basılı (mavi) = korunur, soluk = süresi dolunca Çöp'e.
  if (e.target.closest('.ad-tog.fixed')) { e.preventDefault(); return; }
  const tog = e.target.closest('button.ad-tog[data-autodel]');
  if (tog) {
    e.preventDefault();
    const on = !tog.classList.contains('on');
    tog.classList.toggle('on', on);
    tog.setAttribute('aria-pressed', String(on));
    const r = await post('/api/webmail/auto-exempt', { uid: tog.dataset.autodel, exempt: on });
    if (!r.ok) { tog.classList.toggle('on', !on); tog.setAttribute('aria-pressed', String(!on)); return toast('Kaydedilemedi'); }
    toast(on ? 'Bu e-posta otomatik silinmeyecek' : 'Bu e-posta otomatik silinecek');
    return render(true);
  }
  if (e.target.closest('[data-goto-wmset]')) wmScroll = true;
}, true);
// ---------- Webmail ayarları sonu ----------

// Oturumların açık olup olmadığı: ekran siteye sormadan bilinenle (fast) hemen çizilir; bilinmeyenler arka planda sorulur
// (acctAlive) ve ekran sessizce yeniden çizilir. Telefonda her açılışta altı siteye sorulması ekranı saniyelerce bekletiyordu.
let acctAlive = {};
async function viewHesap(r, ctx) {
  const [a, st] = await Promise.all([api('account?fast=1'), api('status')]);
  for (const [s, v] of Object.entries(a.sessions)) if (v === null && s in acctAlive) a.sessions[s] = acctAlive[s];
  // #/hesap/<site>: bir sitenin "Giriş yap" düğmesinden gelindi. Kayıtlı bilgi yoksa e-posta ve şifreye, şifre kabul edilmediyse
  // o sitenin özel şifre alanına gidilir.
  const want = SITE_NAMES[r.param] ? r.param : null;
  if (r.param?.startsWith('ayar-')) ctx.after = () => ayaraGit(r.param.slice(5));
  // #/hesap/giris: uygulama ilk açıldı, kayıtlı bilgi yok: e-posta (doluysa şifre) alanına gidilir
  if (r.param === 'giris' && !a.email) ctx.after = () => document.querySelector('#acct input[name=email]')?.focus();
  const banner = r.param === 'giris' && !a.email ? '<div class="banner">Başlamak için okul e-postanı ve şifreni gir.</div>' : want ? `<div class="banner">${esc(SITE_NAMES[want])} için giriş: ${a.email
    ? a.blocked.includes(want) ? `kayıtlı şifren kabul edilmedi. Aşağıya yenisini yaz ve Giriş yap'a bas.` : `bu sitedeki şifren farklıysa aşağıdaki "${esc(SITE_NAMES[want])}" alanına yaz ve Giriş yap'a bas.`
    : 'okul e-postanı ve şifreni yaz; uygulama bütün sitelere girer.'}</div>` : '';
  if (want) ctx.after = () => {
    const f = document.getElementById('acct');
    if (a.email && !anaRed(a)) f.querySelector('details.site-pw').open = true;
    const el = a.email && anaRed(a) ? f.elements.password : a.email ? f.querySelector(`input[name="site-${want}"]`) : f.querySelector('input[name=email]');
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
  };
  // Kabul edilmeyen kayıtlı şifreler: alanı boş gelir, altında ne yapılacağı yazar
  const git = ctx.after;
  ctx.after = () => { kayitliHatalar(document.getElementById('acct'), a); git?.(); };
  // Bilinmeyen oturum durumları arka planda sorulur, gelince ekran sessizce yeniden çizilir
  if (Object.values(a.sessions).some(v => v === null)) {
    const after0 = ctx.after;
    ctx.after = () => {
      after0?.();
      fetch('/api/account').then(x => (x.ok ? x.json() : null)).then(full => {
        if (!full) return;
        acctAlive = full.sessions;
        // Yalnızca tablo değişir: ekran baştan çizilirse o sırada yazılan e-posta ve şifre silinirdi
        const t = document.createElement('template');
        t.innerHTML = sessionsSection(full, st);
        document.querySelector('#acct-sessions tbody')?.replaceWith(t.content.querySelector('tbody'));
      }).catch(() => {});
    };
  }
  return header('Hesap ve Ayarlar') + banner +
    `<div class="card"><form id="acct" class="acct" data-hesap="${esc(a.email || '')}" data-ozel="${esc((a.custom || []).join(' '))}">
      <label>E-posta<input name="email" type="email" autocomplete="username" placeholder="isim@etu.edu.tr" value="${esc(a.email || '')}" required></label>
      <label>Şifre<input name="password" type="password" autocomplete="current-password" ${a.email && a.anaVar !== false ? `placeholder="${PW_KAYITLI}"` : 'required'}></label>
      ${sitePwFields(a.custom, !!a.custom?.length)}
      <label class="check"><input name="remember" type="checkbox" checked><span>Beni hatırla</span></label>
      <div class="row"><button type="submit">Giriş yap</button>${a.email ? '<button type="button" class="ghost" data-forget>Kayıtlı bilgileri sil</button>' : ''}</div>
    </form></div>` +
    sessionsSection(a, st) + securitySection(st) + notifSection() + webmailSettingsSection() +
    `<h2>Görünüm</h2><div class="card sec">${arayuzPicker()}<div class="tema-mod"${getArayuz() ? ' hidden' : ''}>${themePicker()}</div>
      <label class="check"><input type="checkbox" data-son-goster${stored('son-gizli', false) ? '' : ' checked'}><span>Ana Sayfa'da son kullanılanlar</span></label></div>`;
}

// Siteye özel şifreler (Hesap ve giriş ekranı): boş bırakılan site ana (Ortam) şifresiyle denenir. Kayıtlı şifre sayfaya hiç
// gelmez: alan boştur, yer tutucu yalnızca kayıtlı olduğunu söyler.
const PW_KAYITLI = 'Kayıtlı (değiştirmek için yaz)';
const SITE_PW_SITES = ['ubs', 'uzak', 'uzakydb', 'webmail', 'piazza'];
const sitePwFields = (custom = [], open = false, summary = 'Siteye özel şifreler') =>
  `<details class="site-pw"${open ? ' open' : ''}><summary>${summary}</summary>
    <p class="muted small">Şifresi farklı olan siteyi yaz; boş bırakılan sitelerde Ortam şifren denenir.</p>
    ${SITE_PW_SITES.concat(custom.includes('ortam') ? ['ortam'] : []).map(s => `<label><span>${esc(SITE_NAMES[s])}</span><input name="site-${s}" type="password" autocomplete="off"
      placeholder="${custom.includes(s) ? PW_KAYITLI : 'Boş bırakılırsa Ortam şifresi denenir'}"></label>`).join('')}
  </details>`;

// ---------- Giriş formlarının ortak kısmı (#acct: Hesap, #ilk-giris: giriş ekranı) ----------
// Bir alanın altına kalıcı hata yazar. Kabul edilmeyen şifre alanda kalmaz; ulaşılamayan siteninki (sil: false) kalır.
function alanHatasi(f, site, metin, sil = true) {
  const inp = f.elements[site ? 'site-' + site : 'password'];
  if (!inp) return;
  const id = 'pw-hata-' + (site || 'ana');
  document.getElementById(id)?.remove();
  if (sil) inp.value = '';
  if (sil && inp.placeholder) { inp.dataset.yer = inp.placeholder; inp.placeholder = ''; }
  if (sil) inp.setAttribute('aria-invalid', 'true');
  inp.setAttribute('aria-describedby', id);
  inp.closest('label').insertAdjacentHTML('afterend', `<p class="pw-hata${sil ? '' : ' uyari'}" id="${id}">${esc(metin)}</p>`);
  if (site) f.querySelector('details.site-pw').open = true;
}
function hatalariSil(f) {
  f.querySelectorAll('.pw-hata, .giris-atla, .giris-not').forEach(x => x.remove());
  f.querySelectorAll('[aria-invalid], [aria-describedby]').forEach(x => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); if (x.dataset.yer) x.placeholder = x.dataset.yer; });
}
// Kayıtlı Ortam şifresini, onunla girilen sitelerin hiçbiri kabul etmiyor mu?
const anaRed = a => {
  const siteler = (a.direct || []).filter(s => s !== 'uzakydb' && !a.custom?.includes(s));
  return siteler.length > 0 && siteler.every(s => a.blocked.includes(s));
};
function kayitliHatalar(f, a) {
  if (!f || !a.email) return;
  const ana = anaRed(a), yazili = site => document.getElementById('pw-hata-' + site);       // bu denemenin kendi hatası yazılıysa o kalır
  if (a.anaVar === false && !yazili('ana')) alanHatasi(f, null, 'Ortam şifren kayıtlı değil, yaz.');
  else if (ana && !yazili('ana')) alanHatasi(f, null, 'Kayıtlı şifre kabul edilmedi, yenisini yaz.');
  for (const s of SITE_ORDER) {
    if (!a.blocked.includes(s) || yazili(s)) continue;
    if (a.custom?.includes(s)) alanHatasi(f, s, 'Kayıtlı şifre kabul edilmedi, yenisini yaz.');
    else if (!ana) alanHatasi(f, s, `Şifre kabul edilmedi, ${SITE_NAMES[s]} şifreni yaz.`);
  }
}
// Formdaki bilgi. Bu formdan daha önce kaydedilenler yeniden gönderilmez: sunucu yalnızca değişen siteye girer.
// bekle: yanıtı beklenen siteler (yalnızca ekrandaki "sonuç bekleniyor" yazısı için).
const girisHali = new WeakMap();   // form -> { email, password, sites, res, saved, ortam }
function girisOku(f) {
  const d = new FormData(f), h = girisHali.get(f), email = String(d.get('email') || '').trim().toLowerCase();
  const devam = h?.saved && h.email === email, ozel = (f.dataset.ozel || '').split(' ').filter(Boolean);
  const kayitli = devam || (!!email && email === f.dataset.hesap);
  const yazilan = Object.fromEntries(SITE_ORDER.map(s => [s, d.get('site-' + s) || '']).filter(([, v]) => v)), sifre = d.get('password') || '';
  const sites = Object.fromEntries(Object.entries(yazilan).filter(([s, v]) => !(devam && h.sites[s] === v && (h.res[s]?.ok || h.res[s]?.later))));
  const password = devam && h.password === sifre ? '' : sifre;
  const dogrudan = ['ubs', 'uzak', 'webmail', 'piazza'], secili = Object.keys(sites);
  const bekle = !kayitli || (!password && !secili.length) ? dogrudan
    : dogrudan.filter(s => sites[s] || (password && !yazilan[s] && !ozel.includes(s)));
  return { email, password, sites, sifre, yazilan, kayitli, devam, bekle, remember: d.has('remember') ? d.get('remember') === 'on' : !f.elements.remember };
}
const adlar = l => l.map(s => SITE_NAMES[s]).join(', ').replace(/, ([^,]*)$/, ' ve $1');
// Yanıtı forma işler. Şifresi kabul edilmeyen (ya da yazılan şifresi denenemeyen) site varsa ekranda kalınır: hatalar alanların
// altına, özet düğmenin altına yazılır, ilk hatalı alana gidilir ve true döner.
// "Yine de devam et" kabul edilmeyen her sitenin kendi alanının altındadır: basınca sıradaki siteye gidilir, sonuncusunda hedef sayfa açılır.
function atlaDugmesi(f, site, hedef) {
  const id = 'pw-hata-' + (site || 'ana');
  document.getElementById(id)?.insertAdjacentHTML('afterend', `<button type="button" class="btn sm giris-atla" data-giris-atla="${site || 'ana'}" data-hedef="${esc(hedef)}">Yine de devam et</button>`);
}
$view.addEventListener('click', e => {
  const b = e.target.closest('[data-giris-atla]');
  if (!b) return;
  const f = b.closest('form'), hepsi = [...f.querySelectorAll('[data-giris-atla]')], kalan = hepsi.filter(x => x !== b);
  if (!kalan.length) { location.hash = b.dataset.hedef; return; }
  const sonraki = kalan.find(x => hepsi.indexOf(x) > hepsi.indexOf(b)) ?? kalan[0], alan = document.querySelector(`[aria-describedby="pw-hata-${sonraki.dataset.girisAtla}"]`);
  const p = document.getElementById('pw-hata-' + b.dataset.girisAtla);
  p.classList.add('atlandi');
  p.textContent = 'Atlandı. Şifreni sonra Hesap ve Ayarlar\'dan yazabilirsin.';
  b.remove();
  alan?.scrollIntoView({ block: 'center' });
  alan?.focus({ preventScroll: true });
});
function girisIsle(f, g, j, not, hedef = '#/anasayfa') {
  const h = girisHali.get(f), res = { ...(g.devam ? h.res : {}), ...j.results };
  // Ortam şifresi bu kez denenmediyse önceki sonucu geçerlidir
  const ana = g.password || !g.devam ? !!j.ana : h.ana || !!j.ana, yeni = { ...g, password: ana ? null : g.sifre, sites: g.yazilan, res, ana, saved: !!j.saved || (g.devam && h.saved), ortam: j.ortam !== false || (g.devam && h.ortam) };
  if (j.error) Object.assign(yeni, h ?? {});
  girisHali.set(f, yeni);
  hatalariSil(f);
  if (j.saved) f.dataset.hesap = g.email;
  const yaz = html => not.insertAdjacentHTML('beforeend', `<div class="giris-not" role="alert">${html}</div>`);
  if (j.error) { yaz(`<p><b>${esc(j.error)}</b></p>`); return true; }
  const red = SITE_ORDER.filter(s => res[s]?.rejected), kendi = red.filter(s => g.yazilan[s] || !ana);
  const olmadi = SITE_ORDER.filter(s => res[s]?.error), kayitsiz = olmadi.filter(s => g.sites[s] && g.kayitli && !res[s].captcha);
  if (ana) alanHatasi(f, null, g.sifre || !g.kayitli ? 'Bu şifre kabul edilmedi, yenisini yaz.' : 'Kayıtlı şifre kabul edilmedi, yenisini yaz.');
  for (const s of kendi) alanHatasi(f, s, g.yazilan[s] ? 'Bu şifre kabul edilmedi, yenisini yaz.' : `Ortam şifren burada kabul edilmedi, ${SITE_NAMES[s]} şifreni yaz.`);
  for (const s of olmadi) if (g.yazilan[s]) alanHatasi(f, s, res[s].error + '.', false);
  if (!red.length && !kayitsiz.length && yeni.saved) return false;
  const atla = yeni.saved ? [...(ana ? [null] : []), ...SITE_ORDER.filter(s => kendi.includes(s) || kayitsiz.includes(s))] : [];
  atla.forEach(s => atlaDugmesi(f, s, hedef));
  const girilen = SITE_ORDER.filter(s => res[s]?.ok), bolum = f.querySelector('details.site-pw > summary').textContent;
  yaz((ana ? `<p><b>Şifre kabul edilmedi.</b> E-postanı denetle, şifreni yeniden yaz ve Giriş yap'a bas. Şifresi farklı olan siteyi "${esc(bolum)}" bölümüne yaz.</p>` : '')
    + (kendi.length ? `<p><b>${esc(adlar(kendi))}: şifre kabul edilmedi.</b> ${kendi.length > 1 ? 'Bu sitelerin şifrelerini' : 'Bu sitenin şifresini'} yukarıya yaz, yeniden Giriş yap'a bas${yeni.saved ? ' ya da altındaki Yine de devam et\'e bas' : ''}.</p>` : '')
    + (olmadi.length ? `<p><b>${esc(adlar(olmadi))}: girilemedi.</b> ${esc([...new Set(olmadi.map(s => res[s].error))].join('. '))}. Bu bir şifre hatası değil${!yeni.saved || kayitsiz.length ? '; şifre kaydedilmedi, biraz sonra yeniden dene' : ''}.</p>` : '')
    + (girilen.length ? `<p class="muted">Giriş yapılanlar: ${esc(adlar(girilen))}.</p>` : '')
    + (yeni.saved && !atla.length ? `<a class="btn" data-giris-devam href="${esc(hedef)}">Yine de devam et</a>` : ''));
  const ilk = f.querySelector('[aria-invalid]') || f.querySelector('.pw-hata')?.previousElementSibling.querySelector('input');
  ilk?.scrollIntoView({ block: 'center' });
  ilk?.focus({ preventScroll: true });
  return true;
}

// Oturumlar tablosu. Oturum = siteye şu an girilmiş mi; Kayıtlı şifre = site bu şifreyi kabul ediyor mu.
function sessionsSection(a, st) {
  const pill = (cls, t) => `<span class="pill ${cls}">${t}</span>`;
  const rows = SITE_ORDER.filter(s => s in a.sessions).map(site => {
    const alive = a.sessions[site], x = st.sessions[site] || {}, blocked = a.blocked.includes(site);
    const hata = lastLogin?.results?.[site]?.error;
    const durum = (alive === null ? pill('gray', '…') : alive && blocked ? '<span class="pill gray" title="Önceki girişin oturumu henüz kapanmadı; kapanınca yeni şifre gerekir">eski oturum</span>' : alive ? pill('ok', 'açık')
      : blocked ? pill('gray', 'kapalı') : hata ? `<span class="pill warn" title="${esc(hata)}">girilemedi</span>`
      : a.email && a.direct?.includes(site) && !x.loggedOut ? pill('gray', 'açınca girilir') : loginButton('Giriş', site, true));
    const sifre = !a.email ? pill('gray', 'yok') : blocked ? `<a class="pill bad" href="#/hesap/${site}" title="Yeni şifreyi yaz">geçersiz</a>`
      : a.sifreOk?.includes(site) ? pill('ok', 'geçerli') : pill('gray', 'denenmedi');
    const sil = x.cookies && !x.loggedOut ? `<button type="button" class="btn sm" data-logout="${esc(site)}" aria-label="${esc(SITE_NAMES[site])} oturumunu sil"><span class="uzun-ad">Oturumu sil</span><span class="kisa-ad">Sil</span></button>` : '';
    return `<tr><td><b>${esc(SITE_NAMES[site])}</b></td><td>${durum}</td><td>${sifre}</td><td class="r">${sil}</td></tr>`;
  }).join('');
  return `<h2>Oturumlar</h2><div class="card sec" id="acct-sessions">
    <table class="t sess"><thead><tr><th>Site</th><th>Oturum</th><th>Kayıtlı şifre</th><td></td></tr></thead><tbody>${rows}</tbody></table>
    <label class="check"><input type="checkbox" data-sec="keepAlive"${st.keepAlive ? ' checked' : ''}><span>Oturumları açık tut
      <span class="muted small set-d">Arka planda düzenli sorgu gönderilir. Bildirimler için gereklidir.</span></span></label>
    <div class="set-act"><button type="button" class="btn danger" data-logout="all">Tüm oturumları sil</button>
      <span class="muted small">Cihazdaki oturum verilerini ve çerezleri siler.</span></div></div>`;
}

// Giriş kabul edildi: önceki ekranların bellekteki verisi atılır (başka bir öğrenci girmiş olabilir), ders planı arka planda hazırlanır
function loggedInNow() {
  hasAccount = true;
  for (const k of Object.keys(homeData)) delete homeData[k];
  planData = null;
  acctAlive = {};
  store('plan-hazir', 0);
  setTimeout(preparePlan, 10_000);
}

// Giriş isteği; yanıt gelmezse { error }
async function girisIste(g, ek = {}) {
  const r = await post('/api/account/login', { email: g.email, password: g.password, sites: g.sites, remember: g.remember, ...ek }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : { error: 'Uygulamaya ulaşılamadı' };
  return r && !r.ok && !j.error ? { error: 'Giriş tamamlanmadı, yeniden dene' } : j;
}
async function submitAccount(f) {
  const btn = f.querySelector('button[type=submit]'), g = girisOku(f);
  btn.disabled = true;
  btn.textContent = 'Giriş yapılıyor…';
  f.dataset.hata = '1';                            // sessiz yenileme formu ve altındaki sonucu silmesin
  hatalariSil(f);
  if (g.bekle.length) f.insertAdjacentHTML('beforeend', `<p class="giris-not small muted" role="status">${esc(adlar(g.bekle))}: sonuç bekleniyor…</p>`);
  const j = await girisIste(g);
  if (j.results) lastLogin = { results: { ...lastLogin?.results, ...j.results } };
  if (j.saved) loggedInNow();
  if (!f.isConnected) return;                      // bu arada başka sayfaya geçildi
  btn.disabled = false;
  btn.textContent = 'Giriş yap';
  if (girisIsle(f, g, j, f)) {
    // Kabul edilenler kayıtlı: alanları boşalır. Oturumlar tablosu yenilenir, form ve hatalar yerinde kalır.
    const bosalt = inp => { if (!inp || inp.hasAttribute('aria-describedby')) return; inp.value = ''; inp.placeholder = PW_KAYITLI; inp.required = false; };
    const [a, st] = await Promise.all([api('account?fast=1'), api('status')]).catch(() => []);
    if (!a?.email || !f.isConnected) return;
    f.dataset.ozel = (a.custom || []).join(' ');
    if (j.saved) for (const s of a.custom || []) bosalt(f.elements['site-' + s]);
    if (j.saved && a.anaVar !== false) bosalt(f.elements.password);
    kayitliHatalar(f, a);
    // Yanlış yazılan yeni şifre kaydedilmedi; tablodaki "geçerli" kayıtlı olanındır
    if (Object.entries(j.results || {}).some(([s, x]) => x.rejected && !a.blocked.includes(s))) f.querySelector('div.giris-not')?.insertAdjacentHTML('beforeend', '<p class="muted">Kayıtlı eski şifren değişmedi.</p>');
    const t = document.createElement('template');
    t.innerHTML = sessionsSection(a, st);
    document.querySelector('#acct-sessions tbody')?.replaceWith(t.content.querySelector('tbody'));
    return;
  }
  const ortam = girisHali.get(f).ortam;
  delete f.dataset.hata;
  // Hesap'ta kalınır: Oturumlar tablosunda her sitenin durumu ve sonucu görünür.
  await render();
  // Daha önce reddedilmiş başka bir site hâlâ şifre bekliyorsa ekranda kalınır
  if (document.querySelector('#acct .pw-hata')) return;
  document.getElementById('acct-sessions')?.scrollIntoView({ block: 'center' });
  // Sonuçlar görünür görünmez 3 saniyelik sayaç başlar, sonra Ana Sayfa açılır (kullanıcı bu arada başka sayfaya geçtiyse geçilmez).
  // Ortam yalnızca tarayıcı penceresiyle girilir: pencere aynı anda kendiliğinden açılır, giriş arka planda tamamlanır.
  // Yalnızca başka bir sitenin şifresi değiştiyse Ortam'a dokunulmaz.
  homeCountdown(3);
  const b = ortam && document.querySelector('#acct-sessions [data-login="ortam"]');
  if (b) doLogin(b, { stay: true });
}
function homeCountdown(n) {
  const box = document.getElementById('acct-sessions');
  if (!box || !/^#\/hesap/.test(location.hash)) return;
  let el = document.getElementById('acct-go');
  if (!el) box.insertAdjacentHTML('beforeend', '<p class="muted small" id="acct-go"></p>'), el = document.getElementById('acct-go');
  if (n <= 0) { location.hash = '#/anasayfa'; return; }
  el.innerHTML = `${n} saniye sonra Ana Sayfa açılıyor… <a href="#/hesap" data-acct-stay>Hesap'ta kal</a>`;
  homeTimer = setTimeout(() => homeCountdown(n - 1), 1000);
}
let homeTimer = null;
$view.addEventListener('click', e => {
  if (!e.target.closest('[data-acct-stay]')) return;
  e.preventDefault();
  clearTimeout(homeTimer);
  document.getElementById('acct-go')?.remove();
});

// ---------- Hakkında ve SSS: Hakkımızda, Okulun Siteleri, Sık Sorulan Sorular, Sorumluluk Reddi (alt menüde ayrı sayfalar) ----------
// Google Play'den kurulan telefon sürümü: güncellemeleri Play yapar, pil ayarı listeden seçilir.
const IS_PLAY = window.Native?.dagitim?.() === 'play';
const aboutCard = (title, html) => `<section class="card about"><h3>${esc(title)}</h3>${html}</section>`;
// #/hakkinda/sss/<sıra>: o soru açık gelir
function viewSss(r, ctx) {
  const y = scrollAt.get(scrollKey);                                    // geri dönüldüyse bırakıldığı yer
  ctx.after = () => {
    const soru = r.param ? $view.querySelectorAll('.faq')[+r.param] : null;
    if (!soru) return;
    soru.open = true;
    if (y !== undefined) return;
    soru.scrollIntoView({ block: 'center' });
    soru.querySelector('summary').focus({ preventScroll: true });
  };
  return header('Sık Sorulan Sorular') + `<div class="hk">${sssHtml()}</div>`;
}
const viewSiteler = () => header('Okulun Siteleri', 'Her zaman doğrudan okulun sitesine gidebilirsin') + `<div class="hk">${sitelerHtml()}</div>`;
const viewSorumluluk = (r, ctx) => { ctx.after = kabulYaz; return header('Sorumluluk Reddi') + `<div class="hk">${sorumlulukHtml()}<details class="card about" data-lisans><summary>Açık kaynak lisansları</summary><pre class="lisans">Yükleniyor…</pre></details></div>`; };
document.addEventListener('toggle', async e => {
  const d = e.target;
  if (!d.matches?.('[data-lisans]') || !d.open || d.dataset.tamam) return;
  const m = await fetch('lisanslar.txt').then(r => (r.ok ? r.text() : ''), () => '');
  if (m) d.dataset.tamam = '1';
  d.querySelector('pre').textContent = m || 'Açılamadı, kapatıp yeniden aç.';
}, true);
const viewGeriBildirim = (r, ctx) => { ctx.after = surumYaz; return header('Geri Bildirim') + `<div class="hk">${geriBildirimHtml()}<div id="surum-b" class="hk-surum"></div></div>`; };
const viewHakkimizda = (r, ctx) => { ctx.after = surumYaz; return header('Hakkımızda') + `<div class="hk">${hakkimizdaHtml()}${isGuest() ? '<p class="muted small"><a href="#/geri-bildirim">Geri Bildirim</a></p>' : ''}<div id="surum-b" class="hk-surum"></div></div>`; };
const hakkimizdaHtml = () => `<div class="hk-kart">` +
    aboutCard('ETÜ Ortam', `<p>Ortam, UBS, Uzak, UZAKYDB, Webmail ve Piazza tek, sade bir uygulamada. TOBB ETÜ öğrencileri için bağımsız bir öğrenci projesidir.</p>`) +
    aboutCard('Nasıl çalışır?', `<ul>
      <li>Uygulama <b>senin bilgisayarında</b> çalışır ve okulun sitelerine doğrudan bağlanır. Arada başka bir sunucu yoktur.</li>
      <li>Yalnızca açtığın ekranın bilgisi okuldan alınır.</li>
      <li>Doğrulama (CAPTCHA) isteyen işlemler okulun sitesinde yapılır.</li></ul>`) +
    aboutCard('Verilerin', `<ul>
      <li>Şifren yalnızca "Beni hatırla" seçiliyse saklanır: bu bilgisayarda, Windows'un şifreli kasasında.</li>
      <li>Oturumlar ve okuldan alınan bilgiler bu bilgisayarda şifreli durur. Hiçbir yere gönderilmez.</li>
      <li>Bildirim e-postaları kendi adresinden sana gönderilir.</li></ul>`) +
    aboutCard('Açık kaynak', `<p>Kodun tamamı herkese açık: <a href="https://github.com/Soft-Coder-183/ortam-sade" target="_blank" rel="noopener">github.com/Soft-Coder-183/ortam-sade</a> (MIT lisansı).</p>`) + '</div>';
// Sürüm bilgisi sonradan gelebilir; sayfa onu beklemez
async function surumYaz() {
  const yaz = () => {
    const el = document.getElementById('surum-b');
    if (el) el.innerHTML = `<p>Sürüm: ETÜ Ortam <b id="app-ver">${esc(updateInfo?.current || '…')}</b> <span class="pill warn" title="Beta sürüm: hata olabilir">Beta</span></p>
      <p class="muted">${updateInfo?.store ? 'Güncellemeler Google Play\'den gelir.' : 'Güncellemeler yalnızca onayınla kurulur.'}</p>
      ${updateInfo?.store ? `<a class="btn" href="${esc(updateInfo.url)}" target="_blank" rel="noopener">${icon('download')}Google Play'de aç</a>`
        : `<button type="button" class="btn" data-upd-check>${icon('download')}Güncellemeleri denetle</button>`}`;
  };
  yaz();
  if (updateInfo) return;
  updateInfo ??= await fetch('/api/update').then(r => r.json()).catch(() => null);
  if (updateInfo) yaz();
}
const SSS = [
  ['Bu, okulun resmî uygulaması mı?', 'Hayır. Bağımsız bir öğrenci projesidir; TOBB ETÜ ile resmî bir bağı yoktur.'],
  ['Şifrem nerede duruyor, güvende mi?', '"Beni hatırla" seçiliyse yalnızca bu bilgisayarda şifreli saklanır, başka bir yere gönderilmez. Hesap ve Ayarlar\'daki "Kayıtlı bilgileri sil" ile silebilirsin.'],
  ['Şifrelerim her sitede aynı değil, ne yapmalıyım?', 'Giriş ekranında "Bazı sitelerde şifren farklı mı?" bölümünü ya da Hesap ve Ayarlar\'da "Siteye özel şifreler"i aç ve farklı olan şifreyi yaz. Boş bıraktığın sitelerde Ortam şifren denenir.'],
  ['Windows "bilgisayarınızı korudu" diyor, güvenli mi?', 'Kurulum dosyası kod imzası sertifikasıyla imzalı olmadığı için Windows onu tanımıyor. Uyarıda "Ek bilgi"ye, sonra "Yine de çalıştır"a bas. Kod açıktır ve dosya GitHub\'da bu koddan üretilir. Zip sürümünü kullanıyorsan açmadan önce zip\'e sağ tıkla, Özellikler\'de "Engellemeyi kaldır"ı işaretle.'],
  ['Android "zararlı olabilir" diyor, ne yapmalıyım?', 'Uygulama Play Store dışından geldiği ve imzası Google\'ca tanınmadığı için Play Protect uyarıyor. Küçük yazılı "Yine de yükleyin"e bas. Çıkmazsa Play Store\'da profilinden Play Protect ayarlarına gir, "Uygulamaları Play Protect ile tara"yı kurulum süresince kapat, sonra yeniden aç.'],
  ['Uygulama hangi adreslere bağlanıyor?', 'Okulun siteleri (etu.edu.tr), Piazza, mevzuat kaynakları (mevzuat.gov.tr, Resmî Gazete) ve Ders Arşivi için Google Drive.' + (IS_PLAY ? ' Ders programı denetimi için de GitHub.' : ' Yeni sürüm ve ders programı denetimi için de GitHub.') + ' Başka bir yere bağlanmaz.'],
  ['Neden web sitesi değil de uygulama?', 'Web sitesi olsaydı şifren o sitenin sunucusundan geçerdi. Uygulama senin cihazında çalışır ve okula doğrudan bağlanır.'],
  ['Okulun sunucularını yorar mı?', 'Hayır. Yalnızca açtığın ekranın bilgisi istenir; arka plandaki kontroller seyrektir.'],
  ['Bildirimler nasıl geliyor?', 'Piazza ve Uzak\'a yeni içerik eklenince bildirim gelir; istersen e-posta da. Sınavların bir gün önceden hatırlatılır. Akademik takvim hatırlatmaları kapalı gelir. Hesap ve Ayarlar > Bildirimler\'den ayarlanır.'],
  ['İndirdiğim dosyanın bu koddan üretildiğini nasıl anlarım?', 'GitHub CLI ile: gh attestation verify OrtamSade-win-x64.zip --repo Soft-Coder-183/ortam-sade. "Verification succeeded" yazıyorsa dosya bu depodan üretilmiştir.'],
  ['Otomatik silme e-postalarımı kalıcı olarak siler mi?', 'Hayır, e-postalar Çöp kutusuna taşınır ve oradan geri alınabilir. "Çöp kutusunu boşalt" açıksa Çöp\'tekiler 30 gün sonra kalıcı silinir. Yıldızlılar hiç silinmez.'],
  ['Bazı bilgiler neden yok?', 'Ortam bazı bilgileri doğrulamalı aramayla veriyor. Uygulama doğrulamaları aşmaz, okulun sayfasına bağlantı verir.'],
  ['Uzak\'ta sınav ya da ödev yükleme olursa?', 'İçerik uygulamada görünür. Sınava başlama, ödev yükleme gibi işlemler okulun sitesinde yapılır ("Sitede aç").'],
  ['Uygulama nasıl güncellenir?', IS_PLAY ? 'Google Play güncellemeleri kendisi yapar. Şifren, oturumların ve ayarların korunur.'
    : 'Yeni sürüm çıkınca uygulama sorar; onaylamadan hiçbir şey indirilmez. Şifren, oturumların ve ayarların korunur.'],
  ['Mevzuat yanıtları ne kadar güvenilir?', 'Her yanıtın altında dayandığı madde yazar; madde değişirse uyarı çıkar. Resmî işlemlerde Öğrenci İşleri esastır.'],
  ['Bir dersin açılıp açılmayacağını nereden biliyorsunuz?', 'Müfredattan, bölüm çizelgelerinden ve dersin geçmişte açıldığı dönemlerden tahmin edilir. Kesin değildir; o dönemin dersleri ders kayıtlarında belli olur. Eksik ya da yanlış görürsen Ders Bilgisi sayfasından gönderebilirsin.'],
  ['Açılan Dersler\'deki şube ve saatler ne kadar güncel?', 'Sayfada son güncelleme tarihi yazar. Kayıttan önce okulun programından kontrol et.'],
  ['Uygulama arka planda çalışıyor mu?', 'Pencereyi kapatınca tepside çalışmaya devam eder, bildirimler gelir. Tamamen kapatmak için tepsideki simgeden Kapat\'ı ya da Hesap ve Ayarlar > Uygulama > "Uygulamayı kapat"ı kullan.'],
  ['Oturumların açık tutulması güvenli mi?', 'Oturumlar yalnızca bu bilgisayarda şifreli saklanır. İstersen Hesap ve Ayarlar\'dan oturumları silebilir ya da PIN koyabilirsin.'],
  ['Okulun sitelerine doğrudan nasıl giderim?', 'Adresler Hakkında ve SSS > Okulun Siteleri sayfasında.'],
  ['Neden bazen eski bilgi görüyorum?', 'Hız için önce son kaydedilen bilgi gösterilir, birkaç saniye içinde yenilenir.'],
  ['Bir sorun buldum, ne yapmalıyım?', 'Menüdeki Geri Bildirim sayfasından yaz. Önemli işlemlerde okulun kendi sitesini esas al.'],
];
// Uygulamanın bağlandığı okul sitelerinin ve sık kullanılan sayfaların orijinal adresleri: her zaman doğrudan okulun sitesine gidilebilsin.
const SITE_LINKS = [
  ['Uygulamanın bağlandığı siteler', [
    ['Ortam', 'https://ortam.etu.edu.tr/', 'Profil, dersler, ders programı, sınav takvimi, başvurular'],
    ['UBS (Üniversite Bilgi Sistemi)', 'https://ubs.etu.edu.tr/', 'Transkript, ders kaydı, belgeler'],
    ['Uzak', 'https://uzak.etu.edu.tr/', 'Ders içerikleri, ödevler, duyurular (Moodle)'],
    ['UZAKYDB', 'https://uzakydb.etu.edu.tr/', 'Yabancı Diller dersleri (Moodle)'],
    ['Webmail', 'https://webmail.etu.edu.tr/roundcube/', 'Okul e-postası'],
    ['Piazza', 'https://piazza.com/class', 'Ders soru-cevap'],
  ]],
  ['Okulun web sitesi', [
    ['TOBB ETÜ', 'https://www.etu.edu.tr/', ''],
    ['Ders Programı', 'https://ortam.etu.edu.tr/Guz-Donemi-Ders-Programi', 'Okulun dönem ders programı araması'],
    ['Akademik Takvim', 'https://www.etu.edu.tr/tr/akademik-takvim', ''],
    ['Öğrenci İşleri', 'https://www.etu.edu.tr/tr/ogrenci-isleri', 'Duyurular ve sık sorulan sorular'],
    ['Mevzuat', 'https://www.etu.edu.tr/tr/sayfa/mevzuat', 'Yönetmelik ve yönergeler'],
    ['Akademik kadro', 'https://www.etu.edu.tr/tr/akademik', 'Fakülte ve bölümler'],
    ['Yabancı Diller Bölümü', 'https://www.etu.edu.tr/tr/bolum/yabanci-diller-bolumu', ''],
    ['Bilişim Portalı', 'https://bilisim.etu.edu.tr/linkler', 'Okulun bilişim hizmetleri'],
  ]],
  ['Bu proje', [
    ['ETÜ Ortam (GitHub)', 'https://github.com/Soft-Coder-183/ortam-sade', 'Kaynak kod'],
    ['Sürümler', 'https://github.com/Soft-Coder-183/ortam-sade/releases', 'İndirme ve sürüm notları'],
    ['Sorun bildir', 'https://github.com/Soft-Coder-183/ortam-sade/issues', ''],
  ]],
];
const sitelerHtml = () => `<div class="hk-kart">${SITE_LINKS.map(([title, list]) => `<section class="card about hk-site"><h3>${esc(title)}</h3>${list.map(([name, url, note]) =>
    `<div class="mi"><a class="mi-main" href="${esc(url)}" target="_blank" rel="noopener">${icon('external')}<span>${esc(name)}</span></a>
      <div class="muted small">${esc(url.replace(/^https:\/\//, '').replace(/\/$/, ''))}${note ? `<br>${esc(note)}` : ''}</div></div>`).join('')}</section>`).join('')}</div>`;
const sssHtml = () => `<div class="card faq-l">${SSS.map(([q, a]) =>
  `<details class="faq"><summary><span>${esc(q)}</span><span class="chev" aria-hidden="true">›</span></summary><p>${esc(a)}</p></details>`).join('')}</div>`;
// Sorumluluk metni hem Hakkında sayfasında hem ilk açılıştaki onay ekranında aynıdır. Metin değişirse AGREE_VER'i artır (herkesten yeniden onay istenir).
const AGREE_VER = 6;
const SORUMLULUK = `<h3>Güvenlik</h3><ul class="sor-guven">
  <li><b>Şifrelerini toplamıyoruz.</b> Uygulamanın sunucusu yoktur. Şifrelerin yalnızca okulun ve Piazza'nın giriş sayfalarına gönderilir; geliştiriciye ya da başka bir yere gitmez.</li>
  <li><b>Bilgilerin cihazında kalır.</b> Kayıtlı şifren cihazında şifreli saklanır. Hesap ve Ayarlar'dan istediğin an silebilirsin. Geliştiriciye yalnızca Geri Bildirim'den ya da ders bilgisi formundan kendin gönderdiğin mesaj, okul e-posta adresinle birlikte gider.</li>
  <li><b>Kodu herkese açık.</b> Uygulamanın ne yaptığını isteyen herkes GitHub'da inceleyebilir.</li></ul>
<h3>Bilmen gerekenler</h3><ul>
  <li><b>Resmî değildir.</b> Bu uygulama, TOBB Ekonomi ve Teknoloji Üniversitesi'nin resmî bir uygulaması değildir; üniversite tarafından geliştirilmemiş, onaylanmamış ve desteklenmemektedir. Okulun adları ve sistemleri yalnızca hangi siteye bağlanıldığını belirtmek için anılır.</li>
  <li><b>Bilgiler okulun sitelerinden anlık alınır.</b> Gösterim sırasında hata, eksik ya da gecikme olabilir. Ders kaydı, not, sınav tarihi ve yeri, başvuru ve ödeme gibi resmî konularda <b>okulun kendi sistemleri esastır</b>.</li>
  <li><b>Açılan Dersler ve ders planı.</b> Ders, şube ve saat bilgisi güncel olmayabilir ve değişebilir. Çakışmasız görünen bir plan, sonradan yapılan ders değişikliklerinde geçerli olmayabilir. Ders kaydından önce okulun kendi programından kontrol etmek sana aittir.</li>
  <li><b>Akademik Takvim ve ders programı.</b> Takvim güncel olmayabilir; son günlerde ve önemli işlerde okulun kendi takvimine bakmalısın. Şu anki dersin yeri ya da saati başka olabilir.</li>
  <li><b>Mevzuat özetleri bilgi amaçlıdır.</b> Mevzuat bölümündeki hızlı yanıtlar ve belge metinleri okulun yayımladığı metinlerden özetlenir ya da otomatik aktarılır; her yerde dayandığı kaynak gösterilir ama özet ve aktarımda hata, eksik ya da güncelliğini yitirmiş bilgi olabilir. Esas olan kaynak belge ve okulun yetkili birimleridir; mevzuat özetlerine dayanılarak yapılan ya da yapılmayan başvuru ve işlemlerden geliştirici sorumlu tutulamaz.</li>
  <li><b>Beta sürümdür.</b> Uygulama geliştirilmeye devam ediyor; yeni özellikler gerçek hesaplarda yeterince denenmemiş olabilir, hata ve eksik olabilir. Bir sorun görürsen Geri Bildirim'den yaz. Eski sürümleri kullanıyorsan son sürüme güncelle.</li>
  <li><b>Hesaplamalar tahmindir.</b> Ortalama ve ders planı hesapları yönetmeliğe göre yapılır ama resmî sonuç yerine geçmez.</li>
  <li><b>E-postalar senin adınadır.</b> Uygulama, senin okul e-posta hesabınla e-posta gönderebilir, taslak oluşturabilir ve e-postaları okundu yapıp taşıyabilir ya da silebilir (ör. Geri Bildirim, bildirim özetleri, okundu bilgisi taslağı, ayarlarını açtığın otomatik silme). Bunlar senin hesabından yapılmış sayılır; ayarlarını bilerek açıp kapatman gerekir.</li>
  <li><b>İşlemler senin onayınla yapılır.</b> Form gönderme, e-posta gönderme/silme gibi işlemler yalnızca senin tıklamanla ya da açtığın bir ayarla okulun sistemine iletilir ve oradaki işlemle aynı sonucu doğurur.</li>
  <li><b>Şifre ve cihaz güvenliği sende.</b> Şifren ve oturum bilgilerin yalnızca bu cihazda tutulur. Cihazına bulaşan zararlı yazılım, başkasının cihazına erişmesi ya da şifreni uygulama dışında bir yerde paylaşman sonucu oluşan zarardan geliştirici sorumlu tutulamaz. Cihazını ve şifreni korumak, istersen PIN koymak sana aittir.</li>
  <li><b>Kullanım sorumluluğu kullanıcıdadır.</b> Uygulamayı okulun bilgi işlem kurallarına uygun kullanmak kullanıcının sorumluluğundadır. Uygulama doğrulama (CAPTCHA) ve güvenlik önlemlerini aşmaz.</li>
  <li><b>Garanti verilmez.</b> Uygulama "olduğu gibi" sunulur; kullanımından doğabilecek veri kaybı, gecikme, kaçırılan işlemler ya da yanlış bilgiye dayanan kararlardan geliştirici sorumlu tutulamaz.</li></ul>`;
const sorumlulukHtml = () => `<div class="card about hk-sor">${SORUMLULUK}</div><p class="muted small" id="agree-at"></p>`;
function kabulYaz() {
  const el = document.getElementById('agree-at');
  if (el && agreeInfo) el.textContent = `Bu koşulları ${new Date(agreeInfo.at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })} tarihinde kabul ettin.`;
}

// ---------- İlk açılışta koşulların onayı ----------
// Kabul (sürüm, zaman, metnin SHA-256 özeti) bu cihazda ayar dosyasında tutulur; hiçbir yere gönderilmez. Metin ya da AGREE_VER değişince yeniden sorulur.
let agreeInfo = null;
async function checkAgreement(force = false) {
  const r = await fetch('/api/agreement').catch(() => null);
  if (!r?.ok) return;
  const j = await r.json();
  agreeInfo = j.accepted?.ver === AGREE_VER ? j.accepted : null;
  kabulYaz();
  if (!agreeInfo && (hasAccount || force) && !document.getElementById('agree')) showAgreement();   // girişsiz (misafir) kullanımda sorulmaz; giriş ekranına gelince sorulur
}
const asDialog = (d, label) => { d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', label); };
function showAgreement() {
  const d = document.createElement('div');
  d.id = 'agree';
  asDialog(d, 'Kullanım koşulları');
  d.innerHTML = `<form class="agree-box" data-agree-form><h2>Kullanım koşulları</h2>
    <p class="muted">Devam etmeden önce lütfen oku. Kabulün bu cihazda kayıtlı kalır.</p>
    <div class="agree-text">${SORUMLULUK}</div>
    <label class="agree-chk"><input type="checkbox" name="ok" required> Okudum, anladım ve kabul ediyorum.</label>
    <button type="submit" class="btn primary" disabled>Kabul et ve devam et</button>
    ${hasAccount ? '' : `<button type="button" class="btn wc-back" data-agree-back>${icon('chevron-left')}Geri</button>`}<p class="lock-msg"></p></form>`;
  document.body.appendChild(d);
  document.body.classList.add('locked');
  const f = d.querySelector('form');
  f.ok.addEventListener('change', () => { f.querySelector('button').disabled = !f.ok.checked; });
}
document.addEventListener('click', e => { if (e.target.closest('[data-agree-back]')) loginBack(); });
document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-agree-form]');
  if (!f) return;
  e.preventDefault();
  let hash = '';
  try { hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(SORUMLULUK)))].map(b => b.toString(16).padStart(2, '0')).join(''); } catch {}
  const r = await post('/api/agreement', { ver: AGREE_VER, hash }).catch(() => null);
  if (!r?.ok) { f.querySelector('.lock-msg').textContent = 'Kaydedilemedi, yeniden dene.'; return; }
  agreeInfo = (await r.json()).accepted;
  document.getElementById('agree')?.remove();
  if (!document.getElementById('lock')) document.body.classList.remove('locked');
});

// ---------- Hakkında > Geri Bildirim ----------
// Mesaj kullanıcının okul postasından (Webmail) geliştiriciye gider (POST /api/feedback).
// Alıcı adresi arayüzde gösterilmez; gönderilen e-postanın kopyası Webmail'de Gönderilmiş kutusunda kalır.
// Misafirin okul postası olmadığından form yerine giriş düğmesi ve GitHub bağlantısı görünür.
const geriBildirimHtml = () => `<div class="card about hk-fb"><p><b>Hata mı gördün, bir isteğin mi var?</b> Her türlü geri bildirime ve öneriye açığız; geliştiricimiz düşüncelerini dikkate alır.</p>${isGuest()
  ? `<p>Mesaj okul e-posta adresinden gönderildiği için önce giriş yapmalısın.</p>
    <div class="row"><button type="button" class="btn primary" data-guest-login>${icon('login')}Giriş yap</button><a class="btn" href="https://github.com/Soft-Coder-183/ortam-sade/issues" target="_blank" rel="noopener">${icon('external')}GitHub'da yaz</a></div>`
  : `<form id="fb-form" class="fb-form">
    <label class="fb-l" for="fb-text">Mesajın</label>
    <textarea id="fb-text" name="text" rows="4" maxlength="5000" required minlength="5"
      placeholder="Hata mı aldın? Eklenmesini ya da değiştirilmesini istediğin bir özellik var mı?"></textarea>
    <div class="row"><button type="submit" class="btn primary">${icon('send')}Gönder</button></div>
    <p class="muted small">Mesaj okul e-posta adresinden gider. Geliştirici adresini görür, adını görmez. Adresin yalnızca yanıt için kullanılır, mesaj en geç 6 ayda silinir. Uygulama sürümü mesaja eklenir.</p>
    <div id="fb-out" aria-live="polite"></div>
  </form>`}<p class="muted small">Bir dersin açıldığı dönemleri, dersi veren hocaları veya dersin ortalamasını biliyorsan <a href="#/arsiv/ders/gonder">ders bilgisi gönder</a>.</p></div>`;
$view.addEventListener('submit', async e => {
  if (e.target.id !== 'fb-form') return;
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button[type=submit]'), out = document.getElementById('fb-out'), d = new FormData(f);
  btn.disabled = true;
  out.innerHTML = `<p class="muted small">${icon('loader', 'spin')} Gönderiliyor…</p>`;
  const r = await post('/api/feedback', { text: d.get('text') }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : { error: 'Uygulamaya ulaşılamadı' };
  btn.disabled = false;
  if (r?.status === 401) { out.innerHTML = loginGate(j.site, j.siteName, true); return; }
  if (!r?.ok) { out.innerHTML = `<p class="fb-err">${esc(j.error || 'Gönderilemedi.')}</p>`; return; }
  f.querySelector('textarea').value = '';
  out.innerHTML = `<p class="fb-ok">Teşekkürler, geri bildirimin gönderildi. Kopyası Webmail'de Gönderilmiş kutusunda.</p>`;
});

// ---------- Mevzuat ----------
// Okulun Mevzuat sayfasındaki kanun, yönetmelik ve yönergeler uygulamanın içinde madde madde okunur ve aranır.
// Ekstra altında: #/ekstra/mevzuat[/ara/<arama> | /tumu | /belge/<belge>[/<madde | p<paragraf>>]] · #/ekstra/duyurular[/<duyuru>]
// (Eski #/mevzuat/… bağlantıları yönlendirmede yenisine çevrilir.)
const fmtDay = s => s ? new Date(s + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const mdBold = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const artLabel = a => !a ? '' : a.startsWith('ek') ? `Ek madde ${a.slice(2)}` : a.startsWith('g') ? `Geçici madde ${a.slice(1)}` : `Madde ${a}`;
// Mevzuat uyarısı: yanıtlar ve belge metni özet ve aktarımdır, hata ya da eksik olabilir; esas olan kaynak belge ve okulun kendisidir.
const MV_UYARI = `<div class="card mv-disc"><b>Bilgi amaçlıdır, resmî değildir.</b> Buradaki yanıtlar okulun mevzuat metinlerinden özetlenmiştir; özet ve aktarımda hata, eksik ya da güncel olmayan bilgi olabilir. Her yanıtın altında dayandığı madde gösterilir, esas olan o maddedir. Başvuru ve resmî işlemlerden önce güncel metni ve Öğrenci İşleri'ni esas al; bu bilgilere dayanarak yapılan işlemlerden geliştirici sorumlu değildir.</div>`;
const mvHref = (id, at) => `#/ekstra/mevzuat/belge/${encodeURIComponent(id)}${at ? '/' + encodeURIComponent(at) : ''}`;
const MV_KIND = { mg: 'mevzuat.gov.tr', rg: 'Resmî Gazete', pdf: 'PDF', docx: 'Word', doc: 'Word', link: 'Okulun sitesi' };
// Aranan sözleri metinde işaretler (şapka/nokta ve büyük-küçük harf farkı gözetmeden)
const FOLDS = { a: 'aâAÂ', c: 'cçCÇ', g: 'gğGĞ', i: 'iıİIîÎ', o: 'oöOÖ', s: 'sşSŞ', u: 'uüûUÜÛ' };
function markTerms(text, terms) {
  const parts = (terms || []).filter(t => t.length > 1).map(t => [...t].map(ch => FOLDS[ch] ? `[${FOLDS[ch]}]` : ch === ' ' ? '\\s*' : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(''));
  if (!parts.length) return esc(text);
  return esc(String(text).replace(new RegExp(parts.join('|'), 'gi'), m => `\u0001${m}\u0002`)).replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
}
const mvSearchBox = (q = '') => `<form class="card ac-search mv-search" data-mv-search><input type="search" name="q" value="${esc(q)}" autocomplete="off"
  placeholder="Mevzuatta ara: yandal başvuru, kayıt dondurma, dersten vazgeçme…" aria-label="Mevzuatta ara"><button class="btn primary" type="submit">Ara</button></form>`;

function mvAnswerCard(x, open, plan) {
  const cites = x.cites.map(c => {
    const label = `${esc(c.title)}, ${artLabel(c.a).toLocaleLowerCase('tr')}${c.t ? ` <span class="muted">(${esc(c.t)})</span>` : ''}`;
    const warn = c.ok === false ? ' <span class="mv-warn">Bu maddenin metni değişmiş görünüyor; yanıtı maddeden kontrol et.</span>'
      : c.ok === null ? ' <span class="mv-warn">Kaynak şu an açılamadı.</span>' : '';
    return `<li>${c.id ? `<a href="${mvHref(c.id, c.a)}">${label}</a>` : label}${warn}</li>`;
  }).join('');
  const now = Date.now();
  const cal = x.calendar.map(c => {
    const live = c.start && c.end && c.start <= now && now <= c.end, next = c.start > now;
    return `<li class="${live ? 'live' : ''}">${icon('calendar')}<span><b>${esc(c.when)}</b> · ${esc(c.what)} <span class="muted">(${esc(c.term)}${live ? ', şu an açık' : next ? '' : ', geçti'})</span></span></li>`;
  }).join('');
  const news = x.news.map(n => `<li>${icon('megaphone')}<span><a href="#/ekstra/duyurular/${encodeURIComponent(n.path.split('/').pop())}">${esc(n.title)}</a> <span class="muted">${esc(n.ago)}</span></span></li>`).join('');
  return `<details class="card mv-ans" data-keep="mv-${esc(x.id)}"${open ? ' open' : ''}><summary>${esc(x.q)}</summary>
    <p>${mdBold(x.a)}</p>
    <p class="mv-disc-s muted small">Özettir; hata ya da eksik olabilir. Esas olan aşağıdaki kaynak maddedir.</p>
    ${cal ? `<div class="mv-sub">Akademik Takvim</div><ul class="mv-list">${cal}</ul>` : ''}
    ${news ? `<div class="mv-sub">Öğrenci İşleri duyurusu</div><ul class="mv-list">${news}</ul>` : ''}
    ${mvMine(x.id, plan)}
    <div class="mv-sub">Kaynak</div><ul class="mv-cites">${cites}</ul></details>`;
}

// Yazarken de arar: yalnızca sonuç bölümü yenilenir, imleç kutuda kalır. Metinler cihazda olduğu için okula istek gitmez.
let mvSeq = 0, mvTimer = null;
async function mvYaz(q) {
  const no = ++mvSeq, kutu = document.getElementById('mv-sonuc');
  if (!kutu) return;
  history.replaceState(history.state, '', '#/ekstra/mevzuat' + (q ? '/ara/' + encodeURIComponent(q) : ''));
  kutu.setAttribute('aria-busy', 'true');
  const html = await mvSonuc(q).catch(() => '<div class="card msg">Arama şu an yapılamadı.</div>');
  if (no !== mvSeq || !kutu.isConnected) return;
  kutu.innerHTML = html;
  kutu.removeAttribute('aria-busy');
}
document.addEventListener('input', e => {
  const i = e.target.closest?.('[data-mv-search] input[name=q]');
  if (!i || !document.getElementById('mv-sonuc')) return;
  clearTimeout(mvTimer);
  const q = i.value.trim();
  if (q.length === 1) return;
  mvTimer = setTimeout(() => mvYaz(q), 250);
});
async function viewMvYanitlar(r, bar = '') {
  const q = (r.param || '').trim();
  mvSeq++;
  return header('Mevzuat', 'Sık sorulan kurallar ve bütün mevzuatta arama') + bar + MV_UYARI + mvSearchBox(q) + `<div id="mv-sonuc" aria-live="polite">${await mvSonuc(q)}</div>`;
}
async function mvSonuc(q) {
  // Transkript (UBS) varsa yanıtların altında "senin durumun" gösterilir; UBS yavaşsa ya da kapalıysa beklenmez
  const planP = Promise.race([api('plan').catch(() => null), new Promise(ok => setTimeout(() => ok(null), 4000))]);
  const [ans, res, plan] = await Promise.all([api('mevzuat-yanitlar'), q ? api('mevzuat-ara?q=' + encodeURIComponent(q)) : null, planP]);
  if (!q) fetch('/api/mevzuat-ara?q=').catch(() => {});      // arama dizinini arka planda hazırla (ilk aramada beklenmesin)
  // Hızlı yanıt eşleşmesi: sözlerin kökü (son ekleri kırpılmış hâli) soruda, etiketlerde ya da yanıtta geçmeli.
  // Eş anlamlı karşılık ("kayıt dondurma" → "izin") yalnızca soru ve etiketlerde aranır; yoksa her yanıt eşleşir.
  const stem = w => w.slice(0, Math.max(4, w.length - 3));
  const words = trFold(q).split(/\s+/).filter(w => w.length > 1).map(stem);
  const alt = (res?.also ?? []).map(a => a.split(' ').map(stem));
  const hit = x => {
    const head = trFold([x.q, ...x.tags].join(' ')), all = head + ' ' + trFold(x.a);
    return words.length && words.every(w => all.includes(w)) ? 2 + words.filter(w => head.includes(w)).length
      : alt.some(ws => ws.length && ws.every(w => head.includes(w))) ? 1 : 0;
  };
  const list = q ? ans.answers.map(x => [x, hit(x)]).filter(([, s]) => s).sort((a, b) => b[1] - a[1]).map(([x]) => x) : ans.answers;
  let html = '';
  if (q) {
    html += list.length ? `<h2>Hızlı yanıtlar</h2>${list.map(x => mvAnswerCard(x, true, plan)).join('')}` : '';
    html += `<h2>Mevzuatta “${esc(q)}”</h2>`;
    html += res.results.length
      ? `<p class="muted small">${res.total > res.results.length ? `En ilgili ${res.results.length} sonuç (toplam ${res.total})` : `${res.total} sonuç`}, ${res.docs} belgede${res.also?.length ? ` · “${esc(res.also.join('”, “'))}” olarak da arandı` : ''}</p>
         <div class="card mitems mv-hits">${res.results.map(h => `<a class="mv-hit" href="${mvHref(h.id, h.a ?? (h.b != null ? 'p' + h.b : ''))}">
           <span class="mv-hit-h"><b>${esc(h.doc)}</b>${h.a ? ` · ${artLabel(h.a)}${h.t ? ` — ${esc(h.t)}` : ''}` : ''}</span>
           <span class="mv-snip">${markTerms(h.snippet, res.terms)}</span></a>`).join('')}</div>`
      : `<div class="card msg">Bu sözlerle bir madde bulunamadı. Daha kısa ya da farklı bir söz dene (ör. “izin” yerine “dönem izni”).</div>`;
    return html;
  }
  html += `<h2>Hızlı yanıtlar</h2><p class="muted small">Her yanıt altındaki maddeye dayanır.</p>` +
    list.map(x => mvAnswerCard(x, false, plan)).join('') +
    '';
  return html;
}

async function viewMvTumu(bar = '') {
  const ix = await api('mevzuat');
  const row = i => {
    const d = i.dates;
    const when = d ? [d.rg ? `Resmî Gazete ${fmtDay(d.rg.date)}` : '', d.lastAmend ? `son değişiklik ${fmtDay(d.lastAmend)}` : '',
      d.senato?.length ? `son Senato kararı ${fmtDay(d.senato.at(-1))}` : ''].filter(Boolean).join(' · ') : '';
    const main = i.id
      ? `<a class="mi-main" href="${mvHref(i.id)}">${icon('file-text')}<span>${esc(i.title)}</span></a>`
      : `<a class="mi-main" href="${esc(i.url)}" target="_blank" rel="noopener">${icon('external')}<span>${esc(i.title)}</span></a>`;
    return `<div class="mi">${main}<div class="muted small">${esc([MV_KIND[i.kind], when].filter(Boolean).join(' · '))}</div></div>`;
  };
  return header('Mevzuat', 'Bütün yönetmelik ve yönergeler') + bar + MV_UYARI + mvSearchBox() +
    ix.sections.map(s => {
      const main = s.items.filter(i => !i.other), other = s.items.filter(i => i.other);
      return `<h2>${esc(s.title)}</h2>` + (main.length ? `<div class="card mitems">${main.map(row).join('')}</div>` : '') +
        (other.length ? `<details class="card mitems mv-other" data-keep="mv-other-${esc(s.title)}"><summary>Diğer: araştırma merkezleri, personel, idari (${other.length})</summary>${other.map(row).join('')}</details>` : '');
    }).join('') +
    `<p class="muted small">Kaynak: <a href="${esc(ix.source)}" target="_blank" rel="noopener">TOBB ETÜ mevzuat sayfası</a></p>`;
}

const mvNotes = s => s.replace(/\(((?:Değişik|Ek|Mülga|İptal)[^()]*(?:\([^()]*\)[^()]*)*)\)/g, '<span class="mv-note">($1)</span>');
async function viewMvDoc(id, at) {
  const d = await api('mevzuat-doc?id=' + encodeURIComponent(id));
  const dt = d.dates;
  const own = [...(dt.senato || [])].concat(dt.lastAmend || [], dt.rg?.date || []).sort().at(-1) || null;
  const meta = [dt.rg ? `Resmî Gazete: ${fmtDay(dt.rg.date)} (sayı ${esc(dt.rg.no)})` : '', dt.lastAmend ? `Son işlenmiş değişiklik: ${fmtDay(dt.lastAmend)}` : '',
    dt.senato?.length ? `Senato kararları: ${dt.senato.map(fmtDay).join(', ')}` : '', dt.uploaded ? `Okulun sitesine yüklenme: ${fmtDay(dt.uploaded)}` : ''].filter(Boolean);
  const warns = [];
  for (const x of d.related) if (x.lastAmend && own && x.lastAmend > own)
    warns.push(`Bu belgenin bilinen son tarihi ${fmtDay(own)}. Dayandığı <a href="${mvHref(x.id)}">${esc(x.title)}</a> ondan sonra, <b>${fmtDay(x.lastAmend)}</b> tarihinde değişti. Çelişen bir hüküm varsa üst mevzuat geçerlidir.`);
  if (d.kind === 'mg' && !dt.lastAmend && dt.rg && /yönetmeli/i.test(d.title))
    warns.push(`mevzuat.gov.tr'deki bu metinde işlenmiş bir değişiklik notu yok; metin ${fmtDay(dt.rg.date)} tarihli yayımdaki hâli. Sonraki Senato kararları ve yönergeler bazı konuları ayrıca düzenliyor olabilir.`);
  const firstOf = new Set();
  const body = d.blocks.map((b, i) => {
    let idAttr = `id="mv-p${i}"`;
    if (b.a && !firstOf.has(b.a)) { firstOf.add(b.a); idAttr += ` data-art="${esc(b.a)}"`; }
    const x = mvNotes(esc(b.x));
    if (b.k === 'title') return `<h2 class="mv-title" ${idAttr}>${x}</h2>`;
    if (b.k === 'part') return `<h3 class="mv-part" ${idAttr}>${x}</h3>`;
    if (b.k === 'h') return `<h4 class="mv-h" ${idAttr}>${x}</h4>`;
    const cls = b.start ? 'mv-start' : /^\(\d+\)/.test(b.x) ? 'mv-f' : /^([a-zçğıöşü]{1,2}|\d+)\)\s/.test(b.x) ? 'mv-bent' : '';
    return `<p class="${cls}" ${idAttr}>${b.start ? x.replace(/^((?:EK |GEÇİCİ |Ek |Geçici )?MADDE\s*\d+\s*[-–—]?)/i, '<b>$1</b>') : x}</p>`;
  }).join('');
  const toc = d.arts.length ? `<details class="card mv-toc"><summary>Maddeler (${d.arts.length})</summary><div class="mv-toc-list">${d.arts.map(a =>
    `<a href="${mvHref(d.id, a.a)}"><b>${esc(artLabel(a.a).replace('Madde ', ''))}</b> ${esc(a.t || '')}</a>`).join('')}</div></details>` : '';
  mvTarget = at || null;
  return `<p class="mv-back"><a href="#/ekstra/mevzuat/tumu">← Tüm mevzuat</a></p>` + header(d.title, [d.section, MV_KIND[d.kind]].filter(Boolean).join(' · ')) +
    `<div class="card mv-meta">${meta.length ? `<ul>${meta.map(m => `<li>${m}</li>`).join('')}</ul>` : ''}
      <a class="btn" href="${esc(d.url)}" target="_blank" rel="noopener">${icon('external')}Kaynağında aç</a></div>` +
    `<div class="card mv-disc"><b>Bilgi amaçlıdır.</b> Metin kaynağından otomatik alınır; aktarımda hata ya da eksik olabilir, kaynağında açıp karşılaştır. Resmî işlemlerde güncel metin ve Öğrenci İşleri esastır.</div>` +
    warns.map(w => `<div class="banner mv-banner">${w}</div>`).join('') + toc +
    `<article class="card mv-doc">${body}</article>` +
    (d.notes?.length ? `<details class="card mv-notes"><summary>Yayım ve değişiklik çizelgesi</summary>${d.notes.map(n => `<p>${esc(n)}</p>`).join('')}</details>` : '');
}
// Belge açılınca istenen maddeye kaydır ve kısa süre vurgula
let mvTarget = null;
function mvScroll() {
  if (!mvTarget) return;
  const el = /^p\d+$/.test(mvTarget) ? document.getElementById('mv-' + mvTarget) : $view.querySelector(`[data-art="${CSS.escape(mvTarget)}"]`);
  mvTarget = null;
  if (!el) return;
  el.scrollIntoView({ block: 'start' });
  el.classList.add('mv-flash');
  setTimeout(() => el.classList.remove('mv-flash'), 2400);
}

async function viewMvDuyurular(r) {
  if (r.param) return viewMvDuyuru(r.param);
  const n = await api('mevzuat-duyurular');
  return header('Öğrenci İşleri Duyuruları') +
    `<div class="card mitems">${n.items.map(x => `<div class="mi"><a class="mi-main" href="#/ekstra/duyurular/${encodeURIComponent(x.path.split('/').pop())}">${icon('megaphone')}<span>${esc(x.title)}</span></a>
      <div class="muted small">${esc(x.ago)}</div></div>`).join('')}</div>
     <p class="muted small">Kaynak: <a href="${esc(n.source)}" target="_blank" rel="noopener">Öğrenci İşleri</a></p>`;
}
async function viewMvDuyuru(slug) {
  const d = await api('mevzuat-duyuru?path=' + encodeURIComponent('/tr/ogrenci-isleri/duyuru/' + slug));
  const links = d.links.filter(l => l.text && !/^(paylaş|linkedin|twitle)$/i.test(l.text)).map(l => {
    const read = l.docId ? `<a class="btn" href="${mvHref(l.docId)}">${icon('file-text')}Uygulamada oku</a>` : '';
    const old = l.newer?.older ? `<div class="banner mv-banner">Bu bağlantı belgenin <b>eski bir sürümüne</b> gidiyor (${fmtDay(l.uploaded)} tarihli dosya). Mevzuat sayfasındaki daha yeni sürüm: <a href="${mvHref(l.newer.id)}">${esc(l.newer.title)}</a>${l.newer.uploaded ? ` (${fmtDay(l.newer.uploaded)})` : ''}.</div>` : '';
    return `<div class="mi"><a class="mi-main" href="${esc(l.url)}" target="_blank" rel="noopener">${icon(l.kind === 'pdf' ? 'file' : 'external')}<span>${esc(l.text)}</span></a> ${read}${old}</div>`;
  }).join('');
  return `<p class="mv-back"><a href="#/ekstra/duyurular">← Duyurular</a></p>` + header(d.title, 'Öğrenci İşleri duyurusu') +
    `<div class="card mv-news">${d.paras.map(p => `<p>${esc(p)}</p>`).join('')}</div>` +
    (links ? `<h2>Bağlantılar</h2><div class="card mitems">${links}</div>` : '') +
    `<p><a class="btn" href="${esc(d.url)}" target="_blank" rel="noopener">${icon('external')}Okulun sitesinde aç</a></p>`;
}

document.addEventListener('submit', e => {
  const f = e.target.closest('[data-mv-search]');
  if (!f) return;
  e.preventDefault();
  const q = f.q.value.trim();
  clearTimeout(mvTimer);
  if (document.getElementById('mv-sonuc')) return mvYaz(q);
  location.hash = '#/ekstra/mevzuat' + (q ? '/ara/' + encodeURIComponent(q) : '');
});

// Mevzuat sayfası: üstte iki sekme (Hızlı Yanıtlar / Tüm Mevzuat); belge açıkken okuyucu
const MV_TABS = [['', 'Hızlı Yanıtlar'], ['tumu', 'Tüm Mevzuat']];
async function viewMevzuat(r) {
  const p = r.param || '';
  if (p.startsWith('belge/')) { const [, id, at] = p.split('/'); return viewMvDoc(id, at); }
  const tab = p === 'tumu' ? 'tumu' : '';
  const bar = `<div class="tabs">${MV_TABS.map(([id, label]) => `<a href="#/ekstra/mevzuat${id ? '/' + id : ''}" class="${id === tab ? 'on' : ''}">${label}</a>`).join('')}</div>`;
  return tab === 'tumu' ? viewMvTumu(bar) : viewMvYanitlar({ param: p.startsWith('ara/') ? p.slice(4) : '' }, bar);
}

// "Senin durumun": hızlı yanıtın transkriptine (UBS) göre sana uygulanışı. Tahmindir; Öğrenci İşleri'nin hesabı esastır.
function mvMine(id, p) {
  if (!p || p.gano == null) return '';
  const gno = parseFloat(String(p.gano).replace(',', '.'));
  if (!Number.isFinite(gno)) return '';
  const g = fmt2(gno);
  const n = p.courseTerms?.length || 0;            // şimdiye kadarki ders dönemleri (içinde bulunulan dahil)
  const nextN = n + 1;                               // başvurular dönemin başında: sıradaki dönem
  const open = p.failedOpen ?? [];
  const yes = s => `<span class="me-ok">${s}</span>`, no = s => `<span class="me-no">${s}</span>`;
  const lines = [];
  if (id === 'yap-basvuru' || id === 'cap-basvuru') {
    const [lo, hi, min] = id === 'yap-basvuru' ? [3, 6, 3.0] : [3, 5, 3.3];
    lines.push(`${esc(p.nextTerm || 'Gelecek dönem')} <b>${nextN}. ders dönemin</b> olacak: ` + (nextN >= lo && nextN <= hi
      ? yes(`başvuru aralığındasın (${lo}.–${hi}.)${nextN === hi ? ', son hakkın' : ''}.`) : nextN < lo ? no(`henüz erken (en erken ${lo}. ders dönemi).`) : no(`başvuru dönemi geçmiş (en geç ${hi}.).`)));
    lines.push(`GNO ${g}: ` + (gno >= min ? yes(`${fmt2(min)} şartını sağlıyorsun.`) : no(`${fmt2(min)} şartını şu an sağlamıyorsun.`)));
    if (open.length) lines.push(`Henüz geçmediğin ders: ${open.map(f => esc(f.code) + (f.retaking ? ' (bu dönem alıyorsun)' : '')).join(', ')}. "Alman gereken bütün dersleri geçmiş olma" şartı için önemli.`);
    if (id === 'cap-basvuru') lines.push('Sınıfındaki ilk %20 sıralaması transkriptte görünmüyor; Öğrenci İşleri belirler.');
  }
  if (id === 'cap-yap-ilisik') lines.push(`GNO ${g}: yandal sınırı 2,30 → ${gno >= 2.3 ? yes('üstündesin') : no('altındasın')}; ÇAP sınırı 2,75 → ${gno >= 2.75 ? yes('üstündesin') : no('altındasın')}.`);
  if (id === 'vazgecme') {
    const w = p.withdrawals?.length ?? 0, now = (p.withdrawals ?? []).some(x => x.term === p.currentTerm);
    lines.push(`Transkriptine göre <b>${w}/6</b> vazgeçme hakkı kullanılmış` + (p.currentTerm ? (now ? '; bu dönemki hakkını kullandın.' : `; bu dönem (${esc(p.currentTerm)}) hakkın duruyor.`) : '.') +
      (n < 3 ? ' 3. ders döneminden önce vazgeçilemez.' : ''));
  }
  if (id === 'tekrar') lines.push(`CC–BA notlu derslerden tekrar hakkı: <b>${p.improveUsed ?? 0}/${p.improveMax ?? 5}</b> kullanılmış.` +
    (open.length ? ` Tekrar etmen gereken: ${open.map(f => esc(f.code)).join(', ')}.` : ''));
  if (id === 'sinamali') lines.push(n <= 2 ? `İlk iki ders döneminde sınamalı/başarısız sayılmazsın (GNO ${g}).`
    : `GNO ${g}: ${gno >= 2 ? yes('başarılı') : gno >= 1.5 ? no('sınamalı') : no('başarısız')} sayılıyorsun.`);
  if (id === 'kredi' && p.limits) lines.push(`Programın ${p.programCredits} kredi: dönemde <b>en az ${p.limits.min}, en çok ${p.limits.max}</b> kredi alabilirsin.`);
  if (id === 'azami-sure' && p.firstTerm) {
    const y = parseInt(p.firstTerm, 10);
    if (y) lines.push(`İlk lisans dönemin ${esc(p.firstTerm)}. Dört yıllık programdaysan azami süre <b>${y + 6}-${y + 7}</b> eğitim yılının sonunda doluyor (süreye sayılmayan izinler eklenir).`);
  }
  if (!lines.length) return '';
  return `<div class="mv-me"><div class="mv-sub">Senin durumun <span class="muted">· transkriptine göre, tahmini</span></div><ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul></div>`;
}
// ---------- Mevzuat sonu ----------

// ---------- Güvenlik: kilit (PIN), uygulama durumu, oturumlar ----------
// Kilit: PIN açıksa sunucu kilit açılmadan veri vermez (423). Kilit ekranı tüm sayfanın üstünde durur; hareketsizlik süresi
// dolunca (Hesap > Güvenlik) arayüz kendini kilitler. PIN yalnızca sunucuda tuzlu özet olarak saklanır.
let lockInfo = { enabled: false, unlocked: true, idle: 15 };
let lastInput = Date.now();
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true }));
function showLock(msg = '') {
  if (document.getElementById('lock')) { if (msg) document.querySelector('#lock .lock-msg').textContent = msg; return; }
  const d = document.createElement('div');
  d.id = 'lock';
  asDialog(d, 'Uygulama kilitli');
  d.innerHTML = `<form class="lock-box" data-lock-form><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span><h2>Uygulama kilitli</h2>
    <p class="muted">Devam etmek için PIN'ini gir.</p>
    <input name="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="8" pattern="[0-9]*" aria-label="PIN" autofocus>
    <button type="submit">Kilidi aç</button><p class="lock-msg">${esc(msg)}</p></form>`;
  document.body.appendChild(d);
  document.body.classList.add('locked');
  setTimeout(() => d.querySelector('input')?.focus(), 50);
}
document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-lock-form]');
  if (!f) return;
  e.preventDefault();
  const r = await post('/api/lock/unlock', { pin: f.pin.value }).catch(() => null);
  const j = await r?.json().catch(() => ({}));
  if (!r?.ok) { f.pin.value = ''; f.querySelector('.lock-msg').textContent = j?.error || 'Uygulamaya ulaşılamadı'; return; }
  document.getElementById('lock')?.remove();
  document.body.classList.remove('locked');
  lastInput = Date.now();
  lockInfo.unlocked = true;
  if (hasAccount === null) await firstRun();             // uygulama kilitliyken açıldı: kayıtlı hesap var mı ancak şimdi öğrenilir
  render();
  if (!agreeInfo) checkAgreement();
});
async function checkLock() {
  const r = await fetch('/api/lock').catch(() => null);
  if (!r?.ok) return;
  lockInfo = await r.json();
  if (lockInfo.enabled && !lockInfo.unlocked) showLock();
}
// Hareketsizlikte kendiliğinden kilitlenme
setInterval(() => {
  if (!lockInfo.enabled || !lockInfo.idle || document.getElementById('lock')) return;
  if (Date.now() - lastInput > lockInfo.idle * 60_000) { post('/api/lock/lock').catch(() => {}); showLock(); }
}, 15_000);

// Uygulama (sunucu) açık mı: menünün altında küçük gösterge; kapalıysa sayfanın üstünde uyarı
let serverUp = true, guncelleniyor = false;          // güncelleme kurulurken uygulama kısa süre kapanır: uyarı gösterilmez
async function checkServer() {
  if (guncelleniyor) return;
  const ok = await fetch('/api/lock', { cache: 'no-store' }).then(r => r.ok).catch(() => false);
  if (ok === serverUp || guncelleniyor) return;
  serverUp = ok;
  const el = document.querySelector('.srv-state');
  if (el) el.outerHTML = srvStateHtml();
  let b = document.getElementById('srv-down');
  if (!ok && !b) {
    b = document.createElement('div');
    b.id = 'srv-down';
    b.innerHTML = `<b>Uygulama kapalı.</b> Başlat menüsünden yeniden aç; sayfa kendiliğinden yenilenir.`;
    document.body.prepend(b);
  } else if (ok && b) { b.remove(); render(); }
}
setInterval(checkServer, 20_000);
// Uygulamanın bir isteği bağlantı hatasıyla düşerse (sunucu kapandı) ya da kapalıyken biri başarılı olursa gösterge 20 saniyeyi
// beklemeden güncellenir; pencereye/sekmeye dönünce de hemen bakılır.
{
  const plainFetch = window.fetch.bind(window);
  const own = a => /^\/api\//.test(typeof a === 'string' ? a : a?.url?.replace(location.origin, '') ?? '');
  window.fetch = (...a) => plainFetch(...a).then(r => { if (!serverUp && own(a[0])) setTimeout(checkServer, 0); return r; },
    e => { if (serverUp && own(a[0])) setTimeout(checkServer, 0); throw e; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkServer(); });
}
const srvStateHtml = () => `<a class="srv-state${serverUp ? '' : ' down'}" href="#/hesap" title="Uygulamanın durumu: Hesap ve Ayarlar > Uygulama"><i></i>Durum: ${serverUp ? 'Açık' : 'Kapalı'}</a>`;

const dur = ms => { const m = Math.round(ms / 60_000); return m < 60 ? `${m} dk` : m < 1440 ? `${Math.floor(m / 60)} sa ${m % 60} dk` : `${Math.floor(m / 1440)} gün ${Math.floor((m % 1440) / 60)} sa`; };
const clock = t => (t ? new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
const everyText = m => (m < 60 ? `${m} dakikada bir` : m % 60 === 0 ? `${m / 60} saatte bir` : `${(m / 60).toLocaleString('tr-TR')} saatte bir`);
// Güvenlik (PIN) ve Uygulama (çalışma durumu, arka plan işleri) bölümleri
function securitySection(st) {
  const jobs = st.jobs.map(j => `<tr class="${j.on ? '' : 'off'}"><td>${esc(j.label)}</td><td>${j.on ? everyText(j.every) : 'kapalı'}</td><td>${clock(j.last)}</td><td>${j.on ? clock(j.next) : '—'}</td></tr>`).join('');
  return `<h2>Güvenlik</h2>
  <div class="card sec">
    <b>Giriş PIN'i</b> ${st.lock ? '<span class="pill ok">açık</span>' : '<span class="pill gray">kapalı</span>'}
    <p class="muted small">Uygulama açılırken ek güvenlik için PIN istenir.</p>
    <form class="sec-pin" data-pin-form>${st.lock ? '<input name="old" type="password" inputmode="numeric" maxlength="8" placeholder="Şimdiki PIN" autocomplete="current-password">' : ''}
      <input name="pin" type="password" inputmode="numeric" maxlength="8" placeholder="${st.lock ? 'Yeni PIN' : 'PIN (4–8 rakam)'}" autocomplete="new-password">
      <button type="submit" class="btn primary">${st.lock ? 'PIN\'i değiştir' : 'PIN koy'}</button>
      ${st.lock ? '<button type="button" class="btn" data-pin-clear>PIN\'i kaldır</button><button type="button" class="btn" data-pin-lock>Şimdi kilitle</button>' : ''}</form>
    ${st.lock ? `<label class="sec-idle">Hareketsizlikte kilitle: <select data-lock-idle>${[[5, '5 dakika'], [15, '15 dakika'], [30, '30 dakika'], [60, '1 saat'], [0, 'Kilitleme']].map(([v, l]) =>
      `<option value="${v}"${v === st.lockIdle ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
  </div>
  <h2>Uygulama</h2>
  <div class="card sec">
    <div class="sec-app"><div><b>Uygulama açık</b> <span class="muted">· ${clock(st.startedAt)}'den beri · sürüm ${esc(st.version)}</span>
      <p class="muted small">Pencereyi kapatınca tepside çalışmaya devam eder. Kapatınca bildirim gelmez.</p></div>
      <button type="button" class="btn danger" data-shutdown>Uygulamayı kapat</button></div>
    <details class="sec-jobs" data-keep="sec-jobs"><summary>Arka planda yapılanlar</summary>
      <div class="scroll"><table class="t"><thead><tr><th>İş</th><th>Sıklık</th><th>Son</th><th>Sonraki</th></tr></thead><tbody>${jobs}</tbody></table></div></details>
  </div>`;
}
$view.addEventListener('change', async e => {
  const c = e.target.closest('[data-sec]');
  if (c) { await post('/api/security', { [c.dataset.sec]: c.checked }).catch(() => toast('Ayar kaydedilemedi')); return toast('Kaydedildi'); }
  const i = e.target.closest('[data-lock-idle]');
  if (i) { await post('/api/security', { lockIdle: +i.value }); lockInfo.idle = +i.value; toast('Kaydedildi'); }
});
$view.addEventListener('submit', async e => {
  const f = e.target.closest('[data-pin-form]');
  if (!f) return;
  e.preventDefault();
  if (f.old && !f.old.value) { f.old.focus(); return toast('Şimdiki PIN\'i yaz'); }
  const r = await post('/api/lock/set', { pin: f.pin.value, old: f.old?.value }).catch(() => null);
  const j = await r?.json().catch(() => ({}));
  if (!r?.ok) return toast(j?.error || 'PIN kaydedilemedi');
  lockInfo = { ...lockInfo, enabled: true, unlocked: true };
  toast('PIN kaydedildi');
  render();
});
$view.addEventListener('click', async e => {
  const lo = e.target.closest('[data-logout]');
  if (lo) {
    if (!lo.classList.contains('armed')) { lo.classList.add('armed'); lo.textContent = 'Emin misin? Tekrar bas'; return; }
    lo.disabled = true;
    const r = await post('/api/logout', { site: lo.dataset.logout }).catch(() => null);
    toast(r?.ok ? 'Oturum kapatıldı' : 'Oturum kapatılamadı');
    acctAlive = {};
    return render();
  }
  if (e.target.closest('[data-shutdown]')) {
    const b = e.target.closest('[data-shutdown]');
    if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Kapatılsın mı? Tekrar bas'; return; }
    await post('/api/shutdown').catch(() => {});
    serverUp = true;
    setTimeout(checkServer, 1500);
    return;
  }
  if (e.target.closest('[data-pin-clear]')) {
    const f = e.target.closest('.sec').querySelector('[data-pin-form] input[name=old]');
    if (!f.value) { f.focus(); return toast('Kaldırmak için şimdiki PIN\'i yaz'); }
    const r = await post('/api/lock/clear', { pin: f.value }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    if (!r?.ok) return toast(j?.error || 'PIN kaldırılamadı');
    lockInfo = { ...lockInfo, enabled: false };
    toast('PIN kaldırıldı');
    return render();
  }
  if (e.target.closest('[data-pin-lock]')) { await post('/api/lock/lock').catch(() => {}); showLock(); }
});

// ---------- yönlendirme ----------
const views = {
  anasayfa: viewHome, 'donem/derslerim': viewDerslerim, 'donem/program': viewProgram, 'donem/takvim': (r, ctx) => viewTakvim({ ...r, param: 'gelismis' }, ctx), sinav: viewSinav,
  'profil/bilgilerim': viewBilgilerim, 'profil/program': viewProgram, 'profil/notlar': viewNotlar, 'profil/ortalama': viewPlan, 'profil/mufredat': viewMufredat,
  'profil/ortak': simpleView('ortak', 'Ortak Eğitim Bilgilerim'), 'profil/yabanci-dil': simpleView('yabanci-dil', 'İkinci Yabancı Dil Bilgilerim'),
  'profil/odeme': simpleView('odeme', 'Ödeme Bilgilerim'), 'ekstra/liste': viewEkstraListe, 'ekstra/acilan': viewAcilan, 'arsiv/ders': viewDers, 'ekstra/takvim': viewTakvim,
  'ekstra/kadro': viewKadro, 'ekstra/rezervasyon': viewRezervasyon, 'ekstra/yabanci-diller': viewYabanciDiller,
  'ekstra/cap': viewBasvuru,
  'arsiv/topluluk': viewArsiv, ara: viewAra, uzak: viewUzak,
  ubs: viewUbs, uzakydb: viewUzakydb, webmail: viewWebmail, piazza: viewPiazza, hesap: viewHesap,
  'ekstra/mevzuat': viewMevzuat, 'ekstra/duyurular': viewMvDuyurular,
  'hakkinda/hakkimizda': viewHakkimizda, 'hakkinda/siteler': viewSiteler, 'hakkinda/sss': viewSss, 'hakkinda/sorumluluk': viewSorumluluk, 'geri-bildirim': viewGeriBildirim,
};

// Misafirin Ekstralar'ı: alt sayfalar liste olarak (Açılan Dersler gerektiğinde menüdeki gibi parlar)
function viewEkstraListe({ group }) {
  return header(group.label) + `<div class="ex-list">${group.items.map(([id, label, ic]) =>
    `<a href="#/${group.id}/${id}" class="card ex-item${glowSub(group, id) ? (id === 'mevzuat' ? ' glow toprak' : ' glow') : ''}">${ic ? icon(ic) : ''}<span>${esc(label)}</span><span class="chev">›</span></a>`).join('')}</div>`;
}

// Misafir: giriş yapmadan yalnızca kişisel olmayan bölümler (okulun herkese açık bilgileri ve uygulamayla gelen veri) kullanılır.
const GUEST_EKSTRA = ['acilan', 'takvim', 'kadro', 'yabanci-diller', 'mevzuat', 'duyurular'];
const isGuest = () => hasAccount === false && stored('misafir', false) === true;
function navNow() {
  if (!isGuest()) return NAV;
  return NAV.filter(n => ['anasayfa', 'ara', 'arsiv', 'ekstra', 'hakkinda', 'hesap'].includes(n.id)).map(n =>
    n.id === 'arsiv' ? { ...n, side: false } :
    n.id === 'ekstra' ? { ...n, side: false, list: true, items: n.items.filter(i => GUEST_EKSTRA.includes(i[0])) }
    : n.id === 'hakkinda' ? { ...n, label: 'Hakkında', side: false }
    : n.id === 'hesap' ? { ...n, label: 'Giriş yap', short: 'Giriş', icon: 'login', side: false } : n);
}

// #/grup[/alt][/parametre…]: alt menüsü olan gruplarda alt sayfadan sonrası (ör. #/donem/derslerim/BIL214/uzak),
// olmayanlarda gruptan sonrası (ör. #/ubs/<kodlanmış yol>) görünüme parametre olarak gider.
function route() {
  // Mevzuat menüsü Ekstra'nın altına taşındı: eski bağlantılar (son kullanılanlar, yer imleri) yenisine çevrilir
  const old = location.hash.match(/^#\/mevzuat(?:\/(yanitlar|tumu|duyurular))?(?:\/(.*))?$/);
  if (old) {
    const [, s, rest] = old;
    location.replace(s === 'duyurular' ? `#/ekstra/duyurular${rest ? '/' + rest : ''}` : s === 'tumu' ? `#/ekstra/mevzuat/${rest ? 'belge/' + rest : 'tumu'}`
      : `#/ekstra/mevzuat${rest ? '/ara/' + rest : ''}`);
  }
  // Ders Arşivi Ekstralar'dan ana menüye taşındı
  if (/^#\/ekstra\/arsiv(\/|$)/.test(location.hash)) location.replace(location.hash.replace('#/ekstra/', '#/'));
  // Ders Bilgisi Ekstralar'dan Ders Arşivi'nin altına taşındı; arşivin klasörleri de #/arsiv/topluluk altında
  if (/^#\/ekstra\/ders(\/|$)/.test(location.hash)) location.replace(location.hash.replace('#/ekstra/', '#/arsiv/'));
  if (/^#\/arsiv\/(?!(ders|topluluk)(\/|$))./.test(location.hash)) location.replace(location.hash.replace('#/arsiv/', '#/arsiv/topluluk/'));
  // Geri Bildirim'in kendi menüsü var (önce Hakkında'nın altındaydı)
  if (/^#\/hakkinda\/geri-bildirim/.test(location.hash)) location.replace('#/geri-bildirim');
  // Adres ve İletişim, Bilgilerim'in içine taşındı
  if (/^#\/profil\/adres/.test(location.hash)) location.replace('#/profil/bilgilerim');
  // Güncelleme bildirimine basıldı (#/guncelle): "Sonra" denmiş olsa da güncelleme kartı yeniden açılır, sayfa Ana Sayfa olur
  if (location.hash === '#/guncelle') {
    location.replace('#/anasayfa');
    try { sessionStorage.removeItem('guncellemeSonra'); } catch {}
    setTimeout(() => checkUpdate(true), 0);
  }
  // ÇAP/YAP - Başvurular da Ekstra'nın altına taşındı
  const cap = location.hash.match(/^#\/cap(?:\/(capyap|staj|ogrenim|mezun))?/);
  if (cap) location.replace(`#/ekstra/cap${cap[1] && cap[1] !== 'capyap' ? '/' + cap[1] : ''}`);
  const [g, s, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  const nav = navNow();
  const group = nav.find(n => n.id === g) || (g === 'geri-bildirim' && NAV.find(n => n.id === g)) || nav.find(n => n.id === (isGuest() ? 'ekstra' : 'anasayfa'));     // misafir Ekstralar'la başlar
  // Liste gruplarında (misafirin Ekstralar'ı) alt sayfa seçilmediyse alt sayfaların listesi açılır
  if (group.list && !group.items.some(i => i[0] === s)) return { group, sub: null, param: null, key: group.id + '/liste' };
  const item = group.items && (group.items.find(i => i[0] === s) || group.items[0]);
  const segs = group.items ? (item[0] === s ? rest : []) : (s ? [s, ...rest] : []);
  let param = null;
  try { param = segs.length ? decodeURIComponent(segs.join('/')) : null; } catch {}
  return { group, sub: item?.[0] ?? null, param, key: item ? `${group.id}/${item[0]}` : group.id };
}

// Okulun açılmasına (derslerin başlaması) 7 gün ya da daha az kaldıysa Açılan Dersler menüde parlar. Takvim bir kez alınır.
let acilanGlow = false;
levelReady.then(() => fetch('/api/etu-takvim')).then(r => (r.ok ? r.json() : null)).then(cal => {
  const now = Date.now();
  acilanGlow = (classPeriods(cal) ?? []).some(([a]) => a - now > -864e5 && a - now <= 7 * 864e5);
  if (acilanGlow) renderNav(route());
}).catch(() => {});
// Parlayan alt sayfalar: Ortalama ve Ders Planı her zaman, Açılan Dersler okul açılmadan önceki hafta
const glowSub = (n, id) => (n.id === 'profil' && id === 'ortalama') || (n.id === 'arsiv' && id === 'ders') || (n.id === 'ekstra' && id === 'mevzuat') || (n.id === 'ekstra' && id === 'acilan' && acilanGlow);
// Renkli simge için menüde bir kez tanımlanan, yavaşça dönen mavi–kırmızı–sarı geçiş
const GLOW_DEFS = '<svg class="glow-defs" aria-hidden="true" width="0" height="0"><defs><linearGradient id="etu-grad" x1="0" y1="0" x2="1" y2="1">' +
  '<stop offset="0" style="stop-color:var(--accent)"/><stop offset=".5" style="stop-color:var(--red)"/><stop offset="1" style="stop-color:var(--yellow)"/>' +
  '<animateTransform attributeName="gradientTransform" type="rotate" from="0 .5 .5" to="360 .5 .5" dur="8s" repeatCount="indefinite"/></linearGradient></defs></svg>';
function renderNav({ group, sub }) {
  const secili = group.id === 'geri-bildirim' && isGuest() ? 'hakkinda' : group.id;
  const NV = navNow().filter(n => !n.gizli);
  document.body.classList.remove('ayrinti-var');
  document.body.dataset.bolum = group.id;          // bölümün rengi (style.css: --k)
  ustGuncelle(group.id === 'ara');
  const firstBottom = NV.find(n => n.bottom);
  // Marka: TOBB ETÜ logosundaki üç renk (mavi, kırmızı, turuncu) küçük bir işaret olarak
  $nav.innerHTML = `<a class="brand" href="#/anasayfa"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span>ETÜ Ortam<small class="beta-tag" title="Beta sürüm: hata olabilir">Beta</small></a>` + NV.map(n => {
    const href = '#/' + n.id + (n.items && !n.list ? '/' + n.items[0][0] : '');
    const subs = n.id === group.id && n.items ? `<div class="subs">${n.items.map(([id, label, ic, kisa]) =>
      `<a href="#/${n.id}/${id}" class="${[id === sub && 'on', glowSub(n, id) && (id === 'mevzuat' ? 'glow toprak' : 'glow'), ic && 'has-ic'].filter(Boolean).join(' ')}"${kisa ? ` title="${esc(label)}"` : ''}>${ic ? icon(ic, 'sm') : ''}${esc(kisa ?? label)}${n.id === 'donem' && id === 'derslerim' ? srcDots(notif.bySource, true) : ''}</a>`).join('')}</div>` : '';
    const cls = ['grp', n.side && 'side', n.id === secili && 'on', n.glow && 'glow'].filter(Boolean).join(' ');
    return `${n.id === firstBottom.id ? '<span class="nav-bos"></span>' : ''}<a href="${href}" class="${cls}" data-b="${n.id}"${n.id === secili ? ' aria-current="page"' : ''}>${icon(n.icon)}<span class="full">${esc(n.label)}</span><span class="short">${esc(n.short)}</span>${n.id === 'donem' ? srcDots(notif.bySource, true) : ''}</a>${subs}`;
  }).join('') + srvStateHtml() + GLOW_DEFS +
    // Telefon: sol üstteki üç çizgi bütün bölümleri yan menüde açar
    `<div id="drawer-bg" data-drawer-close></div><div id="drawer" role="dialog" aria-label="Menü">${NV.map(n => n.items && !n.list
      // Alt sayfası olan bölüm masaüstündeki gibi açılır; alt sayfaya basınca gidilir
      ? `<div class="dr-sec${n.id === group.id ? ' on open' : ''}" data-b="${n.id}"><button type="button" class="dr-grp${n.glow ? ' glow' : ''}" data-dr-toggle aria-expanded="${n.id === group.id}">${icon(n.icon)}<span>${esc(n.label)}</span><span class="chev">›</span></button>
        <div class="dr-subs">${n.items.map(([id, label, ic]) => `<a href="#/${n.id}/${id}" class="${[n.id === group.id && id === sub && 'on', glowSub(n, id) && (id === 'mevzuat' ? 'glow toprak' : 'glow'), ic && 'has-ic'].filter(Boolean).join(' ')}">${ic ? icon(ic, 'sm') : ''}${esc(label)}</a>`).join('')}</div></div>`
      : `<a href="#/${n.id}" data-b="${n.id}" class="${n.id === secili ? 'on' : ''}">${icon(n.icon)}<span>${esc(n.label)}</span></a>`).join('')}</div>`;
}
function setDrawer(open) {
  if (open === document.body.classList.contains('drawer-open')) return;
  document.body.classList.toggle('drawer-open', open);
  const b = document.querySelector('[data-drawer]');
  b?.setAttribute('aria-expanded', String(open));
  if (open) $nav.querySelector('#drawer a, #drawer button')?.focus({ preventScroll: true }); else b?.focus({ preventScroll: true });
}
const closeDrawer = () => setDrawer(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
document.addEventListener('click', e => {
  if (e.target.closest('[data-skip]')) return $view.focus();
  if (e.target.closest('[data-drawer]')) return setDrawer(!document.body.classList.contains('drawer-open'));
  const t = e.target.closest('[data-dr-toggle]');
  if (t) { const open = t.parentElement.classList.toggle('open'); t.setAttribute('aria-expanded', String(open)); return; }
  if (e.target.closest('[data-drawer-close], #drawer a')) closeDrawer();
});
window.addEventListener('hashchange', closeDrawer);

// ---------- Tema ----------
// Görünüm tercihi bu cihazda saklanır: 'auto' (cihazın ayarı), 'light', 'dark'. index.html tercihi ilk çizimden önce
// <html data-theme> olarak uygular; burada Hesap'taki seçici ve tarayıcı çubuğu rengi güncellenir.
// Tema (ARAYUZLER): renk, yazı tipi, köşe ve düzen birlikte (temalar.css). Yalnızca Normal'de aydınlık/karanlık seçilir; öbürlerinin zemini bellidir (index.html'deki liste de buna uyar).
const ARAYUZLER = [['', 'Normal', 'Sade, tek renk'], ['kampus', 'Kampüs', 'Açık, bölümler renkli', 'light'], ['sabah', 'Sabah', 'Yumuşak, yüzen paneller', 'light'], ['sahne', 'Sahne', 'Koyu, altta şu anki ders', 'dark'], ['komuta', 'Komuta', 'Koyu, sıkı liste', 'dark']];
function getArayuz() {
  try { const a = localStorage.getItem('arayuz'); return ARAYUZLER.some(x => x[0] && x[0] === a) ? a : ''; } catch { return ''; }
}
const arayuzPicker = () => `<div class="arayuz-sec" role="radiogroup" aria-label="Tema">${ARAYUZLER.map(([id, ad, not]) =>
  `<button type="button" role="radio" aria-checked="${id === getArayuz()}" data-arayuz-set="${id}"><span class="ay-on ay-${id || 'normal'}" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b>${ad}</b><span class="muted small">${not}</span></button>`).join('')}</div>`;
const THEMES = [['auto', 'Sistem', 'contrast'], ['light', 'Aydınlık', 'sun'], ['dark', 'Karanlık', 'moon']];
function getTheme() {
  try { const t = localStorage.getItem('tema'); return t === 'light' || t === 'dark' ? t : 'auto'; } catch { return 'auto'; }
}
function setTheme(t) {
  try { if (t === 'auto') localStorage.removeItem('tema'); else localStorage.setItem('tema', t); } catch {}
  applyTheme(t);
}
function applyTheme(t = getTheme()) {
  const root = document.documentElement, ar = ARAYUZLER.find(x => x[0] === getArayuz());
  if (ar[0]) root.dataset.arayuz = ar[0]; else delete root.dataset.arayuz;
  const mod = ar[3] || t;
  if (mod === 'auto') delete root.dataset.theme; else root.dataset.theme = mod;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue('--bg').trim() || '#ffffff';
  bdUygula();
  document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.themeSet === t)));
  document.querySelectorAll('[data-arayuz-set]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.arayuzSet === ar[0])));
  document.querySelectorAll('.tema-mod').forEach(x => { x.hidden = !!ar[0]; });
  const koyu = mod === 'dark' || (mod === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  if (window.Native?.setBarsColor) window.Native.setBarsColor(koyu, meta?.content || ''); else window.Native?.setBars(koyu);
}
const themePicker = () => `<div class="theme-pick" role="radiogroup" aria-label="Görünüm">${THEMES.map(([id, label, ic]) =>
  `<button type="button" role="radio" aria-checked="${id === getTheme()}" data-theme-set="${id}">${icon(ic)}${label}</button>`).join('')}</div>`;
document.addEventListener('click', e => {
  const set = e.target.closest('[data-theme-set]');
  if (set) setTheme(set.dataset.themeSet);
  const ar = e.target.closest('[data-arayuz-set]');
  if (!ar) return;
  try { if (ar.dataset.arayuzSet) localStorage.setItem('arayuz', ar.dataset.arayuzSet); else localStorage.removeItem('arayuz'); } catch {}
  applyTheme();
  simdiCiz();
});
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme()); } catch {}
applyTheme();

const subnav = ({ group, sub }) => group.list ? (sub ? `<a class="btn wc-back sub-back" href="#/${group.id}">${icon('chevron-left')}${esc(group.label)}</a>` : '')
  : group.items ? `<div class="tabs subnav${group.side && group.id !== 'arsiv' ? ' side' : ''}">${group.items.map(([id, label]) =>
  `<a href="#/${group.id}/${id}"${id === sub ? ' class="on" aria-current="page"' : ''}>${esc(label)}</a>`).join('')}</div>` : '';

// Sessiz yenileme kullanıcının yazdığı alanı silmesin: alan bırakılınca çizilir; Hesap'ta yazılmış şifre varsa hiç çizilmez
const typingIn = () => { const a = document.activeElement; return $view.contains(a) && a.matches('textarea, select, input:not([type=checkbox]):not([type=radio])'); };
const typedAcct = () => [...$view.querySelectorAll('#acct input[type=email], #acct input[type=password]')].some(i => i.value !== i.defaultValue) || !!$view.querySelector('#acct[data-hata]');
const pageTitle = r => r.group.items?.find(i => i[0] === r.sub)?.[1] || r.group.label;
let seq = 0;
let lastHtml = '';
let lastPage = '';            // en son açılan (giriş ekranı dışındaki) sayfa: misafir giriş ekranından geri dönünce oraya gider
async function render(quiet = false, tries = 0) {
  if (/^#\/(hos-geldin|giris)/.test(location.hash)) return renderWelcome();
  document.body.classList.remove('welcome', 'lgs');
  const r = route();
  if (isGuest() && r.key === 'hesap') return openLoginScreen(lastPage);
  lastPage = location.hash;
  document.body.dataset.ev = r.key === (isGuest() ? 'ekstra/liste' : 'anasayfa') ? '1' : '';       // başlangıç sayfası: telefonda geri tuşu uygulamadan çıkar
  const my = ++seq;
  if (!quiet) renderNav(r);
  const loading = quiet ? null : setTimeout(() => { if (my === seq) $view.innerHTML = subnav(r) + '<div class="msg" role="status">Yükleniyor…</div>'; }, 200);
  const slow = quiet ? null : setTimeout(() => { if (my === seq) $view.querySelector('.msg[role=status]')?.append(' Okulun sitesi yavaş yanıt veriyor, veri gelince burada görünecek.'); }, 6000);
  needsRefresh = false;
  loginStale = null;
  try {
    const ctx = { after: null };   // görünüm, çizildikten sonra çalışacak işi buraya koyabilir (Ana Sayfa kartları)
    const body = await views[r.key](r, ctx);
    const html = subnav(r) + (loginStale ? `<div class="banner">Oturum kapalı, son kaydedilen veri gösteriliyor. ${loginButton('Giriş yap', loginStale)}</div>` : '') + body;
    clearTimeout(loading); clearTimeout(slow);
    // Sunucu eski veriyi verip arka planda yeniliyorsa sessizce yeniden sorulur; yenileme sürdükçe önce sık, sonra (yavaş UBS gibi) 3 sn arayla.
    const again = () => { if (needsRefresh && my === seq && tries < 8) setTimeout(() => my === seq && render(true, tries + 1), TAZE_BEKLE(tries)); };
    if (my !== seq) return;
    if (quiet && html === lastHtml) return again();
    if (quiet && typingIn()) return $view.addEventListener('focusout', () => setTimeout(() => my === seq && render(true, tries), 300), { once: true });
    if (quiet && typedAcct()) return;
    // Sessiz yenilemede açık bölümler açık kalsın
    const open = [...$view.querySelectorAll('details[open]')].map(d => d.dataset.lazy || d.dataset.mail || d.dataset.keep).filter(Boolean);
    $view.innerHTML = lastHtml = html;
    open.forEach(id => [...$view.querySelectorAll('details[data-lazy], details[data-mail], details[data-keep]')]
      .find(d => (d.dataset.lazy || d.dataset.mail || d.dataset.keep) === id)?.setAttribute('open', ''));
    if (scrollTo0 !== null) { window.scrollTo(0, scrollTo0); scrollTo0 = null; }
    ctx.after?.();
    if (!quiet) mvScroll();
    document.title = `${$view.querySelector('h1')?.textContent.trim() || pageTitle(r)} · ETÜ Ortam`;
    if (!quiet && document.activeElement === document.body) $view.focus({ preventScroll: true });
    if (!quiet) recentAdd(location.hash, $view.querySelector('h1')?.textContent.trim());
    $view.querySelector('.subnav .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    again();
  } catch (e) {
    clearTimeout(loading); clearTimeout(slow);
    if (my !== seq || quiet) return;
    lastHtml = '';                          // hata gösterildi: sonraki sessiz yenileme aynı içeriği de getirse çizilir
    document.title = `${pageTitle(r)} · ETÜ Ortam`;
    $view.innerHTML = subnav(r) + header(pageTitle(r)) + (e.login ? `<div class="card">${loginGate(e.login, e.siteName)}</div>`
      : `<div class="card msg err">${esc(e.message)}<br><button id="retry">Tekrar dene</button></div>`);
    document.getElementById('retry')?.addEventListener('click', () => render());
  }
}

// Giriş düğmesi her yerde aynı görünür: dolu mavi, giriş simgeli. small: satır içinde (tablo, küçük not) kullanılan dar hâli.
const loginButton = (label, site, small = false) => {
  if (site === 'ortam' && hasAccount) queueMicrotask(ortamHazirla);        // basılınca açılacak sayfa şimdiden hazırlansın
  return `<button type="button" class="btn primary login${small ? ' sm' : ''}" data-login="${esc(site)}">${icon('login')}${esc(label)}</button>`;
};
// Oturumu kapalı bir sitenin içeriği yerine: kilit simgesi, kısa açıklama, giriş düğmesi. mini: kart ve açılır bölüm içindeki tek satırlık hâli.
const loginGate = (site, siteName = SITE_NAMES[site] || site, mini = false) => `<div class="gate${mini ? ' mini' : ''}"><span class="gate-ic">${icon('lock')}</span>
  <div class="gate-t"><b>${esc(siteName)} oturumu kapalı</b>${mini ? '' : '<p>Giriş yapınca burada görünür.</p>'}</div>
  ${loginButton(mini ? 'Giriş yap' : `${siteName} için giriş yap`, site)}</div>`;

// Kayıtlı bilgiyle doğrudan girilebilen sitelerde sunucu arka planda girer; diğerlerinde (Ortam, UBS) okulun
// giriş sayfasını ayrı bir pencerede açar. Giriş bitince ekran yenilenir.
const DIRECT_LOGIN = new Set(['webmail', 'uzakydb', 'uzak', 'piazza', 'ubs']);
// stay: Hesap'tan sonra açılan Ortam penceresi; o sırada başka sayfaya geçildiyse sayfa yeniden çizilmez
async function doLogin(btn, { stay = false } = {}) {
  const from = location.hash;
  // Kayıtlı bilgi yoksa ilk giriş, giriş ekranından yapılır; giriş bitince bu sayfaya dönülür
  if (hasAccount === false) return openLoginScreen(from);
  btn.disabled = true;
  btn.innerHTML = icon('loader', 'spin') + (DIRECT_LOGIN.has(btn.dataset.login) ? 'Giriş yapılıyor…' : 'Giriş penceresi açıldı; bilgiler dolduruluyor…');
  const r = await post('/api/login?site=' + encodeURIComponent(btn.dataset.login)).catch(() => new Response('{"error":"Uygulamaya ulaşılamadı"}', { status: 503 }));
  delete acctAlive[btn.dataset.login];            // Hesap'ın eski "kapalı" bilgisi yeni girişi gizlemesin
  if (stay && location.hash !== from) { if (r.ok) renderNav(route()); return; }
  if (r.ok) return render();
  const j = await r.json().catch(() => ({}));
  if (j.account) { hasAccount = false; return openLoginScreen(from); }
  if (j.rejected) { location.hash = '#/hesap/' + btn.dataset.login; return; }
  btn.disabled = false;
  btn.innerHTML = icon('login') + 'Tekrar dene';
  btn.parentElement?.querySelector('.login-err')?.remove();
  btn.insertAdjacentHTML('afterend', `<div class="muted login-err" role="alert">${esc(j.error || 'Giriş tamamlanmadı')}${j.rejected || j.account ? ' <a href="#/hesap">Hesap</a>' : ''}</div>`);
}

// PDF'ler uygulamanın içindeki görüntüleyicide açılır (görüntüleyici ilk kullanımda yüklenir). Normal tarayıcıda (web sürümü;
// masaüstü penceresi WebView2 ve telefon değil) tarayıcının kendi PDF görüntüleyicisiyle yeni sekmede açılır: sekmeler arasında
// geçmek, yakınlaştırmak ve kaydetmek daha kolay. Sekme açılamazsa (açılır pencere engeli) uygulamanın görüntüleyicisine düşülür.
const IN_BROWSER = !window.Native && !window.chrome?.webview;
async function showPdf(src, title) {
  if (IN_BROWSER && src.startsWith('/api/file/')) {
    const w = window.open(src, '_blank');
    if (w) { w.opener = null; return; }              // null: açılır pencere engellendi
  }
  const { openPdf } = await import('./pdfview.js');
  openPdf(src, title);
}

$view.addEventListener('submit', e => {
  if (e.target.id === 'acct') { e.preventDefault(); submitAccount(e.target); }
  if (e.target.id === 'compose') { e.preventDefault(); sendMail(e.target); }
});
// Posta yazma: yazılanlar taslakta tutulur, seçilen dosyalar hemen yazma oturumuna yüklenir.
$view.addEventListener('input', e => {
  const f = e.target.closest('#compose');
  if (f && draft && e.target.name in draft.values) draft.values[e.target.name] = e.target.value;
});
$view.addEventListener('change', e => {
  if (e.target.matches('#compose input[type=file]')) uploadFiles(e.target);
  if (e.target.matches('[data-u-auto]')) ubsAction(e.target, true);      // UBS: seçince sayfayı yenileyen denetimler
});
$view.addEventListener('click', e => {
  const lb = e.target.closest('[data-login]');
  if (lb) return doLogin(lb);
  if (e.target.closest('[data-forget]')) { localStorage.removeItem('piazza-taslak'); lastLogin = null; hasAccount = false; return post('/api/account/forget').then(() => render()); }
  const pdf = e.target.closest('[data-pdf]');
  if (pdf) return showPdf(pdf.dataset.pdf, pdf.dataset.title);
  // UBS: sayfanın PDF'i, sekmeler, form düğmeleri
  const doc = e.target.closest('[data-ubs-doc]');
  if (doc) return showPdf('/api/file/ubs-doc?path=' + encodeURIComponent(doc.dataset.ubsDoc), doc.dataset.title);
  const utab = e.target.closest('[data-utab]');
  if (utab) { ubsTab[route().param] = utab.dataset.utab; return render(); }
  const ubtn = e.target.closest('button[data-u-submit], button[data-u-target]');
  if (ubtn) return ubsAction(ubtn);
  // Webmail: okundu/okunmadı, sil, geri yükle (satırdaki nokta e-postayı açmadan değiştirir); taslaktaki eki kaldır
  const mact = e.target.closest('[data-mact]');
  if (mact) { e.preventDefault(); return mailAction(mact); }
  const ratt = e.target.closest('[data-ratt] .x');
  if (ratt) return removeDraftFile(ratt.closest('[data-ratt]'));
  // Uzak/Piazza dosyaları ve bağlantıları
  const file = e.target.closest('[data-file]');
  if (file && file.matches('.res-item') && String(getSelection?.() || '').trim() && file.contains(getSelection().anchorNode)) return;   // ad seçiliyor
  if (file) return showFile(file.dataset.file, file.dataset.title, file.dataset.kind);
  const mfile = e.target.closest('[data-mfile]');
  if (mfile) return showFile(`/api/file/moodle?site=${encodeURIComponent(mfile.dataset.site)}&path=${encodeURIComponent(mfile.dataset.mfile)}`, mfile.textContent.trim());
  const pfile = e.target.closest('[data-pfile]');
  if (pfile) return showFile('/api/file/piazza?path=' + encodeURIComponent(pfile.dataset.pfile), pfile.textContent.trim());
  const ulink = e.target.closest('[data-ulink]');
  if (ulink) return openUzakLink(ulink.dataset.ulink, ulink.dataset.site);
  const mlink = e.target.closest('a[data-mpage]');
  if (mlink) { e.preventDefault(); return openMpage(mlink); }
  const mback = e.target.closest('[data-mback]');
  if (mback) { const box = mback.closest('.lz, [data-mbox]'); box.innerHTML = mpageHistory.get(box)?.pop() ?? box.innerHTML; return; }
  const tab = e.target.closest('[data-tab]');
  if (tab) { const [k, v] = tab.dataset.tab.split(':'); state[k] = v; render(); }
  const day = e.target.closest('[data-day]');
  if (day) { state.day = Number(day.dataset.day); render(); }
});
$view.addEventListener('toggle', e => {
  if (!e.target.open) return;
  if (e.target.dataset.lazy) openLazy(e.target);
  if (e.target.dataset.mail) openMail(e.target);
}, true);
// ---------- Android ----------
// Bildirimlerin zamanında gelmesi için telefonun izinleri; yalnızca uygulamanın Android sürümünde görünür.
const phoneNotif = () => {
  const N = window.Native;
  if (!N) return '';
  return `<div class="phone-set">${N.notificationsAllowed() ? '' : `<p class="small">Bildirim izni kapalı. <button type="button" class="btn" data-phone-notif>İzin ver</button></p>`}
    ${N.batteryFree() ? ''
      : `<p class="small">Bildirimler gecikmesin diye pil kısıtlamasını kapat.${IS_PLAY ? ' Açılan listede tüm uygulamaları göster, bu uygulamayı bulup "Optimize etme"yi seç.' : ''} <button type="button" class="btn" data-phone-battery>Pil kısıtlamasını kapat</button></p>`}</div>`;
};
// Bildirim izni açılışta kendiliğinden istenmez: giriş ya da misafir girişinden sonra kısa bir açıklama gelir, izin "Bildirimleri aç"a basınca istenir (bir kez).
function maybeAskNotif(tries = 0) {
  const N = window.Native;
  if (!N?.askNotifications || document.getElementById('notifask') || N.notificationsAllowed()) return;
  const asked = stored('bildirim-sordu', false);      // true: bir daha sorma; sayı: "Şimdi değil" denen zaman
  if (asked === true || (typeof asked === 'number' && Date.now() - asked < 3 * 864e5)) return;
  if (!hasAccount) return;                             // misafirden izin istenmez: kişisel bildirim yok
  if (document.body.classList.contains('locked') || /^#\/(giris|hos-geldin)/.test(location.hash)) { if (tries < 40) setTimeout(() => maybeAskNotif(tries + 1), 3000); return; }
  const d = document.createElement('div');
  d.id = 'notifask';
  asDialog(d, 'Bildirimleri aç');
  d.innerHTML = `<div class="agree-box"><h2>Bildirimleri aç</h2>
    <div class="agree-text"><p>Yeni bir Piazza gönderisini ya da Uzak'a eklenen bir içeriği uygulamayı açmadan öğrenmek ister misin? Bildirimler bunun için.</p>
    <ul><li>Piazza, Uzak ve Ortam'daki yeniliklerden hemen haberin olur.</li><li>Sınavların bir gün önceden hatırlatılır.</li>
    <li>Bildirimleri uygulama telefonunda kendisi üretir; araya başka bir sunucu girmez. İstediğin zaman telefon ayarlarından kapatabilirsin.</li></ul>
    ${N.notifAskMode?.() === 'settings' ? '<p class="muted">Bildirim izni daha önce verilmedi; telefon artık kendisi sormuyor. Düğmeye basınca bildirim ayarları açılır, oradan açabilirsin.</p>' : ''}</div>
    <button type="button" class="btn primary" data-notif-yes>${icon('bell')}Bildirimleri aç</button>
    <button type="button" class="btn ghost" data-notif-no>Şimdi değil</button>
    <button type="button" class="btn ghost" data-notif-never>Bir daha sorma</button></div>`;
  document.body.appendChild(d);
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-guest-login]')) return openLoginScreen(location.hash);
  const yes = e.target.closest('[data-notif-yes]');
  if (yes || e.target.closest('[data-notif-no], [data-notif-never]')) {
    store('bildirim-sordu', e.target.closest('[data-notif-no]') ? Date.now() : true);
    document.getElementById('notifask')?.remove();
    if (yes) window.Native.askNotifications();
    return;
  }
  if (e.target.closest('[data-phone-notif]')) window.Native.askNotifications();
  if (e.target.closest('[data-phone-battery]')) window.Native.askBattery();
});
window.addEventListener('app-resume', () => { loadNotif(); render(true); });
window.addEventListener('online', () => setTimeout(() => render(true), 1500));        // internet geri geldi

// ---------- Güncelleme ----------
// Yeni sürüm varsa sağ altta bir kart sorar; "Güncelle"ye basılmadan hiçbir şey indirilmez (görünmez güncelleme yok).
// "Sonra": bu oturumda bir daha sorulmaz (uygulama yeniden açılınca tekrar sorar).
let updateInfo = null;
// Sürüm notu (Markdown) sade HTML'e: başlık, alıntı, kalın yazı, maddeler; eski notlardaki özet tablosu da satır satır.
// Notun sonuna GitHub'ın eklediği doğrulama bölümü ("Doğrulama"/"Verify" başlığından sonrası) gösterilmez.
function notesHtml(md) {
  const inline = t => esc(t.replace(/`/g, '')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*\*/g, '').replace(/\s·\s/g, ' · ');
  const out = [];
  let list = null;
  const close = () => { if (list) { out.push(`<${list}>${out.splice(out.lastIndexOf('§'), Infinity).slice(1).join('')}</${list}>`); list = null; } };
  for (const raw of String(md || '').replace(/\r/g, '').split('\n')) {
    const l = raw.trim();
    if (/^#{1,3}\s*(Doğrula|Verif|Kaynak kanıtı)/i.test(l)) break;
    const m = l.match(/^(?:[-*]|\d+\.)\s+(.*)$/);
    if (m) { if (!list) { out.push('§'); list = /^\d/.test(l) ? 'ol' : 'ul'; } out.push(`<li>${inline(m[1])}</li>`); continue; }
    close();
    if (!l || /^\|?\s*-{3}/.test(l) || /^\|\s*\|\s*\|?$/.test(l)) continue;
    if (/^#\s/.test(l)) continue;                                     // "# ETÜ Ortam X.Y.Z": kartın başlığında zaten yazıyor
    if (/^#{2,}\s/.test(l)) { out.push(`<b class="un-h">${inline(l.replace(/^#+\s*(\d+\.\s*)?/, ''))}</b>`); continue; }
    if (l.startsWith('>')) { out.push(`<p class="un-lead">${inline(l.replace(/^>\s*/, ''))}</p>`); continue; }
    if (l.startsWith('|')) {
      const cells = l.replace(/^\||\|$/g, '').split('|').map(c => c.trim()).filter(Boolean);
      if (cells.length >= 2) { out.push(`<div class="un-row"><b>${inline(cells[0])}</b><span>${inline(cells.slice(1).join(' · '))}</span></div>`); continue; }
    }
    out.push(`<p>${inline(l)}</p>`);
  }
  close();
  return out.join('');
}
const updKey = u => `${u?.newer ? u.latest : ''}/${u?.veri?.acil ? u.veri.no : ''}`;
function updateCard(u, { manual = false } = {}) {
  document.getElementById('upd')?.remove();
  const v = u?.veri?.yeni ? u.veri : null;                 // yalnızca ders verisi de yenilenebilir (uygulama aynı kalır)
  if (!u?.newer && !(manual ? v : v?.acil)) { if (manual) toast(u?.error || `En güncel sürümü kullanıyorsun (${u?.current ?? ''}).`); return; }
  try { if (!manual && sessionStorage.getItem('guncellemeSonra') === updKey(u)) return; } catch {}
  const acil = v?.acil ? `<p class="upd-acil"><b>${esc(v.donem)} açılan dersleri yenilendi.</b> Ders planı yapacaksan hemen güncelle.</p>` : '';
  const size = u.size ? ` · ${(u.size / 1048576).toFixed(0)} MB` : '';
  const card = document.createElement('section');
  card.id = 'upd';
  card.className = 'card upd';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Yeni sürüm');
  if (!u.newer) {
    card.setAttribute('aria-label', 'Yeni ders verisi');
    card.innerHTML = `<div class="upd-h">${icon('calendar')}<b>${v.acil ? 'Ders programı yenilendi' : 'Ders bilgileri yenilendi'}</b></div>
      ${acil || '<p class="small">Ders Bilgisi\'ndeki dönem, hoca ve ortalama bilgileri yenilendi.</p>'}
      <p class="muted small">Uygulama aynı kalır, yalnızca ders verisi iner. Birkaç saniye sürer.</p>
      <div class="upd-act"><button type="button" class="btn ghost" data-upd-later>Sonra</button>
        <button type="button" class="btn primary" data-upd-veri>Güncelle</button></div>
      <p class="upd-msg small muted" aria-live="polite"></p>`;
    return document.body.append(card);
  }
  card.innerHTML = `<div class="upd-h">${icon('download')}<b>Yeni sürüm: ${esc(u.latest)}</b></div>${acil}
    <p class="muted small">Şu an ${esc(u.current)} kullanıyorsun. Güncellemek ister misin?${size}</p>
    ${u.notes ? `<details><summary class="small">Neler yeni?</summary><div class="upd-notes small">${notesHtml(u.notes)}</div></details>` : ''}
    <div class="upd-act"><button type="button" class="btn ghost" data-upd-later>Sonra</button>
      ${acil ? '<button type="button" class="btn" data-upd-veri>Yalnızca ders programı</button>' : ''}
      <button type="button" class="btn primary" data-upd-go>Güncelle</button></div>
    <p class="upd-msg small muted" aria-live="polite"></p>`;
  document.body.append(card);
}
async function checkUpdate(manual = false) {
  try { updateInfo = await fetch('/api/update' + (manual ? '?force=1' : '')).then(r => r.json()); } catch { if (manual) toast('Güncelleme denetlenemedi'); return; }
  updateCard(updateInfo, { manual });
}
document.addEventListener('click', async e => {
  if (e.target.closest('[data-upd-check]')) return checkUpdate(true);
  if (e.target.closest('[data-upd-later]')) {
    try { sessionStorage.setItem('guncellemeSonra', updKey(updateInfo)); } catch {}
    return document.getElementById('upd')?.remove();
  }
  if (e.target.closest('[data-upd-veri]')) {
    const card = document.getElementById('upd'), msg = card.querySelector('.upd-msg'), dugme = card.querySelectorAll('button');
    dugme.forEach(b => { b.disabled = true; });
    msg.textContent = 'Ders verisi indiriliyor…';
    const r = await fetch('/api/update/veri', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
    if (!r?.ok) {
      msg.textContent = (await r?.json().catch(() => null))?.error || 'Ders verisi indirilemedi.';
      dugme.forEach(b => { b.disabled = false; });
      return;
    }
    msg.textContent = 'Güncellendi, sayfa yenileniyor…';
    setTimeout(() => location.reload(), 700);
    return;
  }
  const go = e.target.closest('[data-upd-go]');
  if (!go) return;
  const card = document.getElementById('upd'), msg = card.querySelector('.upd-msg');
  card.querySelectorAll('button').forEach(b => { b.disabled = true; });
  msg.textContent = 'İndiriliyor ve doğrulanıyor… (bir iki dakika sürebilir)';
  guncelleniyor = true;
  const r = await fetch('/api/update/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  if (!r?.ok || j.needPermission || j.installer) guncelleniyor = false;
  if (!r?.ok) {
    msg.textContent = j.error || 'Güncelleme yapılamadı.';
    // Telefonda kurulumu Play Protect durdurabilir; o zaman APK sürüm sayfasından elle indirilip kurulabilir
    if (window.Native) msg.insertAdjacentHTML('beforeend', ` Play Protect engelliyorsa APK'yı <a href="${esc(updateInfo?.url || 'https://github.com/Soft-Coder-183/ortam-sade/releases/latest')}" target="_blank" rel="noopener">sürüm sayfasından</a> indirip dosyayı açarak kurabilirsin.`);
    card.querySelectorAll('button').forEach(b => { b.disabled = false; });
    return;
  }
  if (j.needPermission) {
    // İzin ayarından dönülünce kurulum kendiliğinden yeniden denenir
    msg.textContent = 'Açılan ayarda "Bu kaynaktan izin ver"i aç ve geri dön; kurulum sürecek.';
    card.querySelectorAll('button').forEach(b => { b.disabled = false; });
    if (card.dataset.izin) return;                    // bir kez kendiliğinden; izin verilmeden dönülürse ayar tekrar tekrar açılmaz
    card.dataset.izin = '1';
    const back = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', back); if (document.getElementById('upd') === card) go.click(); };
    document.addEventListener('visibilitychange', back);
    return;
  }
  if (j.installer) { msg.textContent = 'Kurulum tamamlanıyor…'; return; }
  msg.textContent = `${j.version} kuruldu. Uygulama yeniden başlatılıyor…`;
  // Sunucu yeni sürümle açılınca sayfa yenilenir
  const t0 = Date.now();
  const poll = async () => {
    const u = await fetch('/api/update').then(x => x.json()).catch(() => null);
    if (u?.current === j.version) return location.reload();
    if (Date.now() - t0 > 120_000) { msg.textContent = 'Yeniden başlatma uzun sürdü. Uygulamayı Başlat menüsünden yeniden aç.'; guncelleniyor = false; checkServer(); return; }
    setTimeout(poll, 1500);
  };
  setTimeout(poll, 2500);
});
setTimeout(() => checkUpdate(false), 3000);
// Ortalama ve Ders Planı'nın verisi (UBS transkripti + Ortam müfredatı) yavaş gelir: hesap varsa uygulama açıldıktan biraz sonra
// arka planda hazırlanır (en çok 6 saatte bir), ekran açılınca beklenmez.
function preparePlan() {
  if (!hasAccount || Date.now() - stored('plan-hazir', 0) < 6 * 3600_000) return;
  fetch('/api/plan').then(r => { if (r.ok) store('plan-hazir', Date.now()); }).catch(() => {});
}
setTimeout(preparePlan, 15_000);

// ---------- İlk açılış: giriş ekranı ----------
// Kayıtlı giriş bilgisi yoksa uygulama giriş ekranıyla açılır (#/giris; menü gizli). Bilgisayarda ve web arayüzünde solda marka
// paneli, sağda e-posta ve şifre formu vardır. Telefonda önce kısa bir açıklama (#/hos-geldin, bir kez: 'ilk-giris'), "Tamam"dan sonra
// form gelir. Form bütün doğrudan sitelere girer, ardından Ortam'ın kendi giriş sayfası açılır ve gelinen sayfaya (yoksa Ana Sayfa) dönülür.
let welcomeStep = 1;
let hasAccount = null;       // kayıtlı giriş bilgisi var mı (firstRun öğrenir; giriş ve "Kayıtlı bilgileri sil" günceller)
let loginReturn = null;      // giriş ekranına bir "Giriş yap" düğmesinden gelindiyse giriş bitince dönülecek sayfa
// Ortam'ın giriş sayfası, daha düğmeye basılmadan arka planda hazırlanır; pencere açılınca bilgiler beklemeden yazılır
let hazirlandi = 0;
function ortamHazirla() {
  if (Date.now() - hazirlandi < 9 * 60_000) return;
  hazirlandi = Date.now();
  post('/api/hazirla').catch(() => {});
}
function openLoginScreen(from = null) {
  loginReturn = from && !/^#\/(giris|hos-geldin|hesap)/.test(from) ? from : null;
  welcomeStep = 2;
  location.hash = '#/giris';
}
const wcMark = '<span class="wc-mark" aria-hidden="true"><i></i><i></i><i></i></span>';
// Giriş ekranından (ya da oradan açılan kullanım koşullarından) geri: misafir hiçbir şey olmamış gibi kaldığı sayfaya döner,
// ilk açılışta karşılama seçimine (giriş ya da misafir) dönülür.
function loginBack() {
  document.getElementById('agree')?.remove();
  if (!document.getElementById('lock')) document.body.classList.remove('locked');
  if (hasAccount) { location.hash = loginReturn || '#/anasayfa'; loginReturn = null; return; }   // bir kısım siteye girildi, form açıktı
  if (isGuest() && welcomeStep !== 3) {
    const to = loginReturn || '#/ekstra';
    loginReturn = null;
    welcomeStep = 1;
    location.hash = to;
    return;
  }
  welcomeStep = 1;
  if (location.hash === '#/hos-geldin') return renderWelcome();
  location.hash = '#/hos-geldin';
}
// Ortak adım içerikleri: 1 = karşılama (giriş ya da misafir), 2 = giriş formu, 3 = misafir notu
const welcomeChoose = `<h1>Hoş geldin</h1>
  <p class="lg-lead">ETÜ Ortam, okulun Ortam, UBS, Uzak, UZAKYDB, Webmail ve Piazza sitelerini tek ve sade bir arayüzde toplar. Dersler, notlar, sınavlar, e-postalar, duyurular ve mevzuat aynı yerde; yeni gönderiler ve yaklaşan sınavlar için bildirim gelir.</p>
  <p class="lg-lead">Giriş yaparsan kişisel bilgilerine ulaşırsın. Misafir olarak yalnızca herkese açık bölümleri kullanırsın.</p>
  <button type="button" class="btn primary wc-btn" data-wc-login>${icon('login')}Giriş yap</button>
  <button type="button" class="btn wc-btn" data-wc-guest>Misafir olarak gir</button>`;
const welcomeGuest = `<h1>Misafir olarak</h1>
  <p class="lg-lead">Giriş yapmadan kullanabileceklerin ve sınırlar:</p>
  <ul class="wc-list">
    <li>${icon('book')}<span><b>Kullanabileceklerin:</b> Açılan Dersler (Müfredattan getir hariç), Ders Bilgisi, Topluluk Arşivi, Arama, Akademik Takvim, Akademik Kadro, Mevzuat, Duyurular ve Yabancı Diller.</span></li>
    <li>${icon('lock')}<span><b>Giriş gerektirenler:</b> notlar, dersler ve program, sınavlar, Webmail, Piazza, Uzak, UBS, UZAKYDB, başvurular ve bildirimler.</span></li>
    <li>${icon('help')}<span>Bilgiler bilgi amaçlıdır; resmî konularda okulun kendi sistemleri esastır. İstediğin zaman menüden giriş yapabilirsin.</span></li></ul>
  <button type="button" class="btn primary wc-btn" data-wc-guest-ok>Anladım, devam et</button>
  <button type="button" class="btn wc-back" data-wc-back>${icon('chevron-left')}Geri</button>`;
const welcomeBack = `<button type="button" class="btn wc-back" data-wc-back>${icon('chevron-left')}Geri</button>`;
const pwEye = `<button type="button" class="lg-eye" data-pw-toggle aria-label="Şifreyi göster" aria-pressed="false">${icon('eye')}</button>`;
const loginScreen = step => `<section class="lg">
  <aside class="lg-brand">
    <span class="lg-deco" aria-hidden="true"><i></i><i></i><i></i></span>
    <div class="lg-logo">${wcMark}<span>ETÜ Ortam</span></div>
    <div class="lg-pitch">
      <h2>Okulun bütün siteleri, tek ve sade bir arayüzde.</h2>
      <p>Dersler, notlar, sınavlar, e-posta ve duyurular aynı yerde. Bir kez giriş yaparsın; gerisini uygulama halleder.</p>
      <ul class="lg-sites">${SITE_ORDER.map(s => `<li>${esc(SITE_NAMES[s])}</li>`).join('')}</ul>
    </div>
    <ul class="lg-points">
      <li>${icon('lock')}<span>Şifren yalnızca okulun sitelerine girerken kullanılır; "Beni hatırla" seçiliyse bu bilgisayarda şifreli saklanır.</span></li>
      <li>${icon('home')}<span>Uygulama senin bilgisayarında çalışır; okul ile aranda başka bir sunucu yoktur.</span></li>
      <li>${icon('bell')}<span>Piazza'daki yeni gönderiler, Uzak'a eklenenler ve yaklaşan sınavlar için bildirim gelir.</span></li>
    </ul>
    <p class="lg-foot">Bağımsız, açık kaynaklı bir öğrenci projesidir; TOBB ETÜ'nün resmî uygulaması değildir.</p>
  </aside>
  <div class="lg-main">
    ${step === 1 ? `<div class="lg-form">${welcomeChoose}</div>` : step === 3 ? `<div class="lg-form">${welcomeGuest}</div>` : `
    <form id="ilk-giris" class="lg-form">
      <h1>Giriş yap</h1>
      <p class="lg-lead">Okul e-postan ve şifren. Bir kez girmen yeter; uygulama altı siteye kendisi girer.</p>
      <label>E-posta<span class="lg-in">${icon('mail')}<input name="email" type="email" autocomplete="username" placeholder="isim@etu.edu.tr" required></span></label>
      <label>Şifre<span class="lg-in">${icon('lock')}<input name="password" type="password" autocomplete="current-password" required>${pwEye}</span></label>
      ${sitePwFields([], false, 'Bazı sitelerde şifren farklı mı?')}
      <label class="check"><input name="remember" type="checkbox" checked><span>Beni hatırla</span></label>
      <button type="submit" class="btn primary wc-btn">${icon('login')}Giriş yap</button>
      <div id="ig-out" aria-live="polite"></div>
    </form>
    ${welcomeBack}`}
  </div></section>`;
function renderWelcome() {
  const phone = !!window.Native;
  if (/^#\/giris/.test(location.hash) && document.querySelector('#ilk-giris[data-hata]')) return;   // giriş sürüyor ya da hataları görünüyor: form silinmez
  if (/^#\/giris/.test(location.hash)) { welcomeStep = 2; checkAgreement(true); }   // giriş seçilince kullanım koşulları sorulur
  else if (welcomeStep === 2) welcomeStep = 1;
  document.body.classList.add('welcome');
  document.body.dataset.ev = '';
  document.body.classList.toggle('lgs', !phone);
  seq++;                                 // yüklenmekte olan bir ekran giriş ekranının üzerine yazmasın
  lastHtml = '';
  $view.innerHTML = !phone ? loginScreen(welcomeStep) : `<section class="wc">${wcMark}` + (welcomeStep === 1 ? welcomeChoose : welcomeStep === 3 ? welcomeGuest
    : `<h1>Giriş</h1>
      <p class="wc-lead">Okul e-postan ve şifren. Bir kez girmen yeter; uygulama Ortam, UBS, Uzak, UZAKYDB, Webmail ve Piazza'ya kendisi girer.</p>
      <form id="ilk-giris" class="acct wc-form">
        <label>E-posta<span class="lg-in">${icon('mail')}<input name="email" type="email" autocomplete="username" placeholder="isim@etu.edu.tr" required></span></label>
        <label>Şifre<span class="lg-in">${icon('lock')}<input name="password" type="password" autocomplete="current-password" required>${pwEye}</span></label>
        ${sitePwFields([], false, 'Bazı sitelerde şifren farklı mı?')}
        <button type="submit" class="btn primary wc-btn">Giriş yap</button>
        <div id="ig-out" aria-live="polite"></div>
      </form>
      ${welcomeBack}`) + `</section>`;
  if (welcomeStep === 2) { ortamHazirla(); document.querySelector('#ilk-giris input[name=email]')?.focus(); }
}
$view.addEventListener('click', e => {
  if (e.target.closest('[data-wc-login]')) return openLoginScreen('');
  if (e.target.closest('[data-wc-guest]')) { welcomeStep = 3; return renderWelcome(); }
  if (e.target.closest('[data-wc-back]')) { e.preventDefault(); return loginBack(); }
  if (e.target.closest('[data-wc-guest-ok]')) { store('misafir', true); location.hash = '#/ekstra'; return; }
  const eye = e.target.closest('[data-pw-toggle]');
  if (eye) {
    const inp = eye.parentElement.querySelector('input'), show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    eye.innerHTML = icon(show ? 'eye-off' : 'eye');
    eye.setAttribute('aria-pressed', String(show));
    eye.setAttribute('aria-label', show ? 'Şifreyi gizle' : 'Şifreyi göster');
    inp.focus();
  }
});
$view.addEventListener('submit', async e => {
  if (e.target.id !== 'ilk-giris') return;
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button[type=submit]'), out = document.getElementById('ig-out');
  const phone = !!window.Native, g = girisOku(f), once = girisHali.get(f);
  const onScreen = () => /^#\/(giris|hos-geldin)/.test(location.hash);
  const here = () => onScreen() && document.body.contains(out);
  // Her sitenin durumu satır satır görünür: önce "giriş yapılıyor", yanıt gelince sonuç
  const pill = (cls, text, title = '') => `<span class="pill ${cls}"${title ? ` title="${esc(title)}"` : ''}>${esc(text)}</span>`;
  let res = g.devam ? once.res : {}, bekle = g.bekle, not = '';
  const satir = s => {
    if (s === 'ortam') return f._ortam === 'acik' ? pill('info', phone ? 'giriş sayfası açıldı' : 'giriş penceresi açıldı') : f._ortam === 'girildi' ? pill('ok', 'girildi')
      : f._ortam === 'olmadi' ? pill('warn', 'girilmedi') : bekle.length ? pill('gray', phone ? 'giriş sayfası açılacak' : 'giriş penceresi açılacak') : pill('gray', 'denenmedi');
    const x = res[s];
    return bekle.includes(s) ? pill('gray', 'giriş yapılıyor…') : s === 'uzakydb' || x?.later ? pill('gray', 'açınca girilir') : !x ? ''
      : x.ok ? pill('ok', 'girildi') : x.rejected ? pill('bad', 'şifre kabul edilmedi') : pill('warn', 'girilemedi', x.error);
  };
  const liste = () => `<ul class="ig-res">${SITE_ORDER.map(s => `<li><b>${esc(SITE_NAMES[s])}</b>${satir(s)}</li>`).join('')}</ul>`;
  const goster = () => { if (here()) out.innerHTML = not + liste(); };
  const tazele = () => { if (here()) { const u = out.querySelector('.ig-res'); if (u) u.outerHTML = liste(); } };
  const dugme = (metin = null) => { btn.disabled = !!metin; btn.innerHTML = metin ? icon('loader', 'spin') + metin : (phone ? '' : icon('login')) + 'Giriş yap'; };
  f.dataset.hata = '1';                            // ekran yeniden çizilirse form silinmesin
  hatalariSil(f);
  dugme(bekle.length === 4 ? 'Bütün sitelere giriş yapılıyor…' : 'Giriş yapılıyor…');
  goster();
  const j = await girisIste(g, { remember: phone || g.remember, ortam: true });
  bekle = [];
  res = { ...res, ...j.results };
  if (j.saved) {
    lastLogin = { results: res };
    loggedInNow();
    store('ilk-giris', true);
    store('misafir', false);
    setTimeout(maybeAskNotif, 2500);
  }
  const dest = loginReturn || '#/anasayfa';
  // Ortam yalnızca sitenin kendi giriş sayfasıyla girilir: sayfa açılır, bilgiler doldurulur (doğrulama sorusu çıkarsa sen yanıtlarsın)
  const ortamGir = () => {
    f._ortam = 'acik';
    return (f._ortamIs = post('/api/login?site=ortam').catch(() => null).then(o => {
      f._ortam = o?.ok ? 'girildi' : 'olmadi';
      if (onScreen()) tazele();
      // Kullanıcı beklemeden devam ettiyse: Ortam girişi bitince açık ekran yenilenir (Ana Sayfa kartları Ortam verisini alır)
      else if (o?.ok) render(!/^#\/?(anasayfa)?$/.test(location.hash));
    }));
  };
  if (j.saved && j.ortam !== false && f._ortam !== 'girildi' && f._ortam !== 'acik') ortamGir();
  if (here()) out.innerHTML = '';
  dugme();
  if (!here()) return;
  if (girisIsle(f, g, j, out, dest)) {
    if (j.results) out.insertAdjacentHTML('beforeend', liste());
    return;
  }
  const bitir = async () => {
    if (f._ortam === 'acik') {
      dugme('Ortam\'a giriliyor…');
      not = phone ? '' : `<p class="small muted ig-note">Ortam'ın giriş penceresi açıldı, bilgilerin dolduruluyor; doğrulama sorusu çıkarsa sen yanıtlarsın. <a href="${esc(dest)}">Beklemeden devam et</a></p>`;
      goster();
      await f._ortamIs;
      dugme();
    }
    if (!here()) return;
    if (f._ortam !== 'olmadi') { loginReturn = null; location.hash = dest; return; }
    not = `<div class="giris-not" role="alert"><p><b>Ortam girişi tamamlanmadı.</b> Şifren Ortam'da farklıysa açılan sayfaya elle yaz.</p>
      <div class="row"><button type="button" class="btn" data-ortam-yeniden>Ortam'ı yeniden dene</button> <a class="btn" href="${esc(dest)}">Yine de devam et</a></div></div>`;
    goster();
    out.querySelector('[data-ortam-yeniden]').onclick = () => { ortamGir(); bitir(); };
  };
  return bitir();
});
async function firstRun() {
  const a = await fetch('/api/account?fast=1').then(r => (r.ok ? r.json() : null)).catch(() => null);
  if (!a) return;
  hasAccount = !!a.email;
  if (a.email || stored('misafir', false)) return;
  if (!/^#\/(giris|hos-geldin)/.test(location.hash)) location.replace('#/hos-geldin');   // ilk açılış: giriş yap ya da misafir olarak gir
}

// Webmail her açılışta Gelen kutusuyla başlar (yazma ekranından dönünce klasör korunur)
let prevHash = location.hash;
// Yeni açılan sayfa en üstten başlar, geri dönülen sayfa bırakıldığı yerden sürer (tarayıcının kendi hesabı, içerik sonradan geldiği için tutmuyor)
history.scrollRestoration = 'manual';
const scrollAt = new Map();
let scrollKey = history.state?.sk || 0, scrollKeys = Date.now(), scrollTo0 = null;
const markScroll = () => { scrollKey = history.state?.sk || ++scrollKeys; if (!history.state?.sk) history.replaceState({ ...history.state, sk: scrollKey }, ''); };
markScroll();
window.addEventListener('hashchange', () => {
  scrollAt.set(scrollKey, window.scrollY);
  markScroll();
  scrollTo0 = scrollAt.get(scrollKey) ?? 0;
  if (/^#\/webmail\/?$/.test(location.hash) && !/^#\/webmail/.test(prevHash)) state.mbox = 'INBOX';
  if (/^#\/arsiv\/topluluk(\/|$)/.test(location.hash) && !/^#\/arsiv\/topluluk(\/|$)/.test(prevHash)) arsivGeri = /^#\/arsiv\/ders\/(?!ara\/|gonder)[^/]+$/.test(prevHash) ? prevHash : null;
  prevHash = location.hash;
  render();
});
// Bulunulan sayfaya giden bağlantı (ör. bildirimden açılan dersteki "Yeni" kutusunda aynı gönderinin "Piazza" bağlantısı):
// adres değişmediği için hashchange gelmez, bağlantı ölü görünürdü. Sayfa yeniden çizilir, gönderi yeniden açılıp gösterilir.
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a || e.defaultPrevented || a.target || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (a.getAttribute('href') !== location.hash) return;
  e.preventDefault();
  render();
});
// Bağlantının üstünde duruldu (fare): basılmadan önce o ekranın verisi istenir, sayfa hazır gelir. Aynı uç yarım dakikada bir kez.
// Dokunmatikte yok (kaydırırken istek atılırdı). UZAKYDB listede bilerek yok: her giriş e-posta doğurur. E-posta gövdesi de yok (okundu yapar).
const ONDEN = { 'donem/program': ['schedule'], 'donem/derslerim': ['derslerim'], sinav: ['exams'], webmail: ['webmail?mbox=INBOX'], piazza: ['piazza'], uzak: ['uzak'], ubs: ['ubs'],
  'profil/bilgilerim': ['bilgilerim', 'adres'], 'profil/notlar': ['notlar'], 'profil/ortalama': ['plan'], 'profil/mufredat': ['mufredat'], 'profil/ortak': ['ortak'], 'profil/yabanci-dil': ['yabanci-dil'],
  'profil/odeme': ['odeme'], 'ekstra/takvim': ['etu-takvim'], 'ekstra/kadro': ['etu-fakulteler'] };
const ondenZaman = new Map();
const ondenIste = ad => {
  if (Date.now() - (ondenZaman.get(ad) ?? 0) < 30_000) return null;
  ondenZaman.set(ad, Date.now());
  return fetch('/api/' + ad).then(r => (r.ok ? r.json() : null)).catch(() => null);
};
let ondenDers = null;
async function onden(hash) {
  const yol = hash.slice(2);
  if (!hasAccount || lockInfo.enabled && document.getElementById('lock') || hash === location.hash) return;
  const ders = /^donem\/derslerim\/([^/]+)/.exec(yol)?.[1];
  if (!ders) return ONDEN[yol]?.forEach(ondenIste);
  ondenDers = await ondenIste('derslerim') ?? ondenDers;
  const c = ondenDers?.courses?.find(x => x.key === decodeURIComponent(ders));
  if (c?.uzak) ondenIste('uzak-course?id=' + c.uzak.id);
  if (c?.piazza) ondenIste('piazza-feed?nid=' + c.piazza.id);
  if (c?.ortamId) ondenIste('course?id=' + c.ortamId);
}
let ondenTimer = null, ondenA = null;
document.addEventListener('pointerover', e => {
  const a = e.pointerType === 'mouse' ? e.target.closest?.('a[href^="#/"]') : null;
  if (a === ondenA) return;
  ondenA = a;
  clearTimeout(ondenTimer);
  if (a) ondenTimer = setTimeout(() => onden(a.getAttribute('href')), 90);
});
checkLock();
await firstRun();
render();
checkAgreement();
maybeAskNotif();
