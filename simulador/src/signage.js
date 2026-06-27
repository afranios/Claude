// signage.js — elementos 3D de sinalização de obras conforme norma DNIT.
import * as THREE from 'three';
import {
  LANE_WIDTH, SHOULDER, WORK_START, COLORS,
  taperLength, coneSpacing, advanceSigns,
} from './config.js';
import { laneLayout, laneCenterZ } from './highway.js';

// Retorna { group, geometry } onde geometry descreve o canteiro para o tráfego:
//   { taperStart, taperEnd, workEnd, closed:[laneIdx], open:[laneIdx], mergeToLane }
export function buildSignage(cfg) {
  const group = new THREE.Group();
  const { open, closed } = laneLayout(cfg);

  const roadW = cfg.lanes * LANE_WIDTH;
  const tLen = cfg.taper ? taperLength(cfg.vlimit, cfg.closed) : 30;
  const taperStart = WORK_START - tLen;
  const taperEnd = WORK_START;
  const workEnd = WORK_START + cfg.workLen;

  const geometry = {
    taperStart, taperEnd, workEnd,
    closed, open,
    mergeToLane: cfg.side === 'right' ? Math.max(...open) : Math.min(...open),
    tLen,
  };

  if (closed.length === 0) return { group, geometry }; // sem bloqueio

  // Borda das faixas fechadas (z) — onde o taper começa lateralmente.
  const closedEdgeZ = cfg.side === 'right'
    ? Math.min(...closed) * LANE_WIDTH       // borda interna das faixas fechadas
    : (Math.max(...closed) + 1) * LANE_WIDTH;
  const outerZ = cfg.side === 'right' ? roadW : 0;

  // ---------- TAPER DE CONES ----------
  if (cfg.taper) {
    const spacing = coneSpacing(cfg.vlimit);
    const n = Math.max(3, Math.round(tLen / spacing));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = taperStart + t * tLen;
      const z = THREE.MathUtils.lerp(outerZ, closedEdgeZ, t);
      group.add(makeCone(x, z, cfg.night));
    }
  }

  // ---------- CONES/BARREIRAS AO LONGO DA OBRA ----------
  const longSpacing = 15;
  for (let x = taperEnd; x <= workEnd; x += longSpacing) {
    if (cfg.barrier) {
      group.add(makeJerseyBarrier(x, closedEdgeZ, cfg.side));
    } else {
      group.add(makeCone(x, closedEdgeZ, cfg.night));
    }
  }
  // Cones de fechamento ao final da obra (saída).
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    group.add(makeCone(workEnd + t * 40, THREE.MathUtils.lerp(closedEdgeZ, outerZ, t), cfg.night));
  }

  // ---------- PLACAS DE ADVERTÊNCIA E VELOCIDADE ----------
  if (cfg.signs && !cfg.noSign) {
    const signs = advanceSigns(cfg.vlimit, cfg.vwork);
    const signZ = cfg.side === 'right' ? roadW + SHOULDER * 0.6 : -SHOULDER * 0.6;
    for (const s of signs) {
      const x = taperStart - s.distance;
      if (x < 0) continue;
      group.add(makeSign(x, signZ, s, cfg.side));
    }
    // Placa "FIM DE OBRAS".
    group.add(makeSign(workEnd + 60, signZ,
      { type: 'info', text: 'FIM DE\nOBRAS' }, cfg.side));
  }

  // ---------- SETA / PAINEL LUMINOSO ----------
  if (cfg.arrow) {
    const arrowZ = laneCenterZ(closed[0]);
    group.add(makeArrowBoard(taperStart - 20, arrowZ, cfg.side, cfg.night));
  }

  // ---------- ÁREA DE OBRA (máquinas + trabalhadores) ----------
  group.add(buildWorkArea(cfg, taperEnd, workEnd, closed));

  return { group, geometry };
}

// ----------------------------------------------------------------------------- CONE
function makeCone(x, z, night) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: COLORS.cone, roughness: 0.6,
    emissive: night ? 0x401000 : 0x000000,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.75, 12), mat);
  cone.position.y = 0.375;
  cone.castShadow = true;
  g.add(cone);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.55), mat);
  base.position.y = 0.025;
  g.add(base);
  // Faixa refletiva branca.
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.12, 12),
    new THREE.MeshStandardMaterial({ color: COLORS.coneBand, emissive: night ? 0x888888 : 0x222222 }));
  band.position.y = 0.42;
  g.add(band);
  g.position.set(x, 0, z);
  return g;
}

// --------------------------------------------------------------------- JERSEY BARRIER
function makeJerseyBarrier(x, z, side) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: COLORS.barrier, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 0.5), mat);
  body.position.y = 0.45;
  body.castShadow = true;
  g.add(body);
  // Faixas brancas refletivas.
  for (const ox of [-0.6, 0, 0.6]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xffffff }));
    stripe.position.set(ox, 0.45, 0);
    g.add(stripe);
  }
  g.position.set(x, 0, z);
  return g;
}

