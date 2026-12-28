// Gelişmiş takvimin veri işlevleri ve .ics üretimi (public/takvim-veri.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../public/takvim-veri.js';

const ms = s => Date.parse(s + '+03:00'), gun = (a, b = a) => ({ start: ms(a + 'T00:00:00'), end: ms(b + 'T23:59:59') });
const TATIL = { '2027-01-01': { name: 'Yılbaşı', half: false }, '2027-03-08': { name: 'Arife', half: true } };
const oku = t => { const x = new Date(t); return TATIL[`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`] ?? null; };
const ITEMS = [{ what: '29 Ekim Cumhuriyet Bayramı (Tatil) (1,5 Gün)', ...gun('2026-10-28', '2026-10-29') }, { what: 'Ramazan Bayramı (Tatil)', ...gun('2027-03-09', '2027-03-11') },
  { what: 'Derslerin ve Ortak Eğitim Döneminin başlaması', ...gun('2026-09-14') }, { what: 'Hazırlık Programı derslerin başlaması', ...gun('2026-09-14') }, { what: 'Bahar dönemi öğrenim ücretinin ödenmesi', ...gun('2026-12-08', '2027-01-08') },
  { what: 'Hazırlık ödemesi', ...gun('2026-08-11', '2026-09-18') }, { what: 'Hazırlık ödemesi', ...gun('2026-09-11', '2026-09-18') }];
const AK = [[/derslerin.*başla/i, 'Derslerin ilk günü', 'ilk']];
const tatil = V.tatilBul(ITEMS, oku), donem = [ms('2026-09-14T00:00:00'), ms('2026-12-05T23:59:59')];
const ders = (code, start, end) => ({ code, name: 'Çok, uzun; ad', room: 'Amfi 2', start, end, inPerson: true });
const prog = [[ders('BİL 214.1', '8:30', '10:20')], [], [ders('BİL 214.1', '9:30', '10:20'), ders('MAT 102.3', '13:30', '15:20')], [ders('FİZ 1.1', '8:30', '9:20')], [], [], []];
const satirlar = ics => ics.replace(/\r\n /g, '').split('\r\n'), uidler = ics => satirlar(ics).filter(x => x.startsWith('UID:'));

test('günler: ay ızgarası pazartesi başlar, ay ve yıl sınırı', () => {
  const g = V.ayIzgarasi('2026-12-28');
  assert.deepEqual([g[0], g.at(-1), g.length], ['2026-11-30', '2027-01-03', 35]);
  assert.deepEqual([V.ayIzgarasi('2027-02-10').length, V.ayIzgarasi('2027-05-10').length], [28, 42]);
  assert.deepEqual([V.ayEkle('2026-12-31', 1), V.ayEkle('2027-01-15', -1), V.gunEkle('2027-02-28', 1), V.haftaBasi('2027-01-03')], ['2027-01-01', '2026-12-01', '2027-03-01', '2026-12-28']);
  assert.deepEqual([V.istGun(ms('2026-12-28T00:00:00')), V.istGun(ms('2026-12-27T23:59:00')), V.istSaat(ms('2026-12-27T23:59:00'))], ['2026-12-28', '2026-12-27', '23:59']);
});

test('dersler: yalnızca dönemde, tam tatilde yok, yarım günde 13.00\'ten önce', () => {
  const g = (a, b = a) => V.dersler(prog, donem, tatil, a, b).map(o => `${o.gun} ${o.ad} ${o.bas}`);
  assert.deepEqual(g('2026-09-07', '2026-09-13'), []);
  assert.deepEqual(g('2026-09-14'), ['2026-09-14 BİL 214.1 08:30']);
  assert.deepEqual(g('2026-12-06', '2026-12-31'), []);
  assert.deepEqual(g('2026-10-28', '2026-10-29'), ['2026-10-28 BİL 214.1 09:30']);
  assert.equal(V.dersler(prog, null, tatil, '2026-12-07', '2026-12-07').length, 1);
});

