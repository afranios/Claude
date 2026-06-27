// traffic.js — simulação microscópica de tráfego (modelo IDM + merge tipo MOBIL).
import { ROAD_LEN, KMH, CAP_PER_LANE, CAP_PER_LANE_WORKZONE } from './config.js';

const CAR = {
  len: 4.5, T: 1.4, s0: 2.0, a: 1.4, b: 2.2, delta: 4,
};
const TRUCK = {
  len: 14, T: 1.8, s0: 3.0, a: 0.6, b: 1.8, delta: 4,
};

let UID = 1;

export class Traffic {
  constructor(cfg, geo) {
    this.cfg = cfg;
    this.geo = geo;
    this.vehicles = [];
    this.simTime = 0;
    this.spawnAcc = new Array(cfg.lanes).fill(0);

    this.v0road = cfg.vlimit * KMH;
    this.v0work = cfg.vwork * KMH;

    // Zona de redução de velocidade: longa com sinalização, curta sem.
    this.rampLen = cfg.noSign || !cfg.signs ? 50 : 380;

    this.exits = [];          // timestamps de saída (janela deslizante)
    this.delays = [];         // atrasos recentes (s)
    this.metrics = blankMetrics();
    this._mAccum = 0;
  }

  // ------------------------------------------------------------------ SPAWN
  _spawn(dt) {
    const { cfg } = this;
    const perLane = (cfg.demand / cfg.lanes) / 3600; // veic/s/faixa
    for (let lane = 0; lane < cfg.lanes; lane++) {
      this.spawnAcc[lane] += perLane * dt;
      if (this.spawnAcc[lane] >= 1) {
        this.spawnAcc[lane] -= 1;
        // Só insere se houver espaço na entrada.
        const back = this._laneVehicles(lane).find((v) => v.x < 30);
        if (back && back.x < 18) continue; // congestionado na entrada -> demanda reprimida
        this._add(lane);
      }
    }
  }

  _add(lane) {
    const isHeavy = Math.random() * 100 < this.cfg.heavy;
    const p = isHeavy ? TRUCK : CAR;
    this.vehicles.push({
      id: UID++,
      lane, targetLane: lane,
      x: 0,
      z: laneZ(lane),
      v: this.v0road * (0.85 + Math.random() * 0.15),
      isHeavy,
      ...p,
      enter: this.simTime,
      changing: false,
    });
  }

  _laneVehicles(lane) {
    return this.vehicles.filter((v) => v.lane === lane).sort((a, b) => a.x - b.x);
  }

  // -------------------------------------------------------- VELOCIDADE DESEJADA
  _desiredSpeed(v) {
    const { taperStart, taperEnd, workEnd } = this.geo;
    if (v.x >= taperStart && v.x <= workEnd) return this.v0work;
    if (v.x < taperStart && v.x > taperStart - this.rampLen) {
      const t = (v.x - (taperStart - this.rampLen)) / this.rampLen; // 0..1
      return this.v0road + (this.v0work - this.v0road) * t;
    }
    return this.v0road;
  }

  // ------------------------------------------------------------------- IDM
  _accel(v, leaderGap, leaderV) {
    const v0 = Math.max(2, this._desiredSpeed(v));
    const free = 1 - Math.pow(v.v / v0, v.delta);
    let inter = 0;
    if (leaderGap < Infinity) {
      const dv = v.v - leaderV;
      const sStar = v.s0 + Math.max(0, v.v * v.T + (v.v * dv) / (2 * Math.sqrt(v.a * v.b)));
      const s = Math.max(0.5, leaderGap);
      inter = Math.pow(sStar / s, 2);
    }
    return v.a * (free - inter);
  }

  _leaderInLane(v, lane) {
    let best = null, bestGap = Infinity;
    for (const o of this.vehicles) {
      if (o === v || o.lane !== lane) continue;
      const gap = o.x - o.len - v.x;
      if (gap >= -1 && gap < bestGap) { bestGap = gap; best = o; }
    }
    return { leader: best, gap: bestGap };
  }

  _followerInLane(v, lane) {
    let best = null, bestGap = Infinity;
    for (const o of this.vehicles) {
      if (o === v || o.lane !== lane) continue;
      const gap = v.x - v.len - o.x;
      if (gap >= -1 && gap < bestGap) { bestGap = gap; best = o; }
    }
    return { follower: best, gap: bestGap };
  }

  // --------------------------------------------------------------- MERGE LOGIC
  _tryMerge(v) {
    const { closed, taperEnd, mergeToLane } = this.geo;
    if (!closed.includes(v.lane)) return;          // já está em faixa livre
    if (v.x > taperEnd) return;                    // dentro da obra, sem opção

    // Direção do merge: em direção à faixa livre.
    const dir = mergeToLane > v.lane ? 1 : -1;
    const target = v.lane + dir;
    if (target < 0 || target >= this.cfg.lanes) return;

    const { leader, gap: gl } = this._leaderInLane(v, target);
    const { follower, gap: gf } = this._followerInLane(v, target);

    const dist = taperEnd - v.x;
    // Urgência cresce ao se aproximar do taper -> aceita brechas menores.
    // Janela longa (350 m) permite merge antecipado tipo zíper, evitando paradas no taper.
    const urgency = Math.max(0, Math.min(1, 1 - dist / 350));
    const needL = 11 - 9 * urgency;    // 11m -> 2m
    const needF = 9 - 7 * urgency;     // 9m  -> 2m

    const followerOk = !follower || gf > needF;
    const leaderOk = !leader || gl > needL;

    if (leaderOk && followerOk) {
      v.lane = target;
      v.targetLane = target;
      v.changing = true;
    }
  }

