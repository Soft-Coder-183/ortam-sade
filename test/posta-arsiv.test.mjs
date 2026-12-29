// Posta arşivi (scripts/posta-arsiv.mjs): sahte IMAP sunucusu, gerçek Gmail'e bağlanılmaz
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net';
import { calistir, eskileriSil, posta } from '../scripts/posta-arsiv.mjs';

const q = s => `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`;
const eml = (konu, govde, ek = 'Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit') => Buffer.from(`From: "Örnek Öğrenci" <ornek@etu.edu.tr>\r\nSubject: ${konu}\r\n${ek}\r\n\r\n${govde}`);
const KUTU = {
  11: eml(q('[ETÜ Ortam · Geri bildirim] Şu düğme'), 'Şu düğme çalışmıyor\r\na1 OK sahte satır'),
  12: eml('=?UTF-8?Q?[ET=C3=9C_Cep=27te_=C2=B7_Ders_?= =?UTF-8?Q?bilgisi]_B=C4=B0L_211?=', 'B=C4=B0L 211 | uzun=\r\n satır', 'Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable'),
  13: eml(q('Geri bildirim formu hakkında'), 'başka bir posta'),
  14: eml('Re: ' + q('[ETÜ Ortam · Geri bildirim] Şu düğme'), 'yanıt'),
};
async function sunucu(o = {}) {
  const tasinan = [], komutlar = [];
  const s = net.createServer(c => {
    c.write('* OK hazır\r\n'); let b = '';
    c.on('data', d => { b += d; let i; while ((i = b.indexOf('\r\n')) >= 0) { const [, t, k] = /^(\S+) (.*)$/.exec(b.slice(0, i)); b = b.slice(i + 2); komutlar.push(k);
      if (k.startsWith('LOGIN') && o.red) { c.write(`${t} NO [AUTHENTICATIONFAILED] Invalid credentials\r\n`); continue; }
      if (k.startsWith('LIST')) c.write('* LIST (\\HasNoChildren) "/" "INBOX"\r\n* LIST (\\All \\HasNoChildren) "/" "[Gmail]/T&APw-m Postalar"\r\n* LIST (\\HasNoChildren \\Trash) "/" "[Gmail]/&AMcA9g-p Kutusu"\r\n');
      if (k.startsWith('UID SEARCH')) c.write(`* SEARCH ${/Geri/.test(k) ? '11 13 14' : '12'}\r\n`);
      const f = /^UID FETCH (\d+)/.exec(k)?.[1];
      if (f) { const m = KUTU[f]; const v = Buffer.concat([Buffer.from(`* 1 FETCH (UID ${f} INTERNALDATE " 5-Dec-2026 10:00:00 +0000" BODY[] {${m.length}}\r\n`), m, Buffer.from(')\r\n')]); c.write(v.subarray(0, 90)); setTimeout(() => c.write(Buffer.concat([v.subarray(90), Buffer.from(`${t} OK bitti\r\n`)])), 5); continue; }
      const mv = /^UID MOVE (\d+)/.exec(k)?.[1];
      if (mv) { if (o.kop) { c.destroy(); return; } tasinan.push(mv); }
      c.write(`${t} OK bitti\r\n`); } });
    c.on('error', () => {});
  });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); s.unref();
  const klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'posta-'));
  return { tasinan, komutlar, klasor, kapat: () => s.close(), git: x => calistir({ soket: net.connect(s.address().port, '127.0.0.1'), adres: 'a@b.c', sifre: 'abcd efgh', klasor, ...x }) };
}

test('yalnızca uygulamanın postaları kaydedilir ve taşınır; başka posta ve yanıtlar yerinde kalır', async () => {
  const s = await sunucu(), r = await s.git();
  assert.deepEqual(r, { bulunan: 2, kaydedilen: 2, tasinan: 2, atlanan: 2 });
  assert.deepEqual(s.tasinan, ['11', '12']);
  assert.ok(s.komutlar.includes('LOGIN "a@b.c" "abcdefgh"') && s.komutlar.includes('SELECT "[Gmail]/T&APw-m Postalar"') && s.komutlar.includes('UID MOVE 11 "[Gmail]/&AMcA9g-p Kutusu"'));
  assert.match(s.komutlar.find(k => /Ders bilgisi/.test(k)), /older_than:7d/);
  const d = fs.readdirSync(s.klasor).sort();
  assert.equal(d.length, 4);
  const oku = p => fs.readFileSync(path.join(s.klasor, d.find(f => p.test(f))));
  assert.ok(oku(/geri-bildirim.*eml/).equals(KUTU[11]));
  const t = oku(/geri-bildirim.*txt/).toString();
  assert.match(t, /Yanıt adresi: ornek@etu\.edu\.tr/); assert.match(t, /Şu düğme çalışmıyor/); assert.doesNotMatch(t, /Örnek Öğrenci/);
  assert.match(oku(/ders-bilgisi.*txt/).toString(), /BİL 211 \| uzun satır/);
  s.kapat();
});
test('deneme hiçbir şeyi değiştirmez', async () => {
  const s = await sunucu(), r = await s.git({ deneme: true });
  assert.equal(r.bulunan, 2); assert.deepEqual(s.tasinan, []); assert.deepEqual(fs.readdirSync(s.klasor), []); s.kapat();
});
test('dosya yazılamazsa posta silinmez; bağlantı koparsa kayıt durur, yeniden çalışınca çoğalmaz', async () => {
  const s = await sunucu(), dosya = path.join(s.klasor, 'dosya'); fs.writeFileSync(dosya, '');
  await assert.rejects(s.git({ klasor: dosya })); assert.deepEqual(s.tasinan, []); s.kapat();
  const k = await sunucu({ kop: true });
  await assert.rejects(k.git(), /kapandı|ECONNRESET/); assert.equal(fs.readdirSync(k.klasor).length, 2);
  await assert.rejects(k.git()); assert.equal(fs.readdirSync(k.klasor).length, 2); k.kapat();
});
test('yanlış şifre LOGIN hatası verir', async () => { const s = await sunucu({ red: true }); await assert.rejects(s.git(), /LOGIN/); s.kapat(); });
test('6 aydan eski kayıtlar silinir, başka dosyalara dokunulmaz', () => {
  const k = fs.mkdtempSync(path.join(os.tmpdir(), 'posta-'));
  for (const f of ['2026-01-01_geri-bildirim_0123456789ab.eml', '2026-01-01_geri-bildirim_0123456789ab.txt', '2026-12-01_ders-bilgisi_0123456789ab.txt', '2020-01-01_notlarim.txt']) fs.writeFileSync(path.join(k, f), '');
  assert.equal(eskileriSil(k, Date.parse('2026-12-29')), 2);
  assert.deepEqual(fs.readdirSync(k).sort(), ['2020-01-01_notlarim.txt', '2026-12-01_ders-bilgisi_0123456789ab.txt']);
});
test('çok parçalı postada düz metin bulunur', () => {
  const m = posta(eml(q('[Ortam Sade · Geri bildirim] x'), '--S\r\nContent-Type: text/html\r\n\r\n<b>a</b>\r\n--S\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' + Buffer.from('Düz ğüş').toString('base64') + '\r\n--S--', 'Content-Type: multipart/alternative; boundary="S"'));
  assert.deepEqual([m.tur, m.metin], ['geri-bildirim', 'Düz ğüş']);
});
