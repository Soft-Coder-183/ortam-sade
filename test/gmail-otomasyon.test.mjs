// Gmail otomasyonu (scripts/gmail-otomasyon.gs): sahte GmailApp, gerçek Gmail'e bağlanılmaz
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import vm from 'node:vm';
import { coz } from '../server/ders-katki.mjs';

const GUN = 86400000, SIMDI = Date.parse('2027-06-01T09:00:00+03:00');
function kutu(postalar, o = {}) {
  const giden = [], okunan = [], kayit = [], tetik = [];
  const ip = (p, i) => {
    const t = { p, etiket: new Set(p.etiket), getId: () => 't' + i, getFirstMessageSubject: () => p.konu, addLabel: l => t.etiket.add(l), getMessages: () => [t.m] };
    t.m = { cop: false, getFrom: () => p.kimden ?? '"Ada Örnek" <ada@etu.edu.tr>', getDate: () => new Date(SIMDI - p.gun * GUN), getPlainBody: () => { okunan.push(p.konu); return p.govde ?? ''; }, isInTrash: () => t.m.cop, moveToTrash: () => { t.m.cop = true; }, getThread: () => t };
    return t;
  };
  const l = postalar.map(ip);
  const uyar = (t, s) => !t.m.cop && [...s.matchAll(/(-?)label:(\S+)/g)].every(([, e, ad]) => t.etiket.has(ad) !== !!e)
    && (!/older_than:(\d+)d/.test(s) || t.p.gun > +/older_than:(\d+)d/.exec(s)[1])
    && (!/subject:/.test(s) || [...s.matchAll(/subject:"([^"]+)"/g)].some(([, k]) => t.p.konu.includes(k)));
  class Zaman extends Date { constructor(...a) { super(...(a.length ? a : [SIMDI])); } static now() { return SIMDI; } }
  const c = vm.createContext({ Date: Zaman, console: { log: x => kayit.push(x) }, Session: { getEffectiveUser: () => ({ getEmail: () => 'ben@example.com' }) },
    ScriptApp: { getProjectTriggers: () => [...tetik], deleteTrigger: t => tetik.splice(tetik.indexOf(t), 1), newTrigger: f => { const z = { timeBased: () => z, atHour: () => z, everyDays: () => z, inTimezone: () => z, create: () => tetik.push(f) }; return z; } },
    GmailApp: { search: (s, b, n) => l.filter(t => uyar(t, s)).slice(b, b + n), getUserLabelByName: ad => ad, createLabel: ad => ad,
      createDraft: (kime, konu, govde) => ({ send: () => { if (o.red) throw new Error('kota'); giden.push({ kime, konu, govde }); const t = ip({ konu, govde, gun: 0 }, 'o' + l.length); l.push(t); return t.m; } }) } });
  vm.runInContext(fs.readFileSync(new URL('../scripts/gmail-otomasyon.gs', import.meta.url), 'utf8'), c);
  return { c, l, giden, okunan, kayit, tetik };
}
const DERS = "[ETÜ Cep'te · Ders bilgisi] BİL 211 #a1", GERI = '[ETÜ Ortam · Geri bildirim] Düğme çalışmıyor';
const govde = (kod, not = '') => `Ders bilgisi\r\n\r\n${kod} | 2023-2024 Bahar | ortalama: 2,5 | oy: aaaaaaaa |\r\nOrtam'dan${not}\r\n\r\n----\r\nETÜ Cep'te 1.28.0\r\nAda Örnek ada@etu.edu.tr`;

test('özet: gönderenin adı, adresi ve numarası gitmez; satırlar okunur, etiketlenir, ikinci kez gitmez', () => {
  const k = kutu([{ konu: DERS, gun: 1, govde: 'Kimden: Ada Örnek <ada@etu.edu.tr>\n' + govde('BİL 211', ' | ek bilgi: bana ada@etu.edu.tr ya da 0532 123 45 67') }, { konu: DERS, gun: 0, govde: govde('MAT 101') },
    { konu: DERS, gun: 1, govde: govde('FİZ 101'), kimden: 'x@etu.edu.tr.example.com' }, { konu: DERS, gun: 155.5, govde: govde('KİM 101') }, { konu: GERI, gun: 1, govde: 'gizli' }, { konu: 'Ders bilgisi hakkında', gun: 1, govde: govde('TAR 101') }]);
  k.c.dene();
  assert.deepEqual([k.giden.length, k.l.filter(t => t.etiket.size || t.m.cop).length], [0, 0]);               // deneme hiçbir şeyi değiştirmez
  k.c.gunluk(); k.c.gunluk();
  assert.equal(k.giden.length, 1);
  const g = k.giden[0];
  assert.deepEqual([g.kime, g.konu], ['ben@example.com', '[Ders bilgisi özeti] 2 posta']);
  assert.ok(!/@|Ada|0532|4567|FİZ|KİM|TAR|gizli/.test(g.govde), g.govde);
  const r = coz(g.govde);
  assert.deepEqual([r.bozuk, r.satirlar.map(x => [x.kod, x.ort, x.oy, x.o])], [[], [['BİL 211', 2.5, 'aaaaaaaa', true], ['MAT 101', 2.5, 'aaaaaaaa', true]]]);
  assert.ok(!k.okunan.includes(GERI));                                                                         // geri bildirimin içeriğine bakılmaz
});

test('silme: işlenmiş 30, geri bildirim ve işlenmemiş 150 gün; başka postaya dokunulmaz', () => {
  const k = kutu([{ konu: DERS, gun: 31, etiket: ['ders-islendi'] }, { konu: DERS, gun: 29, etiket: ['ders-islendi'] }, { konu: '[Ders bilgisi özeti] 1 posta', gun: 31, etiket: ['ders-ozet'] },
    { konu: GERI, gun: 149 }, { konu: GERI, gun: 151 }, { konu: DERS, gun: 140, govde: 'bozuk' }, { konu: DERS, gun: 149, govde: 'bozuk' }, { konu: 'Geri bildirim formu', gun: 400 }, { konu: 'Kişisel', gun: 400, etiket: ['ders-islendi'] }]);
  k.c.gunluk();
  assert.deepEqual(k.l.map(t => t.m.cop), [true, false, true, false, true, false, false, false, false]);
});

test('özet gönderilemezse posta etiketlenmez; kurulum tek tetikleyici bırakır', () => {
  const k = kutu([{ konu: DERS, gun: 1, govde: govde('BİL 211') }], { red: true });
  assert.throws(() => k.c.gunluk(), /kota/);
  assert.equal(k.l[0].etiket.size, 0);
  const y = kutu([]); y.c.kur(); y.c.kur(); assert.deepEqual(y.tetik, ['gunluk']);
});
