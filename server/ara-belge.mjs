// Aramanın belgeleri: uçların kayıtlı verisini arama satırlarına çevirir ({ g: grup, t: başlık, a: alt metin, k: gizli sözler, h: adres }).
// Dosya ve ağ kullanmaz: server/ara.mjs ve tarayıcı demosu (tanitim/demo-giris.mjs) aynı çeviriyi kullanır.
import { kadroBirlestir } from '../public/arama.js';
const e = encodeURIComponent;
export const metin = h => String(h ?? '').replace(/\*\*/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&(lt|gt|quot|#39);/g, ' ').replace(/\s+/g, ' ').trim();

// Dönem ders programı: dersler ve ders hocaları
export function acilanlar(prog) {
  const acilan = [], hocalar = new Map();
  for (const c of prog.courses) {
    const h = [...new Set((c.s ?? []).map(s => s.h).filter(Boolean))];
    acilan.push({ g: 'acilan', t: `${c.c} ${c.n}`, a: [`${c.s?.length ?? 0} şube`, h.slice(0, 3).join(', ')].filter(Boolean).join(' · '), k: h.join(' '), h: '#/ekstra/acilan/ara/' + e(c.c) });
    for (const x of h) { if (!hocalar.has(x)) hocalar.set(x, []); hocalar.get(x).push(c.c); }
  }
  for (const [ad, d] of hocalar) acilan.push({ g: 'hoca', t: ad, a: `Bu dönem: ${[...new Set(d)].slice(0, 6).join(', ')}`, h: '#/ekstra/acilan/hoca/' + e(ad) });
  return acilan;
}

// ---------- önbellekteki veri ----------
// [uç adı, (veri, sorgu) => belgeler]
const benim = (t, a, h, ek = {}) => ({ g: 'ders', t, a, h, ...ek });
const moodleIcerik = (site, d, q) => {
  const ders = metin(d.title), id = q.get('id'), out = [];
  for (const s of d.sections ?? []) {
    if (s.summary) out.push({ g: 'icerik', t: s.name, a: metin(s.summary).slice(0, 600), k: ders, ust: ders, h: `#/${site}/${id}` });
    for (const i of s.items ?? []) {
      const ad = i.name || metin(i.text ?? i.html).slice(0, 90);
      if (ad) out.push({ g: 'icerik', t: ad, a: [metin(i.desc ?? (i.name ? '' : i.text ?? i.html)).slice(0, 400), s.name].filter(Boolean).join(' · '), k: ders, ust: ders, h: `#/${site}/${id}/${i.cmid}` });
    }
  }
  return out;
};
const OKU = {
  derslerim: d => d.courses.map(c => benim(`${c.code} ${c.name}`, 'Derslerim', `#/donem/derslerim/${e(c.key)}`, { oncelik: 6 })),
  notlar: d => d.liste.flatMap(t => t.courses.map(c => benim(`${c.code} ${c.name}`, `Not Görüntüleme · ${String(t.term).replace(/^(\d{4}) /, (_, y) => `${y}-${+y + 1} `)}${c.grade ? ' · ' + c.grade : ''}`, '#/profil/notlar', { k: 'not harf notu ' + (c.grade || '') }))),
  mufredat: d => (d.terms ?? []).flatMap(t => t.courses.map(c => benim(`${c.code} ${c.name}`, `Müfredat · ${t.term}${c.status ? ' · ' + c.status : ''}`, '#/profil/mufredat', { k: 'mufredat', oncelik: -1 }))),
  exams: d => [...(d.exams ?? []).map(x => [d.active?.label ?? 'Sınav', x]), ...(d.gecmis ?? []).flatMap(g => g.exams.map(x => [`${g.ad} ${g.label}`, x]))].map(([ne, x]) => ({ g: 'sinav', t: `${x.code} ${x.name}`, a: [ne, x.dateText, x.start && `${x.start}–${x.end}`, x.room].filter(Boolean).join(' · '), k: 'sinav vize final takvim', h: '#/sinav', oncelik: 3 })),
  schedule: d => { const m = new Map(); for (const s of d.slots ?? []) (s.cells ?? []).forEach((c, i) => { if (c && !m.has(c.code)) m.set(c.code, benim(`${c.code} ${c.name}`, `Ders Programım · ${d.days[i]} ${s.time.split(' - ')[0]} · ${c.room} · ${c.instructor}`, '#/donem/program', { k: 'program saat derslik' })); }); return [...m.values()]; },
  uzak: d => (d.courses ?? []).map(c => benim(c.name, `Uzak · ${c.category}`, `#/uzak/${c.id}`)),
  uzakydb: d => (d.courses ?? []).map(c => benim(c.name, `UZAKYDB · ${c.category}`, `#/uzakydb/${c.id}`)),
  piazza: d => d.map(c => benim(`${c.code} ${c.name}`, `Piazza · ${c.term}`, `#/piazza/${c.id}`)),
  'uzak-course': (d, q) => moodleIcerik('uzak', d, q), 'uzakydb-course': (d, q) => moodleIcerik('uzakydb', d, q),
  'piazza-feed': (d, q, ad) => (d.posts ?? []).map(p => ({ g: 'icerik', t: metin(p.subject), a: metin(p.snippet), ust: `Piazza${ad(d.nid) ? ' · ' + ad(d.nid) : ''}`, k: ad(d.nid), h: `#/piazza/${d.nid}/${p.id}` })),
  'piazza-resources': (d, q, ad) => (d.sections ?? []).flatMap(s => s.items.map(i => ({ g: 'icerik', t: i.name, a: s.title, ust: `Piazza${ad(d.nid) ? ' · ' + ad(d.nid) : ''}`, k: ad(d.nid), h: `#/piazza/${d.nid}`,
    ...(i.type === 'link' ? {} : { ac: `/api/file/piazza?nid=${e(d.nid)}&rid=${e(i.id)}` }) }))),
  webmail: (d, q) => (d.messages ?? []).map(m => ({ g: 'posta', t: m.subject || '(konu yok)', a: `${m.from} · ${m.date}`, h: `#/webmail/ileti/${e(m.uid)}/${e(m.mbox || d.mbox || q.get('mbox') || 'INBOX')}` })),
  ubs: d => (d.menu ?? []).flatMap(g => g.items.map(i => ({ g: 'ubs', t: i.name, a: `UBS · ${g.group}`, h: '#/ubs/' + e(i.path) }))),
  'etu-takvim': d => (d.tabs ?? []).flatMap(t => t.terms.flatMap(x => x.items.map(i => ({ g: 'takvim', t: i.what, a: `${i.when} · ${x.title ?? x.term ?? ''} · ${t.title}`, h: '#/ekstra/takvim', oncelik: i.end && i.end < Date.now() ? -2 : 1 })))),
  'etu-kadro': d => kadroBirlestir(d.people ?? []).map(p => { const m = p.url.match(/\/bolum\/([^/]+)\/.*#(.*)$/); return { g: 'kadro', t: p.name, a: [p.title, p.unit, p.office && `Ofis: ${p.office}`].filter(Boolean).join(' · '), h: m ? `#/ekstra/kadro/${m[1]}/${m[2]}` : '#/ekstra/kadro' }; }),
};
const ACIK = new Set(['etu-takvim', 'etu-kadro']);              // kişisel olmayanlar: misafirde de aranır
export const ONBELLEK = Object.keys(OKU);


// kayitlar: [[uç adı?sorgu, veri]]; hesap yoksa (misafir) yalnızca kişisel olmayanlar
export function belgeler(kayitlar, hesap) {
  const belge = [], gorulen = new Set();
  const l = kayitlar.map(([k, d]) => { const [ad, s = ''] = k.split(/\?(.*)/s); return [ad, new URLSearchParams(s), d]; });
  const siniflar = l.find(k => k[0] === 'piazza')?.[2] ?? [];
  const sinifAdi = nid => { const c = Array.isArray(siniflar) && siniflar.find(x => x.id === nid); return c ? `${c.code} ${c.name}` : ''; };
  for (const [ad, q, d] of l) {
    if (!OKU[ad] || (!hesap && !ACIK.has(ad))) continue;
    try {
      for (const b of OKU[ad](d, q, sinifAdi)) {
        const k = b.g + b.t + b.h + b.a;
        if (b.t && !gorulen.has(k)) { gorulen.add(k); belge.push(b); }
      }
    } catch (err) { console.error('arama', ad, err.message); }            // eski biçimli kayıt aramayı durdurmasın
  }
  return belge;
}
