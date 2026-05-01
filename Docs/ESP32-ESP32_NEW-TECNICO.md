# Documentacion tecnica de `ESP32/esp32_new.ino`

## 1. Proposito del firmware

`esp32_new.ino` implementa un servicio HTTP para control de 4 reles (bombas), con descubrimiento mDNS y API JSON compatible con la app Kona.

Adicionalmente:
- Habilita CORS abierto para consumo desde WebView Cordova.
- Publica metadatos de servicio por mDNS (`kona.local`, `_kona._tcp`).
- Mantiene logica de nivel (0-100) con traduccion a bombas activas.

## 2. Configuracion fija

- WiFi SSID: `Kona`
- WiFi password: `12345678`
- Host mDNS: `kona`
- Puerto HTTP: `80`
- Pines de rele: `{23, 22, 21, 19}`
- Logica electrica:
  - `RELE_ACTIVO = LOW`
  - `RELE_APAGADO = HIGH`

Esto implica reles activos en bajo (active-low).

## 3. Estado interno

Variables globales principales:

- `currentLevel` (`int`): nivel global de 0 a 100.
- `pumpState[4]` (`bool[]`): estado por bomba.
- `WebServer server(80)`: servidor embebido.

## 4. Servicios de red

### 4.1 WiFi

`setupWifi()`:
- Configura modo estacion (`WIFI_STA`).
- Desactiva sleep para estabilidad (`WiFi.setSleep(false)`).
- Intenta conexion hasta 30 s.
- Reporta IP por serial al conectar.

En `loop()`:
- Si pierde conexion, reintenta `WiFi.reconnect()` cada 8 segundos.

### 4.2 mDNS

`setupMdns()`:
- Inicia mDNS con hostname `kona` -> `kona.local`.
- Publica servicios:
  - `_kona._tcp` en puerto 80.
  - `_http._tcp` en puerto 80.
- Publica TXT records:
  - `device=kona`
  - `version=1`

Esto permite descubrimiento automatico desde la app.

## 5. API HTTP expuesta

Todos los endpoints responden en JSON y agregan encabezados CORS:

- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type`
- `Cache-Control: no-store`

### 5.1 `GET /kona-ping`

Respuesta:
```json
{ "device": "kona", "version": 1 }
```

Uso: handshake rapido de descubrimiento.

### 5.2 `GET /status`

Respuesta tipo:
```json
{
  "device": "kona",
  "version": 1,
  "level": 50,
  "pumps": [true, true, false, false]
}
```

Uso: sincronizar UI con estado real de relays.

### 5.3 `POST /set` (y `GET /set?val=NN` para compatibilidad)

Body esperado:
```json
{ "level": 0..100 }
```

Comportamiento:
- Clampa el nivel a `0..100`.
- Aplica mapeo de bombas:
  - `0` -> 0 bombas
  - `1..24` -> 1 bomba (regla de seguridad)
  - `25..49` -> 1 bomba
  - `50..74` -> 2 bombas
  - `75..99` -> 3 bombas
  - `100` -> 4 bombas

Respuesta: `statusJson()` actualizado.

Si falta `level`, responde `400 {"error":"missing level"}`.

### 5.4 `POST /pump`

Body esperado:
```json
{ "id": 0..3, "on": true|false }
```

Comportamiento:
- Valida `id`.
- Escribe rele individual (`writePump`).
- Recalcula `currentLevel = bombas_activas * 25`.

Errores:
- Falta `id` -> 400.
- Falta `on` -> 400.
- `id` fuera de rango -> 400.

### 5.5 `POST /off`

Apaga todas las bombas y fija `currentLevel = 0`.

### 5.6 Rutas no encontradas

`handleNotFound()` devuelve:
```json
{ "error": "not found" }
```
con HTTP 404.

## 6. Logica de control de bombas

Funciones clave:

- `writePump(idx, on)`:
  - Actualiza `pumpState[idx]`.
  - Ejecuta `digitalWrite` con logica active-low.

- `apagarTodo()`:
  - Recorre las 4 bombas y las apaga.
  - Reinicia nivel global.

- `aplicarNivel(nivel)`:
  - Normaliza rango 0..100.
  - Calcula bombas activas por tramos de 25%.
  - Activa de forma secuencial de bomba 0 a bomba 3.

## 7. Parseo JSON minimalista

El firmware no usa libreria JSON externa; parsea texto manualmente:

- `jsonGetInt(body, key, outValue)`:
  - Busca `"key": numero`.
- `jsonGetBool(body, key, outValue)`:
  - Acepta `true/false` o `0/1` via conversion numerica.

Ventajas:
- Menor huella de memoria.

Limitaciones:
- Parser basico (pensado para payloads simples y controlados por la app).
- No valida estructuras complejas.

## 8. Ciclo de vida del firmware

### `setup()`

1. Inicializa serial.
2. Configura reles en estado apagado seguro.
3. Conecta WiFi.
4. Publica mDNS.
5. Registra rutas HTTP.
6. Inicia servidor.

### `loop()`

1. Atiende clientes HTTP (`server.handleClient()`).
2. Vigila conectividad WiFi y reintenta cuando cae.

## 9. Compatibilidad con la app Kona

El firmware esta alineado con el cliente en `src/lib/network/esp32-client.ts` y estrategia de `discoverKona()`:

- Endpoint de ping esperado: `/kona-ping`.
- Respuesta identificadora: `device = "kona"`.
- Servicio mDNS coherente con descubrimiento `_kona._tcp`.
- Formato de estado y comandos compatible con UI (nivel + 4 bombas).

## 10. Consideraciones tecnicas y operativas

- Seguridad de red: no hay autenticacion en HTTP; depende de aislamiento por hotspot local.
- CORS abierto: intencional para uso desde WebView y pruebas rapidas.
- Puerto 80 fijo: simplifica cliente y descubrimiento.
- Active-low: cambiar hardware sin ajustar `RELE_ACTIVO/RELE_APAGADO` puede invertir logica.
