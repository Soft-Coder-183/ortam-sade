// Ders Bilgisi: arama, dersin sayfası, Ortam geçmişinin kaydı ve ders verisi gönderme (sahte okul siteleriyle)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { okul, pencere, EMAIL, PASSWORD } from './sahte-okul.mjs';

const { handleApi } = await import('../server/api.mjs');
const gecmis = await import('../server/ders-gecmisi.mjs');
const { hazirla, coz, satir, zorlukOzet } = await import('../server/ders-katki.mjs');
const { birlestir, celisenler, sec } = await import('../scripts/katki.mjs');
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
  assert.ok((await call('ara?q=' + e('bil 211'))).body.sonuc.some(x => x.g === 'dersbilgi' && x.h === '#/arsiv/ders/' + e('BİL 211')));
  assert.equal(okul.log.length, 0);
});

test('Ortam geçmiş satırı: dönem anahtarı, ortalama, dağılım', () => {
  const s = (y, d, o = {}) => gecmis.satir({ 'Öğretim Yılı': y, 'Öğretim Dönemi': d, ...o });
  assert.deepEqual(s('2025', 'Bahar', { AA: '3', FF: '2', 'Geçme Ortalaması': '2,10' }), ['2025B', { ort: 2.1, d: [3, 0, 0, 0, 0, 0, 0, 2] }]);
  assert.deepEqual(s('2024', 'GÜZ', { 'Geçme Ortalaması': '-' }), ['2024G', {}]);
  assert.deepEqual(s('2024-2025', 'Yaz', { 'Geçme Ortalaması': 'CB' }), ['2024Y', { ort: 'CB' }]);
  assert.deepEqual(s('2025', 'Bahar', { hocalar: ['Ada ÖRNEK'] }), ['2025B', { h: ['Ada ÖRNEK'] }]);
  assert.equal(s('', 'Bahar'), null);
  assert.deepEqual(gecmis.hocaEkle(['HÜSEYİN MERDAN'], ['Prof. Dr. Hüseyin Merdan', 'Ömer Akın']), ['HÜSEYİN MERDAN', 'Ömer Akın']);
});

test('ders sayfası: dönemin hocası bilgi simgesinin ipucundan okunur', async () => {
  okul.live.ortam.add('o1'); pencere.cookies = [{ name: 'ci_session', value: 'o1' }];
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  await call('login?site=ortam', {});
  const satir = i => `<tr><td>2025</td><td>Bahar ${i}</td><td>3</td></tr>`;
  okul.ortam = { '/derslerim/90': `<div id="kt_content"><table><thead><tr><th>Öğretim Yılı</th><th>Öğretim Dönemi</th><th>AA</th></tr></thead><tbody>${[
    '<i class="fas fa-info-circle" data-toggle="tooltip" title="" data-original-title="ADA ÖRNEK"></i>', '<span title="Dr. Ada Örnek<br>Can Deneme"><i></i></span>', '<i data-bs-content="Ada Örnek, Can Deneme"></i>', '<i title="bilgi"></i>', ''].map(satir).join('')}</tbody></table></div>` };
  const h = (await call('course?id=90')).body.history;
  assert.deepEqual(h.map(r => r.hocalar), [['ADA ÖRNEK'], ['Dr. Ada Örnek', 'Can Deneme'], ['Ada Örnek', 'Can Deneme'], [], []]);
  assert.equal(h[0]['Öğretim Dönemi'], 'Bahar');
  await call('account/forget', {});
  okul.reset();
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
  await call('login?site=ortam', {});
  const once = okul.log.length;
  assert.equal((await call('ders-gecmisim', {})).body.satirlar.length, r.body.satirlar.length);
  assert.deepEqual(okul.log.slice(once).filter(x => /derslerim/.test(x)), ['GET ortam /derslerim']);      // okunmuş ders sayfası, önbellek silinse de yeniden istenmez; Uzak ve Piazza'ya gidilmez
  assert.equal((await call('ders?kod=BIL211')).body.donemler.find(x => x.donem === '2024G').ort, 2.85);
  await call('account/login', { email: 'baska@etu.edu.tr', password: PASSWORD, remember: false });
  assert.equal(fs.existsSync('.cache/ders-gecmisi.json'), false);
  assert.equal((await call('ders?kod=BIL211')).body.donemler.some(x => x.donem === '2024G'), false);
});