  // --------------------------------------------------------------- UPDATE STEP
  step(dt) {
    this.simTime += dt;
    this._spawn(dt);

    const { closed, taperEnd } = this.geo;

    // Tentativas de merge (uma por veículo por passo).
    for (const v of this.vehicles) this._tryMerge(v);

    // Aceleração IDM.
    for (const v of this.vehicles) {
      let { leader, gap } = this._leaderInLane(v, v.lane);
      let lv = leader ? leader.v : 0;

      // Veículo ainda em faixa fechada deve ceder no ponto de merge (fim do taper).
      // Modelado como obstáculo lento (não parede dura) para permitir zíper sem travar.
      if (closed.includes(v.lane)) {
        const wallGap = (taperEnd - v.x) + 4;   // ponto de cessão um pouco à frente
        if (wallGap < gap) { gap = wallGap; lv = 1.5; }
      }
      v._acc = this._accel(v, gap, lv);
    }

    const { workEnd } = this.geo;

    // Integração + interpolação visual de faixa.
    for (const v of this.vehicles) {
      const px = v.x;
      v.v = Math.max(0, v.v + v._acc * dt);
      v.x += v.v * dt;
      const tz = laneZ(v.lane);
      v.z += (tz - v.z) * Math.min(1, dt * 2.5);
      if (Math.abs(v.z - tz) < 0.05) v.changing = false;

      // Vazão medida no gargalo (cruzamento do fim da obra) — métrica significativa
      // que se popula rapidamente, independente do tempo de percurso até a saída.
      if (px < workEnd && v.x >= workEnd) {
        this.exits.push(this.simTime);
        const free = workEnd / this.v0road;
        this.delays.push(Math.max(0, (this.simTime - v.enter) - free));
      }
    }

    // Remove veículos que saíram do trecho.
    this.vehicles = this.vehicles.filter((v) => v.x < ROAD_LEN);

    // Métricas (atualiza ~3x/s de sim).
    this._mAccum += dt;
    if (this._mAccum > 0.33) { this._computeMetrics(); this._mAccum = 0; }
  }

  // ------------------------------------------------------------------ METRICS
  _computeMetrics() {
    const { taperEnd, open } = this.geo;
    const win = 60; // janela de medição de vazão (s de simulação)
    this.exits = this.exits.filter((t) => t > this.simTime - win);
    this.delays = this.delays.slice(-60);

    const span = Math.min(win, Math.max(5, this.simTime));
    const flow = (this.exits.length / span) * 3600;

    const n = this.vehicles.length;
    const avgV = n ? this.vehicles.reduce((s, v) => s + v.v, 0) / n : this.v0road;

    // Fila: estimada pela quantidade de veículos genuinamente congestionados
    // (abaixo de ~20 km/h) a montante do taper, convertida em comprimento.
    // Veículos trafegando na velocidade de obra (~40 km/h) NÃO contam como fila.
    const qThresh = 7; // m/s ≈ 25 km/h (abaixo da velocidade de obra de 40 km/h)
    const qCount = this.vehicles.filter((v) => v.x < taperEnd && v.v < qThresh).length;
    const jamSpacing = 7 + (this.cfg.heavy / 100) * 9; // espaçamento parado (m)
    const queueRaw = (qCount / this.cfg.lanes) * jamSpacing;
    // Suaviza a leitura (média móvel curta).
    this._qHist = (this._qHist || []).concat(queueRaw).slice(-5);
    const queue = this._qHist.reduce((a, b) => a + b, 0) / this._qHist.length;

    const avgDelay = this.delays.length
      ? this.delays.reduce((a, b) => a + b, 0) / this.delays.length : 0;

    // Capacidade de referência do gargalo.
    const heavyFactor = 1 - (this.cfg.heavy / 100) * 0.5;
    const speedFactor = Math.min(1, this.cfg.vwork / 80 + 0.4);
    const cap = Math.round(open.length * CAP_PER_LANE_WORKZONE * heavyFactor * speedFactor);

    this.metrics = {
      flow: Math.round(flow),
      capacity: cap,
      avgSpeed: Math.round(avgV / KMH),
      queue: Math.round(queue),
      avgDelay: Math.round(avgDelay),
      count: n,
      los: levelOfService(this.cfg.demand / Math.max(1, cap), queue),
      demand: this.cfg.demand,
    };
  }
}

function laneZ(lane) {
  return (lane + 0.5) * 3.6;
}

function blankMetrics() {
  return { flow: 0, capacity: 0, avgSpeed: 0, queue: 0, avgDelay: 0, count: 0, los: 'A', demand: 0 };
}

// Nível de serviço A–F a partir da saturação (v/c) e do comprimento da fila,
// seguindo a lógica do HCM para zonas de obra (a redução de velocidade imposta
// pela obra não rebaixa o NS por si só — penaliza-se a saturação e a fila).
function levelOfService(vc, queue) {
  if (queue > 300 || vc > 1.05) return 'F';
  if (queue > 120 || vc > 0.95) return 'E';
  if (queue > 40 || vc > 0.85) return 'D';
  if (vc > 0.70) return 'C';
  if (vc > 0.50) return 'B';
  return 'A';
}

export { CAP_PER_LANE };
