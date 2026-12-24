// Moodle siteleri (uzak.etu.edu.tr, uzakydb.etu.edu.tr) için ortak maske. Listeler Moodle'ın kendi JSON servisinden
// (lib/ajax/service.php), ders içerikleri ve etkinlik sayfaları sadeleştirilmiş HTML'den gelir; her ekran tek istek atar.
import * as cheerio from 'cheerio';
import { SITES, getPage, getFile, fileName, ExternalRedirect } from './session.mjs';

export const decode = s => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').trim();
const txt = s => (s ?? '').replace(/\s+/g, ' ').trim();
const decodeURIComponentSafe = s => { try { return decodeURIComponent(s); } catch { return s; } };

const instances = {};
export const moodle = site => (instances[site] ??= create(site));

// Etkinlik simgesinden dosya türü: .../f/pdf-24 -> pdf
const fileKind = src => (/\/f\/([a-z]+)/.exec(src || '') || [])[1] || null;
// Uygulamanın içinde açılabilen sayfalar: etkinlikler, forum tartışmaları ve dersin not raporu (öğrencinin kendi notları)
const PAGE = /^(\/mod\/\w+\/(view\.php\?id=\d+|discuss\.php\?d=\d+)|\/grade\/report\/user\/index\.php\?id=\d+)$/;
const PLUGINFILE = /^\/pluginfile\.php\/[^?#]+$/;
const SEBCONF = /^\/mod\/quiz\/accessrule\/seb\/config\.php\?cmid=\d+$/;     // Safe Exam Browser yapılandırma dosyası (.seb)

function create(site) {
  const BASE = SITES[site].base;
  let sesskey = null;                     // Moodle oturum anahtarı; geçersiz olursa yeniden alınır

  async function freshSesskey() {
    const html = await getPage(site, '/user/preferences.php');
    sesskey = (html.match(/"sesskey":"([^"]+)"/) || [])[1];
    if (!sesskey) throw new Error('Moodle oturum anahtarı bulunamadı');
  }

  // Moodle'dan gelen içeriği (açıklama, bölüm özeti, etkinlik sayfası) güvenli ve sade HTML'e çevirir. Hiçbir içerik sessizce
  // atılmaz ve kısaltılmaz: tablo, liste, üstü çizili yazı ve bağlantı korunur, gömülü video/çerçeve bağlantı olur.
  function clean($, root) {
    const link = (href, label) => $('<a target="_blank" rel="noopener noreferrer"></a>').attr('href', href).html(label);
    const abs = v => { try { return new URL(v, BASE); } catch { return null; } };
    const web = u => !!u && /^https?:$/.test(u.protocol);
    root.find('.sr-only,.accesshide,.hidden,[hidden],.visually-hidden').remove();
    // Gömülü içerik: çerçeve, video, ses. Bağlantının içindeyse o bağlantı yeter.
    root.find('iframe,object,embed,video,audio').each((_, el) => {
      const e = $(el);
      if (e.parents('object,video,audio').length) return;                     // dıştaki öğeyle birlikte değişir
      const src = [e.attr('src'), e.attr('data'), ...e.find('source[src],embed[src]').map((_, x) => $(x).attr('src')).get()].find(Boolean);
      const u = src ? abs(src) : null;
      if (!web(u)) return void e.replaceWith(e.text().trim() ? $('<span></span>').text(txt(e.text())) : '');
      const name = txt(e.attr('title')) || (u.origin === BASE ? txt(decodeURIComponentSafe(u.pathname.split('/').pop())) : u.host);
      const p = $('<p></p>').append(link(u.href, $('<i></i>').text(`${/^(video|audio)$/.test(el.tagName) ? (el.tagName === 'video' ? 'Video' : 'Ses') : 'Gömülü içerik'}: ${name}`).html()));
      e.replaceWith(p);
    });
    // Formlar burada gönderilmez; arama/abonelik gibi araçlar çıkar, içinde yazı olan formun yazısı (ör. anket seçenekleri) kalır
    root.find('.simplesearchform,.urlselect,form[action*="/search"],form[action*="switchrole"],form[action*="subscribe"],.commentsarea,.comment-area,[class*=comment-ctrl]').remove();
    root.find('script,style,link,meta,noscript,template,input,select,button,textarea').remove();
    root.find('form').each((_, f) => { $(f).replaceWith($('<div></div>').html($(f).html() ?? '')); });
    root.find('tr').filter((_, tr) => !$(tr).find('tr').length && /___\w+___/.test($(tr).text())).remove();   // yorum şablonu kalıntısı
    // Biçim yalnızca style ile verilmişse anlamı etikete taşınır (iptal edilen madde üstü çizili kalmalı)
    root.find('[style]').each((_, el) => {
      const st = $(el).attr('style');
      if (/line-through/i.test(st)) $(el).html(`<s>${$(el).html()}</s>`);
      if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(st)) $(el).html(`<b>${$(el).html()}</b>`);
    });
    root.find('img').each((_, el) => {
      const src = $(el).attr('src') || '', u = abs(src), alt = txt($(el).attr('alt'));
      if (/^data:image\/(png|jpe?g|gif|webp);/i.test(src)) return;
      if (u?.origin === BASE && PLUGINFILE.test(u.pathname)) return void $(el).attr('src', `/api/file/moodle?site=${site}&path=${encodeURIComponent(u.pathname)}`);
      if (web(u) && u.origin !== BASE && !$(el).closest('a').length) return void $(el).replaceWith(link(u.href, $('<i></i>').text(alt || `Görsel: ${u.host}`).html()));
      $(el).replaceWith($('<span></span>').text(alt));                        // Moodle'ın kendi simgeleri: yalnızca adı
    });
    root.find('a').each((_, el) => {
      const a = $(el), u = a.attr('href') ? abs(a.attr('href')) : null, label = a.html() ?? '';
      if (a.attr('target') === '_blank' && a.attr('rel') === 'noopener noreferrer' && web(u) && u.origin !== BASE) return;
      if (u && u.origin === BASE && (PLUGINFILE.test(u.pathname) || SEBCONF.test(u.pathname + u.search)) && !/\.(mp4|m4v|mov|avi|wmv|webm|mkv)$/i.test(u.pathname))
        a.replaceWith($('<button class="att"></button>').attr('data-mfile', PLUGINFILE.test(u.pathname) ? u.pathname : u.pathname + u.search).attr('data-site', site).html(label));
      else if (u && /^sebs?:$/.test(u.protocol))     // "Safe Exam Browser'ı başlat": bilgisayardaki SEB uygulamasını açar
        a.replaceWith($('<a class="seb"></a>').attr('href', u.href).html(label));
      else if (u && u.origin === BASE && PAGE.test(u.pathname + u.search))
        a.replaceWith($('<a class="mlink" href="#"></a>').attr('data-mpage', u.pathname + u.search).attr('data-site', site).html(label));
      else if (web(u) || u?.protocol === 'mailto:') a.replaceWith(link(u.href, label));     // tanınmayan sayfa okulun sitesinde açılır
      else a.replaceWith(label);
    });
    const KEEP = /^(colspan|rowspan|start|src|alt|href|target|rel|data-mfile|data-mpage|data-site|class)$/;
    root.find('*').each((_, el) => {
      for (const a of Object.keys(el.attribs || {})) if (!KEEP.test(a) || (a === 'href' && el.tagName !== 'a') || (a === 'src' && el.tagName !== 'img') || (a === 'class' && !/^(att|mlink|seb)$/.test(el.attribs.class))) $(el).removeAttr(a);
    });
    for (let i = 0; i < 4; i++) root.find('div,span,p,li,ul,table,tr').filter((_, el) => !txt($(el).text()) && !$(el).find('img,button').length).remove();
    return (root.html() ?? '').trim();
  }
  // Seçilen öğelerin (iç içe olanların yalnızca dıştakinin) sadeleştirilmiş içeriği
  const cleanAll = ($, els) => els.filter((_, e) => !$(e).parents().filter((_, p) => els.is(p)).length)
    .map((_, e) => clean($, $(e).clone())).get().filter(h => h && (txt(cheerio.load(h, null, false).text()) || /<img/.test(h))).join('');

  // calls: [[metot, argümanlar], ...] -> her çağrının verisi (hatalıysa null)
  async function call(calls) {
    if (!sesskey) await freshSesskey();
    const body = JSON.stringify(calls.map(([methodname, args], index) => ({ index, methodname, args })));
    for (let attempt = 0; ; attempt++) {
      const text = await getPage(site, `/lib/ajax/service.php?sesskey=${sesskey}&info=${calls.map(c => c[0]).join(',')}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      const res = JSON.parse(text);
      const badKey = (res.errorcode ?? res[0]?.exception?.errorcode) === 'invalidsesskey';
      if (badKey && attempt === 0) { await freshSesskey(); continue; }
      if (!Array.isArray(res)) throw new Error(res.error || 'Moodle servisi hata verdi');
      return res.map(r => (r.error ? null : r.data));
    }
  }

  const COURSES = ['core_course_get_enrolled_courses_by_timeline_classification',
    { offset: 0, limit: 0, classification: 'all', sort: 'fullname', customfieldname: '', customfieldvalue: '' }];
  const mapCourse = x => ({ id: x.id, name: decode(x.fullname), short: decode(x.shortname), category: decode(x.coursecategory),
    url: x.viewurl, progress: x.hasprogress ? Math.round(x.progress) : null, end: x.enddate * 1000 });

  // Ana ekran: dersler ve yaklaşan etkinlikler tek istekte ("son erişilenler" alınmaz: içeriğin kendisiymiş gibi duruyordu).
  async function home() {
    const now = Math.floor(Date.now() / 1000);
    const [c, e] = await call([COURSES,
      ['core_calendar_get_action_events_by_timesort', { limitnum: 20, timesortfrom: now - 7 * 86400, limittononsuspendedevents: true }],
    ]);
    return {
      courses: (c?.courses ?? []).map(mapCourse),
      events: (e?.events ?? []).map(x => ({ name: decode(x.activityname || x.name), course: decode(x.course?.fullname), courseId: x.course?.id,
        time: x.timesort * 1000, url: x.action?.url || x.url, action: decode(x.action?.name), overdue: !!x.overdue, module: x.modulename })),
    };
  }

  // Dönemsel ek içerik: panodaki (/my/) standart olmayan bloklar (ör. "Safe Exam Browser indir", sınav duyurusu) ve
  // ön sayfadaki site duyuruları. Ders içerikleri ve etkinlikler zaten ders sayfalarında; bunlar ders dışında kalanlar.
  const STD_BLOCKS = new Set(['timeline', 'calendar_month', 'calendar_upcoming', 'recentlyaccesseditems', 'myoverview', 'starredcourses',
    'online_users', 'badges', 'private_files', 'navigation', 'settings', 'lp', 'recentlyaccessedcourses', 'course_list', 'search_forums',
    'news_items', 'activity_modules', 'site_main_menu', 'login', 'calendar']);
  async function extras() {
    const blocks = [];
    const read = async path => {
      const $ = cheerio.load(await getPage(site, path));
      $('script,style').remove();
      $('section.block[data-block], div.block[data-block]').each((_, b) => {
        const name = $(b).attr('data-block');
        if (STD_BLOCKS.has(name)) return;
        const body = $(b).find('.card-text, .content').first();
        const text = txt(body.text());
        if (!text) return;
        blocks.push({ title: txt($(b).find('h5, h3, .card-title').first().text()) || 'Duyuru', text,
          links: body.find('a[href]').map((_, a) => ({ text: txt($(a).text()) || $(a).attr('href'), url: $(a).attr('href') })).get() });
      });
      // Ön sayfadaki site duyuruları ve konu metni
      $('#site-news-forum .forumpost, #frontpage-news-forum .forumpost, .sitetopic .no-overflow').each((_, p) => {
        const text = txt($(p).find('.post-content-container, .content, .posting').first().text() || $(p).text());
        if (text) blocks.push({ title: txt($(p).find('h3, h4, .subject').first().text()) || 'Site duyurusu', text,
          links: $(p).find('a[href]').map((_, a) => ({ text: txt($(a).text()) || $(a).attr('href'), url: $(a).attr('href') })).get() });
      });
    };
    await read('/my/');
    await read('/?redirect=0');
    const seen = new Set();
    return { site, items: blocks.filter(b => !seen.has(b.text) && seen.add(b.text)), url: SITES[site].base };
  }

  // Yalnızca kayıtlı dersler (Derslerim birleştirmesi için).
  async function courses() {
    const [c] = await call([COURSES]);
    if (!c) throw new Error(`${SITES[site].name} ders listesi alınamadı`);
    return c.courses.map(mapCourse);
  }

  // Ders sayfası: haftalar/konular ve içindeki etkinlikler. Dosyanın türü etkinlik simgesinden okunur.
  async function course(id) {
    if (!/^\d+$/.test(String(id))) throw new Error('Geçersiz ders');
    const $ = cheerio.load(await getPage(site, `/course/view.php?id=${id}`));
    const sections = $('li.section').map((_, s) => {
      const items = $(s).find('li.activity').map((_, a) => {
        const type = (($(a).attr('class') || '').match(/modtype_(\w+)/) || [])[1];
        const cmid = Number(($(a).attr('id') || '').replace('module-', '')) || null;
        if (type === 'label') {
          const html = cleanAll($, $(a).find('.contentwithoutlink, .activity-altcontent, .no-overflow'));
          return html ? [{ type, cmid, html }] : [];
        }
        const link = $(a).find('a.aalink, .activityinstance a').first();
        const name = txt(link.find('.instancename').clone().children().remove().end().text()) || txt(link.text());
        // Açıklama, tarihler ve erişim koşulu; adı olmayan etkinlik (ör. içeriği sayfada açık duran klasör) içeriğiyle gösterilir
        const desc = cleanAll($, $(a).find('.contentafterlink, .activity-altcontent, .activity-description, [data-region=activity-dates], .availabilityinfo'));
        if (!name) {
          const html = cleanAll($, $(a).find('.contentwithoutlink')) || desc;
          return html ? [{ type: 'label', cmid, html }] : [];
        }
        return [{ type, cmid, name, kind: type === 'resource' ? fileKind($(a).find('img').first().attr('src')) : null,
          desc, url: link.attr('href') || '' }];
      }).get();
      const name = txt($(s).find('.sectionname').first().text()) || ($(s).attr('id') === 'section-0' || $(s).attr('data-sectionid') === '0' ? 'Genel' : '');
      const summary = cleanAll($, $(s).find('.summary').first());
      return items.length || summary ? [{ name, summary, items }] : [];
    }).get();
    return { id: Number(id), title: txt($('.page-header-headings h1, h1').first().text()), sections };
  }

  // Etkinlik sayfasının (duyuru forumu, ödev/not, sınav, sayfa…) ana bölümü, sadeleştirilmiş HTML olarak.
  // Bağlantılar: aynı sitedeki etkinlik sayfaları uygulamada açılır (data-mpage), dosyalar dosya düğmesi olur (data-mfile).
  async function page(path) {
    if (!PAGE.test(path || '')) throw new Error('İzin verilmeyen sayfa');
    // Yoklama etkinliği varsayılan olarak yalnızca bir ayı gösterir; view=5 tüm dönemi getirir
    const fetchPath = /^\/mod\/attendance\/view\.php\?id=\d+$/.test(path) ? `${path}&view=5` : path;
    const $ = cheerio.load(await getPage(site, fetchPath));
    const main = $('[role=main]').first().length ? $('[role=main]').first() : $('#region-main');
    const title = txt($('.page-header-headings h1, h1').first().text()) || txt($('title').text());
    // Sınava başlama, ödev yükleme, foruma yazma gibi işlemler okulun sitesinde yapılır: düğme adları ve sayfanın
    // adresi döner, arayüz "Uzak'ta aç" bağlantısıyla gösterir (formlar burada gönderilmez).
    const actions = [...new Set(main.find('form button[type=submit], form input[type=submit], form button:not([type])').map((_, b) =>
      txt($(b).text()) || txt($(b).attr('value'))).get().filter(t => t && t.length < 60))].slice(0, 4);
    clean($, main);
    return { title, html: main.html() || '', actions, source: BASE + path };
  }

  // Dosya: kaynak etkinliği (cm) ya da klasördeki dosyanın yolu (/pluginfile.php/…).
  async function file({ cm, path }) {
    let r;
    if (cm) {
      if (!/^\d+$/.test(cm)) throw new Error('Geçersiz dosya');
      r = await getFile(site, `/mod/resource/view.php?id=${cm}&redirect=1`);
    } else {
      if (!PLUGINFILE.test(path || '') && !SEBCONF.test(path || '')) throw new Error('Geçersiz dosya yolu');
      r = await getFile(site, path);
    }
    if (r.status !== 200 || /text\/html/i.test(r.type)) throw new Error('Dosya indirilemedi');
    const last = SEBCONF.test(path || '') ? 'sinav.seb' : (path || '').split('/').pop() || 'dosya';
    const name = fileName(r.disposition, (() => { try { return decodeURIComponent(last); } catch { return last; } })());
    return { body: r.body, name, type: /\.pdf$/i.test(name) ? 'application/pdf' : r.type.split(';')[0] };
  }

  // URL etkinliğinin gösterdiği dış adres.
  async function link(cm) {
    if (!/^\d+$/.test(cm || '')) throw new Error('Geçersiz bağlantı');
    try { await getPage(site, `/mod/url/view.php?id=${cm}&redirect=1`); }
    catch (e) { if (e instanceof ExternalRedirect) return { url: e.url }; throw e; }
    return { url: `${BASE}/mod/url/view.php?id=${cm}` };
  }

  return { call, home, extras, courses, course, page, file, link };
}