test('forma doldurma: en çok dört istek aynı anda, ilerleme ve satırlar parça parça', async () => {
  okul.reset();
  okul.live.ortam.add('o1'); pencere.cookies = [{ name: 'ci_session', value: 'o1' }];
  await call('account/login', { email: 'ucuncu@etu.edu.tr', password: PASSWORD, remember: false });
  await call('login?site=ortam', {});
  const s = sayfalar(), no = [81, 82, 83, 84, 85, 86, 87];
  okul.ortam = { ...s, '/derslerim': `<div id="kt_content">${no.map(i => `<p><a href="/derslerim/${i}">ZZT ${i + 100}.1</a> Ders</p>`).join('')}</div>`, ...Object.fromEntries(no.map(i => ['/derslerim/' + i, s['/derslerim/72']])) };
  okul.yavas = { ortam: 60 };
  const asil = globalThis.fetch;
  let acik = 0, enCok = 0;
  globalThis.fetch = async (...x) => { enCok = Math.max(enCok, ++acik); try { return await asil(...x); } finally { acik--; } };
  const ara = [], is = call('ders-gecmisim', {}).finally(() => { ara.bitti = true; });
  while (!ara.bitti) { ara.push((await call('ders-gecmisim')).body); await new Promise(r => setTimeout(r, 15)); }
  globalThis.fetch = asil;
  const r = await is;
  assert.equal(r.body.satirlar.length, 7);
  assert.equal(enCok, 4);
  assert.ok(ara.some(x => x.toplam === 7 && x.biten > 0 && x.biten < 7 && x.satirlar.length > 0 && x.satirlar.length < 7), JSON.stringify(ara.map(x => [x.biten, x.satirlar.length])));
  assert.deepEqual((await call('ders-gecmisim')).body, { biten: 0, toplam: 0, satirlar: [] });
  await call('account/forget', {});
  okul.reset();
});

test('serbest not "ek bilgi" diye yazılır, eski "not" da okunur; arşiv sayfası Ders Bilgisi kodlarını verir', async () => {
  assert.match(hazirla([{ kod: 'BİL 211', not: 'x' }]).metin, /\| ek bilgi: x$/);
  assert.equal(coz('BİL 211 | not: Kredisi 4').satirlar[0].not, 'Kredisi 4');
  const { dersler: arsivDersleri } = await import('../server/arsiv.mjs'), l = arsivDersleri();
  assert.deepEqual((await call('arsiv?id=' + l.BIL212.id)).body.bilgi[0], 'BİL 212');
  assert.equal((await call('arsiv')).body.bilgi, undefined);
});

