// Piazza (piazza.com) maskesi. Piazza'nın kendi JSON servisini (logic/api) kullanır: sınıflar, gönderi akışı ve
// tek gönderi; ders kaynakları (Resources) sınıf profil sayfasındaki RESOURCES listesinden gelir. Yazma (gönderi, tartışma, yanıt, beğeni)
// yalnızca kullanıcının tıklamasıyla çağrılır (api.mjs piazza-yaz/…).
import * as cheerio from 'cheerio';
import { hocaMi } from './dersler.mjs';
import { getPage, getFile, fileName, cookie, ExternalRedirect, LoginRequired } from './session.mjs';

const SITE = 'piazza';
const BASE = 'https://piazza.com';
const txt = s => (s ?? '').replace(/\s+/g, ' ').trim();
const plain = html => txt(cheerio.load(`<div>${html ?? ''}</div>`)('div').text());
const NID = /^[a-z0-9]{8,20}$/;
const FILE_PATH = /^\/(redirect\/s3\?bucket=uploads&prefix=[\w%/.\-~]+|class_profile\/get_resource\/[a-z0-9]+\/[a-z0-9]+)$/;

// CSRF başlığı istek giderken okunur: oturum bu arada yenilendiyse yeni çerezin değeri gider
const cagir = (method, params) => getPage(SITE, `/logic/api?method=${method}`, { method: 'POST',
  headers: { 'Content-Type': 'application/json', get 'CSRF-Token'() { return cookie(SITE, 'session_id') || ''; } }, body: JSON.stringify({ method, params }) });
async function api(method, params = {}) {
  const text = await cagir(method, params);
  const j = JSON.parse(text);
  if (j.error) throw new Error('Piazza: ' + j.error);
  return j.result;
}

let networks = [];                        // son user.status'taki sınıflar (kaynak sayfası adresi, klasörler, izinler için)
let benim = null, benimOturum = null;     // kullanıcının Piazza kimliği (beğenisi var mı?) ve bilginin alındığı oturum

// Piazza takvim yılını yazar: "Güz 2026" → "2026-2027 Güz", "Bahar 2026" ve "Yaz 2026" → "2025-2026 …". Tanınmayan ad olduğu gibi kalır.
const MEVSIM = { 'güz': 'Güz', fall: 'Güz', bahar: 'Bahar', spring: 'Bahar', yaz: 'Yaz', summer: 'Yaz' };
export const donemAdi = t => {
  const m = /^(\S+)\s+(\d{4})$/.exec(txt(t)), ad = m && MEVSIM[m[1].toLocaleLowerCase('tr')];
  if (!ad) return t;
  const y = +m[2] - (ad === 'Güz' ? 0 : 1);
  return `${y}-${y + 1} ${ad}`;
};

// Kullanıcının sınıfları ve her sınıftaki yeni gönderi sayısı (tek istek).
export async function classes() {
  const s = await api('user.status');
  networks = s.networks ?? [];
  benim = s.id ?? null; benimOturum = cookie(SITE, 'session_id') || null;
  return networks.map(n => ({
    id: n.id, name: n.name, code: n.course_number, term: donemAdi(n.term), active: n.status === 'active',
    fresh: s.new_questions?.[n.id] ?? 0,
    sections: (n.config?.resource_sections ?? []).map(x => ({ name: x.name, title: x.title })),
  }));
}

// Sınıfın kaydı; oturum değiştiyse (başka hesap olabilir) yeniden sorulur
async function sinif(nid) {
  if (!networks.some(n => n.id === nid) || benimOturum !== (cookie(SITE, 'session_id') || null)) await classes();
  return networks.find(n => n.id === nid);
}

// Sınıfın ders kodu (ör. "BİL 214"): toplu indirmede klasör/zip adı için
export async function codeOf(nid) { return (await sinif(nid))?.course_number || 'Piazza'; }

// Yazma formunun bildikleri: klasörler ve sınıfın öğrenciye izin verdikleri (Piazza'nın kendi ayarları). Bitmiş sınıfa yazılmaz.
const yazma = n => {
  const r = n?.config?.roles?.student ?? {}, acik = n?.status === 'active';
  return { kod: n?.course_number || '', klasorler: n?.config?.disable_folders ? [] : (n?.folders ?? []).filter(x => typeof x === 'string' && x).map(plain),
    gonderi: acik && r.new_post !== false, tartisma: acik && r.new_followup !== false, cevap: acik && r.member_answer_create !== false,
    begeni: acik, anonim: r.can_post_anonymous_members !== false };
};

