#include <WiFi.h>
#include <WebServer.h>

const char* ssid = "Convergencia";
const char* password = "12345678";

WebServer server(80);

// Pines relé
int relePins[4] = {23, 22, 21, 19};

void apagarTodo() {
  for (int i = 0; i < 4; i++) {
    digitalWrite(relePins[i], HIGH); // relé apagado (LOW activo en muchos módulos)
  }
}

void controlarBombas(int nivel) {
  apagarTodo();

  int bombasActivas = nivel / 25;

  for (int i = 0; i < bombasActivas; i++) {
    digitalWrite(relePins[i], LOW); // activar relé
  }
}

void handleRoot() {
  String html = R"rawliteral(
  <!DOCTYPE html>
  <html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>
      body { font-family: Arial; text-align: center; }
      input[type=range] { width: 80%; }
    </style>
  </head>
  <body>
    <h2>Control de Bombas</h2>
    <input type="range" min="0" max="100" value="0" step="25" onchange="enviar(this.value)">
    <p id="valor">0%</p>

    <script>
      function enviar(val) {
        document.getElementById("valor").innerText = val + "%";
        fetch("/set?val=" + val);
      }
    </script>
  </body>
  </html>
  )rawliteral";

  server.send(200, "text/html", html);
}

void handleSet() {
  if (server.hasArg("val")) {
    int valor = server.arg("val").toInt();
    controlarBombas(valor);
  }
  server.send(200, "text/plain", "OK");
}

void setup() {
  Serial.begin(115200);

  for (int i = 0; i < 4; i++) {
    pinMode(relePins[i], OUTPUT);
  }

  apagarTodo();

  WiFi.begin(ssid, password);
  Serial.print("Conectando");

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println("\nConectado!");
  Serial.println(WiFi.localIP());

  server.on("/", handleRoot);
  server.on("/set", handleSet);

  server.begin();
}

void loop() {
  server.handleClient();
}
