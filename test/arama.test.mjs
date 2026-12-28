// Arama motoru (public/arama.js), uygulama araması (server/ara.mjs) ve ders arşivi (server/arsiv.mjs; Google Drive'ın sahtesi).
import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { Dizin, parcala, vurgula, parca, yakin, duz, kadroBirlestir } from '../public/arama.js';

const esc = s => s.replace(/</g, '&lt;');
const ilk = (d, q) => d.ara(q)[0]?.t;

test('arama motoru', () => {
  assert.equal(duz('İIıŞğ-Ö').length, 7);
  assert.deepEqual(parcala('BİL 214 sınavları nasıl'), ['bil214', 'sinavlari']);
  const d = new Dizin([
    { t: 'BİL 214 Sistem Programlama', a: 'Derslerim' }, { t: 'BİL 212 Veri Yapıları', a: 'Derslerim' },
    { t: 'Sınav Takvimi', k: 'vize final' }, { t: 'Giriş PIN\'i', a: 'Uygulama açılırken PIN istenir', k: 'kilit güvenlik' },
    { t: 'Görünüm', k: 'tema karanlık aydınlık' }, { t: 'Dönem izni alabilir miyim?', k: 'kayıt dondurma' }, { t: 'Şifremi değiştirmek' },
  ]);
  for (const q of ['bil214', 'BİL 214', 'bil 214.2', 'sistem prog', 'SİSTEM', 'sistm programlama', 'programlma']) assert.equal(ilk(d, q), 'BİL 214 Sistem Programlama', q);
  assert.equal(ilk(new Dizin([{ t: 'Not Görüntüleme' }, { t: 'Notlin' }]), 'notlarım'), 'Not Görüntüleme');
  assert.equal(d.ara('sistem zzqqxx')[0].eksik, true);
  for (const q of ['sınavlarım', 'sinav', 'vize', 'butunleme', 'takvm']) assert.equal(ilk(d, q), 'Sınav Takvimi', q);
  for (const q of ['karanlık mod tema', 'koyu', 'görünüm']) assert.equal(ilk(d, q), 'Görünüm', q);
  assert.equal(ilk(d, 'parola'), 'Şifremi değiştirmek');
  assert.equal(ilk(d, 'veri yapilarinin'), 'BİL 212 Veri Yapıları');
  assert.equal(ilk(d, 'kayıt dondurma'), 'Dönem izni alabilir miyim?');
  assert.deepEqual(d.ara('zzqqxx'), []);
  assert.equal(yakin('sistm', 'sistem', 1), true);
  assert.equal(yakin('sitsem', 'sistem', 1), true);
  assert.equal(vurgula('<b> BİL 214 Sınavı', 'bil214 sınav', esc), '&lt;b> <mark>BİL 214</mark> <mark>Sınav</mark>ı');
  assert.ok(parca('a '.repeat(200) + 'burs ' + 'b '.repeat(200), 'burs').includes('burs'));
});

test('akademik kadro: iki bölümde görünen kişi tek kayıt, adaşlar ayrı', async () => {
  const p = (name, unit, email, office, title = 'Dr. Öğr. Üyesi') => ({ name, unit, email, office, title, url: `https://www.etu.edu.tr/tr/bolum/${duz(unit)}/akademik-kadro#x` });
  const bir = (...l) => kadroBirlestir(l).map(x => x.unit);
  assert.deepEqual(bir(p('Ada ÖRNEK', 'Bilgisayar', 'a@etu.edu.tr', '130'), p('Ada Örnek', 'Yapay Zeka', 'a@etu.edu.tr', 'Z1', 'Dr.')), ['Bilgisayar, Yapay Zeka']);
  assert.deepEqual(bir(p('Ada Örnek', 'Bilgisayar', '', '130'), p('Ada Örnek', 'Yapay Zeka', 'a@etu.edu.tr', '130')), ['Bilgisayar, Yapay Zeka']);       // e-postasız eski kayıt
  assert.deepEqual(bir(p('Ada Örnek', 'Bilgisayar', 'a@etu.edu.tr', '130'), p('Ada Örnek', 'Tarih', 'b@etu.edu.tr', '9')), ['Bilgisayar', 'Tarih']);
  assert.deepEqual(bir(p('Ada Örnek', 'Bilgisayar', '', ''), p('Ada Örnek', 'Tarih', '', '', 'Prof. Dr.')), ['Bilgisayar', 'Tarih']);
  const { ara } = await import('../server/ara.mjs');
  const kayit = [['etu-kadro', { people: [p('Zxada Örnek', 'Bilgisayar', '', '130'), p('Zxada Örnek', 'Yapay Zeka', '', '130')] }]];
  const s = (await ara('zxada', { surum: 91, hesap: null, kayitlar: async () => kayit })).sonuc.filter(x => x.g === 'kadro');
  assert.deepEqual(s.map(x => x.a), ['Dr. Öğr. Üyesi · Bilgisayar, Yapay Zeka · Ofis: 130']);
});

