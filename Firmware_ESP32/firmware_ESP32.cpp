/**
 * MONITORAMENTO DE ENERGIA E NÍVEL DE ÁGUA - MINI ESTUFA
 * Versão LIMPA - SEM CREDENCIAIS
 * 
 * Sensores:
 * - PZEM-004T v3.0 (parâmetros elétricos)
 * - VL53L0X (nível de água - reservatório de 50cm)
 * 
 * INSTRUÇÕES:
 * 1. Copie este arquivo
 * 2. Preencha os campos com SUAS credenciais (marcados com "/// PREENCHER")
 * 3. Faça upload no ESP32
 */

#include <WiFi.h>
#include <Firebase_ESP_Client.h>
#include <addons/TokenHelper.h>
#include <NTPClient.h>
#include <WiFiUdp.h>
#include <PZEM004Tv30.h>
#include <Wire.h>
#include <VL53L0X.h>

// ========== ⚠️ PREENCHA COM SUAS CREDENCIAIS ⚠️ ==========
/// PREENCHER - WiFi
const char* WIFI_SSID = "SEU_WIFI_AQUI";           /// <--- COLOQUE SEU SSID
const char* WIFI_PASSWORD = "SUA_SENHA_AQUI";      /// <--- COLOQUE SUA SENHA

/// PREENCHER - Firebase
#define API_KEY "SUA_API_KEY_FIREBASE"             /// <--- COLE SUA API KEY
#define DATABASE_URL "https://seu-projeto.firebaseio.com"  /// <--- URL DO SEU BD
#define USER_EMAIL "seu-email@teste.com"           /// <--- EMAIL DO FIREBASE AUTH
#define USER_PASSWORD "sua-senha-auth"             /// <--- SENHA DO FIREBASE AUTH

/// PREENCHER - Email (opcional, pode deixar assim)
#define SMTP_SERVER "smtp.gmail.com"
#define SMTP_PORT 587
#define SENDER_EMAIL "seu-email@gmail.com"         /// <--- SEU EMAIL
#define SENDER_PASSWORD "sua-senha-app"            /// <--- SENHA DO APP
#define RECIPIENT_EMAIL "destinatario@gmail.com"   /// <--- EMAIL DESTINO
// ========================================================

// ========== CONFIGURAÇÃO DOS SENSORES ==========
#define PZEM_RX_PIN 16
#define PZEM_TX_PIN 17
#define PZEM_SERIAL Serial2
PZEM004Tv30 pzem(PZEM_SERIAL, PZEM_RX_PIN, PZEM_TX_PIN);

VL53L0X sensor;
#define RESERVATORIO_ALTURA_TOTAL 500  // 50.0 cm em mm

// ========== OBJETOS GLOBAIS ==========
FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;
WiFiUDP ntpUDP;
NTPClient timeClient(ntpUDP, "pool.ntp.org", -10800, 60000);

// ========== VARIÁVEIS DE CONTROLE ==========
bool firebaseOnline = false;
unsigned long ultimaLeituraSensores = 0;
const unsigned long INTERVALO_LEITURAS = 10000;  // 10 segundos
unsigned long ultimoHeartbeat = 0;
const unsigned long INTERVALO_HEARTBEAT = 10000;
unsigned long ultimoHistorico = 0;
const unsigned long INTERVALO_HISTORICO = 60000; // 1 minuto

// Variáveis para armazenar as últimas leituras
float ultimaTensao = 0;
float ultimaCorrente = 0;
float ultimaPotencia = 0;
float ultimaEnergia = 0;
float ultimaFrequencia = 0;
float ultimoFatorPotencia = 0;
int ultimaDistancia = 0;
int ultimoNivelAgua = 0;
float ultimoNivelPercentual = 0;
bool alertaNivelBaixo = false;

bool envioEmailHabilitado = true;
unsigned long ultimoEnvioEmail = 0;
const unsigned long INTERVALO_MINIMO_EMAIL = 3600000;

