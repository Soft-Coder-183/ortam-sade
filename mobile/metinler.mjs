// Android'de arayüz metinlerinden Windows'a özgü olanların karşılıkları. scripts/mobil.mjs bunları app.js'e sırayla uygular
// (her geçişi değiştirir); bir metin public/app.js'te bulunamazsa derleme durur (sessizce Windows metni kalmasın).
// Ad ("ETÜ Ortam" → "ETÜ Cep'te") burada değil, scripts/mobil.mjs rename ile çevrilir.
export const TELEFON = [
  ['<span>Windows bildirimi</span>', '<span>Telefon bildirimi</span>'],
  ['Uygulama <b>senin bilgisayarında</b> çalışır', 'Uygulama <b>senin telefonunda</b> çalışır'],
  [`Şifren yalnızca "Beni hatırla" seçiliyse saklanır: bu bilgisayarda, Windows'un şifreli kasasında.`, 'Şifren yalnızca "Beni hatırla" seçiliyse saklanır: bu telefonda, şifreli olarak.'],
  ['bu bilgisayarda', 'bu telefonda'],
  [`'Pencereyi kapatınca tepside çalışmaya devam eder, bildirimler gelir. Tamamen kapatmak için tepsideki simgeden Kapat\\'ı ya da Hesap ve Ayarlar > Uygulama > "Uygulamayı kapat"ı kullan.'`,
    `'Uygulama kapalıyken de bildirim kontrolleri çalışır; zamanını Android belirler. Pil kısıtlamasını kapatırsan gecikme azalır.'`],
  ['<p class="muted small">Pencereyi kapatınca tepside çalışmaya devam eder. Kapatınca bildirim gelmez.</p>', '<p class="muted small">Uygulama kapalıyken de bildirim kontrolleri çalışır.</p>'],
  ['Giriş penceresi açıldı; bilgiler dolduruluyor…', 'Giriş sayfası açıldı; bilgiler dolduruluyor…'],
];
