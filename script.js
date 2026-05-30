/* =============================================
   IoT Sentinel Pro — script.js
   Lógica de negócio completa
   ============================================= */

'use strict';

// ── 1. CLASSE SENSOR (POO / ES6) ─────────────────────────────────────────────
class Sensor {
  constructor(nome, tipo, valor) {
    this.id    = Date.now() + Math.random().toString(36).slice(2, 7);
    this.nome  = nome;
    this.tipo  = tipo;
    this.valor = Number(valor);
    this.ts    = new Date().toLocaleTimeString('pt-BR');
  }

  // Retorna "NORMAL" ou "CRÍTICO" conforme limites industriais
  getStatus() {
    const v = this.valor;
    if (this.tipo === 'Temperatura' && v > 50)         return 'CRÍTICO';
    if (this.tipo === 'Pressão'     && v > 100)        return 'CRÍTICO';
    if (this.tipo === 'Umidade'     && (v < 30 || v > 80)) return 'CRÍTICO';
    return 'NORMAL';
  }

  // Retorna a unidade de medida correspondente ao tipo
  getUnidade() {
    const mapa = { 'Temperatura': '°C', 'Pressão': 'Bar', 'Umidade': '%' };
    return mapa[this.tipo] ?? '—';
  }

  // Retorna emoji ícone conforme tipo
  getIcone() {
    const mapa = { 'Temperatura': '🌡', 'Pressão': '⊕', 'Umidade': '💧' };
    return mapa[this.tipo] ?? '📡';
  }
}

// ── 2. ESTADO GLOBAL ──────────────────────────────────────────────────────────
const STORAGE_KEY = 'sentinel_pro_sensores';
let sensores = [];     // array principal de controle
let chart    = null;   // instância do Chart.js

// ── 3. PERSISTÊNCIA — LocalStorage ───────────────────────────────────────────
function salvarNoStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sensores));
}

function carregarDoStorage() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  const dados = JSON.parse(raw);
  // Re-instancia os objetos para que os métodos da classe existam
  sensores = dados.map(d => {
    const s = new Sensor(d.nome, d.tipo, d.valor);
    s.id = d.id;
    s.ts = d.ts;
    return s;
  });
}

// ── 4. FUNÇÃO PRINCIPAL — adicionarSensor() ──────────────────────────────────
function adicionarSensor() {
  const inputNome  = document.getElementById('inputNome');
  const inputTipo  = document.getElementById('inputTipo');
  const inputValor = document.getElementById('inputValor');

  // Higienização com .trim() e .toUpperCase() onde aplicável
  const nome  = inputNome.value.trim();
  const tipo  = inputTipo.value.trim();
  const valor = parseFloat(inputValor.value);

  // Validações
  if (!nome) {
    alertaInline(inputNome, 'Informe a identificação do ativo.');
    return;
  }
  if (!tipo) {
    alertaInline(inputTipo, 'Selecione a grandeza técnica.');
    return;
  }
  if (isNaN(valor)) {
    alertaInline(inputValor, 'Informe um valor numérico válido.');
    return;
  }

  // Instancia a classe Sensor e armazena no array
  const sensor = new Sensor(nome.toUpperCase(), tipo, valor);
  sensores.push(sensor);

  // Sincroniza com LocalStorage imediatamente após inserção
  salvarNoStorage();

  // Atualiza o painel
  renderizarPainel();

  // Limpa os campos do formulário
  inputNome.value  = '';
  inputValor.value = '0.0';
  inputTipo.value  = '';
  atualizarUnidade();
}

