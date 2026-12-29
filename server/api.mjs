// Uygulamanın çekirdeği: /api/* isteklerini ilgili okul sitesinin TEK sayfasından karşılar. Windows'ta server.mjs'in HTTP sunucusu,
// Android'de WebView içindeki köprü (mobile/core.mjs) çağırır; bu dosya HTTP'yi bilmez, her uç { code, body, type, headers } döndürür.
// Daha önce açılmış bir ekranın son verisi anında döner, yenisi arka planda çekilir (X-Refreshing başlığı).
import fs from 'node:fs/promises';
import path from 'node:path';
import { SITES, LoginRequired, login, keepAlive, getPage, isAlive, knownAlive, logout, dropSession, sessionInfo, openPage, want, prepare as ortamHazirla } from './session.mjs';
import * as vault from './vault.mjs';
import * as settings from './settings.mjs';
import crypto from 'node:crypto';
import * as autologin from './autologin.mjs';
import * as credentials from './credentials.mjs';
import * as ortam from './ortam.mjs';
import * as etu from './etu.mjs';
import * as ubs from './ubs.mjs';
import { moodle } from './moodle.mjs';
import * as piazza from './piazza.mjs';
import * as courses from './courses.mjs';
import * as planner from './plan.mjs';
import * as notify from './notify.mjs';
import * as webmail from './webmail.mjs';
import { repeat } from './aralik.mjs';
import { hataMetni } from './istemci.mjs';
import * as update from './update.mjs';
import * as veri from './veri.mjs';
import * as mevzuat from './mevzuat.mjs';
import * as program from './program.mjs';
import * as rez from './rezervasyon.mjs';
import * as toplu from './toplu.mjs';
import * as arsiv from './arsiv.mjs';
import * as arama from './ara.mjs';
import * as dersler from './dersler.mjs';
import * as gecmis from './ders-gecmisi.mjs';
import * as sinavArsivi from './sinav-arsivi.mjs';
import * as katki from './ders-katki.mjs';

const CACHE_DIR = '.cache/api';
const CACHE_VER = 26;            // ayrıştırıcıların çıktısı değişince artır: eski kayıtlar açılışta silinir
const STALE_AFTER = 20_000;      // varsayılan: kayıtlı veri hemen gösterilir, bu süreden eskiyse arka planda yenilenir
// Seyrek değişen bilgiler okulun sunucusuna her açılışta sorulmaz (dakika cinsinden).
const notlar = async () => planner.notDurumu(await ortam.notlar());        // + bu dönemin kesinleşen notları
const STALE_MIN = { exams: 10, schedule: 30, courses: 30, course: 360, derslerim: 10, mufredat: 60, bilgilerim: 60, notlar: 10,
  ortak: 60, 'yabanci-dil': 60, odeme: 60, adres: 60, cap: 60, 'ortam-acilan': 360, 'ortam-basvuru': 10, 'etu-takvim': 1440, 'etu-fakulteler': 1440, 'etu-kadro': 1440, 'etu-kadro-bolum': 1440, 'uzak-course': 10, 'piazza-resources': 30, 'uzakydb-course': 10, ubs: 5, plan: 10,
  'ortam-duyuru': 30, 'uzakydb-ek': 360, hatirlatmalar: 360 };
const staleAfter = name => (STALE_MIN[name] ?? 0) * 60_000 || STALE_AFTER;
// Birden çok siteden toplanan verinin (Derslerim, ders planı) bir kaynağı alınamamış: kısa süre saklanır, giriş yapılınca hemen yenilenir
const PARTIAL_AFTER = 2 * 60_000;
const partial = d => !!d && (!!d.curriculumError || !!d.notEksik || (!!d.sources && Object.values(d.sources).some(s => s !== 'ok')));

// İndirilen dosyalar: tarayıcıda yalnızca PDF ve resim olduğu gibi açılır; diğer her şey (ör. bir e-postadaki HTML eki)
// indirme olarak verilir. "sandbox" ilkesi, dosya yine de açılırsa uygulamanın sayfalarına erişemesin diye.
const INLINE_TYPES = /^(application\/pdf|image\/(png|jpe?g|gif|webp))$/i;
const MOODLE_SITES = new Set(['uzak', 'uzakydb']);
const files = {
  'ubs-export': q => ubs.exportPdf(q.get('path'), q.get('target')),
  'ubs-doc': q => ubs.docPdf(q.get('path')),
  'ubs-temp': q => ubs.tempFile(q.get('id')),               // UBS düğmesinin döndürdüğü dosya (ör. belge)
  'webmail': q => webmail.attachment(q.get('uid'), q.get('mbox') || 'INBOX', q.get('part')),
  'moodle': q => {
    if (!MOODLE_SITES.has(q.get('site'))) throw new Error('Bilinmeyen site');
    return moodle(q.get('site')).file({ cm: q.get('cm'), path: q.get('path') });
  },
  'piazza': q => piazza.file({ nid: q.get('nid'), rid: q.get('rid'), path: q.get('path') }),
  // Piazza kaynaklarının bir bölümü tek zip'te (ayikla=1: bölümdeki zipler açılmış)
  'piazza-zip': q => toplu.zip({ nid: q.get('nid'), s: q.get('s'), ayikla: q.get('ayikla') === '1' }),
  // Ders Arşivi (herkese açık): tek dosya; klasörün tamamı ya da açılmış tek zip, zip olarak
  'arsiv': q => arsiv.dosya(q.get('id')),
  'arsiv-zip': q => arsiv.indir({ id: q.get('id'), dosya: q.get('dosya') === '1', ad: q.get('ad'), ayikla: q.get('ayikla') === '1' }),
  'rez-kod': () => rez.captcha(),                           // rezervasyon güvenlik kodu görseli (kodu kullanıcı yazar)
};

