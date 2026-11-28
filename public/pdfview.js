// PDF görüntüleyici: pdf.js ile sayfaları tuvale çizer, üstüne seçilebilir metin katmanı koyar (kopyalama ve
// tarayıcının Ctrl+F araması çalışır). Tarayıcının kendi PDF eklentisine bağlı değildir; telefonda ve APK'nın
// WebView'inde de çalışır. Sayfalar ekrana yaklaştıkça çizilir, uzaklaşan sayfalar bellekten atılır (uzun ders notları için).
const BASE = '/vendor/pdfjs/';
let lib = null;
async function pdfjs() {
  if (!lib) {
    lib = await import(BASE + 'legacy/build/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = BASE + 'legacy/build/pdf.worker.min.mjs';
  }
  return lib;
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];   // genişliğe sığdırmaya göre
const FIT = 2;
const MAX_FIT = 1000;                            // geniş ekranda sayfa bundan geniş açılmaz (okunabilirlik)
const KEEP = 12;                                 // aynı anda çizili tutulan en çok sayfa

let cur = null;              // { el, pages, task, doc, blobUrl, zoom, observer, drawn: Map<n, renderTask|null>, width }
let ignorePop = false;       // kendi history.back() çağrımızın popstate'i

// Sunucudaki dosyayı (/api/file/…) indirip görüntüler.
export async function openPdf(src, title) {
  const reopen = !!cur;
  teardown();
  const el = document.createElement('div');
  el.id = 'pdfv';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', title || 'PDF');
  el.innerHTML = `<div class="pv-bar">
      <b class="pv-title" title="${esc(title)}">${esc(title || 'PDF')}</b>
      <span class="pv-nav"><input class="pv-num" type="number" min="1" value="1" disabled aria-label="Sayfa numarası"><span class="pv-total">/ –</span></span>
      <span class="pv-tools"><button data-pv="find" title="Ara" aria-label="Ara" disabled>${SEARCH_IC}</button><button data-pv="out" title="Uzaklaştır" disabled>−</button><button data-pv="fit" class="pv-fit" title="Genişliğe sığdır" disabled>↔</button><button data-pv="in" title="Yakınlaştır" disabled>+</button>
      <a class="pv-dl" aria-disabled="true">İndir</a><button data-pv="close" title="Kapat (Esc)" aria-label="Kapat">✕</button></span></div>
    <form class="pv-find" hidden><input type="search" placeholder="Belgede ara" aria-label="Belgede ara" enterkeyhint="search" autocomplete="off">
      <span class="pv-fc" aria-live="polite"></span><button type="button" data-pv="prev" title="Önceki" aria-label="Önceki">↑</button>
      <button type="button" data-pv="next" title="Sonraki" aria-label="Sonraki">↓</button><button type="button" data-pv="unfind" title="Aramayı kapat" aria-label="Aramayı kapat">✕</button></form>
    <div class="pv-pages" tabindex="-1"><div class="msg">Yükleniyor…</div></div>`;
  document.body.append(el);
  document.body.classList.add('pv-open');
  const pages = el.querySelector('.pv-pages');
  const me = cur = { el, pages, task: null, doc: null, blobUrl: null, zoom: FIT, observer: null, drawn: new Map(), width: 0 };
  // Telefonda geri hareketi görüntüleyiciyi kapatsın: geçmişe bir kayıt eklenir (açıkken yeni PDF açılırsa ikincisi eklenmez).
  if (!(reopen && history.state?.pdfv)) history.pushState({ pdfv: true }, '');
  pages.focus({ preventScroll: true });
  pages.addEventListener('scroll', () => trackPage(me), { passive: true });
  try {
    const res = await fetch(src);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      if (cur === me) pages.innerHTML = `<div class="msg err">${esc(j.error || 'PDF alınamadı')}</div>`;
      return;
    }
    const name = decodeURIComponent(res.headers.get('X-File-Name') || '') || `${title || 'belge'}.pdf`;
    const buf = await res.arrayBuffer();
    if (cur !== me) return;
    me.blobUrl = URL.createObjectURL(new Blob([buf], { type: 'application/pdf' }));
    const dl = el.querySelector('.pv-dl');
    dl.href = me.blobUrl;
    dl.download = name;
    dl.removeAttribute('aria-disabled');
    const { getDocument } = await pdfjs();
    if (cur !== me) return;
    me.task = getDocument({ data: new Uint8Array(buf), cMapUrl: BASE + 'cmaps/', cMapPacked: true,
      standardFontDataUrl: BASE + 'standard_fonts/', wasmUrl: BASE + 'wasm/', iccUrl: BASE + 'iccs/' });
    me.doc = await me.task.promise;
    if (cur !== me) return;
    const first = (await me.doc.getPage(1)).getViewport({ scale: 1 });
    if (cur !== me) return;
    me.ratio = first.height / first.width;
    const num = el.querySelector('.pv-num');
    num.max = me.doc.numPages;
    num.disabled = false;
    el.querySelector('.pv-total').textContent = `/ ${me.doc.numPages}`;
    el.querySelectorAll('[data-pv]').forEach(b => { b.disabled = false; });
    layout(me);
  } catch (e) {
    if (cur === me) pages.innerHTML = `<div class="msg err">PDF açılamadı: ${esc(e.message)}</div>`;
  }
}

