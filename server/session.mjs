// Okul sitelerinin oturumları: her site için ayrı çerez kutusu, sessiz oturum alma (kayıtlı Chrome profili),
// kullanıcının kendisinin giriş yaptığı pencere ve oturumu canlı tutma. Kayıtlı bilgiyle doğrudan giriş
// autologin.mjs'dedir; burası ona yalnızca çerez kutusu/istek araçlarını ve "yeniden giriş" kancasını sunar.
import fs from 'node:fs';
import * as browser from './browser.mjs';
import * as vault from './vault.mjs';
import * as settings from './settings.mjs';
import { guardedFetch } from './istemci.mjs';   // kimlik (User-Agent) ve hata freni

const TTL = 10_000;                       // aynı sayfayı bu süre içinde tekrar çekme
const JARS_FILE = '.cache/jars.enc';      // çerez kutuları: AES-256-GCM ile şifreli (vault.mjs)

// home: oturum açıkken açılan sayfa (giriş penceresi de buradan başlar; oturum yoksa site girişe yönlendirir).
// loginRedirect: girişe yönlendiren adres; loginPage: giriş formunu (ya da JSON/AJAX'ta "oturum yok" yanıtını) tanıtan metin;
// passwordField: formdaki şifre alanı; ping: canlı tutma isteği ve aralığı (dakika), sitenin oturum süresine göre;
// user: kullanıcı adı biçimi ('email' = isim@etu.edu.tr, 'local' = isim).
export const SITES = {
  // userField/submit: giriş penceresinde kayıtlı bilgilerin otomatik doldurulması için (bkz. login()).
  ortam: { name: 'Ortam', base: 'https://ortam.etu.edu.tr', home: '/bilgilerim', ping: { method: 'HEAD', path: '/bilgilerim', every: 10 }, // oturum ~15 dk
    loginRedirect: /giris-yap/, loginPage: /<title>Giriş Yap/, passwordField: 'input[name="password"]', user: 'email',
    userField: '#login_form input[name="email"]', submit: '#login_form button',
    // Giriş penceresinde inmesi beklenmeyen dosyalar (menü/grafik betikleri, ziyaret sayacı): yavaş hatta girişi 10 saniye geciktiriyorlardı.
    // reCAPTCHA ve sayfanın kendi koruması (security-csrf.js) olduğu gibi çalışır.
    // Stil dosyaları da sayılır: sayfanın başındaki betikler onları beklediği için form ancak hepsi inince oluşuyordu (görünüm yazı tipi dışında aynı kalır).
    skip: ['googletagmanager.com', 'google-analytics.com', 'fonts.googleapis.com/css', '/prismjs.bundle.', '/plugins.bundle.', '/scripts.bundle.js', '/login-general.js', '/css/themes/layout/'],
    form: '/giris-yap?rdr=bilgilerim',                                        // giriş formunun kendisi (home'dan yönlendirilmeyi beklemeden)
    stil: ['/assets//css/pages/login/login-1.css', '/assets//css/style.bundle.css'] },   // formdan önce inmesi gereken dosyalar: önceden alınır
  ubs: { name: 'UBS', base: 'https://ubs.etu.edu.tr', home: '/', ping: { every: 15 }, noKeep: true,                  // açık tutulmaz: ekran açılınca kayıtlı bilgiyle girilir
    // Düşen oturumu login.aspx'e değil "Session expired" yazan timeout.aspx'e gönderir (tanınmayınca o sayfa içerik sanılıyor, ekranlar boş geliyordu)
    loginRedirect: /\/(login|timeout)\.aspx/i, loginPage: /name="txtPassword"|<title>\s*Session expired/i, passwordField: 'input[name="txtPassword"]', user: 'email',
    userField: 'input[name="txtLogin"]', submit: '#btnLogin', captchaField: '#pnlCaptcha input, #pnlCaptcha img' },
  // onDemand: kayıtlı bilgiyle yalnızca kullanıcı UZAKYDB ekranını açınca girilir (açılışta, canlı tutmada ya da Ana Sayfa'da girilmez):
  // Yabancı Diller her girişte "New sign in to your … account" e-postası gönderiyor.
  uzakydb: { name: 'UZAKYDB', base: 'https://uzakydb.etu.edu.tr', home: '/my/', ping: { method: 'HEAD', path: '/my/', every: 180 }, onDemand: true, // 4 sa
    loginRedirect: /\/login\/index\.php/, loginPage: /<form[^>]+id="login"|"errorcode":"(servicerequireslogin|requireloginerror)"/,
    passwordField: 'input[name="password"]', user: 'local' },
  webmail: { name: 'Webmail', base: 'https://webmail.etu.edu.tr', home: '/roundcube/?_task=mail', ping: { every: 150 }, // 3 sa
    loginRedirect: /_task=login/, loginPage: /name="_pass"|session_error/, passwordField: 'input[name="_pass"]', user: 'local' },
  uzak: { name: 'Uzak', base: 'https://uzak.etu.edu.tr', home: '/my/', ping: { method: 'HEAD', path: '/my/', every: 180 },  // 4 sa
    loginRedirect: /\/login\/index\.php/, loginPage: /<form[^>]+id="login"|"errorcode":"(servicerequireslogin|requireloginerror)"/,
    passwordField: 'input[name="password"]', user: 'local' },
  // Piazza: oturum yokken /class ana sayfaya ("/") yönlendirir; API "oturum yok" yanıtı loginPage ile tanınır.
  // ping.api: oturum Piazza'nın kendi servisine (user.status) sorulur; /class sayfasındaki HTML'e bakmak yanıltıcıydı
  // (giriş formu işareti oturum açıkken de sayfada olabilir: doğru şifre "kabul edilmedi" görünüyordu).
  piazza: { name: 'Piazza', base: 'https://piazza.com', home: '/class', ping: { path: '/class', every: 240, api: 'user.status' },
    loginRedirect: /^(https:\/\/piazza\.com)?\/(\?.*)?$|\/account\/login/, loginPage: /id="login-form"|"error":"(Not logged in|Not authorized|Request not valid|Please authenticate)/i,
    passwordField: 'input[name="password"]', user: 'email' },
};

