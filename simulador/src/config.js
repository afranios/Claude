// config.js — constantes físicas, defaults e normas de sinalização (base DNIT)

export const LANE_WIDTH = 3.6;        // largura da faixa (m)
export const SHOULDER = 2.5;          // acostamento (m)
export const ROAD_LEN = 1400;         // extensão simulada do trecho (m)
export const WORK_START = 800;        // x onde começa a obra (m) ao longo do trecho

// Escala visual: 1 unidade Three.js = 1 metro.
export const KMH = 1 / 3.6;           // km/h -> m/s

export const DEFAULTS = {
  lanes: 3,
  vlimit: 110,        // km/h
  closed: 1,
  side: 'right',
  workLen: 200,       // m
  vwork: 40,          // km/h
  demand: 3000,       // veic/h/sentido
  heavy: 15,          // % pesados
  signs: true,
  taper: true,
  arrow: true,
  barrier: true,
  night: false,
  noSign: false,      // simular obra mal sinalizada
};

// Cálculo do comprimento do taper de transição (DNIT / MUTCD adaptado).
//   v >= 60 km/h:  L = v(km/h)/1.6 * largura  (aprox. L = S·W em unidades métricas)
//   v <  60 km/h:  L = v² /155 * largura
// Retorna comprimento em metros para fechar `closedLanes` faixas.
export function taperLength(vlimit, closedLanes = 1) {
  const w = LANE_WIDTH * Math.max(1, closedLanes);
  let L;
  if (vlimit >= 60) {
    L = (vlimit / 1.6) * w;
  } else {
    L = (vlimit * vlimit / 155) * w;
  }
  return Math.round(L);
}

// Espaçamento entre cones no taper conforme velocidade (m).
export function coneSpacing(vlimit) {
  if (vlimit >= 80) return 12;
  if (vlimit >= 60) return 9;
  return 6;
}

// Sequência de placas de advertência a montante da obra.
// distance = metros ANTES do início do taper. Ordem do mais distante p/ mais próximo.
export function advanceSigns(vlimit, vwork) {
  // Escalonamento de placas de velocidade até a velocidade de obra.
  const steps = [];
  let v = Math.ceil(vlimit / 20) * 20 - 20; // primeiro degrau abaixo da via
  while (v > vwork) {
    steps.push(v);
    v -= 20;
  }
  steps.push(vwork);

  // Espaçamento base proporcional à velocidade.
  const gap = vlimit >= 80 ? 150 : 100;

  const signs = [];
  // Placa de obras à frente (advertência) bem antes.
  signs.push({ distance: gap * (steps.length + 2), type: 'warn', text: 'OBRAS\nÀ FRENTE' });
  signs.push({ distance: gap * (steps.length + 1), type: 'warn', text: 'OBRAS\n800 m' });

  // Degraus de redução de velocidade.
  steps.forEach((sv, i) => {
    signs.push({ distance: gap * (steps.length - i), type: 'speed', text: String(sv), value: sv });
  });

  // Desvio de faixa imediatamente antes do taper.
  signs.push({ distance: gap * 0.5, type: 'merge', text: '' });
  return signs;
}

// Capacidade teórica por faixa em fluxo livre (veic/h/faixa).
export const CAP_PER_LANE = 2000;
// Capacidade no gargalo da obra (veic/h/faixa) — reduzida por fricção/merge.
export const CAP_PER_LANE_WORKZONE = 1500;

export const COLORS = {
  asphalt: 0x2b2f36,
  asphaltLine: 0xf2f2f2,
  asphaltLineYellow: 0xf5c518,
  cone: 0xff5a1f,
  coneBand: 0xffffff,
  grass: 0x33402c,
  barrier: 0xf24a1f,
  car: [0xd7d7d7, 0x2f6fed, 0xe5484d, 0x2ec27e, 0xf5c518, 0x9b59b6, 0x16161a],
  truck: [0x3a4654, 0x6b7280, 0x8a5a2b],
  sky: 0x9ec5e8,
  skyNight: 0x0a1020,
};
