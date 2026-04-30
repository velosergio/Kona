# Descarga Gradle localmente si no hay comando "gradle" en PATH.
# Version alineada con cordova-android (cdv-gradle-config-defaults.json).
param(
    [string]$Version = "8.14.2"
)

$ErrorActionPreference = "Stop"

if (Get-Command gradle -ErrorAction SilentlyContinue) {
    Write-Host "Gradle ya esta en PATH: $(Get-Command gradle | Select-Object -ExpandProperty Source)" -ForegroundColor Green
    return
}

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$toolsDir = Join-Path $root ".tools"
$gradleHome = Join-Path $toolsDir "gradle-$Version"
$gradleBat = Join-Path $gradleHome "bin\gradle.bat"

if (Test-Path $gradleBat) {
    Write-Host "Usando Gradle local: $gradleHome" -ForegroundColor Green
    $env:Path = "$(Join-Path $gradleHome 'bin');$env:Path"
    return
}

New-Item -ItemType Directory -Path $toolsDir -Force | Out-Null
$zipName = "gradle-$Version-bin.zip"
$zipPath = Join-Path $env:TEMP $zipName
$url = "https://services.gradle.org/distributions/$zipName"

Write-Host "Descargando Gradle $Version (~130 MB)..." -ForegroundColor Cyan
Write-Host "  $url"
Invoke-WebRequest -Uri $url -OutFile $zipPath -UseBasicParsing

Write-Host "Extrayendo en $toolsDir ..." -ForegroundColor Cyan
Expand-Archive -Path $zipPath -DestinationPath $toolsDir -Force
Remove-Item -Force $zipPath

if (-not (Test-Path $gradleBat)) {
    throw "No se encontro $gradleBat tras extraer. Revisa la version o la descarga."
}

$env:Path = "$(Join-Path $gradleHome 'bin');$env:Path"
Write-Host "Gradle listo: $gradleBat" -ForegroundColor Green