export class LoginRequired extends Error {
  constructor(site) { super(`${SITES[site].name} oturumu kapalı. Devam etmek için giriş yapın.`); this.site = site; }
}

// Sayfa başka bir siteye yönlendirdi (ör. UBS "Dönemlik Ders Programı" -> program.etu.edu.tr?oturumNo=…).
export class ExternalRedirect extends Error {
  constructor(url) { super('Bu sayfa başka bir sitede açılıyor: ' + new URL(url).host); this.url = url; }
}

// ---------- çerez kutuları ----------

const state = Object.fromEntries(Object.keys(SITES).map(k => [k, { jar: new Map(), pages: new Map(), failedAt: 0, seeding: null, loggingIn: null }]));
fs.mkdirSync('.cache/api', { recursive: true });
for (const site of settings.get().loggedOut) if (state[site]) state[site].loggedOut = true;
const saveJars = () => vault.writeSync(JARS_FILE, Object.fromEntries(Object.entries(state).map(([k, s]) => [k, Object.fromEntries(s.jar)])));
// Android: arka plan kontrolü çerezleri yenilemiş olabilir, uygulama öne gelince diskten okunur
export function reloadJars() {
  const saved = vault.readSync(JARS_FILE);
  if (saved) for (const [site, jar] of Object.entries(saved)) if (state[site]) { state[site].jar.clear(); for (const [k, v] of Object.entries(jar)) state[site].jar.set(k, v); }
}
{
  // Eski sürümlerin düz metin çerez dosyaları okunur, şifreli dosyaya taşınır ve silinir
  const plain = ['.cache/jars.json', '.cache/jar.json'].filter(f => fs.existsSync(f));
  const saved = vault.readSync(JARS_FILE) ?? vault.readSync('.cache/jars.json');
  if (saved) for (const [site, jar] of Object.entries(saved)) if (state[site]) for (const [k, v] of Object.entries(jar)) state[site].jar.set(k, v);
  if (!saved) { const old = vault.readSync('.cache/jar.json'); if (old) for (const [k, v] of Object.entries(old)) state.ortam.jar.set(k, v); }
  if (plain.length) { saveJars(); for (const f of plain) fs.rmSync(f, { force: true }); }
}

