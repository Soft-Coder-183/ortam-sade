// Tek giriş: kayıtlı e-posta/şifreyle sitelere doğrudan (HTTP formu üzerinden, pencere açmadan) giriş.
// Her deneme geçici bir çerez kutusunda yapılır ve sitenin kendi "oturum açık mı" kontrolüyle doğrulanır;
// yalnızca başarılıysa sitenin oturumunun yerine geçer (başarısız deneme mevcut oturumu bozmaz).
// Hesap kilitlenmesin diye: şifresi reddedilen site, kullanıcı o şifreyi yeniden yazana kadar denenmez (ayarlarda sifreRed; uygulama
// yeniden açılınca da geçerli). Reddedilen yeni şifre kaydedilmez, öncekinin kaydı bozulmaz.
import * as cheerio from 'cheerio';
import { SITES, rawFetch, newJar, commitJar, aliveState, markAlive, loggedIn, setRelogin } from './session.mjs';
import { hataMetni } from './istemci.mjs';
import * as credentials from './credentials.mjs';
import * as settings from './settings.mjs';

const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' };
const form = fields => new URLSearchParams(fields).toString();
const RETRY_GAP = 30_000;                 // aynı siteye otomatik deneme aralığı (ağ hatalarında)
const LOGIN_WAIT = 30_000;                // giriş ekranı bir siteyi en çok bu kadar bekler; giriş arka planda sürer

// Site içi yönlendirmeleri izler (Moodle girişten sonra ?testsession=… ara adımıyla yönlendirir).
async function follow(site, res, jar) {
  for (let hops = 0; res.location && hops < 8; hops++) {
    const u = new URL(res.location, SITES[site].base);
    if (u.origin !== SITES[site].base) break;
    res = await rawFetch(site, u.pathname + u.search, {}, jar);
  }
  return res;
}

const ubsCaptcha = $ => $('#pnlCaptcha').find('img,input').length > 0;

const moodleLogin = site => async (user, password, jar) => {
  const page = await rawFetch(site, '/login/index.php', {}, jar);
  const token = cheerio.load(page.text)('form#login input[name="logintoken"]').val();
  if (!token) throw new Error(`${SITES[site].name} giriş formu bulunamadı`);
  await follow(site, await rawFetch(site, '/login/index.php',
    { method: 'POST', headers: FORM, body: form({ anchor: '', logintoken: token, username: user, password }) }, jar), jar);
};

// site -> (kullanıcı adı, şifre, geçici çerez kutusu) => giriş isteklerini yapar
const ADAPTERS = {
  webmail: async (user, password, jar) => {
    const page = await rawFetch('webmail', '/roundcube/?_task=login', {}, jar);
    const token = cheerio.load(page.text)('input[name="_token"]').val();
    if (!token) throw new Error('Webmail giriş formu bulunamadı');
    await follow('webmail', await rawFetch('webmail', '/roundcube/?_task=login', { method: 'POST', headers: FORM,
      body: form({ _token: token, _task: 'login', _action: 'login', _timezone: 'Europe/Istanbul', _url: '', _user: user, _pass: password }) }, jar), jar);
  },
  uzakydb: moodleLogin('uzakydb'),
  uzak: moodleLogin('uzak'),
  // UBS (ASP.NET): giriş sayfasının durum alanları (__VIEWSTATE vb.) + kullanıcı adı/şifre ile form gönderilir.
  // Doğrulama kodu paneli (pnlCaptcha) normalde boştur; doluysa kod çözülmez, pencereyle girişe dönülür.
  ubs: async (email, password, jar) => {
    const $ = cheerio.load((await rawFetch('ubs', '/login.aspx', {}, jar)).text);
    if (!$('input[name="txtPassword"]').length) throw new Error('UBS giriş formu bulunamadı');
    if (ubsCaptcha($)) throw Object.assign(new Error('UBS doğrulama kodu istiyor'), { captcha: true });
    const fields = {};
    $('form input[type=hidden][name]').each((_, el) => { fields[el.attribs.name] = el.attribs.value ?? ''; });
    const end = await follow('ubs', await rawFetch('ubs', '/login.aspx', { method: 'POST', headers: FORM,
      body: form({ ...fields, txtLogin: email, txtPassword: password, btnLogin: 'Giriş' }) }, jar), jar);
    const $end = cheerio.load(end.text || '');
    if ($end('input[name="txtPassword"]').length && ubsCaptcha($end)) throw Object.assign(new Error('UBS doğrulama kodu istiyor'), { captcha: true });
  },
  // Piazza: önce CSRF anahtarı alınır, sonra giriş formu (piazza.com/class) gönderilir. Sayfada CAPTCHA yok.
  piazza: async (email, password, jar) => {
    const csrf = ((await rawFetch('piazza', '/main/csrf_token', {}, jar)).text.match(/CSRF_TOKEN\s*=\s*"([^"]+)"/) || [])[1];
    if (!csrf) throw new Error('Piazza giriş anahtarı alınamadı');
    await follow('piazza', await rawFetch('piazza', '/class', { method: 'POST', headers: FORM,
      body: form({ from: '/signup', email, password, remember: 'on', csrf_token: csrf }) }, jar), jar);
  },
};

