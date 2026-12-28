// Deneysel gelişmiş takvim: #/ekstra/takvim/gelismis (app.js viewTakvim açar; yalnızca bu ekran açılınca yüklenir).
// Dersler, sınavlar, akademik günler, tatiller, Uzak ödevleri ve kullanıcının kendi etkinlikleri tek takvimde; .ics dosyası olarak dışa aktarılır.
// Kendi etkinlikleri ve seçimler bu cihazda (localStorage) durur. Veri işleri takvim-veri.js'te, uygulamanın ortak işlevleri app.js'ten `d` ile gelir.
import * as V from './takvim-veri.js';

const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUN = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'], GUN_K = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const TUR_AD = Object.fromEntries(V.TURLER), TEKIL = { ders: 'Ders', sinav: 'Sınav', akademik: 'Akademik gün', tatil: 'Resmî tatil', uzak: 'Uzak ödevi', kendi: 'Etkinliğim' };
const KAYNAK = { cal: ['etu-takvim', 'Akademik takvim'], prog: ['schedule', 'Dersler'], sinav: ['exams', 'Sınavlar'], uzak: ['uzak', 'Uzak ödevleri'] };
const HUCRE = 3, ILERI = 120, DERS_ILERI = 7;           // ay hücresinde görünen etkinlik; Yaklaşanlar'da kaç gün ileri (dersler ayrı)