test('tatiller: liste ve akademik takvim birleşir, art arda günler tek etkinlik', () => {
  assert.deepEqual(V.tatiller(tatil, '2026-10-01', '2027-03-31').map(o => [o.gun, o.son, o.ad, !!o.yarim]), [['2026-10-28', '2026-10-28', 'Cumhuriyet Bayramı', true], ['2026-10-29', '2026-10-29', 'Cumhuriyet Bayramı', false],
    ['2027-01-01', '2027-01-01', 'Yılbaşı', false], ['2027-03-08', '2027-03-08', 'Arife', true], ['2027-03-09', '2027-03-11', 'Ramazan Bayramı', false]]);
});

test('akademik günler: önemliler kısa adla, hepsi istenince uzun aralık yalnızca ilk ve son gün', () => {
  const t = [{ title: 'Güz', items: ITEMS }];
  assert.deepEqual(V.akademik(t, AK).map(o => o.ad), ['Derslerin ilk günü']);
  const l = V.akademik(t, AK, true);
  assert.equal(new Set(l.map(o => o.id)).size, 5);
  const var_ = g => V.gunOlaylari(l, g).some(o => /öğrenim ücreti/.test(o.ad));
  assert.deepEqual(['2026-12-08', '2026-12-20', '2027-01-08', '2027-01-09'].map(var_), [true, false, true, false]);
});

test('süzgeç ve günün sırası', () => {
  const l = [...V.dersler(prog, donem, tatil, '2026-09-14', '2026-09-14'), ...V.akademik([{ title: 'Güz', items: ITEMS }], AK), ...V.kendiOlaylari([{ id: 'a', ad: 'Kulüp', gun: '2026-09-14', bas: '07:00' }, { id: 'b', ad: '', gun: '2026-09-14' }, null])];
  assert.deepEqual(V.gunOlaylari(l, '2026-09-14').map(o => o.tur), ['akademik', 'kendi', 'ders']);
  assert.deepEqual(V.suz(l, { ders: false, kendi: true }).map(o => o.tur), ['akademik', 'kendi']);
});

test('kendi etkinliği: denetim', () => {
  const f = { ad: ' Kulüp ', gun: '2026-12-31', bas: '', bit: '', not: '' };
  assert.deepEqual(V.kendiKaydi(f, 'x'), { id: 'x', ad: 'Kulüp', gun: '2026-12-31', bas: null, bit: null, not: '' });
  assert.ok(V.kendiKaydi({ ...f, ad: ' ' }).hata && V.kendiKaydi({ ...f, gun: '2026-02-30' }).hata && V.kendiKaydi({ ...f, bit: '10:00' }).hata);
});