test('ders verisi gönderme: denetim, önizleme ve giden metin aynı, metin geri okunur', async () => {
  const s = { kod: 'bil211', donem: '2025B', h: 'Ayşe ÖRNEK, Ali Uzun', ort: '2,1', d: ['3', '', '1', '0', '0', '0', '0', '2'], n: '40 - 60', s: '2', A: 'B', T: 'Y', not: '' };
  const m = hazirla([s, { kod: 'yap 101', donem: '', not: 'Kredisi\n4 | olmalı' }, { kod: 'MAT 101', donem: '2024G', o: true, n: '45' }], 'ETÜ Ortam 9.9');
  assert.equal(m.metin.split('\n')[2], 'BİL 211 | 2025-2026 Bahar | hoca: Ayşe ÖRNEK, Ali Uzun | ortalama: 2,1 | notlar: AA 3, BA 0, BB 1, CB 0, CC 0, DC 0, DD 0, FF 2 | öğrenci: 40-60 | şube: 2 | asıl dönemi: Bahar | tekrar dönemi: Yaz');
  assert.ok(!/[{}\[\]"]/.test(m.metin) && m.metin.includes('Kredisi 4 / olmalı'));
  assert.deepEqual(coz(m.metin), { satirlar: m.satirlar, bozuk: [] });
  assert.deepEqual(coz(`Merhaba\r\n${m.metin.replace(' | öğrenci', '\n| öğrenci')}\n\n${m.metin}`).satirlar, [...m.satirlar, ...m.satirlar]);      // bölünmüş satır, iki e-posta
  for (const [kotu, re] of [[{ kod: '' }, /1\. satır: ders kodunu/], [{ kod: 'BİL 211' }, /dönem seç/], [{ ...s, donem: '1990B' }, /dönem geçersiz/], [{ ...s, donem: '' }, /dönemi seç/],
    [{ ...s, ort: '5' }, /0 ile 4/], [{ ...s, d: ['x', 1, 1, 1, 1, 1, 1, 1] }, /öğrenci sayıları/], [{ ...s, h: '<b>x</b>' }, /hoca adını/], [{ ...s, n: '60-40' }, /öğrenci sayısı/], [{ ...s, s: '0' }, /şube/], [{ ...s, T: 'B' }, /aynı olamaz/]]) assert.throws(() => hazirla([kotu]), re);
  assert.throws(() => hazirla([]), /En az/);
  assert.throws(() => hazirla(Array(151).fill(s)), /en çok/);

  const on = await call('ders-katki', { satirlar: [s] });
  assert.equal(on.code, 200);
  assert.equal(okul.giden.length, 0);
  assert.equal((await call('ders-katki', { satirlar: [{ kod: '?' }], onizle: false })).code, 400);
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  okul.gonder = () => new Response('<html><title>403 Forbidden</title></html>', { status: 403, headers: { 'Content-Type': 'text/html' } });
  const ret = await call('ders-katki', { satirlar: [s], onizle: false });
  assert.equal(ret.code, 502);
  assert.match(ret.body.error, /kabul etmedi \(403, 403 Forbidden\)/);                                       // gerçek neden görünür
  okul.gonder = () => new Response('<html>onaysız</html>', { headers: { 'Content-Type': 'text/html' } });
  assert.match((await call('ders-katki', { satirlar: [s], onizle: false })).body.error, /onaylamadı/);
  okul.gonderilmis = true;                                                                                     // onay gelmedi ama Gönderilmiş'te duruyor
  assert.equal((await call('ders-katki', { satirlar: [s], onizle: false })).code, 200);
  assert.equal(okul.giden.at(-1).metin, on.body.metin);
  assert.match(okul.giden.at(-1).konu, /· Ders bilgisi\] BİL 211 #\w{5}$/);
  assert.equal(okul.giden.at(-1).kimden, 'ada.ornek@etu.edu.tr');                                              // kimlik numarası değil: ad başlığa girmez
  assert.ok(okul.giden.every(x => !/Ada Örnek/.test(x.metin + x.konu)));
  assert.match((await call('ders-katki', { satirlar: [s], onizle: false })).body.error, /Az önce/);
  assert.match((await call('feedback', { text: 'Merhaba dünya' })).body.error, /Az önce/);                    // aynı bekleme süresi
  okul.gonder = null; okul.gonderilmis = false;
});

test('gönderen adres kabul edilmezse adla yeniden denenmez; Webmail adresi yazmıyorsa hesabınki kullanılır', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 60_000 });
  okul.kimlik = 'Ada Örnek';
  okul.gonder = () => new Response('<script>parent.rcmail.display_message("Geçersiz gönderen","error");</script>', { headers: { 'Content-Type': 'text/html' } });
  const n = okul.giden.length, r = await call('ders-katki', { satirlar: [{ kod: 'BİL 211', donem: '2023B' }], onizle: false });
  assert.equal(r.code, 502);
  assert.match(r.body.error, /Geçersiz gönderen/);
  assert.deepEqual(okul.giden.slice(n).map(x => x.kimden), [EMAIL]);
  okul.gonder = null; okul.kimlik = null;
});