test('uygulama araması: önbellek, arşiv, açılan dersler; misafirde kişisel veri yok', async () => {
  const { ara, arsivAra } = await import('../server/ara.mjs');
  const kayit = [['derslerim', { courses: [{ key: 'BIL214', code: 'BİL 214.2', name: 'Sistem Programlama' }] }],
    ['webmail?mbox=INBOX', { mbox: 'INBOX', messages: [{ uid: '7', subject: 'Kampüs gezisi zxgezi', from: 'Kulüp', date: 'Bugün' }] }],
    ['uzak-course?id=9', { title: '[BİL 214] Sistem', sections: [{ name: 'Hafta 1', summary: '', items: [{ type: 'resource', cmid: 5, name: 'zxizlence', desc: '<p>açıklama</p>' }] }] }],
    ['notlar', { bozuk: true }]];
  const kaynak = (surum, hesap) => ({ surum, hesap, kayitlar: async () => kayit });
  const s = await ara('bil 214', kaynak(1, 'a@etu.edu.tr'));
  assert.equal(s.sonuc.find(x => x.g === 'ders').h, '#/donem/derslerim/BIL214');
  assert.ok(s.sonuc.some(x => x.g === 'arsiv') && s.sonuc.some(x => x.g === 'acilan'));
  assert.equal((await ara('zxgezi', kaynak(1, 'a@etu.edu.tr'))).sonuc[0].h, '#/webmail/ileti/7/INBOX');
  assert.equal((await ara('zxizlence', kaynak(1, 'a@etu.edu.tr'))).sonuc[0].h, '#/uzak/9/5');
  assert.deepEqual((await ara('zxgezi', kaynak(1, null))).sonuc, []);
  assert.ok((await ara('dönem izni', kaynak(1, null))).sonuc.some(x => x.g === 'yanit'));
  const t0 = performance.now();
  for (const q of ['b', 'final', 'bil 212 vize çözüm', 'olmayansoz', 'diferansiyel']) await ara(q, kaynak(1, null));
  assert.ok(performance.now() - t0 < 1500);
  assert.ok(arsivAra('final').length);
});

