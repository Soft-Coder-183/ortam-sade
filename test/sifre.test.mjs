// Yanlış şifre ve siteye özel şifre: hangi siteye hangi şifre gider, reddedilen şifre yeniden denenir mi (sahte okul siteleriyle)
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { okul, pencere, EMAIL, PASSWORD } from './sahte-okul.mjs';

const { handleApi } = await import('../server/api.mjs');
const autologin = await import('../server/autologin.mjs');
const credentials = await import('../server/credentials.mjs');
const settings = await import('../server/settings.mjs');
autologin.setAfterLogin(() => {});         // UZAKYDB girişinden sonraki e-posta denetimi sayaçları testi bekletmesin
const call = async (path, body) => {
  const r = await handleApi({ method: body ? 'POST' : 'GET', url: new URL('http://localhost/api/' + path), cookie: '', readBody: async () => Buffer.from(JSON.stringify(body ?? {})) });
  return { ...r, body: typeof r.body === 'string' ? JSON.parse(r.body) : r.body };
};
const gir = (ek = {}) => call('account/login', { email: EMAIL, password: '', remember: false, ...ek }).then(r => r.body);
const giden = () => [...okul.sifreler].sort();
const HEPSI = ['piazza', 'ubs', 'uzak', 'webmail'];
// Başka bir sitenin giriş sayfasına giden istek (girişten sonra gelen kutusuna bakan arka plan işi sayılmaz)
const GIRIS_DISI = site => new RegExp(` (?!${site} )\\w+ .*(login|csrf)`, 'i');
beforeEach(async () => { okul.reset(); await call('account/forget', {}); });

test('Ortam şifresi özel şifresi olmayan sitelere, özel şifre yalnızca kendi sitesine gider', async () => {
  okul.passwords.ubs = 'ubs-ozel';
  const r = await gir({ password: PASSWORD, sites: { ubs: 'ubs-ozel' } });
  assert.ok(HEPSI.every(s => r.results[s].ok));
  assert.deepEqual(giden(), [`piazza:${PASSWORD}`, 'ubs:ubs-ozel', `uzak:${PASSWORD}`, `webmail:${PASSWORD}`]);
});

test('yalnızca bir sitenin şifresi değişince yalnızca o siteye girilir, Ortam penceresi açılmaz', async () => {
  okul.passwords.ubs = 'ubs-ozel';
  const ilk = await gir({ password: PASSWORD });
  assert.equal(ilk.results.ubs.rejected, true);
  assert.equal(ilk.ana, false);
  okul.log.length = okul.sifreler.length = 0;
  // Giriş ekranı: Ortam şifresi alanda duruyor (kayıtlıyla aynı), kullanıcı yalnızca UBS'yi yazdı
  const r = await gir({ password: PASSWORD, sites: { ubs: 'ubs-ozel' }, ortam: true });
  assert.deepEqual(Object.entries(r.results), [['ubs', { ok: true }]]);
  assert.equal(r.ortam, false);
  assert.deepEqual(giden(), ['ubs:ubs-ozel']);
  assert.equal(okul.count(GIRIS_DISI('ubs')), 0);
  assert.equal(pencere.acildi + pencere.hazir, 0);
  // Hesap ekranı: Ortam şifresi boş
  okul.passwords.piazza = 'p-ozel';
  okul.log.length = okul.sifreler.length = 0;
  assert.equal((await gir({ sites: { piazza: 'p-ozel' } })).results.piazza.ok, true);
  assert.deepEqual(giden(), ['piazza:p-ozel']);
  assert.equal(okul.count(GIRIS_DISI('piazza')), 0);
});

test('Ortam şifresi değişince özel şifresi olan siteye yeniden girilmez', async () => {
  okul.passwords.ubs = 'ubs-ozel';
  await gir({ password: PASSWORD, sites: { ubs: 'ubs-ozel' } });
  for (const s of ['uzak', 'webmail', 'piazza']) okul.passwords[s] = 'yeni';
  okul.sifreler.length = 0;
  const r = await gir({ password: 'yeni' });
  assert.equal(r.ortam, true);
  assert.deepEqual(giden(), ['piazza:yeni', 'uzak:yeni', 'webmail:yeni']);
});

test('reddedilen özel şifre kaydedilmez; arka planda ve düğmeyle yeniden denenmez', async () => {
  okul.passwords.ubs = 'ubs-ozel';
  const r = await gir({ password: PASSWORD, sites: { ubs: 'yanlis' } });
  assert.deepEqual([r.results.ubs.rejected, r.saved, r.ana], [true, true, false]);
  assert.equal(credentials.get().sites?.ubs, undefined);
  const a = (await call('account?fast=1')).body;
  assert.deepEqual([a.custom, a.blocked], [[], ['ubs']]);
  assert.ok(!/yanlis|dogru-sifre/.test(JSON.stringify([r, a])));
  okul.sifreler.length = 0;
  for (let i = 0; i < 3; i++) {
    assert.equal(await autologin.relogin('ubs'), false);
    const l = await call('login?site=ubs', {});
    assert.deepEqual([l.code, l.body.rejected], [403, true]);
  }
  assert.equal((await gir()).results.ubs.rejected, true);                 // hiçbir şey yazmadan Giriş yap
  assert.equal(okul.sifreler.filter(x => /^ubs/.test(x)).length, 0);
  // Uygulama yeniden açılınca (telefonda her arka plan kontrolünde) da unutulmaz
  assert.deepEqual(JSON.parse(fs.readFileSync('.cache/settings.json', 'utf8')).sifreRed, ['ubs']);
  assert.ok(!/yanlis/.test(fs.readFileSync('.cache/settings.json', 'utf8')));
  assert.equal((await gir({ sites: { ubs: 'ubs-ozel' } })).results.ubs.ok, true);
  assert.deepEqual(settings.get().sifreRed, []);
});

