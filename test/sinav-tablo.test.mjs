// Saklanan sınav yerleri (server/sinav-arsivi.mjs) ve Excel/CSV görüntüleyicisinin okuyucusu (public/tablo.js)
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import './sahte-okul.mjs';
const sinav = await import('../server/sinav-arsivi.mjs');
const { xlsxOku, csvOku, tabloHtml, sutunAdi } = await import('../public/tablo.js');

const gun = s => Date.parse(s + 'T00:00:00+03:00');
const x = (code, g, room, start = '10:00') => ({ code, name: code, ts: gun(g), dateText: g.split('-').reverse().join('.'), room, start, end: '12:00' });
const takvim = (kind, label, ...exams) => ({ active: { kind, label }, exams });
const FINAL = takvim('final', 'Final', x('MAT 202', '2026-12-15', 'Amfi 1'), x('BİL 214', '2026-12-17', 'Amfi 2'));
const BUT = takvim('butunleme', 'Bütünleme', x('BİL 214', '2026-12-26', '204'));
beforeEach(() => sinav.sil());

test('sınav dönemi sınırları', () => {
  assert.deepEqual(['2026-09-14', '2026-12-30', '2027-01-10', '2027-01-11', '2027-05-09', '2027-05-10', '2027-09-13'].map(g => sinav.donemi(gun(g))), ['2026G', '2026G', '2026G', '2026B', '2026B', '2026Y', '2026Y']);
});

test('takvim kapanınca yerler kalır, değişen yerin son hâli durur, sonraki dönem bitince silinir', async () => {
  const yok = { active: null, message: 'yok', exams: [] };
  assert.deepEqual((await sinav.ekle(FINAL, { now: gun('2026-12-10') })).gecmis, []);              // açık takvim ayrıca tekrar gösterilmez
  await sinav.ekle(takvim('final', 'Final', x('MAT 202', '2026-12-15', 'Amfi 3'), x('BİL 214', '2026-12-18', '')), { now: gun('2026-12-14') });
  const b = await sinav.ekle(BUT, { now: gun('2026-12-24') });
  assert.deepEqual(b.gecmis.map(g => [g.ad, g.label, g.exams.map(e => `${e.code} ${e.dateText} ${e.room}`)]), [['2026-2027 Güz', 'Final', ['MAT 202 15.12.2026 Amfi 3', 'BİL 214 18.12.2026 ']]]);
  assert.deepEqual((await sinav.ekle(yok, { now: gun('2027-05-09') })).gecmis.map(g => g.label), ['Bütünleme', 'Final']);
  assert.deepEqual((await sinav.ekle(yok, { now: gun('2027-05-10') })).gecmis, []);
});

test('yer sonradan boş gelirse bilinen yer korunur; önbellekteki takvim ve hâlâ açık önceki takvim de alınır', async () => {
  await sinav.ekle(FINAL, { now: gun('2026-12-14') });
  await sinav.ekle(takvim('final', 'Final', x('MAT 202', '2026-12-15', '')), { now: gun('2026-12-16') });
  assert.equal((await sinav.ekle(BUT, { now: gun('2026-12-24') })).gecmis[0].exams.find(e => e.code === 'MAT 202').room, 'Amfi 1');
  await sinav.sil();
  const sorulan = [], sor = async t => { sorulan.push(t); return t === 'final' ? FINAL : null; };
  assert.equal((await sinav.ekle(BUT, { sor, now: gun('2026-12-26') })).gecmis[0].label, 'Final');
  await sinav.ekle(BUT, { sor, now: gun('2026-12-27') });
  assert.deepEqual(sorulan, ['final', 'ara']);                                                      // dönemde bir kez
  await sinav.sil();
  assert.equal((await sinav.ekle(BUT, { onceki: FINAL, now: gun('2026-12-26') })).gecmis[0].exams.length, 2);
});

