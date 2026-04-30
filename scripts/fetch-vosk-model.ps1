param(
    [string]$Model = "vosk-model-small-es-0.42",
    [string]$Url = "https://alphacephei.com/vosk/models/vosk-model-small-es-0.42.zip"
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$pluginAssets = Join-Path $root "cordova-plugin-kona-vosk\src\android\assets"
$target = Join-Path $pluginAssets "vosk-model-small-es"
$tmpZip = Join-Path $env:TEMP "$Model.zip"
$tmpExtract = Join-Path $env:TEMP "kona-vosk-extract"

Write-Host "==> Descargando modelo Vosk small espanol (~39 MB)..." -ForegroundColor Cyan
Write-Host "    URL: $Url"

if (-not (Test-Path $pluginAssets)) {
    New-Item -ItemType Directory -Path $pluginAssets -Force | Out-Null
}

if (Test-Path $target) {
    Write-Host "    Eliminando modelo previo en $target"
    Remove-Item -Recurse -Force $target
}

if (Test-Path $tmpZip) { Remove-Item -Force $tmpZip }
if (Test-Path $tmpExtract) { Remove-Item -Recurse -Force $tmpExtract }

Invoke-WebRequest -Uri $Url -OutFile $tmpZip
Write-Host "==> Descomprimiendo..." -ForegroundColor Cyan
Expand-Archive -Path $tmpZip -DestinationPath $tmpExtract -Force

$extracted = Get-ChildItem -Path $tmpExtract -Directory | Select-Object -First 1
if (-not $extracted) {
    throw "No se encontro carpeta extraida en $tmpExtract"
}

Move-Item -Path $extracted.FullName -Destination $target

Remove-Item -Force $tmpZip
Remove-Item -Recurse -Force $tmpExtract

Write-Host "==> Modelo listo en: $target" -ForegroundColor Green
Write-Host "    El plugin Cordova lo empacara automaticamente en assets/" -ForegroundColor Green
