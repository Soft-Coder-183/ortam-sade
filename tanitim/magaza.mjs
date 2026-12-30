// Google Play mağaza görselleri (play/*.png): node tanitim/magaza.mjs
// Simge 512x512, tanıtım görseli 1024x500, telefon ekranları 1080x1920 (9:16; Play en fazla 2:1 en-boy oranı kabul eder).
// Sahte öğrenci verisi (veri.mjs); sunucu açılmaz, okula istek gitmez. Telefon metinleri mobile/metinler.mjs ile değişir.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { yanitla, yeniDurum, SIMDI } from './veri.mjs';
import { TELEFON } from '../mobile/metinler.mjs';
import * as program from '../server/program.mjs';

const ROOT = path.resolve('public');
const OUT = path.resolve('play');
fs.mkdirSync(OUT, { recursive: true });
const SAAT = `(() => { const fark = ${SIMDI} - Date.now(); const A = Date;
  class S extends A { constructor(...a) { if (a.length) super(...a); else super(A.now() + fark); } static now() { return A.now() + fark; } }
  window.Date = S; })();`;
// Kurulu Chrome yoksa (ör. bulut ortamı) CHROME_YOLU ile başka bir Chromium verilebilir
const b = await chromium.launch(process.env.CHROME_YOLU ? { executablePath: process.env.CHROME_YOLU } : { channel: 'chrome', args: ['--force-color-profile=srgb'] });

// Uygulama simgesindeki üç çubuk (res/drawable/simge_on.xml, 108 birimlik tuval)
const CUBUKLAR = `<path fill="#1F4E96" d="M36,34h9a3,3 0 0 1 3,3v34a3,3 0 0 1 -3,3h-9a3,3 0 0 1 -3,-3V37a3,3 0 0 1 3,-3z"/>
  <path fill="#B21F28" d="M53,34h9a3,3 0 0 1 3,3v34a3,3 0 0 1 -3,3h-9a3,3 0 0 1 -3,-3V37a3,3 0 0 1 3,-3z"/>
  <path fill="#F08921" d="M70,34h2a3,3 0 0 1 3,3v34a3,3 0 0 1 -3,3h-2a3,3 0 0 1 -3,-3V37a3,3 0 0 1 3,-3z"/>`;

async function html(w, h, govde, dosya) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.setContent(`<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}</style>${govde}`);
  await p.screenshot({ path: path.join(OUT, dosya) });
  await p.close();
}

// 1) Simge: Play köşeleri kendisi yuvarlar; tam kare, beyaz zemin
await html(512, 512, `<svg width="512" height="512" viewBox="18 18 72 72" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="108" height="108" fill="#fff"/>${CUBUKLAR}</svg>`, 'simge-512.png');

// 2) Tanıtım görseli (feature graphic)
await html(1024, 500, `<div style="width:1024px;height:500px;background:#f4f5f7;display:flex;align-items:center;gap:44px;padding:0 70px;box-sizing:border-box;font-family:system-ui,'Segoe UI',Roboto,sans-serif">
  <svg width="220" height="220" viewBox="18 18 72 72" style="flex:none;border-radius:44px;background:#fff;box-shadow:0 10px 30px #0002">${CUBUKLAR}</svg>
  <div><div style="font-size:64px;font-weight:800;color:#1d4aa8;line-height:1.05">ETÜ Cep'te</div>
    <div style="font-size:30px;color:#1c1f26;margin:16px 0 22px;line-height:1.3">Ortam, UBS, Uzak, Webmail ve Piazza<br>tek, sade bir uygulamada</div>
    <div style="font-size:21px;color:#5b6270">Bağımsız öğrenci projesi · resmî değildir · açık kaynak</div></div></div>`, 'tanitim-1024x500.png');

// 3) Telefon ekranları
async function telefon(hash, dosya, { bekle = null, sonra = null, tablet = false } = {}) {
  const ctx = await b.newContext({ viewport: tablet ? { width: 720, height: 1280 } : { width: 360, height: 640 }, deviceScaleFactor: tablet ? 1.5 : 3, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', colorScheme: 'light' });
  await ctx.addInitScript(SAAT);
  const d = yeniDurum({ email: 'ada.ornek@etu.edu.tr', ortam: true, gecikme: 0 });
  await ctx.route('http://t.local/**', async r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/program') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(program.get()) });
    if (u.pathname === '/api/hatirlatmalar') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ days: 10, items: [] }) });
    if (u.pathname === '/api/update') return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ current: '1.13.1', newer: false }) });
    if (/^\/api\/(etu-|mevzuat|rezervasyon)/.test(u.pathname)) return r.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    if (u.pathname.startsWith('/api/')) return yanitla(r, d);
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    const type = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.html': 'text/html', '.mjs': 'text/javascript', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream';
    let body = fs.readFileSync(f);
    if (f.endsWith('app.js')) { let s = body.toString('utf8'); for (const [a, c] of TELEFON) s = s.split(a).join(c); body = s; }
    r.fulfill({ status: 200, contentType: type, body });
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('HATA', dosya, e.message));
  await p.goto('http://t.local/' + hash);
  if (bekle) await p.waitForSelector(bekle, { timeout: 8000 }).catch(() => console.log('beklenen yok', dosya, bekle));
  await p.waitForTimeout(2500);
  if (sonra) await sonra(p);
  await p.screenshot({ path: path.join(OUT, dosya) });
  await ctx.close();
}
const ANA = { bekle: '[data-card="piazza"] .hm' }, POSTA = { bekle: 'details.mail' };
await Promise.all([
  telefon('#/anasayfa', 'ekran-1-anasayfa.png', ANA), telefon('#/donem/program', 'ekran-2-program.png'), telefon('#/donem/derslerim', 'ekran-3-dersler.png'),
  telefon('#/piazza', 'ekran-4-piazza.png'), telefon('#/webmail', 'ekran-5-webmail.png', POSTA), telefon('#/sinav', 'ekran-6-sinavlar.png'),
]);
// Tablet (7 ve 10 inç için aynı dosyalar)
await Promise.all([telefon('#/anasayfa', 'tablet-1-anasayfa.png', { ...ANA, tablet: true }), telefon('#/donem/program', 'tablet-2-program.png', { tablet: true }),
  telefon('#/sinav', 'tablet-3-sinavlar.png', { tablet: true }), telefon('#/webmail', 'tablet-4-webmail.png', { ...POSTA, tablet: true })]);
await b.close();
console.log('tamam', fs.readdirSync(OUT));