// ========== SETUP ==========
void setup() {
  Serial.begin(115200);
  delay(1000);
  
  Serial.println("\n\n==========================================");
  Serial.println("  MONITORAMENTO ENERGIA E NÍVEL DE ÁGUA");
  Serial.println("          MINI ESTUFA - UNIVESP");
  Serial.println("==========================================\n");
  
  // Verificar se as credenciais foram preenchidas
  verificarCredenciais();
  
  inicializarSensores();
  conectarWiFi();
  setupFirebase();
  timeClient.begin();
  
  Serial.println("\n✅ Sistema inicializado!");
  Serial.println("Comandos: e=email ON | d=email OFF | h=historico | s=status\n");
}

void verificarCredenciais() {
  if (String(WIFI_SSID) == "SEU_WIFI_AQUI") {
    Serial.println("⚠️ ATENÇÃO: Configure suas credenciais no início do arquivo!");
    Serial.println("   Procure por '/// PREENCHER' e coloque seus dados.\n");
  }
}

// ========== LOOP PRINCIPAL ==========
void loop() {
  verificarComandosSerial();
  verificarConexaoWiFi();
  verificarFirebase();
  
  if (firebaseOnline && millis() - ultimoHeartbeat >= INTERVALO_HEARTBEAT) {
    enviarHeartbeat();
    ultimoHeartbeat = millis();
  }
  
  if (millis() - ultimaLeituraSensores >= INTERVALO_LEITURAS) {
    realizarLeiturasCompletas();
    ultimaLeituraSensores = millis();
  }
  
  delay(100);
}

// ========== COMANDOS SERIAL ==========
void verificarComandosSerial() {
  if (Serial.available()) {
    char comando = Serial.read();
    
    if (comando == 'e' || comando == 'E') {
      envioEmailHabilitado = true;
      Serial.println("✅ Email HABILITADO");
    }
    else if (comando == 'd' || comando == 'D') {
      envioEmailHabilitado = false;
      Serial.println("❌ Email DESABILITADO");
    }
    else if (comando == 's' || comando == 'S') {
      exibirStatus();
    }
    else if (comando == 'h' || comando == 'H') {
      ultimoHistorico = 0;
      Serial.println("🔄 Histórico forçado na próxima leitura");
    }
  }
}

void exibirStatus() {
  Serial.println("\n=== STATUS ===");
  Serial.print("WiFi: "); Serial.println(WiFi.status() == WL_CONNECTED ? "Conectado" : "Desconectado");
  Serial.print("Firebase: "); Serial.println(firebaseOnline ? "Online" : "Offline");
  Serial.print("Email: "); Serial.println(envioEmailHabilitado ? "ON" : "OFF");
  Serial.print("Nível água: "); Serial.print(ultimoNivelPercentual); Serial.println("%");
  Serial.println("==============\n");
}

// ========== INICIALIZAÇÃO DOS SENSORES ==========
void inicializarSensores() {
  Serial.println("🔧 Inicializando sensores...");
  
  Serial.print("   PZEM-004T (GPIO16/17)... ");
  PZEM_SERIAL.begin(9600, SERIAL_8N1, PZEM_RX_PIN, PZEM_TX_PIN);
  uint8_t addr = pzem.readAddress();
  Serial.println(addr != 0 ? "OK!" : "FALHA! (pode funcionar mesmo assim)");
  
  Serial.print("   VL53L0X (I2C - GPIO21/22)... ");
  Wire.begin(21, 22);
  if (!sensor.init()) {
    Serial.println("FALHA!");
  } else {
    sensor.setTimeout(500);
    sensor.startContinuous();
    Serial.println("OK!");
  }
  Serial.println();
}

