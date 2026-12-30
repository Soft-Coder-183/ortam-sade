// Uygulama içi arama (/api/ara?q=): dersler, notlar, sınavlar, Uzak/Piazza içeriği, e-posta konuları, açılan dersler, ders hocaları,
// ders bilgisi, akademik takvim, kadro, hızlı mevzuat yanıtları ve ders arşivi. Okula istek ATMAZ: kişisel veri yalnızca daha önce açılmış
// ekranların önbelleğinden, gerisi uygulamayla gelen veriden aranır. Mevzuat maddeleri ayrı uçtan (mevzuat-ara) gelir;
// sayfalar, ayarlar ve SSS arayüzde aranır (public/app.js). Motor: public/arama.js.
import { Dizin, parca, eksiksiz } from '../public/arama.js';
import * as program from './program.mjs';
import { degisince } from './veri.mjs';
import * as arsiv from './arsiv.mjs';
import * as dersler from './dersler.mjs';
import { ANSWERS } from './mevzuat-yanitlar.mjs';
import { ONBELLEK, acilanlar, belgeler, metin } from './ara-belge.mjs';

export { ONBELLEK };

const e = encodeURIComponent;

// ---------- değişmeyen veri: bir kez dizilir ----------
let sabitMemo = null;
degisince(() => { sabitMemo = null; });
function sabit() {
  if (sabitMemo) return sabitMemo;
  const acilan = acilanlar(program.get());
  // Ders Bilgisi: bütün bölümlerin dersleri (açılan derslerin altında kalır)
  const bilgi = Object.entries(dersler.veri().dersler).map(([k, d]) => ({ g: 'dersbilgi', t: `${k} ${d.n}`, a: [d.l && 'Lisansüstü', d.k != null && `${d.k} kredi`, d.a != null && `${d.a} AKTS`].filter(Boolean).join(' · '), h: '#/arsiv/ders/' + e(k), oncelik: -1 }));
  const yanit = ANSWERS.map(x => ({ g: 'yanit', t: x.q, a: metin(x.a), k: x.tags.join(' '), h: '#/ekstra/mevzuat/ara/' + e(x.q), oncelik: 1 }));
  // Arşiv: klasörün yolu alt metin olur ("BIL › BIL214 › Sınavlar"); dosyalar klasörden sonra gelir
  const d = arsiv.dizin(), yollar = [], ar = [], dersi = [];          // dersi: klasörün ait olduğu ders ("diferansiyel final" MAT202'nin dosyalarını da bulsun)
  d.klasorler.forEach(([id, ust, ad], i) => {
    yollar[i] = i ? (yollar[ust] ? yollar[ust] + ' › ' : '') + ad : '';
    if (!i) return;
    dersi[i] = d.klasorler[ust][1] === 0 ? [...arsiv.kodlar(ad), arsiv.dersAdi(ad)].join(' ') : dersi[ust];
    const ders = arsiv.dersAdi(ad), derin = yollar[i].split(' › ').length;
    if (d.dosya[i]) ar.push({ g: 'arsiv', t: ad + (ders ? ` · ${ders}` : ''), a: `${yollar[ust] ? yollar[ust] + ' · ' : ''}${d.dosya[i]} dosya`, k: dersi[i], h: '#/arsiv/topluluk/' + id, klasor: true, oncelik: derin <= 2 ? 3 : 0.5 });
  });
  const dosya = d.dosyalar.map(([id, ust, ad]) => ({ g: 'arsiv', t: ad, a: yollar[ust], k: dersi[ust], h: '#/arsiv/topluluk/' + d.klasorler[ust][0], dosya: id }));
  return sabitMemo = { genel: new Dizin([...acilan, ...bilgi, ...yanit]), arsiv: new Dizin([...ar, ...dosya]) };
}

// ---------- önbellekteki veri ----------
let canli = { surum: -1, hesap: null, dizin: null };
// kaynak: { surum, hesap, kayitlar: async () => [[anahtar, veri]] } (api.mjs)
async function onbellek(kaynak) {
  if (canli.dizin && canli.surum === kaynak.surum && canli.hesap === kaynak.hesap) return canli.dizin;
  const surum = kaynak.surum, belge = belgeler(await kaynak.kayitlar(), kaynak.hesap);
  canli = { surum, hesap: kaynak.hesap, dizin: new Dizin(belge) };
  return canli.dizin;
}

// Yanıt: { q, sonuc: [{ g, t, a, h, puan, … }] }; gruplar ve sıralama arayüzde
const KISA = 170;
export async function ara(q, kaynak) {
  q = String(q ?? '').trim().slice(0, 120);
  if (q.length < 2) return { q, sonuc: [] };
  const s = sabit(), c = await onbellek(kaynak);
  const sonuc = eksiksiz([...c.ara(q, { enCok: 80 }), ...s.genel.ara(q, { enCok: 60 }), ...s.arsiv.ara(q, { enCok: 80 })])
    .map(({ k, oncelik, a, ...x }) => ({ ...x, a: parca(a, q, KISA), puan: Math.round(x.puan * 100) / 100 }));
  return { q, sonuc };
}
export const arsivAra = (q, kok) => {                       // Ders Arşivi'nin kendi araması; kok: yalnızca bu klasörün altında
  const d = arsiv.dizin(), i0 = kok ? d.sira.get(kok) : 0;
  const altinda = id => { for (let i = d.sira.get(id); i !== undefined && i >= 0; i = d.klasorler[i][1]) if (i === i0) return true; return false; };
  const hepsi = sabit().arsiv.ara(q, { enCok: i0 ? 5000 : 200 });
  return hepsi.filter(x => !i0 || altinda(x.h.split('/').pop())).slice(0, 100).map(({ k, oncelik, puan, ...x }) => x);
};
