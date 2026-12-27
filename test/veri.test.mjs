// Ders verisinin uygulama yenilenmeden güncellenmesi (sahte GitHub; gerçek istek gitmez)
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const KOK = path.resolve(import.meta.dirname, '..'), eskiCwd = process.cwd(), gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'veri-'));
process.chdir(gecici);                                    // .cache buraya yazılır
after(() => { process.chdir(eskiCwd); fs.rmSync(gecici, { recursive: true, force: true }); });
const veri = await import('../server/veri.mjs'), program = await import('../server/program.mjs'), dersler = await import('../server/dersler.mjs');
const { ozetler } = await import('../scripts/veri-surum.mjs');
const paket = JSON.parse(fs.readFileSync(path.join(KOK, 'data/veri-surum.json'), 'utf8')), sha = s => crypto.createHash('sha256').update(s).digest('hex');
const oku = f => JSON.parse(fs.readFileSync(path.join(KOK, 'data', f), 'utf8'));

let sunulan = {}, istek = [];
globalThis.fetch = async u => { const ad = String(u).split('/').pop(); istek.push(ad); assert.match(String(u), /^https:\/\/raw\.githubusercontent\.com\/Soft-Coder-183\/ortam-sade\/main\/data\//); return ad in sunulan ? new Response(sunulan[ad]) : new Response('', { status: 404 }); };
function yayinla(no, prog, ders = JSON.stringify(oku('dersler.json')), ek = {}) {
  sunulan = { 'ders-programi.json': prog, 'dersler.json': ders };
  sunulan['veri-surum.json'] = JSON.stringify({ bicim: 1, no, donem: JSON.parse(prog).term, tarih: '2027-01-20', ozet: { 'ders-programi.json': sha(prog), 'dersler.json': sha(ders) }, ...ek });
}
const bahar = JSON.stringify({ term: '2026-2027 Bahar', updated: '2027-01-20', courses: [{ c: 'BİL 211', n: 'Deneme', s: [{ s: '1', h: 'Ada Örnek', m: [[1, '08:30', '10:20']] }] }] });

test('veri-surum.json dosyalarla aynı (veri değişince scripts/veri-surum.mjs koşulmalı)', () => assert.deepEqual(paket.ozet, ozetler()));

test('yeni program: sorulur, onaydan önce inmez, onayla hemen kullanılır', async () => {
  yayinla(paket.no + 10, bahar);
  const d = await veri.denetle(true);
  assert.deepEqual([d.yeni, d.acil, d.donem], [true, true, '2026-2027 Bahar']);
  assert.deepEqual(istek, ['veri-surum.json']);
  assert.equal(program.get().term, paket.donem);
  let haber = 0; veri.degisince(() => haber++);
  assert.equal(dersler.kod('bil211'), 'BİL 211');
  assert.equal((await veri.uygula()).yeni, false);
  assert.equal(program.get().term, '2026-2027 Bahar');
  assert.equal(haber, 1);
  assert.equal(dersler.kod('bil211'), 'BİL 211');
  const yeniden = await import('../server/veri.mjs?yeniden');                      // uygulama kapanıp açıldı
  assert.equal(yeniden.oku('ders-programi.json').term, '2026-2027 Bahar');
});

test('yalnızca ders bilgisi değiştiyse öne çıkarılmaz', async () => {
  yayinla(paket.no + 20, bahar, JSON.stringify({ ...oku('dersler.json'), guncel: '2027-01-21' }));
  const d = await veri.denetle(true);
  assert.deepEqual([d.yeni, d.acil], [true, false]);
  await veri.uygula();
  assert.deepEqual(fs.readdirSync('.cache/ders-verisi').sort(), [`${paket.no + 20}-ders-programi.json`, `${paket.no + 20}-dersler.json`, 'veri-surum.json'].sort());      // eskisi silindi
});

test('bozuk, eksik, yapısı değişmiş ya da eski veri kullanılmaz', async () => {
  yayinla(paket.no + 30, bahar); sunulan['ders-programi.json'] = bahar.replace('Ada', 'Eda');
  await assert.rejects(veri.uygula(), /doğrulanamadı/);
  yayinla(paket.no + 30, JSON.stringify({ term: '2026-2027 Yaz', courses: [] }));
  await assert.rejects(veri.uygula(), /eksik/);
  assert.equal(program.get().term, '2026-2027 Bahar');
  yayinla(paket.no + 30, bahar, undefined, { bicim: 2 });
  assert.equal((await veri.denetle(true)).yeni, false);
  yayinla(paket.no + 5, bahar);
  assert.equal((await veri.denetle(true)).yeni, false);
  fs.rmSync(`.cache/ders-verisi/${paket.no + 20}-dersler.json`);                   // yarım kalmış indirme: uygulamayla gelen
  assert.equal((await import('../server/veri.mjs?yarim')).oku('ders-programi.json').term, paket.donem);
});