const cookieHeader = jar => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
export const cookie = (site, name) => state[site].jar.get(name);    // ör. Piazza'nın CSRF başlığı oturum çerezinden gelir

const jarOf = cookies => new Map(cookies.map(c => [c.name, c.value]));
// Kullanıcı yeniden giriş yaptı: "oturumu kapattım" işareti kalkar
export function loggedIn(site) {
  if (!state[site].loggedOut) return;
  state[site].loggedOut = false;
  settings.setLoggedOut(site, false);
}

// Giriş denemeleri geçici bir kutuda yapılır; yalnızca başarılı olursa sitenin kutusunun yerine geçer.
export const newJar = () => new Map();
export function commitJar(site, jar) {
  const st = state[site];
  st.jar.clear();
  for (const [k, v] of jar) st.jar.set(k, v);
  st.pages.clear();
  st.failedAt = 0;
  st.alive = null;
  st.gen = (st.gen ?? 0) + 1;                                   // yeni oturum: eski çerezle yola çıkmış istekler bunu görüp yinelenir
  loggedIn(site);
  saveJars();
}
// Uygulamadaki oturum unutulur (başka bir öğrenci giriş yaptı); siteye istek gitmez.
export async function dropSession(site) {
  const st = state[site];
  st.jar.clear();
  st.pages.clear();
  st.usedAt = st.alive = null;
  loggedIn(site);
  saveJars();
  await browser.clearCookies(new URL(SITES[site].base).hostname).catch(() => {});
}

function absorbSetCookie(jar, res) {
  for (const line of res.headers.getSetCookie?.() ?? []) {
    const [pair, ...attrs] = line.split(';');
    const i = pair.indexOf('=');
    const name = pair.slice(0, i).trim(), value = pair.slice(i + 1).trim();
    const expired = attrs.some(a => /^\s*max-age=0\s*$/i.test(a) || (/^\s*expires=/i.test(a) && Date.parse(a.split('=')[1]) < Date.now()));
    if (expired || value === 'deleted' || value === '-del-') jar.delete(name); else jar.set(name, value);
  }
  if (Object.values(state).some(st => st.jar === jar)) saveJars();
}

// Tek istek (yönlendirme izlenmez). Giriş akışları yönlendirmeleri kendileri izler.
// binary: gövde metin yerine Buffer olarak döner (PDF, ek dosyalar).
export async function rawFetch(site, path, { method = 'GET', headers = {}, body, binary = false } = {}, jar = state[site].jar) {
  const s = SITES[site];
  const res = await guardedFetch(s.base + path, { method, body, redirect: 'manual',
    headers: { Cookie: cookieHeader(jar), 'Accept-Language': 'tr', ...headers } });
  absorbSetCookie(jar, res);
  const out = { status: res.status, location: res.headers.get('location'),
    type: res.headers.get('content-type') || '', disposition: res.headers.get('content-disposition') || '' };
  if (binary) out.body = Buffer.from(await res.arrayBuffer());
  else out.text = method === 'HEAD' ? '' : await res.text();
  return out;
}

// ---------- oturum alma ----------

// Görünmez kontrol: kayıtlı tarayıcı profilindeki çerezler, oturum gerçekten açıksa alınır (telefonda WebView eski çerezleri de verir).
async function seedSilently(site) {
  const cookies = await browser.seedCookies(SITES[site]);
  if (!cookies?.length) return;
  const jar = jarOf(cookies);
  if ((await aliveState(site, jar, { verify: true })).state === 'ok') commitJar(site, jar);
}

