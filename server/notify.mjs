// Bildirimler: Piazza'ya ve Uzak'a yeni bir şey eklendiğinde haber verir.
// - Piazza: etkin sınıfların gönderi akışı (sınıf başına tek istek) 30 dakikada bir.
// - Uzak: kayıtlı derslerin sayfasındaki etkinlikler (dosya, ödev, duyuru forumu…) 60 dakikada bir.
// - Ortam: ana sayfasına yeni bir anket kartı gelince (3 saatte bir; anket uygulamada doldurulmaz, bildirim Ana Sayfa'yı açar).
// - Akademik takvim: yaklaşan son tarihler (ders kaydı, ekle-sil, dersten vazgeçme, ÇAP/YAP başvurusu…) 6 saatte bir;
//   3 gün kala, başladığı gün ve birden çok gün sürenlerde son gün birer kez hatırlatılır.
// İlk kontrolde mevcut durum yalnızca kaydedilir (eski içerik için bildirim gelmez). Sonra yeni gönderi/etkinlik çıkınca:
// uygulamada kayıt (derslerin üzerinde işaret), Windows bildirimi ve — ayar açıksa — kullanıcının kendi adresine özet e-posta.
// Durum .cache/notify.json'da; sunucu kapalıyken kontrol yapılmaz, açılınca kaldığı yerden devam eder.
import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import * as piazza from './piazza.mjs';
import { repeat, jitter } from './aralik.mjs';
import { moodle } from './moodle.mjs';
import { courseKey } from './courses.mjs';
import * as webmail from './webmail.mjs';
import * as credentials from './credentials.mjs';
import * as etu from './etu.mjs';
import * as ortam from './ortam.mjs';
import * as sinavArsivi from './sinav-arsivi.mjs';
import * as vault from './vault.mjs';

const FILE = '.cache/notify.json';
const EVERY = { piazza: 10, uzak: 60, takvim: 180, ortam: 180 };   // dakika (okul sunucularını yormamak için seyrek)
// Platform ayarları: Android bildirimi kendi gösterir, Uzak'ı 30 dakikada bir denetler ve özet e-postayı varsayılan kapalı tutar.
// E-postadaki bağlantı her cihazda aynıdır (docs/a/index.html, GitHub Pages): sayfa cihaza göre ETÜ Cep'i ya da ETÜ Ortam'ı açar.
// Bağlantı kısadır: "#p/<ders>/<gönderi no>" (Piazza), "#u/<ders>/<etkinlik>" (Uzak); diğer sayfalar "#/…" olarak kalır.
const OPEN_URL = 'https://soft-coder-183.github.io/ortam-sade/a/';
export function shortLink(link, n = {}) {
  const m = /^#\/donem\/derslerim\/([^/]+)\/(piazza|uzak)\/([^/]+)$/.exec(link || '');
  if (!m) return link || '#/';
  return `#${m[2] === 'piazza' ? 'p' : 'u'}/${m[1]}/${m[2] === 'piazza' && n.nr ? n.nr : m[3]}`;
}
// appLink: e-postadaki "Aç:" bağlantısı (bildirimin sayfasını uygulamada açar)
const platform = { toast: null, brand: 'ETÜ Ortam', appLink: (link, n) => `${OPEN_URL}${shortLink(link, n)}` };
export const brand = () => platform.brand;
export function configure({ every, defaults, ...rest }) {
  Object.assign(EVERY, every);
  Object.assign(db.settings, defaults);
  Object.assign(platform, rest);
}
const SHOW_AGE = 7 * 24 * 3600_000;                 // bundan eski bildirim listede ve sayılarda gösterilmez
const KEEP = 200;                                  // saklanan en fazla bildirim
// 24 saatten eski içerik (uygulama kapalıyken ya da oturum açılamadığı için geç fark edilen) Windows bildirimi ve e-posta olarak
// gelmez; yalnızca uygulamadaki listeye okunmuş olarak yazılır.
const MAX_AGE = 24 * 3600_000;
const SENT_KEEP = 30 * 24 * 3600_000;              // aynı bildirimin yinelenmemesi için gönderilenlerin anahtarı 30 gün tutulur

