// Kona ESP32 firmware - compatible con la app React/Cordova
// SSID hardcodeado: "Kona", password: "12345678"
// Anuncio mDNS: kona.local + servicio _kona._tcp en puerto 80
// API JSON con CORS abierto para la WebView de Cordova.

#include <WiFi.h>
#include <WebServer.h>
#include <ESPmDNS.h>

// --- CONFIGURACION ---
const char* WIFI_SSID = "Kona";
const char* WIFI_PASSWORD = "12345678";
const char* MDNS_HOSTNAME = "kona";
const uint16_t HTTP_PORT = 80;

// Pines rele (mismo orden que esp32_old.ino)
const int relePins[4] = {23, 22, 21, 19};
const int RELE_ACTIVO = LOW;   // releve activo en LOW
const int RELE_APAGADO = HIGH;

// --- ESTADO ---
WebServer server(HTTP_PORT);
int currentLevel = 0;          // 0..100
bool pumpState[4] = {false, false, false, false};

// --- HELPERS ---
void addCorsHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
  server.sendHeader("Cache-Control", "no-store");
}

void sendJson(int code, const String& body) {
  addCorsHeaders();
  server.send(code, "application/json", body);
}

String statusJson() {
  String out = "{\"device\":\"kona\",\"version\":1,\"level\":";
  out += currentLevel;
  out += ",\"pumps\":[";
  for (int i = 0; i < 4; i++) {
    out += pumpState[i] ? "true" : "false";
    if (i < 3) out += ",";
  }
  out += "]}";
  return out;
}

void writePump(int idx, bool on) {
  if (idx < 0 || idx >= 4) return;
  pumpState[idx] = on;
  digitalWrite(relePins[idx], on ? RELE_ACTIVO : RELE_APAGADO);
}

void apagarTodo() {
  for (int i = 0; i < 4; i++) writePump(i, false);
  currentLevel = 0;
}

// Mantiene la logica del firmware viejo: 1 bomba activa por cada 25%
void aplicarNivel(int nivel) {
  if (nivel < 0) nivel = 0;
  if (nivel > 100) nivel = 100;
  currentLevel = nivel;

  int bombasActivas = nivel / 25;
  if (nivel > 0 && nivel < 25) bombasActivas = 1; // safety: niveles bajos -> 1 bomba

  for (int i = 0; i < 4; i++) {
    writePump(i, i < bombasActivas);
  }
}

// Parser JSON minimo: extrae un valor numerico para una clave dada.
// Suficiente para los payloads simples que envia la app.
bool jsonGetInt(const String& body, const String& key, int& outValue) {
  String needle = "\"" + key + "\"";
  int pos = body.indexOf(needle);
  if (pos < 0) return false;
  pos = body.indexOf(':', pos);
  if (pos < 0) return false;
  pos++;
  while (pos < (int)body.length() && (body[pos] == ' ' || body[pos] == '\t')) pos++;
  int end = pos;
  bool found = false;
  while (end < (int)body.length() && (isDigit(body[end]) || body[end] == '-')) {
    end++;
    found = true;
  }
  if (!found) return false;
  outValue = body.substring(pos, end).toInt();
  return true;
}

bool jsonGetBool(const String& body, const String& key, bool& outValue) {
  String needle = "\"" + key + "\"";
  int pos = body.indexOf(needle);
  if (pos < 0) return false;
  pos = body.indexOf(':', pos);
  if (pos < 0) return false;
  pos++;
  while (pos < (int)body.length() && (body[pos] == ' ' || body[pos] == '\t')) pos++;
  if (body.startsWith("true", pos)) { outValue = true; return true; }
  if (body.startsWith("false", pos)) { outValue = false; return true; }
  int n = 0;
  if (jsonGetInt(body, key, n)) { outValue = n != 0; return true; }
  return false;
}

// --- HANDLERS ---
void handleOptions() {
  addCorsHeaders();
  server.send(204);
}

