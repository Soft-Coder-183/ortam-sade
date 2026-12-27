// Ders planı verisi: bu dönem notları (UBS + Ortam), bütünleme, kalan dönemler, seçmeliler, ders veri seti
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { okul, EMAIL, PASSWORD } from './sahte-okul.mjs';

const autologin = await import('../server/autologin.mjs');
const planner = await import('../server/plan.mjs');
const dersler = await import('../server/dersler.mjs');
const { dilTercihi } = await import('../server/ortam.mjs');

const satir = c => `<tr>${c.map(x => `<td>${x}</td>`).join('')}</tr>`;
const donem = (i, ad, l) => `<table id="rptSemesters_ctl0${i}_tblSemester">${satir([ad])}${l.map(([k, n, kr, g = '']) => satir([k, n, `${kr} | 6`, g, ''])).join('')}</table>`;
const TR = `<html><body><form><div id="pnlTranscript"><table class="tdRight"><tr><td>Bölüm</td><td>:</td><td>Yapay Zeka Mühendisliği</td></tr></table>
  ${donem(0, '2025-2026 Güz', [['MAT 101', 'Matematik I', 4, 'BB'], ['BİL 113', 'Bilgisayar Programlama I', 4, 'CB']])}
  ${donem(1, '2025-2026 Bahar', [['MAT 102', 'Matematik II', 4, 'FF'], ['BİL 214', 'Sistem Programlama', 4, 'FF']])}
  ${donem(2, '2026-2027 Güz', [['MAT 202', 'Diferansiyel Denklemler', 3], ['BİL 345', 'Olasılık Teorisi', 3, 'CB'], ['MAT 102', 'Matematik II', 4, 'FF'], ['BİL 214', 'Sistem Programlama', 4], ['PSİ 103', 'Psikolojiye Giriş I', 3, 'V']])}</div></form></body></html>`;
const NOTLAR = { liste: [{ term: '2026-2027 Güz', courses: [{ code: 'MAT 202', grade: 'DC' }, { code: 'BİL 345', grade: 'CB' }, { code: 'MAT 102', grade: 'FF' }, { code: 'BİL 214', grade: 'E' }] },
  { term: '2025-2026 Bahar', courses: [{ code: 'BİL 214', grade: 'FF' }] }] };
const c = (code, name, credit, elective = '') => ({ code, name, credit: String(credit), ects: '6', grade: '', status: 'Alınmadı', elective });
const MUF = { identity: { program: 'Yapay Zeka Mühendisliği' }, terms: [{ term: '4. Dönem', courses: [c('MAT 202', 'Diferansiyel Denklemler', 3)] }, { term: '5. Dönem', courses: [c('BİL 331', 'Algoritma Analizi', 3), c('İYD 1', 'İkinci Yabancı Dil 1', 3)] },
  { term: '6. Dönem', courses: [c('OEG 200', 'Ortak Eğitim I', 0)] }, { term: '7. Dönem', courses: [c('ASD-1', 'Alan Seçmeli Dersleri', 3), c('ASD-2', 'Alan Seçmeli Dersleri', 3, 'BİL 334')] }] };
const gun = s => Date.parse(s + 'T12:00:00Z');
const al = (now, notlar = NOTLAR) => planner.plan(async () => MUF, async () => notlar, async () => ({ tercih: 'İspanyolca' }), gun(now));

beforeEach(async () => { okul.reset(); okul.transkript = TR; await autologin.loginAll({ email: EMAIL, password: PASSWORD }, false); });

test('bütünleme döneminde notu girilen ders dönemden çıkmaz, FF ve E girilmemiş sayılır', async () => {
  const p = await al('2026-12-26');
  assert.equal(p.currentTerm, '2026-2027 Güz');
  assert.deepEqual(p.current.map(x => [x.code, x.posted, x.bekleyen]), [['MAT 202', 'DC', ''], ['BİL 345', 'CB', ''], ['MAT 102', '', 'FF'], ['BİL 214', '', 'E']]);
  assert.equal(p.current[3].prev.grade, 'FF');
  assert.equal(p.attempts.length, 4);                                        // bu dönemin notları denemelere karışmaz
});

