// Webmail (webmail.etu.edu.tr, Roundcube 1.5) maskesi. Gelen kutusu Roundcube'un kendi AJAX listesinden
// (_action=list&_remote=1) alınır; bir e-posta yalnızca tıklanınca çekilir.
import * as cheerio from 'cheerio';
import fs from 'node:fs';
import { getPage, getFile, fileName } from './session.mjs';
import { courseKey } from './courses.mjs';
import * as vault from './vault.mjs';
import { repeat } from './aralik.mjs';
import { hataMetni } from './istemci.mjs';

const SITE = 'webmail';
let token = null;                         // Roundcube istek anahtarı (request_token)
let folders = [];

const txt = s => (s ?? '').replace(/\s+/g, ' ').trim();
const plain = html => txt(cheerio.load(`<div>${html ?? ''}</div>`)('div').text());

async function freshToken() {
  const html = await getPage(SITE, '/roundcube/?_task=mail&_mbox=INBOX');
  const env = JSON.parse((html.match(/rcmail\.set_env\((\{.*?\})\);/s) || [])[1] || '{}');
  token = env.request_token;
  folders = (env.mailboxes_list ?? []).map(id => ({ id, name: env.mailboxes?.[id]?.name ?? id }));
  if (!token) throw new Error('Roundcube istek anahtarı bulunamadı');
}

async function remote(query) {
  if (!token) await freshToken();
  for (let attempt = 0; ; attempt++) {
    const text = await getPage(SITE, `/roundcube/?${query}&_remote=1&_=${Date.now()}`,
      { headers: { 'X-Roundcube-Request': token, 'X-Requested-With': 'XMLHttpRequest' } });
    if (text.trim().startsWith('{')) return JSON.parse(text);
    if (attempt > 0) throw new Error('Roundcube beklenmeyen yanıt verdi');
    await freshToken();                   // anahtar eskimiş olabilir
  }
}

// exec metnindeki çağrının argümanını (dengeli parantezli JSON nesnesi) ayıklar.
function jsonAt(s, from) {
  const start = s.indexOf('{', from);
  let depth = 0, inStr = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) { if (ch === '\\') i++; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return { value: JSON.parse(s.slice(start, i + 1)), end: i + 1 };
  }
  return null;
}

// Liste yanıtındaki satırlar. Tek klasör listesinde kimlik 626, çok klasörlü aramada "626-INBOX" biçimindedir.
function rows(exec, mbox) {
  const messages = [];
  for (let i = exec.indexOf('add_message_row('); i >= 0; i = exec.indexOf('add_message_row(', i + 1)) {
    const rest = exec.slice(i + 16);
    const id = rest.match(/^"(\d+)-((?:[^"\\]|\\.)+)"/) || rest.match(/^(\d+)/);
    const cols = jsonAt(exec, i);
    const flags = cols && jsonAt(exec, cols.end);
    if (!id || !cols) continue;
    const f = flags?.value ?? {};
    // fromto: <span title="adres" class="rcmContactAddress">Ad</span>; adres yalnızca sunucuda kurallar için (ör. Piazza'nın e-postaları)
    const fromAddr = (String(cols.value.fromto ?? '').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/) || [])[0] ?? '';
    messages.push({ uid: id[1], mbox: id[2] ? unq(id[2]) : mbox, subject: plain(cols.value.subject), from: plain(cols.value.fromto), fromAddr, date: plain(cols.value.date),
      size: plain(cols.value.size), seen: !!f.seen, flagged: !!f.flagged, answered: !!f.answered,
      attachment: /attachment|multipart\/(mixed|report)/.test(cols.value.attachment || f.ctype || '') });
  }
  return messages;
}