let db = { seen: {}, items: [], settings: { toast: true, mail: true, takvim: false, sinav: true }, last: {} };      // yeni kurulumun ayarları; takvim: akademik takvim, sinav: öğrencinin kendi sınavları
let loaded = false;
async function load() {
  if (loaded) return;
  db = { ...db, ...(await vault.read(FILE)) };       // bildirim metinleri diskte şifreli (vault.mjs)
  // 1.21.0: takvim hatırlatmaları varsayılan kapalı. Eskiden açıktı ve kayda öyle yazıldı; kullanıcı kendisi açmadıkça kapatılır
  // Sınav hatırlatması o zaman aynı anahtardaydı: kullanıcı onu kapattıysa sınavlar da kapalı kalır, yoksa açıktır
  if (typeof db.settings.sinav !== 'boolean') db.settings = { ...db.settings, sinav: db.settings.takvim !== false };
  if (!db.takvimSecildi) db.settings = { ...db.settings, takvim: false };
  loaded = true;
}
// Telefonda arka plan işi ile açık uygulama ayrı süreçlerdir ve her biri kendi bellekteki kaydı yazar: sonuncu yazan öbürünün
// "hatırlatıldı / gönderildi" işaretlerini silerse aynı bildirim yeniden gelir. Bu yüzden yazmadan ve kontrol etmeden önce
// diskteki işaretler birleştirilir (işaret yalnızca eklenir; eskiyenler zaten süresi dolunca ayıklanır).
let ayarYaziliyor = false;
async function mergeDisk() {
  try {
    const disk = await vault.read(FILE);
    // Ayar yalnızca setSettings'te değişir ve hemen yazılır: diskteki hep en yenisidir (öbür süreç eski ayarı geri yazmasın)
    if (disk?.settings && !ayarYaziliyor) { db.settings = disk.settings; db.takvimSecildi = disk.takvimSecildi; }
    for (const k of ['reminded', 'sent', 'mailed']) if (disk?.[k]) db[k] = { ...disk[k], ...(db[k] ?? {}) };
  } catch {}
}
const save = async () => { await mergeDisk(); return vault.write(FILE, db).catch(() => {}); };

// Hesap > Güvenlik: arka plan kontrollerinin aralığı, son ve sonraki zamanı
const LABELS = { piazza: 'Piazza yeni gönderi kontrolü', uzak: 'Uzak yeni içerik kontrolü', takvim: 'Akademik takvim ve sınav hatırlatmaları', ortam: 'Ortam yeni anket kontrolü' };
export function schedule() {
  return Object.fromEntries(Object.entries(EVERY).map(([k, every]) => [k, { label: LABELS[k], every, last: db.last?.[k] ?? null,
    on: k === 'takvim' ? db.settings.takvim || db.settings.sinav : true }]));
}

// Kaynaktaki kimlikleri öncekilerle karşılaştırır (görülenler birikir; listeden düşüp geri gelen eski öğe yeni sayılmaz).
// İlk kez görülen kaynakta yalnızca kaydeder.
function diff(key, items) {
  const before = db.seen[key];
  const old = new Set(before ?? []);
  db.seen[key] = [...new Set([...items.map(x => x.id), ...old])].slice(0, 1000);
  return before ? items.filter(x => !old.has(x.id)) : [];
}

