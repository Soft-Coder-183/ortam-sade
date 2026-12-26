// Çekirdek uçları: ders planı, hesap değişimi, hata freni, takvim hatırlatması (sahte okul siteleriyle)
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { okul, pencere, EMAIL, PASSWORD } from './sahte-okul.mjs';

const { handleApi } = await import('../server/api.mjs');
const fren = await import('../server/istemci.mjs');
const call = async (path, body) => {
  const r = await handleApi({ method: body ? 'POST' : 'GET', url: new URL('http://localhost/api/' + path), cookie: '', readBody: async () => Buffer.from(JSON.stringify(body ?? {})) });
  return { ...r, body: typeof r.body === 'string' ? JSON.parse(r.body) : r.body };
};
beforeEach(() => okul.reset());

test('ilk girişte Ortam penceresi yavaş siteyi beklemeden, bir kez açılır', async () => {
  okul.yavas = { piazza: 400 };
  okul.live.ortam.add('o1'); pencere.cookies = [{ name: 'ci_session', value: 'o1' }];
  const t0 = Date.now();
  const r = await call('account/login', { email: EMAIL, password: PASSWORD, remember: false, ortam: true });
  assert.ok(Date.now() - t0 >= 400 && pencere.an - t0 < 300, `pencere ${pencere.an - t0} ms`);
  assert.equal(r.body.results.piazza.ok, true);
  assert.deepEqual(pencere.fill, { user: EMAIL, password: PASSWORD });
  assert.equal((await call('login?site=ortam', {})).code, 200);
  assert.equal(pencere.acildi, 1);
  await call('login?site=ortam', {});
  assert.equal(pencere.acildi, 2);                 // sonraki giriş isteği yeni pencere açar
});

test('şifre hiçbir sitede kabul edilmezse ya da istenmezse Ortam penceresi açılmaz', async () => {
  await call('account/login', { email: EMAIL, password: 'yanlis', remember: false, ortam: true });
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  assert.equal(pencere.acildi, 0);
});

test('cihazda başka öğrencinin verisi varken pencere erken açılmaz (çerezleri temizlenecek)', async () => {
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  await call('account/login', { email: 'ucuncu@etu.edu.tr', password: PASSWORD, remember: false, ortam: true });
  assert.equal(pencere.acildi, 0);
  assert.equal(pencere.hazir, 1);
  await call('login?site=ortam', {});
  assert.equal(pencere.fill.user, 'ucuncu@etu.edu.tr');
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
});

test('ders planı Ortam kapalıyken de transkriptle gelir ve nedenini söyler', async () => {
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  const r = await call('plan');
  assert.equal(r.code, 200);
  assert.equal(r.body.attempts.length, 2);
  assert.equal(r.body.curriculumLogin, true);
});

test('başka öğrenci girince öncekinin kayıtlı verisi gösterilmez', async () => {
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  await call('plan');
  okul.log.length = 0;
  await call('account/login', { email: 'baska@etu.edu.tr', password: PASSWORD, remember: false });
  const r = await call('plan');
  assert.equal(r.headers['X-Cached-At'], undefined);
  assert.ok(okul.count(/GET ubs \/Ogrenci\/Ogr0204/) >= 1);
});

test('okula hiç ulaşılamazsa bilgiler "kaydedildi" sayılmaz', async () => {
  await call('account/forget', {});
  for (const s of ['ubs', 'uzak', 'webmail', 'piazza']) okul.down.add(s);
  const r = await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  assert.equal(r.body.saved, false);
  assert.ok(Object.values(r.body.results).every(x => !x.rejected));
  assert.equal((await call('account?fast=1')).body.email, null);
});

test('fren: çevrimdışıyken ara en çok 30 sn, 5xx yanıtında uzar', () => {
  let now = 1e6;
  for (let i = 0; i < 12; i++) { fren.after('cevrimdisi', false, now, true); now += 60_000; }
  fren.after('cevrimdisi', false, now, true);
  fren.before('cevrimdisi', now + 30_000);
  for (let i = 0; i < 12; i++) fren.after('bozuk', false, now);
  assert.throws(() => fren.before('bozuk', now + 20 * 60_000));
});

test('takvim hatırlatması, penceresi dışındaki tarihler varken de gelir', async () => {
  const notify = await import('../server/notify.mjs');
  const gun = 86_400_000, trh = t => new Date(t).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: 'long', year: 'numeric' });
  okul.takvim = [[trh(Date.now() + 60 * gun), 'Derslerin son günü'], [trh(Date.now() + 2 * gun), 'Dersten vazgeçme']];
  const r = await notify.checkNow();
  assert.ok(r.items.some(n => n.source === 'takvim' && /Dersten vazgeçme/.test(n.text)), JSON.stringify(r.items));
});