test('bütünleme notları bildirildikten sonra FF kesinleşir; Ortam yoksa UBS notlarıyla gelir', async () => {
  assert.equal((await al('2027-01-07')).current.find(x => x.code === 'MAT 102').posted, 'FF');
  const p = await al('2026-12-26', null);
  assert.equal(p.notEksik, true);
  assert.deepEqual(p.current.map(x => x.posted), ['', 'CB', '', '']);
});

test('kalan dönemler, ortak eğitim yarıyılı ve seçmeli yerleri', async () => {
  okul.transkript = TR.replace(/2026-2027 Güz/, '2026-2027 Güz');
  const p = await al('2026-12-26');
  assert.equal(p.currentSem, 3);
  assert.deepEqual(p.kalan.map(k => [k.sem, k.ad, k.oe]), [[4, '2026-2027 Bahar', false], [5, '2026-2027 Yaz', false], [6, '2027-2028 Güz', true], [7, '2027-2028 Bahar', false]]);
  const y7 = p.curriculum.at(-1).courses;
  assert.deepEqual(y7.map(x => [x.tip, x.ders]), [['ASD', undefined], ['ASD', 'BİL 334']]);
  assert.match(p.bolum.surum, /Öncesinde/);
  assert.deepEqual(p.secmeli.ASD.listeler.map(l => l.ad), ['Yapay Zeka Alanı', 'Finans Alanı']);
  assert.equal(p.dil.dersler[0], 'İSP 001');
  assert.equal(p.bilgi['BİL 331'].durum.B.s, 'b');
});

test('ikinci yabancı dil tercihi sayfadaki karttan okunur', () => {
  assert.equal(dilTercihi('\n  İspanyolca \n   İkinci Yabancı Dil Tercihiniz\n'), 'İspanyolca');
  assert.equal(dilTercihi('İspanyolca İkinci Yabancı Dil Tercihiniz'), 'İspanyolca');
  assert.equal(dilTercihi('Kayıt bulunmamaktadır.'), '');
});

test('ders veri seti: kod yazımları, laboratuvar, açılma beklentisi, seçmeli adayları', () => {
  assert.equal(dersler.kod('bil 362 l'), 'BİL 362L');
  assert.equal(dersler.kod('YOK 999'), null);
  const o = dersler.ozet('BİL 362');
  assert.deepEqual([o.kredi, o.lab, o.labKredi], [3, 'BİL 362L', 1]);
  assert.equal(dersler.durum('BİL 211', 'G').s, 'x');
  assert.equal(dersler.durum('BİL 211', 'B').s, 'b');
  assert.deepEqual(dersler.onkosullar('YAP 441').dersler, ['BİL 212', 'BİL 345']);
  for (const b of dersler.veri().bolumler) for (const s of b.surumler) for (const d of s.donemler) for (const [k] of d[2]) assert.ok(dersler.secmeliYeri(k) || dersler.veri().dersler[k], `${b.ad}: ${k}`);
  assert.ok(dersler.adaylar(dersler.bolum('Makine Mühendisliği', '2026-2027 Güz'), 'ÜSD')[0].tahmini);
});

test('müfredat için bu dönemin notları: kesinleşen ayrılır, FF bütünleme bitene kadar ve E kesin değildir', async () => {
  const { notDurumu } = await import('../server/plan.mjs');
  const n = { liste: [{ term: '2025-2026 Bahar', courses: [{ code: 'BİL 211', grade: 'AA' }] },
    { term: '2026-2027 Güz', courses: [{ code: 'MAT 202', grade: 'dc' }, { code: 'MAT 102', grade: 'FF' }, { code: 'BİL 214', grade: 'E' }, { code: 'PSİ 103', grade: '' }] }] };
  assert.deepEqual(notDurumu(n, Date.parse('2026-12-27')).buDonem, { MAT202: { not: 'DC', kesin: true }, MAT102: { not: 'FF', kesin: false }, 'BİL214': { not: 'E', kesin: false } });
  assert.equal(notDurumu(n, Date.parse('2027-01-07')).buDonem.MAT102.kesin, true);
  assert.deepEqual(notDurumu({ liste: [] }).buDonem, {});
  assert.deepEqual(notDurumu(null).buDonem, {});
});
