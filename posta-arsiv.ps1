# Geri bildirim ve ders bilgisi postalarını bilgisayara kaydeder, sonra Gmail'in çöp kutusuna taşır (Gmail 30 gün sonra tamamen siler).
# Kayıtlar 6 ay sonra bu betik çalışınca silinir. Ekrana içerik yazılmaz.
#   .\posta-arsiv.ps1 -Deneme      yalnızca kaç posta olduğunu gösterir, hiçbir şeyi değiştirmez
#   .\posta-arsiv.ps1              kaydeder ve taşır
#   .\posta-arsiv.ps1 -HerHafta    kaydeder, taşır ve bundan sonra her pazartesi kendisi çalışır (durdurmak: -Durdur)
# İlk çalıştırmada Gmail adresin ve "uygulama şifren" sorulur (myaccount.google.com/apppasswords). Şifre bu Windows hesabına özel şifreli saklanır.
param([string]$Klasor = 'D:\ETU Ortam Postalar', [switch]$Deneme, [switch]$HerHafta, [switch]$Durdur, [switch]$SifreyiUnut)
$ErrorActionPreference = 'Stop'
$gorev = 'ETU Ortam posta arsivi'
$kasa = Join-Path $env:LOCALAPPDATA 'EtuOrtamPostaArsiv\giris.xml'
if ($Durdur) { Unregister-ScheduledTask -TaskName $gorev -Confirm:$false; Write-Host 'Haftalık çalışma durduruldu.'; return }
if ($SifreyiUnut) { if (Test-Path $kasa) { Remove-Item $kasa }; Write-Host 'Kayıtlı giriş silindi.'; return }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js bulunamadı.' }

if (Test-Path $kasa) { $giris = Import-Clixml $kasa }
else {
  $giris = Get-Credential -Message 'Gmail adresin ve 16 harfli uygulama şifren'
  New-Item -ItemType Directory -Force (Split-Path $kasa) | Out-Null
  $giris | Export-Clixml $kasa
}
$arg = @((Join-Path $PSScriptRoot 'scripts\posta-arsiv.mjs')); if ($Deneme) { $arg += '--deneme' }
try {
  $env:POSTA_ADRES = $giris.UserName; $env:POSTA_SIFRE = $giris.GetNetworkCredential().Password; $env:POSTA_KLASOR = $Klasor
  & node @arg
  $kod = $LASTEXITCODE
} finally { Remove-Item Env:POSTA_ADRES, Env:POSTA_SIFRE, Env:POSTA_KLASOR -ErrorAction SilentlyContinue }
if ($kod -eq 2) { Remove-Item $kasa; Write-Host 'Giriş kabul edilmedi, kayıt silindi. Yeniden çalıştırıp uygulama şifresini yaz (normal Gmail şifren olmaz).' }
if ($kod) { exit $kod }

if ($HerHafta -and -not $Deneme) {
  $is = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Klasor `"$Klasor`""
  $zaman = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At '20:00'
  Register-ScheduledTask -TaskName $gorev -Action $is -Trigger $zaman -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -Force | Out-Null
  Write-Host 'Bundan sonra her pazartesi 20.00''de çalışır.'
}