// ---------- Okundu eşitlemesi (Piazza) ----------
// Uygulamanın kendi sunucusu olmadığı için bilgisayar ve telefon okundu bilgisini Piazza'nın kendisinden alır: Piazza, açılan
// gönderiyi hesapta okundu sayar (akıştaki is_new düşer). Bir cihazda okunan bildirimin gönderisi Piazza'da okundu yapılır
// (gönderi bir kez açılır), diğer cihaz akışta bunu görünce kendi bildirimini okundu yapar. piazza.com'da okunanlar da sayılır.
// Uzak'ın okundu bilgisi yok: Uzak bildirimleri aşağıdaki e-posta taslağıyla eşitlenir.
const pzKey = n => (n.source === 'piazza' && n.key ? n.key.split('|') : null);   // ['piazza', nid, gönderi]
function applyPiazzaSeen(nid, posts) {
  const byId = new Map(posts.map(p => [p.id, p]));
  let changed = 0;
  for (const n of db.items) {
    const k = pzKey(n);
    if (n.read || !k || k[1] !== nid) continue;
    const p = byId.get(k[2]);
    if (p && !p.isNew) { n.read = true; changed++; }
  }
  return changed;
}
// ---------- Okundu eşitlemesi (e-posta taslağı: Uzak ve diğerleri) ----------
// Uzak'ın okundu bilgisi olmadığı için okunan bildirimler kullanıcının kendi Webmail'inde, Taslaklar'daki tek bir taslakta
// tutulur (webmail.syncRead / syncWrite; taslak gönderilmez, uygulamanın Webmail ekranında görünmez). Satır başına
// "<bildirim anahtarının özeti>:<okunma anı, 36 tabanında saniye>"; 30 günden eskiler atılır. Bir cihazda okununca taslak
// birkaç saniye sonra güncellenir; öbür cihaz listeye bakınca (en sık 5 dakikada bir) taslağı okur ve aynı bildirimleri okundu yapar.
const hashKey = k => { let h = 2166136261; for (const ch of k) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const SYNC_LINE = /^([0-9a-z]{1,8}):([0-9a-z]{1,8})\s*$/gm;
function parseSync(texts) {
  const m = new Map();
  for (const t of texts) for (const [, h, ts] of String(t).matchAll(SYNC_LINE)) {
    const v = parseInt(ts, 36) * 1000;
    if (!(m.get(h) >= v)) m.set(h, v);
  }
  return m;
}
async function syncMailRead({ push = false } = {}) {
  if (!credentials.get()?.email) return 0;
  const { uid, texts } = await webmail.syncRead();
  const remote = parseSync(texts);
  let changed = 0;
  for (const n of db.items) if (!n.read && n.key && remote.has(hashKey(n.key))) { n.read = true; changed++; }
  if (changed) await save();
  if (!push) return changed;
  const now = Date.now();
  const merged = new Map([...remote].filter(([, t]) => now - t < SENT_KEEP));
  let added = 0;
  for (const n of db.items) {
    if (!n.read || !n.key || now - (n.t ?? 0) >= SENT_KEEP) continue;
    const h = hashKey(n.key);
    if (!merged.has(h)) { merged.set(h, now); added++; }
  }
  if (!added && texts.length <= 1) return changed;                 // taslak güncel (birden çok kopya varsa tek taslakta birleşir)
  const lines = [...merged].map(([h, t]) => `${h}:${Math.floor(t / 1000).toString(36)}`);
  await webmail.syncWrite(['ETÜ Ortam / ETU Cep okundu bilgisi. Bu taslagi silmeyin; uygulama kendisi gunceller.', '', ...lines].join('\n'), uid);
  return changed;
}
let pushTimer = null;
function pushMailRead() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => syncMailRead({ push: true }).catch(e => console.error('okundu taslağı yazılamadı:', e.message)), 8000);
}

// Açılışta ve listeye bakılınca (en sık 5 dakikada bir), okunmamış bildirim varsa: Piazza akışı ve eşitleme taslağı denetlenir.
let syncing = null, syncAt = 0;
function syncPiazzaRead() {
  if (!db.items.some(n => !n.read && n.key) || syncing || Date.now() - syncAt < 300_000) return syncing;
  syncAt = Date.now();
  const nids = [...new Set(db.items.filter(n => !n.read).map(pzKey).filter(Boolean).map(k => k[1]))];
  syncing = (async () => {
    let changed = 0;
    for (const nid of nids) changed += applyPiazzaSeen(nid, (await piazza.feed(nid).catch(() => ({ posts: [] }))).posts);
    if (changed) await save();
    await syncMailRead();
  })().catch(e => console.error('okundu eşitlemesi:', e.message)).finally(() => { syncing = null; });
  return syncing;
}
// Bu cihazda okunan Piazza bildirimlerinin gönderileri Piazza'da da okundu olsun (sırayla, arka planda).
function pushPiazzaRead(items) {
  const keys = items.map(pzKey).filter(Boolean);
  if (!keys.length) return;
  (async () => { for (const [, nid, cid] of keys) await piazza.post(nid, cid).catch(() => {}); })();
}

async function checkPiazza() {
  const out = [];
  for (const n of (await piazza.classes()).filter(c => c.active)) {
    const f = await piazza.feed(n.id);
    applyPiazzaSeen(n.id, f.posts);                   // başka cihazda ya da piazza.com'da okunanlar
    const key = courseKey(n.code) || n.code;
    // Akış "son güncellenen"e göre sıralı: eski gönderiye yorum gelince başa döner. Yeni gönderi = numarası (@nr) en büyük görülenden büyük.
    const maxKey = `piazza-nr:${n.id}`;
    const max = db.seen[maxKey];
    const top = Math.max(0, ...f.posts.map(p => p.nr || 0));
    db.seen[maxKey] = Math.max(max ?? 0, top);
    // Piazza'da zaten okunmuş (ya da kendi yazdığın) gönderi için bildirim üretilmez: is_new düşmüştür
    const fresh = max === undefined ? [] : f.posts.filter(p => p.nr > max && p.isNew).map(p => ({ p }));
    for (const p of fresh) p.who = await piazza.authorName(n.id, p.p.uid, p.p.role === 'Öğrenci' && !p.p.uid).catch(() => '');
    for (const p of fresh) out.push({
      key: `piazza|${n.id}|${p.p.id}`, at: p.p.created || p.p.updated || null, nr: p.p.nr || null,
      source: 'piazza', course: key, courseName: `${n.code}`, title: `${n.code} · Piazza`,
      text: p.p.subject + ((p.who || p.p.role) ? ` (${p.who || p.p.role})` : ''), link: `#/donem/derslerim/${encodeURIComponent(key)}/piazza/${encodeURIComponent(p.p.id)}`,
    });
  }
  return out;
}

