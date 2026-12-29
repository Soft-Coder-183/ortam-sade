// Piazza: yazan adları (anonimde hiç sorulmaz), yazma uçlarının gövdesi, kaçış, çift gönderim (sahte Piazza ile, gerçek istek yok)
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { okul, EMAIL, PASSWORD } from './sahte-okul.mjs';

// Sahte Piazza API'si sahte okulun önüne geçer: oturum gerektirmeyen istekler ona bırakılır
const NID = 'sinif00001', istek = [];
let kotu = null, soru = null;
const h = (uid, anon = 'no', content = 'metin', subject = 'Konu') => ({ uid: anon === 'no' ? uid : undefined, anon, content, subject, created: '2026-12-01T10:00:00Z' });
const SINIF = { id: NID, name: 'Örnek', course_number: 'BİL 214', status: 'active', folders: ['genel', 'odev'], profs: [{ id: 'hoca1', name: 'Hoca Örnek', role: 'professor' }, { id: 'asis1', name: 'Asistan Örnek', role: 'ta' }], config: {} };
const API = {
  'user.status': () => ({ id: 'benim1', networks: [SINIF, { ...SINIF, id: 'sinif00002', status: 'inactive' }] }),
  'network.get_users': p => p.ids.map(id => ({ id, name: id === 'ogr2' ? 'İkinci Öğrenci' : 'Öğrenci Örnek', role: 'student' })),
  'network.get_my_feed': () => ({ feed: [{ id: 'gonderi0001', nr: 5, type: 'note', subject: 'A &amp; B', log: [{ n: 'create', u: 'hoca1', t: '2026-12-01T10:00:00Z' }] },
    { id: 'gonderi0002', nr: 6, type: 'question', subject: 'S', log: [{ n: 'create', t: '2026-12-01T10:00:00Z' }] }, { id: 'gonderi0003', nr: 7, type: 'question', subject: 'S', log: [{ n: 'create', u: 'ogr1' }] }] }),
  'content.get': () => soru,
  'content.create': () => ({ id: 'yeni000001', nr: 8 }), 'content.answer': () => ({ id: 'yeni000002' }), 'content.add_feedback': () => 'OK', 'content.remove_feedback': () => 'OK',
};
const okulFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const u = new URL(String(input)), r = await okulFetch(input, init);
  if (u.host !== 'piazza.com' || u.pathname !== '/logic/api') return r;
  const metin = await r.text();
  if (/authenticate/.test(metin)) return new Response(metin);
  const { method, params } = JSON.parse(init.body);
  istek.push({ method, params, csrf: new Headers(init.headers).get('csrf-token') });
  if (kotu?.[method]) return kotu[method]();
  return new Response(JSON.stringify({ result: API[method]?.(params) ?? { id: 'u' }, error: null }));
};
const { handleApi } = await import('../server/api.mjs');
const piazza = await import('../server/piazza.mjs');
const call = async (path, body) => {
  const r = await handleApi({ method: body ? 'POST' : 'GET', url: new URL('http://localhost/api/' + path), cookie: '', readBody: async () => Buffer.from(JSON.stringify(body ?? {})) });
  return { ...r, body: typeof r.body === 'string' ? JSON.parse(r.body) : r.body };
};
const giden = m => istek.filter(x => x.method === m);
let n = 0;
const anahtar = () => 'anahtar-' + ++n;
beforeEach(async () => {
  okul.reset(); kotu = null;
  soru = { id: 'gonderi0002', nr: 6, type: 'question', created: '2026-12-01T10:00:00Z', history: [h('ogr1')], tag_good_arr: ['benim1', 'ogr1'], is_tag_good: true, children: [] };
  await call('account/login', { email: EMAIL, password: PASSWORD, remember: false });
  istek.length = 0;
});

