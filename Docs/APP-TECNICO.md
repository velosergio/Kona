# Documentacion tecnica de la app Kona

## 1. Objetivo del sistema

Kona es una aplicacion movil Android (React + Cordova) para controlar un equipo de 4 bombas mediante una ESP32 conectada al hotspot del telefono.

El sistema cubre:
- Descubrimiento automatico del dispositivo en red local.
- Control manual por UI (nivel y bombas).
- Control por voz offline con Vosk embebido.
- Sincronizacion de estado desde la ESP32 (polling periodico).

## 2. Stack y plataforma

- Frontend: React 19 + TypeScript + Vite 8.
- UI: Tailwind CSS v4 + componentes tipo shadcn/ui.
- Estado global: Zustand.
- Empaquetado movil: Cordova Android (`cordova-android` 15).
- Voz offline: plugin local `cordova-plugin-kona-vosk` (Android nativo + Vosk).
- Descubrimiento de red: `cordova-plugin-zeroconf` + fallback por escaneo HTTP.

## 3. Arquitectura logica

La app se organiza en capas:

1. **Presentacion (UI)**
   - Pantallas y componentes en `src/pages` y `src/components`.
   - La pantalla principal `Home` compone control circular, estado de conexion, grilla de bombas y control de voz.

2. **Aplicacion (Hooks)**
   - `useDiscovery`: busca la ESP32 y actualiza endpoint/estado de conexion.
   - `useEsp32`: encapsula llamadas HTTP (`status`, `setLevel`, `setPump`, `allOff`) y polling.

3. **Infraestructura de red**
   - `Esp32Client`: cliente HTTP tipado con timeout y parseo JSON.
   - `discoverKona`: estrategia de descubrimiento por hostname mDNS, Zeroconf y escaneo de subredes.

4. **Infraestructura de voz**
   - `vosk-backend` y `voice-engine`: inicializacion del backend, eventos, grammar dinamica e intenciones.

5. **Estado compartido**
   - Store Zustand `useKonaStore` con `baseUrl`, `ip`, `via`, `connection`, `status`, `lastError`.

## 4. Flujo de arranque (boot)

En `src/App.tsx` la app usa fases de boot:

1. **splash**
   - Muestra pantalla de marca una sola vez por sesion.

2. **installer**
   - En Cordova valida estado del modelo Vosk.
   - Si no esta instalado, descarga/instala (con progreso y estados).
   - Al finalizar fuerza recarga para levantar backend de voz listo.

3. **home**
   - Renderiza la pantalla operativa de control.
   - Activa descubrimiento de ESP32 y sincronizacion de estado.

En entorno web (`npm run dev`) salta directamente a `home` sin instalacion nativa de voz.

## 5. Descubrimiento del dispositivo

`discoverKona()` aplica una estrategia por etapas:

1. `GET http://kona.local/kona-ping` (resolucion por mDNS de red).
2. Exploracion Zeroconf del servicio `_kona._tcp` (plugin Cordova).
3. Escaneo concurrente de IPs en subredes comunes:
   - `192.168.43.x`
   - `192.168.137.x`
   - `192.168.1.x`
   - `192.168.0.x`
   - `10.0.0.x`
   - `172.20.10.x`

Cuando encuentra respuesta valida (`device: "kona"`), guarda `baseUrl` y cambia estado a `connected`.

## 6. Protocolo app <-> ESP32

Cliente en `src/lib/network/esp32-client.ts`:

- `GET /kona-ping`: handshake basico.
- `GET /status`: estado completo (`level`, `pumps`).
- `POST /set` `{ level }`: ajusta nivel global.
- `POST /pump` `{ id, on }`: controla bomba individual.
- `POST /off`: apagado total.

El hook `useEsp32` hace polling cada 5 segundos para mantener la UI sincronizada.

## 7. Control funcional en Home

La pantalla `Home` integra:

- **Estado de conexion**: feedback de busqueda/conexion/error.
- **Control circular de nivel**: pasos de 25% para mapear a 4 bombas.
- **Control por voz**: comandos interpretados por motor offline.
- **Grilla de bombas**: activacion individual por canal.
- **Panel de ayuda y grammar manager**: soporte operativo.

## 8. Voz offline (Vosk)

El backend de voz trabaja solo en Android Cordova:

- Usa modelo local (descargado o empaquetado como fallback).
- Emite eventos de progreso/estado/error durante instalacion.
- Interpreta frases en espanol a intenciones de control (nivel, subir/bajar, apagar, bombas).
- Puede actualizar grammar sin modificar binarios nativos.

## 9. Estado y resiliencia

- **Resiliencia de red**: timeout por request + reintentos naturales via polling y nuevo discovery.
- **Feedback de error**: `lastError` centralizado en store.
- **Desacople UI/red**: componentes no llaman `fetch` directo; todo pasa por hooks/cliente.
- **Compatibilidad Cordova/Web**: rutas condicionales para voz nativa segun entorno.

## 10. Requisitos de operacion

- Hotspot del telefono:
  - SSID: `Kona`
  - Password: `12345678`
  - Banda 2.4 GHz para compatibilidad tipica de ESP32.
- ESP32 con firmware compatible (`ESP32/esp32_new.ino`) y API HTTP activa.
- APK Android compilada con Cordova.
