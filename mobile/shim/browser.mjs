// server/browser.mjs'in Android karşılığı: görünür giriş penceresi uygulama içi WebView'dir (LoginActivity).
// Doğrulama sorusu çıkarsa kullanıcı yanıtlar; atlatılmaz, çözülmez. Arka plan kontrolünde pencere açılmaz.
import { doldur } from '../../server/doldur.mjs';

const N = () => globalThis.Native;

export const CHANNEL = '';
// WebView'deki oturum çerezleri (önceki bir pencereyle giriş) kullanılabiliyorsa alınır; geçerliliğini session.mjs dener.
export async function seedCookies(s) {
  const list = JSON.parse(N().webCookies(s.base));
  return list.length ? list : null;
}
const atla = s => s.skip?.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') ?? null;
// Giriş sayfası görünmeden yüklenir; pencere açılınca hazır sayfa gösterilir (LoginBroker.prepare)
export async function prepare(s) {
  if (!globalThis.__ARKA_PLAN) N().prepareLogin(JSON.stringify({ url: s.base + (s.form ?? s.home), base: s.base, atla: atla(s) }));
}
export async function visibleLogin(s, fill = null) {
  if (globalThis.__ARKA_PLAN) throw new Error('Arka planda giriş penceresi açılmaz');
  const r = await globalThis.__call(id => N().openLogin(id, JSON.stringify({ url: s.base + (s.form ?? s.home), base: s.base, name: s.name,
    passwordField: s.passwordField, loginRedirect: s.loginRedirect?.source ?? null, userField: s.userField ?? null, submit: s.submit ?? null, captchaField: s.captchaField ?? null, fill, betik: doldur.toString(), atla: atla(s) })));
  return { cookies: r.cookies, typed: r.typed ?? null };
}
// Sayfa uygulama içi pencerede açılır, kullanıcı "Kapat"a basana kadar kalır (masaüstündeki openPage'in karşılığı).
export async function openPage(s, url, { fill = null, cookies = [] } = {}) {
  if (globalThis.__ARKA_PLAN) throw new Error('Arka planda pencere açılmaz');
  const r = await globalThis.__call(id => N().openLogin(id, JSON.stringify({ url, base: s.base, name: s.name, stay: true, cookies,
    passwordField: s.passwordField, userField: s.userField ?? null, submit: s.submit ?? null, captchaField: s.captchaField ?? null, fill, betik: doldur.toString() })));
  return r.cookies?.length ? r.cookies : null;
}
export const clearCookies = async host => N().clearWebCookies(host);