// Sayfa yer tutucularını oluşturur; ekrana yaklaşan sayfa çizilir. Yakınlaştırmada baştan kurulur, okunan yer korunur.
function layout(me, keep = null) {
  const { pages } = me;
  me.observer?.disconnect();
  cancelAll(me);
  const fit = Math.max(200, Math.min(pages.clientWidth - 24, MAX_FIT));
  const width = me.width = Math.round(fit * ZOOMS[me.zoom]);
  pages.innerHTML = Array.from({ length: me.doc.numPages }, (_, i) =>
    `<div class="pv-page" data-n="${i + 1}" style="width:${width}px;height:${Math.round(width * me.ratio)}px"></div>`).join('');
  me.observer = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting && !me.drawn.has(Number(e.target.dataset.n))) draw(me, e.target);
  }, { root: pages, rootMargin: '100% 0px' });
  pages.querySelectorAll('.pv-page').forEach(p => me.observer.observe(p));
  if (keep) {
    const box = pages.children[keep.n - 1];
    if (box) pages.scrollTop = box.offsetTop - 12 + keep.frac * box.offsetHeight;
  }
  trackPage(me);
}

async function draw(me, box) {
  const n = Number(box.dataset.n);
  me.drawn.set(n, null);
  try {
    const page = await me.doc.getPage(n);
    if (cur !== me || box.dataset.w !== undefined && Number(box.dataset.w) === me.width) return;
    const base = page.getViewport({ scale: 1 });
    const scale = me.width / base.width;                       // CSS pikseli başına ölçek
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const vp = page.getViewport({ scale: scale * dpr });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    box.style.height = `${Math.round(vp.height / dpr)}px`;
    const task = page.render({ canvas, viewport: vp });
    me.drawn.set(n, task);
    await task.promise;
    if (cur !== me || !me.drawn.has(n)) return;
    // Seçilebilir metin katmanı (görünmez metin; seçme, kopyalama ve Ctrl+F için)
    const text = document.createElement('div');
    text.className = 'textLayer';
    box.style.setProperty('--total-scale-factor', String(scale));
    box.replaceChildren(canvas, text);
    box.dataset.w = me.width;
    me.drawn.set(n, null);
    evict(me, n);
    await new lib.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: page.getViewport({ scale }) }).render();
    if (cur === me) markHits(me, box);
  } catch (e) {
    if (cur === me && e?.name !== 'RenderingCancelledException') box.textContent = 'Sayfa çizilemedi';
  }
}

// En çok KEEP sayfa çizili kalır; yeni çizilene en uzak olanlar boşaltılır ve yeniden izlenir.
function evict(me, near) {
  if (me.drawn.size <= KEEP) return;
  const far = [...me.drawn.keys()].sort((a, b) => Math.abs(b - near) - Math.abs(a - near)).slice(0, me.drawn.size - KEEP);
  for (const n of far) {
    me.drawn.get(n)?.cancel();
    me.drawn.delete(n);
    const box = me.pages.children[n - 1];
    if (!box) continue;
    box.replaceChildren();
    delete box.dataset.w;
    me.observer.unobserve(box);
    me.observer.observe(box);
  }
}

function cancelAll(me) {
  for (const t of me.drawn.values()) t?.cancel();
  me.drawn.clear();
}

