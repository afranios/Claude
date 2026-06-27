// ui.js — leitura da configuração do painel e atualização do HUD.
import { DEFAULTS, taperLength, advanceSigns } from './config.js';

const $ = (id) => document.getElementById(id);

export function readConfig() {
  return {
    lanes: clampInt('cfg-lanes', 1, 5),
    vlimit: clampInt('cfg-vlimit', 40, 120),
    closed: clampInt('cfg-closed', 0, 4),
    side: $('cfg-side').value,
    workLen: clampInt('cfg-worklen', 50, 600),
    vwork: clampInt('cfg-vwork', 20, 80),
    demand: +$('cfg-demand').value,
    heavy: +$('cfg-heavy').value,
    signs: $('cfg-signs').checked,
    taper: $('cfg-taper').checked,
    arrow: $('cfg-arrow').checked,
    barrier: $('cfg-barrier').checked,
    night: $('cfg-night').checked,
    noSign: $('cfg-nosign').checked,
  };
}

function clampInt(id, lo, hi) {
  let v = parseInt($(id).value, 10);
  if (isNaN(v)) v = DEFAULTS[id.replace('cfg-', '')] ?? lo;
  v = Math.max(lo, Math.min(hi, v));
  // garante que faixas bloqueadas < total
  return v;
}

export function wireLiveLabels(onApply) {
  $('cfg-demand').addEventListener('input', () => { $('demand-out').textContent = $('cfg-demand').value; });
  $('cfg-heavy').addEventListener('input', () => { $('heavy-out').textContent = $('cfg-heavy').value; });

  // Atualiza info do taper sempre que velocidade/faixas mudam.
  ['cfg-vlimit', 'cfg-closed', 'cfg-vwork', 'cfg-signs'].forEach((id) =>
    $(id).addEventListener('input', updateTaperInfo));
  updateTaperInfo();
}

export function updateTaperInfo() {
  const cfg = readConfig();
  if (cfg.closed === 0) { $('taper-info').textContent = 'Nenhuma faixa bloqueada.'; return; }
  const tl = cfg.taper ? taperLength(cfg.vlimit, cfg.closed) : 0;
  const signs = advanceSigns(cfg.vlimit, cfg.vwork);
  const first = Math.max(...signs.map((s) => s.distance));
  $('taper-info').innerHTML =
    `Taper de transição: <b>${tl} m</b> · Primeira placa a <b>${first} m</b> do taper · ` +
    `${signs.filter((s) => s.type === 'speed').length} degraus de velocidade.`;
}

export function updateHUD(m) {
  set('m-demand', `${m.demand} v/h`);
  set('m-flow', `${m.flow} v/h`);
  set('m-cap', `${m.capacity} v/h`);
  set('m-speed', `${m.avgSpeed} km/h`);
  set('m-queue', m.queue >= 1000 ? `${(m.queue / 1000).toFixed(1)} km` : `${m.queue} m`);
  set('m-delay', `${m.avgDelay} s`);
  set('m-count', m.count);

  const el = $('loslevel');
  el.textContent = `Nível de serviço: ${m.los}`;
  el.className = 'los ' + m.los.toLowerCase();
}

function set(id, val) { const e = $(id); if (e) e.textContent = val; }
