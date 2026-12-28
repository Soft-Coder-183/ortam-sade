// Piazza'ya yazma (yeni gönderi, yorum, yanıt, soruya yanıt, beğeni) ve açık Piazza ekranının kendiliğinden tazelenmesi.
// app.js Piazza ekranı ilk açılınca yükler; ortak işlevler `d` ile gelir. Gönderim yalnızca kullanıcının tıklamasıyla ve bir kez yapılır.
let d = null;
const formlar = new Map();                    // yuva anahtarı -> açık form (sayfa yeniden çizilince aynı form yerine konur)
const TASLAK = 'piazza-taslak', AY = 30 * 864e5;
const BASLIK = { gonderi: 'Yeni gönderi', tartisma: 'Yorum', yanit: 'Yanıt', cevap: 'Öğrenci yanıtı' };

export function kur(ortak) {
  d = ortak;
  new MutationObserver(yerlestir).observe(d.$view, { childList: true });
  d.$view.addEventListener('submit', e => { if (e.target.matches('.pz-form')) { e.preventDefault(); gonder(e.target); } });
  d.$view.addEventListener('input', e => { const f = e.target.closest('.pz-form'); if (f) { sakla(f); hataYaz(f, ''); } });
  // Konu satırında Enter göndermez, metne geçer
  d.$view.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.pz-form input')) { e.preventDefault(); e.target.form.metin.focus(); } });
  d.$view.addEventListener('click', e => { const b = e.target.closest('[data-pz-kapat]'); if (b) kapat(b.closest('.pz-form')); });
  for (const o of ['pointerdown', 'keydown', 'wheel', 'touchstart']) document.addEventListener(o, () => { hareket = Date.now(); }, { passive: true, capture: true });
  setInterval(tur, 10_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { hareket = Date.now(); tur(); } });
}

// ---------- taslak ----------
// Yazılan metin gönderilene kadar bu cihazda durur (30 gün).
const taslaklar = () => Object.fromEntries(Object.entries(d.stored(TASLAK, {}) ?? {}).filter(([, t]) => Date.now() - t.t < AY));
const yeniAnahtar = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
function sakla(f, ek = {}) {
  const hepsi = taslaklar(), k = f.dataset.yuva;
  const t = { ...hepsi[k], t: Date.now(), anahtar: f.dataset.anahtar, metin: f.metin.value, anonim: f.kim?.value === 'anonim', konu: f.konu?.value, tur: f.tur?.value, klasor: f.klasor?.value, ...ek };
  if (t.metin || t.konu) hepsi[k] = t; else delete hepsi[k];
  d.store(TASLAK, hepsi);
}
const taslakSil = k => { const h = taslaklar(); delete h[k]; d.store(TASLAK, h); };