// uç adı -> [site, fonksiyon]
const routes = {
  bilgilerim: ['ortam', ortam.bilgilerim], notlar: ['ortam', notlar], mufredat: ['ortam', ortam.mufredat],
  ortak: ['ortam', ortam.ortak], 'yabanci-dil': ['ortam', ortam.yabanciDil], odeme: ['ortam', ortam.odeme], adres: ['ortam', ortam.adresIletisim],
  courses: ['ortam', ortam.courses], course: ['ortam', q => ortam.course(q.get('id'))], schedule: ['ortam', ortam.schedule],
  exams: ['ortam', sinavlar], cap: ['ortam', ortam.cap],
  'ortam-acilan': ['ortam', ortam.offered],                 // dönemde açılan dersler (kodlar, ders veren öğretim elemanları)
  // Okulun herkese açık sitesi (giriş gerekmez): akademik takvim, fakülte/bölüm listesi, akademik kadro dizini
  'etu-takvim': ['etu', etu.calendar], 'etu-fakulteler': ['etu', etu.faculties], 'etu-kadro': ['etu', etu.staffIndex],
  'etu-kadro-bolum': ['etu', q => etu.staff(q.get('slug'))],
  'ortam-basvuru': ['ortam', q => ortam.applyPage(q.get('path'))],   // hareketlilik formları ve başvurularım
  derslerim: ['ortam', courses.derslerim],                 // Ortam + Uzak + Piazza birleşik ders listesi
  'ortam-duyuru': ['ortam', ortam.notices],               // Ortam ana sayfasındaki anket ve duyuru kartları
  'uzakydb-ek': ['uzakydb', () => moodle('uzakydb').extras()],   // UZAKYDB panosu ve ön sayfasındaki ek bloklar/duyurular
  hatirlatmalar: ['etu', () => notify.deadlines()],        // Akademik takvimde yaklaşan son tarihler
  plan: ['ubs', () => planner.plan(planMufredat, () => planOrtam('notlar', notlar), () => planOrtam('yabanci-dil', ortam.yabanciDil))],         // ortalama ve ders planı verisi (transkript + müfredat)
  ubs: ['ubs', ubs.home], 'ubs-page': ['ubs', q => ubs.page(q.get('path'))],
  uzakydb: ['uzakydb', () => moodle('uzakydb').home()], uzak: ['uzak', () => moodle('uzak').home()],
  'uzak-course': ['uzak', q => moodle('uzak').course(q.get('id'))],
  'uzak-page': ['uzak', q => moodle('uzak').page(q.get('path'))], 'uzakydb-page': ['uzakydb', q => moodle('uzakydb').page(q.get('path'))],
  'uzak-link': ['uzak', q => moodle('uzak').link(q.get('cm'))],
  'uzakydb-course': ['uzakydb', q => moodle('uzakydb').course(q.get('id'))], 'uzakydb-link': ['uzakydb', q => moodle('uzakydb').link(q.get('cm'))],
  piazza: ['piazza', piazza.classes], 'piazza-feed': ['piazza', q => piazza.feed(q.get('nid'))],
  'piazza-post': ['piazza', q => piazza.post(q.get('nid'), q.get('cid'))], 'piazza-resources': ['piazza', q => piazza.resources(q.get('nid'))],
  webmail: ['webmail', q => webmail.inbox(q.get('mbox') || 'INBOX', q.get('page'))],
  'webmail-message': ['webmail', q => webmail.message(q.get('uid'), q.get('mbox') || 'INBOX')],
  'webmail-starred': ['webmail', () => webmail.starred()],                       // Yıldızlılar (bütün klasörler)
};

const needLogin = new Set();  // oturumu kapalı olduğu bilinen siteler

// ---------- kilit ----------
const lockTokens = new Map();     // açık kilit oturumları: belirteç -> son kullanım (yalnızca bellekte; uygulama kapanınca biter)
let lockFails = 0, lockFailedAt = 0;
const lockWait = () => (lockFails < 5 ? 0 : Math.max(0, lockFailedAt + Math.min(15 * 60_000, 30_000 * 2 ** (lockFails - 5)) - Date.now()));
const tokenOf = req => (/(?:^|;\s*)os_kilit=([0-9a-f]{48})/.exec(req.cookie || '') || [])[1];
function unlocked(req) {
  if (!settings.get().lock) return true;
  const t = tokenOf(req), seen = t && lockTokens.get(t);
  const idle = (settings.get().lockIdle || 0) * 60_000;
  if (!seen || (idle && Date.now() - seen > idle) || Date.now() - seen > 12 * 3600_000) { if (t) lockTokens.delete(t); return false; }
  lockTokens.set(t, Date.now());
  return true;
}

// ---------- durum ----------
const STARTED = Date.now();
const lastPing = {};
function status() {
  const s = settings.get(), info = sessionInfo(), n = notify.schedule(), u = update.status(), now = Date.now();
  const jobs = [];
  for (const [site, x] of Object.entries(SITES)) {
    const every = x.ping.every;
    const on = s.keepAlive && info[site].cookies && !info[site].loggedOut;
    jobs.push({ id: 'ping-' + site, label: `${x.name} oturumunu açık tutma`, every, on, last: lastPing[site] ?? null, next: on ? (lastPing[site] ?? STARTED) + every * 60_000 : null });
  }
  for (const [k, v] of Object.entries(n)) jobs.push({ id: 'notify-' + k, label: v.label, every: v.every, on: v.on, last: v.last, next: v.on ? Math.max(now, (v.last ?? STARTED) + v.every * 60_000) : null });
  const gb = u.checkedAt ?? veri.durum().bakildi;
  jobs.push({ id: 'update', label: `${u.store ? '' : 'Yeni sürüm ve '}${u.store ? 'Ders' : 'ders'} programı denetimi (GitHub)`, every: 120, on: true, last: gb, next: (gb ?? STARTED) + (gb ? 120 : 1) * 60_000 });
  return { version: update.current, pid: process.pid, startedAt: STARTED, now, keepAlive: s.keepAlive, autoRelogin: s.autoRelogin,
    lock: !!s.lock, lockIdle: s.lockIdle, sessions: info, jobs, encrypted: true };
}
const memo = new Map();       // anahtar -> { t, data }
const inflight = new Map();   // anahtar -> Promise
const fileOf = key => path.join(CACHE_DIR, `v${CACHE_VER}-${encodeURIComponent(key)}.json`);

let onbellekSurum = 0;        // önbellekteki veri değişince artar (arama dizini yeniden kurulur)
async function cached(key) {
  if (memo.has(key)) return memo.get(key);
  const e = await vault.read(fileOf(key));              // okuldan alınan kişisel veri: diskte AES-256-GCM ile şifreli
  if (e) memo.set(key, e);
  return e;
}

// Bir uç taze veriyle yenilendiğinde başka uçların önbelleği de eskir: e-posta önizlemesi postayı okundu yapar,
// klasör listeleri (okunmamış sayıları) yeniden çekilmeli.
const AFTER = { 'webmail-message': () => invalidate('webmail?'), course: () => gecmisiIsle().catch(e => console.error('ders geçmişi', e.message)) };

function refresh(key, site, fn) {
  if (!inflight.has(key)) {
    inflight.set(key, fn().catch(e => { if (e instanceof LoginRequired) needLogin.add(site); throw e; }).then(async data => {
      needLogin.delete(site);
      if (site === 'ortam') etu.noteLevel(data);          // akademik takvimin sekmesi için öğrencinin düzeyi
      const e = { t: Date.now(), data };
      memo.set(key, e);
      onbellekSurum++;
      await vault.write(fileOf(key), e).catch(() => {});
      AFTER[key.split('?')[0]]?.();
      return e;
    }).finally(() => inflight.delete(key)));
  }
  return inflight.get(key);
}

// Ders planının müfredatı: seyrek değişir, Ortam oturumu ise kısa sürelidir. Kayıtlısı tazeyse ya da Ortam'a ulaşılamıyorsa o kullanılır.
async function planMufredat() {
  const hit = await cached('mufredat');
  if (hit?.data.terms.length && Date.now() - hit.t < staleAfter('mufredat')) return hit.data;
  try { return (await refresh('mufredat', 'ortam', ortam.mufredat)).data; }
  catch (e) { if (hit?.data.terms.length) return hit.data; throw e; }
}

// Planın öteki Ortam verileri (bu dönem notları, ikinci yabancı dil): aynı düzen, ama alınamazsa plan onlarsız da gelir
async function planOrtam(key, fn) {
  const hit = await cached(key);
  if (hit && Date.now() - hit.t < staleAfter(key)) return hit.data;
  try { return (await refresh(key, 'ortam', fn)).data; } catch { return hit?.data ?? null; }
}