// ========== CONEXÃO WiFi ==========
void conectarWiFi() {
  Serial.print("📡 Conectando ao WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  
  int tentativas = 0;
  while (WiFi.status() != WL_CONNECTED && tentativas < 40) {
    delay(500);
    Serial.print(".");
    tentativas++;
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ WiFi conectado!");
    Serial.print("   IP: "); Serial.println(WiFi.localIP());
  } else {
    Serial.println("\n❌ Falha na conexão WiFi!");
  }
}

void verificarConexaoWiFi() {
  static unsigned long ultimaVerificacao = 0;
  if (millis() - ultimaVerificacao < 30000) return;
  ultimaVerificacao = millis();
  
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("⚠️ WiFi desconectado! Reconectando...");
    WiFi.reconnect();
  }
}

// ========== FIREBASE ==========
void setupFirebase() {
  Serial.print("🔐 Conectando ao Firebase... ");
  
  config.api_key = API_KEY;
  config.database_url = DATABASE_URL;
  auth.user.email = USER_EMAIL;
  auth.user.password = USER_PASSWORD;
  
  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);
  
  int tentativas = 0;
  while (!Firebase.ready() && tentativas < 30) {
    delay(500);
    tentativas++;
  }
  
  firebaseOnline = Firebase.ready();
  Serial.println(firebaseOnline ? "✅ Conectado!" : "❌ Falha!");
}

void verificarFirebase() {
  static unsigned long ultimaVerificacao = 0;
  if (millis() - ultimaVerificacao < 60000) return;
  ultimaVerificacao = millis();
  
  if (WiFi.status() == WL_CONNECTED && !firebaseOnline) {
    setupFirebase();
  }
}

// ========== LEITURA DOS SENSORES ==========
void realizarLeiturasCompletas() {
  Serial.println("\n📊 --- LEITURA ---");
  
  // PZEM-004T
  float voltage = pzem.voltage();
  if (!isnan(voltage)) { ultimaTensao = voltage; Serial.printf("   Tensão: %.1f V\n", voltage); }
  
  float current = pzem.current();
  if (!isnan(current)) { ultimaCorrente = current; Serial.printf("   Corrente: %.3f A\n", current); }
  
  float power = pzem.power();
  if (!isnan(power)) { ultimaPotencia = power; Serial.printf("   Potência: %.1f W\n", power); }
  
  float energy = pzem.energy();
  if (!isnan(energy)) { ultimaEnergia = energy; Serial.printf("   Energia: %.3f kWh\n", energy); }
  
  float frequency = pzem.frequency();
  if (!isnan(frequency)) { ultimaFrequencia = frequency; Serial.printf("   Frequência: %.1f Hz\n", frequency); }
  
  float pf = pzem.pf();
  if (!isnan(pf)) { ultimoFatorPotencia = pf; Serial.printf("   Fator Potência: %.2f\n", pf); }
  
  // VL53L0X
  int distancia = sensor.readRangeContinuousMillimeters();
  if (!sensor.timeoutOccurred()) {
    ultimaDistancia = distancia;
    int nivelAgua = RESERVATORIO_ALTURA_TOTAL - distancia;
    if (nivelAgua < 0) nivelAgua = 0;
    if (nivelAgua > RESERVATORIO_ALTURA_TOTAL) nivelAgua = RESERVATORIO_ALTURA_TOTAL;
    
    ultimoNivelAgua = nivelAgua;
    ultimoNivelPercentual = (nivelAgua * 100.0) / RESERVATORIO_ALTURA_TOTAL;
    
    Serial.printf("   Nível água: %.1f%% (%d mm)\n", ultimoNivelPercentual, nivelAgua);
    
    bool nivelBaixo = (ultimoNivelPercentual < 20.0);
    if (nivelBaixo && !alertaNivelBaixo) {
      alertaNivelBaixo = true;
      Serial.println("   ⚠️ ALERTA: Nível BAIXO!");
      if (envioEmailHabilitado) enviarAlertaEmail();
    } else if (!nivelBaixo && alertaNivelBaixo) {
      alertaNivelBaixo = false;
      Serial.println("   ✅ Nível normalizado");
    }
  }
  
  // Enviar para Firebase
  if (firebaseOnline && Firebase.ready()) {
    enviarLeiturasFirebase();
  }
  
  Serial.println("----------------------------------------\n");
}