let d = null, gun = null, veri = {}, odak = null, kendi = [], ayar = null;
const bugun = () => V.istGun(Date.now());
const gunYaz = (g, yil = false) => `${+g.slice(8)} ${AY[+g.slice(5, 7) - 1]}${yil || g.slice(0, 4) !== bugun().slice(0, 4) ? ' ' + g.slice(0, 4) : ''}`;
const gunTam = g => `${gunYaz(g)} ${GUN[V.haftaGunu(g)]}`;
const aralik = (a, b) => (a === b ? gunYaz(a) : a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8)}–${gunYaz(b)}` : `${gunYaz(a)} – ${gunYaz(b)}`);
const saatYaz = o => (o.bas ? o.bas + (o.bit ? `–${o.bit}${V.ertesiGun(o) ? ' (ertesi gün)' : ''}` : '') : '');
const kisaAd = o => (o.tur === 'ders' ? o.ad.replace(/\.\d+$/, '') : o.ad);
const kaydet = () => d.store('gt-ayar', ayar);

// ---------- veri ----------
const kaynaklar = () => (d.misafir ? ['cal'] : Object.keys(KAYNAK));
function yukle() {
  // Önceki veri durur, yenisi gelince değişir. Geç kalan kaynak ekranı bekletmez: gelince takvim yeniden çizilir.
  let gec = false;
  const is = kaynaklar().map(k => d.api(KAYNAK[k][0]).then(x => { veri[k] = { x }; }, e => { veri[k] = { x: veri[k]?.x, hata: e.message, login: e.login }; }).then(() => { if (gec) ciz(); }));
  return Promise.race([Promise.all(is), new Promise(r => setTimeout(r, 1500))]).then(() => { gec = true; });
}
function kaynakOku() {
  const cal = veri.cal?.x, terms = cal?.tabs?.[d.levelTabIdx(cal)]?.terms ?? [], donem = d.termNow(d.classPeriods(cal))?.[0] ?? null;
  const tatil = V.tatilBul(terms.flatMap(t => t.items), d.holidayOf), prog = veri.prog?.x?.slots ? d.blocks(veri.prog.x) : null;
  return { donem, tatil, prog, tek: [...V.akademik(terms, d.akGun, ayar.hepsi), ...V.sinavlar(veri.sinav?.x), ...V.uzakOdevleri(veri.uzak?.x), ...V.kendiOlaylari(kendi)] };
}
const topla = (bas, son) => { const k = kaynakOku(); return V.suz([...k.tek.filter(o => o.son >= bas && o.gun <= son), ...V.tatiller(k.tatil, bas, son), ...V.dersler(k.prog, k.donem, k.tatil, bas, son)], ayar.suz); };

// ---------- çizim ----------
const cip = (o, g) => `<span class="gt-cip gt-${o.tur}" title="${d.esc([saatYaz(o), o.ad, o.alt, o.yer].filter(Boolean).join(' · '))}">${o.bas && o.tur !== 'ders' ? `<small>${o.bas}</small> ` : ''}${d.esc(kisaAd(o))}${uzunEki(o, g)}</span>`;
const uzunEki = (o, g) => (V.gunFark(o.gun, o.son) >= 14 ? (g === o.gun ? ' (başlıyor)' : g === o.son ? ' (son gün)' : '') : '');
const satir = (o, g) => {
  const ad = o.tur === 'ders' ? kisaAd(o) : o.ad, zaman = saatYaz(o) || (o.gun !== o.son ? aralik(o.gun, o.son) : o.yarim ? 'Yarım gün' : 'Tüm gün');
  const href = o.href ?? { ders: '#/donem/program', sinav: '#/sinav' }[o.tur];
  return `<li class="gt-satir gt-${o.tur}"><span class="gt-zaman">${d.esc(zaman)}</span><span class="gt-bilgi"><b>${href ? `<a href="${d.esc(href)}">${d.esc(ad)}</a>` : d.esc(ad)}${uzunEki(o, g)}</b>
    <small>${d.esc([o.tur === 'tatil' ? '' : TEKIL[o.tur], o.alt].filter(Boolean).join(' · '))}</small>${o.yer ? `<small>Yer: <b>${d.esc(o.yer)}</b></small>` : ''}${o.not ? `<small class="gt-not">${d.esc(o.not)}</small>` : ''}</span>${
    o.kayit ? `<button type="button" class="gt-ik" data-gt="duzenle" data-id="${d.esc(o.kayit)}" aria-label="Düzenle: ${d.esc(o.ad)}">${d.icon('pencil')}</button>` : ''}</li>`;
};
const ekleDugme = (g, kisa) => `<button type="button" class="${kisa ? 'gt-ik' : 'btn'}" data-gt="ekle" data-g="${g}" aria-label="${gunTam(g)} gününe etkinlik ekle">${kisa ? '+' : '+ Bu güne ekle'}</button>`;

function ayGorunumu() {
  const g42 = V.ayIzgarasi(gun), l = topla(g42[0], g42.at(-1)), b = bugun(), secili = V.gunOlaylari(l, gun);
  const hucre = g => {
    const o = V.gunOlaylari(l, g).sort(V.hucreSirasi), dis = g.slice(0, 7) !== gun.slice(0, 7), sec = g === gun, fazla = o.length > HUCRE ? o.length - HUCRE + 1 : 0;
    return `<div role="gridcell" aria-selected="${sec}" class="gt-h${dis ? ' dis' : ''}${sec ? ' secili' : ''}${g === b ? ' bugun' : ''}${o.some(x => x.tur === 'tatil') ? ' tatil' : ''}" data-gt="gun" data-g="${g}">
      <button type="button" class="gt-no" data-od="g${g}" tabindex="${sec ? 0 : -1}"${g === b ? ' aria-current="date"' : ''} aria-label="${gunTam(g)}${g === b ? ', bugün' : ''}, ${o.length ? `${o.length} etkinlik` : 'etkinlik yok'}">${+g.slice(8)}</button>
      <div class="gt-cipler" aria-hidden="true">${(fazla ? o.slice(0, HUCRE - 1) : o).map(x => cip(x, g)).join('')}${fazla ? `<span class="gt-fazla">${fazla} tane daha</span>` : ''}</div>
      <div class="gt-noktalar" aria-hidden="true">${[...new Set(o.map(x => x.tur))].slice(0, 4).map(t => `<i class="gt-${t}"></i>`).join('')}</div></div>`;
  };
  return `<div class="gt-iki"><div class="gt-ay" role="grid" aria-label="${AY[+gun.slice(5, 7) - 1]} ${gun.slice(0, 4)}"><div role="row" class="gt-sira gt-bas">${GUN_K.map((x, i) => `<span role="columnheader" aria-label="${GUN[i]}">${x}</span>`).join('')}</div>
    ${Array.from({ length: g42.length / 7 }, (_, i) => `<div role="row" class="gt-sira">${g42.slice(i * 7, i * 7 + 7).map(hucre).join('')}</div>`).join('')}</div>
    <section class="card gt-gun" aria-label="Seçili gün"><h2>${gunTam(gun)}</h2>${secili.length ? `<ul class="gt-liste">${secili.map(o => satir(o, gun)).join('')}</ul>` : '<p class="muted">Bu gün boş.</p>'}${ekleDugme(gun)}</section></div>`;
}
function haftaGorunumu() {
  const bas = V.haftaBasi(gun), l = topla(bas, V.gunEkle(bas, 6)), b = bugun();
  return `<div class="gt-hafta">${V.gunler(bas, V.gunEkle(bas, 6)).map((g, i) => {
    const o = V.gunOlaylari(l, g);
    return `<section class="gt-hg${g === b ? ' bugun' : ''}${o.length ? '' : ' bos'}" aria-label="${gunTam(g)}"><header><h2><span class="gt-g1">${GUN[i]}</span><span class="gt-g2">${GUN_K[i]}</span> ${+g.slice(8)} ${AY[+g.slice(5, 7) - 1].slice(0, 3)}${g === b ? ' <small>Bugün</small>' : ''}</h2>${ekleDugme(g, true)}</header>
      ${o.length ? `<ul class="gt-liste">${o.map(x => satir(x, g)).join('')}</ul>` : '<p class="muted small">Boş</p>'}</section>`;
  }).join('')}</div>`;
}
function listeGorunumu() {
  const b = bugun(), l = topla(b, V.gunEkle(b, ILERI)).filter(o => o.tur !== 'ders' || o.gun < V.gunEkle(b, DERS_ILERI));
  const gunluk = new Map();                // çok günlü etkinlik bir kez, başladığı (ya da sürüyorsa bugünkü) günde
  for (const o of l) { const g = o.gun < b ? b : o.gun; gunluk.set(g, [...(gunluk.get(g) ?? []), o]); }
  const kac = g => { const n = V.gunFark(b, g); return n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : `${n} gün sonra`; };
  return `<div class="gt-yakin">${[...gunluk].sort((x, y) => x[0].localeCompare(y[0])).map(([g, o]) => `<section class="card${g === b ? ' bugun' : ''}"><h2>${gunTam(g)} <span class="muted small">${kac(g)}</span></h2><ul class="gt-liste">${o.sort(V.sirala).map(x => satir(x)).join('')}</ul></section>`).join('')
    || '<div class="card msg">Yaklaşan etkinlik yok.</div>'}</div><p class="muted small">Önümüzdeki ${ILERI} gün${ayar.suz.ders !== false && veri.prog?.x ? `; dersler yalnızca ilk ${DERS_ILERI} gün için` : ''}.</p>`;
}
function eksikler() {
  const e = kaynaklar().filter(k => !veri[k]?.x);
  if (!e.length) return '';
  const bekleyen = e.filter(k => !veri[k]), giris = [...new Set(e.map(k => veri[k]?.login).filter(Boolean))];
  const satirlar = [...e.filter(k => veri[k]).map(k => `${KAYNAK[k][1]} alınamadı${veri[k].login ? ' (oturum kapalı)' : ''}.`), ...(bekleyen.length ? [`${bekleyen.map(k => KAYNAK[k][1]).join(', ')} yükleniyor…`] : [])];
  return `<p class="gt-eksik" role="status"><span>${d.icon('info', 'sm')}${satirlar.map(d.esc).join(' ')}</span>${giris.map(s => d.loginButton(s === 'uzak' ? 'Uzak girişi' : 'Giriş yap', s, true)).join('')}</p>`;
}
function baslik() {
  if (ayar.gorunum === 'liste') return 'Yaklaşanlar';
  if (ayar.gorunum === 'hafta') { const b = V.haftaBasi(gun); return aralik(b, V.gunEkle(b, 6)); }
  return `${AY[+gun.slice(5, 7) - 1]} ${gun.slice(0, 4)}`;
}
function govde() {
  const b = (ad, etiket, on, ek = '') => `<button type="button" data-od="${ad}" ${ek} class="${on ? 'on' : ''}" aria-pressed="${!!on}">${etiket}</button>`;
  const turler = V.TURLER.filter(([t]) => !d.misafir || !['ders', 'sinav', 'uzak'].includes(t)), ay = ayar.gorunum === 'ay' ? 'ay' : 'hafta';
  const git = (n, ok, ad) => `<button type="button" data-od="git${n}" data-gt="git" data-n="${n}" aria-label="${ad} ${ay}">${ok}</button>`;
  return `<div class="gt-ust"><div class="wk-btns" role="group" aria-label="Görünüm">${[['ay', 'Ay'], ['hafta', 'Hafta'], ['liste', 'Yaklaşanlar']].map(([k, e]) => b('gor' + k, e, ayar.gorunum === k, `data-gt="gorunum" data-k="${k}"`)).join('')}</div>
      <div class="gt-isler"><button type="button" class="btn" data-od="ekle" data-gt="ekle" data-g="${ayar.gorunum === 'liste' ? bugun() : gun}">+ Etkinlik ekle</button><button type="button" class="btn primary" data-od="aktar" data-gt="aktar">${d.icon('download')}Takvimime ekle</button></div></div>
    <div class="gt-nav"><h2 aria-live="polite">${baslik()}</h2>${ayar.gorunum === 'liste' ? '' : `<div class="wk-btns" role="group" aria-label="Gezinme">${git(-1, '‹', 'Önceki')}<button type="button" data-od="bugun" data-gt="bugun">Bugün</button>${git(1, '›', 'Sonraki')}</div>`}</div>
    <div class="gt-suz" role="group" aria-label="Gösterilenler">${turler.map(([t, e]) => `<button type="button" class="gt-s gt-${t}" data-od="suz${t}" data-gt="suz" data-t="${t}" aria-pressed="${ayar.suz[t] !== false}"><i></i>${e}</button>`).join('')}
      ${ayar.suz.akademik !== false ? `<label class="gt-hepsi"><input type="checkbox" data-od="hepsi" data-gt-hepsi${ayar.hepsi ? ' checked' : ''}> Bütün akademik günler</label>` : ''}</div>
    ${eksikler()}${{ ay: ayGorunumu, hafta: haftaGorunumu, liste: listeGorunumu }[ayar.gorunum]()}`;
}
// Yalnızca takvimin içi yeniden çizilir; klavyenin üstünde durduğu düğme yerinde kalır
function ciz(sec = odak) {
  const k = document.getElementById('gt');
  if (!k) return;
  k.innerHTML = govde();
  odagiVer(k, sec);
}
function odagiVer(k, sec) {
  if (sec && (!document.activeElement || document.activeElement === document.body)) k.querySelector(`[data-od="${CSS.escape(sec)}"]`)?.focus({ preventScroll: true });
}

// ---------- ekran ----------
export async function ekran(r, ctx, bag) {
  const ilk = !d;
  if (d && d.misafir !== bag.misafir) veri = {};        // giriş yapıldı ya da çıkıldı
  d = bag;
  ayar = { gorunum: 'ay', suz: {}, hepsi: false, aktar: {}, alarm: true, ...d.stored('gt-ayar', {}) };
  kendi = d.stored('gt-olaylar', []);
  if (!Array.isArray(kendi)) kendi = [];
  gun ??= bugun();
  if (ilk) olaylariBagla();
  await yukle();
  ctx.after = () => {
    const k = document.getElementById('gt');
    if (k) odagiVer(k, odak);
    // "Takvimime ekle" düğmesiyle gelindi: pencere bir kez açılır
    if (k && r.param === 'gelismis/ekle') { history.replaceState(history.state, '', '#/ekstra/takvim/gelismis'); if (!document.querySelector('.gt-d')) aktar(); }
  };
  return `<p class="k-back"><a href="#/ekstra/takvim">← Akademik Takvim</a></p><h1>Takvim <span class="gt-rozet">Deneysel</span></h1>
    <p class="sub">Tarihler değişebilir; önemli günlerde okulun takvimine bak.</p><div id="gt">${govde()}</div>`;
}

const sec = (g, odakla = true) => { gun = g; ciz(); if (odakla) document.querySelector(`#gt [data-od="g${g}"]`)?.focus({ preventScroll: true }); };
function olaylariBagla() {
  document.addEventListener('focusin', e => { if (e.target.closest('#gt')) odak = e.target.dataset.od ?? null; else if (!e.target.closest('.gt-d')) odak = null; });
  window.addEventListener('hashchange', () => { odak = null; document.querySelectorAll('.gt-d').forEach(x => x.close()); });
  document.addEventListener('click', e => {
    const b = e.target.closest('#gt [data-gt]');
    if (!b || e.target.closest('a')) return;
    const { gt, g, k, t, n, id } = b.dataset;
    if (gt === 'gun') sec(g);
    if (gt === 'gorunum') { ayar.gorunum = k; kaydet(); ciz(); }
    if (gt === 'bugun') { gun = bugun(); ciz(); }
    if (gt === 'git') {
      if (ayar.gorunum === 'hafta') gun = V.gunEkle(gun, 7 * n);
      else { const ay = V.ayEkle(gun, +n), b0 = bugun(); gun = b0.slice(0, 7) === ay.slice(0, 7) ? b0 : ay; }
      ciz();
    }
    if (gt === 'suz') { ayar.suz[t] = ayar.suz[t] === false; kaydet(); ciz(); }
    if (gt === 'ekle') form({ gun: g });
    if (gt === 'duzenle') form(kendi.find(x => x.id === id));
    if (gt === 'aktar') aktar();
  });
  document.addEventListener('dblclick', e => { const h = e.target.closest('#gt .gt-h'); if (h) form({ gun: h.dataset.g }); });
  document.addEventListener('change', e => { if (e.target.matches('#gt [data-gt-hepsi]')) { ayar.hepsi = e.target.checked; kaydet(); ciz(); } });
  document.addEventListener('keydown', e => {
    if (!e.target.matches?.('#gt .gt-no') || e.altKey || e.ctrlKey || e.metaKey) return;
    const i = V.haftaGunu(gun), yeni = { ArrowLeft: () => V.gunEkle(gun, -1), ArrowRight: () => V.gunEkle(gun, 1), ArrowUp: () => V.gunEkle(gun, -7), ArrowDown: () => V.gunEkle(gun, 7),
      Home: () => V.gunEkle(gun, -i), End: () => V.gunEkle(gun, 6 - i), PageUp: () => V.ayEkle(gun, -1), PageDown: () => V.ayEkle(gun, 1) }[e.key];
    if (yeni) { e.preventDefault(); sec(yeni()); }
  });
}