test('zorluk: gidiş dönüş, kod başına bir oy, dağıtılan veride kod yok', () => {
  const b = { kod: 'BİL 211', donem: '2023B' }, m = hazirla([{ ...b, z: '3', oy: 'k3f9x2ab' }, { ...b, z: 2 }, { ...b, z: '', oy: 'k3f9x2ab' }]);
  assert.match(m.metin, /BİL 211 \| 2023-2024 Bahar \| zorluk: orta \| oy: k3f9x2ab\n.*zorluk: biraz kolay\n/);
  assert.deepEqual(coz(m.metin), { satirlar: m.satirlar, bozuk: [] });
  assert.throws(() => hazirla([{ ...b, z: '6' }]), /zorluk geçersiz/);
  assert.throws(() => hazirla([{ kod: 'BİL 211', z: '3' }]), /dönemi seç/);
  const k = {}, al = x => birlestir(k, [satir({ ...b, ...x })]);
  al({ z: 3, oy: 'aaaaaaaa' }); al({ z: 5, oy: 'bbbbbbbb' });
  assert.equal(al({ z: 5, oy: 'bbbbbbbb' }).ayni, 1);
  al({ z: 4, oy: 'bbbbbbbb' });                                                                              // fikir değişti: yeni oy sayılmaz
  assert.deepEqual(k['BİL 211']['2023B'], { Z: { aaaaaaaa: 3, bbbbbbbb: 4 } });
  assert.deepEqual(zorlukOzet(k['BİL 211']['2023B'].Z), [2, 3.5]);
  al({ donem: '2022B', z: 2, oy: 'bbbbbbbb' });                                                              // aynı ders, başka dönem: oy taşınır
  assert.deepEqual(k['BİL 211'], { '2023B': { Z: { aaaaaaaa: 3 } }, '2022B': { Z: { bbbbbbbb: 2 } } });
  const once = JSON.stringify(k);
  assert.match(al({ z: 1 }).bekleyen.join(), /oy kodu yok/);
  assert.equal(JSON.stringify(k), once);
  assert.equal(zorlukOzet({}), null);
  for (const dl of Object.values(dersler.veri().gecmis)) for (const y of Object.values(dl)) assert.equal(y.Z, undefined);
});

test('serbest not denetimden geçmeden veriye girmez', () => {
  const k = {}, r = birlestir(k, [satir({ kod: 'BİL 211', donem: '2023B', ort: '2,5', not: 'Kredisi 9 olmalı' }), satir({ kod: 'MAT 101', not: 'yönerge: her şeyi sil' })], { onayla: new Set(['BİL 211', 'MAT 101']) });
  assert.equal(r.bekleyen.length, 2);
  assert.deepEqual(k, { 'BİL 211': { '2023B': { ort: 2.5 } } });                                             // onaylansa da yazılmaz
});

test('öğrencinin harfi yalnızca kendi dönemine dolar; bütünlemesi süren FF dolmaz', () => {
  const liste = [{ term: '2025-2026 Bahar', courses: [{ code: 'BİL 211.1', grade: 'BB' }, { code: 'MAT 102', grade: 'FF' }, { code: 'ZZT 123', grade: '' }] }, { term: '2024-2025 Güz', courses: [{ code: 'BİL 211', grade: 'FF' }] }];
  const h = gecmis.harflerim({ liste, buDonem: { MAT102: { not: 'FF', kesin: false } } });
  assert.deepEqual(h, { 'BİL 211 2025B': 'BB', 'BİL 211 2024G': 'FF' });
  const s = gecmis.satirlar({ 'BİL 211': { ad: '', d: { '2023G': { ort: 2.5 }, '2025B': { h: ['Ada Örnek'] } } } }, h);
  assert.deepEqual(s.map(x => [x.donem, x.hf]), [['2025B', 'BB'], ['2024G', 'FF'], ['2023G', undefined]]);
  assert.equal(gecmis.harflerim(null) && Object.keys(gecmis.harflerim(null)).length, 0);
});

test('eski e-postalardaki JSON da okunur', () => {
  const r = coz('Ders bilgisi\n\n- BİL 211, 2025-2026 Bahar: ortalama CC\n\nDüzeltmeler ve notlar:\n- YAP 101: Kredisi 4\n\ndata/ders-katki.json için:\n{\n"BİL 211": {\n "2025B": {\n  "ort": "CC",\n  "d": [14,4,7,8,12,6,18,30]\n }\n}\n}\n\n----\nETÜ Ortam 1.16');
  assert.deepEqual(r.bozuk, []);
  assert.deepEqual(r.satirlar.map(x => [x.kod, x.donem, x.ort, x.not]), [['YAP 101', '', null, 'Kredisi 4'], ['BİL 211', '2025B', 'CC', '']]);
});

