// Ders Bilgisi: arama, dersin sayfası, Ortam geçmişinin kaydı ve ders verisi gönderme (sahte okul siteleriyle)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { okul, pencere, EMAIL, PASSWORD } from './sahte-okul.mjs';

const { handleApi } = await import('../server/api.mjs');
const gecmis = await import('../server/ders-gecmisi.mjs');
const { hazirla } = await import('../server/ders-katki.mjs');
const dersler = await import('../server/dersler.mjs');
const call = async (path, body) => {
  const r = await handleApi({ method: body ? 'POST' : 'GET', url: new URL('http://localhost/api/' + path), cookie: '', readBody: async () => Buffer.from(JSON.stringify(body ?? {})) });
  return { ...r, body: typeof r.body === 'string' ? JSON.parse(r.body) : r.body };
};
const e = encodeURIComponent;

test('ders arama ve ders sayfası girişsiz çalışır, okula istek gitmez', async () => {
  for (const k of ['BIL211', 'bil 211', 'BİL 211']) assert.equal((await call('ders?kod=' + e(k))).body.kod, 'BİL 211');
  const d = (await call('ders?kod=BIL211')).body;
  assert.ok(d.donemler.length && d.durum.B.s === 'b' && d.guncel);
  assert.equal((await call('ders?kod=ZZZ999')).code, 404);
  assert.equal((await call('ders?kod=' + e('BİL 362L'))).body.ana, 'BİL 362');
  assert.equal((await call('ders-ara?q=bil211')).body.sonuc[0].kod, 'BİL 211');
  assert.deepEqual((await call('ders-ara?q=')).body, { sonuc: [], benim: [] });
  const y = (await call('ders-ara?acilmayan=1&q=' + e('bil 211'))).body;
  assert.equal(y.toplam, 1);
  assert.deepEqual(y.sonuc[0].beklenen, { mevsim: 'Bahar', s: 'b' });
  assert.equal((await call('ders-ara?acilmayan=1&q=mat101')).body.toplam, 0);
  assert.ok((await call('ara?q=' + e('bil 211'))).body.sonuc.some(x => x.g === 'dersbilgi' && x.h === '#/ekstra/ders/' + e('BİL 211')));
  assert.equal(okul.log.length, 0);
});

test('Ortam geçmiş satırı: dönem anahtarı, ortalama, dağılım', () => {
  const s = (y, d, o = {}) => gecmis.satir({ 'Öğretim Yılı': y, 'Öğretim Dönemi': d, ...o });
  assert.deepEqual(s('2025', 'Bahar', { AA: '3', FF: '2', 'Geçme Ortalaması': '2,10' }), ['2025B', { ort: 2.1, d: [3, 0, 0, 0, 0, 0, 0, 2] }]);
  assert.deepEqual(s('2024', 'GÜZ', { 'Geçme Ortalaması': '-' }), ['2024G', {}]);
  assert.deepEqual(s('2024-2025', 'Yaz', { 'Geçme Ortalaması': 'CB' }), ['2024Y', { ort: 'CB' }]);
  assert.equal(s('', 'Bahar'), null);
  assert.deepEqual(gecmis.hocaEkle(['HÜSEYİN MERDAN'], ['Prof. Dr. Hüseyin Merdan', 'Ömer Akın']), ['HÜSEYİN MERDAN', 'Ömer Akın']);
});

const BASLIK = ['Öğretim Yılı', 'Öğretim Dönemi', 'AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FF', 'Başarısızlık', 'Geçme Ortalaması'];
const sayfalar = () => ({
  '/derslerim': '<div id="kt_content"><p><a href="https://ortam.etu.edu.tr/derslerim/71">BİL 211.1</a> Bilgisayar Programlama II</p><p><a href="/derslerim/72">ZZT 123.2</a> Deneme Dersi</p></div>',
  '/derslerim/71': `<div id="kt_content">1. Şube Kredi 4 <p>Dr. Ayşe ÖRNEK <a href="mailto:a@etu.edu.tr">a@etu.edu.tr</a></p><table><thead><tr>${BASLIK.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>
    <tr>${['2024', 'Güz', 5, 4, 3, 2, 1, 0, 0, 6, '%29', '2,85'].map(x => `<td>${x}</td>`).join('')}</tr></tbody></table></div>`,
  '/derslerim/72': `<div id="kt_content"><table><thead><tr>${BASLIK.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody><tr>${['2023', 'Bahar', 1, 0, 0, 0, 0, 0, 0, 0, '%0', '4'].map(x => `<td>${x}</td>`).join('')}</tr></tbody></table></div>`,
  '/bilgilerim/not-goruntuleme': `<div id="kt_content"><div id="home"><div class="card"><div class="card-title">2025-2026 Bahar</div><table><thead><tr><th>Ders Kodu</th><th>Harf Notu</th></tr></thead><tbody><tr><td>BİL 211</td><td></td></tr><tr><td>ZZT 123</td><td></td></tr></tbody></table></div></div></div>`,
});