// ---------- pencereler ----------
function pencere(baslikMetni, ic) {
  const p = document.createElement('dialog');
  p.className = 'gt-d';
  p.setAttribute('aria-labelledby', 'gt-d-b');
  p.innerHTML = `<form method="dialog" novalidate><div class="gt-d-ust"><h2 id="gt-d-b">${baslikMetni}</h2><button type="button" class="gt-ik" data-kapat aria-label="Kapat">×</button></div>${ic}</form>`;
  p.addEventListener('close', () => { p.remove(); ciz(); });
  p.addEventListener('click', e => { if (e.target.closest('[data-kapat]')) p.close(); });
  document.body.append(p);
  p.showModal();
  return p;
}
function form(o) {
  if (!o) return;
  const v = x => d.esc(x ?? '');
  const p = pencere(o.id ? 'Etkinliği düzenle' : 'Etkinlik ekle', `<label>Başlık<input name="ad" maxlength="120" value="${v(o.ad)}" autocomplete="off" autofocus></label>
    <label>Gün<input type="date" name="gun" value="${v(o.gun)}"></label>
    <div class="gt-ikili"><label>Başlangıç <span class="muted">(isteğe bağlı)</span><input type="time" name="bas" value="${v(o.bas)}"></label><label>Bitiş <span class="muted">(isteğe bağlı)</span><input type="time" name="bit" value="${v(o.bit)}"></label></div>
    <label>Not<textarea name="not" rows="2" maxlength="1000">${v(o.not)}</textarea></label><p class="gt-hata" role="alert"></p>
    <div class="gt-d-alt">${o.id ? `<button type="button" class="btn danger" data-sil>${d.icon('trash')}Sil</button>` : '<span class="muted small">Yalnızca bu cihazda saklanır.</span>'}<button class="btn primary">Kaydet</button></div>`);
  p.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    const k = V.kendiKaydi({ id: o.id, ...Object.fromEntries(new FormData(e.target)) }, Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    if (k.hata) { p.querySelector('.gt-hata').textContent = k.hata; return; }
    const yeni = [...kendi.filter(x => x.id !== k.id), k];
    if (!sakla(yeni)) { p.querySelector('.gt-hata').textContent = 'Kaydedilemedi: bu cihazda yer yok.'; return; }
    gun = k.gun;
    if (ayar.suz.kendi === false) { ayar.suz.kendi = true; kaydet(); }
    p.close();
  });
  p.querySelector('[data-sil]')?.addEventListener('click', () => { sakla(kendi.filter(x => x.id !== o.id)); p.close(); geriAl(o); });
}
// Yazılamazsa (depolama kapalı ya da dolu) false: liste değişmez
function sakla(l) { d.store('gt-olaylar', l); if (JSON.stringify(d.stored('gt-olaylar', [])) !== JSON.stringify(l)) return false; kendi = l; return true; }
function geriAl(o) {
  document.querySelectorAll('.gt-geri').forEach(x => x.remove());
  const t = Object.assign(document.createElement('div'), { className: 'toast gt-geri', innerHTML: `<span>Etkinlik silindi.</span> <button type="button">Geri al</button>` });
  t.setAttribute('role', 'status');
  t.querySelector('button').addEventListener('click', () => { sakla([...kendi.filter(x => x.id !== o.id), o]); t.remove(); ciz(); });
  document.body.append(t);
  setTimeout(() => t.remove(), 8000);
}