// Ortam'da açılmış ders sayfalarındaki önceki dönemler Ders Bilgisi'nin kaydına işlenir (server/ders-gecmisi.mjs). Yalnızca önbellek okunur.
// Derslerim hiç açılmadıysa yalnızca Ortam'ın kendi ders listesi (courses) kullanılır.
const ortamDersleri = async () => {
  const l = (((await cached('derslerim').catch(() => null))?.data?.courses) ?? []).filter(c => c.ortamId);
  return l.length ? l : ((await cached('courses').catch(() => null))?.data?.courses ?? []).map(c => ({ code: c.code, name: c.name, ortamId: c.id }));
};
let gecmisIs = null;          // süren "forma doldur" işi: { biten, toplam } (ders sayısı)
async function gecmisiIsle() {
  const l = await ortamDersleri(), sayfalar = [];
  for (const c of l) { const e = await cached('course?id=' + c.ortamId).catch(() => null); if (e?.data) sayfalar.push({ kod: c.code, ad: c.name, id: c.ortamId, veri: e.data }); }
  // Derslerin dönemi: Not Görüntüleme'de bu derslerin çoğunun birlikte bulunduğu en yeni dönem; bulunamazsa hoca hiçbir döneme yazılmaz
  const kodlar = new Set(l.map(c => gecmis.dersKodu(c.code)));
  const t = (await cached('notlar').catch(() => null))?.data?.liste?.map(x => ({ donem: dersler.donemAnahtari(x.term), n: x.courses.filter(c => kodlar.has(gecmis.dersKodu(c.code))).length }))
    .filter(x => x.donem && x.n > kodlar.size / 2).sort((a, b) => dersler.donemSirasi(b.donem) - dersler.donemSirasi(a.donem))[0];
  await gecmis.isle(sayfalar, t?.donem ?? null);
  return gecmis.oku();
}

// Sınav takvimi + saklanan sınav yerleri (server/sinav-arsivi.mjs)
async function sinavlar() {
  const onceki = (await cached('exams').catch(() => null))?.data ?? null;
  const takvim = await sinavArsivi.ekle(await ortam.exams(), { onceki, sor: ortam.sinavTakvimi });
  return takvim.active?.kind === 'butunleme' ? sinavArsivi.gecenler(takvim, await planOrtam('notlar', notlar)) : takvim;
}

// Bir siteye girildi: "oturum kapalı" işareti kalkar, o site kapalıyken eksik kalan birleşik ekranlar bir sonraki açılışta yenilenir.
function signedIn(site) {
  needLogin.delete(site);
  for (const e of memo.values()) if (partial(e.data)) e.t = 0;
}

// Telefonu ya da bilgisayarı başka bir öğrenci kullanmaya başladı: öncekinin kayıtlı verileri, bildirimleri ve yeni kişinin henüz
// girmediği sitelerdeki oturumları silinir. Son giren kişi, diğer veriler gibi şifreli bir dosyada tutulur.
const OWNER_FILE = '.cache/owner.enc';
async function claimOwner(email, results = {}) {
  const before = (await vault.read(OWNER_FILE))?.email;
  if (before === email) return;
  await vault.write(OWNER_FILE, { email });
  if (!before) return;
  await Promise.all(Object.keys(SITES).filter(s => !results[s]?.ok).map(s => dropSession(s)));
  await invalidate('');
  await gecmis.sil();
  await sinavArsivi.sil();
  await notify.reset();
}

// Aramanın baktığı önbellek: daha önce açılmış ekranların kayıtlı verisi (bellek + disk). Okula istek atılmaz.
const aramaKaynagi = () => ({
  surum: onbellekSurum, hesap: credentials.get()?.email ?? null,
  async kayitlar() {
    const adlar = new Set(memo.keys()), bas = `v${CACHE_VER}-`;
    for (const f of await fs.readdir(CACHE_DIR).catch(() => [])) if (f.startsWith(bas) && f.endsWith('.json')) try { adlar.add(decodeURIComponent(f.slice(bas.length, -5))); } catch {}
    const out = [];
    for (const k of adlar) {
      if (!arama.ONBELLEK.includes(k.split('?')[0])) continue;
      const e = memo.get(k) ?? await vault.read(fileOf(k)).catch(() => null);
      if (e?.data) out.push([k, e.data]);
    }
    return out;
  },
});

// Önbellekten anahtarı prefix ile başlayan kayıtları siler (bellek + disk).
async function invalidate(prefix) {
  onbellekSurum++;
  for (const k of memo.keys()) if (k.startsWith(prefix)) memo.delete(k);
  const head = `v${CACHE_VER}-${encodeURIComponent(prefix)}`;
  for (const f of await fs.readdir(CACHE_DIR).catch(() => [])) if (f.startsWith(head)) await fs.rm(path.join(CACHE_DIR, f), { force: true });
}

async function readJson(req, max = 10_000) {
  const body = (await req.readBody(max)).toString('utf8');
  try { return JSON.parse(body || '{}'); } catch { throw new Error('Geçersiz istek'); }
}

// Webmail değişiklikleri (okulun sunucusuna yazılır). Gönderim, silme vb. yalnızca kullanıcının tıklamasıyla çağrılır.
const WEBMAIL_ACTIONS = {
  mark: b => webmail.mark(b.uids, b.flag, b.mbox),
  move: b => webmail.move(b.uids, b.mbox, b.target),
  delete: b => webmail.remove(b.uids, b.mbox),
  compose: b => webmail.compose(b),
  'save-draft': b => webmail.saveDraft(b),
  'latest-draft': () => webmail.latestDraft(),
  send: b => webmail.queueSend(b),                 // kuyruğa girer (ayardaki süre kadar geri alınabilir)
  queue: () => webmail.queueList(),
  unsend: b => webmail.unsend(String(b.qid || '')),
  'send-now': b => webmail.sendNow(String(b.qid || '')),
  'remove-attachment': b => webmail.removeAttachment(b.id, b.file),
  // Okunanları 12 saat sonra Çöp'e taşıma: durum, aç/kapa, e-posta bazında muafiyet, deneme (hiçbir şey taşımaz)
  'auto-status': () => webmail.autoStatus(),
  'auto-settings': b => webmail.setAuto(b),
  'auto-exempt': b => webmail.setExempt(b.uid, !!b.exempt),
  'auto-dryrun': () => webmail.runAuto({ dryRun: true }),
};
const CHANGES_MAIL = new Set(['mark', 'move', 'delete', 'save-draft', 'send', 'send-now', 'auto-settings', 'auto-exempt']);

// fast: siteye hiç istek atılmaz, durumu bilinmeyen oturum null döner (arayüz sonra tam durumu ister).
async function accountStatus(fast = false) {
  const sessions = Object.fromEntries(await Promise.all(Object.keys(SITES).map(async s => [s, knownAlive(s) ?? (fast ? null : await isAlive(s).catch(() => false))])));
  if (sessions.ortam && credentials.get()) settings.setSifreOk('ortam', true);        // Ortam'a pencereden, kayıtlı şifreyle girilir
  return { email: credentials.get()?.email ?? null, remembered: await credentials.remembered(), sessions, anaVar: !!credentials.get()?.password, custom: Object.keys(credentials.get()?.sites ?? {}), ...autologin.status() };
}

// Arşiv okulun sitesinde değil, Google Drive'dadır: ağ hatasının metni ona göre
const arsivHata = e => hataMetni(e).replace('Okulun sitesine ulaşılamadı (internet bağlantısı ya da okulun sitesi)', 'Google Drive\'a ulaşılamadı (internet bağlantını denetle)').replace('Okulun sitesi geç', 'Google Drive geç');

