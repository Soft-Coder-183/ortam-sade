// Giriş ve oturum davranışı (sahte okul siteleriyle; gerçek siteye istek gitmez): npm test
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { okul, pencere, EMAIL, PASSWORD } from './sahte-okul.mjs';

const session = await import('../server/session.mjs');
const autologin = await import('../server/autologin.mjs');
const credentials = await import('../server/credentials.mjs');
const planner = await import('../server/plan.mjs');
const ubs = await import('../server/ubs.mjs');

const me = { email: EMAIL, password: PASSWORD };
beforeEach(() => { okul.reset(); });

test('UBS oturumu düşünce (timeout.aspx) yeniden girilir, plan dolu gelir', async () => {
  assert.equal((await autologin.loginAll(me, false)).results.ubs.ok, true);
  okul.expire('ubs');
  okul.log.length = 0;
  const p = await planner.plan();
  assert.equal(p.attempts.length, 2);
  assert.equal(p.current[0].code, 'BİL 214');
  assert.equal(okul.count(/POST ubs \/login\.aspx/), 1);
});

test('UBS: "Session expired" sayfası hiçbir ekranda içerik sayılmaz', async () => {
  await autologin.loginAll(me, false);
  await credentials.forget();
  okul.expire('ubs');
  await assert.rejects(ubs.page('/Ogrenci/Ogr0100/Default.aspx'), session.LoginRequired);
  assert.equal(session.knownAlive('ubs'), false);
});

test('oturum düşünce aynı anda gelen istekler tek girişle toparlanır', async () => {
  await autologin.loginAll(me, false);
  okul.expire('uzak');
  okul.log.length = 0;
  const pages = await Promise.all(['/a', '/b', '/c', '/d'].map(p => session.getPage('uzak', p)));
  assert.ok(pages.every(p => /Kontrol paneli/.test(p)));
  assert.equal(okul.count(/POST uzak \/login/), 1);
});

test('girişler: hepsi kabul edilir; yanlış şifre reddedilir ve kaydedilmez', async () => {
  const ok = await autologin.loginAll(me, false);
  assert.deepEqual(Object.entries(ok.results).filter(([, x]) => !x.ok).map(([s]) => s), ['uzakydb']);
  await credentials.forget();
  const bad = await autologin.loginAll({ ...me, password: 'yanlis' }, false);
  assert.equal(bad.saved, false);
  assert.ok(['webmail', 'uzak', 'ubs', 'piazza'].every(s => bad.results[s].rejected));
  assert.equal(credentials.get(), null);
});

test('siteye özel şifre yalnızca o sitede kullanılır', async () => {
  okul.passwords.piazza = 'baska';
  assert.equal((await autologin.loginAll(me, false)).results.piazza.rejected, true);
  const r = await autologin.loginAll({ ...me, sites: { piazza: 'baska' } }, false);
  assert.ok(['webmail', 'uzak', 'ubs', 'piazza'].every(s => r.results[s].ok));
});

test('arka planda süren eski şifreli giriş yeni şifrenin sonucunu bozmaz', async () => {
  okul.delay = 20;
  const old = autologin.loginSite('ubs', { ...me, password: 'eski' });
  const fresh = autologin.loginSite('ubs', me);
  assert.equal((await old).rejected, true);
  assert.equal((await fresh).ok, true);
});

test('Ortam penceresi: giriş yapılmadan kapanırsa "girildi" denmez, yapılırsa oturum açılır', async () => {
  pencere.cookies = [{ name: 'ci_session', value: 'anonim' }];
  await assert.rejects(session.login('ortam'), /giriş yapılmadan/);
  okul.live.ortam.add('acik');
  pencere.cookies = [{ name: 'ci_session', value: 'acik' }];
  assert.equal((await session.login('ortam')).ok, true);
  assert.match(await session.getPage('ortam', '/bilgilerim'), /Ortam/);
});

test('kayıtlı profildeki eski çerez, düşen oturumun yerine geçmez', async () => {
  okul.live.ortam.add('profil');
  pencere.cookies = [{ name: 'ci_session', value: 'profil' }];
  await session.login('ortam');
  okul.expire('ortam');
  pencere.profil = [{ name: 'ci_session', value: 'eski' }];
  await assert.rejects(session.getPage('ortam', '/x'), session.LoginRequired);
  assert.equal(session.cookie('ortam', 'ci_session'), 'profil');
});