function seed(site) {
  const st = state[site];
  st.seeding ??= seedSilently(site).catch(() => {}).finally(() => { st.seeding = null; });
  return st.seeding;
}

// Sitenin giriş sayfası görünür pencerede açılır (fill varsa bilgiler doldurulur); gerisini kullanıcı tamamlar.
// Penceredeki çerezler siteye sorulur: giriş yapılmadan kapandıysa eldeki oturumun yerine geçmez ve "girildi" denmez.
// Giriş sayfası, kullanıcı daha giriş ekranındayken arka planda hazırlanır: pencere açılınca form beklemeden dolar. Bilgi gönderilmez.
export const prepare = site => Promise.resolve(browser.prepare?.(SITES[site])).catch(() => {});

export function login(site, fill = null) {
  const st = state[site];
  st.loggingIn ??= browser.visibleLogin(SITES[site], fill).then(async ({ cookies, typed }) => {
    const jar = jarOf(cookies);
    const { state: durum } = await aliveState(site, jar, { verify: true }).catch(() => ({}));
    if (durum === 'login') throw new Error('giriş yapılmadan pencere kapandı');
    commitJar(site, jar);
    if (durum === 'ok') markAlive(site);
    return { ok: true, typed };
  }).finally(() => { st.loggingIn = null; });
  return st.loggingIn;
}

// Sitenin bir sayfası görünür pencerede, uygulamanın oturumuyla açılır (ör. Ortam'daki anket); kullanıcı kapatınca döner.
// Pencerede yeniden girildiyse (oturum düşmüştü) yeni oturum uygulamaya alınır.
export async function openPage(site, path, fill = null) {
  const s = SITES[site];
  const back = await browser.openPage(s, s.base + path, { fill, cookies: [...state[site].jar].map(([name, value]) => ({ name, value })) });
  if (back?.length) commitJar(site, jarOf(back));
}

// ---------- sayfa çekme ----------

// Oturumlu istek; oturum yoksa (girişe yönlendirme, giriş formu ya da "oturum yok" yanıtı) null döner.
// Metin isteğinde sayfanın HTML'i, ikili istekte (opts.binary) rawFetch yanıtının tamamı döner.
async function rawRequest(site, path, opts = {}, hops = 0) {
  const s = SITES[site];
  const res = await rawFetch(site, path, opts);
  if (res.status >= 300 && res.status < 400) {
    const u = new URL(res.location || '/', s.base + path);
    if (s.loginRedirect.test(u.href) || hops > 5) return null;
    if (u.origin !== s.base) throw new ExternalRedirect(u.href);
    return rawRequest(site, u.pathname + u.search, { binary: opts.binary }, hops + 1);
  }
  if (opts.binary) return /html/i.test(res.type) && s.loginPage.test(res.body.toString('utf8')) ? null : res;
  return s.loginPage.test(res.text) ? null : res.text;
}

// Oturum düşünce önce kayıtlı bilgiyle doğrudan giriş denenir (autologin.mjs bu kancayı kurar),
// olmazsa kayıtlı Chrome profilinden sessizce oturum alınır.
let relogin = async () => false;
export const setRelogin = fn => { relogin = fn; };
// onDemand siteler: kullanıcının açtığı ekranın isteği (api.mjs want() çağırır) 1 dakika boyunca kendiliğinden girişe izin verir.
const WANT_MS = 60_000;
export function want(site) { if (state[site]) state[site].wantAt = Date.now(); }
const mayRelogin = site => !SITES[site].onDemand || Date.now() - (state[site].wantAt ?? 0) < WANT_MS;