async function checkUzak() {
  const out = [];
  // Uzak'ın ders sayfası etkinliğin eklenme tarihini vermez: son başarılı kontrolün üzerinden 24 saatten çok geçtiyse
  // yeni görünenlerin ne zaman eklendiği bilinmez, eski sayılır (bildirim ve e-posta gelmez).
  const gap = db.last.uzak && Date.now() - db.last.uzak > MAX_AGE;
  const m = moodle('uzak');
  for (const c of await m.courses()) {
    const u = await m.course(c.id);
    const items = u.sections.flatMap(s => s.items).filter(i => i.cmid && i.type !== 'label').map(i => ({ id: i.cmid, i }));
    const code = (c.name.match(/^\[([^\]]+)\]/) || [])[1] || c.short;
    const key = courseKey(c.name) || courseKey(c.short) || code;
    for (const x of diff(`uzak:${c.id}`, items)) out.push({
      key: `uzak|${key}|${x.i.name}`, at: gap ? db.last.uzak : null,
      source: 'uzak', course: key, courseName: code.replace(/\.\d+$/, ''), title: `${code.replace(/\.\d+$/, '')} · Uzak`,
      text: `${x.i.name} eklendi`, link: `#/donem/derslerim/${encodeURIComponent(key)}/uzak/${x.i.cmid}`,
    });
  }
  return out;
}

