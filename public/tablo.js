// Tablo görüntüleyici: Excel (.xlsx, .xlsm) ve CSV dosyaları indirilmeden uygulamada açılır. Dosya cihazda okunur, hiçbir yere gönderilmez.
// Yalnızca hücre değerleri gösterilir (formülün dosyada kayıtlı sonucu); renk ve grafik yok. Eski .xls biçimi desteklenmez.
const EN_COK_SATIR = 3000, EN_COK_SUTUN = 100, EN_COK_BOYUT = 80e6;
const coz = s => s.replace(/&(?:lt|gt|amp|quot|apos|#(\d+)|#x([0-9a-f]+));/gi, (m, d, h) => (d || h ? String.fromCodePoint(d ? +d : parseInt(h, 16)) : { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&apos;': "'" }[m.toLowerCase()]))
  .replace(/_x000D_/g, '');
const oz = (s, ad) => { const m = new RegExp(`(?:^|\\s)${ad}="([^"]*)"`).exec(s); return m ? coz(m[1]) : null; };

// ---------- zip ----------
async function zipOku(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf);
  let i = u.length - 22;
  while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error('Dosya bir Excel dosyası değil');
  const n = v.getUint16(i + 10, true), m = new Map();
  let p = v.getUint32(i + 16, true);
  for (let k = 0; k < n && v.getUint32(p, true) === 0x02014b50; k++) {
    const ad = new TextDecoder().decode(u.subarray(p + 46, p + 46 + v.getUint16(p + 28, true)));
    m.set(ad.replace(/^\//, ''), { yontem: v.getUint16(p + 10, true), boy: v.getUint32(p + 20, true), acik: v.getUint32(p + 24, true), yer: v.getUint32(p + 42, true) });
    p += 46 + v.getUint16(p + 28, true) + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async ad => {
    const e = m.get(ad);
    if (!e) return null;
    if (e.acik > EN_COK_BOYUT) throw new Error('Tablo çok büyük');
    const bas = e.yer + 30 + v.getUint16(e.yer + 26, true) + v.getUint16(e.yer + 28, true), ham = u.subarray(bas, bas + e.boy);
    return e.yontem === 0 ? new TextDecoder().decode(ham) : new Response(new Blob([ham]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}

// ---------- hücre biçimi ----------
const TARIH_ID = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58]), SAAT_ID = new Set([18, 19, 20, 21, 32, 33, 45, 46, 47]);
const SABIT = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 22: 'd h' };
function bicim(id, kod) {
  const k = (kod ?? SABIT[id] ?? '').split(';')[0].replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '');
  const gun = /[dy]/i.test(k) || TARIH_ID.has(id), saat = /[hs]/i.test(k) || SAAT_ID.has(id);
  const o = /\.(0+)/.exec(k);
  return { gun, saat, yuzde: /%/.test(k), ondalik: o ? o[1].length : /^[#,]*0%?$/.test(k.trim()) ? 0 : null };
}
const iki = n => String(n).padStart(2, '0');
function sayiYaz(s, b, d1904) {
  const x = Number(s);
  if (!Number.isFinite(x)) return s;
  if (b?.gun || b?.saat) {
    const t = new Date(Math.round((x + (d1904 ? 1462 : 0) - 25569) * 86400) * 1000);
    if (Number.isNaN(+t)) return s;
    return [b.gun && `${iki(t.getUTCDate())}.${iki(t.getUTCMonth() + 1)}.${t.getUTCFullYear()}`, b.saat && `${iki(t.getUTCHours())}:${iki(t.getUTCMinutes())}`].filter(Boolean).join(' ');
  }
  const yaz = (n, o) => (o === null || o === undefined ? String(+n.toPrecision(12)) : n.toFixed(o)).replace('.', ',');
  return b?.yuzde ? `%${yaz(x * 100, b.ondalik)}` : yaz(x, b?.ondalik);
}

// ---------- xlsx ----------
const sutunNo = r => { let n = 0; for (const c of r.replace(/\d/g, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
export const sutunAdi = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const metinler = x => [...x.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => coz(m[1])).join('');

export async function xlsxOku(buf) {
  const al = await zipOku(buf);
  const wb = await al('xl/workbook.xml');
  if (!wb) throw new Error('Dosya bir Excel dosyası değil');
  const iliski = new Map([...(await al('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)].map(m => [oz(m[1], 'Id'), oz(m[1], 'Target')]));
  const ortak = [...(await al('xl/sharedStrings.xml') ?? '').matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>|<(?:\w+:)?si\/>/g)].map(m => metinler(m[1] ?? ''));
  const st = await al('xl/styles.xml') ?? '', kodlar = new Map([...st.matchAll(/<(?:\w+:)?numFmt\s([^>]*)>/g)].map(m => [+oz(m[1], 'numFmtId'), oz(m[1], 'formatCode')]));
  const bicimler = [...(/<(?:\w+:)?cellXfs[\s\S]*?<\/(?:\w+:)?cellXfs>/.exec(st)?.[0] ?? '').matchAll(/<(?:\w+:)?xf\s([^>]*)>/g)].map(m => { const id = +oz(m[1], 'numFmtId'); return bicim(id, kodlar.get(id)); });
  const d1904 = /date1904="(?:1|true)"/.test(wb), out = [];
  for (const m of wb.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
    if (/hidden/i.test(oz(m[1], 'state') ?? '')) continue;
    const hedef = iliski.get(oz(m[1], 'r:id') ?? /:id="([^"]+)"/.exec(m[1])?.[1]);
    const x = hedef && await al(hedef.startsWith('/') ? hedef.slice(1) : 'xl/' + hedef.replace(/^\.\//, ''));
    if (x) out.push({ ad: oz(m[1], 'name') ?? 'Sayfa', ...sayfaOku(x, ortak, bicimler, d1904) });
  }
  if (!out.length) throw new Error('Dosyada gösterilecek sayfa yok');
  return out;
}
function sayfaOku(x, ortak, bicimler, d1904) {
  const satirlar = [], gizli = new Set();
  let kesildi = false, r = 0;
  for (const m of x.matchAll(/<(?:\w+:)?col\s([^>]*)>/g)) if (/^(1|true)$/.test(oz(m[1], 'hidden') ?? '')) for (let i = +oz(m[1], 'min') - 1; i < Math.min(+oz(m[1], 'max'), EN_COK_SUTUN); i++) gizli.add(i);
  for (const m of x.matchAll(/<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
    r = +(oz(m[1] ?? '', 'r') ?? r + 1);
    if (!m[2] || /^(1|true)$/.test(oz(m[1] ?? '', 'hidden') ?? '')) continue;
    if (satirlar.length >= EN_COK_SATIR) { kesildi = true; break; }
    const h = [];
    let s = -1;
    for (const c of m[2].matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const a = c[1] ?? '', yer = oz(a, 'r');
      s = yer ? sutunNo(yer) : s + 1;
      if (c[2] === undefined || gizli.has(s)) continue;
      if (s >= EN_COK_SUTUN) { kesildi = true; continue; }
      const t = oz(a, 't'), v = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2])?.[1];
      const d = t === 's' ? ortak[+v] ?? '' : t === 'inlineStr' ? metinler(c[2]) : v === undefined ? '' : t === 'b' ? (v === '1' ? 'DOĞRU' : 'YANLIŞ') : t === 'str' || t === 'e' || t === 'd' ? coz(v) : null;
      h[s] = d === null ? { m: sayiYaz(v, bicimler[+(oz(a, 's') ?? 0)], d1904), n: 1 } : { m: d };
    }
    if (h.some(y => y?.m)) satirlar.push({ r, h });
  }
  const birlesik = [...x.matchAll(/<(?:\w+:)?mergeCell\s([^>]*)>/g)].map(m => /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(oz(m[1], 'ref') ?? '')).filter(Boolean)
    .map(m => ({ s: sutunNo(m[1]), r: +m[2], s2: sutunNo(m[3]), r2: +m[4] }));
  return { satirlar, birlesik, gizli: [...gizli], kesildi };
}

// ---------- csv ----------
export function csvOku(buf) {
  let s;
  try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { s = new TextDecoder('windows-1254').decode(buf); }
  s = s.replace(/^\ufeff/, '');
  const ilk = s.split('\n', 1)[0].replace(/"[^"]*"/g, ''), ay = [';', '\t', ','].map(a => [a, ilk.split(a).length]).sort((a, b) => b[1] - a[1])[0][0];
  const satirlar = [];
  let h = [], c = '', tirnak = false, r = 1, kesildi = false;
  const hucre = () => { if (h.length < EN_COK_SUTUN) h.push(/^-?\d+([.,]\d+)?$/.test(c) ? { m: c, n: 1 } : { m: c }); c = ''; };
  const satir = () => { hucre(); if (h.some(y => y.m)) satirlar.push({ r, h }); h = []; r++; };
  for (let i = 0; i < s.length; i++) {
    const k = s[i];
    if (tirnak) { if (k !== '"') c += k; else if (s[i + 1] === '"') { c += '"'; i++; } else tirnak = false; }
    else if (k === '"' && !c) tirnak = true;
    else if (k === ay) hucre();
    else if (k === '\n') { satir(); if (satirlar.length >= EN_COK_SATIR) { kesildi = true; break; } }
    else if (k !== '\r') c += k;
  }
  if (!kesildi && (c || h.length)) satir();
  return [{ ad: 'CSV', satirlar, birlesik: [], gizli: [], kesildi }];
}
export const tabloMu = ad => /\.(xlsx|xlsm|csv)$/i.test(ad ?? '');

// ---------- görünüm ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function tabloHtml(p) {
  if (!p.satirlar.length) return '<div class="msg">Bu sayfa boş.</div>';
  const gizli = new Set(p.gizli), en = Math.max(...p.satirlar.map(x => x.h.length)), sut = Array.from({ length: en }, (_, i) => i).filter(i => !gizli.has(i));
  const bas = new Map(), yut = new Set(), var_ = new Set(p.satirlar.map(x => x.r));       // birleşik hücreler: yalnızca görünen satır ve sütunlar sayılır
  for (const b of p.birlesik) {
    const cs = sut.filter(i => i >= b.s && i <= b.s2);
    let rs = 0;
    for (let r = b.r; r <= Math.min(b.r2, b.r + EN_COK_SATIR); r++) if (var_.has(r)) { rs++; for (const i of cs) if (r !== b.r || i !== b.s) yut.add(`${r}|${i}`); }
    if (cs.length > 1 || rs > 1) bas.set(`${b.r}|${b.s}`, [cs.length, rs]);
  }
  return `<table class="tb"><thead><tr><th></th>${sut.map(i => `<th scope="col">${sutunAdi(i)}</th>`).join('')}</tr></thead><tbody>${p.satirlar.map(({ r, h }) =>
    `<tr><th scope="row">${r}</th>${sut.map(i => { const k = `${r}|${i}`, b = bas.get(k), c = h[i]; return yut.has(k) ? '' : `<td${c?.n ? ' class="n"' : ''}${b ? ` colspan="${b[0]}" rowspan="${b[1]}"` : ''}>${esc(c?.m)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
}

let acik = null;                       // { el, url, sayfalar }
function kaldir() {
  if (!acik) return;
  acik.el.remove();
  URL.revokeObjectURL(acik.url);
  acik = null;
  document.body.classList.remove('pv-open');
}
// Dosya okunamazsa hata fırlatır (çağıran indirir). Geri hareketi görüntüleyiciyi kapatır (pdfview.js ile aynı düzen).
export async function tabloAc(blob, ad) {
  const buf = await blob.arrayBuffer(), sayfalar = /\.csv$/i.test(ad) ? csvOku(buf) : await xlsxOku(buf);
  kaldir();
  const el = document.createElement('div'), url = URL.createObjectURL(blob);
  el.id = 'tbv';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', ad);
  el.innerHTML = `<div class="pv-bar"><b class="pv-title" title="${esc(ad)}">${esc(ad)}</b><span class="pv-tools"><a class="pv-dl" href="${url}" download="${esc(ad)}">İndir</a>
    <button type="button" data-tb="kapat" title="Kapat (Esc)" aria-label="Kapat">✕</button></span></div>
    ${sayfalar.length > 1 ? `<div class="tb-sayfa" role="group" aria-label="Sayfalar">${sayfalar.map((s, i) => `<button type="button" data-tb="${i}">${esc(s.ad)}</button>`).join('')}</div>` : ''}
    <p class="tb-not muted small" hidden>Tablo uzun, yalnızca başı gösteriliyor. Tamamı için dosyayı indir.</p><div class="tb-ic" tabindex="-1"></div>`;
  document.body.append(el);
  document.body.classList.add('pv-open');
  acik = { el, url, sayfalar };
  if (!history.state?.pdfv) history.pushState({ pdfv: true }, '');
  sec(0);
  el.querySelector('.tb-ic').focus({ preventScroll: true });
}
function sec(i) {
  const s = acik.sayfalar[i], ic = acik.el.querySelector('.tb-ic');
  ic.innerHTML = tabloHtml(s);
  ic.scrollTo(0, 0);
  acik.el.querySelector('.tb-not').hidden = !s.kesildi;
  acik.el.querySelectorAll('.tb-sayfa button').forEach((b, j) => { b.classList.toggle('on', i === j); b.setAttribute('aria-pressed', i === j); });
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const b = acik && e.target.closest('#tbv [data-tb]');
    if (b) b.dataset.tb === 'kapat' ? history.back() : sec(+b.dataset.tb);
  });
  document.addEventListener('keydown', e => { if (acik && e.key === 'Escape') { e.preventDefault(); history.back(); } });
  window.addEventListener('popstate', kaldir);
}
