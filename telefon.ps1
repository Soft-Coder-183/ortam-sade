# Telefona kabloyla kurar: web içeriğini hazırlar, APK'yı derler, bağlı telefona kurar ve uygulamayı açar.
# Kullanım (proje kökünde): powershell -ExecutionPolicy Bypass -File .\telefon.ps1
# Telefonda bir kez: Geliştirici seçenekleri > USB hata ayıklama açık, kabloyu takınca çıkan soruya izin ver. Ayrıntı: BUILD.md
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$paket = 'io.github.softcoder183.etucep'

$sdk = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, 'C:\Android\Sdk', "$env:LOCALAPPDATA\Android\Sdk") | Where-Object { $_ -and (Test-Path "$_\platform-tools\adb.exe") } | Select-Object -First 1
if (-not $sdk) { throw 'Android SDK bulunamadı. Android Studio > SDK Manager > Android SDK Platform-Tools kur ya da ANDROID_HOME ayarla.' }
$adb = "$sdk\platform-tools\adb.exe"
if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = $sdk }
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = "$env:ProgramFiles\Android\Android Studio\jbr" }
if (-not (Test-Path "$env:JAVA_HOME\bin\java.exe")) { throw "Java bulunamadı ($env:JAVA_HOME). Android Studio kur ya da JAVA_HOME ayarla." }
if (-not (Test-Path 'mobile\android\imza\etucep.keystore')) { throw 'İmza anahtarı yok (mobile\android\imza\etucep.keystore). Anahtarsız APK telefona kurulmaz.' }

$bagli = @(& $adb devices | Select-Object -Skip 1 | Where-Object { $_ -match '\tdevice$' })
if ($bagli.Count -eq 0) { throw 'Bağlı telefon yok. Kabloyu tak, USB hata ayıklamayı aç, telefondaki izin sorusunu onayla.' }
if ($bagli.Count -gt 1) { throw 'Birden çok cihaz bağlı. Yalnızca denemek istediğin telefonu bırak.' }

if (-not (Test-Path node_modules)) { npm install --no-audit --no-fund; if ($LASTEXITCODE) { throw 'npm install başarısız' } }
npm run mobil
if ($LASTEXITCODE) { throw 'Web içeriği hazırlanamadı' }
Push-Location mobile\android
try { .\gradlew.bat :app:assembleGithubRelease -q; if ($LASTEXITCODE) { throw 'APK derlenemedi' } } finally { Pop-Location }

& $adb install -r mobile\android\app\build\outputs\apk\github\release\app-github-release.apk
if ($LASTEXITCODE) { throw 'Kurulamadı. Telefonda daha yeni sürüm ya da başka imzalı bir kopya varsa önce onu kaldırman gerekir (uygulamadaki kayıtlı bilgiler silinir).' }
& $adb shell monkey -p $paket -c android.intent.category.LAUNCHER 1 | Out-Null
Write-Host "Kuruldu ve açıldı. Hata günlüğü: & '$adb' logcat -s EtuCep" -ForegroundColor Green