test('yazan adları toplu ve bir kez sorulur, anonimde hiç sorulmaz', async () => {
  soru.history = [{ ...h('ogr1'), uid: 'sizan1', anon: 'stud' }];            // Piazza kimliği sızdırsa bile kullanılmaz
  soru.children = [
    { id: 'tartisma001', type: 'followup', subject: '<p>a</p>', uid: 'ogr1', anon: 'no', tag_good_arr: ['benim1'], children: [
      { id: 'yanit00001', type: 'feedback', subject: 'b', uid: 'asis1', anon: 'no', children: [] }, { id: 'yanit00002', type: 'feedback', subject: 'c', uid: 'sizan2', anon: 'full', children: [{ id: 'yanit00003', type: 'feedback', subject: 'd', uid: 'ogr2', anon: 'no' }] }] },
    { id: 'cevap00001', type: 'i_answer', history: [h('hoca1', 'no', 'yeni'), h('hoca1', 'no', 'eski')], is_tag_endorse: false, tag_endorse_arr: ['ogr1'], children: [] }];
  const p = await piazza.post(NID, 'gonderi0002');
  assert.deepEqual(p.yazar, [{ who: 'Anonim', role: 'Öğrenci' }]);
  assert.deepEqual(p.answers.map(a => a.type), ['i_answer', 'followup']);
  assert.deepEqual(p.answers[0].yazar, [{ who: 'Hoca Örnek', role: 'Ders hocası' }]);
  assert.match(p.answers[0].html, /yeni/);
  const t = p.answers[1];
  assert.deepEqual([t.yazar[0].who, t.replies[0].yazar[0], t.replies[1].yazar[0].who, t.replies[1].replies[0].yazar[0].who], ['Öğrenci Örnek', { who: 'Asistan Örnek', role: 'Ders asistanı' }, 'Anonim', 'İkinci Öğrenci']);
  assert.deepEqual([p.likes, p.liked, p.answers[0].likes, p.answers[0].liked, t.likes, t.liked], [2, true, 1, false, 1, true]);
  await piazza.post(NID, 'gonderi0002');
  assert.equal(giden('network.get_users').length, 1);
  assert.deepEqual(giden('network.get_users')[0].params, { ids: ['ogr1', 'ogr2'], nid: NID });
});

test('liste: ad ve rol; kimliksiz oluşturma kaydı anonimdir', async () => {
  const f = (await call('piazza-feed?nid=' + NID)).body;
  assert.deepEqual(f.posts.map(p => [p.who, p.role]), [['Hoca Örnek', 'Ders hocası'], ['Anonim', 'Öğrenci'], ['Öğrenci Örnek', 'Öğrenci']]);
  assert.deepEqual(f.yazma, { kod: 'BİL 214', klasorler: ['genel', 'odev'], gonderi: true, tartisma: true, cevap: true, begeni: true, anonim: true });
  assert.equal(await piazza.authorName(NID, 'hoca1', false), 'Hoca Örnek');
  assert.equal(await piazza.authorName(NID, null, true), 'Anonim');
});

test('ad alınamazsa rolü kalır', async () => {
  kotu = { 'network.get_users': () => new Response(JSON.stringify({ result: null, error: 'olmaz' })) };
  soru.history = [h('bilinmeyen1')];
  assert.deepEqual((await piazza.post(NID, 'gonderi0002')).yazar, [{ who: '', role: 'Öğrenci' }]);
});

test('yeni gönderi: gövde, anonim, kaçış, CSRF', async () => {
  const r = await call('piazza-yaz/gonderi', { nid: NID, tur: 'question', konu: ' a < b & "c" ', metin: 'ilk <script>x</script>\nsatır\n\nikinci', klasor: 'odev', anonim: true, anahtar: anahtar() });
  assert.deepEqual([r.code, r.body], [200, { ok: true, id: 'yeni000001', nr: 8 }]);
  const [g] = giden('content.create');
  assert.deepEqual(g.params, { nid: NID, type: 'question', subject: 'a &lt; b &amp; "c"', content: '<p>ilk &lt;script&gt;x&lt;/script&gt;<br />satır</p><p>ikinci</p>', folders: ['odev'], anonymous: 'stud' });
  assert.ok(g.csrf);
});

test('eksik ya da izinsiz yazma Piazza\'ya gitmez', async () => {
  const g = { nid: NID, tur: 'note', konu: 'k', metin: 'm', klasor: 'genel' };
  for (const x of [{ konu: ' ' }, { metin: '' }, { klasor: 'yok' }, { tur: 'poll' }, { nid: 'sinif00002' }, { nid: '../x' }, { anahtar: 'kısa' }]) {
    const r = await call('piazza-yaz/gonderi', { ...g, anahtar: anahtar(), ...x });
    assert.equal(r.code, 502, JSON.stringify(x)); assert.equal(r.body.belirsiz, false);
  }
  SINIF.config = { roles: { student: { can_post_anonymous_members: false, new_post: false } } };
  await piazza.classes();
  assert.match((await call('piazza-yaz/tartisma', { nid: NID, cid: 'gonderi0002', metin: 'm', anonim: true, anahtar: anahtar() })).body.error, /anonim/);
  assert.equal((await call('piazza-yaz/gonderi', { ...g, anahtar: anahtar() })).code, 502);
  SINIF.config = {}; await piazza.classes();
  assert.equal((await call('piazza-yaz/constructor', { a: 1 })).code, 404);
  assert.equal(giden('content.create').length, 0);
});