// ---------- yazarlar ----------
// Hoca ve asistanlar sınıf kaydında adlarıyla gelir; öğrencilerin adı Piazza'nın kullanıcı kaydından toplu istenir ve saklanır.
// Anonim yazılanda kimlik hiç kullanılmaz: ad sorulmaz, "Anonim" yazar. Adı alınamayanda ad boş kalır, ekranda rolü görünür.
const ROLE = { professor: 'Ders hocası', instructor: 'Ders hocası', ta: 'Ders asistanı' };
// "Asistan" yalnızca Piazza açıkça asistan (ta) derse ve ad ders programında hoca olarak geçmiyorsa yazılır: hocaya asistan denmez
const rolu = (role, name, yoksa) => (role === 'ta' && hocaMi(name) ? 'Ders hocası' : ROLE[role] || yoksa);
const people = new Map();                                  // kullanıcı kimliği -> { name, role } (uygulama açık kaldıkça)
let adHata = 0;                                            // son başarısız ad isteği: beş dakika yeniden sorulmaz
const anonimMi = a => a === 'stud' || a === 'full' || a === 'yes';
async function kisiler(nid, ids) {
  const staff = new Map(((await sinif(nid))?.profs ?? []).map(p => [p.id, { role: rolu(p.role, plain(p.name), 'Ders hocası'), name: plain(p.name) }]));
  const eksik = [...new Set(ids)].filter(x => x && !staff.has(x) && !people.has(x));
  if (Date.now() - adHata > 300_000) try {
    for (let i = 0; i < eksik.length; i += 50) {
      const grup = eksik.slice(i, i + 50), r = await api('network.get_users', { ids: grup, nid });
      for (const u of Array.isArray(r) ? r : []) if (u?.id) people.set(u.id, { name: plain(u.name), role: rolu(u.role, plain(u.name), 'Öğrenci') });
      for (const x of grup) if (!people.has(x)) people.set(x, { name: '', role: 'Öğrenci' });
    }
  } catch (e) { if (e instanceof LoginRequired) throw e; adHata = Date.now(); }
  // Ne kimlik ne anonimlik bilgisi varsa ikisi de boş: bilmediğimizi yazmıyoruz
  return (uid, anon) => {
    if (anon) return { who: 'Anonim', role: 'Öğrenci' };
    const k = uid && (staff.get(uid) ?? people.get(uid));
    return uid ? { who: k?.name || '', role: k?.role || 'Öğrenci' } : { who: '', role: '' };
  };
}

// Bildirim için gönderen adı (anonimse "Anonim"); bulunamazsa boş.
export async function authorName(nid, uid, anon) { return (await kisiler(nid, anon ? [] : [uid]))(uid, anon).who; }

// Sınıfın gönderi akışı (son güncellenenler; sabitlenmişler işaretli).
export async function feed(nid) {
  if (!NID.test(nid || '')) throw new Error('Geçersiz sınıf');
  const r = await api('network.get_my_feed', { nid, offset: 0, limit: 30, sort: 'updated' });
  // Oluşturma kaydında kimlik yoksa anonimdir
  const acan = p => { const l = (p.log ?? []).find(x => x.n === 'create'); return l && { at: Date.parse(l.t || l.when || '') || null, uid: anonimMi(l.anon) ? null : l.u || null }; };
  const kim = await kisiler(nid, (r.feed ?? []).map(p => acan(p)?.uid));
  return {
    nid, yazma: yazma(await sinif(nid)), posts: (r.feed ?? []).map(p => {
      const a = acan(p);
      return { id: p.id, nr: p.nr, type: p.type, subject: plain(p.subject), snippet: plain(p.content_snipet).slice(0, 200),
        updated: Date.parse(p.updated) || null, isNew: !!p.is_new, pinned: (p.tags ?? []).includes('pin') || !!p.pin,
        instructor: (p.tags ?? []).includes('instructor-note') || (p.tags ?? []).includes('instructor-question'),
        unanswered: !!p.no_answer, folders: p.folders ?? [], created: a?.at ?? null, uid: a?.uid ?? null,
        ...(a ? kim(a.uid, !a.uid) : { who: '', role: '' }) };
    }),
  };
}

