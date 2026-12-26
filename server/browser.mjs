// Masaüstü tarayıcısı (Chrome ya da Edge): görünür giriş penceresi ve kayıtlı profilden sessiz oturum alma.
// Android'de bunun yerini mobile/shim/browser.mjs alır (uygulama içi WebView).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import tls from 'node:tls';
import path from 'node:path';
import { doldur } from './doldur.mjs';
import { guardedFetch } from './istemci.mjs';

// Giriş penceresi ve PDF için tarayıcı: Chrome yoksa Windows'ta her zaman bulunan Edge kullanılır.
const CHROME = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean)
  .map(d => path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'));
export const CHANNEL = process.platform !== 'win32' || CHROME.some(f => fs.existsSync(f)) ? 'chrome' : 'msedge';

// uzak.etu.edu.tr sertifika zincirini eksik gönderiyor (ara sertifika yok). Tarayıcılar eksiği kendileri tamamlar,
// Node tamamlamaz; Windows'un sertifika deposu da (ara sertifika orada) güvenilenlere eklenir (= node --use-system-ca).
try { tls.setDefaultCACertificates([...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])]); } catch {}

const PROFILE = '.profile';               // giriş bilgileri bu Chrome profilinde kalır
const CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';
const LOGIN_TIMEOUT = 10 * 60_000;

// Aynı profil aynı anda tek Chrome'da açılabilir; açma/kapama işlemleri sırayla yapılır.
let visible = null;                       // { ctx, users } — açık giriş penceresi
let lock = Promise.resolve();
const exclusive = fn => { const p = lock.then(fn, fn); lock = p.catch(() => {}); return p; };

async function cdpAvailable() {
  try { return (await fetch(CDP + '/json/version', { signal: AbortSignal.timeout(500) })).ok; } catch { return false; }
}

// Giriş bitti mi: şifre alanı kalmadı ya da giriş formu yok ve adres giriş sayfasının adresi değil (Ortam'ın giriş sonrası
// sayfasında başka bir şifre alanı olabiliyor)
async function pageLoggedIn(page, s) {
  try {
    const u = new URL(page.url());
    if (u.origin !== s.base) return false;
    const [ready, pass, user] = await page.evaluate(([p, f]) => [document.readyState !== 'loading' && !!document.body, !!document.querySelector(p), !!(f && document.querySelector(f))], [s.passwordField, s.userField ?? null]);
    return ready && (!pass || (!!s.userField && !user && !s.loginRedirect.test(u.pathname + u.search)));
  } catch { return false; }       // sayfa o an yönleniyorsa
}

// Görünmez kontrol: açık giriş penceresi varsa onu, yoksa profilli görünmez Chrome'u kullanır.
async function withHiddenBrowser(fn) {
  if (visible) return fn(visible.ctx);
  return exclusive(async () => {
    if (visible) return fn(visible.ctx);
    if (await cdpAvailable()) {
      const b = await chromium.connectOverCDP(CDP, { timeout: 5000 });
      try { return await fn(b.contexts()[0]); } finally { await b.close().catch(() => {}); }
    }
    const ctx = await chromium.launchPersistentContext(PROFILE, { channel: CHANNEL, headless: true });
    try { return await fn(ctx); } finally { await ctx.close().catch(() => {}); }
  });
}

function acquireVisible() {
  return exclusive(async () => {
    if (!visible) {
      const ctx = await chromium.launchPersistentContext(PROFILE, { channel: CHANNEL, headless: false, viewport: null, args: ['--window-size=620,880'] });
      visible = { ctx, users: 0 };
      ctx.on('close', () => { if (visible?.ctx === ctx) visible = null; });
    }
    visible.users++;
    return visible.ctx;
  });
}

function releaseVisible(ctx) {
  if (visible?.ctx !== ctx || --visible.users > 0) return;
  visible = null;
  return exclusive(() => ctx.close().catch(() => {}));
}

// Kayıtlı profilde oturum açıksa sitenin çerezleri, değilse null.
export function seedCookies(s) {
  return withHiddenBrowser(async ctx => {
    const page = await ctx.newPage();
    try {
      await page.goto(s.base + s.home, { waitUntil: 'commit', timeout: 30_000 });
      if (s.loginRedirect?.test(page.url())) return null;                      // girişe yönlendirdi: sayfanın inmesi beklenmez
      await page.waitForLoadState('domcontentloaded', { timeout: 30_000 });
      return (await pageLoggedIn(page, s)) ? await ctx.cookies(s.base) : null;
    } finally {
      await page.close().catch(() => {});
    }
  });
}

