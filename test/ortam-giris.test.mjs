// Ortam giriş penceresinin dolması: gerçek giriş sayfasının iskeleti (alanlar, reCAPTCHA'lı düğme) Chromium'da yavaş kaynaklarla açılır,
// pencerenin yaptığı gibi doldur() sık sık çağrılır. Okula istek gitmez. Tarayıcı bulunamazsa atlanır.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { doldur } from '../server/doldur.mjs';
import os from 'node:os';
import path from 'node:path';

process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), 'etu-test-')));       // session.mjs çalışma klasörüne yazar; gerçek kayıtlara dokunulmaz
const { SITES } = await import('../server/session.mjs');

const YOL = [process.env.CHROME_YOLU, '/opt/pw-browsers/chromium'].find(f => f && fs.existsSync(f));
const tarayici = await chromium.launch(YOL ? { executablePath: YOL, args: ['--no-sandbox'] } : { channel: 'chrome' }).catch(() => null);
const O = 'https://ortam.etu.edu.tr';
const BILGI = { base: O, u: '#login_form input[name="email"]', p: 'input[name="password"]', s: '#login_form button', c: null, user: 'ornek@etu.edu.tr', password: 'sifre-1' };
const bekle = ms => new Promise(r => setTimeout(r, ms));
const sayfaHtml = (uyari = '') => `<!DOCTYPE html><html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css?family=Poppins">
  <link rel="stylesheet" href="/assets//css/pages/login/login-1.css"><link rel="stylesheet" href="/assets//plugins/global/plugins.bundle.css"><link rel="stylesheet" href="/assets//css/style.bundle.css">
  <link rel="stylesheet" href="/assets//css/themes/layout/header/base/light.css"><script src="https://www.google.com/recaptcha/api.js" async defer></script>
  <script>function onSubmit(){document.getElementById('login_form').submit()}</script></head><body><img src="/yavas.png">${uyari}
  <form id="login_form" method="POST" action="/giris-yap"><input type="text" name="email" value=""><input type="password" name="password">
  <button class="btn g-recaptcha" data-callback="onSubmit">Giriş Yap</button></form><script src="/assets//plugins/global/plugins.bundle.js"></script><script src="/yavas.js"></script></body></html>`;
// reCAPTCHA'nın düğmeye bağlanması: hazır olunca istemci kaydı oluşur, basılınca belirteçle onSubmit çağrılır
const RECAPTCHA = `window.grecaptcha={};window.___grecaptcha_cfg={clients:{0:{}}};
  document.querySelector('.g-recaptcha').addEventListener('click',e=>{e.preventDefault();setTimeout(onSubmit,20)});`;

async function pencere({ kaynak = 0, captcha = 0, yanit }) {
  const page = await tarayici.newPage(), gonderim = [];
  await page.route('**/*', async r => {
    const q = r.request(), u = new URL(q.url());
    if (u.host === 'www.google.com') { await bekle(captcha); return r.fulfill({ contentType: 'text/javascript', body: RECAPTCHA }).catch(() => {}); }
    // Pencerenin yaptığı gibi: gereksizler boş, önceden alınan stil dosyaları bellekten; geri kalan her şey yavaş
    if (SITES.ortam.skip.some(x => u.href.includes(x)) || SITES.ortam.stil.includes(u.pathname)) return r.fulfill({ contentType: /css/.test(u.href) ? 'text/css' : 'text/javascript', body: '' });
    if (/yavas|assets|fonts/.test(u.href)) { await bekle(kaynak); return r.fulfill({ contentType: /js$/.test(u.pathname) ? 'text/javascript' : 'text/css', body: '' }).catch(() => {}); }
    if (q.method() === 'POST') { gonderim.push(new URLSearchParams(q.postData())); return r.fulfill({ contentType: 'text/html', body: yanit ?? '<p>Bilgilerim</p>' }); }
    return r.fulfill({ contentType: 'text/html', body: sayfaHtml() });
  });
  await page.goto(O + '/giris-yap', { waitUntil: 'commit' });
  const t0 = Date.now(); let bas = true, doldu = null; const durumlar = [];
  const adim = async () => {
    const d = await page.evaluate(doldur, { ...BILGI, press: bas }).catch(() => 'yok');
    if (d === 'basildi') bas = false;
    if (doldu === null && d !== 'yok') doldu = Date.now() - t0;
    durumlar.push(d); return d;
  };
  const sur = async (ms, dur = () => false) => { for (const son = Date.now() + ms; Date.now() < son && !dur();) { await adim(); await bekle(50); } };
  return { page, gonderim, adim, sur, durumlar, get doldu() { return doldu; } };
}

test('Ortam giriş penceresi', { skip: !tarayici && 'Chrome bulunamadı', concurrency: 6 }, async t => {
  const isler = [];
  for (let i = 0; i < 12; i++) isler.push(t.test(`sayfa ${i + 1}: alanlar sayfa inmeden dolar, form dolu ve bir kez gider`, async () => {
    const w = await pencere({ kaynak: 1500 + (i % 4) * 500, captcha: (i % 6) * 400 });
    await w.sur(12_000, () => w.gonderim.length);
    await w.sur(300);
    assert.ok(w.doldu < 700, `alanlar ${w.doldu} ms sonra doldu`);
    assert.equal(w.gonderim.length, 1);
    assert.equal(w.gonderim[0].get('email'), BILGI.user);
    assert.equal(w.gonderim[0].get('password'), BILGI.password);
    await w.page.close();
  }));
  isler.push(t.test('hata sayfası yeniden dolar ama düğmeye ikinci kez basılmaz', async () => {
    const w = await pencere({ yanit: sayfaHtml('<div>Hatalı E-posta adresi formatı</div>') });
    await w.sur(2500);
    assert.equal(w.gonderim.length, 1);
    assert.equal(await w.page.inputValue('[name=email]'), BILGI.user);
    assert.equal(await w.page.inputValue('[name=password]'), BILGI.password);
    assert.equal(w.durumlar.at(-1), 'dolu');
    await w.page.close();
  }));
  isler.push(t.test('kullanıcının sildiği ya da başka hesap yazdığı alana dokunulmaz', async () => {
    const w = await pencere({ captcha: 60_000 });
    await w.sur(600); await w.page.waitForFunction(() => document.readyState !== 'loading');
    await w.page.evaluate(() => { window.__etuDolum.bitti = 1; });
    await w.page.fill('[name=password]', '');
    await w.sur(300);
    assert.equal(await w.page.inputValue('[name=password]'), '');
    await w.page.fill('[name=email]', 'baska@etu.edu.tr');
    assert.equal(await w.adim(), 'baska');
    assert.equal(await w.page.inputValue('[name=email]'), 'baska@etu.edu.tr');
    assert.equal(w.gonderim.length, 0);
    await w.page.close();
  }));
  await Promise.all(isler);
  await tarayici.close();
});