async function authed(site, path, opts) {
  const st = state[site];
  if (st.loggedOut) throw new LoginRequired(site);           // kullanıcı bu sitede oturumu kapattı: kendisi girene kadar girilmez
  const recentlyFailed = Date.now() - st.failedAt < 15_000;
  const gen = st.gen;
  let r = st.jar.size ? await rawRequest(site, path, opts) : null;
  if (r === null && st.gen !== gen) r = await rawRequest(site, path, opts);   // bu arada başka bir istek yeniden girdi
  // Ayar kapalıysa oturum düşünce kendiliğinden yeniden girilmez; kullanıcı Giriş yap'a basar
  if (r === null && !recentlyFailed && settings.get().autoRelogin && mayRelogin(site)) {
    if (await relogin(site).catch(() => false)) r = await rawRequest(site, path, opts);
    if (r === null) {
      await seed(site);
      if (st.jar.size) r = await rawRequest(site, path, opts);
    }
  }
  if (r === null) {
    st.failedAt = Date.now();
    throw new LoginRequired(site);
  }
  st.usedAt = Date.now();             // gerçek istek oturumu zaten tazeler: canlı tutma o tur atlanır
  return r;
}

// opts (POST, özel başlık) verilirse sayfa önbelleği kullanılmaz.
export async function getPage(site, path, opts) {
  const st = state[site];
  const hit = !opts && st.pages.get(path);
  if (hit && Date.now() - hit.t < TTL) return hit.html;
  const html = await authed(site, path, opts);
  if (!opts) st.pages.set(path, { t: Date.now(), html });
  return html;
}

// Dosya (PDF, ek) indirme: { status, type, disposition, body: Buffer }. Önbelleğe alınmaz.
export const getFile = (site, path, opts = {}) => authed(site, path, { ...opts, binary: true });

// Content-Disposition'dan dosya adı (filename* UTF-8 biçimi dahil).
export function fileName(disposition, fallback) {
  const star = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/i.exec(disposition || '');
  if (star) try { return decodeURIComponent(star[1].trim().replace(/^"|"$/g, '')); } catch {}
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(disposition || '');
  if (!plain) return fallback;
  const raw = plain[1].trim();
  // Bazı sunucular UTF-8 adı Latin-1 başlıkta gönderir; bozuk görünüyorsa düzelt.
  const fixed = Buffer.from(raw, 'latin1').toString('utf8');
  return fixed.includes('�') ? raw : fixed;
}

// ---------- canlı tutma ----------

// ---------- oturumu kapatma ----------
// Sitenin kendisinde çıkış (oturum sunucuda da biter), sonra uygulamadaki ve kayıtlı tarayıcı profilindeki çerezler silinir.
// UBS'nin bilinen bir çıkış adresi yok: orada yalnızca uygulamadaki oturum silinir, sunucudaki oturum kısa sürede kendiliğinden düşer.
const LOGOUT = {
  ortam: async () => '/cikis-yap',
  uzak: async site => moodleLogout(site), uzakydb: async site => moodleLogout(site),
  webmail: async () => { const r = await rawFetch('webmail', '/roundcube/?_task=mail'); const t = (r.text.match(/"request_token":"(\w+)"/) || [])[1]; return t ? `/roundcube/?_task=logout&_token=${t}` : null; },
  piazza: async () => '/logout',
};
async function moodleLogout(site) {
  const r = await rawFetch(site, '/my/');
  const k = (r.text.match(/"sesskey":"(\w+)"/) || [])[1];
  return k ? `/login/logout.php?sesskey=${k}` : null;
}
export async function logout(site) {
  const st = state[site];
  let remote = false;
  if (st.jar.size && LOGOUT[site]) {
    try { const p = await LOGOUT[site](site); if (p) { await rawFetch(site, p); remote = true; } } catch {}
  }
  st.jar.clear();
  st.pages.clear();
  st.loggedOut = true;
  settings.setLoggedOut(site, true);
  saveJars();
  // Kayıtlı tarayıcı profili (Ortam/UBS penceresiyle giriş) bu sitenin çerezlerini de unutur
  await browser.clearCookies(new URL(SITES[site].base).hostname).catch(() => {});
  return { site, remote };
}
export const sessionInfo = () => Object.fromEntries(Object.keys(SITES).map(s => [s, { cookies: state[s].jar.size > 0, loggedOut: !!state[s].loggedOut, usedAt: state[s].usedAt ?? null }]));

