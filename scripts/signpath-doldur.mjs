// SignPath Foundation başvuru formunu görünür Chrome'da doldurur: node scripts/signpath-doldur.mjs
// Şifre, e-posta, onay kutuları, reCAPTCHA ve "Submit" kullanıcıya bırakılır (hiçbiri otomatik doldurulmaz/çözülmez).
// Pencere kapanırsa betiği yeniden çalıştır; form baştan, aynı yanıtlarla dolar. Gerekir: npm install (playwright-core) ve Chrome.
import { chromium } from 'playwright-core';

const Y = {
  name: 'ETÜ Ortam',
  repository_url: 'https://github.com/Soft-Coder-183/ortam-sade',
  homepage_url: 'https://soft-coder-183.github.io/ortam-sade/',
  download_url: 'https://soft-coder-183.github.io/ortam-sade/',   // sayfada SignPath Foundation başvurusu belirtilir
  privacy_policy_url: 'https://github.com/Soft-Coder-183/ortam-sade/blob/main/POLICY.md#privacy-policy',
  tagline: 'A free, open-source app that brings the student websites of TOBB University of Economics and Technology into one simple interface.',
  category: ['Education', 'Productivity', 'Utilities'],     // listede ilk bulunan seçilir
  description: 'ETÜ Ortam (formerly "Ortam Sade") is a free, open-source Windows and Android app that brings the student websites of TOBB University of Economics and Technology (Ortam, UBS, Uzak/Moodle, Webmail, Piazza) into one simple interface. It runs entirely on the student\'s own device with no server of its own: it signs in to the school\'s sites with the student\'s own account, shows a simplified view, and notifies the student about new course content. Passwords never leave the device except to the school\'s own login pages. Source: MIT-licensed; releases are built only by GitHub Actions with build provenance attestations.',
  // Gerçek durum: yeni proje, yaklaşık on kişiye gösterildi; rakamlar beklenti olarak yazıldı. Kanal açılınca bağlantısı eklenir.
  reputation: 'The project is new (first public release in November 2026) and has not been widely announced yet. So far it has been shown to about ten TOBB ETÜ students, who use it on their own devices. We expect roughly 100 users among TOBB ETÜ students after the first campus-wide announcement, and we plan to open a public Instagram channel to share updates and to encourage other students to build open-source projects. The repository has 28 public releases, build provenance attestations on every release file, and a public privacy and code signing policy. We are applying early because the Windows "unknown publisher" warning is the main reason students hesitate to install it.',
  maintainer: ['Individual', 'Independent', 'Community'],
  build_system: ['GitHub Actions', 'GitHub'],
  firstname: 'Eren',
  lastname: 'Akyurt',
};

// reCAPTCHA otomatik kontrol edilen tarayıcıyı reddedebilir; atlatmaya çalışmıyoruz. Bu durumda yanıtları kendi Chrome'una elle yapıştır:
// node scripts/signpath-doldur.mjs --metin
if (process.argv.includes('--metin')) { for (const [k, v] of Object.entries(Y)) console.log(`## ${k}\n${[].concat(v).join(' / ')}\n`); process.exit(0); }
const b = await chromium.launch({ ...(process.env.SP_TEST ? { executablePath: '/opt/pw-browsers/chromium' } : { channel: 'chrome' }), headless: !!process.env.SP_TEST });
const p = await (await b.newContext({ viewport: null })).newPage();
await p.goto('https://signpath.org/apply');
const fr = await (async () => {
  for (let i = 0; i < 60; i++) { const f = p.frames().find(x => x.url().includes('hsforms') && x.url().includes('frame.html')); if (f && await f.$('input')) return f; await p.waitForTimeout(500); }
  throw new Error('Form yüklenmedi');
})();
const fill = async (name, v) => { const el = await fr.$(`[name$="/${name}"]`); if (el) await el.fill(v); else console.log('alan yok:', name); };
for (const k of ['name', 'repository_url', 'homepage_url', 'download_url', 'privacy_policy_url', 'tagline', 'description', 'firstname', 'lastname'])
  await fill(k, Y[k]);
await fill('reputation', Y.reputation);
// Açılır listeler: kutuya tıkla, seçeneklerden istenen ilk metni seç; bulunmazsa kullanıcı seçer
async function pick(hidden, wanted) {
  const field = (await fr.evaluateHandle(n => document.querySelector(`input[name$="/${n}"]`)?.closest('.hsfc-DropdownInput'), hidden)).asElement();
  if (!field) return console.log('liste yok:', hidden);
  await (await field.$('input[role=combobox]')).click(); await p.waitForTimeout(400);
  const opts = await field.$$('[role=option]');
  const texts = await Promise.all(opts.map(o => o.innerText()));
  for (const w of wanted) { const i = texts.findIndex(t => t.toLowerCase().includes(w.toLowerCase())); if (i >= 0) { await opts[i].click(); return console.log(hidden, '->', texts[i].trim()); } }
  console.log(hidden, 'için uygun seçenek yok; sen seç. Seçenekler:', texts.map(t => t.trim()).join(' | '));
  await p.keyboard.press('Escape');
}
for (const k of ['category', 'maintainer', 'build_system']) await pick(k, Y[k]);
console.log('\nDolduruldu. Şunları sen yap: e-posta, "Primary Discovery Channel" (SignPath’i nasıl bulduğun), listelerde seçilmeyenler, 3 onay kutusu, reCAPTCHA, Submit.\nBitince pencereyi kapat.');
if (process.env.SP_TEST) { console.log(JSON.stringify(await fr.evaluate(() => [...document.querySelectorAll('input[type=hidden]')].filter(e => e.name.startsWith('2-')).map(e => [e.name.split('/')[1], e.value])))); await b.close(); } else await new Promise(r => b.on('disconnected', r));