test('ics: satır sonu, 75 oktet, kaçış', () => {
  const uzun = 'Şğüçöı €😀, '.repeat(30) + '\\ ; bitti\nikinci satır';
  const ics = V.icsUret({ olaylar: V.kendiOlaylari([{ id: 'a', ad: 'Gece', gun: '2026-12-31', bas: '22:00', bit: '01:00', not: uzun }]), now: ms('2026-12-28T12:00:00') });
  assert.ok(ics.endsWith('END:VCALENDAR\r\n') && !/[^\r]\n|\r[^\n]/.test(ics));
  for (const x of ics.split('\r\n')) assert.ok(Buffer.byteLength(x) <= 75 && !x.includes('\ufffd'), x);
  const s = satirlar(ics);
  assert.equal(s.find(x => x.startsWith('DESCRIPTION:')), 'DESCRIPTION:' + uzun.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n'));
  assert.ok(s.includes('DTSTART;TZID=Europe/Istanbul:20261231T220000') && s.includes('DTEND;TZID=Europe/Istanbul:20270101T010000'));       // gece yarısı ve yıl sınırı
  assert.ok(s.includes('DTSTAMP:20261228T090000Z') && s.includes('BEGIN:VTIMEZONE') && s.includes('TZID:Europe/Istanbul'));
});

test('ics: tüm günlükte bitiş ertesi gün, sınavda hatırlatma', () => {
  const e = { active: { label: 'Bütünleme' }, exams: [{ code: 'MAT 102', name: 'Matematik II', ts: ms('2026-12-30T00:00:00'), room: 'B04', start: '9:50', end: '12:30', type: 'Yüz Yüze', proctor: 'Kişi' }] };
  const s = satirlar(V.icsUret({ olaylar: [...V.sinavlar(e), ...V.tatiller(tatil, '2027-03-09', '2027-03-31')], alarm: true }));
  assert.ok(s.includes('DTSTART;VALUE=DATE:20270309') && s.includes('DTEND;VALUE=DATE:20270312'));
  assert.ok(s.includes('DTSTART;TZID=Europe/Istanbul:20261230T095000') && s.includes('LOCATION:B04') && !s.join().includes('Kişi'));
  assert.deepEqual([s.filter(x => x === 'TRIGGER:-P1D').length, s.filter(x => x === 'BEGIN:VALARM').length], [1, 1]);
});

test('ics: dersler haftalık, tatil EXDATE, ilk ders tatile gelirse sonraki hafta', () => {
  const s = satirlar(V.icsUret({ seriler: V.dersSerileri(prog, donem, tatil, '2026-09-01') }));
  assert.equal(s.filter(x => x === 'RRULE:FREQ=WEEKLY;UNTIL=20261205T205959Z').length, 4);
  assert.deepEqual(s.filter(x => x.startsWith('EXDATE')), ['EXDATE;TZID=Europe/Istanbul:20261028T133000', 'EXDATE;TZID=Europe/Istanbul:20261029T083000']);
  assert.ok(s.includes('DTSTART;TZID=Europe/Istanbul:20260914T083000'));
  const bahar = [ms('2026-10-29T00:00:00'), ms('2026-12-05T00:00:00')];
  assert.equal(V.dersSerileri([[], [], [], prog[3], [], [], []], bahar, tatil, '2026-10-01')[0].o.gun, '2026-11-05');
  assert.deepEqual([V.dersSerileri(prog, donem, tatil, '2026-12-28'), V.dersSerileri(prog, null, tatil, '2026-10-01')], [[], []]);      // dönem bitti / bilinmiyor
});

test('UID: yeniden aktarınca ve yer, saat, gün değişince aynı; benzersiz', () => {
  const x = { code: 'MAT 102', name: 'M', room: '', start: '10:00', end: '12:00' }, e = (...l) => V.sinavlar({ active: { label: 'Ara Sınav' }, exams: l });
  const a = e({ ...x, ts: ms('2026-10-20T00:00:00') }, { ...x, ts: ms('2026-11-20T00:00:00') }), b = e({ ...x, room: 'B04', start: '11:00', ts: ms('2026-10-21T00:00:00') }, { ...x, ts: ms('2026-11-20T00:00:00') });
  assert.deepEqual(a.map(o => o.id), b.map(o => o.id));
  assert.equal(new Set(a.map(o => o.id)).size, 2);
  const u = now => uidler(V.icsUret({ olaylar: a, seriler: V.dersSerileri(prog, donem, tatil, '2026-09-20'), now }));
  assert.deepEqual(u(ms('2026-09-20T10:00:00')), u(ms('2026-10-20T10:00:00')));
  assert.equal(new Set(u(0)).size, 6);
  // Takvim kapanıp sınav "önceki"lere geçince kimlik değişmez
  assert.equal(V.sinavlar({ active: null, exams: [], gecmis: [{ ad: 'Güz', label: 'Ara Sınav', exams: [{ ...x, ts: ms('2026-10-20T00:00:00') }] }] })[0].id, a[0].id);
});

test('Uzak ödevi: gece yarısı teslim kendi gününde, bağlantı ve kimlik', () => {
  const [o] = V.uzakOdevleri({ events: [{ name: 'Ödev 3', course: 'BİL 214', courseId: 5, time: ms('2027-01-01T00:00:00'), url: 'https://uzak.etu.edu.tr/mod/assign/view.php?id=77' }] });
  assert.deepEqual([o.id, o.gun, o.bas, o.href], ['uzak-77', '2027-01-01', '00:00', '#/uzak/5/77']);
});
