/**
 * MONITORAMENTO DE ENERGIA E NÍVEL DE ÁGUA
 * UNIVESP - PI 5
 * 
 * Dashboard para visualização de dados do Firebase Realtime Database
 */

// ============================================
// VARIÁVEIS GLOBAIS
// ============================================
let app, db, auth;
let esp32Online = false;
let todosRegistros = [];
let consumoChart, potenciaChart, consumoMensalChart;
let periodoConsumo = 'dia';
let periodoPotencia = 'dia';
let ALTURA_RESERVATORIO = 500; // Será atualizado via config

// ============================================
// INICIALIZAÇÃO
// ============================================
async function initFirebase() {
  try {
    // Tentar carregar configuração do arquivo config.js
    if (typeof FIREBASE_CONFIG !== 'undefined') {
      ALTURA_RESERVATORIO = RESERVATORIO_CONFIG?.alturaTotal || 500;
      
      const { initializeApp } = await import("https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js");
      const { getDatabase, ref, onValue, get, remove } = await import("https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js");
      const { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } = await import("https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js");
      
      app = initializeApp(FIREBASE_CONFIG);
      db = getDatabase(app);
      auth = getAuth(app);
      
      // Login automático
      await signInWithEmailAndPassword(auth, AUTH_CONFIG.email, AUTH_CONFIG.password);
      return true;
    } else {
      console.error("Arquivo config.js não encontrado!");
      showConfigError();
      return false;
    }
  } catch (error) {
    console.error("Erro ao inicializar Firebase:", error);
    showFirebaseError(error.message);
    return false;
  }
}

function showConfigError() {
  const container = document.getElementById("login-container");
  if (container) {
    container.innerHTML = `
      <div class="login-card">
        <div class="login-header">
          <h2>⚠️ Erro de Configuração</h2>
        </div>
        <div class="alert alert-danger">
          <strong>Arquivo config.js não encontrado!</strong><br><br>
          <p>Por favor, siga os passos:</p>
          <ol class="text-start">
            <li>Copie o arquivo <code>config.example.js</code> para <code>config.js</code></li>
            <li>Preencha com suas credenciais do Firebase</li>
            <li>Recarregue a página</li>
          </ol>
        </div>
        <div class="mt-3">
          <p class="text-muted small">UNIVESP - Projeto Integrador 5</p>
        </div>
      </div>
    `;
  }
}

function showFirebaseError(message) {
  const container = document.getElementById("login-container");
  if (container) {
    container.innerHTML = `
      <div class="login-card">
        <div class="login-header">
          <h2>⚠️ Erro de Conexão</h2>
        </div>
        <div class="alert alert-danger">
          <strong>Erro ao conectar ao Firebase:</strong><br>
          <p>${message}</p>
          <hr>
          <p>Verifique suas credenciais no arquivo <code>config.js</code></p>
        </div>
      </div>
    `;
  }
}

// ============================================
// STATUS ESP32
// ============================================
async function checkESP32Status() {
  if (!db) return;
  
  try {
    const { get, ref } = await import("https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js");
    const snapshot = await get(ref(db, "/status/esp32"));
    
    if (snapshot.exists()) {
      const data = snapshot.val();
      const diffSeconds = (new Date() - new Date(data.timestamp)) / 1000;
      esp32Online = (diffSeconds < 30);
    } else {
      esp32Online = false;
    }
    
    const el = document.getElementById("status-esp32");
    const text = document.getElementById("status-esp32-text");
    const ind = el?.querySelector('.status-indicator');
    
    if (esp32Online) {
      el.className = "status-esp32-container status-esp32-online";
      if (ind) ind.className = "status-indicator status-online";
      if (text) text.textContent = "ESP32: Online";
    } else {
      el.className = "status-esp32-container status-esp32-offline";
      if (ind) ind.className = "status-indicator status-offline";
      if (text) text.textContent = "ESP32: Offline";
    }
  } catch (error) {
    console.error("Erro ao verificar ESP32:", error);
    esp32Online = false;
  }
}

// ============================================
// LEITURAS EM TEMPO REAL
// ============================================
function setupRealTimeListeners() {
  if (!db) return;
  
  const { ref, onValue } = requireFirebase();
  
  onValue(ref(db, '/leituras/atuais'), (snapshot) => {
    if (snapshot.exists()) {
      const data = snapshot.val();
      
      // Atualizar valores na tela
      updateElectricalValues(data);
      updateWaterLevel(data);
      updateTimestamp(data);
    }
  });
}

