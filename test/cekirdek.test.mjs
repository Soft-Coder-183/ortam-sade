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
  assert.equal((await notify.list()).settings.takvim, false);                       // varsayılan kapalı
  assert.equal((await notify.checkNow()).items.some(n => n.source === 'takvim'), false);
  await notify.setSettings({ takvim: true });
  const r = await notify.checkNow();
  assert.ok(r.items.some(n => n.source === 'takvim' && /Dersten vazgeçme/.test(n.text)), JSON.stringify(r.items));
});

test('bildirim ayarları: eski kayıttaki "açık" kapatılır, kullanıcının seçimi kalır; 1 haftadan eski bildirim görünmez', async () => {
  const vault = await import('../server/vault.mjs'), gun = 86_400_000, once = await vault.read('.cache/notify.json');
  const n = (k, t, ek = {}) => ({ key: k, source: 'uzak', course: 'BIL214', courseName: 'x', text: k, read: false, t, ...ek });
  const kayit = { seen: {}, last: {}, settings: { toast: true, mail: true, takvim: true }, items: [n('yeni', Date.now() - gun), n('eski', Date.now() - 8 * gun), n('gec', Date.now(), { at: Date.now() - 9 * gun })] };
  const ac = async (k, ad) => { await vault.write('.cache/notify.json', k); return (await import('../server/notify.mjs?' + ad)).list(); };
  const a = await ac(kayit, 'eski');
  assert.deepEqual([a.items.map(x => x.key), a.unread, a.byCourse.BIL214, a.settings.takvim, a.settings.mail], [['yeni'], 1, 1, false, true]);
  assert.equal(a.settings.sinav, true);                                               // sınavlar ayrı ayar, açık
  assert.equal((await ac({ ...kayit, takvimSecildi: true }, 'secili')).settings.takvim, true);
  const kapali = (await ac({ ...kayit, settings: { toast: true, mail: true, takvim: false } }, 'kapali')).settings;
  assert.deepEqual([kapali.takvim, kapali.sinav], [false, false]);                    // ortak anahtarı kapatmış olan
  await vault.write('.cache/notify.json', once ?? {});
});

test('hesap: kayıtlı şifreyi kabul eden siteler ayrı bildirilir', async () => {
  okul.reset();
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  const a = (await call('account?fast=1')).body;
  assert.ok(a.sifreOk.includes('uzak') && a.sifreOk.includes('ubs') && !a.sifreOk.includes('uzakydb'));
  for (const s of ['uzak', 'ubs', 'webmail', 'piazza']) { okul.passwords[s] = 'okulda-degisti'; okul.expire(s); }
  for (const s of ['uzak', 'ubs', 'webmail', 'piazza']) assert.equal((await call('login?site=' + s, {})).code, 403);
  const b = (await call('account?fast=1')).body;
  assert.deepEqual([b.sifreOk, b.blocked.includes('uzak')], [[], true]);
  await call('account/forget', {});
});

test('sınav hatırlatması takvimden ayrı: takvim kapalıyken gelir, kendi ayarı kapalıyken Ortam sorulmaz', async () => {
  const notify = await import('../server/notify.mjs'), ortam = await import('../server/ortam.mjs');
  okul.reset();
  okul.live.ortam.add('o1'); pencere.cookies = [{ name: 'ci_session', value: 'o1' }];
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  await call('login?site=ortam', {});
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(Date.now() + 5 * 3600_000).map(x => [x.type, x.value]));
  const bas = ['Ders Kodu', 'Ders Adı', 'Tarih', 'Başlangıç', 'Bitiş', 'Derslik'];
  okul.ortam = { '/final-takvimim': `<div id="kt_content"><table><thead><tr>${bas.map(b => `<th>${b}</th>`).join('')}</tr></thead><tbody><tr>${
    ['BİL 214', 'Deneme', `${p.day}.${p.month}.${p.year}`, `${p.hour}:${p.minute}`, '23:59', '101'].map(b => `<td>${b}</td>`).join('')}</tr></tbody></table></div>` };
  assert.equal((await ortam.exams()).exams.length, 1);
  const say = r => r.items.filter(n => n.courseName === 'Sınav').length;
  await notify.setSettings({ takvim: false, sinav: false });
  okul.log.length = 0;
  assert.equal(say(await notify.checkNow()), 0);
  assert.equal(okul.count(/ortam .*takvimim/), 0);
  await notify.setSettings({ sinav: true });
  const r = await notify.checkNow();
  assert.deepEqual([say(r), r.settings.takvim], [1, false]);
  assert.equal(say(await notify.checkNow()), 1);                                      // yinelenmez
  await call('account/forget', {});
  okul.reset();
});