void handlePing() {
  sendJson(200, "{\"device\":\"kona\",\"version\":1}");
}

void handleStatus() {
  sendJson(200, statusJson());
}

void handleSet() {
  if (server.method() == HTTP_OPTIONS) { handleOptions(); return; }
  String body = server.hasArg("plain") ? server.arg("plain") : "";
  int level = -1;
  if (server.hasArg("val")) level = server.arg("val").toInt();
  if (!jsonGetInt(body, "level", level) && level < 0) {
    sendJson(400, "{\"error\":\"missing level\"}");
    return;
  }
  aplicarNivel(level);
  sendJson(200, statusJson());
}

void handlePump() {
  if (server.method() == HTTP_OPTIONS) { handleOptions(); return; }
  String body = server.hasArg("plain") ? server.arg("plain") : "";
  int id = -1;
  bool on = false;
  if (!jsonGetInt(body, "id", id)) { sendJson(400, "{\"error\":\"missing id\"}"); return; }
  if (!jsonGetBool(body, "on", on)) { sendJson(400, "{\"error\":\"missing on\"}"); return; }
  if (id < 0 || id > 3) { sendJson(400, "{\"error\":\"invalid id\"}"); return; }
  writePump(id, on);
  // recompute currentLevel approx (cada bomba activa = 25%)
  int active = 0;
  for (int i = 0; i < 4; i++) if (pumpState[i]) active++;
  currentLevel = active * 25;
  sendJson(200, statusJson());
}

void handleOff() {
  if (server.method() == HTTP_OPTIONS) { handleOptions(); return; }
  apagarTodo();
  sendJson(200, statusJson());
}

void handleNotFound() {
  if (server.method() == HTTP_OPTIONS) { handleOptions(); return; }
  sendJson(404, "{\"error\":\"not found\"}");
}

void setupRoutes() {
  server.on("/kona-ping", HTTP_GET, handlePing);
  server.on("/status", HTTP_GET, handleStatus);

  server.on("/set", HTTP_POST, handleSet);
  server.on("/set", HTTP_OPTIONS, handleOptions);
  server.on("/set", HTTP_GET, handleSet); // compat: ?val=NN

  server.on("/pump", HTTP_POST, handlePump);
  server.on("/pump", HTTP_OPTIONS, handleOptions);

  server.on("/off", HTTP_POST, handleOff);
  server.on("/off", HTTP_OPTIONS, handleOptions);

  server.onNotFound(handleNotFound);
}

void setupReles() {
  for (int i = 0; i < 4; i++) {
    pinMode(relePins[i], OUTPUT);
    digitalWrite(relePins[i], RELE_APAGADO);
  }
}

void setupWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("[Kona] Conectando a ");
  Serial.println(WIFI_SSID);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 30000UL) {
    delay(400);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[Kona] IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("[Kona] No se pudo conectar; reintentaremos en loop().");
  }
}

void setupMdns() {
  if (!MDNS.begin(MDNS_HOSTNAME)) {
    Serial.println("[Kona] mDNS error");
    return;
  }
  MDNS.addService("kona", "tcp", HTTP_PORT);
  MDNS.addService("http", "tcp", HTTP_PORT);
  MDNS.addServiceTxt("kona", "tcp", "device", "kona");
  MDNS.addServiceTxt("kona", "tcp", "version", "1");
  Serial.println("[Kona] mDNS publicado: kona.local");
}

void setup() {
  Serial.begin(115200);
  delay(50);
  Serial.println("\n[Kona] Boot");
  setupReles();
  setupWifi();
  setupMdns();
  setupRoutes();
  server.begin();
  Serial.println("[Kona] HTTP listo en :80");
}

void loop() {
  server.handleClient();
  if (WiFi.status() != WL_CONNECTED) {
    static unsigned long lastTry = 0;
    if (millis() - lastTry > 8000) {
      lastTry = millis();
      Serial.println("[Kona] Reintentando WiFi...");
      WiFi.reconnect();
    }
  }
}