test('Excel: metin, sayı, tarih, yüzde, birleşik hücre, gizli sayfa', async () => {
  const xml = s => strToU8('<?xml version="1.0" encoding="UTF-8"?>' + s);
  const buf = zipSync({
    'xl/workbook.xml': xml('<workbook><sheets><sheet name="Notlar &amp; Ödev" sheetId="1" r:id="rId1"/><sheet name="Gizli" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': xml('<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'),
    'xl/sharedStrings.xml': xml('<sst><si><t>Öğrenci</t></si><si><r><t>Kal</t></r><r><t xml:space="preserve">ın </t></r></si><si><t>&lt;b&gt;</t></si></sst>'),
    'xl/styles.xml': xml('<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy\\ hh:mm"/></numFmts><cellStyleXfs><xf numFmtId="0"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="10"/><xf numFmtId="2"/></cellXfs></styleSheet>'),
    'xl/worksheets/sheet1.xml': xml('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"/><c r="C1" t="s"><v>1</v></c></row><row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3" s="1"><v>46382</v></c><c r="C3" s="2"><v>46382.5</v></c><c r="D3" s="3"><v>0.125</v></c><c r="E3" s="4"><v>85</v></c><c r="F3"><f>1+2</f><v>0.30000000000000004</v></c><c r="G3" t="inlineStr"><is><t>satır içi</t></is></c></row></sheetData><mergeCells><mergeCell ref="A1:B1"/></mergeCells></worksheet>'),
    'xl/worksheets/sheet2.xml': xml('<worksheet><sheetData/></worksheet>'),
  });
  const s = await xlsxOku(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.deepEqual(s.map(p => p.ad), ['Notlar & Ödev']);
  assert.deepEqual(s[0].satirlar.map(y => [y.r, y.h.map(c => c?.m)]), [[1, ['Öğrenci', , 'Kalın ']], [3, ['<b>', '26.12.2026', '26.12.2026 12:00', '%12,50', '85,00', '0,3', 'satır içi']]]);
  const h = tabloHtml(s[0]);
  assert.match(h, /colspan="2" rowspan="1">Öğrenci<\/td><td>Kalın/);
  assert.match(h, /&lt;b&gt;/);
  assert.equal(sutunAdi(27), 'AB');
  await assert.rejects(xlsxOku(strToU8('düz metin, zip değil, yeterince uzun').buffer), /Excel dosyası değil/);
});

test('CSV: ayraç, tırnak ve Türkçe Windows kodlaması', () => {
  assert.deepEqual(csvOku(strToU8('Ad;Not\r\n"Ali; ""A""";85,5\n'))[0].satirlar.map(y => y.h.map(c => c.m)), [['Ad', 'Not'], ['Ali; "A"', '85,5']]);
  assert.equal(csvOku(Uint8Array.from([0xd6, 0xf0, 0x2c, 0xfe]))[0].satirlar[0].h.map(c => c.m).join('|'), 'Öğ|ş');
});

test('bütünleme: notu girilmiş ders işaretlenir; kalan, notsuz ve başka dönemin notu işaretlenmez', () => {
  const but = takvim('butunleme', 'Bütünleme', ...['BİL 214', 'MAT 202', 'END 294', 'PSİ 103', 'TAR 101'].map(k => x(k, '2026-12-24', '')));
  const notlar = { liste: [{ term: '2026-2027 Güz', courses: [['BİL 214.2', 'BB'], ['MAT 202.1', 'FF'], ['END 294', 'DD'], ['PSİ 103', '']].map(([code, grade]) => ({ code, grade })) }, { term: '2025-2026 Güz', courses: [{ code: 'TAR 101', grade: 'AA' }] }] };
  assert.deepEqual(sinav.gecenler(but, notlar).exams.map(e => e.gecti ?? null), ['BB', null, null, null, null]);
  assert.equal(sinav.gecenler(FINAL, notlar), FINAL);
  assert.equal(sinav.gecenler(but, null).exams.some(e => e.gecti), false);
});
