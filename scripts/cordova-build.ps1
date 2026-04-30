# Build web + APK con entorno Android y Gradle listos para Cordova 15.
param(
    [switch]$Release,
    [switch]$SkipWebBuild
)

$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $root

# SDK (Cordova recomienda ANDROID_HOME)
if (-not $env:ANDROID_HOME) {
    $sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
    if (Test-Path $sdk) {
        $env:ANDROID_HOME = $sdk
        Write-Host "ANDROID_HOME=$env:ANDROID_HOME" -ForegroundColor DarkGray
    }
}

if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) {
    Write-Host "No se encontro Android SDK. Instala Android Studio o cmdline-tools y define ANDROID_HOME." -ForegroundColor Red
    exit 1
}

# Dot-source: bootstrap modifica $env:Path en este proceso
. (Join-Path $PSScriptRoot "bootstrap-gradle.ps1")
if (-not (Get-Command gradle -ErrorAction SilentlyContinue)) {
    Write-Host "Gradle no disponible tras bootstrap." -ForegroundColor Red
    exit 1
}

if (-not $SkipWebBuild) {
    npm run build
}

if ($Release) {
    cordova build android --release @args
} else {
    cordova build android @args
}