function requireFirebase() {
  // Função helper para importar dinamicamente
  return {
    ref: (db, path) => ({ db, path }),
    onValue: () => {}
  };
}

function updateElectricalValues(data) {
  const tensao = document.getElementById('tensao');
  const corrente = document.getElementById('corrente');
  const potencia = document.getElementById('potencia');
  const energia = document.getElementById('energia');
  const frequencia = document.getElementById('frequencia');
  const fatorPotencia = document.getElementById('fator-potencia-val');
  const fpBadge = document.getElementById('fp-badge-compact');
  const potAparente = document.getElementById('pot-aparente');
  
  if (tensao) tensao.textContent = (data.tensao || 0).toFixed(1);
  if (corrente) corrente.textContent = (data.corrente || 0).toFixed(3);
  if (potencia) potencia.textContent = (data.potencia || 0).toFixed(1);
  if (energia) energia.textContent = (data.energia || 0).toFixed(3);
  if (frequencia) frequencia.textContent = (data.frequencia || 0).toFixed(1);
  
  const fp = (data.fator_potencia || 0.95).toFixed(2);
  if (fatorPotencia) fatorPotencia.textContent = fp;
  if (fpBadge) fpBadge.innerHTML = `FP: ${fp}`;
  
  if (potAparente) {
    potAparente.textContent = ((data.tensao || 0) * (data.corrente || 0)).toFixed(1);
  }
  
  // Barra de progresso da tensão
  const tensaoPercent = Math.min(100, ((data.tensao || 0) / 254) * 100);
  const tensaoBar = document.getElementById('tensao-bar');
  if (tensaoBar) tensaoBar.style.width = tensaoPercent + '%';
}

function updateWaterLevel(data) {
  const nivelAguaMm = data.nivel_agua_mm || 0;
  const nivelPercent = (nivelAguaMm * 100) / ALTURA_RESERVATORIO;
  
  const nivelPercentBadge = document.getElementById('nivel-percentual-badge');
  const waterFill = document.getElementById('water-fill');
  const waterLevelText = document.getElementById('water-level-text');
  const nivelAguaMmSpan = document.getElementById('nivel-agua-mm');
  
  if (nivelPercentBadge) {
    nivelPercentBadge.textContent = nivelPercent.toFixed(1) + '%';
  }
  
  if (waterFill) {
    waterFill.style.height = nivelPercent + '%';
  }
  
  if (waterLevelText) {
    waterLevelText.textContent = nivelPercent.toFixed(1) + '%';
  }
  
  if (nivelAguaMmSpan) {
    nivelAguaMmSpan.textContent = nivelAguaMm;
  }
  
  // Alerta visual para nível baixo
  if (nivelPercent < 20) {
    if (waterFill) waterFill.classList.add('water-level-warning');
    if (nivelPercentBadge) nivelPercentBadge.className = 'badge bg-danger rounded-pill';
  } else {
    if (waterFill) waterFill.classList.remove('water-level-warning');
    if (nivelPercentBadge) nivelPercentBadge.className = 'badge bg-primary rounded-pill';
  }
}

function updateTimestamp(data) {
  const ultimaAtualizacao = document.getElementById('ultima-atualizacao');
  const ultimaLeituraHorario = document.getElementById('ultima-leitura-horario');
  
  if (data.timestamp) {
    if (ultimaAtualizacao) ultimaAtualizacao.textContent = `Última: ${data.timestamp}`;
    if (ultimaLeituraHorario) {
      ultimaLeituraHorario.textContent = new Date(data.timestamp).toLocaleTimeString();
    }
  }
}

// ============================================
// CARREGAMENTO DE HISTÓRICO
// ============================================
async function carregarHistorico() {
  if (!db) return;
  
  try {
    const { get, ref } = await import("https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js");
    const snapshot = await get(ref(db, '/historico/energia'));
    
    if (snapshot.exists()) {
      todosRegistros = [];
      snapshot.forEach(child => {
        todosRegistros.push({ id: child.key, ...child.val() });
      });
      
      // Ordenar por timestamp
      todosRegistros.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
      
      // Calcular consumo real
      let ultimaEnergia = 0;
      for (let i = 0; i < todosRegistros.length; i++) {
        const reg = todosRegistros[i];
        const energiaAtual = reg.energia || 0;
        reg.consumo_real = (i === 0 || energiaAtual < ultimaEnergia) ? 0 : energiaAtual - ultimaEnergia;
        ultimaEnergia = energiaAtual;
      }
      
      // Atualizar tabelas
      atualizarTabelaPrincipal();
      atualizarTabelaHistoricoCompleto();
      
      // Atualizar gráficos e stats
      atualizarGraficos();
      atualizarDashboardStats();
      calcularCustos();
    }
  } catch (error) {
    console.error("Erro ao carregar histórico:", error);
  }
}