// ========== ENVIO FIREBASE ==========
void enviarLeiturasFirebase() {
  timeClient.update();
  String timestamp = obterTimestamp();
  
  FirebaseJson leituras;
  leituras.set("tensao", ultimaTensao);
  leituras.set("corrente", ultimaCorrente);
  leituras.set("potencia", ultimaPotencia);
  leituras.set("energia", ultimaEnergia);
  leituras.set("frequencia", ultimaFrequencia);
  leituras.set("fator_potencia", ultimoFatorPotencia);
  leituras.set("distancia_agua", ultimaDistancia);
  leituras.set("nivel_agua_mm", ultimoNivelAgua);
  leituras.set("nivel_agua_percent", ultimoNivelPercentual);
  leituras.set("timestamp", timestamp);
  leituras.set("alerta_nivel_baixo", alertaNivelBaixo);
  
  if (Firebase.RTDB.setJSON(&fbdo, "/leituras/atuais", &leituras)) {
    Serial.print("📤 Dados enviados");
  } else {
    Serial.print("❌ Erro: ");
    Serial.print(fbdo.errorReason());
  }
  
  // Histórico
  if (millis() - ultimoHistorico >= INTERVALO_HISTORICO) {
    FirebaseJson historico;
    historico.set("timestamp", timestamp);
    historico.set("tensao", ultimaTensao);
    historico.set("corrente", ultimaCorrente);
    historico.set("potencia", ultimaPotencia);
    historico.set("energia", ultimaEnergia);
    historico.set("frequencia", ultimaFrequencia);
    historico.set("fator_potencia", ultimoFatorPotencia);
    historico.set("nivel_agua_percent", ultimoNivelPercentual);
    historico.set("alerta_nivel_baixo", alertaNivelBaixo);
    
    if (Firebase.RTDB.pushJSON(&fbdo, "/historico/energia", &historico)) {
      Serial.print(" | Histórico salvo");
    }
    ultimoHistorico = millis();
  }
  Serial.println();
}

// ========== HEARTBEAT ==========
void enviarHeartbeat() {
  if (!firebaseOnline || !Firebase.ready()) return;
  
  FirebaseJson status;
  status.set("estado", "online");
  status.set("timestamp", obterTimestamp());
  status.set("wifi_rssi", WiFi.RSSI());
  status.set("ultima_tensao", ultimaTensao);
  status.set("ultimo_nivel_agua", ultimoNivelAgua);
  
  Firebase.RTDB.setJSON(&fbdo, "/status/esp32", &status);
}

// ========== EMAIL (SIMULADO) ==========
void enviarAlertaEmail() {
  if (millis() - ultimoEnvioEmail < INTERVALO_MINIMO_EMAIL) {
    unsigned long minutosRestantes = (INTERVALO_MINIMO_EMAIL - (millis() - ultimoEnvioEmail)) / 60000;
    Serial.printf("⏳ Próximo email em %lu min\n", minutosRestantes);
    return;
  }
  
  Serial.println("\n📧 === EMAIL DE ALERTA ===");
  Serial.println("Para: " + String(RECIPIENT_EMAIL));
  Serial.println("Assunto: ⚠️ Nível de Água Baixo!");
  Serial.printf("Nível: %.1f%%\n", ultimoNivelPercentual);
  Serial.println("Reabasteça o reservatório!");
  Serial.println("========================\n");
  
  ultimoEnvioEmail = millis();
}

// ========== UTILITÁRIOS ==========
String obterTimestamp() {
  time_t rawTime = timeClient.getEpochTime();
  struct tm *timeInfo = localtime(&rawTime);
  
  char timestamp[25];
  sprintf(timestamp, "%04d-%02d-%02d %02d:%02d:%02d",
          timeInfo->tm_year + 1900,
          timeInfo->tm_mon + 1,
          timeInfo->tm_mday,
          timeInfo->tm_hour,
          timeInfo->tm_min,
          timeInfo->tm_sec);
  
  return String(timestamp);
}