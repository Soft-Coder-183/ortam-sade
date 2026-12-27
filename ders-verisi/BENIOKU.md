# Ders veri seti

Tek betik (`ders-verisi.mjs`), iki çıktı. Derslik, kapasite ve ofis bilgisi yoktur.

| Dosya | İçerik |
|---|---|
| `donemler/<dönem>.json` | O dönem açılan dersler: kod, ad, bölümler, şubeler (hoca, gün ve saat) |
| `tum-dersler.json` | Okuldaki bütün derslerin kodu ve adı (bu dönem açılmayanlar dahil), bölümleri, açıldığı bilinen dönemler |
| `tum-dersler.csv` | Aynı liste, Excel için |
| `ham/` | İnen sayfalar (gitignore'da) |

## Komutlar (depo kökünde)

```powershell
node ders-verisi/ders-verisi.mjs                  # hepsi
node ders-verisi/ders-verisi.mjs donem            # yalnızca dönem dersleri (Chrome penceresi açılır)
node ders-verisi/ders-verisi.mjs donem <adres>    # başka dönemin ders programı sayfası
node ders-verisi/ders-verisi.mjs katalog          # yalnızca bütün derslerin listesi (tarayıcı gerekmez)
node ders-verisi/ders-verisi.mjs isle             # istek göndermeden, inmiş sayfalardan yeniden üret
```

- Dönem sayfasında reCAPTCHA var; betik onu çözmez. Pencerede soru çıkarsa sen yanıtla.
- Yarıda kalırsa aynı komutu yeniden çalıştır: son 24 saatte inen sayfalar atlanır.
- `guncelleme`, kullanılan en eski sayfanın indiği gündür. `--fark`, bölüm sayfasındaki adı resmî addan farklı dersleri yazar.

## Kaynaklar

- Dönem: Ortam'ın herkese açık "Dönem Ders Programı" sayfası.
- Bütün dersler: etu.edu.tr'deki bölüm sayfaları (ders içerikleri, müfredat, lisansüstü programlar) ve inmiş dönemler. Dönemde açılan
  derste dönemdeki resmî ad kullanılır. Bölüm sayfasında yazmayan ya da yalnızca PDF'te duran ders listede olmayabilir.

## Biçim

`donemler/*.json` → `{ donem, guncelleme, dersler: [{ kod, ad, bolumler, subeler: [{ sube, ad?, hoca: [], saatler: [[gün, başlangıç, bitiş]] }] }] }`
(gün 1 = Pazartesi; şubedeki `ad` yalnızca dersin adından farklıysa bulunur)

`tum-dersler.json` → `{ guncelleme, dersler: [{ kod, ad, bolumler, donemler }] }`

Uygulama bu klasörü doğrudan okumaz. Dönem dosyası yenilenince `node scripts/program.mjs` ile Açılan Dersler verisi, ardından `node scripts/dersler.mjs` ile Ders Bilgisi verisi (buradaki ek derslerle) üretilir.