const cihaz = () => `${notify.brand()} ${update.current} · ${globalThis.Native ? 'Android' : process.platform === 'win32' ? 'Windows' : process.platform}`;
// Bu dönemin programındaki derslerin kodları, ders veri setindeki yazımlarıyla
let acilanMemo = null;
veri.degisince(() => { acilanMemo = null; onbellekSurum++; });
const acilanKodlar = () => (acilanMemo ??= new Set(program.get().courses.map(c => dersler.kod(c.c) ?? c.c)));

export const hooks = { shutdown: () => {} };

// Giriş penceresinde kullanıcı bilgilerini kendisi yazdıysa: kayıtlı bilgi yoksa bunlarla diğer bütün sitelere de girilir
// (Hesap'taki tek girişle aynı); başka şifre yazdıysa yalnızca o siteye özel şifre olarak saklanır. Öbür sitelerde yalnızca
// Ortam penceresine yazılan şifre denenir.
const fillOf = (c, site) => (c && credentials.passwordFor(c, site) ? { user: SITES[site].user === 'local' ? c.email.split('@')[0] : c.email, password: credentials.passwordFor(c, site) } : null);
// İlk girişte diğer siteler sürerken açılan Ortam penceresi: { email, at, sonuc }. Arayüzün ardından gelen /api/login isteği bunu bekler.
let erkenOrtam = null;
async function adoptTyped(site, r) {
  const typed = r?.typed;
  const email = String(typed?.user || '').trim().toLowerCase();
  if (!typed?.password || !/^[^@\s]+@etu\.edu\.tr$/i.test(email)) return;
  const saved = credentials.get();
  if (saved?.email === email) {
    autologin.engeliKaldir(site);
    if (credentials.passwordFor(saved, site) === typed.password) return;
    if (site === 'ortam' && !saved.password) {                  // Ortam şifresi ilk kez burada öğrenildi: öbür sitelerde de denenir
      const r = await autologin.loginAll({ ...saved, password: typed.password }, await credentials.remembered(), null, []).catch(() => null);
      for (const [s, x] of Object.entries(r?.results ?? {})) if (x.ok) signedIn(s);
      if (credentials.passwordFor(credentials.get(), 'ortam') === typed.password) return;
    }
    return credentials.save({ ...saved, sites: { ...saved.sites, [site]: typed.password } }, await credentials.remembered());
  }
  if (site !== 'ortam') return;
  const all = await autologin.loginAll({ email, password: typed.password, sites: {} }, true).catch(() => null);
  if (all?.saved) await claimOwner(email, { ...all.results, [site]: { ok: true } });
  for (const [s, x] of Object.entries(all?.results ?? {})) if (x.ok) signedIn(s);
}     // "Uygulamayı kapat": Windows'ta süreci bitirir

