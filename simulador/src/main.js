// main.js — orquestra as telas (mapa ↔ 3D), painel de controle e simulação.
import { MapPicker } from './map.js';
import { Scene3D } from './scene.js';
import { readConfig, wireLiveLabels, updateHUD, updateTaperInfo } from './ui.js';

const $ = (id) => document.getElementById(id);

let scene = null;
let location = null;

// ----------------------------------------------------------------- MAPA
const picker = new MapPicker((sel) => { location = sel; });

$('go-3d').addEventListener('click', () => {
  if (!location) { alert('Selecione um ponto no mapa.'); return; }
  showSim();
});

$('back-map').addEventListener('click', () => {
  $('sim-screen').classList.add('hidden');
  $('map-screen').classList.remove('hidden');
  if (scene) scene.setPaused(true);
});

// ----------------------------------------------------------------- SIMULAÇÃO
function showSim() {
  $('map-screen').classList.add('hidden');
  $('sim-screen').classList.remove('hidden');
  $('loading').classList.remove('hidden');

  // Inicializa a cena 3D na primeira vez.
  if (!scene) {
    scene = new Scene3D($('viewport'));
    scene.onMetrics = updateHUD;
  }
  scene.setPaused(false);

  // pequena espera para layout do viewport assentar antes do resize/build
  requestAnimationFrame(() => {
    scene.resize();
    applyConfig();
    $('loading').classList.add('hidden');
  });
}

function applyConfig() {
  const cfg = sanitize(readConfig());
  scene.build(cfg);
  updateTaperInfo();
}

// Garante que faixas bloqueadas não excedam (total - 1) — sempre deixa 1 livre.
function sanitize(cfg) {
  if (cfg.closed >= cfg.lanes) {
    cfg.closed = cfg.lanes - 1;
    $('cfg-closed').value = cfg.closed;
  }
  return cfg;
}

// ----------------------------------------------------------------- CONTROLES
$('apply-btn').addEventListener('click', applyConfig);

$('pause-btn').addEventListener('click', () => {
  const p = !scene.paused;
  scene.setPaused(p);
  $('pause-btn').textContent = p ? '▶ Continuar' : '⏸ Pausar';
});

document.querySelectorAll('.view-buttons button').forEach((b) =>
  b.addEventListener('click', () => scene.setView(b.dataset.view)));

wireLiveLabels();