test('yorum ve yanıt metni subject alanında gider', async () => {
  await call('piazza-yaz/tartisma', { nid: NID, cid: 'gonderi0002', metin: 'yorum', anonim: false, anahtar: anahtar() });
  await call('piazza-yaz/yanit', { nid: NID, cid: 'tartisma001', metin: 'yanıt', anonim: true, anahtar: anahtar() });
  assert.deepEqual(giden('content.create').map(x => x.params), [{ nid: NID, cid: 'gonderi0002', type: 'followup', subject: '<p>yorum</p>', content: '', anonymous: 'no' },
    { nid: NID, cid: 'tartisma001', type: 'feedback', subject: '<p>yanıt</p>', content: '', anonymous: 'stud' }]);
});

test('aynı anahtar iki kez gelirse tek gönderi çıkar; belirsiz sonuç yinelenmez, ret sonrası düzeltilebilir', async () => {
  const g = { nid: NID, cid: 'gonderi0002', metin: 'm', anahtar: anahtar() };
  const [a, b] = await Promise.all([call('piazza-yaz/tartisma', g), call('piazza-yaz/tartisma', g)]);
  assert.deepEqual([a.code, b.code, giden('content.create').length], [200, 200, 1]);
  await call('piazza-yaz/tartisma', g);
  assert.equal(giden('content.create').length, 1);
  kotu = { 'content.create': () => new Response('<h1>502</h1>') };
  const y = { ...g, anahtar: anahtar() }, r = await call('piazza-yaz/tartisma', y);
  assert.deepEqual([r.code, r.body.belirsiz, giden('content.create').length], [502, true, 2]);
  kotu = null;
  assert.equal((await call('piazza-yaz/tartisma', y)).body.belirsiz, true);
  assert.equal(giden('content.create').length, 2);
  kotu = { 'content.create': () => new Response(JSON.stringify({ result: null, error: 'Please specify folder' })) };
  const z = { ...g, anahtar: anahtar() }, k = await call('piazza-yaz/tartisma', z);
  assert.deepEqual([k.body.belirsiz, k.body.error], [false, 'Piazza kabul etmedi: Please specify folder']);
  kotu = null;
  assert.equal((await call('piazza-yaz/tartisma', z)).code, 200);
});

test('soruya öğrenci yanıtı yalnızca hiç yoksa yazılır', async () => {
  const g = { nid: NID, cid: 'gonderi0002', metin: 'cevap' };
  assert.equal((await call('piazza-yaz/cevap', { ...g, anahtar: anahtar() })).code, 200);
  assert.deepEqual(giden('content.answer')[0].params, { nid: NID, cid: 'gonderi0002', type: 's_answer', content: '<p>cevap</p>', revision: 1, anonymous: 'no' });
  soru.children = [{ id: 'cevap00002', type: 's_answer', history: [h('ogr2')] }];
  assert.match((await call('piazza-yaz/cevap', { ...g, anahtar: anahtar() })).body.error, /öğrenci yanıtı yazılmış/);
  assert.equal(giden('content.answer').length, 1);
});

test('beğeni: gönderi ve yorumda tag_good, yanıtta tag_endorse; yazınca gönderinin kaydı tazelenir', async () => {
  await call(`piazza-post?nid=${NID}&cid=gonderi0002`);
  await call('piazza-yaz/begeni', { nid: NID, cid: 'gonderi0002', tur: 'question', acik: false });
  await call('piazza-yaz/begeni', { nid: NID, cid: 'cevap00001', tur: 'i_answer', acik: true });
  assert.deepEqual([...giden('content.remove_feedback'), ...giden('content.add_feedback')].map(x => [x.params.cid, x.params.type]), [['gonderi0002', 'tag_good'], ['cevap00001', 'tag_endorse']]);
  const once = giden('content.get').length;
  const r = await call(`piazza-post?nid=${NID}&cid=gonderi0002`);
  assert.equal(giden('content.get').length, once + 1);
  assert.equal(r.headers['X-Cached-At'], undefined);
});

test('hocaya asistan denmez: Piazza "ta" dese de ders programındaki hoca hoca sayılır', async () => {
  const { hocaMi } = await import('../server/dersler.mjs');
  const { get } = await import('../server/program.mjs');
  const hoca = get().courses.flatMap(c => c.s).map(s => s.h).find(h => h && !h.includes(','));
  assert.equal(hocaMi(hoca), true);
  assert.equal(hocaMi('Dr. ' + hoca.toLocaleUpperCase('tr')), true);
  assert.equal(hocaMi('Asistan Örnek'), false);
  assert.equal(hocaMi(''), false);
});

test('sınıfın dönem adında öğretim yılı açık yazar', async () => {
  const { donemAdi } = await import('../server/piazza.mjs');
  assert.deepEqual(['Güz 2026', 'Fall 2026', 'Bahar 2026', 'Summer 2026', 'Spring 2027', 'Other', undefined].map(donemAdi),
    ['2026-2027 Güz', '2026-2027 Güz', '2025-2026 Bahar', '2025-2026 Yaz', '2026-2027 Bahar', 'Other', undefined]);
});
