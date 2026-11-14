# Kona

App movil (React + Cordova) para controlar una ESP32 de control de bombas
sobre el hotspot del telefono. UI en shadcn + ElevenLabs UI, control circular
de potencia, comandos de voz offline (Vosk nativo), descubrimiento mDNS +
fallback de barrido, splash de marca y panel de ayuda.

## Stack

- React + TypeScript + Vite (build a `www/`)
- Tailwind v4 + shadcn/ui (estilo new-york)
- Componentes inspirados en ElevenLabs UI (`VoiceButton`, `LiveWaveform`)
- Biome 1.9 (linter y formatter, en lugar de ESLint/Prettier)
- Cordova Android (genera APK)
- Plugin Cordova propio `cordova-plugin-kona-vosk` que envuelve
  `com.alphacephei:vosk-android:0.3.75` para reconocimiento de voz offline en
  espanol con grammar dinamica.
- `cordova-plugin-zeroconf` para descubrimiento mDNS.
- ESP32: `ESP32/esp32_new.ino` con `ESPmDNS` (`kona.local`) y API JSON con CORS.

## Estructura

```
.
|-- ESP32/
|   |-- esp32_old.ino        (intacto, no se edita)
|   `-- esp32_new.ino        (firmware compatible con la app)
|-- public/
|   |-- kona.svg
|   `-- areandina.svg
|-- hooks/                   (Cordova: before_prepare, package.json CJS)
|-- src/
|   |-- components/          (UI: splash, control circular, voice, etc.)
|   |-- lib/
|   |   |-- voice/           (engine, grammar, intent parser, vosk-backend)
|   |   `-- network/         (discovery mDNS+scan, esp32-client)
|   |-- pages/home.tsx
|   |-- config/voice-grammar.json
|   |-- App.tsx
|   `-- main.tsx
|-- cordova-plugin-kona-vosk/
|   |-- plugin.xml
|   |-- www/kona-vosk.js
|   `-- src/android/
|       |-- KonaVoskPlugin.java
|       |-- build-extras.gradle
|       `-- assets/vosk-model-small-es/   (descargar con npm run fetch-model)
|-- scripts/fetch-vosk-model.ps1
|-- config.xml               (Cordova)
|-- vite.config.ts
|-- biome.json
`-- components.json          (shadcn)
```

## Comandos

```powershell
npm install                    # instala deps de la app React
npm run dev                    # desarrollo en navegador (sin Vosk, solo UI)
npm run build                  # compila a www/
npm run lint                   # Biome check
npm run fix                    # Biome autofix

npm run fetch-model            # descarga el modelo Vosk small espanol (39 MB)
npm run cordova:prepare        # build + cordova prepare android
npm run apk:debug              # build + cordova build android (APK debug)
npm run apk:release            # build + cordova build android --release
```

## Build del APK (paso a paso)

### Requisitos

- Node 20+ y npm 10+
- Java JDK 17 (Temurin recomendado)
- Android SDK + cmdline-tools (instala **API 36** y **build-tools 36.x**; Cordova 15
  exige `targetSdkVersion` >= 36 y debe coincidir con `compileSdkVersion`)
- Cordova CLI: `npm i -g cordova`
- Variables de entorno: `JAVA_HOME` y **`ANDROID_HOME`** (ruta al Android SDK).
  `ANDROID_SDK_ROOT` está **obsoleto**; Cordova puede mostrar esa línea como
  aviso si aún la tienes definida en Windows junto con `ANDROID_HOME`.

### Pasos

```powershell
# 1) Instalar dependencias del proyecto
npm install

# 2) Descargar modelo Vosk (~39 MB)
npm run fetch-model

# 3) Anadir plataforma Android (una sola vez)
cordova platform add android

# 4) Build de la web (Vite -> www/)
npm run build

# 5) Compilar APK debug
cordova build android