// ---------- form ----------
const yuvaBul = k => [...d.$view.querySelectorAll('[data-pz-yuva]')].find(x => x.dataset.pzYuva === k);
function yerlestir() {
  for (const [k, f] of formlar) { const y = yuvaBul(k); if (y && !y.contains(f)) y.replaceChildren(f); }
}
const secenek = (v, ad, sec) => `<option value="${d.esc(v)}"${v === sec ? ' selected' : ''}>${d.esc(ad)}</option>`;
export async function ac(b) {
  const is = b.dataset.pzYaz, govde = b.closest('.pz-govde'), nid = b.dataset.nid || govde.dataset.pzG.split(':')[0], cid = b.dataset.cid || '';
  const k = is === 'gonderi' ? `${nid}:gonderi` : `${nid}:${is}:${cid}`;
  if (formlar.has(k)) { yerlestir(); return formlar.get(k).metin.focus(); }
  let y = { kod: govde?.dataset.kod, anonim: govde && 'anonim' in govde.dataset, klasorler: [] };
  if (is === 'gonderi') try { y = (await oku(`piazza-feed?nid=${encodeURIComponent(nid)}`, 0)).yazma; } catch (e) { return d.toast(e.message); }
  if (formlar.has(k)) return;
  const t = taslaklar()[k] ?? {};
  const f = document.createElement('form');
  f.className = 'pz-form' + (is === 'gonderi' ? ' card' : '');
  Object.assign(f.dataset, { yuva: k, is, nid, cid, kod: y.kod || 'sınıf', anahtar: t.anahtar || yeniAnahtar() });
  f.noValidate = true;
  const kim = y.anonim ? `<select name="kim" aria-label="Hangi adla">${secenek('ad', 'Adımla', t.anonim ? 'anonim' : 'ad')}${secenek('anonim', 'Sınıf arkadaşlarına anonim', t.anonim ? 'anonim' : 'ad')}</select>` : '';
  const not = '<p class="muted small" data-not hidden>Sınıf arkadaşların adını görmez, hocalar görür.</p>';
  f.innerHTML = is === 'gonderi' ? `<h3>Yeni gönderi</h3>
      <div class="pz-sira"><label>Tür<select name="tur">${secenek('question', 'Soru', t.tur)}${secenek('note', 'Not', t.tur)}</select></label>
      ${y.klasorler.length ? `<label>Klasör<select name="klasor"><option value="">Seç</option>${y.klasorler.map(x => secenek(x, x, t.klasor)).join('')}</select></label>` : ''}
      ${kim ? `<label>Gönderen${kim}</label>` : ''}</div>${kim ? not : ''}
      <label>Konu<input name="konu" maxlength="300" autocomplete="off"></label><label>Metin<textarea name="metin" maxlength="20000" rows="6"></textarea></label>`
    : `<textarea name="metin" maxlength="20000" rows="3" aria-label="${BASLIK[is]}" placeholder="${is === 'cevap' ? 'Soruyu yanıtla' : is === 'yanit' ? 'Yanıt yaz' : 'Yorum yaz'}"></textarea>${kim ? `<div class="pz-sira">${kim}</div>${not}` : ''}
      ${is === 'cevap' ? '<p class="muted small">Öğrenci yanıtı ortaktır: sınıf arkadaşların düzenleyebilir.</p>' : ''}`;
  f.insertAdjacentHTML('beforeend', `<p class="hata small" role="alert" hidden></p><div class="pz-alt"><button type="submit" class="btn primary">${d.icon('send')}<span>Gönder: ${d.esc(f.dataset.kod)}</span></button>
    <button type="button" class="btn ghost" data-pz-kapat>Vazgeç</button></div>`);
  f.metin.value = t.metin ?? '';
  if (f.konu) f.konu.value = t.konu ?? '';
  const notGoster = () => { const n = f.querySelector('[data-not]'); if (n) n.hidden = f.kim.value !== 'anonim'; };
  f.kim?.addEventListener('change', notGoster);
  notGoster();
  // Önceki gönderim yarıda kaldıysa (uygulama kapandı) sonucu bilinmiyor
  if (t.gidiyor) hataYaz(f, 'Bu metin gönderilirken ekran kapandı. Yeniden göndermeden önce gönderilip gönderilmediğine bak.');
  formlar.set(k, f);
  yerlestir();
  (f.konu && !f.konu.value ? f.konu : f.metin).focus();
}
function hataYaz(f, m, giris) {
  const h = f.querySelector('.hata');
  h.hidden = !m; h.textContent = m || '';
  if (giris) h.insertAdjacentHTML('beforeend', ' ' + d.loginButton('Giriş yap', 'piazza', true));
}
// Vazgeç formu kapatır; yazılan silinmez, aynı düğmeyle geri gelir
function kapat(f) { formlar.delete(f.dataset.yuva); f.remove(); }