// ---------- takvime aktarma ----------
function aktarVerisi(alarm) {
  const b = bugun(), k = kaynakOku(), l = [...k.tek.filter(o => o.son >= b), ...V.tatiller(k.tatil, b, V.gunEkle(b, 365))];
  return { say: t => (t === 'ders' ? V.dersSerileri(k.prog, k.donem, k.tatil, b).length : l.filter(o => o.tur === t).length),
    ics: turler => V.icsUret({ olaylar: l.filter(o => turler.includes(o.tur)).sort((x, y) => x.gun.localeCompare(y.gun)), seriler: turler.includes('ders') ? V.dersSerileri(k.prog, k.donem, k.tatil, b) : [], alarm: alarm() }) };
}
const VARSAYILAN = { ders: true, sinav: true, akademik: true };
function aktar() {
  let p = null;
  const v = aktarVerisi(() => p.querySelector('[name=alarm]').checked), turler = V.TURLER.filter(([t]) => !d.misafir || !['ders', 'sinav', 'uzak'].includes(t));
  p = pencere('Takvimime ekle', `<p class="muted">Seçtiklerin tek dosyada iner; dosyayı takvim uygulamana eklersin. Geçmiş günler eklenmez.</p>
    <fieldset><legend class="gt-gizli">Eklenecekler</legend>${turler.map(([t, e]) => { const n = v.say(t); return `<label class="gt-sec gt-${t}"><input type="checkbox" name="tur" value="${t}"${n && (ayar.aktar[t] ?? VARSAYILAN[t]) ? ' checked' : ''}${n ? '' : ' disabled'}><i></i>${e}<span class="muted small">${n ? (t === 'ders' ? `haftada ${n}` : n) : 'yok'}</span></label>`; }).join('')}</fieldset>
    ${d.misafir ? '<input type="checkbox" name="alarm" hidden>' : `<label class="gt-sec"><input type="checkbox" name="alarm"${ayar.alarm ? ' checked' : ''}>Sınavdan 1 gün önce hatırlat</label>`}
    <details><summary>Nasıl eklenir?</summary><ul><li><b>Google Takvim:</b> bilgisayarda calendar.google.com, Ayarlar, İçe aktar; dosyayı seç.</li><li><b>Apple ve Outlook:</b> inen dosyayı aç, eklemeyi onayla.</li>
      <li>Sınav yeri ya da saati değişirse dosyayı yeniden indirip ekle.</li><li>Bazı takvimler dosyadaki hatırlatmayı almaz; kendi ayarından kur.</li></ul></details>
    <p class="gt-hata" role="alert"></p><div class="gt-d-alt"><span class="muted small">Dosyada kimlik bilgin olmaz.</span><button class="btn primary">${d.icon('download')}Dosyayı indir</button></div>`);
  p.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    const secili = [...p.querySelectorAll('[name=tur]:checked')].map(x => x.value);
    if (!secili.length) { p.querySelector('.gt-hata').textContent = 'En az bir tür seç.'; return; }
    p.querySelectorAll('[name=tur]:not(:disabled)').forEach(x => { ayar.aktar[x.value] = x.checked; });
    if (!d.misafir) ayar.alarm = p.querySelector('[name=alarm]').checked;
    kaydet();
    indir(v.ics(secili), 'okul-takvimi.ics');
    p.close();
    d.toast('Takvim dosyası hazır: okul-takvimi.ics');
  });
}
// Blob bağlantısı: telefonda mobile/core.mjs yakalayıp İndirilenler'e yazar
function indir(metin, ad) {
  const url = URL.createObjectURL(new Blob([metin], { type: 'text/calendar;charset=utf-8' })), a = Object.assign(document.createElement('a'), { href: url, download: ad });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