// Piazza HTML'ini sadeleştirir: script/olay öznitelikleri silinir, Piazza'daki dosya ve görseller uygulama üzerinden açılır.
function clean(html) {
  const $ = cheerio.load(`<div id="r">${html ?? ''}</div>`);
  const r = $('#r');
  r.find('script,style,link,meta,iframe,object,embed,form,input,button').remove();
  const local = href => { try { const u = new URL(href, BASE); const p = u.pathname + u.search; return u.origin === BASE && FILE_PATH.test(p) ? p : null; } catch { return null; } };
  r.find('img').each((_, el) => {
    const p = local($(el).attr('src') || '');
    if (p) $(el).attr('src', `/api/file/piazza?path=${encodeURIComponent(p)}`); else $(el).remove();
  });
  linkifyText($, r);
  r.find('a').each((_, el) => {
    const href = $(el).attr('href') || '';
    const p = local(href);
    const post = postLink(href);
    if (p) $(el).replaceWith($('<button class="att"></button>').attr('data-pfile', p).html($(el).html()));
    else if (post) {
      // Hocanın yapıştırdığı Piazza gönderisi bağlantısı: uygulamada o dersin o gönderisi açılır (Piazza'ya gidilmez).
      // Bağlantının metni adresin kendisiyse "Piazza gönderisi @12" gibi okunur bir ada çevrilir.
      $(el).attr('href', `#/piazza/${post.nid}`).attr('class', 'inapp').attr('data-pz-nid', post.nid).removeAttr('target').removeAttr('rel');
      if (post.post) $(el).attr('data-pz-post', post.post);
      if (/^\s*(https?:\/\/)?(www\.)?piazza\.com\//i.test($(el).text())) $(el).text(post.post ? `Piazza gönderisi ${/^\d+$/.test(post.post) ? '@' + post.post : ''}`.trim() : 'Piazza sınıfı');
    }
    else if (/^https?:\/\//i.test(href)) $(el).attr('target', '_blank').attr('rel', 'noopener noreferrer');
    else $(el).replaceWith($(el).html() ?? '');
  });
  r.find('*').each((_, el) => {
    for (const a of Object.keys(el.attribs || {})) if (!/^(href|src|target|rel|colspan|rowspan|data-pfile|data-pz-nid|data-pz-post|class)$/.test(a) || (a === 'class' && !/^(att|inapp)$/.test(el.attribs.class))) $(el).removeAttr(a);
  });
  return r.html() || '';
}

// Piazza gönderisi/sınıfı adresi -> { nid, post? }. Biçimler: /class/<sınıf>/post/<numara|kimlik>, /class/<sınıf>?cid=<gönderi>,
// /class?nid=<sınıf>&cid=<gönderi>, /class/<sınıf>. Dosya, ayar ve hesap adresleri dönmez (olduğu gibi kalır).
function postLink(href) {
  let u;
  try { u = new URL(href, BASE); } catch { return null; }
  if (!/(^|\.)piazza\.com$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/class(?:\/([a-z0-9]+))?(?:\/post\/([a-z0-9]+))?\/?$/i);
  if (!m) return null;
  const nid = m[1] || u.searchParams.get('nid');
  if (!nid || !NID.test(nid)) return null;
  const post = m[2] || u.searchParams.get('cid');
  return { nid, post: post && /^[a-z0-9]{1,20}$/i.test(post) ? post : null };
}

// Gönderi metninde bağlantı olmadan yazılmış adresler (hoca adresi düz metin olarak yapıştırmış) bağlantıya çevrilir;
// sonra yukarıdaki kural Piazza adreslerini uygulamaya, diğerlerini yeni pencereye yönlendirir. Kod blokları ellenmez.
const URL_TEXT = /https?:\/\/[^\s<>"']+/g;
function linkifyText($, root) {
  const walk = node => {
    for (const n of [...(node.children || [])]) {
      if (n.type === 'tag' && !/^(a|code|pre|button)$/i.test(n.name)) walk(n);
      if (n.type !== 'text' || !URL_TEXT.test(n.data)) continue;
      URL_TEXT.lastIndex = 0;
      const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const html = esc(n.data).replace(URL_TEXT, u => {
        const tail = u.match(/[.,;:!?)]+$/)?.[0] ?? '';
        const a = u.slice(0, u.length - tail.length);
        return `<a href="${a}">${a}</a>${tail}`;
      });
      $(n).replaceWith(html);
    }
  };
  walk(root[0]);
}

// Tek gönderi: içerik, öğrenci/hoca yanıtları ve takip tartışmaları.
export async function post(nid, cid) {
  // cid: gönderinin kimliği ya da numarası (@nr; e-postadaki bağlantılar ikisini de kullanabilir)
  if (!NID.test(nid || '') || !(NID.test(cid || '') || /^\d{1,6}$/.test(cid || ''))) throw new Error('Geçersiz gönderi');
  const p = await api('content.get', { nid, cid });
  const last = h => (h ?? [])[0] ?? {}, cevap = x => /^[is]_answer$/.test(x.type);
  // Yazanlar: gönderide ilk sürüm (history'nin sonu), ortak yazılan yanıtta bütün sürümler, tartışmada kendi kaydı
  const kayit = x => {
    const h = x.history ?? [], l = cevap(x) && h.length ? [...h].reverse() : [{ uid: x.uid ?? h.at(-1)?.uid, anon: x.anon ?? h.at(-1)?.anon }];
    const gorulen = new Set();
    return l.map(k => ({ uid: anonimMi(k.anon) ? null : k.uid || null, anon: anonimMi(k.anon) }))
      .filter(k => { const a = k.anon ? '?' : k.uid; return a && !gorulen.has(a) && gorulen.add(a); });
  };
  const hepsi = x => [x, ...(x.children ?? []).flatMap(hepsi)];
  const kim = await kisiler(nid, hepsi(p).flatMap(x => kayit(x).map(k => k.uid)));
  const KIND = { i_answer: 'Hoca yanıtı', s_answer: 'Öğrenci yanıtı' };
  // Beğeni: yanıtlarda tag_endorse, öbür her şeyde tag_good
  const dugum = x => {
    const e = cevap(x) ? 'tag_endorse' : 'tag_good', kisi = x[e + '_arr'] ?? (x[e] ?? []).map(u => u.id);
    return { id: x.id, type: x.type, yazar: kayit(x).map(k => kim(k.uid, k.anon)), created: Date.parse(x.created) || null,
      likes: kisi.length, liked: x['is_' + e] ?? (!!benim && kisi.includes(benim)) };
  };
  const cocuk = x => ({ ...dugum(x), kind: KIND[x.type] ?? '', html: clean(cevap(x) ? last(x.history).content ?? x.subject : x.subject ?? last(x.history).content),
    replies: (x.children ?? []).map(cocuk) });
  // Yanıtlar önce, tartışmalar sonra (Piazza'daki sıra)
  const sira = x => (x.type === 'i_answer' ? 0 : x.type === 's_answer' ? 1 : 2);
  const g = dugum(p);
  return { ...g, nid, nr: p.nr, subject: plain(last(p.history).subject), html: clean(last(p.history).content), role: g.yazar[0]?.role ?? '',
    yazma: yazma(await sinif(nid)), answers: [...(p.children ?? [])].sort((a, b) => sira(a) - sira(b)).map(cocuk) };
}

// ---------- yazma ----------
// Yöntem ve parametreler Piazza'nın iç API'sinden (belgesizdir; hfaran/piazza-api, dyhwong/piazza-api ve ayushmorbar/piazza-sdk ile karşılaştırıldı).
// belirsiz: istek gitti ama sonucu bilinmiyor (yanıt gelmedi ya da okunamadı). Hiçbir yazma kendiliğinden yinelenmez.
export class YazmaHatasi extends Error {
  constructor(m, belirsiz = false) { super(m); this.belirsiz = belirsiz; }
}
const BELIRSIZ = 'Piazza yanıt vermedi, gönderilip gönderilmediği bilinmiyor. Yeniden göndermeden önce sınıfa bak.';
async function yaz(method, params) {
  let text;
  try {
    text = await cagir(method, params);
  } catch (e) {
    if (e instanceof LoginRequired) throw e;
    if (e.braked) throw new YazmaHatasi('Piazza şu an yanıt vermiyor, gönderilmedi. Biraz sonra tekrar dene.');
    throw new YazmaHatasi(BELIRSIZ, true);
  }
  let j;
  try { j = JSON.parse(text); } catch { throw new YazmaHatasi(BELIRSIZ, true); }
  if (j?.error) throw new YazmaHatasi('Piazza kabul etmedi: ' + plain(String(j.error)).slice(0, 200));
  return j?.result ?? null;
}

// Aynı anahtarla gelen ikinci istek (çift tıklama, sayfa yenilenince yeniden basma) yeni gönderi üretmez, ilkinin sonucunu alır.
// Kesin ret unutulur (düzeltilip gönderilebilir); belirsiz sonuç anahtarda kalır, yeniden göndermek için arayüz yeni anahtar üretir.
const islemler = new Map();
function tekKez(anahtar, fn) {
  if (!/^[\w-]{8,64}$/.test(anahtar || '')) throw new YazmaHatasi('Geçersiz istek');
  if (!islemler.has(anahtar)) {
    const is = fn();
    islemler.set(anahtar, is);
    is.then(() => {}, e => { if (!e.belirsiz) islemler.delete(anahtar); });
    setTimeout(() => islemler.delete(anahtar), 60 * 60_000).unref?.();
  }
  return islemler.get(anahtar);
}

const kacis = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Düz metin -> Piazza'nın istediği HTML: boş satır yeni paragraf, tek satır sonu <br>
export const duzHtml = t => String(t).replace(/\r\n?/g, '\n').trim().split(/\n{2,}/).map(p => `<p>${kacis(p).replace(/\n/g, '<br />')}</p>`).join('');
const metin = (t, ne, en) => {
  const s = typeof t === 'string' ? t.trim() : '';
  if (!s) throw new YazmaHatasi(`${ne} boş olamaz`);
  if (s.length > en) throw new YazmaHatasi(`${ne} çok uzun (en çok ${en} karakter)`);
  return s;
};
async function hazirla(b, is) {
  if (!NID.test(b.nid || '') || (is !== 'gonderi' && !NID.test(b.cid || ''))) throw new YazmaHatasi('Geçersiz istek');
  const n = await sinif(b.nid), y = yazma(n);
  if (!n) throw new YazmaHatasi('Sınıf bulunamadı');
  if (!y[is]) throw new YazmaHatasi('Bu sınıfta öğrenciler buraya yazamıyor');
  if (b.anonim && !y.anonim) throw new YazmaHatasi('Bu sınıfta anonim yazılamıyor');
  return { y, anonymous: b.anonim ? 'stud' : 'no' };
}
const sonuc = r => ({ ok: true, id: r?.id ?? null, nr: r?.nr ?? null });

export const YAZ = {
  gonderi: b => tekKez(b.anahtar, async () => {
    if (!['question', 'note'].includes(b.tur)) throw new YazmaHatasi('Geçersiz tür');
    const subject = kacis(metin(b.konu, 'Konu', 300).replace(/\s+/g, ' ')), content = duzHtml(metin(b.metin, 'Metin', 20_000));
    const { y, anonymous } = await hazirla(b, 'gonderi');
    if (y.klasorler.length && !y.klasorler.includes(b.klasor)) throw new YazmaHatasi('Bir klasör seç');
    return sonuc(await yaz('content.create', { nid: b.nid, type: b.tur, subject, content, folders: y.klasorler.length ? [b.klasor] : [], anonymous }));
  }),
  // Tartışma ve yanıtta Piazza metni subject alanında ister, content boş gider
  tartisma: b => tekKez(b.anahtar, async () => {
    const subject = duzHtml(metin(b.metin, 'Metin', 20_000)), { anonymous } = await hazirla(b, 'tartisma');
    return sonuc(await yaz('content.create', { nid: b.nid, cid: b.cid, type: 'followup', subject, content: '', anonymous }));
  }),
  yanit: b => tekKez(b.anahtar, async () => {
    const subject = duzHtml(metin(b.metin, 'Metin', 20_000)), { anonymous } = await hazirla(b, 'tartisma');
    return sonuc(await yaz('content.create', { nid: b.nid, cid: b.cid, type: 'feedback', subject, content: '', anonymous }));
  }),
  // Öğrenci yanıtı ortaktır: yalnızca hiç yoksa yazılır. Var olanı düzenlemek başkasının yazdığını bozabileceği için yok.
  cevap: b => tekKez(b.anahtar, async () => {
    const content = duzHtml(metin(b.metin, 'Metin', 20_000)), { anonymous } = await hazirla(b, 'cevap');
    const p = await api('content.get', { nid: b.nid, cid: b.cid });
    if (p.type !== 'question') throw new YazmaHatasi('Yalnızca sorulara yanıt yazılır');
    if ((p.children ?? []).some(c => c.type === 's_answer')) throw new YazmaHatasi('Bu soruya az önce bir öğrenci yanıtı yazılmış. Yorum olarak ekleyebilirsin.');
    return sonuc(await yaz('content.answer', { nid: b.nid, cid: b.cid, type: 's_answer', content, revision: 1, anonymous }));
  }),
  begeni: async b => {
    await hazirla(b, 'begeni');
    const anahtar = `begeni-${b.cid}`;
    if (islemler.has(anahtar)) throw new YazmaHatasi('Önceki beğeni sürüyor');
    const is = yaz(b.acik ? 'content.add_feedback' : 'content.remove_feedback', { nid: b.nid, cid: b.cid, type: /^[is]_answer$/.test(b.tur) ? 'tag_endorse' : 'tag_good' });
    islemler.set(anahtar, is);
    try { await is; } finally { islemler.delete(anahtar); }
    return { ok: true };
  },
};

// Sınıfın kaynakları (Resources sayfası): bölümler ve dosyalar/bağlantılar.
export async function resources(nid) {
  if (!NID.test(nid || '')) throw new Error('Geçersiz sınıf');
  const n = await sinif(nid);
  if (!n) throw new Error('Sınıf bulunamadı');
  const html = await getPage(SITE, `/${n.school_ext}/${n.term_key}/${n.short_number}/resources`);
  const i = html.indexOf('var RESOURCES = ');
  if (i < 0) return { nid, sections: [] };
  const list = JSON.parse(arrayAt(html, i));
  const byId = new Map(list.map(x => [x.id, x]));
  const item = x => ({ id: x.id, name: plain(x.subject), type: x.config?.resource_type, date: x.config?.date || '',
    url: x.config?.resource_type === 'link' ? plain(x.content) : null });
  const sections = (n.config?.resource_sections ?? []).map(s => ({ title: s.title,
    items: (s.ordering ?? []).map(id => byId.get(id)).filter(Boolean).filter(x => x.config?.visibility !== 'none').map(item) }))
    .filter(s => s.items.length);
  return { nid, sections };
}

// "var RESOURCES = [ … ];" içindeki dizi (dengeli köşeli parantez).
function arrayAt(s, from) {
  const start = s.indexOf('[', from);
  let depth = 0, inStr = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) { if (ch === '\\') i++; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '[') depth++;
    else if (ch === ']' && --depth === 0) return s.slice(start, i + 1);
  }
  throw new Error('Piazza kaynak listesi okunamadı');
}