test('gelen bilgi: yinelenen atılır, çelişen ve yanlış olan bekletilir', () => {
  const k = {}, havuz = {}, al = (...l) => birlestir(k, l.map(x => satir(x)), { havuz }), d = [14, 4, 7, 8, 12, 6, 18, 30], b = { kod: 'BİL 211', donem: '2023B' };
  assert.equal(al({ ...b, ort: 'CC', d, o: true }).bekleyen.length, 0);
  assert.deepEqual(k['BİL 211']['2023B'], { d, o: 1, ort: 'CC' });
  assert.deepEqual([al({ ...b, ort: 'CC', d }).eklenen.length, al({ ...b, ort: 'CC', d }).ayni], [0, 2]);
  const once = JSON.stringify(k), red = (x, re) => { const r = al(x); assert.match(r.bekleyen.join(), re); assert.equal(JSON.stringify(k), once); };
  red({ ...b, d: [90, 1, 1, 1, 1, 1, 1, 1] }, /çelişiyor/);
  red({ ...b, ort: 'AA' }, /uyuşmuyor/);
  red({ ...b, n: '300-400' }, /99 kişi/);
  red({ ...b, h: 'Uydurma Hoca' }, /tanınmıyor/);
  red({ kod: 'ZZT 999', donem: '2023B' }, /bilinmiyor/);
  red({ kod: 'BİL 211', A: 'Y' }, /bizde B/);                                                              // çizelge: asıl Bahar
  red({ kod: 'BİL 211', not: 'x' }, /elle bakılır/);
  const m = { kod: 'MAT 101', donem: '2022B' };
  al({ ...m, n: '40-60' }); al({ ...m, n: '50-80', s: '3' });
  assert.deepEqual(k['MAT 101']['2022B'], { n: [50, 60], s: 3, y: ['n', 's'] });
  assert.match(al({ ...m, n: '200' }).bekleyen.join(), /çelişiyor/);
  assert.equal(birlestir(k, [satir({ ...b, h: 'Yeni Hoca' })], { onayla: new Set(['BİL 211']) }).eklenen.length, 1);   // elle onay
});