function atualizarTabelaPrincipal() {
  const tabelaPrincipal = document.getElementById('tabela-historico');
  if (!tabelaPrincipal) return;
  
  tabelaPrincipal.innerHTML = '';
  const ultimosRegistros = todosRegistros.slice(-10).reverse();
  
  ultimosRegistros.forEach(item => {
    let nivelPercent = item.nivel_agua_percent || 
                      ((item.nivel_agua_mm || 0) * 100 / ALTURA_RESERVATORIO);
    const nivelClass = nivelPercent < 20 ? 'badge-critical' : 'badge-normal';
    
    tabelaPrincipal.innerHTML += `
      <tr>
        <td>${item.timestamp || '--'}</td>
        <td>${(item.tensao || 0).toFixed(1)}</td>
        <td>${(item.corrente || 0).toFixed(3)}</td>
        <td>${(item.potencia || 0).toFixed(1)}</td>
        <td>${(item.energia || 0).toFixed(3)}</td>
        <td><span class="${nivelClass}">${nivelPercent.toFixed(1)}%</span></td>
      </tr>
    `;
  });
}

function atualizarTabelaHistoricoCompleto() {
  const historyTbody = document.getElementById('full-history-tbody');
  if (!historyTbody) return;
  
  historyTbody.innerHTML = '';
  const registrosReversos = [...todosRegistros].reverse();
  
  registrosReversos.forEach(reg => {
    let nivelPercent = reg.nivel_agua_percent ?? 
                      ((reg.nivel_agua_mm || 0) * 100 / ALTURA_RESERVATORIO);
    const nivelClass = nivelPercent < 20 ? 'badge-critical' : 'badge-normal';
    
    historyTbody.innerHTML += `
      <tr>
        <td>${reg.timestamp || '--'}</td>
        <td>${(reg.tensao || 0).toFixed(1)}</td>
        <td>${(reg.corrente || 0).toFixed(3)}</td>
        <td>${(reg.potencia || 0).toFixed(1)}</td>
        <td>${(reg.energia || 0).toFixed(3)}</td>
        <td><span class="${nivelClass}">${nivelPercent.toFixed(1)}%</span></td>
      </tr>
    `;
  });
}

// ============================================
// GRÁFICOS
// ============================================
function calcularConsumoPorPeriodo(dados, periodo) {
  const grupos = {};
  
  dados.forEach(reg => {
    if (!reg.consumo_real) return;
    const data = new Date(reg.timestamp);
    let key;
    
    if (periodo === 'dia') {
      key = data.toISOString().split('T')[0];
    } else if (periodo === 'hora') {
      key = `${data.toISOString().split('T')[0]} ${data.getHours()}:00`;
    } else if (periodo === 'semana') {
      const weekNum = Math.ceil(data.getDate() / 7);
      key = `${data.getFullYear()}-${data.getMonth() + 1}-S${weekNum}`;
    } else {
      key = `${data.getFullYear()}-${data.getMonth() + 1}`;
    }
    
    grupos[key] = (grupos[key] || 0) + reg.consumo_real;
  });
  
  const labels = Object.keys(grupos).sort();
  return { labels, valores: labels.map(l => grupos[l]) };
}

function calcularPotenciaPorPeriodo(dados, periodo) {
  const grupos = {};
  
  dados.forEach(reg => {
    const data = new Date(reg.timestamp);
    let key;
    
    if (periodo === 'dia') {
      key = data.toISOString().split('T')[0];
    } else if (periodo === 'hora') {
      key = `${data.toISOString().split('T')[0]} ${data.getHours()}:00`;
    } else if (periodo === 'semana') {
      const weekNum = Math.ceil(data.getDate() / 7);
      key = `${data.getFullYear()}-${data.getMonth() + 1}-S${weekNum}`;
    } else {
      key = `${data.getFullYear()}-${data.getMonth() + 1}`;
    }
    
    if (!grupos[key]) {
      grupos[key] = { soma: 0, count: 0 };
    }
    grupos[key].soma += (reg.potencia || 0);
    grupos[key].count++;
  });
  
  const labels = Object.keys(grupos).sort();
  return { labels, valores: labels.map(l => grupos[l].soma / grupos[l].count) };
}