// Dosya: sınıf kaynağı (nid + rid) ya da gönderideki ek/görsel (Piazza içi yol).
export async function file({ nid, rid, path }) {
  const p = nid || rid ? `/class_profile/get_resource/${nid}/${rid}` : path;
  if ((nid || rid) && (!NID.test(nid || '') || !NID.test(rid || ''))) throw new Error('Geçersiz dosya');
  if (!FILE_PATH.test(p || '')) throw new Error('Geçersiz dosya yolu');
  let r;
  try { r = await getFile(SITE, p); }
  catch (e) {
    // Gönderi ekleri Piazza'nın depolama alanına (S3) imzalı, süreli bir adresle yönlenir; o adres çerezsiz çekilir.
    if (!(e instanceof ExternalRedirect) || !/^https:\/\/([\w.-]+\.)?(amazonaws\.com|piazza\.com)\//.test(e.url)) throw e;
    const res = await fetch(e.url);
    r = { status: res.status, type: res.headers.get('content-type') || '', disposition: res.headers.get('content-disposition') || '',
      body: Buffer.from(await res.arrayBuffer()) };
  }
  if (r.status !== 200 || /text\/html/i.test(r.type)) throw new Error('Dosya indirilemedi');
  const last = p.split(/%2F|\//i).pop() || 'piazza-dosya';
  const name = fileName(r.disposition, (() => { try { return decodeURIComponent(last); } catch { return last; } })());
  return { body: r.body, name, type: /\.pdf$/i.test(name) ? 'application/pdf' : r.type.split(';')[0] };
}