// ---------- Akademik takvim hatırlatmaları ----------
// Öğrencinin düzeyine göre takvimden (lisans, lisansüstü, tıp) öğrencinin kaçırmaması gereken satırlar (tatiller, hazırlık ve yabancı uyruklu öğrenci işleri hariç).
const IMPORTANT = /ders kayıt|ekleme\/silme|ekle-sil|geç kayıt|dersten vazgeçme|çift ana ?dal|yan ?dal|yatay geçiş başvuru|öğrenim ücret|azami süre|ek sınav|dönem sonu sınavları|bütünleme sınavları|derslerin son günü|başarı notlarının bildirimi/i;
const SKIP = /hazırlık|yabancı uyruklu|tatil|üniversite dışı/i;
const DAY = 86_400_000;
const norm = x => String(x).toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
let calMemo = null;
async function importantDates() {
  if (!calMemo || Date.now() - calMemo.t > 6 * 3600_000) calMemo = { t: Date.now(), p: etu.calendar().catch(e => { calMemo = null; throw e; }) };
  const cal = await calMemo.p;
  const tab = etu.levelTab(cal);                                   // öğrencinin düzeyi: lisans, lisansüstü ya da tıp
  return (tab?.terms ?? []).flatMap(term => term.items.map(i => ({ ...i, term: term.title })))
    .filter(i => i.start && i.end && IMPORTANT.test(i.what) && !SKIP.test(i.what));
}
// Ana Sayfa için: önümüzdeki günlerde başlayan ya da sürmekte olan önemli tarihler
export async function deadlines(days = 10) {
  const now = Date.now();
  const list = (await importantDates()).filter(i => i.end >= now && i.start <= now + days * DAY).sort((a, b) => a.start - b.start);
  return { days, items: list.map(i => ({ when: i.when, what: i.what, term: i.term, start: i.start, end: i.end,
    live: i.start <= now, last: i.end - i.start > DAY && i.end - now <= DAY })) };
}
// Ortam ana sayfasındaki anket kartları: yeni biri çıkınca bir kez haber verilir (ilk kontrolde mevcutlar yalnızca kaydedilir).
// Ortam oturumu kapalıysa notices() hata verir, sonraki turda yeniden denenir.
async function checkOrtam() {
  const { items } = await ortam.notices();
  return diff('ortam-anket', items.filter(x => x.kind === 'anket')).map(x => ({ source: 'ortam', course: null, courseName: 'Ortam', title: 'Ortam anketi',
    text: `Yeni anket: ${x.title}`, link: '#/anasayfa', key: `ortam|${x.id}`, read: true }));
}
async function checkTakvim() {
  if (!db.settings.takvim && !db.settings.sinav) return [];
  const now = Date.now();
  db.reminded ??= {};
  const out = [];
  const order = ['3', '0', 'son'];
  for (const i of db.settings.takvim ? await importantDates() : []) {
    const multi = i.end - i.start > DAY;
    const key = `${i.start}|${norm(i.what)}`;       // metin değil tarih + büyük/küçük harfsiz ad: okulun yazımı değişse ya da düzey sekmesi değişse yinelenmez
    // En acil olan tek hatırlatma: son gün > başladığı gün > 3 gün kala (öncekiler de gönderilmiş sayılır)
    let mark = null;
    if (multi && now >= i.start && now <= i.end && i.end - now <= DAY) mark = ['son', `Bugün son gün: ${i.what}`];
    else if (now >= i.start && now - i.start < DAY) mark = ['0', `${multi ? 'Bugün başlıyor' : 'Bugün'}: ${i.what} (${i.when})`];
    else if (i.start > now && i.start - now <= 3 * DAY) mark = ['3', `${Math.ceil((i.start - now) / DAY) <= 1 ? 'Yarın' : `${Math.ceil((i.start - now) / DAY)} gün sonra`}: ${i.what} (${i.when})`];
    if (!mark) continue;
    const legacy = `${i.when}|${i.what}|${mark[0]}`;                // eski sürümün anahtarı: güncellemeden sonra yinelenmesin
    if (db.reminded[`${key}|${mark[0]}`] || db.reminded[legacy]) continue;
    for (const k of order.slice(0, order.indexOf(mark[0]) + 1)) db.reminded[`${key}|${k}`] = now;
    out.push({ source: 'takvim', course: null, courseName: 'Akademik Takvim', title: 'Akademik Takvim', text: mark[1], link: '#/ekstra/takvim', read: true, key: `takvim|${key}|${mark[0]}` });
  }
  // Kişisel sınavlar: Akademik Takvim ara sınav, telafi ve bütünlemeleri her zaman göstermiyor; Ortam'daki sınav takvimine
  // (Ara Sınav / Final / Bütünleme, hangisi açıksa) göre her sınav için bir kez, son 24 saat içinde hatırlatılır.
  if (db.settings.sinav) try {
    let e = await ortam.exams();
    await sinavArsivi.ekle(e).catch(() => {});                        // Sınav Takvimi hiç açılmasa da yerler saklansın
    // Bütünlemede notu girilmiş ders hatırlatılmaz (notlar yalnızca yaklaşan bütünleme varken sorulur)
    if (e.active?.kind === 'butunleme' && e.exams.some(x => x.ts > now - DAY && x.ts < now + DAY)) e = sinavArsivi.gecenler(e, await ortam.notlar().catch(() => null));
    for (const x of e.exams ?? []) {
      if (x.gecti) continue;
      const [h, m] = String(x.start || '').split(':').map(Number);
      if (!x.ts || !Number.isFinite(h)) continue;
      const at = x.ts + (h * 60 + (m || 0)) * 60_000;
      const key = `sinav|${e.active?.kind}|${x.code}|${x.dateText}|${x.start}`;
      if (at <= now || at - now > DAY || db.reminded[key]) continue;
      db.reminded[key] = now;
      const today = new Date(at).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' }) === new Date(now).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
      out.push({ source: 'takvim', course: null, courseName: 'Sınav', title: `${e.active?.label || 'Sınav'} hatırlatması`,
        text: `${today ? 'Bugün' : 'Yarın'} ${x.start}–${x.end}: ${x.code} ${x.name} · ${x.room || 'derslik belli değil'}`, link: '#/sinav', read: true });
    }
  } catch {}                                                          // Ortam oturumu kapalı: sonraki turda
  for (const [k, t] of Object.entries(db.reminded)) if (now - t > 90 * DAY) delete db.reminded[k];
  return out;
}

// ---------- iletim ----------

// Windows bildirimi (PowerShell ile; metin standart girdiden base64 gelir). Tıklayınca uygulamanın ilgili sayfası açılır.
function toast(title, body, link) {
  if (platform.toast) return platform.toast(title, body, link);
  if (process.platform !== 'win32') return;
  // Masaüstü uygulamasıyla (OrtamSade.exe) çalışıyorsa bildirim uygulamanın penceresini açar, değilse tarayıcıyı
  const target = process.env.ORTAM_MASAUSTU ? `ortamsade:${link || '#/'}` : `http://localhost:${process.env.PORT || 3000}/${link || ''}`;
  const payload = Buffer.from(JSON.stringify({ title: `ETÜ Ortam · ${title}`, body, link: target }), 'utf8').toString('base64');
  const script = `
    $d = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())) | ConvertFrom-Json
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
    $x = New-Object Windows.Data.Xml.Dom.XmlDocument
    $x.LoadXml('<toast activationType="protocol"><visual><binding template="ToastGeneric"><text></text><text></text></binding></visual></toast>')
    $x.DocumentElement.SetAttribute('launch', $d.link)
    $t = $x.GetElementsByTagName('text')
    $t.Item(0).AppendChild($x.CreateTextNode($d.title)) | Out-Null
    $t.Item(1).AppendChild($x.CreateTextNode($d.body)) | Out-Null
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($x))`;
  const child = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true }, () => {});
  child.stdin.end(payload);
}