test('hatırlatma ayarı kapatılınca kutuda bekleyen de gitmez; öbür süreç eski ayarı geri yazmaz', async () => {
  const vault = await import('../server/vault.mjs'), D = '.cache/notify.json', once = await vault.read(D);
  const n = (id, ek) => ({ id, key: id, t: Date.now(), text: id, title: 'x', link: '', read: true, ...ek });
  const takvim = n('t', { source: 'takvim', courseName: 'Akademik Takvim' }), sinav = n('s', { source: 'takvim', courseName: 'Sınav' }), uzak = n('u', { source: 'uzak', courseName: 'x' });
  const kayit = { seen: {}, items: [], last: {}, takvimSecildi: true, settings: { toast: false, mail: true, takvim: true, sinav: true }, outbox: [takvim, sinav, uzak] };
  await vault.write(D, kayit);
  const arka = await import('../server/notify.mjs?arka'), on = await import('../server/notify.mjs?on');
  await arka.list(); await on.list();                                                   // iki süreç de eski ayarı belleğe aldı
  await on.setSettings({ takvim: false });
  await arka.flushMail();                                                               // hesap yok: gönderilemez, kutu ayıklanıp yazılır
  const d = await vault.read(D);
  assert.deepEqual([d.settings.takvim, d.settings.sinav, d.outbox.map(x => x.id)], [false, true, ['s', 'u']]);
  await vault.write(D, once ?? {});
});

test('bütünleme takvimi finaller bitmeden açılırsa kalan finaller gösterilir, bitince bütünleme', async () => {
  const ortam = await import('../server/ortam.mjs');
  okul.reset();
  okul.live.ortam.add('o1'); pencere.cookies = [{ name: 'ci_session', value: 'o1' }];
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  await call('login?site=ortam', {});
  const gun = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-GB', { timeZone: 'Europe/Istanbul' }).replaceAll('/', '.');
  const sayfa = (...g) => `<div id="kt_content"><table><thead><tr>${['Ders Kodu', 'Ders Adı', 'Tarih', 'Başlangıç', 'Bitiş'].map(b => `<th>${b}</th>`).join('')}</tr></thead><tbody>${
    g.map(n => `<tr>${['BİL 214', 'Deneme', gun(n), '10:00', '12:00'].map(b => `<td>${b}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  let saat = Date.now();
  const simdi = Date.now;
  const sec = async o => { okul.ortam = o; saat += 40 * 60_000; Date.now = () => saat; try { return (await ortam.exams()).active?.kind; } finally { Date.now = simdi; } };   // sayfa belleği dolsun
  assert.equal(await sec({ '/final-takvimim': sayfa(-2, 3), '/butunleme-takvimim': sayfa(9) }), 'final');
  assert.equal(await sec({ '/final-takvimim': sayfa(-9, -3), '/butunleme-takvimim': sayfa(3) }), 'butunleme');
  assert.equal(await sec({ '/final-takvimim': sayfa(-9, -3), '/butunleme-takvimim': sayfa(-1, 2) }), 'butunleme');
  assert.equal(await sec({ '/ara-sinav-takvimim': sayfa(2), '/final-takvimim': sayfa(20) }), 'ara');
  okul.ortam = {};
  await call('account/forget', {});
});