function atualizarGraficos() {
  if (!todosRegistros.length) return;
  
  // Gráfico de Consumo
  const consumoData = calcularConsumoPorPeriodo(todosRegistros, periodoConsumo);
  const consumoCanvas = document.getElementById('consumo-chart');
  
  if (consumoCanvas) {
    if (consumoChart) consumoChart.destroy();
    consumoChart = new Chart(consumoCanvas, {
      type: 'bar',
      data: {
        labels: consumoData.labels.slice(-14),
        datasets: [{
          label: 'Consumo (kWh)',
          data: consumoData.valores.slice(-14),
          backgroundColor: '#4361ee',
          borderRadius: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true
      }
    });
  }
  
  // Gráfico de Potência
  const potenciaData = calcularPotenciaPorPeriodo(todosRegistros, periodoPotencia);
  const potenciaCanvas = document.getElementById('potencia-chart');
  
  if (potenciaCanvas) {
    if (potenciaChart) potenciaChart.destroy();
    potenciaChart = new Chart(potenciaCanvas, {
      type: 'line',
      data: {
        labels: potenciaData.labels.slice(-14),
        datasets: [{
          label: 'Potência Média (W)',
          data: potenciaData.valores.slice(-14),
          borderColor: '#06d6a0',
          backgroundColor: 'rgba(6,214,160,0.1)',
          fill: true,
          tension: 0.3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true
      }
    });
  }
  
  // Gráfico Mensal
  const consumoMensal = calcularConsumoPorPeriodo(todosRegistros, 'mes');
  const mensalCanvas = document.getElementById('consumo-mensal-chart');
  
  if (mensalCanvas) {
    if (consumoMensalChart) consumoMensalChart.destroy();
    consumoMensalChart = new Chart(mensalCanvas, {
      type: 'bar',
      data: {
        labels: consumoMensal.labels,
        datasets: [{
          label: 'Consumo (kWh)',
          data: consumoMensal.valores,
          backgroundColor: '#06d6a0'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true
      }
    });
  }
  
  // Atualizar KPIs
  const consumoTotalReal = todosRegistros.reduce((s, r) => s + (r.consumo_real || 0), 0);
  const mediaPotencia = (todosRegistros.reduce((s, r) => s + (r.potencia || 0), 0) / todosRegistros.length).toFixed(1);
  const maxPotencia = Math.max(...todosRegistros.map(r => r.potencia || 0)).toFixed(1);
  const totalHoras = (todosRegistros.length * 0.0167).toFixed(1);
  
  const consumoTotalEl = document.getElementById('consumo-total-real');
  const mediaPotenciaEl = document.getElementById('media-potencia');
  const maxPotenciaEl = document.getElementById('max-potencia');
  const totalHorasEl = document.getElementById('total-horas');
  
  if (consumoTotalEl) consumoTotalEl.textContent = consumoTotalReal.toFixed(3);
  if (mediaPotenciaEl) mediaPotenciaEl.textContent = mediaPotencia;
  if (maxPotenciaEl) maxPotenciaEl.textContent = maxPotencia;
  if (totalHorasEl) totalHorasEl.textContent = totalHoras;
}

// ============================================
// CÁLCULO DE CUSTOS
// ============================================
function calcularCustos() {
  if (!todosRegistros.length) return;
  
  const te = parseFloat(document.getElementById('tarifa-te')?.value) || 0;
  const tusd = parseFloat(document.getElementById('tarifa-tusd')?.value) || 0;
  const bandeira = parseFloat(document.getElementById('bandeira')?.value) || 0;
  const tarifaTotal = te + tusd + bandeira;
  
  const tarifaAtualSpan = document.getElementById('tarifa-atual');
  if (tarifaAtualSpan) tarifaAtualSpan.textContent = `R$ ${tarifaTotal.toFixed(3)}/kWh`;
  
  const consumoPorMes = {};
  let consumoTotalReal = 0;
  
  todosRegistros.forEach(reg => {
    const consumo = reg.consumo_real || 0;
    if (consumo > 0) {
      consumoTotalReal += consumo;
      const data = new Date(reg.timestamp);
      const mesKey = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
      consumoPorMes[mesKey] = (consumoPorMes[mesKey] || 0) + consumo;
    }
  });
  
  const custoTotal = consumoTotalReal * tarifaTotal;
  const custoTotalEl = document.getElementById('custo-total-real');
  if (custoTotalEl) custoTotalEl.textContent = `R$ ${custoTotal.toFixed(2)}`;
  
  const agora = new Date();
  const mesAtualKey = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
  const anoAtualKey = `${agora.getFullYear()}`;
  const consumoMesAtual = consumoPorMes[mesAtualKey] || 0;
  const consumoAnoAtual = Object.keys(consumoPorMes)
    .filter(k => k.startsWith(anoAtualKey))
    .reduce((s, k) => s + consumoPorMes[k], 0);
  
  const custoMesEl = document.getElementById('custo-mes-atual');
  const custoAnoEl = document.getElementById('custo-ano-atual');
  if (custoMesEl) custoMesEl.textContent = `R$ ${(consumoMesAtual * tarifaTotal).toFixed(2)}`;
  if (custoAnoEl) custoAnoEl.textContent = `R$ ${(consumoAnoAtual * tarifaTotal).toFixed(2)}`;
  
  const custosMensais = Object.values(consumoPorMes).map(c => c * tarifaTotal);
  const mediaMensal = custosMensais.reduce((s, v) => s + v, 0) / (custosMensais.length || 1);
  const maxMensal = Math.max(...custosMensais, 0);
  const projecaoAnual = mediaMensal * 12;
  const mediaDiaria = (consumoTotalReal / todosRegistros.length) * tarifaTotal * 60;
  
  const mediaMensalEl = document.getElementById('custo-media-mensal');
  const maxMensalEl = document.getElementById('custo-max-mes');
  const projecaoEl = document.getElementById('custo-projecao');
  const mediaDiariaEl = document.getElementById('custo-media-diaria');
  
  if (mediaMensalEl) mediaMensalEl.textContent = `R$ ${mediaMensal.toFixed(2)}`;
  if (maxMensalEl) maxMensalEl.textContent = `R$ ${maxMensal.toFixed(2)}`;
  if (projecaoEl) projecaoEl.textContent = `R$ ${projecaoAnual.toFixed(2)}`;
  if (mediaDiariaEl) mediaDiariaEl.textContent = `R$ ${mediaDiaria.toFixed(2)}`;
  
  atualizarDashboardStats();
}

function atualizarDashboardStats() {
  const consumoTotal = todosRegistros.reduce((s, r) => s + (r.consumo_real || 0), 0);
  const te = parseFloat(document.getElementById('tarifa-te')?.value) || 0;
  const tusd = parseFloat(document.getElementById('tarifa-tusd')?.value) || 0;
  const bandeira = parseFloat(document.getElementById('bandeira')?.value) || 0;
  const tarifaTotal = te + tusd + bandeira;
  const custoTotal = consumoTotal * tarifaTotal;
  
  const agora = new Date();
  const mesAtualKey = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
  const consumoMesAtual = todosRegistros.reduce((s, r) => {
    if (r.consumo_real && r.timestamp && r.timestamp.startsWith(mesAtualKey)) s += r.consumo_real;
    return s;
  }, 0);
  
  const mediaPotencia = todosRegistros.reduce((s, r) => s + (r.potencia || 0), 0) / (todosRegistros.length || 1);
  
  const consumoTotalEl = document.getElementById('dashboard-consumo-total');
  const custoTotalEl = document.getElementById('dashboard-custo-total');
  const custoMesEl = document.getElementById('dashboard-custo-mes');
  const potenciaMediaEl = document.getElementById('dashboard-potencia-media');
  
  if (consumoTotalEl) consumoTotalEl.textContent = consumoTotal.toFixed(3);
  if (custoTotalEl) custoTotalEl.textContent = `R$ ${custoTotal.toFixed(2)}`;
  if (custoMesEl) custoMesEl.textContent = `R$ ${(consumoMesAtual * tarifaTotal).toFixed(2)}`;
  if (potenciaMediaEl) potenciaMediaEl.textContent = `${Math.round(mediaPotencia)} W`;
}

// ============================================
// FUNÇÕES DE INTERFACE
// ============================================
window.refreshDataManual = function() {
  carregarHistorico();
  calcularCustos();
};

window.switchTab = function(tab) {
  // Esconder todas as tabs
  document.querySelectorAll('.tab-content').forEach(el => {
    el.style.display = 'none';
  });
  
  // Mostrar tab selecionada
  const tabElement = document.getElementById(`tab-${tab}`);
  if (tabElement) tabElement.style.display = 'block';
  
  // Atualizar botões ativos
  document.querySelectorAll('.nav-tab-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  event.target.classList.add('active');
  
  // Recarregar gráficos se necessário
  if (tab === 'analytics') {
    setTimeout(() => {
      atualizarGraficos();
      calcularCustos();
    }, 100);
  }
  
  if (tab === 'dashboard') {
    atualizarDashboardStats();
  }
};

window.toggleTariff = function() {
  const content = document.getElementById('tariff-content');
  const icon = document.getElementById('tariff-icon');
  if (content && icon) {
    content.classList.toggle('show');
    icon.classList.toggle('bi-chevron-down');
    icon.classList.toggle('bi-chevron-up');
  }
};

window.downloadFullCSV = async function() {
  if (todosRegistros.length === 0) {
    Swal.fire('Aviso', 'Nenhum dado disponível para exportar', 'info');
    return;
  }
  
  const csvRows = [["Data/Hora", "Tensão", "Corrente", "Potência", "Energia Acumulada", "Consumo Real (kWh)", "Nível %"]];
  
  for (let r of todosRegistros) {
    let nivelPercent = r.nivel_agua_percent || ((r.nivel_agua_mm || 0) * 100 / ALTURA_RESERVATORIO);
    csvRows.push([
      r.timestamp || '',
      (r.tensao || 0).toFixed(2),
      (r.corrente || 0).toFixed(3),
      (r.potencia || 0).toFixed(2),
      (r.energia || 0).toFixed(3),
      (r.consumo_real || 0).toFixed(5),
      nivelPercent.toFixed(2) + '%'
    ]);
  }
  
  const blob = new Blob(["\uFEFF" + csvRows.map(r => r.map(c => `"${c}"`).join(",")).join("\n")], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `historico_${new Date().toISOString().slice(0, 19)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
  Swal.fire('Sucesso', 'CSV gerado com sucesso!', 'success');
};

window.solicitarLimpezaHistorico = async function() {
  if (!db) return;
  
  const { value: senha } = await Swal.fire({
    title: 'Limpar Histórico',
    input: 'password',
    inputPlaceholder: 'Digite a senha',
    showCancelButton: true
  });
  
  if (senha === 'admin') {
    const { remove, ref } = await import("https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js");
    await remove(ref(db, '/historico/energia'));
    Swal.fire('Sucesso', 'Histórico removido com sucesso!', 'success');
    await carregarHistorico();
    calcularCustos();
  } else if (senha) {
    Swal.fire('Acesso negado', 'Senha incorreta', 'error');
  }
};

window.logout = async function() {
  if (auth) {
    const { signOut } = await import("https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js");
    await signOut(auth);
  }
};

// ============================================
// EVENT LISTENERS
// ============================================
function setupEventListeners() {
  // Login form
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = document.getElementById("email").value;
      const password = document.getElementById("password").value;
      
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (error) {
        Swal.fire('Erro', error.message, 'error');
      }
    });
  }
  
  // Period selectors
  document.querySelectorAll('.period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const chart = btn.dataset.chart;
      const periodo = btn.dataset.period;
      
      if (chart === 'consumo') {
        periodoConsumo = periodo;
      } else if (chart === 'potencia') {
        periodoPotencia = periodo;
      }
      
      document.querySelectorAll(`.period-btn[data-chart="${chart}"]`).forEach(b => {
        b.classList.remove('active');
      });
      btn.classList.add('active');
      atualizarGraficos();
    });
  });
}

// ============================================
// MONITORAMENTO
// ============================================
function startMonitoring() {
  checkESP32Status();
  setInterval(checkESP32Status, 8000);
  setupRealTimeListeners();
  carregarHistorico();
}

// ============================================
// AUTH STATE
// ============================================
function setupAuthListener() {
  const { onAuthStateChanged } = requireFirebaseAuth();
  
  onAuthStateChanged(auth, (user) => {
    const loginContainer = document.getElementById("login-container");
    const dashboardContainer = document.getElementById("dashboard-container");
    
    if (user) {
      if (loginContainer) loginContainer.style.display = "none";
      if (dashboardContainer) dashboardContainer.style.display = "block";
      startMonitoring();
    } else {
      if (loginContainer) loginContainer.style.display = "block";
      if (dashboardContainer) dashboardContainer.style.display = "none";
    }
  });
}

function requireFirebaseAuth() {
  return {
    onAuthStateChanged: () => {}
  };
}

// ============================================
// INICIALIZAÇÃO
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
  const success = await initFirebase();
  if (success) {
    setupEventListeners();
    setupAuthListener();
  }
});