// Özet e-posta: kullanıcının kendi adresine, okulun Webmail'i üzerinden; her ders ve kaynak (Piazza / Uzak) için ayrı e-posta.
// İki adımdır: yazma sayfası açılır (başarısızsa e-posta giden kutusunda kalır), sonra gönder() gönderir. Gönderme isteği
// çıktıktan sonra hata alınsa da yeniden denenmez: okul e-postayı göndermiş olabilir, aynı bildirim ikinci kez gitmemeli.
const isOurs = m => /·\s*Bildirim\]/.test(m.subject || '');
const same = s => s.replace(/^\[[^\]]*·\s*Bildirim\]\s*/, '').trim().slice(0, 150);

// İki cihaz aynı anda gönderdiyse gelen kutusunda aynı başlıklı okunmamış kopyalar kalır: en eskisi durur, fazlası Çöp'e gider.
async function dropDuplicateMails() {
  const box = await webmail.inbox('INBOX', 1);
  const seen = new Set(), extra = [];
  for (const m of [...box.messages].reverse()) {                      // eskiden yeniye
    if (!isOurs(m)) continue;
    const k = same(m.subject);
    if (seen.has(k) && !m.seen) extra.push(m.uid); else seen.add(k);
  }
  if (extra.length) { await webmail.remove(extra, 'INBOX'); console.log(`yinelenen bildirim e-postası silindi (${extra.length})`); }
}

// Bir e-posta bir grubu taşır: aynı dersin Piazza'sı ya da Uzak'ı (takvim hatırlatmaları kendi grubunda). Konu grubun adıyla başlar.
const groupKey = n => `${n.course ?? '-'}|${n.source}`;
function subjectOf(items) {
  const n = items[0];
  if (items.length === 1) return `${n.title}: ${n.text}`;
  return `${n.title}: ${items.length} yeni ${n.source === 'piazza' ? 'gönderi' : n.source === 'uzak' ? 'içerik' : 'hatırlatma'}`;
}
async function mail(items, box) {
  const to = credentials.get()?.email;
  if (!to) return null;
  const tail = subjectOf(items);
  // Aynı hesapta başka bir cihaz (telefon/bilgisayar) aynı bildirimi zaten e-postalamışsa gelen kutusunda aynı başlıklı e-posta durur: yinelenmez.
  if (box?.messages?.some(m => isOurs(m) && same(m.subject) === same(tail))) return () => Promise.resolve();
  const c = await webmail.compose({ mode: 'new' });
  // Grubun adı bir kez, altında her içerik ve onu uygulamada açan kısa bağlantı; alttaki satır e-postanın nereden geldiğini söyler.
  const lines = items.map(n => `• ${n.text}${n.link ? `\n  Aç: ${platform.appLink(n.link, n)}` : ''}`).join('\n');
  const rule = '-'.repeat(40);
  return () => webmail.send({ id: c.id, from: c.from.find(f => f.selected)?.id ?? c.from[0]?.id, to,
    subject: `[${platform.brand} · Bildirim] ${tail}`.slice(0, 180),
    text: `${items[0].title.toLocaleUpperCase('tr')}\n${rule}\n${lines}\n\n` +
      `Bu bildirim ${platform.brand} uygulamasından gönderildi; uygulamanın ayarlarından kapatılabilir.` });
}