test('ders arşivi: canlı liste, çevrimdışı liste, toplu ve açılmış zip, iptal', async () => {
  const arsiv = await import('../server/arsiv.mjs');
  const id = k => (k + 'x'.repeat(33)).slice(0, 33), F = id('kok'), ALT = id('alt'), BOS = id('bosklasor');
  const giris = (i, ad, kl, ek = '') => `<div class="flip-entry" id="entry-${i}"><a href="https://drive.google.com/${kl ? 'drive/folders/' + i : 'file/d/' + i + '/view'}">${ek}<div class="flip-entry-title">${ad}</div></a><div class="flip-entry-last-modified"><div>10/26/25</div></div></div>`;
  const sayfa = { [F]: giris(ALT, 'Sınavlar', true) + giris(id('pdf'), 'a &amp; b.pdf') + giris(id('gizli'), ':gizli', true) + giris(id('kisa'), 'kısayol', true, '<div class="drive-shortcut-icon"></div>'),
    [ALT]: giris(id('zip'), 'lab.zip') + giris(id('kota'), 'kota.pdf'), [BOS]: '' };
  const zip = Buffer.from(zipSync({ 'src/Main.java': strToU8('class Main{}'), '../kotu.txt': strToU8('x'), '__MACOSX/a': strToU8('x') }));
  const dosyalar = { [id('pdf')]: ["a & b.pdf", Buffer.from('%PDF')], [id('zip')]: ['lab.zip', zip] };
  const asil = globalThis.fetch;
  globalThis.fetch = async u => {
    const url = new URL(u), k = url.searchParams.get('id');
    if (url.pathname === '/embeddedfolderview') return sayfa[k] === undefined ? new Response('', { status: 404 }) : new Response(`<div class="flip-entries">${sayfa[k]}</div>`);
    const f = dosyalar[k];
    return f ? new Response(f[1], { headers: { 'content-disposition': `attachment; filename="${f[0]}"; filename*=UTF-8''${encodeURIComponent(f[0])}`, 'content-length': String(f[1].length) } }) : new Response('<html>Quota exceeded</html>');
  };
  try {
    assert.equal(arsiv.sayfa(F).agac.k, null);               // dizinde yok: içi Drive'dan okununca gelir
    await arsiv.canli(F);
    const l = arsiv.sayfa(F).agac;
    assert.deepEqual(l.k.map(x => [x.ad, x.k]), [['Sınavlar', null]]);
    assert.deepEqual(l.f, [[id('pdf'), 'a & b.pdf']]);
    assert.deepEqual(arsiv.yol(ALT).map(x => x.ad).at(-1), 'Sınavlar');
    await arsiv.canli(ALT);
    assert.deepEqual(arsiv.sayfa(ALT).agac.f.map(x => x[1]), ['kota.pdf', 'lab.zip']);
    assert.throws(() => arsiv.sayfa('../etc'), /Geçersiz/);
    await assert.rejects(arsiv.dosya(id('kota')), e => /indirtmiyor/.test(e.message) && e.drive.includes(id('kota')));
    await assert.rejects(arsiv.dosya(id('pdf'), { sinir: 2 }), /büyük/);
    const z = async b => Object.fromEntries(Object.entries(unzipSync(new Uint8Array((await arsiv.indir(b)).body))).map(([k, v]) => [k, strFromU8(v)]));
    const duzZip = await z({ id: F });
    assert.deepEqual(Object.keys(duzZip).sort(), ['Sınavlar/lab.zip', 'a & b.pdf', 'İndirilemeyenler.txt'].sort());
    const acik = await z({ id: F, ayikla: true });
    assert.equal(acik['Sınavlar/lab/src/Main.java'], 'class Main{}');
    assert.ok(Object.keys(acik).every(k => !k.includes('..') && !k.includes('MACOSX')));
    assert.ok((await z({ id: id('zip'), dosya: true, ad: 'lab.zip' }))['lab/src/Main.java']);
    await assert.rejects(arsiv.indir({ id: BOS }), /dosya yok/);
    const p = arsiv.indir({ id: F });
    await assert.rejects(arsiv.indir({ id: F }), /sürüyor/);
    arsiv.durdur();
    await assert.rejects(p, /durduruldu/);
    assert.equal(arsiv.is.calisiyor, false);
    globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
    // Drive'a ulaşılamasa da ekranlar dizinden gelir; ders bütün ağacıyla, alt klasöre giden yolla
    const c = arsiv.sayfa(''), bil = c.klasorler.find(x => x.ad === 'BIL');
    assert.ok(bil.dosya > 1000);
    const ders = arsiv.sayfa(bil.id).klasorler.find(x => x.ad === 'BIL212-013'), a = arsiv.sayfa(ders.id).agac;
    assert.equal(a.n, ders.dosya);
    const alt = a.k.find(x => x.k.length), s = arsiv.sayfa(alt.k[0].id);
    assert.deepEqual([s.agac.id, s.ac], [ders.id, [alt.id, alt.k[0].id]]);
    await assert.rejects(arsiv.canli(alt.id));
    // Okunan klasörde yeni dosya görünür, silinen gider
    globalThis.fetch = async () => new Response(`<div class="flip-entries">${giris(id('yeni'), 'yeni.pdf')}</div>`);
    await arsiv.canli(alt.id);
    assert.deepEqual(arsiv.sayfa(ders.id).agac.k.find(x => x.id === alt.id), { id: alt.id, ad: alt.ad, n: 1, m: 0, k: [], f: [[id('yeni'), 'yeni.pdf']] });
  } finally { globalThis.fetch = asil; }
});
