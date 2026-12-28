// Testler için sahte okul siteleri: globalThis.fetch yerine geçer, okula hiçbir istek gitmez.
// Oturumsuz yanıtlar gerçek sitelerin girişsiz verdiği yanıtlarla aynıdır (UBS: /timeout.aspx, Ortam: /giris-yap …).
// Uygulama .cache'i çalışma klasörüne yazar: testler geçici bir klasörde çalışır, gerçek kayıtlara dokunulmaz.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';

// Giriş penceresi ve kayıtlı tarayıcı profili de sahtedir (gerçeği Chrome açıp okula gider): pencere.cookies ne verirse o döner.
export const pencere = globalThis.__pencere = { cookies: [], typed: null, profil: null, acildi: 0, hazir: 0, reset() { this.hazir = 0; this.typed = null; this.cookies = []; this.profil = null; this.acildi = 0; } };
const TARAYICI = 'data:text/javascript,' + encodeURIComponent(`const p = globalThis.__pencere; export const CHANNEL = '';
  export const seedCookies = async () => p.profil; export const prepare = () => { p.hazir++; }; export const visibleLogin = async (s, fill) => { p.acildi++; p.an = Date.now(); p.fill = fill; return { cookies: p.cookies, typed: p.typed }; };
  export const openPage = async () => null; export const clearCookies = async () => { p.profil = null; };`);
registerHooks({ resolve: (s, c, next) => (s.endsWith('/browser.mjs') ? { url: TARAYICI, shortCircuit: true } : next(s, c)) });

process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), 'etu-test-')));

export const PASSWORD = 'dogru-sifre', EMAIL = 'ornek@etu.edu.tr';
export const okul = {
  log: [],                         // "POST ubs /login.aspx" biçiminde bütün istekler
  sifreler: [],                    // gönderilen giriş formları: "site:şifre" (hangi şifrenin nereye gittiği)
  live: { ubs: new Set(), ortam: new Set(), uzak: new Set(), uzakydb: new Set(), webmail: new Set(), piazza: new Set() },   // geçerli oturum kimlikleri
  passwords: {},                   // site -> şifre (verilmezse PASSWORD)
  captcha: false,                  // UBS giriş sayfası doğrulama kodu ister
  down: new Set(),                 // yanıt vermeyen siteler
  takvim: null,                    // akademik takvim satırları: [tarih, ad]
  ortam: {},                       // Ortam'da oturum açıkken yol -> sayfa
  giden: [],                       // Webmail'den gönderilenler: { konu, metin }
  delay: 0,
  yavas: {},                       // site -> ek gecikme (ms)
  reset() { pencere.reset(); this.log.length = 0; this.sifreler.length = 0; this.ortam = {}; this.giden.length = 0; for (const s of Object.values(this.live)) s.clear(); this.passwords = {}; this.captcha = false; this.down.clear(); this.delay = 0; this.yavas = {}; },
  expire(site) { this.live[site].clear(); },                    // oturumlar sunucuda düşer, uygulamadaki çerez kalır
  count(re) { return this.log.filter(x => re.test(x)).length; },
};
const HOST = { 'ubs.etu.edu.tr': 'ubs', 'ortam.etu.edu.tr': 'ortam', 'uzak.etu.edu.tr': 'uzak', 'uzakydb.etu.edu.tr': 'uzakydb', 'webmail.etu.edu.tr': 'webmail', 'piazza.com': 'piazza' };
const NAME = { ubs: 'ASP.NET_SessionId', ortam: 'ci_session', uzak: 'MoodleSession', uzakydb: 'MoodleSession', webmail: 'roundcube_sessid', piazza: 'session_id' };

const row = c => `<tr>${c.map(x => `<td>${x}</td>`).join('')}</tr>`;
const TRANSCRIPT = `<html><body><form><div id="pnlTranscript">
  <table id="rptSemesters_ctl00_tblSemester">${row(['2025-2026 Güz'])}${row(['MAT 101', 'Matematik I', '4 | 6', 'BB', ''])}${row(['FİZ 101', 'Fizik I', '3 | 5', 'FF', ''])}
    ${row(['Yarıyıl', '7 | 11', '4 | 6', '12,00', '1,71', '1,71'])}${row(['Birikimli', '7 | 11', '4 | 6', '12,00', '1,71', '1,71'])}</table>
  <table id="rptSemesters_ctl01_tblSemester">${row(['2025-2026 Bahar'])}${row(['BİL 214', 'Sistem Programlama', '4 | 6', '', ''])}</table></div></form></body></html>`;
const UBS_LOGIN = '<form><input type="hidden" name="__VIEWSTATE" value="x"><input name="txtLogin"><input type="password" name="txtPassword"><div id="pnlCaptcha"></div></form>';
const MOODLE_LOGIN = '<form id="login" action="/login/index.php"><input name="logintoken" value="t"><input name="username"><input type="password" name="password"></form>';

const res = (status, body = '', headers = {}) => new Response([204, 304].includes(status) ? null : body, { status, headers });
const go = (to, headers = {}) => res(302, '<h2>Object moved</h2>', { Location: to, ...headers });
let n = 0;

