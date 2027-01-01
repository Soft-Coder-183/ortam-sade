// Gmail otomasyonu: geliştiriciye gelen postaların geldiği Gmail hesabında, Google Apps Script'te (script.google.com) her gün çalışır.
//   1. Yeni ders bilgisi postalarının yalnızca ders satırlarını alır, adresleri ve numaraları siler, tek "özet" posta olarak hesabın kendisine gönderir.
//      Claude yalnızca bu özeti okur; gönderenin adresini görmez. İşlenen posta "ders-islendi", özet "ders-ozet" etiketini alır.
//   2. Süresi dolan postaları çöpe taşır (Gmail çöpü 30 gün sonra kendisi boşaltır). Geri bildirimin içeriğine hiç bakmaz.
// Kurulum: yapıştır, kaydet, önce "dene" (hiçbir şey değiştirmez, ne yapacağını yazar), sonra "kur" çalıştır. Durdurmak için "durdur".

const ISLENDI = 'ders-islendi', OZET = 'ders-ozet';
const DERS_GUN = 30;                        // işlenen ders bilgisi ve özetler
const SAKLAMA_GUN = 150;                    // geri bildirim ve işlenememiş ders bilgisi; çöpteki 30 günle en geç 6 ay (docs/gizlilik.html)
const ILK = new Date('2026-12-31T12:00:00+03:00');      // daha eskileri elle işlendi, özete girmez
const KONU = /^\[[^\]]+ · (Ders bilgisi|Geri bildirim)\]/;
const OKUL = /@([a-z0-9-]+\.)*etu\.edu\.tr>?\s*$/i;
const EN_COK = 120000;                      // bir özetin en çok karakteri

function dene() { calis_(true); }
function gunluk() { calis_(false); }
function kur() {
  durdur();
  ScriptApp.newTrigger('gunluk').timeBased().atHour(9).everyDays(1).inTimezone('Europe/Istanbul').create();
  gunluk();
  console.log('Kuruldu: her gün 09.00-10.00 arasında çalışacak.');
}
function durdur() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
}

// "Ders bilgisi" başlığı ile "----" arasındaki satırlar; üstündeki ve altındaki hiçbir şey alınmaz
function satirlar_(govde) {
  const l = String(govde).replace(/\r/g, '').split('\n'), b = l.findIndex(x => x.trim() === 'Ders bilgisi');
  if (b < 0) return '';
  const s = l.slice(b + 1), e = s.findIndex(x => /^\s*----/.test(x));
  return s.slice(0, e < 0 ? s.length : e).join('\n')
    .replace(/[^\s<>()|,;:]+@[^\s<>()|,;]+/g, '[adres]').replace(/\+?\d(?:[ .()-]?\d){8,}/g, '[numara]').trim();
}

function ara_(sorgu) {
  const l = [];
  for (let i = 0; ; i += 100) { const y = GmailApp.search(sorgu, i, 100); l.push(...y); if (y.length < 100) return l; }
}
const tur_ = t => (KONU.exec(t.getFirstMessageSubject()) || [])[1];
const etiket_ = ad => GmailApp.getUserLabelByName(ad) || GmailApp.createLabel(ad);

function calis_(deneme) {
  ozetle_(deneme);
  temizle_(deneme);
}

function ozetle_(deneme) {
  const gruplar = [], eski = [];
  let grup = null, atlanan = 0;
  for (const t of ara_(`in:anywhere -in:trash -label:${ISLENDI} subject:"Ders bilgisi"`)) {
    if (tur_(t) !== 'Ders bilgisi') continue;
    const m = t.getMessages()[0];
    if (!OKUL.test(m.getFrom())) { atlanan++; continue; }                     // okul dışından: özete girmez
    if (m.getDate() < ILK) { eski.push(t); continue; }
    const s = satirlar_(m.getPlainBody());
    if (!s) { atlanan++; continue; }
    if (!grup || grup.boy + s.length > EN_COK) gruplar.push(grup = { boy: 0, l: [] });
    grup.boy += s.length;
    grup.l.push([t, s]);
  }
  const sayi = gruplar.reduce((a, g) => a + g.l.length, 0);
  console.log(`Ders bilgisi: ${sayi} yeni posta özetlenecek, ${eski.length} eski posta yalnızca etiketlenecek, ${atlanan} posta tanınmadı`);
  if (deneme) return;
  for (const g of gruplar) {
    const metin = g.l.map(x => `Ders bilgisi\n\n${x[1]}\n\n----`).join('\n\n');
    // Önce gönderilir, sonra etiketlenir: gönderim başarısızsa postalar ertesi gün yeniden denenir
    const o = GmailApp.createDraft(Session.getEffectiveUser().getEmail(), `[Ders bilgisi özeti] ${g.l.length} posta`, metin).send();
    o.getThread().addLabel(etiket_(OZET));
    g.l.forEach(x => x[0].addLabel(etiket_(ISLENDI)));
  }
  eski.forEach(t => t.addLabel(etiket_(ISLENDI)));
}

function temizle_(deneme) {
  const say = {}, sil = (t, gun, ad) => {
    const sinir = Date.now() - gun * 86400000;
    for (const m of t.getMessages()) if (!m.isInTrash() && m.getDate().getTime() < sinir) { say[ad] = (say[ad] || 0) + 1; if (!deneme) m.moveToTrash(); }
  };
  const gorulen = {}, bir = (l, kosul, gun, ad) => l.forEach(t => { if (!gorulen[t.getId()] && kosul(t)) { gorulen[t.getId()] = 1; sil(t, gun, ad); } });
  bir(ara_(`in:anywhere -in:trash label:${ISLENDI} older_than:${DERS_GUN}d`), t => tur_(t) === 'Ders bilgisi', DERS_GUN, 'işlenmiş ders bilgisi');
  bir(ara_(`in:anywhere -in:trash label:${OZET} older_than:${DERS_GUN}d`), t => /^\[Ders bilgisi özeti\]/.test(t.getFirstMessageSubject()), DERS_GUN, 'özet');
  bir(ara_(`in:anywhere -in:trash {subject:"Ders bilgisi" subject:"Geri bildirim"} older_than:${SAKLAMA_GUN}d`), t => !!tur_(t), SAKLAMA_GUN, '5 ayı geçen');
  console.log('Çöpe: ' + (Object.keys(say).map(k => `${say[k]} ${k}`).join(', ') || 'yok'));
}