const blocked = site => settings.get().sifreRed.includes(site);   // şifresi reddedilen siteler
const lastTry = new Map();                // site -> son otomatik deneme zamanı
const pending = new Map();                // site -> devam eden giriş

export const supports = site => !!ADAPTERS[site];
// Başarılı girişten sonra çağrılır (api.mjs: UZAKYDB girişinden sonra gelen "New sign in" e-postası hemen silinir)
let afterLogin = () => {};
export const setAfterLogin = fn => { afterLogin = fn; };

const kimlik = (c, site) => [SITES[site].user === 'local' ? c.email.split('@')[0] : c.email, credentials.passwordFor(c, site)];
// Sonuç: { ok: true } | { ok: false, rejected: true } (şifre kabul edilmedi) | { ok: false, error, captcha? }
// Aynı siteye süren bir giriş varsa (ör. arka planda eski kayıtlı şifreyle yeniden giriş) ve bu çağrı başka bir şifre
// taşıyorsa eskisinin sonucu kullanılmaz: o bitince yeni şifreyle denenir. Eskiden yeni şifre, eski denemenin
// "şifre kabul edilmedi" sonucunu alıyordu.
export function loginSite(site, creds) {
  const [user, password] = kimlik(creds, site);
  if (!password) return Promise.resolve({ ok: false, rejected: true });
  const key = user + '\n' + password;
  const cur = pending.get(site);
  if (cur?.key === key) return cur.promise;
  const promise = (async () => {
    if (cur) await cur.promise.catch(() => {});
    const jar = newJar();
    try {
      await ADAPTERS[site](user, password, jar);
      const { state, status } = await aliveState(site, jar, { verify: true });
      if (state === 'login') {
        // Reddedilen, kayıtlı şifrenin kendisiyse bir daha denenmez; yeni yazılan bir şifreyse kayıtlı olanın durumu değişmez
        const c = credentials.get();
        if (c && kimlik(c, site).join('\n') === key) { settings.setSifreOk(site, false); settings.setSifreRed(site, true); }
        return { ok: false, rejected: true };
      }
      if (state !== 'ok') return { ok: false, error: `${SITES[site].name} beklenmedik bir yanıt verdi (HTTP ${status}), sonra yeniden dene` };
      commitJar(site, jar);
      markAlive(site);                  // az önce doğrulandı: Hesap ekranı hemen "açık" gösterir
      engeliKaldir(site);
      settings.setSifreOk(site, true);
      try { afterLogin(site); } catch {}
      return { ok: true };
    } catch (e) {
      return { ok: false, error: hataMetni(e), ...(e.captcha ? { captcha: true } : {}) };
    }
  })().finally(() => { if (pending.get(site)?.promise === promise) pending.delete(site); });
  pending.set(site, { key, promise });
  return promise;
}

const late = site => new Promise(r => setTimeout(r, LOGIN_WAIT, { ok: false, error: `${SITES[site].name} geç yanıt veriyor, açınca girilir` }).unref?.());

// Bir sitenin şifresi değişince (ya da pencereyle girilince) o siteye konan "deneme" engeli kalkar
export const engeliKaldir = site => settings.setSifreRed(site, false);
// Kayıtlı bilgiyle bu siteye girilmez: şifresi reddedildi ya da hiç şifresi yok. Kullanıcı yeni şifre yazınca açılır.
export const engelli = (site, creds) => blocked(site) || !credentials.passwordFor(creds, site);