// Verilen çerez kutusuyla sitenin oturumu açık mı? (giriş doğrulaması ve canlı tutma ortak kullanır)
export const markAlive = site => { state[site].alive = { ok: true, t: Date.now() }; };
// aliveState: 'ok' (oturum açık), 'login' (site giriş sayfasına döndü: oturum yok / şifre kabul edilmedi) ya da
// 'other' (beklenmedik yanıt: 403, 5xx…; şifre hatası sayılmaz, yoksa giriş "şifre kabul edilmedi" diye yanlış bloklanıyordu).
// verify: girişten hemen sonraki doğrulama; HEAD yerine GET kullanılır (HEAD'de gövde yok, giriş sayfası tanınamaz ve
// yanlış şifre "girildi" görünebiliyordu).
export async function aliveState(site, jar = state[site].jar, { verify = false } = {}) {
  const s = SITES[site];
  let st, status;
  if (s.ping.api) {
    const res = await rawFetch(site, `/logic/api?method=${s.ping.api}`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CSRF-Token': jar.get('session_id') || '' },
      body: JSON.stringify({ method: s.ping.api, params: {} }) }, jar);
    status = res.status;
    let j = null;
    try { j = JSON.parse(res.text); } catch {}
    st = j?.result ? 'ok' : (j?.error && s.loginPage.test(JSON.stringify({ error: j.error }))) || res.status === 401 ? 'login' : 'other';
  } else {
    const { path = s.home } = s.ping;
    const method = verify ? 'GET' : (s.ping.method || 'GET');
    const res = await rawFetch(site, path, { method }, jar);
    status = res.status;
    st = res.status >= 300 && res.status < 400 ? (s.loginRedirect.test(res.location || '') ? 'login' : 'ok')
      : res.status === 200 ? (s.loginPage.test(res.text) ? 'login' : 'ok')
      : res.status === 401 ? 'login' : 'other';
  }
  if (jar === state[site].jar) state[site].alive = { ok: st === 'ok', t: Date.now() };
  return { state: st, status };
}
export const isAlive = async (site, jar = state[site].jar) => (await aliveState(site, jar)).state === 'ok';

// Oturumun bilinen durumu, siteye istek atmadan: çerez yoksa ya da çıkış yapıldıysa kapalı; son 10 dakikada gerçek bir istek
// başarılıysa açık; son 5 dakikadaki denetimin ya da başarısız isteğin sonucu; bilinmiyorsa null (Hesap ekranı hızlı açılsın diye).
export function knownAlive(site) {
  const st = state[site], now = Date.now();
  if (st.loggedOut || !st.jar.size) return false;
  if (st.failedAt && now - st.failedAt < 5 * 60_000 && st.failedAt > (st.usedAt ?? 0)) return false;
  if (st.usedAt && now - st.usedAt < 10 * 60_000) return true;
  if (st.alive && now - st.alive.t < 5 * 60_000) return st.alive.ok;
  return null;
}

// Oturum açık değilse null, açıksa true, kapanmışsa false döner. Sonuç .cache/session.log'a yazılır.
// Son ping aralığı içinde siteye gerçek bir istek gittiyse (ekran açıldı, bildirim kontrolü) ayrıca sorulmaz: 'skip'.
export async function keepAlive(site) {
  if (!settings.get().keepAlive || state[site].loggedOut || SITES[site].noKeep) return 'off';
  if (!state[site].jar.size) return null;
  if (Date.now() - (state[site].usedAt ?? 0) < SITES[site].ping.every * 60_000 * 0.8) return 'skip';
  const alive = await isAlive(site);
  fs.appendFileSync('.cache/session.log', `${new Date().toISOString()} ${site} ${alive ? 'açık' : 'KAPALI'}\n`);
  return alive;
}
