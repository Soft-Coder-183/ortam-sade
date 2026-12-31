# Google Play'e yükleme (ETÜ Cep'te)

Play sürümü GitHub APK'sıyla aynı koddan, aynı paket adıyla (`io.github.softcoder183.etucep`) ve aynı imza anahtarıyla çıkar.
İki fark var: Play sürümü kendini güncellemez (güncellemeyi Play yapar) ve pil kısıtlamasını doğrudan kaldırma izni yoktur
(telefonun pil listesi açılır). Bunlar Play kuralları gereği; kodda `play` dağıtımı (`productFlavors`, `src/play/AndroidManifest.xml`,
`Native.dagitim()`, arayüzde `IS_PLAY`, `mobile/shim/update.mjs` içinde `store`).

## Paket nereden gelir

- **Yayında:** her `vX.Y.Z` etiketinde `surum.yml` iş akışı `EtuCep-play-X.Y.Z.aab` üretir. GitHub'da Actions > "Sürüm paketi" >
  o koşu > Artifacts > `google-play-aab` (30 gün saklanır). Yayın sayfasına eklenmez (kullanıcı yanlışlıkla indirmesin).
- **Yerelde:** `build.ps1` `dist\EtuCep-play-X.Y.Z.aab` üretir; ya da `npm run mobil`, sonra `mobile/android` içinde `gradlew :app:bundlePlayRelease`.
- AAB `ETUCEP_KEY_*` anahtarıyla imzalıdır (Play'e "yükleme anahtarı" olarak).

## Adımlar

1. **Geliştirici hesabı:** play.google.com/console, kişisel hesap, tek seferlik 25 dolar, kimlik doğrulaması. Web sitesi sorusuna
   `https://soft-coder-183.github.io/ortam-sade/`. Herkese görünen iletişim e-postası istenir: kişisel adres yerine ayrı bir adres önerilir.
2. **Uygulama oluştur:** ad `ETÜ Cep'te`, varsayılan dil Türkçe, uygulama (oyun değil), ücretsiz.
3. **Uygulama imzalama (yapıldı, 31.12.2026: Play'deki imza anahtarının SHA-256'sı GitHub APK'sınınkiyle aynı, `2F:E0:CD:4E…47:13:AE`; "Anahtarı değiştir"e basma):** ilk AAB'yi yüklerken Play App Signing'de **"Java anahtar deposundan dışa aktar ve yükle"** seçilir,
   Google'ın verdiği `pepk.jar` ile mevcut anahtar şifreli dışa aktarılır (Windows'ta, anahtar `mobile\android\imza\`te):
   ```
   java -jar pepk.jar --keystore=mobile\android\imza\etucep.keystore --alias=etucep --output=etucep-play.zip --include-cert --rsa-aes-encryption --encryption-key-path=encryption_public_key.pem
   ```
   (`encryption_public_key.pem` ve komutun tam hâli Play Console'daki o ekranda verilir; onunkini kullan.) Böylece Play'den kurulan
   uygulama GitHub APK'sıyla aynı imzayı taşır: GitHub'dan kuranlar kaldırmadan Play'e geçebilir. Google'ın kendi anahtarını
   seçersen bu geçiş olmaz, sonradan da değiştirilemez. Play ayrı bir yükleme anahtarı önerebilir; şimdilik aynı anahtarla
   devam etmek en kolayı (yükleme anahtarı sonradan değiştirilebilir).
   Sürüm ekranında "hiçbir uygulama paketi eklemiyor" ve "mevcut kullanıcıların… geçmelerine izin vermediği" hataları birlikte çıkarsa paket sürüme
   eklenmemiştir: geri dön, yüklemenin bitmesini bekle ya da "Kitaplıktan ekle" ile seç. Aynı sürüm numarası ikinci kez yüklenemez.
4. **Kapalı test (zorunlu):** 13 Kasım 2023'ten sonra açılan kişisel hesaplarda üretime çıkmadan önce **en az 12 test kullanıcısı,
   14 gün kesintisiz** kapalı testte kalmalı. Test > Kapalı test > yeni kanal, AAB'yi yükle, test kullanıcılarını e-posta listesi ya da
   Google Grubu olarak ekle, katılım bağlantısını paylaş. Katılanlar uygulamayı hemen Play Store'dan kurabilir. Çıkıp yeniden giren
   olursa 14 gün baştan sayılır: 15-20 kişi ekle.
5. **Üretim erişimi başvurusu:** 14 gün dolunca Kontrol Paneli'nden. İnceleme genelde 7 güne kadar sürer.
6. **Üretim sürümü:** aynı AAB üretim kanalına, inceleme sonrası herkese açık.

## Uygulama içeriği formları

- **Gizlilik politikası:** `https://soft-coder-183.github.io/ortam-sade/gizlilik.html`
- **Uygulama erişimi:** Uygulamanın çoğu TOBB ETÜ hesabı ister; inceleme ekibine gerçek hesap verilmez. Yazılacak not:
  "Uygulama TOBB ETÜ öğrencilerinin kendi okul hesabıyla çalışır; bu hesaplar okul tarafından verilir, deneme hesabı oluşturamıyoruz.
  Açılışta 'Misafir olarak gir' ile hesap gerektirmeyen bölümler (Açılan Dersler, Akademik Takvim, Kadro, Mevzuat) denenebilir.
  Bütün ekranların sahte veriyle çalışan tarayıcı sürümü: https://soft-coder-183.github.io/ortam-sade/demo/ . Kaynak kod: https://github.com/Soft-Coder-183/ortam-sade"
  (Ret gelirse uygulamaya sahte veriyle çalışan bir "inceleme modu" eklenebilir.)
- **Reklam:** yok.
- **İçerik derecelendirmesi:** kategori "Yardımcı program / üretkenlik"; şiddet, cinsellik, kumar yok. Kullanıcılar arası iletişim:
  okul e-postası ve Piazza okunup yazılabildiği için "kullanıcılar etkileşime girebilir" sorusuna **evet**.
- **Hedef kitle:** 18 yaş ve üzeri (üniversite öğrencileri). Çocuklara yönelik değil.
- **Haber uygulaması:** hayır. **Sağlık, finans, devlet uygulaması:** hayır (resmî değil).
- **Veri güvenliği (Data safety)** (aşağıdaki yanıtlar önerdir, son karar senin):
  - Veri toplanıyor mu: **Evet.** Play'in tanımında cihazdan çıkan veri "toplanır" sayılır; e-posta adresi ve şifre okulun sunucularına gider.
  - Paylaşılıyor mu: **Hayır** (yalnızca kullanıcının kendi isteğiyle okulun hizmetlerine gönderilir; üçüncü tarafa aktarım yok).
  - Türler: Kişisel bilgiler > **E-posta adresi**, **Kullanıcı kimlikleri**; Mesajlar > **E-postalar**, **Diğer uygulama içi mesajlar** (Piazza).
    Amaç: **Uygulama işlevi**, **Hesap yönetimi**. İsteğe bağlı değil (giriş için gerekli).
  - Aktarımda şifreli: **Evet** (HTTPS). Silme isteği: **Evet**, uygulamada "Kayıtlı bilgileri sil" ve kaldırma;
    geliştiriciye gönderilen iletiler istenince, en geç 6 ayda silinir (gizlilik sayfası).
  - Geri Bildirim ve ders bilgisi formları: Uygulama etkinliği > **Kullanıcı tarafından oluşturulan diğer içerikler**, amaç **Uygulama işlevi**, **isteğe bağlı**.
  - Hesap oluşturma: **"Uygulamam kullanıcıların hesap oluşturmasına izin vermiyor"**, dışarıda oluşan hesapla giriş **Evet**, **İş yerinden alınan veya kurumsal**.
- **İzin bildirimleri:** Play sürümünde `REQUEST_INSTALL_PACKAGES` ve `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` yok, beyan gerekmez.

## Mağaza metinleri

- **Uygulama adı (30):** `ETÜ Cep'te`
- **Kısa açıklama (80):** `Gayriresmî: Ortam, UBS, Uzak, Webmail ve Piazza tek uygulamada. Açık kaynak.`
- **Uzun açıklama:**

```
Gayriresmî bir öğrenci projesidir. TOBB ETÜ tarafından geliştirilmemiş, onaylanmamış ve desteklenmemektedir.

ETÜ Cep'te, TOBB ETÜ öğrencilerinin kullandığı Ortam, UBS, Uzak, UZAKYDB, Webmail ve Piazza sitelerini tek, sade bir uygulamada toplar.

Neler var?
• Ana Sayfa: bugünkü dersler, yaklaşan sınavlar, yeni Piazza ve Uzak içerikleri bir bakışta
• Dersler: her dersin Ortam, Uzak ve Piazza içeriği bir arada; haftalık ders programı
• Sınav takvimi: ara sınav, final ve bütünleme; kaç gün kaldığı
• Webmail: okul e-postanı oku, yaz, yanıtla
• Piazza: derslerinin gönderilerini ve kaynaklarını oku, soru sor, yanıtla
• Bildirimler: yeni Piazza gönderisi, Uzak'a eklenen içerik, yaklaşan sınav
• Arama: dersler, notlar, e-postalar, ayarlar ve mevzuat tek kutudan
• Ders Arşivi: tobbetu.org/arsiv'deki herkese açık ders dosyaları (resmî site değildir)
• Açılan Dersler planlayıcısı, akademik takvim, akademik kadro, mevzuat
• Giriş yapmadan da kullanılabilen misafir modu

Gizlilik
• Uygulamanın kendi sunucusu yoktur; doğrudan okulun sitelerine bağlanır.
• Şifren yalnızca okulun giriş sayfalarına gönderilir, "Beni hatırla" seçiliyse telefonunda şifreli saklanır.
• Reklam, analiz ya da izleme yok. Geliştiriciye yalnızca Geri Bildirim'den ya da ders bilgisi formundan kendin gönderdiğin mesaj gider.
• Doğrulama (CAPTCHA) isteyen işlemler okulun kendi sayfasında yapılır.

Açık kaynak
Kodun tamamı herkese açıktır (MIT lisansı): github.com/Soft-Coder-183/ortam-sade
Bilgisayar sürümü (ETÜ Ortam, Windows) aynı adreste.

Beta sürümdür; hata ve eksik olabilir. Önemli işlemlerde okulun kendi sitesini esas al. Sorun ve önerilerini uygulamadaki Geri Bildirim'den yazabilirsin.
```

- **Kategori:** Eğitim. **Etiketler:** öğrenci, üniversite.
- **Görseller:** `play/` klasöründe (`node tanitim/magaza.mjs` ile sahte veriden üretilir; arayüz değişince yenile):
  `simge-512.png` (uygulama simgesi), `tanitim-1024x500.png` (öne çıkan görsel), `ekran-1…6-*.png` (telefon ekran görüntüleri, 1080x1920), `tablet-1…4-*.png` (7 ve 10 inç tablet için aynı dosyalar, 1080x1920).
  Okulun logosu kullanılmaz.

## Ret riskleri

- **Taklit (impersonation):** ad ve açıklamada "ETÜ" geçiyor. "Gayriresmî" ifadesi kısa açıklamada ve uzun açıklamanın ilk
  satırında; okulun logosu yok. Ret gelirse okuldan yazılı izin itirazda en güçlü belge olur.
- **Kimlik bilgisi:** uygulama okul şifresini alıp okulun sitelerine giriyor. Gizlilik politikası ve Veri güvenliği formu bunu açıkça yazmalı (yukarıda).
- **Uygulama erişimi:** inceleme ekibi giriş yapamazsa "işlevsellik eksik" denebilir; misafir modu ve demo bağlantısı bu yüzden notta.