// req: { method, url: URL, cookie, readBody(enFazla) -> Buffer }. Dönen değer: { code, body, type, headers }.
export async function handleApi(req) {
  const url = req.url;
  const send = (code, body, type = 'application/json; charset=utf-8', headers = {}) => ({ code, body, type, headers });
  const name = url.pathname.slice(5);
  // ---------- Giriş PIN'i ----------
  // PIN açıksa kilit açılmadan hiçbir veri ucu yanıt vermez (423); arayüz kilit ekranını gösterir.
  if (name === 'lock' && req.method === 'GET') return send(200, { enabled: !!settings.get().lock, unlocked: unlocked(req), idle: settings.get().lockIdle });
  if (name === 'lock/unlock' && req.method === 'POST') {
    const wait = lockWait();
    if (wait) return send(429, { error: `Çok fazla yanlış deneme. ${Math.ceil(wait / 1000)} saniye sonra tekrar dene.` });
    const b = await readJson(req).catch(() => ({}));
    if (!settings.get().lock || settings.checkPin(b.pin)) {
      lockFails = 0;
      const t = crypto.randomBytes(24).toString('hex');
      lockTokens.set(t, Date.now());
      return send(200, { ok: true }, undefined, { 'Set-Cookie': `os_kilit=${t}; HttpOnly; SameSite=Strict; Path=/` });
    }
    lockFails++; lockFailedAt = Date.now();
    return send(403, { error: 'PIN yanlış' });
  }
  if (settings.get().lock && !unlocked(req)) return send(423, { locked: true, error: 'Uygulama kilitli' });
  if (name === 'lock/lock' && req.method === 'POST') { lockTokens.delete(tokenOf(req)); return send(200, { ok: true }); }
  if (name === 'lock/set' && req.method === 'POST') {
    const b = await readJson(req).catch(() => ({}));
    if (!settings.pinValid(b.pin)) return send(400, { error: 'PIN 4–8 rakam olmalı' });
    // PIN değiştirilirken şimdiki PIN de istenir (yanlış denemeler kilit ekranıyla aynı frene sayılır)
    if (settings.get().lock) {
      const wait = lockWait();
      if (wait) return send(429, { error: `Çok fazla yanlış deneme. ${Math.ceil(wait / 1000)} saniye sonra tekrar dene.` });
      if (!settings.checkPin(b.old)) { lockFails++; lockFailedAt = Date.now(); return send(403, { error: 'Şimdiki PIN yanlış' }); }
      lockFails = 0;
    }
    settings.setPin(b.pin);
    lockTokens.clear();
    const t = crypto.randomBytes(24).toString('hex');
    lockTokens.set(t, Date.now());
    return send(200, { ok: true }, undefined, { 'Set-Cookie': `os_kilit=${t}; HttpOnly; SameSite=Strict; Path=/` });
  }
  if (name === 'lock/clear' && req.method === 'POST') {
    const b = await readJson(req).catch(() => ({}));
    if (!settings.checkPin(b.pin)) return send(403, { error: 'PIN yanlış' });
    settings.clearPin();
    return send(200, { ok: true });
  }

  // ---------- Uygulama durumu ve güvenlik ayarları ----------
  if (name === 'status' && req.method === 'GET') return send(200, status());
  // Öğrencinin düzeyi (akademik takvim sekmesi); bilinmiyorsa önbellekteki Ortam sayfalarına bakılır, okula istek atılmaz
  if (name === 'duzey' && req.method === 'GET') {
    if (!etu.studentLevel()) for (const k of ['bilgilerim', 'notlar', 'mufredat', 'odeme']) { const e = await cached(k).catch(() => null); if (e?.data) etu.noteLevel(e.data); if (etu.studentLevel()) break; }
    return send(200, { level: etu.studentLevel() ?? 'lisans' });
  }
  // Kullanım koşullarının onayı: yalnızca bu cihazda (ayar dosyasında) tutulur, hiçbir yere gönderilmez.
  if (name === 'agreement' && req.method === 'GET') return send(200, { accepted: settings.get().agreement ?? null });
  if (name === 'agreement' && req.method === 'POST') {
    const b = await readJson(req).catch(() => ({}));
    const ver = Number(b.ver);
    if (!Number.isInteger(ver) || ver < 1) return send(400, { error: 'Geçersiz sürüm' });
    const accepted = { ver, at: Date.now(), hash: /^[0-9a-f]{64}$/.test(b.hash) ? b.hash : null, app: update.current };
    settings.set({ agreement: accepted });
    return send(200, { accepted });
  }
  if (name === 'shutdown' && req.method === 'POST') {
    setTimeout(hooks.shutdown, 300);
    return send(200, { ok: true });
  }
  if (name === 'security' && req.method === 'POST') {
    const b = await readJson(req).catch(() => ({}));
    const patch = {};
    for (const k of ['keepAlive']) if (typeof b[k] === 'boolean') patch[k] = b[k];
    if ([0, 5, 15, 30, 60].includes(b.lockIdle)) patch.lockIdle = b.lockIdle;
    settings.set(patch);
    return send(200, status());
  }
  if (name === 'logout' && req.method === 'POST') {
    const b = await readJson(req).catch(() => ({}));
    const sites = b.site === 'all' ? Object.keys(SITES) : SITES[b.site] ? [b.site] : [];
    if (!sites.length) return send(400, { error: 'Bilinmeyen site' });
    const results = await Promise.all(sites.map(s => logout(s).catch(e => ({ site: s, error: e.message }))));
    for (const s of sites) needLogin.add(s);
    for (const [n, [site]] of Object.entries(routes)) if (sites.includes(site)) await invalidate(n);   // o sitenin önbelleğe alınmış verisi silinir
    return send(200, { results, status: status() });
  }

  // UBS formları: düğme/seçim, sayfanın kendi geri gönderimiyle okulun sistemine iletilir (yalnızca kullanıcının tıklamasıyla).
  // Ortam: başvuru formu gönderimi (iki tıklamalı onaydan sonra)
  if (name === 'ortam/basvuru' && req.method === 'POST') {
    try {
      const b = await readJson(req, 100_000);
      const r = await ortam.applySubmit(b.path, b.fields || {});
      await invalidate('ortam-basvuru');
      return send(200, r);
    } catch (e) {
      if (e instanceof LoginRequired) { needLogin.add('ortam'); return send(401, { error: e.message, site: 'ortam', siteName: 'Ortam' }); }
      console.error(name, e.message);
      return send(502, { error: hataMetni(e).split('\n')[0] });
    }
  }

  if (name === 'ubs/postback' && req.method === 'POST') {
    try {
      const b = await readJson(req, 200_000);
      const r = await ubs.postback(b.path, { target: b.target, argument: b.argument, submit: b.submit, fields: b.fields || {} });
      await invalidate('ubs-page');
      needLogin.delete('ubs');
      return send(200, r);
    } catch (e) {
      if (e instanceof LoginRequired) { needLogin.add('ubs'); return send(401, { error: e.message, site: 'ubs', siteName: 'UBS' }); }
      console.error('ubs/postback', e.message);
      return send(502, { error: hataMetni(e) });
    }
  }

  if (name.startsWith('webmail/') && req.method === 'POST') {
    const act = name.slice(8);
    try {
      let r;
      if (act === 'upload') {
        r = await webmail.upload(url.searchParams.get('id'), (url.searchParams.get('name') || 'dosya').slice(0, 200), await req.readBody(45 * 2 ** 20));
      } else {
        if (!WEBMAIL_ACTIONS[act]) return send(404, { error: 'Bilinmeyen işlem' });
        r = await WEBMAIL_ACTIONS[act](await readJson(req, 4_000_000));
      }
      if (CHANGES_MAIL.has(act)) await invalidate('webmail');
      needLogin.delete('webmail');
      return send(200, r);
    } catch (e) {
      if (e instanceof LoginRequired) { needLogin.add('webmail'); return send(401, { error: e.message, site: 'webmail', siteName: 'Webmail' }); }
      console.error('webmail/' + act, e.message);
      return send(502, { error: hataMetni(e) });
    }
  }

  // Piazza'ya yazma: gönderi, tartışma, yanıt, öğrenci yanıtı, beğeni (yalnızca kullanıcının tıklamasıyla, bir kez)
  if (name.startsWith('piazza-yaz/') && req.method === 'POST') {
    const act = name.slice(11);
    if (!Object.hasOwn(piazza.YAZ, act)) return send(404, { error: 'Bilinmeyen işlem' });
    let nid = null;
    // Yazmadan önce başlamış bir okuma eski hâli önbelleğe koymasın: önce onlar biter, sonra kayıt silinir
    const tazele = async () => {
      const on = [`piazza-feed?nid=${nid}`, `piazza-post?nid=${nid}`];
      await Promise.allSettled([...inflight].filter(([k]) => on.some(o => k.startsWith(o))).map(([, p]) => p));
      for (const o of on) await invalidate(o);
    };
    try {
      const b = await readJson(req, 200_000);
      if (/^[a-z0-9]+$/.test(b.nid || '')) nid = b.nid;
      const r = await piazza.YAZ[act](b);
      if (nid) await tazele();
      needLogin.delete('piazza');
      return send(200, r);
    } catch (e) {
      if (e instanceof LoginRequired) { needLogin.add('piazza'); return send(401, { error: 'Piazza oturumu kapalı, gönderilmedi. Giriş yapıp yeniden gönder.', site: 'piazza', siteName: 'Piazza' }); }
      if (e.belirsiz && nid) await tazele();
      console.error(name, e.message);
      return send(502, { error: hataMetni(e), belirsiz: !!e.belirsiz });
    }
  }

  // Piazza kaynaklarının bir bölümünü İndirilenler'de bir klasöre yazar (yalnızca Windows; ayikla: zipler açılır)
  if (name === 'piazza-klasor' && req.method === 'POST') {
    try {
      const b = await readJson(req);
      return send(200, await toplu.folder({ nid: String(b.nid || ''), s: b.s, ayikla: !!b.ayikla }));
    } catch (e) {
      if (e instanceof LoginRequired) return send(401, { error: e.message, site: 'piazza', siteName: 'Piazza' });
      console.error('piazza-klasor', e.message);
      return send(502, { error: hataMetni(e) });
    }
  }

  // Ders Arşivi (tobbetu.org/arsiv, herkese açık Google Drive klasörü; giriş gerekmez) ve uygulama içi arama
  if (name === 'arsiv' && req.method === 'GET') {
    try {
      // canli=1: klasör önce Drive'dan tazelenir (arayüz ekranı çizdikten sonra ister)
      const id = url.searchParams.get('id') || '';
      if (url.searchParams.get('canli') === '1') await arsiv.canli(id);
      const d = arsiv.sayfa(id);
      // İlk sayfada "Derslerin": yalnızca kayıtlı ders listesinden (okula istek atılmaz)
      if (d.kok && credentials.get()) {
        const hepsi = arsiv.dersler(), l = (await cached('derslerim').catch(() => null))?.data?.courses ?? [];
        d.benim = l.filter(c => hepsi[c.key]).map(c => ({ kod: c.code.replace(/\.\d+$/, ''), ad: c.name, id: hepsi[c.key].id, dosya: hepsi[c.key].dosya }));
      }
      // Ders klasöründe Ders Bilgisi düğmesi: yalnızca veri setinde olan kodlar
      if (d.agac) d.bilgi = [...new Set(arsiv.kodlar(d.yol.at(-1).ad).map(k => dersler.kod(k)).filter(Boolean))];
      return send(200, d);
    } catch (e) { return send(502, { error: 'Arşiv açılamadı: ' + arsivHata(e) }); }
  }
  if (name === 'arsiv-ders' && req.method === 'GET') return send(200, arsiv.dersler()[url.searchParams.get('kod')] ?? {});
  if (name === 'arsiv-ara' && req.method === 'GET') return send(200, { sonuc: arama.arsivAra(url.searchParams.get('q') || '', url.searchParams.get('id')) });
  if (name === 'arsiv-durum' && req.method === 'GET') return send(200, arsiv.is);
  if (name === 'arsiv-durdur' && req.method === 'POST') return send(200, arsiv.durdur());
  if (name === 'arsiv-klasor' && req.method === 'POST') {
    try { const b = await readJson(req); return send(200, await arsiv.indir({ id: String(b.id || ''), dosya: !!b.dosya, ad: b.ad, ayikla: !!b.ayikla, klasor: true })); }
    catch (e) { return send(502, { error: arsivHata(e), drive: e.drive }); }
  }
  // Ders planında seçmeli ararken bölümün listesinde olmayan dersler (veri setinden, istek yok)
  if (name === 'plan-ara' && req.method === 'GET') return send(200, dersler.planAra(url.searchParams.get('q')));
  if (name === 'ara' && req.method === 'GET') return send(200, await arama.ara(url.searchParams.get('q'), aramaKaynagi()));

  // Ders Bilgisi: uygulamayla gelen veri (server/dersler.mjs) ve kullanıcının Ortam'da açtığı derslerin geçmişi; okula istek atılmaz
  if (name === 'ders' && req.method === 'GET') {
    const q = url.searchParams.get('kod') || '', k = gecmis.dersKodu(q);
    const d = gecmis.birlestir(dersler.ders(k), k, credentials.get() ? await gecmisiIsle() : {});
    if (!d) return send(404, { error: 'Bu kodla ders bulunamadı' });
    const p = program.get(), ana = /L$/.test(d.kod) ? dersler.kod(d.kod.slice(0, -1)) : null;
    return send(200, { ...d, arsiv: arsiv.dersler()[courses.courseKey(d.kod)] ?? null, program: { donem: p.term, acik: acilanKodlar().has(d.kod) }, ...(ana ? { ana } : {}) });
  }
  // acilmayan=1: yalnızca bu dönemin programında olmayanlar ve sıradaki beklenen dönemleri (Açılan Dersler)
  if (name === 'ders-ara' && req.method === 'GET') {
    const q = url.searchParams.get('q') || '', acik = acilanKodlar();
    if (url.searchParams.get('acilmayan') === '1') {
      const l = dersler.ara(q, 500).filter(x => !acik.has(x.kod)), mevsim = dersler.donemAnahtari(program.get().term)?.[4] ?? 'G';
      return send(200, { toplam: l.length, sonuc: l.slice(0, 8).map(x => ({ ...x, beklenen: dersler.beklenen(x.kod, mevsim) })) });
    }
    const benim = !q && credentials.get() ? (await ortamDersleri()).map(c => ({ kod: gecmis.dersKodu(c.code), ad: c.name })) : [];
    return send(200, { sonuc: dersler.ara(q).map(x => ({ ...x, acik: acik.has(x.kod) })), benim });
  }
  // Gönderme formunu kullanıcının derslerinin geçmişiyle doldurur: okunmamış ders sayfaları yalnızca bu düğmeyle, en çok dördü aynı anda istenir.
  // GET: iş sürerken kaç dersin okunduğu ve o ana kadar gelen satırlar (harfler belli olmadan satır verilmez)
  if (name === 'ders-gecmisim' && req.method === 'GET') {
    const n = (await cached('notlar').catch(() => null))?.data;
    return send(200, { ...(gecmisIs ?? { biten: 0, toplam: 0 }), satirlar: gecmisIs && n ? gecmis.satirlar(await gecmisiIsle(), gecmis.harflerim(n)) : [] });
  }
  if (name === 'ders-gecmisim' && req.method === 'POST') {
    const is = gecmisIs = { biten: 0, toplam: 0 };
    try {
      if (!(((await cached('derslerim'))?.data?.courses) ?? []).some(c => c.ortamId)) {
        const e = await cached('courses');
        if (!e || Date.now() - e.t > staleAfter('courses')) await refresh('courses', 'ortam', ortam.courses);
      }
      const l = await ortamDersleri(), kayit = await gecmisiIsle(), eksik = [];
      for (const c of l) if (!gecmis.okundu(kayit, c.code, c.ortamId) && !(await cached('course?id=' + c.ortamId))) eksik.push(c);
      Object.assign(is, { biten: l.length - eksik.length, toplam: l.length });
      let hata = null, n = null;
      const isler = [async () => { n = await planOrtam('notlar', notlar); },               // aldığı harfler (yalnızca forma)
        ...eksik.map(c => async () => { await refresh('course?id=' + c.ortamId, 'ortam', () => ortam.course(c.ortamId)); is.biten++; })];
      // İlk hatadan sonra yeni sayfa istenmez
      await Promise.all(Array.from({ length: 4 }, async () => { while (isler.length && !hata) await isler.shift()().catch(e => { hata ??= e; }); }));
      const satirlar = gecmis.satirlar(await gecmisiIsle(), gecmis.harflerim(n));
      if (hata && !satirlar.length) throw hata;
      return send(200, { satirlar, ...(hata ? { eksik: hataMetni(hata) } : {}) });
    } catch (e) {
      if (e instanceof LoginRequired) return send(401, { error: e.message, site: 'ortam', siteName: 'Ortam' });
      return send(502, { error: hataMetni(e) });
    } finally { if (gecmisIs === is) gecmisIs = null; }
  }
  // Ders bilgisi gönderme: onizle ise yalnızca gidecek metin döner; gönderim aynı metni okul postasından yollar
  if (name === 'ders-katki' && req.method === 'POST') {
    let m;
    const b = await readJson(req, 200_000).catch(() => ({}));
    try { m = katki.hazirla(b.satirlar, cihaz()); } catch (e) { return send(400, { error: e.message }); }
    if (b.onizle !== false) return send(200, { metin: m.metin, konu: m.konu });
    try {
      const r = await webmail.dersBilgisi({ ...m, eposta: credentials.get()?.email, brand: notify.brand() });
      await invalidate('webmail');
      return send(200, r);
    } catch (e) {
      if (e instanceof LoginRequired) { needLogin.add('webmail'); return send(401, { error: e.message, site: 'webmail', siteName: 'Webmail' }); }
      console.error('ders-katki', e.message);
      return send(502, { error: hataMetni(e) });
    }
  }

  // Geri bildirim: kullanıcının okul postasından geliştiriciye (yalnızca "Gönder"e basınca)
  if (name === 'feedback' && req.method === 'POST') {
    try {
      const b = await readJson(req, 40_000);
      const info = b.info ? cihaz() : '';
      const r = await webmail.feedback({ text: b.text, info, eposta: credentials.get()?.email, brand: notify.brand() });
      await invalidate('webmail');
      return send(200, r);
    } catch (e) {
      if (e instanceof LoginRequired) { needLogin.add('webmail'); return send(401, { error: e.message, site: 'webmail', siteName: 'Webmail' }); }
      console.error('feedback', e.message);
      return send(502, { error: hataMetni(e) });
    }
  }

  // Tek giriş: e-posta + şifre bir kez girilir, doğrudan girilebilen sitelere paralel giriş yapılır.
  if (name === 'account' && req.method === 'GET') return send(200, await accountStatus(url.searchParams.get('fast') === '1'));

  // Bildirimler (Piazza/Uzak'taki yenilikler): liste, okundu işaretleme, ayarlar, deneme
  // Güncelleme: denetim (GET) ve yalnızca kullanıcının onayıyla kurulum (POST). Kurulumdan sonra başlatıcı yeni sürümü açar.
  if (name === 'update' && req.method === 'GET') {
    const zorla = url.searchParams.get('force') === '1';
    const [u, v] = await Promise.all([update.check(zorla).catch(e => ({ ...update.status(), error: 'Güncelleme denetlenemedi: ' + hataMetni(e) })), veri.denetle(zorla).catch(() => veri.durum())]);
    return send(200, { ...u, veri: v });
  }
  // Yalnızca ders verisi (dönem programı ve ders bilgisi): uygulama yenilenmeden, kullanıcının onayıyla
  if (name === 'update/veri' && req.method === 'POST') {
    try { return send(200, await veri.uygula()); } catch (e) { return send(502, { error: hataMetni(e) }); }
  }
  if (name === 'update/apply' && req.method === 'POST') {
    try {
      const r = await update.apply();
      setTimeout(update.restart, 800);
      return send(200, r);
    } catch (e) { return send(500, { error: e.message }); }
  }
  // Mevzuat (herkese açık kaynaklar, giriş gerekmez): modül belgeleri kendi önbelleğinde tutar (.cache/mevzuat)
  // Dönem ders programı: uygulamayla gelen veri dosyası (Açılan Dersler ve haftalık plan)
  if (name === 'program' && req.method === 'GET') return send(200, program.get());
  // Kütüphane ve müzik stüdyosu rezervasyonu: boş saatler her açılışta okulun sitesinden alınır, gönderim yalnızca kullanıcının tıklamasıyla
  if (name === 'rezervasyon' && req.method === 'GET') {
    try { return send(200, await rez.grid(url.searchParams.get('kind'), url.searchParams.get('date'))); }
    catch (e) { return send(502, { error: hataMetni(e) }); }
  }
  if ((name === 'rezervasyon/check' || name === 'rezervasyon/confirm') && req.method === 'POST') {
    try { return send(200, name.endsWith('check') ? await rez.check(await readJson(req)) : await rez.confirm()); }
    catch (e) { return send(400, { error: e.message }); }
  }
  const MEVZUAT = { mevzuat: () => mevzuat.listing(), 'mevzuat-doc': q => mevzuat.doc(q.get('id')), 'mevzuat-ara': q => mevzuat.search(q.get('q') || ''),
    'mevzuat-yanitlar': () => mevzuat.answers(), 'mevzuat-duyurular': () => mevzuat.news(), 'mevzuat-duyuru': q => mevzuat.newsItem(q.get('path')) };
  if (MEVZUAT[name] && req.method === 'GET') {
    try { return send(200, await MEVZUAT[name](url.searchParams)); }
    catch (e) { console.error(name, e.message); return send(502, { error: 'Mevzuat alınamadı: ' + hataMetni(e) }); }
  }
  if (name === 'notifications' && req.method === 'GET') return send(200, await notify.list());
  if (name.startsWith('notifications/') && req.method === 'POST') {
    try {
      const b = await readJson(req);
      const act = name.slice(14);
      if (act === 'read') return send(200, await notify.markRead(typeof b.course === 'string' ? b.course : null));
      if (act === 'settings') return send(200, await notify.setSettings(b));
      if (act === 'test') return send(200, notify.testToast());
      if (act === 'check') return send(200, await notify.checkNow());
      return send(404, { error: 'Bilinmeyen işlem' });
    } catch (e) { return send(500, { error: e.message }); }
  }
  if (name === 'account/login' && req.method === 'POST') {
    try {
      const { email, password, sites = {}, remember, ortam } = await readJson(req);
      const mail = String(email || '').trim().toLowerCase();
      // Şifre boş bırakılırsa (aynı e-posta için) kayıtlı şifre kullanılır; siteye özel şifreler yalnızca girilenlerle güncellenir.
      const saved = credentials.get()?.email === mail ? credentials.get() : null;
      const main = password || saved?.password;
      if (!/^[^@\s]+@etu\.edu\.tr$/i.test(mail) || !(main || saved)) return send(400, { error: 'E-posta (isim@etu.edu.tr) ve şifre gerekli' });
      const merged = { ...(saved?.sites ?? {}) }, yazilan = [];
      for (const [k, v] of Object.entries(sites || {})) if (SITES[k] && typeof v === 'string' && v) { merged[k] = v; yazilan.push(k); }
      const creds = { email: mail, password: main || '', sites: merged };
      // Cihazda başka öğrencinin verisi varsa önce o temizlenir (claimOwner pencerenin çerezlerini de siler): pencere erken açılmaz
      const sahip = (await vault.read(OWNER_FILE).catch(() => null))?.email;
      erkenOrtam = null;
      const ilk = ortam === true && (!sahip || sahip === mail) ? () => {
        const sonuc = login('ortam', fillOf(creds, 'ortam'));
        sonuc.catch(() => {});
        erkenOrtam = { email: mail, at: Date.now(), sonuc };
      } : null;
      const r = await autologin.loginAll(creds, remember !== false, ilk, yazilan);
      if (r.saved) await claimOwner(mail, r.results);
      if (r.ortam && ortam === true && !erkenOrtam) ortamHazirla('ortam');
      for (const [site, x] of Object.entries(r.results)) if (x.ok) signedIn(site);
      if (r.results.webmail?.ok) notify.flushMail();          // girişten önce gönderilemeyen bildirim e-postaları
      return send(200, r);
    } catch (e) { return send(500, { error: e.message }); }
  }
  // Ortam giriş sayfası arka planda hazırlanır (giriş formu ya da "Giriş yap" düğmesi göründüğünde)
  if (name === 'hazirla' && req.method === 'POST') { ortamHazirla('ortam'); return send(200, { ok: true }); }
  if (name === 'account/forget' && req.method === 'POST') { await credentials.forget(); settings.set({ sifreOk: [], sifreRed: [] }); return send(200, { ok: true }); }

  // Tek site girişi: kayıtlı bilgiyle doğrudan girilebiliyorsa pencere açılmaz; yoksa giriş penceresi açılır.
  if (name === 'login') {
    const site = url.searchParams.get('site') || 'ortam';
    if (req.method !== 'POST') return send(405, { error: 'POST gerekli' });
    if (!SITES[site]) return send(404, { error: 'Bilinmeyen site' });
    if (autologin.supports(site) && !credentials.get())
      return send(409, { error: 'Önce Hesap ekranından e-posta ve şifrenizi girin.', account: true });
    // Pencereyle girişte kayıtlı bilgiler forma doldurulur (Ortam; UBS doğrulama kodu isterse)
    const c = credentials.get();
    const fill = fillOf(c, site);
    const erken = site === 'ortam' && erkenOrtam?.email === c?.email && Date.now() - erkenOrtam.at < 10 * 60_000 ? erkenOrtam.sonuc : null;
    if (site === 'ortam') erkenOrtam = null;
    try {
      if (autologin.supports(site)) {
        // Reddedilmiş kayıtlı şifre yeniden gönderilmez: kullanıcı yenisini yazar
        const r = autologin.engelli(site, c) ? { ok: false, rejected: true } : await autologin.loginSite(site, c);
        // Site doğrulama kodu isterse kod çözülmez: okulun giriş sayfası pencerede açılır, bilgiler doldurulur, kodu kullanıcı girer.
        if (r.captcha) await adoptTyped(site, await login(site, fill));
        else if (!r.ok) return send(r.rejected ? 403 : 502, { error: r.rejected ? 'Şifre kabul edilmedi. Hesap sayfasından bilgilerinizi güncelleyin.' : r.error, rejected: !!r.rejected });
      } else await adoptTyped(site, await (erken ?? login(site, fill)));
      signedIn(site);
      return send(200, { ok: true });
    } catch (e) { return send(500, { error: 'Giriş tamamlanmadı: ' + e.message.split('\n')[0] }); }
  }
  // Okul sitesinin bir sayfasını (ör. Ortam'daki anket) uygulamanın oturumuyla görünür pencerede açar; kullanıcı pencereyi
  // kapatınca yanıt döner ve o sayfaya bağlı önbellek silinir (anket doldurulduysa uyarı kalkar).
  if (name === 'open-page' && req.method === 'POST') {
    const site = url.searchParams.get('site') || 'ortam';
    const p = url.searchParams.get('path') || '/';
    if (!SITES[site] || !p.startsWith('/') || p.startsWith('//')) return send(400, { error: 'Geçersiz sayfa' });
    const c = credentials.get();
    const fill = fillOf(c, site);
    try { await openPage(site, p, fill); }
    catch (e) { return send(500, { error: 'Pencere açılamadı: ' + e.message.split('\n')[0] }); }
    if (site === 'ortam') { await invalidate('ortam-duyuru'); await invalidate('notlar'); }
    return send(200, { ok: true });
  }
  // Dosyalar (PDF, e-posta ekleri): önbelleğe alınmaz, her istekte okulun sunucusundan çekilir.
  if (name.startsWith('file/')) {
    const fn = files[name.slice(5)];
    if (!fn) return send(404, { error: 'Bilinmeyen dosya türü' });
    if (name === 'file/moodle' && SITES[url.searchParams.get('site')]?.onDemand) want(url.searchParams.get('site'));   // kullanıcı dosyayı açtı
    try {
      const f = await fn(url.searchParams);
      const inline = INLINE_TYPES.test(f.type) && !url.searchParams.has('download');
      return send(200, f.body, INLINE_TYPES.test(f.type) ? f.type : 'application/octet-stream', {
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
        'X-File-Name': encodeURIComponent(f.name), 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox' });
    } catch (e) {
      if (e instanceof LoginRequired) return send(401, { error: e.message, site: e.site, siteName: SITES[e.site].name });
      console.error(name, e.message);
      return send(502, { error: name.startsWith('file/arsiv') ? arsivHata(e) : hataMetni(e), drive: e.drive });
    }
  }
  if (name === 'raw') {            // geliştirme aracı: bir sitenin sayfasını oturumla ham HTML olarak verir
    const site = url.searchParams.get('site');
    if (!SITES[site]) return send(404, { error: 'Bilinmeyen site' });
    try { return send(200, await getPage(site, url.searchParams.get('path') || SITES[site].home), 'text/html; charset=utf-8'); }
    catch (e) { return send(e instanceof LoginRequired ? 401 : 502, { error: hataMetni(e) }); }
  }
  const [site, fn] = routes[name] ?? [];
  if (!fn) return send(404, { error: 'Bilinmeyen uç nokta' });
  const key = name + url.search;
  const run = () => fn(url.searchParams);
  // Yalnızca kullanılınca girilen site (UZAKYDB): ekranının istekleri gerekirse kayıtlı bilgiyle girer; Ana Sayfa'daki ek içerik kartı girmez
  if (SITES[site]?.onDemand && name !== `${site}-ek`) want(site);
  try {
    const hit = await cached(key);
    if (hit) {
      const stale = Date.now() - hit.t > (partial(hit.data) ? Math.min(PARTIAL_AFTER, staleAfter(name)) : staleAfter(name));
      if (stale) refresh(key, site, run).catch(e => console.error(key, e.message));
      return send(200, hit.data, undefined, { 'X-Cached-At': String(hit.t),
        ...(stale ? { 'X-Refreshing': '1' } : {}), ...(needLogin.has(site) ? { 'X-Login-Required': site } : {}) });
    }
    return send(200, (await refresh(key, site, run)).data);
  } catch (e) {
    if (e instanceof LoginRequired) return send(401, { error: e.message, site: e.site, siteName: SITES[e.site].name });
    console.error(key, e);
    return send(502, { error: 'Okul sunucusundan veri alınamadı: ' + hataMetni(e) });
  }
}

// Oturumları canlı tut: her site kendi aralığıyla (SITES[site].ping.every dakika). Düşen oturum,
// kayıtlı bilgi varsa arka planda yeniden açılır.
// Ayar kapalıysa (Güvenlik ve Oturumlar) hiç sorulmaz; kendiliğinden yeniden giriş de ayara bağlıdır.
const ping = site => keepAlive(site)
  .then(async alive => {
    if (alive === 'off') return;
    lastPing[site] = Date.now();
    if (alive) return needLogin.delete(site);
    // Yalnızca kullanılınca girilen site (UZAKYDB) arka planda yeniden girilmez: ekranı açılınca girilir
    if (alive === false && !(settings.get().autoRelogin && !SITES[site].onDemand && await autologin.relogin(site))) needLogin.add(site);
    else if (alive === false) signedIn(site);
  })
  .catch(() => {});

// Sunucu açılınca (Windows) ya da uygulama açılınca (Android) çalışan arka plan işleri. Dosya ve kimlik hazırlığı ayrı tutulur:
// Android'in arka plan kontrolü yalnızca prepare() + notify.runDue() yapar.
export async function prepare() {
  for (const f of await fs.readdir(CACHE_DIR).catch(() => []))          // eski sürümün önbellek kayıtları
    if (f.endsWith('.json') && !f.startsWith(`v${CACHE_VER}-`)) await fs.rm(path.join(CACHE_DIR, f), { force: true });
  if (await credentials.load() && !(await vault.read(OWNER_FILE))) await vault.write(OWNER_FILE, { email: credentials.get().email });
}
// UZAKYDB'ye her girişte Yabancı Diller "New sign in to your … account" e-postası gönderir: girişten sonra gelen kutusu
// birkaç kez kontrol edilir ve e-posta gelir gelmez Çöp'e taşınır (Webmail > anında silme açıksa).
autologin.setAfterLogin(site => { if (SITES[site].onDemand) webmail.sweepInstantSoon(); });
export async function startBackground() {
  await prepare();
  notify.start();                  // Piazza/Uzak yenilik kontrolü (ilk turda yalnızca mevcut durum kaydedilir)
  webmail.startAuto();             // okunan e-postaları 12 saat sonra Çöp'e taşıma (ayar kapalıyken hiçbir şey yapmaz)
  // Yeni sürüm denetimi: açılıştan 1 dk sonra ve 2 saatte bir; yeni sürüm ilk görüldüğünde bir kez bildirim.
  const checkUpdate = async () => {
    const [u, v] = await Promise.all([update.check().catch(() => null), veri.denetle().catch(() => null)]);
    if (u?.newer || v?.acil) await notify.announceUpdate(u?.newer ? u.latest : null, v?.acil ? v : null).catch(() => {});
  };
  setTimeout(checkUpdate, 60_000);
  repeat(checkUpdate, 2 * 3600_000);
  for (const [site, s] of Object.entries(SITES)) { repeat(() => ping(site), s.ping.every * 60_000); ping(site); }
}
