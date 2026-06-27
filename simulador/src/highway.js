// highway.js — constrói a geometria 3D da rodovia a partir da configuração.
import * as THREE from 'three';
import { LANE_WIDTH, SHOULDER, ROAD_LEN, COLORS } from './config.js';

// Sistema de coordenadas:
//   x  -> ao longo da rodovia (0 .. ROAD_LEN), sentido do tráfego = +x
//   z  -> através das faixas (0 = borda esquerda da pista)
//   y  -> altura
//
// A pista ocupa z em [0, lanes*LANE_WIDTH]. Centro da faixa i: (i+0.5)*LANE_WIDTH.

export function buildHighway(cfg) {
  const group = new THREE.Group();
  const lanes = cfg.lanes;
  const roadW = lanes * LANE_WIDTH;
  const totalW = roadW + SHOULDER * 2;

  // --- Terreno (grama) ---
  const grassGeo = new THREE.PlaneGeometry(ROAD_LEN + 400, 600);
  const grassMat = new THREE.MeshStandardMaterial({ color: COLORS.grass, roughness: 1 });
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(ROAD_LEN / 2, -0.05, roadW / 2);
  grass.receiveShadow = true;
  group.add(grass);

  // --- Asfalto (pista + acostamentos) ---
  const asphMat = new THREE.MeshStandardMaterial({ color: COLORS.asphalt, roughness: 0.95 });
  const asph = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_LEN, totalW), asphMat);
  asph.rotation.x = -Math.PI / 2;
  asph.position.set(ROAD_LEN / 2, 0, roadW / 2);
  asph.receiveShadow = true;
  group.add(asph);

  // --- Faixas de divisão (tracejadas brancas entre faixas) ---
  const dashLen = 4, gap = 8;
  const lineMat = new THREE.MeshStandardMaterial({ color: COLORS.asphaltLine, emissive: 0x222222 });
  for (let i = 1; i < lanes; i++) {
    const z = i * LANE_WIDTH;
    for (let x = 0; x < ROAD_LEN; x += dashLen + gap) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(dashLen, 0.15), lineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x + dashLen / 2, 0.01, z);
      group.add(dash);
    }
  }

  // --- Bordas contínuas (branca direita, amarela/borda) ---
  const edgeMat = new THREE.MeshStandardMaterial({ color: COLORS.asphaltLine });
  const yellowMat = new THREE.MeshStandardMaterial({ color: COLORS.asphaltLineYellow });
  const mkEdge = (z, mat) => {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_LEN, 0.2), mat);
    e.rotation.x = -Math.PI / 2;
    e.position.set(ROAD_LEN / 2, 0.01, z);
    group.add(e);
  };
  mkEdge(0.1, yellowMat);          // canteiro central
  mkEdge(roadW - 0.1, edgeMat);    // borda do acostamento

  // --- Postes de iluminação (decorativos) ---
  for (let x = 100; x < ROAD_LEN; x += 200) {
    group.add(makeLightPole(x, roadW + SHOULDER));
  }

  group.userData = { lanes, roadW, totalW };
  return group;
}

function makeLightPole(x, z) {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x555b63, metalness: 0.6, roughness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 10, 8), poleMat);
  pole.position.set(0, 5, 0);
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.12), poleMat);
  arm.position.set(-1.1, 9.8, 0);
  g.add(arm);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.35),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1a }));
  lamp.position.set(-2.1, 9.7, 0);
  g.add(lamp);
  g.position.set(x, 0, z);
  return g;
}

// Faixas livres dado o lado bloqueado. Retorna array de índices de faixa abertos
// (faixa 0 = mais à esquerda) e os índices fechados.
export function laneLayout(cfg) {
  const all = Array.from({ length: cfg.lanes }, (_, i) => i);
  let closed;
  if (cfg.side === 'right') {
    closed = all.slice(cfg.lanes - cfg.closed);
  } else {
    closed = all.slice(0, cfg.closed);
  }
  const open = all.filter((i) => !closed.includes(i));
  return { open, closed, all };
}

export function laneCenterZ(laneIndex) {
  return (laneIndex + 0.5) * LANE_WIDTH;
}