async function gonder(f) {
  if (f.dataset.gidiyor) return;
  const { is, nid, cid, yuva } = f.dataset;
  const g = { nid, cid: cid || undefined, metin: f.metin.value, anonim: f.kim?.value === 'anonim', anahtar: f.dataset.anahtar, tur: f.tur?.value, konu: f.konu?.value, klasor: f.klasor?.value };
  const eksik = f.konu && !g.konu.trim() ? [f.konu, 'Konu yaz.'] : !g.metin.trim() ? [f.metin, 'Metin yaz.'] : f.klasor && !g.klasor ? [f.klasor, 'Bir klasör seç.'] : null;
  if (eksik) { hataYaz(f, eksik[1]); return eksik[0].focus(); }
  hataYaz(f, '');
  f.dataset.gidiyor = '1';
  sakla(f, { gidiyor: true });
  const alan = [...f.elements], yazi = f.querySelector('[type=submit] span'), eski = yazi.textContent;
  for (const x of alan) x.disabled = true;
  yazi.textContent = 'Gönderiliyor…';
  let hata = null;
  try {
    const r = await d.post('/api/piazza-yaz/' + is, g), j = await r.json().catch(() => ({ belirsiz: true }));
    if (!r.ok) hata = { m: j.error || 'Gönderilemedi', belirsiz: j.belirsiz, giris: r.status === 401 };
    else {
      taslakSil(yuva); kapat(f);
      d.toast(`Gönderildi: ${f.dataset.kod}${is === 'gonderi' && j.nr ? ` @${j.nr}` : ''}`);
    }
  } catch { hata = { m: 'Bağlantı koptu, gönderilip gönderilmediği bilinmiyor. Yeniden göndermeden önce sınıfa bak.', belirsiz: true }; }
  if (hata) {
    delete f.dataset.gidiyor;
    f.dataset.anahtar = yeniAnahtar();              // sonuç kullanıcıya söylendi: yeniden basarsa bu yeni bir gönderimdir
    for (const x of alan) x.disabled = false;
    yazi.textContent = hata.belirsiz ? `Yeniden gönder: ${f.dataset.kod}` : eski;
    sakla(f, { gidiyor: false });
    hataYaz(f, hata.m, hata.giris);
  }
  if (!hata || hata.belirsiz) {
    if (is === 'gonderi') listeTazele(d.$view.querySelector(`[data-pz-liste="${CSS.escape(nid)}"]`)).catch(() => {});
    else gonderiTazele(govdeBul(nid, cid) ?? d.$view.querySelector(`[data-pz-g="${CSS.escape(`${nid}:${cid}`)}"]`), true);
  }
}
const govdeBul = (nid, cid) => yuvaBul(`${nid}:yanit:${cid}`)?.closest('.pz-govde');

// ---------- beğeni ----------
export async function begen(b) {
  if (b.getAttribute('aria-busy')) return;
  const govde = b.closest('.pz-govde'), sayi = b.querySelector('[data-sayi]'), acik = b.getAttribute('aria-pressed') !== 'true', once = Number(sayi.textContent) || 0;
  const ciz = (a, n) => { b.setAttribute('aria-pressed', a); b.classList.toggle('on', a); sayi.textContent = n || ''; };
  b.setAttribute('aria-busy', 'true');
  ciz(acik, Math.max(0, once + (acik ? 1 : -1)));
  try {
    const r = await d.post('/api/piazza-yaz/begeni', { nid: govde.dataset.pzG.split(':')[0], cid: b.dataset.pzBegen, tur: b.dataset.tur, acik }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 401 ? 'Piazza oturumu kapalı' : j.belirsiz ? 'Piazza yanıt vermedi' : j.error || 'Piazza yanıt vermedi');
  } catch (e) {
    ciz(!acik, once);
    d.toast(`${acik ? 'Beğeni kaydedilemedi' : 'Beğeni geri alınamadı'}: ${e.message}`);
  }
  b.removeAttribute('aria-busy');
  gonderiTazele(govde, true);
}

