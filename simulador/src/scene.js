// scene.js — cena Three.js, câmeras, render loop e malhas de veículos.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ROAD_LEN, WORK_START, COLORS, LANE_WIDTH } from './config.js';
import { buildHighway } from './highway.js';
import { buildSignage } from './signage.js';
import { Traffic } from './traffic.js';

export class Scene3D {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.5, 5000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI / 2.05;

    this.vehicleMeshes = new Map();
    this.paused = false;
    this.clock = new THREE.Clock();
    this.timeScale = 6; // 1s real ≈ 6s de simulação (visível porém ágil)

    this._setupLights();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this._loop();
  }

  _setupLights() {
    this.ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.1);
    this.sun.position.set(WORK_START - 200, 300, 200);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const d = 400;
    Object.assign(this.sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 1, far: 1200 });
    this.sun.target.position.set(WORK_START, 0, 0);
    this.scene.add(this.sun, this.sun.target);
  }

  // Reconstrói rodovia + sinalização + tráfego a partir da config.
  build(cfg) {
    // Limpa grupos antigos.
    for (const key of ['road', 'sign']) {
      if (this[key]) { this.scene.remove(this[key]); disposeGroup(this[key]); }
    }
    for (const m of this.vehicleMeshes.values()) { this.scene.remove(m); }
    this.vehicleMeshes.clear();

    this.cfg = cfg;
    this.road = buildHighway(cfg);
    this.scene.add(this.road);

    const { group, geometry } = buildSignage(cfg);
    this.sign = group;
    this.geo = geometry;
    this.scene.add(this.sign);

    this.traffic = new Traffic(cfg, geometry);

    this._applyDayNight(cfg.night);
    this.setView('aerial');
  }

  _applyDayNight(night) {
    this.scene.background = new THREE.Color(night ? COLORS.skyNight : COLORS.sky);
    this.scene.fog = new THREE.Fog(night ? COLORS.skyNight : COLORS.sky, 600, 2200);
    this.ambient.intensity = night ? 0.25 : 0.6;
    this.sun.intensity = night ? 0.25 : 1.1;
    this.sun.color.set(night ? 0x6677aa : 0xffffff);
  }

  // ---------------------------------------------------------------- CÂMERAS
  setView(mode) {
    this.viewMode = mode;
    const roadW = this.cfg.lanes * LANE_WIDTH;
    const cz = roadW / 2;
    const { taperStart, workEnd } = this.geo;
    const openZ = (this.geo.mergeToLane + 0.5) * LANE_WIDTH;
    this.controls.enabled = mode === 'orbit';
    switch (mode) {
      case 'aerial':
        // Vista elevada de montante: enquadra fila → taper → obra.
        this.camera.position.set(taperStart - 320, 150, cz + 70);
        this.controls.target.set(workEnd - 60, 0, cz);
        break;
      case 'driver':
        // Ponto de vista do motorista que se aproxima do taper na faixa que segue.
        this.camera.position.set(taperStart - 220, 2.0, openZ);
        this.controls.target.set(taperStart + 40, 1.5, openZ * 0.6 + cz * 0.4);
        break;
      case 'side':
        // Perfil perpendicular do canteiro.
        this.camera.position.set((taperStart + workEnd) / 2, 22, cz + 130);
        this.controls.target.set((taperStart + workEnd) / 2, 1, cz);
        break;
      case 'orbit':
        this.camera.position.set(taperStart - 120, 70, cz + 120);
        this.controls.target.set(taperStart + 40, 0, cz);
        break;
    }
    this.controls.update();
  }

  // ----------------------------------------------------- MALHAS DE VEÍCULOS
  _syncVehicles() {
    const live = new Set();
    for (const v of this.traffic.vehicles) {
      live.add(v.id);
      let m = this.vehicleMeshes.get(v.id);
      if (!m) {
        m = makeVehicleMesh(v);
        this.vehicleMeshes.set(v.id, m);
        this.scene.add(m);
      }
      m.position.set(v.x, 0, v.z);
      // Cor por velocidade: vermelho parado -> verde fluindo.
      const ratio = Math.min(1, v.v / Math.max(2, this.traffic.v0road));
      if (m.userData.brake) {
        const braking = v._acc < -1.5;
        m.userData.brake.material.emissiveIntensity = braking ? 2.2 : 0.4;
      }
    }
    // Remove veículos que saíram.
    for (const [id, m] of this.vehicleMeshes) {
      if (!live.has(id)) { this.scene.remove(m); disposeGroup(m); this.vehicleMeshes.delete(id); }
    }
  }

  // ------------------------------------------------------------- RENDER LOOP
  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.traffic && !this.paused) {
      // sub-passos para estabilidade do IDM
      const total = dt * this.timeScale;
      const steps = Math.max(1, Math.ceil(total / 0.1));
      const sub = total / steps;
      for (let i = 0; i < steps; i++) this.traffic.step(sub);
      this._syncVehicles();
      if (this.onMetrics) this.onMetrics(this.traffic.metrics);
    }
    // Pisca seta luminosa.
    if (this.sign) {
      this.sign.traverse((o) => {
        if (o.userData.leds) {
          const on = Math.floor(performance.now() / 400) % 2 === 0;
          o.userData.leds.emissiveIntensity = on ? 1.8 : 0.3;
        }
      });
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setPaused(p) { this.paused = p; }
}

// ---------------------------------------------------------------- FÁBRICA DE VEÍCULO
function makeVehicleMesh(v) {
  const g = new THREE.Group();
  const palette = v.isHeavy ? COLORS.truck : COLORS.car;
  const color = palette[Math.floor(Math.random() * palette.length)];

  if (v.isHeavy) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.6, 2.4),
      new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    cab.position.set(v.len / 2 - 1.4, 1.6, 0);
    const trailer = new THREE.Mesh(new THREE.BoxGeometry(v.len - 3.5, 3.0, 2.4),
      new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.6 }));
    trailer.position.set(-1.2, 1.9, 0);
    cab.castShadow = trailer.castShadow = true;
    g.add(cab, trailer);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(v.len, 1.1, 1.9),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3 }));
    body.position.y = 0.7;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(v.len * 0.5, 0.9, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.2 }));
    cabin.position.set(-0.2, 1.55, 0);
    body.castShadow = cabin.castShadow = true;
    g.add(body, cabin);
  }

  // Luzes de freio (traseira em -x).
  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xff2200, emissive: 0xff2200, emissiveIntensity: 0.4 }));
  brake.position.set(-v.len / 2, 0.7, 0);
  g.add(brake);
  g.userData.brake = brake;

  return g;
}

function disposeGroup(group) {
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    }
  });
}
