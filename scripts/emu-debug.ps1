param(
    [string]$PackageName = "co.areandina.kona",
    [string]$ActivityName = ".MainActivity",
    [string]$LogFilter = "chromium|Cordova|KonaVosk|System.err|FATAL EXCEPTION"
)

$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $root

if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
    Write-Host "adb no esta disponible en PATH. Abre Android Studio o agrega platform-tools al PATH." -ForegroundColor Red
    exit 1
}

$lines = adb devices | Select-Object -Skip 1 | Where-Object { $_.Trim() -ne "" }
if (-not $lines -or $lines.Count -eq 0) {
    Write-Host "No hay dispositivos ADB conectados. Inicia un emulador primero." -ForegroundColor Red
    Write-Host "Tip: emulator -list-avds" -ForegroundColor Yellow
    Write-Host "     emulator -avd NOMBRE_AVD" -ForegroundColor Yellow
    exit 1
}

$deviceIds = @()
foreach ($line in $lines) {
    $parts = $line -split "\s+"
    if ($parts.Length -ge 2 -and $parts[1] -eq "device") {
        $deviceIds += $parts[0]
    }
}

if ($deviceIds.Count -eq 0) {
    Write-Host "ADB detecta dispositivos, pero ninguno esta en estado 'device'." -ForegroundColor Red
    exit 1
}

$targetDevice = $deviceIds | Where-Object { $_ -like "emulator-*" } | Select-Object -First 1
if (-not $targetDevice) {
    $targetDevice = $deviceIds[0]
    Write-Host "No se detecto emulador; se usara dispositivo '$targetDevice'." -ForegroundColor Yellow
}

Write-Host "Usando dispositivo: $targetDevice" -ForegroundColor Cyan
Write-Host "Compilando APK debug..." -ForegroundColor Cyan
npm run apk:debug

$apkPath = Join-Path $root "platforms\android\app\build\outputs\apk\debug\app-debug.apk"
if (-not (Test-Path $apkPath)) {
    Write-Host "No se encontro APK en: $apkPath" -ForegroundColor Red
    exit 1
}

Write-Host "Instalando APK..." -ForegroundColor Cyan
adb -s $targetDevice install -r $apkPath | Out-Host

Write-Host "Abriendo app..." -ForegroundColor Cyan
adb -s $targetDevice shell am start -n "$PackageName/$ActivityName" | Out-Host

Write-Host ""
Write-Host "Logcat filtrado (Ctrl + C para salir): $LogFilter" -ForegroundColor Green
adb -s $targetDevice logcat | Select-String -Pattern $LogFilter