// ----------------------------------------------------------------------------- PLACA
function makeSign(x, z, spec, side) {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.5, roughness: 0.5 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), postMat);
  post.position.y = 1.3;
  g.add(post);

  const tex = makeSignTexture(spec);
  const isCircle = spec.type === 'speed';
  const size = 1.6;
  const faceGeo = isCircle
    ? new THREE.CircleGeometry(size / 2, 32)
    : new THREE.PlaneGeometry(size, size);
  const face = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide }));
  face.position.y = 2.6;
  // Vira a placa para o tráfego que se aproxima (olha para -x).
  face.rotation.y = side === 'right' ? -Math.PI / 2 : Math.PI / 2;
  g.add(face);
  g.position.set(x, 0, z);
  return g;
}

function makeSignTexture(spec) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');

  if (spec.type === 'speed') {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(128, 128, 124, 0, 7); ctx.fill();
    ctx.fillStyle = '#d40000'; ctx.beginPath(); ctx.arc(128, 128, 124, 0, 7);
    ctx.arc(128, 128, 96, 0, 7, true); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = 'bold 110px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(spec.text, 128, 138);
  } else if (spec.type === 'merge') {
    ctx.fillStyle = '#ffb000'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, 240, 240);
    ctx.fillStyle = '#111'; ctx.font = 'bold 130px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('⤵', 128, 138);
  } else {
    // warn (amarelo) / info (laranja)
    const bg = spec.type === 'info' ? '#ff8c1a' : '#ffb000';
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 12; ctx.strokeRect(10, 10, 236, 236);
    ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lines = spec.text.split('\n');
    const fs = lines.length > 1 ? 52 : 64;
    ctx.font = `bold ${fs}px sans-serif`;
    lines.forEach((ln, i) => ctx.fillText(ln, 128, 128 + (i - (lines.length - 1) / 2) * (fs + 8)));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

// ----------------------------------------------------------------- PAINEL DE SETA
function makeArrowBoard(x, z, side, night) {
  const g = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x0a0a0a }));
  board.position.y = 2.4;
  g.add(board);

  // Seta de LEDs apontando para a faixa livre.
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xffaa00, emissive: 0xffaa00, emissiveIntensity: 1.4 });
  const dir = side === 'right' ? -1 : 1; // aponta para dentro da pista
  for (let i = 0; i < 6; i++) {
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), ledMat);
    led.position.set(0, 2.4, dir * (-0.7 + i * 0.25));
    g.add(led);
  }
  for (let i = 0; i < 4; i++) {
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), ledMat);
    led.position.set(0, 2.4 + (i - 1.5) * 0.18, dir * 0.55);
    g.add(led);
  }
  // Trailer de suporte.
  const trailer = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 1.0),
    new THREE.MeshStandardMaterial({ color: 0xffcc00 }));
  trailer.position.y = 0.5;
  g.add(trailer);
  g.userData.leds = ledMat;
  g.position.set(x, 0, z);
  return g;
}

// ------------------------------------------------------------------- ÁREA DE OBRA
function buildWorkArea(cfg, x0, x1, closed) {
  const g = new THREE.Group();
  const cz = laneCenterZ(closed[Math.floor(closed.length / 2)]);

  // Caminhão / máquina.
  const truck = new THREE.Group();
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xffb000 }));
  cab.position.set(0, 1.2, 0);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(5, 1.4, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x444 }));
  bed.position.set(-3.5, 0.9, 0);
  truck.add(cab, bed);
  truck.position.set((x0 + x1) / 2, 0, cz);
  truck.castShadow = true;
  g.add(truck);

  // Trabalhadores (coletes).
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.7, 4, 8),
      new THREE.MeshStandardMaterial({ color: 0xff7a00, emissive: 0x331500 }));
    body.position.y = 0.7;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xffe0bd }));
    head.position.y = 1.3;
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8, 0, 7, 0, 1.6),
      new THREE.MeshStandardMaterial({ color: 0xffd400 }));
    hat.position.y = 1.42;
    w.add(body, head, hat);
    w.position.set(x0 + 20 + i * (cfg.workLen - 40) / 4, 0, cz + (i % 2 ? 1.2 : -1.2));
    g.add(w);
  }

  // Buraco / área escavada.
  const pit = new THREE.Mesh(new THREE.BoxGeometry(cfg.workLen * 0.5, 0.1, LANE_WIDTH * 0.8),
    new THREE.MeshStandardMaterial({ color: 0x1a1409, roughness: 1 }));
  pit.position.set((x0 + x1) / 2, 0.02, cz);
  g.add(pit);

  return g;
}