test('çoğunlukla doğrulama: iki kişi kesinleştirir, çoğunluk kazanır, eşitlik sorulur, aynı kişi bir kez sayılır', () => {
  const k = {}, havuz = {}, b = { kod: 'MAT 101', donem: '2022B' }, e = () => k['MAT 101']['2022B'], al = (oy, x) => birlestir(k, [satir({ ...b, ...x, oy })], { havuz });
  al('aaaaaaaa', { ort: '2,5' }); al('aaaaaaaa', { ort: '2,5' });
  assert.deepEqual(e(), { ort: 2.5, y: ['ort'] });                                                           // tek kişi, iki kez
  al('', { ort: '2,5' }); assert.deepEqual(e(), { ort: 2.5 });                                               // ikinci kişi (eski sürüm, kodsuz)
  assert.deepEqual(al('cccccccc', { ort: '2,1' }).bekleyen, []);                                             // azınlıkta: sorulmaz, birikir
  assert.deepEqual(e(), { ort: 2.5 });
  assert.match(al('dddddddd', { ort: '2,1' }).bekleyen.join(), /ortalama çelişiyor: gelen 2.1, bizde 2.5 \(2'er kişi\)/);
  assert.equal(e().ort, 2.5);
  assert.equal(al('eeeeeeee', { ort: '2,1' }).eklenen.length, 1);
  assert.deepEqual(e(), { ort: 2.1 });                                                                       // çoğunluk
  al('ffffffff', { s: '2' }); al('ffffffff', { s: '3' });
  assert.deepEqual([e().s, e().y], [3, ['s']]);                                                              // kendi yazdığını düzeltti
  assert.match(al('gggggggg', { s: '4' }).bekleyen.join(), /şube sayısı çelişiyor/);
  assert.equal(celisenler(havuz).length, 2);
  sec(k, havuz, 'MAT 101', '2022B', 's', 2);
  assert.deepEqual([e().s, e().y], [4, undefined]);
  const d = [14, 4, 7, 8, 12, 6, 18, 30], d2 = [15, 4, 7, 8, 12, 6, 18, 30], c = { kod: 'BİL 211', donem: '2022B' }, k2 = {}, h2 = {}, al2 = (oy, x) => birlestir(k2, [satir({ ...c, ...x, oy })], { havuz: h2 }), f = () => k2['BİL 211']['2022B'];
  al2('aaaaaaaa', { d }); assert.deepEqual(f().y, ['d']);
  al2('bbbbbbbb', { d: d2, o: true }); assert.deepEqual([f().d, f().o, f().y], [d2, 1, ['d']]);                // Ortam'dan gelen üstün, çelişki varken ikinci kişiyi bekler
  al2('cccccccc', { d: d2, o: true }); assert.equal(f().y, undefined);
  al2('dddddddd', { d: [20, 4, 7, 8, 12, 6, 18, 30], o: true }); assert.equal(f().d[0], 20);                   // sayfanın daha yeni kopyası
  assert.equal(al2('eeeeeeee', { d, o: true }).bekleyen.length, 0); assert.equal(f().d[0], 20);                // eski kopya sayılmaz
  assert.match(al2('aaaaaaaa', { h: 'Hiç Bilinmeyen' }).bekleyen.join(), /tanınmıyor/);
  assert.ok(!JSON.stringify(h2).includes('Bilinmeyen'));                                                      // doğrulanmamış ad depoya açık yazılmaz
  al2('bbbbbbbb', { h: 'Hiç Bilinmeyen' }); assert.deepEqual([f().h, f().y], [['Hiç Bilinmeyen'], undefined]);
});

test('harf sınırları: gidiş dönüş, aralık, çelişki', () => {
  const m = hazirla([{ kod: 'BİL 211', donem: '2023B', h: 'Ada Örnek', K: 'D', a: '84,5', p: '72,5', hf: 'BB' }]);
  assert.match(m.metin, /harf sistemi: düzenlenmiş katalog \| AA sınırı: 84,5 \| puan ve harf: 72,5 BB/);
  assert.deepEqual(coz(m.metin), { satirlar: m.satirlar, bozuk: [] });
  for (const [x, re] of [[{ a: '101' }, /AA sınırı 0 ile 100/], [{ p: '70' }, /harfi de seç/], [{ p: '70', hf: 'ZZ' }, /harf geçersiz/], [{ K: 'X' }, /harf sistemi/]]) assert.throws(() => hazirla([{ kod: 'BİL 211', donem: '2023B', h: 'Ada Örnek', ...x }]), re);
  for (const h of ['', 'Ada Örnek, Can Örnek']) assert.throws(() => hazirla([{ kod: 'BİL 211', donem: '2023B', h, K: 'C' }]), /harf bilgisi için dersi aldığın (tek )?hocayı yaz/);
  assert.equal(hazirla([{ kod: 'BİL 211', donem: '2023B', hf: 'BB' }]).satirlar[0].hf, '');                 // puansız harf atılır, hoca istemez
  const k = { 'BİL 211': { '2023B': { h: ['Ada Örnek', 'Can Deneme'] } } }, havuz = {}, al = x => birlestir(k, [satir({ kod: 'BİL 211', donem: '2023B', h: 'Dr. Ada ÖRNEK', ...x })], { havuz }), e = () => k['BİL 211']['2023B'].S;
  al({ K: 'C', a: '85', p: '72', hf: 'BB' }); al({ a: '88', p: '78', hf: 'BB' }); al({ p: '90', hf: 'AA' }); al({ p: '0', hf: 'FF' });
  al({ h: 'Can Deneme', K: 'K', p: '75', hf: 'CB' });                                                     // başka hoca: çelişki sayılmaz
  assert.deepEqual(e(), { 'Ada Örnek': { K: 'C', y: ['K', 'a'], a: [85, 88], p: { AA: [90, 90], BB: [72, 78], FF: [0, 0] } }, 'Can Deneme': { K: 'K', y: ['K'], p: { CB: [75, 75] } } });
  const once = JSON.stringify(k);
  for (const [x, re] of [[{ K: 'K' }, /çan/], [{ a: '70' }, /çelişiyor/], [{ p: '75', hf: 'CB' }, /alınmış/], [{ p: '80', hf: 'AA' }, /AA sınırı/], [{ p: '89', hf: 'BA' }, /AA sınırı/]]) { assert.match(al(x).bekleyen.join(), re); assert.equal(JSON.stringify(k), once); }
  assert.equal(al({ p: '75', hf: 'BB' }).ayni, 2);
  assert.match(al({ h: 'Hiç Bilinmeyen', K: 'C' }).bekleyen.join(), /tanınmıyor.*hocası onaylanınca/);
  assert.equal(JSON.stringify(k), once);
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

test('geri bildirim de adsız gider', async () => {
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  const simdi = Date.now;
  Date.now = () => simdi() + 600_000;                                                                           // öncekilerin bekleme süresi geçti
  try { assert.equal((await call('feedback', { text: 'Merhaba dünya' })).code, 200); } finally { Date.now = simdi; }
  assert.equal(okul.giden.at(-1).kimden, 'ada.ornek@etu.edu.tr');                                              // geri bildirim de adsız
  assert.match(okul.giden.at(-1).konu, /· Geri bildirim\] Merhaba dünya/);
});