// Okunan sayfa (üst kenara en yakın) sayfa kutusunda gösterilir.
function currentPage(me) {
  const { pages } = me;
  const y = pages.scrollTop + pages.clientHeight / 3;
  let lo = 0, hi = pages.children.length - 1;
  while (lo < hi) {                                            // offsetTop'u y'yi geçmeyen son sayfa
    const mid = (lo + hi + 1) >> 1;
    if (pages.children[mid].offsetTop <= y) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}
function trackPage(me) {
  if (me.raf || !me.doc) return;
  me.raf = requestAnimationFrame(() => {
    me.raf = 0;
    if (cur !== me) return;
    const num = me.el.querySelector('.pv-num');
    if (document.activeElement !== num) num.value = currentPage(me);
  });
}
function goTo(me, n) {
  const box = me.pages.children[Math.max(1, Math.min(me.doc.numPages, n)) - 1];
  if (box) me.pages.scrollTop = box.offsetTop - 12;
}

function setZoom(me, z) {
  z = Math.max(0, Math.min(ZOOMS.length - 1, z));
  if (z === me.zoom || !me.doc) return;
  const n = currentPage(me);
  const box = me.pages.children[n - 1];
  const frac = box ? Math.max(0, (me.pages.scrollTop + 12 - box.offsetTop) / box.offsetHeight) : 0;
  me.zoom = z;
  layout(me, { n, frac });
}

// ---------- Belgede arama ----------
// Telefonda tarayıcının Ctrl+F'si yok: araç çubuğundaki büyüteç arama satırını açar. Sayfaların metni ilk aramada bir kez
// çıkarılır; Türkçe büyük/küçük harf ve şapka/nokta farkı gözetilmez ("sinav" "SINAV"ı da bulur). Sonuç sayısı yazılır,
// ↑/↓ (Enter, Shift+Enter) sonuçlar arasında gezer; bulunan sayfaya gidilir, eşleşen metin sarı, geçerli sonuç turuncu boyanır.
const SEARCH_IC = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';
const fold = s => String(s ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
async function pageTexts(me) {
  me.texts ??= (async () => {
    const out = [];
    for (let i = 1; i <= me.doc.numPages; i++) {
      const tc = await (await me.doc.getPage(i)).getTextContent();
      out.push(fold(tc.items.map(it => it.str + (it.hasEOL ? ' ' : '')).join('')));
      if (cur !== me) break;
    }
    return out;
  })();
  return me.texts;
}
function countIn(text, q) { let n = 0, i = 0; while ((i = text.indexOf(q, i)) !== -1) { n++; i += q.length; } return n; }
async function search(me, raw) {
  const q = fold(raw).replace(/\s+/g, ' ').trim();
  me.q = q;
  me.hits = [];
  me.hit = -1;
  const fc = me.el.querySelector('.pv-fc');
  if (!q) { fc.textContent = ''; refreshHits(me); return; }
  fc.textContent = '…';
  const texts = await pageTexts(me);
  if (cur !== me || me.q !== q) return;
  texts.forEach((t, i) => { for (let k = 0, n = countIn(t.replace(/\s+/g, ' '), q); k < n; k++) me.hits.push({ p: i + 1, k }); });
  // Okunan sayfadan sonraki ilk sonuçla başlanır
  const at = currentPage(me);
  me.hit = me.hits.length ? Math.max(0, me.hits.findIndex(h => h.p >= at)) : -1;
  showHit(me);
}
function showHit(me) {
  const fc = me.el.querySelector('.pv-fc');
  fc.textContent = me.hits.length ? `${me.hit + 1}/${me.hits.length}` : 'Bulunamadı';
  fc.classList.toggle('none', !me.hits.length);
  refreshHits(me);
  const h = me.hits[me.hit];
  if (!h) return;
  me.scrollHit = true;
  goTo(me, h.p);
  const box = me.pages.children[h.p - 1];
  if (box?.querySelector('.textLayer')) markHits(me, box);
}
function step(me, d) {
  if (!me.hits?.length) return;
  me.hit = (me.hit + d + me.hits.length) % me.hits.length;
  showHit(me);
}
// Çizili sayfalardaki işaretler yenilenir (arama değişince ya da kapanınca)
function refreshHits(me) { for (const box of me.pages.querySelectorAll('.pv-page')) if (box.querySelector('.textLayer')) markHits(me, box); }
// Metin katmanındaki parçalar (span) aranan metni içeriyorsa boyanır. Sözcük birden çok parçaya bölünmüşse sayfa yine bulunur,
// yalnızca boyama eksik kalabilir.
function markHits(me, box) {
  const spans = [...box.querySelectorAll('.textLayer span')].filter(s => !s.children.length);
  spans.forEach(s => s.classList.remove('pv-hit', 'pv-cur'));
  if (!me.q) return;
  const n = Number(box.dataset.n), h = me.hits?.[me.hit];
  const hit = spans.filter(s => fold(s.textContent).includes(me.q));
  hit.forEach(s => s.classList.add('pv-hit'));
  if (h?.p === n) {
    const c = hit[Math.min(h.k, hit.length - 1)];
    if (c) {
      c.classList.add('pv-cur');
      if (me.scrollHit) { me.scrollHit = false; me.pages.scrollTop = Math.max(0, box.offsetTop + c.offsetTop - me.pages.clientHeight / 3); }
    }
  }
}
function toggleFind(me, open) {
  const f = me.el.querySelector('.pv-find'), input = f.querySelector('input');
  f.hidden = !open;
  me.el.querySelector('[data-pv="find"]').classList.toggle('on', open);
  if (open) { input.focus(); input.select(); return; }
  input.value = '';
  me.pages.focus({ preventScroll: true });          // gizlenen kutuda odak kalmasın (sonraki Esc görüntüleyiciyi kapatsın)
  search(me, '');
}

// Her durumda kapatır: önce görüntüleyici kaldırılır, temizlik hataları kapanmayı engellemez.
function teardown() {
  const c = cur;
  if (!c) return;
  cur = null;
  c.el.remove();
  document.body.classList.remove('pv-open');
  try { c.observer?.disconnect(); cancelAll(c); } catch {}
  if (c.raf) cancelAnimationFrame(c.raf);
  Promise.resolve().then(() => c.task?.destroy()).catch(() => {});      // pdf.js çalışanını ve belleği bırakır
  if (c.blobUrl) setTimeout(() => URL.revokeObjectURL(c.blobUrl), 60_000);   // indirme sürüyor olabilir
}

// Kapatma (✕, Esc): görüntüleyici hemen kalkar; geçmişteki kendi kaydımız da geri alınır.
function close() {
  if (!cur) return;
  teardown();
  if (history.state?.pdfv) {
    ignorePop = true;
    setTimeout(() => { ignorePop = false; }, 1000);
    history.back();
  }
}
// Tarayıcının/telefonun geri tuşu
window.addEventListener('popstate', () => {
  if (ignorePop) { ignorePop = false; return; }
  teardown();
});
document.addEventListener('keydown', e => {
  if (!cur) return;
  const finding = e.target.matches?.('#pdfv .pv-find input');
  if (e.key === 'Escape') { e.preventDefault(); if (finding) return toggleFind(cur, false); close(); }
  // Ctrl+F: uygulamanın arama satırı (sayfalar tembel çizildiği için tarayıcının araması bütün belgeyi görmez)
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && cur.doc) { e.preventDefault(); toggleFind(cur, true); }
  if (finding && e.key === 'Enter') { e.preventDefault(); if (fold(e.target.value).trim() !== cur.q) search(cur, e.target.value); else step(cur, e.shiftKey ? -1 : 1); }
});
let findTimer = 0;
document.addEventListener('input', e => {
  if (!cur || !e.target.matches('#pdfv .pv-find input')) return;
  clearTimeout(findTimer);
  const me = cur, v = e.target.value;
  findTimer = setTimeout(() => { if (cur === me) search(me, v); }, 300);
});
document.addEventListener('submit', e => { if (e.target.matches?.('#pdfv .pv-find')) e.preventDefault(); });
document.addEventListener('click', e => {
  const b = e.target.closest('#pdfv [data-pv]');
  if (!b || !cur) return;
  const a = b.dataset.pv;
  if (a === 'close') return close();
  if (a === 'find') return toggleFind(cur, cur.el.querySelector('.pv-find').hidden);
  if (a === 'unfind') return toggleFind(cur, false);
  if (a === 'next' || a === 'prev') return step(cur, a === 'next' ? 1 : -1);
  if (a === 'fit') return setZoom(cur, FIT);
  setZoom(cur, cur.zoom + (a === 'in' ? 1 : -1));
});
document.addEventListener('change', e => {
  if (cur?.doc && e.target.matches('#pdfv .pv-num')) goTo(cur, Number(e.target.value) || 1);
});
document.addEventListener('keydown', e => {
  if (cur?.doc && e.key === 'Enter' && e.target.matches('#pdfv .pv-num')) { goTo(cur, Number(e.target.value) || 1); e.target.blur(); }
});
// Pencere boyutu değişince (telefonu çevirme) sayfalar yeniden sığdırılır.
let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!cur?.doc) return;
    const fit = Math.max(200, Math.min(cur.pages.clientWidth - 24, MAX_FIT));
    if (Math.round(fit * ZOOMS[cur.zoom]) === cur.width) return;
    const n = currentPage(cur);
    layout(cur, { n, frac: 0 });
  }, 200);
});