globalThis.fetch = async (input, init = {}) => {
  if (okul.takvim && String(input) === 'https://www.etu.edu.tr/tr/akademik-takvim') return res(200, `<div class="tabs__title">Lisans</div><div class="tabs__content">
    <div class="timeline__header">Dönem</div>${okul.takvim.map(([g, n]) => `<div class="timeline__item"><h4>${g}</h4>${n}</div>`).join('')}</div>`);
  const u = new URL(String(input)), site = HOST[u.host], method = init.method || 'GET';
  if (!site) throw new Error('testte beklenmeyen adres: ' + u.host);
  okul.log.push(`${method} ${site} ${u.pathname}${u.search}`);
  if (okul.yavas[site]) await new Promise(r => setTimeout(r, okul.yavas[site]));
  if (okul.delay) await new Promise(r => setTimeout(r, okul.delay));
  if (okul.down.has(site)) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
  const cookies = Object.fromEntries(String(new Headers(init.headers).get('cookie') || '').split('; ').filter(Boolean).map(x => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
  const sid = cookies[NAME[site]], on = okul.live[site].has(sid);
  const body = new URLSearchParams(typeof init.body === 'string' ? init.body : '');
  const giden = body.get('txtPassword') ?? body.get('_pass') ?? body.get('password');
  if (method === 'POST' && giden !== null) okul.sifreler.push(`${site}:${giden}`);
  const right = p => p === (okul.passwords[site] ?? PASSWORD);
  const open = () => { const id = 's' + ++n; okul.live[site].add(id); return { 'Set-Cookie': `${NAME[site]}=${id}; path=/; HttpOnly` }; };

  if (site === 'ubs') {
    if (/^\/login\.aspx$/i.test(u.pathname)) return method === 'POST' && right(body.get('txtPassword')) ? go('/', open()) : res(200, okul.captcha ? UBS_LOGIN.replace('<div id="pnlCaptcha">', '<div id="pnlCaptcha"><input name="kod">') : UBS_LOGIN);
    if (/^\/timeout\.aspx$/i.test(u.pathname)) return res(200, '<html><head><title>\r\n\tSession expired...\r\n</title></head><body>Since you stayed inactive so long, your session has timed out.</body></html>');
    if (u.pathname === '/') return res(200, on ? '<span id="ctl00_DashAppHeader_ctl02_lblUserName">Örnek</span>' : UBS_LOGIN);
    if (!on) return go('/timeout.aspx?r=' + u.pathname + u.search);
    return res(200, /Ogr0204/.test(u.pathname) ? okul.transkript ?? TRANSCRIPT : '<form><table></table></form>', { 'Content-Type': 'text/html' });
  }
  if (site === 'ortam') return on ? res(200, okul.ortam[u.pathname] ?? '<title>Ortam</title><table></table>') : res(307, '', { Location: 'https://ortam.etu.edu.tr/giris-yap?rdr=' + u.pathname.slice(1) });
  if (site === 'uzak' || site === 'uzakydb') {
    if (u.pathname === '/login/index.php') return method === 'POST' && right(body.get('password')) ? go(`https://${site}.etu.edu.tr/my/`, open()) : res(200, MOODLE_LOGIN);
    return on ? res(200, '<title>Kontrol paneli</title>') : go(`https://${site}.etu.edu.tr/login/index.php`);
  }
  if (site === 'webmail') {
    if (body.get('_action') === 'login' && right(body.get('_pass'))) return go('/roundcube/?_task=mail', open());
    if (on && u.searchParams.get('_action') === 'compose') return res(200, `<form name="form"><input name="_id" value="y1"><input name="_token" value="t"><input name="_is_html" value="0"></form><select name="_from"><option value="1" selected>${okul.kimlik ?? 'Ada Örnek &lt;ada.ornek@etu.edu.tr&gt;'}</option></select><textarea name="_message"></textarea>`);
    if (on && body.get('_action') === 'send') { okul.giden.push({ kimden: body.get('_from'), konu: body.get('_subject'), metin: body.get('_message') }); return okul.gonder ? okul.gonder() : res(200, 'sent_successfully'); }
    if (on && okul.gonderilmis && u.searchParams.get('_action') === 'list') return res(200, JSON.stringify({ exec: `this.add_message_row(9,${JSON.stringify({ subject: okul.giden.at(-1).konu })},{"seen":1},false);` }), { 'Content-Type': 'application/json' });
    return on ? res(200, '<title>Webmail</title><script>rcmail.set_env({"request_token":"t","mailboxes_list":["INBOX","Sent"]});</script>') : res(body.get('_action') === 'login' ? 401 : 200, '<form><input name="_token" value="t"><input name="_user"><input name="_pass"></form>');
  }
  if (u.pathname === '/main/csrf_token') return res(200, 'CSRF_TOKEN="c";');
  if (u.pathname === '/logic/api') return res(200, JSON.stringify(on ? { result: { id: 'u' }, error: null } : { result: null, error: 'Please authenticate.' }));
  if (u.pathname === '/class' && method === 'POST' && right(body.get('password'))) return go('/class', open());
  return on ? res(200, '<div id="login-form"></div>') : go('/');
};
