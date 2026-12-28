// Ders Arşivi'nde indirme: kayıt yeri penceresi (sahte çalıştırıcı), klasöre yazma ve zip'lerin nereye açıldığı (Google Drive'ın sahtesi).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';

const GECICI = fs.mkdtempSync(path.join(os.tmpdir(), 'arsiv-indir-'));
process.chdir(GECICI);                                                    // .cache ve İndirilenler gerçek klasörlere yazılmasın
Object.assign(process.env, { HOME: GECICI, USERPROFILE: GECICI });
const arsiv = await import('../server/arsiv.mjs'), toplu = await import('../server/toplu.mjs');
test.after(() => { process.chdir(os.tmpdir()); fs.rmSync(GECICI, { recursive: true, force: true }); });

const id = k => (k + 'x'.repeat(33)).slice(0, 33), KLASOR = id('kok'), LAB = id('lab');
const z = o => Buffer.from(zipSync(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, strToU8(v)]))));
const giris = (i, ad, kl) => `<div class="flip-entry"><a href="https://drive.google.com/${kl ? 'drive/folders/' + i : 'file/d/' + i + '/view'}"><div class="flip-entry-title">${ad}</div></a></div>`;
const DOSYA = {
  lab1: ['lab.zip', z({ 'lab/src/a.c': 'a', 'lab/src/A.c': 'A', 'lab/oku.txt': 'zip içi' })],          // tek kök klasör, adı zip'le aynı
  lab2: ['lab.zip', z({ 'x.txt': 'ikinci' })],                                                         // aynı adlı ikinci zip
  odev: ['Ödev.zip', z({ '../../../kotu.txt': 'k', '/etc/kotu.txt': 'e', 'C:\\Windows\\kotu.txt': 'c', '..\\..\\kotu.txt': 'w', 'soru/1.txt': '1' })],
  bozuk: ['bozuk.zip', Buffer.from('zip değil')],
  oku: ['oku.txt', Buffer.from('dışarıdaki')], ic: ['oku.txt', Buffer.from('Drive klasöründeki')], xls: ['liste.xls', Buffer.from('eski')],
};
const SAYFA = { [KLASOR]: giris(LAB, 'lab', true) + ['lab1', 'lab2', 'odev', 'bozuk', 'oku'].map(k => giris(id(k), DOSYA[k][0])).join(''), [LAB]: giris(id('ic'), 'oku.txt') };
let istek = 0;
globalThis.fetch = async u => {
  istek++;
  const url = new URL(u), k = url.searchParams.get('id');
  if (url.pathname === '/embeddedfolderview') return new Response(`<div class="flip-entries">${SAYFA[k]}</div>`);
  const f = Object.entries(DOSYA).find(([a]) => id(a) === k)[1];
  return new Response(f[1], { headers: { 'content-disposition': `attachment; filename="x"; filename*=UTF-8''${encodeURIComponent(f[0])}`, 'content-length': String(f[1].length) } });
};
const asil = process.platform;
const windows = async fn => { Object.defineProperty(process, 'platform', { value: 'win32' }); try { return await fn(); } finally { Object.defineProperty(process, 'platform', { value: asil }); } };
const agac = (d, on = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap(x => (x.isDirectory() ? agac(path.join(d, x.name), on + x.name + '/') : [[on + x.name, fs.readFileSync(path.join(d, x.name), 'utf8')]]));
const sec = yol => 'SEC ' + Buffer.from(yol).toString('base64');
const coz = girdi => JSON.parse(Buffer.from(girdi, 'base64').toString('utf8'));

const beklenen = acik => {
  assert.equal(acik['lab/oku.txt'], 'Drive klasöründeki');                // Drive'daki "lab" klasörü zip'lerle karışmaz
  const [bir, iki] = ['lab (2)', 'lab (3)'].map(k => Object.fromEntries(Object.entries(acik).filter(([p]) => p.startsWith(k + '/')).map(([p, v]) => [p.slice(k.length + 1), v])));
  const [lab, x] = bir['x.txt'] ? [iki, bir] : [bir, iki];
  assert.deepEqual(x, { 'x.txt': 'ikinci' });
  assert.deepEqual(Object.keys(lab).sort(), ['oku.txt', 'src/A (2).c', 'src/a.c'].sort());   // iç içe "lab/lab" yok, harf farkı ezmez
  assert.equal(lab['oku.txt'], 'zip içi');
  assert.equal(acik['oku.txt'], 'dışarıdaki');
  assert.equal(acik['bozuk.zip'], 'zip değil');
  assert.equal(acik['Ödev/soru/1.txt'], '1');
  assert.equal(Object.keys(acik).filter(k => k.includes('kotu')).every(k => k.startsWith('Ödev/')), true);
  assert.equal(Object.keys(acik).some(k => k.split('/').includes('..')), false);
  assert.equal(Object.keys(acik).length, 12);
};

test('zipleri açarak indir: her zip kendi klasöründe, yapı korunur, dışarı yazılmaz', async () => {
  const ac = async b => Object.fromEntries(Object.entries(unzipSync(new Uint8Array((await arsiv.indir(b)).body))).map(([k, v]) => [k, strFromU8(v)]));
  beklenen(await ac({ id: KLASOR, ayikla: true }));
  assert.deepEqual(Object.keys(await ac({ id: id('lab2'), dosya: true, ad: 'lab.zip' })), ['lab/x.txt']);
  // Klasöre yazınca da aynı; seçilen yerin dışına hiçbir şey çıkmaz
  const yer = path.join(GECICI, 'Seçilen Yer'); fs.mkdirSync(yer);
  await windows(async () => {
    const r = await arsiv.indir({ id: KLASOR, ayikla: true, klasor: true }, { yerSec: async () => ({ yol: yer, secildi: true }) });
    assert.equal(r.ok, true); assert.equal(path.dirname(r.dir), yer); assert.equal(r.count, 12);
    beklenen(Object.fromEntries(agac(r.dir)));
    assert.deepEqual(fs.readdirSync(yer), [path.basename(r.dir)]);
    assert.equal(agac(GECICI).filter(([p]) => p.includes('kotu')).every(([p]) => p.startsWith('Seçilen Yer/')), true);
    // Tek zip: hedef klasör zip'in adını taşır, içinde ikinci "lab" açılmaz
    const t = await arsiv.indir({ id: id('lab1'), dosya: true, ad: 'lab.zip', klasor: true }, { yerSec: async () => ({ yol: yer }) });
    assert.equal(path.basename(t.dir), 'lab');
    assert.deepEqual(agac(t.dir).map(x => x[0]).sort(), ['oku.txt', 'src/A (2).c', 'src/a.c'].sort());
  });
});

test('kayıt yeri penceresi: seçilen, vazgeçilen, açılamayan, hatırlanan', async () => {
  const yer = path.join(GECICI, 'Belgeler ğüşİ'); fs.mkdirSync(yer);
  fs.rmSync('.cache/indirme-yeri.json', { force: true });
  let girdi, betik;
  const calistir = out => async (b, g) => { betik = b; girdi = coz(g); if (out instanceof Error) throw out; return out; };
  assert.deepEqual(await toplu.yerSec({ calistir: calistir(sec(yer) + '\r\n') }), { yol: yer, secildi: true });
  assert.equal(girdi.baslangic, path.join(GECICI, 'Downloads'));           // ilk kez: İndirilenler
  assert.equal(betik, toplu.PENCERE);                                     // betik sabittir, içine yol yazılmaz
  assert.deepEqual(await toplu.yerSec({ calistir: calistir('IPTAL') }), { vazgecildi: true });
  for (const kotu of [new Error('spawn ENOENT'), '', 'rastgele', sec('goreli/yol'), sec(path.join(GECICI, 'yok'))]) {
    const r = await toplu.yerSec({ calistir: calistir(kotu) });
    assert.equal(r.yol, path.join(GECICI, 'Downloads')); assert.match(r.uyari, /İndirilenler/);
  }
  await windows(async () => {
    const once = istek;
    assert.deepEqual(await arsiv.indir({ id: KLASOR, klasor: true }, { yerSec: o => toplu.yerSec({ ...o, calistir: calistir('IPTAL') }) }), { ok: false, vazgecildi: true });
    assert.equal(istek, once); assert.equal(arsiv.is.calisiyor, false);    // vazgeçilince hiçbir şey indirilmez
    // İstemciden gelen yol metni yok sayılır
    const r = await arsiv.indir({ id: LAB, klasor: true, yer: { yol: '/' }, yol: '/' }, { yerSec: o => toplu.yerSec({ ...o, calistir: calistir(sec(yer)) }) });
    assert.equal(path.dirname(r.dir), yer);
    await toplu.yerSec({ calistir: calistir('IPTAL') });
    assert.equal(girdi.baslangic, yer);                                   // son seçilen hatırlanır
    const y = await arsiv.indir({ id: LAB, klasor: true }, { yerSec: o => toplu.yerSec({ ...o, calistir: calistir(new Error('yok')) }) });
    assert.equal(path.dirname(y.dir), path.join(GECICI, 'Downloads')); assert.match(y.uyari, /açılamadı/);
    fs.rmSync(yer, { recursive: true });
    await toplu.yerSec({ calistir: calistir('IPTAL') });
    assert.equal(girdi.baslangic, path.join(GECICI, 'Downloads'));         // seçilen klasör silinmişse yeniden İndirilenler
  });
});

test('gerçek çalıştırıcı: PowerShell yoksa İndirilenler, durdurulunca vazgeçilir', { skip: asil === 'win32' }, async () => {
  assert.match((await toplu.yerSec()).uyari, /açılamadı/);
  const bin = path.join(GECICI, 'bin'), once = process.env.PATH; fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'powershell.exe'), '#!/bin/sh\nexec sleep 20\n', { mode: 0o755 });
  process.env.PATH = bin + ':' + once;
  try {
    assert.deepEqual(await toplu.yerSec({ iptal: () => true }), { vazgecildi: true });
    fs.writeFileSync(path.join(bin, 'powershell.exe'), '#!/bin/sh\ncat > girdi.txt\nprintf "SEC %s" "$(printf %s "$PWD" | base64 -w0)"\n', { mode: 0o755 });
    assert.deepEqual(await toplu.yerSec(), { yol: fs.realpathSync(GECICI), secildi: true });
    assert.match(coz(fs.readFileSync('girdi.txt', 'utf8')).baslik, /ineceği yeri/);
  } finally { process.env.PATH = once; }
});

test('telefonda yer sorulmaz, İndirilenler\'e yazılır', async () => {
  const yazilan = [];
  globalThis.Native = { saveTo: (d, a) => { yazilan.push(`${d}/${a}`); return ''; } };
  try {
    assert.equal(await toplu.yerSec({ calistir: () => assert.fail() }), null);
    const r = await arsiv.indir({ id: LAB, klasor: true });
    assert.match(r.dir, /^İndirilenler\//); assert.equal(yazilan.length, 1);
  } finally { delete globalThis.Native; }
});