export async function inbox(mbox = 'INBOX', pageNo = 1) {
  // Sıra belirtilmezse Roundcube klasöre giriş sırasını verir: Çöp'te e-postalar silinme sırasına göre dizilir. Her klasör e-postanın tarihine göre, yeniden eskiye.
  const j = await remote(`_task=mail&_action=list&_mbox=${encodeURIComponent(mbox)}&_page=${Number(pageNo) || 1}&_sort=date_DESC`);
  const exec = j.exec || '';
  let messages = rows(exec, mbox).filter(m => !isSync(m));             // eşitleme taslağı gösterilmez
  if (mbox === 'INBOX' && anyInstant()) messages = await dropInstant(messages);
  const unread = Number((exec.match(/set_unread_count\("INBOX",\s*(\d+)/) || [])[1] ?? messages.filter(m => !m.seen).length);
  const rowcount = plain((exec.match(/set_rowcount\("([^"]*)"/) || [])[1]);
  return { mbox, folders, unread, rowcount, messages, auto: autoView(mbox, messages) };
}

// Yıldızlılar: Roundcube'un kendi araması (FLAGGED süzgeci), bütün klasörlerde. Her e-posta kendi klasörüyle gelir.
export async function starred() {
  if (!folders.length) await freshToken();
  const j = await remote(`_task=mail&_action=search&_q=&_headers=subject&_filter=FLAGGED&_scope=all&_mbox=INBOX`);
  const messages = rows(j.exec || '', 'INBOX').filter(m => m.flagged);
  return { mbox: '__starred', folders, unread: 0, rowcount: `Toplam: ${messages.length}`, messages, auto: { enabled: false } };
}

// piazza.com bağlantısı -> uygulamadaki dersin Piazza sekmesi (#/donem/derslerim/<ders>/piazza).
// Ders, Piazza e-postasının konusundan bilinir ("Daily Digest for BİL 214 on Piazza"); bilinmiyorsa bağlantıdaki sınıf
// kimliğiyle #/piazza/<sınıf> verilir ve arayüz tıklanınca o sınıfın dersine geçer (data-pz-nid). Sınıf biçimleri:
//   /class?cid=<gönderi>&nid=<sınıf>&token=…   (günlük özet "Click here")
//   /class/<sınıf>?cid=<gönderi>   /class/<sınıf>/post/<numara>   /class/<sınıf>
// Abonelikten çıkma, ayarlar, giriş gibi bağlantılar olduğu gibi (Piazza'da) kalır.
const PZ_ID = /^[a-z0-9]{8,20}$/;
const PZ_KEEP = /unsubscribe|settings|preferences|login|signup|account|privacy|terms/i;
export function piazzaRoute(href, key = null) {
  let u;
  try { u = new URL(href); } catch { return null; }
  if (!/(^|\.)piazza\.com$/i.test(u.hostname) || PZ_KEEP.test(u.pathname + u.search)) return null;
  const m = u.pathname.match(/^\/class(?:\/([a-z0-9]+))?(?:\/post\/(\d+|[a-z0-9]+))?\/?$/i);
  if (key) {
    // Gönderi bağlantısı (cid=<kimlik> ya da /post/<numara|kimlik>): uygulamada o gönderi açık gelir
    const post = u.searchParams.get('cid') || m?.[2];
    return { to: `#/donem/derslerim/${encodeURIComponent(key)}/piazza${post && /^[a-z0-9]{1,20}$/i.test(post) ? '/' + post : ''}` };
  }
  if (!m) return null;
  const nid = m[1] || u.searchParams.get('nid');
  if (!nid || !PZ_ID.test(nid)) return null;
  const post = u.searchParams.get('cid') || m[2];
  return { to: `#/piazza/${nid}`, nid, ...(post && /^[a-z0-9]{1,20}$/i.test(post) ? { post } : {}) };
}

// E-posta HTML'ini gösterilecek hale getirir: script/stil/olay öznitelikleri ve uzak görseller (izleme pikselleri) silinir.
function cleanHtml($, el, pzKey = null) {
  el.find('script,style,link,meta,iframe,object,embed,form').remove();
  el.find('*').each((_, x) => {
    for (const a of Object.keys(x.attribs || {})) {
      if (/^on/i.test(a) || a === 'style' || a === 'class' || a === 'id') $(x).removeAttr(a);
      if ((a === 'href' || a === 'src') && /^\s*javascript:/i.test(x.attribs[a] || '')) $(x).removeAttr(a);
    }
  });
  el.find('a[href]').attr('target', '_blank').attr('rel', 'noopener noreferrer');
  // ETÜ Ortam / ETÜ Cep bildirim e-postasındaki "Aç:" bağlantısı (…github.io/ortam-sade/ac.html#/sayfa) uygulamanın içinde açılır
  el.find('a[href]').each((_, a) => {
    const m = /^https:\/\/soft-coder-183\.github\.io\/ortam-sade\/ac\.html(#\/[\w\-\/.%~]*)$/i.exec($(a).attr('href') || '');
    if (m) $(a).attr('href', m[1]).removeAttr('target').removeAttr('rel').attr('class', 'inapp');
  });
  // Piazza bildirimlerindeki bağlantılar uygulamadaki dersin Piazza sekmesinde açılır (Piazza'ya gitmez)
  el.find('a[href]').each((_, a) => {
    const r = piazzaRoute($(a).attr('href'), pzKey);
    if (!r) return;
    $(a).attr('href', r.to).removeAttr('target').removeAttr('rel').attr('class', 'inapp');
    if (r.nid) $(a).attr('data-pz-nid', r.nid);
    if (r.post) $(a).attr('data-pz-post', r.post);
  });
  el.find('img').remove();
  if (pzKey) linkResourcesWord($, el, pzKey);
  return el;
}

// Piazza e-postasında ilk geçen "resources…" ya da "kaynaklar…" sözcüğü (bağlantı olmasa bile) dersin Piazza kaynaklarına bağlanır.
// Sözcük Piazza'ya giden (uygulamaya çevrilmiş) bir bağlantının içindeyse o bağlantı kaynaklara yönlendirilir.
const RES_WORD = /(?<![\p{L}])(res[ou]*r[cs]e?s?|kaynaklar)\p{L}*/iu;   // "Resourses" gibi yazım hataları da
function linkResourcesWord($, el, key) {
  const href = `#/donem/derslerim/${encodeURIComponent(key)}/piazza/kaynaklar`;
  const walk = node => {
    for (const n of [...(node.children || [])]) {
      if (n.type === 'text') {
        const m = n.data.match(RES_WORD);
        if (!m) continue;
        const a = $(n.parent).closest('a');
        if (a.length) { if (!a.hasClass('inapp')) continue; a.attr('href', href).removeAttr('data-pz-nid'); return true; }
        $(n).replaceWith(`${escHtml(n.data.slice(0, m.index))}<a href="${href}" class="inapp">${escHtml(m[0])}</a>${escHtml(n.data.slice(m.index + m[0].length))}`);
        return true;
      }
      if (n.type === 'tag' && walk(n)) return true;
    }
    return false;
  };
  walk(el[0]);
}

// Tek e-posta: başlıklar ve gövde (gövde sadeleştirilir; script/stil/olay öznitelikleri silinir).
// Roundcube önizlemeyi açmak e-postayı okundu yapar (okulun Webmail'iyle aynı davranış).
export async function message(uid, mbox = 'INBOX') {
  if (!/^\d+$/.test(uid || '')) throw new Error('Geçersiz e-posta numarası');
  const html = await getPage(SITE, `/roundcube/?_task=mail&_action=preview&_uid=${uid}&_mbox=${encodeURIComponent(mbox)}&_framed=1`);
  noteRead([String(uid)], mbox, true);      // önizleme e-postayı okundu yapar: okunma anı (otomatik silme için)
  const $ = cheerio.load(html);
  const headers = {};                     // "Gönderen", "Alıcı", "Tarih" … satırları
  $('table.header-headers tr').each((_, tr) => {
    headers[txt($(tr).find('td.header-title').text())] = txt($(tr).find('td.header').text());
  });
  const subject = $('h2.subject').first().clone();
  subject.find('.voice, a').remove();
  // Piazza'dan gelen e-postanın konusu dersin kodunu taşır: bağlantılar o dersin Piazza sekmesine gider
  const pzKey = /piazza/i.test(headers['Gönderen'] || '') ? courseKey(txt(subject.text())) : null;
  const body = cleanHtml($, $('#messagebody'), pzKey);
  return {
    uid, subject: txt(subject.text()),
    from: headers['Gönderen'] || '', to: headers['Alıcı'] || headers['Kime'] || '', cc: headers['Bilgi'] || headers['Cc'] || '',
    date: headers['Tarih'] || txt($('.header-summary .text-nowrap').first().text()),
    // Ek: <li class="application pdf"><a href="…&_part=2"><span class="attachment-name">…</span><span class="attachment-size">(~228 KB)</span>
    attachments: $('#attachment-list li, .attachmentslist li').map((_, li) => {
      const a = $(li).find('a').first();
      const [major, minor] = ($(li).attr('class') || '').trim().split(/\s+/);
      return { name: txt($(li).find('.attachment-name').text()) || txt(a.text()), size: txt($(li).find('.attachment-size').text()).replace(/[()~]/g, ''),
        part: (/[?&]_part=([\d.]+)/.exec(a.attr('href') || '') || [])[1], mime: minor ? `${major}/${minor}` : '' };
    }).get().filter(x => x.part),
    html: body.html() || '',
  };
}

// ---------- Değişiklikler: okundu/okunmadı, taşıma, silme (okulun Webmail'iyle eşzamanlı) ----------
// Roundcube'un kendi AJAX uçlarına POST + istek anahtarı; yanıt JSON'unda hata mesajı varsa yakalanır.
const FORM = 'application/x-www-form-urlencoded';
const unq = s => { try { return JSON.parse(`"${s}"`); } catch { return s; } };
const errorIn = s => unq((String(s).match(/display_message\("((?:[^"\\]|\\.)*)",\s*"error"/) || [])[1] ?? '') || null;

async function post(action, fields) {
  for (let attempt = 0; ; attempt++) {
    if (!token) await freshToken();
    const text = await getPage(SITE, `/roundcube/?_task=mail&_action=${action}`, { method: 'POST',
      headers: { 'Content-Type': FORM, 'X-Roundcube-Request': token, 'X-Requested-With': 'XMLHttpRequest' },
      body: new URLSearchParams({ ...fields, _remote: '1' }).toString() });
    if (text.trim().startsWith('{')) {
      const j = JSON.parse(text);
      const err = errorIn(j.exec || '');
      if (err) throw new Error(err);
      return j;
    }
    if (attempt > 0) throw new Error('Webmail isteği kabul etmedi');
    token = null;                         // istek anahtarı eskimiş olabilir
  }
}

const checkUids = uids => {
  const list = [].concat(uids ?? []).map(String);
  if (!list.length || !list.every(u => /^\d+$/.test(u))) throw new Error('Geçersiz e-posta numarası');
  return list.join(',');
};
async function checkMbox(m) {
  if (!folders.length) await freshToken();
  if (!folders.some(f => f.id === m)) throw new Error('Bilinmeyen klasör');
  return m;
}
const FLAGS = new Set(['read', 'unread', 'flagged', 'unflagged']);
export const TRASH = 'Trash';

// Okundu/okunmadı (ve yıldız): işaret okulun sunucusuna yazılır; Roundcube ve diğer posta uygulamaları da aynısını görür.
export async function mark(uids, flag, mbox = 'INBOX') {
  if (!FLAGS.has(flag)) throw new Error('Geçersiz işaret');
  await post('mark', { _uid: checkUids(uids), _flag: flag, _mbox: await checkMbox(mbox) });
  if (flag === 'read' || flag === 'unread') noteRead([].concat(uids).map(String), mbox, flag === 'read');
  return { ok: true };
}

export async function move(uids, mbox, target) {
  await post('move', { _uid: checkUids(uids), _mbox: await checkMbox(mbox), _target_mbox: await checkMbox(target) });
  return { ok: true };
}

// Silme: Çöp kutusuna taşır (geri alınabilir). Yalnızca Çöp kutusundayken kalıcı siler.
export async function remove(uids, mbox) {
  if (mbox !== TRASH) return move(uids, mbox, TRASH);
  await post('delete', { _uid: checkUids(uids), _mbox: TRASH });
  return { ok: true, permanent: true };
}

// ---------- Posta yazma ----------
// Roundcube her yeni/yanıt/iletme için sunucuda bir "yazma oturumu" açar (_id): alıcılar, konu ve alıntı orada hazırlanır,
// ekler oraya yüklenir, gönderim o oturumun formuyla yapılır. Alıntının asıl HTML'i burada tutulur, arayüze yalnızca
// sadeleştirilmiş önizlemesi gider.
const composes = new Map();               // _id -> { token, isHtml, quote, inline: [ek id], from, storeTarget }
const MODES = { new: '', reply: '&_reply_uid=', replyall: '&_reply_uid=', forward: '&_forward_uid=', draft: '&_draft_uid=' };

export async function compose({ mode = 'new', uid, mbox = 'INBOX' } = {}) {
  if (!(mode in MODES)) throw new Error('Geçersiz işlem');
  let q = '/roundcube/?_task=mail&_action=compose';
  if (mode !== 'new') q += `${MODES[mode]}${checkUids(uid)}&_mbox=${encodeURIComponent(await checkMbox(mbox))}${mode === 'replyall' ? '&_all=all' : ''}`;
  const $ = cheerio.load(await getPage(SITE, q, { headers: {} }));   // yönlendirmeyle ?_id=… sayfasına gelir
  const f = $('form[name="form"]');
  const id = f.find('input[name="_id"]').val();
  if (!id) throw new Error('Yazma sayfası açılamadı');
  const isHtml = f.find('input[name="_is_html"]').val() === '1';
  const raw = $('textarea[name="_message"]').text();
  const isDraft = mode === 'draft';
  // Taslak açılınca metin alıntı değil, yazılan mesajdır (HTML kipinde düz yazıya çevrilir); alıntı yoktur
  const text = isDraft ? (isHtml ? cheerio.load(`<div id="q">${raw.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div)>/gi, '\n')}</div>`)('#q').text() : raw).replace(/\r/g, '').trim() : '';
  const quote = isDraft ? '' : raw;
  const attachments = $('#attachment-list li').map((_, li) => ({ id: $(li).attr('id'), name: txt($(li).find('.attachment-name').text()) })).get();
  const preview = isHtml ? cleanHtml($, cheerio.load(`<div id="q">${quote}</div>`)('#q')).html() : null;
  composes.set(id, {
    token: f.find('input[name="_token"]').val(), isHtml, quote,
    inline: mode.startsWith('reply') ? attachments.map(a => a.id) : [],          // yanıtta alıntının içindeki görseller
    storeTarget: $('select[name="_store_target"] option[selected]').attr('value') || 'Sent',
  });
  return {
    id, mode,
    from: $('select[name="_from"] option').map((_, o) => ({ id: $(o).attr('value'), label: txt($(o).text()), selected: $(o).attr('selected') !== undefined })).get(),
    to: txt($('textarea[name="_to"]').text()), cc: txt($('textarea[name="_cc"]').text()), bcc: txt($('textarea[name="_bcc"]').text()),
    subject: f.find('input[name="_subject"]').val() || '',
    quote: quote ? (isHtml ? preview : quote) : '',
    quoteIsHtml: isHtml,
    text, draftUid: isDraft ? String(uid) : null, draftMbox: draftsFolder(),
    attachments: mode === 'forward' || isDraft ? attachments : [],   // iletilen e-postanın ve taslağın ekleri
  };
}

const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// HTML olarak giden e-postada (okulun Webmail'i yazma kipini HTML'e ayarlıysa) metindeki adresler tıklanabilir bağlantı olur;
// yoksa bildirim e-postasındaki "Aç:" adresi düz metin kalıyor, posta uygulamaları da onu her zaman bağlantıya çevirmiyor.
// Girdi escHtml'den geçmiş metindir (adresin içinde tırnak ya da < kalmaz).
const linkify = html => html.replace(/https?:\/\/[^\s<>"']+/g, u => {
  const tail = u.match(/[.,;:!?)]+$/)?.[0] ?? '';
  const a = u.slice(0, u.length - tail.length);
  return `<a href="${a}">${a}</a>${tail}`;
});

export async function send({ id, from, to, cc = '', bcc = '', subject = '', text = '', includeQuote = true, draftUid = null } = {}) {
  const c = composes.get(id);
  if (!c) throw new Error('Yazma oturumu bulunamadı; postayı yeniden açın');
  if (!String(to).trim()) throw new Error('Alıcı (Kime) gerekli');
  // Alıntı eklenmeyecekse yanıtın içindeki görsel ekleri de çıkar
  if (!includeQuote) for (const f of c.inline) await removeAttachment(id, f).catch(() => {});
  const quote = includeQuote && c.quote ? c.quote : '';
  const message = c.isHtml
    ? `<div>${linkify(escHtml(text)).replace(/\r?\n/g, '<br>')}</div>${quote ? '<br>' + quote : ''}`
    : `${text}${quote ? '\n\n' + quote : ''}`;
  const body = new URLSearchParams({ _token: c.token, _task: 'mail', _action: 'send', _id: id, _attachments: '',
    _from: from || '', _to: to, _cc: cc, _bcc: bcc, _replyto: '', _followupto: '', _subject: subject,
    _draft_saveid: /^\d+$/.test(String(draftUid ?? '')) ? String(draftUid) : '', _draft: '', _is_html: c.isHtml ? '1' : '0', _framed: '1', _message: message,
    _priority: '0', _store_target: c.storeTarget }).toString();
  const r = await getFile(SITE, `/roundcube/?_task=mail&_unlock=loading${Date.now()}&_framed=1`, { method: 'POST', headers: { 'Content-Type': FORM }, body });
  const res = r.body.toString('utf8');
  if (!/sent_successfully/.test(res)) {
    if (errorIn(res)) throw new Error(errorIn(res));
    // Yanıt tanınmadı: neden anlaşılsın diye durum kodu ve sayfa başlığı yazılır (postanın içeriği yazılmaz)
    const baslik = plain((/<title>([^<]*)/i.exec(res) ?? [])[1] ?? '').slice(0, 80);
    console.error(`posta gönderimi: tanınmayan yanıt ${r.status}, ${res.length} karakter, "${baslik}"`);
    throw Object.assign(new Error(r.status >= 400 ? `Webmail postayı kabul etmedi (${r.status}${baslik ? ', ' + baslik : ''})` : 'Webmail gönderimi onaylamadı'), { belirsiz: true });
  }
  composes.delete(id);
  return { ok: true };
}

// Uygulamanın gönderdiği bildirim e-postalarının Gönderilmiş klasöründeki kopyası gönderimden hemen sonra Çöp'e taşınır
// (zaten kullanıcıya gelen bir bildirimin kopyası; klasörü doldurmasın).
export async function dropSentNotif() {
  if (!folders.length) await freshToken();
  const sent = sentFolder();
  if (!sent) return 0;
  const due = (await inbox(sent, 1)).messages.filter(isNotif).map(m => m.uid);
  if (due.length) await move(due, sent, TRASH);
  return due.length;
}

// ---------- Taslaklar ----------
// Yarım kalan e-posta Roundcube'un Taslaklar klasörüne kaydedilir (Roundcube'un kendi taslak kaydı: _draft=1). Aynı yazma oturumunda
// yeniden kaydedilince önceki sürümün yerini alır (_draft_saveid). Gönderilince taslak kendiliğinden silinir (send'de _draft_saveid).
export async function saveDraft({ id, from, to = '', cc = '', bcc = '', subject = '', text = '', includeQuote = true, draftUid = null } = {}) {
  const c = composes.get(id);
  if (!c) throw new Error('Yazma oturumu bulunamadı; postayı yeniden açın');
  const quote = includeQuote && c.quote ? c.quote : '';
  const message = c.isHtml ? `<div>${escHtml(text).replace(/\r?\n/g, '<br>')}</div>${quote ? '<br>' + quote : ''}` : `${text}${quote ? '\n\n' + quote : ''}`;
  const body = new URLSearchParams({ _token: c.token, _task: 'mail', _action: 'send', _id: id, _attachments: '',
    _from: from || '', _to: to, _cc: cc, _bcc: bcc, _replyto: '', _followupto: '', _subject: subject,
    _draft_saveid: /^\d+$/.test(String(draftUid ?? '')) ? String(draftUid) : '', _draft: '1',
    _is_html: c.isHtml ? '1' : '0', _framed: '1', _message: message, _priority: '0', _store_target: c.storeTarget }).toString();
  const res = await getPage(SITE, `/roundcube/?_task=mail&_unlock=loading${Date.now()}&_framed=1`, { method: 'POST', headers: { 'Content-Type': FORM }, body });
  if (errorIn(res)) throw new Error(errorIn(res));
  let uid = (String(res).match(/set_draft_id\(\s*["'](\d+)["']/) || [])[1] ?? null;
  if (!uid) {                                   // numara yanıtta yoksa Taslaklar'ın en yenisi aynı konuluysa o
    const last = await latestDraft().catch(() => null);
    if (last && (last.subject || '') === (subject || '')) uid = last.uid;
  }
  return { ok: true, uid, mbox: draftsFolder() };
}

// Taslaklar klasörünün en yeni (eşitleme taslağı dışında) e-postası; yoksa null.
export async function latestDraft() {
  if (!folders.length) await freshToken();
  const mb = draftsFolder();
  if (!mb) return null;
  const j = await remote(`_task=mail&_action=list&_mbox=${encodeURIComponent(mb)}&_page=1&_sort=date_DESC`);
  const m = rows(j.exec || '', mb).filter(x => !isSync(x))[0];
  return m ? { uid: m.uid, subject: m.subject, mbox: mb } : null;
}

// ---------- Gönderim kuyruğu (gönderimi geri alma) ----------
// Kullanıcının yazdığı e-posta hemen gitmez: Webmail ayarındaki süre (varsayılan 15 sn, en çok 15 dk; 0 = hemen) kadar
// "Gönderilecekler"de bekler, bu sürede geri alınabilir ya da hemen gönderilebilir. Kuyruk şifreli dosyada durur
// (uygulama yeniden açılsa da gider; telefonda arka plan kontrolü de süresi geçenleri gönderir). Göndermeden önce öğe
// dosyadan çıkarılır (iki süreç aynı e-postayı göndermesin). Uygulamanın kendi e-postaları (bildirim, geri bildirim) kuyruğa girmez.
export const DELAY_CHOICES = [0, 15, 30, 60, 120, 300, 600, 900];   // saniye
const QUEUE_FILE = '.cache/webmail-kuyruk.json';
let queue = [];
let qTimer = null;
const loadQueue = async () => { queue = (await vault.read(QUEUE_FILE).catch(() => null)) ?? []; return queue; };
const saveQueue = () => vault.write(QUEUE_FILE, queue).catch(e => console.error('kuyruk yazılamadı:', e.message));
const qView = x => ({ qid: x.qid, at: x.at, to: x.mail.to, subject: x.mail.subject, error: x.error ?? null });

export async function queueSend(b) {
  const c = composes.get(b.id);
  if (!c) throw new Error('Yazma oturumu bulunamadı; postayı yeniden açın');
  if (!String(b.to ?? '').trim()) throw new Error('Alıcı (Kime) gerekli');
  const delay = DELAY_CHOICES.includes(auto.sendDelay) ? auto.sendDelay : 15;
  const mail = { id: b.id, draftUid: b.draftUid ?? null, from: b.from ?? '', to: String(b.to), cc: b.cc ?? '', bcc: b.bcc ?? '', subject: b.subject ?? '', text: b.text ?? '', includeQuote: b.includeQuote !== false };
  if (!delay) { await send(mail); return { ok: true, sent: true }; }
  await loadQueue();
  const item = { qid: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), at: Date.now() + delay * 1000, created: Date.now(),
    mail, compose: c, view: b.view ?? null, files: Array.isArray(b.files) ? b.files : [] };
  queue.push(item);
  await saveQueue();
  scheduleQueue();
  return { ok: true, queued: true, qid: item.qid, at: item.at, delay, now: Date.now() };
}
// now: sunucunun saati (arayüz kalan süreyi buna göre hesaplar)
export async function queueList() { await loadQueue(); return { items: queue.map(qView), delay: auto.sendDelay ?? 15, now: Date.now() }; }

// Öğeyi kuyruktan alır (dosyadan da çıkarır); yoksa null (başka süreç göndermiş ya da geri alınmış).
async function claim(qid) {
  await loadQueue();
  const item = queue.find(x => x.qid === qid);
  if (!item) return null;
  queue = queue.filter(x => x !== item);
  await saveQueue();
  return item;
}
async function deliverQueued(item) {
  composes.set(item.mail.id, item.compose);
  try {
    await send(item.mail);
    console.log('kuyruktaki e-posta gönderildi');
  } catch (e) {
    // Gönderilemedi: Gönderilecekler'de hatayla kalır, kullanıcı yeniden dener ya da geri alır (kendiliğinden yinelenmez)
    await loadQueue();
    queue.push({ ...item, error: e.message, at: Date.now() });
    await saveQueue();
    throw e;
  }
}
export async function unsend(qid) {
  const item = await claim(qid);
  if (!item) throw new Error('E-posta zaten gönderildi');
  composes.set(item.mail.id, item.compose);
  scheduleQueue();
  return { ok: true, view: item.view, values: { to: item.mail.to, cc: item.mail.cc, bcc: item.mail.bcc, subject: item.mail.subject, text: item.mail.text }, draftUid: item.mail.draftUid ?? null, files: item.files };
}
export async function sendNow(qid) {
  const item = await claim(qid);
  if (!item) throw new Error('E-posta zaten gönderildi');
  await deliverQueued({ ...item, error: undefined });
  scheduleQueue();
  return { ok: true };
}
// Süresi gelen (hatasız) öğeleri gönderir. Telefonun arka plan kontrolü de çağırır.
export async function flushQueue() {
  await loadQueue();
  for (const x of queue.filter(x => !x.error && x.at <= Date.now())) {
    const item = await claim(x.qid);
    if (item) await deliverQueued(item).catch(e => console.error('kuyruktaki e-posta gönderilemedi:', e.message));
  }
}
function scheduleQueue() {
  clearTimeout(qTimer);
  const next = queue.filter(x => !x.error).reduce((m, x) => Math.min(m, x.at), Infinity);
  if (next === Infinity) return;
  qTimer = setTimeout(() => flushQueue().finally(scheduleQueue), Math.max(200, next - Date.now()));
}

// ---------- Eşitleme taslağı ----------
// Uygulamanın kendi sunucusu yok: bilgisayar ve telefon arasında paylaşılması gereken küçük bilgiler (bildirimlerin okundu
// bilgisi) kullanıcının kendi posta kutusunda, Taslaklar klasöründeki tek bir taslakta durur. Taslak kimseye gönderilmez;
// alıcısı yoktur. Uygulamanın Webmail ekranında gösterilmez. Metin düz yazı ve yalnızca ASCII'dir (kodlama sorunu çıkmasın).
export const SYNC_SUBJECT = '[ETÜ Ortam · Eşitleme] Okundu bilgisi (silmeyin)';
// 1.11.0'dan önceki ad "Ortam Sade" idi: eski konulu taslak da tanınır (yenisi yazılınca _draft_saveid ile yerini alır)
const isSync = m => m.subject === SYNC_SUBJECT || m.subject === '[Ortam Sade · Eşitleme] Okundu bilgisi (silmeyin)';
const draftsFolder = () => folders.find(f => /^(INBOX[./])?Drafts$/i.test(f.id) || /^Taslak/i.test(f.name))?.id ?? null;

// Taslakların ham metinleri (yeniden eskiye) ve en yenisinin numarası; taslak yoksa boş.
export async function syncRead() {
  if (!folders.length) await freshToken();
  const mb = draftsFolder();
  if (!mb) throw new Error('Taslaklar klasörü bulunamadı');
  const j = await remote(`_task=mail&_action=list&_mbox=${encodeURIComponent(mb)}&_page=1&_sort=date_DESC`);
  const found = rows(j.exec || '', mb).filter(isSync);
  const texts = [];
  for (const m of found.slice(0, 3)) texts.push(await getPage(SITE, `/roundcube/?_task=mail&_action=viewsource&_uid=${m.uid}&_mbox=${encodeURIComponent(mb)}`));
  return { uid: found[0]?.uid ?? null, texts };
}

// Taslağı yazar; replaceUid verilirse Roundcube eski taslağı yenisi kaydedilince kaldırır (_draft_saveid).
export async function syncWrite(text, replaceUid = null) {
  const c = await compose({ mode: 'new' });
  const s = composes.get(c.id);
  const body = new URLSearchParams({ _token: s.token, _task: 'mail', _action: 'send', _id: c.id, _attachments: '',
    _from: c.from.find(f => f.selected)?.id ?? c.from[0]?.id ?? '', _to: '', _cc: '', _bcc: '', _replyto: '', _followupto: '',
    _subject: SYNC_SUBJECT, _draft_saveid: replaceUid && /^\d+$/.test(replaceUid) ? replaceUid : '', _draft: '1', _is_html: '0',
    _framed: '1', _message: text, _priority: '0', _store_target: s.storeTarget }).toString();
  const res = await getPage(SITE, `/roundcube/?_task=mail&_unlock=loading${Date.now()}&_framed=1`, { method: 'POST', headers: { 'Content-Type': FORM }, body });
  composes.delete(c.id);
  if (errorIn(res)) throw new Error(errorIn(res));
  return { ok: true };
}

// Geri bildirim (Hakkında > Geri Bildirim): kullanıcının okul adresinden geliştiriciye gider, kopyası kullanıcının Gönderilmiş
// kutusunda kalır. Alıcı adresi arayüzde gösterilmez; kodda da düz metin olarak durmaz (tersine çevrilmiş, base64).
const FEEDBACK_TO = atob('bW9jLmxpYW1nQHgyMDIzbmlzdG9t').split('').reverse().join('');
let feedbackAt = 0;
export async function feedback({ text, info = '', brand = 'ETÜ Ortam' } = {}) {
  const body = String(text ?? '').replace(/\r\n/g, '\n').trim();
  if (body.length < 5) throw new Error('Mesaj çok kısa.');
  if (body.length > 5000) throw new Error('Mesaj en fazla 5000 karakter olabilir.');
  return gelistiriciye(`[${brand} · Geri bildirim] ${body.split('\n')[0]}`, body + (info ? `\n\n----\n${info}` : ''));
}
// Ders bilgisi (Ders Bilgisi > Bilgi gönder): metni server/ders-katki.mjs denetleyip hazırlar
// Öğrencinin adı gitmez: gönderen olarak kimlik numarası (adı From başlığına yazılır) değil düz e-posta adresi verilir. Webmail bunu
// kabul etmezse gönderilmez, adla yeniden denenmez.
export const dersBilgisi = ({ konu, metin, eposta = '', brand = 'ETÜ Ortam' }) => gelistiriciye(`[${brand} · Ders bilgisi] ${konu}`, metin, { eposta, ara: 5_000 });
const ADRES = /[^\s<>"'(),;]+@[^\s<>"'(),;]+/;
async function gelistiriciye(konu, text, { eposta = null, ara = 30_000 } = {}) {
  if (Date.now() - feedbackAt < ara) throw new Error('Az önce gönderildi; yeniden göndermek için biraz bekle.');
  const c = await compose({ mode: 'new' });
  const subject = `${konu.replace(/\s+/g, ' ').slice(0, 92).trim()} #${Date.now().toString(36).slice(-5)}`;      // no: Gönderilmiş'te aynı postayı tanımak için
  const kimlik = c.from.find(f => f.selected) ?? c.from[0], from = eposta === null ? kimlik?.id : (ADRES.exec(kimlik?.label ?? '') ?? ADRES.exec(eposta))?.[0];
  if (eposta !== null && !from) throw new Error('E-posta adresin bulunamadı, bilgi gönderilmedi.');
  try {
    await send({ id: c.id, from, to: FEEDBACK_TO, subject, text });
  } catch (e) {
    // Webmail bazen gönderdiği hâlde onay yanıtı vermez: Gönderilmiş'te duruyorsa gitmiştir (yeniden gönderilmesin)
    const gitti = e.belirsiz && await (async () => {
      if (!folders.length) await freshToken();
      return (await inbox(sentFolder() ?? 'Sent', 1)).messages.some(m => m.subject === subject);
    })().catch(() => false);
    if (!gitti) throw e;
  }
  feedbackAt = Date.now();
  return { ok: true };
}

// Ek yükleme: dosya yazma oturumuna eklenir. Dönen kimlikle kaldırılabilir.
export async function upload(id, name, data) {
  const c = composes.get(id);
  if (!c) throw new Error('Yazma oturumu bulunamadı; postayı yeniden açın');
  const fd = new FormData();
  fd.append('_attachments[]', new Blob([data]), name);
  const text = await getPage(SITE, `/roundcube/?_task=mail&_action=upload&_id=${encodeURIComponent(id)}&_uploadid=upload${Date.now()}&_from=compose&_remote=1`,
    { method: 'POST', headers: { 'X-Roundcube-Request': c.token, 'X-Requested-With': 'XMLHttpRequest' }, body: fd });
  const j = JSON.parse(text);
  const err = errorIn(j.exec || '');
  if (err) throw new Error(err);
  const file = ((j.exec || '').match(/add2attachment_list\("([^"]+)"/) || [])[1];
  if (!file) throw new Error('Ek yüklenemedi');
  return { id: file, name };
}

export async function removeAttachment(id, file) {
  const c = composes.get(id);
  if (!c) throw new Error('Yazma oturumu bulunamadı');
  if (!/^rcmfile\w+$/.test(file || '')) throw new Error('Geçersiz ek');
  const text = await getPage(SITE, '/roundcube/?_task=mail&_action=remove-attachment', { method: 'POST',
    headers: { 'Content-Type': FORM, 'X-Roundcube-Request': c.token, 'X-Requested-With': 'XMLHttpRequest' },
    body: new URLSearchParams({ _id: id, _file: file, _remote: '1' }).toString() });
  const err = errorIn(text);
  if (err) throw new Error(err);
  c.inline = c.inline.filter(x => x !== file);
  return { ok: true };
}

// Bir e-postanın eki (ham dosya). Ek açmak e-postanın okundu durumunu değiştirmez.
export async function attachment(uid, mbox = 'INBOX', part) {
  if (!/^\d+$/.test(uid || '') || !/^\d+(\.\d+)*$/.test(part || '')) throw new Error('Geçersiz ek');
  for (let attempt = 0; ; attempt++) {
    if (!token) await freshToken();
    const r = await getFile(SITE, `/roundcube/?_task=mail&_action=get&_mbox=${encodeURIComponent(mbox)}&_uid=${uid}&_part=${part}&_download=1&_token=${token}`);
    if (r.status === 200 && !/text\/html/i.test(r.type)) {
      const name = fileName(r.disposition, `ek-${part}`);
      return { body: r.body, name, type: /\.pdf$/i.test(name) ? 'application/pdf' : r.type.split(';')[0] || 'application/octet-stream' };
    }
    if (attempt > 0) throw new Error('Ek indirilemedi');
    token = null;                         // istek anahtarı eskimiş olabilir
  }
}

// ---------- Okunan e-postaları otomatik silme ----------
// Ayar açıkken (varsayılan KAPALI) Gelen kutusundaki okunmuş e-postalar, okunduktan sonra seçilen sürede (12 saat, 24 saat, 3 gün, 1 hafta) Çöp kutusuna TAŞINIR
// Uygulamanın kendi bildirim e-postaları ([ETÜ Ortam · Bildirim] / [ETÜ Cep · Bildirim]) ayrı bir ayarla (varsayılan AÇIK, 12 saat)
// okunsun okunmasın Gelen kutusundan ve Gönderilmiş klasöründen Çöp'e taşınır. Süre, e-postanın listede ilk görüldüğü andan sayılır.
// (kalıcı silme yok; Çöp'ten geri alınabilir). Yıldızlı e-postalar ve kullanıcının "otomatik silme" kutucuğunu kaldırdığı
// e-postalar hiç taşınmaz. Okunma anı: uygulamada okunanlarda tam an; başka yerde (okulun Webmail'i, telefon) okunanlarda
// listede ilk kez okunmuş görüldüğü an — böylece ayar açıldığında eski e-postalar hemen değil, 12 saat sonra gider.
const AUTO_FILE = '.cache/webmail-auto.json';
export const AUTO_CHOICES = [6, 12, 24, 72];         // saat: 6 saat, 12 saat, 24 saat, 3 gün
const AUTO_EVERY = 60 * 60_000;                     // saatte bir kontrol
const NOTIF_SUBJECT = /^\[(ETÜ Ortam|ETÜ Cep(?:'te)?|Ortam Sade) · Bildirim\]/;   // Ortam Sade, ETÜ Cep: eski adlar
// Anında silinenler (varsayılan AÇIK; Piazza'nınkiler ayrı ayar, o da varsayılan AÇIK): gelir gelmez Çöp'e taşınır (kalıcı silinmez). Gelen kutusu her açıldığında ve uygulama
// açıkken 5 dakikada bir kontrol edilir. Yıldızlananlar ve "Otomatik silinmesin" denenler taşınmaz.
// Piazza'nın kendi e-postaları (yeni gönderi, günlük özet…): uygulama yeni gönderileri kendi bildirimiyle haber verir. Gönderen
// piazza.com adresi (ya da adresi gelmezse "… on Piazza" adı); şifre, doğrulama ve kayıt e-postaları silinmez.
const PZ_ACCOUNT = /password|şifre|verif|confirm|doğrula|reset|sign[- ]?up|activate|etkinleştir/i;
export const isPiazzaMail = m => (/@([\w-]+\.)*piazza\.com$/i.test(m.fromAddr || '') || /(^|\son\s)Piazza$/i.test(m.from || ''))
  && !PZ_ACCOUNT.test(m.subject || '');
const INSTANT = [
  { id: 'ydb-giris', test: m => /^New sign[- ]in to your Department of Foreign Languages account/i.test(m.subject || ''),
    label: 'Yabancı Diller Bölümü "New sign in to your … account" e-postaları' },
  { id: 'piazza', test: isPiazzaMail, label: 'Piazza\'nın kendi e-postaları (yeni gönderiler uygulamanın bildirimiyle gelir)' },
];
const INSTANT_EVERY = 5 * 60_000;
// Çöp kutusunu boşaltma (varsayılan AÇIK): Çöp'teki e-postalar 30 gün, uygulamanın bildirim e-postaları ve anında silinenler
// ("New sign in…") 3 gün sonra KALICI silinir. Süre, e-postanın Çöp'te ilk görüldüğü andan sayılır (Çöp saatte bir taranır);
// özellik ilk açıldığında Çöp'te zaten olanlar için de o andan başlar. Yıldızlı e-postalar silinmez.
const PURGE = { days: 30, fastDays: 3 };
// Piazza'nın e-postaları ayrı ayardır (1.12.0'dan beri varsayılan AÇIK);
// Yabancı Diller "New sign in" ve rezervasyon kopyaları "Anında sil" ayarına bağlıdır.
const instantOn = (r, s = auto) => (r.id === 'piazza' ? !!s.instant?.piazza : !!s.instant?.enabled);
const isInstant = (m, s = auto) => INSTANT.some(r => instantOn(r, s) && r.test(m));
const anyInstant = (s = auto) => !!(s.instant?.enabled || s.instant?.piazza);
const isInstantKind = m => INSTANT.some(r => r.test(m));          // Çöp'te kısa sürede silinecekler (ayardan bağımsız)
// Okulun rezervasyon sisteminin aynı e-postayı iki kez göndermesi: aynı gönderen, aynı konu ve aynı tarihteki ikinci kopya anında
// Çöp'e taşınır, ilki kalır. Yalnızca konusu "rezervasyon" geçen ve okulun adresinden gelen e-postalara uygulanır.
const isRezMail = m => /rezervasyon/i.test(m.subject || '') && /etu\.edu\.tr|rezervasyon|kütüphane|kutuphane/i.test(m.from || '');
const rezDuplicates = messages => {
  const seen = new Set(), dup = [];
  for (const m of [...messages].sort((a, b) => Number(a.uid) - Number(b.uid))) {     // eskisi (küçük uid) kalır
    if (!isRezMail(m) || m.flagged) continue;
    const k = `${m.from}|${m.subject}|${m.date}`;
    if (seen.has(k)) dup.push(m.uid); else seen.add(k);
  }
  return dup;
};
// Bildirim e-postaları varsayılan olarak 12 saat sonra silinir. notifVer: varsayılan 24 saatken kaydedilmiş ayar (kullanıcı
// süreyi kendisi değiştirmediyse) bir kez 12 saate çekilir; kullanıcının sonradan seçtiği süreye dokunulmaz.
const NOTIF_VER = 2;
// 1.12.0: Piazza e-postalarını anında silme varsayılan olarak açıldı; önceki varsayılanla (kapalı) kaydedilmiş ayar bir kez açılır
const PZ_VER = 2;
let auto = { enabled: false, afterHours: 12, notif: { enabled: true, afterHours: 12, readHours: 6 }, instant: { enabled: true, piazza: true, moved: 0 }, purge: { enabled: true, deleted: 0 }, sendDelay: 15, trashAt: {}, notifVer: NOTIF_VER, pzVer: PZ_VER, readAt: {}, seenAt: {}, exempt: {},
  lastRun: null, nextRun: null, lastMoved: 0, totalMoved: 0, lastError: null };
try {
  const f = JSON.parse(fs.readFileSync(AUTO_FILE, 'utf8'));
  if ((f.notifVer ?? 1) < NOTIF_VER && f.notif?.afterHours === 24) f.notif.afterHours = 12;
  // "1 hafta" seçeneği kaldırıldı (yerine 6 saat geldi): kayıtlı 1 hafta 3 güne çekilir
  if (f.afterHours === 168) f.afterHours = 72;
  if (f.notif?.afterHours === 168) f.notif.afterHours = 72;
  if ((f.pzVer ?? 1) < PZ_VER && f.instant) f.instant.piazza = true;
  auto = { ...auto, ...f, notif: { ...auto.notif, ...f.notif }, instant: { ...auto.instant, ...f.instant }, purge: { ...auto.purge, ...f.purge }, trashAt: f.trashAt ?? {}, seenAt: f.seenAt ?? {}, notifVer: NOTIF_VER, pzVer: PZ_VER };
} catch {}
const hoursOf = h => (AUTO_CHOICES.includes(h) ? h : 12) * 3600_000;
const isNotif = m => NOTIF_SUBJECT.test(m.subject || '');
// Gönderilen bildirim e-postalarının kopyası
const sentFolder = () => folders.find(f => /^(INBOX[./])?(Sent|Sent Items|Sent Messages)$/i.test(f.id) || /^(Gönderilmiş|Gönderilenler|Sent)/i.test(f.name))?.id ?? null;
const saveAuto = () => fs.promises.writeFile(AUTO_FILE, JSON.stringify(auto)).catch(() => {});
const akey = (mbox, uid) => `${mbox}:${uid}`;

function noteRead(uids, mbox, read) {
  if (mbox !== 'INBOX') return;
  for (const uid of uids) {
    if (read) auto.readAt[akey(mbox, uid)] ??= Date.now();
    else delete auto.readAt[akey(mbox, uid)];
  }
  saveAuto();
}

// Listede görülen durumla okunma anlarını eşitler (başka yerde okunan/okunmamış yapılanlar); bildirim e-postalarının ilk görüldüğü an.
function syncSeen(mbox, messages) {
  let changed = false;
  for (const m of messages) if (isNotif(m) && !auto.seenAt[akey(mbox, m.uid)]) { auto.seenAt[akey(mbox, m.uid)] = Date.now(); changed = true; }
  if (mbox !== 'INBOX') { if (changed) saveAuto(); return; }
  for (const m of messages) {
    const k = akey(mbox, m.uid);
    if (m.seen && !auto.readAt[k]) { auto.readAt[k] = Date.now(); changed = true; }
    if (!m.seen && auto.readAt[k]) { delete auto.readAt[k]; changed = true; }
  }
  if (changed) saveAuto();
}

// Saf seçim (test edilebilir): yıldızsız, muaf değil ve
//  - bildirim e-postası: ilk görülmesinin üstünden bildirim süresi geçmiş (okunmuş olması gerekmez), ya da
//  - Gelen kutusunda okunmuş: okunalı seçilen süre geçmiş.
export function selectDue(messages, s, now = Date.now(), mbox = 'INBOX') {
  return messages.filter(m => {
    const k = akey(mbox, m.uid);
    if (m.flagged || s.exempt[k]) return false;
    if (isInstant(m, s)) return true;
    // Bildirim e-postası: okunduysa okunduktan readHours (varsayılan 6 saat), okunmasa da gelişinden afterHours (12 saat) sonra
    if (isNotif(m) && s.notif?.enabled) return (m.seen && !!s.readAt?.[k] && now - s.readAt[k] >= hoursOf(s.notif.readHours ?? 6))
      || (!!s.seenAt?.[k] && now - s.seenAt[k] >= hoursOf(s.notif.afterHours));
    return mbox === 'INBOX' && s.enabled && m.seen && !!s.readAt[k] && now - s.readAt[k] >= hoursOf(s.afterHours);
  }).map(m => m.uid);
}

// Listeye eklenen bilgi: her okunmuş e-posta için kutucuk durumu ve ne zaman taşınacağı.
function autoView(mbox, messages) {
  syncSeen(mbox, messages);
  if (mbox !== 'INBOX' || !(auto.enabled || auto.notif.enabled)) return { enabled: false };
  const items = {};
  for (const m of messages) {
    const k = akey(mbox, m.uid), notif = isNotif(m) && auto.notif.enabled;
    if (notif) {
      const due = [auto.seenAt[k] && auto.seenAt[k] + hoursOf(auto.notif.afterHours), m.seen && auto.readAt[k] && auto.readAt[k] + hoursOf(auto.notif.readHours ?? 6)].filter(Boolean);
      items[m.uid] = { exempt: !!auto.exempt[k] || m.flagged, starred: m.flagged, notif: true, dueAt: due.length ? Math.min(...due) : null };
    }
    else if (auto.enabled && m.seen) items[m.uid] = { exempt: !!auto.exempt[k] || m.flagged, starred: m.flagged, dueAt: auto.readAt[k] ? auto.readAt[k] + hoursOf(auto.afterHours) : null };
  }
  return { enabled: auto.enabled, notif: auto.notif.enabled, afterHours: auto.afterHours, items };
}

// Bir klasörün tamamı (sayfa sayfa; en çok 10 sayfa).
async function allInbox(mbox = 'INBOX', pages = 10) {
  const out = [];
  for (let p = 1; p <= pages; p++) {
    const r = await inbox(mbox, p);
    out.push(...r.messages);
    if (r.messages.length < 100) break;
  }
  return out;
}

// Anında silinecekleri Çöp'e taşır; taşınamazsa (ör. bağlantı) listede kalırlar, sonraki kontrolde yeniden denenir.
async function dropInstant(messages) {
  const dups = auto.instant.enabled ? rezDuplicates(messages) : [];
  const due = [...new Set([...messages.filter(m => isInstant(m) && !m.flagged && !auto.exempt[akey('INBOX', m.uid)]).map(m => m.uid), ...dups])];
  if (!due.length) return messages;
  try {
    await move(due, 'INBOX', TRASH);
    auto.instant.moved += due.length;
    auto.totalMoved += due.length;
    saveAuto();
    return messages.filter(m => !due.includes(m.uid));
  } catch (e) {
    console.error('anında silinecek e-postalar taşınamadı:', e.message);
    return messages;
  }
}

// Saf seçim (test edilebilir): Çöp'te süresi dolanlar. trashAt: Çöp'te ilk görülme anı (uid -> ms).
export function selectPurge(messages, s, now = Date.now()) {
  if (!s.purge?.enabled) return [];
  return messages.filter(m => {
    const t = s.trashAt?.[m.uid];
    if (!t || m.flagged) return false;
    return now - t >= (isNotif(m) || isInstantKind(m) ? PURGE.fastDays : PURGE.days) * 86_400_000;
  }).map(m => m.uid);
}

// Çöp kutusu: ilk görülme anları güncellenir, süresi dolanlar kalıcı silinir (dryRun: yalnızca listelenir).
async function purgeTrash(dryRun) {
  if (!auto.purge.enabled) return [];
  const messages = await allInbox(TRASH, 30);
  const now = Date.now(), present = new Set(messages.map(m => m.uid));
  for (const m of messages) auto.trashAt[m.uid] ??= now;
  for (const k of Object.keys(auto.trashAt)) if (!present.has(k)) delete auto.trashAt[k];
  const due = selectPurge(messages, auto, now);
  if (!dryRun) {
    for (let i = 0; i < due.length; i += 200) await remove(due.slice(i, i + 200), TRASH);
    for (const uid of due) delete auto.trashAt[uid];
    auto.purge.deleted += due.length;
  }
  return due.map(uid => { const m = messages.find(x => x.uid === uid); return { uid, mbox: TRASH, subject: m.subject, from: m.from, purge: true }; });
}

// dryRun: hiçbir şey taşımadan hangi e-postaların taşınacağını (ve Çöp'ten kalıcı silineceğini) söyler.
export async function runAuto({ dryRun = false } = {}) {
  const on = auto.enabled || auto.notif.enabled || anyInstant() || auto.purge.enabled;
  if (!folders.length) await freshToken();
  const boxes = ['INBOX', ...(auto.notif.enabled && sentFolder() ? [sentFolder()] : [])];
  const info = [];
  let checked = 0;
  for (const mbox of boxes) {
    const messages = await allInbox(mbox);
    checked += messages.length;
    const due = selectDue(messages, auto, Date.now(), mbox);
    info.push(...due.map(uid => { const m = messages.find(x => x.uid === uid); return { uid, mbox, subject: m.subject, from: m.from, notif: isNotif(m) }; }));
    if (dryRun || !on || !due.length) continue;
    await move(due, mbox, TRASH);
    for (const uid of due) { const k = akey(mbox, uid); delete auto.readAt[k]; delete auto.exempt[k]; delete auto.seenAt[k]; }
  }
  for (const [k, t] of Object.entries(auto.seenAt)) if (Date.now() - t > 60 * 86_400_000) delete auto.seenAt[k];
  info.push(...await purgeTrash(dryRun || !on));
  if (dryRun || !on) { await saveAuto(); return { dryRun: true, enabled: on, wouldMove: info, checked }; }
  auto.lastRun = Date.now();
  auto.lastMoved = info.length;
  auto.totalMoved += info.length;
  await saveAuto();
  return { dryRun: false, moved: info, checked };
}

// UZAKYDB girişinden sonra: "New sign in" e-postası birkaç saniye ile birkaç dakika içinde gelir. Gelen kutusunun ilk sayfası
// 20 sn, 1, 3 ve 8 dakika sonra kontrol edilir (listeleme taşımayı kendisi yapar). Yeni giriş eski sırayı iptal edip baştan başlar.
const SWEEP_AT = [20_000, 60_000, 3 * 60_000, 8 * 60_000];
let sweepTimers = [];
export function sweepInstantSoon() {
  sweepTimers.forEach(clearTimeout);
  sweepTimers = SWEEP_AT.map(ms => setTimeout(() => { if (anyInstant()) inbox('INBOX', 1).catch(() => {}); }, ms));
}

let autoTimer = null, instantTimer = null;
export function startAuto() {
  loadQueue().then(() => flushQueue()).then(scheduleQueue).catch(() => {});   // kapalıyken süresi geçenler hemen gider
  autoTimer?.stop();
  instantTimer?.stop();
  // Anında silinecekler: Gelen kutusunun ilk sayfası 5 dakikada bir (listeleme taşımayı kendisi yapar)
  instantTimer = repeat(() => { if (anyInstant()) return inbox('INBOX', 1).catch(() => {}); }, INSTANT_EVERY);
  const tick = async () => {
    auto.nextRun = Date.now() + AUTO_EVERY;
    if (!auto.enabled && !auto.notif.enabled && !auto.purge.enabled) return saveAuto();
    try { await runAuto(); auto.lastError = null; } catch (e) { auto.lastError = hataMetni(e); await saveAuto(); }
  };
  autoTimer = repeat(tick, AUTO_EVERY, { first: 2 * 60_000 });   // açılıştan 2 dk sonra, sonra yaklaşık saatte bir
  auto.nextRun = Date.now() + 2 * 60_000;
}

export function autoStatus() {
  return { enabled: auto.enabled, afterHours: auto.afterHours, choices: AUTO_CHOICES, notif: auto.notif, lastRun: auto.lastRun,
    instant: { enabled: auto.instant.enabled, piazza: !!auto.instant.piazza, moved: auto.instant.moved,
      rules: [...INSTANT.filter(r => r.id !== 'piazza').map(r => r.label), 'okulun aynı rezervasyon e-postasının ikinci kopyası'],
      piazzaLabel: INSTANT.find(r => r.id === 'piazza').label },
    purge: { enabled: auto.purge.enabled, deleted: auto.purge.deleted, days: PURGE.days, fastDays: PURGE.fastDays },
    sendDelay: auto.sendDelay ?? 15, delayChoices: DELAY_CHOICES,
    nextRun: auto.enabled || auto.notif.enabled ? auto.nextRun : null,
    lastMoved: auto.lastMoved, totalMoved: auto.totalMoved, lastError: auto.lastError, tracked: Object.keys(auto.readAt).length };
}
export async function setAuto({ enabled, afterHours, notifEnabled, notifHours, notifReadHours, instant, instantPiazza, purge, sendDelay }) {
  if (DELAY_CHOICES.includes(sendDelay)) auto.sendDelay = sendDelay;
  if (typeof enabled === 'boolean') auto.enabled = enabled;
  if (typeof purge === 'boolean') auto.purge.enabled = purge;
  if (typeof instant === 'boolean') auto.instant.enabled = instant;
  if (typeof instantPiazza === 'boolean') auto.instant.piazza = instantPiazza;
  if (AUTO_CHOICES.includes(afterHours)) auto.afterHours = afterHours;
  if (typeof notifEnabled === 'boolean') auto.notif.enabled = notifEnabled;
  if (AUTO_CHOICES.includes(notifHours)) auto.notif.afterHours = notifHours;
  if (AUTO_CHOICES.includes(notifReadHours)) auto.notif.readHours = notifReadHours;
  await saveAuto();
  return autoStatus();
}
export async function setExempt(uid, exempt) {
  if (!/^\d+$/.test(String(uid || ''))) throw new Error('Geçersiz e-posta numarası');
  if (exempt) auto.exempt[akey('INBOX', uid)] = true; else delete auto.exempt[akey('INBOX', uid)];
  await saveAuto();
  return { ok: true };
}