# El APK queda en:
#   platforms/android/app/build/outputs/apk/debug/app-debug.apk
```

Si Cordova no detecta los plugins declarados en `config.xml`, fuerza la
preparacion: `cordova prepare android`.

### Errores frecuentes

**`Could not load API for android project ... Api.js`**

Suele aparecer si en la raiz del repo tienes `"type": "module"` en `package.json`.
Node 20+ entonces trata `platforms/android/cordova/Api.js` (CommonJS) como ESM y
falla con `module is not defined`. **Este proyecto no declara `type: module` en la
raiz** a propósito: Vite sigue compilando igual y Cordova 15 puede cargar la API
durante `cordova platform add` (que llama a `prepare` interno sin el hook
`before_prepare`).

Además hay un hook `before_prepare` que escribe `platforms/android/package.json`
con `"type": "commonjs"` por si en el futuro vuelves a marcar la raiz como ESM:
solo arregla `cordova prepare` / `cordova build`, no el primer `prepare` interno
de `platform add`.

**`Cannot find module 'xcode'`, `'glob'` o `'fs.realpath'` al instalar plugins**

`cordova-plugin-zeroconf` arrastra `cordova-plugin-add-swift-support`; sus hooks
requieren esos paquetes npm aun en Windows. El plugin y sus dependencias ya estan
en `devDependencies`; ejecuta `npm install` en la raiz del proyecto y vuelve a
crear la plataforma con `cordova platform rm android` y `cordova platform add android`.

**`cordova\version` no se reconoce como un comando al usar `cordova prepare`**

Limitacion conocida en Windows: el hook `after_prepare` de
`cordova-plugin-add-swift-support` ejecuta `platforms/android/cordova/version`, que
no tiene `.bat` en cordova-android 15. Afecta a `cordova prepare` y a
`npm run cordova:prepare`; usa `cordova build android`, que prepara el proyecto sin
activar ese paso.

**`Could not find an installed version of Gradle`**

Cordova 15 necesita el comando **`gradle`** en el PATH la primera vez, para
generar el *Gradle wrapper* del proyecto Android.

- Opcion A (recomendada en este repo): usa **`npm run apk:debug`** o
  **`npm run apk:release`**. Eso ejecuta
  [`scripts/cordova-build.ps1`](scripts/cordova-build.ps1), que define
  `ANDROID_HOME` si falta y, si no hay Gradle instalado, descarga **Gradle 8.14.2**
  bajo [`.tools/`](.tools/) (ignorado por git, ~130 MB).
- Opcion B: instala Gradle tu mismo (por ejemplo desde
  [gradle.org/install](https://gradle.org/install)) y anade `bin` al PATH.
- Opcion C: instala **Android Studio**; aun asi suele hacer falta Gradle en PATH
  para Cordova, a menos que uses el script anterior.

Variables utiles en Windows (opcional, el script las infiere):

```powershell
[Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
```

## Avisos de Gradle (politica zero-warnings propios)

`npm run apk:debug` / `apk:release` corre al final
[`scripts/check-gradle-warnings.mjs`](scripts/check-gradle-warnings.mjs), que
parsea
[`platforms/android/build/reports/problems/problems-report.html`](platforms/android/build/reports/problems/problems-report.html)
y separa los avisos en:

- **Propios** (codigo del repo): `KonaVoskPlugin.java`, plugin Vosk,
  `app/build.gradle` regenerado, etc. **Deben quedar en 0**; si reaparecen, el
  comando falla con `exit 1`.
- **Upstream** (informativo, no fallan el build):
  - 4x `Declaring an 'is-' property with a Boolean type ...` -> AGP 8.10.1
    interno (`com.android.internal.application` -> `BuildType$AgpDecorated.isCrunchPngs`).
    Solo se eliminan al subir AGP; cordova-android 15 esta pinned a 8.10.1.
  - 2x `Note: Some input files use or override a deprecated API` -> CordovaLib
    (`CordovaActivity.java`). Apache lo arregla en cordova-android 16+.

Lo que SI corregimos en este repo:

- [`KonaVoskPlugin.java`](cordova-plugin-kona-vosk/src/android/KonaVoskPlugin.java)
  override deprecado `onRequestPermissionResult` migrado a
  `onRequestPermissionsResult`.
- [`hooks/before_compile/020-fix-gradle-syntax.js`](hooks/before_compile/020-fix-gradle-syntax.js)
  reescribe `platforms/android/app/build.gradle` (regenerado por Cordova) con
  la sintaxis `prop = valor` exigida por Gradle 8.14+.
- [`cordova-plugin-kona-vosk/src/android/build-extras.gradle`](cordova-plugin-kona-vosk/src/android/build-extras.gradle)
  usa `useLegacyPackaging = true` con asignacion explicita.

Reverificar manualmente:

```powershell
cd platforms\android
.\gradlew.bat assembleDebug --warning-mode all
cd ..\..
npm run check:gradle           # falla solo si hay avisos propios
npm run check:gradle:strict    # falla tambien si quedan upstream (auditoria)
```

## Hotspot del telefono (importante)

La ESP32 se conecta a una red WiFi configurada en duro:

| Campo    | Valor      |
|----------|------------|
| SSID     | `Kona`     |
| Password | `12345678` |
| Banda    | 2.4 GHz    |

En el telefono Android: Configuracion -> Hotspot personal -> nombre `Kona` y
password `12345678`. Mantener datos moviles activos para que el telefono y la
ESP32 puedan responder en la misma red.

## Comandos de voz

El motor usa Vosk nativo (Android) con grammar dinamica desde
`src/config/voice-grammar.json`. Editando ese JSON puedes cambiar las frases
sin tocar codigo nativo.

Ejemplos:

- "potencia 50"
- "sube" / "baja"
- "apagar todo"
- "encender bomba dos"
- "estado"

Los wake words ("kona", "ok kona") son opcionales; si los dices al inicio se
descartan antes del parser.

## Descubrimiento de la ESP32

Orden de busqueda:

1. `http://kona.local/kona-ping` (DNS de mDNS resuelto por la red).
2. mDNS via `cordova-plugin-zeroconf` buscando `_kona._tcp.local.` (3.5 s).
3. Barrido HTTP en paralelo de subnets comunes (192.168.43, 192.168.137,
   192.168.1, 192.168.0, 10.0.0, 172.20.10) probando `/kona-ping`.

El estado se publica en un store Zustand (`useKonaStore`) y se hace polling
cada 5 s al endpoint `/status`.

## API HTTP de la ESP32 (firmware nuevo)

| Endpoint     | Metodo | Body                       | Respuesta                                        |
|--------------|--------|----------------------------|--------------------------------------------------|
| `/kona-ping` | GET    | -                          | `{ "device":"kona", "version":1 }`               |
| `/status`    | GET    | -                          | `{ "level":N, "pumps":[bool x4], ... }`          |
| `/set`       | POST   | `{ "level": 0..100 }`      | status JSON                                      |
| `/pump`      | POST   | `{ "id": 0..3, "on": bool}`| status JSON                                      |
| `/off`       | POST   | -                          | status JSON                                      |

Todas responden con `Access-Control-Allow-Origin: *`.

## Plugin Cordova de voz

`cordova-plugin-kona-vosk` (en este mismo repo). Instalacion automatica via
`config.xml`:

```xml
<plugin name="cordova-plugin-kona-vosk" spec="./cordova-plugin-kona-vosk" />
```

API JS (`window.KonaVosk`):

```ts
KonaVosk.init()
KonaVosk.requestMicPermission()
KonaVosk.start(grammarArray)   // grammar opcional, si vacia usa modelo libre
KonaVosk.stop()
KonaVosk.destroy()
KonaVosk.on('partial' | 'result' | 'error' | 'state', cb)
```

El modelo va en `cordova-plugin-kona-vosk/src/android/assets/vosk-model-small-es/`
y se empaca con la APK. En tiempo de ejecucion `StorageService.unpack(...)` lo
extrae a almacenamiento interno.

## Limitaciones / notas

- Solo Android: el plugin Vosk usa el SDK nativo de Android; iOS requiere otro
  binding.
- En navegador (`npm run dev`) no hay reconocimiento de voz: la UI funciona
  con la API HTTP a la ESP32 si configuras manualmente `baseUrl` en el store.
- mDNS en Android 10+ a veces es lento; el barrido cubre ese caso.
- Tamano APK aprox 50-60 MB por el modelo Vosk small.