// ── 5. RENDERIZAÇÃO DO PAINEL ─────────────────────────────────────────────────
function renderizarPainel() {
  // 5a. Limpa completamente o container
  const grid = document.getElementById('cardsGrid');
  grid.innerHTML = '';

  if (sensores.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" id="emptyState">
        <div class="empty-icon">⬡</div>
        <p>Nenhum sensor provisionado.</p>
        <p>Adicione ativos pelo painel lateral.</p>
      </div>`;
    atualizarStatsPainel();
    atualizarGrafico();
    return;
  }

  // 5b. forEach — renderiza cada card dinamicamente
  sensores.forEach(sensor => {
    const status  = sensor.getStatus();
    const isCrit  = status === 'CRÍTICO';
    const card = document.createElement('div');
    card.className = `sensor-card${isCrit ? ' critico' : ''}`;
    card.dataset.id = sensor.id;

    card.innerHTML = `
      <div class="card-header">
        <div>
          <div class="card-icon">${sensor.getIcone()}</div>
          <div class="card-tipo">${sensor.tipo}</div>
        </div>
        <button class="card-remove" title="Remover sensor" onclick="removerSensor('${sensor.id}')">✕</button>
      </div>
      <div class="card-nome">${sensor.nome}</div>
      <div class="card-valor">
        ${sensor.valor.toFixed(1)}<sup>${sensor.getUnidade()}</sup>
      </div>
      <span class="card-status ${isCrit ? 'status-critico' : 'status-normal'}">
        ${status}
      </span>`;

    grid.appendChild(card);
  });

  atualizarStatsPainel();
  atualizarGrafico();
  atualizarAlertaBadge();
}

// ── 6. ESTATÍSTICAS DO SIDEBAR ────────────────────────────────────────────────
function atualizarStatsPainel() {
  const total    = sensores.length;
  const criticos = sensores.filter(s => s.getStatus() === 'CRÍTICO').length;
  document.getElementById('statTotal').textContent    = total;
  document.getElementById('statCriticos').textContent = criticos;
}

// ── 7. BADGE DE ALERTA GLOBAL ────────────────────────────────────────────────
function atualizarAlertaBadge() {
  const badge    = document.getElementById('alertBadge');
  const pulseDot = badge.querySelector('.pulse-dot');
  const temCrit  = sensores.some(s => s.getStatus() === 'CRÍTICO');

  if (temCrit) {
    badge.className = 'alert-badge critical';
    badge.innerHTML = `<span class="pulse-dot"></span> ALERTA CRÍTICO`;
  } else {
    badge.className = 'alert-badge';
    badge.innerHTML = `<span class="pulse-dot"></span> SISTEMA NORMAL`;
  }
}

// ── 8. REMOVER SENSOR ─────────────────────────────────────────────────────────
function removerSensor(id) {
  sensores = sensores.filter(s => s.id !== id);
  salvarNoStorage();
  renderizarPainel();
}

// ── 9. GRÁFICO DE MÉDIAS — filter + reduce ────────────────────────────────────
function calcularMediaPorTipo(tipo) {
  // filter: segrega sensores pelo tipo
  const filtrados = sensores.filter(s => s.tipo === tipo);
  if (filtrados.length === 0) return 0;

  // reduce: consolida a soma e calcula a média aritmética
  const soma = filtrados.reduce((acum, s) => acum + s.valor, 0);
  return parseFloat((soma / filtrados.length).toFixed(2));
}

function atualizarGrafico() {
  const tipos   = ['Temperatura', 'Pressão', 'Umidade'];
  const medias  = tipos.map(calcularMediaPorTipo);
  const labels  = ['TEMPERATURA (°C)', 'PRESSÃO (Bar)', 'UMIDADE (%)'];

  const cores = [
    'rgba(255, 194, 51, 0.8)',
    'rgba(30, 144, 255, 0.8)',
    'rgba(0, 212, 255, 0.8)',
  ];
  const bordas = ['#ffc233', '#1e90ff', '#00d4ff'];

  if (chart) {
    // Atualiza os datasets do Chart.js em tempo de execução
    chart.data.datasets[0].data = medias;
    chart.update();
    return;
  }

  const ctx = document.getElementById('chartMedias').getContext('2d');
  chart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Média Operacional',
        data: medias,
        backgroundColor: cores,
        borderColor: bordas,
        borderWidth: 2,
        borderRadius: 6,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` Média: ${ctx.parsed.y}`
          }
        }
      },
      scales: {
        x: {
          ticks:   { color: '#7a90b8', font: { family: 'Share Tech Mono', size: 11 } },
          grid:    { color: '#1e2d4a' },
        },
        y: {
          ticks:   { color: '#7a90b8', font: { family: 'Share Tech Mono', size: 11 } },
          grid:    { color: '#1e2d4a' },
          beginAtZero: true,
        }
      }
    }
  });
}

// ── 10. UNIDADE DINÂMICA NO INPUT ─────────────────────────────────────────────
function atualizarUnidade() {
  const tipo  = document.getElementById('inputTipo').value;
  const badge = document.getElementById('unitBadge');
  const mapa  = { 'Temperatura': '°C', 'Pressão': 'Bar', 'Umidade': '%' };
  badge.textContent = mapa[tipo] ?? '—';
}

// ── 11. EVENTOS DOM ───────────────────────────────────────────────────────────

// onkeyup no campo Nome — sanitiza em tempo real
document.getElementById('inputNome').addEventListener('keyup', function () {
  this.value = this.value.replace(/[^a-zA-Z0-9À-ú\s\-_\.]/g, '');
});

// onblur no campo Valor — garante valor padrão se vazio
document.getElementById('inputValor').addEventListener('blur', function () {
  if (this.value === '' || isNaN(parseFloat(this.value))) {
    this.value = '0.0';
  }
});

// onchange no select de tipo — atualiza badge de unidade
document.getElementById('inputTipo').addEventListener('change', atualizarUnidade);

// onclick no botão — confirmado via inline onclick no HTML
// keyup no campo Nome — permite Enter para adicionar
document.getElementById('inputNome').addEventListener('keyup', function (e) {
  if (e.key === 'Enter') adicionarSensor();
});

// ── 12. ALERTA VISUAL INLINE ──────────────────────────────────────────────────
function alertaInline(el, msg) {
  el.style.borderColor = 'var(--accent-red)';
  el.focus();
  setTimeout(() => { el.style.borderColor = ''; }, 1800);
}

// ── 13. INICIALIZAÇÃO ─────────────────────────────────────────────────────────
function init() {
  carregarDoStorage();
  renderizarPainel();
}

init();