test('doğru kayıtlı şifre varken yanlış yazılırsa eskisi durur ve çalışır', async () => {
  okul.passwords.ubs = 'ubs-ozel';
  await gir({ password: PASSWORD, sites: { ubs: 'ubs-ozel' } });
  assert.equal((await gir({ sites: { ubs: 'yanlis' } })).results.ubs.rejected, true);
  const r = await gir({ password: 'yanlis' });
  assert.deepEqual([r.ana, r.saved, r.ortam], [true, false, false]);
  assert.deepEqual(credentials.get(), { email: EMAIL, password: PASSWORD, sites: { ubs: 'ubs-ozel' } });
  const a = (await call('account?fast=1')).body;
  assert.deepEqual([a.blocked, [...a.sifreOk].sort()], [[], HEPSI]);
  okul.expire('ubs');
  assert.equal((await call('login?site=ubs', {})).code, 200);
});

test('Ortam şifresi yanlış, bir özel şifre doğru: yanlış şifre kaydedilmez, Ortam penceresi onunla açılmaz', async () => {
  okul.passwords.ubs = 'ubs-ozel';
  const r = await gir({ password: 'yanlis', sites: { ubs: 'ubs-ozel' }, ortam: true });
  assert.deepEqual([r.ana, r.saved, r.ortam, r.results.ubs.ok, r.results.uzak.rejected], [true, true, false, true, true]);
  assert.equal(pencere.acildi + pencere.hazir, 0);
  assert.equal(credentials.get().password, '');
  okul.sifreler.length = 0;
  assert.equal(await autologin.relogin('uzak'), false);
  assert.equal((await call('login?site=uzak', {})).code, 403);
  assert.equal((await gir()).results.uzak?.rejected, true);
  assert.ok(okul.sifreler.every(x => x === 'ubs:ubs-ozel'));
  okul.sifreler.length = 0;
  const d = await gir({ password: PASSWORD, sites: { ubs: 'ubs-ozel' } });
  assert.ok(d.results.uzak.ok && !d.results.ubs);
  assert.deepEqual(giden(), [`piazza:${PASSWORD}`, `uzak:${PASSWORD}`, `webmail:${PASSWORD}`]);
});

test('okulda değişen Ortam şifresi: reddedildikten sonra yeniden gönderilmez, hata Ortam şifresinin altına düşer', async () => {
  await gir({ password: PASSWORD });
  for (const s of HEPSI) okul.passwords[s] = 'okulda-degisti';
  assert.equal((await gir()).ana, true);
  okul.sifreler.length = 0;
  const r = await gir();
  assert.deepEqual([r.ana, r.saved, okul.sifreler], [true, false, []]);
  assert.ok(HEPSI.every(s => r.results[s].rejected));
  assert.equal((await gir({ password: 'okulda-degisti' })).ana, false);
  assert.deepEqual(settings.get().sifreRed, []);
});

test('siteye ulaşılamaması şifre hatası sayılmaz', async () => {
  await gir({ password: PASSWORD });
  okul.down.add('ubs');
  const r = await gir({ sites: { ubs: 'ubs-ozel' } });
  assert.ok(r.results.ubs.error && !r.results.ubs.rejected);
  assert.deepEqual([r.saved, r.ana, credentials.get().sites], [false, false, undefined]);
  assert.deepEqual((await call('account?fast=1')).body.blocked, []);
});

test('UZAKYDB şifresi yazılınca kaydedilir, siteye ekranı açılana kadar girilmez', async () => {
  okul.passwords.uzakydb = 'ydb';
  await gir({ password: PASSWORD });
  okul.log.length = 0;
  const r = await gir({ sites: { uzakydb: 'ydb' } });
  assert.deepEqual([r.saved, r.results, r.ortam], [true, { uzakydb: { ok: false, later: true } }, false]);
  assert.equal(okul.count(GIRIS_DISI('yok')), 0);
  assert.equal((await call('login?site=uzakydb', {})).code, 200);
  assert.deepEqual(giden().filter(x => /^uzakydb/.test(x)), ['uzakydb:ydb']);
});

test('UBS penceresinde yazılan başka hesap öbür sitelerde denenmez', async () => {
  await gir({ password: PASSWORD });
  okul.sifreler.length = 0;
  okul.captcha = true;
  okul.live.ubs.add('u1');
  pencere.cookies = [{ name: 'ASP.NET_SessionId', value: 'u1' }];
  pencere.typed = { user: 'baska@etu.edu.tr', password: 'ubs-sifresi' };
  await call('login?site=ubs', {});
  assert.deepEqual(giden(), []);
  assert.equal(credentials.get().email, EMAIL);
});