test('Ortam\'daki geçmiş yalnızca istenince alınır, ders sayfasına işlenir, önbellek silinse de kalır, hesap değişince silinir', async () => {
  okul.live.ortam.add('o1'); pencere.cookies = [{ name: 'ci_session', value: 'o1' }];
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  await call('login?site=ortam', {});
  okul.ortam = sayfalar();
  assert.equal((await call('ders?kod=BIL211')).body.donemler.some(x => x.donem === '2024G'), false);
  assert.equal(okul.count(/ortam \/derslerim/), 0);
  await call('notlar');
  const r = await call('ders-gecmisim', {});
  assert.equal(r.code, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.satirlar.find(x => x.donem === '2024G'), { kod: 'BİL 211', donem: '2024G', h: [], ort: 2.85, d: [5, 4, 3, 2, 1, 0, 0, 6] });
  assert.equal(okul.count(/ortam \/derslerim\/7/), 2);
  await call('ders-gecmisim', {});
  assert.equal(okul.count(/ortam \/derslerim\/7/), 2);                      // ikinci kez istenmez
  const d = (await call('ders?kod=BIL211')).body, g = d.donemler.find(x => x.donem === '2024G');
  assert.equal(g.ort, 2.85);
  assert.equal(d.durum.G.s, 'o');                                           // çizelgede yok ama daha önce açılmış
  assert.deepEqual(d.donemler.find(x => x.donem === '2025B').hocalar, ['Dr. Ayşe ÖRNEK']);
  assert.equal(dersler.ders('BİL 211').donemler.some(x => x.donem === '2024G'), false);      // veri seti değişmez
  assert.equal((await call('ders?kod=ZZT123')).body.ad, 'Deneme Dersi');                      // veri setinde olmayan ders kayıttan gösterilir
  assert.ok(fs.existsSync('.cache/ders-gecmisi.json') && !fs.readFileSync('.cache/ders-gecmisi.json').includes('2024G'));   // şifreli
  await call('logout', { site: 'ortam' });                                                     // Ortam'ın önbelleği silinir, kayıt kalır
  assert.equal((await call('ders?kod=BIL211')).body.donemler.find(x => x.donem === '2024G').ort, 2.85);
  await call('account/login', { email: 'baska@etu.edu.tr', password: PASSWORD, remember: false });
  assert.equal(fs.existsSync('.cache/ders-gecmisi.json'), false);
  assert.equal((await call('ders?kod=BIL211')).body.donemler.some(x => x.donem === '2024G'), false);
});

test('ders verisi gönderme: denetim, önizleme ve giden metin aynı', async () => {
  const s = { kod: 'bil211', donem: '2025B', h: 'Ayşe ÖRNEK, Ali Uzun', ort: '2,1', d: ['3', '', '1', '0', '0', '0', '0', '2'], not: '' };
  const m = hazirla([s, { kod: 'yap 101', donem: '', not: 'Kredisi\n4 olmalı' }], 'ETÜ Ortam 9.9');
  assert.deepEqual(m.json, { 'BİL 211': { '2025B': { h: ['Ayşe ÖRNEK', 'Ali Uzun'], ort: 2.1, d: [3, 0, 1, 0, 0, 0, 0, 2] } } });
  assert.deepEqual(JSON.parse(m.metin.slice(m.metin.indexOf('{'), m.metin.lastIndexOf('}') + 1)), m.json);
  assert.ok(m.metin.split('\n').every(x => x.length < 200) && m.metin.includes('Kredisi 4 olmalı'));
  for (const [kotu, re] of [[{ kod: '' }, /1\. satır: ders kodunu/], [{ kod: 'BİL 211' }, /dönem seç/], [{ ...s, donem: '1990B' }, /dönem geçersiz/], [{ ...s, donem: '' }, /dönemi seç/],
    [{ ...s, ort: '5' }, /0 ile 4/], [{ ...s, d: ['x', 1, 1, 1, 1, 1, 1, 1] }, /öğrenci sayıları/], [{ ...s, h: '<b>x</b>' }, /hoca adını/]]) assert.throws(() => hazirla([kotu]), re);
  assert.throws(() => hazirla([]), /En az/);
  assert.throws(() => hazirla(Array(151).fill(s)), /en çok/);

  const on = await call('ders-katki', { satirlar: [s] });
  assert.equal(on.code, 200);
  assert.equal(okul.giden.length, 0);
  assert.equal((await call('ders-katki', { satirlar: [{ kod: '?' }], onizle: false })).code, 400);
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  assert.equal((await call('ders-katki', { satirlar: [s], onizle: false })).code, 200);
  assert.equal(okul.giden[0].metin, on.body.metin);
  assert.match(okul.giden[0].konu, /· Ders bilgisi\] BİL 211$/);
  assert.match((await call('feedback', { text: 'Merhaba dünya' })).body.error, /Az önce/);                    // aynı bekleme süresi
});

test('dönem programı: eksik dersler var, derslik yok', async () => {
  const p = (await import('../server/program.mjs')).get(), k = new Set(p.courses.map(c => c.c));
  for (const c of ['YAP 495', 'GİT 221', 'BİL 264']) assert.ok(k.has(c), c);
  assert.ok(p.courses.every(c => c.s.every(s => s.m.every(m => m.length === 3))));
});

test('lisansüstü ders aranır ve işaretlidir, planda önerilmez', async () => {
  const d = await import('../server/dersler.mjs');
  assert.equal(d.ara('BİL 504')[0].lisansustu, true);
  assert.equal(d.ders('BİL 504').lisansustu, true);
  assert.equal(d.ders('ALM 001').lisansustu, undefined);
  assert.deepEqual(d.planAra('BİL 504'), []);
  assert.ok(d.planAra('BİL 331').length);
  const liste = new Set(d.veri().bolumler.flatMap(b => b.surumler.flatMap(s => s.havuz.flatMap(h => h.dersler))));
  for (const b of d.veri().bolumler) for (const tip of ['BSD', 'FSD', 'ÜSD', 'SSD']) for (const l of d.adaylar({ ...b, donemler: b.surumler[0]?.donemler ?? [], havuz: [] }, tip)) for (const k of l.dersler)
    assert.ok(!d.veri().dersler[k].l || liste.has(k), `${b.ad} ${tip} ${k}`);
});
