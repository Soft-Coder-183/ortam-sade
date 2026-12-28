# ETÜ Ortam · ETÜ Cep'te

TOBB ETÜ'nün okul sitelerini (**Ortam, UBS, Uzak, UZAKYDB, Webmail, Piazza**) tek, sade bir uygulamada toplar.
Bilgisayarda **ETÜ Ortam** (Windows), telefonda **ETÜ Cep'te** (Android). Ücretsiz ve açık kaynaklı bir öğrenci projesidir.

**[Tanıtım sayfası](https://soft-coder-183.github.io/ortam-sade/) · [İndir (GitHub Releases)](https://github.com/Soft-Coder-183/ortam-sade/releases/latest) · [Kurmadan dene](https://soft-coder-183.github.io/ortam-sade/demo/)**

> **Resmî değildir.** TOBB ETÜ tarafından geliştirilmemiş, onaylanmamış ve desteklenmemektedir. Resmî konularda okulun kendi sistemleri esastır.

## Güvenlik

- **Şifren cihazında kalır.** Uygulamanın sunucusu yoktur; şifren yalnızca okulun ve Piazza'nın giriş sayfalarına gider, cihazında şifreli saklanır.
- **Dosyaları GitHub üretir, geliştirici değil.** Her sürüm bu depodaki açık koddan [GitHub Actions](https://github.com/Soft-Coder-183/ortam-sade/actions/workflows/surum.yml)'ta derlenir ve [kaynak kanıtı](https://github.com/Soft-Coder-183/ortam-sade/attestations) alır.
  Yalnızca bu depodaki [Releases](https://github.com/Soft-Coder-183/ortam-sade/releases) sayfasından indir.
- **Kendin doğrula:** `gh attestation verify OrtamSade-kurulum.exe --repo Soft-Coder-183/ortam-sade`
- **Sormadan güncellenmez,** CAPTCHA'yı aşmaz, okulun sunucularını yormaz.

Ayrıntılar uygulamada **Hakkında ve SSS**'de ve [gizlilik politikasında](https://soft-coder-183.github.io/ortam-sade/gizlilik.html).

## Neler var?

- **Tek giriş:** altı site aynı menüde, bir dersin bütün içeriği tek sayfada.
- **Bildirimler:** Piazza'ya ve Uzak'a yeni içerik eklenince, sınav ve kayıt tarihleri yaklaşınca haber verir.
- **Açılan Dersler ve haftalık plan:** çakışmayan programları kendisi bulur.
- **Arama:** dersler, notlar, e-postalar, ayarlar ve mevzuat tek kutuda.
- **Ders Arşivi:** [tobbetu.org/arsiv](https://tobbetu.org/arsiv/)'deki çıkmış sınavlar ve notlar, toplu indirmeyle. Arşivi Barbaros Köş (MTBBK) ve
  TOBB ETÜ Bilgisayar Topluluğu hazırlar; resmî arşiv değildir.

<a id="indir"></a>

## İndir

**[Son sürümün GitHub sayfasını aç](https://github.com/Soft-Coder-183/ortam-sade/releases/latest)**, en alttaki *Assets* listesinden dosyanı seç:

| | Dosya | |
|---|---|---|
| **Windows** | `OrtamSade-kurulum.exe` | Çift tıkla, kurulsun. Chrome ya da Edge gerekir. |
| **Windows, kurulumsuz** | `OrtamSade-win-x64.zip` | Klasöre çıkar, `OrtamSade.exe`'yi aç. |
| **Android** | `EtuCep.apk` | Android 10 ve üzeri. |

**Uyarı çıkarsa:** dosyalar kod imzasıyla imzalı olmadığı için Windows ve Android uyarabilir.

- **Windows:** *Ek bilgi* → *Yine de çalıştır*. Zip'te açmadan önce sağ tık → *Özellikler* → *Engellemeyi kaldır*.
- **Android:** küçük yazılı *Yine de yükleyin*. Çıkmazsa Play Store → Play Protect ayarlarından taramayı kurulum süresince kapat, sonra yeniden aç.

## Ekran görüntüleri

<img src="docs/ekran/windows-anasayfa.png" alt="ETÜ Ortam, Windows ana sayfa" width="330"> <img src="docs/ekran/acilan-dersler.png" alt="Açılan Dersler: haftalık takvim, seçili şubeler ve çakışmalar" width="330"> <img src="docs/ekran/telefon-anasayfa.png" alt="ETÜ Cep'te, telefon ana sayfa" width="105">

Görüntülerdeki öğrenci ve veriler uydurmadır.

## Geliştirme

Sorun bildirmek için: [Issues](https://github.com/Soft-Coder-183/ortam-sade/issues).

`npm install`, sonra `npm run dev`. Kurulum dosyası, zip ve APK üretmek için: [BUILD.md](BUILD.md).

[MIT lisansı](LICENSE) · [Privacy policy](POLICY.md)
