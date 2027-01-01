# ETÜ Ortam / ETÜ Cep'te

TOBB ETÜ'nün okul sitelerini (Ortam, UBS, Uzak, UZAKYDB, Webmail, Piazza) tek sade arayüzde toplayan açık kaynak uygulama.
Windows'ta **ETÜ Ortam** (yerel Node sunucusu + `OrtamSade.exe` WebView2 penceresi), Android'de **ETÜ Cep'te** (1.12.0'dan önce "ETÜ Cep"; aynı `server/` kodu
WebView içinde). Sahibi Eren Akyurt; Türkçe konuşulur. Depo herkese açık (MIT): https://github.com/Soft-Coder-183/ortam-sade
Ayrıntılar `HANDOVER.md`'de; bir alana dokunmadan önce ilgili bölümünü oku (en altta liste).
**Ad:** görünen ad 1.11.0'dan beri "ETÜ Ortam" (önce "Ortam Sade"). Teknik adlar bilerek eski kaldı, değiştirme: `OrtamSade.exe`,
`ortamsade:`, kurulum klasörü `Programs\Ortam Sade`, Inno `AppId`, `Ortam Sade.cmd`, yayın dosya adları, depo `ortam-sade` (HANDOVER > Sürüm, paketleme).

## Komutlar
- Kurulum: `npm install` · Geliştirme: `npm run dev` (server/ değişince yeniden başlar) · `npm start`
- **Derleme (hepsi):** `powershell -ExecutionPolicy Bypass -File .\build.ps1` → `dist\` (kurulum exe, zip, APK). Ayrıntı: `BUILD.md`
- **Telefonda deneme:** `powershell -ExecutionPolicy Bypass -File .\telefon.ps1` (derler, kabloyla bağlı telefona kurar, açar)
- Parça parça: `npm run paketle` (zip + exe) · Inno Setup için PowerShell'de
  `& "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe" /Q "/DSurum=X.Y.Z" kurulum\OrtamSade.iss` ·
  `npm run mobil` + `mobile/android` içinde `gradlew :app:assembleGithubRelease` (Play paketi: `:app:bundlePlayRelease`;
  JAVA_HOME = Android Studio `jbr`). İki dağıtım var: `github` (APK, uygulama içi güncelleyici) ve `play` (AAB, güncelleyici ve
  `REQUEST_INSTALL_PACKAGES`/pil izni yok; `Native.dagitim()`, `IS_PLAY`). Ayrıntı `PLAY.md`
- **Testler:** `npm test` (giriş, oturum, önbellek, hatırlatma; sahte okul siteleri, gerçek istek yok, birkaç saniye). `server/` değişince koş.
- Sözdizimi: `node --check public/app.js` (ve değişen `.mjs`)
- **Ders arşivi dizini:** `node scripts/arsiv.mjs` → `data/arsiv.json` (tobbetu.org/arsiv'in aranan listesi, ~1 dakika). Yayından önce yenile.
- **Dönem programı (Açılan Dersler):** `node scripts/program.mjs` → `data/ders-programi.json` (`ders-verisi/donemler`'in en yeni dosyasından; derslik yok, istek yok). Dönem başında önce bu, sonra `dersler.mjs`. İkisi `data/veri-surum.json`'u yazar: `main`'e gönderilen ders verisi sürüm çıkmadan kullanıcılara sorulur (`server/veri.mjs`), bu yüzden göndermeden önce `npm test`.
- **Ders veri seti:** `node scripts/dersler.mjs` → `data/dersler.json` (bütün bölümlerin dersleri, müfredatları, açılma dönemleri; okulun açık sayfaları, ~1 dakika).
  Gelen kullanıcı e-postaları: kopyala, `node scripts/katki.mjs --pano` (denetler, `data/ders-katki.json`'a işler, kimin ne dediğini adsız `data/ders-bekleyen.json`'da biriktirir, veri setini yeniler; eşitlikte `--bekleyen`, `--sec`) (HANDOVER > Ders planı, Ders Bilgisi ve veri seti)
- **Posta arşivi:** `.\posta-arsiv.ps1` (`-Deneme`, `-HerHafta`): geri bildirim ve ders bilgisi postalarını Gmail'den kullanıcının diskine kaydedip çöpe taşır. Kullanıcı kendi çalıştırır; kayıtların içeriği okunmaz (kullanıcı istedi, 29.12.2026).
- **Gmail otomasyonu:** `scripts/gmail-otomasyon.gs` (Google Apps Script; kullanıcı gelen posta hesabında kurar): ders bilgisi postalarının adressiz özetini aynı hesaba yollar, süresi dolanı çöpe atar. Claude yalnızca `ders-ozet` etiketli özeti okur; kullanıcıların gönderdiği özgün postaları ve geri bildirimleri aramaz, açmaz (kullanıcı istedi, 1.01.2027).
- **Lisanslar:** bağımlılık değişince `node scripts/lisanslar.mjs` → `public/lisanslar.txt` (test eksik kalanı yakalar)
- **Tanıtım videosu:** `npm run tanitim` → `dist\tanitim\OrtamSade-tanitim.mp4` (sahte veri, 3100 portu; ffmpeg ve uv gerekir).
  Tek sahne: `node tanitim/yap.mjs kayit 04-dersler`, sonra `node tanitim/yap.mjs birlestir`
- **Tanıtım sayfası:** `docs/index.html` (GitHub Pages, soft-coder-183.github.io/ortam-sade); README ile aynı içerik, kısa hâli.
- **Tarayıcı demosu:** `node tanitim/demo.mjs` → `docs/demo/` (GitHub Pages `…/ortam-sade/demo/`; arayüz + `veri.mjs` sahte verisi tarayıcıda,
  sunucu yok, okula istek yok). Arayüz değişince yeniden üret ve commit'le.
- **README ekran görüntüleri:** `node tanitim/ekran.mjs` → `docs/ekran/*.png` (sahte veri, sunucu açılmaz). Arayüz değişince yenile.
- **Deneme:** Kullanıcının kurulu kopyası (`%LOCALAPPDATA%\Programs\Ortam Sade`) 3000 portunu tutar ve depodaki kodu göstermez;
  onu durdurma. Depodaki sürümü `PORT=3100 node server/server.mjs` ile aç, başsız Chrome (`playwright-core`, `channel: 'chrome'`)
  ile `tools/` altındaki betiklerle dene (tools/ gitignore'da). Okula giden geri alınamaz istekleri `page.route` ile sahte yanıtla
  kes. Bitince 3100'ü kapat (sahibinin `server/server.mjs` olduğunu denetleyerek).
- **Kurulu kopyayı güncelleme:** `dist\OrtamSade-X.Y.Z-kurulum.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART`, sonra exe'yi
  `Invoke-CimMethod Win32_Process -MethodName Create` ile aç (araç kabuğundan açılan süreç onunla ölebilir).

## Düzen
- `server/`: çekirdek (`api.mjs` = bütün `/api/*`), site modülleri (`ortam`, `ubs`, `moodle`, `webmail`, `piazza`, `etu`, `mevzuat`,
  `rezervasyon`), oturum (`session.mjs`, `autologin.mjs`, `browser.mjs`), `notify.mjs`, `update.mjs`; `server.mjs` Windows HTTP sarmalı
- `server/ara.mjs` + `public/arama.js`: uygulama içi arama; `server/arsiv.mjs`: Ders Arşivi (HANDOVER > Arama, Ders Arşivi, Uzak). Arama kutusu üstteki `#ust` çubuğundadır, her sayfada durur. Yeni bölümü `public/temalar.css` başındaki bölüm rengi eşlemesine ekle. Yeni ayar ya da sayfa eklenince
  `app.js`'teki `AYARLAR` / `SAYFA_K` listesine de ekle, yoksa aramada çıkmaz
- `public/takvim.js` + `takvim-veri.js`: deneysel gelişmiş takvim ve `.ics` · `public/piazza-yaz.js`: Piazza'ya yazma, beğeni, kendiliğinden tazeleme
- `server/plan.mjs` + `server/dersler.mjs`: ders planı ve ders veri seti; `server/ders-gecmisi.mjs`, `ders-katki.mjs`: Ders Bilgisi
- `public/`: tek sayfalık arayüz; `app.js` tek dosyadır (üst düzey adlar çakışabilir, yeni ad eklemeden önce arat), `style.css`, `temalar.css` (seçilebilir temalar), `yazi/` (temaların yazı tipleri)
- `mobile/`: Android (`core.mjs`, `shim/`, `metinler.mjs` = telefona özgü metin değişimleri, `android/` Kotlin projesi)
- `masaustu/`: `OrtamSade.exe` (C#, .NET Framework 4.8, WinForms + WebView2) · `kurulum/`: Inno Setup betiği ve simge
- `notlar/vX.Y.Z.md`: sürüm notları · `data/`: uygulamayla gelen veri · `.github/workflows/surum.yml`: yayın
- `tanitim/`: tanıtım videosu (senaryo `sahneler.mjs`, sahte veri `veri.mjs`); arayüzde seçici/metin değişince sahnesi de güncellenir
- `ders-verisi/`: ayrı ders veri seti (tek betik + çıktılar: dönem dersleri, lisansüstü dahil bütün derslerin ad listesi). Uygulama doğrudan okumaz, `scripts/program.mjs` ve `scripts/dersler.mjs` buradan alır; `ders-verisi/BENIOKU.md`

## Kod kuralları
- Arayüz metni Türkçe. Türkçe karşılaştırmada `trFold` (arayüz) / `norm` (mevzuat); JS `/i` `İ`/`i`'yi eşlemez.
- `app.js`'teki bir metni değiştirirsen `mobile/metinler.mjs`'te aynı metni arayan satırı da değiştir (yoksa `npm run mobil` durur).
- Arayüzde "ETÜ Ortam"a ek getirme ("ETÜ Ortam'ın", "…'da"): telefonda ad "ETÜ Cep'te" olur ve ek alamaz, `npm run mobil` durur. Cümleyi eksiz yaz.
- Açıklamalar kısa ve sade: bir iki kısa cümle, teknik ayrıntı (şifreleme adı, aralık, iç işleyiş) ayarlarda yazılmaz (kullanıcı istedi, 1.12.0).
- Tembel yüklenen bölüm `details[data-lazy]`; yalnızca açık kalması için `data-keep`. Yeni ekran yalnızca kendi `/api/*` ucunu çağırır.
- Bir ayrıştırıcının çıktısı değişince `server/api.mjs` içindeki `CACHE_VER`'i artır.
- Büyük düzenlemelerde satır sonunu koruyan küçük yama betikleri; ters eğik çizgili kodu Bash heredoc'una değil Write aracına yaz.

## Kurallar
- `local.txt` asla okunmaz. Şifre hiçbir forma yazılmaz; CAPTCHA/doğrulama çözülmez ya da atlatılmaz (kodu kullanıcı yazar).
- Testte gerçek giriş, e-posta gönderme/silme, form/başvuru, rezervasyon, Piazza gönderisi/beğenisi yok; gerekiyorsa önce sor.
- Kişisel bilgiler (TC, adres, telefon) uygulamada gösterilir; testte değerleri yazdırma, ekran görüntüsüne ve commit'e koyma.
- UZAKYDB'ye yalnızca kullanıcı ekranını açınca girilir (`SITES.uzakydb.onDemand`; her giriş "New sign in" e-postası doğurur);
  arka plan işi ya da Ana Sayfa kartı UZAKYDB'ye giriş yaptırmamalı.
- Depodaki `.cache`'te gerçek kayıtlı bilgi var: depodaki sunucuyu açmak arka planda gerçek giriş yaptırabilir. Yalnızca arayüz
  deneniyorsa sunucusuz dene (`public/` dosyalarını ve `/api/*`'yi `page.route` ile ver; örnek `tanitim/ekran.mjs`).
- Okul sitelerine istek yalnızca `server/istemci.mjs` `guardedFetch` (ya da onu kullanan `session.rawFetch`) ile: uygulama kimliği ve hata freni orada.
- Okul sunucularını yorma: yalnızca açılan ekranın verisini çek (tek istisna: farenin üstünde durduğu bağlantı, `app.js` `ONDEN`; UZAKYDB oraya eklenmez). Derslik boş/dolu durumu hiçbir yerde gösterilmez; Açılan Dersler'de derslik hiç yoktur (öğrencinin kendi programı ve sınav yeri hariç).
- Sayısal ya da hukuki bilgi kaynaksız yazılmaz; Mevzuat yanıtları maddeden alıntıya dayanır.
- Görünmez güncelleme yok: uygulamada hiçbir şey kullanıcı onayı olmadan kurulmaz.
- README kısa kalır (kullanıcı istedi, 1.14.0): Güvenlik en üstte, ekran görüntüleri küçük ve Geliştirme'nin hemen üstünde durur (28.12.2026); İngilizce özet, beta notu ve uzun açıklama eklenmez; ayrıntı uygulamada SSS'ye yazılır.
- Gizlilik politikası `POLICY.md` (İngilizce) ve `docs/gizlilik.html`'dedir (Türkçe + İngilizce; Google Play de bunu ister): uygulama yeni bir adrese bağlanırsa ya da
  kurulum sistemde yeni bir şey değiştirirse ikisine de yaz.
- Görünür tarayıcı penceresi yalnızca giriş ve okulun sitesinde yapılması gereken işler (ör. Ortam anketi) için açılır.
- `.cache`, `.profile`, `dump`, `tools`, `yeni`, `arsiv`, `mobile/android/imza/` yayımlanmaz (gitignore).

## Ajanlar
- Büyük işler, birbirine bağlı olmayan parçalarda ajanlara bölüştürülür (kullanıcı istedi, 28.12.2026); her ajan ayrı worktree'de, kendi dosya bölgesinde çalışır, birleştirme ve son denetim ana ajanındır.
- Öbür işlerde bölüştürüp bölüştürmemeye ana ajan karar verir.

## Commit ve sürüm (global G2, G6, G7)
- **Dil:** proje baştan sona Türkçedir: arayüz, belgeler (`AGENTS.md`, `HANDOVER.md`, notlar), kod yorumları ve commit
  mesajları Türkçe (global G8 istisnası). Yalnızca `POLICY.md` İngilizce.
- Her istek commit'le biter; yalnızca değişen dosyalar adıyla eklenir; push serbest; `main`'de çalışılır.
- Sürüm numarasının tek kaynağı `package.json` (Android `versionCode` ondan türer). Yayımlanmamış değişiklikler sıradaki
  `notlar/vX.Y.Z.md`'de birikir; notlar kullanıcıya dönük, başta kalın tek cümle ve kısa özet maddeleri
  ("- **Başlık:** açıklama"), bölümlü ve sayılı. Tablo ve `>` alıntı yok: 1.11.0 ve öncesi notu düz metin gösterir, `|` yığını olur.
  Notlarda (GitHub ve uygulama içi) emoji kullanılmaz; başlık ve tablo düz metin.
- **Yayın** (sürüm artırma, etiket ve yayın kullanıcı tarafından önceden onaylı): `package.json` sürümü → not tamam → commit →
  `git tag -a vX.Y.Z -m "ETÜ Ortam X.Y.Z"` → `git push origin vX.Y.Z`. `surum.yml` GitHub'ın Windows makinesinde kurulum exe'si,
  zip ve imzalı APK üretir (imza: `ETUCEP_KEY_B64`, `ETUCEP_KEY_PASSWORD` gizli değişkenleri), kaynak kanıtı ekler, yayımlar.
  Yayın dosyaları sürüm numarasız adlarla çıkar (`OrtamSade-kurulum.exe`, `OrtamSade-win-x64.zip`, `EtuCep.apk`); README'deki
  dosya adları ve `docs/index.html`'deki `releases/latest/download/…` bağlantıları bu adlara dayanır; README doğrudan indirme bağlantısı vermez, Releases sayfasına götürür (kullanıcı istedi, 1.25.0).
- Yayımlanmış etiket taşınmaz; hata çıkarsa yeni PATCH. Zorla gönderme ve kalıcı silme izin denetimine takılır: komutu hazırla,
  kullanıcı `!` ile çalıştırır.
- Her işten sonra bu dosya ve `HANDOVER.md` güncellenir (`handoff` skill'i). Kullanıcıya Türkçe, kısa rapor: ne yapıldı,
  neyin gerçekten denendiği, neyin denenmediği.

## HANDOVER.md'de
- **Mimari, Dosya haritası:** yeni modül ya da uç eklerken
- **Özellikler:** bir ekranı değiştirmeden önce o ekranın paragrafı (planlayıcı, rezervasyon, webmail, masaüstü, ilk açılış…)
- **Ders planı, Ders Bilgisi ve veri seti:** planlayıcıda, açılma beklentisinde, ders verisini yenilerken
- **Arka plan işleri ve bildirimler:** zamanlayıcı, bildirim, otomatik silme işlerinde
- **Arama, Ders Arşivi, Uzak:** aramaya veri eklerken, arşiv ve toplu indirmede
- **Android (ETÜ Cep'te):** telefon tarafında, imza ve derlemede
- **Güvenlik modeli:** şifre, çerez, şifreleme, PIN işlerinde
- **Sürüm, paketleme ve güncelleme:** kurulum dosyası, paket ve uygulama içi güncellemede
- **Tarayıcı demosu:** `docs/demo/` üretimi ve sahte sunucu
- **Tanıtım videosu:** videoyu yeniden üretirken, sahne ya da seslendirme değiştirirken (müzik künyesi zorunlu)
- **Geliştirme ortamı ve tuzaklar:** Windows/Git Bash tuzakları, test düzeni