// Gönderilemeyen bildirim e-postaları (yazma sayfası açılamadı, hesap yok) giden kutusunda (outbox) bekler, her kontrol turunda
// ve girişten sonra yeniden denenir. İçeriği 24 saatten eski olanlar artık haber değeri taşımadığı için atılır.
// Her bildirim en fazla bir kez e-postayla gider (okunmasa, tıklanmasa da yeniden gönderilmez).
const ageOf = n => Date.now() - (n.at ?? n.t);
// Kutuda beklerken ayarı kapatılan hatırlatma gönderilmez
const acik = n => n.source !== 'takvim' || (n.courseName === 'Sınav' ? db.settings.sinav : db.settings.takvim);
let flushing = null;
export function flushMail() {
  flushing ??= (async () => {
    await load();
    await mergeDisk();
    db.mailed ??= {};
    db.outbox = (db.outbox ?? []).filter(n => ageOf(n) < MAX_AGE && !db.mailed[n.id] && acik(n));
    if (!db.settings.mail) db.outbox = [];
    if (db.settings.mail && credentials.get()?.email) await dropDuplicateMails().catch(e => console.error('yinelenen e-posta denetimi:', e.message));
    if (!db.outbox.length) return save();
    if (!credentials.get()?.email) { console.error(`bildirim e-postası bekliyor (${db.outbox.length}): kayıtlı hesap yok`); return save(); }
    // Her ders ve kaynak (Piazza / Uzak) ayrı e-posta; yineleme denetimi için gelen kutusu bir kez okunur
    const groups = new Map();
    for (const n of db.outbox) { const k = groupKey(n); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); }
    const box = await webmail.inbox('INBOX', 1).catch(() => null);
    for (const items of groups.values()) {
      let send;
      try {
        send = await mail(items, box);
      } catch (e) {
        console.error(`bildirim e-postası hazırlanamadı, sonra yeniden denenecek (${items.length}):`, e.message);
        continue;
      }
      if (!send) continue;
      // Göndermeden önce giden kutusundan çıkarılır ve kaydedilir: ne olursa olsun ikinci kez gönderilmez
      const now = Date.now();
      db.outbox = db.outbox.filter(n => !items.includes(n));
      for (const n of items) db.mailed[n.id] = now;
      for (const [k, t] of Object.entries(db.mailed)) if (now - t > SENT_KEEP) delete db.mailed[k];
      await save();
      try {
        await send();
        db.lastMail = Date.now();
        await webmail.dropSentNotif().catch(e => console.error('Gönderilmiş klasöründeki bildirim kopyası taşınamadı:', e.message));
        console.log(`bildirim e-postası gönderildi (${items.length})`);
      } catch (e) {
        console.error(`bildirim e-postası gönderilemedi (${items.length}); okul göndermiş olabileceği için yinelenmiyor:`, e.message);
      }
    }
    await save();
  })().finally(() => { flushing = null; });
  return flushing;
}

async function deliver(found) {
  if (!found.length) return;
  const t = Date.now();
  db.sent ??= {};
  // Aynı içerik (aynı gönderi, aynı dersteki aynı adlı etkinlik) daha önce bildirildiyse yeniden bildirilmez
  const fresh = found.filter(n => !n.key || !db.sent[n.key]);
  if (!fresh.length) return;
  for (const n of fresh) if (n.key) db.sent[n.key] = t;
  for (const [k, s] of Object.entries(db.sent)) if (t - s > SENT_KEEP) delete db.sent[k];
  const items = fresh.map((n, i) => ({ id: `${t}-${i}`, t, read: false, ...n }));
  // 24 saatten eski içerik: listeye okunmuş olarak girer, Windows bildirimi ve e-posta yok
  const old = n => n.at && t - n.at >= MAX_AGE;
  for (const n of items) if (old(n)) { n.read = true; n.late = true; }
  const news = items.filter(n => !n.late);
  db.items = [...items, ...db.items].slice(0, KEEP);
  if (db.settings.mail && news.length) db.outbox = [...(db.outbox ?? []), ...news];
  await save();
  if (db.settings.toast && news.length) {
    if (news.length <= 3) news.forEach(n => toast(n.title, n.text, n.link));
    else toast(`${news.length} yeni içerik`, [...new Set(news.map(n => n.courseName))].join(', '), '#/donem/derslerim');
  }
}

// ---------- zamanlama ve uç noktalar ----------

async function run(source) {
  await load();
  await mergeDisk();
  try {
    const found = source === 'piazza' ? await checkPiazza() : source === 'uzak' ? await checkUzak() : source === 'ortam' ? await checkOrtam() : await checkTakvim();
    db.last[source] = Date.now();
    await save();
    await deliver(found);
  } catch (e) {
    console.error('bildirim kontrolü', source, e.message);           // oturum kapalı vb.: sonraki turda yeniden
  }
  await flushMail();                                                  // yeni ya da önceden bekleyen e-postalar
}

