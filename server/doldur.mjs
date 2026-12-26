// Okulun giriş sayfasını kayıtlı bilgilerle dolduran betik. Sayfanın İÇİNDE çalışır (bilgisayarda page.evaluate, telefonda
// LoginActivity → evaluateJavascript; metni mobile/shim/browser.mjs gönderir), o yüzden dışarıdaki hiçbir ada dayanmaz.
// Pencere bu işlevi saniyede birkaç kez çağırır; her çağrı bir adım ilerler ve durumu döndürür (alan değerleri geri dönmez):
//   yok: form henüz gelmedi · baska: başka hesabın adı yazılı, dokunulmaz · dolu: alanlar dolu, düğme kullanıcıda
//   kod: doğrulama kodu istenir, kullanıcı yazar · bekliyor: reCAPTCHA düğmeye bağlanıyor · basildi: düğmeye şimdi basıldı
// Sayfanın bütünüyle inmesi beklenmez: alanlar sayfada belirir belirmez dolar (eskiden resimler ve sayaçlar da beklenince form yavaş
// bağlantıda 20 saniye boş duruyordu). Sayfa tamamen indikten sonra kullanıcının sildiği alan yeniden yazılmaz.
// Düğmeye yalnızca a.press ile ve sayfa başına bir kez basılır; reCAPTCHA hazır değilse basılmaz (form belirteçsiz giderdi).
export function doldur(a) {
  if (location.href.indexOf(a.base) !== 0) return 'yok';
  const q = s => (s ? document.querySelector(s) : null);
  const u = q(a.u), p = q(a.p), w = window.__etuDolum || (window.__etuDolum = { n: 0 });
  if (!u || !p) return 'yok';
  const yaz = (el, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (u.value && u.value.trim().toLowerCase() !== a.user.toLowerCase()) return 'baska';
  if (!w.bitti) {
    if (!u.value) yaz(u, a.user);
    if (!p.value) yaz(p, a.password);
    if (!w.gor) { w.gor = 1; p.scrollIntoView({ block: 'center' }); }        // telefonda form resmin altında kalıyor: dolan alanlar görünsün
    if (document.readyState === 'complete') w.bitti = 1;
  }
  if (!u.value || !p.value) return 'dolu';
  if (q(a.c)) return 'kod';
  const b = q(a.s);
  if (!a.press || !b || w.basildi || w.vazgec) return 'dolu';
  const hazir = !b.classList.contains('g-recaptcha') ? document.readyState !== 'loading'
    : !!(window.grecaptcha && window.___grecaptcha_cfg && Object.keys(window.___grecaptcha_cfg.clients || {}).length);
  if (hazir) { w.basildi = 1; b.click(); return 'basildi'; }
  if (++w.n > 250) { w.vazgec = 1; return 'dolu'; }
  return 'bekliyor';
}