// Giriş formundan: doğrudan girilebilen sitelere paralel giriş.
// Ortam (ana) şifresi yalnızca özel şifresi olmayan sitelerde denenir; siteye özel şifre başka siteye gitmez.
// yazilan: kullanıcının şu an şifresini yazdığı siteler. Kayıtlı hesapta yalnızca şifresi değişen (yoksa yazılan) sitelere girilir;
//   hiçbir şey yazılmadıysa hepsi denenir, şifresi reddedilmiş olanlar atlanıp yine "rejected" döner. null: hepsi, atlamadan.
// Kabul edilmeyen şifre kaydedilmez: eskisi varsa o kalır. Okula hiç ulaşılamadıysa da kaydedilmez.
// Yalnızca kullanılınca girilen siteler (UZAKYDB) burada denenmez: sonuçta { later: true } görünür, ekranı açılınca girilir.
// ilk: Ortam'ın şifresini bir site kabul edince bir kez çağrılır (Ortam penceresi yavaş siteleri beklemeden açılsın).
// Dönen: ana = Ortam şifresini hiçbir site kabul etmedi; ortam = Ortam'a da (penceresiyle) girilmeli.
export async function loginAll(creds, remember, ilk = null, yazilan = null) {
  const kayitli = credentials.get(), eski = kayitli?.email === creds.email ? kayitli : null;
  const sifre = (c, s) => credentials.passwordFor(c, s) || '';
  const degisen = Object.keys(SITES).filter(s => !eski || sifre(creds, s) !== sifre(eski, s));
  const secili = !yazilan || !eski ? Object.keys(SITES) : degisen.length ? degisen : yazilan.length ? yazilan : null;
  const siteler = secili ?? Object.keys(SITES);
  const results = {}, dene = [];
  for (const s of siteler) {
    if (!ADAPTERS[s]) continue;
    if (!sifre(creds, s) || (!secili && blocked(s))) results[s] = { ok: false, rejected: true };
    else if (SITES[s].onDemand) results[s] = { ok: false, later: true };
    else dene.push(s);
  }
  const ortamSifre = sifre(creds, 'ortam');
  await Promise.all(dene.map(async s => {
    const r = results[s] = await Promise.race([loginSite(s, creds), late(s)]);
    if (r.ok && ilk && siteler.includes('ortam') && (creds.sites?.ortam || sifre(creds, s) === ortamSifre)) { const f = ilk; ilk = null; f(); }
  }));
  const ozel = s => !!creds.sites?.[s], anali = dene.filter(s => !ozel(s));
  const girilen = dene.some(s => results[s].ok), anaOk = anali.some(s => results[s].ok);
  const anaSite = siteler.filter(s => ADAPTERS[s] && !SITES[s].onDemand && !ozel(s));             // denenmeden atlananlar da içinde
  const ana = !anaOk && (anali.some(s => results[s].rejected) || (anaSite.length > 0 && anaSite.every(s => results[s].rejected)));
  // Denenmeyen siteye (UZAKYDB, Ortam) yazılan şifre, kayıtlı hesapta olduğu gibi saklanır: ekranı açılınca denenir.
  // Doğrulama kodu istenen sitede de öyle: pencere açılınca şifre doldurulur
  const saved = girilen || (!!eski && degisen.some(s => (ozel(s) || !anali.length) && (!dene.includes(s) || results[s].captcha)));
  if (saved) {
    const sites = {};
    for (const s of Object.keys(creds.sites ?? {})) {
      const r = dene.includes(s) ? results[s] : null;
      const v = !r || r.ok || r.captcha || (!eski && !r.rejected) ? creds.sites[s] : eski?.sites?.[s];
      if (v) sites[s] = v;
    }
    const password = ana || (eski && anali.length && !anaOk) ? eski?.password ?? '' : creds.password;
    const yeni = { email: creds.email, password, sites };
    if (!eski) settings.set({ sifreOk: [], sifreRed: [] });
    await credentials.save(yeni, remember);
    for (const s of Object.keys(ADAPTERS)) {
      const r = dene.includes(s) ? results[s] : null, ok = settings.get().sifreOk.includes(s);
      if (r?.ok) { settings.setSifreOk(s, true); engeliKaldir(s); }
      // Kayıtta kalan şifre reddedilenin kendisiyse ya da bu sitede hiç kabul edilmemişse denenmez
      else if (r?.rejected) { if (sifre(yeni, s) === sifre(creds, s) || !ok) { settings.setSifreOk(s, false); settings.setSifreRed(s, true); } }
      else if (!eski || sifre(yeni, s) !== sifre(eski, s)) { settings.setSifreOk(s, false); engeliKaldir(s); }
      // Yalnızca açılınca girilen sitede daha önce "Oturumu sil" denmişse işaret kalkar, yoksa ekranı açılınca girilmez
      if (results[s]?.later) loggedIn(s);
    }
  } else if (eski) {
    // Hiçbir şey kaydedilmedi: özel şifresi reddedilen sitede, hiç kabul edilmemiş Ortam şifresi arka planda denenmesin
    for (const s of dene) if (results[s].rejected && ozel(s) && !settings.get().sifreOk.includes(s)) settings.setSifreRed(s, true);
  }
  return { saved, results, ana, ortam: !!credentials.get() && saved && siteler.includes('ortam') && !!ortamSifre && (ozel('ortam') || !ana) };
}

// Oturum düştüğünde (getPage ya da canlı tutma) kayıtlı bilgiyle sessiz yeniden giriş.
export async function relogin(site) {
  const creds = credentials.get();
  if (!creds || !ADAPTERS[site] || engelli(site, creds)) return false;
  if (!pending.has(site) && Date.now() - (lastTry.get(site) ?? 0) < RETRY_GAP) return false;
  lastTry.set(site, Date.now());
  return (await loginSite(site, creds)).ok;
}
setRelogin(relogin);

export const status = () => ({ direct: Object.keys(ADAPTERS), blocked: [...settings.get().sifreRed], sifreOk: settings.get().sifreOk });