// Giriş formundan önce inmesi gereken stil dosyaları önceden bellekte tutulur (açılışta bir kez; yarım saat sonra bırakılır:
// o zamana kadar pencerenin kendi önbelleğindedirler). Adres değişmişse kullanılmaz, sayfa kendisi indirir.
const hazir = new Map();                  // adres -> Promise<Buffer | null>
export function prepare(s) {
  for (const p of s.stil ?? []) {
    const url = s.base + p;
    if (hazir.has(url)) continue;
    hazir.set(url, guardedFetch(url).then(async r => (r.ok && /css/.test(r.headers.get('content-type') || '') ? Buffer.from(await r.arrayBuffer()) : null)).catch(() => null)
      .then(b => { setTimeout(() => hazir.delete(url), b ? 30 * 60_000 : 60_000).unref?.(); return b; }));
  }
  return Promise.all((s.stil ?? []).map(p => hazir.get(s.base + p)));
}
// Pencerede gereksiz dosyalar boş döner, hazır olanlar bellekten verilir. page.route kullanılmaz: tarayıcının önbelleğini kapatıyor
// (reCAPTCHA ve stil dosyaları her girişte yeniden iniyordu).
async function hafiflet(page, s) {
  if (!s.skip) return;
  const cdp = await page.context().newCDPSession(page);
  cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
    const css = hazir.has(request.url) ? await hazir.get(request.url) : null;
    if (css || s.skip.some(x => request.url.includes(x))) await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 200, body: css?.toString('base64') ?? '',
      responseHeaders: [{ name: 'Content-Type', value: css || /css/.test(request.url) ? 'text/css' : 'text/javascript' }] }).catch(() => {});
    else await cdp.send('Fetch.continueRequest', { requestId }).catch(() => {});
  });
  await cdp.send('Fetch.enable', { patterns: [...s.skip.map(x => ({ urlPattern: `*${x}*` })), ...(s.stil ?? []).map(p => ({ urlPattern: s.base + p + '*' }))] });
}

// Kayıtlı bilgiler (fill) varsa giriş formuna, alanlar sayfada belirir belirmez yazılır ve düğmeye bir kez basılır (doldur.mjs).
// Ortam'ın görünmez reCAPTCHA'sı gerçek tarayıcıda kendi kontrolünü yapar; soru gösterirse kullanıcı pencerede yanıtlar (atlatılmaz,
// çözülmez). Doğrulama kodu kutusu olan sayfalarda (UBS) kodu kullanıcı yazar. dolum.adim() pencere açıkken sık sık çağrılır.
function dolum(page, s, fill) {
  let bas = true;
  return {
    async adim() {
      if (!fill || !s.userField) return 'yok';
      const r = await page.evaluate(doldur, { base: s.base, u: s.userField, p: s.passwordField, s: s.submit ?? null, c: s.captchaField ?? null,
        user: fill.user, password: fill.password, press: bas }).catch(() => 'yok');        // sayfa değişirken evaluate düşebilir
      if (r === 'basildi') bas = false;
      return r;
    },
  };
}

// Sitenin giriş sayfasını görünür pencerede açar (fill varsa bilgileri doldurur); gerisini kullanıcı tamamlar.
// Sayfada şifre alanı kalmayınca (iki kontrol üst üste) çerezleri döndürür ve sekmeyi kapatır. Kullanıcının forma yazdığı
// e-posta ve şifre de döner (typed): uygulama bunlarla diğer sitelere de girebilsin diye; hiçbir yere yazılmaz.
export async function visibleLogin(s, fill = null) {
  const ctx = await acquireVisible();
  const page = await ctx.newPage();
  try {
    prepare(s);
    await hafiflet(page, s).catch(() => {});
    await page.goto(s.base + (s.form ?? s.home), { waitUntil: 'commit' });
    await page.bringToFront();
    const until = Date.now() + LOGIN_TIMEOUT, d = dolum(page, s, fill);
    let streak = 0, typed = null;
    for (let i = 0; streak < 2; i++) {
      if (page.isClosed()) throw new Error('Giriş penceresi kapatıldı');
      if (Date.now() > until) throw new Error('Giriş için süre doldu');
      await d.adim();
      if (i % 7) { await new Promise(r => setTimeout(r, 150)); continue; }        // giriş bitti mi: saniyede bir
      streak = (await pageLoggedIn(page, s)) ? streak + 1 : 0;
      if (!streak && s.userField) {
        const v = await page.evaluate(([u, p]) => ({ user: document.querySelector(u)?.value, password: document.querySelector(p)?.value }), [s.userField, s.passwordField]).catch(() => null);
        if (v?.user && v?.password) typed = v;
      }
      await new Promise(r => setTimeout(r, 150));
    }
    return { cookies: await ctx.cookies(s.base), typed };
  } finally {
    await page.close().catch(() => {});
    await releaseVisible(ctx);
  }
}

// Sitenin bir sayfası görünür pencerede açılır ve kullanıcı sekmeyi ya da pencereyi kapatana kadar açık kalır (ör. Ortam'daki
// anket). Uygulamanın oturum çerezleri pencereye verilir. Oturum düşmüşse giriş formu kayıtlı bilgilerle doldurulur ve gönderilir
// (doğrulama sorusu çıkarsa kullanıcı yanıtlar). Pencerede yeniden girildiyse yeni çerezler döner, girilmediyse null.
export async function openPage(s, url, { fill = null, cookies = [] } = {}) {
  const ctx = await acquireVisible();
  try {
    if (cookies.length) await ctx.addCookies(cookies.map(c => ({ name: c.name, value: c.value, url: s.base }))).catch(() => {});
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'commit' }).catch(() => {});
    await page.bringToFront().catch(() => {});
    const until = Date.now() + 60 * 60_000;
    const d = dolum(page, s, fill);
    let filled = false;
    while (!page.isClosed() && Date.now() < until) {
      if ((await d.adim()) !== 'yok') filled = true;
      await new Promise(r => setTimeout(r, filled ? 1000 : 200));
    }
    const back = filled ? await ctx.cookies(s.base).catch(() => null) : null;
    await page.close().catch(() => {});
    return back;
  } finally {
    await releaseVisible(ctx);
  }
}

export const clearCookies = host => withHiddenBrowser(ctx => ctx.clearCookies({ domain: host }));