// Android'in arka plan kontrolü: süresi gelen kaynaklar sırayla denetlenir, uygulama kapalıyken zamanlayıcı kullanılmaz.
export async function runDue() {
  await load();
  await webmail.flushQueue().catch(e => console.error('giden kutusu:', e.message));   // geri alma süresi geçmiş e-postalar
  for (const source of Object.keys(EVERY))
    if (Date.now() - (db.last[source] ?? 0) >= jitter(EVERY[source] * 60_000, 0.08) - 2 * 60_000) await run(source);
}
// Uygulama öne gelince: arka plan kontrolünün yazdıkları diskten yeniden okunur
export function reload() { loaded = false; return load(); }

export async function start() {
  await load();
  for (const source of Object.keys(EVERY)) {
    const ms = EVERY[source] * 60_000;
    // Uygulama sık yeniden başlatılsa da kontrol aralığı korunur
    const wait = Math.max(30_000, (db.last[source] ?? 0) + ms - Date.now());
    repeat(() => run(source), ms, { first: Math.min(wait, ms) });
  }
}

export async function list() {
  await load();
  // En çok 2,5 saniye beklenir; uzarsa arka planda sürer, sonuç sonraki listede (uygulama dakikada bir sorar) görünür
  await Promise.race([syncPiazzaRead(), new Promise(r => setTimeout(r, 2500))]);
  const items = db.items.filter(n => ageOf(n) < SHOW_AGE), unread = items.filter(n => !n.read);
  // Kaynağa göre sayılar: menüde ve derslerin üzerinde Uzak (turuncu) ve Piazza (mavi) ayrı noktalarla gösterilir
  const byCourse = {}, bySource = {}, byCourseSrc = {};
  for (const n of unread) {
    byCourse[n.course] = (byCourse[n.course] ?? 0) + 1;
    bySource[n.source] = (bySource[n.source] ?? 0) + 1;
    const c = (byCourseSrc[n.course] ??= {});
    c[n.source] = (c[n.source] ?? 0) + 1;
  }
  return { items: items.slice(0, 50), unread: unread.length, byCourse, bySource, byCourseSrc, settings: db.settings, last: db.last,
    outbox: (db.outbox ?? []).length, lastMail: db.lastMail ?? null };
}

// Bir dersin (ya da hepsinin) bildirimlerini okundu yapar.
export async function markRead(course) {
  await load();
  const now = db.items.filter(n => !n.read && (!course || n.course === course));
  for (const n of now) n.read = true;
  await save();
  pushPiazzaRead(now);
  if (now.length) pushMailRead();
  return list();
}

export async function setSettings(s) {
  await load();
  ayarYaziliyor = true;
  for (const k of ['toast', 'mail', 'takvim', 'sinav']) if (typeof s[k] === 'boolean') db.settings[k] = s[k];
  if (typeof s.takvim === 'boolean') db.takvimSecildi = true;
  try { await save(); } finally { ayarYaziliyor = false; }
  return db.settings;
}

// "Şimdi kontrol et": iki kaynağı hemen kontrol eder (aynı kurallarla; yeni bir şey varsa bildirir).
let checking = null;
export function checkNow() {
  checking ??= (async () => { await run('piazza'); await run('uzak'); await run('takvim'); await run('ortam'); return list(); })().finally(() => { checking = null; });
  return checking;
}

// Başka bir öğrenci giriş yaptı: öncekinin bildirimleri ve görülenler kaydı silinir, ayarlar kalır.
export async function reset() {
  await load();
  db = { seen: {}, items: [], settings: db.settings, takvimSecildi: db.takvimSecildi, last: {} };
  await vault.write(FILE, db).catch(() => {});
}

// Yeni sürüm: her sürüm için bir kez bildirim. Basınca #/guncelle açılır: "Sonra" denmiş olsa da güncelleme kartı yeniden çıkar.
// veri: dönemin açılan dersleri yenilendiyse { no, donem }; o zaman bildirim onu öne çıkarır.
export async function announceUpdate(version, veri = null) {
  await load();
  if ((!version || db.updateToasted === version) && (!veri || db.veriToasted === veri.no)) return;
  if (version) db.updateToasted = version;
  if (veri) db.veriToasted = veri.no;
  await save();
  if (veri) toast(`Ders programı yenilendi: ${veri.donem}`, 'Ders planı yapacaksan hemen güncelle. Bunun için bas.', '#/guncelle');
  else toast(`Yeni sürüm: ${version}`, 'Güncellemek için bas.', '#/guncelle');
}

// Hesap ekranındaki "deneme bildirimi": yalnızca Windows bildirimi gösterir (e-posta göndermez).
export function testToast() {
  toast('Bildirim denemesi', 'Bildirimler böyle görünecek.', '#/hesap');
  return { ok: true };
}
