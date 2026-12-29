// Geri bildirim ve ders bilgisi postalarını Gmail'den bilgisayara kaydeder, kaydı doğrulanan postayı Gmail'in çöp kutusuna taşır.
// Geliştiricinin kendi bilgisayarında çalışır (posta-arsiv.ps1 başlatır; adres ve uygulama şifresi ortam değişkeninden gelir).
// Ekrana yalnızca sayılar yazılır: konu, gönderen ve içerik yazılmaz. 6 aydan eski kayıtlar silinir (docs/gizlilik.html'deki söz).
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const SAKLAMA_GUN = 180;
const DERS_BEKLE = 7;                    // ders bilgisi postaları veri setine işlenene kadar kutuda kalır
const TUR = { 'geri bildirim': 'geri-bildirim', 'ders bilgisi': 'ders-bilgisi' };
const KONU = /^\[(?:ETÜ Ortam|ETÜ Cep(?:['’]te)?|Ortam Sade) · (Geri bildirim|Ders bilgisi)\]/;
const DOSYA = /^(\d{4}-\d\d-\d\d)_(?:geri-bildirim|ders-bilgisi)_[0-9a-f]{12}\.(?:eml|txt)$/;

// ---------- küçük IMAP istemcisi ----------
export class Imap {
  constructor(soket) {
    this.s = soket; this.buf = Buffer.alloc(0); this.no = 0; this.bekleyen = null; this.hata = null;
    soket.on('data', d => { this.buf = Buffer.concat([this.buf, d]); this.bekleyen?.(); });
    const bitti = e => { this.hata ??= e instanceof Error ? e : new Error('Bağlantı kapandı'); this.bekleyen?.(); };
    soket.on('error', bitti); soket.on('close', bitti);
    soket.setTimeout?.(60_000, () => soket.destroy(new Error('Gmail yanıt vermedi')));
  }
  // Tampondaki ilk tam yanıt: { satir, ekler: [Buffer] }; {n} ile gelen veriler ekler'de, satırda yerlerine \0 yazar
  parca() {
    let i = 0, satir = ''; const ekler = [];
    for (;;) {
      const son = this.buf.indexOf('\r\n', i);
      if (son < 0) return null;
      const l = this.buf.toString('latin1', i, son), m = /\{(\d+)\}$/.exec(l);
      i = son + 2;
      if (!m) { this.buf = this.buf.subarray(i); return { satir: satir + l, ekler }; }
      const n = +m[1];
      if (this.buf.length < i + n) return null;
      ekler.push(Buffer.from(this.buf.subarray(i, i + n))); satir += l.slice(0, m.index) + '\0'; i += n;
    }
  }
  async oku() {
    for (;;) {
      const p = this.parca();
      if (p) return p;
      if (this.hata) throw this.hata;
      await new Promise(r => { this.bekleyen = r; });
      this.bekleyen = null;
    }
  }
  async komut(metin) {
    const etiket = `a${++this.no}`, out = [];
    this.s.write(`${etiket} ${metin}\r\n`);
    for (;;) {
      const p = await this.oku();
      if (!p.satir.startsWith(etiket + ' ')) { out.push(p); continue; }
      if (!p.satir.startsWith(etiket + ' OK')) throw new Error(`Gmail kabul etmedi (${metin.split(' ')[0]}): ${p.satir.slice(etiket.length + 1, 160)}`);
      return out;
    }
  }
}
const tirnak = s => `"${String(s).replace(/[\\"]/g, '\\$&')}"`;

// ---------- posta metni ----------
const coz = (buf, kod, karakter = 'utf-8') => {
  const k = String(kod ?? '').trim().toLowerCase();
  const b = k === 'base64' ? Buffer.from(buf.toString('latin1'), 'base64')
    : k === 'quoted-printable' ? Buffer.from(buf.toString('latin1').replace(/=\r?\n/g, '').replace(/=([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1') : buf;
  try { return new TextDecoder(karakter).decode(b); } catch { return b.toString('utf8'); }
};
export const kelime = s => String(s ?? '').replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi, '$1')
  .replace(/(?:=\?([^?]+)\?([bq])\?([^?]*)\?=)+/gi, dizi => {          // art arda gelen parçalar aynı harfi bölebilir: önce birleştir
    const p = [...dizi.matchAll(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi)];
    const b = Buffer.concat(p.map(([, , t, v]) => (t.toLowerCase() === 'b' ? Buffer.from(v, 'base64')
      : Buffer.from(v.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1'))));
    try { return new TextDecoder(p[0][1]).decode(b); } catch { return b.toString('utf8'); }
  });
function bol(ham) {
  let i = ham.indexOf('\r\n\r\n');
  const ust = ham.toString('utf8', 0, i < 0 ? ham.length : i).replace(/\r\n[ \t]+/g, ' ');
  const al = ad => new RegExp(`^${ad}:[ \\t]*(.*)$`, 'im').exec(ust)?.[1] ?? '';
  return { al, govde: i < 0 ? Buffer.alloc(0) : ham.subarray(i + 4) };
}
function duzMetin(ham, derin = 0) {
  const { al, govde } = bol(ham), tip = al('Content-Type') || 'text/plain';
  const sinir = /boundary="?([^";]+)"?/i.exec(tip)?.[1];
  if (/^multipart\//i.test(tip) && sinir && derin < 5) {
    for (const p of govde.toString('latin1').split(`--${sinir}`).slice(1, -1)) { const m = duzMetin(Buffer.from(p.replace(/^\r\n/, ''), 'latin1'), derin + 1); if (m) return m; }
    return '';
  }
  return /^text\/plain/i.test(tip) ? coz(govde, al('Content-Transfer-Encoding'), /charset="?([^";\s]+)/i.exec(tip)?.[1]) : '';
}
// Kayıt metninde ad yazılmaz, yalnızca yanıt için adres
export function posta(ham) {
  const { al } = bol(ham), konu = kelime(al('Subject')).trim(), t = KONU.exec(konu)?.[1];
  return { konu, tur: t ? TUR[t.toLowerCase()] : null, adres: /[^\s<>"]+@[^\s<>"]+/.exec(al('From').replace(/"[^"]*"/g, ''))?.[0] ?? '', metin: duzMetin(ham).trim() };
}

// ---------- iş ----------
const AY = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const gunu = satir => { const m = /INTERNALDATE "\s*(\d+)-(\w{3})-(\d{4})/i.exec(satir); return m ? `${m[3]}-${String(AY.indexOf(m[2].toLowerCase()) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
// Yarım kalmış yazma doğrulamadan geçmez: önce geçici ad, geri okuyup karşılaştır, sonra asıl ad
function yaz(dosya, veri) {
  const gecici = dosya + '.yarim';
  const fd = fs.openSync(gecici, 'w');
  try { fs.writeFileSync(fd, veri); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  if (!fs.readFileSync(gecici).equals(Buffer.from(veri))) throw new Error('Dosya doğrulanamadı');
  fs.renameSync(gecici, dosya);
}
export function eskileriSil(klasor, simdi = Date.now()) {
  let n = 0;
  for (const f of fs.existsSync(klasor) ? fs.readdirSync(klasor) : []) {
    const m = DOSYA.exec(f);
    if (m && simdi - Date.parse(m[1]) > SAKLAMA_GUN * 86_400_000) { fs.rmSync(path.join(klasor, f)); n++; }
  }
  return n;
}
export async function calistir(o) { try { return await isle(o); } finally { o.soket.destroy(); } }
async function isle({ soket, adres, sifre, klasor, deneme = false }) {
  const im = new Imap(soket), sonuc = { bulunan: 0, kaydedilen: 0, tasinan: 0, atlanan: 0 };
  await im.oku();                                                                      // karşılama
  await im.komut(`LOGIN ${tirnak(adres)} ${tirnak(sifre.replace(/\s/g, ''))}`);
  const kutular = (await im.komut('LIST "" "*"')).map(p => ({ ozel: p.satir, ad: p.ekler[0]?.toString('latin1') ?? /("(?:[^"\\]|\\.)*"|\S+)$/.exec(p.satir)?.[1].replace(/^"|"$/g, '').replace(/\\(.)/g, '$1') }));
  const bul = b => kutular.find(k => k.ozel.includes(b))?.ad;
  const cop = bul('\\Trash');
  if (!cop) throw new Error('Gmail\'in çöp kutusu bulunamadı (Ayarlar > Etiketler > Çöp Kutusu: "IMAP\'te göster")');
  await im.komut(`SELECT ${tirnak(bul('\\All') ?? 'INBOX')}`);
  const uidler = new Set();
  for (const q of ['subject:"Geri bildirim"', `subject:"Ders bilgisi" older_than:${DERS_BEKLE}d`])
    for (const p of await im.komut(`UID SEARCH X-GM-RAW ${tirnak(q + ' -in:sent -in:drafts')}`)) for (const u of /^\* SEARCH(.*)$/.exec(p.satir)?.[1].match(/\d+/g) ?? []) uidler.add(u);
  if (!deneme) fs.mkdirSync(klasor, { recursive: true });
  for (const uid of uidler) {
    const p = (await im.komut(`UID FETCH ${uid} (UID INTERNALDATE BODY.PEEK[])`)).find(x => x.ekler.length && /FETCH/.test(x.satir)), ham = p?.ekler.at(-1), gun = p && gunu(p.satir);
    const x = ham && posta(ham);
    if (!x?.tur || !gun) { sonuc.atlanan++; continue; }                                 // konusu benzeyen başka posta: dokunulmaz
    sonuc.bulunan++;
    if (deneme) continue;
    const ad = path.join(klasor, `${gun}_${x.tur}_${crypto.createHash('sha256').update(ham).digest('hex').slice(0, 12)}`);
    yaz(ad + '.eml', ham);
    yaz(ad + '.txt', `Tarih: ${gun}\r\nYanıt adresi: ${x.adres}\r\nKonu: ${x.konu}\r\n\r\n${x.metin || '(Metin okunamadı, aynı adlı .eml dosyasını aç)'}\r\n`);
    sonuc.kaydedilen++;
    await im.komut(`UID MOVE ${uid} ${tirnak(cop)}`);
    sonuc.tasinan++;
  }
  await im.komut('LOGOUT').catch(() => {});
  return sonuc;
}

if (process.argv[1] === import.meta.filename) {
  const { POSTA_ADRES: adres, POSTA_SIFRE: sifre, POSTA_KLASOR: klasor } = process.env, deneme = process.argv.includes('--deneme');
  try {
    if (!adres || !sifre || !klasor) throw new Error('posta-arsiv.ps1 ile çalıştır');
    const soket = tls.connect({ host: 'imap.gmail.com', port: 993, servername: 'imap.gmail.com' });
    const r = await calistir({ soket, adres, sifre, klasor, deneme });
    console.log(deneme ? `Deneme: ${r.bulunan} posta kaydedilip silinecekti, hiçbir şey değişmedi.` : `${r.kaydedilen} posta kaydedildi, ${r.tasinan} posta çöp kutusuna taşındı.`);
    if (!deneme) { const n = eskileriSil(klasor); if (n) console.log(`${SAKLAMA_GUN} günden eski ${n} dosya silindi.`); }
    process.exit(0);
  } catch (e) { console.error('Olmadı: ' + e.message); process.exit(/LOGIN/.test(e.message) ? 2 : 1); }
}