// ---------- kendiliğinden tazeleme ----------
// Piazza ekranı görünürken dakikada bir liste ve açık gönderiler sorulur; 15 dakika dokunulmazsa ve hata olunca ara verilir.
const ARA = 60_000, BOSTA = 15 * 60_000;
let hareket = Date.now(), son = Date.now(), hataN = 0, suruyor = false;
const tazelendi = new Map();                  // "sınıf:gönderi" -> son sorulma anı
const gorunur = x => x.isConnected && x.getClientRects().length > 0;
const yaziyor = x => { const a = document.activeElement; return x.contains(a) && a.matches('textarea, input, select'); };
async function tur() {
  const liste = [...d.$view.querySelectorAll('[data-pz-liste]')].filter(gorunur), acik = [...d.$view.querySelectorAll('.pz-govde')].filter(gorunur);
  if (suruyor || document.hidden || !(liste.length + acik.length) || Date.now() - hareket > BOSTA || Date.now() - son < Math.min(ARA * 2 ** hataN, 16 * ARA)) return;
  suruyor = true;
  try {
    for (const l of liste) await listeTazele(l);
    for (const g of acik.slice(0, 5)) await gonderiTazele(g, true, true);
    hataN = 0;
  } catch { hataN = Math.min(hataN + 1, 4); }
  son = Date.now();
  suruyor = false;
}
// Sunucu eski veriyi verip arkada yeniliyorsa yenisi beklenir (istek yalnızca uygulamanın kendisine gider)
async function oku(ad, bekle = 6) {
  for (let i = 0; ; i++) {
    const r = await fetch('/api/' + ad), j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Piazza yanıt vermedi');
    if (!r.headers.get('X-Refreshing') || !bekle) return j;
    if (i >= bekle) throw new Error('Piazza yanıt vermedi');
    await new Promise(ok => setTimeout(ok, 500 * (i + 1)));
  }
}
// Değişiklikten sonra ekranın üst kenarındaki öğe yerinde kalır
function yerinde(is) {
  const sabit = [...d.$view.querySelectorAll('.pans, .prep, details.post')].find(x => { const r = x.getBoundingClientRect(); return r.height && r.top >= 0 && r.top < innerHeight; });
  const no = sabit?.matches('details') ? null : sabit?.querySelector('[data-pz-begen]')?.dataset.pzBegen, y = sabit?.getBoundingClientRect().top;
  is();
  const x = no ? d.$view.querySelector(`[data-pz-begen="${CSS.escape(no)}"]`)?.closest('.pans, .prep') : sabit;
  if (x?.isConnected && scrollY > 0) { const f = x.getBoundingClientRect().top - y; if (Math.abs(f) > 1) scrollBy(0, f); }
}
async function listeTazele(el) {
  if (!el) return;
  const nid = el.dataset.pzListe, adet = Number(el.dataset.adet), f = await oku('piazza-feed?nid=' + encodeURIComponent(nid));
  if (!el.isConnected || yaziyor(el)) return;
  const posts = adet ? [...f.posts].sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0)).slice(0, adet) : f.posts;
  if (!posts.length) return;
  const eski = new Map([...el.querySelectorAll('details[data-lazy]')].map(x => [x.dataset.lazy, x]));
  const yeni = posts.map(p => {
    const t = document.createElement('template');
    t.innerHTML = d.pzSatir(nid, p);
    const n = t.content.firstElementChild, o = eski.get(n.dataset.lazy);
    if (!o) return n;
    const [a, b] = [o, n].map(x => x.querySelector('summary'));
    if (a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML;
    if (o.className !== n.className) o.className = n.className;
    return o;
  });
  if (yeni.length !== el.children.length || yeni.some((x, i) => x !== el.children[i])) yerinde(() => el.replaceChildren(...yeni));
}
export async function gonderiTazele(g, zorla = false, at = false) {
  const k = g?.dataset.pzG;
  if (!k || (!zorla && Date.now() - (tazelendi.get(k) ?? 0) < 30_000)) return;
  tazelendi.set(k, Date.now());
  const [nid, cid] = k.split(':'), once = d.pzHam[k];
  try {
    const p = await oku(`piazza-post?nid=${encodeURIComponent(nid)}&cid=${encodeURIComponent(cid)}`);
    // Bu sırada bu gönderide yazılıyor ya da beğeni gidiyorsa ekran değiştirilmez, sonraki turda bakılır
    const bos = () => g.isConnected && !yaziyor(g) && !g.querySelector('[aria-busy]');
    if (!bos()) return;
    const html = d.postView(p);
    if (html === once) return;
    const t = document.createElement('div');
    t.innerHTML = html;
    await d.linkResources(t, nid).catch(() => {});
    if (!bos()) { d.pzHam[k] = once; return; }
    if (d.panels[`ppost:${k}`]) d.panels[`ppost:${k}`] = t.innerHTML;
    yerinde(() => { g.replaceWith(t.firstElementChild); yerlestir(); });
  } catch (e) { if (at) throw e; }
}
